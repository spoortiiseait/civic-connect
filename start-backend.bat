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
    echo [INFO] Backend is already listening on http://127.0.0.1:8000
    echo        Swagger Docs: http://127.0.0.1:8000/docs
    pause
    exit /b 0
)

cd /d "%BACKEND_DIR%"
echo [INFO] Starting FastAPI Uvicorn server on http://127.0.0.1:8000 ...
"%PY_EXE%" -m uvicorn app.main:app --host 127.0.0.1 --port 8000

echo.
echo [INFO] Backend server exited with code %ERRORLEVEL%.
pause
