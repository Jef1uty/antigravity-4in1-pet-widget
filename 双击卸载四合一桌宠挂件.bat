@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ====================================================
echo   Antigravity 四合一桌宠挂件 一键卸载
echo ====================================================
echo.
echo 正在关闭 Antigravity、清理挂件补丁并重新启动...
node "%~dp0setup.cjs" --uninstall --kill --relaunch
echo.
if %errorlevel% neq 0 (
  echo [失败] 卸载过程中出现错误，请检查上方输出。
) else (
  echo [完成] 卸载成功！
)
echo.
pause
