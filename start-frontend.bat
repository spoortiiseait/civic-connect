@echo off
setlocal
set "ROOT_DIR=%~dp0"
set "FRONTEND_DIR=%ROOT_DIR%frontend"

echo ==================================================
echo   Civic Connect - Frontend Dev Server (Vite)
echo ==================================================

if not exist "%FRONTEND_DIR%\package.json" (
    echo [ERROR] Could not find frontend\package.json in "%ROOT_DIR%".
    pause
    exit /b 1
)

where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Node.js was not found in PATH. Install Node.js LTS or restart your terminal.
    pause
    exit /b 1
)

where npm.cmd >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] npm.cmd was not found in PATH. Install Node.js LTS or restart your terminal.
    pause
    exit /b 1
)

if not exist "%FRONTEND_DIR%\node_modules\vite\bin\vite.js" (
    echo [ERROR] Frontend dependencies are missing in frontend\node_modules.
    echo         Run "cd frontend && npm.cmd install" first.
    pause
    exit /b 1
)

netstat -ano | findstr ":8000 " | findstr "LISTENING" >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [WARN] FastAPI backend is not running on 127.0.0.1:8000 yet.
    echo        Start start-backend.bat (or use start-project.bat) to avoid ECONNREFUSED proxy errors.
    echo.
)

netstat -ano | findstr ":5173 " | findstr "LISTENING" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [INFO] Frontend dev server is already listening on http://127.0.0.1:5173/
    pause
    exit /b 0
)

cd /d "%FRONTEND_DIR%"
echo [INFO] Starting Vite dev server on http://127.0.0.1:5173/ ...
call npm.cmd run dev

echo.
echo [INFO] Frontend server exited with code %ERRORLEVEL%.
pause
