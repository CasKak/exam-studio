import { Router } from 'express';
import type { DatabaseContext } from '../db/connection';
import {
  exportFullBackup,
  getAppSettings,
  getPublicAppSettings,
  restoreFullBackup,
  updateAppSettings,
} from '../db/repositories';
import {
  cancelUpdateDownload,
  checkForUpdates,
  getCurrentAppVersion,
  getUpdateDownloadStatus,
  getUpdaterRuntimeMeta,
  GITEE_REPO_URL,
  GITHUB_REPO_URL,
  launchDownloadedInstaller,
  startInAppUpdateDownload,
} from '../services/updater';
import {
  resolveUninstallInfo,
  triggerOneClickUninstall,
} from '../services/uninstaller';
import type { UpdateSourcePreference, UpdateStrategyMode } from '@shared/types';

export interface SettingsRouterOptions {
  onBeforeInstallUpdate?: (installerPath: string) => void;
  onApplyHotUpdate?: (bundleDir: string, version: string) => void;
  onBeforeUninstall?: () => void;
}

export function createSettingsRouter(
  ctx: DatabaseContext,
  options?: SettingsRouterOptions,
): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const settings = getPublicAppSettings(ctx.db);
    const runtime = getUpdaterRuntimeMeta();
    res.json({
      settings,
      dataDir: ctx.dataDir,
      dbPath: ctx.dbPath,
      appVersion: getCurrentAppVersion(),
      shellVersion: runtime.shellVersion,
      minShellVersion: runtime.minShellVersion,
      runtimeMode: runtime.runtimeMode,
      bundleSource: runtime.bundleSource,
      hotUpdateSupported: runtime.hotUpdateSupported,
      fallbackNotice: runtime.fallbackNotice,
      repoUrl: GITEE_REPO_URL,
      giteeRepoUrl: GITEE_REPO_URL,
      githubRepoUrl: GITHUB_REPO_URL,
    });
  });

  router.get('/check-update', async (req, res) => {
    const rawSource = String(req.query.source || 'auto').toLowerCase();
    const preferredSource: UpdateSourcePreference =
      rawSource === 'gitee' || rawSource === 'github' ? rawSource : 'auto';
    const result = await checkForUpdates({ preferredSource });
    res.json(result);
  });

  router.post('/download-update', async (req, res) => {
    const rawSource = String(req.body?.source || 'auto').toLowerCase();
    const source: UpdateSourcePreference =
      rawSource === 'gitee' || rawSource === 'github' ? rawSource : 'auto';
    const rawMode = String(req.body?.mode || 'auto').toLowerCase();
    const mode: UpdateStrategyMode =
      rawMode === 'hot_bundle' || rawMode === 'full_installer' ? rawMode : 'auto';
    const status = await startInAppUpdateDownload({ source, mode });
    res.json({ status });
  });

  router.get('/update-download-status', (_req, res) => {
    res.json({ status: getUpdateDownloadStatus() });
  });

  router.post('/cancel-update-download', (_req, res) => {
    res.json({ status: cancelUpdateDownload() });
  });

  router.post('/install-update', (_req, res) => {
    const result = launchDownloadedInstaller({
      onBeforeQuit: options?.onBeforeInstallUpdate,
      onApplyHotUpdate: options?.onApplyHotUpdate,
    });
    res.status(result.ok ? 200 : 400).json(result);
  });

  router.get('/uninstall-info', (_req, res) => {
    const info = resolveUninstallInfo({ dataDir: ctx.dataDir });
    res.json(info);
  });

  router.post('/uninstall', (req, res) => {
    const confirm = req.body?.confirm === true;
    const deleteUserData = req.body?.deleteUserData !== false;
    const quitCallback =
      options?.onBeforeUninstall ??
      (options?.onBeforeInstallUpdate ? () => options.onBeforeInstallUpdate?.('') : undefined);
    const result = triggerOneClickUninstall({
      confirm,
      deleteUserData,
      dataDir: ctx.dataDir,
      onBeforeQuit: quitCallback,
    });
    res.status(result.ok ? 200 : 400).json(result);
  });

  router.patch('/', (req, res) => {
    const settings = updateAppSettings(ctx.db, req.body || {});
    res.json({ settings });
  });

  router.post('/test-llm', async (req, res) => {
    const stored = getAppSettings(ctx.db);
    const llmBaseUrl = String(req.body?.llmBaseUrl || stored.llmBaseUrl || '').trim();
    const llmApiKey = String(req.body?.llmApiKey || stored.llmApiKey || '').trim();
    const llmModel = String(req.body?.llmModel || stored.llmModel || 'gpt-4o-mini').trim();
    if (!llmBaseUrl || !llmApiKey) {
      res.status(400).json({ ok: false, error: '请填写 API Base URL 与 API Key（或先保存密钥）。' });
      return;
    }
    try {
      const endpoint = `${llmBaseUrl.replace(/\/+$/, '')}/chat/completions`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${llmApiKey}`,
        },
        body: JSON.stringify({
          model: llmModel,
          max_tokens: 16,
          messages: [{ role: 'user', content: '回复 OK 即可' }],
        }),
      });
      if (!response.ok) {
        const txt = await response.text().catch(() => '');
        res.status(200).json({ ok: false, error: `HTTP ${response.status}: ${txt.slice(0, 160)}` });
        return;
      }
      res.json({ ok: true, message: '大模型 API 连接测试成功。' });
    } catch (err) {
      res.status(200).json({ ok: false, error: (err as Error).message });
    }
  });

  router.get('/backup', (_req, res) => {
    const backup = exportFullBackup(ctx.db);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="exam-studio-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    );
    res.send(JSON.stringify(backup, null, 2));
  });

  router.post('/restore', (req, res) => {
    const backup = req.body;
    if (!backup || typeof backup !== 'object' || Array.isArray(backup)) {
      res.status(400).json({ error: '无效的备份 JSON 数据。' });
      return;
    }
    const allowEmpty =
      req.query.allowEmpty === '1' ||
      (backup as Record<string, unknown>).__allowEmpty === true;
    const result = restoreFullBackup(ctx.db, backup, {
      dbPath: ctx.dbPath,
      allowEmpty,
    });
    res.json({ ok: true, ...result });
  });

  return router;
}
