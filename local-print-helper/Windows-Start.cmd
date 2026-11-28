@echo off
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 helper.py
  pause
  exit /b
)
where python >nul 2>nul
if %errorlevel%==0 (
  python helper.py
  pause
  exit /b
)
echo Python 3 is required. Install Python 3 from https://www.python.org/downloads/windows/
echo During installation enable Add Python to PATH, then run Windows-Start.cmd again.
pause
