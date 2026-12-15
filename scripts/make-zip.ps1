# Zip a publier : un dossier Prisme avec l'app et Installer.cmd, et son empreinte SHA-256.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$v = (Get-Content "$root\package.json" -Raw | ConvertFrom-Json).version
$out = "$root\release\$v"
if (Test-Path "$out\Prisme") { Remove-Item "$out\Prisme" -Recurse -Force }
Rename-Item "$out\win-unpacked" 'Prisme'
$zip = "$out\Prisme-$v-windows.zip"
if (Test-Path $zip) { Remove-Item $zip }
& "$env:SystemRoot\System32\tar.exe" -a -c -f $zip -C $out Prisme
if ($LASTEXITCODE) { throw 'zip' }
"$((Get-FileHash $zip).Hash.ToLower())  Prisme-$v-windows.zip"
