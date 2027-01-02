@echo off
rem Updates WordTrail in this folder to the latest release.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0update.ps1" & pause & exit /b
