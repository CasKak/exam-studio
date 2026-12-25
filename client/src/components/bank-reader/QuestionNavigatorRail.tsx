import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowBendDownLeft,
  ArrowUp,
  Compass,
  Eye,
  EyeSlash,
  Play,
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
  mode: ReaderMode;
  allRevealed: boolean;
  hasActiveFilters: boolean;
  creatingPractice: boolean;
  onJumpByQuery: (query: string) => { found: boolean; message?: string };
  onJumpToId: (questionId: string) => void;
  onClearFiltersAndJump: (query: string) => void;
  onScrollToToc: () => void;
  onToggleRevealAll: () => void;
  onStartFilteredPractice: () => void;
}

export const QuestionNavigatorRail: React.FC<QuestionNavigatorRailProps> = ({
  sections,
  questions,
  activeQuestionId,
  mode,
  allRevealed,
  hasActiveFilters,
  creatingPractice,
  onJumpByQuery,
  onJumpToId,
  onClearFiltersAndJump,
  onScrollToToc,
  onToggleRevealAll,
  onStartFilteredPractice,
}) => {
  const [jumpInput, setJumpInput] = useState('');
  const [jumpFeedback, setJumpFeedback] = useState<{ text: string; query: string } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const overlayIdRef = useRef<symbol>(Symbol('nav-drawer'));

  useEffect(() => {
    if (!drawerOpen) return;
    const id = overlayIdRef.current;
    pushOverlay(id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopOverlay(id)) {
        e.preventDefault();
        e.stopPropagation();
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      popOverlay(id);
    };
  }, [drawerOpen]);

  const handleSubmitJump = (e: React.FormEvent) => {
    e.preventDefault();
    const q = jumpInput.trim();
    if (!q) return;
    const res = onJumpByQuery(q);
    if (res.found) {
      setJumpFeedback(null);
      setDrawerOpen(false);
    } else {
      setJumpFeedback({ text: res.message || `未找到题号「${q}」`, query: q });
    }
  };

  const renderPanelBody = (inDrawer: boolean) => (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Header */}
      <div
        className="flex shrink-0 items-center justify-between border-b px-3.5 py-3"
        style={{ borderColor: 'var(--border-default)' }}
      >
        <div className="flex items-center gap-1.5">
          <Compass size={16} weight="duotone" style={{ color: 'var(--accent)' }} />
          <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            题号导航与跳转
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            共 {questions.length} 题
          </span>
          {inDrawer && (
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="btn-ghost p-1"
              aria-label="关闭题号导航"
            >
              <X size={16} />
            </button>
          )}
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
                  setDrawerOpen(false);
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
                        if (inDrawer) setDrawerOpen(false);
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
              onScrollToToc();
              if (inDrawer) setDrawerOpen(false);
            }}
            className="inline-flex items-center gap-0.5 font-semibold hover:underline"
            style={{ color: 'var(--accent)' }}
          >
            <ArrowUp size={12} weight="bold" />
            回目录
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
              if (inDrawer) setDrawerOpen(false);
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

      {/* Mobile / Tablet Floating Jump Trigger */}
      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        className="no-print btn-primary fixed bottom-5 right-5 z-30 shadow-lg xl:hidden"
        aria-label="打开题号导航与跳题"
      >
        <Compass size={17} weight="bold" />
        目录 / 跳题
      </button>

      {/* Mobile / Tablet Slide-over Drawer */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="题号导航与跳题"
          className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/50 xl:hidden"
          onClick={() => setDrawerOpen(false)}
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
