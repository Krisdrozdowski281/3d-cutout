@echo off
cd /d "%~dp0"
if exist "C:\nvm4w\nodejs\node.exe" set "PATH=C:\nvm4w\nodejs;%PATH%"
where node >nul 2>&1 || goto :missing
where npm >nul 2>&1 || goto :missing
call npm ci --no-audit --no-fund || goto :failed
call npx playwright install chromium || goto :failed
echo Setup complete. Drop a photo onto Run Cutaway.bat.
pause
exit /b 0
:missing
echo Install Node.js 20 or newer, then reopen this launcher.
pause
exit /b 1
:failed
echo Setup failed. Review the error above and try again.
pause
exit /b 1
