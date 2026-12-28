import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowCounterClockwise,
  BookBookmark,
  CaretDown,
  CaretUp,
  CheckCircle,
  FloppyDisk,
  Play,
  Sparkle,
  Trash,
} from '@phosphor-icons/react';
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  type ChapterStat,
  type QuestionType,
  type WrongBookEntry,
  type WrongBookStatus,
} from '@shared/types';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { useToast } from '../components/Toast';
import { Badge } from '../components/Badge';
import { MarkdownContent, filterExtraExplanationImages } from '../components/MarkdownContent';
import { ReferenceImageGallery } from '../components/ImageLightbox';
import {
  formatEditorialAnswer,
  getDisplayOptions,
  shouldUseSingleColumnOptions,
} from '../components/bank-reader/readerUtils';

export const WrongBookPage: React.FC = () => {
  const { activeCourse, activeCourseId, settings, refreshCourses } = useApp();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [entries, setEntries] = useState<WrongBookEntry[]>([]);
  const [chapters, setChapters] = useState<ChapterStat[]>([]);
  const [historicalStatus, setHistoricalStatus] = useState({
    available: false,
    total: 0,
    alreadyImported: 0,
  });

  const [statusFilter, setStatusFilter] = useState<WrongBookStatus | 'all'>('active');
  const [typeFilter, setTypeFilter] = useState<QuestionType | ''>('');
  const [chapterFilter, setChapterFilter] = useState('');
  const [sortBy, setSortBy] = useState<'wrong_count' | 'last_wrong_at'>('wrong_count');

  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [practiceLimit, setPracticeLimit] = useState(15);
  const [visibleCount, setVisibleCount] = useState(20);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);

  const loadWrongBook = useCallback(async () => {
    if (!activeCourseId) return;
    setLoading(true);
    try {
      const [wbRes, chRes] = await Promise.all([
        api.listWrongBook({
          courseId: activeCourseId,
          status: statusFilter,
          type: typeFilter || undefined,
          chapter: chapterFilter || undefined,
          sortBy,
        }),
        api.listChapters(activeCourseId),
      ]);
      setEntries(wbRes.entries);
      setHistoricalStatus(wbRes.historicalStatus);
      setChapters(chRes.chapters);
      const drafts: Record<string, string> = {};
      for (const e of wbRes.entries) drafts[e.id] = e.note || '';
      setNoteDrafts(drafts);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [activeCourseId, statusFilter, typeFilter, chapterFilter, sortBy, notify]);

  useEffect(() => {
    setVisibleCount(20);
    loadWrongBook();
  }, [loadWrongBook]);

  const handleImportHistorical = async () => {
    if (!activeCourseId) return;
    try {
      const res = await api.importHistoricalWrong(activeCourseId);
      notify(`已导入 ${res.importedCount} 道预置易错题`, 'success');
      await refreshCourses();
      await loadWrongBook();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleGenerateWrongPaper = async () => {
    if (!activeCourseId) return;
    const activeEntries = entries.filter((e) => e.status === 'active');
    if (activeEntries.length === 0) {
      notify('当前筛选条件下没有待攻克错题。', 'info');
      return;
    }
    setCreating(true);
    try {
      const res = await api.createSession({
        courseId: activeCourseId,
        title: `${activeCourse?.name || ''}错题巩固卷`,
        mode: 'wrong_book',
        feedbackMode: 'instant',
        wrongBookIds: activeEntries.map((e) => e.id),
        limit: Math.min(practiceLimit, activeEntries.length),
      });
      await refreshCourses();
      navigate(`/exam/${res.session.id}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveNote = async (entryId: string) => {
    try {
      await api.updateWrongBook(entryId, { note: noteDrafts[entryId] || '' });
      setEntries((prev) =>
        prev.map((e) => (e.id === entryId ? { ...e, note: noteDrafts[entryId] || '' } : e)),
      );
      notify('错题笔记已保存', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleToggleStatus = async (entry: WrongBookEntry) => {
    const nextStatus: WrongBookStatus = entry.status === 'active' ? 'mastered' : 'active';
    try {
      await api.updateWrongBook(entry.id, { status: nextStatus });
      notify(nextStatus === 'mastered' ? '已标记为掌握' : '已移回待攻克列表', 'success');
      await refreshCourses();
      await loadWrongBook();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    try {
      await api.deleteWrongBook(entryId);
      setEntries((prev) => prev.filter((e) => e.id !== entryId));
      await refreshCourses();
      notify('已从错题本移除', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-5">
      {/* Header & Consolidation CTA */}
      <div
        className="surface-card flex flex-col gap-4 border-l-[3px] p-5 sm:flex-row sm:items-center sm:justify-between"
        style={{ borderLeftColor: 'var(--editorial-gold)' }}
      >
        <div>
          <h1 className="m-0 flex items-center gap-2 text-xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            <BookBookmark size={22} weight="duotone" style={{ color: 'var(--editorial-gold)' }} />
            错题订正与薄弱点巩固
          </h1>
          <p className="mt-1 m-0 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
            客观题答错或主观题得分率低于 {Math.round(settings.subjectivePassRatio * 100)}% 会自动收录；重练连续答对{' '}
            <strong className="tabular-nums">{settings.wrongMasteryThreshold}</strong> 次将自动标记「已掌握」。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs">
            <span style={{ color: 'var(--text-muted)' }}>题量</span>
            <input
              type="number"
              min={1}
              max={100}
              value={practiceLimit}
              onChange={(e) => setPracticeLimit(Math.max(1, Number(e.target.value) || 10))}
              className="input-field w-16 py-1.5 text-center text-xs tabular-nums"
            />
          </div>
          <button
            type="button"
            disabled={creating || entries.filter((e) => e.status === 'active').length === 0}
            onClick={handleGenerateWrongPaper}
            className="btn-primary"
          >
            <Play size={16} weight="fill" />
            {creating ? '生成中...' : '一键生成错题巩固卷'}
          </button>
        </div>
      </div>

      {/* Optional Preset Wrong Questions Banner */}
      {historicalStatus.available && (
        <div
          className="flex flex-col gap-3 rounded-xl border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent-border)',
          }}
        >
          <div className="flex items-start gap-2.5 text-sm">
            <Sparkle size={18} weight="fill" style={{ color: 'var(--accent)', marginTop: 2, flexShrink: 0 }} />
            <div>
              <div className="font-semibold">检测到《{activeCourse?.name || '当前课程'}》预置易错题（共 {historicalStatus.total} 题）</div>
              <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                可按需一键导入错题本进行针对性巩固。
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleImportHistorical}
            className="btn-primary shrink-0 py-1.5 text-xs"
          >
            一键导入 {historicalStatus.total} 道预置错题
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex items-center gap-1.5">
          {[
            { id: 'active' as const, label: '待攻克' },
            { id: 'mastered' as const, label: '已掌握' },
            { id: 'all' as const, label: '全部错题' },
          ].map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStatusFilter(st.id)}
              className="rounded-lg px-3 py-1.5 text-xs font-medium"
              style={
                statusFilter === st.id
                  ? { backgroundColor: 'var(--accent-solid)', color: '#FFFFFF' }
                  : { backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }
              }
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="按题型筛选错题"
            className="input-field w-auto py-1.5 text-xs"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as QuestionType | '')}
          >
            <option value="">全部题型</option>
            {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((t) => (
              <option key={t} value={t}>
                {QUESTION_TYPE_LABELS[t]}
              </option>
            ))}
          </select>

          <select
            aria-label="按章节筛选错题"
            className="input-field w-auto max-w-[190px] py-1.5 text-xs"
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
          >
            <option value="">全部章节</option>
            {chapters.map((c) => (
              <option key={c.chapter} value={c.chapter}>
                {c.chapter}
              </option>
            ))}
          </select>

          <select
            aria-label="错题排序方式"
            className="input-field w-auto py-1.5 text-xs"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'wrong_count' | 'last_wrong_at')}
          >
            <option value="wrong_count">按错误次数优先</option>
            <option value="last_wrong_at">按最近出错优先</option>
          </select>
        </div>
      </div>

      {/* Wrong Entries List */}
      {loading ? (
        <div className="surface-card p-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          加载错题本中...
        </div>
      ) : entries.length === 0 ? (
        <div className="surface-card p-12 text-center space-y-2">
          <div className="text-base font-semibold">
            {statusFilter === 'active' ? '当前课程暂无待攻克错题' : '当前筛选条件下没有错题记录'}
          </div>
          <p className="m-0 text-xs" style={{ color: 'var(--text-muted)' }}>
            在模拟考试或专项练习中答错的题目会自动收录于此，方便你随时写笔记和生成错题巩固卷。
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {entries.slice(0, visibleCount).map((entry) => {
            const q = entry.question;
            const expanded = expandedIds.has(entry.id);
            const ansText = formatEditorialAnswer(q);
            const displayOpts = getDisplayOptions(q);
            const singleCol = shouldUseSingleColumnOptions(displayOpts);

            return (
              <article key={entry.id} className="surface-card overflow-hidden">
                {/* Editorial Shaded Question Header Box */}
                <div
                  className="editorial-q-box"
                  style={{
                    borderTop: 'none',
                    borderLeftColor: entry.status === 'mastered' ? 'var(--accent)' : 'var(--editorial-gold)',
                  }}
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[12.5px] font-bold" style={{ color: 'var(--accent)' }}>
                        {q.externalNo ? <span className="mr-1.5 font-mono">{q.externalNo}</span> : null}
                        {q.subType || QUESTION_TYPE_LABELS[q.type]} · {DIFFICULTY_LABELS[q.difficulty]}
                      </span>
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        （{q.chapter}）
                      </span>
                      <Badge variant="warning">错 {entry.wrongCount} 次</Badge>
                      {entry.status === 'mastered' ? (
                        <Badge variant="success">已掌握</Badge>
                      ) : (
                        <Badge variant="neutral">
                          连对 {entry.consecutiveCorrect}/{settings.wrongMasteryThreshold}
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(entry)}
                        className="btn-secondary px-2.5 py-1 text-xs"
                      >
                        {entry.status === 'active' ? (
                          <>
                            <CheckCircle size={14} weight="bold" style={{ color: 'var(--success)' }} />
                            标记已掌握
                          </>
                        ) : (
                          <>
                            <ArrowCounterClockwise size={14} />
                            移回待攻克
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(entry.id)}
                        className="btn-ghost p-1.5"
                        aria-label="删除错题记录"
                      >
                        <Trash size={15} />
                      </button>
                    </div>
                  </div>

                  <div className="text-[15px] font-semibold leading-7" style={{ color: 'var(--text-primary)' }}>
                    <MarkdownContent text={q.stem} />
                  </div>

                  {displayOpts.length > 0 && (
                    <div
                      className={`mt-2.5 grid gap-x-8 gap-y-1 text-[14px] leading-6 ${
                        singleCol ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
                      }`}
                    >
                      {displayOpts.map((opt) => (
                        <div key={opt.key} className="flex items-baseline gap-2.5">
                          <span className="font-mono text-[13px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                            {opt.key}
                          </span>
                          <span style={{ color: 'var(--text-primary)' }}>{opt.text}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Hairline-divided Key-Value Rows */}
                <div>
                  {entry.lastUserAnswer !== null && (
                    <div className="editorial-kv-row">
                      <div className="text-xs font-bold leading-6" style={{ color: 'var(--editorial-gold)' }}>
                        原作答
                      </div>
                      <div className="text-sm font-medium" style={{ color: 'var(--danger)' }}>
                        {Array.isArray(entry.lastUserAnswer)
                          ? entry.lastUserAnswer.join('；')
                          : String(entry.lastUserAnswer || '（未作答）')}
                      </div>
                    </div>
                  )}

                  <div className="editorial-kv-row">
                    <div className="text-xs font-bold leading-6" style={{ color: 'var(--accent)' }}>
                      解析核对
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={() => toggleExpand(entry.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                        style={{ color: 'var(--accent)' }}
                      >
                        {expanded ? <CaretUp size={14} /> : <CaretDown size={14} />}
                        {expanded ? '收起参考答案与解析' : '展开参考答案、解析与参考图'}
                      </button>

                      {expanded && (
                        <div className="mt-2.5 space-y-2.5 border-t pt-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                          <div>
                            <div className="text-xs font-bold" style={{ color: 'var(--accent)' }}>参考答案</div>
                            <div className="mt-1 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                              <MarkdownContent text={ansText} />
                            </div>
                            {q.type === 'fill_blank' && q.acceptedAliases.length > 0 && (
                              <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                                同义容错：{q.acceptedAliases.map((g) => g.join(' / ')).join('；')}
                              </div>
                            )}
                          </div>
                          <div className="border-t pt-2" style={{ borderColor: 'var(--border-subtle)' }}>
                            <div className="text-xs font-bold" style={{ color: 'var(--accent)' }}>详细解析</div>
                            <div className="mt-1 text-sm leading-7" style={{ color: 'var(--text-secondary)' }}>
                              <MarkdownContent text={q.explanation || '暂无解析。'} />
                            </div>
                            <ReferenceImageGallery
                              images={filterExtraExplanationImages(q.explanationImages, q.stem, ansText, q.explanation)}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Personal Note Row */}
                  <div className="editorial-kv-row">
                    <div className="text-xs font-semibold leading-6" style={{ color: 'var(--text-muted)' }}>
                      错题笔记
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                      <textarea
                        rows={2}
                        aria-label="个人错题笔记"
                        value={noteDrafts[entry.id] ?? ''}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [entry.id]: e.target.value }))
                        }
                        placeholder="写下你的错因分析、关键字口诀..."
                        className="input-field flex-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveNote(entry.id)}
                        className="btn-secondary shrink-0 py-1.5 text-xs"
                      >
                        <FloppyDisk size={14} />
                        保存笔记
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
          {entries.length > visibleCount && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + 20)}
                className="btn-secondary text-xs"
              >
                加载更多错题（已显示 {visibleCount} / {entries.length}）
              </button>
              <button
                type="button"
                onClick={() => setVisibleCount(entries.length)}
                className="btn-ghost text-xs"
              >
                全部展开
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
