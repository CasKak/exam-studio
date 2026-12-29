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
  type ChapterScoreStyle,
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

type BuilderTab = 'mock_exam' | 'chapter_score' | 'type_practice' | 'chapter_practice';

const SE_2026_DEFAULT_CHAPTER_SCORES: Record<string, number> = {
  '第 1 章 从程序到软件': 1,
  '第 2 章 软件工程概述': 2,
  '第 3 章 软件过程模型和开发方法': 8,
  '第 4 章 软件需求工程基础': 2,
  '第 5 章 获取软件需求': 11,
  '第 6 章 分析软件需求': 15,
  '第 7 章 软件设计基础': 9,
  '第 8 章 软件体系结构设计': 7,
  '第 9 章 用户界面设计': 2,
  '第 10 章 软件详细设计': 4,
  '第 11 章 软件实现基础': 0,
  '第 12 章 编写代码': 2,
  '第 13 章 软件测试': 25,
  '第 14 章 软件部署': 1,
  '第 15 章 软件维护和演化': 4,
  '第 16 章 软件项目管理': 7,
};

function distributeTotalAcrossChapters(
  chapters: ChapterStat[],
  total: number,
  mode: 'proportional' | 'equal',
): Record<string, number> {
  const nonEmpty = chapters.filter((c) => c.total > 0);
  const result: Record<string, number> = {};
  for (const ch of chapters) result[ch.chapter] = 0;
  if (nonEmpty.length === 0 || total <= 0) return result;

  const weights = nonEmpty.map((c) => (mode === 'proportional' ? c.total : 1));
  const sumW = weights.reduce((s, w) => s + w, 0);
  const exact = weights.map((w) => (total * w) / sumW);
  const floors = exact.map((v) => Math.floor(v));
  let rem = total - floors.reduce((s, v) => s + v, 0);
  const order = nonEmpty
    .map((_, idx) => idx)
    .sort((a, b) => (exact[b] - floors[b]) - (exact[a] - floors[a]));
  for (let i = 0; i < rem; i++) {
    floors[order[i % order.length]] += 1;
  }
  nonEmpty.forEach((c, idx) => {
    result[c.chapter] = floors[idx];
  });
  return result;
}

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
    ['mock_exam', 'chapter_score', 'type_practice', 'chapter_practice'].includes(initialMode)
      ? initialMode
      : 'mock_exam',
  );

  useEffect(() => {
    const mode = searchParams.get('mode') as BuilderTab | null;
    if (mode && ['mock_exam', 'chapter_score', 'type_practice', 'chapter_practice'].includes(mode)) {
      setTab(mode);
    }
  }, [searchParams]);

  const [blueprints, setBlueprints] = useState<ExamBlueprint[]>([]);
  const [banks, setBanks] = useState<QuestionBank[]>([]);
  const [chapters, setChapters] = useState<ChapterStat[]>([]);

  // Mock exam state
  const [selectedBlueprintId, setSelectedBlueprintId] = useState<string>('se_exam2026_set1');
  const [useCustomBlueprint, setUseCustomBlueprint] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [customSections, setCustomSections] = useState<Record<QuestionType, { count: number; scoreEach: number }>>({
    single_choice: { count: 20, scoreEach: 1 },
    multiple_choice: { count: 0, scoreEach: 2 },
    true_false: { count: 10, scoreEach: 1 },
    fill_blank: { count: 10, scoreEach: 1 },
    term_definition: { count: 0, scoreEach: 3 },
    short_answer: { count: 5, scoreEach: 5 },
    comprehensive: { count: 5, scoreEach: 7 },
  });

  // Chapter-score custom exam state
  const [chapterScores, setChapterScores] = useState<Record<string, number>>({});
  const [chapterScoreStyle, setChapterScoreStyle] = useState<ChapterScoreStyle>('auto');
  const [chapterScoreDuration, setChapterScoreDuration] = useState(120);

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
        if (activeCourse?.code === 'SE-2026') {
          const initial: Record<string, number> = {};
          for (const ch of c.chapters) {
            initial[ch.chapter] = SE_2026_DEFAULT_CHAPTER_SCORES[ch.chapter] ?? 0;
          }
          setChapterScores(initial);
        } else {
          setChapterScores(distributeTotalAcrossChapters(c.chapters, 100, 'proportional'));
        }
      })
      .catch(() => {});
  }, [activeCourseId, activeCourse?.code]);

  useEffect(() => {
    if (activeCourse && activeCourse.code !== 'SE-2026' && selectedBlueprintId.startsWith('se_')) {
      setSelectedBlueprintId('general_balanced');
    }
  }, [activeCourse, selectedBlueprintId]);

  // Switch sensible default feedback mode per tab
  useEffect(() => {
    if (tab === 'mock_exam' || tab === 'chapter_score') setFeedbackMode('after_submit');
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

    if (tab === 'chapter_score') {
      const targets = chapters
        .map((ch) => ({
          chapter: ch.chapter,
          targetScore: Math.max(0, Math.round(Number(chapterScores[ch.chapter]) || 0)),
        }))
        .filter((t) => t.targetScore > 0);
      const targetTotal = targets.reduce((s, t) => s + t.targetScore, 0);
      return {
        courseId: activeCourseId,
        title: customTitle.trim() || `${activeCourse?.name || ''}按章节分值模拟卷（${targetTotal} 分）`,
        mode: 'mock_exam',
        feedbackMode,
        durationMinutes: chapterScoreDuration,
        chapterScoreTargets: targets,
        chapterScoreStyle,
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
    chapters,
    chapterScores,
    chapterScoreStyle,
    chapterScoreDuration,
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

  const selectedBlueprint = useMemo(
    () => blueprints.find((b) => b.id === selectedBlueprintId) || null,
    [blueprints, selectedBlueprintId],
  );
  const isCuratedMockSet = tab === 'mock_exam' && !useCustomBlueprint && Boolean(selectedBlueprint?.isCuratedSet);

  const targetScoreSum = useMemo(
    () =>
      chapters.reduce((sum, ch) => sum + Math.max(0, Math.round(Number(chapterScores[ch.chapter]) || 0)), 0),
    [chapters, chapterScores],
  );

  const previewByChapter = useMemo(() => {
    const map = new Map<string, { count: number; score: number; targetScore?: number }>();
    for (const item of preview?.chapterBreakdown || []) {
      map.set(item.chapter, item);
    }
    return map;
  }, [preview]);

  const setSingleChapterScore = (chapter: string, val: number) => {
    const safe = Math.max(0, Math.min(200, Math.round(Number.isFinite(val) ? val : 0)));
    setChapterScores((prev) => ({ ...prev, [chapter]: safe }));
  };

  const applySe2026Preset = () => {
    const next: Record<string, number> = {};
    for (const ch of chapters) {
      next[ch.chapter] = SE_2026_DEFAULT_CHAPTER_SCORES[ch.chapter] ?? 0;
    }
    setChapterScores(next);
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
        className="inline-flex flex-wrap rounded-md border p-1"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
      >
        {[
          { id: 'mock_exam' as BuilderTab, label: '模拟考试' },
          { id: 'chapter_score' as BuilderTab, label: '按章节分值组卷' },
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
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm">{bp.name}</span>
                            {bp.badge && <Badge variant={selected ? 'accent' : 'neutral'}>{bp.badge}</Badge>}
                          </div>
                          <div className="flex items-center gap-2 text-xs tabular-nums">
                            <Badge variant={selected ? 'accent' : 'neutral'}>{bp.totalScore} 分</Badge>
                            <Badge variant="neutral">
                              <Clock size={12} /> {bp.durationMinutes} 分钟
                            </Badge>
                          </div>
                        </div>
                        <p className="mt-1.5 m-0 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {bp.description}
                        </p>
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {bp.sections.map((s) => {
                            const uniformScore =
                              s.totalScore === undefined || Math.abs(s.count * s.scoreEach - s.totalScore) < 0.05;
                            return (
                              <span
                                key={s.type}
                                className="rounded-md px-2 py-0.5 text-[11px] tabular-nums"
                                style={{
                                  backgroundColor: 'var(--bg-subtle)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                {s.label && s.label.includes('前3题')
                                  ? s.label.replace(/^[一二三四五六]、/, '')
                                  : uniformScore
                                    ? `${QUESTION_TYPE_LABELS[s.type]} ${s.count}×${s.scoreEach}分`
                                    : `${QUESTION_TYPE_LABELS[s.type]} ${s.count}题·共${s.totalScore}分`}
                              </span>
                            );
                          })}
                        </div>
                        {bp.chapterWeights && bp.chapterWeights.length > 0 && (
                          <div
                            className="mt-2 text-[11px] tabular-nums"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            考纲分值：第13章 25分 · 第6章 15分 · 第5章 11分 · 第7章 9分 · 第3章 8分 · 第8/16章 各7分 · 第10/15章 各4分 · 第11章 0分
                          </div>
                        )}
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

          {tab === 'chapter_score' && (
            <div className="surface-card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="m-0 text-sm font-bold">自定义各章节目标分值</h2>
                  <p className="mt-0.5 m-0 text-xs" style={{ color: 'var(--text-muted)' }}>
                    为每个章节填写目标分值（设为 0 则跳过该章），引擎将自动搭配客观题与主观大题精确凑齐各章分值。
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {activeCourse?.code === 'SE-2026' && (
                    <button
                      type="button"
                      onClick={applySe2026Preset}
                      className="btn-secondary px-2.5 py-1 text-xs"
                    >
                      16 章考纲分值（100 分）
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setChapterScores(distributeTotalAcrossChapters(chapters, 100, 'proportional'))
                    }
                    className="btn-ghost px-2.5 py-1 text-xs"
                  >
                    按题量配 100 分
                  </button>
                  <button
                    type="button"
                    onClick={() => setChapterScores(distributeTotalAcrossChapters(chapters, 100, 'equal'))}
                    className="btn-ghost px-2.5 py-1 text-xs"
                  >
                    各章均分 100 分
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const zeroed: Record<string, number> = {};
                      for (const ch of chapters) zeroed[ch.chapter] = 0;
                      setChapterScores(zeroed);
                    }}
                    className="btn-ghost px-2.5 py-1 text-xs"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    全部归零
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    试卷名称（可选）
                  </label>
                  <input
                    className="input-field"
                    placeholder="自动按设定总分命名"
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
                    max={300}
                    className="input-field tabular-nums"
                    value={chapterScoreDuration}
                    onChange={(e) => setChapterScoreDuration(Math.max(10, Number(e.target.value) || 120))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    章节内题型配比风格
                  </label>
                  <select
                    className="input-field text-xs"
                    value={chapterScoreStyle}
                    onChange={(e) => setChapterScoreStyle(e.target.value as ChapterScoreStyle)}
                  >
                    <option value="auto">智能配比（推荐：小分客观 / 大分含主观）</option>
                    <option value="objective_only">仅抽客观题（判断 / 单选 / 多选 / 填空）</option>
                    <option value="subjective_first">优先多配主观大题（≥3 分即配简答/综合）</option>
                  </select>
                </div>
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-xs"
                style={{
                  backgroundColor: targetScoreSum === 100 ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                  borderColor: targetScoreSum === 100 ? 'var(--accent-border)' : 'var(--border-default)',
                }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>
                  已选{' '}
                  <strong className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {chapters.filter((ch) => (chapterScores[ch.chapter] || 0) > 0).length}
                  </strong>{' '}
                  / {chapters.length} 个章节
                </span>
                <span className="tabular-nums">
                  当前设定总分：
                  <strong
                    className="ml-1 text-sm"
                    style={{ color: targetScoreSum === 100 ? 'var(--accent)' : 'var(--text-primary)' }}
                  >
                    {targetScoreSum} 分
                  </strong>
                  {targetScoreSum !== 100 && targetScoreSum > 0 && (
                    <span className="ml-1.5" style={{ color: 'var(--text-muted)' }}>
                      （距 100 分{targetScoreSum < 100 ? `还差 ${100 - targetScoreSum}` : `超出 ${targetScoreSum - 100}`} 分）
                    </span>
                  )}
                </span>
              </div>

              {chapters.length === 0 ? (
                <div className="rounded-xl border p-6 text-center text-xs" style={{ color: 'var(--text-muted)', borderColor: 'var(--border-default)' }}>
                  当前课程暂无章节数据，请先导入题库。
                </div>
              ) : (
                <div className="divide-y rounded-xl border" style={{ borderColor: 'var(--border-default)' }}>
                  {chapters.map((ch) => {
                    const target = Math.max(0, Math.round(Number(chapterScores[ch.chapter]) || 0));
                    const objCount =
                      (ch.byType.single_choice || 0) +
                      (ch.byType.multiple_choice || 0) +
                      (ch.byType.true_false || 0) +
                      (ch.byType.fill_blank || 0);
                    const subjCount =
                      (ch.byType.term_definition || 0) +
                      (ch.byType.short_answer || 0) +
                      (ch.byType.comprehensive || 0);
                    const pct = targetScoreSum > 0 ? Math.round((target / targetScoreSum) * 100) : 0;
                    const live = previewByChapter.get(ch.chapter);
                    const shortfall = target > 0 && live !== undefined && live.score < target;

                    return (
                      <div
                        key={ch.chapter}
                        className="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                        style={{
                          backgroundColor: target > 0 ? 'transparent' : 'var(--bg-subtle)',
                          opacity: target > 0 ? 1 : 0.72,
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {ch.chapter}
                            </span>
                            <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                              客观 {objCount} · 主观 {subjCount}
                            </span>
                            {shortfall && (
                              <span className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--warning)' }}>
                                实配 {live.score}/{target} 分
                              </span>
                            )}
                          </div>
                          {target > 0 && (
                            <div className="mt-1.5 flex items-center gap-2">
                              <div
                                className="h-1.5 w-28 overflow-hidden rounded-full sm:w-36"
                                style={{ backgroundColor: 'var(--bg-subtle)' }}
                              >
                                <div
                                  className="h-full rounded-full transition-all"
                                  style={{
                                    width: `${Math.min(100, pct)}%`,
                                    backgroundColor: shortfall ? 'var(--warning)' : 'var(--accent)',
                                  }}
                                />
                              </div>
                              <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                                占比 {pct}%{live ? ` · 抽 ${live.count} 题` : ''}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSingleChapterScore(ch.chapter, target - 1)}
                            disabled={target <= 0}
                            className="btn-secondary h-7 w-7 justify-center p-0 text-sm font-bold"
                            aria-label={`减少 ${ch.chapter} 分值`}
                          >
                            −
                          </button>
                          <input
                            type="number"
                            min={0}
                            max={200}
                            className="input-field h-7 w-16 py-0.5 text-center text-xs font-semibold tabular-nums"
                            value={target}
                            onChange={(e) => setSingleChapterScore(ch.chapter, Number(e.target.value))}
                          />
                          <button
                            type="button"
                            onClick={() => setSingleChapterScore(ch.chapter, target + 1)}
                            className="btn-secondary h-7 w-7 justify-center p-0 text-sm font-bold"
                            aria-label={`增加 ${ch.chapter} 分值`}
                          >
                            +
                          </button>
                          <span className="w-4 text-xs" style={{ color: 'var(--text-muted)' }}>分</span>
                        </div>
                      </div>
                    );
                  })}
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

            {isCuratedMockSet && (
              <div
                className="rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent-border)',
                  color: 'var(--text-secondary)',
                }}
              >
                当前为<strong style={{ color: 'var(--text-primary)' }}>精编固定模拟卷</strong>，已严格按 16 章考纲分值固定配题（三套卷主观大题零重复）；如需按题库包筛选或无限随机换题，可选择「考纲 16 章分值权重随机模拟卷」。
              </div>
            )}

            {banks.length > 1 && !isCuratedMockSet && (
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

              {!isCuratedMockSet && (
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
              )}
            </div>

            {!isCuratedMockSet && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={onlyUnpracticed}
                  onChange={(e) => setOnlyUnpracticed(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--accent)]"
                />
                <span>仅从「尚未做过」的题目中抽题</span>
              </label>
            )}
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
                {preview.sections.map((sec) => {
                  const secTotal = sec.totalScore ?? Number((sec.actual * sec.scoreEach).toFixed(1));
                  const uniform = Math.abs(sec.actual * sec.scoreEach - secTotal) < 0.05;
                  return (
                    <div key={sec.type} className="flex items-center justify-between text-xs tabular-nums">
                      <span>{QUESTION_TYPE_LABELS[sec.type]}</span>
                      <span style={{ color: sec.actual < sec.requested ? 'var(--warning)' : 'var(--text-secondary)' }}>
                        {uniform
                          ? `${sec.actual} 题 · ${sec.scoreEach}分/题（共 ${secTotal} 分）`
                          : `${sec.actual} 题 · 共 ${secTotal} 分`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {preview?.chapterBreakdown && preview.chapterBreakdown.length > 0 && (
              <div className="space-y-1.5 border-t pt-3" style={{ borderColor: 'var(--border-default)' }}>
                <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  <span>各章分值校验</span>
                  <span className="tabular-nums" style={{ color: 'var(--accent)' }}>
                    {preview.chapterBreakdown.length} 章 · {preview.totalScore} 分
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] tabular-nums">
                  {preview.chapterBreakdown.map((ch) => {
                    const shortLabel = ch.chapter.match(/^第\s*\d+\s*章/)?.[0] || ch.chapter;
                    const isShort = ch.targetScore !== undefined && ch.score < ch.targetScore;
                    return (
                      <div
                        key={ch.chapter}
                        className="flex items-center justify-between rounded px-1.5 py-0.5"
                        style={{
                          backgroundColor: isShort ? 'var(--warning-soft)' : 'var(--bg-subtle)',
                        }}
                        title={`${ch.chapter}：${ch.count} 题，实配 ${ch.score} 分${ch.targetScore !== undefined ? ` / 目标 ${ch.targetScore} 分` : ''}`}
                      >
                        <span style={{ color: isShort ? 'var(--warning)' : 'var(--text-secondary)' }}>
                          {shortLabel}
                        </span>
                        <span
                          className="font-semibold"
                          style={{ color: isShort ? 'var(--warning)' : 'var(--text-primary)' }}
                        >
                          {isShort ? `${ch.score}/${ch.targetScore}` : `${ch.score} 分`}
                        </span>
                      </div>
                    );
                  })}
                </div>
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
