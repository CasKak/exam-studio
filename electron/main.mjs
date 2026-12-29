import { app, BrowserWindow, dialog, net, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootEmbeddedServerWithFallback } from './hotUpdateManager.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let serverHandle = null;
let activeBootInfo = null;
let mainWindow = null;
let isShuttingDown = false;

const isSmokeTest = process.env.EXAM_STUDIO_ELECTRON_SMOKE_TEST === '1';
const isHotRelaunch = process.argv.includes('--hot-relaunch');

function readShellPackageMeta() {
  const pkgPath = path.resolve(__dirname, '../package.json');
  try {
    const raw = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const version = typeof raw?.version === 'string' && raw.version.trim() ? raw.version.trim() : app.getVersion();
    const minShellVersion =
      typeof raw?.examStudio?.minShellVersion === 'string' && raw.examStudio.minShellVersion.trim()
        ? raw.examStudio.minShellVersion.trim()
        : version;
    return { version, minShellVersion };
  } catch {
    const fallback = app.getVersion() || '1.1.2';
    return { version: fallback, minShellVersion: fallback };
  }
}

function acquireSingleInstanceLock() {
  if (isSmokeTest) return true;
  if (app.requestSingleInstanceLock()) return true;
  // During hot-update relaunch on Windows, the exiting process may still be releasing the mutex briefly.
  if (isHotRelaunch) {
    const deadline = Date.now() + 2500;
    while (Date.now() < deadline) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 120);
      if (app.requestSingleInstanceLock()) return true;
    }
  }
  return false;
}

const gotLock = acquireSingleInstanceLock();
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
  const serverEntryPath = path.resolve(__dirname, '../dist/server/index.mjs');

  // Packaged desktop installations always support hot updates in userData.
  // In local unpackaged dev (`npm run desktop`), enable hot updates only when EXAM_STUDIO_HOT_UPDATE_DIR is explicitly set.
  const enableHotUpdates = app.isPackaged || Boolean(process.env.EXAM_STUDIO_HOT_UPDATE_DIR);
  const hotUpdateDir =
    process.env.EXAM_STUDIO_HOT_UPDATE_DIR ||
    path.join(app.getPath('userData'), 'hot-updates');

  return {
    dataDir,
    seedDir,
    clientDistDir,
    iconPath,
    serverEntryPath,
    enableHotUpdates,
    hotUpdateDir,
  };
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

async function relaunchForHotUpdate() {
  await shutdownServer();
  try {
    app.releaseSingleInstanceLock();
  } catch {
    // ignore
  }
  const cleanArgs = process.argv.slice(1).filter((a) => a !== '--hot-relaunch');
  app.relaunch({ args: [...cleanArgs, '--hot-relaunch'] });
  app.exit(0);
}

async function startEmbeddedServer() {
  const {
    dataDir,
    seedDir,
    clientDistDir,
    serverEntryPath,
    enableHotUpdates,
    hotUpdateDir,
  } = resolveRuntimePaths();
  const shellMeta = readShellPackageMeta();

  process.env.EXAM_STUDIO_DATA_DIR = dataDir;
  process.env.EXAM_STUDIO_SEED_DIR = seedDir;
  process.env.EXAM_STUDIO_CLIENT_DIST_DIR = clientDistDir;
  process.env.EXAM_STUDIO_PORT = '0';
  process.env.EXAM_STUDIO_OPEN_BROWSER = '0';

  const bootResult = await bootEmbeddedServerWithFallback({
    hotUpdateDir,
    shellVersion: shellMeta.version,
    builtinVersion: shellMeta.version,
    enableHotUpdates,
    shellAnchorUrl: import.meta.url,
    builtinPaths: {
      serverEntryPath,
      clientDistDir,
      seedDir,
    },
    startServerBaseOptions: {
      host: '127.0.0.1',
      port: 0,
      dataDir,
      openBrowser: false,
      updateFetchImpl: (input, init) => net.fetch(input, init),
      onBeforeInstallUpdate: async () => {
        await shutdownServer();
        app.quit();
      },
      onBeforeUninstall: async () => {
        await shutdownServer();
        try {
          app.releaseSingleInstanceLock();
        } catch {
          // ignore
        }
        app.quit();
      },
      onApplyHotUpdate: async () => {
        await relaunchForHotUpdate();
      },
    },
  });

  serverHandle = bootResult.handle;
  activeBootInfo = bootResult;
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
    const [healthRes, coursesRes, settingsRes, htmlRes] = await Promise.all([
      fetch(`${handle.url}/api/health`),
      fetch(`${handle.url}/api/courses`),
      fetch(`${handle.url}/api/settings`),
      fetch(`${handle.url}/`),
    ]);
    const health = await healthRes.json();
    const courses = await coursesRes.json();
    const settingsData = await settingsRes.json();
    const html = await htmlRes.text();

    const ok =
      healthRes.ok &&
      health.status === 'ready' &&
      coursesRes.ok &&
      Array.isArray(courses.courses) &&
      courses.courses.length > 0 &&
      settingsRes.ok &&
      htmlRes.ok &&
      html.includes('ExamStudio');

    console.log(
      JSON.stringify({
        smokeOk: ok,
        nodeVersion: process.versions.node,
        electronVersion: process.versions.electron,
        url: handle.url,
        healthStatus: health.status,
        appVersion: settingsData.appVersion,
        shellVersion: settingsData.shellVersion,
        bundleSource: activeBootInfo?.candidate?.source,
        fallbackNotice: activeBootInfo?.fallbackNotice ?? null,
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
