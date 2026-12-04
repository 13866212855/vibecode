@echo off
chcp 65001 >nul
echo ========================================
echo vibecode - Docker Deployment Script (Windows)
echo ========================================
echo.

REM Verify Docker installation
where docker >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Docker command not found!
    echo Please ensure Docker Desktop is installed and running on Windows.
    echo Download: https://www.docker.com/products/docker-desktop/
    pause
    exit /b 1
)

REM Verify Docker engine daemon is running
docker info >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Docker daemon is not running!
    echo Please launch Docker Desktop and wait until it finishes starting.
    pause
    exit /b 1
)

REM Data storage directory (persists admin config across redeploys)
set "DATA_DIR=D:\docker\vibecode\data"
set "PROJECT_DIR=%~dp0"
REM %~dp0 ends with a trailing backslash; inside "%PROJECT_DIR%" it would escape
REM the closing quote and docker would see a path ending in a literal quote char.
if "%PROJECT_DIR:~-1%"=="\" set "PROJECT_DIR=%PROJECT_DIR:~0,-1%"

REM Member platform integration settings (edit ENV_FILE after first run to roll back)
set "ENV_FILE=%DATA_DIR%\.env"
set "PLATFORM_NETWORK=mynet"

echo [0/6] Checking platform network...
docker network inspect %PLATFORM_NETWORK% >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Docker network %PLATFORM_NETWORK% not found.
    echo Start the personal learning platform first, then run this script again.
    echo To roll back, set AUTH_MODE=local in %ENV_FILE% and rerun.
    pause
    exit /b 1
)
echo Network %PLATFORM_NETWORK% ready.
echo.

echo [1/6] Building Docker image...
docker build -t vibecode:latest "%PROJECT_DIR%"
if errorlevel 1 (
    echo [ERROR] Docker build failed. Deployment aborted.
    pause
    exit /b 1
)
echo Build successful.
echo.

echo [2/6] Preparing LAN-safe bridge network (MTU 1400)...
REM ------------------------------------------------------------------
REM FIX for "page opens but CSS/JS never load on student PCs":
REM On Docker Desktop (WSL2 backend) the default 1500-MTU forwarding path can
REM black-hole large TCP segments coming from / going to the LAN, while small
REM packets pass. Next.js streams the HTML document (small chunks, visible),
REM but CSS/JS assets are larger continuous transfers and hang forever.
REM A bridge network with MTU 1400 keeps every TCP segment small enough to
REM survive the whole path. Loopback (127.0.0.1) is never affected, which is
REM why the teacher PC always looked fine.
REM ------------------------------------------------------------------
docker network inspect vibecode-net >nul 2>nul
if errorlevel 1 (
    docker network create --driver bridge --opt com.docker.network.driver.mtu=1400 vibecode-net
    if errorlevel 1 (
        echo [ERROR] Failed to create network vibecode-net. Deployment aborted.
        pause
        exit /b 1
    )
)
echo Network ready.
echo.

echo [3/6] Stopping and removing old container...
REM Rescue the live admin config (API key etc.) from the old container before removal,
REM so settings survive redeploys from now on.
if not exist "%DATA_DIR%\config.json" (
    docker cp vibecode:/app/config.json "%DATA_DIR%\config.json" >nul 2>nul
    if not errorlevel 1 (
        echo Live admin config rescued from old container.
    )
)
docker stop vibecode >nul 2>nul
docker rm vibecode >nul 2>nul
echo Done.
echo.

echo [4/6] Cleaning up dangling images...
for /f "tokens=*" %%i in ('docker images vibecode -q --filter "dangling=true" 2^>nul') do docker rmi %%i >nul 2>nul
echo Done.
echo.

echo [5/6] Preparing persistent auth environment...
if not exist "%DATA_DIR%" ( mkdir "%DATA_DIR%" )
set "GENERATED_PASSWORD="
for /f "delims=" %%P in ('node "%PROJECT_DIR%\scripts\create-env.mjs" "%ENV_FILE%"') do set "GENERATED_PASSWORD=%%P"
if defined GENERATED_PASSWORD (
    echo Generated random superadmin password: %GENERATED_PASSWORD%
    echo Save it now. The plaintext is not stored anywhere else.
) else (
    echo Auth env file already exists: %ENV_FILE%
)
echo.

echo [6/6] Starting new container...

REM Seed the persistent config copy from the project on first run
if not exist "%DATA_DIR%\config.json" (
    if exist "%PROJECT_DIR%\config.json" (
        copy /Y "%PROJECT_DIR%\config.json" "%DATA_DIR%\config.json" >nul
        echo Persistent config initialized: %DATA_DIR%\config.json
    )
)

REM Run container:
REM   --network vibecode-net : MTU-1400 bridge, avoids "small packets pass / big packets drop" on LAN
REM   -p 0.0.0.0:7847:3000   : explicitly publish on ALL interfaces, not only localhost
if exist "%DATA_DIR%\config.json" (
    docker run -d --name vibecode --network vibecode-net --env-file "%ENV_FILE%" -p 0.0.0.0:7847:3000 -v "%DATA_DIR%\config.json:/app/config.json" -v "%DATA_DIR%:/app/data" --restart unless-stopped vibecode:latest
) else (
    docker run -d --name vibecode --network vibecode-net --env-file "%ENV_FILE%" -p 0.0.0.0:7847:3000 -v "%DATA_DIR%:/app/data" --restart unless-stopped vibecode:latest
)

if errorlevel 1 (
    echo [ERROR] Failed to start Docker container.
    pause
    exit /b 1
)
docker network connect %PLATFORM_NETWORK% vibecode >nul 2>nul
echo.

echo [Verification] Waiting 5 seconds to check container status...
timeout /t 5 /nobreak >nul
docker ps | findstr vibecode
echo.

REM Detect this machine's LAN IPv4 (skip loopback / link-local / WSL-Docker 172.*)
set "LAN_IP="
for /f "delims=" %%i in ('powershell -NoProfile -Command "(Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.IPAddress -notlike '172.*' } | Select-Object -First 1).IPAddress" 2^>nul') do set "LAN_IP=%%i"

echo ========================================
echo Deployment Successful!
echo ========================================
echo Auth Mode : platform (edit %ENV_FILE% to AUTH_MODE=local for rollback)
echo SSO Entry : http://192.168.123.3:7669/vibecode/
echo Local URL : http://localhost:7847
if defined LAN_IP (
    echo LAN URL   : http://%LAN_IP%:7847   ^(open this on student PCs^)
    echo.
    echo [Self-test] Requesting http://%LAN_IP%:7847 from this machine...
    curl -s -m 10 -o nul -w "    HTTP status: %%{http_code}\n" http://%LAN_IP%:7847/
    echo.
    echo If students still see a page WITHOUT styles:
    echo   1. On a student PC run:  ping %LAN_IP% -l 1472 -f
    echo      If it times out, edit this script and change MTU 1400 to 1200.
    echo   2. If this browser cannot open http://%LAN_IP%:7847 but students can,
    echo      a system proxy ^(Clash etc.^) is hijacking the request - add 192.168.*
    echo      to its bypass list or test with curl.
)
echo ========================================
echo.
pause
