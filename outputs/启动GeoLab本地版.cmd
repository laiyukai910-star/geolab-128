@echo off
setlocal
chcp 65001 >nul
set "ROOT=%~dp0"
set "DESKTOP=%ROOT%geo-sim-desktop"
set "ELECTRON=%DESKTOP%\node_modules\electron\dist\electron.exe"
set "ELECTRON_RUN_AS_NODE="
if exist "%ELECTRON%" (
  start "" "%ELECTRON%" "%DESKTOP%"
  exit /b 0
)
set "APP=%ROOT%GeoLab-128-Local\GeoLab 128-win32-x64\GeoLab 128.exe"
for /f "delims=" %%F in ('dir /b /a:-d /o:-d "%ROOT%GeoLab-128-Portable\GeoLab-128-Local-*.exe" 2^>nul ^| findstr /v /i /l /c:"-GPU-"') do (
  start "" "%ROOT%GeoLab-128-Portable\%%F"
  exit /b 0
)
where node >nul 2>nul
if not errorlevel 1 (
  node "%DESKTOP%\launch-browser.cjs"
  if not errorlevel 1 exit /b 0
  pause
  exit /b 1
)
for /f "delims=" %%F in ('dir /b /a:-d /o:-d "%ROOT%GeoLab-128-Portable\GeoLab-128-Local-*.exe" 2^>nul') do (
  start "" "%ROOT%GeoLab-128-Portable\%%F"
  exit /b 0
)
if exist "%APP%" (
  start "" "%APP%"
  exit /b 0
)
echo 需要安装 Node.js，或先构建 GeoLab 128 桌面程序。
pause
exit /b 1
