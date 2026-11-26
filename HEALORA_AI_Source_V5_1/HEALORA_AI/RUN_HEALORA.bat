@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo [HEALORA] Node.js chua duoc cai dat hoac chua co trong PATH.
  pause
  exit /b 1
)
node "%~dp0scripts\run-healora.mjs" %*
if errorlevel 1 pause
endlocal
