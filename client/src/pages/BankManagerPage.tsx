import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpenText,
  Books,
  Check,
  CheckCircle,
  Copy,
  DownloadSimple,
  Eye,
  FileArrowUp,
  PencilSimple,
  Plus,
  Sparkle,
  Trash,
  UploadSimple,
  WarningCircle,
} from '@phosphor-icons/react';
import {
  QUESTION_TYPE_LABELS,
  SUBJECTIVE_TYPES,
  type Difficulty,
  type ImportParseResult,
  type ParsedQuestionDraft,
  type Question,
  type QuestionBank,
  type QuestionOption,
  type QuestionType,
  type ScoringPoint,
} from '@shared/types';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { useToast } from '../components/Toast';
import { Badge, DifficultyBadge, QuestionTypeBadge } from '../components/Badge';
import { Modal } from '../components/Modal';
import { MarkdownContent, filterExtraExplanationImages } from '../components/MarkdownContent';
import { ReferenceImageGallery } from '../components/ImageLightbox';
import { BankReaderView } from '../components/bank-reader/BankReaderView';

const COURSE_COLORS = ['#006F6C', '#18334A', '#9A4A20', '#2563EB', '#059669', '#7C3AED'];

export const BankManagerPage: React.FC = () => {
  const { courses, activeCourse, activeCourseId, setActiveCourseId, refreshCourses } = useApp();
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [viewTab, setViewTab] = useState<'list' | 'import'>(
    searchParams.get('tab') === 'import' ? 'import' : 'list',
  );

  // Banks & Reader sync state
  const [banks, setBanks] = useState<QuestionBank[]>([]);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [filterBankId, setFilterBankId] = useState('');
  const [refreshToken, setRefreshToken] = useState(0);

  // Course modal
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseForm, setCourseForm] = useState({ name: '', code: '', description: '', color: '#006F6C' });

  // Single question modal (create/edit)
  const [qModalOpen, setQModalOpen] = useState(false);
  const [editingQ, setEditingQ] = useState<Question | null>(null);
  const [previewQ, setPreviewQ] = useState<Question | null>(null);

  // Import Wizard state
  const [prompts, setPrompts] = useState({ markdownPrompt: '', jsonPrompt: '' });
  const [showPromptPreview, setShowPromptPreview] = useState<'none' | 'md' | 'json'>('none');
  const [copiedKind, setCopiedKind] = useState<string>('');
  const [importText, setImportText] = useState('');
  const [parseResult, setParseResult] = useState<ImportParseResult | null>(null);
  const [draftItems, setDraftItems] = useState<ParsedQuestionDraft[]>([]);
  const [draftPage, setDraftPage] = useState(1);
  const [editingDraft, setEditingDraft] = useState<ParsedQuestionDraft | null>(null);
  const [targetBankMode, setTargetBankMode] = useState<'new' | 'existing'>('new');
  const [newBankName, setNewBankName] = useState('');
  const [targetBankId, setTargetBankId] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);

  useEffect(() => {
    if (searchParams.get('tab') === 'import') setViewTab('import');
    if (searchParams.get('action') === 'new-course') {
      setEditingCourseId(null);
      setCourseForm({ name: '', code: '', description: '', color: '#2563EB' });
      setCourseModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    api.getImportPrompts().then(setPrompts).catch(() => {});
  }, []);

  const loadMetadata = useCallback(async () => {
    if (!activeCourseId) return;
    const bRes = await api.listBanks(activeCourseId);
    setBanks(bRes.banks);
    if (bRes.banks.length > 0 && !targetBankId) {
      setTargetBankId(bRes.banks[0].id);
    }
  }, [activeCourseId, targetBankId]);

  const bumpReaderRefresh = useCallback(() => {
    setRefreshToken((n) => n + 1);
  }, []);

  useEffect(() => {
    setFilterBankId('');
    setTargetBankId('');
    setParseResult(null);
    setDraftItems([]);
    loadMetadata().catch(() => {});
  }, [activeCourseId]);

  // Course CRUD handlers
  const handleSaveCourse = async () => {
    if (!courseForm.name.trim()) {
      notify('请输入课程名称', 'error');
      return;
    }
    try {
      if (editingCourseId) {
        await api.updateCourse(editingCourseId, courseForm);
        notify('课程信息已更新', 'success');
      } else {
        const res = await api.createCourse(courseForm);
        await refreshCourses();
        setActiveCourseId(res.course.id);
        notify(`已创建新课程《${res.course.name}》，可直接粘贴模板导入题目`, 'success');
      }
      await refreshCourses();
      setCourseModalOpen(false);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleDeleteCourse = async () => {
    if (!activeCourse || courses.length <= 1) {
      notify('至少保留一门课程', 'info');
      return;
    }
    if (!window.confirm(`确定删除课程《${activeCourse.name}》及其全部 ${activeCourse.questionCount} 道题目与练习记录吗？`)) {
      return;
    }
    try {
      await api.deleteCourse(activeCourse.id);
      const updated = await refreshCourses();
      if (updated[0]) setActiveCourseId(updated[0].id);
      notify('已删除课程', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleDeleteBank = async (bank: QuestionBank) => {
    if (!activeCourseId) return;
    if (!window.confirm(`确定删除题库包「${bank.name}」及其全部 ${bank.questionCount ?? 0} 道题吗？`)) return;
    try {
      await api.deleteBank(activeCourseId, bank.id);
      if (filterBankId === bank.id) setFilterBankId('');
      await Promise.all([loadMetadata(), refreshCourses()]);
      bumpReaderRefresh();
      notify('已删除题库包', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleDeleteQuestion = async (qId: string) => {
    if (!window.confirm('确定删除这道题目吗？')) return;
    try {
      await api.deleteQuestion(qId);
      await Promise.all([loadMetadata(), refreshCourses()]);
      bumpReaderRefresh();
      notify('已删除题目', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  // AI Prompt copy
  const handleCopyPrompt = async (kind: 'md' | 'json') => {
    const text = kind === 'md' ? prompts.markdownPrompt : prompts.jsonPrompt;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKind(kind);
      notify(kind === 'md' ? '已复制 Markdown 推荐版 AI 整理提示词' : '已复制 JSON 精确版 AI 整理提示词', 'success');
      window.setTimeout(() => setCopiedKind(''), 2200);
    } catch {
      setShowPromptPreview(kind);
      notify('已为你展开提示词内容，可全选复制', 'info');
    }
  };

  // Parse pasted text or uploaded file
  const handleParseText = async () => {
    if (!activeCourseId || !importText.trim()) {
      notify('请先粘贴按模板整理好的题库文本', 'error');
      return;
    }
    setParsing(true);
    try {
      const res = await api.parseImportText({ courseId: activeCourseId, text: importText, format: 'auto' });
      setParseResult(res);
      setDraftItems(res.items);
      setDraftPage(1);
      if (!newBankName.trim()) {
        setNewBankName(`导入题库 ${new Date().toLocaleDateString('zh-CN')}`);
      }
      if (res.totalDetected === 0) {
        notify('未能识别到题目，请检查是否符合标准模板格式', 'error');
      } else {
        notify(`成功识别 ${res.totalDetected} 道题目，请校对后确认入库`, 'success');
      }
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setParsing(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    if (!activeCourseId) return;
    setParsing(true);
    try {
      const res = await api.parseImportFile(activeCourseId, file);
      setParseResult(res);
      setDraftItems(res.items);
      setDraftPage(1);
      const baseName = file.name.replace(/\.[^.]+$/, '');
      setNewBankName(baseName || `文件导入 ${new Date().toLocaleDateString('zh-CN')}`);
      notify(`从 ${file.name} 识别到 ${res.totalDetected} 道题目`, 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setParsing(false);
    }
  };

  const handleCommitImport = async () => {
    if (!activeCourseId || draftItems.length === 0) return;
    setCommitting(true);
    try {
      const res = await api.commitImport({
        courseId: activeCourseId,
        bankId: targetBankMode === 'existing' ? targetBankId : undefined,
        newBankName: targetBankMode === 'new' ? newBankName.trim() || '新建导入题库' : undefined,
        sourceType: parseResult?.format || 'markdown',
        items: draftItems,
        skipDuplicates,
      });
      notify(
        `入库成功！新增 ${res.insertedCount} 题${res.skippedDuplicates > 0 ? `，自动跳过 ${res.skippedDuplicates} 道重复题` : ''}。`,
        'success',
      );
      setParseResult(null);
      setDraftItems([]);
      setImportText('');
      await Promise.all([loadMetadata(), refreshCourses()]);
      bumpReaderRefresh();
      setViewTab('list');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Course & Action Bar */}
      <section
        className="no-print surface-card flex flex-col gap-4 border-l-[3px] p-5 sm:flex-row sm:items-center sm:justify-between"
        style={{ borderLeftColor: 'var(--accent)' }}
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Books size={21} weight="duotone" style={{ color: 'var(--accent)' }} />
            <h1 className="m-0 text-xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              {activeCourse?.name || '课程'} · 题库讲义阅读与管理
            </h1>
            <Badge variant="neutral">{activeCourse?.questionCount ?? 0} 题</Badge>
          </div>
          <p className="mt-1 m-0 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
            按讲义排版连续阅读与自测，支持目录跳题、考点筛选与多课程题库批量导入。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingCourseId(null);
              setCourseForm({ name: '', code: '', description: '', color: '#006F6C' });
              setCourseModalOpen(true);
            }}
            className="btn-primary py-1.5 text-xs"
          >
            <Plus size={15} weight="bold" />
            新建课程
          </button>
          {activeCourse && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingCourseId(activeCourse.id);
                  setCourseForm({
                    name: activeCourse.name,
                    code: activeCourse.code,
                    description: activeCourse.description,
                    color: activeCourse.color,
                  });
                  setCourseModalOpen(true);
                }}
                className="btn-secondary py-1.5 text-xs"
              >
                <PencilSimple size={14} />
                编辑课程
              </button>
              {!activeCourse.isBuiltin && (
                <button type="button" onClick={handleDeleteCourse} className="btn-ghost py-1.5 text-xs" style={{ color: 'var(--danger)' }}>
                  <Trash size={14} />
                  删除课程
                </button>
              )}
            </>
          )}
        </div>
      </section>

      {/* Mode Switcher */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex rounded-md border p-1"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
        >
          <button
            type="button"
            onClick={() => setViewTab('list')}
            className="inline-flex items-center gap-1.5 rounded px-4 py-1.5 text-sm font-semibold transition-colors"
            style={
              viewTab === 'list'
                ? { backgroundColor: 'var(--accent-solid)', color: '#FFFFFF' }
                : { color: 'var(--text-secondary)' }
            }
          >
            <BookOpenText size={15} weight={viewTab === 'list' ? 'bold' : 'regular'} />
            题库阅读（{totalQuestions || activeCourse?.questionCount || 0}）
          </button>
          <button
            type="button"
            onClick={() => setViewTab('import')}
            className="inline-flex items-center gap-1.5 rounded px-4 py-1.5 text-sm font-semibold transition-colors"
            style={
              viewTab === 'import'
                ? { backgroundColor: 'var(--accent-solid)', color: '#FFFFFF' }
                : { color: 'var(--text-secondary)' }
            }
          >
            <UploadSimple size={15} weight="bold" />
            AI 整理模板 & 批量导入
          </button>
        </div>

        {activeCourseId && viewTab === 'list' && (
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/api/questions/export?courseId=${encodeURIComponent(activeCourseId)}${filterBankId ? `&bankId=${encodeURIComponent(filterBankId)}` : ''}&format=markdown`}
              className="btn-secondary py-1.5 text-xs no-underline"
            >
              <DownloadSimple size={14} />
              导出 Markdown
            </a>
            <a
              href={`/api/questions/export?courseId=${encodeURIComponent(activeCourseId)}${filterBankId ? `&bankId=${encodeURIComponent(filterBankId)}` : ''}&format=json`}
              className="btn-secondary py-1.5 text-xs no-underline"
            >
              <DownloadSimple size={14} />
              导出 JSON
            </a>
            <button
              type="button"
              onClick={() => {
                setEditingQ(null);
                setQModalOpen(true);
              }}
              className="btn-primary py-1.5 text-xs"
            >
              <Plus size={14} weight="bold" />
              新建单题
            </button>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: AI TEMPLATE & BULK IMPORT WIZARD                           */}
      {/* ================================================================= */}
      {viewTab === 'import' && (
        <div className="space-y-5">
          {/* AI Prompt Guide Card */}
          <section
            className="surface-card space-y-4 border-2 p-5"
            style={{ borderColor: 'var(--accent-border)' }}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-base font-bold" style={{ color: 'var(--accent)' }}>
                  <Sparkle size={20} weight="fill" />
                  第一步：把原始题库交给 AI 按标准模板整理（推荐）
                </div>
                <p className="m-0 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                  复制下方提示词，连同你的课程 <strong>Word (.docx) / PDF / 讲义 / TXT</strong> 一起发给任意 AI，AI 会自动补齐同义答案与主观题「得分点关键词」，本软件直接零误差识别入库。
                </p>
              </div>
            </div>

            {/* 3-Step Strip */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {[
                { step: '1', title: '复制提示词发给 AI', desc: '将任意原始资料 + 提示词发给 AI 归纳整理' },
                { step: '2', title: '粘贴输出或上传文件', desc: '支持自动剥离 AI 寒暄与代码块包裹，无需手工清洗' },
                { step: '3', title: '预览校对一键入库', desc: '自动去重检测、支持逐题微调后存入独立题库包' },
              ].map((s) => (
                <div key={s.step} className="surface-subtle flex items-start gap-2.5 p-3">
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    {s.step}
                  </span>
                  <div>
                    <div className="text-xs font-bold">{s.title}</div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{s.desc}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Prompt copy & Template download buttons */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button type="button" onClick={() => handleCopyPrompt('md')} className="btn-primary text-xs">
                {copiedKind === 'md' ? <Check size={15} weight="bold" /> : <Copy size={15} />}
                {copiedKind === 'md' ? '已复制 Markdown 提示词' : '一键复制 Markdown 推荐版 AI 提示词'}
              </button>
              <button type="button" onClick={() => handleCopyPrompt('json')} className="btn-secondary text-xs">
                {copiedKind === 'json' ? <Check size={15} weight="bold" /> : <Copy size={15} />}
                {copiedKind === 'json' ? '已复制 JSON 提示词' : '复制 JSON 精确版 AI 提示词'}
              </button>
              <button
                type="button"
                onClick={() => setShowPromptPreview((v) => (v === 'md' ? 'none' : 'md'))}
                className="btn-ghost text-xs"
              >
                <Eye size={14} />
                {showPromptPreview === 'md' ? '收起提示词预览' : '查看提示词全文'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t pt-3 text-xs" style={{ borderColor: 'var(--border-default)' }}>
              <span style={{ color: 'var(--text-muted)' }}>或下载空白标准模板自行填写：</span>
              <a href="/api/import/template/md" className="btn-secondary px-2.5 py-1 text-xs no-underline">
                <DownloadSimple size={13} /> Markdown 模板 (.md)
              </a>
              <a href="/api/import/template/json" className="btn-secondary px-2.5 py-1 text-xs no-underline">
                <DownloadSimple size={13} /> JSON 模板 (.json)
              </a>
              <a href="/api/import/template/xlsx" className="btn-secondary px-2.5 py-1 text-xs no-underline">
                <DownloadSimple size={13} /> Excel 模板 (.xlsx)
              </a>
            </div>

            {showPromptPreview !== 'none' && (
              <pre
                className="max-h-64 overflow-auto rounded-xl border p-3.5 text-xs leading-relaxed whitespace-pre-wrap"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              >
                {showPromptPreview === 'md' ? prompts.markdownPrompt : prompts.jsonPrompt}
              </pre>
            )}
          </section>

          {/* Step 2: Paste Text OR Upload File */}
          <section className="surface-card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="m-0 text-sm font-bold">第二步：粘贴 AI 整理结果或上传模板文件</h2>
              <label className="btn-secondary cursor-pointer py-1.5 text-xs">
                <FileArrowUp size={15} />
                上传文件 (.md / .json / .xlsx / .csv)
                <input
                  type="file"
                  accept=".md,.txt,.json,.xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileUpload(file);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            <textarea
              rows={9}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={`直接将 AI 生成的 Markdown 或 JSON 题库粘贴在此处（即使包含“好的，已为您整理如下”或 \`\`\`markdown 包裹也会自动清理）...\n\n示例：\n## 章节：第 1 章 概述\n### [单选题] 容易 | 分值：1\n题干：TCP 属于 OSI 模型的哪一层？\nA. 网络层\nB. 传输层\nC. 会话层\nD. 应用层\n答案：B\n解析：TCP 和 UDP 工作在传输层。`}
              className="input-field font-mono text-xs leading-relaxed"
            />

            <div className="flex items-center justify-between">
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                导入目标课程：<strong>{activeCourse?.name}</strong>
              </span>
              <button
                type="button"
                disabled={parsing || !importText.trim()}
                onClick={handleParseText}
                className="btn-primary"
              >
                <Sparkle size={16} weight="fill" />
                {parsing ? '智能识别中...' : '解析并预览校对'}
              </button>
            </div>
          </section>

          {/* Step 3: Visual Proofreading & Commit */}
          {parseResult && (
            <section className="surface-card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="m-0 text-sm font-bold">第三步：识别结果校对与入库</h2>
                  <div className="mt-1 flex flex-wrap gap-2 text-xs">
                    <Badge variant="accent">识别 {draftItems.length} 题</Badge>
                    <Badge variant="success">无告警 {draftItems.filter((d) => d.warnings.length === 0).length} 题</Badge>
                    {draftItems.some((d) => d.isDuplicate) && (
                      <Badge variant="warning">
                        重复 {draftItems.filter((d) => d.isDuplicate).length} 题
                      </Badge>
                    )}
                    {draftItems.some((d) => d.warnings.length > 0) && (
                      <Badge variant="danger">
                        需核对 {draftItems.filter((d) => d.warnings.length > 0).length} 题
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    className="input-field w-auto py-1.5 text-xs"
                    value={targetBankMode}
                    onChange={(e) => setTargetBankMode(e.target.value as 'new' | 'existing')}
                  >
                    <option value="new">存入新建题库包</option>
                    <option value="existing">追加到已有题库包</option>
                  </select>

                  {targetBankMode === 'new' ? (
                    <input
                      className="input-field w-48 py-1.5 text-xs"
                      placeholder="输入新题库包名称..."
                      value={newBankName}
                      onChange={(e) => setNewBankName(e.target.value)}
                    />
                  ) : (
                    <select
                      className="input-field w-48 py-1.5 text-xs"
                      value={targetBankId}
                      onChange={(e) => setTargetBankId(e.target.value)}
                    >
                      {banks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  )}

                  <label className="inline-flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                    />
                    自动跳过重复题
                  </label>

                  {draftItems.some((d) => d.warnings.length > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftItems((prev) => prev.filter((d) => d.warnings.length === 0));
                        setDraftPage(1);
                      }}
                      className="btn-secondary py-1.5 text-xs"
                    >
                      移除告警题
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={committing || draftItems.length === 0 || draftItems.some((d) => d.warnings.length > 0)}
                    onClick={handleCommitImport}
                    className="btn-primary py-1.5 text-xs"
                    title={
                      draftItems.some((d) => d.warnings.length > 0)
                        ? '请先校对或移除存在告警的题目再入库'
                        : undefined
                    }
                  >
                    <CheckCircle size={15} weight="fill" />
                    {committing ? '正在写入题库...' : `确认批量入库 (${draftItems.length} 题)`}
                  </button>
                </div>
              </div>

              {parseResult.globalWarnings.length > 0 && (
                <div
                  className="rounded-xl border p-3 text-xs space-y-1"
                  style={{
                    backgroundColor: 'var(--warning-soft)',
                    borderColor: 'var(--warning-border)',
                    color: 'var(--warning)',
                  }}
                >
                  {parseResult.globalWarnings.map((w, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <WarningCircle size={15} weight="fill" />
                      {w}
                    </div>
                  ))}
                </div>
              )}

              {draftItems.length > 0 && (
                <div className="overflow-x-auto rounded-md border" style={{ borderColor: 'var(--border-default)' }}>
                  <table className="editorial-table text-xs">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>题型 / 章节</th>
                        <th>题干预览</th>
                        <th>答案与得分点</th>
                        <th>状态</th>
                        <th className="text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {draftItems.slice((draftPage - 1) * 30, draftPage * 30).map((d, offsetIdx) => {
                        const idx = (draftPage - 1) * 30 + offsetIdx;
                        return (
                        <tr
                          key={d.tempId}
                          className="border-b last:border-b-0"
                          style={{ borderColor: 'var(--border-default)' }}
                        >
                          <td className="px-3 py-2.5 tabular-nums">{idx + 1}</td>
                          <td className="px-3 py-2.5 space-y-1">
                            <div><QuestionTypeBadge type={d.type} subType={d.subType} /></div>
                            <div style={{ color: 'var(--text-muted)' }}>{d.chapter}</div>
                          </td>
                          <td className="max-w-xs px-3 py-2.5">
                            <div className="line-clamp-2 font-medium">{d.stem || '（题干为空）'}</div>
                          </td>
                          <td className="max-w-[200px] px-3 py-2.5">
                            <div className="line-clamp-2">
                              {Array.isArray(d.answer) ? d.answer.join('；') : d.answer}
                            </div>
                            {d.scoringPoints.length > 0 && (
                              <div className="mt-0.5 text-[11px]" style={{ color: 'var(--accent)' }}>
                                {d.scoringPoints.length} 个得分点
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 space-y-1">
                            {d.isDuplicate && <Badge variant="warning">疑似重复</Badge>}
                            {d.warnings.length > 0 ? (
                              <Badge variant="danger">{d.warnings[0]}</Badge>
                            ) : (
                              !d.isDuplicate && <Badge variant="success">就绪</Badge>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setEditingDraft(d)}
                              className="btn-ghost px-2 py-1 text-xs"
                            >
                              校对编辑
                            </button>
                            <button
                              type="button"
                              onClick={() => setDraftItems((prev) => prev.filter((x) => x.tempId !== d.tempId))}
                              className="btn-ghost px-1.5 py-1 text-xs"
                              style={{ color: 'var(--danger)' }}
                            >
                              移除
                            </button>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {draftItems.length > 30 && (
                <div className="flex items-center justify-between text-xs pt-1">
                  <span style={{ color: 'var(--text-muted)' }}>
                    预览第 {draftPage} / {Math.ceil(draftItems.length / 30)} 页 · 共 {draftItems.length} 题
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={draftPage <= 1}
                      onClick={() => setDraftPage((p) => p - 1)}
                      className="btn-secondary px-3 py-1 text-xs"
                    >
                      上一页
                    </button>
                    <button
                      type="button"
                      disabled={draftPage >= Math.ceil(draftItems.length / 30)}
                      onClick={() => setDraftPage((p) => p + 1)}
                      className="btn-secondary px-3 py-1 text-xs"
                    >
                      下一页
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: EDITORIAL QUESTION BANK READER & MANAGEMENT                */}
      {/* ================================================================= */}
      {viewTab === 'list' && activeCourseId && (
        <BankReaderView
          courseId={activeCourseId}
          courseName={activeCourse?.name || '课程'}
          banks={banks}
          refreshToken={refreshToken}
          onTotalChange={setTotalQuestions}
          onFilterBankChange={setFilterBankId}
          onDeleteBank={handleDeleteBank}
          onPreviewQuestion={setPreviewQ}
          onEditQuestion={(q) => {
            setEditingQ(q);
            setQModalOpen(true);
          }}
          onDeleteQuestion={handleDeleteQuestion}
        />
      )}

      {/* Course Create / Edit Modal */}
      <Modal
        open={courseModalOpen}
        title={editingCourseId ? '编辑课程信息' : '新建课程'}
        subtitle="按课程隔离管理题库包、复习进度与错题本"
        onClose={() => setCourseModalOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setCourseModalOpen(false)} className="btn-secondary">
              取消
            </button>
            <button type="button" onClick={handleSaveCourse} className="btn-primary">
              保存课程
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium">课程名称 *</label>
            <input
              className="input-field"
              placeholder="如：计算机网络、操作系统、数据结构"
              value={courseForm.name}
              onChange={(e) => setCourseForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">课程编号（可选）</label>
            <input
              className="input-field"
              placeholder="如：CS-NET-2026"
              value={courseForm.code}
              onChange={(e) => setCourseForm((f) => ({ ...f, code: e.target.value }))}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">课程说明（可选）</label>
            <textarea
              rows={3}
              className="input-field"
              placeholder="记录本课程考试重点或教材版本..."
              value={courseForm.description}
              onChange={(e) => setCourseForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium">标识色</label>
            <div className="flex gap-2">
              {COURSE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCourseForm((f) => ({ ...f, color: c }))}
                  className="h-7 w-7 rounded-full border-2 transition-transform"
                  style={{
                    backgroundColor: c,
                    borderColor: courseForm.color === c ? 'var(--text-primary)' : 'transparent',
                    transform: courseForm.color === c ? 'scale(1.12)' : undefined,
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </Modal>

      {/* Preview Full Question Modal */}
      <Modal
        open={Boolean(previewQ)}
        title={`题目详情 ${previewQ?.externalNo ? `· ${previewQ.externalNo}` : ''}`}
        subtitle={previewQ?.chapter}
        onClose={() => setPreviewQ(null)}
        maxWidthClass="max-w-2xl"
      >
        {previewQ && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <QuestionTypeBadge type={previewQ.type} subType={previewQ.subType} />
              <DifficultyBadge difficulty={previewQ.difficulty} />
              <Badge variant="neutral">{previewQ.defaultScore} 分</Badge>
            </div>
            <MarkdownContent text={previewQ.stem} className="text-sm font-medium" />
            {previewQ.options.length > 0 && (
              <div className="space-y-1.5">
                {previewQ.options.map((o) => (
                  <div key={o.key} className="rounded-lg border px-3 py-1.5 text-xs" style={{ borderColor: 'var(--border-default)' }}>
                    <strong>{o.key}.</strong> {o.text}
                  </div>
                ))}
              </div>
            )}
            <div className="surface-subtle p-3.5 text-sm space-y-1">
              <div className="text-xs font-bold" style={{ color: 'var(--success)' }}>标准答案</div>
              <MarkdownContent
                text={
                  previewQ.type === 'true_false'
                    ? previewQ.answer === 'A'
                      ? '对 (A)'
                      : '错 (B)'
                    : Array.isArray(previewQ.answer)
                      ? previewQ.answer.join('；')
                      : String(previewQ.answer)
                }
              />
            </div>
            {previewQ.scoringPoints.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold" style={{ color: 'var(--accent)' }}>离线自动判卷得分点</div>
                {previewQ.scoringPoints.map((pt, i) => (
                  <div key={i} className="rounded-lg border px-3 py-2 text-xs" style={{ borderColor: 'var(--border-default)' }}>
                    <div className="font-semibold">{i + 1}. {pt.label}（权重 {pt.weight}）</div>
                    <div className="mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      关键词：{pt.keywords.join('、')}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="surface-subtle p-3.5 text-sm space-y-1">
              <div className="text-xs font-bold" style={{ color: 'var(--accent)' }}>详细解析</div>
              <MarkdownContent text={previewQ.explanation || '暂无解析'} />
              <ReferenceImageGallery
                images={filterExtraExplanationImages(
                  previewQ.explanationImages,
                  previewQ.stem,
                  previewQ.answer,
                  previewQ.explanation,
                )}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* Single Question Create/Edit Modal */}
      {qModalOpen && activeCourseId && (
        <QuestionEditorModal
          courseId={activeCourseId}
          banks={banks}
          initial={editingQ}
          onClose={() => setQModalOpen(false)}
          onSaved={async () => {
            setQModalOpen(false);
            await Promise.all([loadMetadata(), refreshCourses()]);
            bumpReaderRefresh();
          }}
        />
      )}

      {/* Import Draft Quick Proofread Edit Modal */}
      {editingDraft && activeCourseId && (
        <DraftEditModal
          courseId={activeCourseId}
          draft={editingDraft}
          allDrafts={draftItems}
          onClose={() => setEditingDraft(null)}
          onSave={(revalidatedList) => {
            setDraftItems(revalidatedList);
            setEditingDraft(null);
          }}
        />
      )}
    </div>
  );
};

// =========================================================================
// QUESTION EDITOR MODAL (Create / Edit Single Question)
// =========================================================================

const OPTION_KEYS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

const QuestionEditorModal: React.FC<{
  courseId: string;
  banks: QuestionBank[];
  initial: Question | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}> = ({ courseId, banks, initial, onClose, onSaved }) => {
  const { notify } = useToast();
  const [bankId, setBankId] = useState(initial?.bankId || banks[0]?.id || '');
  const [chapter, setChapter] = useState(initial?.chapter || '第 1 章 概述');
  const [type, setType] = useState<QuestionType>(initial?.type || 'single_choice');
  const [difficulty, setDifficulty] = useState<Difficulty>(initial?.difficulty || 'medium');
  const [defaultScore, setDefaultScore] = useState<number>(initial?.defaultScore || 1);
  const [stem, setStem] = useState(initial?.stem || '');
  const [options, setOptions] = useState<QuestionOption[]>(() => {
    if (initial?.options && initial.options.length > 0 && (initial.type === 'single_choice' || initial.type === 'multiple_choice')) {
      return initial.options.map((o) => ({ key: o.key.toUpperCase(), text: o.text }));
    }
    return [
      { key: 'A', text: '' },
      { key: 'B', text: '' },
      { key: 'C', text: '' },
      { key: 'D', text: '' },
    ];
  });
  const [answerText, setAnswerText] = useState(
    initial
      ? initial.type === 'true_false'
        ? initial.answer === 'A'
          ? 'A'
          : 'B'
        : Array.isArray(initial.answer)
          ? initial.type === 'multiple_choice'
            ? initial.answer.join('')
            : initial.answer.join('；')
          : String(initial.answer)
      : '',
  );
  const [aliasesText, setAliasesText] = useState(
    initial?.acceptedAliases.map((g) => g.join('/')).join('；') || '',
  );
  const [explanation, setExplanation] = useState(initial?.explanation || '');
  const [sourceRef, setSourceRef] = useState(initial?.sourceRef || '');
  const [saving, setSaving] = useState(false);

  const handleAddOption = () => {
    const used = new Set(options.map((o) => o.key));
    const nextKey = OPTION_KEYS.find((k) => !used.has(k));
    if (!nextKey) return;
    setOptions((prev) => [...prev, { key: nextKey, text: '' }]);
  };

  const handleRemoveOption = (keyToRemove: string) => {
    setOptions((prev) => prev.filter((o) => o.key !== keyToRemove));
    if (type === 'multiple_choice') {
      setAnswerText((prev) => prev.toUpperCase().replace(new RegExp(keyToRemove, 'g'), ''));
    } else if (type === 'single_choice' && answerText.trim().toUpperCase() === keyToRemove) {
      setAnswerText('');
    }
  };

  const handleSave = async () => {
    if (!stem.trim()) {
      notify('题干不能为空', 'error');
      return;
    }
    setSaving(true);
    try {
      const normalizedOptions =
        type === 'single_choice' || type === 'multiple_choice'
          ? options
              .map((o) => ({ key: o.key.trim().toUpperCase(), text: o.text.trim() }))
              .filter((o) => o.key && o.text)
          : type === 'true_false'
            ? [
                { key: 'A', text: '对' },
                { key: 'B', text: '错' },
              ]
            : [];

      let answer: string | string[] = answerText.trim();
      if (type === 'multiple_choice') {
        answer = Array.from(
          new Set(
            answerText
              .toUpperCase()
              .replace(/[^A-Z]/g, '')
              .split('')
              .filter(Boolean),
          ),
        ).sort();
      } else if (type === 'fill_blank') {
        answer = answerText
          .split(/[；;]/)
          .map((s) => s.trim())
          .filter(Boolean);
      } else if (type === 'true_false') {
        answer = ['A', '对', '正确'].includes(answerText.trim().toUpperCase()) ? 'A' : 'B';
      }

      const acceptedAliases =
        type === 'fill_blank' && aliasesText.trim()
          ? aliasesText
              .split(/[；;]/)
              .map((g) => g.split(/[/|、,，]+/).map((s) => s.trim()).filter(Boolean))
              .filter((g) => g.length > 0)
          : [];

      const payload = {
        courseId,
        bankId,
        chapter: chapter.trim() || '未分章节',
        type,
        difficulty,
        defaultScore,
        stem: stem.trim(),
        options: normalizedOptions,
        answer,
        acceptedAliases,
        explanation: explanation.trim(),
        explanationImages: initial?.explanationImages || [],
        sourceRef: sourceRef.trim(),
      };

      if (initial) {
        await api.updateQuestion(initial.id, payload);
        notify('题目已更新', 'success');
      } else {
        await api.createQuestion(payload);
        notify('题目已添加', 'success');
      }
      await onSaved();
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={initial ? '编辑题目' : '新建单题'}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary">取消</button>
          <button type="button" disabled={saving} onClick={handleSave} className="btn-primary">
            {saving ? '保存中...' : '保存题目'}
          </button>
        </>
      }
    >
      <div className="space-y-3.5 text-xs">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block font-medium">题型</label>
            <select className="input-field py-1.5 text-xs" value={type} onChange={(e) => setType(e.target.value as QuestionType)}>
              {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((t) => (
                <option key={t} value={t}>{QUESTION_TYPE_LABELS[t]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium">难度</label>
            <select className="input-field py-1.5 text-xs" value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
              <option value="easy">容易</option>
              <option value="medium">一般</option>
              <option value="hard">较难</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium">分值</label>
            <input type="number" min={0.5} step={0.5} className="input-field py-1.5 text-xs" value={defaultScore} onChange={(e) => setDefaultScore(Number(e.target.value) || 1)} />
          </div>
          <div>
            <label className="mb-1 block font-medium">题库包</label>
            <select className="input-field py-1.5 text-xs" value={bankId} onChange={(e) => setBankId(e.target.value)}>
              {banks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-medium">所属章节</label>
            <input className="input-field py-1.5 text-xs" value={chapter} onChange={(e) => setChapter(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block font-medium">题目来源（可选）</label>
            <input className="input-field py-1.5 text-xs" value={sourceRef} onChange={(e) => setSourceRef(e.target.value)} />
          </div>
        </div>

        <div>
          <label className="mb-1 block font-medium">题干 *</label>
          <textarea rows={3} className="input-field text-xs" value={stem} onChange={(e) => setStem(e.target.value)} />
        </div>

        {(type === 'single_choice' || type === 'multiple_choice') && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-medium">选项列表（支持 A–H 动态增删）</label>
              {options.length < OPTION_KEYS.length && (
                <button type="button" onClick={handleAddOption} className="btn-ghost py-0.5 text-xs" style={{ color: 'var(--accent)' }}>
                  <Plus size={13} /> 添加选项
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {options.map((opt, idx) => (
                <div key={opt.key} className="flex items-center gap-1.5">
                  <span className="w-6 shrink-0 text-center font-mono font-bold" style={{ color: 'var(--text-muted)' }}>
                    {opt.key}.
                  </span>
                  <input
                    className="input-field py-1.5 text-xs"
                    placeholder={`选项 ${opt.key}`}
                    value={opt.text}
                    onChange={(e) =>
                      setOptions((prev) =>
                        prev.map((o, i) => (i === idx ? { ...o, text: e.target.value } : o)),
                      )
                    }
                  />
                  {options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOption(opt.key)}
                      className="btn-ghost p-1"
                      style={{ color: 'var(--danger)' }}
                      title={`删除选项 ${opt.key}`}
                    >
                      <Trash size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="mb-1 block font-medium">
            标准答案 *
            {type === 'true_false' && '（填 A 表示对，B 表示错）'}
            {type === 'fill_blank' && '（多空用中文分号；分隔）'}
            {type === 'multiple_choice' && '（如 AE 或 ABD）'}
          </label>
          {SUBJECTIVE_TYPES.includes(type) ? (
            <textarea rows={4} className="input-field text-xs" value={answerText} onChange={(e) => setAnswerText(e.target.value)} />
          ) : (
            <input className="input-field py-1.5 text-xs" value={answerText} onChange={(e) => setAnswerText(e.target.value)} />
          )}
        </div>

        {type === 'fill_blank' && (
          <div>
            <label className="mb-1 block font-medium">同义容错答案（同一空用 / 分隔，多空用 ； 分隔）</label>
            <input className="input-field py-1.5 text-xs" placeholder="如：改正性/纠错性" value={aliasesText} onChange={(e) => setAliasesText(e.target.value)} />
          </div>
        )}

        <div>
          <label className="mb-1 block font-medium">详细解析</label>
          <textarea rows={3} className="input-field text-xs" value={explanation} onChange={(e) => setExplanation(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
};

const DraftEditModal: React.FC<{
  courseId: string;
  draft: ParsedQuestionDraft;
  allDrafts: ParsedQuestionDraft[];
  onClose: () => void;
  onSave: (revalidatedList: ParsedQuestionDraft[]) => void;
}> = ({ courseId, draft, allDrafts, onClose, onSave }) => {
  const { notify } = useToast();
  const [chapter, setChapter] = useState(draft.chapter);
  const [type, setType] = useState<QuestionType>(draft.type);
  const [stem, setStem] = useState(draft.stem);
  const [options, setOptions] = useState<QuestionOption[]>(() =>
    draft.options.map((o) => ({ key: o.key.toUpperCase(), text: o.text })),
  );
  const initialAnsStr = Array.isArray(draft.answer)
    ? draft.type === 'multiple_choice'
      ? draft.answer.join('')
      : draft.answer.join('；')
    : draft.answer;
  const [ans, setAns] = useState(initialAnsStr);
  const initialAliasesStr = draft.acceptedAliases.map((g) => g.join('/')).join('；');
  const [aliasesText, setAliasesText] = useState(initialAliasesStr);
  const [aliasesEdited, setAliasesEdited] = useState(false);

  const initialPointsStr = draft.scoringPoints
    .map((p) => `${p.label}（关键词：${p.keywords.join('、')}；${p.weight}分）`)
    .join('\n');
  const [pointsText, setPointsText] = useState(initialPointsStr);
  const [pointsEdited, setPointsEdited] = useState(false);
  const [explanation, setExplanation] = useState(draft.explanation);
  const [revalidating, setRevalidating] = useState(false);

  const handleApply = async () => {
    const answerChanged = ans.trim() !== initialAnsStr.trim();
    const nextAnswer =
      type === 'fill_blank'
        ? ans.split(/[；;]/).map((s) => s.trim()).filter(Boolean)
        : type === 'multiple_choice'
          ? Array.from(new Set(ans.toUpperCase().replace(/[^A-Z]/g, '').split('').filter(Boolean))).sort()
          : ans.trim();

    // Sync acceptedAliases when fill_blank answer changed and user did not manually customize aliases
    let nextAliases: string[][] = [];
    if (type === 'fill_blank') {
      if (aliasesEdited) {
        nextAliases = aliasesText
          .split(/[；;]/)
          .map((g) => g.split(/[/|、,，]+/).map((s) => s.trim()).filter(Boolean))
          .filter((g) => g.length > 0);
      } else if (answerChanged) {
        nextAliases = Array.isArray(nextAnswer) ? nextAnswer.map((b) => [b]) : [];
      } else {
        nextAliases = draft.acceptedAliases;
      }
    }

    // Re-derive scoringPoints on server if subjective answer changed and user didn't manually edit points
    let nextScoringPoints: ScoringPoint[] | string = [];
    if (SUBJECTIVE_TYPES.includes(type)) {
      if (pointsEdited) {
        nextScoringPoints = pointsText.trim();
      } else if (answerChanged) {
        nextScoringPoints = []; // server parseJsonTemplate will regenerate fresh points for the new answer
      } else {
        nextScoringPoints = draft.scoringPoints;
      }
    }

    const updatedRawList = allDrafts.map((d) =>
      d.tempId === draft.tempId
        ? {
            ...d,
            chapter: chapter.trim() || '未分章节',
            type,
            stem: stem.trim(),
            options:
              type === 'single_choice' || type === 'multiple_choice'
                ? options.filter((o) => o.key && o.text.trim())
                : d.options,
            answer: nextAnswer,
            acceptedAliases: nextAliases,
            scoringPoints: nextScoringPoints,
            explanation: explanation.trim(),
          }
        : d,
    );

    setRevalidating(true);
    try {
      // Reuse server normalization, validation & duplicate check across DB and batch
      const res = await api.parseImportText({
        courseId,
        text: JSON.stringify({ questions: updatedRawList }),
        format: 'json',
      });
      const merged = res.items.map((item, idx) => ({
        ...item,
        tempId: allDrafts[idx]?.tempId || item.tempId,
      }));
      onSave(merged);
    } catch (err) {
      notify(`校对复核失败：${(err as Error).message}`, 'error');
    } finally {
      setRevalidating(false);
    }
  };

  return (
    <Modal
      open
      title="校对解析题目"
      subtitle="修改后将自动同步同义答案、得分点，并实时重算校验与重复状态"
      maxWidthClass="max-w-2xl"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary">取消</button>
          <button type="button" disabled={revalidating} onClick={handleApply} className="btn-primary">
            {revalidating ? '复核中...' : '应用修改'}
          </button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-medium">章节</label>
            <input className="input-field py-1.5 text-xs" value={chapter} onChange={(e) => setChapter(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block font-medium">题型</label>
            <select className="input-field py-1.5 text-xs" value={type} onChange={(e) => setType(e.target.value as QuestionType)}>
              {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((t) => (
                <option key={t} value={t}>{QUESTION_TYPE_LABELS[t]}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className="mb-1 block font-medium">题干</label>
          <textarea rows={3} className="input-field text-xs" value={stem} onChange={(e) => setStem(e.target.value)} />
        </div>
        {(type === 'single_choice' || type === 'multiple_choice') && options.length > 0 && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {options.map((o, idx) => (
              <div key={o.key} className="flex items-center gap-1.5">
                <span className="w-5 font-mono font-bold">{o.key}.</span>
                <input
                  className="input-field py-1 text-xs"
                  value={o.text}
                  onChange={(e) =>
                    setOptions((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, text: e.target.value } : x)),
                    )
                  }
                />
              </div>
            ))}
          </div>
        )}
        <div>
          <label className="mb-1 block font-medium">答案</label>
          <textarea rows={2} className="input-field text-xs" value={ans} onChange={(e) => setAns(e.target.value)} />
        </div>
        {type === 'fill_blank' && (
          <div>
            <label className="mb-1 block font-medium">
              同义容错答案（改答案时若未手工改动本栏，将自动同步为新答案）
            </label>
            <input
              className="input-field py-1.5 text-xs"
              placeholder="同空用 / 分隔，多空用 ； 分隔"
              value={aliasesText}
              onChange={(e) => {
                setAliasesText(e.target.value);
                setAliasesEdited(true);
              }}
            />
          </div>
        )}
        {SUBJECTIVE_TYPES.includes(type) && (
          <div>
            <label className="mb-1 block font-medium">
              得分点（每行一条：要点（关键词：词1、词2；X分）；改答案时若未手工改动本栏，将自动重新提取）
            </label>
            <textarea
              rows={3}
              className="input-field text-xs"
              value={pointsText}
              onChange={(e) => {
                setPointsText(e.target.value);
                setPointsEdited(true);
              }}
            />
          </div>
        )}
        <div>
          <label className="mb-1 block font-medium">解析</label>
          <textarea rows={2} className="input-field text-xs" value={explanation} onChange={(e) => setExplanation(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
};
