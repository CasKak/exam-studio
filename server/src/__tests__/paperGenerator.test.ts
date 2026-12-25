import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { Question } from '@shared/types';
import { generatePaper } from '../engines/paperGenerator';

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
        sections: [{ type: 'term_definition', count: 20, scoreEach: 3 }],
      },
      emptyHistory,
    );

    expect(paper.items.length).toBe(5);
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
});
