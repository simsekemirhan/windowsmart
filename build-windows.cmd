@echo off
REM MOG Desktop - Windows x64 Setup.exe olusturur (Windows 10/11 uzerinde calistirin)
call npm install || goto :err
node scripts\make-icon.cjs || goto :err
call npm run build || goto :err
call npx electron-builder --win --x64 --config electron-builder.yml || goto :err
echo.
echo Tamamlandi: release\MOG-Desktop-Setup-1.0.0.exe
goto :eof
:err
echo HATA: derleme basarisiz.
exit /b 1
