@echo off
setlocal
title Emery demo launcher
cd /d "%~dp0"

echo.
echo  ==========================================
echo     EMERY DEMO - starting everything
echo  ==========================================
echo.

echo [1/5] Checking the tools...
where git >nul 2>nul || (echo   Git is missing. Install it from https://git-scm.com & pause & exit /b 1)
where npm >nul 2>nul || (echo   Node.js is missing. Install it from https://nodejs.org & pause & exit /b 1)

echo [2/5] Getting the latest Emery...
git pull
if errorlevel 1 echo   (Could not update - starting the version you already have.)

echo [3/5] Installing packages (can take a minute)...
call npm install
if errorlevel 1 (echo   npm install failed. Take a photo of this window. & pause & exit /b 1)

echo [4/5] Preparing the demo project...
set "DEMO=%USERPROFILE%\Documents\Emery Demo"
if not exist "%DEMO%" mkdir "%DEMO%"
xcopy /y /q "%~dp0demo\*" "%DEMO%\" >nul

echo [5/5] Starting Emery, VS Code and Claude Code...
start "Emery" /d "%~dp0." cmd /k npm run tauri dev
start "" notepad "%DEMO%\DEMO-PROMPTS.txt"
where code >nul 2>nul && start "" /d "%DEMO%" code .
where claude >nul 2>nul && (start "Claude Code" /d "%DEMO%" cmd /k claude) || echo   Claude Code not found: open a terminal in "%DEMO%" and type claude

echo.
echo  ==========================================
echo   READY. Wait until the octopus appears
echo   before typing in Claude Code.
echo   The prompts to paste are open in Notepad.
echo  ==========================================
echo.
pause
