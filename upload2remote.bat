@echo off
chcp 65001 >nul
echo ========================================================
echo   Deploying %IMAGE_NAME% to Remote Server
echo ========================================================
echo.

REM ====== CONFIGURABLE VARIABLES ======
set IMAGE_NAME=vibecode
set CONTAINER_NAME=vibecode
set CONTAINER_PORT=7847
set INTERNAL_PORT=3000
set VOLUME_MOUNT=-v "/bak/docker/vibecode/config.json:/app/config.json" -v "/bak/docker/vibecode/data:/app/data"
set REMOTE_ENV_DIR=/bak/docker/vibecode/data
set REMOTE_ENV_FILE=%REMOTE_ENV_DIR%/.env

set TAR_DIR=d:\temp\tar
set TAR_FILE=%TAR_DIR%\%IMAGE_NAME%.tar
set LOCAL_ENV_FILE=%TAR_DIR%\%IMAGE_NAME%-remote.env

set REMOTE_USER=gpzx
set REMOTE_HOST=172.29.173.42
set REMOTE_PASSWORD=9520111
set REMOTE_TAR_DIR=/bak/tar
set NETWORK_NAME=mynet

echo [Step 1/9] Running MCP Server script if exists...
if exist "skills\my_create_mcp\my_create_mcp.js" (
    node skills\my_create_mcp\my_create_mcp.js
    if errorlevel 1 (
        echo [ERROR] MCP Server generation script failed!
        pause
        exit /b 1
    )
) else (
    echo [INFO] MCP Server generation script not found, skipping.
)
echo.

echo [Step 2/9] Checking local temp directories...
if not exist "%TAR_DIR%" (
    mkdir "%TAR_DIR%"
    echo Created directory: %TAR_DIR%
) else (
    echo Directory already exists: %TAR_DIR%
)
echo.

echo [Step 3/9] Preparing local-mode auth environment...
set "GENERATED_PASSWORD="
for /f "delims=" %%P in ('node "%~dp0scripts\create-env.mjs" "%LOCAL_ENV_FILE%" local') do set "GENERATED_PASSWORD=%%P"
if defined GENERATED_PASSWORD (
    echo Generated remote superadmin password: %GENERATED_PASSWORD%
    echo Save it now. The plaintext is not stored anywhere else.
) else (
    echo Remote auth env file already exists.
)
echo.

echo [Step 4/9] Building Docker image locally...
docker build -t %IMAGE_NAME% .
if errorlevel 1 (
    echo [ERROR] Local Docker image build failed!
    pause
    exit /b 1
)
echo [SUCCESS] Docker image built successfully!
echo.

echo [Step 5/9] Saving Docker image to tar file...
docker save -o "%TAR_FILE%" %IMAGE_NAME%
if errorlevel 1 (
    echo [ERROR] Docker image save failed!
    pause
    exit /b 1
)
echo [SUCCESS] Image saved to %TAR_FILE%
echo.

echo [Step 6/9] Uploading image tar to remote server...
echo Uploading to %REMOTE_USER%@%REMOTE_HOST%:%REMOTE_TAR_DIR%/
echo Note: If prompted for password, enter: %REMOTE_PASSWORD%
scp "%TAR_FILE%" %REMOTE_USER%@%REMOTE_HOST%:%REMOTE_TAR_DIR%/
if errorlevel 1 (
    echo [ERROR] SCP upload failed! Please verify OpenSSH client and remote server accessibility.
    pause
    exit /b 1
)
echo [SUCCESS] File uploaded successfully!
ssh %REMOTE_USER%@%REMOTE_HOST% "mkdir -p /bak/docker/vibecode/data"
scp "%LOCAL_ENV_FILE%" %REMOTE_USER%@%REMOTE_HOST%:%REMOTE_ENV_FILE%
if errorlevel 1 (
    echo [ERROR] Auth env upload failed!
    pause
    exit /b 1
)
echo.

echo [Step 7/9] Loading image on remote server...
ssh %REMOTE_USER%@%REMOTE_HOST% "docker load -i %REMOTE_TAR_DIR%/%IMAGE_NAME%.tar"
if errorlevel 1 (
    echo [ERROR] Remote docker load failed!
    pause
    exit /b 1
)
echo [SUCCESS] Remote docker load succeeded!
echo.

echo [Step 8/9] Preparing remote directories and permissions...
ssh %REMOTE_USER%@%REMOTE_HOST% "mkdir -p /bak/docker/vibecode && (if [ ! -f /bak/docker/vibecode/config.json ]; then touch /bak/docker/vibecode/config.json; fi) && chmod -R 777 /bak/docker/vibecode"
if errorlevel 1 (
    echo [WARNING] Remote directory and file preparation encountered issues. Continuing...
) else (
    echo [SUCCESS] Remote database/config directory and files prepared successfully!
)
echo.

echo [Step 9/9] Stopping existing container and running new container...
ssh %REMOTE_USER%@%REMOTE_HOST% "docker stop %CONTAINER_NAME% 2>/dev/null || true; docker rm %CONTAINER_NAME% 2>/dev/null || true; docker run -d --name %CONTAINER_NAME% -p %CONTAINER_PORT%:%INTERNAL_PORT% %VOLUME_MOUNT% --env-file %REMOTE_ENV_FILE% --network=%NETWORK_NAME% --restart unless-stopped %IMAGE_NAME%"
if errorlevel 1 (
    echo [ERROR] Failed to start remote container!
    pause
    exit /b 1
)
echo [SUCCESS] Remote container started successfully!
echo.

echo [Verification] Waiting 3 seconds to check container status...
timeout /t 3 /nobreak >nul
ssh %REMOTE_USER%@%REMOTE_HOST% "docker ps | grep %CONTAINER_NAME%"
echo.

echo ========================================================
echo   Deployment Completed Successfully!
echo ========================================================
echo Image Name   : %IMAGE_NAME%
echo Container    : %CONTAINER_NAME%
echo Access URL   : http://%REMOTE_HOST%:%CONTAINER_PORT%
echo Remote Tar   : %REMOTE_HOST%:%REMOTE_TAR_DIR%/%IMAGE_NAME%.tar
echo.
pause
