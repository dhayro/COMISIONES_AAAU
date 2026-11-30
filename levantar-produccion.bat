@echo off
REM Levanta el sistema de comisiones en produccion con pm2
REM API en 5000 - Web en 3000 y 3001 (el tunel de Cloudflare usa el 3001)
REM Ejecutar con doble clic o desde cmd (NO desde Git Bash)

set "SERVE=C:\Users\Administrador\AppData\Roaming\npm\node_modules\serve\build\main.js"

echo [1/4] API de comisiones (5000)
call pm2 delete comisiones-api >nul 2>&1
call pm2 start "D:\COMISIONES_AAAU\backend\server.js" --name comisiones-api --cwd "D:\COMISIONES_AAAU\backend"

echo [2/4] Web de comisiones (3000)
call pm2 delete comisiones-web >nul 2>&1
call pm2 start "%SERVE%" --name comisiones-web --cwd "D:\COMISIONES_AAAU\material-dashboard-react" -- -s build -l 3000

echo [3/4] Web de comisiones (3001, para el tunel)
call pm2 delete comisiones-web-3001 >nul 2>&1
call pm2 start "%SERVE%" --name comisiones-web-3001 --cwd "D:\COMISIONES_AAAU\material-dashboard-react" -- -s build -l 3001

echo [4/4] Guardando lista de procesos
call pm2 save
call pm2 list

echo.
echo Listo. Revisa arriba que comisiones-api, comisiones-web y comisiones-web-3001 esten "online".
REM Si lo ejecuta la tarea de inicio (argumento /auto), no esperar tecla
if /I "%~1"=="/auto" goto fin
pause
:fin
