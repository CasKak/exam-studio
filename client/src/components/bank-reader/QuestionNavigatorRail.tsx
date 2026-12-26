import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowBendDownLeft,
  ArrowLeft,
  ArrowUp,
  BookOpenText,
  Compass,
  Eye,
  EyeSlash,
  FunnelSimple,
  ListBullets,
  Play,
  Table,
  X,
} from '@phosphor-icons/react';
import type { Question } from '@shared/types';
import { isTopOverlay, popOverlay, pushOverlay } from '../overlayStack';
import {
  getShortNavLabel,
  isQuestionWrongMarked,
  type ReaderMode,
  type ReadingSection,
} from './readerUtils';

interface QuestionNavigatorRailProps {
  sections: ReadingSection[];
  questions: Question[];
  activeQuestionId: string;
  activeDisplayNo: string;
  activeIndex: number;
  totalQuestions: number;
  mode: ReaderMode;
  allRevealed: boolean;
  hasActiveFilters: boolean;
  activeFilterCount: number;
  hasBankFilter: boolean;
  creatingPractice: boolean;
  isInReadingZone: boolean;
  drawerOpen: boolean;
  onDrawerOpenChange: (open: boolean) => void;
  onJumpByQuery: (query: string) => { found: boolean; message?: string };
  onJumpToId: (questionId: string) => void;
  onClearFiltersAndJump: (query: string) => void;
  onReturnToSelection: () => void;
  onOpenFilterDrawer: () => void;
  onModeChange: (nextMode: ReaderMode) => void;
  onToggleRevealAll: () => void;
  onStartFilteredPractice: () => void;
}

export const QuestionNavigatorRail: React.FC<QuestionNavigatorRailProps> = ({
  sections,
  questions,
  activeQuestionId,
  activeDisplayNo,
  activeIndex,
  totalQuestions,
  mode,
  allRevealed,
  hasActiveFilters,
  activeFilterCount,
  hasBankFilter,
  creatingPractice,
  isInReadingZone,
  drawerOpen,
  onDrawerOpenChange,
  onJumpByQuery,
  onJumpToId,
  onClearFiltersAndJump,
  onReturnToSelection,
  onOpenFilterDrawer,
  onModeChange,
  onToggleRevealAll,
  onStartFilteredPractice,
}) => {
  const [jumpInput, setJumpInput] = useState('');
  const [jumpFeedback, setJumpFeedback] = useState<{ text: string; query: string } | null>(null);
  const overlayIdRef = useRef<symbol>(Symbol('nav-drawer'));
  const badgeCount = activeFilterCount + (hasBankFilter ? 1 : 0);

  useEffect(() => {
    if (!drawerOpen) return;
    const id = overlayIdRef.current;
    pushOverlay(id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopOverlay(id)) {
        e.preventDefault();
        e.stopPropagation();
        onDrawerOpenChange(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      popOverlay(id);
    };
  }, [drawerOpen, onDrawerOpenChange]);

  const handleSubmitJump = (e: React.FormEvent) => {
    e.preventDefault();
    const q = jumpInput.trim();
    if (!q) return;
    const res = onJumpByQuery(q);
    if (res.found) {
      setJumpFeedback(null);
      onDrawerOpenChange(false);
    } else {
      setJumpFeedback({ text: res.message || `未找到题号「${q}」`, query: q });
    }
  };

  const renderPanelBody = (inDrawer: boolean) => (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Header */}
      <div
        className="flex shrink-0 items-center justify-between border-b px-3.5 py-2.5"
        style={{ borderColor: 'var(--border-default)' }}
      >
        <div className="flex items-center gap-1.5">
          <Compass size={16} weight="duotone" style={{ color: 'var(--accent)' }} />
          <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            题号导航
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {activeIndex > 0 ? `${activeDisplayNo ? `${activeDisplayNo} · ` : ''}${activeIndex}/${totalQuestions}` : `共 ${questions.length} 题`}
          </span>
          {inDrawer && (
            <button
              type="button"
              onClick={() => onDrawerOpenChange(false)}
              className="btn-ghost p-1"
              aria-label="关闭题号导航"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Quick Reading Controls (vertical sidebar, zero overlap with reading area) */}
      <div
        className="shrink-0 space-y-2 border-b p-2.5"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: isInReadingZone ? 'var(--bg-subtle)' : undefined,
        }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onReturnToSelection();
              if (inDrawer) onDrawerOpenChange(false);
            }}
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-xs font-semibold transition-colors hover:brightness-95"
            style={
              isInReadingZone
                ? {
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent-border)',
                    color: 'var(--accent)',
                  }
                : {
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-secondary)',
                  }
            }
            title="回到顶部完整选择页（记住当前题号，可一键续读）"
          >
            <ArrowLeft size={13} weight="bold" />
            返回选择页
          </button>

          <button
            type="button"
            onClick={() => {
              if (inDrawer) onDrawerOpenChange(false);
              onOpenFilterDrawer();
            }}
            className="relative inline-flex shrink-0 items-center justify-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--bg-surface)]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: badgeCount > 0 ? 'var(--accent-border)' : 'var(--border-default)',
              color: badgeCount > 0 ? 'var(--accent)' : 'var(--text-secondary)',
            }}
            title="原地切换题库包与筛选条件"
          >
            <FunnelSimple size={13} weight={badgeCount > 0 ? 'fill' : 'regular'} />
            <span>筛选</span>
            {badgeCount > 0 && (
              <span
                className="inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums text-white"
                style={{ backgroundColor: 'var(--accent-solid)' }}
              >
                {badgeCount}
              </span>
            )}
          </button>
        </div>

        {/* Compact Reading Mode Switcher */}
        <div
          className="grid grid-cols-3 rounded-md border p-0.5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
          role="tablist"
          aria-label="侧栏快捷切换阅读视图"
        >
          {[
            { id: 'study' as const, label: '精读', icon: BookOpenText },
            { id: 'self_test' as const, label: '自测', icon: ListBullets },
            { id: 'table' as const, label: '列表', icon: Table },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={mode === item.id}
              onClick={() => {
                onModeChange(item.id);
                if (inDrawer) onDrawerOpenChange(false);
              }}
              className="inline-flex items-center justify-center gap-1 rounded py-1 text-[11px] font-semibold transition-colors"
              style={
                mode === item.id
                  ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              <item.icon size={12} weight={mode === item.id ? 'bold' : 'regular'} />
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Direct Question Jump Form */}
      <div className="shrink-0 border-b p-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <form onSubmit={handleSubmitJump} className="flex items-center gap-1.5">
          <input
            type="text"
            value={jumpInput}
            onChange={(e) => {
              setJumpInput(e.target.value);
              if (jumpFeedback) setJumpFeedback(null);
            }}
            placeholder="输入题号如 56 / Q056 / A12"
            aria-label="输入题号快速跳转"
            className="input-field py-1.5 text-xs"
          />
          <button
            type="submit"
            className="btn-primary shrink-0 px-2.5 py-1.5 text-xs"
            title="跳转至指定题号"
          >
            <ArrowBendDownLeft size={14} weight="bold" />
            跳题
          </button>
        </form>
        {jumpFeedback && (
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px]" style={{ color: 'var(--editorial-gold)' }}>
            <span>{jumpFeedback.text}</span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  const target = jumpFeedback.query;
                  setJumpFeedback(null);
                  onDrawerOpenChange(false);
                  onClearFiltersAndJump(target);
                }}
                className="font-semibold underline"
                style={{ color: 'var(--accent)' }}
              >
                清空筛选并跳转
              </button>
            )}
          </div>
        )}
      </div>

      {/* Grouped Question Number Grid */}
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 space-y-3.5"
        tabIndex={0}
        aria-label="题号列表滚动区域"
      >
        {sections.length === 0 ? (
          <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            暂无符合条件的题目
          </div>
        ) : (
          sections.map((sec) => (
            <div key={sec.id} className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                <span className="truncate">{sec.shortTitle}</span>
                <span className="shrink-0 tabular-nums">{sec.items.length}</span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {sec.items.map(({ question: q, globalIndex }) => {
                  const isActive = activeQuestionId === q.id;
                  const isWrong = isQuestionWrongMarked(q);
                  const hasImg = q.explanationImages.length > 0;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        onJumpToId(q.id);
                        if (inDrawer) onDrawerOpenChange(false);
                      }}
                      className="relative flex h-7 items-center justify-center rounded border px-0.5 font-mono text-[11px] font-medium tabular-nums transition-colors"
                      style={
                        isActive
                          ? {
                              backgroundColor: 'var(--accent-solid)',
                              borderColor: 'var(--accent-solid)',
                              color: '#FFFFFF',
                              fontWeight: 700,
                            }
                          : {
                              backgroundColor: 'var(--bg-subtle)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }
                      }
                      title={`${getShortNavLabel(q, globalIndex)} · ${q.stem.slice(0, 32)}`}
                    >
                      {getShortNavLabel(q, globalIndex)}
                      {isWrong && (
                        <span
                          className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: isActive ? '#FDE68A' : 'var(--editorial-gold)' }}
                          aria-hidden="true"
                        />
                      )}
                      {hasImg && (
                        <span
                          className="absolute bottom-0.5 right-0.5 h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: isActive ? '#FFFFFF' : 'var(--accent)' }}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Footer Legend & Quick Actions */}
      <div
        className="shrink-0 space-y-2 border-t p-3 text-[11px]"
        style={{
          borderColor: 'var(--border-default)',
          backgroundColor: 'var(--bg-subtle)',
        }}
      >
        <div className="flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--editorial-gold)' }} />
            错题订正
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
            含参考图
          </span>
          <button
            type="button"
            onClick={() => {
              onReturnToSelection();
              if (inDrawer) onDrawerOpenChange(false);
            }}
            className="inline-flex items-center gap-0.5 font-semibold hover:underline"
            style={{ color: 'var(--accent)' }}
            title="回到顶部完整选择页（记住当前题号）"
          >
            <ArrowUp size={12} weight="bold" />
            回选择页
          </button>
        </div>

        {mode !== 'table' && (
          <button
            type="button"
            onClick={onToggleRevealAll}
            className="btn-secondary w-full py-1.5 text-xs"
          >
            {allRevealed ? <EyeSlash size={14} /> : <Eye size={14} />}
            {allRevealed ? '全部隐藏答案' : '全部展开解析'}
          </button>
        )}

        {questions.length > 0 && (
          <button
            type="button"
            disabled={creatingPractice}
            onClick={() => {
              onStartFilteredPractice();
              if (inDrawer) onDrawerOpenChange(false);
            }}
            className="btn-primary w-full py-1.5 text-xs"
          >
            <Play size={13} weight="fill" />
            {creatingPractice ? '组卷中...' : `用当前 ${Math.min(questions.length, 50)} 题开刷`}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Right Rail */}
      <aside className="no-print hidden xl:block xl:w-64 2xl:w-72 shrink-0">
        <div
          className="surface-card sticky top-20 flex max-h-[calc(100vh-6.25rem)] flex-col overflow-hidden"
          aria-label="题号快速导航"
        >
          {renderPanelBody(false)}
        </div>
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="题号导航与跳题"
          className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/50 xl:hidden"
          onClick={() => onDrawerOpenChange(false)}
        >
          <div
            className="flex h-full w-80 max-w-[88vw] flex-col overflow-hidden border-l shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {renderPanelBody(true)}
          </div>
        </div>
      )}
    </>
  );
};
