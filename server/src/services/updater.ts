import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type {
  BundleSource,
  HotBundleMeta,
  HotUpdateIneligibleReason,
  RuntimeMode,
  SourceReleaseInfo,
  UpdateAsset,
  UpdateCheckResult,
  UpdateDownloadStatus,
  UpdateSource,
  UpdateSourcePreference,
  UpdateStrategyMode,
} from '@shared/types';
import { extractZipToDirectory } from '../../../shared/zipArchive.mjs';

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

const FALLBACK_VERSION = '1.1.2';
const DEFAULT_UPDATE_DIR = path.join(os.tmpdir(), 'exam-studio-updates');

export interface UpdaterRuntimeMeta {
  appVersion?: string;
  shellVersion?: string;
  minShellVersion?: string;
  runtimeMode?: RuntimeMode;
  bundleSource?: BundleSource;
  hotUpdateDir?: string;
  hotUpdateSupported?: boolean;
  fallbackNotice?: string;
}

let defaultFetchImpl: typeof fetch = (...args) => globalThis.fetch(...args);
let runtimeMeta: UpdaterRuntimeMeta = {};

export function setDefaultUpdateFetchImpl(fn: typeof fetch): void {
  defaultFetchImpl = fn;
}

export function setUpdaterRuntimeMeta(meta: UpdaterRuntimeMeta): void {
  runtimeMeta = { ...meta };
  cachedPkgMeta = null;
}

export function resetUpdaterRuntimeMetaForTest(): void {
  runtimeMeta = {};
  cachedPkgMeta = null;
}

interface PackageMeta {
  version: string;
  minShellVersion: string;
}

let cachedPkgMeta: PackageMeta | null = null;

function readPackageMeta(): PackageMeta {
  if (cachedPkgMeta) return cachedPkgMeta;

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(__dirname, '../../package.json'),
    path.resolve(__dirname, '../../../package.json'),
    path.resolve(process.cwd(), 'package.json'),
  ];

  for (const pkgPath of candidates) {
    try {
      if (!fs.existsSync(pkgPath)) continue;
      const raw = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as {
        name?: string;
        version?: string;
        examStudio?: { minShellVersion?: string };
      };
      if (raw.name === 'exam-studio' && typeof raw.version === 'string' && raw.version.trim()) {
        const version = normalizeVersion(raw.version);
        const minShellVersion =
          typeof raw.examStudio?.minShellVersion === 'string' && raw.examStudio.minShellVersion.trim()
            ? normalizeVersion(raw.examStudio.minShellVersion)
            : version;
        cachedPkgMeta = { version, minShellVersion };
        return cachedPkgMeta;
      }
    } catch {
      // try next candidate
    }
  }

  cachedPkgMeta = { version: FALLBACK_VERSION, minShellVersion: FALLBACK_VERSION };
  return cachedPkgMeta;
}

export function getCurrentAppVersion(): string {
  if (runtimeMeta.appVersion && runtimeMeta.appVersion.trim()) {
    return normalizeVersion(runtimeMeta.appVersion);
  }
  return readPackageMeta().version;
}

export function getUpdaterRuntimeMeta(): {
  appVersion: string;
  shellVersion?: string;
  minShellVersion: string;
  runtimeMode: RuntimeMode;
  bundleSource: BundleSource;
  hotUpdateDir?: string;
  hotUpdateSupported: boolean;
  fallbackNotice?: string;
} {
  const pkg = readPackageMeta();
  const runtimeMode: RuntimeMode = runtimeMeta.runtimeMode || 'web';
  const bundleSource: BundleSource =
    runtimeMeta.bundleSource || (runtimeMode === 'desktop' ? 'builtin' : 'workspace');
  return {
    appVersion: runtimeMeta.appVersion ? normalizeVersion(runtimeMeta.appVersion) : pkg.version,
    shellVersion: runtimeMeta.shellVersion ? normalizeVersion(runtimeMeta.shellVersion) : undefined,
    minShellVersion: runtimeMeta.minShellVersion
      ? normalizeVersion(runtimeMeta.minShellVersion)
      : pkg.minShellVersion,
    runtimeMode,
    bundleSource,
    hotUpdateDir: runtimeMeta.hotUpdateDir,
    hotUpdateSupported: Boolean(runtimeMeta.hotUpdateSupported && runtimeMeta.hotUpdateDir && runtimeMeta.shellVersion),
    fallbackNotice: runtimeMeta.fallbackNotice,
  };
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

  // Fallback: line mentioning SHA256 + 64-char hex (not mentioning .part or .zip)
  for (const line of lines) {
    if (/\.part\d+/i.test(line) || /\.zip\b/i.test(line)) continue;
    if (/sha256/i.test(line)) {
      const m = line.match(/\b([a-fA-F0-9]{64})\b/);
      if (m) return m[1].toUpperCase();
    }
  }

  return undefined;
}

export function extractHotBundleMetadataFromText(
  text?: string,
  bundleFileName?: string,
): { expectedSha256?: string; minShellVersion?: string } {
  if (!text) return {};
  const lines = text.split(/\r?\n/);
  let expectedSha256: string | undefined;
  let minShellVersion: string | undefined;

  if (bundleFileName) {
    const lowerName = bundleFileName.toLowerCase();
    for (const line of lines) {
      if (line.toLowerCase().includes(lowerName)) {
        const m = line.match(/\b([a-fA-F0-9]{64})\b/);
        if (m) {
          expectedSha256 = m[1].toUpperCase();
          break;
        }
      }
    }
    if (!expectedSha256) {
      const escaped = bundleFileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const m = text.match(new RegExp(`${escaped}[\\s\\S]{0,240}?\\b([a-fA-F0-9]{64})\\b`, 'i'));
      if (m) expectedSha256 = m[1].toUpperCase();
    }
  }

  for (const line of lines) {
    if (/minShellVersion/i.test(line)) {
      const m = line.match(/minShellVersion[^0-9]*v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/i);
      if (m) {
        minShellVersion = normalizeVersion(m[1]);
        break;
      }
    }
  }
  if (!minShellVersion) {
    const m = text.match(/minShellVersion[\s\S]{0,40}?v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/i);
    if (m) minShellVersion = normalizeVersion(m[1]);
  }

  return { expectedSha256, minShellVersion };
}

export function findHotBundleAssets(assets?: UpdateAsset[]): {
  zipAsset?: UpdateAsset;
  manifestAsset?: UpdateAsset;
} {
  if (!Array.isArray(assets) || assets.length === 0) return {};

  const zipAsset = assets.find(
    (a) => /-bundle-[^/\\]+\.zip$/i.test(a.name) && isAllowedDownloadUrl(a.downloadUrl),
  );
  const manifestAsset = assets.find(
    (a) => /-bundle-[^/\\]+\.json$/i.test(a.name) && isAllowedDownloadUrl(a.downloadUrl),
  );

  return { zipAsset, manifestAsset };
}

export function evaluateHotBundleEligibility(
  hotBundle: HotBundleMeta | undefined,
  context: {
    hotUpdateSupported: boolean;
    shellVersion?: string;
  },
): { eligible: boolean; reason?: HotUpdateIneligibleReason } {
  if (!hotBundle || !isAllowedDownloadUrl(hotBundle.downloadUrl)) {
    return { eligible: false, reason: 'missing_bundle' };
  }
  if (!context.hotUpdateSupported || !context.shellVersion) {
    return { eligible: false, reason: 'not_desktop_shell' };
  }
  if (!hotBundle.expectedSha256 || !/^[A-F0-9]{64}$/.test(hotBundle.expectedSha256)) {
    return { eligible: false, reason: 'missing_sha256' };
  }
  if (!hotBundle.minShellVersion) {
    return { eligible: false, reason: 'missing_min_shell_version' };
  }
  if (compareSemver(hotBundle.minShellVersion, context.shellVersion) > 0) {
    return { eligible: false, reason: 'shell_upgrade_required' };
  }
  return { eligible: true };
}

async function resolveHotBundleInfo(
  assets: UpdateAsset[],
  releaseNotesOrHtml: string | undefined,
  options: {
    fetchImpl: typeof fetch;
    userAgent: string;
    timeoutMs: number;
  },
): Promise<HotBundleMeta | undefined> {
  const { zipAsset, manifestAsset } = findHotBundleAssets(assets);
  if (!zipAsset) return undefined;

  const fileName = path.basename(zipAsset.name);
  const fromText = extractHotBundleMetadataFromText(releaseNotesOrHtml, fileName);
  let expectedSha256 = fromText.expectedSha256;
  let minShellVersion = fromText.minShellVersion;
  let sizeBytes: number | undefined;

  // Fetch tiny companion JSON metadata if SHA256, minShellVersion, or sizeBytes is missing
  if (manifestAsset && (!expectedSha256 || !minShellVersion || sizeBytes === undefined)) {
    try {
      const res = await options.fetchImpl(manifestAsset.downloadUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          Accept: 'application/json',
          'User-Agent': options.userAgent,
        },
        signal: AbortSignal.timeout(Math.min(4500, options.timeoutMs)),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          bundleFileName?: string;
          bundleSha256?: string;
          bundleSize?: number;
          minShellVersion?: string;
        };
        const nameMatches =
          !json.bundleFileName || path.basename(json.bundleFileName).toLowerCase() === fileName.toLowerCase();
        if (nameMatches) {
          if (!expectedSha256 && typeof json.bundleSha256 === 'string' && /^[a-fA-F0-9]{64}$/.test(json.bundleSha256.trim())) {
            expectedSha256 = json.bundleSha256.trim().toUpperCase();
          }
          if (!minShellVersion && typeof json.minShellVersion === 'string' && json.minShellVersion.trim()) {
            minShellVersion = normalizeVersion(json.minShellVersion);
          }
          if (typeof json.bundleSize === 'number' && Number.isFinite(json.bundleSize) && json.bundleSize > 0) {
            sizeBytes = json.bundleSize;
          }
        }
      }
    } catch {
      // best-effort companion metadata fetch
    }
  }

  return {
    fileName,
    downloadUrl: zipAsset.downloadUrl,
    manifestUrl: manifestAsset?.downloadUrl,
    expectedSha256,
    sizeBytes,
    minShellVersion,
  };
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
  runtimeCtx: { hotUpdateSupported: boolean; shellVersion?: string },
  options?: {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  },
): Promise<SourceReleaseInfo | null> {
  const fetchImpl = options?.fetchImpl || defaultFetchImpl;
  const timeoutMs = options?.timeoutMs ?? 8000;
  const userAgent = `ExamStudio/${currentVersion}`;
  const headers = {
    Accept: 'text/html,application/xhtml+xml',
    'User-Agent': userAgent,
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

    const hotBundle = await resolveHotBundleInfo(assets, pageHtml, {
      fetchImpl,
      userAgent,
      timeoutMs,
    });
    const hotEval = evaluateHotBundleEligibility(hotBundle, runtimeCtx);

    return {
      source: 'github',
      ok: true,
      latestVersion,
      hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
      releaseTitle,
      releaseUrl: finalUrl || `${GITHUB_RELEASES_URL}/tag/${encodeURIComponent(rawTag)}`,
      repoUrl: GITHUB_REPO_URL,
      directExeUrl: exeAsset?.downloadUrl,
      canInAppDownload: Boolean(plan || hotEval.eligible),
      downloadMode: plan?.mode,
      partCount: plan?.assets.length,
      installerFileName: plan?.fileName,
      expectedSha256,
      hotBundle,
      hotUpdateEligible: hotEval.eligible,
      hotUpdateIneligibleReason: hotEval.reason,
      assets,
    };
  } catch {
    return null;
  }
}

async function fetchSourceRelease(
  source: UpdateSource,
  currentVersion: string,
  runtimeCtx: { hotUpdateSupported: boolean; shellVersion?: string },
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
  const userAgent = `ExamStudio/${currentVersion}`;

  try {
    const response = await fetchImpl(apiUrl, {
      method: 'GET',
      headers: {
        Accept: isGitHub ? 'application/vnd.github+json' : 'application/json',
        'User-Agent': userAgent,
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
        const webFallback = await fetchGitHubReleaseViaWeb(currentVersion, runtimeCtx, { fetchImpl, timeoutMs });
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

    const hotBundle = await resolveHotBundleInfo(assets, releaseNotes, {
      fetchImpl,
      userAgent,
      timeoutMs,
    });
    const hotEval = evaluateHotBundleEligibility(hotBundle, runtimeCtx);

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
      canInAppDownload: Boolean(plan || hotEval.eligible),
      downloadMode: plan?.mode,
      partCount: plan?.assets.length,
      installerFileName: plan?.fileName,
      expectedSha256,
      hotBundle,
      hotUpdateEligible: hotEval.eligible,
      hotUpdateIneligibleReason: hotEval.reason,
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
    } else if (candidate.hotUpdateEligible && !best.hotUpdateEligible) {
      best = candidate;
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
  shellVersion?: string;
  hotUpdateSupported?: boolean;
  giteeApiUrl?: string;
  githubApiUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<UpdateCheckResult> {
  const runtime = getUpdaterRuntimeMeta();
  const currentVersion = normalizeVersion(options?.currentVersion || runtime.appVersion);
  const effectiveShellVersion = options?.shellVersion
    ? normalizeVersion(options.shellVersion)
    : runtime.shellVersion;
  const effectiveHotSupported = options?.hotUpdateSupported ?? runtime.hotUpdateSupported;
  const pref: UpdateSourcePreference = options?.preferredSource || 'auto';
  const checkedAt = new Date().toISOString();

  const sourcesToCheck: UpdateSource[] = pref === 'auto' ? ['gitee', 'github'] : [pref];

  const results = await Promise.all(
    sourcesToCheck.map((src) =>
      fetchSourceRelease(
        src,
        currentVersion,
        {
          hotUpdateSupported: effectiveHotSupported,
          shellVersion: effectiveShellVersion,
        },
        {
          apiUrl: src === 'github' ? options?.githubApiUrl : options?.giteeApiUrl,
          fetchImpl: options?.fetchImpl,
          timeoutMs: options?.timeoutMs,
        },
      ),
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
      shellVersion: effectiveShellVersion,
      runtimeMode: runtime.runtimeMode,
      bundleSource: runtime.bundleSource,
      hotUpdateSupported: effectiveHotSupported,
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
    shellVersion: effectiveShellVersion,
    runtimeMode: runtime.runtimeMode,
    bundleSource: runtime.bundleSource,
    hotUpdateSupported: effectiveHotSupported,
    latestVersion: primary.latestVersion || currentVersion,
    hasUpdate: primary.hasUpdate,
    recommendedStrategy: primary.hotUpdateEligible ? 'hot_bundle' : 'full_installer',
    hotBundle: primary.hotBundle,
    hotUpdateIneligibleReason: primary.hotUpdateIneligibleReason,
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
// In-App Streaming Update Downloader (Hot Bundle + Full Exe)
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

function isJobRunningStage(stage: UpdateDownloadStatus['stage']): boolean {
  return (
    stage === 'downloading' ||
    stage === 'merging' ||
    stage === 'verifying' ||
    stage === 'extracting'
  );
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
  if (activeAbortController && isJobRunningStage(downloadStatus.stage)) {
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

function safeRmDir(dirPath: string): void {
  try {
    if (fs.existsSync(dirPath)) fs.rmSync(dirPath, { recursive: true, force: true });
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
    throw new Error('下载响应体为空，无法读取更新数据。');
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

interface ExtractedBundleManifest {
  schemaVersion: number;
  appName: string;
  version: string;
  minShellVersion: string;
  entry?: string;
  clientDir?: string;
  seedDir?: string;
  files: Record<string, { size: number; sha256: string }>;
}

function validateExtractedHotBundle(
  stagingDir: string,
  expectedVersion: string,
  currentShellVersion: string,
): ExtractedBundleManifest {
  const manifestPath = path.join(stagingDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error('热更新压缩包缺少 manifest.json，已中止安装。');
  }

  let manifest: ExtractedBundleManifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as ExtractedBundleManifest;
  } catch {
    throw new Error('热更新 manifest.json 格式损坏，已中止安装。');
  }

  if (manifest.schemaVersion !== 1 || manifest.appName !== 'exam-studio') {
    throw new Error('热更新包应用标识或架构版本不匹配。');
  }

  const manifestVer = normalizeVersion(manifest.version);
  if (!manifestVer || manifestVer !== normalizeVersion(expectedVersion)) {
    throw new Error(`热更新包版本号不匹配（期望 v${expectedVersion}，包内为 v${manifestVer || '未知'}）。`);
  }

  const minShell = normalizeVersion(manifest.minShellVersion);
  if (!minShell) {
    throw new Error('热更新包缺少 minShellVersion 声明，无法验证兼容性。');
  }
  if (compareSemver(minShell, currentShellVersion) > 0) {
    throw new Error(
      `该热更新包要求桌面外壳 >= v${minShell}（当前外壳 v${currentShellVersion}），请改用全量安装包升级。`,
    );
  }

  const entryRel = manifest.entry || 'server/index.mjs';
  const clientRel = manifest.clientDir || 'client';
  const seedRel = manifest.seedDir || 'seed';

  const resolvedStaging = path.resolve(stagingDir);
  const stagingPrefix = resolvedStaging.endsWith(path.sep) ? resolvedStaging : `${resolvedStaging}${path.sep}`;
  const assertInside = (rel: string): string => {
    const full = path.resolve(resolvedStaging, rel);
    if (full !== resolvedStaging && !full.startsWith(stagingPrefix)) {
      throw new Error(`热更新包路径越界：${rel}`);
    }
    return full;
  };

  if (!fs.existsSync(assertInside(entryRel))) {
    throw new Error(`热更新包缺少后端入口 ${entryRel}`);
  }
  if (!fs.existsSync(path.join(assertInside(clientRel), 'index.html'))) {
    throw new Error(`热更新包缺少前端入口 ${clientRel}/index.html`);
  }
  if (!fs.existsSync(path.join(assertInside(seedRel), 'software_engineering.json'))) {
    throw new Error(`热更新包缺少预置题库 ${seedRel}/software_engineering.json`);
  }

  if (!manifest.files || typeof manifest.files !== 'object' || Array.isArray(manifest.files)) {
    throw new Error('热更新 manifest.json 缺少文件校验清单。');
  }

  const requiredKeys = [
    entryRel.replace(/\\/g, '/'),
    `${clientRel.replace(/\\/g, '/')}/index.html`,
    `${seedRel.replace(/\\/g, '/')}/software_engineering.json`,
  ];
  for (const reqKey of requiredKeys) {
    if (!Object.prototype.hasOwnProperty.call(manifest.files, reqKey)) {
      throw new Error(`热更新校验清单缺少关键文件 ${reqKey}`);
    }
  }

  for (const [relPath, meta] of Object.entries(manifest.files)) {
    const expectedSha = String(meta?.sha256 || '').trim().toUpperCase();
    const expectedSize = Number(meta?.size);
    if (!/^[A-F0-9]{64}$/.test(expectedSha) || !Number.isFinite(expectedSize) || expectedSize < 0) {
      throw new Error(`热更新校验清单字段非法：${relPath}`);
    }
    const target = assertInside(relPath);
    if (!fs.existsSync(target)) {
      throw new Error(`热更新解压后缺失文件：${relPath}`);
    }
    const stat = fs.statSync(target);
    if (stat.size !== expectedSize) {
      throw new Error(`热更新文件大小校验失败：${relPath}`);
    }
    const actualSha = crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex').toUpperCase();
    if (actualSha !== expectedSha) {
      throw new Error(`热更新文件 SHA256 校验失败：${relPath}`);
    }
  }

  return manifest;
}

function stagePendingHotBundleState(hotUpdateDir: string, version: string): void {
  const dir = path.resolve(hotUpdateDir);
  fs.mkdirSync(dir, { recursive: true });
  const statePath = path.join(dir, 'state.json');

  let state: Record<string, unknown> = {
    schemaVersion: 1,
    activeVersion: null,
    pendingVersion: null,
    previousActiveVersion: null,
    bootingVersion: null,
    bootAttempts: {},
    failedVersions: {},
    updatedAt: null,
  };

  if (fs.existsSync(statePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Record<string, unknown>;
      state = { ...state, ...parsed };
    } catch {
      // reset malformed state
    }
  }

  const cleanVer = normalizeVersion(version);
  const bootAttempts = {
    ...((state.bootAttempts && typeof state.bootAttempts === 'object' ? state.bootAttempts : {}) as Record<
      string,
      number
    >),
  };
  const failedVersions = {
    ...((state.failedVersions && typeof state.failedVersions === 'object' ? state.failedVersions : {}) as Record<
      string,
      unknown
    >),
  };

  delete bootAttempts[cleanVer];
  delete failedVersions[cleanVer];

  const nextState = {
    ...state,
    schemaVersion: 1,
    pendingVersion: cleanVer,
    bootAttempts,
    failedVersions,
    updatedAt: new Date().toISOString(),
  };

  const tmpPath = `${statePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(nextState, null, 2), 'utf8');
  fs.renameSync(tmpPath, statePath);
}

export async function startInAppUpdateDownload(options?: {
  source?: UpdateSourcePreference;
  mode?: UpdateStrategyMode;
  updateDir?: string;
  hotUpdateDir?: string;
  shellVersion?: string;
  hotUpdateSupported?: boolean;
  fetchImpl?: typeof fetch;
  giteeApiUrl?: string;
  githubApiUrl?: string;
  currentVersion?: string;
  stallTimeoutMs?: number;
  minExeBytes?: number;
  minBundleBytes?: number;
}): Promise<UpdateDownloadStatus> {
  if (activeJobPromise && isJobRunningStage(downloadStatus.stage)) {
    return getUpdateDownloadStatus();
  }

  const runtime = getUpdaterRuntimeMeta();
  const fetchImpl = options?.fetchImpl || defaultFetchImpl;
  const currentVersion = normalizeVersion(options?.currentVersion || runtime.appVersion);
  const effectiveShellVersion = options?.shellVersion
    ? normalizeVersion(options.shellVersion)
    : runtime.shellVersion;
  const effectiveHotUpdateDir = options?.hotUpdateDir || runtime.hotUpdateDir;
  const effectiveHotSupported =
    options?.hotUpdateSupported ?? Boolean(runtime.hotUpdateSupported && effectiveHotUpdateDir);
  const pref: UpdateSourcePreference = options?.source || 'auto';
  const requestedMode: UpdateStrategyMode = options?.mode || 'auto';

  const check = await checkForUpdates({
    preferredSource: pref,
    currentVersion,
    shellVersion: effectiveShellVersion,
    hotUpdateSupported: effectiveHotSupported,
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
      if (requestedMode !== 'full_installer' && a.hotUpdateEligible !== b.hotUpdateEligible) {
        return a.hotUpdateEligible ? -1 : 1;
      }
      // Same version: prefer Gitee (faster in China)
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

  const useHotBundle =
    requestedMode === 'hot_bundle' ||
    (requestedMode === 'auto' && Boolean(targetInfo.hotUpdateEligible));

  if (useHotBundle) {
    if (!targetInfo.hotUpdateEligible || !targetInfo.hotBundle || !effectiveHotUpdateDir || !effectiveShellVersion) {
      const reasonMap: Record<HotUpdateIneligibleReason, string> = {
        not_desktop_shell: '当前处于本地工作区/BAT 模式，轻量热更新仅适用于已安装的桌面端外壳。',
        shell_upgrade_required: `本次更新要求桌面外壳 >= v${targetInfo.hotBundle?.minShellVersion || '?'}（当前 v${effectiveShellVersion || '?'}），需走全量安装包升级。`,
        missing_bundle: '该发行版未附带轻量热更新业务包，请改用全量安装包更新。',
        missing_sha256: '该发行版缺少业务包 SHA256 校验值，出于安全考虑已禁止热更新。',
        missing_min_shell_version: '该发行版缺少 minShellVersion 兼容性声明，请改用全量安装包更新。',
      };
      const reasonMsg = targetInfo.hotUpdateIneligibleReason
        ? reasonMap[targetInfo.hotUpdateIneligibleReason]
        : '当前不满足轻量业务热更新条件，请改用全量安装包升级。';
      downloadStatus = {
        ...createIdleStatus(),
        stage: 'error',
        updateType: 'hot_bundle',
        source: targetInfo.source,
        version: targetInfo.latestVersion,
        error: reasonMsg,
        finishedAt: new Date().toISOString(),
      };
      return getUpdateDownloadStatus();
    }

    return startHotBundleUpdateJob({
      targetInfo,
      hotBundle: targetInfo.hotBundle,
      hotUpdateDir: effectiveHotUpdateDir,
      shellVersion: effectiveShellVersion,
      currentVersion,
      fetchImpl,
      stallTimeoutMs: options?.stallTimeoutMs ?? 30000,
      minBundleBytes: options?.minBundleBytes ?? 512,
    });
  }

  // Fallback / Explicit Full Installer (.exe or Gitee split parts)
  const plan = resolveInstallablePlan(targetInfo.assets);
  if (!plan) {
    downloadStatus = {
      ...createIdleStatus(),
      stage: 'error',
      updateType: 'full_installer',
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
          updateType: 'full_installer',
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
    updateType: 'full_installer',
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
        ? `正在从 ${targetInfo.source === 'gitee' ? 'Gitee' : 'GitHub'} 下载全量分卷 1 / ${plan.assets.length}...`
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

function startHotBundleUpdateJob(params: {
  targetInfo: SourceReleaseInfo;
  hotBundle: HotBundleMeta;
  hotUpdateDir: string;
  shellVersion: string;
  currentVersion: string;
  fetchImpl: typeof fetch;
  stallTimeoutMs: number;
  minBundleBytes: number;
}): UpdateDownloadStatus {
  const { targetInfo, hotBundle, hotUpdateDir, shellVersion, currentVersion, fetchImpl, stallTimeoutMs, minBundleBytes } =
    params;
  const targetVersion = normalizeVersion(targetInfo.latestVersion || '');
  const expectedSha256 = hotBundle.expectedSha256!.toUpperCase();
  const safeZipName = path.basename(hotBundle.fileName);

  const downloadsDir = path.join(path.resolve(hotUpdateDir), 'downloads');
  const stagingRoot = path.join(path.resolve(hotUpdateDir), 'staging');
  const bundlesRoot = path.join(path.resolve(hotUpdateDir), 'bundles');
  fs.mkdirSync(downloadsDir, { recursive: true });
  fs.mkdirSync(stagingRoot, { recursive: true });
  fs.mkdirSync(bundlesRoot, { recursive: true });

  const tmpZipPath = path.join(downloadsDir, `${safeZipName}.${Date.now()}.downloading`);
  const stagingDir = path.join(stagingRoot, `${targetVersion}-${Date.now()}`);
  const finalBundleDir = path.join(bundlesRoot, targetVersion);

  const controller = new AbortController();
  activeAbortController = controller;

  const startedMs = Date.now();
  const sourceLabel = targetInfo.source === 'gitee' ? 'Gitee' : 'GitHub';

  downloadStatus = {
    stage: 'downloading',
    updateType: 'hot_bundle',
    source: targetInfo.source,
    version: targetVersion,
    minShellVersion: hotBundle.minShellVersion,
    fileName: safeZipName,
    totalParts: 1,
    currentPart: 1,
    downloadedBytes: 0,
    totalBytes: hotBundle.sizeBytes ?? null,
    percent: 0,
    speedBytesPerSec: 0,
    expectedSha256,
    message: `正在从 ${sourceLabel} 下载轻量业务更新包（免重装）...`,
    startedAt: new Date(startedMs).toISOString(),
  };

  const runJob = async (): Promise<UpdateDownloadStatus> => {
    try {
      let downloaded = 0;
      let totalBytes: number | null = hotBundle.sizeBytes ?? null;
      const hash = crypto.createHash('sha256');

      await streamUrlToFile(hotBundle.downloadUrl, tmpZipPath, {
        signal: controller.signal,
        fetchImpl,
        userAgent: `ExamStudio/${currentVersion}`,
        stallTimeoutMs,
        onHeaders: (cl) => {
          if (cl && cl > 0) totalBytes = cl;
          downloadStatus = { ...downloadStatus, totalBytes };
        },
        onChunk: (chunk) => {
          hash.update(chunk);
          downloaded += chunk.byteLength;
          const elapsedSec = Math.max(0.2, (Date.now() - startedMs) / 1000);
          const speed = Math.round(downloaded / elapsedSec);
          const percent = totalBytes && totalBytes > 0 ? Math.min(92, Math.round((downloaded / totalBytes) * 92)) : null;
          downloadStatus = {
            ...downloadStatus,
            downloadedBytes: downloaded,
            totalBytes,
            percent,
            speedBytesPerSec: speed,
          };
        },
      });

      downloadStatus = {
        ...downloadStatus,
        stage: 'verifying',
        percent: 94,
        speedBytesPerSec: 0,
        message: '下载完成，正在校验业务包 SHA256 完整性...',
      };

      const stat = fs.statSync(tmpZipPath);
      if (stat.size < minBundleBytes) {
        throw new Error(`下载的业务更新包体积异常（仅 ${stat.size} 字节），请重新尝试。`);
      }

      // Check PKZIP magic bytes ('PK\x03\x04')
      const fd = fs.openSync(tmpZipPath, 'r');
      try {
        const header = Buffer.alloc(4);
        fs.readSync(fd, header, 0, 4, 0);
        if (header[0] !== 0x50 || header[1] !== 0x4b || header[2] !== 0x03 || header[3] !== 0x04) {
          throw new Error('下载的文件不是有效的 ZIP 业务更新包（文件头校验失败）。');
        }
      } finally {
        fs.closeSync(fd);
      }

      const actualSha256 = hash.digest('hex').toUpperCase();
      if (actualSha256 !== expectedSha256) {
        throw new Error(
          `业务更新包 SHA256 校验不一致（期望 ${expectedSha256.slice(0, 12)}...，实际 ${actualSha256.slice(0, 12)}...），已自动清理损坏文件。`,
        );
      }

      if (controller.signal.aborted) throw new Error('ABORTED');

      downloadStatus = {
        ...downloadStatus,
        stage: 'extracting',
        percent: 97,
        message: 'SHA256 校验通过，正在安全解压并校验包内文件...',
      };

      extractZipToDirectory(tmpZipPath, stagingDir);
      const manifest = validateExtractedHotBundle(stagingDir, targetVersion, shellVersion);

      if (controller.signal.aborted) throw new Error('ABORTED');

      // Atomically swap stagingDir -> finalBundleDir
      let backupOldDir: string | null = null;
      if (fs.existsSync(finalBundleDir)) {
        backupOldDir = `${finalBundleDir}.old.${Date.now()}`;
        fs.renameSync(finalBundleDir, backupOldDir);
      }
      try {
        fs.renameSync(stagingDir, finalBundleDir);
      } catch (err) {
        if (backupOldDir && fs.existsSync(backupOldDir) && !fs.existsSync(finalBundleDir)) {
          try {
            fs.renameSync(backupOldDir, finalBundleDir);
          } catch {
            // ignore restore error
          }
        }
        throw err;
      }
      if (backupOldDir) safeRmDir(backupOldDir);

      stagePendingHotBundleState(hotUpdateDir, manifest.version);
      safeUnlink(tmpZipPath);

      downloadStatus = {
        ...downloadStatus,
        stage: 'ready',
        updateType: 'hot_bundle',
        bundleDir: finalBundleDir,
        minShellVersion: normalizeVersion(manifest.minShellVersion),
        downloadedBytes: stat.size,
        totalBytes: stat.size,
        percent: 100,
        speedBytesPerSec: 0,
        actualSha256,
        sha256Verified: true,
        message: `轻量业务更新包 v${manifest.version} 已校验并解压就绪，重启软件即可生效！`,
        finishedAt: new Date().toISOString(),
      };

      return getUpdateDownloadStatus();
    } catch (err) {
      safeUnlink(tmpZipPath);
      safeRmDir(stagingDir);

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
          error: (err as Error)?.message || '轻量业务包热更新失败，请重试或改用全量安装包。',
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
  onApplyHotUpdate?: (bundleDir: string, version: string) => void;
}): {
  ok: boolean;
  mode?: 'hot_bundle' | 'full_installer';
  installerPath?: string;
  bundleDir?: string;
  error?: string;
  willQuit?: boolean;
  willRestart?: boolean;
} {
  if (downloadStatus.stage !== 'ready') {
    return { ok: false, error: '当前没有已下载就绪的更新包，请先点击下载更新。' };
  }

  if (downloadStatus.updateType === 'hot_bundle') {
    const bundleDir = downloadStatus.bundleDir ? path.resolve(downloadStatus.bundleDir) : '';
    const version = downloadStatus.version || '';
    if (!bundleDir || !fs.existsSync(path.join(bundleDir, 'manifest.json'))) {
      return { ok: false, error: '已解压的业务更新包不存在或已被清理，请重新下载。' };
    }
    if (!options?.onApplyHotUpdate) {
      return { ok: false, error: '当前运行环境不支持自动重启热更新，请手动重启桌面客户端。' };
    }

    downloadStatus = {
      ...downloadStatus,
      stage: 'restarting',
      message: `正在安全重启桌面端以启用 v${version} 业务包...`,
    };

    setTimeout(() => {
      options.onApplyHotUpdate?.(bundleDir, version);
    }, 350);

    return {
      ok: true,
      mode: 'hot_bundle',
      bundleDir,
      willQuit: true,
      willRestart: true,
    };
  }

  if (!downloadStatus.installerPath) {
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
      mode: 'full_installer',
      installerPath,
      willQuit: Boolean(options?.onBeforeQuit),
      willRestart: false,
    };
  } catch (err) {
    return {
      ok: false,
      error: `无法启动安装程序：${(err as Error).message}`,
    };
  }
}
