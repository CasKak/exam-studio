#!/usr/bin/env node
/**
 * Packs ExamStudio lightweight hot-update bundle:
 * - release/ExamStudio-bundle-<version>.zip
 * - release/ExamStudio-bundle-<version>.json
 *
 * Includes dist/server/index.mjs -> server/index.mjs, dist/client/** -> client/**, seed/** -> seed/**,
 * plus manifest.json, and performs an automated round-trip extraction + validateBundleDirectory() check.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createZipBuffer, extractZipToDirectory } from '../shared/zipArchive.mjs';
import { validateBundleDirectory } from '../electron/hotUpdateManager.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

const IGNORED_NAMES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini', '.gitkeep']);
const IGNORED_EXTENSIONS = new Set(['.tmp', '.bak', '.swp', '.log', '.map']);

function shouldExcludeFile(name) {
  if (IGNORED_NAMES.has(name)) return true;
  if (name.startsWith('~$')) return true;
  const ext = path.extname(name).toLowerCase();
  if (IGNORED_EXTENSIONS.has(ext)) return true;
  return false;
}

function normalizeVersion(raw) {
  return String(raw || '').trim().replace(/^v/i, '');
}

function sha256Upper(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();
}

function collectDirectoryFiles(sourceDir, targetPrefix, entriesMap) {
  if (!fs.existsSync(sourceDir)) {
    throw new Error(`Required directory not found: ${sourceDir}`);
  }

  const walk = (currentDir, relBase) => {
    const dirents = fs.readdirSync(currentDir, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
    );
    for (const dirent of dirents) {
      if (shouldExcludeFile(dirent.name)) continue;
      const absPath = path.join(currentDir, dirent.name);
      const relPosix = relBase ? `${relBase}/${dirent.name}` : dirent.name;
      if (dirent.isDirectory()) {
        walk(absPath, relPosix);
      } else if (dirent.isFile()) {
        const zipPath = `${targetPrefix}/${relPosix}`;
        const data = fs.readFileSync(absPath);
        entriesMap.set(zipPath, data);
      }
    }
  };

  walk(sourceDir, '');
}

function main() {
  const pkgPath = path.join(projectRoot, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8').replace(/^\uFEFF/, ''));

  const version = normalizeVersion(pkg.version);
  if (!version) {
    throw new Error('package.json is missing a valid version');
  }
  const minShellVersion = normalizeVersion(pkg?.examStudio?.minShellVersion) || version;

  const serverEntrySrc = path.join(projectRoot, 'dist', 'server', 'index.mjs');
  const clientDistSrc = path.join(projectRoot, 'dist', 'client');
  const seedSrc = path.join(projectRoot, 'seed');

  if (!fs.existsSync(serverEntrySrc)) {
    throw new Error(`Built server entry not found: ${serverEntrySrc}. Run "npm run build" first.`);
  }
  if (!fs.existsSync(path.join(clientDistSrc, 'index.html'))) {
    throw new Error(`Built client dist not found: ${clientDistSrc}/index.html. Run "npm run build" first.`);
  }
  if (!fs.existsSync(path.join(seedSrc, 'software_engineering.json'))) {
    throw new Error(`Seed question bank not found: ${seedSrc}/software_engineering.json.`);
  }

  const fileBuffers = new Map();
  fileBuffers.set('server/index.mjs', fs.readFileSync(serverEntrySrc));
  collectDirectoryFiles(clientDistSrc, 'client', fileBuffers);
  collectDirectoryFiles(seedSrc, 'seed', fileBuffers);

  const sortedPaths = [...fileBuffers.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const filesManifest = {};
  for (const relPath of sortedPaths) {
    const data = fileBuffers.get(relPath);
    filesManifest[relPath] = {
      size: data.length,
      sha256: sha256Upper(data),
    };
  }

  const manifest = {
    schemaVersion: 1,
    appName: 'exam-studio',
    version,
    minShellVersion,
    entry: 'server/index.mjs',
    clientDir: 'client',
    seedDir: 'seed',
    files: filesManifest,
  };

  const manifestBuf = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  const zipEntries = [
    { name: 'manifest.json', data: manifestBuf },
    ...sortedPaths.map((name) => ({ name, data: fileBuffers.get(name) })),
  ];

  const zipBuffer = createZipBuffer(zipEntries);
  const bundleSha256 = sha256Upper(zipBuffer);
  const bundleSize = zipBuffer.length;

  const releaseDir = path.join(projectRoot, 'release');
  fs.mkdirSync(releaseDir, { recursive: true });

  const bundleFileName = `ExamStudio-bundle-${version}.zip`;
  const metaFileName = `ExamStudio-bundle-${version}.json`;
  const zipPath = path.join(releaseDir, bundleFileName);
  const metaPath = path.join(releaseDir, metaFileName);

  fs.writeFileSync(zipPath, zipBuffer);

  const companionMeta = {
    schemaVersion: 1,
    version,
    minShellVersion,
    bundleFileName,
    bundleSha256,
    bundleSize,
    createdAt: new Date().toISOString(),
  };
  fs.writeFileSync(metaPath, `${JSON.stringify(companionMeta, null, 2)}\n`, 'utf8');

  // Automated round-trip extraction + validateBundleDirectory() integrity self-check
  const verifyTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exam-studio-bundle-verify-'));
  try {
    extractZipToDirectory(zipPath, verifyTmpDir);
    const validation = validateBundleDirectory(verifyTmpDir, version, minShellVersion);
    if (!validation.ok) {
      throw new Error(`Hot bundle round-trip validation failed: ${validation.reason}`);
    }
    const validationCur = validateBundleDirectory(verifyTmpDir, version, version);
    if (!validationCur.ok) {
      throw new Error(`Hot bundle validation against current shell failed: ${validationCur.reason}`);
    }
  } finally {
    fs.rmSync(verifyTmpDir, { recursive: true, force: true });
  }

  console.log('=== ExamStudio Hot-Update Bundle Packed ===');
  console.log(`Version         : v${version} (minShellVersion: v${minShellVersion})`);
  console.log(`Bundled files   : ${sortedPaths.length} files (+ manifest.json)`);
  console.log(`Bundle ZIP      : ${zipPath} (${(bundleSize / (1024 * 1024)).toFixed(2)} MB)`);
  console.log(`Bundle SHA-256  : ${bundleSha256}`);
  console.log(`Companion JSON  : ${metaPath}`);
  console.log('Round-trip check: PASS (extractZipToDirectory + validateBundleDirectory)');
}

try {
  main();
} catch (err) {
  console.error(`[pack:hot ERROR] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
