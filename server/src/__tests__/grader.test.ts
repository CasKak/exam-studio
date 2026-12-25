import { describe, expect, it } from 'vitest';
import { DEFAULT_APP_SETTINGS, type Question } from '@shared/types';
import { gradeQuestion } from '../engines/grader';

function makeQuestion(partial: Partial<Question>): Question {
  return {
    id: 'q-test',
    courseId: 'c-1',
    bankId: 'b-1',
    externalNo: 'T01',
    chapter: '第 1 章',
    type: 'single_choice',
    difficulty: 'medium',
    defaultScore: 1,
    stem: '测试题干',
    options: [],
    answer: 'A',
    acceptedAliases: [],
    scoringPoints: [],
    explanation: '解析',
    explanationImages: [],
    sourceRef: '',
    tags: [],
    contentHash: 'hash',
    createdAt: '',
    updatedAt: '',
    ...partial,
  };
}

describe('Automatic Grader Engine', () => {
  it('grades single choice and true/false with variant normalization', () => {
    const sc = makeQuestion({
      type: 'single_choice',
      options: [
        { key: 'A', text: '瀑布模型' },
        { key: 'B', text: '敏捷开发' },
      ],
      answer: 'B',
    });
    expect(gradeQuestion(sc, 'b', 1, DEFAULT_APP_SETTINGS).isCorrect).toBe(true);
    expect(gradeQuestion(sc, '敏捷开发', 1, DEFAULT_APP_SETTINGS).isCorrect).toBe(true);
    expect(gradeQuestion(sc, 'A', 1, DEFAULT_APP_SETTINGS).autoScore).toBe(0);

    const tf = makeQuestion({ type: 'true_false', answer: 'A' });
    expect(gradeQuestion(tf, '对', 1, DEFAULT_APP_SETTINGS).isCorrect).toBe(true);
    expect(gradeQuestion(tf, '正确', 1, DEFAULT_APP_SETTINGS).isCorrect).toBe(true);
    expect(gradeQuestion(tf, '错', 1, DEFAULT_APP_SETTINGS).isCorrect).toBe(false);
  });

  it('grades multiple choice with partial credit and strict mode', () => {
    const mc = makeQuestion({
      type: 'multiple_choice',
      answer: ['A', 'B', 'D'],
      defaultScore: 2,
    });

    const full = gradeQuestion(mc, ['D', 'A', 'B'], 2, DEFAULT_APP_SETTINGS);
    expect(full.isCorrect).toBe(true);
    expect(full.autoScore).toBe(2);

    const partial = gradeQuestion(mc, ['A', 'B'], 2, {
      ...DEFAULT_APP_SETTINGS,
      multipleChoicePartialCredit: true,
    });
    expect(partial.isCorrect).toBe(false);
    expect(partial.autoScore).toBeGreaterThan(0);
    expect(partial.autoScore).toBeLessThan(2);

    const wrongOpt = gradeQuestion(mc, ['A', 'C'], 2, DEFAULT_APP_SETTINGS);
    expect(wrongOpt.autoScore).toBe(0);

    const strict = gradeQuestion(mc, ['A', 'B'], 2, {
      ...DEFAULT_APP_SETTINGS,
      multipleChoicePartialCredit: false,
    });
    expect(strict.autoScore).toBe(0);
  });

  it('grades fill-in-the-blank with synonym tolerance and stem suffix overlap tolerance', () => {
    const q1 = makeQuestion({
      type: 'fill_blank',
      stem: '修复软件已经存在的程序缺陷错误，属于____维护。',
      answer: ['纠错性'],
      acceptedAliases: [['纠错性', '改正性']],
    });
    expect(gradeQuestion(q1, ['改正性'], 2, DEFAULT_APP_SETTINGS).isCorrect).toBe(true);
    expect(gradeQuestion(q1, ['改正性维护'], 2, DEFAULT_APP_SETTINGS).isCorrect).toBe(true);

    const q2 = makeQuestion({
      type: 'fill_blank',
      stem: '修改代码后重新执行原有测试用例的测试叫做____测试。',
      answer: ['回归'],
      acceptedAliases: [['回归']],
    });
    // User includes trailing stem word "测试"
    expect(gradeQuestion(q2, ['回归测试'], 2, DEFAULT_APP_SETTINGS).isCorrect).toBe(true);

    const q3 = makeQuestion({
      type: 'fill_blank',
      stem: '圈复杂度又称____复杂度。',
      answer: ['圈'],
      acceptedAliases: [['圈', '环形']],
    });
    expect(gradeQuestion(q3, ['环形'], 1, DEFAULT_APP_SETTINGS).isCorrect).toBe(true);

    const multi = makeQuestion({
      type: 'fill_blank',
      stem: '依次填写____、____。',
      answer: ['可重复级', '已管理级'],
      acceptedAliases: [['可重复级'], ['已管理级']],
    });
    const half = gradeQuestion(multi, ['可重复级', '优化级'], 2, DEFAULT_APP_SETTINGS);
    expect(half.isCorrect).toBe(false);
    expect(half.autoScore).toBe(1);
  });

  it('grades subjective questions offline with point diagnosis, synonyms, and empty guard', () => {
    const sa = makeQuestion({
      type: 'short_answer',
      defaultScore: 6,
      stem: '简述高内聚、低耦合的设计原则及其对软件维护的作用。',
      answer:
        '1. 高内聚指模块内部各元素紧密相关，专注完成单一功能。2. 低耦合指模块间依赖尽可能松散，优先通过清晰接口传递数据。3. 两者共同提高模块独立性，缩小需求变更与缺陷修复的影响范围，降低维护成本。',
      scoringPoints: [
        { label: '高内聚含义', keywords: ['高内聚', '紧密', '单一功能'], weight: 2 },
        { label: '低耦合含义', keywords: ['低耦合', '依赖', '接口'], weight: 2 },
        { label: '提升模块独立性与可维护性', keywords: ['模块独立性', '变更', '维护成本'], weight: 2 },
      ],
    });

    // 1. Full, well-structured answer (with synonyms like 松散耦合)
    const strong = gradeQuestion(
      sa,
      '高内聚是指模块内部元素紧密关联、只负责单一功能；松散耦合指模块间依赖少、通过明确接口交互。高内聚低耦合能增强模块独立性，让需求变更限制在局部，显著降低后续维护成本。',
      6,
      DEFAULT_APP_SETTINGS,
    );
    expect(strong.autoScore).toBeGreaterThanOrEqual(5);
    expect(strong.isCorrect).toBe(true);
    expect(strong.points?.every((p) => p.status === 'hit')).toBe(true);

    // 2. Partial answer missing points 2 & 3
    const partial = gradeQuestion(
      sa,
      '高内聚就是让一个模块内部联系紧密，专门完成单一功能。',
      6,
      DEFAULT_APP_SETTINGS,
    );
    expect(partial.autoScore).toBeGreaterThan(0);
    expect(partial.autoScore).toBeLessThanOrEqual(3);
    expect(partial.points?.some((p) => p.status === 'hit')).toBe(true);
    expect(partial.points?.some((p) => p.status === 'miss')).toBe(true);

    // 3. Empty / meaningless answers score strictly 0
    expect(gradeQuestion(sa, '', 6, DEFAULT_APP_SETTINGS).autoScore).toBe(0);
    expect(gradeQuestion(sa, '不会', 6, DEFAULT_APP_SETTINGS).autoScore).toBe(0);
    expect(gradeQuestion(sa, '略', 6, DEFAULT_APP_SETTINGS).autoScore).toBe(0);
  });

  it('supports synonym equivalence on subjective answers and fallback scoringPoints', () => {
    const q = makeQuestion({
      type: 'term_definition',
      defaultScore: 3,
      stem: '解释需求规格说明书与概要设计。',
      answer: '软件需求规格说明书明确系统做什么，总体设计完成模块划分和接口方案。',
      scoringPoints: [], // Test automatic fallback derivation!
    });
    const res = gradeQuestion(
      q,
      'SRS 规定系统要做什么，概要设计确定软件的模块划分和接口设计方案。',
      3,
      DEFAULT_APP_SETTINGS,
    );
    expect(res.points && res.points.length).toBeGreaterThan(0);
    expect(res.autoScore).toBeGreaterThanOrEqual(2);
    expect(res.isCorrect).toBe(true);
  });
});
