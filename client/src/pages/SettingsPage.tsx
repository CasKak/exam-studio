import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowsClockwise,
  ArrowSquareOut,
  CheckCircle,
  CloudArrowDown,
  Database,
  DownloadSimple,
  FloppyDisk,
  GearSix,
  Lightning,
  Moon,
  Play,
  ShieldCheck,
  Sparkle,
  Sun,
  Trash,
  UploadSimple,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import type {
  AppSettings,
  HotUpdateIneligibleReason,
  UninstallInfo,
  UpdateCheckResult,
  UpdateDownloadStatus,
  UpdateSource,
  UpdateSourcePreference,
  UpdateStrategyMode,
} from '@shared/types';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { useToast } from '../components/Toast';
import { MarkdownContent } from '../components/MarkdownContent';
import { Modal } from '../components/Modal';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function describeHotIneligibleReason(
  reason: HotUpdateIneligibleReason | undefined,
  minShellVersion?: string,
  currentShellVersion?: string,
): string | null {
  switch (reason) {
    case 'shell_upgrade_required':
      return `此版本需要更新桌面端外壳（要求 >= v${minShellVersion || '新版'}，当前外壳 v${currentShellVersion || '旧版'}），因此需通过全量安装包覆盖升级（保留原有题库与记录）。`;
    case 'not_desktop_shell':
      return '当前处于网页/本地工作区模式，轻量热更新仅适用于已安装的桌面端外壳；您仍可下载全量安装包或手动拉取代码更新。';
    case 'missing_bundle':
      return '该发行版暂未附带轻量热更新业务包，已自动为您切换为全量安装包一键下载升级。';
    case 'missing_sha256':
      return '该发行版缺少业务包 SHA256 校验值，出于安全策略已切换为全量安装包升级。';
    case 'missing_min_shell_version':
      return '该发行版缺少外壳版本兼容性声明，已自动切换为全量安装包升级。';
    default:
      return null;
  }
}

export const SettingsPage: React.FC = () => {
  const {
    settings,
    dataDir,
    dbPath,
    appVersion,
    shellVersion,
    runtimeMode,
    bundleSource,
    fallbackNotice,
    giteeRepoUrl,
    githubRepoUrl,
    updateSettings,
    refreshCourses,
    refreshSettings,
  } = useApp();
  const { notify } = useToast();

  const [form, setForm] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [testingLlm, setTestingLlm] = useState(false);
  const [updateSource, setUpdateSource] = useState<UpdateSourcePreference>('auto');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [downloadStatus, setDownloadStatus] = useState<UpdateDownloadStatus | null>(null);
  const [autoInstallAfterDownload, setAutoInstallAfterDownload] = useState(true);
  const [launchingInstall, setLaunchingInstall] = useState(false);
  const autoLaunchTriggeredRef = useRef(false);
  const [uninstallInfo, setUninstallInfo] = useState<UninstallInfo | null>(null);
  const [uninstallModalOpen, setUninstallModalOpen] = useState(false);
  const [deleteUserDataOnUninstall, setDeleteUserDataOnUninstall] = useState(false);
  const [uninstallConfirmed, setUninstallConfirmed] = useState(false);
  const [uninstalling, setUninstalling] = useState(false);
  const [uninstallStarted, setUninstallStarted] = useState(false);

  const isDownloadActive =
    downloadStatus?.stage === 'downloading' ||
    downloadStatus?.stage === 'merging' ||
    downloadStatus?.stage === 'verifying' ||
    downloadStatus?.stage === 'extracting';

  const isRestarting = downloadStatus?.stage === 'restarting';
  const isHotReady =
    downloadStatus?.stage === 'ready' && downloadStatus?.updateType === 'hot_bundle';

  const handleInstallNow = useCallback(async () => {
    setLaunchingInstall(true);
    try {
      const res = await api.installDownloadedUpdate();
      if (res.ok) {
        if (res.mode === 'hot_bundle' || res.willRestart) {
          notify('正在安全重启桌面端以启用新版业务包...', 'success');
        } else {
          notify(
            res.willQuit
              ? '已启动新版安装向导，当前程序即将自动关闭以完成覆盖升级...'
              : '已启动新版安装向导，请按向导完成安装。',
            'success',
          );
        }
        const st = await api.getUpdateDownloadStatus().catch(() => null);
        if (st?.status) setDownloadStatus(st.status);
      } else {
        notify(res.error || '启动更新失败', 'error');
      }
    } catch (err) {
      notify(`启动更新失败：${(err as Error).message}`, 'error');
    } finally {
      setLaunchingInstall(false);
    }
  }, [notify]);

  useEffect(() => {
    api
      .getUpdateDownloadStatus()
      .then((res) => {
        if (res.status && res.status.stage !== 'idle') {
          setDownloadStatus(res.status);
        }
      })
      .catch(() => {});
    api
      .getUninstallInfo()
      .then((info) => setUninstallInfo(info))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isDownloadActive) return;
    const timer = window.setInterval(() => {
      api
        .getUpdateDownloadStatus()
        .then((res) => {
          setDownloadStatus(res.status);
          if (res.status.stage === 'ready') {
            notify(
              res.status.updateType === 'hot_bundle'
                ? '轻量业务更新包已校验并解压就绪！'
                : '新版安装包已下载并校验完成！',
              'success',
            );
            if (autoInstallAfterDownload && !autoLaunchTriggeredRef.current) {
              autoLaunchTriggeredRef.current = true;
              handleInstallNow();
            }
          } else if (res.status.stage === 'error') {
            notify(res.status.error || '下载更新失败', 'error');
          }
        })
        .catch(() => {});
    }, 600);
    return () => window.clearInterval(timer);
  }, [isDownloadActive, autoInstallAfterDownload, handleInstallNow, notify]);

  const handleStartInAppDownload = async (
    source: UpdateSource | 'auto',
    mode: UpdateStrategyMode = 'auto',
  ) => {
    autoLaunchTriggeredRef.current = false;
    try {
      const res = await api.startUpdateDownload(source, mode);
      setDownloadStatus(res.status);
      if (res.status.stage === 'error') {
        notify(res.status.error || '无法开始下载更新', 'error');
      } else if (res.status.stage === 'ready') {
        notify(
          res.status.updateType === 'hot_bundle'
            ? '轻量业务更新包已就绪，可立即重启启用新版！'
            : '检测到本地已有校验通过的安装包！',
          'success',
        );
        if (autoInstallAfterDownload) {
          autoLaunchTriggeredRef.current = true;
          await handleInstallNow();
        }
      } else {
        notify(
          res.status.updateType === 'hot_bundle'
            ? '已开始下载轻量热更新业务包（免重装）...'
            : '已开始在软件内自动下载全量安装包...',
          'info',
        );
      }
    } catch (err) {
      notify(`启动下载失败：${(err as Error).message}`, 'error');
    }
  };

  const handleCancelDownload = async () => {
    try {
      const res = await api.cancelUpdateDownload();
      setDownloadStatus(res.status);
      notify('已取消下载更新', 'info');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await updateSettings(form);
      setForm(updated);
      notify('系统设置已保存', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClearApiKey = async () => {
    setSaving(true);
    try {
      const updated = await updateSettings({ clearLlmApiKey: true });
      setForm(updated);
      notify('已清除本机保存的 API Key', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTestLlm = async () => {
    setTestingLlm(true);
    try {
      const res = await api.testLlmConnection({
        llmBaseUrl: form.llmBaseUrl,
        llmApiKey: form.llmApiKey || undefined,
        llmModel: form.llmModel,
      });
      if (res.ok) notify(res.message || '连接测试成功', 'success');
      else notify(res.error || '连接失败', 'error');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setTestingLlm(false);
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const res = await api.checkForUpdates(updateSource);
      setUpdateInfo(res);
      if (!res.ok) {
        notify(res.error || '检查更新失败，请检查网络连接', 'error');
      } else if (res.hasUpdate) {
        const srcLabel = res.source === 'github' ? 'GitHub' : 'Gitee';
        notify(
          res.recommendedStrategy === 'hot_bundle'
            ? `检测到新版本 v${res.latestVersion}（来源：${srcLabel}），支持免重装轻量热更新`
            : `检测到新版本 v${res.latestVersion}（来源：${srcLabel}），支持覆盖安装升级`,
          'info',
        );
      } else {
        notify(`当前已是最新版本 v${res.currentVersion}`, 'success');
      }
    } catch (err) {
      notify(`检查更新失败：${(err as Error).message}`, 'error');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleRestoreFile = async (file: File) => {
    if (!window.confirm('从备份恢复将覆盖当前所有课程、题库、设置与历史练习记录（系统会自动保存一份回滚副本），确定继续吗？')) {
      return;
    }
    setRestoring(true);
    try {
      const text = await file.text();
      const json = JSON.parse(text) as Record<string, unknown>;
      const res = await api.restoreBackup(json);
      await Promise.all([refreshSettings(), refreshCourses()]);
      notify(`备份恢复成功：已恢复 ${res.restoredCourses} 门课程、${res.restoredQuestions} 道题目，界面与规则已同步。`, 'success');
    } catch (err) {
      notify(`恢复失败：${(err as Error).message}`, 'error');
    } finally {
      setRestoring(false);
    }
  };

  const handleOpenUninstallModal = () => {
    setDeleteUserDataOnUninstall(false);
    setUninstallConfirmed(false);
    setUninstallStarted(false);
    setUninstallModalOpen(true);
  };

  const handleUninstallModeChange = (deleteUserData: boolean) => {
    setDeleteUserDataOnUninstall(deleteUserData);
    setUninstallConfirmed(false);
  };

  const handleConfirmUninstall = async () => {
    if (!uninstallConfirmed || uninstalling) return;
    setUninstalling(true);
    try {
      const res = await api.triggerUninstall({
        deleteUserData: deleteUserDataOnUninstall,
        confirm: true,
      });
      if (res.ok) {
        setUninstallStarted(true);
        notify(
          deleteUserDataOnUninstall
            ? '正在安全退出并启动彻底卸载程序，清理完成后会弹出系统提示框...'
            : '正在安全退出并启动卸载程序（已保留本地题库数据），完成后会弹出提示框...',
          'info',
        );
      } else {
        notify(res.error || '无法启动卸载程序', 'error');
        setUninstalling(false);
      }
    } catch (err) {
      notify(`启动卸载失败：${(err as Error).message}`, 'error');
      setUninstalling(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <section
        className="surface-card border-l-[3px] p-5"
        style={{ borderLeftColor: 'var(--accent)' }}
      >
        <h1 className="m-0 flex items-center gap-2 text-xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          <GearSix size={21} weight="duotone" style={{ color: 'var(--accent)' }} />
          判卷规则与本地数据设置
        </h1>
        <p className="mt-1 m-0 text-sm" style={{ color: 'var(--text-secondary)' }}>
          自定义外观主题、自动判卷参数、可选大模型复评接口及本地 SQLite 全量备份。
        </p>
      </section>

      {/* Theme & Grading Rules */}
      <section className="surface-card space-y-5 p-5">
        <h2 className="m-0 text-sm font-bold">外观主题与判卷规则</h2>

        <div>
          <label className="mb-2 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            界面主题
          </label>
          <div className="grid grid-cols-3 gap-2.5 max-w-md">
            {[
              { id: 'light' as const, label: '浅色护眼', icon: Sun },
              { id: 'dark' as const, label: '夜间深色', icon: Moon },
              { id: 'system' as const, label: '跟随系统', icon: GearSix },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setForm((f) => ({ ...f, theme: opt.id }))}
                className="flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium"
                style={{
                  backgroundColor: form.theme === opt.id ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  borderColor: form.theme === opt.id ? 'var(--accent)' : 'var(--border-default)',
                  color: form.theme === opt.id ? 'var(--accent)' : 'var(--text-primary)',
                }}
              >
                <opt.icon size={15} weight="duotone" />
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4 border-t pt-4" style={{ borderColor: 'var(--border-default)' }}>
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={form.multipleChoicePartialCredit}
              onChange={(e) =>
                setForm((f) => ({ ...f, multipleChoicePartialCredit: e.target.checked }))
              }
              className="mt-1 h-4 w-4 accent-[var(--accent)]"
            />
            <div>
              <div className="text-sm font-medium">多选题少选按比例给分</div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                开启后，多选题漏选且不含错选项时按比例给分（0.5 分步长），错选仍得 0 分；关闭则全对才满分。
              </div>
            </div>
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex justify-between text-xs font-medium">
                <span>主观题自动入错题本得分率阈值</span>
                <strong className="tabular-nums" style={{ color: 'var(--accent)' }}>
                  {Math.round(form.subjectivePassRatio * 100)}%
                </strong>
              </label>
              <input
                type="range"
                min={0.4}
                max={0.9}
                step={0.05}
                value={form.subjectivePassRatio}
                onChange={(e) =>
                  setForm((f) => ({ ...f, subjectivePassRatio: Number(e.target.value) }))
                }
                className="w-full accent-[var(--accent)]"
              />
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                主观题离线自动判分得分率低于该阈值时，自动收录进错题本。
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">错题连续答对自动移出次数</label>
              <input
                type="number"
                min={1}
                max={5}
                value={form.wrongMasteryThreshold}
                onChange={(e) =>
                  setForm((f) => ({ ...f, wrongMasteryThreshold: Number(e.target.value) || 2 }))
                }
                className="input-field max-w-[120px] tabular-nums"
              />
              <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                在巩固练习中连续答对该错题达到此次数，自动标记为「已掌握」。
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Optional LLM Deep Regrade Settings */}
      <section className="surface-card space-y-4 p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkle size={18} weight="duotone" style={{ color: 'var(--accent)' }} />
            <h2 className="m-0 text-sm font-bold">可选大模型 API 深度复评（默认关闭，离线无依赖）</h2>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={form.llmRegradeEnabled}
              onChange={(e) => setForm((f) => ({ ...f, llmRegradeEnabled: e.target.checked }))}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            启用 AI 复评
          </label>
        </div>

        <p className="m-0 text-xs" style={{ color: 'var(--text-secondary)' }}>
          默认采用纯离线「得分点关键词 + 语义相似度」自动批改，无需联网；如需对复杂主观题进一步语义点评，可填写任意 OpenAI 兼容接口（如 DeepSeek、通义、OpenAI、本地 Ollama）。
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium">API Base URL</label>
            <input
              className="input-field text-xs"
              placeholder="https://api.openai.com/v1"
              value={form.llmBaseUrl}
              onChange={(e) => setForm((f) => ({ ...f, llmBaseUrl: e.target.value }))}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">模型名称</label>
            <input
              className="input-field text-xs"
              placeholder="gpt-4o-mini / deepseek-chat"
              value={form.llmModel}
              onChange={(e) => setForm((f) => ({ ...f, llmModel: e.target.value }))}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">
              API Key（仅存本机隔离键，不随备份导出）
            </label>
            <input
              type="password"
              className="input-field text-xs"
              placeholder={form.hasLlmApiKey ? '已保存密钥（留空保持不变，输入新值可覆盖）' : 'sk-...'}
              value={form.llmApiKey}
              onChange={(e) => setForm((f) => ({ ...f, llmApiKey: e.target.value }))}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={testingLlm || (!form.llmApiKey && !form.hasLlmApiKey)}
              onClick={handleTestLlm}
              className="btn-secondary py-1.5 text-xs"
            >
              <CheckCircle size={15} />
              {testingLlm ? '测试连接中...' : '测试 API 连通性'}
            </button>
            {form.hasLlmApiKey && (
              <button
                type="button"
                disabled={saving || restoring}
                onClick={handleClearApiKey}
                className="btn-ghost py-1.5 text-xs"
                style={{ color: 'var(--danger)' }}
              >
                清除已保存密钥
              </button>
            )}
          </div>

          <button type="button" disabled={saving || restoring} onClick={handleSave} className="btn-primary">
            <FloppyDisk size={16} weight="bold" />
            {restoring ? '恢复同步中...' : saving ? '保存中...' : '保存全部设置'}
          </button>
        </div>
      </section>

      {/* Local Data & Backup */}
      <section className="surface-card space-y-4 p-5">
        <div className="flex items-center gap-2">
          <Database size={18} weight="duotone" style={{ color: 'var(--accent)' }} />
          <h2 className="m-0 text-sm font-bold">本地数据存储与全量备份</h2>
        </div>

        <div className="surface-subtle space-y-1 p-3.5 text-xs">
          <div>
            <span style={{ color: 'var(--text-muted)' }}>数据隔离目录：</span>
            <code className="font-mono">{dataDir || 'data/'}</code>
          </div>
          <div>
            <span style={{ color: 'var(--text-muted)' }}>SQLite 数据库文件：</span>
            <code className="font-mono">{dbPath || 'data/quiz-studio.db'}</code>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <a href="/api/settings/backup" className="btn-secondary no-underline text-xs">
            <DownloadSimple size={15} />
            一键导出全量 JSON 备份
          </a>

          <label className="btn-secondary cursor-pointer text-xs">
            <UploadSimple size={15} />
            从 JSON 备份恢复数据
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleRestoreFile(file);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </section>
      {/* Software Version & Check for Updates */}
      <section id="updates" className="surface-card space-y-4 p-5">
        {fallbackNotice && (
          <div
            className="flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs"
            style={{
              backgroundColor: 'var(--warning-soft)',
              borderColor: 'var(--warning)',
              color: 'var(--text-primary)',
            }}
          >
            <WarningCircle
              size={17}
              weight="fill"
              style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 1 }}
            />
            <div className="space-y-0.5">
              <div className="font-semibold">热更新安全回退保护已触发</div>
              <div style={{ color: 'var(--text-secondary)' }}>{fallbackNotice}</div>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <CloudArrowDown
              size={20}
              weight="duotone"
              style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }}
            />
            <div className="space-y-1">
              <h2 className="m-0 text-sm font-bold">软件版本与检查更新</h2>
              <div
                className="flex flex-wrap items-center gap-1.5 text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span>当前业务版本：</span>
                <code
                  className="rounded px-1.5 py-0.5 font-mono font-semibold"
                  style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--accent)' }}
                >
                  v{appVersion || '1.1.4'}
                </code>

                {runtimeMode === 'desktop' && (
                  <>
                    {shellVersion && (
                      <span
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px]"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        外壳 v{shellVersion}
                      </span>
                    )}
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                      style={
                        bundleSource === 'hot_bundle'
                          ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
                          : { backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }
                      }
                    >
                      {bundleSource === 'hot_bundle' ? (
                        <>
                          <Lightning size={12} weight="fill" />
                          热更新业务包
                        </>
                      ) : (
                        '内置版本'
                      )}
                    </span>
                  </>
                )}

                <span className="ml-1">
                  桌面端兼容版本支持 1–2 MB 轻量热更新免重装，亦支持全量安装包覆盖升级。
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="选择更新源"
              value={updateSource}
              onChange={(e) => setUpdateSource(e.target.value as UpdateSourcePreference)}
              className="input-field py-1.5 text-xs w-auto"
            >
              <option value="auto">同时检查 Gitee + GitHub（推荐）</option>
              <option value="gitee">仅检查 Gitee（国内）</option>
              <option value="github">仅检查 GitHub</option>
            </select>
            <button
              type="button"
              disabled={checkingUpdate}
              onClick={handleCheckUpdate}
              className="btn-primary py-1.5 text-xs"
            >
              <ArrowsClockwise size={15} className={checkingUpdate ? 'animate-spin' : ''} />
              {checkingUpdate ? '正在检查...' : '立即检查更新'}
            </button>
          </div>
        </div>

        {(giteeRepoUrl || githubRepoUrl) && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span style={{ color: 'var(--text-muted)' }}>官方发行版通道：</span>
            {githubRepoUrl && (
              <a
                href={`${githubRepoUrl}/releases`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary no-underline py-1 px-2.5 text-xs"
              >
                <ArrowSquareOut size={14} />
                GitHub 发行版（完整单文件 + 轻量包）
              </a>
            )}
            {giteeRepoUrl && (
              <a
                href={`${giteeRepoUrl}/releases`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary no-underline py-1 px-2.5 text-xs"
              >
                <ArrowSquareOut size={14} />
                Gitee 发行版（国内分卷 + 轻量包）
              </a>
            )}
          </div>
        )}

        {/* Active / Ready / Restarting / Error progress card (persists even before re-checking) */}
        {downloadStatus && downloadStatus.stage !== 'idle' && !updateInfo?.hasUpdate && (
          <div
            className="rounded-xl border p-3.5 text-xs space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor:
                downloadStatus.stage === 'error'
                  ? 'var(--danger)'
                  : downloadStatus.stage === 'ready' ||
                      downloadStatus.stage === 'installing' ||
                      downloadStatus.stage === 'restarting'
                    ? 'var(--success)'
                    : 'var(--border-default)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                {downloadStatus.stage === 'ready' || downloadStatus.stage === 'installing' ? (
                  <ShieldCheck size={16} weight="fill" style={{ color: 'var(--success)' }} />
                ) : downloadStatus.stage === 'error' ? (
                  <WarningCircle size={16} weight="fill" style={{ color: 'var(--danger)' }} />
                ) : (
                  <ArrowsClockwise
                    size={15}
                    className={isDownloadActive || isRestarting ? 'animate-spin' : ''}
                    style={{ color: isRestarting ? 'var(--success)' : 'var(--accent)' }}
                  />
                )}
                <span>
                  {downloadStatus.stage === 'error'
                    ? '更新下载失败'
                    : downloadStatus.stage === 'extracting'
                      ? downloadStatus.message || '正在校验并解压业务包...'
                      : downloadStatus.stage === 'restarting'
                        ? downloadStatus.message || '正在安全重启桌面端启用新版...'
                        : downloadStatus.message || '正在处理更新...'}
                </span>
              </div>

              {isDownloadActive && (
                <button
                  type="button"
                  onClick={handleCancelDownload}
                  className="btn-ghost py-1 px-2 text-[11px]"
                  style={{ color: 'var(--danger)' }}
                >
                  <X size={13} />
                  取消
                </button>
              )}
            </div>

            {downloadStatus.stage === 'error' && downloadStatus.error && (
              <div className="text-[11px]" style={{ color: 'var(--danger)' }}>
                {downloadStatus.error}
              </div>
            )}

            {downloadStatus.stage === 'ready' && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {downloadStatus.sha256Verified
                    ? `SHA256 校验通过（${downloadStatus.actualSha256?.slice(0, 12)}...）`
                    : isHotReady
                      ? '业务更新包已就绪'
                      : '安装包已就绪'}
                </span>
                <button
                  type="button"
                  disabled={launchingInstall}
                  onClick={handleInstallNow}
                  className="btn-primary py-1.5 px-3 text-xs"
                >
                  {isHotReady ? <Lightning size={14} weight="fill" /> : <Play size={14} weight="fill" />}
                  {launchingInstall
                    ? isHotReady
                      ? '正在重启启用新版...'
                      : '正在启动安装向导...'
                    : isHotReady
                      ? '立即重启启用新版'
                      : '立即启动安装向导'}
                </button>
              </div>
            )}
          </div>
        )}

        {updateInfo && (
          <div
            className="rounded-xl border p-4 text-xs space-y-3"
            style={
              !updateInfo.ok
                ? {
                    backgroundColor: 'var(--warning-soft)',
                    borderColor: 'var(--warning)',
                    color: 'var(--text-primary)',
                  }
                : updateInfo.hasUpdate
                  ? {
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'var(--accent)',
                      color: 'var(--text-primary)',
                    }
                  : {
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-default)',
                      color: 'var(--text-primary)',
                    }
            }
          >
            {!updateInfo.ok ? (
              <div className="flex items-start gap-2">
                <WarningCircle size={17} weight="fill" style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 1 }} />
                <div>
                  <div className="font-semibold">未能完成在线检查</div>
                  <div className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    {updateInfo.error}
                  </div>
                </div>
              </div>
            ) : updateInfo.hasUpdate ? (
              <>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <Sparkle size={17} weight="fill" style={{ color: 'var(--accent)' }} />
                    <span className="text-sm font-bold">
                      发现最新版本 v{updateInfo.latestVersion}
                      {updateInfo.releaseTitle ? ` · ${updateInfo.releaseTitle}` : ''}
                    </span>
                    {updateInfo.source && (
                      <span
                        className="rounded px-1.5 py-0.5 text-[11px] font-medium"
                        style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
                      >
                        最高版本来源：{updateInfo.source === 'github' ? 'GitHub' : 'Gitee'}
                      </span>
                    )}
                    {updateInfo.recommendedStrategy === 'hot_bundle' && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                        style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' }}
                      >
                        <Lightning size={12} weight="fill" />
                        推荐轻量热更新
                      </span>
                    )}
                  </div>
                </div>

                {updateInfo.versionsDiffer && (
                  <div
                    className="rounded-lg px-3 py-2 text-[11px]"
                    style={{
                      backgroundColor: 'var(--warning-soft)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    提示：GitHub 与 Gitee 当前发布的版本号不一致，下方已按各仓库实际检测到的版本分别列出下载入口。
                  </div>
                )}

                {updateInfo.publishedAt && (
                  <div style={{ color: 'var(--text-muted)' }}>
                    发布时间：{new Date(updateInfo.publishedAt).toLocaleString('zh-CN')}
                  </div>
                )}

                {/* One-click In-App Auto-Update Banner */}
                {(() => {
                  const isHotRecommended = updateInfo.recommendedStrategy === 'hot_bundle';
                  const hotSizeText = updateInfo.hotBundle?.sizeBytes
                    ? formatBytes(updateInfo.hotBundle.sizeBytes)
                    : '1–2 MB';
                  const ineligibleMsg = !isHotRecommended
                    ? describeHotIneligibleReason(
                        updateInfo.hotUpdateIneligibleReason,
                        updateInfo.hotBundle?.minShellVersion,
                        updateInfo.shellVersion || shellVersion,
                      )
                    : null;

                  return (
                    <div
                      className="flex flex-col gap-3 rounded-lg border p-3.5"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--accent)',
                      }}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 text-xs font-bold">
                            {isHotRecommended ? (
                              <Lightning size={15} weight="fill" style={{ color: 'var(--accent)' }} />
                            ) : (
                              <DownloadSimple size={15} weight="bold" style={{ color: 'var(--accent)' }} />
                            )}
                            {isHotRecommended
                              ? '轻量业务热更新（仅更新业务代码与题库，免重装 110 MB 安装包）'
                              : '软件内一键自动更新（免打开网页、自动合并分卷并校验 SHA256）'}
                          </div>
                          <label
                            className="inline-flex cursor-pointer items-center gap-1.5 text-[11px]"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <input
                              type="checkbox"
                              checked={autoInstallAfterDownload}
                              onChange={(e) => setAutoInstallAfterDownload(e.target.checked)}
                              className="h-3.5 w-3.5 accent-[var(--accent)]"
                            />
                            {isHotRecommended
                              ? '校验解压后自动重启软件启用新版'
                              : '下载并校验通过后自动启动安装向导（软件将自动关闭以完成覆盖升级）'}
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isDownloadActive || launchingInstall || isRestarting}
                            onClick={() =>
                              handleStartInAppDownload(
                                updateInfo.source || 'auto',
                                isHotRecommended ? 'hot_bundle' : 'full_installer',
                              )
                            }
                            className="btn-primary py-2 px-3.5 text-xs"
                          >
                            {isHotRecommended ? (
                              <Lightning size={15} weight="fill" />
                            ) : (
                              <DownloadSimple size={15} weight="bold" />
                            )}
                            {isRestarting
                              ? '正在重启启用新版...'
                              : isDownloadActive
                                ? '正在自动更新中...'
                                : isHotRecommended
                                  ? `一键轻量热更新 v${updateInfo.latestVersion}（免重装，约 ${hotSizeText}）`
                                  : `一键下载并安装 v${updateInfo.latestVersion}`}
                          </button>

                          {isHotRecommended && (
                            <button
                              type="button"
                              disabled={isDownloadActive || launchingInstall || isRestarting}
                              onClick={() =>
                                handleStartInAppDownload(updateInfo.source || 'auto', 'full_installer')
                              }
                              className="btn-secondary py-2 px-3 text-xs"
                            >
                              <DownloadSimple size={14} />
                              改用全量安装包覆盖升级
                            </button>
                          )}
                        </div>
                      </div>

                      {ineligibleMsg && (
                        <div
                          className="flex items-start gap-2 rounded-lg px-3 py-2 text-[11px]"
                          style={{
                            backgroundColor:
                              updateInfo.hotUpdateIneligibleReason === 'shell_upgrade_required'
                                ? 'var(--warning-soft)'
                                : 'var(--bg-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <WarningCircle
                            size={14}
                            weight="fill"
                            style={{
                              color:
                                updateInfo.hotUpdateIneligibleReason === 'shell_upgrade_required'
                                  ? 'var(--warning)'
                                  : 'var(--text-muted)',
                              flexShrink: 0,
                              marginTop: 1,
                            }}
                          />
                          <span>{ineligibleMsg}</span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Live Download / Merge / Verify / Extract / Restart Progress Card */}
                {downloadStatus && downloadStatus.stage !== 'idle' && (
                  <div
                    className="rounded-lg border p-3.5 space-y-2.5"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor:
                        downloadStatus.stage === 'error'
                          ? 'var(--danger)'
                          : downloadStatus.stage === 'ready' ||
                              downloadStatus.stage === 'installing' ||
                              downloadStatus.stage === 'restarting'
                            ? 'var(--success)'
                            : 'var(--border-default)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-semibold">
                        {downloadStatus.stage === 'ready' || downloadStatus.stage === 'installing' ? (
                          <ShieldCheck size={16} weight="fill" style={{ color: 'var(--success)' }} />
                        ) : downloadStatus.stage === 'error' ? (
                          <WarningCircle size={16} weight="fill" style={{ color: 'var(--danger)' }} />
                        ) : (
                          <ArrowsClockwise
                            size={15}
                            className={isDownloadActive || isRestarting ? 'animate-spin' : ''}
                            style={{ color: isRestarting ? 'var(--success)' : 'var(--accent)' }}
                          />
                        )}
                        <span>
                          {downloadStatus.stage === 'error'
                            ? '更新下载失败'
                            : downloadStatus.stage === 'extracting'
                              ? downloadStatus.message || '正在校验并解压业务包...'
                              : downloadStatus.stage === 'restarting'
                                ? downloadStatus.message || '正在安全重启桌面端启用新版...'
                                : downloadStatus.message || '正在处理更新...'}
                        </span>
                      </div>

                      {isDownloadActive && (
                        <button
                          type="button"
                          onClick={handleCancelDownload}
                          className="btn-ghost py-1 px-2 text-[11px]"
                          style={{ color: 'var(--danger)' }}
                        >
                          <X size={13} />
                          取消
                        </button>
                      )}
                    </div>

                    {(isDownloadActive || downloadStatus.stage === 'ready' || isRestarting) && (
                      <>
                        <div
                          className="h-2 w-full overflow-hidden rounded-full"
                          style={{ backgroundColor: 'var(--bg-subtle)' }}
                        >
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${isRestarting ? 100 : (downloadStatus.percent ?? 15)}%`,
                              backgroundColor:
                                downloadStatus.stage === 'ready' || isRestarting
                                  ? 'var(--success)'
                                  : 'var(--accent-solid)',
                            }}
                          />
                        </div>
                        <div
                          className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <span>
                            {downloadStatus.fileName}
                            {downloadStatus.updateType === 'hot_bundle'
                              ? ' · 轻量业务包'
                              : downloadStatus.totalParts > 1
                                ? ` · 分卷 ${downloadStatus.currentPart}/${downloadStatus.totalParts}`
                                : ''}
                            {downloadStatus.stage === 'extracting' ? ' · 校验解压中' : ''}
                            {isRestarting ? ' · 安全重启中' : ''}
                          </span>
                          <span>
                            {formatBytes(downloadStatus.downloadedBytes)}
                            {downloadStatus.totalBytes ? ` / ${formatBytes(downloadStatus.totalBytes)}` : ''}
                            {downloadStatus.percent !== null ? ` (${downloadStatus.percent}%)` : ''}
                            {downloadStatus.speedBytesPerSec > 0
                              ? ` · ${formatBytes(downloadStatus.speedBytesPerSec)}/s`
                              : ''}
                          </span>
                        </div>
                      </>
                    )}

                    {downloadStatus.stage === 'error' && downloadStatus.error && (
                      <div className="text-[11px]" style={{ color: 'var(--danger)' }}>
                        {downloadStatus.error}
                      </div>
                    )}

                    {downloadStatus.stage === 'ready' && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          {downloadStatus.sha256Verified
                            ? `SHA256 校验通过（${downloadStatus.actualSha256?.slice(0, 12)}...）`
                            : isHotReady
                              ? '业务更新包已就绪'
                              : '安装包已就绪'}
                        </span>
                        <button
                          type="button"
                          disabled={launchingInstall}
                          onClick={handleInstallNow}
                          className="btn-primary py-1.5 px-3 text-xs"
                        >
                          {isHotReady ? (
                            <Lightning size={14} weight="fill" />
                          ) : (
                            <Play size={14} weight="fill" />
                          )}
                          {launchingInstall
                            ? isHotReady
                              ? '正在重启启用新版...'
                              : '正在启动安装向导...'
                            : isHotReady
                              ? '立即重启启用新版'
                              : '立即启动安装向导'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Per-source actual version & download cards */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {(['github', 'gitee'] as const).map((srcKey) => {
                    const info = updateInfo.sources?.[srcKey];
                    if (!info) return null;
                    const label = srcKey === 'github' ? 'GitHub（完整单文件）' : 'Gitee（国内分卷）';
                    const supportsHot = Boolean(info.hotUpdateEligible);
                    return (
                      <div
                        key={srcKey}
                        className="flex flex-col justify-between gap-2 rounded-lg border p-3"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor:
                            info.ok && info.hasUpdate && info.latestVersion === updateInfo.latestVersion
                              ? 'var(--accent)'
                              : 'var(--border-default)',
                        }}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">{label}</span>
                            {!info.ok ? (
                              <span className="text-[11px]" style={{ color: 'var(--warning)' }}>
                                连接失败
                              </span>
                            ) : info.latestVersion ? (
                              <span
                                className="rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold"
                                style={
                                  info.hasUpdate
                                    ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
                                    : { backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }
                                }
                              >
                                v{info.latestVersion}
                                {info.hasUpdate ? '（可升级）' : '（当前版本）'}
                              </span>
                            ) : (
                              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                暂无发行版
                              </span>
                            )}
                          </div>

                          {info.ok && info.hasUpdate && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {supportsHot ? (
                                <span
                                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
                                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                                >
                                  <Lightning size={11} weight="fill" />
                                  支持轻量热更新
                                  {info.hotBundle?.sizeBytes
                                    ? `（${formatBytes(info.hotBundle.sizeBytes)}）`
                                    : ''}
                                </span>
                              ) : (
                                <span
                                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
                                  style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                                >
                                  全量安装包下载
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {!info.ok ? (
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {info.error || '暂时无法获取该源版本信息'}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            {info.canInAppDownload && info.hasUpdate && (
                              <button
                                type="button"
                                disabled={isDownloadActive || launchingInstall || isRestarting}
                                onClick={() =>
                                  handleStartInAppDownload(
                                    srcKey,
                                    supportsHot ? 'hot_bundle' : 'full_installer',
                                  )
                                }
                                className="btn-primary py-1 px-2.5 text-[11px]"
                              >
                                {supportsHot ? <Lightning size={13} weight="fill" /> : <DownloadSimple size={13} />}
                                {supportsHot
                                  ? `从 ${srcKey === 'gitee' ? 'Gitee' : 'GitHub'} 轻量热更新`
                                  : srcKey === 'gitee'
                                    ? '从 Gitee 全量下载合并'
                                    : '从 GitHub 全量下载'}
                              </button>
                            )}
                            <a
                              href={info.releaseUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-secondary no-underline py-1 px-2.5 text-[11px]"
                            >
                              <ArrowSquareOut size={13} />
                              {info.latestVersion
                                ? `网页查看 (v${info.latestVersion})`
                                : '打开发行版列表'}
                            </a>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {updateInfo.releaseNotes && (
                  <div
                    className="rounded-lg border p-3 max-h-56 overflow-y-auto"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-default)',
                    }}
                  >
                    <MarkdownContent text={updateInfo.releaseNotes} />
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <CheckCircle size={17} weight="fill" style={{ color: 'var(--success)' }} />
                  <span className="font-semibold">
                    当前已是最新版本（v{updateInfo.currentVersion}）
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  {(['github', 'gitee'] as const).map((srcKey) => {
                    const info = updateInfo.sources?.[srcKey];
                    if (!info) return null;
                    const name = srcKey === 'github' ? 'GitHub' : 'Gitee';
                    return (
                      <span key={srcKey} className="inline-flex items-center gap-1.5">
                        <span style={{ color: 'var(--text-muted)' }}>
                          {name}：
                          {!info.ok
                            ? '连接失败'
                            : info.latestVersion
                              ? `v${info.latestVersion}`
                              : '暂无发行版'}
                        </span>
                        <a
                          href={info.releaseUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 font-medium no-underline hover:underline"
                          style={{ color: 'var(--accent)' }}
                        >
                          查看
                          <ArrowSquareOut size={12} />
                        </a>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* One-Click Clean Uninstall Section */}
      <section
        id="uninstall"
        className="surface-card space-y-4 p-5"
        style={{ borderColor: 'var(--danger-border)' }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Trash
              size={20}
              weight="duotone"
              style={{ color: 'var(--danger)', flexShrink: 0, marginTop: 2 }}
            />
            <div className="space-y-1">
              <h2 className="m-0 text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                软件卸载与残留清理
              </h2>
              <p className="m-0 text-xs" style={{ color: 'var(--text-secondary)' }}>
                无需手动寻找安装目录或 Windows 控制面板；一键调用软件自带卸载程序，并自动清理更新缓存与可选本地数据，告别卸载不干净的担忧。
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!uninstallInfo?.supported || uninstalling}
            onClick={handleOpenUninstallModal}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-50"
            style={{
              backgroundColor: 'var(--danger-soft)',
              borderColor: 'var(--danger-border)',
              color: 'var(--danger)',
            }}
          >
            <Trash size={15} weight="bold" />
            {uninstalling ? '正在启动卸载程序...' : '一键卸载 ExamStudio'}
          </button>
        </div>

        {uninstallInfo && !uninstallInfo.supported && (
          <div
            className="flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-secondary)',
            }}
          >
            <WarningCircle
              size={16}
              weight="fill"
              style={{ color: 'var(--text-muted)', flexShrink: 0, marginTop: 1 }}
            />
            <span>{uninstallInfo.reasonMessage || '当前运行环境不支持一键卸载。'}</span>
          </div>
        )}

        {uninstallInfo && uninstallInfo.cleanupTargets.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              卸载透明清单（本软件在您电脑中涉及的全部位置）：
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {uninstallInfo.cleanupTargets.map((item) => (
                <div
                  key={item.id}
                  className="surface-subtle space-y-1 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {item.label}
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-medium shrink-0"
                      style={
                        item.optional
                          ? { backgroundColor: 'var(--warning-soft)', color: 'var(--warning)' }
                          : { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
                      }
                    >
                      {item.optional ? '卸载时可选清除' : '自动清理'}
                    </span>
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {item.description}
                  </div>
                  {item.paths.length > 0 && (
                    <div className="space-y-0.5 pt-0.5">
                      {item.paths.map((p) => (
                        <div
                          key={p}
                          className="truncate font-mono text-[10px]"
                          style={{ color: 'var(--text-muted)' }}
                          title={p}
                        >
                          {p}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Foolproof Uninstall Confirmation Modal */}
      <Modal
        open={uninstallModalOpen}
        title="一键卸载 ExamStudio 智能题库"
        subtitle="点击确认后软件将安全关闭并自动完成卸载，结束后会弹出中文清理回执。"
        onClose={() => {
          if (!uninstalling) setUninstallModalOpen(false);
        }}
        maxWidthClass="max-w-lg"
        footer={
          <>
            <button
              type="button"
              disabled={uninstalling}
              onClick={() => setUninstallModalOpen(false)}
              className="btn-secondary text-xs"
            >
              取消
            </button>
            <button
              type="button"
              disabled={!uninstallConfirmed || uninstalling}
              onClick={handleConfirmUninstall}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-transparent px-4 py-2 text-xs font-semibold text-white transition-opacity disabled:opacity-45"
              style={{ backgroundColor: 'var(--danger)' }}
            >
              <Trash size={14} weight="bold" />
              {uninstalling
                ? '正在退出并启动卸载...'
                : deleteUserDataOnUninstall
                  ? '确认彻底卸载（无残留）'
                  : '确认卸载程序（保留数据）'}
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          {uninstallStarted && (
            <div
              className="flex items-start gap-2.5 rounded-lg border px-3.5 py-3"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent)',
                color: 'var(--text-primary)',
              }}
            >
              <ShieldCheck
                size={18}
                weight="fill"
                style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 1 }}
              />
              <div className="space-y-0.5">
                <div className="font-semibold">卸载程序已启动，软件即将自动关闭</div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  请稍候几秒，系统将自动完成清理并在桌面弹出「ExamStudio 智能题库 已卸载完成」提示框。
                </div>
              </div>
            </div>
          )}

          {/* Optional pre-uninstall backup banner */}
          <div
            className="flex flex-col gap-2.5 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-default)',
            }}
          >
            <div className="space-y-0.5">
              <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                卸载前需要备份题库或错题记录吗？
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                如有自建课程或做题记录，可先导出 JSON 备份文件妥善保存，不中断本次卸载流程。
              </div>
            </div>
            <a
              href="/api/settings/backup"
              className="btn-secondary no-underline shrink-0 py-1.5 px-2.5 text-xs"
            >
              <DownloadSimple size={14} />
              先导出备份
            </a>
          </div>

          {/* Cleanup mode selection */}
          <div className="space-y-2">
            <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              请选择卸载方式：
            </div>

            <label
              className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors"
              style={{
                backgroundColor: deleteUserDataOnUninstall ? 'var(--danger-soft)' : 'var(--bg-surface)',
                borderColor: deleteUserDataOnUninstall ? 'var(--danger)' : 'var(--border-default)',
              }}
            >
              <input
                type="radio"
                name="uninstallMode"
                checked={deleteUserDataOnUninstall}
                disabled={uninstalling}
                onChange={() => handleUninstallModeChange(true)}
                className="mt-0.5 h-4 w-4 accent-[var(--danger)]"
              />
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    彻底卸载，完全无残留
                  </span>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    style={{ backgroundColor: 'var(--danger)', color: '#FFFFFF' }}
                  >
                    零残留
                  </span>
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  删除软件主程序、安装目录、桌面与开始菜单快捷方式、系统应用列表注册表项，并
                  <strong>一并清空</strong>全部本地题库数据库、错题本、热更新包与临时下载缓存。
                </div>
              </div>
            </label>

            <label
              className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors"
              style={{
                backgroundColor: !deleteUserDataOnUninstall ? 'var(--accent-soft)' : 'var(--bg-surface)',
                borderColor: !deleteUserDataOnUninstall ? 'var(--accent)' : 'var(--border-default)',
              }}
            >
              <input
                type="radio"
                name="uninstallMode"
                checked={!deleteUserDataOnUninstall}
                disabled={uninstalling}
                onChange={() => handleUninstallModeChange(false)}
                className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              />
              <div className="space-y-1">
                <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  仅卸载程序，保留本地题库与做题记录（推荐）
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  卸载主程序、快捷方式、系统注册表与临时更新缓存；保留本地数据目录，日后若重新安装可自动恢复您的题库与错题本。
                </div>
              </div>
            </label>
          </div>

          {/* Paths summary */}
          {uninstallInfo && (
            <div className="surface-subtle space-y-1 p-3 text-[11px]">
              <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                本次将自动清理的本机目录：
              </div>
              {uninstallInfo.installDir && (
                <div className="truncate font-mono" style={{ color: 'var(--text-muted)' }} title={uninstallInfo.installDir}>
                  • 程序目录：{uninstallInfo.installDir}
                </div>
              )}
              {uninstallInfo.cacheDirs.map((dir) => (
                <div key={dir} className="truncate font-mono" style={{ color: 'var(--text-muted)' }} title={dir}>
                  • 更新缓存：{dir}
                </div>
              ))}
              {deleteUserDataOnUninstall && uninstallInfo.userDataDir && (
                <div className="truncate font-mono" style={{ color: 'var(--danger)' }} title={uninstallInfo.userDataDir}>
                  • 本地数据（清空）：{uninstallInfo.userDataDir}
                </div>
              )}
              {!deleteUserDataOnUninstall && uninstallInfo.userDataDir && (
                <div className="truncate font-mono" style={{ color: 'var(--accent)' }} title={uninstallInfo.userDataDir}>
                  • 本地数据（保留）：{uninstallInfo.userDataDir}
                </div>
              )}
            </div>
          )}

          {/* Misclick guard checkbox */}
          <label
            className="flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: uninstallConfirmed ? 'var(--danger)' : 'var(--border-default)',
            }}
          >
            <input
              type="checkbox"
              checked={uninstallConfirmed}
              disabled={uninstalling}
              onChange={(e) => setUninstallConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--danger)]"
            />
            <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
              {deleteUserDataOnUninstall
                ? '我已确认立即彻底卸载 ExamStudio，并知晓本地题库、错题本与做题记录将被一并清除且无法撤销。'
                : '我已确认立即卸载 ExamStudio 智能题库（保留本地题库与做题记录）。'}
            </span>
          </label>
        </div>
      </Modal>
    </div>
  );
};
