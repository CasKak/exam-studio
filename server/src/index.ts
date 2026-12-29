import type { AddressInfo } from 'node:net';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createApp } from './app';
import type { UpdaterRuntimeMeta } from './services/updater';

export interface StartServerOptions {
  port?: number;
  host?: string;
  dataDir?: string;
  seedDir?: string;
  clientDistDir?: string;
  openBrowser?: boolean;
  onBeforeInstallUpdate?: (installerPath: string) => void;
  onApplyHotUpdate?: (bundleDir: string, version: string) => void;
  onBeforeUninstall?: () => void;
  updateFetchImpl?: typeof fetch;
  runtimeMeta?: UpdaterRuntimeMeta;
}

export interface RunningServer {
  url: string;
  port: number;
  close: () => Promise<void>;
}

function openUrlInBrowser(url: string): void {
  const platform = process.platform;
  const cmd =
    platform === 'win32'
      ? `start "" "${url}"`
      : platform === 'darwin'
        ? `open "${url}"`
        : `xdg-open "${url}"`;
  exec(cmd, () => {
    // ignore browser launch errors in headless environments
  });
}

function parsePort(raw: string | number | undefined): number {
  if (raw === undefined || raw === '') return 3456;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 65535) {
    throw new RangeError(`无效端口配置 EXAM_STUDIO_PORT="${raw}"，端口必须为 0–65535 的整数。`);
  }
  return n;
}

export async function startServer(options?: StartServerOptions): Promise<RunningServer> {
  const host = options?.host || process.env.EXAM_STUDIO_HOST || '127.0.0.1';
  const port = parsePort(options?.port !== undefined ? options.port : process.env.EXAM_STUDIO_PORT);

  const { app, ctx } = createApp({
    dataDir: options?.dataDir,
    seedDir: options?.seedDir,
    clientDistDir: options?.clientDistDir,
    onBeforeInstallUpdate: options?.onBeforeInstallUpdate,
    onApplyHotUpdate: options?.onApplyHotUpdate,
    onBeforeUninstall: options?.onBeforeUninstall,
    updateFetchImpl: options?.updateFetchImpl,
    runtimeMeta: options?.runtimeMeta,
  });

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve, reject) => {
    const s = app.listen(port, host, () => resolve(s));
    s.on('error', reject);
  });

  const addr = server.address() as AddressInfo;
  const actualPort = addr.port;
  const url = `http://${host}:${actualPort}`;

  console.log(`[ExamStudio] Running at ${url}`);
  console.log(`[ExamStudio] Data dir: ${ctx.dataDir}`);

  const shouldOpen =
    options?.openBrowser ?? process.env.EXAM_STUDIO_OPEN_BROWSER === '1';
  if (shouldOpen) {
    openUrlInBrowser(url);
  }

  return {
    url,
    port: actualPort,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          ctx.close();
          resolve();
        });
      }),
  };
}

// Auto-start when invoked directly (node dist/server/index.mjs or tsx server/src/index.ts)
const isMain = (() => {
  if (!process.argv[1]) return false;
  const current = path.resolve(fileURLToPath(import.meta.url));
  const entry = path.resolve(process.argv[1]);
  return current === entry;
})();

if (isMain) {
  startServer().catch((err) => {
    console.error('[ExamStudio] Failed to start server:', err);
    process.exit(1);
  });
}
