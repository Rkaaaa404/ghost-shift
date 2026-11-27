# Rebuilds public/models/line3.glb and art/blender/line3.manifest.json with headless Blender.
# Developer tool only: tests, CI and `npm run build` never call this script.
#
#   powershell -NoProfile -File art/build.ps1
#   powershell -NoProfile -File art/build.ps1 -SelfTest
#   powershell -NoProfile -File art/build.ps1 -BlenderExe "D:\Tools\blender.exe"

[CmdletBinding()]
param(
    [switch]$Preview,
    [switch]$Closeups,
    [switch]$SelfTest,
    [string]$BlenderExe
)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Join-Path $PSScriptRoot '..')

if (-not $BlenderExe) {
    if ($env:BLENDER_EXE) {
        $BlenderExe = $env:BLENDER_EXE
    } else {
        $BlenderExe = 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'
    }
}
if (-not (Test-Path -LiteralPath $BlenderExe)) {
    throw "Blender not found at '$BlenderExe'. Pass -BlenderExe or set BLENDER_EXE."
}

$AssetScript = 'art/blender/build_line3.py'
$Glb = 'public/models/line3.glb'
$Manifest = 'art/blender/line3.manifest.json'

function Invoke-Blender {
    param([string[]]$ScriptArgs)
    & $BlenderExe -b --factory-startup --python-exit-code 1 -P $AssetScript -- @ScriptArgs
    if ($LASTEXITCODE -ne 0) { throw "blender failed ($LASTEXITCODE)" }
}

if ($SelfTest) {
    Invoke-Blender @('--selftest')
    return
}

Invoke-Blender @('--out', $Glb, '--manifest', $Manifest)

foreach ($file in $Glb, $Manifest) {
    if (-not (Test-Path -LiteralPath $file)) { throw "expected output is missing: $file" }
    $size = (Get-Item -LiteralPath $file).Length
    Write-Host ("[build] {0} {1} bytes" -f $file, $size)
}

if ($Preview -or $Closeups) {
    # The preview script arrives in task 2.3.
    throw 'Previews are not available yet: art/blender/render_preview.py is added in task 2.3.'
}
