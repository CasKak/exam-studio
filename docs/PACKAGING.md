# ExamStudio Windows 安装包（.exe）打包与分发指南

ExamStudio 在设计之初即已考虑后续作为离线桌面安装包推广的需求，所有业务代码、SQLite 存储与前端静态资源已完全解耦，打包时**无需重构业务代码**。

## 架构就绪特性

1. **零原生编译依赖**：数据库采用 Node.js 24 原生 `node:sqlite`，无需 `node-gyp` 或 Visual Studio C++ 编译链。
2. **可迁移数据目录**：通过环境变量 `EXAM_STUDIO_DATA_DIR` 指定 SQLite 数据库（`quiz-studio.db`）和参考图资源目录（`assets/`）。打包为桌面应用时将其指向 Electron 的 `app.getPath('userData')`，即可兼容 Windows 非管理员安装目录（`C:\Program Files\...` 只读权限）。
3. **动态空闲端口**：当设置 `EXAM_STUDIO_PORT=0` 时，本地 Express 服务会自动绑定 `127.0.0.1` 上的系统空闲端口，并通过 `startServer()` 返回实际监听地址，彻底避免多软件端口冲突。
4. **纯离线运行**：无外部字体 CDN、无强制云端服务依赖，断网即可完整使用刷题、自动判卷、错题本和模板导入。

## 使用 Electron + electron-builder 封装步骤

### 1. 构建前后端生产产物

```powershell
cd exam-studio
npm run build
```

构建完成后，全部运行时产物位于：
- `dist/client/` — 前端静态 SPA
- `dist/server/index.mjs` — 后端本地服务
- `seed/` — 预置题库与参考图（首次启动自动初始化到用户数据目录）

### 2. 添加 Electron 壳层依赖

```powershell
npm install --save-dev electron electron-builder
```

### 3. 新建 `electron/main.mjs`

```js
import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let serverHandle = null;

async function createWindow() {
  process.env.EXAM_STUDIO_DATA_DIR = path.join(app.getPath('userData'), 'data');
  process.env.EXAM_STUDIO_PORT = '0';
  process.env.EXAM_STUDIO_SEED_DIR = app.isPackaged
    ? path.join(process.resourcesPath, 'seed')
    : path.resolve(__dirname, '../seed');

  const { startServer } = await import('../dist/server/index.mjs');
  serverHandle = await startServer({ port: 0, openBrowser: false });

  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: 'ExamStudio 智能题库',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  await win.loadURL(serverHandle.url);
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  serverHandle?.close?.();
  if (process.platform !== 'darwin') app.quit();
});
```

### 4. 配置 `electron-builder`（在 `package.json` 中追加）

```json
{
  "main": "electron/main.mjs",
  "build": {
    "appId": "com.examstudio.desktop",
    "productName": "ExamStudio 智能题库",
    "files": ["dist/**/*", "electron/**/*", "package.json"],
    "extraResources": [{ "from": "seed", "to": "seed" }],
    "win": {
      "target": ["nsis"]
    },
    "nsis": {
      "oneClick": false,
      "allowToChangeInstallationDirectory": true,
      "createDesktopShortcut": true
    }
  }
}
```

### 5. 生成安装包

```powershell
npx electron-builder --win nsis
```

输出文件位于 `release/ExamStudio 智能题库 Setup 1.0.0.exe`。
