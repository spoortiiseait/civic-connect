@echo off
setlocal
set "ROOT_DIR=%~dp0"
set "BACKEND_DIR=%ROOT_DIR%backend"
set "PY_EXE=%BACKEND_DIR%\.venv\Scripts\python.exe"

echo ==================================================
echo   Civic Connect - Backend Server (FastAPI)
echo ==================================================

if not exist "%BACKEND_DIR%\app\main.py" (
    echo [ERROR] Could not find backend\app\main.py in "%ROOT_DIR%".
    pause
    exit /b 1
)

if not exist "%PY_EXE%" (
    echo [ERROR] Python virtual environment missing at:
    echo         "%PY_EXE%"
    echo Please create it first: python -m venv backend\.venv ^&^& pip install -r backend\requirements.txt
    pause
    exit /b 1
)

netstat -ano | findstr ":8000 " | findstr "LISTENING" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [INFO] Port 8000 is already in use:
    for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":8000 " ^| findstr "LISTENING"') do (
        echo        PID %%p
        tasklist /fi "PID eq %%p" /nh
    )
    powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8000/api/health' -TimeoutSec 3; Write-Host '[INFO] Existing Civic Connect backend responded HTTP' $r.StatusCode } catch { Write-Host '[WARN] Port 8000 is occupied by a process not responding on /api/health.' }"
    echo        Docs:   http://127.0.0.1:8000/docs
    echo        Health: http://127.0.0.1:8000/api/health
    pause
    exit /b 0
)

cd /d "%BACKEND_DIR%"
"%PY_EXE%" -c "import uvicorn, fastapi, sqlalchemy" >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Required backend Python packages are missing or broken in backend\.venv.
    echo         Run: "%PY_EXE%" -m pip install -r requirements.txt
    pause
    exit /b 1
)

echo [INFO] Starting FastAPI Uvicorn server on http://127.0.0.1:8000 ...
echo [INFO] Swagger Docs : http://127.0.0.1:8000/docs
echo [INFO] Health Check : http://127.0.0.1:8000/api/health
"%PY_EXE%" -m uvicorn app.main:app --host 127.0.0.1 --port 8000

echo.
echo [INFO] Backend server exited with code %ERRORLEVEL%.
pause
