import {
  QUESTION_TYPE_LABELS,
  type Difficulty,
  type ExamBlueprint,
  type ExamBlueprintSection,
  type PaperGenerationRequest,
  type PaperPreviewResult,
  type Question,
  type QuestionType,
} from '@shared/types';

export const BUILTIN_BLUEPRINTS: ExamBlueprint[] = [
  {
    id: 'se_final_a',
    name: '软件工程期末标准综合卷（A 卷结构）',
    description: '按标准期末 A 卷题型与分值结构组卷：判断 10 + 单选 10 + 名词解释 5 + 简答 5 + 综合应用 5。',
    durationMinutes: 120,
    totalScore: 100,
    courseCode: 'SE-2026',
    sections: [
      { type: 'true_false', count: 10, scoreEach: 1, label: '一、判断题' },
      { type: 'single_choice', count: 10, scoreEach: 1, label: '二、单选题' },
      { type: 'term_definition', count: 5, scoreEach: 3, label: '三、名词解释' },
      { type: 'short_answer', count: 5, scoreEach: 6, label: '四、简答题' },
      { type: 'comprehensive', count: 5, scoreEach: 7, label: '五、综合应用题' },
    ],
  },
  {
    id: 'se_quiz_fast',
    name: '课堂客观速测卷（45 分钟）',
    description: '聚焦核心概念与易混点速刷：单选 40 题 + 填空 10 题 + 判断 20 题，快速检验基础覆盖。',
    durationMinutes: 45,
    totalScore: 100,
    courseCode: 'SE-2026',
    sections: [
      { type: 'single_choice', count: 40, scoreEach: 1.5, label: '一、单选题' },
      { type: 'fill_blank', count: 10, scoreEach: 2, label: '二、填空题' },
      { type: 'true_false', count: 20, scoreEach: 1, label: '三、判断题' },
    ],
  },
  {
    id: 'general_balanced',
    name: '通用综合模拟卷（100 分）',
    description: '适用于任意课程的通用期中/期末模拟蓝图，按题库可用题量自动均衡组卷。',
    durationMinutes: 90,
    totalScore: 100,
    sections: [
      { type: 'single_choice', count: 20, scoreEach: 1.5 },
      { type: 'true_false', count: 10, scoreEach: 1 },
      { type: 'fill_blank', count: 5, scoreEach: 2 },
      { type: 'short_answer', count: 4, scoreEach: 5 },
      { type: 'comprehensive', count: 3, scoreEach: 10 },
    ],
  },
];

export interface CandidateHistory {
  practicedIds: Set<string>;
  wrongWeightByQuestionId: Map<string, number>; // wrongCount for active wrong entries
}

export interface GeneratedPaperItem {
  question: Question;
  maxScore: number;
}

export interface GeneratedPaperResult {
  items: GeneratedPaperItem[];
  preview: PaperPreviewResult;
  durationMinutes: number;
  title: string;
}

function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Largest Remainder Method (Hamilton method) for difficulty quota allocation.
 * Guarantees quotas.easy + quotas.medium + quotas.hard === count exactly.
 */
function allocateDifficultyQuotas(
  count: number,
  difficultyWeights?: { easy: number; medium: number; hard: number },
): Record<Difficulty, number> {
  const raw = difficultyWeights || { easy: 40, medium: 40, hard: 20 };
  const weights: Record<Difficulty, number> = {
    easy: Number.isFinite(raw.easy) && raw.easy > 0 ? raw.easy : 0,
    medium: Number.isFinite(raw.medium) && raw.medium > 0 ? raw.medium : 0,
    hard: Number.isFinite(raw.hard) && raw.hard > 0 ? raw.hard : 0,
  };
  let totalW = weights.easy + weights.medium + weights.hard;
  if (totalW <= 0) {
    weights.easy = 40;
    weights.medium = 40;
    weights.hard = 20;
    totalW = 100;
  }

  const order: Difficulty[] = ['medium', 'easy', 'hard'];
  const exact: Record<Difficulty, number> = {
    easy: (count * weights.easy) / totalW,
    medium: (count * weights.medium) / totalW,
    hard: (count * weights.hard) / totalW,
  };
  const quotas: Record<Difficulty, number> = {
    easy: Math.floor(exact.easy),
    medium: Math.floor(exact.medium),
    hard: Math.floor(exact.hard),
  };

  let remaining = count - (quotas.easy + quotas.medium + quotas.hard);
  const byRemainder = [...order].sort((a, b) => {
    const diff = (exact[b] - quotas[b]) - (exact[a] - quotas[a]);
    if (Math.abs(diff) > 1e-9) return diff;
    return order.indexOf(a) - order.indexOf(b);
  });

  for (let i = 0; i < remaining; i++) {
    const bucket = byRemainder[i % byRemainder.length];
    quotas[bucket] += 1;
  }

  return quotas;
}

function selectWithStrategy(
  pool: Question[],
  count: number,
  strategy: PaperGenerationRequest['strategy'],
  history: CandidateHistory,
  difficultyWeights?: { easy: number; medium: number; hard: number },
  rng: () => number = Math.random,
): Question[] {
  const safeCount = Math.max(0, Math.floor(count));
  if (safeCount === 0) return [];
  if (pool.length <= safeCount) {
    return shuffle(pool, rng);
  }

  if (strategy === 'unpracticed_first') {
    const unpracticed = shuffle(
      pool.filter((q) => !history.practicedIds.has(q.id)),
      rng,
    );
    const practiced = shuffle(
      pool.filter((q) => history.practicedIds.has(q.id)),
      rng,
    );
    return [...unpracticed, ...practiced].slice(0, safeCount);
  }

  if (strategy === 'wrong_first') {
    const withWrong = pool
      .filter((q) => (history.wrongWeightByQuestionId.get(q.id) || 0) > 0)
      .sort(
        (a, b) =>
          (history.wrongWeightByQuestionId.get(b.id) || 0) -
          (history.wrongWeightByQuestionId.get(a.id) || 0),
      );
    const others = shuffle(
      pool.filter((q) => !(history.wrongWeightByQuestionId.get(q.id) || 0)),
      rng,
    );
    return [...withWrong, ...others].slice(0, safeCount);
  }

  if (strategy === 'difficulty_balanced') {
    const quotas = allocateDifficultyQuotas(safeCount, difficultyWeights);

    const byDiff: Record<Difficulty, Question[]> = {
      easy: shuffle(pool.filter((q) => q.difficulty === 'easy'), rng),
      medium: shuffle(pool.filter((q) => q.difficulty === 'medium'), rng),
      hard: shuffle(pool.filter((q) => q.difficulty === 'hard'), rng),
    };

    const picked: Question[] = [];
    const pickedIds = new Set<string>();
    for (const diff of ['easy', 'medium', 'hard'] as Difficulty[]) {
      const limit = Math.min(quotas[diff], safeCount - picked.length);
      const take = byDiff[diff].slice(0, Math.max(0, limit));
      for (const q of take) {
        picked.push(q);
        pickedIds.add(q.id);
      }
    }

    // Fill remainder if any difficulty bucket had fewer questions than quota
    if (picked.length < safeCount) {
      const rest = shuffle(
        pool.filter((q) => !pickedIds.has(q.id)),
        rng,
      );
      picked.push(...rest.slice(0, safeCount - picked.length));
    }
    return picked.slice(0, safeCount);
  }

  return shuffle(pool, rng).slice(0, safeCount);
}

export function resolveSections(req: PaperGenerationRequest): {
  explicitSectionsMode: boolean;
  sections: ExamBlueprintSection[];
  durationMinutes: number;
  defaultTitle: string;
} {
  const clampDuration = (val: number | undefined, fallback: number): number => {
    const n = Number(val ?? fallback);
    if (!Number.isFinite(n) || n <= 0) return fallback;
    return Math.max(1, Math.min(360, Math.round(n)));
  };

  // Explicit sections passed (including empty array from deselecting all types or setting all counts to 0)
  if (req.sections !== undefined) {
    const filtered = req.sections
      .map((s) => ({
        ...s,
        count: Math.max(0, Math.min(200, Math.floor(Number(s.count) || 0))),
        scoreEach: Math.max(0.5, Math.min(100, Number(s.scoreEach) || 1)),
      }))
      .filter((s) => s.count > 0);

    return {
      explicitSectionsMode: true,
      sections: filtered,
      durationMinutes: clampDuration(req.durationMinutes, 60),
      defaultTitle:
        req.title ||
        (req.mode === 'mock_exam'
          ? '自定义模拟考试'
          : req.mode === 'type_practice'
            ? '题型专项练习'
            : '章节专项练习'),
    };
  }

  if (req.blueprintId) {
    const bp = BUILTIN_BLUEPRINTS.find((b) => b.id === req.blueprintId);
    if (bp) {
      return {
        explicitSectionsMode: true,
        sections: bp.sections,
        durationMinutes: clampDuration(req.durationMinutes, bp.durationMinutes),
        defaultTitle: req.title || bp.name,
      };
    }
  }

  return {
    explicitSectionsMode: req.mode === 'type_practice',
    sections: [],
    durationMinutes: clampDuration(req.durationMinutes, 45),
    defaultTitle:
      req.title ||
      (req.mode === 'wrong_book'
        ? '错题巩固强化卷'
        : req.mode === 'chapter_practice'
          ? '章节综合练习'
          : '综合练习卷'),
  };
}

export function generatePaper(
  allCourseQuestions: Question[],
  req: PaperGenerationRequest,
  history: CandidateHistory,
  rng: () => number = Math.random,
): GeneratedPaperResult {
  // 1. Filter base pool by bankIds, chapters, onlyUnpracticed, or explicit questionIds
  let pool = allCourseQuestions;

  if (req.questionIds && req.questionIds.length > 0) {
    const allowed = new Set(req.questionIds);
    pool = pool.filter((q) => allowed.has(q.id));
  }
  if (req.bankIds && req.bankIds.length > 0) {
    const banks = new Set(req.bankIds);
    pool = pool.filter((q) => banks.has(q.bankId));
  }
  if (req.chapters && req.chapters.length > 0) {
    const chaps = new Set(req.chapters);
    pool = pool.filter((q) => chaps.has(q.chapter));
  }
  if (req.onlyUnpracticed) {
    pool = pool.filter((q) => !history.practicedIds.has(q.id));
  }

  const { explicitSectionsMode, sections, durationMinutes, defaultTitle } = resolveSections(req);
  const strategy = req.strategy || 'unpracticed_first';
  const warnings: string[] = [];
  const items: GeneratedPaperItem[] = [];
  const sectionSummaries: PaperPreviewResult['sections'] = [];

  if (explicitSectionsMode) {
    if (sections.length === 0) {
      warnings.push('请至少选择一种题型并将题量设为大于 0。');
    } else {
      const usedIds = new Set<string>();
      for (const sec of sections) {
        const availablePool = pool.filter((q) => q.type === sec.type && !usedIds.has(q.id));
        const picked = selectWithStrategy(
          availablePool,
          sec.count,
          strategy,
          history,
          req.difficultyWeights,
          rng,
        );
        if (picked.length < sec.count) {
          warnings.push(
            `${QUESTION_TYPE_LABELS[sec.type]}库存不足：请求 ${sec.count} 题，实际仅找到 ${picked.length} 题，已按最大可用题量组卷。`,
          );
        }
        for (const q of picked) {
          usedIds.add(q.id);
          items.push({
            question: q,
            maxScore: sec.scoreEach > 0 ? sec.scoreEach : q.defaultScore || 1,
          });
        }
        sectionSummaries.push({
          type: sec.type,
          requested: sec.count,
          available: availablePool.length,
          actual: picked.length,
          scoreEach: sec.scoreEach,
        });
      }
    }
  } else {
    // Chapter practice or wrong book practice without explicit type sections
    const limit = req.limit && req.limit > 0 ? Math.min(1000, Math.floor(req.limit)) : Math.min(30, pool.length);
    const effectiveStrategy = req.mode === 'wrong_book' ? 'wrong_first' : strategy;
    const picked = selectWithStrategy(pool, limit, effectiveStrategy, history, req.difficultyWeights, rng);

    // Order picked questions cleanly by question type order
    const typeOrder: QuestionType[] = [
      'true_false',
      'single_choice',
      'multiple_choice',
      'fill_blank',
      'term_definition',
      'short_answer',
      'comprehensive',
    ];
    picked.sort((a, b) => typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type));

    const countsByType = new Map<QuestionType, { avail: number; actual: number; score: number }>();
    for (const q of pool) {
      const cur = countsByType.get(q.type) || { avail: 0, actual: 0, score: q.defaultScore || 1 };
      cur.avail++;
      countsByType.set(q.type, cur);
    }
    for (const q of picked) {
      const score = q.defaultScore > 0 ? q.defaultScore : 1;
      items.push({ question: q, maxScore: score });
      const cur = countsByType.get(q.type);
      if (cur) cur.actual++;
    }
    for (const t of typeOrder) {
      const info = countsByType.get(t);
      if (info && info.actual > 0) {
        sectionSummaries.push({
          type: t,
          requested: info.actual,
          available: info.avail,
          actual: info.actual,
          scoreEach: info.score,
        });
      }
    }
    if (pool.length < limit && req.limit) {
      warnings.push(`当前筛选范围内共有 ${pool.length} 题（少于请求的 ${limit} 题），已全部纳入试卷。`);
    }
  }

  const totalScore = Number(items.reduce((sum, it) => sum + it.maxScore, 0).toFixed(1));
  const totalRequested = explicitSectionsMode
    ? sections.reduce((sum, s) => sum + s.count, 0)
    : req.limit || items.length;

  return {
    items,
    durationMinutes,
    title: req.title || defaultTitle,
    preview: {
      totalRequested,
      totalAvailable: pool.length,
      totalScore,
      warnings,
      sections: sectionSummaries,
    },
  };
}
