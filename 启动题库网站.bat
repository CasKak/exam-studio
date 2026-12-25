@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"

echo ==================================================
echo   ExamStudio 多课程智能题库与自动判卷复习系统
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 Node.js，请先安装 Node.js 24 或更高版本后再运行。
  if not "%EXAM_STUDIO_NO_PAUSE%"=="1" if not "%EXAM_STUDIO_OPEN_BROWSER%"=="0" pause
  exit /b 1
)

for /f "delims=v." %%v in ('node -v') do set "NODE_MAJOR=%%v"
if not defined NODE_MAJOR set "NODE_MAJOR=0"
if %NODE_MAJOR% LSS 22 (
  echo [错误] 当前 Node.js 版本过低，ExamStudio 需要 Node.js 24+（内置 SQLite 支持）。
  if not "%EXAM_STUDIO_NO_PAUSE%"=="1" if not "%EXAM_STUDIO_OPEN_BROWSER%"=="0" pause
  exit /b 1
)

if not exist "node_modules" (
  if exist "package.json" (
    echo [首次启动] 正在安装依赖（需联网）...
    call npm install
    if errorlevel 1 (
      echo [错误] 依赖安装失败，请检查网络连接或使用包含依赖的完整离线包。
      if not "%EXAM_STUDIO_NO_PAUSE%"=="1" if not "%EXAM_STUDIO_OPEN_BROWSER%"=="0" pause
      exit /b 1
    )
  ) else (
    echo [错误] 缺少运行时依赖目录 node_modules，请重新解压完整发行包。
    if not "%EXAM_STUDIO_NO_PAUSE%"=="1" if not "%EXAM_STUDIO_OPEN_BROWSER%"=="0" pause
    exit /b 1
  )
)

if not exist "dist\server\index.mjs" (
  echo [首次启动] 正在构建前端与本地服务...
  call npm run build
  if errorlevel 1 (
    echo [错误] 构建失败，请检查控制台报错信息。
    if not "%EXAM_STUDIO_NO_PAUSE%"=="1" if not "%EXAM_STUDIO_OPEN_BROWSER%"=="0" pause
    exit /b 1
  )
)

if not exist "dist\client\index.html" (
  echo [错误] 缺少前端静态文件 dist\client\index.html，请先运行 npm run build。
  if not "%EXAM_STUDIO_NO_PAUSE%"=="1" if not "%EXAM_STUDIO_OPEN_BROWSER%"=="0" pause
  exit /b 1
)

if not exist "seed\software_engineering.json" (
  echo [警告] 未找到预置题库文件 seed\software_engineering.json，首次启动将无法自动灌入预置课程。
)

if not defined EXAM_STUDIO_OPEN_BROWSER set "EXAM_STUDIO_OPEN_BROWSER=1"
if not defined EXAM_STUDIO_HOST set "EXAM_STUDIO_HOST=127.0.0.1"
if not defined EXAM_STUDIO_PORT set "EXAM_STUDIO_PORT=3456"
if not defined EXAM_STUDIO_DATA_DIR set "EXAM_STUDIO_DATA_DIR=%~dp0data"
if not defined EXAM_STUDIO_CLIENT_DIST_DIR set "EXAM_STUDIO_CLIENT_DIST_DIR=%~dp0dist\client"
if not defined EXAM_STUDIO_SEED_DIR set "EXAM_STUDIO_SEED_DIR=%~dp0seed"

echo [启动中] 数据目录: %EXAM_STUDIO_DATA_DIR%
if "%EXAM_STUDIO_OPEN_BROWSER%"=="1" (
  echo [启动中] 浏览器将自动打开，关闭此窗口即可停止服务。
) else (
  echo [启动中] 静默模式已启用，不自动打开浏览器。
)
echo.

node "dist\server\index.mjs"
set "EXIT_CODE=%ERRORLEVEL%"
if not "%EXIT_CODE%"=="0" (
  echo.
  echo [错误] 本地服务异常退出，退出码: %EXIT_CODE%
)
if not "%EXAM_STUDIO_NO_PAUSE%"=="1" if "%EXAM_STUDIO_OPEN_BROWSER%"=="1" pause
exit /b %EXIT_CODE%
