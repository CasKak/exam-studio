import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpenText,
  Compass,
  FunnelSimple,
  ListBullets,
  Table,
} from '@phosphor-icons/react';
import { isTopOverlay, popOverlay, pushOverlay } from '../overlayStack';
import type { ReaderMode } from './readerUtils';

interface ReadingFloatingDockProps {
  isInReadingZone: boolean;
  mode: ReaderMode;
  activeDisplayNo: string;
  activeIndex: number;
  totalQuestions: number;
  page: number;
  totalPages: number;
  activeFilterCount: number;
  hasBankFilter: boolean;
  onReturnToSelection: () => void;
  onOpenFilterDrawer: () => void;
  onOpenNavDrawer: () => void;
  onModeChange: (nextMode: ReaderMode) => void;
}

const MODE_OPTIONS: Array<{
  id: ReaderMode;
  label: string;
  shortLabel: string;
  icon: typeof BookOpenText;
}> = [
  { id: 'study', label: '精读解析', shortLabel: '精读', icon: BookOpenText },
  { id: 'self_test', label: '纯题自测', shortLabel: '自测', icon: ListBullets },
  { id: 'table', label: '紧凑列表', shortLabel: '列表', icon: Table },
];

export const ReadingFloatingDock: React.FC<ReadingFloatingDockProps> = ({
  isInReadingZone,
  mode,
  activeDisplayNo,
  activeIndex,
  totalQuestions,
  page,
  totalPages,
  activeFilterCount,
  hasBankFilter,
  onReturnToSelection,
  onOpenFilterDrawer,
  onOpenNavDrawer,
  onModeChange,
}) => {
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const overlayIdRef = useRef<symbol>(Symbol('floating-mode-popover'));

  useEffect(() => {
    if (!isInReadingZone) setModeMenuOpen(false);
  }, [isInReadingZone]);

  useEffect(() => {
    if (!modeMenuOpen) return;
    const id = overlayIdRef.current;
    pushOverlay(id);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopOverlay(id)) {
        e.preventDefault();
        e.stopPropagation();
        setModeMenuOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setModeMenuOpen(false);
      }
    };

    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPointerDown);
      popOverlay(id);
    };
  }, [modeMenuOpen]);

  // In reading modes on xl+, QuestionNavigatorRail hosts these actions on the right sidebar.
  // In table mode (no rail) or < xl screens, show this slim vertical icon dock in the right margin.
  const visibilityClass = mode === 'table' ? 'flex' : 'flex xl:hidden';

  const showReadingActions = isInReadingZone;
  const showNavTrigger = mode !== 'table';
  if (!showReadingActions && !showNavTrigger) return null;

  const badgeCount = activeFilterCount + (hasBankFilter ? 1 : 0);
  const CurrentModeIcon =
    MODE_OPTIONS.find((m) => m.id === mode)?.icon ?? BookOpenText;

  return (
    <div
      ref={dockRef}
      role="region"
      aria-label="阅读快捷图标栏"
      className={`no-print floating-dock-enter fixed right-2 bottom-5 z-30 flex-col items-center gap-1.5 ${visibilityClass}`}
    >
      {/* Vertical Icon Pill Container */}
      <div
        className="flex flex-col items-center gap-1 rounded-xl border p-1 shadow-lg backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 94%, transparent)',
          borderColor: 'var(--border-default)',
        }}
      >
        {showReadingActions && (
          <>
            {/* 1. Return to Selection Page */}
            <button
              type="button"
              onClick={onReturnToSelection}
              className="group relative flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:brightness-95"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
              aria-label="返回选择页"
              title="返回选择页（自动记住当前题号）"
            >
              <ArrowUp size={16} weight="bold" />
              {!modeMenuOpen && (
                <span
                  className="pointer-events-none absolute right-full mr-2.5 hidden whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold opacity-0 shadow-md transition-opacity group-hover:opacity-100 sm:block"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                >
                  返回选择页
                </span>
              )}
            </button>

            {/* 2. Selection & Filter Drawer */}
            <button
              type="button"
              onClick={() => {
                setModeMenuOpen(false);
                onOpenFilterDrawer();
              }}
              className="group relative flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-subtle)]"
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
              {!modeMenuOpen && (
                <span
                  className="pointer-events-none absolute right-full mr-2.5 hidden whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold opacity-0 shadow-md transition-opacity group-hover:opacity-100 sm:block"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                >
                  选包与筛选{badgeCount > 0 ? ` (${badgeCount})` : ''}
                </span>
              )}
            </button>

            {/* 3. Reading Mode Popout Toggle */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setModeMenuOpen((v) => !v)}
                aria-expanded={modeMenuOpen}
                aria-label="切换阅读视图"
                title="切换阅读视图"
                className="group relative flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-subtle)]"
                style={
                  modeMenuOpen
                    ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <CurrentModeIcon size={16} weight={modeMenuOpen ? 'bold' : 'regular'} />
                {!modeMenuOpen && (
                  <span
                    className="pointer-events-none absolute right-full mr-2.5 hidden whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold opacity-0 shadow-md transition-opacity group-hover:opacity-100 sm:block"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-default)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    切换视图（{MODE_OPTIONS.find((m) => m.id === mode)?.shortLabel}）
                  </span>
                )}
              </button>

              {modeMenuOpen && (
                <div
                  role="menu"
                  aria-label="选择阅读模式"
                  className="absolute right-full bottom-0 z-10 mr-2.5 w-36 rounded-lg border p-1.5 shadow-xl"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-default)',
                  }}
                >
                  <div
                    className="mb-1 border-b px-2 py-1 font-mono text-[11px] font-semibold tabular-nums"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                  >
                    {mode === 'table'
                      ? `第 ${page}/${totalPages} 页`
                      : activeDisplayNo
                        ? `${activeDisplayNo} · ${activeIndex}/${totalQuestions}`
                        : `共 ${totalQuestions} 题`}
                  </div>
                  <div className="space-y-0.5">
                    {MODE_OPTIONS.map((opt) => {
                      const active = mode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => {
                            onModeChange(opt.id);
                            setModeMenuOpen(false);
                          }}
                          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs font-medium transition-colors"
                          style={
                            active
                              ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 }
                              : { color: 'var(--text-secondary)' }
                          }
                        >
                          <opt.icon size={14} weight={active ? 'bold' : 'regular'} />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* 4. Divider + Navigator Drawer Trigger */}
        {showReadingActions && showNavTrigger && (
          <div className="my-0.5 h-px w-5" style={{ backgroundColor: 'var(--border-subtle)' }} />
        )}

        {showNavTrigger && (
          <button
            type="button"
            onClick={() => {
              setModeMenuOpen(false);
              onOpenNavDrawer();
            }}
            className="group relative flex h-8 w-8 items-center justify-center rounded-lg transition-colors"
            style={{
              backgroundColor: 'var(--accent-solid)',
              color: '#FFFFFF',
            }}
            aria-label="打开题号导航与跳题"
            title="目录 / 跳题"
          >
            <Compass size={17} weight="bold" />
            {!modeMenuOpen && (
              <span
                className="pointer-events-none absolute right-full mr-2.5 hidden whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold opacity-0 shadow-md transition-opacity group-hover:opacity-100 sm:block"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              >
                目录 / 跳题
              </span>
            )}
          </button>
        )}
      </div>
    </div>
  );
};
