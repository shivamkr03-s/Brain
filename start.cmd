@echo off
setlocal
cd /d "%~dp0"
if not exist "client\dist\index.html" (
  if not exist "client\node_modules" call npm.cmd --prefix client ci
  call npm.cmd --prefix client run build
  if errorlevel 1 goto fail
)
set "PY=.venv\Scripts\python.exe"
if exist "%PY%" goto ready
if defined BRAIN_WEIGHTS goto setup
if not exist ".deps\fastapi" goto setup
set "RUNTIME_FILE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\selected-framework"
if not exist "%RUNTIME_FILE%" goto setup
set /p RUNTIME=<"%RUNTIME_FILE%"
set "PY=%RUNTIME%\dependencies\python\python.exe"
if not exist "%PY%" goto setup
set "PYTHONPATH=%CD%\.deps"
"%PY%" -c "import fastapi, numpy, PIL, uvicorn, python_multipart" && goto ready
:setup
set "PYTHONPATH="
set "PY=.venv\Scripts\python.exe"
python -m venv .venv || goto fail
"%PY%" -m pip install -r server\requirements.txt || goto fail
:ready
echo Open http://127.0.0.1:8000 in your browser once the server has started.
"%PY%" -m uvicorn server.main:app --host 127.0.0.1 --port 8000
if errorlevel 1 goto fail
exit /b
:fail
echo Startup failed. See README.md for setup and model instructions.
pause
exit /b 1
