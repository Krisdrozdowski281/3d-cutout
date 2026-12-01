@echo off
cd /d "%~dp0"
rem Stops the studio server listening on port 8767 (if any), then starts it again.
powershell.exe -NoProfile -Command "Get-NetTCPConnection -LocalPort 8767 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }"
timeout /t 2 /nobreak >nul
call "Start Studio.bat"
