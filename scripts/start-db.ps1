$root=Join-Path $env:LOCALAPPDATA 'ImpactBridge'
$ctl=Join-Path $root 'pgsql\bin\pg_ctl.exe'
if (!(Test-Path $ctl)) { throw 'Local PostgreSQL binaries were not found. See README.' }
& $ctl -D (Join-Path $root 'pgdata') status | Out-Null
if ($LASTEXITCODE -ne 0) { & $ctl -D (Join-Path $root 'pgdata') -l (Join-Path $root 'postgres.log') -o '-h 127.0.0.1 -p 5432' -w start; if($LASTEXITCODE -ne 0){throw 'PostgreSQL did not start.'} }
Write-Output 'PostgreSQL is running on 127.0.0.1:5432.'
