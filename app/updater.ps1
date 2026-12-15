# Echange l'ancienne version de Prisme avec la nouvelle, puis relance l'app.
# Lance par updater.cjs juste avant la fermeture. Si l'echange rate, l'ancienne version est remise.
$c = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot 'echange.json') | ConvertFrom-Json
$log = Join-Path $PSScriptRoot 'echange.log'
function Log($m) { Add-Content -LiteralPath $log -Value ('{0:HH:mm:ss} {1}' -f (Get-Date), $m) -Encoding UTF8 }
Set-Content -LiteralPath $log -Value ('Vers ' + $c.dest) -Encoding UTF8
Set-Location $env:SystemRoot

try { Wait-Process -Id $c.pid -Timeout 60 -ErrorAction Stop } catch {}
function Move-Retry($from, $to) {
  for ($i = 0; $i -lt 60; $i++) {
    try { [IO.Directory]::Move($from, $to); return $true } catch { $err = $_.Exception.Message; Start-Sleep -Milliseconds 500 }
  }
  Log ('Echec : ' + $err)
  return $false
}
if (Move-Retry $c.dest $c.old) {
  if (Move-Retry (Join-Path $c.staging 'Prisme') $c.dest) {
    Log 'Nouvelle version en place'
    Remove-Item -LiteralPath $c.old, $c.staging -Recurse -Force -ErrorAction SilentlyContinue
  } elseif (Move-Retry $c.old $c.dest) { Log 'Ancienne version remise' }
}
foreach ($p in $c.env.PSObject.Properties) { [Environment]::SetEnvironmentVariable($p.Name, $p.Value) }
$exe = Join-Path $c.dest 'Prisme.exe'
if (Test-Path -LiteralPath $exe) { Start-Process -FilePath $exe -WorkingDirectory $c.dest; Log 'Relance' } else { Log 'Prisme.exe introuvable' }
