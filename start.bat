@echo off
chcp 65001 >nul
title 广告投放管理系统 · 后端服务
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo.
  echo   [!] 没有找到 Node.js
  echo.
  echo   这个项目有两种打开方式：
  echo     1. 只用前端：直接双击 index.html（不需要 Node，功能全在，数据存浏览器）
  echo     2. 带后端  ：需要安装 Node.js，装完再双击本文件
  echo.
  echo   下载地址：https://nodejs.org/zh-cn  （选 LTS 版本，一路下一步）
  echo.
  pause
  exit /b
)

echo.
echo   正在启动后端服务……
echo   关闭这个窗口 = 停止服务
echo.

node server.js

echo.
echo   服务已停止。
pause