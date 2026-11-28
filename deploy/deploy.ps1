# Builds Ghost Shift on this machine and deploys it to the Oracle VM.
# Windows PowerShell 5.1. Settings come from environment variables or from
# deploy/deploy.local.conf (git-ignored). See deploy/README.md.
#
#   -Plan       print every step with the real values hidden; connect to nothing
#   -SkipBuild  reuse dist/ and dist-server/ from the last build

param(
    [switch]$Plan,
    [switch]$SkipBuild
)

$ErrorActionPreference = 'Continue'
$Root = Split-Path -Parent $PSScriptRoot
$SystemTar = Join-Path $env:SystemRoot 'System32\tar.exe'
$AsciiEncoding = New-Object System.Text.UTF8Encoding($false)

function Write-LF([string]$Path, [string]$Text) {
    [IO.File]::WriteAllText($Path, $Text.Replace("`r`n", "`n"), $AsciiEncoding)
}

function Get-LocalConf {
    $values = @{}
    $path = Join-Path $PSScriptRoot 'deploy.local.conf'
    if (Test-Path -LiteralPath $path) {
        foreach ($line in [IO.File]::ReadAllLines($path)) {
            if ($line -match '^\s*(GS_[A-Z_]+)\s*=\s*(.*?)\s*$') {
                $values[$Matches[1]] = $Matches[2]
            }
        }
    }
    return $values
}

function Get-Setting([hashtable]$Conf, [string]$Name, [string]$Default) {
    $fromEnv = [Environment]::GetEnvironmentVariable($Name)
    if (-not [string]::IsNullOrEmpty($fromEnv)) { return $fromEnv }
    if ($Conf.ContainsKey($Name) -and $Conf[$Name] -ne '') { return $Conf[$Name] }
    return $Default
}

function Fail([string]$Message) {
    throw "deploy: $Message"
}

function Require-Value([string]$Name, [string]$Value, [string]$Pattern) {
    if ($Value -eq '') { Fail "$Name is not set (environment or deploy/deploy.local.conf)" }
    if ($Value -cnotmatch $Pattern) { Fail "$Name has an invalid format" }
}

function Invoke-Native([string]$Exe, [string[]]$ArgList) {
    & $Exe @ArgList
    if ($LASTEXITCODE -ne 0) { Fail "$Exe exited with code $LASTEXITCODE" }
}

function Step([string]$Name) {
    Write-Host ''
    Write-Host "== $Name"
}

# Prints one command line with the host, user, key path and domain replaced by
# placeholders, so a transcript never shows them.
function Show([string]$Text) {
    $out = $Text
    foreach ($pair in @(
            @($HostName, '<GS_DEPLOY_HOST>'),
            @($User, '<GS_DEPLOY_USER>'),
            @($KeyPath, '<GS_DEPLOY_KEY>'),
            @($Domain, '<GS_DOMAIN>'))) {
        if ($pair[0] -eq '') { continue }
        # Whole values only: a user named "deploy" must not rewrite "deploy/Caddyfile".
        $pattern = '(?<![\w.\-])' + [regex]::Escape($pair[0]) + '(?![\w.\-])(?!/\w)'
        $out = [regex]::Replace($out, $pattern, $pair[1])
    }
    Write-Host "  $out"
}

function New-SshLine([string]$RemoteCommand) {
    return 'ssh -i "' + $KeyPath + '" -p ' + $Port +
        ' -o StrictHostKeyChecking=accept-new ' + $User + '@' + $HostName +
        ' ' + $RemoteCommand
}

# PowerShell 5.1 re-encodes bytes sent through its pipeline, so the archive and
# the install script reach ssh as a file redirected by cmd.exe.
function Invoke-CmdLine([string]$Line, [string]$WorkDir, [string]$Name) {
    $file = Join-Path $WorkDir "$Name.cmd"
    Write-LF $file ($Line + "`n")
    $proc = Start-Process -FilePath 'cmd.exe' -ArgumentList ('/d /c "' + $file + '"') `
        -NoNewWindow -Wait -PassThru
    if ($proc.ExitCode -ne 0) { Fail "$Name exited with code $($proc.ExitCode)" }
}

function Get-Status([string]$Path) {
    $code = & curl.exe -sS -o NUL -w '%{http_code}' ("https://$Domain$Path")
    if ($LASTEXITCODE -ne 0) { Fail "smoke request to $Path failed" }
    return [string]$code
}

# Remote install script, sent to `bash -s`. Only these rm targets exist:
# $HOME/gs-stage/release (upload step), $D/dist.next and $D/dist.old.
$InstallScript = @'
set -euo pipefail
R="$HOME/gs-stage/release"
D=/var/www/ghost-shift
test -f "$R/dist/index.html" && test -f "$R/server.mjs"
sudo test -f /etc/ghost-shift/env || { echo 'missing /etc/ghost-shift/env'; exit 1; }
caddy validate --config "$R/Caddyfile" --adapter caddyfile
find "$R/dist" -type d -exec chmod 755 {} +
find "$R/dist" -type f -exec chmod 644 {} +
rm -rf "$D/dist.next" "$D/dist.old"
mv "$R/dist" "$D/dist.next"
if [ -d "$D/dist" ]; then mv "$D/dist" "$D/dist.old"; fi
mv "$D/dist.next" "$D/dist"
rm -rf "$D/dist.old"
if [ -f /opt/ghost-shift/server.mjs ]; then cp -f /opt/ghost-shift/server.mjs /opt/ghost-shift/server.mjs.prev; fi
install -m 644 "$R/server.mjs" /opt/ghost-shift/server.mjs
sudo install -m 644 "$R/ghost-shift.service" /etc/systemd/system/ghost-shift.service
sudo install -m 644 "$R/Caddyfile" /etc/caddy/Caddyfile
sudo systemctl daemon-reload
sudo systemctl enable ghost-shift
sudo systemctl restart ghost-shift
sudo systemctl reload caddy || sudo systemctl restart caddy
systemctl is-active ghost-shift caddy
'@

$UploadRemote = '"rm -rf $HOME/gs-stage/release && mkdir -p $HOME/gs-stage/release && tar -xf - --no-same-owner -C $HOME/gs-stage/release"'

function Invoke-Deploy {
    $conf = Get-LocalConf
    $script:HostName = Get-Setting $conf 'GS_DEPLOY_HOST' ''
    $script:User = Get-Setting $conf 'GS_DEPLOY_USER' ''
    $script:KeyPath = Get-Setting $conf 'GS_DEPLOY_KEY' ''
    $script:Domain = Get-Setting $conf 'GS_DOMAIN' ''
    $script:Port = Get-Setting $conf 'GS_DEPLOY_PORT' '22'

    $dns = '^(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$'
    $ipv4 = '^(?:\d{1,3}\.){3}\d{1,3}$'
    Require-Value 'GS_DEPLOY_HOST' $HostName "($ipv4)|($dns)"
    Require-Value 'GS_DEPLOY_USER' $User '^[a-z_][a-z0-9_-]{0,31}$'
    Require-Value 'GS_DOMAIN' $Domain $dns
    if ($Port -cnotmatch '^\d{1,5}$' -or [int]$Port -lt 1 -or [int]$Port -gt 65535) {
        Fail 'GS_DEPLOY_PORT must be an integer from 1 to 65535'
    }
    if ($KeyPath -eq '') { Fail 'GS_DEPLOY_KEY is not set (environment or deploy/deploy.local.conf)' }

    if (-not $Plan) {
        if (-not (Test-Path -LiteralPath $KeyPath -PathType Leaf)) {
            Fail 'GS_DEPLOY_KEY does not name an existing file'
        }
        foreach ($tool in 'node', 'npm', 'ssh', 'curl.exe') {
            if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { Fail "missing tool: $tool" }
        }
        if (-not (Test-Path -LiteralPath $SystemTar -PathType Leaf)) {
            Fail "missing tool: Windows tar.exe at $SystemTar"
        }
    }

    if ($Plan) {
        Write-Host 'PLAN: nothing is built, packed or sent. No connection is opened.'
    }

    Step '1. build'
    if ($SkipBuild) {
        Write-Host '  -SkipBuild: the existing dist/ and dist-server/ are used'
    } else {
        Show 'npm run build'
        Show 'npx vite build -c server/vite.config.ts'
        if (-not $Plan) {
            Set-Location -LiteralPath $Root
            Invoke-Native 'npm' @('run', 'build')
            Invoke-Native 'npx' @('vite', 'build', '-c', 'server/vite.config.ts')
        }
    }
    $required = @('dist/index.html', 'dist/models/line3.glb', 'dist-server/server.mjs')
    foreach ($item in $required) {
        Show "check that $item exists"
        if (-not $Plan -and -not (Test-Path -LiteralPath (Join-Path $Root $item))) {
            Fail "$item is missing after the build"
        }
    }

    Step '2. render the Caddyfile and pack one archive'
    $tmpName = if ($Plan) { '<TEMP>\gs-release-<id>' } else { Join-Path $env:TEMP ('gs-release-' + [guid]::NewGuid().ToString('N')) }
    $stage = Join-Path $tmpName 'release'
    $tarPath = Join-Path $tmpName 'release.tar'
    $installPath = Join-Path $tmpName 'install.sh'
    $tmp = $tmpName
    Show "render deploy/Caddyfile with {`$GS_DOMAIN} replaced by <GS_DOMAIN>, LF endings, into $stage\Caddyfile"
    Show "copy dist/, dist-server/server.mjs and deploy/ghost-shift.service into $stage"
    Show "tar.exe -cf $tarPath -C $stage ."

    if ($Plan) {
        Step '3. upload (one ssh call; the archive is its stdin)'
        Show ((New-SshLine $UploadRemote) + ' < "' + $tarPath + '"')
        Step '4. install (one ssh call; the script is its stdin)'
        foreach ($line in ($InstallScript -split "`n")) { if ($line.Trim() -ne '') { Show $line } }
        Show ((New-SshLine 'bash -s') + ' < "' + $installPath + '"')
        Step '5. smoke check'
        Show 'curl.exe -sS -o NUL -w "%{http_code}" https://<GS_DOMAIN>/           expect 200'
        Show 'curl.exe -sS -o NUL -w "%{http_code}" https://<GS_DOMAIN>/api/narrate expect 405'
        Write-Host ''
        Write-Host 'PLAN complete. Run without -Plan to deploy.'
        return
    }

    New-Item -ItemType Directory -Path $stage -Force | Out-Null
    try {
        Copy-Item -Recurse -LiteralPath (Join-Path $Root 'dist') -Destination (Join-Path $stage 'dist')
        Copy-Item -LiteralPath (Join-Path $Root 'dist-server/server.mjs') -Destination $stage
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'ghost-shift.service') -Destination $stage
        $caddy = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'Caddyfile') -Raw).Replace('{$GS_DOMAIN}', $Domain)
        Write-LF (Join-Path $stage 'Caddyfile') $caddy
        Invoke-Native $SystemTar @('-cf', ('"' + $tarPath + '"'), '-C', ('"' + $stage + '"'), '.')
        Write-LF $installPath (($InstallScript -replace "`r", '').TrimEnd() + "`n")

        Step '3. upload'
        Invoke-CmdLine ((New-SshLine $UploadRemote) + ' < "' + $tarPath + '"') $tmp 'upload'

        Step '4. install'
        Invoke-CmdLine ((New-SshLine 'bash -s') + ' < "' + $installPath + '"') $tmp 'install'

        Step '5. smoke check'
        $rootCode = Get-Status '/'
        $apiCode = Get-Status '/api/narrate'
        Write-Host "  GET /: $rootCode    GET /api/narrate: $apiCode (expect 200 and 405)"
        if ($rootCode -ne '200' -or $apiCode -ne '405') { Fail 'smoke check failed' }
    } finally {
        if (Test-Path -LiteralPath $tmp) { Remove-Item -Recurse -Force -LiteralPath $tmp }
    }
    Write-Host ''
    Write-Host 'deploy: done'
}

try {
    Invoke-Deploy
    exit 0
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
