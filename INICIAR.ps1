$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
Write-Host 'Vida Shalom - plataforma funcional local'
Write-Host 'Requer Node.js 24 e pnpm. Execute pnpm install na primeira vez.'
Write-Host 'Abra http://localhost:3200 no navegador. Use Ctrl+C para encerrar.'
pnpm dev
