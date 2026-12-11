@echo off
setlocal
set "ROOT_DIR=%~dp0"
set "FRONTEND_DIR=%ROOT_DIR%frontend"

echo ==================================================
echo   Civic Connect - Frontend Launcher (Vite)
echo ==================================================

if not exist "%FRONTEND_DIR%\package.json" (
    echo [ERROR] frontend\package.json was not found inside "%ROOT_DIR%".
    pause
    exit /b 1
)

where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Node.js was not found in PATH. Please install Node.js LTS or restart PowerShell.
    pause
    exit /b 1
)

where npm.cmd >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] npm.cmd was not found in PATH.
    pause
    exit /b 1
)

if not exist "%FRONTEND_DIR%\node_modules\vite\bin\vite.js" (
    echo [ERROR] Frontend dependencies are missing in frontend\node_modules.
    echo         Run "cd frontend && npm.cmd install" first.
    pause
    exit /b 1
)

netstat -ano | findstr ":5173 " | findstr "LISTENING" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [INFO] Frontend dev server is already running on http://127.0.0.1:5173/
    echo        No duplicate server was started.
    pause
    exit /b 0
)

cd /d "%FRONTEND_DIR%"
echo [INFO] Starting Civic Connect frontend via npm.cmd run dev ...
call npm.cmd run dev

echo.
echo [INFO] Frontend dev server stopped (exit code %ERRORLEVEL%).
pause
