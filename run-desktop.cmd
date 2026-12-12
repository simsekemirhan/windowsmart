@echo off
REM Gelistirme: arayuzu derle ve uygulamayi dogrudan calistir (Setup.exe gerekmez)
call npm run build || exit /b 1
call npx electron electron\main.cjs
