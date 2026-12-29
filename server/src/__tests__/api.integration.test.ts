import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp, type AppBundle } from '../app';

describe('ExamStudio End-to-End API Integration', () => {
  let tmpDir: string;
  let bundle: AppBundle;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exam-studio-test-'));
    bundle = createApp({
      dataDir: tmpDir,
      seedDir: path.resolve(process.cwd(), 'seed'),
    });
  });

  afterEach(() => {
    bundle.ctx.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('auto-seeds 858 Software Engineering questions across 7 banks + 66 diagrams on first boot', async () => {
    const coursesRes = await request(bundle.app).get('/api/courses').expect(200);
    expect(coursesRes.body.courses.length).toBe(1);
    const se = coursesRes.body.courses[0];
    expect(se.name).toBe('软件工程');
    expect(se.questionCount).toBe(858);
    expect(se.bankCount).toBe(7);

    // Weighted mock exam blueprints (2026 real-distribution sets 1-2 + Sets 1-6 + dynamic) exposed and runnable end-to-end
    const bpRes = await request(bundle.app).get('/api/sessions/blueprints').expect(200);
    for (const id of [
      'se_exam2026_set1',
      'se_exam2026_set2',
      'se_weighted_set1',
      'se_weighted_set2',
      'se_weighted_set3',
      'se_weighted_set4',
      'se_weighted_set5',
      'se_weighted_set6',
      'se_weighted_dynamic',
    ]) {
      expect(bpRes.body.blueprints.some((b: { id: string }) => b.id === id)).toBe(true);
    }

    const preview2026 = await request(bundle.app)
      .post('/api/sessions/preview')
      .send({ courseId: se.id, mode: 'mock_exam', blueprintId: 'se_exam2026_set1' })
      .expect(200);
    expect(preview2026.body.preview.totalScore).toBe(100);
    expect(preview2026.body.preview.chapterBreakdown.length).toBe(15);

    const previewRes = await request(bundle.app)
      .post('/api/sessions/preview')
      .send({ courseId: se.id, mode: 'mock_exam', blueprintId: 'se_weighted_set1' })
      .expect(200);
    expect(previewRes.body.preview.totalScore).toBe(100);
    expect(previewRes.body.preview.chapterBreakdown.length).toBe(15);

    // Custom chapter-score-weighted generation end-to-end (preview + persisted session)
    const customChReq = {
      courseId: se.id,
      mode: 'mock_exam',
      title: '重点三章 50 分冲刺卷',
      chapterScoreTargets: [
        { chapter: '第 5 章 获取软件需求', targetScore: 11 },
        { chapter: '第 6 章 分析软件需求', targetScore: 14 },
        { chapter: '第 13 章 软件测试', targetScore: 25 },
      ],
      chapterScoreStyle: 'auto',
    };
    const chPreview = await request(bundle.app).post('/api/sessions/preview').send(customChReq).expect(200);
    expect(chPreview.body.preview.totalScore).toBe(50);
    expect(chPreview.body.preview.warnings).toEqual([]);

    const chSess = await request(bundle.app).post('/api/sessions').send(customChReq).expect(201);
    expect(chSess.body.session.maxScore).toBe(50);
    expect(chSess.body.session.items.reduce((s: number, it: { maxScore: number }) => s + it.maxScore, 0)).toBe(50);

    // Retake exact same paper (same question order & exact per-item maxScore)
    const retakeRes = await request(bundle.app)
      .post(`/api/sessions/${chSess.body.session.id}/retake`)
      .expect(201);
    expect(retakeRes.body.session.id).not.toBe(chSess.body.session.id);
    expect(retakeRes.body.session.title).toBe('重点三章 50 分冲刺卷（同卷重考）');
    expect(retakeRes.body.session.maxScore).toBe(50);
    expect(
      retakeRes.body.session.items.map((it: { questionId: string; maxScore: number }) => [it.questionId, it.maxScore]),
    ).toEqual(
      chSess.body.session.items.map((it: { questionId: string; maxScore: number }) => [it.questionId, it.maxScore]),
    );

    // Session history list returns accurate totalCount
    const listRes = await request(bundle.app).get(`/api/sessions?courseId=${se.id}&limit=1`).expect(200);
    expect(listRes.body.sessions.length).toBe(1);
    expect(listRes.body.totalCount).toBe(2);

    const chaptersRes = await request(bundle.app).get(`/api/courses/${se.id}/chapters`).expect(200);
    expect(chaptersRes.body.chapters.length).toBeGreaterThanOrEqual(14);

    // Reference PNG & vector SVG diagrams served from isolated dataDir
    const imgRes = await request(bundle.app).get('/assets/diagrams/se_a14_1.png').expect(200);
    expect(imgRes.headers['content-type']).toContain('image/png');
    expect(imgRes.body.length).toBeGreaterThan(5000);

    const svgRes = await request(bundle.app).get('/assets/diagrams/se_024_stem.svg').expect(200);
    expect(svgRes.headers['content-type']).toContain('image/svg+xml');
    expect(Buffer.from(svgRes.body).toString('utf8')).toContain('<svg');

    // All 296 memory/mastery questions (short_answer + term_definition + fill_blank + multiple_choice + comprehensive) carry 【记忆口诀】
    const hookCheck = bundle.ctx.db
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN explanation LIKE '%【记忆口诀】%' THEN 1 ELSE 0 END) AS with_hook
         FROM questions
         WHERE deleted_at IS NULL
           AND type IN ('short_answer', 'term_definition', 'fill_blank', 'multiple_choice', 'comprehensive')`,
      )
      .get() as { total: number; with_hook: number };
    expect(hookCheck.total).toBe(296);
    expect(hookCheck.with_hook).toBe(296);
  });

  it('supports full lifecycle: create course -> import -> exam -> auto-grade -> wrong-book mastery -> backup', async () => {
    // 1. Create a new course
    const cRes = await request(bundle.app)
      .post('/api/courses')
      .send({ name: '计算机网络', code: 'CN-2026', description: '期末复习' })
      .expect(201);
    const courseId = cRes.body.course.id;

    // 2. Parse Markdown template with AI chatter
    const mdText = `这是 AI 整理的题库：
## 章节：第 1 章 网络体系结构
### [单选题] 容易 | 分值：2
题干：IP 协议位于 TCP/IP 模型的哪一层？
A. 应用层
B. 传输层
C. 网际层
D. 网络接口层
答案：C
解析：IP 属于网际层（网络层）核心协议。

### [填空题] 一般 | 分值：2
题干：TCP 头部最小长度为____字节。
答案：20
同义答案：20/二十
解析：固定首部 20 字节。

### [简答题] 一般 | 分值：6
题干：简述 TCP 与 UDP 的主要区别。
答案：1. TCP 面向连接且可靠传输，UDP 无连接且不可靠。2. TCP 提供流量控制和拥塞控制，UDP 开销小、实时性高。
得分点：连接与可靠性（关键词：面向连接、可靠、无连接；3分）；控制机制与开销（关键词：流量控制、拥塞控制、开销小；3分）
解析：从连接性、可靠性、控制机制和开销对比。`;

    const parseRes = await request(bundle.app)
      .post('/api/import/parse-text')
      .send({ courseId, text: mdText })
      .expect(200);
    expect(parseRes.body.totalDetected).toBe(3);

    // 3. Commit import
    const commitRes = await request(bundle.app)
      .post('/api/import/commit')
      .send({
        courseId,
        newBankName: '计算机网络精编',
        sourceType: 'markdown',
        items: parseRes.body.items,
      })
      .expect(201);
    expect(commitRes.body.insertedCount).toBe(3);

    // 4. Create mixed exam session
    const sessRes = await request(bundle.app)
      .post('/api/sessions')
      .send({
        courseId,
        mode: 'chapter_practice',
        feedbackMode: 'after_submit',
        limit: 10,
      })
      .expect(201);
    const sessionId = sessRes.body.session.id;
    const items = sessRes.body.session.items as Array<{ id: string; question: { type: string } }>;
    expect(items.length).toBe(3);

    const scItem = items.find((i) => i.question.type === 'single_choice')!;
    const fbItem = items.find((i) => i.question.type === 'fill_blank')!;
    const saItem = items.find((i) => i.question.type === 'short_answer')!;

    // Answer: single choice WRONG (A instead of C), fill blank RIGHT via alias ("二十"), short answer GOOD
    await request(bundle.app)
      .patch(`/api/sessions/${sessionId}/progress`)
      .send({ itemId: scItem.id, userAnswer: 'A', elapsedSeconds: 30 })
      .expect(200);
    await request(bundle.app)
      .patch(`/api/sessions/${sessionId}/progress`)
      .send({ itemId: fbItem.id, userAnswer: ['二十'], elapsedSeconds: 60 })
      .expect(200);
    await request(bundle.app)
      .patch(`/api/sessions/${sessionId}/progress`)
      .send({
        itemId: saItem.id,
        userAnswer: 'TCP 是面向连接的可靠协议，具备流量控制和拥塞控制；UDP 是无连接的，开销小、传输延迟低。',
        elapsedSeconds: 120,
      })
      .expect(200);

    // 5. Submit session & verify auto-grading
    const submitRes = await request(bundle.app)
      .post(`/api/sessions/${sessionId}/submit`)
      .send({ elapsedSeconds: 130 })
      .expect(200);
    const submitted = submitRes.body.session;
    expect(submitted.status).toBe('submitted');
    // Objective: 0 (SC wrong) + 2 (FB alias right) = 2
    expect(submitted.objectiveScore).toBe(2);
    // Subjective: should score >= 5 / 6
    expect(submitted.subjectiveScore).toBeGreaterThanOrEqual(5);

    // 6. Verify wrong single-choice question auto-entered wrong_book
    const wbRes = await request(bundle.app)
      .get(`/api/wrong-book?courseId=${courseId}&status=active`)
      .expect(200);
    expect(wbRes.body.entries.length).toBe(1);
    const wbEntry = wbRes.body.entries[0];

    // Save personal note
    await request(bundle.app)
      .patch(`/api/wrong-book/${wbEntry.id}`)
      .send({ note: 'IP 在网际层，TCP 在传输层' })
      .expect(200);

    // 7. Re-practice wrong book twice to trigger automatic mastery (default threshold = 2)
    for (let round = 0; round < 2; round++) {
      const retryRes = await request(bundle.app)
        .post('/api/sessions')
        .send({ courseId, mode: 'wrong_book', feedbackMode: 'instant' })
        .expect(201);
      const retryItem = retryRes.body.session.items[0];
      await request(bundle.app)
        .post(`/api/sessions/${retryRes.body.session.id}/items/${retryItem.id}/grade`)
        .send({ userAnswer: 'C' })
        .expect(200);
    }

    const masteredRes = await request(bundle.app)
      .get(`/api/wrong-book?courseId=${courseId}&status=mastered`)
      .expect(200);
    expect(masteredRes.body.entries.length).toBe(1);
    expect(masteredRes.body.entries[0].note).toBe('IP 在网际层，TCP 在传输层');

    // 8. Full JSON backup export
    const backupRes = await request(bundle.app).get('/api/settings/backup').expect(200);
    const backup = JSON.parse(backupRes.text);
    expect(backup.courses.length).toBe(2);
    expect(backup.questions.length).toBe(861);
  });
});
