import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  bootEmbeddedServerWithFallback,
  getBundleDir,
  readHotUpdateState,
  resolveBootCandidates,
  validateBundleDirectory,
  writeHotUpdateStateAtomic,
} from '../hotUpdateManager.mjs';

function sha256Upper(buf: Buffer | string): string {
  return crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();
}

function createValidBundleOnDisk(
  bundleDir: string,
  options: {
    version: string;
    minShellVersion: string;
    serverCode?: string;
    clientHtml?: string;
    seedJson?: string;
  },
): string {
  fs.mkdirSync(path.join(bundleDir, 'server'), { recursive: true });
  fs.mkdirSync(path.join(bundleDir, 'client'), { recursive: true });
  fs.mkdirSync(path.join(bundleDir, 'seed'), { recursive: true });

  const serverBuf = Buffer.from(
    options.serverCode ?? 'export async function startServer() { return { url: "http://127.0.0.1:0", close: async () => {} }; }\n',
    'utf8',
  );
  const clientBuf = Buffer.from(options.clientHtml ?? '<!doctype html><title>ExamStudio</title>', 'utf8');
  const seedBuf = Buffer.from(options.seedJson ?? '[]', 'utf8');

  fs.writeFileSync(path.join(bundleDir, 'server', 'index.mjs'), serverBuf);
  fs.writeFileSync(path.join(bundleDir, 'client', 'index.html'), clientBuf);
  fs.writeFileSync(path.join(bundleDir, 'seed', 'software_engineering.json'), seedBuf);

  const manifest = {
    schemaVersion: 1,
    appName: 'exam-studio',
    version: options.version,
    minShellVersion: options.minShellVersion,
    entry: 'server/index.mjs',
    clientDir: 'client',
    seedDir: 'seed',
    files: {
      'server/index.mjs': { size: serverBuf.length, sha256: sha256Upper(serverBuf) },
      'client/index.html': { size: clientBuf.length, sha256: sha256Upper(clientBuf) },
      'seed/software_engineering.json': { size: seedBuf.length, sha256: sha256Upper(seedBuf) },
    },
  };
  fs.writeFileSync(path.join(bundleDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  return bundleDir;
}

describe('electron/hotUpdateManager', () => {
  const tmpDirs: string[] = [];

  function makeTmpDir(prefix: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tmpDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (tmpDirs.length > 0) {
      fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
    }
  });

  describe('validateBundleDirectory', () => {
    it('accepts a valid bundle matching version and compatible minShellVersion', () => {
      const dir = makeTmpDir('exam-hot-val-');
      createValidBundleOnDisk(dir, { version: '1.1.2', minShellVersion: '1.1.0' });

      const res = validateBundleDirectory(dir, '1.1.2', '1.1.1');
      expect(res.ok).toBe(true);
      expect(res.version).toBe('1.1.2');
      expect(res.minShellVersion).toBe('1.1.0');
    });

    it('rejects missing manifest.json', () => {
      const dir = makeTmpDir('exam-hot-nomanifest-');
      const res = validateBundleDirectory(dir, '1.1.2', '1.1.1');
      expect(res.ok).toBe(false);
      expect(res.reason).toContain('manifest.json');
    });

    it('rejects version mismatch', () => {
      const dir = makeTmpDir('exam-hot-vermismatch-');
      createValidBundleOnDisk(dir, { version: '1.1.3', minShellVersion: '1.1.0' });

      const res = validateBundleDirectory(dir, '1.1.2', '1.1.1');
      expect(res.ok).toBe(false);
      expect(res.reason).toContain('版本不匹配');
    });

    it('rejects incompatible minShellVersion', () => {
      const dir = makeTmpDir('exam-hot-shellcompat-');
      createValidBundleOnDisk(dir, { version: '1.2.0', minShellVersion: '1.2.0' });

      const res = validateBundleDirectory(dir, '1.2.0', '1.1.1');
      expect(res.ok).toBe(false);
      expect(res.reason).toContain('外壳版本不兼容');
    });

    it('rejects tampered bundle file (content modified with same or different length)', () => {
      const dir = makeTmpDir('exam-hot-tamper-');
      createValidBundleOnDisk(dir, {
        version: '1.1.2',
        minShellVersion: '1.1.0',
        clientHtml: '<!doctype html><title>ExamStudio</title>',
      });

      // Same-length modification to test SHA256 check specifically
      fs.writeFileSync(
        path.join(dir, 'client', 'index.html'),
        '<!doctype html><title>EvilStudio</title>',
        'utf8',
      );
      const shaFail = validateBundleDirectory(dir, '1.1.2', '1.1.1');
      expect(shaFail.ok).toBe(false);
      expect(shaFail.reason).toContain('SHA256');

      // Different-length modification to test size check
      fs.writeFileSync(path.join(dir, 'client', 'index.html'), 'tampered', 'utf8');
      const sizeFail = validateBundleDirectory(dir, '1.1.2', '1.1.1');
      expect(sizeFail.ok).toBe(false);
      expect(sizeFail.reason).toContain('大小不一致');
    });
  });

  describe('resolveBootCandidates', () => {
    it('orders candidates by pending > active > previous > builtin', () => {
      const root = makeTmpDir('exam-hot-order-');
      const hotDir = path.join(root, 'hot-updates');
      const builtinPaths = {
        serverEntryPath: path.join(root, 'builtin', 'server.mjs'),
        clientDistDir: path.join(root, 'builtin', 'client'),
        seedDir: path.join(root, 'builtin', 'seed'),
      };

      createValidBundleOnDisk(getBundleDir(hotDir, '1.1.4'), { version: '1.1.4', minShellVersion: '1.1.0' });
      createValidBundleOnDisk(getBundleDir(hotDir, '1.1.3'), { version: '1.1.3', minShellVersion: '1.1.0' });
      createValidBundleOnDisk(getBundleDir(hotDir, '1.1.2'), { version: '1.1.2', minShellVersion: '1.1.0' });

      writeHotUpdateStateAtomic(hotDir, {
        activeVersion: '1.1.3',
        pendingVersion: '1.1.4',
        previousActiveVersion: '1.1.2',
        bootingVersion: null,
        bootAttempts: {},
        failedVersions: {},
      });

      const { candidates, warnings } = resolveBootCandidates({
        hotUpdateDir: hotDir,
        shellVersion: '1.1.1',
        builtinVersion: '1.1.1',
        builtinPaths,
        enableHotUpdates: true,
      });

      expect(warnings).toEqual([]);
      expect(candidates.map((c: { source: string; version: string }) => `${c.source}:${c.version}`)).toEqual([
        'hot_bundle:1.1.4',
        'hot_bundle:1.1.3',
        'hot_bundle:1.1.2',
        'builtin:1.1.1',
      ]);
    });

    it('invalidates hot bundles automatically when builtinVersion >= hotVersion', () => {
      const root = makeTmpDir('exam-hot-builtin-newer-');
      const hotDir = path.join(root, 'hot-updates');
      const builtinPaths = {
        serverEntryPath: path.join(root, 'builtin', 'server.mjs'),
        clientDistDir: path.join(root, 'builtin', 'client'),
        seedDir: path.join(root, 'builtin', 'seed'),
      };

      createValidBundleOnDisk(getBundleDir(hotDir, '1.1.2'), { version: '1.1.2', minShellVersion: '1.1.0' });
      createValidBundleOnDisk(getBundleDir(hotDir, '1.1.1'), { version: '1.1.1', minShellVersion: '1.1.0' });

      writeHotUpdateStateAtomic(hotDir, {
        activeVersion: '1.1.2',
        pendingVersion: '1.1.2',
        previousActiveVersion: '1.1.1',
        bootingVersion: null,
        bootAttempts: {},
        failedVersions: {},
      });

      const { candidates } = resolveBootCandidates({
        hotUpdateDir: hotDir,
        shellVersion: '1.1.2',
        builtinVersion: '1.1.2',
        builtinPaths,
        enableHotUpdates: true,
      });

      expect(candidates.map((c: { source: string; version: string }) => `${c.source}:${c.version}`)).toEqual([
        'builtin:1.1.2',
      ]);

      const updatedState = readHotUpdateState(hotDir);
      expect(updatedState.activeVersion).toBeNull();
      expect(updatedState.pendingVersion).toBeNull();
      expect(updatedState.previousActiveVersion).toBeNull();
    });
  });

  describe('bootEmbeddedServerWithFallback', () => {
    it('promotes pending bundle to activeVersion on healthy boot and prunes obsolete bundles', async () => {
      const root = makeTmpDir('exam-hot-boot-ok-');
      const hotDir = path.join(root, 'hot-updates');
      const builtinPaths = {
        serverEntryPath: path.join(root, 'builtin', 'server.mjs'),
        clientDistDir: path.join(root, 'builtin', 'client'),
        seedDir: path.join(root, 'builtin', 'seed'),
      };

      createValidBundleOnDisk(getBundleDir(hotDir, '1.1.2'), { version: '1.1.2', minShellVersion: '1.1.0' });
      createValidBundleOnDisk(getBundleDir(hotDir, '1.1.3'), { version: '1.1.3', minShellVersion: '1.1.0' });
      createValidBundleOnDisk(getBundleDir(hotDir, '1.1.4'), { version: '1.1.4', minShellVersion: '1.1.0' });

      writeHotUpdateStateAtomic(hotDir, {
        activeVersion: '1.1.3',
        pendingVersion: '1.1.4',
        previousActiveVersion: '1.1.2',
        bootingVersion: null,
        bootAttempts: {},
        failedVersions: {},
      });

      const startedOptions: Array<Record<string, unknown>> = [];
      const result = await bootEmbeddedServerWithFallback({
        hotUpdateDir: hotDir,
        shellVersion: '1.1.1',
        builtinVersion: '1.1.1',
        builtinPaths,
        enableHotUpdates: true,
        importModule: async () => ({
          startServer: async (opts: Record<string, unknown>) => {
            startedOptions.push(opts);
            return { url: 'http://127.0.0.1:43210', close: async () => {} };
          },
        }),
        healthCheck: async () => {},
      });

      expect(result.candidate.source).toBe('hot_bundle');
      expect(result.candidate.version).toBe('1.1.4');
      expect(result.fallbackNotice).toBeUndefined();
      expect(startedOptions).toHaveLength(1);

      const finalState = readHotUpdateState(hotDir);
      expect(finalState.activeVersion).toBe('1.1.4');
      expect(finalState.previousActiveVersion).toBe('1.1.3');
      expect(finalState.pendingVersion).toBeNull();
      expect(finalState.bootingVersion).toBeNull();
      expect(finalState.bootAttempts['1.1.4']).toBeUndefined();

      // Obsolete 1.1.2 pruned, 1.1.3 and 1.1.4 kept
      expect(fs.existsSync(getBundleDir(hotDir, '1.1.4'))).toBe(true);
      expect(fs.existsSync(getBundleDir(hotDir, '1.1.3'))).toBe(true);
      expect(fs.existsSync(getBundleDir(hotDir, '1.1.2'))).toBe(false);
    });

    it('circuit-breaks on health check failure and falls back to previous known-good bundle with fallbackNotice', async () => {
      const root = makeTmpDir('exam-hot-fallback-prev-');
      const hotDir = path.join(root, 'hot-updates');
      const builtinPaths = {
        serverEntryPath: path.join(root, 'builtin', 'server.mjs'),
        clientDistDir: path.join(root, 'builtin', 'client'),
        seedDir: path.join(root, 'builtin', 'seed'),
      };

      createValidBundleOnDisk(getBundleDir(hotDir, '1.1.3'), { version: '1.1.3', minShellVersion: '1.1.0' });
      createValidBundleOnDisk(getBundleDir(hotDir, '1.1.4'), { version: '1.1.4', minShellVersion: '1.1.0' });

      writeHotUpdateStateAtomic(hotDir, {
        activeVersion: '1.1.3',
        pendingVersion: '1.1.4',
        previousActiveVersion: null,
        bootingVersion: null,
        bootAttempts: {},
        failedVersions: {},
      });

      const closeSpy = vi.fn(async () => {});
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        const result = await bootEmbeddedServerWithFallback({
          hotUpdateDir: hotDir,
          shellVersion: '1.1.1',
          builtinVersion: '1.1.1',
          builtinPaths,
          enableHotUpdates: true,
          importModule: async () => ({
            startServer: async (opts: { runtimeMeta: { appVersion: string } }) => ({
              url: `http://127.0.0.1/${opts.runtimeMeta.appVersion}`,
              close: closeSpy,
            }),
          }),
          healthCheck: async (handle: { url: string }) => {
            if (handle.url.endsWith('/1.1.4')) {
              throw new Error('simulated health check failure');
            }
          },
        });

        expect(closeSpy).toHaveBeenCalledTimes(1);
        expect(result.candidate.source).toBe('hot_bundle');
        expect(result.candidate.version).toBe('1.1.3');
        expect(result.fallbackNotice).toBeTruthy();
        expect(result.fallbackNotice).toContain('1.1.3');

        const state = readHotUpdateState(hotDir);
        expect(state.activeVersion).toBe('1.1.3');
        expect(state.pendingVersion).toBeNull();
        expect(state.failedVersions['1.1.4']).toBeTruthy();
      } finally {
        errorSpy.mockRestore();
      }
    });

    it('falls back to builtin when hot bundle throws during boot and blacklists after MAX_BOOT_ATTEMPTS', async () => {
      const root = makeTmpDir('exam-hot-maxattempts-');
      const hotDir = path.join(root, 'hot-updates');
      const builtinPaths = {
        serverEntryPath: path.join(root, 'builtin', 'server.mjs'),
        clientDistDir: path.join(root, 'builtin', 'client'),
        seedDir: path.join(root, 'builtin', 'seed'),
      };

      createValidBundleOnDisk(getBundleDir(hotDir, '1.1.5'), { version: '1.1.5', minShellVersion: '1.1.0' });

      // Simulate 2 prior crashed boot attempts (>= MAX_BOOT_ATTEMPTS)
      writeHotUpdateStateAtomic(hotDir, {
        activeVersion: null,
        pendingVersion: '1.1.5',
        previousActiveVersion: null,
        bootingVersion: '1.1.5',
        bootAttempts: { '1.1.5': 2 },
        failedVersions: {},
      });

      const importMock = vi.fn(async () => ({
        startServer: async () => ({ url: 'http://127.0.0.1:45678', close: async () => {} }),
      }));

      const result = await bootEmbeddedServerWithFallback({
        hotUpdateDir: hotDir,
        shellVersion: '1.1.1',
        builtinVersion: '1.1.1',
        builtinPaths,
        enableHotUpdates: true,
        importModule: importMock,
        healthCheck: async () => {},
      });

      // Hot bundle was blacklisted before importModule was even called for it
      expect(importMock).toHaveBeenCalledTimes(1);
      expect(result.candidate.source).toBe('builtin');
      expect(result.candidate.version).toBe('1.1.1');
      expect(result.fallbackNotice).toBeTruthy();
      expect(result.fallbackNotice).toContain('熔断');

      const state = readHotUpdateState(hotDir);
      expect(state.failedVersions['1.1.5']).toBeTruthy();
      expect(state.pendingVersion).toBeNull();
      expect(state.bootingVersion).toBeNull();
    });
  });
});
