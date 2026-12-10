@echo off
chcp 65001 >nul
title 硅基微城 · 珞珈沙盒 (SiliconCampus)
cd /d "%~dp0"

set "PY3="
if exist "C:\Users\Asus\AppData\Local\Programs\Python\Python313\python.exe" (
    set "PY3=C:\Users\Asus\AppData\Local\Programs\Python\Python313\python.exe"
) else (
    for /f "delims=" %%i in ('where python3 2^>nul') do (
        if not defined PY3 set "PY3=%%i"
    )
)
if not defined PY3 (
    py -3 --version >nul 2>&1
    if not errorlevel 1 set "PY3=py -3"
)
if not defined PY3 (
    set "PY3=python"
)

echo 正在启动 硅基微城 · 珞珈沙盒 (SiliconCampus)...
start "" http://127.0.0.1:8765
%PY3% server.py
pause
