import { Router } from 'express';
import type { PaperGenerationRequest } from '@shared/types';
import type { DatabaseContext } from '../db/connection';
import {
  adjustExamItemScore,
  countExamSessions,
  createExamSession,
  deleteExamSession,
  getAllCourseQuestions,
  getAppSettings,
  getCandidateHistory,
  getExamSessionDetail,
  gradeSingleExamItem,
  listExamSessions,
  listWrongBook,
  saveExamItemProgress,
  submitExamSession,
} from '../db/repositories';
import { getPublicBlueprints, generatePaper } from '../engines/paperGenerator';
import { regradeWithLLM } from '../engines/grader';

export function createSessionsRouter(ctx: DatabaseContext): Router {
  const router = Router();

  router.get('/blueprints', (_req, res) => {
    res.json({ blueprints: getPublicBlueprints() });
  });

  router.post('/preview', (req, res) => {
    const body = (req.body || {}) as PaperGenerationRequest;
    if (!body.courseId) {
      res.status(400).json({ error: '缺少 courseId。' });
      return;
    }

    let pool = getAllCourseQuestions(ctx.db, body.courseId);
    if (body.mode === 'wrong_book' && (!body.questionIds || body.questionIds.length === 0)) {
      const wrongEntries = listWrongBook(ctx.db, { courseId: body.courseId, status: 'active' });
      const wrongIds = new Set(
        body.wrongBookIds?.length
          ? wrongEntries.filter((w) => body.wrongBookIds!.includes(w.id)).map((w) => w.questionId)
          : wrongEntries.map((w) => w.questionId),
      );
      pool = pool.filter((q) => wrongIds.has(q.id));
    }

    const history = getCandidateHistory(ctx.db, body.courseId);
    const generated = generatePaper(pool, body, history);
    res.json({ preview: generated.preview });
  });

  router.get('/', (req, res) => {
    const courseId = String(req.query.courseId || '');
    if (!courseId) {
      res.status(400).json({ error: '缺少 courseId 参数。' });
      return;
    }
    const limit = req.query.limit ? Number(req.query.limit) : 25;
    const sessions = listExamSessions(ctx.db, courseId, limit);
    const totalCount = countExamSessions(ctx.db, courseId);
    res.json({ sessions, totalCount });
  });

  router.post('/', (req, res) => {
    const body = (req.body || {}) as PaperGenerationRequest;
    if (!body.courseId || !body.mode) {
      res.status(400).json({ error: '缺少 courseId 或组卷模式 mode。' });
      return;
    }

    let pool = getAllCourseQuestions(ctx.db, body.courseId);
    if (body.mode === 'wrong_book' && (!body.questionIds || body.questionIds.length === 0)) {
      const wrongEntries = listWrongBook(ctx.db, { courseId: body.courseId, status: 'active' });
      const wrongIds = new Set(
        body.wrongBookIds?.length
          ? wrongEntries.filter((w) => body.wrongBookIds!.includes(w.id)).map((w) => w.questionId)
          : wrongEntries.map((w) => w.questionId),
      );
      pool = pool.filter((q) => wrongIds.has(q.id));
    }

    const history = getCandidateHistory(ctx.db, body.courseId);
    const generated = generatePaper(pool, body, history);

    if (generated.items.length === 0) {
      res.status(400).json({ error: '当前筛选条件下没有可用题目，请放宽条件或先导入题库。' });
      return;
    }

    const session = createExamSession(ctx.db, {
      courseId: body.courseId,
      title: generated.title,
      mode: body.mode,
      feedbackMode: body.feedbackMode || (body.mode === 'mock_exam' ? 'after_submit' : 'instant'),
      blueprintId: body.blueprintId,
      durationMinutes: generated.durationMinutes,
      items: generated.items,
    });

    res.status(201).json({ session, warnings: generated.preview.warnings });
  });

  router.get('/:id', (req, res) => {
    const session = getExamSessionDetail(ctx.db, req.params.id);
    if (!session) {
      res.status(404).json({ error: '试卷会话不存在。' });
      return;
    }
    res.json({ session });
  });

  router.patch('/:id/progress', (req, res) => {
    const { itemId, userAnswer, flagged, elapsedSeconds } = req.body || {};
    const progress = saveExamItemProgress(ctx.db, req.params.id, {
      itemId,
      userAnswer,
      flagged,
      elapsedSeconds,
    });
    if (!progress) {
      res.status(404).json({ error: '试卷会话不存在。' });
      return;
    }
    res.json({ progress });
  });

  router.post('/:id/items/:itemId/grade', (req, res) => {
    const { userAnswer } = req.body || {};
    const session = gradeSingleExamItem(ctx.db, req.params.id, req.params.itemId, userAnswer);
    if (!session) {
      res.status(404).json({ error: '题目或会话不存在。' });
      return;
    }
    res.json({ session });
  });

  router.post('/:id/submit', (req, res) => {
    const { elapsedSeconds, answers } = req.body || {};
    const safeAnswers =
      answers && typeof answers === 'object' && !Array.isArray(answers)
        ? (answers as Record<string, string | string[] | null>)
        : undefined;
    const session = submitExamSession(ctx.db, req.params.id, {
      elapsedSeconds,
      answers: safeAnswers,
    });
    if (!session) {
      res.status(404).json({ error: '试卷会话不存在。' });
      return;
    }
    res.json({ session });
  });

  router.patch('/:id/items/:itemId/score', (req, res) => {
    const { finalScore } = req.body || {};
    if (finalScore === undefined || !Number.isFinite(Number(finalScore))) {
      res.status(400).json({ error: '请提供合法的分值。' });
      return;
    }
    const session = adjustExamItemScore(ctx.db, req.params.id, req.params.itemId, Number(finalScore));
    if (!session) {
      res.status(404).json({ error: '题目或会话不存在。' });
      return;
    }
    res.json({ session });
  });

  router.post('/:id/items/:itemId/llm-regrade', async (req, res, next) => {
    try {
      const detail = getExamSessionDetail(ctx.db, req.params.id);
      if (!detail) {
        res.status(404).json({ error: '试卷会话不存在。' });
        return;
      }
      const item = detail.items.find((i) => i.id === req.params.itemId);
      if (!item || !item.question) {
        res.status(404).json({ error: '题目不存在。' });
        return;
      }
      const settings = getAppSettings(ctx.db);
      const llmRes = await regradeWithLLM(item.question, item.userAnswer, item.maxScore, settings);
      const updated = adjustExamItemScore(ctx.db, req.params.id, req.params.itemId, llmRes.score, {
        llmScore: llmRes.score,
        llmFeedback: llmRes.feedback,
      });
      res.json({ session: updated, llmResult: llmRes });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/retake', (req, res) => {
    const orig = getExamSessionDetail(ctx.db, req.params.id);
    if (!orig) {
      res.status(404).json({ error: '历史试卷会话不存在。' });
      return;
    }

    const liveById = new Map(getAllCourseQuestions(ctx.db, orig.courseId).map((q) => [q.id, q]));
    const items = orig.items
      .map((it) => {
        const question = liveById.get(it.questionId) || it.question;
        if (!question) return null;
        return { question, maxScore: it.maxScore };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (items.length === 0) {
      res.status(400).json({ error: '原试卷中的题目已不存在，无法同卷重考。' });
      return;
    }

    const baseTitle = orig.title.replace(/（同卷重考）$/, '').trim();
    const session = createExamSession(ctx.db, {
      courseId: orig.courseId,
      title: `${baseTitle}（同卷重考）`,
      mode: orig.mode,
      feedbackMode: orig.feedbackMode,
      blueprintId: orig.blueprintId,
      durationMinutes: orig.durationMinutes,
      items,
    });

    res.status(201).json({ session });
  });

  router.delete('/:id', (req, res) => {
    const ok = deleteExamSession(ctx.db, req.params.id);
    if (!ok) {
      res.status(404).json({ error: '试卷会话不存在。' });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
