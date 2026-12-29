import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type {
  RuntimeMode,
  UninstallCleanupTarget,
  UninstallInfo,
  UninstallTriggerResult,
} from '@shared/types';
import { getUpdaterRuntimeMeta } from './updater';

export const UTF8_BOM = '\uFEFF';
const PREFERRED_UNINSTALLER_NAME = 'Uninstall ExamStudio 智能题库.exe';
const UNINSTALLER_FILE_RE = /^Uninstall.*\.exe$/i;
const DEV_EXEC_NAMES = new Set(['electron.exe', 'node.exe', 'tsx.exe', 'electron', 'node']);

let uninstallInProgress = false;

export function resetUninstallStateForTest(): void {
  uninstallInProgress = false;
}

function normalizeWinCompare(p: string): string {
  return path.win32.resolve(p).replace(/[\\/]+$/, '').toLowerCase();
}

function isDriveRoot(p: string): boolean {
  const normalized = path.win32.resolve(p);
  return /^[a-z]:\\?$/i.test(normalized) || /^\\\\[^\\]+\\[^\\]+\\?$/.test(normalized);
}

export type CleanupDirKind =
  | 'install'
  | 'user_data'
  | 'updater_local'
  | 'update_temp'
  | 'custom_data';

/**
 * Strict safety whitelist to ensure the uninstall helper can never target a drive root,
 * Windows system directory, user profile root, or arbitrary unrelated folder.
 */
export function isSafeCleanupDir(
  targetDir: string | undefined,
  kind: CleanupDirKind,
  env: NodeJS.ProcessEnv = process.env,
  tmpDir: string = os.tmpdir(),
): boolean {
  if (!targetDir || typeof targetDir !== 'string' || !targetDir.trim()) return false;
  if (!path.win32.isAbsolute(targetDir)) return false;

  const resolved = path.win32.resolve(targetDir);
  if (isDriveRoot(resolved)) return false;

  const norm = normalizeWinCompare(resolved);
  const baseName = path.win32.basename(resolved).toLowerCase();
  const parentNorm = normalizeWinCompare(path.win32.dirname(resolved));

  const protectedRoots = new Set<string>();
  const addProtected = (raw?: string) => {
    if (!raw || !raw.trim() || !path.win32.isAbsolute(raw)) return;
    protectedRoots.add(normalizeWinCompare(raw));
  };

  addProtected(env.SystemRoot || 'C:\\Windows');
  addProtected(env.WINDIR || 'C:\\Windows');
  addProtected(env.ProgramFiles || 'C:\\Program Files');
  addProtected(env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)');
  addProtected(env.ProgramData || 'C:\\ProgramData');
  addProtected(env.USERPROFILE);
  addProtected(env.APPDATA);
  addProtected(env.LOCALAPPDATA);
  addProtected(tmpDir);
  addProtected(env.TEMP);
  addProtected(env.TMP);
  if (env.USERPROFILE && path.win32.isAbsolute(env.USERPROFILE)) {
    addProtected(path.win32.join(env.USERPROFILE, 'Desktop'));
    addProtected(path.win32.join(env.USERPROFILE, 'Documents'));
    addProtected(path.win32.join(env.USERPROFILE, 'Downloads'));
    addProtected(path.win32.join(env.USERPROFILE, 'AppData'));
  }
  if (env.LOCALAPPDATA && path.win32.isAbsolute(env.LOCALAPPDATA)) {
    addProtected(path.win32.join(env.LOCALAPPDATA, 'Programs'));
  }

  if (protectedRoots.has(norm)) return false;

  // Never allow top-level Windows / Users / Program Files directories
  if (/^[a-z]:\\(windows|users|program files|program files \(x86\)|programdata)$/i.test(norm)) {
    return false;
  }

  switch (kind) {
    case 'user_data': {
      if (baseName !== 'exam-studio') return false;
      if (!env.APPDATA || !path.win32.isAbsolute(env.APPDATA)) return false;
      return parentNorm === normalizeWinCompare(env.APPDATA);
    }
    case 'updater_local': {
      if (baseName !== 'exam-studio-updater') return false;
      if (!env.LOCALAPPDATA || !path.win32.isAbsolute(env.LOCALAPPDATA)) return false;
      return parentNorm === normalizeWinCompare(env.LOCALAPPDATA);
    }
    case 'update_temp': {
      if (baseName !== 'exam-studio-updates') return false;
      if (!tmpDir || !path.win32.isAbsolute(tmpDir)) return false;
      return parentNorm === normalizeWinCompare(tmpDir);
    }
    case 'custom_data': {
      // Only allow custom dataDir cleanup if it is clearly an ExamStudio data folder
      // (either inside exam-studio or named exam-studio / exam-studio-data).
      if (baseName === 'exam-studio' || baseName === 'exam-studio-data') {
        return true;
      }
      const parentBase = path.win32.basename(path.win32.dirname(resolved)).toLowerCase();
      return baseName === 'data' && parentBase === 'exam-studio';
    }
    case 'install': {
      // Install directory may be user-customized via NSIS, so we verify it is not a system/profile root
      // (caller also verifies Uninstall*.exe exists directly inside this directory).
      return !norm.startsWith(`${normalizeWinCompare(env.SystemRoot || 'C:\\Windows')}\\`);
    }
    default:
      return false;
  }
}

export interface ResolveUninstallInfoOptions {
  platform?: NodeJS.Platform;
  runtimeMode?: RuntimeMode;
  execPath?: string;
  dataDir?: string;
  env?: NodeJS.ProcessEnv;
  tmpDir?: string;
  existsSync?: (p: string) => boolean;
  readdirSync?: (p: string) => string[];
}

function findUninstallerInDir(
  installDir: string,
  existsSync: (p: string) => boolean,
  readdirSync: (p: string) => string[],
): string | undefined {
  const preferred = path.win32.join(installDir, PREFERRED_UNINSTALLER_NAME);
  if (existsSync(preferred)) {
    return preferred;
  }
  try {
    const entries = readdirSync(installDir);
    const matched = entries.find((name) => UNINSTALLER_FILE_RE.test(name));
    if (matched) {
      return path.win32.join(installDir, matched);
    }
  } catch {
    // ignore directory read failures
  }
  return undefined;
}

export function resolveUninstallInfo(options?: ResolveUninstallInfoOptions): UninstallInfo {
  const platform = options?.platform ?? process.platform;
  const runtimeMode = options?.runtimeMode ?? getUpdaterRuntimeMeta().runtimeMode;
  const execPath = options?.execPath ?? process.execPath;
  const env = options?.env ?? process.env;
  const tmpDir = options?.tmpDir ?? os.tmpdir();
  const existsSync = options?.existsSync ?? ((p: string) => fs.existsSync(p));
  const readdirSync = options?.readdirSync ?? ((p: string) => fs.readdirSync(p));

  const dataDir = options?.dataDir || env.EXAM_STUDIO_DATA_DIR || '';
  const appDataUserDir =
    env.APPDATA && path.win32.isAbsolute(env.APPDATA)
      ? path.win32.join(env.APPDATA, 'exam-studio')
      : undefined;
  const updaterLocalDir =
    env.LOCALAPPDATA && path.win32.isAbsolute(env.LOCALAPPDATA)
      ? path.win32.join(env.LOCALAPPDATA, 'exam-studio-updater')
      : undefined;
  const updateTempDir =
    tmpDir && path.win32.isAbsolute(tmpDir)
      ? path.win32.join(tmpDir, 'exam-studio-updates')
      : undefined;

  const cacheDirs = [updaterLocalDir, updateTempDir].filter((p): p is string => Boolean(p));

  const buildCleanupTargets = (installDir?: string): UninstallCleanupTarget[] => {
    const targets: UninstallCleanupTarget[] = [];
    if (installDir) {
      targets.push({
        id: 'install_dir',
        label: '程序安装目录与可执行文件',
        description: '移除 ExamStudio 主程序及配套运行环境，释放磁盘空间。',
        paths: [installDir],
        optional: false,
      });
    }
    targets.push({
      id: 'shortcuts_registry',
      label: '桌面/开始菜单快捷方式与系统卸载项',
      description: '清除桌面图标、开始菜单快捷方式及 Windows「设置 → 应用」注册表记录。',
      paths: [],
      optional: false,
    });
    if (cacheDirs.length > 0) {
      targets.push({
        id: 'cache_dirs',
        label: '临时更新包与缓存文件',
        description: '清理检查更新时下载的安装包分卷与临时缓存，避免 C 盘空间残留。',
        paths: cacheDirs,
        optional: false,
      });
    }
    const userDataPaths = Array.from(
      new Set([appDataUserDir, dataDir].filter((p): p is string => Boolean(p))),
    );
    targets.push({
      id: 'user_data',
      label: '本地题库数据、错题本、热更新包与设置缓存',
      description: '包含自建课程、做题记录、错题本数据库与轻量热更新包（可在卸载弹窗中按需选择彻底清理或保留）。',
      paths: userDataPaths,
      optional: true,
    });
    return targets;
  };

  if (platform !== 'win32') {
    return {
      supported: false,
      reason: 'not_windows',
      reasonMessage: '当前非 Windows 系统，不支持调用 Windows 安装卸载向导。',
      userDataDir: appDataUserDir,
      dataDir,
      cacheDirs,
      cleanupTargets: buildCleanupTargets(),
    };
  }

  if (runtimeMode !== 'desktop') {
    return {
      supported: false,
      reason: 'not_desktop_shell',
      reasonMessage: '当前运行在网页/本地工作区模式，未安装为 Windows 桌面应用；直接关闭并删除项目目录即可，不会在系统注册表留下残留。',
      userDataDir: appDataUserDir,
      dataDir,
      cacheDirs,
      cleanupTargets: buildCleanupTargets(),
    };
  }

  const execBase = path.win32.basename(execPath).toLowerCase();
  if (DEV_EXEC_NAMES.has(execBase)) {
    return {
      supported: false,
      reason: 'dev_runtime',
      reasonMessage: '当前处于开发调试运行模式（未通过安装包安装），已自动禁用卸载按钮以保护本地工程目录。',
      userDataDir: appDataUserDir,
      dataDir,
      cacheDirs,
      cleanupTargets: buildCleanupTargets(),
    };
  }

  const installDir = path.win32.dirname(execPath);
  const uninstallerPath = isSafeCleanupDir(installDir, 'install', env, tmpDir)
    ? findUninstallerInDir(installDir, existsSync, readdirSync)
    : undefined;

  if (!uninstallerPath) {
    return {
      supported: false,
      reason: 'uninstaller_not_found',
      reasonMessage: '当前为免安装绿色版或安装目录下未找到自带卸载程序，直接关闭软件并删除所在文件夹即可。',
      installDir,
      userDataDir: appDataUserDir,
      dataDir,
      cacheDirs,
      cleanupTargets: buildCleanupTargets(installDir),
    };
  }

  return {
    supported: true,
    installDir,
    uninstallerPath,
    userDataDir: appDataUserDir,
    dataDir,
    cacheDirs,
    cleanupTargets: buildCleanupTargets(installDir),
  };
}

function psQuote(value: string): string {
  return `'${String(value).replace(/'/g, "''")}'`;
}

export interface UninstallScriptParams {
  parentPid: number;
  installDir: string;
  uninstallerPath: string;
  deleteUserData: boolean;
  userDataDir?: string;
  extraDataDir?: string;
  cacheDirs: string[];
}

/**
 * Generates a self-deleting PowerShell helper script that:
 * 1. Waits for ExamStudio (and its Electron child processes) to exit and release file locks;
 * 2. Runs the official NSIS uninstaller silently (/S, plus --delete-app-data when requested);
 * 3. Sweeps remaining updater/temp caches (and userData when requested) with brief retries;
 * 4. Displays a topmost Chinese completion dialog summarizing actual cleanup status;
 * 5. Deletes itself from %TEMP%.
 */
export function buildUninstallHelperScript(params: UninstallScriptParams): string {
  const safeCacheLiterals = params.cacheDirs.map((d) => psQuote(d)).join(', ');
  const installDirPrefix = params.installDir.endsWith('\\')
    ? params.installDir
    : `${params.installDir}\\`;

  return [
    '# ExamStudio Clean Uninstall Helper (auto-generated, self-deleting)',
    "$ErrorActionPreference = 'SilentlyContinue'",
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    '',
    `$parentPid = ${Math.max(0, Math.floor(params.parentPid))}`,
    `$installDir = ${psQuote(params.installDir)}`,
    `$installDirPrefix = ${psQuote(installDirPrefix)}`,
    `$uninstallerPath = ${psQuote(params.uninstallerPath)}`,
    `$deleteUserData = $${params.deleteUserData ? 'true' : 'false'}`,
    `$userDataDir = ${psQuote(params.userDataDir || '')}`,
    `$extraDataDir = ${psQuote(params.extraDataDir || '')}`,
    `$cacheDirs = @(${safeCacheLiterals})`,
    '',
    'function Remove-DirWithRetry([string]$dirPath) {',
    '  if (-not $dirPath) { return $true }',
    '  if (-not (Test-Path -LiteralPath $dirPath)) { return $true }',
    '  for ($i = 0; $i -lt 6; $i++) {',
    '    try {',
    '      Remove-Item -LiteralPath $dirPath -Recurse -Force -ErrorAction Stop',
    '    } catch {',
    '      # wait briefly and retry in case Windows Defender or Explorer holds a transient handle',
    '    }',
    '    if (-not (Test-Path -LiteralPath $dirPath)) { return $true }',
    '    Start-Sleep -Milliseconds 400',
    '  }',
    '  return (-not (Test-Path -LiteralPath $dirPath))',
    '}',
    '',
    'function Show-CompletionDialog([string]$title, [string]$message, [bool]$hasWarning) {',
    '  try {',
    '    Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop',
    '    $topForm = New-Object System.Windows.Forms.Form',
    '    $topForm.TopMost = $true',
    '    $topForm.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen',
    '    $icon = if ($hasWarning) { [System.Windows.Forms.MessageBoxIcon]::Warning } else { [System.Windows.Forms.MessageBoxIcon]::Information }',
    '    [System.Windows.Forms.MessageBox]::Show($topForm, $message, $title, [System.Windows.Forms.MessageBoxButtons]::OK, $icon) | Out-Null',
    '    $topForm.Dispose()',
    '  } catch {',
    '    try {',
    '      $wshell = New-Object -ComObject WScript.Shell',
    '      $flags = if ($hasWarning) { 48 } else { 64 }',
    '      $wshell.Popup($message, 0, $title, $flags) | Out-Null',
    '    } catch {',
    '      # headless environment',
    '    }',
    '  }',
    '}',
    '',
    'try {',
    '  # 1. Wait for ExamStudio main & Electron child processes to fully exit and release SQLite/cache locks',
    '  $exitDeadline = (Get-Date).AddSeconds(15)',
    '  while ((Get-Date) -lt $exitDeadline) {',
    '    $stillRunning = $false',
    '    if ($parentPid -gt 0 -and (Get-Process -Id $parentPid -ErrorAction SilentlyContinue)) {',
    '      $stillRunning = $true',
    '    }',
    '    if (-not $stillRunning -and $installDirPrefix) {',
    '      $siblings = Get-Process -ErrorAction SilentlyContinue | Where-Object {',
    '        try {',
    '          $_.Path -and $_.Path.StartsWith($installDirPrefix, [System.StringComparison]::OrdinalIgnoreCase)',
    '        } catch {',
    '          $false',
    '        }',
    '      }',
    '      if ($siblings) { $stillRunning = $true }',
    '    }',
    '    if (-not $stillRunning) { break }',
    '    Start-Sleep -Milliseconds 250',
    '  }',
    '  Start-Sleep -Milliseconds 400',
    '',
    '  # 2. Run built-in NSIS uninstaller silently',
    '  $nsisLaunched = $false',
    '  $nsisError = ""',
    '  if (Test-Path -LiteralPath $uninstallerPath) {',
    "    $uninstallArgs = @('/S')",
    '    if ($deleteUserData) {',
    "      $uninstallArgs += '--delete-app-data'",
    '    }',
    '    try {',
    '      $nsProc = Start-Process -FilePath $uninstallerPath -ArgumentList $uninstallArgs -PassThru -ErrorAction Stop',
    '      $nsisLaunched = $true',
    '      $nsProc.WaitForExit()',
    '    } catch {',
    '      $nsisError = $_.Exception.Message',
    '    }',
    '',
    '    # NSIS copies itself to %TEMP%\\~nsu.tmp\\Au_.exe and exits immediately; wait for Au_.exe and $uninstallerPath removal',
    '    if ($nsisLaunched) {',
    '      $nsisDeadline = (Get-Date).AddSeconds(25)',
    '      while ((Get-Date) -lt $nsisDeadline) {',
    '        $uninstExists = Test-Path -LiteralPath $uninstallerPath',
    "        $auRunning = $null -ne (Get-Process -Name 'Au_' -ErrorAction SilentlyContinue)",
    '        if (-not $uninstExists -and -not $auRunning) { break }',
    '        Start-Sleep -Milliseconds 300',
    '      }',
    '      Start-Sleep -Milliseconds 500',
    '    }',
    '  }',
    '',
    '  # 3. Sweep residual caches and optional user data',
    '  $leftovers = New-Object System.Collections.Generic.List[string]',
    '  $cacheCleaned = $true',
    '  foreach ($cDir in $cacheDirs) {',
    '    if ($cDir -and -not (Remove-DirWithRetry $cDir)) {',
    '      $cacheCleaned = $false',
    '      $leftovers.Add($cDir)',
    '    }',
    '  }',
    '',
    '  $userDataCleaned = $false',
    '  if ($deleteUserData) {',
    '    $userDataCleaned = $true',
    '    if ($userDataDir -and -not (Remove-DirWithRetry $userDataDir)) {',
    '      $userDataCleaned = $false',
    '      $leftovers.Add($userDataDir)',
    '    }',
    '    if ($extraDataDir -and -not (Remove-DirWithRetry $extraDataDir)) {',
    '      $userDataCleaned = $false',
    '      $leftovers.Add($extraDataDir)',
    '    }',
    '  }',
    '',
    '  # Sweep empty/stray files in installDir if NSIS finished successfully',
    '  if ($nsisLaunched -and $installDir -and (Test-Path -LiteralPath $installDir)) {',
    '    if (-not (Remove-DirWithRetry $installDir)) {',
    '      $leftovers.Add($installDir)',
    '    }',
    '  }',
    '',
    '  $installDirRemoved = -not (Test-Path -LiteralPath $installDir)',
    '',
    '  # 4. Present clear, honest Chinese completion dialog',
    '  $lines = New-Object System.Collections.Generic.List[string]',
    '  if ($nsisError) {',
    '    $lines.Add("调用自带卸载程序时遇到异常：$nsisError")',
    '    $lines.Add("")',
    '  }',
    '  if ($installDirRemoved) {',
    '    $lines.Add("✓ 程序安装目录与主程序已删除")',
    '  } else {',
    '    $lines.Add("⚠ 安装目录尚有文件被占用，请重启电脑后手动删除：$installDir")',
    '  }',
    '  if ($nsisLaunched) {',
    '    $lines.Add("✓ 桌面快捷方式、开始菜单图标与系统卸载注册表项已移除")',
    '  }',
    '  if ($cacheCleaned) {',
    '    $lines.Add("✓ 临时更新下载包与缓存已清理")',
    '  } else {',
    '    $lines.Add("⚠ 部分临时更新缓存正被占用，未能全部删除")',
    '  }',
    '  if ($deleteUserData) {',
    '    if ($userDataCleaned) {',
    '      $lines.Add("✓ 本地题库数据库、错题本、热更新包与缓存已彻底清空")',
    '    } else {',
    '      $lines.Add("⚠ 部分本地数据文件正被其他程序占用，未能全部删除")',
    '    }',
    '  } else {',
    '    $lines.Add("○ 已按您的选择保留本地题库与做题记录：$userDataDir")',
    '  }',
    '',
    '  $hasWarning = ($nsisError -ne "") -or (-not $installDirRemoved) -or ($leftovers.Count -gt 0)',
    '  if ($leftovers.Count -gt 0) {',
    '    $lines.Add("")',
    '    $lines.Add("未能自动删除的目录（可能正在被资源管理器或杀毒软件占用）：")',
    '    foreach ($rem in $leftovers) {',
    '      $lines.Add("  - $rem")',
    '    }',
    '  } elseif (-not $hasWarning) {',
    '    $lines.Add("")',
    '    if ($deleteUserData) {',
    '      $lines.Add("电脑中已无 ExamStudio 残留文件，您可以放心关闭此提示。")',
    '    } else {',
    '      $lines.Add("ExamStudio 程序已卸载干净；若日后重新安装，将自动恢复保留的题库与记录。")',
    '    }',
    '  }',
    '',
    '  $title = if ($hasWarning) { "ExamStudio 卸载完成（部分文件需手动确认）" } else { "ExamStudio 智能题库 已卸载完成" }',
    '  $body = [string]::Join([Environment]::NewLine, $lines)',
    '  Show-CompletionDialog $title $body $hasWarning',
    '} finally {',
    '  if ($PSCommandPath -and (Test-Path -LiteralPath $PSCommandPath)) {',
    '    Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue',
    '  }',
    '}',
    '',
  ].join('\r\n');
}

export interface TriggerUninstallOptions {
  deleteUserData: boolean;
  confirm: boolean;
  dataDir?: string;
  onBeforeQuit?: () => void;
  quitDelayMs?: number;
  parentPid?: number;
  resolveInfoOptions?: ResolveUninstallInfoOptions;
  writeFileSync?: (filePath: string, data: string, encoding: BufferEncoding) => void;
  spawnImpl?: typeof spawn;
}

function resolvePowerShellExecutable(env: NodeJS.ProcessEnv = process.env): string {
  const systemRoot = env.SystemRoot || env.WINDIR;
  if (systemRoot && path.win32.isAbsolute(systemRoot)) {
    const full = path.win32.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    if (fs.existsSync(full)) return full;
  }
  return 'powershell.exe';
}

export function triggerOneClickUninstall(options: TriggerUninstallOptions): UninstallTriggerResult {
  if (!options.confirm) {
    return {
      ok: false,
      error: '请先在确认弹窗中勾选确认后再执行卸载。',
    };
  }

  if (uninstallInProgress) {
    return {
      ok: false,
      error: '卸载程序正在启动中，请稍候，切勿重复点击。',
    };
  }

  const env = options.resolveInfoOptions?.env ?? process.env;
  const tmpDir = options.resolveInfoOptions?.tmpDir ?? os.tmpdir();
  const info = resolveUninstallInfo({
    ...options.resolveInfoOptions,
    dataDir: options.dataDir ?? options.resolveInfoOptions?.dataDir,
  });

  if (!info.supported || !info.installDir || !info.uninstallerPath) {
    return {
      ok: false,
      error: info.reasonMessage || '当前运行环境不支持一键卸载，请手动删除程序目录。',
    };
  }

  if (!isSafeCleanupDir(info.installDir, 'install', env, tmpDir)) {
    return {
      ok: false,
      error: '安全校验未通过：安装目录路径异常，已中止自动卸载。',
    };
  }

  const safeUserDataDir =
    info.userDataDir && isSafeCleanupDir(info.userDataDir, 'user_data', env, tmpDir)
      ? info.userDataDir
      : undefined;

  // Only include dataDir as an extra deletion target if it lives outside safeUserDataDir AND passes strict safety check
  let safeExtraDataDir: string | undefined;
  if (info.dataDir && isSafeCleanupDir(info.dataDir, 'custom_data', env, tmpDir)) {
    const normData = normalizeWinCompare(info.dataDir);
    const normUserData = safeUserDataDir ? normalizeWinCompare(safeUserDataDir) : '';
    const isInsideUserData =
      normUserData !== '' && (normData === normUserData || normData.startsWith(`${normUserData}\\`));
    if (!isInsideUserData) {
      safeExtraDataDir = info.dataDir;
    }
  }

  const safeCacheDirs = info.cacheDirs.filter(
    (dir) =>
      isSafeCleanupDir(dir, 'updater_local', env, tmpDir) ||
      isSafeCleanupDir(dir, 'update_temp', env, tmpDir),
  );

  const scriptContent = buildUninstallHelperScript({
    parentPid: options.parentPid ?? process.pid,
    installDir: info.installDir,
    uninstallerPath: info.uninstallerPath,
    deleteUserData: Boolean(options.deleteUserData),
    userDataDir: safeUserDataDir,
    extraDataDir: safeExtraDataDir,
    cacheDirs: safeCacheDirs,
  });

  const suffix = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const scriptPath = path.join(tmpDir, `exam-studio-uninstall-${suffix}.ps1`);
  const writeFile = options.writeFileSync ?? ((p, d, enc) => fs.writeFileSync(p, d, enc));
  const spawnFn = options.spawnImpl ?? spawn;

  try {
    writeFile(scriptPath, `${UTF8_BOM}${scriptContent}`, 'utf8');
  } catch (err) {
    return {
      ok: false,
      error: `无法创建卸载引导脚本：${(err as Error).message}`,
    };
  }

  try {
    const psExe = resolvePowerShellExecutable(env);
    const child = spawnFn(
      psExe,
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-WindowStyle',
        'Hidden',
        '-File',
        scriptPath,
      ],
      {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      },
    );
    child.unref();
  } catch (err) {
    try {
      fs.unlinkSync(scriptPath);
    } catch {
      // ignore cleanup error
    }
    return {
      ok: false,
      error: `无法启动卸载引导程序：${(err as Error).message}`,
    };
  }

  uninstallInProgress = true;
  const quitDelayMs = options.quitDelayMs ?? 350;
  if (options.onBeforeQuit) {
    setTimeout(() => {
      options.onBeforeQuit?.();
    }, quitDelayMs);
  }

  return {
    ok: true,
    willQuit: Boolean(options.onBeforeQuit),
    deleteUserData: Boolean(options.deleteUserData),
    uninstallerPath: info.uninstallerPath,
  };
}
