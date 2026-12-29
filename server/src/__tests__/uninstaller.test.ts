import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import {
  buildUninstallHelperScript,
  isSafeCleanupDir,
  resetUninstallStateForTest,
  resolveUninstallInfo,
  triggerOneClickUninstall,
  UTF8_BOM,
} from '../services/uninstaller';
import { resetUpdaterRuntimeMetaForTest } from '../services/updater';

const SAMPLE_ENV: NodeJS.ProcessEnv = {
  SystemRoot: 'C:\\Windows',
  WINDIR: 'C:\\Windows',
  ProgramFiles: 'C:\\Program Files',
  'ProgramFiles(x86)': 'C:\\Program Files (x86)',
  ProgramData: 'C:\\ProgramData',
  USERPROFILE: 'C:\\Users\\小明',
  APPDATA: 'C:\\Users\\小明\\AppData\\Roaming',
  LOCALAPPDATA: 'C:\\Users\\小明\\AppData\\Local',
  TEMP: 'C:\\Users\\小明\\AppData\\Local\\Temp',
  TMP: 'C:\\Users\\小明\\AppData\\Local\\Temp',
};

const SAMPLE_TMP = 'C:\\Users\\小明\\AppData\\Local\\Temp';
const SAMPLE_INSTALL_DIR = 'C:\\Users\\小明\\AppData\\Local\\Programs\\exam-studio';
const SAMPLE_EXEC = `${SAMPLE_INSTALL_DIR}\\ExamStudio 智能题库.exe`;
const SAMPLE_UNINSTALLER = `${SAMPLE_INSTALL_DIR}\\Uninstall ExamStudio 智能题库.exe`;

describe('Uninstaller service (detection, path safety, PowerShell helper & API)', () => {
  const tmpDirs: string[] = [];

  afterEach(() => {
    resetUninstallStateForTest();
    resetUpdaterRuntimeMetaForTest();
    while (tmpDirs.length > 0) {
      fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
    }
  });

  describe('resolveUninstallInfo', () => {
    it('reports unsupported on non-Windows platforms', () => {
      const info = resolveUninstallInfo({
        platform: 'darwin',
        runtimeMode: 'desktop',
        execPath: '/Applications/ExamStudio.app/Contents/MacOS/ExamStudio',
        env: SAMPLE_ENV,
        tmpDir: SAMPLE_TMP,
      });
      expect(info.supported).toBe(false);
      expect(info.reason).toBe('not_windows');
    });

    it('reports unsupported in web / local workspace mode', () => {
      const info = resolveUninstallInfo({
        platform: 'win32',
        runtimeMode: 'web',
        execPath: SAMPLE_EXEC,
        env: SAMPLE_ENV,
        tmpDir: SAMPLE_TMP,
      });
      expect(info.supported).toBe(false);
      expect(info.reason).toBe('not_desktop_shell');
      expect(info.reasonMessage).toContain('网页/本地工作区模式');
    });

    it('reports unsupported when running via dev electron.exe or node.exe', () => {
      const info = resolveUninstallInfo({
        platform: 'win32',
        runtimeMode: 'desktop',
        execPath: 'F:\\project\\node_modules\\electron\\dist\\electron.exe',
        env: SAMPLE_ENV,
        tmpDir: SAMPLE_TMP,
      });
      expect(info.supported).toBe(false);
      expect(info.reason).toBe('dev_runtime');
    });

    it('reports unsupported when Uninstall*.exe is missing (portable / unpacked build)', () => {
      const info = resolveUninstallInfo({
        platform: 'win32',
        runtimeMode: 'desktop',
        execPath: SAMPLE_EXEC,
        env: SAMPLE_ENV,
        tmpDir: SAMPLE_TMP,
        existsSync: () => false,
        readdirSync: () => ['ExamStudio 智能题库.exe', 'resources'],
      });
      expect(info.supported).toBe(false);
      expect(info.reason).toBe('uninstaller_not_found');
    });

    it('detects installed NSIS desktop app and returns transparent cleanup inventory', () => {
      const info = resolveUninstallInfo({
        platform: 'win32',
        runtimeMode: 'desktop',
        execPath: SAMPLE_EXEC,
        dataDir: 'C:\\Users\\小明\\AppData\\Roaming\\exam-studio\\data',
        env: SAMPLE_ENV,
        tmpDir: SAMPLE_TMP,
        existsSync: (p) => p === SAMPLE_UNINSTALLER,
        readdirSync: () => [],
      });

      expect(info.supported).toBe(true);
      expect(info.installDir).toBe(SAMPLE_INSTALL_DIR);
      expect(info.uninstallerPath).toBe(SAMPLE_UNINSTALLER);
      expect(info.userDataDir).toBe('C:\\Users\\小明\\AppData\\Roaming\\exam-studio');
      expect(info.cacheDirs).toEqual([
        'C:\\Users\\小明\\AppData\\Local\\exam-studio-updater',
        'C:\\Users\\小明\\AppData\\Local\\Temp\\exam-studio-updates',
      ]);
      expect(info.cleanupTargets.map((t) => t.id)).toEqual([
        'install_dir',
        'shortcuts_registry',
        'cache_dirs',
        'user_data',
      ]);
    });

    it('falls back to scanning directory for Uninstall*.exe if product name changed', () => {
      const altUninstaller = `${SAMPLE_INSTALL_DIR}\\Uninstall ExamStudio.exe`;
      const info = resolveUninstallInfo({
        platform: 'win32',
        runtimeMode: 'desktop',
        execPath: SAMPLE_EXEC,
        env: SAMPLE_ENV,
        tmpDir: SAMPLE_TMP,
        existsSync: (p) => p === altUninstaller,
        readdirSync: () => ['ExamStudio 智能题库.exe', 'Uninstall ExamStudio.exe'],
      });
      expect(info.supported).toBe(true);
      expect(info.uninstallerPath).toBe(altUninstaller);
    });
  });

  describe('isSafeCleanupDir', () => {
    it('blocks dangerous roots, system folders, and unrelated directories', () => {
      expect(isSafeCleanupDir('C:\\', 'install', SAMPLE_ENV, SAMPLE_TMP)).toBe(false);
      expect(isSafeCleanupDir('D:\\', 'install', SAMPLE_ENV, SAMPLE_TMP)).toBe(false);
      expect(isSafeCleanupDir('C:\\Windows', 'install', SAMPLE_ENV, SAMPLE_TMP)).toBe(false);
      expect(isSafeCleanupDir('C:\\Windows\\System32', 'install', SAMPLE_ENV, SAMPLE_TMP)).toBe(false);
      expect(isSafeCleanupDir('C:\\Program Files', 'install', SAMPLE_ENV, SAMPLE_TMP)).toBe(false);
      expect(isSafeCleanupDir('C:\\Users\\小明', 'install', SAMPLE_ENV, SAMPLE_TMP)).toBe(false);
      expect(isSafeCleanupDir('C:\\Users\\小明\\Desktop', 'install', SAMPLE_ENV, SAMPLE_TMP)).toBe(false);
      expect(isSafeCleanupDir('C:\\Users\\小明\\AppData\\Roaming', 'user_data', SAMPLE_ENV, SAMPLE_TMP)).toBe(false);
      expect(isSafeCleanupDir('C:\\Users\\小明\\AppData\\Roaming\\other-app', 'user_data', SAMPLE_ENV, SAMPLE_TMP)).toBe(false);
      expect(isSafeCleanupDir('C:\\Users\\小明\\AppData\\Local\\Temp', 'update_temp', SAMPLE_ENV, SAMPLE_TMP)).toBe(false);
      expect(isSafeCleanupDir('D:\\MyWorkspace\\data', 'custom_data', SAMPLE_ENV, SAMPLE_TMP)).toBe(false);
      expect(isSafeCleanupDir('relative\\path', 'install', SAMPLE_ENV, SAMPLE_TMP)).toBe(false);
    });

    it('accepts valid ExamStudio install, userData, updater, and temp cache paths', () => {
      expect(isSafeCleanupDir(SAMPLE_INSTALL_DIR, 'install', SAMPLE_ENV, SAMPLE_TMP)).toBe(true);
      expect(isSafeCleanupDir('D:\\ExamStudio', 'install', SAMPLE_ENV, SAMPLE_TMP)).toBe(true);
      expect(
        isSafeCleanupDir('C:\\Users\\小明\\AppData\\Roaming\\exam-studio', 'user_data', SAMPLE_ENV, SAMPLE_TMP),
      ).toBe(true);
      expect(
        isSafeCleanupDir('C:\\Users\\小明\\AppData\\Local\\exam-studio-updater', 'updater_local', SAMPLE_ENV, SAMPLE_TMP),
      ).toBe(true);
      expect(
        isSafeCleanupDir('C:\\Users\\小明\\AppData\\Local\\Temp\\exam-studio-updates', 'update_temp', SAMPLE_ENV, SAMPLE_TMP),
      ).toBe(true);
      expect(
        isSafeCleanupDir('D:\\Custom\\exam-studio\\data', 'custom_data', SAMPLE_ENV, SAMPLE_TMP),
      ).toBe(true);
    });
  });

  describe('buildUninstallHelperScript', () => {
    it('escapes Chinese paths and single quotes properly and includes /S + --delete-app-data', () => {
      const script = buildUninstallHelperScript({
        parentPid: 12345,
        installDir: "C:\\Users\\O'Brien\\AppData\\Local\\Programs\\exam-studio",
        uninstallerPath: "C:\\Users\\O'Brien\\AppData\\Local\\Programs\\exam-studio\\Uninstall ExamStudio 智能题库.exe",
        deleteUserData: true,
        userDataDir: "C:\\Users\\O'Brien\\AppData\\Roaming\\exam-studio",
        cacheDirs: [
          "C:\\Users\\O'Brien\\AppData\\Local\\exam-studio-updater",
          "C:\\Users\\O'Brien\\AppData\\Local\\Temp\\exam-studio-updates",
        ],
      });

      expect(script).toContain('$parentPid = 12345');
      expect(script).toContain("'C:\\Users\\O''Brien\\AppData\\Local\\Programs\\exam-studio'");
      expect(script).toContain('Uninstall ExamStudio 智能题库.exe');
      expect(script).toContain('$deleteUserData = $true');
      expect(script).toContain("$uninstallArgs = @('/S')");
      expect(script).toContain("$uninstallArgs += '--delete-app-data'");
      expect(script).toContain("Get-Process -Name 'Au_'");
      expect(script).toContain('Remove-Item -LiteralPath $PSCommandPath -Force');
      expect(script).toContain('ExamStudio 智能题库 已卸载完成');
    });

    it('sets $deleteUserData = $false when user chooses to keep local data', () => {
      const script = buildUninstallHelperScript({
        parentPid: 99,
        installDir: SAMPLE_INSTALL_DIR,
        uninstallerPath: SAMPLE_UNINSTALLER,
        deleteUserData: false,
        userDataDir: 'C:\\Users\\小明\\AppData\\Roaming\\exam-studio',
        cacheDirs: [],
      });

      expect(script).toContain('$deleteUserData = $false');
      expect(script).toContain('已按您的选择保留本地题库与做题记录');
    });
  });

  describe('triggerOneClickUninstall', () => {
    it('rejects requests without explicit confirmation', () => {
      const res = triggerOneClickUninstall({
        confirm: false,
        deleteUserData: true,
      });
      expect(res.ok).toBe(false);
      expect(res.error).toContain('勾选确认');
    });

    it('writes UTF-8 BOM script, launches detached powershell, schedules quit, and blocks duplicates', async () => {
      vi.useFakeTimers();
      try {
        let writtenPath = '';
        let writtenData = '';
        const unrefMock = vi.fn();
        const spawnMock = vi.fn(() => ({ unref: unrefMock })) as unknown as typeof import('node:child_process').spawn;
        const onBeforeQuit = vi.fn();

        const res = triggerOneClickUninstall({
          confirm: true,
          deleteUserData: true,
          dataDir: 'C:\\Users\\小明\\AppData\\Roaming\\exam-studio\\data',
          parentPid: 4242,
          quitDelayMs: 200,
          onBeforeQuit,
          resolveInfoOptions: {
            platform: 'win32',
            runtimeMode: 'desktop',
            execPath: SAMPLE_EXEC,
            env: SAMPLE_ENV,
            tmpDir: SAMPLE_TMP,
            existsSync: (p) => p === SAMPLE_UNINSTALLER,
            readdirSync: () => [],
          },
          writeFileSync: (filePath, data) => {
            writtenPath = filePath;
            writtenData = data;
          },
          spawnImpl: spawnMock,
        });

        expect(res.ok).toBe(true);
        expect(res.willQuit).toBe(true);
        expect(res.deleteUserData).toBe(true);
        expect(writtenPath).toMatch(/exam-studio-uninstall-.*\.ps1$/);
        expect(writtenData.startsWith(UTF8_BOM)).toBe(true);
        expect(writtenData).toContain('$parentPid = 4242');
        expect(spawnMock).toHaveBeenCalledTimes(1);
        const spawnArgs = (spawnMock as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
        expect(spawnArgs[1]).toContain('-WindowStyle');
        expect(spawnArgs[1]).toContain('Hidden');
        expect(spawnArgs[1]).toContain('-File');
        expect(spawnArgs[1]).toContain(writtenPath);
        expect(unrefMock).toHaveBeenCalledTimes(1);

        // Second concurrent call is blocked
        const dup = triggerOneClickUninstall({
          confirm: true,
          deleteUserData: true,
          resolveInfoOptions: {
            platform: 'win32',
            runtimeMode: 'desktop',
            execPath: SAMPLE_EXEC,
            env: SAMPLE_ENV,
            tmpDir: SAMPLE_TMP,
            existsSync: (p) => p === SAMPLE_UNINSTALLER,
            readdirSync: () => [],
          },
          writeFileSync: vi.fn(),
          spawnImpl: spawnMock,
        });
        expect(dup.ok).toBe(false);
        expect(dup.error).toContain('切勿重复点击');

        expect(onBeforeQuit).not.toHaveBeenCalled();
        vi.advanceTimersByTime(250);
        expect(onBeforeQuit).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('Settings API integration (/api/settings/uninstall*)', () => {
    it('serves GET /api/settings/uninstall-info and enforces validation on POST /api/settings/uninstall', async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exam-uninst-api-'));
      tmpDirs.push(tmpDir);
      const { app, ctx } = createApp({ dataDir: tmpDir, skipAutoSeed: true });
      try {
        const infoRes = await request(app).get('/api/settings/uninstall-info');
        expect(infoRes.status).toBe(200);
        expect(infoRes.body.supported).toBe(false);
        expect(infoRes.body.reason).toBe('not_desktop_shell');
        expect(Array.isArray(infoRes.body.cleanupTargets)).toBe(true);

        const noConfirmRes = await request(app)
          .post('/api/settings/uninstall')
          .send({ deleteUserData: true, confirm: false });
        expect(noConfirmRes.status).toBe(400);
        expect(noConfirmRes.body.ok).toBe(false);
        expect(noConfirmRes.body.error).toContain('勾选确认');

        const unsupportedRes = await request(app)
          .post('/api/settings/uninstall')
          .send({ deleteUserData: true, confirm: true });
        expect(unsupportedRes.status).toBe(400);
        expect(unsupportedRes.body.ok).toBe(false);
      } finally {
        ctx.close();
      }
    });
  });
});
