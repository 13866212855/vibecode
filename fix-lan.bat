@echo off
REM ============================================================
REM  fix-lan.bat - fix "localhost works but LAN IP times out"
REM  Runs the two most likely fixes for this machine:
REM    A. mark Public network profiles as Private
REM    B. allow inbound TCP for the app ports in Windows Firewall
REM  Auto-elevates to Administrator.
REM ============================================================

net session >nul 2>&1
if errorlevel 1 (
    echo Requesting administrator rights, please click Yes...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b
)

echo ========================================================
echo  LAN fix - running as Administrator
echo ========================================================
echo.

echo [A] Current network profiles:
powershell -NoProfile -Command "Get-NetConnectionProfile | Select-Object InterfaceAlias, NetworkCategory | Format-Table -AutoSize"

echo [B] Switching every Public profile to Private ...
powershell -NoProfile -Command "Get-NetConnectionProfile | Where-Object { $_.NetworkCategory -eq 'Public' } | ForEach-Object { Set-NetConnectionProfile -InterfaceIndex $_.InterfaceIndex -NetworkCategory Private; Write-Output ('   set to Private: ' + $_.InterfaceAlias) }"
echo done.
echo.

echo [C] Adding firewall inbound allow rules (idempotent) ...
netsh advfirewall firewall delete rule name="VibeCode LAN 7847" >nul 2>&1
netsh advfirewall firewall add rule name="VibeCode LAN 7847" dir=in action=allow protocol=TCP localport=7847 profile=any
netsh advfirewall firewall delete rule name="DockerApps LAN 7667-7671" >nul 2>&1
netsh advfirewall firewall add rule name="DockerApps LAN 7667-7671" dir=in action=allow protocol=TCP localport=7667-7671 profile=any
echo done.
echo.

echo [D] Retest (direct, proxy fully bypassed):
curl -s --noproxy "*" -m 8 -o NUL -w "   192.168.123.3:7847   HTTP %%{http_code}\n" http://192.168.123.3:7847/
curl -s --noproxy "*" -m 8 -o NUL -w "   192.168.123.3:7669   HTTP %%{http_code}\n" http://192.168.123.3:7669/
curl -s --noproxy "*" -m 8 -o NUL -w "   127.0.0.1:7847       HTTP %%{http_code}\n" http://127.0.0.1:7847/
echo.
echo ========================================================
echo  If the LAN lines above now say HTTP 200:
echo    open http://192.168.123.3:7847 in the browser (Ctrl+F5),
echo    then verify on a STUDENT PC - that is the real verdict.
echo  If they still say HTTP 000:
echo    run check-lan.bat and send its full output back.
echo ========================================================
echo.
pause
