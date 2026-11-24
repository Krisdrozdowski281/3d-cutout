@echo off
cd /d "%~dp0"
if not exist "node_modules\playwright\package.json" (
  echo Run Setup.bat once, then try again.
  pause
  exit /b 1
)
if "%~1"=="" (
  echo Drag one JPG, PNG or WebP photo onto this file.
  pause
  exit /b 1
)
node pipeline.mjs "%~1" %2 %3 %4 %5
set "CUTAWAY_EXIT_CODE=%ERRORLEVEL%"
pause
exit /b %CUTAWAY_EXIT_CODE%
