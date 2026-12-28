import React, { useState } from 'react';
import {
  BookOpenText,
  CaretDown,
  CaretUp,
  Check,
  Copy,
  Eye,
  EyeSlash,
  Image as ImageIcon,
  PencilSimple,
  Trash,
  X,
} from '@phosphor-icons/react';
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  SUBJECTIVE_TYPES,
  type Question,
} from '@shared/types';
import {
  MarkdownContent,
  extractInlineDiagramUrls,
  filterExtraExplanationImages,
} from '../MarkdownContent';
import { ReferenceImageGallery } from '../ImageLightbox';
import {
  formatEditorialAnswer,
  getDisplayOptions,
  getQuestionDisplayNo,
  isQuestionWrongMarked,
  shouldUseSingleColumnOptions,
  type ReaderMode,
} from './readerUtils';

interface QuestionEditorialCardProps {
  question: Question;
  globalIndex: number;
  mode: Exclude<ReaderMode, 'table'>;
  revealed: boolean;
  highlighted: boolean;
  onToggleReveal: (questionId: string) => void;
  onFilterTag: (tag: string) => void;
  onEdit: (q: Question) => void;
  onDelete: (qId: string) => void;
  onCopy: (q: Question) => void;
}

export const QuestionEditorialCard: React.FC<QuestionEditorialCardProps> = React.memo(
  ({
    question: q,
    globalIndex,
    mode,
    revealed,
    highlighted,
    onToggleReveal,
    onFilterTag,
    onEdit,
    onDelete,
    onCopy,
  }) => {
    const [showPoints, setShowPoints] = useState(false);
    const [selfPick, setSelfPick] = useState<string | null>(null);

    const displayNo = getQuestionDisplayNo(q, globalIndex);
    const typeLabel = q.subType || QUESTION_TYPE_LABELS[q.type];
    const diffLabel = DIFFICULTY_LABELS[q.difficulty];
    const options = getDisplayOptions(q);
    const singleCol = shouldUseSingleColumnOptions(options);
    const isSubjective = SUBJECTIVE_TYPES.includes(q.type);
    const isWrong = isQuestionWrongMarked(q);
    const answerDisplay = formatEditorialAnswer(q);
    const extraExplanationImages = filterExtraExplanationImages(
      q.explanationImages,
      q.stem,
      answerDisplay,
      q.explanation,
    );
    const totalDiagramCount = new Set([
      ...extractInlineDiagramUrls(q.stem),
      ...extractInlineDiagramUrls(answerDisplay),
      ...extractInlineDiagramUrls(q.explanation),
      ...(q.explanationImages || []),
    ]).size;

    const correctKeys = Array.isArray(q.answer)
      ? q.answer.map((k) => String(k).trim().toUpperCase())
      : [String(q.answer || '').trim().toUpperCase()];

    const renderAnswerAndAnalysis = () => (
      <div
        className="border-b"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-default)',
        }}
      >
        {/* Row 1: Reference Answer */}
        <div className="editorial-kv-row">
          <div className="text-[13px] font-bold leading-6" style={{ color: 'var(--accent)' }}>
            参考答案
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1 text-[14.5px] font-semibold leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                {isSubjective ? (
                  <MarkdownContent text={answerDisplay} className="text-[14px] font-normal" />
                ) : (
                  <span>{answerDisplay}</span>
                )}
              </div>
              {isWrong && (
                <span
                  className="shrink-0 text-xs font-bold tracking-wide"
                  style={{ color: 'var(--editorial-gold)' }}
                >
                  错题订正{q.wrongCount && q.wrongCount > 0 ? ` · 错 ${q.wrongCount} 次` : ''}
                </span>
              )}
            </div>

            {/* Fill-blank accepted aliases */}
            {q.type === 'fill_blank' && q.acceptedAliases.length > 0 && (
              <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                同义容错：{q.acceptedAliases.map((g) => g.join(' / ')).join('；')}
              </div>
            )}

            {/* Subjective scoring points disclosure */}
            {q.scoringPoints.length > 0 && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => setShowPoints((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  {showPoints ? <CaretUp size={13} /> : <CaretDown size={13} />}
                  {showPoints ? '收起判卷得分点' : `查看 ${q.scoringPoints.length} 个得分点关键词`}
                </button>
                {showPoints && (
                  <div className="mt-2 space-y-1.5 border-l-2 pl-3" style={{ borderColor: 'var(--accent-border)' }}>
                    {q.scoringPoints.map((pt, idx) => (
                      <div key={idx} className="text-xs leading-relaxed">
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {idx + 1}. {pt.label}
                        </span>
                        <span className="ml-1.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          ({pt.weight}分)
                        </span>
                        {pt.keywords.length > 0 && (
                          <span className="ml-2" style={{ color: 'var(--text-muted)' }}>
                            关键词：{pt.keywords.join('、')}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Row 2: Explanation & Diagrams */}
        {(q.explanation || extraExplanationImages.length > 0) && (
          <div className="editorial-kv-row">
            <div className="text-[13px] font-bold leading-6" style={{ color: 'var(--accent)' }}>
              解析
            </div>
            <div className="min-w-0 text-[14px] leading-7" style={{ color: 'var(--text-secondary)' }}>
              {q.explanation && <MarkdownContent text={q.explanation} />}
              {extraExplanationImages.length > 0 && (
                <ReferenceImageGallery images={extraExplanationImages} title="参考图示" />
              )}
            </div>
          </div>
        )}

        {/* Row 3: Source & Tags */}
        {(q.sourceRef || q.bankName || q.tags.length > 0) && (
          <div className="editorial-kv-row py-2">
            <div className="text-xs leading-5" style={{ color: 'var(--text-muted)' }}>
              来源
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs leading-5" style={{ color: 'var(--text-muted)' }}>
              <span className="break-words">
                {q.sourceRef || q.bankName}
                {q.sourceRef && q.bankName ? ` · ${q.bankName}` : ''}
              </span>
              {q.tags.length > 0 && (
                <div className="no-print flex flex-wrap gap-1.5">
                  {q.tags.slice(0, 5).map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => onFilterTag(tag)}
                      className="rounded px-1.5 py-0.5 text-[11px] transition-colors hover:underline"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        color: tag === '历史错题' ? 'var(--editorial-gold)' : 'var(--text-muted)',
                      }}
                      title={`按标签「${tag}」筛选`}
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );

    // =====================================================================
    // MODE A: STUDY MODE (PDF Part 2, Pages 19–55)
    // =====================================================================
    if (mode === 'study') {
      return (
        <article
          id={`question-${q.id}`}
          data-question-id={q.id}
          className={`editorial-q-item group mb-5 ${highlighted ? 'editorial-jump-active rounded-md' : ''}`}
        >
          {/* Top Shaded Question Header Box with Left Teal Accent Stripe */}
          <div className="editorial-q-box">
            {/* Meta Header Row */}
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <button
                  type="button"
                  onClick={() => onToggleReveal(q.id)}
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-bold tracking-tight hover:underline"
                  style={{ color: 'var(--accent)' }}
                  title={revealed ? '点击折叠本题答案与解析' : '点击展开本题答案与解析'}
                >
                  <span className="font-mono tabular-nums">{displayNo}</span>
                  <span>
                    {typeLabel} · {diffLabel}
                  </span>
                </button>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  （{q.chapter}
                  {q.defaultScore > 1 ? ` · ${q.defaultScore} 分` : ''}）
                </span>
                {totalDiagramCount > 0 && (
                  <span
                    className="inline-flex items-center gap-0.5 text-[11px] font-medium"
                    style={{ color: 'var(--accent)' }}
                  >
                    <ImageIcon size={12} weight="bold" />
                    {totalDiagramCount} 图
                  </span>
                )}
              </div>

              {/* Subtle Hover / Focus Management Actions */}
              <div className="no-print flex items-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                <button
                  type="button"
                  onClick={() => onToggleReveal(q.id)}
                  className="btn-ghost px-1.5 py-1 text-[11.5px]"
                  aria-label={revealed ? '收起本题解析' : '展开本题解析'}
                  title={revealed ? '临时收起答案自测' : '展开答案与解析'}
                >
                  {revealed ? <EyeSlash size={14} /> : <Eye size={14} />}
                  <span className="hidden sm:inline">{revealed ? '隐去答案' : '显示答案'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onCopy(q)}
                  className="btn-ghost p-1"
                  aria-label="复制题目与答案"
                  title="复制题目与答案"
                >
                  <Copy size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(q)}
                  className="btn-ghost p-1"
                  aria-label="编辑题目"
                  title="编辑题目"
                >
                  <PencilSimple size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(q.id)}
                  className="btn-ghost p-1"
                  style={{ color: 'var(--danger)' }}
                  aria-label="删除题目"
                  title="删除题目"
                >
                  <Trash size={14} />
                </button>
              </div>
            </div>

            {/* Stem Row */}
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-[44px_minmax(0,1fr)] sm:gap-2">
              <div className="hidden text-[13.5px] font-bold leading-7 sm:block" style={{ color: 'var(--text-primary)' }}>
                题目
              </div>
              <div className="min-w-0">
                <div className="text-[15px] font-semibold leading-7" style={{ color: 'var(--text-primary)' }}>
                  <MarkdownContent text={q.stem} />
                </div>

                {/* Options Grid */}
                {options.length > 0 && (
                  <div
                    className={`mt-2.5 grid gap-x-8 gap-y-1.5 text-[14px] leading-6 ${
                      singleCol ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
                    }`}
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {options.map((opt) => (
                      <div key={opt.key} className="flex items-baseline gap-2.5">
                        <span className="font-mono text-[13.5px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                          {opt.key}
                        </span>
                        <span className="min-w-0 break-words">{opt.text}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Structured Answer / Explanation / Source Rows */}
          {revealed && renderAnswerAndAnalysis()}
        </article>
      );
    }

    // =====================================================================
    // MODE B: SELF-TEST READING MODE (PDF Part 1, Pages 3–18)
    // =====================================================================
    return (
      <article
        id={`question-${q.id}`}
        data-question-id={q.id}
        className={`editorial-q-item group border-b py-4 transition-colors ${
          highlighted ? 'editorial-jump-active rounded-md px-3 -mx-3' : ''
        }`}
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        {/* Compact Teal Header Line */}
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <button
              type="button"
              onClick={() => onToggleReveal(q.id)}
              className="inline-flex items-center gap-1.5 text-[12.5px] font-bold tracking-tight hover:underline"
              style={{ color: 'var(--accent)' }}
              title="点击展开或收起同题答案与解析"
            >
              <span className="font-mono tabular-nums">{displayNo}</span>
              <span>
                {typeLabel} · {diffLabel}
              </span>
            </button>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              （{q.chapter}）
            </span>
            {isWrong && (
              <span className="text-[11.5px] font-semibold" style={{ color: 'var(--editorial-gold)' }}>
                · 错题
              </span>
            )}
          </div>

          <div className="no-print flex items-center gap-1">
            {selfPick && (
              <button
                type="button"
                onClick={() => setSelfPick(null)}
                className="btn-ghost px-1.5 py-0.5 text-[11.5px]"
                title="清除试选"
              >
                重选
              </button>
            )}
            <button
              type="button"
              onClick={() => onToggleReveal(q.id)}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold transition-colors"
              style={
                revealed
                  ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
                  : { color: 'var(--accent)' }
              }
            >
              <BookOpenText size={13} />
              {revealed ? '收起解析' : '查看解析'}
            </button>
            <button
              type="button"
              onClick={() => onEdit(q)}
              className="btn-ghost p-1 opacity-0 group-hover:opacity-100 focus:opacity-100"
              aria-label="编辑题目"
              title="编辑题目"
            >
              <PencilSimple size={13} />
            </button>
          </div>
        </div>

        {/* Clean Bold Stem */}
        <div className="text-[15px] font-semibold leading-7" style={{ color: 'var(--text-primary)' }}>
          <MarkdownContent text={q.stem} />
        </div>

        {/* Clean 2-Column Options (Optional Click to Quick Self-Check) */}
        {options.length > 0 && (
          <div
            className={`mt-2 grid gap-x-8 gap-y-1 pl-2 text-[14px] leading-6 ${
              singleCol ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
            }`}
          >
            {options.map((opt) => {
              const isPicked = selfPick === opt.key;
              const isCorrectOpt = correctKeys.includes(opt.key.toUpperCase());
              const showRight = (selfPick !== null || revealed) && isCorrectOpt;
              const showWrong = isPicked && !isCorrectOpt;

              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    if (q.type === 'single_choice' || q.type === 'true_false') {
                      setSelfPick(opt.key);
                      if (!revealed) onToggleReveal(q.id);
                    } else {
                      onToggleReveal(q.id);
                    }
                  }}
                  className="flex items-baseline gap-2.5 rounded px-1.5 py-0.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                  style={
                    showWrong
                      ? { backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }
                      : showRight
                        ? { backgroundColor: 'var(--success-soft)', color: 'var(--success)', fontWeight: 600 }
                        : { color: 'var(--text-primary)' }
                  }
                >
                  <span className="font-mono text-[13.5px] font-semibold shrink-0">{opt.key}</span>
                  <span className="min-w-0 flex-1 break-words">{opt.text}</span>
                  {showRight && <Check size={14} weight="bold" className="shrink-0 self-center" />}
                  {showWrong && <X size={14} weight="bold" className="shrink-0 self-center" />}
                </button>
              );
            })}
          </div>
        )}

        {/* Inline Revealed Answer & Explanation Block */}
        {revealed && (
          <div
            className="mt-3 overflow-hidden rounded border-l-[3px]"
            style={{
              borderColor: 'var(--border-default)',
              borderLeftColor: 'var(--accent)',
              borderTop: '1px solid var(--border-default)',
              borderRight: '1px solid var(--border-default)',
            }}
          >
            {renderAnswerAndAnalysis()}
          </div>
        )}
      </article>
    );
  },
);

QuestionEditorialCard.displayName = 'QuestionEditorialCard';
