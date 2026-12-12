@echo off
rem Builds dist\EFBU.exe (one portable file). Needs Python 3.9+ on PATH. Double-click it or run it from a console.
rem   build.bat         -> dist\EFBU.exe       (no console window)
rem   build.bat debug   -> dist\EFBU-debug.exe (shows a console with a log; use it to see where the app is stuck)
setlocal
cd /d "%~dp0"
set MODE=--noconsole
set NAME=EFBU
if /i "%1"=="debug" (
  set MODE=--console
  set NAME=EFBU-debug
)
set PY=python
where python >nul 2>&1 || set PY=py
where %PY% >nul 2>&1 || ( echo Python was not found. Install Python 3.9+ and tick "Add to PATH". & goto :err )
%PY% -m pip install -r requirements.txt pyinstaller || goto :err
%PY% -m PyInstaller --noconfirm --clean --onefile %MODE% --name %NAME% --icon assets\icon.ico ^
  --add-data "src\ui;ui" --add-data "assets\icon.ico;assets" --collect-all webview --collect-all winpty src\app.py || goto :err
echo.
echo Done: dist\%NAME%.exe
set RC=0
goto :end
:err
echo Build failed.
set RC=1
:end
rem keep the window open when it was started by a double-click (not on CI, not from a console)
if not defined CI echo %cmdcmdline% | find /i "%~nx0" >nul && pause
exit /b %RC%
