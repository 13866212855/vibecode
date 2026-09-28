@echo off
echo ========================================================
echo  Student-PC probe - run this ON A STUDENT PC
echo  Tests the real network path to the teacher PC
echo ========================================================
echo.

set "TEACHER=192.168.123.3"

echo [0] curl availability:
where curl >nul 2>nul
if errorlevel 1 (
    echo   curl.exe NOT found - this PC is too old.
    echo   Skip to section [5] ping tests only.
    goto pings
)
echo   curl found.
echo.

echo [1] This student PC basics:
hostname
ipconfig | findstr /i "IPv4"
echo   (this PC's own IP and gateway, for reference)
echo.

echo [2] Document test - small streamed transfer:
curl -s --noproxy "*" -m 15 -o NUL -w "   GET /                          HTTP %%{http_code}   %%{size_download}B   %%{time_total}s\n" http://%TEACHER%:7847/
echo   (expect HTTP 200, about 19000B)
echo.

echo [3] BIG static file test - 451KB self-hosted script:
curl -s --noproxy "*" -m 40 -o NUL -w "   GET /vendor/tailwind-play.js    HTTP %%{http_code}   %%{size_download}B   %%{time_total}s\n" http://%TEACHER%:7847/vendor/tailwind-play.js
echo   (expect HTTP 200 and EXACTLY 451131 bytes)
echo   (000 / timeout / fewer bytes = large transfers stall)
echo.

echo [4] The page's own stylesheet link, for reference:
curl -s --noproxy "*" -m 15 http://%TEACHER%:7847/ | findstr /i "stylesheet"
echo.

:pings
echo [5] MTU ladder - do big packets survive the path?
echo   --- payload 1472 bytes = full 1500-byte frame:
ping %TEACHER% -n 2 -l 1472 -f
echo   --- payload 1392 bytes = 1420-byte frame:
ping %TEACHER% -n 2 -l 1392 -f
echo   --- payload 1272 bytes = 1300-byte frame:
ping %TEACHER% -n 2 -l 1272 -f
echo.

echo [6] This PC's interface MTU values:
netsh interface ipv4 show subinterfaces
echo.

echo ========================================================
echo  HOW TO READ IT:
echo   [3] = 200 with 451131B  -^> network is fine; the page
echo        problem is browser cache (try Ctrl+F5 / private
echo        window) or the browser is too old for the new CSS.
echo        Then also tell me the browser name and version.
echo   [3] = 000 or partial    -^> large transfers stall on the
echo        network path; check [5]: the first size that
echo        replies tells us the usable MTU of the path.
echo  Send the FULL output back to me.
echo ========================================================
echo.
pause
