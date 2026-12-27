import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  FileArrowUp,
  MagicWand,
  Sparkle,
  TreeStructure,
} from '@phosphor-icons/react';
import type { CourseMindMap, MindMapNode } from '@shared/types';
import { api } from '../../api/client';
import { useToast } from '../Toast';
import { Modal } from '../Modal';

interface MindMapImportModalProps {
  open: boolean;
  courseId: string;
  courseName: string;
  questionCount: number;
  onClose: () => void;
  onCreated: (mindmap: CourseMindMap) => void;
}

const SAMPLE_MD = `# 我的课程核心导图
## 一、基础概念
### 核心定义
- 要点一：明确边界与目标
- 要点二：高频选择与判断考点
## 二、重难点专题
### 典型算法与画图题
- 步骤 1：先审清输入输出
- 步骤 2：套用标准模板作答`;

export const MindMapImportModal: React.FC<MindMapImportModalProps> = ({
  open,
  courseId,
  courseName,
  questionCount,
  onClose,
  onCreated,
}) => {
  const { notify } = useToast();
  const [tab, setTab] = useState<'generate' | 'import' | 'prompt'>('generate');
  const [genTitle, setGenTitle] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [rawText, setRawText] = useState('');
  const [busy, setBusy] = useState(false);

  const [prompts, setPrompts] = useState<{ markdownPrompt: string; jsonPrompt: string; chapters: string[] }>({
    markdownPrompt: '',
    jsonPrompt: '',
    chapters: [],
  });
  const [copiedKey, setCopiedKey] = useState('');

  useEffect(() => {
    if (!open || !courseId) return;
    setGenTitle(`${courseName} · 题库章节知识框架`);
    api
      .getMindMapAiPrompts(courseId)
      .then(setPrompts)
      .catch(() => {});
  }, [open, courseId, courseName]);

  const handleCopyPrompt = async (key: 'md' | 'json', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      notify('已复制 AI 导图提示词，可直接发给大模型生成', 'success');
      window.setTimeout(() => setCopiedKey(''), 2000);
    } catch {
      notify('复制失败，请手动全选复制', 'error');
    }
  };

  const handleGenerateFromBank = async () => {
    setBusy(true);
    try {
      const res = await api.generateMindMapFromBank(courseId, genTitle.trim() || undefined);
      notify(`已为《${courseName}》生成章节联动导图`, 'success');
      onCreated(res.mindmap);
      onClose();
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setRawText(text);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.(md|markdown|json|txt)$/i, ''));
      }
      notify(`已载入文件 ${file.name}`, 'success');
    } catch {
      notify('读取文件失败', 'error');
    }
  };

  const handleImportSubmit = async () => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      notify('请先粘贴 Markdown 大纲或 JSON 导图内容', 'error');
      return;
    }

    setBusy(true);
    try {
      let parsedRoot: MindMapNode | undefined;
      let resolvedTitle = title.trim();
      let resolvedDesc = description.trim();
      let resolvedVideo = videoUrl.trim();

      if (trimmed.startsWith('{')) {
        const parsed = JSON.parse(trimmed) as Record<string, unknown>;
        if (parsed.root && typeof parsed.root === 'object') {
          parsedRoot = parsed.root as MindMapNode;
          if (!resolvedTitle && typeof parsed.title === 'string') resolvedTitle = parsed.title;
          if (!resolvedDesc && typeof parsed.description === 'string') resolvedDesc = parsed.description;
          if (!resolvedVideo && typeof parsed.videoUrl === 'string') resolvedVideo = parsed.videoUrl;
        } else if (typeof parsed.title === 'string' && Array.isArray(parsed.children)) {
          parsedRoot = parsed as unknown as MindMapNode;
          if (!resolvedTitle) resolvedTitle = parsed.title;
        } else {
          throw new Error('JSON 缺少 root 或 title/children 结构');
        }
      }

      if (!resolvedTitle) {
        resolvedTitle = `${courseName} · 自定义思维导图`;
      }

      const res = await api.createMindMap(courseId, {
        title: resolvedTitle,
        description: resolvedDesc,
        videoUrl: resolvedVideo || undefined,
        sourceLabel: parsedRoot ? 'JSON 导入' : 'Markdown 大纲导入',
        root: parsedRoot,
        markdown: parsedRoot ? undefined : trimmed,
      });

      notify(`导图《${res.mindmap.title}》已保存到《${courseName}》`, 'success');
      setRawText('');
      setTitle('');
      setDescription('');
      setVideoUrl('');
      onCreated(res.mindmap);
      onClose();
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`为《${courseName}》添加知识导图`} maxWidthClass="max-w-2xl">
      <div className="space-y-4">
        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
          {[
            { id: 'generate' as const, label: '题库一键生成', icon: MagicWand },
            { id: 'import' as const, label: 'Markdown / JSON 导入', icon: FileArrowUp },
            { id: 'prompt' as const, label: 'AI 整理提示词', icon: Sparkle },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <Icon size={15} weight={active ? 'fill' : 'duotone'} />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Generate from Bank */}
        {tab === 'generate' && (
          <div className="space-y-4">
            <div
              className="rounded-lg border p-4 text-xs leading-relaxed space-y-1.5"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-secondary)',
              }}
            >
              <div className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                <TreeStructure size={16} style={{ color: 'var(--accent)' }} />
                自动按当前课程题库章节与高频标签生成导图
              </div>
              <p className="m-0">
                当前课程共有 <strong>{questionCount}</strong> 道题、<strong>{prompts.chapters.length}</strong> 个章节。
                生成的每个章节节点会自动绑定题库章节映射，立即开启刷题热力图、一键读题与错题联动。
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                导图名称
              </label>
              <input
                type="text"
                value={genTitle}
                onChange={(e) => setGenTitle(e.target.value)}
                className="input-field w-full text-sm"
                placeholder={`${courseName} · 题库章节知识框架`}
              />
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="btn-secondary">
                取消
              </button>
              <button
                type="button"
                disabled={busy || questionCount === 0}
                onClick={handleGenerateFromBank}
                className="btn-primary"
              >
                <MagicWand size={15} />
                {busy ? '正在生成...' : '立即生成导图'}
              </button>
            </div>
          </div>
        )}

        {/* Tab 2: Import Markdown / JSON */}
        {tab === 'import' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  导图标题
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="input-field w-full text-xs"
                  placeholder={`${courseName} · 期末核心导图`}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  配套视频链接（可选）
                </label>
                <input
                  type="url"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  className="input-field w-full text-xs"
                  placeholder="https://www.bilibili.com/video/..."
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  粘贴 Markdown 大纲或 JSON 导图
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRawText(SAMPLE_MD)}
                    className="text-[11px] font-medium hover:underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    填入示例
                  </button>
                  <label className="cursor-pointer text-[11px] font-semibold hover:underline" style={{ color: 'var(--accent)' }}>
                    上传 .md / .json 文件
                    <input
                      type="file"
                      accept=".md,.markdown,.json,.txt"
                      className="hidden"
                      onChange={handleFileUpload}
                    />
                  </label>
                </div>
              </div>
              <textarea
                rows={10}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                className="input-field w-full font-mono text-xs leading-relaxed"
                placeholder="支持 # / ## / ### 标题与 - 缩进列表，或完整 ExamStudio MindMap JSON"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="btn-secondary">
                取消
              </button>
              <button type="button" disabled={busy} onClick={handleImportSubmit} className="btn-primary">
                <FileArrowUp size={15} />
                {busy ? '正在入库...' : '解析并保存导图'}
              </button>
            </div>
          </div>
        )}

        {/* Tab 3: AI Prompts */}
        {tab === 'prompt' && (
          <div className="space-y-3">
            <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              将下方提示词与你的教材目录、PPT 或复习讲义发给任意大模型，即可自动整理成带章节映射的标准导图，再切到「Markdown / JSON 导入」一键入库。
            </p>

            {[
              {
                key: 'json' as const,
                label: 'JSON 结构化提示词（推荐：自带章节映射与考点口诀）',
                text: prompts.jsonPrompt,
              },
              {
                key: 'md' as const,
                label: 'Markdown 极简大纲提示词（最易手改）',
                text: prompts.markdownPrompt,
              },
            ].map((item) => (
              <div
                key={item.key}
                className="rounded-lg border p-3 space-y-2"
                style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-default)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {item.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyPrompt(item.key, item.text)}
                    className="btn-secondary px-2.5 py-1 text-xs"
                  >
                    {copiedKey === item.key ? <Check size={13} /> : <Copy size={13} />}
                    {copiedKey === item.key ? '已复制' : '一键复制'}
                  </button>
                </div>
                <pre
                  className="m-0 max-h-40 overflow-y-auto whitespace-pre-wrap rounded border p-2.5 text-[11px] leading-relaxed"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {item.text || '正在加载提示词...'}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};
