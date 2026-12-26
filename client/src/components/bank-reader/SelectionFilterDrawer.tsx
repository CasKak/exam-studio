import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowLeft,
  BookOpenText,
  CaretDown,
  CaretUp,
  FunnelSimple,
  Image as ImageIcon,
  ListBullets,
  ListNumbers,
  MagnifyingGlass,
  Table,
  Tag,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  type Difficulty,
  type QuestionBank,
  type QuestionFacets,
  type QuestionSortBy,
  type QuestionType,
} from '@shared/types';
import { isTopOverlay, popOverlay, pushOverlay } from '../overlayStack';
import {
  ORDERED_QUESTION_TYPES,
  type DirectoryGroupRow,
  type ReaderMode,
} from './readerUtils';

interface SelectionFilterDrawerProps {
  open: boolean;
  onClose: () => void;
  onReturnToSelection: () => void;
  banks: QuestionBank[];
  facets: QuestionFacets | null;
  totalQuestions: number;
  mode: ReaderMode;
  sortBy: QuestionSortBy;
  filterBankId: string;
  filterChapter: string;
  filterType: QuestionType | '';
  filterDiff: Difficulty | '';
  filterTag: string;
  wrongOnly: boolean;
  hasImages: boolean;
  searchInput: string;
  hasActiveFilters: boolean;
  directoryRows: DirectoryGroupRow[];
  onSelectBank: (bankId: string) => void;
  onSelectChapter: (chapter: string) => void;
  onSelectType: (type: QuestionType | '') => void;
  onSelectDiff: (diff: Difficulty | '') => void;
  onSelectTag: (tag: string) => void;
  onToggleWrongOnly: () => void;
  onToggleHasImages: () => void;
  onSearchChange: (val: string) => void;
  onSortChange: (sort: QuestionSortBy) => void;
  onModeChange: (mode: ReaderMode) => void;
  onResetFilters: () => void;
  onJumpToQuestion: (questionId: string, preferredMode?: Exclude<ReaderMode, 'table'>) => void;
}

export const SelectionFilterDrawer: React.FC<SelectionFilterDrawerProps> = ({
  open,
  onClose,
  onReturnToSelection,
  banks,
  facets,
  totalQuestions,
  mode,
  sortBy,
  filterBankId,
  filterChapter,
  filterType,
  filterDiff,
  filterTag,
  wrongOnly,
  hasImages,
  searchInput,
  hasActiveFilters,
  directoryRows,
  onSelectBank,
  onSelectChapter,
  onSelectType,
  onSelectDiff,
  onSelectTag,
  onToggleWrongOnly,
  onToggleHasImages,
  onSearchChange,
  onSortChange,
  onModeChange,
  onResetFilters,
  onJumpToQuestion,
}) => {
  const overlayIdRef = useRef<symbol>(Symbol('selection-filter-drawer'));
  const [tocExpanded, setTocExpanded] = useState(false);

  useEffect(() => {
    if (!open) return;
    const id = overlayIdRef.current;
    pushOverlay(id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopOverlay(id)) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      popOverlay(id);
    };
  }, [open, onClose]);

  if (!open) return null;

  const nonZeroTypes = ORDERED_QUESTION_TYPES.filter((t) => (facets?.byType[t] ?? 0) > 0);
  const topTags = (facets?.tags || []).slice(0, 14);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="快捷切换题库与筛选条件"
      className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/50"
      onClick={onClose}
    >
      <div
        className="flex h-full w-[420px] max-w-[92vw] flex-col overflow-hidden border-l shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-default)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between border-b px-4 py-3.5"
          style={{ borderColor: 'var(--border-default)' }}
        >
          <div className="flex items-center gap-2">
            <FunnelSimple size={17} weight="duotone" style={{ color: 'var(--accent)' }} />
            <div>
              <div className="text-sm font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>
                选包与筛选
              </div>
              <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                当前匹配 {totalQuestions} 题 · 改动条件后自动定位至首题
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost p-1.5"
            aria-label="关闭筛选抽屉"
          >
            <X size={17} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
          {/* Mobile Reading Mode Switcher */}
          <div className="space-y-1.5 sm:hidden">
            <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
              阅读模式
            </div>
            <div
              className="grid grid-cols-3 rounded-md border p-0.5"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-default)' }}
            >
              {[
                { id: 'study' as const, label: '精读解析', icon: BookOpenText },
                { id: 'self_test' as const, label: '纯题自测', icon: ListBullets },
                { id: 'table' as const, label: '紧凑列表', icon: Table },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onModeChange(item.id)}
                  className="inline-flex items-center justify-center gap-1 rounded px-2 py-1.5 text-xs font-semibold transition-colors"
                  style={
                    mode === item.id
                      ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent)', boxShadow: 'var(--shadow-xs)' }
                      : { color: 'var(--text-muted)' }
                  }
                >
                  <item.icon size={13} weight={mode === item.id ? 'bold' : 'regular'} />
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* 1. Question Bank Packs */}
          <div className="space-y-2">
            <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
              题库包
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onSelectBank('')}
                className="rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors"
                style={
                  !filterBankId
                    ? {
                        backgroundColor: 'var(--accent-solid)',
                        borderColor: 'var(--accent-solid)',
                        color: '#FFFFFF',
                      }
                    : {
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-default)',
                        color: 'var(--text-secondary)',
                      }
                }
              >
                全部题库包
              </button>
              {banks.map((b) => {
                const active = filterBankId === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onSelectBank(b.id)}
                    className="rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--accent-soft)',
                            borderColor: 'var(--accent)',
                            color: 'var(--accent)',
                            fontWeight: 600,
                          }
                        : {
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-default)',
                            color: 'var(--text-secondary)',
                          }
                    }
                  >
                    {b.name}
                    {b.questionCount !== undefined && !b.name.includes(String(b.questionCount)) ? (
                      <span className="ml-1 tabular-nums opacity-80">({b.questionCount})</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Quick Question Type Chips */}
          {nonZeroTypes.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  按题型快选
                </span>
                {filterType && (
                  <button
                    type="button"
                    onClick={() => onSelectType('')}
                    className="text-[11px] font-semibold hover:underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    查看全部题型
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {nonZeroTypes.map((type) => {
                  const count = facets?.byType[type] ?? 0;
                  const selected = filterType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => onSelectType(selected ? '' : type)}
                      className="flex items-center justify-between rounded-md border px-2.5 py-2 text-xs transition-colors"
                      style={
                        selected
                          ? {
                              backgroundColor: 'var(--accent-soft)',
                              borderColor: 'var(--accent)',
                              color: 'var(--accent)',
                              fontWeight: 600,
                            }
                          : {
                              backgroundColor: 'var(--bg-subtle)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }
                      }
                    >
                      <span>{QUESTION_TYPE_LABELS[type]}</span>
                      <span className="font-mono text-[11px] tabular-nums opacity-85">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Search & Dropdown Filters */}
          <div className="space-y-2.5 border-t pt-3.5" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                关键词与多维筛选
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  <ArrowCounterClockwise size={12} weight="bold" />
                  重置筛选
                </button>
              )}
            </div>

            <div className="relative">
              <MagnifyingGlass
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                className="input-field py-1.5 pl-8 text-xs"
                placeholder="搜题干、选项、答案、解析、题号..."
                value={searchInput}
                onChange={(e) => onSearchChange(e.target.value)}
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 hover:bg-[var(--bg-subtle)]"
                  aria-label="清空搜索"
                >
                  <X size={12} style={{ color: 'var(--text-muted)' }} />
                </button>
              )}
            </div>

            <div className="space-y-2">
              <select
                aria-label="抽屉内按章节筛选"
                className="input-field py-1.5 text-xs"
                value={filterChapter}
                onChange={(e) => onSelectChapter(e.target.value)}
              >
                <option value="">全部章节（{facets?.chapters.length ?? 0}）</option>
                {(facets?.chapters || []).map((c) => (
                  <option key={c.chapter} value={c.chapter}>
                    {c.chapter} ({c.count})
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="抽屉内按难度筛选"
                  className="input-field py-1.5 text-xs"
                  value={filterDiff}
                  onChange={(e) => onSelectDiff(e.target.value as Difficulty | '')}
                >
                  <option value="">全部难度</option>
                  {(Object.keys(DIFFICULTY_LABELS) as Difficulty[]).map((d) => (
                    <option key={d} value={d}>
                      {DIFFICULTY_LABELS[d]}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="抽屉内排序方式"
                  className="input-field py-1.5 text-xs"
                  value={sortBy}
                  onChange={(e) => onSortChange(e.target.value as QuestionSortBy)}
                >
                  <option value="type_no">按题型 + 题号</option>
                  <option value="chapter_no">按章节 + 题号</option>
                  <option value="external_no">按原题号顺序</option>
                  <option value="created_desc">按最新录入</option>
                </select>
              </div>
            </div>

            {/* Quick toggles */}
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={onToggleWrongOnly}
                className="inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium transition-colors"
                style={
                  wrongOnly
                    ? {
                        backgroundColor: 'var(--warning-soft)',
                        borderColor: 'var(--warning)',
                        color: 'var(--warning)',
                      }
                    : {
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }
                }
              >
                <WarningCircle size={13} weight={wrongOnly ? 'fill' : 'regular'} />
                仅看错题{facets && facets.wrongCount > 0 ? ` (${facets.wrongCount})` : ''}
              </button>

              {(facets?.withImagesCount ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={onToggleHasImages}
                  className="inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium transition-colors"
                  style={
                    hasImages
                      ? {
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'var(--accent)',
                          color: 'var(--accent)',
                        }
                      : {
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }
                  }
                >
                  <ImageIcon size={13} weight={hasImages ? 'fill' : 'regular'} />
                  含参考图 ({facets?.withImagesCount})
                </button>
              )}
            </div>
          </div>

          {/* 4. Top Knowledge Tags */}
          {topTags.length > 0 && (
            <div className="space-y-2 border-t pt-3.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                <Tag size={13} weight="duotone" style={{ color: 'var(--accent)' }} />
                考点 / 来源标签
              </div>
              <div className="flex flex-wrap gap-1.5">
                {topTags.map((t) => {
                  const selected = filterTag === t.tag;
                  return (
                    <button
                      key={t.tag}
                      type="button"
                      onClick={() => onSelectTag(selected ? '' : t.tag)}
                      className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs transition-colors"
                      style={
                        selected
                          ? {
                              backgroundColor: 'var(--accent-solid)',
                              borderColor: 'var(--accent-solid)',
                              color: '#FFFFFF',
                            }
                          : {
                              backgroundColor: 'var(--bg-subtle)',
                              borderColor: 'var(--border-subtle)',
                              color: t.tag === '历史错题' ? 'var(--editorial-gold)' : 'var(--text-secondary)',
                            }
                      }
                    >
                      <span>{t.tag}</span>
                      <span className="tabular-nums opacity-75">{t.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. Collapsible Directory Quick Jump */}
          {directoryRows.length > 0 && (
            <div className="overflow-hidden rounded-md border" style={{ borderColor: 'var(--border-default)' }}>
              <button
                type="button"
                onClick={() => setTocExpanded((v) => !v)}
                aria-expanded={tocExpanded}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold transition-colors hover:bg-[var(--bg-subtle)]"
                style={{ color: 'var(--text-primary)' }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <ListNumbers size={14} weight="bold" style={{ color: 'var(--accent)' }} />
                  目录直达（{directoryRows.length} 个题组）
                </span>
                {tocExpanded ? <CaretUp size={13} /> : <CaretDown size={13} />}
              </button>
              {tocExpanded && (
                <div
                  className="max-h-56 divide-y overflow-y-auto border-t text-xs"
                  style={{ borderColor: 'var(--border-default)' }}
                >
                  {directoryRows.map((row) => (
                    <div
                      key={row.key}
                      className="flex items-center justify-between gap-2 px-3 py-2"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                          {row.groupLabel}
                        </div>
                        <div className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {row.rangeLabel} · {row.count} 题
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToQuestion(row.firstQuestionId, 'self_test');
                            onClose();
                          }}
                          className="text-[11.5px] font-semibold hover:underline"
                          style={{ color: 'var(--accent)' }}
                        >
                          自测
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToQuestion(row.firstQuestionId, 'study');
                            onClose();
                          }}
                          className="text-[11.5px] font-semibold hover:underline"
                          style={{ color: 'var(--accent)' }}
                        >
                          解析
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex shrink-0 items-center justify-between gap-2 border-t px-4 py-3"
          style={{
            borderColor: 'var(--border-default)',
            backgroundColor: 'var(--bg-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => {
              onClose();
              onReturnToSelection();
            }}
            className="btn-secondary py-1.5 text-xs"
          >
            <ArrowLeft size={13} weight="bold" />
            返回完整选择页
          </button>
          <button
            type="button"
            onClick={onClose}
            className="btn-primary py-1.5 text-xs"
          >
            完成并继续阅读
          </button>
        </div>
      </div>
    </div>
  );
};
