@echo off
cd /d "%~dp0"
where node >nul 2>&1 || goto :missing
if not exist "node_modules\playwright\package.json" goto :setup
if not exist ".local" mkdir ".local"
powershell.exe -NoProfile -Command "$cutoutNode=(Get-Command node.exe).Source; if(Test-Path -LiteralPath 'C:\nvm4w\nodejs\node.exe'){$cutoutNode='C:\nvm4w\nodejs\node.exe'}; Start-Process -FilePath $cutoutNode -ArgumentList @('server.mjs','--open') -WorkingDirectory (Get-Location).Path -WindowStyle Hidden -RedirectStandardOutput '.local\server.log' -RedirectStandardError '.local\server-error.log'"
exit /b
:setup
echo Run Setup.bat once before opening the studio.
pause
exit /b 1
:missing
echo Install Node.js 20 or newer, then reopen this launcher.
pause
exit /b 1
