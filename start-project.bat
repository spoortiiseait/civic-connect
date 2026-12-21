@echo off
setlocal
set "ROOT_DIR=%~dp0"

echo ==================================================
echo   Civic Connect - Full Project Launcher
echo ==================================================

if not exist "%ROOT_DIR%backend\app\main.py" (
    echo [ERROR] Missing backend\app\main.py
    pause
    exit /b 1
)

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

netstat -ano | findstr ":8000 " | findstr "LISTENING" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [1/2] Backend is already listening on 127.0.0.1:8000 (skipping duplicate launch).
) else (
    echo [1/2] Launching Backend Server window...
    start "Civic Connect Backend (8000)" cmd /k call "%ROOT_DIR%start-backend.bat"
    echo       Waiting for http://127.0.0.1:8000/api/health ...
    powershell -NoProfile -Command "for ($i=0; $i -lt 25; $i++) { try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8000/api/health' -TimeoutSec 2; if ($r.StatusCode -eq 200) { Write-Host '      [OK] Backend ready on http://127.0.0.1:8000'; exit 0 } } catch {}; Start-Sleep -Seconds 1 }; Write-Host '      [WARN] Backend still starting; check the Backend terminal window.'"
)

netstat -ano | findstr ":5173 " | findstr "LISTENING" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [2/2] Frontend is already listening on 127.0.0.1:5173 (skipping duplicate launch).
) else (
    echo [2/2] Launching Frontend Dev Server window...
    start "Civic Connect Frontend (5173)" cmd /k call "%ROOT_DIR%start-frontend.bat"
)

echo.
echo Civic Connect URLs:
echo   - Website (Frontend) : http://127.0.0.1:5173/
echo   - API Docs (Swagger) : http://127.0.0.1:8000/docs
echo   - Health Check       : http://127.0.0.1:8000/api/health
echo.
pause
