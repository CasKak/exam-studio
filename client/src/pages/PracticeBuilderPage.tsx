import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckSquare,
  Clock,
  Exam,
  Lightning,
  Play,
  SlidersHorizontal,
  Square,
  Warning,
} from '@phosphor-icons/react';
import {
  QUESTION_TYPE_LABELS,
  type ChapterStat,
  type ExamBlueprint,
  type ExamBlueprintSection,
  type FeedbackMode,
  type PaperGenerationRequest,
  type PaperPreviewResult,
  type QuestionBank,
  type QuestionType,
} from '@shared/types';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { useToast } from '../components/Toast';
import { Badge } from '../components/Badge';

type BuilderTab = 'mock_exam' | 'type_practice' | 'chapter_practice';

const ALL_TYPES: QuestionType[] = [
  'single_choice',
  'multiple_choice',
  'true_false',
  'fill_blank',
  'term_definition',
  'short_answer',
  'comprehensive',
];

const DEFAULT_SCORE_BY_TYPE: Record<QuestionType, number> = {
  single_choice: 1,
  multiple_choice: 2,
  true_false: 1,
  fill_blank: 2,
  term_definition: 3,
  short_answer: 6,
  comprehensive: 7,
};

export const PracticeBuilderPage: React.FC = () => {
  const { activeCourse, activeCourseId, refreshCourses } = useApp();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialMode = (searchParams.get('mode') as BuilderTab) || 'mock_exam';
  const [tab, setTab] = useState<BuilderTab>(
    ['mock_exam', 'type_practice', 'chapter_practice'].includes(initialMode)
      ? initialMode
      : 'mock_exam',
  );

  const [blueprints, setBlueprints] = useState<ExamBlueprint[]>([]);
  const [banks, setBanks] = useState<QuestionBank[]>([]);
  const [chapters, setChapters] = useState<ChapterStat[]>([]);

  // Mock exam state
  const [selectedBlueprintId, setSelectedBlueprintId] = useState<string>('se_final_a');
  const [useCustomBlueprint, setUseCustomBlueprint] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [customSections, setCustomSections] = useState<Record<QuestionType, { count: number; scoreEach: number }>>({
    single_choice: { count: 10, scoreEach: 1 },
    multiple_choice: { count: 0, scoreEach: 2 },
    true_false: { count: 10, scoreEach: 1 },
    fill_blank: { count: 5, scoreEach: 2 },
    term_definition: { count: 3, scoreEach: 3 },
    short_answer: { count: 3, scoreEach: 6 },
    comprehensive: { count: 2, scoreEach: 7 },
  });

  // Type practice state
  const [selectedTypes, setSelectedTypes] = useState<QuestionType[]>(['single_choice', 'fill_blank']);
  const [typeCountEach, setTypeCountEach] = useState(10);

  // Chapter / Bank practice state
  const [selectedBankIds, setSelectedBankIds] = useState<string[]>([]);
  const [selectedChapters, setSelectedChapters] = useState<string[]>([]);
  const [chapterLimit, setChapterLimit] = useState(20);
  const [onlyUnpracticed, setOnlyUnpracticed] = useState(false);

  // Shared options
  const [feedbackMode, setFeedbackMode] = useState<FeedbackMode>('after_submit');
  const [strategy, setStrategy] = useState<PaperGenerationRequest['strategy']>('unpracticed_first');

  const [preview, setPreview] = useState<PaperPreviewResult | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    api.listBlueprints().then((r) => setBlueprints(r.blueprints)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!activeCourseId) return;
    Promise.all([api.listBanks(activeCourseId), api.listChapters(activeCourseId)])
      .then(([b, c]) => {
        setBanks(b.banks);
        setChapters(c.chapters);
        setSelectedBankIds([]);
        setSelectedChapters([]);
      })
      .catch(() => {});
  }, [activeCourseId]);

  useEffect(() => {
    if (activeCourse && activeCourse.code !== 'SE-2026' && selectedBlueprintId.startsWith('se_')) {
      setSelectedBlueprintId('general_balanced');
    }
  }, [activeCourse, selectedBlueprintId]);

  // Switch sensible default feedback mode per tab
  useEffect(() => {
    if (tab === 'mock_exam') setFeedbackMode('after_submit');
    else setFeedbackMode('instant');
  }, [tab]);

  const buildRequest = useMemo((): PaperGenerationRequest | null => {
    if (!activeCourseId) return null;

    if (tab === 'mock_exam') {
      if (useCustomBlueprint) {
        const sections: ExamBlueprintSection[] = ALL_TYPES.filter((t) => customSections[t].count > 0).map((t) => ({
          type: t,
          count: customSections[t].count,
          scoreEach: customSections[t].scoreEach,
        }));
        return {
          courseId: activeCourseId,
          title: customTitle.trim() || `${activeCourse?.name || ''}自定义模拟卷`,
          mode: 'mock_exam',
          feedbackMode,
          durationMinutes,
          sections,
          bankIds: selectedBankIds.length ? selectedBankIds : undefined,
          strategy,
          onlyUnpracticed,
        };
      }
      const bp = blueprints.find((b) => b.id === selectedBlueprintId);
      return {
        courseId: activeCourseId,
        title: customTitle.trim() || bp?.name,
        mode: 'mock_exam',
        feedbackMode,
        blueprintId: selectedBlueprintId,
        durationMinutes: bp?.durationMinutes || 120,
        bankIds: selectedBankIds.length ? selectedBankIds : undefined,
        strategy,
        onlyUnpracticed,
      };
    }

    if (tab === 'type_practice') {
      const sections: ExamBlueprintSection[] = selectedTypes.map((t) => ({
        type: t,
        count: typeCountEach,
        scoreEach: DEFAULT_SCORE_BY_TYPE[t],
      }));
      const label = selectedTypes.map((t) => QUESTION_TYPE_LABELS[t]).join(' + ');
      return {
        courseId: activeCourseId,
        title: customTitle.trim() || `${label || '题型'}专项刷题`,
        mode: 'type_practice',
        feedbackMode,
        durationMinutes: Math.max(15, selectedTypes.length * typeCountEach * 2),
        sections,
        bankIds: selectedBankIds.length ? selectedBankIds : undefined,
        strategy,
        onlyUnpracticed,
      };
    }

    return {
      courseId: activeCourseId,
      title:
        customTitle.trim() ||
        (selectedChapters.length === 1
          ? `${selectedChapters[0]} · 练习`
          : selectedChapters.length > 1
            ? `${selectedChapters.length} 个章节综合练习`
            : '题库综合抽题练习'),
      mode: 'chapter_practice',
      feedbackMode,
      durationMinutes: Math.max(20, chapterLimit * 2),
      bankIds: selectedBankIds.length ? selectedBankIds : undefined,
      chapters: selectedChapters.length ? selectedChapters : undefined,
      limit: chapterLimit,
      strategy,
      onlyUnpracticed,
    };
  }, [
    activeCourseId,
    activeCourse,
    tab,
    useCustomBlueprint,
    customSections,
    customTitle,
    durationMinutes,
    selectedBlueprintId,
    blueprints,
    selectedBankIds,
    selectedTypes,
    typeCountEach,
    selectedChapters,
    chapterLimit,
    feedbackMode,
    strategy,
    onlyUnpracticed,
  ]);

  // Live preview calculation
  useEffect(() => {
    if (!buildRequest) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      api
        .previewPaper(buildRequest)
        .then((res) => {
          if (!cancelled) setPreview(res.preview);
        })
        .catch(() => {
          if (!cancelled) setPreview(null);
        });
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [buildRequest]);

  const handleStartExam = async () => {
    if (!buildRequest) return;
    setCreating(true);
    try {
      const res = await api.createSession(buildRequest);
      if (res.warnings?.length) {
        notify(res.warnings[0], 'info');
      }
      await refreshCourses();
      navigate(`/exam/${res.session.id}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setCreating(false);
    }
  };

  const toggleType = (t: QuestionType) => {
    setSelectedTypes((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t],
    );
  };

  const toggleBank = (id: string) => {
    setSelectedBankIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleChapter = (ch: string) => {
    setSelectedChapters((prev) =>
      prev.includes(ch) ? prev.filter((x) => x !== ch) : [...prev, ch],
    );
  };

  const totalActual = preview?.sections.reduce((s, x) => s + x.actual, 0) ?? 0;

  return (
    <div className="space-y-5">
      <section
        className="surface-card border-l-[3px] p-5"
        style={{ borderLeftColor: 'var(--accent)' }}
      >
        <h1 className="m-0 text-xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          智能组卷与刷题配置
        </h1>
        <p className="mt-1 m-0 text-sm" style={{ color: 'var(--text-secondary)' }}>
          自由组合模拟考试蓝图、题型专项与章节范围，实时试算可用题量，交卷支持客观与主观离线自动判卷。
        </p>
      </section>

      {/* Mode Tabs */}
      <div
        className="inline-flex rounded-md border p-1"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
      >
        {[
          { id: 'mock_exam' as BuilderTab, label: '模拟考试' },
          { id: 'type_practice' as BuilderTab, label: '按题型专项刷题' },
          { id: 'chapter_practice' as BuilderTab, label: '按章节 / 题库包练习' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className="rounded px-4 py-1.5 text-sm font-semibold transition-colors"
            style={
              tab === item.id
                ? { backgroundColor: 'var(--accent-solid)', color: '#FFFFFF' }
                : { color: 'var(--text-secondary)' }
            }
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Left Config Area */}
        <div className="space-y-4 lg:col-span-2">
          {tab === 'mock_exam' && (
            <div className="surface-card space-y-4 p-5">
              <div className="flex items-center justify-between">
                <h2 className="m-0 text-sm font-bold">选择模拟卷蓝图</h2>
                <button
                  type="button"
                  onClick={() => setUseCustomBlueprint((v) => !v)}
                  className="btn-ghost text-xs font-semibold"
                  style={{ color: 'var(--accent)' }}
                >
                  <SlidersHorizontal size={14} />
                  {useCustomBlueprint ? '切换回预设蓝图' : '自定义各题型题量与分值'}
                </button>
              </div>

              {!useCustomBlueprint ? (
                <div className="grid grid-cols-1 gap-3">
                  {blueprints.map((bp) => {
                    const selected = selectedBlueprintId === bp.id;
                    return (
                      <button
                        key={bp.id}
                        type="button"
                        onClick={() => setSelectedBlueprintId(bp.id)}
                        className="rounded-xl border p-4 text-left transition-all"
                        style={{
                          backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          borderColor: selected ? 'var(--accent)' : 'var(--border-default)',
                        }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-sm">{bp.name}</span>
                          <div className="flex items-center gap-2 text-xs tabular-nums">
                            <Badge variant={selected ? 'accent' : 'neutral'}>{bp.totalScore} 分</Badge>
                            <Badge variant="neutral">
                              <Clock size={12} /> {bp.durationMinutes} 分钟
                            </Badge>
                          </div>
                        </div>
                        <p className="mt-1.5 m-0 text-xs" style={{ color: 'var(--text-secondary)' }}>
                          {bp.description}
                        </p>
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {bp.sections.map((s) => (
                            <span
                              key={s.type}
                              className="rounded-md px-2 py-0.5 text-[11px] tabular-nums"
                              style={{
                                backgroundColor: 'var(--bg-subtle)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {QUESTION_TYPE_LABELS[s.type]} {s.count}×{s.scoreEach}分
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                        试卷标题（可选）
                      </label>
                      <input
                        className="input-field"
                        placeholder="如：考前冲刺混合卷"
                        value={customTitle}
                        onChange={(e) => setCustomTitle(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                        考试时长（分钟）
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={240}
                        className="input-field tabular-nums"
                        value={durationMinutes}
                        onChange={(e) => setDurationMinutes(Number(e.target.value) || 60)}
                      />
                    </div>
                  </div>
                  <div className="divide-y rounded-xl border" style={{ borderColor: 'var(--border-default)' }}>
                    {ALL_TYPES.map((t) => (
                      <div key={t} className="grid grid-cols-12 items-center gap-2 px-3.5 py-2.5 text-sm">
                        <span className="col-span-5 font-medium">{QUESTION_TYPE_LABELS[t]}</span>
                        <div className="col-span-3 flex items-center gap-1.5">
                          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>题量</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            className="input-field py-1 text-center tabular-nums"
                            value={customSections[t].count}
                            onChange={(e) =>
                              setCustomSections((prev) => ({
                                ...prev,
                                [t]: { ...prev[t], count: Math.max(0, Number(e.target.value) || 0) },
                              }))
                            }
                          />
                        </div>
                        <div className="col-span-4 flex items-center gap-1.5">
                          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>每题分值</span>
                          <input
                            type="number"
                            min={0.5}
                            step={0.5}
                            max={30}
                            className="input-field py-1 text-center tabular-nums"
                            value={customSections[t].scoreEach}
                            onChange={(e) =>
                              setCustomSections((prev) => ({
                                ...prev,
                                [t]: { ...prev[t], scoreEach: Math.max(0.5, Number(e.target.value) || 1) },
                              }))
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'type_practice' && (
            <div className="surface-card space-y-4 p-5">
              <h2 className="m-0 text-sm font-bold">勾选要专项突破的题型</h2>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {ALL_TYPES.map((t) => {
                  const active = selectedTypes.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleType(t)}
                      className="flex items-center gap-2 rounded-xl border px-3.5 py-3 text-sm font-medium transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-default)',
                        color: active ? 'var(--accent)' : 'var(--text-primary)',
                      }}
                    >
                      {active ? <CheckSquare size={18} weight="fill" /> : <Square size={18} />}
                      {QUESTION_TYPE_LABELS[t]}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    每种题型抽取题数
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    className="input-field tabular-nums"
                    value={typeCountEach}
                    onChange={(e) => setTypeCountEach(Math.max(1, Number(e.target.value) || 5))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    自定义练习名称（可选）
                  </label>
                  <input
                    className="input-field"
                    placeholder="自动按题型命名"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'chapter_practice' && (
            <div className="surface-card space-y-4 p-5">
              <div className="flex items-center justify-between">
                <h2 className="m-0 text-sm font-bold">选择章节范围（不选则覆盖全课程）</h2>
                {selectedChapters.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedChapters([])}
                    className="btn-ghost text-xs"
                  >
                    清空选择
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {chapters.map((ch) => {
                  const active = selectedChapters.includes(ch.chapter);
                  return (
                    <button
                      key={ch.chapter}
                      type="button"
                      onClick={() => toggleChapter(ch.chapter)}
                      className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-default)',
                      }}
                    >
                      <span className="flex items-center gap-2 truncate">
                        {active ? (
                          <CheckSquare size={16} weight="fill" style={{ color: 'var(--accent)' }} />
                        ) : (
                          <Square size={16} style={{ color: 'var(--text-muted)' }} />
                        )}
                        <span className="truncate">{ch.chapter}</span>
                      </span>
                      <span className="shrink-0 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        {ch.total} 题
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    本次练习题量上限
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={150}
                    className="input-field tabular-nums"
                    value={chapterLimit}
                    onChange={(e) => setChapterLimit(Math.max(1, Number(e.target.value) || 20))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    自定义名称（可选）
                  </label>
                  <input
                    className="input-field"
                    placeholder="自动按章节命名"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Bank scope & Strategy & Feedback Mode */}
          <div className="surface-card space-y-4 p-5">
            <h2 className="m-0 text-sm font-bold">题库来源与判题策略</h2>

            {banks.length > 1 && (
              <div>
                <div className="mb-2 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  限定题库包（不选则合并全部题库包）
                </div>
                <div className="flex flex-wrap gap-2">
                  {banks.map((b) => {
                    const active = selectedBankIds.includes(b.id);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => toggleBank(b.id)}
                        className="rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-default)',
                          color: active ? 'var(--accent)' : 'var(--text-primary)',
                        }}
                      >
                        {b.name}（{b.questionCount} 题）
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  判分反馈方式
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'after_submit' as FeedbackMode, label: '交卷统一判分' },
                    { id: 'instant' as FeedbackMode, label: '练一题看一题' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFeedbackMode(opt.id)}
                      className="rounded-lg border px-3 py-2 text-xs font-medium"
                      style={{
                        backgroundColor: feedbackMode === opt.id ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        borderColor: feedbackMode === opt.id ? 'var(--accent)' : 'var(--border-default)',
                        color: feedbackMode === opt.id ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  智能抽题策略
                </label>
                <select
                  className="input-field text-xs"
                  value={strategy}
                  onChange={(e) => setStrategy(e.target.value as PaperGenerationRequest['strategy'])}
                >
                  <option value="unpracticed_first">优先抽取未做过的新题（推荐）</option>
                  <option value="difficulty_balanced">按考核大纲难度比例（易40% / 中40% / 难20%）</option>
                  <option value="wrong_first">优先抽取高频错题</option>
                  <option value="random">全范围纯随机抽题</option>
                </select>
              </div>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={onlyUnpracticed}
                onChange={(e) => setOnlyUnpracticed(e.target.checked)}
                className="h-4 w-4 rounded accent-[var(--accent)]"
              />
              <span>仅从「尚未做过」的题目中抽题</span>
            </label>
          </div>
        </div>

        {/* Right Live Summary Preview */}
        <div className="lg:col-span-1">
          <div className="surface-card sticky top-20 space-y-4 p-5">
            <div className="flex items-center justify-between">
              <h2 className="m-0 flex items-center gap-1.5 text-sm font-bold">
                <Exam size={18} style={{ color: 'var(--accent)' }} />
                实时成卷试算
              </h2>
              <Badge variant="accent">
                {feedbackMode === 'instant' ? (
                  <>
                    <Lightning size={12} weight="fill" /> 即时判分
                  </>
                ) : (
                  '交卷统判'
                )}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="surface-subtle p-3">
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>预计题数</div>
                <div className="mt-0.5 text-xl font-bold tabular-nums">{totalActual} 题</div>
              </div>
              <div className="surface-subtle p-3">
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>试卷总分</div>
                <div className="mt-0.5 text-xl font-bold tabular-nums">{preview?.totalScore ?? 0} 分</div>
              </div>
            </div>

            {preview && preview.sections.length > 0 && (
              <div className="space-y-1.5 border-t pt-3" style={{ borderColor: 'var(--border-default)' }}>
                <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>题型明细</div>
                {preview.sections.map((sec) => (
                  <div key={sec.type} className="flex items-center justify-between text-xs tabular-nums">
                    <span>{QUESTION_TYPE_LABELS[sec.type]}</span>
                    <span style={{ color: sec.actual < sec.requested ? 'var(--warning)' : 'var(--text-secondary)' }}>
                      {sec.actual} 题（库存 {sec.available}）· {sec.scoreEach}分/题
                    </span>
                  </div>
                ))}
              </div>
            )}

            {preview && preview.warnings.length > 0 && (
              <div
                className="rounded-xl border p-3 text-xs space-y-1"
                style={{
                  backgroundColor: 'var(--warning-soft)',
                  borderColor: 'var(--warning-border)',
                  color: 'var(--warning)',
                }}
              >
                {preview.warnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-1.5">
                    <Warning size={14} weight="fill" className="mt-0.5 shrink-0" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={creating || totalActual === 0}
              onClick={handleStartExam}
              className="btn-primary w-full py-2.5 text-sm"
            >
              <Play size={16} weight="fill" />
              {creating ? '正在生成试卷...' : `生成试卷并开始（${totalActual} 题）`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
