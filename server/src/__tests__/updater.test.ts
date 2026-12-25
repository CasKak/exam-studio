import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkForGiteeUpdates,
  checkForUpdates,
  compareSemver,
  extractExpectedSha256,
  getCurrentAppVersion,
  GITEE_LATEST_RELEASE_API,
  GITHUB_LATEST_RELEASE_API,
  isAllowedDownloadUrl,
  resetUpdateDownloadStateForTest,
  resolveInstallablePlan,
  startInAppUpdateDownload,
  waitForActiveDownloadJob,
} from '../services/updater';

function makeStreamResponse(buf: Buffer, includeContentLength = true): Response {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(buf));
      controller.close();
    },
  });
  const headers: Record<string, string> = { 'Content-Type': 'application/octet-stream' };
  if (includeContentLength) headers['Content-Length'] = String(buf.byteLength);
  return new Response(stream, { status: 200, headers });
}

describe('Updater service (Semver, Dual-source checking & In-app auto download/merge/verify)', () => {
  const tmpDirs: string[] = [];

  afterEach(() => {
    resetUpdateDownloadStateForTest();
    while (tmpDirs.length > 0) {
      const dir = tmpDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('compares semantic versions accurately with or without v prefix', () => {
    expect(compareSemver('1.0.2', '1.0.1')).toBeGreaterThan(0);
    expect(compareSemver('v1.10.0', 'v1.2.9')).toBeGreaterThan(0);
    expect(compareSemver('v1.0.2', '1.0.2')).toBe(0);
    expect(compareSemver('1.0.1', '1.0.2')).toBeLessThan(0);
    expect(compareSemver('1.0.2', '1.0.2-beta.1')).toBeGreaterThan(0);
  });

  it('reads current app version from package.json', () => {
    const v = getCurrentAppVersion();
    expect(v).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('validates allowed HTTPS release hosts and parses expected SHA256 from release notes', () => {
    expect(isAllowedDownloadUrl('https://gitee.com/CasKak/exam-studio/releases/download/v1.0.3/a.part1')).toBe(true);
    expect(isAllowedDownloadUrl('https://foruda.gitee.com/attach_file/123/a.part1')).toBe(true);
    expect(isAllowedDownloadUrl('https://github.com/CasKak/exam-studio/releases/download/v1.0.3/a.exe')).toBe(true);
    expect(isAllowedDownloadUrl('https://objects.githubusercontent.com/file.exe')).toBe(true);
    expect(isAllowedDownloadUrl('http://github.com/file.exe')).toBe(false);
    expect(isAllowedDownloadUrl('https://evil.example.com/file.exe')).toBe(false);

    const sha = '25C7616FB5AA9F8F0F515F4DB05228391E87846A1081FCEC8B86A680D08E093B';
    const partSha = '23B4A24B0098704451934B70A041F535259C9B773C07A190C16F548619245087';
    const notes = [
      '### 文件校验（SHA256）',
      `- 合并后安装包 \`ExamStudio-Setup-1.0.3.exe\` (110.55 MB)：\`${sha}\``,
      `- \`ExamStudio-Setup-1.0.3.exe.part1\` (40.00 MB)：\`${partSha}\``,
    ].join('\n');

    expect(extractExpectedSha256(notes, 'ExamStudio-Setup-1.0.3.exe')).toBe(sha);
  });

  it('resolves contiguous split parts in numerical order', () => {
    const plan = resolveInstallablePlan([
      { name: 'ExamStudio-Setup-1.0.3.exe.part3', downloadUrl: 'https://gitee.com/a/p3' },
      { name: 'merge.bat', downloadUrl: 'https://gitee.com/a/merge.bat' },
      { name: 'ExamStudio-Setup-1.0.3.exe.part1', downloadUrl: 'https://gitee.com/a/p1' },
      { name: 'ExamStudio-Setup-1.0.3.exe.part2', downloadUrl: 'https://gitee.com/a/p2' },
    ]);
    expect(plan).not.toBeNull();
    expect(plan?.mode).toBe('split_parts');
    expect(plan?.fileName).toBe('ExamStudio-Setup-1.0.3.exe');
    expect(plan?.assets.map((a) => a.name)).toEqual([
      'ExamStudio-Setup-1.0.3.exe.part1',
      'ExamStudio-Setup-1.0.3.exe.part2',
      'ExamStudio-Setup-1.0.3.exe.part3',
    ]);
  });

  it('checks both sources in auto mode, picks highest version, flags version drift, and preserves each source real URL', async () => {
    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === GITEE_LATEST_RELEASE_API) {
        return new Response(
          JSON.stringify({
            tag_name: 'v1.0.2',
            name: 'ExamStudio v1.0.2',
            body: 'Gitee v1.0.2',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url === GITHUB_LATEST_RELEASE_API) {
        return new Response(
          JSON.stringify({
            tag_name: 'v1.1.0',
            name: 'ExamStudio v1.1.0',
            body: 'GitHub v1.1.0',
            published_at: '2026-12-27T08:00:00Z',
            html_url: 'https://github.com/CasKak/exam-studio/releases/tag/v1.1.0',
            assets: [
              {
                name: 'ExamStudio-Setup-1.1.0.exe',
                browser_download_url: 'https://github.com/CasKak/exam-studio/releases/download/v1.1.0/ExamStudio-Setup-1.1.0.exe',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof fetch;

    const res = await checkForUpdates({
      preferredSource: 'auto',
      currentVersion: '1.0.2',
      fetchImpl: mockFetch,
    });

    expect(res.ok).toBe(true);
    expect(res.source).toBe('github');
    expect(res.latestVersion).toBe('1.1.0');
    expect(res.hasUpdate).toBe(true);
    expect(res.versionsDiffer).toBe(true);
    expect(res.sources.gitee?.latestVersion).toBe('1.0.2');
    expect(res.sources.gitee?.releaseUrl).toBe('https://gitee.com/CasKak/exam-studio/releases/tag/v1.0.2');
    expect(res.sources.github?.latestVersion).toBe('1.1.0');
    expect(res.sources.github?.canInAppDownload).toBe(true);
  });

  it('downloads 3 split parts from Gitee in-app, auto-merges them, and passes SHA256 verification', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exam-studio-upd-split-'));
    tmpDirs.push(tmpDir);

    const p1 = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(1024, 0x11)]);
    const p2 = Buffer.alloc(1024, 0x22);
    const p3 = Buffer.alloc(512, 0x33);
    const fullExe = Buffer.concat([p1, p2, p3]);
    const expectedSha = crypto.createHash('sha256').update(fullExe).digest('hex').toUpperCase();

    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === GITEE_LATEST_RELEASE_API) {
        return new Response(
          JSON.stringify({
            tag_name: 'v1.0.4',
            name: 'ExamStudio v1.0.4',
            body: `- 合并后安装包 \`ExamStudio-Setup-1.0.4.exe\`：\`${expectedSha}\``,
            assets: [
              { name: 'ExamStudio-Setup-1.0.4.exe.part3', browser_download_url: 'https://gitee.com/dl/p3' },
              { name: 'ExamStudio-Setup-1.0.4.exe.part1', browser_download_url: 'https://gitee.com/dl/p1' },
              { name: 'ExamStudio-Setup-1.0.4.exe.part2', browser_download_url: 'https://gitee.com/dl/p2' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url === 'https://gitee.com/dl/p1') return makeStreamResponse(p1);
      if (url === 'https://gitee.com/dl/p2') return makeStreamResponse(p2);
      if (url === 'https://gitee.com/dl/p3') return makeStreamResponse(p3);
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof fetch;

    await startInAppUpdateDownload({
      source: 'gitee',
      updateDir: tmpDir,
      fetchImpl: mockFetch,
      currentVersion: '1.0.3',
      minExeBytes: 100,
    });

    const finalStatus = await waitForActiveDownloadJob();
    expect(finalStatus?.stage).toBe('ready');
    expect(finalStatus?.sha256Verified).toBe(true);
    expect(finalStatus?.actualSha256).toBe(expectedSha);
    expect(finalStatus?.installerPath).toBe(path.join(tmpDir, 'ExamStudio-Setup-1.0.4.exe'));
    expect(fs.readFileSync(finalStatus!.installerPath!).equals(fullExe)).toBe(true);
    // Temp part files cleaned up
    expect(fs.readdirSync(tmpDir)).toEqual(['ExamStudio-Setup-1.0.4.exe']);
  });

  it('rejects corrupted download when SHA256 mismatches and deletes temporary file', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exam-studio-upd-badsha-'));
    tmpDirs.push(tmpDir);

    const payload = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(1024, 0xaa)]);
    const wrongSha = '0'.repeat(64);

    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === GITHUB_LATEST_RELEASE_API) {
        return new Response(
          JSON.stringify({
            tag_name: 'v1.0.4',
            name: 'ExamStudio v1.0.4',
            body: `SHA256：\`${wrongSha}\``,
            assets: [
              { name: 'ExamStudio-Setup-1.0.4.exe', browser_download_url: 'https://github.com/dl/setup.exe' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url === 'https://github.com/dl/setup.exe') return makeStreamResponse(payload);
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof fetch;

    await startInAppUpdateDownload({
      source: 'github',
      updateDir: tmpDir,
      fetchImpl: mockFetch,
      currentVersion: '1.0.3',
      minExeBytes: 100,
    });

    const finalStatus = await waitForActiveDownloadJob();
    expect(finalStatus?.stage).toBe('error');
    expect(finalStatus?.error).toContain('SHA256');
    expect(fs.readdirSync(tmpDir)).toEqual([]);
  });

  it('falls back to rate-limit-free GitHub web release page when GitHub API returns HTTP 403', async () => {
    const expectedSha = 'F51FF9FAC66BF179B21703B352F4A89C6299B09A1F3F7FEC979004CA8AD4F56F';
    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === GITHUB_LATEST_RELEASE_API) {
        return new Response(JSON.stringify({ message: 'API rate limit exceeded' }), { status: 403 });
      }
      if (url === 'https://github.com/CasKak/exam-studio/releases/latest') {
        const res = new Response(
          `<html><head><title>Release ExamStudio v1.0.5 (Windows 桌面安装包) · CasKak/exam-studio · GitHub</title></head><body>ExamStudio-Setup-1.0.5.exe SHA256: ${expectedSha}</body></html>`,
          { status: 200, headers: { 'Content-Type': 'text/html' } },
        );
        Object.defineProperty(res, 'url', {
          value: 'https://github.com/CasKak/exam-studio/releases/tag/v1.0.5',
        });
        return res;
      }
      if (url === 'https://github.com/CasKak/exam-studio/releases/expanded_assets/v1.0.5') {
        return new Response(
          `<a href="/CasKak/exam-studio/releases/download/v1.0.5/ExamStudio-Setup-1.0.5.exe">ExamStudio-Setup-1.0.5.exe</a>`,
          { status: 200, headers: { 'Content-Type': 'text/html' } },
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as typeof fetch;

    const res = await checkForUpdates({
      preferredSource: 'github',
      currentVersion: '1.0.4',
      fetchImpl: mockFetch,
    });

    expect(res.ok).toBe(true);
    expect(res.source).toBe('github');
    expect(res.latestVersion).toBe('1.0.5');
    expect(res.hasUpdate).toBe(true);
    expect(res.sources.github?.canInAppDownload).toBe(true);
    expect(res.sources.github?.directExeUrl).toBe(
      'https://github.com/CasKak/exam-studio/releases/download/v1.0.5/ExamStudio-Setup-1.0.5.exe',
    );
    expect(res.sources.github?.expectedSha256).toBe(expectedSha);
  });

  it('degrades gracefully when offline', async () => {
    const mockFetch = (async () => {
      throw new Error('ECONNREFUSED');
    }) as typeof fetch;

    const res = await checkForGiteeUpdates({
      currentVersion: '1.0.3',
      fetchImpl: mockFetch,
    });
    expect(res.ok).toBe(false);
    expect(res.hasUpdate).toBe(false);
  });
});
