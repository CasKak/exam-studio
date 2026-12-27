import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowSquareOut,
  BookBookmark,
  BookOpenText,
  CheckCircle,
  Circle,
  Eye,
  EyeSlash,
  Fire,
  FloppyDisk,
  Play,
  Sparkle,
  VideoCamera,
  X,
} from '@phosphor-icons/react';
import type {
  ChapterStat,
  MindMapMasteryStatus,
  MindMapNodeState,
  Question,
} from '@shared/types';
import { api } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { useToast } from '../Toast';
import { Badge, QuestionTypeBadge } from '../Badge';
import {
  aggregateNodeChapterStats,
  buildVideoJumpUrl,
  formatSecondsToTimestamp,
  type FlattenedNodeMeta,
} from './mindmapUtils';
import { MindMapDiagramBlock } from './MindMapDiagramBlock';

interface MindMapInspectorDrawerProps {
  courseId: string;
  mapId: string;
  videoUrl?: string;
  meta: FlattenedNodeMeta | null;
  nodeState?: MindMapNodeState;
  chapterStatMap: Map<string, ChapterStat>;
  recallMaskMode: boolean;
  isRevealed: boolean;
  onToggleReveal: (nodeId: string) => void;
  onSaveNodeState: (nodeId: string, patch: { status?: MindMapMasteryStatus; note?: string }) => Promise<void>;
  onClose: () => void;
}

const STATUS_OPTIONS: Array<{
  value: MindMapMasteryStatus;
  label: string;
  icon: React.ComponentType<{ size?: number; weight?: 'regular' | 'fill' | 'duotone' }>;
  activeBg: string;
  activeColor: string;
}> = [
  {
    value: 'unseen',
    label: '未学',
    icon: Circle,
    activeBg: 'var(--bg-muted)',
    activeColor: 'var(--text-primary)',
  },
  {
    value: 'learning',
    label: '重点复习',
    icon: Fire,
    activeBg: 'var(--warning-soft)',
    activeColor: 'var(--warning)',
  },
  {
    value: 'mastered',
    label: '已掌握',
    icon: CheckCircle,
    activeBg: 'var(--success-soft)',
    activeColor: 'var(--success)',
  },
];

export const MindMapInspectorDrawer: React.FC<MindMapInspectorDrawerProps> = ({
  courseId,
  videoUrl,
  meta,
  nodeState,
  chapterStatMap,
  recallMaskMode,
  isRevealed,
  onToggleReveal,
  onSaveNodeState,
  onClose,
}) => {
  const { refreshCourses } = useApp();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [noteDraft, setNoteDraft] = useState(nodeState?.note || '');
  const [savingNote, setSavingNote] = useState(false);
  const [startingPractice, setStartingPractice] = useState(false);
  const [relatedQuestions, setRelatedQuestions] = useState<Question[]>([]);
  const [relatedTotal, setRelatedTotal] = useState(0);
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  const node = meta?.node || null;
  const currentStatus: MindMapMasteryStatus = nodeState?.status || 'unseen';
  const heat = node ? aggregateNodeChapterStats(node, chapterStatMap) : null;
  const primaryChapter = heat?.chapters[0] || node?.mappedChapters?.[0] || '';
  const primaryKeyword = node?.searchKeywords?.[0] || '';

  useEffect(() => {
    setNoteDraft(nodeState?.note || '');
  }, [node?.id, nodeState?.note]);

  useEffect(() => {
    if (!courseId || !node || meta?.depth === 0) {
      setRelatedQuestions([]);
      setRelatedTotal(0);
      return;
    }

    let cancelled = false;
    const loadRelated = async () => {
      setLoadingQuestions(true);
      try {
        const searchTerm = primaryKeyword || (!primaryChapter ? node.title.replace(/^[一二三四五六七八九十0-9]+[.、\s]+/, '').slice(0, 12) : '');
        const res = await api.listQuestions({
          courseId,
          chapter: primaryChapter || undefined,
          search: searchTerm || undefined,
          page: 1,
          pageSize: 5,
        });
        if (!cancelled) {
          if (res.total === 0 && primaryChapter && searchTerm) {
            const fallback = await api.listQuestions({
              courseId,
              chapter: primaryChapter,
              page: 1,
              pageSize: 5,
            });
            if (!cancelled) {
              setRelatedQuestions(fallback.items);
              setRelatedTotal(fallback.total);
            }
          } else {
            setRelatedQuestions(res.items);
            setRelatedTotal(res.total);
          }
        }
      } catch {
        if (!cancelled) {
          setRelatedQuestions([]);
          setRelatedTotal(0);
        }
      } finally {
        if (!cancelled) setLoadingQuestions(false);
      }
    };

    loadRelated();
    return () => {
      cancelled = true;
    };
  }, [courseId, node?.id, meta?.depth, primaryChapter, primaryKeyword]);

  if (!meta || !node) {
    return (
      <aside
        className="surface-card flex h-full flex-col items-center justify-center p-6 text-center"
        style={{ color: 'var(--text-muted)' }}
      >
        <Sparkle size={28} weight="duotone" style={{ color: 'var(--accent)' }} />
        <p className="mt-3 text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
          点击任意导图节点查看考点详情
        </p>
        <p className="mt-1 text-xs leading-relaxed">
          支持记录掌握状态与速记批注、联动对应章节题库读题、一键开启即时刷题及查看错题。
        </p>
      </aside>
    );
  }

  const isMasked =
    recallMaskMode &&
    meta.depth >= 2 &&
    !isRevealed &&
    ((node.details?.length || 0) > 0 || (node.keyPoints?.length || 0) > 0 || (node.diagrams?.length || 0) > 0);
  const videoJumpUrl = buildVideoJumpUrl(videoUrl, node.videoTimestamp);

  const handleStatusChange = async (status: MindMapMasteryStatus) => {
    try {
      await onSaveNodeState(node.id, { status });
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleSaveNote = async () => {
    setSavingNote(true);
    try {
      await onSaveNodeState(node.id, { note: noteDraft });
      notify('节点速记已保存到本地 SQLite', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSavingNote(false);
    }
  };

  const handleJumpReadBank = () => {
    const qs = new URLSearchParams();
    if (primaryChapter) qs.set('chapter', primaryChapter);
    if (primaryKeyword) qs.set('search', primaryKeyword);
    navigate(`/banks${qs.toString() ? `?${qs.toString()}` : ''}`);
  };

  const handleJumpWrongQuestions = () => {
    if (primaryChapter) {
      navigate(`/banks?chapter=${encodeURIComponent(primaryChapter)}&wrongOnly=1`);
    } else {
      navigate('/wrong-book');
    }
  };

  const handleStartNodePractice = async () => {
    if (!courseId) return;
    setStartingPractice(true);
    try {
      const targetChapters = heat?.chapters.length ? heat.chapters : primaryChapter ? [primaryChapter] : undefined;
      const res = await api.createSession({
        courseId,
        title: `导图联动 · ${node.title}`,
        mode: 'chapter_practice',
        feedbackMode: 'instant',
        chapters: targetChapters,
        limit: 15,
        strategy: 'unpracticed_first',
      });
      await refreshCourses();
      navigate(`/exam/${res.session.id}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setStartingPractice(false);
    }
  };

  return (
    <aside className="surface-card flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div
        className="flex items-start justify-between gap-2 border-b px-4 py-3.5"
        style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--bg-subtle)' }}
      >
        <div className="min-w-0 flex-1">
          <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {meta.pathTitles.slice(0, -1).join(' / ') || '根节点'}
          </div>
          <h2 className="m-0 mt-0.5 text-base font-bold leading-snug break-words" style={{ color: 'var(--text-primary)' }}>
            {node.title}
          </h2>
          {node.subtitle && (
            <p className="m-0 mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
              {node.subtitle}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="btn-ghost p-1"
          aria-label="关闭节点详情抽屉"
          title="关闭详情"
        >
          <X size={16} />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Mastery Status Toggle */}
        {meta.depth > 0 && (
          <div>
            <div className="mb-1.5 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              掌握状态（本地持久化）
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {STATUS_OPTIONS.map((opt) => {
                const active = currentStatus === opt.value;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleStatusChange(opt.value)}
                    className="flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-xs font-semibold transition-all"
                    style={{
                      backgroundColor: active ? opt.activeBg : 'var(--bg-surface)',
                      borderColor: active ? opt.activeColor : 'var(--border-default)',
                      color: active ? opt.activeColor : 'var(--text-secondary)',
                    }}
                  >
                    <Icon size={14} weight={active ? 'fill' : 'regular'} />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Knowledge Points & Details */}
        {((node.details && node.details.length > 0) ||
          (node.keyPoints && node.keyPoints.length > 0) ||
          (node.diagrams && node.diagrams.length > 0)) && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                核心考点与详细说明
              </span>
              {recallMaskMode && meta.depth >= 2 && (
                <button
                  type="button"
                  onClick={() => onToggleReveal(node.id)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold"
                  style={{ color: 'var(--accent)' }}
                >
                  {isMasked ? <Eye size={13} /> : <EyeSlash size={13} />}
                  {isMasked ? '翻开要点' : '重新遮罩'}
                </button>
              )}
            </div>

            {isMasked ? (
              <button
                type="button"
                onClick={() => onToggleReveal(node.id)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed p-4 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--accent)',
                }}
              >
                <EyeSlash size={16} />
                主动回忆遮罩中 · 先在脑中复述，再点击翻开核对
              </button>
            ) : (
              <div className="space-y-2">
                {node.details && node.details.length > 0 && (
                  <ul
                    className="m-0 space-y-1.5 rounded-lg border p-3 pl-6 text-xs leading-relaxed"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {node.details.map((d, idx) => (
                      <li key={idx} className="break-words">
                        {d}
                      </li>
                    ))}
                  </ul>
                )}

                {node.keyPoints && node.keyPoints.length > 0 && (
                  <div
                    className="space-y-1.5 rounded-lg border p-3"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'var(--accent-border)',
                    }}
                  >
                    <div className="text-[11px] font-bold" style={{ color: 'var(--accent)' }}>
                      高频考点 / 速记口诀
                    </div>
                    {node.keyPoints.map((kp, idx) => (
                      <div key={idx} className="text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                        ★ {kp}
                      </div>
                    ))}
                  </div>
                )}

                {node.diagrams && node.diagrams.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                      配套例题图 / 模型图示（点击放大）
                    </div>
                    <MindMapDiagramBlock diagrams={node.diagrams} />
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Video timestamp link */}
        {videoJumpUrl && (
          <a
            href={videoJumpUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition-colors hover:border-[var(--accent)]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
              color: 'var(--accent)',
              textDecoration: 'none',
            }}
          >
            <span className="flex items-center gap-2">
              <VideoCamera size={16} weight="duotone" />
              {node.videoTimestamp !== undefined
                ? `观看 B 站配套精讲（跳转 ${formatSecondsToTimestamp(node.videoTimestamp)}）`
                : '打开配套 B 站精讲视频'}
            </span>
            <ArrowSquareOut size={14} />
          </a>
        )}

        {/* Question Bank Linkage */}
        {meta.depth > 0 && (
          <div
            className="space-y-3 rounded-lg border p-3.5"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-default)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                题库与错题联动
              </span>
              {heat && (
                <Badge variant={heat.wrongActive > 0 ? 'danger' : heat.accuracy >= 80 && heat.practiced > 0 ? 'success' : 'neutral'}>
                  {heat.practiced > 0 ? `得分率 ${heat.accuracy}%` : `共 ${heat.total} 题`}
                </Badge>
              )}
            </div>

            {heat && (
              <div className="space-y-1.5">
                <div className="flex flex-wrap gap-1">
                  {heat.chapters.map((ch) => (
                    <span
                      key={ch}
                      className="rounded border px-1.5 py-0.5 text-[10.5px]"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {ch}
                    </span>
                  ))}
                </div>
                <div className="flex items-center justify-between text-[11.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  <span>已练 {heat.practiced} / {heat.total} 题（覆盖 {heat.coveragePct}%）</span>
                  <span style={{ color: heat.wrongActive > 0 ? 'var(--danger)' : undefined }}>
                    {heat.wrongActive} 道待攻克错题
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--border-subtle)' }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${heat.coveragePct}%`,
                      backgroundColor:
                        heat.practiced > 0 && heat.accuracy < 60
                          ? 'var(--danger)'
                          : heat.practiced > 0 && heat.accuracy >= 80
                            ? 'var(--success)'
                            : 'var(--accent)',
                    }}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleJumpReadBank}
                className="btn-secondary justify-center py-1.5 text-xs"
              >
                <BookOpenText size={14} />
                讲义读题{relatedTotal > 0 ? ` (${relatedTotal})` : ''}
              </button>
              <button
                type="button"
                disabled={startingPractice || (!heat && relatedTotal === 0)}
                onClick={handleStartNodePractice}
                className="btn-primary justify-center py-1.5 text-xs"
              >
                <Play size={13} weight="fill" />
                {startingPractice ? '组卷中...' : '即时刷题'}
              </button>
              <button
                type="button"
                onClick={handleJumpWrongQuestions}
                className="btn-ghost sm:col-span-2 justify-center border py-1.5 text-xs"
                style={{ borderColor: 'var(--border-default)' }}
              >
                <BookBookmark size={14} style={{ color: 'var(--warning)' }} />
                {heat && heat.wrongActive > 0
                  ? `攻克关联章节 ${heat.wrongActive} 道错题`
                  : '前往错题本复习'}
              </button>
            </div>

            {/* Matched Question Previews */}
            {loadingQuestions ? (
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                正在检索匹配题目...
              </div>
            ) : relatedQuestions.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  关联真题预览（前 {relatedQuestions.length} / {relatedTotal} 题）
                </div>
                {relatedQuestions.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() =>
                      navigate(
                        `/banks?chapter=${encodeURIComponent(q.chapter)}&q=${encodeURIComponent(q.externalNo || q.id)}`,
                      )
                    }
                    className="block w-full rounded border p-2 text-left transition-colors hover:border-[var(--accent)]"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <QuestionTypeBadge type={q.type} />
                      {q.externalNo && (
                        <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {q.externalNo}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 line-clamp-2 text-[11.5px] leading-snug" style={{ color: 'var(--text-primary)' }}>
                      {q.stem}
                    </div>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        )}

        {/* Personal Notes */}
        {meta.depth > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="mindmap-node-note" className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                个人速记批注
              </label>
              <button
                type="button"
                disabled={savingNote || noteDraft === (nodeState?.note || '')}
                onClick={handleSaveNote}
                className="btn-ghost px-2 py-0.5 text-xs font-semibold"
                style={{ color: 'var(--accent)' }}
              >
                <FloppyDisk size={13} />
                {savingNote ? '保存中...' : '保存批注'}
              </button>
            </div>
            <textarea
              id="mindmap-node-note"
              rows={3}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="写下你的助记口诀、易混对比或老师划的重点..."
              className="input-field w-full resize-y text-xs leading-relaxed"
            />
          </div>
        )}
      </div>
    </aside>
  );
};
