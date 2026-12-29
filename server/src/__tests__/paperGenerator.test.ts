import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { Question } from '@shared/types';
import { SE_2026_CHAPTER_WEIGHTS, generatePaper } from '../engines/paperGenerator';

function loadSeedQuestions(): Question[] {
  const seedPath = path.resolve(process.cwd(), 'seed/software_engineering.json');
  const raw = JSON.parse(fs.readFileSync(seedPath, 'utf-8')) as {
    questions: Array<Record<string, unknown>>;
  };
  return raw.questions.map((q, idx) => ({
    id: `seed-${idx + 1}`,
    courseId: 'course-se-2026',
    bankId: `bank-${q.bankKey}`,
    externalNo: String(q.externalNo),
    chapter: String(q.chapter),
    type: q.type as Question['type'],
    subType: (q.subType as string | undefined) || undefined,
    difficulty: q.difficulty as Question['difficulty'],
    defaultScore: Number(q.defaultScore),
    stem: String(q.stem),
    options: (q.options as Question['options']) || [],
    answer: q.answer as Question['answer'],
    acceptedAliases: (q.acceptedAliases as string[][]) || [],
    scoringPoints: (q.scoringPoints as Question['scoringPoints']) || [],
    explanation: String(q.explanation || ''),
    explanationImages: (q.explanationImages as string[]) || [],
    sourceRef: String(q.sourceRef || ''),
    tags: (q.tags as string[]) || [],
    contentHash: String(q.contentHash),
    createdAt: '',
    updatedAt: '',
  }));
}

describe('Paper Generator Engine', () => {
  const seedQuestions = loadSeedQuestions();
  const emptyHistory = { practicedIds: new Set<string>(), wrongWeightByQuestionId: new Map<string, number>() };

  it('generates standard Software Engineering A-paper (100 points, 35 questions)', () => {
    const paper = generatePaper(
      seedQuestions,
      {
        courseId: 'course-se-2026',
        mode: 'mock_exam',
        blueprintId: 'se_final_a',
      },
      emptyHistory,
    );

    expect(paper.items.length).toBe(35);
    expect(paper.preview.totalScore).toBe(100);
    expect(paper.durationMinutes).toBe(120);
    expect(paper.preview.warnings.length).toBe(0);
  });

  it('generates fast objective quiz paper (100 points, 70 questions)', () => {
    const paper = generatePaper(
      seedQuestions,
      {
        courseId: 'course-se-2026',
        mode: 'mock_exam',
        blueprintId: 'se_quiz_fast',
      },
      emptyHistory,
    );

    expect(paper.items.length).toBe(70);
    expect(paper.preview.totalScore).toBe(100);
    expect(paper.durationMinutes).toBe(45);
  });

  it('gracefully degrades and warns when requested count exceeds available pool', () => {
    const paper = generatePaper(
      seedQuestions,
      {
        courseId: 'course-se-2026',
        mode: 'type_practice',
        sections: [{ type: 'term_definition', count: 80, scoreEach: 3 }],
      },
      emptyHistory,
    );

    expect(paper.items.length).toBe(59);
    expect(paper.preview.warnings.length).toBe(1);
    expect(paper.preview.warnings[0]).toContain('库存不足');
  });

  it('prioritizes unpracticed questions under unpracticed_first strategy', () => {
    const termQuestions = seedQuestions.filter((q) => q.type === 'term_definition');
    const practiced = new Set(termQuestions.slice(0, 3).map((q) => q.id));

    const paper = generatePaper(
      termQuestions,
      {
        courseId: 'course-se-2026',
        mode: 'type_practice',
        sections: [{ type: 'term_definition', count: 2, scoreEach: 3 }],
        strategy: 'unpracticed_first',
      },
      { practicedIds: practiced, wrongWeightByQuestionId: new Map() },
    );

    expect(paper.items.length).toBe(2);
    expect(paper.items.every((it) => !practiced.has(it.question.id))).toBe(true);
  });

  it('generates all 6 curated 16-chapter weighted mock sets with exact 100-point chapter distribution and zero subjective overlap', () => {
    const expectedWeights = new Map(
      SE_2026_CHAPTER_WEIGHTS.filter((w) => w.score > 0).map((w) => [w.chapter, w.score]),
    );

    const setIds = [
      'se_weighted_set1',
      'se_weighted_set2',
      'se_weighted_set3',
      'se_weighted_set4',
      'se_weighted_set5',
      'se_weighted_set6',
    ] as const;
    const seenSubjective = new Set<string>();

    for (const id of setIds) {
      const paper = generatePaper(
        seedQuestions,
        {
          courseId: 'course-se-2026',
          mode: 'mock_exam',
          blueprintId: id,
        },
        emptyHistory,
      );

      expect(paper.preview.totalScore).toBe(100);
      expect(paper.preview.warnings).toEqual([]);
      expect(paper.durationMinutes).toBe(120);

      // Verify exact chapter score breakdown (15 non-zero chapters; Ch 11 = 0)
      const actualMap = new Map(
        (paper.preview.chapterBreakdown || []).map((c) => [c.chapter, c.score]),
      );
      expect(actualMap.has('第 11 章 软件实现基础')).toBe(false);
      expect(actualMap.size).toBe(expectedWeights.size);
      for (const [chapter, score] of expectedWeights.entries()) {
        expect(actualMap.get(chapter)).toBe(score);
      }

      // Verify zero subjective overlap across the 3 curated sets
      for (const it of paper.items) {
        if (['term_definition', 'short_answer', 'comprehensive'].includes(it.question.type)) {
          expect(seenSubjective.has(it.question.externalNo)).toBe(false);
          seenSubjective.add(it.question.externalNo);
        }
      }
    }
  });

  it('generates 2026 real-exam-distribution sets (SC 20 / FB 10 / TF 10 / SA+COMP 60, 0 term_definition) with exact 16-chapter weights and zero subjective overlap', () => {
    const expectedWeights = new Map(
      SE_2026_CHAPTER_WEIGHTS.filter((w) => w.score > 0).map((w) => [w.chapter, w.score]),
    );
    const seenSubjective = new Set<string>();

    for (const id of ['se_exam2026_set1', 'se_exam2026_set2'] as const) {
      const paper = generatePaper(
        seedQuestions,
        { courseId: 'course-se-2026', mode: 'mock_exam', blueprintId: id },
        emptyHistory,
      );

      expect(paper.preview.totalScore).toBe(100);
      expect(paper.preview.warnings).toEqual([]);
      expect(paper.durationMinutes).toBe(120);

      const typeScores = new Map(paper.preview.sections.map((s) => [s.type, s.totalScore]));
      expect(typeScores.get('single_choice')).toBe(20);
      expect(typeScores.get('fill_blank')).toBe(10);
      expect(typeScores.get('true_false')).toBe(10);
      expect(typeScores.get('term_definition') || 0).toBe(0);
      expect(typeScores.get('short_answer')).toBe(25);
      expect(typeScores.get('comprehensive')).toBe(35);

      const compScores = paper.items
        .filter((it) => it.question.type === 'comprehensive')
        .map((it) => it.maxScore);
      expect(compScores).toEqual([5, 5, 5, 10, 10]);

      const actualMap = new Map(
        (paper.preview.chapterBreakdown || []).map((c) => [c.chapter, c.score]),
      );
      expect(actualMap.has('第 11 章 软件实现基础')).toBe(false);
      expect(actualMap.size).toBe(expectedWeights.size);
      for (const [chapter, score] of expectedWeights.entries()) {
        expect(actualMap.get(chapter)).toBe(score);
      }

      for (const it of paper.items) {
        if (['term_definition', 'short_answer', 'comprehensive'].includes(it.question.type)) {
          expect(seenSubjective.has(it.question.externalNo)).toBe(false);
          seenSubjective.add(it.question.externalNo);
        }
      }
    }
  });

  it('generates dynamic 16-chapter weighted random mock papers hitting exact 100-point weights and 2026 type distribution across repeated draws', () => {
    const expectedWeights = new Map(
      SE_2026_CHAPTER_WEIGHTS.filter((w) => w.score > 0).map((w) => [w.chapter, w.score]),
    );

    for (let trial = 0; trial < 5; trial++) {
      let seed = 1000 + trial * 97;
      const rng = () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
      };
      const paper = generatePaper(
        seedQuestions,
        {
          courseId: 'course-se-2026',
          mode: 'mock_exam',
          blueprintId: 'se_weighted_dynamic',
          strategy: 'random',
        },
        emptyHistory,
        rng,
      );

      expect(paper.preview.totalScore).toBe(100);
      expect(paper.preview.warnings).toEqual([]);
      const typeScores = new Map(paper.preview.sections.map((s) => [s.type, s.totalScore]));
      expect(typeScores.get('single_choice')).toBe(20);
      expect(typeScores.get('fill_blank')).toBe(10);
      expect(typeScores.get('true_false')).toBe(10);
      expect(typeScores.get('term_definition') || 0).toBe(0);
      expect(typeScores.get('short_answer')).toBe(25);
      expect(typeScores.get('comprehensive')).toBe(35);

      const compScores = paper.items
        .filter((it) => it.question.type === 'comprehensive')
        .map((it) => it.maxScore);
      expect(compScores).toEqual([5, 5, 5, 10, 10]);

      const actualMap = new Map(
        (paper.preview.chapterBreakdown || []).map((c) => [c.chapter, c.score]),
      );
      expect(actualMap.has('第 11 章 软件实现基础')).toBe(false);
      for (const [chapter, score] of expectedWeights.entries()) {
        expect(actualMap.get(chapter)).toBe(score);
      }
    }
  });

  it('generates custom chapter-score-weighted papers hitting exact arbitrary chapter scores across styles', () => {
    const targets = SE_2026_CHAPTER_WEIGHTS.map((w) => ({ chapter: w.chapter, targetScore: w.score }));

    // 1. Auto style on full 16-chapter 100-point weights
    const autoPaper = generatePaper(
      seedQuestions,
      {
        courseId: 'course-se-2026',
        mode: 'mock_exam',
        chapterScoreTargets: targets,
        chapterScoreStyle: 'auto',
      },
      emptyHistory,
    );
    expect(autoPaper.preview.totalScore).toBe(100);
    expect(autoPaper.preview.warnings).toEqual([]);
    const autoMap = new Map((autoPaper.preview.chapterBreakdown || []).map((c) => [c.chapter, c.score]));
    for (const w of SE_2026_CHAPTER_WEIGHTS.filter((x) => x.score > 0)) {
      expect(autoMap.get(w.chapter)).toBe(w.score);
    }
    expect(autoMap.has('第 11 章 软件实现基础')).toBe(false);

    // 2. Objective-only focused 30-point quiz (Ch 3: 10, Ch 6: 10, Ch 13: 10)
    const objOnly = generatePaper(
      seedQuestions,
      {
        courseId: 'course-se-2026',
        mode: 'mock_exam',
        chapterScoreTargets: [
          { chapter: '第 3 章 软件过程模型和开发方法', targetScore: 10 },
          { chapter: '第 6 章 分析软件需求', targetScore: 10 },
          { chapter: '第 13 章 软件测试', targetScore: 10 },
        ],
        chapterScoreStyle: 'objective_only',
      },
      emptyHistory,
    );
    expect(objOnly.preview.totalScore).toBe(30);
    expect(objOnly.preview.warnings).toEqual([]);
    expect(
      objOnly.items.every((it) =>
        ['single_choice', 'multiple_choice', 'true_false', 'fill_blank'].includes(it.question.type),
      ),
    ).toBe(true);

    // 3. Subjective-first 50-point sprint (Ch 5: 15, Ch 6: 15, Ch 13: 20)
    const subjFirst = generatePaper(
      seedQuestions,
      {
        courseId: 'course-se-2026',
        mode: 'mock_exam',
        chapterScoreTargets: [
          { chapter: '第 5 章 获取软件需求', targetScore: 15 },
          { chapter: '第 6 章 分析软件需求', targetScore: 15 },
          { chapter: '第 13 章 软件测试', targetScore: 20 },
        ],
        chapterScoreStyle: 'subjective_first',
      },
      emptyHistory,
    );
    expect(subjFirst.preview.totalScore).toBe(50);
    expect(subjFirst.preview.warnings).toEqual([]);
    expect(
      subjFirst.items.some((it) =>
        ['term_definition', 'short_answer', 'comprehensive'].includes(it.question.type),
      ),
    ).toBe(true);

    // 4. Shortfall warning when a chapter has insufficient inventory (Ch 14 has 3 questions, cannot reach 50 pts)
    const shortfall = generatePaper(
      seedQuestions,
      {
        courseId: 'course-se-2026',
        mode: 'mock_exam',
        chapterScoreTargets: [{ chapter: '第 14 章 软件部署', targetScore: 50 }],
      },
      emptyHistory,
    );
    expect(shortfall.preview.warnings.length).toBe(1);
    expect(shortfall.preview.warnings[0]).toContain('库存不足');
    expect(shortfall.preview.chapterBreakdown?.[0]).toMatchObject({
      chapter: '第 14 章 软件部署',
      targetScore: 50,
    });
    expect((shortfall.preview.chapterBreakdown?.[0].score || 0) < 50).toBe(true);
  });
});
