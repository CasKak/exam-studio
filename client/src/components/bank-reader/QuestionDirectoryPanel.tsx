import React from 'react';
import { CaretDown, CaretUp, ListNumbers, Tag } from '@phosphor-icons/react';
import {
  QUESTION_TYPE_LABELS,
  type QuestionFacets,
  type QuestionSortBy,
  type QuestionType,
} from '@shared/types';
import {
  ORDERED_QUESTION_TYPES,
  type DirectoryGroupRow,
  type ReaderMode,
} from './readerUtils';

interface QuestionDirectoryPanelProps {
  facets: QuestionFacets | null;
  activeType: QuestionType | '';
  activeTag: string;
  onSelectType: (type: QuestionType | '') => void;
  onSelectTag: (tag: string) => void;
  directoryOpen: boolean;
  onToggleDirectory: () => void;
  directoryRows: DirectoryGroupRow[];
  sortBy: QuestionSortBy;
  onJumpToQuestion: (questionId: string, preferredMode?: Exclude<ReaderMode, 'table'>) => void;
}

export const QuestionDirectoryPanel: React.FC<QuestionDirectoryPanelProps> = ({
  facets,
  activeType,
  activeTag,
  onSelectType,
  onSelectTag,
  directoryOpen,
  onToggleDirectory,
  directoryRows,
  sortBy,
  onJumpToQuestion,
}) => {
  const nonZeroTypes = ORDERED_QUESTION_TYPES.filter(
    (t) => (facets?.byType[t] ?? 0) > 0,
  );

  // Dynamic responsive column count for the PDF Page 1 stat strip
  const colClass =
    nonZeroTypes.length <= 3
      ? 'grid-cols-3'
      : nonZeroTypes.length === 4
        ? 'grid-cols-2 sm:grid-cols-4'
        : nonZeroTypes.length === 5
          ? 'grid-cols-2 sm:grid-cols-5'
          : 'grid-cols-3 sm:grid-cols-6';

  const topTags = (facets?.tags || []).slice(0, 14);

  return (
    <section id="reader-toc" className="space-y-3 editorial-section-anchor">
      {/* PDF Page 1 Style Divided Stat Strip */}
      {nonZeroTypes.length > 0 && (
        <div
          className={`grid ${colClass} gap-px overflow-hidden rounded-md border`}
          style={{
            backgroundColor: 'var(--border-default)',
            borderColor: 'var(--border-default)',
          }}
          role="group"
          aria-label="按题型统计与快速筛选"
        >
          {nonZeroTypes.map((type) => {
            const count = facets?.byType[type] ?? 0;
            const isSelected = activeType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => onSelectType(isSelected ? '' : type)}
                className="flex flex-col items-center justify-center px-3 py-3.5 text-center transition-colors hover:bg-[var(--accent-soft)]"
                style={{
                  backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                  boxShadow: isSelected ? 'inset 0 -2px 0 var(--accent)' : undefined,
                }}
                title={isSelected ? '点击取消题型筛选' : `点击仅看${QUESTION_TYPE_LABELS[type]}`}
              >
                <span
                  className="text-xl font-bold leading-tight tabular-nums sm:text-2xl"
                  style={{ color: isSelected ? 'var(--accent)' : 'var(--text-primary)' }}
                >
                  {count}
                </span>
                <span
                  className="mt-0.5 text-xs font-medium"
                  style={{ color: isSelected ? 'var(--accent)' : 'var(--text-muted)' }}
                >
                  {QUESTION_TYPE_LABELS[type]}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Collapsible Directory Toggle Bar */}
      <div
        className="no-print overflow-hidden rounded-md border"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-default)',
        }}
      >
        <button
          type="button"
          onClick={onToggleDirectory}
          aria-expanded={directoryOpen}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
        >
          <div className="flex flex-wrap items-center gap-2">
            <ListNumbers size={17} weight="bold" style={{ color: 'var(--accent)' }} />
            <span className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              目录与考点索引
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              共 {directoryRows.length} 个题组 · 点击可直达自测或解析
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
            {directoryOpen ? '收起目录' : '展开目录'}
            {directoryOpen ? <CaretUp size={14} weight="bold" /> : <CaretDown size={14} weight="bold" />}
          </span>
        </button>

        {directoryOpen && (
          <div className="border-t p-4 space-y-4" style={{ borderColor: 'var(--border-default)' }}>
            {/* PDF Page 2 Style Directory Table */}
            {directoryRows.length > 0 ? (
              <div className="max-h-72 overflow-y-auto rounded border" style={{ borderColor: 'var(--border-default)' }}>
                <table className="editorial-table">
                  <thead>
                    <tr>
                      <th>{sortBy === 'chapter_no' ? '章节' : '题型'}</th>
                      <th>题号范围</th>
                      <th className="w-20">题量</th>
                      <th className="w-40 text-right">直达跳转</th>
                    </tr>
                  </thead>
                  <tbody>
                    {directoryRows.map((row) => (
                      <tr key={row.key}>
                        <td className="font-medium" style={{ color: 'var(--text-primary)' }}>
                          {row.groupLabel}
                        </td>
                        <td className="font-mono text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {row.rangeLabel}
                        </td>
                        <td className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {row.count} 题
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onJumpToQuestion(row.firstQuestionId, 'self_test')}
                            className="mr-3 text-xs font-semibold hover:underline"
                            style={{ color: 'var(--accent)' }}
                          >
                            纯题自测
                          </button>
                          <button
                            type="button"
                            onClick={() => onJumpToQuestion(row.firstQuestionId, 'study')}
                            className="text-xs font-semibold hover:underline"
                            style={{ color: 'var(--accent)' }}
                          >
                            答案解析
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                当前筛选条件下暂无可跳转题组。
              </div>
            )}

            {/* PDF Page 2 Bottom: Review by Knowledge Tag / Topic */}
            {topTags.length > 0 && (
              <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--accent)' }}>
                  <Tag size={14} weight="duotone" />
                  按考点 / 来源标签速筛
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {topTags.map((t) => {
                    const selected = activeTag === t.tag;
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
          </div>
        )}
      </div>
    </section>
  );
};
