import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  SourceReleaseInfo,
  UpdateAsset,
  UpdateCheckResult,
  UpdateSource,
  UpdateSourcePreference,
} from '@shared/types';

export const REPO_OWNER = 'CasKak';
export const REPO_NAME = 'exam-studio';

export const GITEE_OWNER = REPO_OWNER;
export const GITEE_REPO = REPO_NAME;
export const GITEE_REPO_URL = `https://gitee.com/${REPO_OWNER}/${REPO_NAME}`;
export const GITEE_RELEASES_URL = `${GITEE_REPO_URL}/releases`;
export const GITEE_LATEST_RELEASE_API = `https://gitee.com/api/v5/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`;

export const GITHUB_REPO_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}`;
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases`;
export const GITHUB_LATEST_RELEASE_API = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`;

const FALLBACK_VERSION = '1.0.3';

let cachedVersion: string | null = null;

export function getCurrentAppVersion(): string {
  if (cachedVersion) return cachedVersion;

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(__dirname, '../../package.json'),
    path.resolve(__dirname, '../../../package.json'),
    path.resolve(process.cwd(), 'package.json'),
  ];

  for (const pkgPath of candidates) {
    try {
      if (!fs.existsSync(pkgPath)) continue;
      const raw = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { name?: string; version?: string };
      if (raw.name === 'exam-studio' && typeof raw.version === 'string' && raw.version.trim()) {
        cachedVersion = raw.version.trim();
        return cachedVersion;
      }
    } catch {
      // try next candidate
    }
  }

  cachedVersion = FALLBACK_VERSION;
  return cachedVersion;
}

export function normalizeVersion(raw: string): string {
  return String(raw || '').trim().replace(/^v/i, '');
}

/**
 * Compares two semver strings (e.g. "1.0.2" vs "v1.0.1").
 * Returns >0 if a > b, <0 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const cleanA = normalizeVersion(a);
  const cleanB = normalizeVersion(b);
  const [coreA, preA] = cleanA.split('-', 2);
  const [coreB, preB] = cleanB.split('-', 2);

  const partsA = coreA.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const partsB = coreB.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(partsA.length, partsB.length, 3);

  for (let i = 0; i < len; i++) {
    const numA = partsA[i] ?? 0;
    const numB = partsB[i] ?? 0;
    if (numA !== numB) return numA > numB ? 1 : -1;
  }

  // Release version > prerelease version (e.g. 1.0.0 > 1.0.0-beta.1)
  if (!preA && preB) return 1;
  if (preA && !preB) return -1;
  if (preA && preB) return preA.localeCompare(preB);
  return 0;
}

interface ReleaseApiAsset {
  name?: string;
  browser_download_url?: string;
}

interface ReleaseApiResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  created_at?: string;
  published_at?: string;
  html_url?: string;
  assets?: ReleaseApiAsset[];
}

async function fetchSourceRelease(
  source: UpdateSource,
  currentVersion: string,
  options?: {
    apiUrl?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  },
): Promise<SourceReleaseInfo> {
  const isGitHub = source === 'github';
  const apiUrl = options?.apiUrl || (isGitHub ? GITHUB_LATEST_RELEASE_API : GITEE_LATEST_RELEASE_API);
  const repoUrl = isGitHub ? GITHUB_REPO_URL : GITEE_REPO_URL;
  const releasesUrl = isGitHub ? GITHUB_RELEASES_URL : GITEE_RELEASES_URL;
  const sourceLabel = isGitHub ? 'GitHub' : 'Gitee';
  const fetchImpl = options?.fetchImpl || fetch;
  const timeoutMs = options?.timeoutMs ?? 6000;

  try {
    const response = await fetchImpl(apiUrl, {
      method: 'GET',
      headers: {
        Accept: isGitHub ? 'application/vnd.github+json' : 'application/json',
        'User-Agent': `ExamStudio/${currentVersion}`,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (response.status === 404) {
      return {
        source,
        ok: true,
        latestVersion: undefined,
        hasUpdate: false,
        releaseUrl: releasesUrl,
        repoUrl,
      };
    }

    if (!response.ok) {
      return {
        source,
        ok: false,
        hasUpdate: false,
        releaseUrl: releasesUrl,
        repoUrl,
        error: `${sourceLabel} 返回异常状态（HTTP ${response.status}）`,
      };
    }

    const data = (await response.json()) as ReleaseApiResponse;
    const rawTag = String(data.tag_name || '').trim();
    const latestVersion = normalizeVersion(rawTag);

    if (!latestVersion) {
      return {
        source,
        ok: false,
        hasUpdate: false,
        releaseUrl: releasesUrl,
        repoUrl,
        error: `未从 ${sourceLabel} 解析到有效版本号`,
      };
    }

    const assets: UpdateAsset[] = Array.isArray(data.assets)
      ? data.assets
          .filter(
            (a) =>
              typeof a?.name === 'string' &&
              a.name.trim() !== '' &&
              typeof a?.browser_download_url === 'string' &&
              /^https?:\/\//i.test(a.browser_download_url),
          )
          .map((a) => ({
            name: String(a.name).trim(),
            downloadUrl: String(a.browser_download_url).trim(),
          }))
      : [];

    const exeAsset = assets.find((a) => a.name.toLowerCase().endsWith('.exe'));
    const releaseUrl =
      isGitHub && typeof data.html_url === 'string' && /^https?:\/\//i.test(data.html_url)
        ? data.html_url
        : `${releasesUrl}/tag/${encodeURIComponent(rawTag)}`;

    return {
      source,
      ok: true,
      latestVersion,
      hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
      releaseTitle: String(data.name || rawTag).trim(),
      releaseNotes: String(data.body || '').trim(),
      publishedAt:
        typeof data.published_at === 'string'
          ? data.published_at
          : typeof data.created_at === 'string'
            ? data.created_at
            : undefined,
      releaseUrl,
      repoUrl,
      directExeUrl: exeAsset?.downloadUrl,
      assets,
    };
  } catch {
    return {
      source,
      ok: false,
      hasUpdate: false,
      releaseUrl: releasesUrl,
      repoUrl,
      error: `无法连接 ${sourceLabel} 服务器`,
    };
  }
}

function selectPrimarySource(
  checked: SourceReleaseInfo[],
): { primary?: SourceReleaseInfo; versionsDiffer: boolean } {
  const validWithVersion = checked.filter((s) => s.ok && Boolean(s.latestVersion));
  if (validWithVersion.length === 0) {
    const anyOk = checked.find((s) => s.ok);
    return { primary: anyOk, versionsDiffer: false };
  }

  let best = validWithVersion[0];
  let versionsDiffer = false;

  for (let i = 1; i < validWithVersion.length; i++) {
    const candidate = validWithVersion[i];
    const cmp = compareSemver(candidate.latestVersion!, best.latestVersion!);
    if (cmp !== 0) {
      versionsDiffer = true;
      if (cmp > 0) {
        best = candidate;
      }
    } else if (candidate.source === 'github' && candidate.directExeUrl && !best.directExeUrl) {
      // Same version on both sources: keep Gitee or GitHub (either works; prefer the one with richer notes/direct exe)
      if (!best.releaseNotes && candidate.releaseNotes) {
        best = candidate;
      }
    }
  }

  return { primary: best, versionsDiffer };
}

export async function checkForUpdates(options?: {
  preferredSource?: UpdateSourcePreference;
  currentVersion?: string;
  giteeApiUrl?: string;
  githubApiUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<UpdateCheckResult> {
  const currentVersion = normalizeVersion(options?.currentVersion || getCurrentAppVersion());
  const pref: UpdateSourcePreference = options?.preferredSource || 'auto';
  const checkedAt = new Date().toISOString();

  const sourcesToCheck: UpdateSource[] =
    pref === 'auto' ? ['gitee', 'github'] : [pref];

  const results = await Promise.all(
    sourcesToCheck.map((src) =>
      fetchSourceRelease(src, currentVersion, {
        apiUrl: src === 'github' ? options?.githubApiUrl : options?.giteeApiUrl,
        fetchImpl: options?.fetchImpl,
        timeoutMs: options?.timeoutMs,
      }),
    ),
  );

  const sourcesMap: Partial<Record<UpdateSource, SourceReleaseInfo>> = {};
  for (const r of results) {
    sourcesMap[r.source] = r;
  }

  const { primary, versionsDiffer } = selectPrimarySource(results);

  if (!primary) {
    const errParts = results
      .map((r) => r.error)
      .filter((e): e is string => Boolean(e));
    return {
      ok: false,
      currentVersion,
      hasUpdate: false,
      releaseUrl: pref === 'github' ? GITHUB_RELEASES_URL : GITEE_RELEASES_URL,
      repoUrl: pref === 'github' ? GITHUB_REPO_URL : GITEE_REPO_URL,
      giteeRepoUrl: GITEE_REPO_URL,
      githubRepoUrl: GITHUB_REPO_URL,
      sources: sourcesMap,
      checkedAt,
      error:
        errParts.length > 0
          ? `${errParts.join('；')}，请检查网络连接后重试（离线模式下不影响正常刷题）。`
          : '无法连接更新服务器，请检查网络连接后重试（离线模式下不影响正常刷题）。',
    };
  }

  return {
    ok: true,
    currentVersion,
    latestVersion: primary.latestVersion || currentVersion,
    hasUpdate: primary.hasUpdate,
    source: primary.source,
    versionsDiffer,
    releaseTitle: primary.releaseTitle,
    releaseNotes: primary.releaseNotes,
    publishedAt: primary.publishedAt,
    releaseUrl: primary.releaseUrl,
    repoUrl: primary.repoUrl,
    giteeRepoUrl: GITEE_REPO_URL,
    githubRepoUrl: GITHUB_REPO_URL,
    sources: sourcesMap,
    checkedAt,
  };
}

/** @deprecated Use checkForUpdates() */
export async function checkForGiteeUpdates(options?: {
  currentVersion?: string;
  apiUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<UpdateCheckResult> {
  return checkForUpdates({
    preferredSource: 'gitee',
    currentVersion: options?.currentVersion,
    giteeApiUrl: options?.apiUrl,
    fetchImpl: options?.fetchImpl,
    timeoutMs: options?.timeoutMs,
  });
}
