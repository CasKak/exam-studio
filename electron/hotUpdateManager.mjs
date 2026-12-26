import crypto from 'node:crypto';
import fs from 'node:fs';
import module from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const STATE_FILE_NAME = 'state.json';
const MAX_BOOT_ATTEMPTS = 2;

export function normalizeVersion(raw) {
  return String(raw || '').trim().replace(/^v/i, '');
}

export function compareSemver(a, b) {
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

function normalizePathForCompare(p) {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function isBarePackageSpecifier(specifier) {
  if (!specifier || typeof specifier !== 'string') return false;
  if (
    specifier.startsWith('.') ||
    specifier.startsWith('/') ||
    specifier.startsWith('\\') ||
    specifier.startsWith('node:') ||
    specifier.startsWith('file:') ||
    specifier.startsWith('data:') ||
    specifier.startsWith('http:') ||
    specifier.startsWith('https:')
  ) {
    return false;
  }
  return true;
}

const registeredHotRoots = new Map();
let hooksInstalled = false;

/**
 * Registers a synchronous Node 24+ module resolve hook so hot-updated ESM server bundles
 * living under `userData/hot-updates` seamlessly resolve external npm packages
 * (`express`, `cors`, `multer`, `xlsx`, etc.) from the Electron shell's `app.asar/node_modules`.
 */
export function installShellNodeModulesHook(hotUpdateDir, shellAnchorUrl = import.meta.url) {
  if (typeof module.registerHooks !== 'function') {
    return false;
  }
  const normalizedRoot = normalizePathForCompare(hotUpdateDir);
  const rootPrefix = normalizedRoot.endsWith(path.sep) ? normalizedRoot : `${normalizedRoot}${path.sep}`;
  registeredHotRoots.set(rootPrefix, shellAnchorUrl);

  if (!hooksInstalled) {
    hooksInstalled = true;
    module.registerHooks({
      resolve(specifier, context, nextResolve) {
        if (!isBarePackageSpecifier(specifier) || !context.parentURL?.startsWith('file:')) {
          return nextResolve(specifier, context);
        }

        let parentPath;
        try {
          parentPath = normalizePathForCompare(fileURLToPath(context.parentURL));
        } catch {
          return nextResolve(specifier, context);
        }

        let matchedAnchor = null;
        for (const [prefix, anchorUrl] of registeredHotRoots.entries()) {
          if (parentPath.startsWith(prefix)) {
            matchedAnchor = anchorUrl;
            break;
          }
        }
        if (!matchedAnchor) {
          return nextResolve(specifier, context);
        }

        try {
          return nextResolve(specifier, context);
        } catch (err) {
          if (err && (err.code === 'ERR_MODULE_NOT_FOUND' || err.code === 'ERR_PACKAGE_PATH_NOT_EXPORTED')) {
            return nextResolve(specifier, { ...context, parentURL: matchedAnchor });
          }
          throw err;
        }
      },
    });
  }

  return true;
}

export function createEmptyHotUpdateState() {
  return {
    schemaVersion: 1,
    activeVersion: null,
    pendingVersion: null,
    previousActiveVersion: null,
    bootingVersion: null,
    bootAttempts: {},
    failedVersions: {},
    updatedAt: null,
  };
}

export function getStateFilePath(hotUpdateDir) {
  return path.join(path.resolve(hotUpdateDir), STATE_FILE_NAME);
}

export function getBundlesRootDir(hotUpdateDir) {
  return path.join(path.resolve(hotUpdateDir), 'bundles');
}

export function getBundleDir(hotUpdateDir, version) {
  return path.join(getBundlesRootDir(hotUpdateDir), normalizeVersion(version));
}

export function readHotUpdateState(hotUpdateDir) {
  const statePath = getStateFilePath(hotUpdateDir);
  if (!fs.existsSync(statePath)) {
    return createEmptyHotUpdateState();
  }
  try {
    const raw = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    return {
      schemaVersion: 1,
      activeVersion: typeof raw?.activeVersion === 'string' ? normalizeVersion(raw.activeVersion) : null,
      pendingVersion: typeof raw?.pendingVersion === 'string' ? normalizeVersion(raw.pendingVersion) : null,
      previousActiveVersion:
        typeof raw?.previousActiveVersion === 'string' ? normalizeVersion(raw.previousActiveVersion) : null,
      bootingVersion: typeof raw?.bootingVersion === 'string' ? normalizeVersion(raw.bootingVersion) : null,
      bootAttempts:
        raw?.bootAttempts && typeof raw.bootAttempts === 'object' && !Array.isArray(raw.bootAttempts)
          ? { ...raw.bootAttempts }
          : {},
      failedVersions:
        raw?.failedVersions && typeof raw.failedVersions === 'object' && !Array.isArray(raw.failedVersions)
          ? { ...raw.failedVersions }
          : {},
      updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : null,
    };
  } catch {
    return createEmptyHotUpdateState();
  }
}

export function writeHotUpdateStateAtomic(hotUpdateDir, state) {
  const dir = path.resolve(hotUpdateDir);
  fs.mkdirSync(dir, { recursive: true });
  const statePath = getStateFilePath(dir);
  const tmpPath = `${statePath}.${process.pid}.${Date.now()}.tmp`;
  const payload = {
    ...state,
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmpPath, statePath);
  return payload;
}

export function computeFileSha256Sync(filePath) {
  const hash = crypto.createHash('sha256');
  const data = fs.readFileSync(filePath);
  hash.update(data);
  return hash.digest('hex').toUpperCase();
}

function resolveInsideDir(baseDir, relPath) {
  const normalizedBase = path.resolve(baseDir);
  const basePrefix = normalizedBase.endsWith(path.sep) ? normalizedBase : `${normalizedBase}${path.sep}`;
  const target = path.resolve(normalizedBase, relPath);
  if (target !== normalizedBase && !target.startsWith(basePrefix)) {
    throw new Error(`路径越界：${relPath}`);
  }
  return target;
}

/**
 * Validates an extracted hot-update bundle directory against its `manifest.json`
 * and checks compatibility against `shellVersion`.
 */
export function validateBundleDirectory(bundleDir, expectedVersion, shellVersion) {
  const resolvedDir = path.resolve(bundleDir);
  const manifestPath = path.join(resolvedDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    return { ok: false, reason: '缺少 manifest.json' };
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    return { ok: false, reason: `manifest.json 解析失败：${err instanceof Error ? err.message : String(err)}` };
  }

  if (manifest?.schemaVersion !== 1 || manifest?.appName !== 'exam-studio') {
    return { ok: false, reason: 'manifest.json 应用标识或架构版本不匹配' };
  }

  const manifestVersion = normalizeVersion(manifest.version);
  if (!manifestVersion) {
    return { ok: false, reason: 'manifest.json 缺少有效版本号' };
  }
  if (expectedVersion && manifestVersion !== normalizeVersion(expectedVersion)) {
    return { ok: false, reason: `业务包版本不匹配（期望 ${expectedVersion}，实际 ${manifestVersion}）` };
  }

  const minShellVersion = normalizeVersion(manifest.minShellVersion);
  if (!minShellVersion) {
    return { ok: false, reason: 'manifest.json 缺少 minShellVersion' };
  }
  if (shellVersion && compareSemver(minShellVersion, shellVersion) > 0) {
    return {
      ok: false,
      reason: `外壳版本不兼容（要求 >= v${minShellVersion}，当前外壳 v${normalizeVersion(shellVersion)}）`,
    };
  }

  const entryRel = typeof manifest.entry === 'string' && manifest.entry ? manifest.entry : 'server/index.mjs';
  const clientRel = typeof manifest.clientDir === 'string' && manifest.clientDir ? manifest.clientDir : 'client';
  const seedRel = typeof manifest.seedDir === 'string' && manifest.seedDir ? manifest.seedDir : 'seed';

  let serverEntryPath;
  let clientDistDir;
  let seedDir;
  try {
    serverEntryPath = resolveInsideDir(resolvedDir, entryRel);
    clientDistDir = resolveInsideDir(resolvedDir, clientRel);
    seedDir = resolveInsideDir(resolvedDir, seedRel);
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }

  if (!fs.existsSync(serverEntryPath)) {
    return { ok: false, reason: `缺少后端入口文件 ${entryRel}` };
  }
  if (!fs.existsSync(path.join(clientDistDir, 'index.html'))) {
    return { ok: false, reason: `缺少前端入口文件 ${clientRel}/index.html` };
  }
  if (!fs.existsSync(path.join(seedDir, 'software_engineering.json'))) {
    return { ok: false, reason: `缺少预置题库文件 ${seedRel}/software_engineering.json` };
  }

  const filesMap = manifest.files;
  if (!filesMap || typeof filesMap !== 'object' || Array.isArray(filesMap)) {
    return { ok: false, reason: 'manifest.json 缺少文件校验清单 files' };
  }
  const fileEntries = Object.entries(filesMap);
  if (fileEntries.length === 0) {
    return { ok: false, reason: 'manifest.json 文件校验清单为空' };
  }

  const requiredNormKeys = [
    entryRel.replace(/\\/g, '/'),
    `${clientRel.replace(/\\/g, '/')}/index.html`,
    `${seedRel.replace(/\\/g, '/')}/software_engineering.json`,
  ];
  for (const key of requiredNormKeys) {
    if (!Object.prototype.hasOwnProperty.call(filesMap, key)) {
      return { ok: false, reason: `manifest.json 校验清单缺少关键文件 ${key}` };
    }
  }

  for (const [relPath, meta] of fileEntries) {
    if (!meta || typeof meta !== 'object') {
      return { ok: false, reason: `manifest.json 条目格式无效：${relPath}` };
    }
    const expectedSha = String(meta.sha256 || '').trim().toUpperCase();
    const expectedSize = Number(meta.size);
    if (!/^[A-F0-9]{64}$/.test(expectedSha) || !Number.isFinite(expectedSize) || expectedSize < 0) {
      return { ok: false, reason: `manifest.json 校验字段非法：${relPath}` };
    }

    let fullPath;
    try {
      fullPath = resolveInsideDir(resolvedDir, relPath);
    } catch (err) {
      return { ok: false, reason: err instanceof Error ? err.message : String(err) };
    }

    if (!fs.existsSync(fullPath)) {
      return { ok: false, reason: `业务包文件缺失：${relPath}` };
    }
    const stat = fs.statSync(fullPath);
    if (stat.size !== expectedSize) {
      return { ok: false, reason: `业务包文件大小不一致：${relPath}` };
    }
    const actualSha = computeFileSha256Sync(fullPath);
    if (actualSha !== expectedSha) {
      return { ok: false, reason: `业务包文件 SHA256 校验失败：${relPath}` };
    }
  }

  return {
    ok: true,
    manifest,
    version: manifestVersion,
    minShellVersion,
    bundleDir: resolvedDir,
    serverEntryPath,
    clientDistDir,
    seedDir,
  };
}

function pruneObsoleteBundles(hotUpdateDir, keepVersions) {
  const bundlesRoot = getBundlesRootDir(hotUpdateDir);
  if (!fs.existsSync(bundlesRoot)) return;
  const keepSet = new Set(keepVersions.filter(Boolean).map((v) => normalizeVersion(v)));
  try {
    for (const entry of fs.readdirSync(bundlesRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (!keepSet.has(normalizeVersion(entry.name))) {
        fs.rmSync(path.join(bundlesRoot, entry.name), { recursive: true, force: true });
      }
    }
  } catch {
    // best-effort cleanup
  }
}

/**
 * Resolves ordered boot candidates: [pendingHot?, activeHot?, builtin].
 * Automatically quarantines corrupted, incompatible, or crash-looping bundles.
 */
export function resolveBootCandidates({
  hotUpdateDir,
  shellVersion,
  builtinVersion,
  builtinPaths,
  enableHotUpdates = true,
}) {
  const cleanShellVer = normalizeVersion(shellVersion);
  const cleanBuiltinVer = normalizeVersion(builtinVersion);
  const candidates = [];
  const warnings = [];

  if (enableHotUpdates && hotUpdateDir) {
    const state = readHotUpdateState(hotUpdateDir);
    let stateMutated = false;

    const rawList = [];
    if (state.pendingVersion) rawList.push({ version: state.pendingVersion, isPending: true });
    if (state.activeVersion && state.activeVersion !== state.pendingVersion) {
      rawList.push({ version: state.activeVersion, isPending: false });
    }
    if (
      state.previousActiveVersion &&
      state.previousActiveVersion !== state.pendingVersion &&
      state.previousActiveVersion !== state.activeVersion
    ) {
      rawList.push({ version: state.previousActiveVersion, isPending: false });
    }

    for (const item of rawList) {
      const ver = normalizeVersion(item.version);
      if (!ver) continue;

      // Built-in version is equal or newer (e.g. user installed a newer full .exe)
      if (compareSemver(ver, cleanBuiltinVer) <= 0) {
        if (state.pendingVersion === ver) {
          state.pendingVersion = null;
          stateMutated = true;
        }
        if (state.activeVersion === ver) {
          state.activeVersion = null;
          stateMutated = true;
        }
        if (state.previousActiveVersion === ver) {
          state.previousActiveVersion = null;
          stateMutated = true;
        }
        continue;
      }

      if (state.failedVersions[ver]) {
        if (state.pendingVersion === ver) {
          state.pendingVersion = null;
          stateMutated = true;
        }
        if (state.activeVersion === ver) {
          state.activeVersion = null;
          stateMutated = true;
        }
        continue;
      }

      const attempts = Number(state.bootAttempts[ver] || 0);
      if (attempts >= MAX_BOOT_ATTEMPTS) {
        const reason = `业务包 v${ver} 连续启动异常（已尝试 ${attempts} 次），已自动熔断并回退。`;
        state.failedVersions[ver] = { reason, failedAt: new Date().toISOString() };
        if (state.pendingVersion === ver) state.pendingVersion = null;
        if (state.activeVersion === ver) state.activeVersion = null;
        if (state.bootingVersion === ver) state.bootingVersion = null;
        stateMutated = true;
        warnings.push(reason);
        continue;
      }

      const bDir = getBundleDir(hotUpdateDir, ver);
      const validation = validateBundleDirectory(bDir, ver, cleanShellVer);
      if (!validation.ok) {
        const reason = `业务包 v${ver} 完整性校验失败：${validation.reason}`;
        state.failedVersions[ver] = { reason, failedAt: new Date().toISOString() };
        if (state.pendingVersion === ver) state.pendingVersion = null;
        if (state.activeVersion === ver) state.activeVersion = null;
        stateMutated = true;
        warnings.push(reason);
        continue;
      }

      candidates.push({
        source: 'hot_bundle',
        version: validation.version,
        minShellVersion: validation.minShellVersion,
        bundleDir: validation.bundleDir,
        serverEntryPath: validation.serverEntryPath,
        clientDistDir: validation.clientDistDir,
        seedDir: validation.seedDir,
        isPending: item.isPending,
      });
    }

    if (stateMutated) {
      writeHotUpdateStateAtomic(hotUpdateDir, state);
    }
  }

  candidates.push({
    source: 'builtin',
    version: cleanBuiltinVer,
    minShellVersion: cleanShellVer,
    bundleDir: null,
    serverEntryPath: builtinPaths.serverEntryPath,
    clientDistDir: builtinPaths.clientDistDir,
    seedDir: builtinPaths.seedDir,
    isPending: false,
  });

  return { candidates, warnings };
}

async function defaultHealthCheck(handle) {
  const res = await fetch(`${handle.url}/api/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) {
    throw new Error(`/api/health 返回异常状态 HTTP ${res.status}`);
  }
  const data = await res.json();
  if (data?.clientReady === false) {
    throw new Error('热更新业务包未检测到可用的前端静态资源（clientReady=false）');
  }
}

/**
 * Boots the embedded server trying validated hot bundles first, and automatically
 * rolling back to a previous known-good bundle or the built-in version if anything fails.
 */
export async function bootEmbeddedServerWithFallback({
  hotUpdateDir,
  shellVersion,
  builtinVersion,
  builtinPaths,
  enableHotUpdates = true,
  shellAnchorUrl = import.meta.url,
  startServerBaseOptions = {},
  importModule = (url) => import(url),
  healthCheck = defaultHealthCheck,
}) {
  const cleanShellVer = normalizeVersion(shellVersion);
  const cleanBuiltinVer = normalizeVersion(builtinVersion);

  let hookReady = false;
  if (enableHotUpdates && hotUpdateDir) {
    hookReady = installShellNodeModulesHook(hotUpdateDir, shellAnchorUrl);
  }

  const effectiveHotEnabled = Boolean(enableHotUpdates && hotUpdateDir && hookReady);
  const { candidates, warnings } = resolveBootCandidates({
    hotUpdateDir,
    shellVersion: cleanShellVer,
    builtinVersion: cleanBuiltinVer,
    builtinPaths,
    enableHotUpdates: effectiveHotEnabled,
  });

  const failureReasons = [...warnings];

  for (const candidate of candidates) {
    const isHot = candidate.source === 'hot_bundle';

    if (isHot) {
      const state = readHotUpdateState(hotUpdateDir);
      state.bootingVersion = candidate.version;
      state.bootAttempts[candidate.version] = Number(state.bootAttempts[candidate.version] || 0) + 1;
      writeHotUpdateStateAtomic(hotUpdateDir, state);
    }

    let handle = null;
    try {
      const entryUrl = pathToFileURL(path.resolve(candidate.serverEntryPath)).href;
      const mod = await importModule(entryUrl);
      if (typeof mod?.startServer !== 'function') {
        throw new Error('服务端入口模块未导出 startServer() 函数');
      }

      const fallbackNotice =
        failureReasons.length > 0
          ? `热更新包启动异常，已自动安全回退至${isHot ? `上一稳定版本 v${candidate.version}` : `安装包内置版本 v${candidate.version}`}：${failureReasons[failureReasons.length - 1]}`
          : undefined;

      handle = await mod.startServer({
        ...startServerBaseOptions,
        seedDir: candidate.seedDir,
        clientDistDir: candidate.clientDistDir,
        runtimeMeta: {
          appVersion: candidate.version,
          shellVersion: cleanShellVer,
          minShellVersion: candidate.minShellVersion,
          runtimeMode: 'desktop',
          bundleSource: candidate.source,
          hotUpdateDir: effectiveHotEnabled ? path.resolve(hotUpdateDir) : undefined,
          hotUpdateSupported: effectiveHotEnabled,
          fallbackNotice,
        },
      });

      if (isHot) {
        await healthCheck(handle);

        const state = readHotUpdateState(hotUpdateDir);
        const prevActive =
          state.activeVersion && state.activeVersion !== candidate.version
            ? state.activeVersion
            : state.previousActiveVersion;
        state.activeVersion = candidate.version;
        state.previousActiveVersion = prevActive && prevActive !== candidate.version ? prevActive : null;
        if (state.pendingVersion === candidate.version) {
          state.pendingVersion = null;
        }
        state.bootingVersion = null;
        delete state.bootAttempts[candidate.version];
        writeHotUpdateStateAtomic(hotUpdateDir, state);

        pruneObsoleteBundles(hotUpdateDir, [state.activeVersion, state.previousActiveVersion]);
      }

      return {
        handle,
        candidate,
        fallbackNotice,
      };
    } catch (err) {
      if (handle) {
        try {
          await handle.close();
        } catch {
          // ignore close errors during rollback
        }
      }

      if (!isHot) {
        // Built-in fallback itself failed — rethrow so Electron displays startup error dialog
        throw err;
      }

      const reason = `v${candidate.version} 加载失败（${err instanceof Error ? err.message : String(err)}）`;
      console.error(`[ExamStudio HotUpdate] ${reason}，正在回退...`);
      failureReasons.push(reason);

      const state = readHotUpdateState(hotUpdateDir);
      state.failedVersions[candidate.version] = {
        reason,
        failedAt: new Date().toISOString(),
      };
      if (state.pendingVersion === candidate.version) state.pendingVersion = null;
      if (state.activeVersion === candidate.version) state.activeVersion = null;
      if (state.previousActiveVersion === candidate.version) state.previousActiveVersion = null;
      if (state.bootingVersion === candidate.version) state.bootingVersion = null;
      writeHotUpdateStateAtomic(hotUpdateDir, state);
    }
  }

  throw new Error('未能启动任何可用的服务端版本。');
}
