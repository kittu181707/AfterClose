@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1 || goto :missing
where npm.cmd >nul 2>&1 || goto :missing
node -e "const [major,minor]=process.versions.node.split('.').map(Number);process.exit(major>22||(major===22&&minor>=14)?0:1)" || goto :missing
if not exist "node_modules\.bin\vite.cmd" (
  echo Installing locked dependencies for the first launch...
  call npm ci
  if errorlevel 1 goto :failed
)
echo Starting AfterClose locally. Keep this window open while working.
call npm run dev -- --host 127.0.0.1 --open
if errorlevel 1 goto :failed
exit /b 0
:missing
echo Install Node.js 22.14 or newer with npm from https://nodejs.org/ and try again.
pause
exit /b 1
:failed
echo AfterClose could not start. Check the messages above.
pause
exit /b 1
