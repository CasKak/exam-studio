import { Router } from 'express';
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  type Difficulty,
  type Question,
  type QuestionSortBy,
  type QuestionType,
} from '@shared/types';
import type { DatabaseContext } from '../db/connection';
import {
  createQuestion,
  deleteQuestion,
  getAllCourseQuestions,
  getQuestionById,
  getQuestionFacets,
  listQuestions,
  updateQuestion,
} from '../db/repositories';
import { deriveFallbackScoringPoints } from '../engines/grader';

function questionsToMarkdown(questions: Question[]): string {
  const byChapter = new Map<string, Question[]>();
  for (const q of questions) {
    const ch = q.chapter || '未分章节';
    const arr = byChapter.get(ch) || [];
    arr.push(q);
    byChapter.set(ch, arr);
  }

  const lines: string[] = [];
  for (const [chapter, list] of byChapter.entries()) {
    lines.push(`## 章节：${chapter}`, '');
    for (const q of list) {
      const typeLabel = q.subType || QUESTION_TYPE_LABELS[q.type];
      const diffLabel = DIFFICULTY_LABELS[q.difficulty];
      const meta = [`[${typeLabel}] ${diffLabel}`, `分值：${q.defaultScore}`];
      if (q.externalNo) meta.push(`题号：${q.externalNo}`);
      if (q.sourceRef) meta.push(`来源：${q.sourceRef}`);
      lines.push(`### ${meta.join(' | ')}`);
      lines.push(`题干：${q.stem}`);
      if (q.type === 'single_choice' || q.type === 'multiple_choice') {
        for (const opt of q.options) {
          lines.push(`${opt.key}. ${opt.text}`);
        }
      }
      if (q.type === 'true_false') {
        lines.push(`答案：${q.answer === 'A' ? '对' : '错'}`);
      } else if (Array.isArray(q.answer)) {
        lines.push(`答案：${q.type === 'multiple_choice' ? q.answer.join('') : q.answer.join('；')}`);
      } else {
        lines.push(`答案：${q.answer}`);
      }
      if (q.type === 'fill_blank' && q.acceptedAliases.length > 0) {
        lines.push(`同义答案：${q.acceptedAliases.map((g) => g.join('/')).join('；')}`);
      }
      if (q.scoringPoints.length > 0) {
        const pts = q.scoringPoints
          .map((p) => `${p.label}（关键词：${p.keywords.join('、')}；${p.weight}分）`)
          .join('；');
        lines.push(`得分点：${pts}`);
      }
      if (q.explanation) {
        lines.push(`解析：${q.explanation}`);
      }
      if (q.explanationImages.length > 0) {
        lines.push(`配图：${q.explanationImages.join('；')}`);
      }
      if (q.tags.length > 0) {
        lines.push(`标签：${q.tags.join('、')}`);
      }
      lines.push('');
    }
  }
  return lines.join('\n');
}

export function createQuestionsRouter(ctx: DatabaseContext): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const courseId = String(req.query.courseId || '');
    if (!courseId) {
      res.status(400).json({ error: '缺少 courseId 参数。' });
      return;
    }
    const rawSortBy = req.query.sortBy ? String(req.query.sortBy) : undefined;
    const validSortBy: QuestionSortBy | undefined =
      rawSortBy === 'type_no' ||
      rawSortBy === 'chapter_no' ||
      rawSortBy === 'external_no' ||
      rawSortBy === 'created_desc'
        ? rawSortBy
        : undefined;

    const result = listQuestions(ctx.db, {
      courseId,
      bankId: req.query.bankId ? String(req.query.bankId) : undefined,
      chapter: req.query.chapter ? String(req.query.chapter) : undefined,
      type: req.query.type ? (String(req.query.type) as QuestionType) : undefined,
      difficulty: req.query.difficulty ? (String(req.query.difficulty) as Difficulty) : undefined,
      tag: req.query.tag ? String(req.query.tag) : undefined,
      wrongOnly: req.query.wrongOnly === 'true' || req.query.wrongOnly === '1',
      hasImages: req.query.hasImages === 'true' || req.query.hasImages === '1',
      search: req.query.search ? String(req.query.search) : undefined,
      sortBy: validSortBy,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 30,
    });
    res.json(result);
  });

  router.get('/facets', (req, res) => {
    const courseId = String(req.query.courseId || '');
    if (!courseId) {
      res.status(400).json({ error: '缺少 courseId 参数。' });
      return;
    }
    const bankId = req.query.bankId ? String(req.query.bankId) : undefined;
    const facets = getQuestionFacets(ctx.db, courseId, bankId);
    res.json({ facets });
  });

  router.get('/export', (req, res) => {
    const courseId = String(req.query.courseId || '');
    const bankId = req.query.bankId ? String(req.query.bankId) : undefined;
    const format = String(req.query.format || 'json').toLowerCase();
    if (!courseId) {
      res.status(400).json({ error: '缺少 courseId 参数。' });
      return;
    }
    let questions = getAllCourseQuestions(ctx.db, courseId);
    if (bankId) {
      questions = questions.filter((q) => q.bankId === bankId);
    }

    if (format === 'markdown' || format === 'md') {
      const md = questionsToMarkdown(questions);
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="question-bank.md"');
      res.send(md);
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="question-bank.json"');
    res.send(
      JSON.stringify(
        {
          version: '1.1.0',
          scope: 'question_bank_export',
          exportedAt: new Date().toISOString(),
          count: questions.length,
          questions,
        },
        null,
        2,
      ),
    );
  });

  router.get('/:id', (req, res) => {
    const q = getQuestionById(ctx.db, req.params.id);
    if (!q) {
      res.status(404).json({ error: '题目不存在。' });
      return;
    }
    res.json({ question: q });
  });

  router.post('/', (req, res) => {
    const body = req.body || {};
    if (!body.courseId || !body.stem || !body.type) {
      res.status(400).json({ error: '课程、题型与题干为必填项。' });
      return;
    }
    let scoringPoints = Array.isArray(body.scoringPoints) ? body.scoringPoints : [];
    const ansText = Array.isArray(body.answer) ? body.answer.join('\n') : String(body.answer || '');
    if (
      scoringPoints.length === 0 &&
      ['term_definition', 'short_answer', 'comprehensive'].includes(body.type) &&
      ansText.trim()
    ) {
      scoringPoints = deriveFallbackScoringPoints(ansText, Number(body.defaultScore) || 5);
    }

    const question = createQuestion(ctx.db, {
      courseId: String(body.courseId),
      bankId: body.bankId ? String(body.bankId) : '',
      externalNo: String(body.externalNo || ''),
      chapter: String(body.chapter || '未分章节'),
      type: body.type as QuestionType,
      subType: body.subType ? String(body.subType) : undefined,
      difficulty: (body.difficulty as Difficulty) || 'medium',
      defaultScore: Number(body.defaultScore) || 1,
      stem: String(body.stem),
      options: Array.isArray(body.options) ? body.options : [],
      answer: body.answer ?? '',
      acceptedAliases: Array.isArray(body.acceptedAliases) ? body.acceptedAliases : [],
      scoringPoints,
      explanation: String(body.explanation || ''),
      explanationImages: Array.isArray(body.explanationImages) ? body.explanationImages : [],
      sourceRef: String(body.sourceRef || ''),
      tags: Array.isArray(body.tags) ? body.tags : [],
    });
    res.status(201).json({ question });
  });

  router.patch('/:id', (req, res) => {
    const body = req.body || {};
    const updated = updateQuestion(ctx.db, req.params.id, {
      bankId: body.bankId,
      externalNo: body.externalNo,
      chapter: body.chapter,
      type: body.type,
      subType: body.subType,
      difficulty: body.difficulty,
      defaultScore: body.defaultScore !== undefined ? Number(body.defaultScore) : undefined,
      stem: body.stem,
      options: body.options,
      answer: body.answer,
      acceptedAliases: body.acceptedAliases,
      scoringPoints: body.scoringPoints,
      explanation: body.explanation,
      explanationImages: body.explanationImages,
      sourceRef: body.sourceRef,
      tags: body.tags,
    });
    if (!updated) {
      res.status(404).json({ error: '题目不存在。' });
      return;
    }
    res.json({ question: updated });
  });

  router.delete('/:id', (req, res) => {
    const result = deleteQuestion(ctx.db, req.params.id);
    if (!result.deleted) {
      res.status(404).json({ error: '题目不存在。' });
      return;
    }
    res.json({ ok: true, softDeleted: result.softDeleted });
  });

  return router;
}
