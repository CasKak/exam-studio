import { app, BrowserWindow, dialog, net, shell } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let serverHandle = null;
let mainWindow = null;
let isShuttingDown = false;

const isSmokeTest = process.env.EXAM_STUDIO_ELECTRON_SMOKE_TEST === '1';

const gotLock = isSmokeTest ? true : app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function resolveRuntimePaths() {
  const dataDir =
    process.env.EXAM_STUDIO_DATA_DIR || path.join(app.getPath('userData'), 'data');
  const seedDir =
    process.env.EXAM_STUDIO_SEED_DIR ||
    (app.isPackaged
      ? path.join(process.resourcesPath, 'seed')
      : path.resolve(__dirname, '../seed'));
  const clientDistDir =
    process.env.EXAM_STUDIO_CLIENT_DIST_DIR ||
    (app.isPackaged
      ? path.join(process.resourcesPath, 'client')
      : path.resolve(__dirname, '../dist/client'));
  const iconPath = app.isPackaged
    ? path.join(process.resourcesPath, 'icon.ico')
    : path.resolve(__dirname, '../build/icon.ico');

  return { dataDir, seedDir, clientDistDir, iconPath };
}

function isLocalServerUrl(targetUrl, serverUrl) {
  try {
    const t = new URL(targetUrl);
    const s = new URL(serverUrl);
    return t.origin === s.origin;
  } catch {
    return false;
  }
}

async function startEmbeddedServer() {
  const { dataDir, seedDir, clientDistDir } = resolveRuntimePaths();
  process.env.EXAM_STUDIO_DATA_DIR = dataDir;
  process.env.EXAM_STUDIO_SEED_DIR = seedDir;
  process.env.EXAM_STUDIO_CLIENT_DIST_DIR = clientDistDir;
  process.env.EXAM_STUDIO_PORT = '0';
  process.env.EXAM_STUDIO_OPEN_BROWSER = '0';

  const { startServer } = await import('../dist/server/index.mjs');
  serverHandle = await startServer({
    host: '127.0.0.1',
    port: 0,
    dataDir,
    seedDir,
    clientDistDir,
    openBrowser: false,
    updateFetchImpl: (input, init) => net.fetch(input, init),
    onBeforeInstallUpdate: async () => {
      await shutdownServer();
      app.quit();
    },
  });
  return serverHandle;
}

async function shutdownServer() {
  if (isShuttingDown || !serverHandle) return;
  isShuttingDown = true;
  try {
    await serverHandle.close();
  } catch {
    // ignore shutdown errors
  } finally {
    serverHandle = null;
  }
}

async function runSmokeTest() {
  try {
    const handle = await startEmbeddedServer();
    const [healthRes, coursesRes, htmlRes] = await Promise.all([
      fetch(`${handle.url}/api/health`),
      fetch(`${handle.url}/api/courses`),
      fetch(`${handle.url}/`),
    ]);
    const health = await healthRes.json();
    const courses = await coursesRes.json();
    const html = await htmlRes.text();

    const ok =
      healthRes.ok &&
      health.status === 'ready' &&
      coursesRes.ok &&
      Array.isArray(courses.courses) &&
      courses.courses.length > 0 &&
      htmlRes.ok &&
      html.includes('ExamStudio');

    console.log(
      JSON.stringify({
        smokeOk: ok,
        nodeVersion: process.versions.node,
        electronVersion: process.versions.electron,
        url: handle.url,
        healthStatus: health.status,
        courseCount: courses.courses?.length ?? 0,
        questionCount: courses.courses?.[0]?.questionCount ?? 0,
      }),
    );

    await shutdownServer();
    app.exit(ok ? 0 : 1);
  } catch (err) {
    console.error('[ExamStudio SmokeTest Error]', err);
    await shutdownServer();
    app.exit(1);
  }
}

async function createMainWindow() {
  const { iconPath } = resolveRuntimePaths();
  const handle = serverHandle || (await startEmbeddedServer());

  const win = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    title: 'ExamStudio 智能题库',
    backgroundColor: '#F6F9FA',
    autoHideMenuBar: true,
    show: false,
    icon: iconPath,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow = win;

  win.once('ready-to-show', () => {
    win.show();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isLocalServerUrl(url, handle.url)) {
      return { action: 'allow' };
    }
    shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!isLocalServerUrl(url, handle.url)) {
      event.preventDefault();
      shell.openExternal(url).catch(() => {});
    }
  });

  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  await win.loadURL(handle.url);
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  if (isSmokeTest) {
    await runSmokeTest();
    return;
  }
  try {
    await createMainWindow();
  } catch (err) {
    dialog.showErrorBox(
      'ExamStudio 启动失败',
      `本地服务初始化异常：\n${err instanceof Error ? err.message : String(err)}`,
    );
    await shutdownServer();
    app.quit();
  }
});

app.on('activate', () => {
  if (!isSmokeTest && BrowserWindow.getAllWindows().length === 0) {
    createMainWindow().catch(() => {});
  }
});

app.on('before-quit', () => {
  shutdownServer();
});

app.on('window-all-closed', async () => {
  await shutdownServer();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
