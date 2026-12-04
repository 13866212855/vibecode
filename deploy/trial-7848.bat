@echo off
chcp 65001 >nul
echo ========================================
echo vibecode platform trial instance (7848)
echo ========================================
echo.

set "PROJECT_DIR=%~dp0.."
set "DATA_DIR=D:\docker\vibecode\data"
set "TRIAL_DIR=D:\docker\vibecode\data_trial"
set "TRIAL_ENV=%TRIAL_DIR%\.env"
set "TRIAL_PORT=7848"

echo [1/4] Building trial image...
docker build -t vibecode:trial "%PROJECT_DIR%"
if errorlevel 1 (
    echo [ERROR] Trial image build failed.
    pause
    exit /b 1
)

echo [2/4] Copying data directory to trial location...
if not exist "%DATA_DIR%" (
    echo [ERROR] Source data directory not found: %DATA_DIR%
    pause
    exit /b 1
)
robocopy "%DATA_DIR%" "%TRIAL_DIR%" /E /COPY:DAT /R:1 /W:1 >nul
if errorlevel 8 (
    echo [ERROR] Data copy failed.
    pause
    exit /b 1
)

echo [3/4] Preparing trial auth environment (SSO disabled)...
set "GENERATED_PASSWORD="
for /f "delims=" %%P in ('node "%PROJECT_DIR%\scripts\create-env.mjs" "%TRIAL_ENV%" platform no-sso') do set "GENERATED_PASSWORD=%%P"
if defined GENERATED_PASSWORD (
    echo Trial superadmin password: %GENERATED_PASSWORD%
    echo This trial key is considered public. Delete the container when done.
)

echo [4/4] Starting trial container...
docker stop vibecode-trial >nul 2>nul
docker rm vibecode-trial >nul 2>nul
if exist "%DATA_DIR%\config.json" (
    docker run -d --name vibecode-trial --network vibecode-net --env-file "%TRIAL_ENV%" -p 0.0.0.0:%TRIAL_PORT%:3000 -v "%DATA_DIR%\config.json:/app/config.json" -v "%TRIAL_DIR%:/app/data" --restart no vibecode:trial
) else (
    docker run -d --name vibecode-trial --network vibecode-net --env-file "%TRIAL_ENV%" -p 0.0.0.0:%TRIAL_PORT%:3000 -v "%TRIAL_DIR%:/app/data" --restart no vibecode:trial
)
if errorlevel 1 (
    echo [ERROR] Trial container failed to start.
    pause
    exit /b 1
)
docker network connect mynet vibecode-trial >nul 2>nul

echo.
echo Trial URL: http://localhost:%TRIAL_PORT%
echo Check: teacher login, student login, role rejection, platform down behavior.
echo Cleanup: docker rm -f vibecode-trial
echo.
pause
