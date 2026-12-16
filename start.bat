@echo off
setlocal
cd /d "%~dp0cloud"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22.12 or newer from https://nodejs.org/ and try again.
  pause
  exit /b 1
)
if not exist node_modules\esbuild\package.json (
  call npm.cmd ci --no-audit --no-fund
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
call npm.cmd start
if errorlevel 1 pause
