@echo off
setlocal
cd /d "%~dp0"
title VOLT RUSH - Local Test Server

REM Choose the built static folder (crazygames-upload if present in the ZIP package, otherwise dist)
set "SERVE_DIR="
if exist "crazygames-upload\index.html" set "SERVE_DIR=crazygames-upload"
if not defined SERVE_DIR if exist "dist\index.html" set "SERVE_DIR=dist"
if not defined SERVE_DIR if exist "index.html" set "SERVE_DIR=."

if not defined SERVE_DIR (
  echo Could not find index.html in crazygames-upload\, dist\, or the current folder.
  echo If running from the source project, run "npm install" and "npm run build" first.
  pause
  exit /b 1
)

set "PORT=8080"
set "URL=http://localhost:%PORT%/"

echo Serving VOLT RUSH static production build from: %SERVE_DIR%
echo Opening %URL%
echo Close this window (or press Ctrl+C) to stop the local server.
echo.

REM Prefer Python (no Node.js required)
where py >nul 2>nul
if %errorlevel%==0 (
  start "" "%URL%"
  py -m http.server %PORT% --directory "%SERVE_DIR%"
  goto :end
)

where python >nul 2>nul
if %errorlevel%==0 (
  start "" "%URL%"
  python -m http.server %PORT% --directory "%SERVE_DIR%"
  goto :end
)

REM Fallback to npx serve if Node.js is installed
where npx >nul 2>nul
if %errorlevel%==0 (
  start "" "%URL%"
  npx --yes serve "%SERVE_DIR%" -l %PORT%
  goto :end
)

echo ERROR: Neither Python nor Node.js was found to start a local HTTP server.
echo Please install Python 3 or Node.js, or serve the "%SERVE_DIR%" folder with any static web server.
echo Note: Opening index.html directly via file:// can be blocked by browser module security rules.
:end
pause
