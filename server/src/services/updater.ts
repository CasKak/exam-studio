import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type {
  SourceReleaseInfo,
  UpdateAsset,
  UpdateCheckResult,
  UpdateDownloadStatus,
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

const FALLBACK_VERSION = '1.0.5';
const DEFAULT_UPDATE_DIR = path.join(os.tmpdir(), 'exam-studio-updates');

let defaultFetchImpl: typeof fetch = (...args) => globalThis.fetch(...args);

export function setDefaultUpdateFetchImpl(fn: typeof fetch): void {
  defaultFetchImpl = fn;
}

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

  if (!preA && preB) return 1;
  if (preA && !preB) return -1;
  if (preA && preB) return preA.localeCompare(preB);
  return 0;
}

export function isAllowedDownloadUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'gitee.com' ||
      host.endsWith('.gitee.com') ||
      host === 'github.com' ||
      host.endsWith('.github.com') ||
      host.endsWith('.githubusercontent.com')
    );
  } catch {
    return false;
  }
}

export function extractExpectedSha256(releaseNotes?: string, installerFileName?: string): string | undefined {
  if (!releaseNotes) return undefined;
  const lines = releaseNotes.split(/\r?\n/);

  // Prefer the line explicitly mentioning the target installer .exe (excluding .partN lines)
  if (installerFileName) {
    const lowerName = installerFileName.toLowerCase();
    for (const line of lines) {
      const lowerLine = line.toLowerCase();
      if (lowerLine.includes(lowerName) && !lowerLine.includes(`${lowerName}.part`)) {
        const m = line.match(/\b([a-fA-F0-9]{64})\b/);
        if (m) return m[1].toUpperCase();
      }
    }
  }

  // Fallback: line mentioning SHA256 + 64-char hex (not mentioning .part)
  for (const line of lines) {
    if (/\.part\d+/i.test(line)) continue;
    if (/sha256/i.test(line)) {
      const m = line.match(/\b([a-fA-F0-9]{64})\b/);
      if (m) return m[1].toUpperCase();
    }
  }

  return undefined;
}

export interface ResolvedInstallablePlan {
  mode: 'single_exe' | 'split_parts';
  fileName: string;
  assets: UpdateAsset[];
}

export function resolveInstallablePlan(assets?: UpdateAsset[]): ResolvedInstallablePlan | null {
  if (!Array.isArray(assets) || assets.length === 0) return null;

  // 1. Direct single .exe asset
  const singleExe = assets.find(
    (a) => a.name.toLowerCase().endsWith('.exe') && isAllowedDownloadUrl(a.downloadUrl),
  );
  if (singleExe) {
    return {
      mode: 'single_exe',
      fileName: path.basename(singleExe.name),
      assets: [singleExe],
    };
  }

  // 2. Contiguous split parts: <base>.exe.part1 .. <base>.exe.partN
  const partMap = new Map<string, Array<{ partNo: number; asset: UpdateAsset }>>();
  for (const a of assets) {
    const m = a.name.match(/^(.+\.exe)\.part(\d+)$/i);
    if (!m || !isAllowedDownloadUrl(a.downloadUrl)) continue;
    const baseName = path.basename(m[1]);
    const partNo = Number.parseInt(m[2], 10);
    if (!Number.isInteger(partNo) || partNo < 1) continue;
    const list = partMap.get(baseName) || [];
    list.push({ partNo, asset: a });
    partMap.set(baseName, list);
  }

  for (const [baseName, list] of partMap.entries()) {
    list.sort((x, y) => x.partNo - y.partNo);
    const isContiguous = list.length >= 2 && list.every((item, idx) => item.partNo === idx + 1);
    if (isContiguous) {
      return {
        mode: 'split_parts',
        fileName: baseName,
        assets: list.map((item) => item.asset),
      };
    }
  }

  return null;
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

async function fetchGitHubReleaseViaWeb(
  currentVersion: string,
  options?: {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  },
): Promise<SourceReleaseInfo | null> {
  const fetchImpl = options?.fetchImpl || defaultFetchImpl;
  const timeoutMs = options?.timeoutMs ?? 8000;
  const headers = {
    Accept: 'text/html,application/xhtml+xml',
    'User-Agent': `ExamStudio/${currentVersion}`,
  };

  try {
    const latestRes = await fetchImpl(`${GITHUB_RELEASES_URL}/latest`, {
      method: 'GET',
      redirect: 'follow',
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!latestRes.ok) return null;

    const finalUrl = latestRes.url || '';
    const tagMatch = finalUrl.match(/\/releases\/tag\/([^/?#]+)/);
    if (!tagMatch) {
      if (/\/releases\/?$/.test(finalUrl)) {
        return {
          source: 'github',
          ok: true,
          latestVersion: undefined,
          hasUpdate: false,
          releaseUrl: GITHUB_RELEASES_URL,
          repoUrl: GITHUB_REPO_URL,
        };
      }
      return null;
    }

    const rawTag = decodeURIComponent(tagMatch[1]);
    const latestVersion = normalizeVersion(rawTag);
    if (!latestVersion) return null;

    const pageHtml = await latestRes.text();
    const titleRaw = pageHtml.match(/<title>([^<]+)<\/title>/i)?.[1]?.trim() || rawTag;
    const releaseTitle =
      titleRaw
        .replace(/^Release\s+/i, '')
        .replace(/\s*·\s*[^·]+\s*·\s*GitHub\s*$/i, '')
        .trim() || rawTag;

    const assets: UpdateAsset[] = [];
    try {
      const expandedRes = await fetchImpl(
        `${GITHUB_RELEASES_URL}/expanded_assets/${encodeURIComponent(rawTag)}`,
        {
          method: 'GET',
          redirect: 'follow',
          headers,
          signal: AbortSignal.timeout(timeoutMs),
        },
      );
      if (expandedRes.ok) {
        const assetsHtml = await expandedRes.text();
        const re = new RegExp(
          `href="(\\/${REPO_OWNER}\\/${REPO_NAME}\\/releases\\/download\\/[^"]+)"`,
          'gi',
        );
        const seen = new Set<string>();
        for (const m of assetsHtml.matchAll(re)) {
          const fullUrl = `https://github.com${m[1]}`;
          if (seen.has(fullUrl)) continue;
          seen.add(fullUrl);
          const assetName = decodeURIComponent(path.posix.basename(m[1]));
          if (assetName) {
            assets.push({ name: assetName, downloadUrl: fullUrl });
          }
        }
      }
    } catch {
      // Expanded assets lookup is best-effort
    }

    const plan = resolveInstallablePlan(assets);
    const exeAsset = assets.find((a) => a.name.toLowerCase().endsWith('.exe'));

    let expectedSha256: string | undefined;
    if (plan?.fileName) {
      const escapedName = plan.fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const m = pageHtml.match(new RegExp(`${escapedName}[\\s\\S]{0,240}?\\b([a-fA-F0-9]{64})\\b`, 'i'));
      if (m) expectedSha256 = m[1].toUpperCase();
    }
    if (!expectedSha256) {
      const m = pageHtml.match(/SHA256[\s\S]{0,80}?\b([a-fA-F0-9]{64})\b/i);
      if (m) expectedSha256 = m[1].toUpperCase();
    }

    return {
      source: 'github',
      ok: true,
      latestVersion,
      hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
      releaseTitle,
      releaseUrl: finalUrl || `${GITHUB_RELEASES_URL}/tag/${encodeURIComponent(rawTag)}`,
      repoUrl: GITHUB_REPO_URL,
      directExeUrl: exeAsset?.downloadUrl,
      canInAppDownload: Boolean(plan),
      downloadMode: plan?.mode,
      partCount: plan?.assets.length,
      installerFileName: plan?.fileName,
      expectedSha256,
      assets,
    };
  } catch {
    return null;
  }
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
  const fetchImpl = options?.fetchImpl || defaultFetchImpl;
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
      // GitHub API enforces 60 req/hr per IP (often 403/429 behind shared VPN/NAT): fall back to rate-limit-free web endpoint
      if (isGitHub && (response.status === 403 || response.status === 429 || response.status >= 500)) {
        const webFallback = await fetchGitHubReleaseViaWeb(currentVersion, { fetchImpl, timeoutMs });
        if (webFallback) return webFallback;
      }
      return {
        source,
        ok: false,
        hasUpdate: false,
        releaseUrl: releasesUrl,
        repoUrl,
        error:
          isGitHub && (response.status === 403 || response.status === 429)
            ? 'GitHub API 访问频率受限（HTTP 403）且网页通道暂不可达'
            : `${sourceLabel} 返回异常状态（HTTP ${response.status}）`,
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

    const plan = resolveInstallablePlan(assets);
    const releaseNotes = String(data.body || '').trim();
    const expectedSha256 = extractExpectedSha256(releaseNotes, plan?.fileName);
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
      releaseNotes,
      publishedAt:
        typeof data.published_at === 'string'
          ? data.published_at
          : typeof data.created_at === 'string'
            ? data.created_at
            : undefined,
      releaseUrl,
      repoUrl,
      directExeUrl: exeAsset?.downloadUrl,
      canInAppDownload: Boolean(plan),
      downloadMode: plan?.mode,
      partCount: plan?.assets.length,
      installerFileName: plan?.fileName,
      expectedSha256,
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
    } else if (candidate.canInAppDownload && !best.canInAppDownload) {
      best = candidate;
    } else if (candidate.source === 'github' && candidate.directExeUrl && !best.directExeUrl) {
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

  const sourcesToCheck: UpdateSource[] = pref === 'auto' ? ['gitee', 'github'] : [pref];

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
    const errParts = results.map((r) => r.error).filter((e): e is string => Boolean(e));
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

// ============================================================
// In-App Streaming Update Downloader, Auto-Merger & Installer
// ============================================================

let downloadStatus: UpdateDownloadStatus = createIdleStatus();
let activeAbortController: AbortController | null = null;
let activeJobPromise: Promise<UpdateDownloadStatus> | null = null;

function createIdleStatus(): UpdateDownloadStatus {
  return {
    stage: 'idle',
    totalParts: 0,
    currentPart: 0,
    downloadedBytes: 0,
    totalBytes: null,
    percent: null,
    speedBytesPerSec: 0,
  };
}

export function getUpdateDownloadStatus(): UpdateDownloadStatus {
  return { ...downloadStatus };
}

export function resetUpdateDownloadStateForTest(): void {
  activeAbortController?.abort();
  activeAbortController = null;
  activeJobPromise = null;
  downloadStatus = createIdleStatus();
}

export function cancelUpdateDownload(): UpdateDownloadStatus {
  if (
    activeAbortController &&
    (downloadStatus.stage === 'downloading' ||
      downloadStatus.stage === 'merging' ||
      downloadStatus.stage === 'verifying')
  ) {
    activeAbortController.abort();
    downloadStatus = {
      ...downloadStatus,
      stage: 'cancelled',
      speedBytesPerSec: 0,
      message: '已取消下载更新。',
      finishedAt: new Date().toISOString(),
    };
  }
  return getUpdateDownloadStatus();
}

function safeUnlink(filePath: string): void {
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // ignore cleanup failure
  }
}

async function streamUrlToFile(
  url: string,
  destPath: string,
  options: {
    signal: AbortSignal;
    fetchImpl: typeof fetch;
    userAgent: string;
    stallTimeoutMs: number;
    onHeaders?: (contentLength: number | null) => void;
    onChunk: (chunk: Uint8Array) => void;
  },
): Promise<{ bytesWritten: number; contentLength: number | null }> {
  const response = await options.fetchImpl(url, {
    method: 'GET',
    redirect: 'follow',
    headers: { 'User-Agent': options.userAgent },
    signal: options.signal,
  });

  if (!response.ok) {
    throw new Error(`下载文件失败（HTTP ${response.status}）`);
  }
  if (!response.body) {
    throw new Error('下载响应体为空，无法读取安装包数据。');
  }

  const clHeader = response.headers.get('content-length');
  const contentLength = clHeader && /^\d+$/.test(clHeader) ? Number.parseInt(clHeader, 10) : null;
  options.onHeaders?.(contentLength);

  const writer = fs.createWriteStream(destPath);
  const reader = response.body.getReader();
  let bytesWritten = 0;

  try {
    while (true) {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const readPromise = reader.read();
      const stallPromise = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error('下载超时（长时间无数据返回），请检查网络后重试。'));
        }, options.stallTimeoutMs);
      });

      let result: ReadableStreamReadResult<Uint8Array>;
      try {
        result = await Promise.race([readPromise, stallPromise]);
      } finally {
        if (timer) clearTimeout(timer);
      }

      if (result.done) break;
      const chunk = result.value;
      if (!chunk || chunk.byteLength === 0) continue;

      bytesWritten += chunk.byteLength;
      options.onChunk(chunk);

      if (!writer.write(chunk)) {
        await new Promise<void>((resolve, reject) => {
          writer.once('drain', resolve);
          writer.once('error', reject);
        });
      }
    }

    await new Promise<void>((resolve, reject) => {
      writer.end((err?: Error | null) => (err ? reject(err) : resolve()));
    });

    return { bytesWritten, contentLength };
  } catch (err) {
    try {
      await reader.cancel();
    } catch {
      // ignore cancel errors
    }
    writer.destroy();
    safeUnlink(destPath);
    throw err;
  }
}

export async function startInAppUpdateDownload(options?: {
  source?: UpdateSourcePreference;
  updateDir?: string;
  fetchImpl?: typeof fetch;
  giteeApiUrl?: string;
  githubApiUrl?: string;
  currentVersion?: string;
  stallTimeoutMs?: number;
  minExeBytes?: number;
}): Promise<UpdateDownloadStatus> {
  if (
    activeJobPromise &&
    (downloadStatus.stage === 'downloading' ||
      downloadStatus.stage === 'merging' ||
      downloadStatus.stage === 'verifying')
  ) {
    return getUpdateDownloadStatus();
  }

  const fetchImpl = options?.fetchImpl || defaultFetchImpl;
  const currentVersion = normalizeVersion(options?.currentVersion || getCurrentAppVersion());
  const pref: UpdateSourcePreference = options?.source || 'auto';

  const check = await checkForUpdates({
    preferredSource: pref,
    currentVersion,
    giteeApiUrl: options?.giteeApiUrl,
    githubApiUrl: options?.githubApiUrl,
    fetchImpl,
  });

  if (!check.ok) {
    downloadStatus = {
      ...createIdleStatus(),
      stage: 'error',
      error: check.error || '检查远端版本失败，无法开始下载。',
      finishedAt: new Date().toISOString(),
    };
    return getUpdateDownloadStatus();
  }

  // Pick the target source: if explicit source requested, use it; else prefer the highest-version downloadable source
  let targetInfo: SourceReleaseInfo | undefined;
  if (pref === 'gitee' || pref === 'github') {
    targetInfo = check.sources[pref];
  } else {
    const candidates = (['gitee', 'github'] as const)
      .map((k) => check.sources[k])
      .filter((s): s is SourceReleaseInfo => Boolean(s && s.ok && s.canInAppDownload && s.latestVersion));
    candidates.sort((a, b) => {
      const cmp = compareSemver(b.latestVersion!, a.latestVersion!);
      if (cmp !== 0) return cmp;
      // Same version: prefer Gitee (faster in China) or whichever has directExeUrl
      return a.source === 'gitee' ? -1 : 1;
    });
    targetInfo = candidates[0];
  }

  if (!targetInfo || !targetInfo.ok) {
    downloadStatus = {
      ...createIdleStatus(),
      stage: 'error',
      error: targetInfo?.error || '所选更新源暂时不可用，请切换更新源或手动前往发行版下载。',
      finishedAt: new Date().toISOString(),
    };
    return getUpdateDownloadStatus();
  }

  const plan = resolveInstallablePlan(targetInfo.assets);
  if (!plan) {
    downloadStatus = {
      ...createIdleStatus(),
      stage: 'error',
      source: targetInfo.source,
      version: targetInfo.latestVersion,
      error: '该发行版未包含可自动下载的安装包附件，请手动前往发行版页面下载。',
      finishedAt: new Date().toISOString(),
    };
    return getUpdateDownloadStatus();
  }

  const updateDir = options?.updateDir || DEFAULT_UPDATE_DIR;
  fs.mkdirSync(updateDir, { recursive: true });

  const safeFileName = path.basename(plan.fileName);
  const finalExePath = path.join(updateDir, safeFileName);
  const tmpExePath = `${finalExePath}.downloading`;
  const expectedSha256 = targetInfo.expectedSha256;
  const minExeBytes = options?.minExeBytes ?? 1024 * 1024;
  const stallTimeoutMs = options?.stallTimeoutMs ?? 30000;

  // If the exact file already exists locally and passes SHA256 verification, return ready immediately!
  if (expectedSha256 && fs.existsSync(finalExePath)) {
    try {
      const existingHash = await computeFileSha256(finalExePath);
      if (existingHash === expectedSha256) {
        const size = fs.statSync(finalExePath).size;
        downloadStatus = {
          stage: 'ready',
          source: targetInfo.source,
          version: targetInfo.latestVersion,
          fileName: safeFileName,
          installerPath: finalExePath,
          totalParts: plan.assets.length,
          currentPart: plan.assets.length,
          downloadedBytes: size,
          totalBytes: size,
          percent: 100,
          speedBytesPerSec: 0,
          expectedSha256,
          actualSha256: existingHash,
          sha256Verified: true,
          message: '本地已存在校验通过的安装包，可直接启动安装。',
          startedAt: new Date().toISOString(),
          finishedAt: new Date().toISOString(),
        };
        return getUpdateDownloadStatus();
      }
    } catch {
      // re-download if verification fails
    }
  }

  const controller = new AbortController();
  activeAbortController = controller;

  const startedMs = Date.now();
  downloadStatus = {
    stage: 'downloading',
    source: targetInfo.source,
    version: targetInfo.latestVersion,
    fileName: safeFileName,
    totalParts: plan.assets.length,
    currentPart: 1,
    downloadedBytes: 0,
    totalBytes: null,
    percent: 0,
    speedBytesPerSec: 0,
    expectedSha256,
    message:
      plan.mode === 'split_parts'
        ? `正在从 ${targetInfo.source === 'gitee' ? 'Gitee' : 'GitHub'} 下载分卷 1 / ${plan.assets.length}...`
        : `正在从 ${targetInfo.source === 'gitee' ? 'Gitee' : 'GitHub'} 下载完整安装包...`,
    startedAt: new Date(startedMs).toISOString(),
  };

  const runJob = async (): Promise<UpdateDownloadStatus> => {
    const tempPartPaths: string[] = [];
    try {
      let cumulativeDownloaded = 0;
      const knownPartSizes: Array<number | null> = plan.assets.map(() => null);
      const updateProgress = () => {
        const elapsedSec = Math.max(0.2, (Date.now() - startedMs) / 1000);
        const speed = Math.round(cumulativeDownloaded / elapsedSec);
        const allKnown = knownPartSizes.every((s) => s !== null && s > 0);
        const totalBytes = allKnown
          ? knownPartSizes.reduce<number>((sum, s) => sum + (s || 0), 0)
          : null;
        let percent: number | null = null;
        if (totalBytes && totalBytes > 0) {
          percent = Math.min(99, Math.round((cumulativeDownloaded / totalBytes) * 100));
        } else if (plan.assets.length > 1) {
          // Estimate progress across parts when Content-Length is omitted
          const completedParts = Math.max(0, downloadStatus.currentPart - 1);
          percent = Math.min(95, Math.round((completedParts / plan.assets.length) * 100));
        }
        downloadStatus = {
          ...downloadStatus,
          downloadedBytes: cumulativeDownloaded,
          totalBytes,
          percent,
          speedBytesPerSec: speed,
        };
      };

      const sourceLabel = targetInfo!.source === 'gitee' ? 'Gitee' : 'GitHub';
      const userAgent = `ExamStudio/${currentVersion}`;

      if (plan.mode === 'single_exe') {
        const hash = crypto.createHash('sha256');
        await streamUrlToFile(plan.assets[0].downloadUrl, tmpExePath, {
          signal: controller.signal,
          fetchImpl,
          userAgent,
          stallTimeoutMs,
          onHeaders: (cl) => {
            knownPartSizes[0] = cl;
            updateProgress();
          },
          onChunk: (chunk) => {
            hash.update(chunk);
            cumulativeDownloaded += chunk.byteLength;
            updateProgress();
          },
        });

        downloadStatus = {
          ...downloadStatus,
          stage: 'verifying',
          percent: 99,
          speedBytesPerSec: 0,
          message: '下载完成，正在校验安装包完整性...',
        };

        const actualSha256 = hash.digest('hex').toUpperCase();
        await finalizeAndVerifyExe(tmpExePath, finalExePath, actualSha256, expectedSha256, minExeBytes);

        const finalSize = fs.statSync(finalExePath).size;
        downloadStatus = {
          ...downloadStatus,
          stage: 'ready',
          installerPath: finalExePath,
          downloadedBytes: finalSize,
          totalBytes: finalSize,
          percent: 100,
          speedBytesPerSec: 0,
          actualSha256,
          sha256Verified: expectedSha256 ? actualSha256 === expectedSha256 : true,
          message: expectedSha256
            ? '安装包下载完成且 SHA256 校验通过，可以立即安装！'
            : '安装包下载完成，可以立即安装！',
          finishedAt: new Date().toISOString(),
        };
      } else {
        // Download each split part sequentially
        for (let i = 0; i < plan.assets.length; i++) {
          if (controller.signal.aborted) throw new Error('ABORTED');
          const asset = plan.assets[i];
          const partPath = path.join(updateDir, `${safeFileName}.part${i + 1}.downloading`);
          tempPartPaths.push(partPath);

          downloadStatus = {
            ...downloadStatus,
            stage: 'downloading',
            currentPart: i + 1,
            message: `正在从 ${sourceLabel} 下载分卷 ${i + 1} / ${plan.assets.length}...`,
          };

          const { bytesWritten } = await streamUrlToFile(asset.downloadUrl, partPath, {
            signal: controller.signal,
            fetchImpl,
            userAgent,
            stallTimeoutMs,
            onHeaders: (cl) => {
              knownPartSizes[i] = cl;
              updateProgress();
            },
            onChunk: (chunk) => {
              cumulativeDownloaded += chunk.byteLength;
              updateProgress();
            },
          });
          knownPartSizes[i] = bytesWritten;
          updateProgress();
        }

        // Merge parts sequentially into tmpExePath while computing SHA256
        downloadStatus = {
          ...downloadStatus,
          stage: 'merging',
          percent: 98,
          speedBytesPerSec: 0,
          message: `正在自动合并 ${plan.assets.length} 个分卷并计算 SHA256 校验值...`,
        };

        const hash = crypto.createHash('sha256');
        const outStream = fs.createWriteStream(tmpExePath);
        try {
          for (const partPath of tempPartPaths) {
            if (controller.signal.aborted) throw new Error('ABORTED');
            await new Promise<void>((resolve, reject) => {
              const rs = fs.createReadStream(partPath);
              rs.on('data', (chunk: Buffer | string) => {
                const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
                hash.update(buf);
                if (!outStream.write(buf)) {
                  rs.pause();
                  outStream.once('drain', () => rs.resume());
                }
              });
              rs.on('error', reject);
              rs.on('end', resolve);
            });
          }
          await new Promise<void>((resolve, reject) => {
            outStream.end((err?: Error | null) => (err ? reject(err) : resolve()));
          });
        } catch (err) {
          outStream.destroy();
          safeUnlink(tmpExePath);
          throw err;
        } finally {
          for (const p of tempPartPaths) safeUnlink(p);
        }

        downloadStatus = {
          ...downloadStatus,
          stage: 'verifying',
          percent: 99,
          message: '分卷合并完成，正在核对 SHA256 完整性...',
        };

        const actualSha256 = hash.digest('hex').toUpperCase();
        await finalizeAndVerifyExe(tmpExePath, finalExePath, actualSha256, expectedSha256, minExeBytes);

        const finalSize = fs.statSync(finalExePath).size;
        downloadStatus = {
          ...downloadStatus,
          stage: 'ready',
          installerPath: finalExePath,
          downloadedBytes: finalSize,
          totalBytes: finalSize,
          percent: 100,
          speedBytesPerSec: 0,
          actualSha256,
          sha256Verified: expectedSha256 ? actualSha256 === expectedSha256 : true,
          message: expectedSha256
            ? '全部分卷已自动合并且 SHA256 校验通过，可以立即安装！'
            : '全部分卷已自动合并完成，可以立即安装！',
          finishedAt: new Date().toISOString(),
        };
      }

      return getUpdateDownloadStatus();
    } catch (err) {
      safeUnlink(tmpExePath);
      for (const p of tempPartPaths) safeUnlink(p);

      if (controller.signal.aborted || (err as Error)?.name === 'AbortError' || (err as Error)?.message === 'ABORTED') {
        downloadStatus = {
          ...downloadStatus,
          stage: 'cancelled',
          speedBytesPerSec: 0,
          message: '已取消下载更新。',
          finishedAt: new Date().toISOString(),
        };
      } else {
        downloadStatus = {
          ...downloadStatus,
          stage: 'error',
          speedBytesPerSec: 0,
          error: (err as Error)?.message || '下载更新失败，请稍后重试。',
          finishedAt: new Date().toISOString(),
        };
      }
      return getUpdateDownloadStatus();
    } finally {
      if (activeAbortController === controller) {
        activeAbortController = null;
      }
      activeJobPromise = null;
    }
  };

  activeJobPromise = runJob();
  return getUpdateDownloadStatus();
}

export function waitForActiveDownloadJob(): Promise<UpdateDownloadStatus> | null {
  return activeJobPromise;
}

async function computeFileSha256(filePath: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const rs = fs.createReadStream(filePath);
    rs.on('data', (chunk) => hash.update(chunk));
    rs.on('error', reject);
    rs.on('end', () => resolve(hash.digest('hex').toUpperCase()));
  });
}

async function finalizeAndVerifyExe(
  tmpExePath: string,
  finalExePath: string,
  actualSha256: string,
  expectedSha256: string | undefined,
  minExeBytes: number,
): Promise<void> {
  const stat = fs.statSync(tmpExePath);
  if (stat.size < minExeBytes) {
    safeUnlink(tmpExePath);
    throw new Error(`下载的安装包体积异常（仅 ${stat.size} 字节），可能被网络拦截或下载不完整。`);
  }

  // Verify Windows PE executable magic bytes ('MZ')
  const fd = fs.openSync(tmpExePath, 'r');
  try {
    const header = Buffer.alloc(2);
    fs.readSync(fd, header, 0, 2, 0);
    if (header[0] !== 0x4d || header[1] !== 0x5a) {
      safeUnlink(tmpExePath);
      throw new Error('下载的文件不是有效的 Windows 安装程序（文件头校验失败），请切换更新源重试。');
    }
  } finally {
    fs.closeSync(fd);
  }

  if (expectedSha256 && actualSha256 !== expectedSha256.toUpperCase()) {
    safeUnlink(tmpExePath);
    throw new Error(
      `安装包 SHA256 校验不一致（期望 ${expectedSha256.slice(0, 12)}...，实际 ${actualSha256.slice(0, 12)}...），已自动清理损坏文件，请重新下载。`,
    );
  }

  safeUnlink(finalExePath);
  fs.renameSync(tmpExePath, finalExePath);
}

export function launchDownloadedInstaller(options?: {
  onBeforeQuit?: (installerPath: string) => void;
}): { ok: boolean; installerPath?: string; error?: string; willQuit?: boolean } {
  if (downloadStatus.stage !== 'ready' || !downloadStatus.installerPath) {
    return { ok: false, error: '当前没有已下载完成的安装包，请先点击下载更新。' };
  }

  const installerPath = path.resolve(downloadStatus.installerPath);
  if (!installerPath.toLowerCase().endsWith('.exe') || !fs.existsSync(installerPath)) {
    return { ok: false, error: '已下载的安装包文件不存在或已被清理，请重新下载。' };
  }

  try {
    const child = spawn(installerPath, [], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.unref();

    downloadStatus = {
      ...downloadStatus,
      stage: 'installing',
      message: '已启动新版安装向导，当前程序即将自动关闭以完成覆盖升级...',
    };

    if (options?.onBeforeQuit) {
      setTimeout(() => {
        options.onBeforeQuit?.(installerPath);
      }, 450);
    }

    return {
      ok: true,
      installerPath,
      willQuit: Boolean(options?.onBeforeQuit),
    };
  } catch (err) {
    return {
      ok: false,
      error: `无法启动安装程序：${(err as Error).message}`,
    };
  }
}
