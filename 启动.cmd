@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "PORT=8787"
if not "%CLEANBOARD_PORT%"=="" set "PORT=%CLEANBOARD_PORT%"

rem ---------- 定位 Node.js ----------
set "NODE="
where node >nul 2>nul && set "NODE=node"
if not defined NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE if exist "%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" set "NODE=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"

if not defined NODE (
  echo.
  echo   [未找到 Node.js]
  echo   请先安装 Node.js 18 及以上版本：https://nodejs.org/zh-cn
  echo   安装后重新双击本文件即可。
  echo.
  pause
  exit /b 1
)

echo.
echo   净界 CleanBoard · 正在启动...
echo   浏览器地址：http://localhost:%PORT%
echo   手机访问：与本机连同一 Wi-Fi，使用终端打印的局域网地址
echo   关闭本窗口即可停止服务
echo.

start "" /b cmd /c "timeout /t 2 >nul & start http://localhost:%PORT%"
"%NODE%" server\index.js

echo.
echo   服务已停止。
pause
