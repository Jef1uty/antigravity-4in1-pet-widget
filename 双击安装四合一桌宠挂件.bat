@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ====================================================
echo   Antigravity 四合一桌宠挂件 一键安装
echo ====================================================
echo.
echo 正在关闭 Antigravity、写入插件并重新启动...
node "%~dp0setup.cjs" --kill --relaunch
echo.
if %errorlevel% neq 0 (
  echo [失败] 安装过程中出现错误，请检查上方输出。
) else (
  echo [完成] 安装成功！Antigravity 正在重新启动。
)
echo.
pause
