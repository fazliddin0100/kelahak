@echo off
rem Mezon agentini o'rnatish: shu faylni ikki marta bosing.
rem Administrator ruxsati o'zi so'raladi, oxirida natija ko'rsatiladi.
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Administrator ruxsati so'ralmoqda...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -Details
echo.
pause