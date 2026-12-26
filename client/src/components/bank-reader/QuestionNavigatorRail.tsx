import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowBendDownLeft,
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

const MODE_ICON_ITEMS: Array<{
  id: ReaderMode;
  label: string;
  icon: typeof BookOpenText;
}> = [
  { id: 'study', label: '精读解析', icon: BookOpenText },
  { id: 'self_test', label: '纯题自测', icon: ListBullets },
  { id: 'table', label: '紧凑列表', icon: Table },
];

const SECTION_CHIP_SHORT_LABELS: Record<string, string> = {
  单选题: '单选',
  多选题: '多选',
  填空题: '填空',
  判断题: '判断',
  名词解释: '名解',
  简答题: '简答',
  综合应用题: '综合',
};

function getCompactSectionLabel(shortTitle: string): string {
  if (SECTION_CHIP_SHORT_LABELS[shortTitle]) return SECTION_CHIP_SHORT_LABELS[shortTitle];
  const chMatch = shortTitle.match(/^第\s*(\d+)\s*章/);
  if (chMatch) return `第${chMatch[1]}章`;
  return shortTitle.length > 5 ? `${shortTitle.slice(0, 5)}…` : shortTitle;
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
  const desktopGridRef = useRef<HTMLDivElement | null>(null);
  const drawerGridRef = useRef<HTMLDivElement | null>(null);
  const badgeCount = activeFilterCount + (hasBankFilter ? 1 : 0);

  const activeSectionId = sections.find((sec) =>
    sec.items.some((it) => it.question.id === activeQuestionId),
  )?.id;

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

  // Auto-scroll active question number into view when opening the mobile/tablet drawer
  useEffect(() => {
    if (!drawerOpen || !activeQuestionId) return;
    window.requestAnimationFrame(() => {
      const container = drawerGridRef.current;
      const activeBtn = container?.querySelector<HTMLElement>('[data-nav-active="true"]');
      activeBtn?.scrollIntoView({ block: 'nearest' });
    });
  }, [drawerOpen, activeQuestionId]);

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

  const renderRightTooltip = (text: string) => (
    <span
      className="pointer-events-none absolute left-full top-1/2 z-20 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-default)',
        color: 'var(--text-primary)',
      }}
    >
      {text}
    </span>
  );

  const isRevealToggled = mode === 'study' ? !allRevealed : allRevealed;

  const renderDesktopVerticalDock = () => (
    <div
      role="region"
      aria-label="阅读快捷图标栏"
      className="flex shrink-0 flex-col items-center gap-0.5 self-start rounded-xl border p-1 shadow-md backdrop-blur-md"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-surface) 94%, transparent)',
        borderColor: 'var(--border-default)',
      }}
    >
      {/* 1. Return to Selection Page */}
      <button
        type="button"
        onClick={onReturnToSelection}
        className="group relative flex h-8 w-8 items-center justify-center rounded-lg transition-all active:scale-95 hover:brightness-95"
        style={
          isInReadingZone
            ? {
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }
            : {
                color: 'var(--text-secondary)',
              }
        }
        aria-label="返回选择页"
        title="返回选择页（自动记住当前题号）"
      >
        <ArrowUp size={16} weight="bold" />
        {renderRightTooltip('返回选择页')}
      </button>

      {/* 2. Selection & Filter Drawer */}
      <button
        type="button"
        onClick={onOpenFilterDrawer}
        className="group relative flex h-8 w-8 items-center justify-center rounded-lg transition-all active:scale-95 hover:bg-[var(--bg-subtle)]"
        style={{ color: badgeCount > 0 ? 'var(--accent)' : 'var(--text-secondary)' }}
        aria-label="选包与筛选"
        title="选包与筛选"
      >
        <FunnelSimple size={16} weight={badgeCount > 0 ? 'fill' : 'regular'} />
        {badgeCount > 0 && (
          <span
            className="absolute right-0 top-0 flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-1 text-[9px] font-bold tabular-nums text-white"
            style={{ backgroundColor: 'var(--accent-solid)' }}
          >
            {badgeCount}
          </span>
        )}
        {renderRightTooltip(`选包与筛选${badgeCount > 0 ? ` (${badgeCount})` : ''}`)}
      </button>

      {/* 3. Toggle All Answers */}
      {mode !== 'table' && (
        <button
          type="button"
          onClick={onToggleRevealAll}
          aria-pressed={isRevealToggled}
          className="group relative flex h-8 w-8 items-center justify-center rounded-lg transition-all active:scale-95 hover:bg-[var(--bg-subtle)]"
          style={
            isRevealToggled
              ? {
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }
              : { color: 'var(--text-secondary)' }
          }
          aria-label={allRevealed ? '全部隐藏答案' : '全部展开解析'}
          title={allRevealed ? '全部隐藏答案' : '全部展开解析'}
        >
          {allRevealed ? (
            <EyeSlash size={16} weight={isRevealToggled ? 'bold' : 'regular'} />
          ) : (
            <Eye size={16} weight={isRevealToggled ? 'bold' : 'regular'} />
          )}
          {renderRightTooltip(allRevealed ? '全部隐藏答案' : '全部展开解析')}
        </button>
      )}

      {/* Divider */}
      <div className="my-1 h-px w-5" style={{ backgroundColor: 'var(--border-subtle)' }} />

      {/* 4. Vertical Reading Mode Switcher */}
      <div
        className="flex flex-col items-center gap-0.5"
        role="tablist"
        aria-orientation="vertical"
        aria-label="侧栏快捷切换阅读视图"
      >
        {MODE_ICON_ITEMS.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={item.label}
              title={item.label}
              onClick={() => onModeChange(item.id)}
              className="group relative flex h-8 w-8 items-center justify-center rounded-lg transition-all active:scale-95 hover:bg-[var(--bg-subtle)]"
              style={
                active
                  ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              <item.icon size={16} weight={active ? 'bold' : 'regular'} />
              {renderRightTooltip(item.label)}
            </button>
          );
        })}
      </div>
    </div>
  );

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
          <span
            className="rounded px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            {activeIndex > 0
              ? `${activeDisplayNo ? `${activeDisplayNo} · ` : ''}${activeIndex}/${totalQuestions}`
              : `共 ${questions.length} 题`}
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

      {/* Direct Question Jump Form */}
      <div className="shrink-0 border-b px-3 py-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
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
            className="btn-primary h-[32px] w-[32px] shrink-0 p-0"
            aria-label="跳转至指定题号"
            title="回车或点击跳题"
          >
            <ArrowBendDownLeft size={15} weight="bold" />
          </button>
        </form>
        {jumpFeedback && (
          <div
            className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px]"
            style={{ color: 'var(--editorial-gold)' }}
          >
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

      {/* Quick Section Jump Strip (lets users jump directly across all question types / chapters) */}
      {sections.length > 1 && (
        <div
          className="flex shrink-0 flex-wrap gap-1 border-b px-3 py-2"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
          aria-label="快速切换题组分组"
        >
          {sections.map((sec) => {
            const isCurrent = sec.id === activeSectionId;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  const gridEl = inDrawer ? drawerGridRef.current : desktopGridRef.current;
                  const secEl = gridEl?.querySelector<HTMLElement>(`[data-nav-section="${sec.id}"]`);
                  if (gridEl && secEl) {
                    const delta = secEl.getBoundingClientRect().top - gridEl.getBoundingClientRect().top;
                    gridEl.scrollTop += delta - 10;
                  }
                  if (sec.items[0]) {
                    onJumpToId(sec.items[0].question.id);
                    if (inDrawer) onDrawerOpenChange(false);
                  }
                }}
                className="rounded px-1.5 py-0.5 text-[10.5px] font-medium transition-colors"
                style={
                  isCurrent
                    ? {
                        backgroundColor: 'var(--accent-solid)',
                        color: '#FFFFFF',
                        fontWeight: 600,
                      }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-secondary)',
                      }
                }
                title={`跳至 ${sec.shortTitle}（${sec.items.length} 题）`}
              >
                {getCompactSectionLabel(sec.shortTitle)}
              </button>
            );
          })}
        </div>
      )}

      {/* Grouped Question Number Grid */}
      <div
        ref={inDrawer ? drawerGridRef : desktopGridRef}
        className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain p-3"
        tabIndex={0}
        aria-label="题号列表滚动区域"
      >
        {sections.length === 0 ? (
          <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            暂无符合条件的题目
          </div>
        ) : (
          sections.map((sec) => (
            <div key={sec.id} data-nav-section={sec.id} className="space-y-1.5">
              <div
                className="flex items-center justify-between text-[11px] font-semibold"
                style={{ color: 'var(--text-muted)' }}
              >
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
                      data-nav-active={isActive ? 'true' : undefined}
                      onClick={() => {
                        onJumpToId(q.id);
                        if (inDrawer) onDrawerOpenChange(false);
                      }}
                      className={`relative flex h-7 items-center justify-center rounded border px-0.5 font-mono text-[11px] font-medium tabular-nums transition-colors ${
                        isActive ? 'nav-grid-btn-active' : 'nav-grid-btn'
                      }`}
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

      {/* Clean Footer: Legend (no duplicate back button) + Actions */}
      <div
        className="shrink-0 space-y-2 border-t p-3 text-[11px]"
        style={{
          borderColor: 'var(--border-default)',
          backgroundColor: 'var(--bg-subtle)',
        }}
      >
        <div className="flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--editorial-gold)' }} />
              错题订正
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
              含参考图
            </span>
          </div>
          <span className="font-mono tabular-nums opacity-80">共 {totalQuestions} 题</span>
        </div>

        {inDrawer && mode !== 'table' && (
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
      {/* Desktop Sticky Right Rail + Bottom-Right Vertical Icon Dock */}
      <aside className="no-print hidden xl:block xl:w-64 2xl:w-72 shrink-0">
        <div className="sticky top-20 flex max-h-[calc(100vh-6.25rem)] flex-col gap-2.5">
          <div
            className="surface-card flex min-h-0 flex-1 flex-col overflow-hidden"
            aria-label="题号快速导航"
          >
            {renderPanelBody(false)}
          </div>
          {renderDesktopVerticalDock()}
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
