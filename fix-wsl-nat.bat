@echo off
echo ========================================================
echo  Switch WSL from MIRRORED networking back to default
echo  NAT mode - fixes "localhost works but LAN IP fails"
echo  (no administrator rights needed)
echo ========================================================
echo.

set "WSLCFG=%USERPROFILE%\.wslconfig"

if not exist "%WSLCFG%" (
    echo No .wslconfig found - nothing to switch.
    echo Jumping to the restart-and-test phase anyway.
    goto waitdocker
)

findstr /i /c:"networkingMode=mirrored" "%WSLCFG%" >nul 2>&1
if errorlevel 1 (
    echo .wslconfig does not contain networkingMode=mirrored.
    echo Maybe already fixed. Jumping to restart-and-test.
    goto waitdocker
)

echo [1/6] Backing up .wslconfig ...
copy /Y "%WSLCFG%" "%WSLCFG%.bak-mirrored" >nul
echo       saved as: %WSLCFG%.bak-mirrored
echo.

echo [2/6] Removing the networkingMode=mirrored line ...
findstr /v /i /c:"networkingMode" "%WSLCFG%.bak-mirrored" > "%TEMP%\wslconfig.new"
move /Y "%TEMP%\wslconfig.new" "%WSLCFG%" >nul
echo       .wslconfig is now:
type "%WSLCFG%"
echo.
echo       To UNDO later: copy the .bak-mirrored file back over
echo       .wslconfig, then run:  wsl --shutdown  and restart
echo       Docker Desktop.
echo.

echo [3/6] Shutting down WSL (all distros) ...
wsl --shutdown
echo       done. Waiting 10 seconds ...
timeout /t 10 /nobreak >nul
echo.

echo [4/6] Starting Docker Desktop ...
if exist "C:\Program Files\Docker\Docker\Docker Desktop.exe" (
    start "" "C:\Program Files\Docker\Docker\Docker Desktop.exe"
) else (
    echo       Docker Desktop not found in the default location.
    echo       Please start Docker Desktop manually NOW.
)
echo       Waiting for the Docker engine to come back ...

:waitloop
set /a tries=0

:poll
docker info >nul 2>&1
if not errorlevel 1 goto ready
set /a tries+=1
if %tries% geq 48 (
    echo.
    echo       Docker engine did not come back within 4 minutes.
    echo       Start Docker Desktop manually, wait until it is
    echo       fully green, then run this script again - it will
    echo       skip the already-done switch and just test.
    goto end
)
<nul set /p=.
timeout /t 5 /nobreak >nul
goto poll

:ready
echo       Docker engine is up.
echo.

echo [5/6] Making sure container 'vibecode' is running ...
docker start vibecode >nul 2>&1
timeout /t 3 /nobreak >nul
docker ps --filter "name=vibecode" --format "   {{.Names}}  {{.Status}}  {{.Ports}}"
echo.

echo [6/6] Retest (direct, proxy fully bypassed):
curl -s --noproxy "*" -m 8 -o NUL -w "   127.0.0.1:7847        HTTP %%{http_code}\n" http://127.0.0.1:7847/
curl -s --noproxy "*" -m 8 -o NUL -w "   192.168.123.3:7847    HTTP %%{http_code}\n" http://192.168.123.3:7847/
curl -s --noproxy "*" -m 8 -o NUL -w "   192.168.123.3:7669    HTTP %%{http_code}\n" http://192.168.123.3:7669/
echo.
echo Proof listener: netstat line for 7847 should now EXIST:
netstat -ano | findstr ":7847"
echo.
echo ========================================================
echo  If 192.168.123.3:7847 says HTTP 200 above:
echo    1. open http://192.168.123.3:7847 in the browser
echo    2. then open it on a STUDENT PC and press Ctrl+F5.
echo  If it still says HTTP 000:
echo    run check-lan.bat and send me the full output.
echo ========================================================

:end
echo.
pause
