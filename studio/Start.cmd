@echo off
rem Drop the folder of your pack on this file. The next start opens it again.
powershell -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0server.ps1" "%~1"
if errorlevel 1 pause
