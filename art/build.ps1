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
    param([string]$Script = $AssetScript, [string[]]$ScriptArgs)
    & $BlenderExe -b --factory-startup --python-exit-code 1 -P $Script -- @ScriptArgs
    if ($LASTEXITCODE -ne 0) { throw "blender failed ($LASTEXITCODE)" }
}

if ($SelfTest) {
    Invoke-Blender -ScriptArgs @('--selftest')
    return
}

Invoke-Blender -ScriptArgs @('--out', $Glb, '--manifest', $Manifest)

foreach ($file in $Glb, $Manifest) {
    if (-not (Test-Path -LiteralPath $file)) { throw "expected output is missing: $file" }
    $size = (Get-Item -LiteralPath $file).Length
    Write-Host ("[build] {0} {1} bytes" -f $file, $size)
}

if ($Preview -or $Closeups) {
    $previewArgs = @('--glb', $Glb, '--look', 'src/scene/look.ts', '--out', 'art/previews')
    if ($Closeups) { $previewArgs += '--closeups' }
    Invoke-Blender -Script 'art/blender/render_preview.py' -ScriptArgs $previewArgs
    Get-ChildItem -LiteralPath 'art/previews' | ForEach-Object {
        Write-Host ("[build] preview {0} {1} bytes" -f $_.Name, $_.Length)
    }
}
