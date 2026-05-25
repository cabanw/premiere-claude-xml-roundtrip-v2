@echo off
echo.
echo ==================================================
echo   Premiere Claude XML Round-Trip (Node.js v2)
echo ==================================================
echo.
where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
  echo [ERROR] Node.js not found. Install from https://nodejs.org
  pause & exit /b 1
)
echo [OK] Node.js found
echo [*] Installing dependencies...
call npm install
echo [OK] Done
echo.
echo NEXT STEPS:
echo   1. set ANTHROPIC_API_KEY=sk-ant-...
echo   2. In Premiere: File > Export > Final Cut Pro XML
echo   3. node main.js --input my_sequence.xml --skill documentary
echo.
pause
