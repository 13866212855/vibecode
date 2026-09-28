@echo off
echo ========================================================
echo  LAN access diagnostic v2 - run this ON THE TEACHER PC
echo ========================================================
echo.

echo [1] Network profiles (Private/Domain = permissive, Public = strict):
powershell -NoProfile -Command "Get-NetConnectionProfile | Select-Object InterfaceAlias, NetworkCategory | Format-Table -AutoSize"

echo [2] This PC's IPv4 addresses:
powershell -NoProfile -Command "Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '169.254*' } | Select-Object IPAddress, InterfaceAlias | Format-Table -AutoSize"
echo.

echo [3] Docker published ports for container 'vibecode':
docker port vibecode
echo.

echo [4] RAW netstat for ports 7847 / 7669 (no state filter):
netstat -ano | findstr "7847 7669"
echo (If nothing is listed above, then NOTHING in Windows is listening
echo  on those ports, and Docker's port forwarding is broken.)
echo.

echo [5] Firewall on/off per profile:
netsh advfirewall show allprofiles state
echo.

echo [6] Existing inbound firewall rules mentioning 7847 or 7669:
netsh advfirewall firewall show rule name=all dir=in | findstr /i "7847 7669"
echo (empty means no allow rule exists for these ports)
echo.

echo [7] WSL / Docker Desktop networking mode:
type "%USERPROFILE%\.wslconfig" 2>nul
powershell -NoProfile -Command "if (Test-Path \"$env:APPDATA\Docker\settings-store.json\") { Get-Content \"$env:APPDATA\Docker\settings-store.json\" | Select-String -Pattern 'networkingMode' } ; if (Test-Path \"$env:APPDATA\Docker\settings.json\") { Get-Content \"$env:APPDATA\Docker\settings.json\" | Select-String -Pattern 'networkingMode' }"
echo (empty output means default NAT mode)
echo.

echo [8] System proxy (reference only - already known):
reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings" /v ProxyEnable
reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings" /v ProxyOverride
echo.

echo [9] DIRECT requests (proxy fully bypassed) to every local IP:
curl -s --noproxy "*" -m 8 -o NUL -w "   127.0.0.1:7847        HTTP %%{http_code}\n" http://127.0.0.1:7847/
curl -s --noproxy "*" -m 8 -o NUL -w "   192.168.123.3:7847    HTTP %%{http_code}\n" http://192.168.123.3:7847/
curl -s --noproxy "*" -m 8 -o NUL -w "   192.168.56.1:7847     HTTP %%{http_code}\n" http://192.168.56.1:7847/
curl -s --noproxy "*" -m 8 -o NUL -w "   192.168.123.3:7669    HTTP %%{http_code}\n" http://192.168.123.3:7669/
echo.

echo ========================================================
echo  NEXT STEP: run fix-lan.bat first. If [9] still shows
echo  HTTP 000 on the 192.168.123.3 lines afterwards, send
echo  me the FULL output of this script.
echo ========================================================
echo.
pause
