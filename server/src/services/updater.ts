import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { UpdateAsset, UpdateCheckResult } from '@shared/types';

export const GITEE_OWNER = 'CasKak';
export const GITEE_REPO = 'exam-studio';
export const GITEE_REPO_URL = `https://gitee.com/${GITEE_OWNER}/${GITEE_REPO}`;
export const GITEE_RELEASES_URL = `${GITEE_REPO_URL}/releases`;
export const GITEE_LATEST_RELEASE_API = `https://gitee.com/api/v5/repos/${GITEE_OWNER}/${GITEE_REPO}/releases/latest`;

const FALLBACK_VERSION = '1.0.2';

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

interface GiteeReleaseApiAsset {
  name?: string;
  browser_download_url?: string;
}

interface GiteeReleaseApiResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  created_at?: string;
  assets?: GiteeReleaseApiAsset[];
}

export async function checkForGiteeUpdates(options?: {
  currentVersion?: string;
  apiUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<UpdateCheckResult> {
  const currentVersion = normalizeVersion(options?.currentVersion || getCurrentAppVersion());
  const apiUrl = options?.apiUrl || GITEE_LATEST_RELEASE_API;
  const fetchImpl = options?.fetchImpl || fetch;
  const timeoutMs = options?.timeoutMs ?? 10000;
  const checkedAt = new Date().toISOString();

  try {
    const response = await fetchImpl(apiUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': `ExamStudio/${currentVersion}`,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (response.status === 404) {
      return {
        ok: true,
        currentVersion,
        latestVersion: currentVersion,
        hasUpdate: false,
        releaseUrl: GITEE_RELEASES_URL,
        repoUrl: GITEE_REPO_URL,
        checkedAt,
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        currentVersion,
        hasUpdate: false,
        releaseUrl: GITEE_RELEASES_URL,
        repoUrl: GITEE_REPO_URL,
        checkedAt,
        error: `更新服务返回异常状态（HTTP ${response.status}），请稍后重试或直接访问 Gitee 发行版页面。`,
      };
    }

    const data = (await response.json()) as GiteeReleaseApiResponse;
    const rawTag = String(data.tag_name || '').trim();
    const latestVersion = normalizeVersion(rawTag);

    if (!latestVersion) {
      return {
        ok: false,
        currentVersion,
        hasUpdate: false,
        releaseUrl: GITEE_RELEASES_URL,
        repoUrl: GITEE_REPO_URL,
        checkedAt,
        error: '未解析到有效的远端版本号，请直接前往 Gitee 发行版页面查看。',
      };
    }

    const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;
    const releaseUrl = rawTag
      ? `${GITEE_RELEASES_URL}/tag/${encodeURIComponent(rawTag)}`
      : GITEE_RELEASES_URL;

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

    return {
      ok: true,
      currentVersion,
      latestVersion,
      hasUpdate,
      releaseTitle: String(data.name || rawTag).trim(),
      releaseNotes: String(data.body || '').trim(),
      publishedAt: typeof data.created_at === 'string' ? data.created_at : undefined,
      releaseUrl,
      repoUrl: GITEE_REPO_URL,
      assets,
      checkedAt,
    };
  } catch {
    return {
      ok: false,
      currentVersion,
      hasUpdate: false,
      releaseUrl: GITEE_RELEASES_URL,
      repoUrl: GITEE_REPO_URL,
      checkedAt,
      error: '无法连接 Gitee 服务器，请检查网络连接后重试（离线模式下不影响正常刷题）。',
    };
  }
}
