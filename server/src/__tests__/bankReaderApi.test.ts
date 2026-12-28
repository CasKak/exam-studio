import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp, type AppBundle } from '../app';

describe('Question Bank Reader API (Facets, Natural Sorting & Filters)', () => {
  let tmpDir: string;
  let bundle: AppBundle;
  let seCourseId: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exam-studio-reader-test-'));
    bundle = createApp({
      dataDir: tmpDir,
      seedDir: path.resolve(process.cwd(), 'seed'),
    });
    const res = await request(bundle.app).get('/api/courses').expect(200);
    seCourseId = res.body.courses[0].id;
  });

  afterEach(() => {
    bundle.ctx.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('returns accurate bank-scoped facets across all 7 built-in banks (total 858 questions, 48 with diagrams)', async () => {
    const allRes = await request(bundle.app)
      .get('/api/questions/facets')
      .query({ courseId: seCourseId })
      .expect(200);
    expect(allRes.body.facets.total).toBe(858);
    expect(allRes.body.facets.withImagesCount).toBe(48);
    expect(allRes.body.facets.wrongCount).toBe(0);
    expect(allRes.body.facets.byType.multiple_choice).toBe(23);

    const suppRes = await request(bundle.app)
      .get('/api/questions/facets')
      .query({ courseId: seCourseId, bankId: 'bank-se-supplement_02_bank' })
      .expect(200);
    expect(suppRes.body.facets.total).toBe(50);
    expect(suppRes.body.facets.withImagesCount).toBe(19);

    const bank2403Res = await request(bundle.app)
      .get('/api/questions/facets')
      .query({ courseId: seCourseId, bankId: 'bank-se-quiz_2403' })
      .expect(200);
    expect(bank2403Res.body.facets.total).toBe(40);
    expect(bank2403Res.body.facets.byType).toEqual({ single_choice: 40 });

    const integratedRes = await request(bundle.app)
      .get('/api/questions/facets')
      .query({ courseId: seCourseId, bankId: 'bank-se-integrated_bank' })
      .expect(200);
    expect(integratedRes.body.facets.total).toBe(421);
    expect(integratedRes.body.facets.byType.multiple_choice).toBe(23);

    const quizRes = await request(bundle.app)
      .get('/api/questions/facets')
      .query({ courseId: seCourseId, bankId: 'bank-se-class_quiz' })
      .expect(200);
    expect(quizRes.body.facets.total).toBe(150);
    expect(quizRes.body.facets.byType).toEqual({
      single_choice: 70,
      fill_blank: 40,
      true_false: 40,
    });
    expect(quizRes.body.facets.wrongCount).toBe(0);
    expect(quizRes.body.facets.withImagesCount).toBe(0);

    const finalRes = await request(bundle.app)
      .get('/api/questions/facets')
      .query({ courseId: seCourseId, bankId: 'bank-se-final_bank' })
      .expect(200);
    expect(finalRes.body.facets.total).toBe(117);
    expect(finalRes.body.facets.withImagesCount).toBe(22);
    expect(finalRes.body.facets.chapters[0].chapter).toContain('第 1 章');
    expect(finalRes.body.facets.chapters[finalRes.body.facets.chapters.length - 1].chapter).toContain('往年');
  });

  it('orders Class Quiz questions identically to the bank order under sortBy=type_no with pageSize=500', async () => {
    const res = await request(bundle.app)
      .get('/api/questions')
      .query({
        courseId: seCourseId,
        bankId: 'bank-se-class_quiz',
        sortBy: 'type_no',
        pageSize: 500,
      })
      .expect(200);

    expect(res.body.total).toBe(150);
    expect(res.body.items.length).toBe(150);

    // 1..70 single_choice Q001..Q070, 71..110 fill_blank Q071..Q110, 111..150 true_false Q111..Q150
    expect(res.body.items[0].externalNo).toBe('Q001');
    expect(res.body.items[0].type).toBe('single_choice');
    expect(res.body.items[69].externalNo).toBe('Q070');
    expect(res.body.items[70].externalNo).toBe('Q071');
    expect(res.body.items[70].type).toBe('fill_blank');
    expect(res.body.items[109].externalNo).toBe('Q110');
    expect(res.body.items[110].externalNo).toBe('Q111');
    expect(res.body.items[110].type).toBe('true_false');
    expect(res.body.items[149].externalNo).toBe('Q150');
  });

  it('sorts chapters numerically under sortBy=chapter_no and natural-sorts externalNo', async () => {
    const res = await request(bundle.app)
      .get('/api/questions')
      .query({
        courseId: seCourseId,
        bankId: 'bank-se-final_bank',
        sortBy: 'chapter_no',
        pageSize: 200,
      })
      .expect(200);

    expect(res.body.total).toBe(117);
    const chaptersInOrder: string[] = [];
    for (const q of res.body.items) {
      if (chaptersInOrder[chaptersInOrder.length - 1] !== q.chapter) {
        chaptersInOrder.push(q.chapter);
      }
    }
    expect(chaptersInOrder[0]).toContain('第 1 章');
    expect(chaptersInOrder[1]).toContain('第 2 章');
    expect(chaptersInOrder).toContain('第 16 章 软件项目管理');
    const idxCh2 = chaptersInOrder.findIndex((c) => c.startsWith('第 2 章'));
    const idxCh10 = chaptersInOrder.findIndex((c) => c.startsWith('第 10 章'));
    const idxCh16 = chaptersInOrder.findIndex((c) => c.startsWith('第 16 章'));
    expect(idxCh10).toBeGreaterThan(idxCh2);
    expect(idxCh16).toBeGreaterThan(idxCh10);
    expect(chaptersInOrder[chaptersInOrder.length - 1]).toContain('往年');

    // Natural external_no sort
    const extRes = await request(bundle.app)
      .get('/api/questions')
      .query({
        courseId: seCourseId,
        sortBy: 'external_no',
        pageSize: 800,
      })
      .expect(200);
    expect(extRes.body.items[0].externalNo).toBe('001');
    const idx103 = extRes.body.items.findIndex((q: { externalNo: string }) => q.externalNo === '103');
    const idxA01 = extRes.body.items.findIndex((q: { externalNo: string }) => q.externalNo === 'A01');
    const idxQ001 = extRes.body.items.findIndex((q: { externalNo: string }) => q.externalNo === 'Q001');
    expect(idx103).toBeGreaterThan(0);
    expect(idxA01).toBeGreaterThan(idx103);
    expect(idxQ001).toBeGreaterThan(idxA01);
  });

  it('supports wrongOnly, hasImages, tag, and option-text search filters', async () => {
    const wrongEmptyRes = await request(bundle.app)
      .get('/api/questions')
      .query({ courseId: seCourseId, wrongOnly: '1', sortBy: 'external_no', pageSize: 50 })
      .expect(200);
    expect(wrongEmptyRes.body.total).toBe(0);

    const imgRes = await request(bundle.app)
      .get('/api/questions')
      .query({ courseId: seCourseId, hasImages: 'true', sortBy: 'external_no', pageSize: 100 })
      .expect(200);
    expect(imgRes.body.total).toBe(48);

    const tagRes = await request(bundle.app)
      .get('/api/questions')
      .query({ courseId: seCourseId, tag: '往年A卷', sortBy: 'external_no', pageSize: 50 })
      .expect(200);
    expect(tagRes.body.total).toBe(14);

    // Search inside option text ("强调完备文档先行" is option A of Q001)
    const searchRes = await request(bundle.app)
      .get('/api/questions')
      .query({ courseId: seCourseId, search: '强调完备文档先行' })
      .expect(200);
    expect(searchRes.body.total).toBe(1);
    expect(searchRes.body.items[0].externalNo).toBe('Q001');

    // Answer a question wrongly via a practice session and verify wrongOnly + wrongBookStatus join
    const q001 = searchRes.body.items[0];
    const wrongAnswer = q001.answer === 'A' ? 'B' : 'A';
    const sessRes = await request(bundle.app)
      .post('/api/sessions')
      .send({
        courseId: seCourseId,
        title: '错题筛选验证卷',
        mode: 'custom',
        feedbackMode: 'instant',
        questionIds: [q001.id],
      })
      .expect(201);
    const itemId = sessRes.body.session.items[0].id;
    await request(bundle.app)
      .post(`/api/sessions/${sessRes.body.session.id}/submit`)
      .send({ answers: { [itemId]: wrongAnswer } })
      .expect(200);

    const wrongRes = await request(bundle.app)
      .get('/api/questions')
      .query({ courseId: seCourseId, wrongOnly: '1', sortBy: 'external_no', pageSize: 50 })
      .expect(200);
    expect(wrongRes.body.total).toBe(1);
    expect(wrongRes.body.items[0].externalNo).toBe('Q001');
    expect(wrongRes.body.items[0].wrongBookStatus).toBe('active');
    expect(wrongRes.body.items[0].wrongCount).toBeGreaterThanOrEqual(1);
  });
});
