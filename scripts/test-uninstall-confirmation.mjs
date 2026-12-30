import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
import { DEFAULT_APP_SETTINGS } from '../shared/types.ts';

// Isolated Chromium profile and mocked API responses. Never call a real uninstall endpoint.
const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'examstudio-uninstall-ui-'));
const candidates = [
  process.env.EXAMSTUDIO_TEST_BROWSER,
  path.join(process.env['ProgramFiles(x86)'] ?? '', 'Microsoft/Edge/Application/msedge.exe'),
  path.join(process.env.ProgramFiles ?? '', 'Google/Chrome/Application/chrome.exe'),
].filter(Boolean);
let browserPath;
for (const candidate of candidates) {
  try { await fs.access(candidate); browserPath = candidate; break; } catch {}
}
assert.ok(browserPath, 'Set EXAMSTUDIO_TEST_BROWSER to a Chromium browser executable');
let server, browser, ws;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(fn) {
  for (let i = 0; i < 200; ++i) {
    try { const value = await fn(); if (value) return value; } catch {}
    await sleep(100);
  }
  throw new Error('Timed out waiting for isolated UI');
}
try {
  const mocks = {
    '/api/courses': { courses: [] },
    '/api/settings': { settings: DEFAULT_APP_SETTINGS, dataDir: 'SYNTHETIC_ONLY', dbPath: 'SYNTHETIC_ONLY', appVersion: 'test', runtimeMode: 'desktop' },
    '/api/settings/update-download-status': { status: { stage: 'idle' } },
    '/api/settings/uninstall-info': { supported: true, dataDir: 'SYNTHETIC_ONLY', userDataDir: 'SYNTHETIC_ONLY', cacheDirs: [], cleanupTargets: [] },
  };
  const uninstallRequests = [];
  server = await createServer({
    server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false },
    plugins: [{
      name: 'isolated-uninstall-fixtures',
      configureServer(devServer) {
        devServer.middlewares.use((req, res, next) => {
          const url = new URL(req.url, 'http://localhost');
          if (!url.pathname.startsWith('/api/')) return next();
          if (url.pathname === '/api/settings/uninstall') uninstallRequests.push(req.method);
          res.statusCode = req.method === 'GET' ? 200 : 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(mocks[url.pathname] ?? {}));
        });
      },
    }],
  });
  await server.listen();
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
  browser = spawn(browserPath, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
  ], { stdio: 'ignore', windowsHide: true });
  const port = await until(async () => Number((await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/)[0]));
  const tab = await until(async () => (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()).find((item) => item.type === 'page'));
  ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
  let nextId = 0;
  const pending = new Map();
  ws.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    const callback = pending.get(message.id);
    if (callback) { pending.delete(message.id); callback(message); }
  });
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, (message) => message.error ? reject(new Error(JSON.stringify(message.error))) : resolve(message.result));
    ws.send(JSON.stringify({ id, method, params }));
  });
  async function evaluate(expression) {
    const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
  await cdp('Page.navigate', { url: origin + '/settings' });
  const open = "Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='一键卸载 ExamStudio' && !b.disabled)";
  await until(() => evaluate('!!(' + open + ')'));
  await evaluate('(' + open + ').click()');
  const dialog = "document.querySelector('[role=dialog]')";
  await until(() => evaluate('!!' + dialog));
  const mode = (index) => dialog + ".querySelectorAll('input[name=uninstallMode]')[" + index + "]";
  const checkbox = dialog + ".querySelector('input[type=checkbox]')";
  const confirm = "Array.from(" + dialog + ".querySelectorAll('button')).find(b=>b.textContent.includes('确认'))";
  const state = () => evaluate('({deleteMode:' + mode(0) + '.checked, keepMode:' + mode(1) + '.checked, checked:' + checkbox + '.checked, enabled:!' + confirm + '.disabled})');
  const click = async (element) => { await evaluate(element + '.click()'); await sleep(60); };
  const initial = await state();
  await click(mode(1));
  await click(checkbox);
  const keepConfirmed = await state();
  await click(mode(0));
  const deleteAfterSwitch = await state();
  if (!(await state()).checked) await click(checkbox);
  const deleteConfirmed = await state();
  await click(mode(1));
  const keepAfterSwitch = await state();
  await click(dialog + ".querySelector('[aria-label=关闭弹窗]')");
  await click(open);
  const reopened = await state();
  assert.equal(uninstallRequests.length, 0, 'No uninstall API call is allowed');
  console.log(JSON.stringify({ initial, keepConfirmed, deleteAfterSwitch, deleteConfirmed, keepAfterSwitch, reopened }, null, 2));
  assert.deepEqual({ initial, keepConfirmed, deleteAfterSwitch, deleteConfirmed, keepAfterSwitch, reopened }, {
    initial: { deleteMode: false, keepMode: true, checked: false, enabled: false },
    keepConfirmed: { deleteMode: false, keepMode: true, checked: true, enabled: true },
    deleteAfterSwitch: { deleteMode: true, keepMode: false, checked: false, enabled: false },
    deleteConfirmed: { deleteMode: true, keepMode: false, checked: true, enabled: true },
    keepAfterSwitch: { deleteMode: false, keepMode: true, checked: false, enabled: false },
    reopened: { deleteMode: false, keepMode: true, checked: false, enabled: false },
  });
  console.log('PASS: default keep-data, confirmation invalidated in both directions and on reopen; zero uninstall API calls.');
} finally {
  ws?.close();
  if (browser && browser.exitCode === null) {
    browser.kill();
    await Promise.race([new Promise((resolve) => browser.once('exit', resolve)), sleep(1500)]);
  }
  await server?.close();
  // Only remove the fresh test-owned profile, never any existing browser or app data.
  const base = path.resolve(os.tmpdir());
  const resolved = path.resolve(profile);
  if (path.dirname(resolved) === base && path.basename(resolved).startsWith('examstudio-uninstall-ui-')) {
    await fs.rm(resolved, { recursive: true, force: true, maxRetries: 3, retryDelay: 250 }).catch(() => {});
  }
}
