$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
Write-Host 'Vida Shalom - previa visual'
Write-Host 'Abra http://localhost:3100 no navegador. Use Ctrl+C para encerrar.'
node server.mjs
