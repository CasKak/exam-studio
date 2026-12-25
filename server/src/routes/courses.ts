import { Router } from 'express';
import type { DatabaseContext } from '../db/connection';
import {
  createBank,
  createCourse,
  deleteBank,
  deleteCourse,
  getChapterStats,
  getCourseById,
  listBanks,
  listCourseSummaries,
  updateCourse,
} from '../db/repositories';

export function createCoursesRouter(ctx: DatabaseContext): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const courses = listCourseSummaries(ctx.db);
    res.json({ courses });
  });

  router.post('/', (req, res) => {
    const { name, code, description, color } = req.body || {};
    if (!name || !String(name).trim()) {
      res.status(400).json({ error: '课程名称不能为空。' });
      return;
    }
    const course = createCourse(ctx.db, {
      name: String(name),
      code: code ? String(code) : '',
      description: description ? String(description) : '',
      color: color ? String(color) : '#2563EB',
    });
    res.status(201).json({ course });
  });

  router.patch('/:id', (req, res) => {
    const { name, code, description, color } = req.body || {};
    const updated = updateCourse(ctx.db, req.params.id, {
      name: name !== undefined ? String(name) : undefined,
      code: code !== undefined ? String(code) : undefined,
      description: description !== undefined ? String(description) : undefined,
      color: color !== undefined ? String(color) : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: '课程不存在。' });
      return;
    }
    res.json({ course: updated });
  });

  router.delete('/:id', (req, res) => {
    const ok = deleteCourse(ctx.db, req.params.id);
    if (!ok) {
      res.status(404).json({ error: '课程不存在。' });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/:id/banks', (req, res) => {
    const course = getCourseById(ctx.db, req.params.id);
    if (!course) {
      res.status(404).json({ error: '课程不存在。' });
      return;
    }
    const banks = listBanks(ctx.db, req.params.id);
    res.json({ banks });
  });

  router.post('/:id/banks', (req, res) => {
    const course = getCourseById(ctx.db, req.params.id);
    if (!course) {
      res.status(404).json({ error: '课程不存在。' });
      return;
    }
    const { name, description } = req.body || {};
    if (!name || !String(name).trim()) {
      res.status(400).json({ error: '题库包名称不能为空。' });
      return;
    }
    const bank = createBank(ctx.db, {
      courseId: req.params.id,
      name: String(name),
      description: description ? String(description) : '',
      sourceType: 'manual',
    });
    res.status(201).json({ bank });
  });

  router.delete('/:courseId/banks/:bankId', (req, res) => {
    const ok = deleteBank(ctx.db, req.params.courseId, req.params.bankId);
    if (!ok) {
      res.status(404).json({ error: '该课程下不存在指定题库包。' });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/:id/chapters', (req, res) => {
    const course = getCourseById(ctx.db, req.params.id);
    if (!course) {
      res.status(404).json({ error: '课程不存在。' });
      return;
    }
    const chapters = getChapterStats(ctx.db, req.params.id);
    res.json({ chapters });
  });

  return router;
}
