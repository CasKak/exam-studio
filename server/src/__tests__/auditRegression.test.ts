import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { DEFAULT_APP_SETTINGS, type Question } from '@shared/types';
import { createApp, type AppBundle } from '../app';
import { gradeQuestion } from '../engines/grader';
import { generatePaper } from '../engines/paperGenerator';
import {
  computeQuestionContentHash,
  parseJsonTemplate,
  parseMarkdownTemplate,
  parseSpreadsheetTemplate,
} from '../engines/templateParser';

function makeQuestion(partial: Partial<Question>): Question {
  return {
    id: 'q-reg',
    courseId: 'c-1',
    bankId: 'b-1',
    externalNo: 'R01',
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

describe('Audit Report Regression Suite (#01 - #34)', () => {
  let tmpDir: string;
  let bundle: AppBundle;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exam-studio-audit-reg-'));
    bundle = createApp({
      dataDir: tmpDir,
      seedDir: path.resolve(process.cwd(), 'seed'),
    });
  });

  afterEach(() => {
    bundle.ctx.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('#01 rejects empty {} or malformed backups without wiping live database', async () => {
    const before = await request(bundle.app).get('/api/courses').expect(200);
    expect(before.body.courses[0].questionCount).toBe(858);

    // Empty object {}
    await request(bundle.app).post('/api/settings/restore').send({}).expect(422);

    // Missing tables
    await request(bundle.app)
      .post('/api/settings/restore')
      .send({ version: '1.0.0', courses: [], questions: [] })
      .expect(422);

    // Empty 7-table payload without explicit allowEmpty flag
    await request(bundle.app)
      .post('/api/settings/restore')
      .send({
        version: '1.1.0',
        courses: [],
        question_banks: [],
        questions: [],
        exam_sessions: [],
        exam_items: [],
        wrong_book: [],
        app_settings: [],
      })
      .expect(422);

    // Verify original data is 100% intact
    const after = await request(bundle.app).get('/api/courses').expect(200);
    expect(after.body.courses.length).toBe(1);
    expect(after.body.courses[0].questionCount).toBe(858);

    // Valid full backup restores cleanly and creates a rollback copy
    const backupRes = await request(bundle.app).get('/api/settings/backup').expect(200);
    const validBackup = JSON.parse(backupRes.text);
    const restoreRes = await request(bundle.app)
      .post('/api/settings/restore')
      .send(validBackup)
      .expect(200);
    expect(restoreRes.body.restoredCourses).toBe(1);
    expect(restoreRes.body.restoredQuestions).toBe(858);
    expect(restoreRes.body.rollbackBackupPath).toBeTruthy();
  });

  it('#02 Windows launcher uses UTF-8 without BOM and strict CRLF line endings', () => {
    const batPath = path.resolve(process.cwd(), '启动题库网站.bat');
    const buf = fs.readFileSync(batPath);
    const text = buf.toString('utf8');
    expect(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf).toBe(false);
    expect((text.match(/\r\n/g) || []).length).toBeGreaterThan(20);
    expect((text.replace(/\r\n/g, '').match(/\n/g) || []).length).toBe(0);
    // Respects preset EXAM_STUDIO_OPEN_BROWSER and propagates EXIT_CODE (#28)
    expect(text).toContain('if not defined EXAM_STUDIO_OPEN_BROWSER');
    expect(text).toContain('exit /b %EXIT_CODE%');
  });

  it('#03 atomic submit with answers snapshot never loses last keystroke', async () => {
    const courses = (await request(bundle.app).get('/api/courses').expect(200)).body.courses;
    const seId = courses[0].id;
    const qs = (
      await request(bundle.app).get(`/api/questions?courseId=${seId}&search=Q072&pageSize=5`).expect(200)
    ).body.items;
    const q072 = qs.find((q: Question) => q.externalNo === 'Q072')!;

    const sessRes = await request(bundle.app)
      .post('/api/sessions')
      .send({ courseId: seId, mode: 'chapter_practice', questionIds: [q072.id], limit: 1 })
      .expect(201);
    const sess = sessRes.body.session;
    const itemId = sess.items[0].id;

    // Submit directly with final answers snapshot without waiting for PATCH /progress
    const subRes = await request(bundle.app)
      .post(`/api/sessions/${sess.id}/submit`)
      .send({ elapsedSeconds: 3, answers: { [itemId]: ['回归测试'] } })
      .expect(200);
    expect(subRes.body.session.answeredCount).toBe(1);
    expect(subRes.body.session.totalScore).toBe(1);
    expect(subRes.body.session.items[0].isCorrect).toBe(true);
  });

  it('#04 subjective grader passes all 688 reference answers while blocking stem-copy, keyword stuffing, and opposite polarity', () => {
    const seed = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'seed/software_engineering.json'), 'utf8'),
    ) as { questions: Array<Record<string, unknown>> };

    const questions: Question[] = seed.questions.map((q, idx) => ({
      id: `seed-${idx}`,
      courseId: 'c-se',
      bankId: 'b-se',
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

    // 1. All 688 reference answers achieve full score
    for (const q of questions) {
      const res = gradeQuestion(q, q.answer, q.defaultScore, DEFAULT_APP_SETTINGS);
      expect(res.autoScore, `Reference answer failed on ${q.externalNo}`).toBe(q.defaultScore);
      expect(res.isCorrect, `Reference isCorrect failed on ${q.externalNo}`).toBe(true);
    }

    // 2. Across all 98 subjective questions: stem-copy => 0 passing / 0 full; keyword-stuffing => 0 full
    const subjective = questions.filter((q) =>
      ['term_definition', 'short_answer', 'comprehensive'].includes(q.type),
    );
    expect(subjective.length).toBe(208);

    let stemCopyFull = 0;
    let stemCopyPass = 0;
    let keywordStuffFull = 0;
    for (const q of subjective) {
      const stemRes = gradeQuestion(q, q.stem, q.defaultScore, DEFAULT_APP_SETTINGS);
      if (stemRes.autoScore === q.defaultScore) stemCopyFull++;
      if (stemRes.isCorrect) stemCopyPass++;

      const stuffed = q.scoringPoints.flatMap((p) => p.keywords).join(' ');
      const stuffRes = gradeQuestion(q, stuffed, q.defaultScore, DEFAULT_APP_SETTINGS);
      if (stuffRes.autoScore === q.defaultScore) keywordStuffFull++;
    }
    expect(stemCopyFull).toBe(0);
    expect(stemCopyPass).toBe(0);
    expect(keywordStuffFull).toBe(0);

    // 3. Opposite polarity on 024 ("分解平衡" vs "分解不平衡") gets 0 on point 1
    const q024 = questions.find((q) => q.externalNo === '024')!;
    const oppRes = gradeQuestion(q024, '分解平衡', q024.defaultScore, DEFAULT_APP_SETTINGS);
    expect(oppRes.points?.[0].status).toBe('miss');
    expect(oppRes.autoScore).toBe(0);
  });

  it('#05 manual score adjustment syncs wrong_book and session retry matches exact wrong count', async () => {
    const seId = (await request(bundle.app).get('/api/courses').expect(200)).body.courses[0].id;
    const qs = (
      await request(bundle.app).get(`/api/questions?courseId=${seId}&search=A04&pageSize=5`).expect(200)
    ).body.items;
    const a04 = qs.find((q: Question) => q.externalNo === 'A04')!;

    const sess = (
      await request(bundle.app)
        .post('/api/sessions')
        .send({ courseId: seId, mode: 'chapter_practice', questionIds: [a04.id], limit: 1 })
        .expect(201)
    ).body.session;
    const item = sess.items[0];

    // Submit full reference answer -> passes (3/3), NOT in wrong_book
    await request(bundle.app)
      .post(`/api/sessions/${sess.id}/submit`)
      .send({ elapsedSeconds: 20, answers: { [item.id]: a04.answer } })
      .expect(200);
    let wb = (await request(bundle.app).get(`/api/wrong-book?courseId=${seId}&status=active`).expect(200))
      .body.entries;
    expect(wb.length).toBe(0);

    // Manually lower score to 1.5/3 (50% < 60%) -> auto-synced into wrong_book!
    const adjDown = await request(bundle.app)
      .patch(`/api/sessions/${sess.id}/items/${item.id}/score`)
      .send({ finalScore: 1.5 })
      .expect(200);
    expect(adjDown.body.session.items[0].isCorrect).toBe(false);

    wb = (await request(bundle.app).get(`/api/wrong-book?courseId=${seId}&status=active`).expect(200))
      .body.entries;
    expect(wb.length).toBe(1);
    expect(wb[0].questionId).toBe(a04.id);

    // Retry session using explicit questionIds works and includes A04
    const retry = await request(bundle.app)
      .post('/api/sessions')
      .send({ courseId: seId, mode: 'wrong_book', questionIds: [a04.id], limit: 1 })
      .expect(201);
    expect(retry.body.session.items.length).toBe(1);

    // Adjusting score back up to 3/3 removes the falsely created wrong_book entry (no note)
    await request(bundle.app)
      .patch(`/api/sessions/${sess.id}/items/${item.id}/score`)
      .send({ finalScore: 3 })
      .expect(200);
    wb = (await request(bundle.app).get(`/api/wrong-book?courseId=${seId}&status=active`).expect(200))
      .body.entries;
    expect(wb.length).toBe(0);
  });

  it('#06 blocks duplicate grading accumulation and locks submitted sessions against mutation', async () => {
    const seId = (await request(bundle.app).get('/api/courses').expect(200)).body.courses[0].id;
    const q = (
      await request(bundle.app).get(`/api/questions?courseId=${seId}&type=single_choice&pageSize=1`).expect(200)
    ).body.items[0] as Question;
    const wrongAns = q.answer === 'A' ? 'B' : 'A';

    const sess = (
      await request(bundle.app)
        .post('/api/sessions')
        .send({ courseId: seId, mode: 'chapter_practice', feedbackMode: 'instant', questionIds: [q.id], limit: 1 })
        .expect(201)
    ).body.session;
    const itemId = sess.items[0].id;

    // Grade same item twice with wrong answer -> wrongCount must stay 1, not 2
    await request(bundle.app)
      .post(`/api/sessions/${sess.id}/items/${itemId}/grade`)
      .send({ userAnswer: wrongAns })
      .expect(200);
    await request(bundle.app)
      .post(`/api/sessions/${sess.id}/items/${itemId}/grade`)
      .send({ userAnswer: wrongAns })
      .expect(200);

    const wb = (await request(bundle.app).get(`/api/wrong-book?courseId=${seId}&status=active`).expect(200))
      .body.entries;
    expect(wb.length).toBe(1);
    expect(wb[0].wrongCount).toBe(1);

    // Monotonic elapsed time check & submit
    await request(bundle.app)
      .patch(`/api/sessions/${sess.id}/progress`)
      .send({ elapsedSeconds: 65 })
      .expect(200);
    await request(bundle.app)
      .post(`/api/sessions/${sess.id}/submit`)
      .send({ elapsedSeconds: 10 })
      .expect(200);

    const submitted = (await request(bundle.app).get(`/api/sessions/${sess.id}`).expect(200)).body.session;
    expect(submitted.elapsedSeconds).toBe(65);

    // Submitted session rejects subsequent progress edits and re-grading with 409
    await request(bundle.app)
      .patch(`/api/sessions/${sess.id}/progress`)
      .send({ itemId, userAnswer: q.answer, elapsedSeconds: 4 })
      .expect(409);
    await request(bundle.app)
      .post(`/api/sessions/${sess.id}/items/${itemId}/grade`)
      .send({ userAnswer: q.answer })
      .expect(409);
  });

  it('#07 freezes historical session snapshots against bank edits and soft-deletes referenced questions', async () => {
    const cRes = await request(bundle.app)
      .post('/api/courses')
      .send({ name: '快照测试课' })
      .expect(201);
    const courseId = cRes.body.course.id;

    const qRes = await request(bundle.app)
      .post('/api/questions')
      .send({
        courseId,
        type: 'single_choice',
        stem: '原始题干内容',
        options: [
          { key: 'A', text: '选项甲' },
          { key: 'B', text: '选项乙' },
        ],
        answer: 'A',
      })
      .expect(201);
    const qId = qRes.body.question.id;

    const sess = (
      await request(bundle.app)
        .post('/api/sessions')
        .send({ courseId, mode: 'chapter_practice', questionIds: [qId], limit: 1 })
        .expect(201)
    ).body.session;

    await request(bundle.app)
      .post(`/api/sessions/${sess.id}/submit`)
      .send({ elapsedSeconds: 5, answers: { [sess.items[0].id]: 'A' } })
      .expect(200);

    // Edit question in bank
    await request(bundle.app)
      .patch(`/api/questions/${qId}`)
      .send({ stem: '被篡改后的题干', answer: 'B' })
      .expect(200);

    // Historical session still preserves original stem and answer!
    const afterEdit = (await request(bundle.app).get(`/api/sessions/${sess.id}`).expect(200)).body.session;
    expect(afterEdit.items[0].question.stem).toBe('原始题干内容');
    expect(afterEdit.items[0].question.answer).toBe('A');

    // Delete referenced question -> soft-deleted; hidden from bank, preserved in historical session
    const delRes = await request(bundle.app).delete(`/api/questions/${qId}`).expect(200);
    expect(delRes.body.softDeleted).toBe(true);

    const bankList = (await request(bundle.app).get(`/api/questions?courseId=${courseId}`).expect(200)).body;
    expect(bankList.total).toBe(0);

    const afterDelete = (await request(bundle.app).get(`/api/sessions/${sess.id}`).expect(200)).body.session;
    expect(afterDelete.items.length).toBe(1);
    expect(afterDelete.items[0].question.stem).toBe('原始题干内容');
  });

  it('#08 & #16 full 858-question Markdown and JSON export round-trips lose 0 questions and 0 diagrams', async () => {
    const seId = (await request(bundle.app).get('/api/courses').expect(200)).body.courses[0].id;

    // 1. Full Markdown round-trip (858/858 questions)
    const mdExport = await request(bundle.app)
      .get(`/api/questions/export?courseId=${seId}&format=markdown`)
      .expect(200);
    const mdParsed = parseMarkdownTemplate(mdExport.text, new Set());
    expect(mdParsed.totalDetected).toBe(858);
    expect(mdParsed.items.filter((i) => i.warnings.length > 0).map((i) => ({ no: i.externalNo, w: i.warnings }))).toEqual([]);
    expect(mdParsed.validCount).toBe(858);
    const mdDiagrams = mdParsed.items.reduce((sum, it) => sum + (it.explanationImages?.length || 0), 0);
    expect(mdDiagrams).toBe(55);

    // 2. Full JSON export -> import into isolated course preserves all 858 questions + 55 explanationImages + empty acceptedAliases
    const jsonExport = await request(bundle.app)
      .get(`/api/questions/export?courseId=${seId}&format=json`)
      .expect(200);
    const newCourse = (
      await request(bundle.app).post('/api/courses').send({ name: '往返测试课' }).expect(201)
    ).body.course;

    const jsonParsed = parseJsonTemplate(jsonExport.text, new Set());
    expect(jsonParsed.totalDetected).toBe(858);
    expect(jsonParsed.validCount).toBe(858);

    const commitRes = await request(bundle.app)
      .post('/api/import/commit')
      .send({
        courseId: newCourse.id,
        newBankName: 'JSON导入包',
        sourceType: 'json',
        items: jsonParsed.items,
      })
      .expect(201);
    expect(commitRes.body.insertedCount).toBe(858);

    const reExport = await request(bundle.app)
      .get(`/api/questions/export?courseId=${newCourse.id}&format=json`)
      .expect(200);
    const reQuestions = JSON.parse(reExport.text).questions as Question[];
    expect(reQuestions.length).toBe(858);
    const totalImages = reQuestions.reduce((s, q) => s + q.explanationImages.length, 0);
    expect(totalImages).toBe(55);
    const scEmptyAliases = reQuestions.filter((q) => q.type === 'single_choice').every((q) => q.acceptedAliases.length === 0);
    expect(scEmptyAliases).toBe(true);
  });

  it('#10 & #11 blocks invalid questions and preserves 6-option multiple choice losslessly', async () => {
    const course = (await request(bundle.app).post('/api/courses').send({ name: '校验课' }).expect(201))
      .body.course;

    // Invalid single choice (answer D with only A, B) rejected on single create & batch commit
    await request(bundle.app)
      .post('/api/questions')
      .send({
        courseId: course.id,
        type: 'single_choice',
        stem: '非法单选',
        options: [
          { key: 'A', text: '1' },
          { key: 'B', text: '2' },
        ],
        answer: 'D',
      })
      .expect(400);

    // Missing fill_blank answer rejected on commit
    await request(bundle.app)
      .post('/api/import/commit')
      .send({
        courseId: course.id,
        items: [
          {
            tempId: 'd1',
            chapter: '第 1 章',
            type: 'fill_blank',
            difficulty: 'easy',
            defaultScore: 1,
            stem: '空答案填空____',
            options: [],
            answer: [],
            acceptedAliases: [],
            scoringPoints: [],
            explanation: '',
            sourceRef: '',
            tags: [],
            warnings: ['填空题答案不能为空'],
          },
        ],
      })
      .expect(422);

    // 6-option multiple choice A..F persists and updates without dropping E, F
    const mcRes = await request(bundle.app)
      .post('/api/questions')
      .send({
        courseId: course.id,
        type: 'multiple_choice',
        stem: '六选项多选题',
        options: [
          { key: 'A', text: '一' },
          { key: 'B', text: '二' },
          { key: 'C', text: '三' },
          { key: 'D', text: '四' },
          { key: 'E', text: '五' },
          { key: 'F', text: '六' },
        ],
        answer: ['A', 'E'],
      })
      .expect(201);
    expect(mcRes.body.question.options.length).toBe(6);

    const upd = await request(bundle.app)
      .patch(`/api/questions/${mcRes.body.question.id}`)
      .send({ options: mcRes.body.question.options, answer: ['A', 'E'] })
      .expect(200);
    expect(upd.body.question.options.map((o: { key: string }) => o.key)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
  });

  it('#12, #20, #21 fixes numeric/operator fill-blank, suffix boundary, and partial rounding cap', () => {
    // #12 decimals, negatives, inequalities
    const qDec = makeQuestion({ type: 'fill_blank', stem: '值为____', answer: ['0.5'] });
    expect(gradeQuestion(qDec, ['05'], 1, DEFAULT_APP_SETTINGS).isCorrect).toBe(false);
    expect(gradeQuestion(qDec, ['0.50'], 1, DEFAULT_APP_SETTINGS).isCorrect).toBe(true);

    const qNeg = makeQuestion({ type: 'fill_blank', stem: '结果为____', answer: ['-1'] });
    expect(gradeQuestion(qNeg, ['1'], 1, DEFAULT_APP_SETTINGS).isCorrect).toBe(false);
    expect(gradeQuestion(qNeg, ['-1'], 1, DEFAULT_APP_SETTINGS).isCorrect).toBe(true);

    const qCmp = makeQuestion({ type: 'fill_blank', stem: '条件为____', answer: ['N<=10'] });
    expect(gradeQuestion(qCmp, ['N>=10'], 1, DEFAULT_APP_SETTINGS).isCorrect).toBe(false);
    expect(gradeQuestion(qCmp, ['n <= 10'], 1, DEFAULT_APP_SETTINGS).isCorrect).toBe(true);
    expect(gradeQuestion(qCmp, ['N≤10'], 1, DEFAULT_APP_SETTINGS).isCorrect).toBe(true);

    // #20 reject partial suffix "回归测" while keeping "回归测试"
    const qSuf = makeQuestion({
      type: 'fill_blank',
      stem: '重新执行原有测试用例的测试叫____测试。',
      answer: ['回归'],
      acceptedAliases: [['回归']],
    });
    expect(gradeQuestion(qSuf, ['回归测'], 1, DEFAULT_APP_SETTINGS).isCorrect).toBe(false);
    expect(gradeQuestion(qSuf, ['回归测试'], 1, DEFAULT_APP_SETTINGS).isCorrect).toBe(true);

    // #21 partial multi-blank never displays full score while marked incorrect
    const q4 = makeQuestion({
      type: 'fill_blank',
      stem: '____ ____ ____ ____',
      answer: ['A', 'B', 'C', 'D'],
    });
    const res4 = gradeQuestion(q4, ['A', 'B', 'C', 'X'], 1, DEFAULT_APP_SETTINGS);
    expect(res4.isCorrect).toBe(false);
    expect(res4.autoScore).toBeLessThan(1);

    const q2 = makeQuestion({
      type: 'fill_blank',
      stem: '____ ____',
      answer: ['A', 'B'],
    });
    const res2 = gradeQuestion(q2, ['A', 'X'], 0.5, DEFAULT_APP_SETTINGS);
    expect(res2.isCorrect).toBe(false);
    expect(res2.autoScore).toBe(0);
  });

  it('#13 enforces cross-course bank ownership on question create and bank delete', async () => {
    const seCourse = (await request(bundle.app).get('/api/courses').expect(200)).body.courses[0];
    const seBanks = (await request(bundle.app).get(`/api/courses/${seCourse.id}/banks`).expect(200))
      .body.banks;
    const otherCourse = (
      await request(bundle.app).post('/api/courses').send({ name: '另一门课' }).expect(201)
    ).body.course;

    // Creating a question in otherCourse with seCourse's bankId must be rejected (400)
    await request(bundle.app)
      .post('/api/questions')
      .send({
        courseId: otherCourse.id,
        bankId: seBanks[0].id,
        type: 'true_false',
        stem: '跨课越权题',
        answer: 'A',
      })
      .expect(400);

    // Deleting seCourse's bank via otherCourse route must return 404
    await request(bundle.app)
      .delete(`/api/courses/${otherCourse.id}/banks/${seBanks[0].id}`)
      .expect(404);
  });

  it('#14 isolates llmApiKey from GET settings and backup exports, and rejects cross-site origins', async () => {
    await request(bundle.app)
      .patch('/api/settings')
      .send({ llmApiKey: 'sk-test-secret-do-not-leak', llmRegradeEnabled: true })
      .expect(200);

    const getRes = await request(bundle.app).get('/api/settings').expect(200);
    expect(getRes.body.settings.llmApiKey).toBe('');
    expect(getRes.body.settings.hasLlmApiKey).toBe(true);

    const backupRes = await request(bundle.app).get('/api/settings/backup').expect(200);
    expect(backupRes.text).not.toContain('sk-test-secret-do-not-leak');

    // Cross-site origin rejected with 403
    await request(bundle.app)
      .get('/api/settings')
      .set('Origin', 'https://evil.example.com')
      .expect(403);
  });

  it('#15 enforces server deadline on timed mock exams', async () => {
    const seId = (await request(bundle.app).get('/api/courses').expect(200)).body.courses[0].id;
    const q = (
      await request(bundle.app).get(`/api/questions?courseId=${seId}&type=true_false&pageSize=1`).expect(200)
    ).body.items[0] as Question;

    const sess = (
      await request(bundle.app)
        .post('/api/sessions')
        .send({
          courseId: seId,
          mode: 'mock_exam',
          durationMinutes: 1,
          questionIds: [q.id],
          sections: [{ type: 'true_false', count: 1, scoreEach: 1 }],
        })
        .expect(201)
    ).body.session;
    expect(sess.deadlineAt).toBeTruthy();

    // Simulate expired deadline in DB (5 seconds past deadline)
    const pastIso = new Date(Date.now() - 5000).toISOString();
    bundle.ctx.db.prepare('UPDATE exam_sessions SET deadline_at = ? WHERE id = ?').run(pastIso, sess.id);

    // Late answer write must be rejected (409)
    await request(bundle.app)
      .patch(`/api/sessions/${sess.id}/progress`)
      .send({ itemId: sess.items[0].id, userAnswer: q.answer })
      .expect(409);

    // Late answer passed in submit must be ignored (0 score)
    const sub = await request(bundle.app)
      .post(`/api/sessions/${sess.id}/submit`)
      .send({ elapsedSeconds: 62, answers: { [sess.items[0].id]: q.answer } })
      .expect(200);
    expect(sub.body.session.totalScore).toBe(0);
  });

  it('#22 & #23 blocks empty section configs and uses exact Hamilton quotas for difficulty_balanced', () => {
    const pool: Question[] = Array.from({ length: 12 }, (_, i) =>
      makeQuestion({
        id: `q-${i}`,
        type: 'single_choice',
        difficulty: i < 6 ? 'easy' : 'medium',
      }),
    );
    const emptyHist = { practicedIds: new Set<string>(), wrongWeightByQuestionId: new Map<string, number>() };

    // #22 Empty sections returns 0 questions (never 30)
    const emptyRes = generatePaper(
      pool,
      { courseId: 'c-1', mode: 'type_practice', sections: [] },
      emptyHist,
    );
    expect(emptyRes.items.length).toBe(0);
    expect(emptyRes.preview.totalRequested).toBe(0);

    // #23 50/50/0 requesting 1 and 3 questions returns exact count (never 2 or 4)
    for (const reqCount of [1, 3, 5, 7]) {
      const res = generatePaper(
        pool,
        {
          courseId: 'c-1',
          mode: 'type_practice',
          sections: [{ type: 'single_choice', count: reqCount, scoreEach: 1 }],
          strategy: 'difficulty_balanced',
          difficultyWeights: { easy: 50, medium: 50, hard: 0 },
        },
        emptyHist,
      );
      expect(res.items.length).toBe(reqCount);
      expect(new Set(res.items.map((x) => x.question.id)).size).toBe(reqCount);
    }
  });

  it('#24, #25, #26 handles nested fences, epilogues, semicolons, option-aware hashes, [null] JSON, 15MB+ upload, and GBK CSV', async () => {
    // #24 epilogue & semicolon scoring points & nested fence
    const trickyMd = `好的，整理如下：
\`\`\`markdown
## 章节：第 1 章
### [填空题] 容易 | 分值：1
题干：DNS 端口是____
答案：53

### [简答题] 一般 | 分值：2
题干：写出伪代码流程
\`\`\`text
if x > 0:
    send()
\`\`\`
答案：发送数据
得分点：发送（关键词：流量；窗口,确认；2分）
\`\`\`
祝复习顺利！`;
    const pRes = parseMarkdownTemplate(trickyMd, new Set());
    expect(pRes.totalDetected).toBe(2);
    expect(pRes.items[0].answer).toEqual(['53']);
    expect(pRes.items[1].scoringPoints.length).toBe(1);
    expect(pRes.items[1].scoringPoints[0].keywords).toEqual(['流量', '窗口', '确认']);
    expect(pRes.items[1].scoringPoints[0].weight).toBe(2);

    // #25 Option-aware & punctuation-normalized duplicate fingerprint
    const h1 = computeQuestionContentHash('single_choice', '下列哪项正确？', 'A', [
      { key: 'A', text: '2+2=4' },
      { key: 'B', text: '2+2=5' },
    ]);
    const h2 = computeQuestionContentHash('single_choice', '下列哪项正确？', 'A', [
      { key: 'A', text: '1+1=2' },
      { key: 'B', text: '1+1=3' },
    ]);
    const h3 = computeQuestionContentHash('single_choice', '下列哪项正确?', 'A', [
      { key: 'A', text: '2+2=4' },
      { key: 'B', text: '2+2=5' },
    ]);
    expect(h1).not.toBe(h2);
    expect(h1).toBe(h3);

    // #26 [null] JSON does not return 500
    const seId = (await request(bundle.app).get('/api/courses').expect(200)).body.courses[0].id;
    const nullJsonRes = await request(bundle.app)
      .post('/api/import/parse-file')
      .field('courseId', seId)
      .attach('file', Buffer.from('[null]', 'utf8'), 'bad.json')
      .expect(200);
    expect(nullJsonRes.body.totalDetected).toBe(0);
    expect(nullJsonRes.body.globalWarnings.length).toBeGreaterThan(0);

    // #26 > 15 MiB file returns 413 (not 500)
    const oversized = Buffer.alloc(15 * 1024 * 1024 + 10, 'a');
    await request(bundle.app)
      .post('/api/import/parse-file')
      .field('courseId', seId)
      .attach('file', oversized, 'huge.md')
      .expect(413);

    // #26 corrupted fake .xlsx returns explicit corrupt workbook warning
    const corruptXlsx = parseSpreadsheetTemplate(Buffer.from('not an excel file'), 'fake.xlsx', new Set());
    expect(corruptXlsx.globalWarnings[0]).toContain('不是有效的 Excel 工作簿');
  });

  it('#29 reports degraded health when seed is missing on an empty database', async () => {
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exam-studio-noseed-'));
    const emptyBundle = createApp({
      dataDir: emptyDir,
      seedDir: path.join(emptyDir, 'nonexistent-seed'),
    });
    try {
      const health = await request(emptyBundle.app).get('/api/health').expect(503);
      expect(health.body.status).toBe('degraded');
      expect(health.body.seedStatus).toBe('missing_seed');
    } finally {
      emptyBundle.ctx.close();
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }
  });

  it('#33 saveSessionProgress returns lightweight response instead of full session payload', async () => {
    const seId = (await request(bundle.app).get('/api/courses').expect(200)).body.courses[0].id;
    const sess = (
      await request(bundle.app)
        .post('/api/sessions')
        .send({ courseId: seId, mode: 'chapter_practice', limit: 808 })
        .expect(201)
    ).body.session;
    expect(sess.items.length).toBe(808);

    const progRes = await request(bundle.app)
      .patch(`/api/sessions/${sess.id}/progress`)
      .send({ itemId: sess.items[0].id, flagged: true, elapsedSeconds: 5 })
      .expect(200);
    expect(progRes.text.length).toBeLessThan(500);
    expect(progRes.body.progress.ok).toBe(true);
    expect(progRes.body.progress.flagged).toBe(true);
  });

  it('#34 syncBuiltinSeedUpdates upgrades legacy v1.1.0 database (267 -> 858) idempotently, updates existing stems/diagrams in-place, and preserves user data', async () => {
    // Simulate a legacy v1.0.5 / seed v1.1.0 database that only has class_quiz + final_bank (without diagrams on 024) + a custom user course
    const legacyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exam-studio-legacy-upgrade-'));
    const fullSeedDir = path.resolve(process.cwd(), 'seed');
    const legacySeedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exam-studio-legacy-seed-'));
    try {
      const fullSeed = JSON.parse(fs.readFileSync(path.join(fullSeedDir, 'software_engineering.json'), 'utf8'));
      const newBankKeys = ['integrated_bank', 'quiz_2403', 'term_defs_bank', 'memo_short_bank', 'supplement_02_bank'];
      const legacySeed = {
        ...fullSeed,
        version: '1.1.0',
        banks: fullSeed.banks.filter((b: { key: string }) => !newBankKeys.includes(b.key)),
        questions: fullSeed.questions
          .filter((q: { bankKey: string }) => !newBankKeys.includes(q.bankKey))
          .map((q: Record<string, unknown>) =>
            q.externalNo === '024' ? { ...q, stem: '旧版无图纯文字题干' } : q,
          ),
      };
      fs.writeFileSync(path.join(legacySeedDir, 'software_engineering.json'), JSON.stringify(legacySeed), 'utf8');

      // Boot on legacy 267-question seed and create user data + grab original Q024 id
      const v1Bundle = createApp({ dataDir: legacyDir, seedDir: legacySeedDir });
      const beforeCourses = (await request(v1Bundle.app).get('/api/courses').expect(200)).body.courses;
      expect(beforeCourses[0].questionCount).toBe(267);
      expect(beforeCourses[0].bankCount).toBe(2);
      const q024Before = (
        await request(v1Bundle.app)
          .get('/api/questions')
          .query({ courseId: 'course-se-2026', search: '旧版无图纯文字题干' })
          .expect(200)
      ).body.items[0];
      expect(q024Before.externalNo).toBe('024');
      await request(v1Bundle.app).post('/api/courses').send({ name: '用户自定义课程' }).expect(201);
      v1Bundle.ctx.close();

      // Re-open same dataDir with new v1.6.0 seed -> auto-merges new banks AND updates 024 in-place keeping its original id
      const v2Bundle = createApp({ dataDir: legacyDir, seedDir: fullSeedDir });
      const afterCourses = (await request(v2Bundle.app).get('/api/courses').expect(200)).body.courses;
      expect(afterCourses.length).toBe(2);
      const upgradedSe = afterCourses.find((c: { id: string }) => c.id === 'course-se-2026');
      expect(upgradedSe.questionCount).toBe(858);
      expect(upgradedSe.bankCount).toBe(7);

      const q024After = (
        await request(v2Bundle.app)
          .get(`/api/questions/${q024Before.id}`)
          .expect(200)
      ).body.question;
      expect(q024After.id).toBe(q024Before.id);
      expect(q024After.stem).toContain('/assets/diagrams/se_024_stem.svg');
      expect(q024After.answer).toContain('/assets/diagrams/se_024_1.png');
      v2Bundle.ctx.close();

      // Re-open again -> idempotent, still 858
      const v3Bundle = createApp({ dataDir: legacyDir, seedDir: fullSeedDir });
      const againCourses = (await request(v3Bundle.app).get('/api/courses').expect(200)).body.courses;
      const seAgain = againCourses.find((c: { id: string }) => c.id === 'course-se-2026');
      expect(seAgain.questionCount).toBe(858);
      expect(seAgain.bankCount).toBe(7);
      v3Bundle.ctx.close();
    } finally {
      try { fs.rmSync(legacyDir, { recursive: true, force: true }); } catch { /* ignore Windows WAL handle lag */ }
      try { fs.rmSync(legacySeedDir, { recursive: true, force: true }); } catch { /* ignore */ }
    }
  });
});
