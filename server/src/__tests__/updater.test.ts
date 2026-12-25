import { describe, expect, it } from 'vitest';
import { checkForGiteeUpdates, compareSemver, getCurrentAppVersion } from '../services/updater';

describe('Updater service (Semver comparison & Gitee release checking)', () => {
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

  it('detects available updates from Gitee latest release payload', async () => {
    const mockFetch = (async () =>
      new Response(
        JSON.stringify({
          tag_name: 'v1.2.0',
          name: 'ExamStudio v1.2.0',
          body: '## 新特性\n- 支持更多功能',
          created_at: '2026-12-26T10:00:00+08:00',
          assets: [
            {
              name: 'ExamStudio-Setup-1.2.0.exe.part1',
              browser_download_url: 'https://gitee.com/CasKak/exam-studio/releases/download/v1.2.0/ExamStudio-Setup-1.2.0.exe.part1',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    const res = await checkForGiteeUpdates({
      currentVersion: '1.0.2',
      fetchImpl: mockFetch,
    });

    expect(res.ok).toBe(true);
    expect(res.hasUpdate).toBe(true);
    expect(res.currentVersion).toBe('1.0.2');
    expect(res.latestVersion).toBe('1.2.0');
    expect(res.releaseTitle).toBe('ExamStudio v1.2.0');
    expect(res.releaseUrl).toBe('https://gitee.com/CasKak/exam-studio/releases/tag/v1.2.0');
    expect(res.assets?.length).toBe(1);
  });

  it('reports up-to-date when current version matches or exceeds latest tag', async () => {
    const mockFetch = (async () =>
      new Response(
        JSON.stringify({
          tag_name: 'v1.0.2',
          name: 'ExamStudio v1.0.2',
          body: 'Current release',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    const res = await checkForGiteeUpdates({
      currentVersion: '1.0.2',
      fetchImpl: mockFetch,
    });

    expect(res.ok).toBe(true);
    expect(res.hasUpdate).toBe(false);
    expect(res.latestVersion).toBe('1.0.2');
  });

  it('degrades gracefully when offline or network request fails', async () => {
    const mockFetch = (async () => {
      throw new Error('ECONNREFUSED');
    }) as typeof fetch;

    const res = await checkForGiteeUpdates({
      currentVersion: '1.0.2',
      fetchImpl: mockFetch,
    });

    expect(res.ok).toBe(false);
    expect(res.hasUpdate).toBe(false);
    expect(res.error).toContain('无法连接 Gitee 服务器');
  });
});
