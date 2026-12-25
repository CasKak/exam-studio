import { describe, expect, it } from 'vitest';
import {
  checkForGiteeUpdates,
  checkForUpdates,
  compareSemver,
  getCurrentAppVersion,
  GITEE_LATEST_RELEASE_API,
  GITHUB_LATEST_RELEASE_API,
} from '../services/updater';

describe('Updater service (Semver comparison & Independent Dual-source Gitee/GitHub checking)', () => {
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

  it('checks single source (Gitee) without fabricating GitHub tag links', async () => {
    const mockFetch = (async () =>
      new Response(
        JSON.stringify({
          tag_name: 'v1.2.0',
          name: 'ExamStudio v1.2.0',
          body: '## 新特性\n- 支持更多功能',
          created_at: '2026-12-26T10:00:00+08:00',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    const res = await checkForGiteeUpdates({
      currentVersion: '1.0.2',
      fetchImpl: mockFetch,
    });

    expect(res.ok).toBe(true);
    expect(res.source).toBe('gitee');
    expect(res.hasUpdate).toBe(true);
    expect(res.latestVersion).toBe('1.2.0');
    expect(res.sources.gitee?.releaseUrl).toBe('https://gitee.com/CasKak/exam-studio/releases/tag/v1.2.0');
    expect(res.sources.github).toBeUndefined();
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
    // Each source keeps its OWN actual version & real URL (no fabricated v1.1.0 link for Gitee!)
    expect(res.sources.gitee?.latestVersion).toBe('1.0.2');
    expect(res.sources.gitee?.hasUpdate).toBe(false);
    expect(res.sources.gitee?.releaseUrl).toBe('https://gitee.com/CasKak/exam-studio/releases/tag/v1.0.2');
    expect(res.sources.github?.latestVersion).toBe('1.1.0');
    expect(res.sources.github?.hasUpdate).toBe(true);
    expect(res.sources.github?.directExeUrl).toBe(
      'https://github.com/CasKak/exam-studio/releases/download/v1.1.0/ExamStudio-Setup-1.1.0.exe',
    );
  });

  it('succeeds via remaining source when one source fails in auto mode', async () => {
    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === GITHUB_LATEST_RELEASE_API) {
        throw new Error('ETIMEDOUT');
      }
      return new Response(
        JSON.stringify({
          tag_name: 'v1.0.3',
          name: 'ExamStudio v1.0.3',
          body: 'Gitee only reachable',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const res = await checkForUpdates({
      preferredSource: 'auto',
      currentVersion: '1.0.2',
      fetchImpl: mockFetch,
    });

    expect(res.ok).toBe(true);
    expect(res.source).toBe('gitee');
    expect(res.latestVersion).toBe('1.0.3');
    expect(res.hasUpdate).toBe(true);
    expect(res.versionsDiffer).toBe(false);
    expect(res.sources.gitee?.ok).toBe(true);
    expect(res.sources.github?.ok).toBe(false);
  });

  it('degrades gracefully when both Gitee and GitHub are unreachable', async () => {
    const mockFetch = (async () => {
      throw new Error('ECONNREFUSED');
    }) as typeof fetch;

    const res = await checkForUpdates({
      preferredSource: 'auto',
      currentVersion: '1.0.2',
      fetchImpl: mockFetch,
    });

    expect(res.ok).toBe(false);
    expect(res.hasUpdate).toBe(false);
    expect(res.sources.gitee?.ok).toBe(false);
    expect(res.sources.github?.ok).toBe(false);
    expect(res.error).toContain('Gitee');
    expect(res.error).toContain('GitHub');
  });
});
