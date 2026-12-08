@echo off
echo Building Open Page for Windows...
where node >nul 2>nul || (echo Node.js is required: https://nodejs.org & pause & exit /b 1)
call npm install || (pause & exit /b 1)
call npm run dist:win || (pause & exit /b 1)
echo.
echo Done! Your installer is in the "dist" folder.
start "" dist
pause
