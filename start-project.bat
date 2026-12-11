@echo off
setlocal
set "ROOT_DIR=%~dp0"

echo ==================================================
echo   Civic Connect - Full Project Launcher
echo ==================================================

if not exist "%ROOT_DIR%backend\.venv\Scripts\python.exe" (
    echo [ERROR] Missing backend\.venv\Scripts\python.exe
    pause
    exit /b 1
)

if not exist "%ROOT_DIR%frontend\node_modules\vite\bin\vite.js" (
    echo [ERROR] Missing frontend\node_modules. Run "cd frontend && npm.cmd install" first.
    pause
    exit /b 1
)

echo [1/2] Launching Backend Server window...
start "Civic Connect Backend (8000)" cmd /k call "%ROOT_DIR%start-backend.bat"

timeout /t 2 /nobreak >nul

echo [2/2] Launching Frontend Dev Server window...
start "Civic Connect Frontend (5173)" cmd /k call "%ROOT_DIR%start-frontend.bat"

echo.
echo Both Civic Connect terminal windows have been launched:
echo   - Frontend URL : http://127.0.0.1:5173/
echo   - Backend Docs : http://127.0.0.1:8000/docs
echo   - Health Check : http://127.0.0.1:8000/api/health
echo.
pause
