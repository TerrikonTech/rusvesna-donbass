# Держит обратный SSH-туннель ПК → NL-VDS: порт 18300 на VDS ведёт на локальный Next.js :3000.
# Снаружи сайт открывается по http://31.77.76.226:8814 (там его принимает scripts/vds-proxy.js).
# Если связь рвётся — переподключается сам. Остановить: закрыть процесс powershell с этим скриптом.
$key = "$env:USERPROFILE\.ssh\nlvm_ed25519"
$in = Join-Path $env:TEMP 'rv-tunnel-empty.txt'; Set-Content $in ''
while ($true) {
  $p = Start-Process ssh -ArgumentList '-i', $key, '-N', '-o', 'BatchMode=yes', '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=3',
    '-o', 'ExitOnForwardFailure=yes', '-R', '127.0.0.1:18300:localhost:3000', 'root@31.77.76.226' -WindowStyle Hidden -PassThru -RedirectStandardInput $in
  $p.WaitForExit()
  Start-Sleep 5
}
