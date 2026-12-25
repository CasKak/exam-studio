import { Router } from 'express';
import type { QuestionType, WrongBookStatus } from '@shared/types';
import type { DatabaseContext } from '../db/connection';
import {
  deleteWrongBookEntry,
  getHistoricalWrongStatus,
  importHistoricalSeWrongQuestions,
  listWrongBook,
  updateWrongBookEntry,
} from '../db/repositories';

export function createWrongBookRouter(ctx: DatabaseContext): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const courseId = String(req.query.courseId || '');
    if (!courseId) {
      res.status(400).json({ error: '缺少 courseId 参数。' });
      return;
    }
    const entries = listWrongBook(ctx.db, {
      courseId,
      status: (req.query.status as WrongBookStatus | 'all') || 'active',
      type: req.query.type ? (String(req.query.type) as QuestionType) : undefined,
      chapter: req.query.chapter ? String(req.query.chapter) : undefined,
      sortBy: req.query.sortBy === 'wrong_count' ? 'wrong_count' : 'last_wrong_at',
    });
    const historicalStatus = getHistoricalWrongStatus(ctx.db, courseId);
    res.json({ entries, historicalStatus });
  });

  router.post('/import-historical', (req, res) => {
    const { courseId } = req.body || {};
    if (!courseId) {
      res.status(400).json({ error: '缺少 courseId。' });
      return;
    }
    const result = importHistoricalSeWrongQuestions(ctx.db, String(courseId));
    res.json(result);
  });

  router.patch('/:id', (req, res) => {
    const { note, status } = req.body || {};
    const ok = updateWrongBookEntry(ctx.db, req.params.id, {
      note: note !== undefined ? String(note) : undefined,
      status: status === 'active' || status === 'mastered' ? status : undefined,
    });
    if (!ok) {
      res.status(404).json({ error: '错题记录不存在。' });
      return;
    }
    res.json({ ok: true });
  });

  router.delete('/:id', (req, res) => {
    const ok = deleteWrongBookEntry(ctx.db, req.params.id);
    if (!ok) {
      res.status(404).json({ error: '错题记录不存在。' });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
