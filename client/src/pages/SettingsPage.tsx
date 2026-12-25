import React, { useEffect, useState } from 'react';
import {
  ArrowsClockwise,
  ArrowSquareOut,
  CheckCircle,
  CloudArrowDown,
  Database,
  DownloadSimple,
  FloppyDisk,
  GearSix,
  Moon,
  Sparkle,
  Sun,
  UploadSimple,
  WarningCircle,
} from '@phosphor-icons/react';
import type { AppSettings, UpdateCheckResult } from '@shared/types';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { useToast } from '../components/Toast';
import { MarkdownContent } from '../components/MarkdownContent';

export const SettingsPage: React.FC = () => {
  const { settings, dataDir, dbPath, appVersion, repoUrl, updateSettings, refreshCourses, refreshSettings } = useApp();
  const { notify } = useToast();

  const [form, setForm] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [testingLlm, setTestingLlm] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);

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
      const res = await api.checkForUpdates();
      setUpdateInfo(res);
      if (!res.ok) {
        notify(res.error || '检查更新失败，请检查网络连接', 'error');
      } else if (res.hasUpdate) {
        notify(`发现新版本 v${res.latestVersion}，可前往 Gitee 发行版覆盖安装升级`, 'info');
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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <CloudArrowDown size={19} weight="duotone" style={{ color: 'var(--accent)' }} />
            <div>
              <h2 className="m-0 text-sm font-bold">软件版本与检查更新</h2>
              <p className="mt-0.5 m-0 text-xs" style={{ color: 'var(--text-secondary)' }}>
                当前运行版本：
                <code className="ml-1 rounded px-1.5 py-0.5 font-mono font-semibold" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--accent)' }}>
                  v{appVersion || '1.0.2'}
                </code>
                <span className="ml-2">支持新版安装包直接覆盖安装，保留您的题库与做题记录。</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={checkingUpdate}
              onClick={handleCheckUpdate}
              className="btn-primary py-1.5 text-xs"
            >
              <ArrowsClockwise size={15} className={checkingUpdate ? 'animate-spin' : ''} />
              {checkingUpdate ? '正在检查...' : '立即检查更新'}
            </button>
            {repoUrl && (
              <a
                href={`${repoUrl}/releases`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary no-underline py-1.5 text-xs"
              >
                <ArrowSquareOut size={15} />
                Gitee 发行版
              </a>
            )}
          </div>
        </div>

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
                  <div className="flex items-center gap-2">
                    <Sparkle size={17} weight="fill" style={{ color: 'var(--accent)' }} />
                    <span className="text-sm font-bold">
                      发现新版本 v{updateInfo.latestVersion}
                      {updateInfo.releaseTitle ? ` · ${updateInfo.releaseTitle}` : ''}
                    </span>
                  </div>
                  <a
                    href={updateInfo.releaseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary no-underline py-1.5 text-xs shrink-0"
                  >
                    <ArrowSquareOut size={14} />
                    前往 Gitee 下载更新
                  </a>
                </div>

                {updateInfo.publishedAt && (
                  <div style={{ color: 'var(--text-muted)' }}>
                    发布时间：{new Date(updateInfo.publishedAt).toLocaleString('zh-CN')}
                  </div>
                )}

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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle size={17} weight="fill" style={{ color: 'var(--success)' }} />
                  <span className="font-semibold">
                    当前已是最新版本（v{updateInfo.currentVersion}）
                  </span>
                </div>
                <a
                  href={updateInfo.releaseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium no-underline hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  查看当前版本说明
                  <ArrowSquareOut size={13} />
                </a>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
