import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_APP_SETTINGS,
  SUBJECTIVE_TYPES,
  type AppSettings,
  type ChapterStat,
  type Course,
  type CourseMindMap,
  type CourseSummary,
  type Difficulty,
  type ExamItem,
  type ExamSession,
  type ExamSessionDetail,
  type FeedbackMode,
  type GradingDetail,
  type MindMapMasteryStatus,
  type MindMapNode,
  type MindMapNodeState,
  type ParsedQuestionDraft,
  type Question,
  type QuestionBank,
  type QuestionFacets,
  type QuestionOption,
  type QuestionSortBy,
  type QuestionType,
  type SaveProgressResult,
  type ScoringPoint,
  type SessionMode,
  type WrongBookEntry,
  type WrongBookStatus,
} from '@shared/types';
import { createSchema, runInTransaction } from './connection';
import { gradeQuestion } from '../engines/grader';
import { computeQuestionContentHash } from '../engines/templateParser';
import {
  HttpValidationError,
  sanitizeExplanationImages,
  validateBackupPayload,
  validateQuestionInput,
} from '../engines/validator';
import type { CandidateHistory, GeneratedPaperItem } from '../engines/paperGenerator';

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface RawQuestionRow {
  id: string;
  course_id: string;
  bank_id: string;
  bank_name?: string;
  external_no: string;
  chapter: string;
  type: QuestionType;
  sub_type: string | null;
  difficulty: Difficulty;
  default_score: number;
  stem: string;
  options_json: string;
  answer_json: string;
  accepted_aliases_json: string;
  scoring_points_json: string;
  explanation: string;
  explanation_images_json: string;
  source_ref: string;
  tags_json: string;
  content_hash: string;
  created_at: string;
  updated_at: string;
  wrong_book_status?: WrongBookStatus | null;
  wrong_count?: number | null;
}

function mapQuestionRow(row: RawQuestionRow): Question {
  return {
    id: row.id,
    courseId: row.course_id,
    bankId: row.bank_id,
    bankName: row.bank_name,
    externalNo: row.external_no || '',
    chapter: row.chapter || '未分章节',
    type: row.type,
    subType: row.sub_type || undefined,
    difficulty: row.difficulty,
    defaultScore: Number(row.default_score) || 1,
    stem: row.stem,
    options: safeJsonParse<QuestionOption[]>(row.options_json, []),
    answer: safeJsonParse<string | string[]>(row.answer_json, ''),
    acceptedAliases: safeJsonParse<string[][]>(row.accepted_aliases_json, []),
    scoringPoints: safeJsonParse<ScoringPoint[]>(row.scoring_points_json, []),
    explanation: row.explanation || '',
    explanationImages: safeJsonParse<string[]>(row.explanation_images_json, []),
    sourceRef: row.source_ref || '',
    tags: safeJsonParse<string[]>(row.tags_json, []),
    contentHash: row.content_hash,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    wrongBookStatus: row.wrong_book_status ?? null,
    wrongCount: row.wrong_count ? Number(row.wrong_count) : 0,
  };
}

// ============================================================
// Settings (with secret isolation for llmApiKey)
// ============================================================

function readStoredLlmSecret(db: DatabaseSync): string {
  const secretRow = db.prepare('SELECT value_json FROM app_settings WHERE key = ?').get('llm_secret') as
    | { value_json: string }
    | undefined;
  if (secretRow) {
    const parsed = safeJsonParse<{ llmApiKey?: string }>(secretRow.value_json, {});
    if (typeof parsed.llmApiKey === 'string') return parsed.llmApiKey;
  }
  return '';
}

/**
 * Public settings safe to return to the browser UI (never leaks raw llmApiKey).
 */
export function getPublicAppSettings(db: DatabaseSync): AppSettings {
  const row = db.prepare('SELECT value_json FROM app_settings WHERE key = ?').get('settings') as
    | { value_json: string }
    | undefined;
  const stored = safeJsonParse<Partial<AppSettings>>(row?.value_json, {});
  const secret = readStoredLlmSecret(db);
  return {
    ...DEFAULT_APP_SETTINGS,
    ...stored,
    llmApiKey: '',
    hasLlmApiKey: Boolean(secret.trim()),
  };
}

/**
 * Internal settings including stored llmApiKey — ONLY for server-side outbound LLM calls.
 */
export function getAppSettings(db: DatabaseSync): AppSettings {
  const pub = getPublicAppSettings(db);
  return {
    ...pub,
    llmApiKey: readStoredLlmSecret(db),
  };
}

export function updateAppSettings(db: DatabaseSync, patch: Partial<AppSettings>): AppSettings {
  const current = getPublicAppSettings(db);
  const now = new Date().toISOString();

  const theme =
    patch.theme === 'light' || patch.theme === 'dark' || patch.theme === 'system'
      ? patch.theme
      : current.theme;

  const publicNext = {
    theme,
    multipleChoicePartialCredit:
      patch.multipleChoicePartialCredit !== undefined
        ? Boolean(patch.multipleChoicePartialCredit)
        : current.multipleChoicePartialCredit,
    subjectivePassRatio: Math.max(
      0.1,
      Math.min(1, Number(patch.subjectivePassRatio ?? current.subjectivePassRatio) || 0.6),
    ),
    wrongMasteryThreshold: Math.max(
      1,
      Math.min(10, Math.round(Number(patch.wrongMasteryThreshold ?? current.wrongMasteryThreshold) || 2)),
    ),
    llmRegradeEnabled:
      patch.llmRegradeEnabled !== undefined ? Boolean(patch.llmRegradeEnabled) : current.llmRegradeEnabled,
    llmBaseUrl:
      patch.llmBaseUrl !== undefined ? String(patch.llmBaseUrl).trim() : current.llmBaseUrl,
    llmModel:
      patch.llmModel !== undefined ? String(patch.llmModel).trim() : current.llmModel,
  };

  runInTransaction(db, () => {
    db.prepare('INSERT OR REPLACE INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)').run(
      'settings',
      JSON.stringify(publicNext),
      now,
    );

    if (patch.clearLlmApiKey === true) {
      db.prepare('DELETE FROM app_settings WHERE key = ?').run('llm_secret');
    } else if (typeof patch.llmApiKey === 'string' && patch.llmApiKey.trim().length > 0) {
      db.prepare('INSERT OR REPLACE INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)').run(
        'llm_secret',
        JSON.stringify({ llmApiKey: patch.llmApiKey.trim() }),
        now,
      );
    }
  });

  return getPublicAppSettings(db);
}

// ============================================================
// Courses & Banks
// ============================================================

export function listCourseSummaries(db: DatabaseSync): CourseSummary[] {
  const rows = db
    .prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM questions q WHERE q.course_id = c.id AND q.deleted_at IS NULL) AS question_count,
        (SELECT COUNT(*) FROM question_banks b WHERE b.course_id = c.id) AS bank_count,
        (SELECT COUNT(DISTINCT ei.question_id)
           FROM exam_items ei
           JOIN exam_sessions es ON es.id = ei.session_id
          WHERE es.course_id = c.id AND ei.is_graded = 1) AS practiced_count,
        (SELECT COUNT(*) FROM wrong_book w
           JOIN questions q ON q.id = w.question_id
          WHERE w.course_id = c.id AND w.status = 'active' AND q.deleted_at IS NULL) AS active_wrong_count,
        (SELECT COUNT(*) FROM exam_sessions es WHERE es.course_id = c.id) AS session_count,
        (SELECT COALESCE(SUM(ei.final_score), 0)
           FROM exam_items ei
           JOIN exam_sessions es ON es.id = ei.session_id
          WHERE es.course_id = c.id AND ei.is_graded = 1) AS total_earned,
        (SELECT COALESCE(SUM(ei.max_score), 0)
           FROM exam_items ei
           JOIN exam_sessions es ON es.id = ei.session_id
          WHERE es.course_id = c.id AND ei.is_graded = 1) AS total_possible
      FROM courses c
      ORDER BY c.is_builtin DESC, c.created_at ASC
    `)
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => {
    const earned = Number(r.total_earned || 0);
    const possible = Number(r.total_possible || 0);
    const accuracy = possible > 0 ? Math.round((earned / possible) * 1000) / 10 : 0;
    return {
      id: String(r.id),
      name: String(r.name),
      code: String(r.code || ''),
      description: String(r.description || ''),
      color: String(r.color || '#2563EB'),
      isBuiltin: Boolean(r.is_builtin),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      questionCount: Number(r.question_count || 0),
      bankCount: Number(r.bank_count || 0),
      practicedCount: Number(r.practiced_count || 0),
      accuracy,
      activeWrongCount: Number(r.active_wrong_count || 0),
      sessionCount: Number(r.session_count || 0),
    };
  });
}

export function getCourseById(db: DatabaseSync, id: string): Course | null {
  const r = db.prepare('SELECT * FROM courses WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!r) return null;
  return {
    id: String(r.id),
    name: String(r.name),
    code: String(r.code || ''),
    description: String(r.description || ''),
    color: String(r.color || '#2563EB'),
    isBuiltin: Boolean(r.is_builtin),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function createCourse(
  db: DatabaseSync,
  input: { name: string; code?: string; description?: string; color?: string },
): Course {
  const now = new Date().toISOString();
  const id = genId('course');
  runInTransaction(db, () => {
    db.prepare(`
      INSERT INTO courses (id, name, code, description, color, is_builtin, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 0, ?, ?)
    `).run(
      id,
      input.name.trim(),
      (input.code || '').trim(),
      (input.description || '').trim(),
      input.color || '#2563EB',
      now,
      now,
    );
    // Create a default bank automatically in the same transaction
    createBank(db, {
      courseId: id,
      name: '默认题库',
      description: '手动录入与常规导入的题目',
      sourceType: 'manual',
    });
  });
  return getCourseById(db, id)!;
}

export function updateCourse(
  db: DatabaseSync,
  id: string,
  patch: { name?: string; code?: string; description?: string; color?: string },
): Course | null {
  const existing = getCourseById(db, id);
  if (!existing) return null;
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE courses SET name = ?, code = ?, description = ?, color = ?, updated_at = ?
    WHERE id = ?
  `).run(
    patch.name !== undefined ? patch.name.trim() : existing.name,
    patch.code !== undefined ? patch.code.trim() : existing.code,
    patch.description !== undefined ? patch.description.trim() : existing.description,
    patch.color !== undefined ? patch.color : existing.color,
    now,
    id,
  );
  return getCourseById(db, id);
}

export function deleteCourse(db: DatabaseSync, id: string): boolean {
  const res = db.prepare('DELETE FROM courses WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function listBanks(db: DatabaseSync, courseId: string): QuestionBank[] {
  const rows = db
    .prepare(`
      SELECT b.*, (SELECT COUNT(*) FROM questions q WHERE q.bank_id = b.id AND q.deleted_at IS NULL) AS question_count
      FROM question_banks b
      WHERE b.course_id = ?
      ORDER BY b.created_at ASC
    `)
    .all(courseId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    courseId: String(r.course_id),
    name: String(r.name),
    description: String(r.description || ''),
    sourceType: String(r.source_type || 'manual') as QuestionBank['sourceType'],
    questionCount: Number(r.question_count || 0),
    createdAt: String(r.created_at),
  }));
}

export function getBankForCourse(
  db: DatabaseSync,
  courseId: string,
  bankId: string,
): QuestionBank | null {
  const r = db
    .prepare(`
      SELECT b.*, (SELECT COUNT(*) FROM questions q WHERE q.bank_id = b.id AND q.deleted_at IS NULL) AS question_count
      FROM question_banks b
      WHERE b.id = ? AND b.course_id = ?
    `)
    .get(bankId, courseId) as Record<string, unknown> | undefined;
  if (!r) return null;
  return {
    id: String(r.id),
    courseId: String(r.course_id),
    name: String(r.name),
    description: String(r.description || ''),
    sourceType: String(r.source_type || 'manual') as QuestionBank['sourceType'],
    questionCount: Number(r.question_count || 0),
    createdAt: String(r.created_at),
  };
}

export function createBank(
  db: DatabaseSync,
  input: { courseId: string; name: string; description?: string; sourceType?: QuestionBank['sourceType'] },
): QuestionBank {
  const now = new Date().toISOString();
  const id = genId('bank');
  db.prepare(`
    INSERT INTO question_banks (id, course_id, name, description, source_type, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, input.courseId, input.name.trim(), (input.description || '').trim(), input.sourceType || 'manual', now);
  return {
    id,
    courseId: input.courseId,
    name: input.name.trim(),
    description: (input.description || '').trim(),
    sourceType: input.sourceType || 'manual',
    questionCount: 0,
    createdAt: now,
  };
}

export function deleteBank(db: DatabaseSync, courseId: string, bankId: string): boolean {
  const res = db
    .prepare('DELETE FROM question_banks WHERE id = ? AND course_id = ?')
    .run(bankId, courseId);
  return Number(res.changes) > 0;
}

export function ensureDefaultBank(db: DatabaseSync, courseId: string): QuestionBank {
  const banks = listBanks(db, courseId);
  if (banks.length > 0) return banks[0];
  return createBank(db, { courseId, name: '默认题库', description: '默认题库包', sourceType: 'manual' });
}

// ============================================================
// Chapter Stats
// ============================================================

function chapterSortKey(chapter: string): [number, number, string] {
  const m = chapter.match(/第\s*(\d+)\s*章/);
  if (m) return [0, Number(m[1]), chapter];
  if (chapter.includes('往年') || chapter.includes('真题')) return [1, 0, chapter];
  if (chapter === '未分章节') return [3, 0, chapter];
  return [2, 0, chapter];
}

export function getChapterStats(db: DatabaseSync, courseId: string): ChapterStat[] {
  const questions = db
    .prepare('SELECT id, chapter, type FROM questions WHERE course_id = ? AND deleted_at IS NULL')
    .all(courseId) as Array<{ id: string; chapter: string; type: QuestionType }>;

  const gradedRows = db
    .prepare(`
      SELECT ei.question_id,
             MAX(ei.is_graded) AS graded,
             SUM(COALESCE(ei.final_score, 0)) AS earned,
             SUM(ei.max_score) AS possible,
             MAX(CASE WHEN ei.is_correct = 1 THEN 1 ELSE 0 END) AS ever_correct
      FROM exam_items ei
      JOIN exam_sessions es ON es.id = ei.session_id
      WHERE es.course_id = ? AND ei.is_graded = 1
      GROUP BY ei.question_id
    `)
    .all(courseId) as Array<{
    question_id: string;
    graded: number;
    earned: number;
    possible: number;
    ever_correct: number;
  }>;

  const wrongRows = db
    .prepare(`
      SELECT w.question_id
      FROM wrong_book w
      JOIN questions q ON q.id = w.question_id
      WHERE w.course_id = ? AND w.status = 'active' AND q.deleted_at IS NULL
    `)
    .all(courseId) as Array<{ question_id: string }>;

  const gradedMap = new Map(gradedRows.map((r) => [r.question_id, r]));
  const wrongSet = new Set(wrongRows.map((r) => r.question_id));

  const map = new Map<
    string,
    {
      total: number;
      practiced: number;
      correct: number;
      wrongActive: number;
      earned: number;
      possible: number;
      byType: Partial<Record<QuestionType, number>>;
    }
  >();

  for (const q of questions) {
    const chap = q.chapter || '未分章节';
    let entry = map.get(chap);
    if (!entry) {
      entry = { total: 0, practiced: 0, correct: 0, wrongActive: 0, earned: 0, possible: 0, byType: {} };
      map.set(chap, entry);
    }
    entry.total++;
    entry.byType[q.type] = (entry.byType[q.type] || 0) + 1;
    const g = gradedMap.get(q.id);
    if (g && g.graded) {
      entry.practiced++;
      if (g.ever_correct) entry.correct++;
      entry.earned += Number(g.earned || 0);
      entry.possible += Number(g.possible || 0);
    }
    if (wrongSet.has(q.id)) {
      entry.wrongActive++;
    }
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => {
      const ka = chapterSortKey(a);
      const kb = chapterSortKey(b);
      if (ka[0] !== kb[0]) return ka[0] - kb[0];
      if (ka[1] !== kb[1]) return ka[1] - kb[1];
      return ka[2].localeCompare(kb[2], 'zh-CN');
    })
    .map(([chapter, st]) => ({
      chapter,
      total: st.total,
      practiced: st.practiced,
      correct: st.correct,
      wrongActive: st.wrongActive,
      accuracy: st.possible > 0 ? Math.round((st.earned / st.possible) * 1000) / 10 : 0,
      byType: st.byType,
    }));
}

// ============================================================
// Questions CRUD & Import
// ============================================================

export interface QuestionFilter {
  courseId: string;
  bankId?: string;
  chapter?: string;
  type?: QuestionType;
  difficulty?: Difficulty;
  tag?: string;
  wrongOnly?: boolean;
  hasImages?: boolean;
  search?: string;
  sortBy?: QuestionSortBy;
  page?: number;
  pageSize?: number;
}

const QUESTION_TYPE_ORDER: Record<QuestionType, number> = {
  single_choice: 0,
  multiple_choice: 1,
  fill_blank: 2,
  true_false: 3,
  term_definition: 4,
  short_answer: 5,
  comprehensive: 6,
};

function parseExternalNoSortKey(externalNo: string): [number, string, number, string] {
  const s = (externalNo || '').trim();
  if (!s) return [2, '', Number.MAX_SAFE_INTEGER, ''];
  if (/^\d+$/.test(s)) {
    return [0, '', Number(s), s];
  }
  const m = s.match(/^([A-Za-z]+)[-_ ]?(\d+)(.*)$/);
  if (m) {
    return [1, m[1].toUpperCase(), Number(m[2]), m[3] || s];
  }
  return [1, s.toUpperCase(), Number.MAX_SAFE_INTEGER, s];
}

function compareExternalNo(a: string, b: string): number {
  const ka = parseExternalNoSortKey(a);
  const kb = parseExternalNoSortKey(b);
  if (ka[0] !== kb[0]) return ka[0] - kb[0];
  if (ka[1] !== kb[1]) return ka[1].localeCompare(kb[1], 'en');
  if (ka[2] !== kb[2]) return ka[2] - kb[2];
  return ka[3].localeCompare(kb[3], 'zh-CN');
}

function compareChapter(a: string, b: string): number {
  const ka = chapterSortKey(a || '未分章节');
  const kb = chapterSortKey(b || '未分章节');
  if (ka[0] !== kb[0]) return ka[0] - kb[0];
  if (ka[1] !== kb[1]) return ka[1] - kb[1];
  return ka[2].localeCompare(kb[2], 'zh-CN');
}

function compareQuestions(a: Question, b: Question, sortBy: QuestionSortBy): number {
  if (sortBy === 'type_no') {
    const td = (QUESTION_TYPE_ORDER[a.type] ?? 99) - (QUESTION_TYPE_ORDER[b.type] ?? 99);
    if (td !== 0) return td;
    const nd = compareExternalNo(a.externalNo, b.externalNo);
    if (nd !== 0) return nd;
    return a.createdAt.localeCompare(b.createdAt);
  }
  if (sortBy === 'chapter_no') {
    const cd = compareChapter(a.chapter, b.chapter);
    if (cd !== 0) return cd;
    const td = (QUESTION_TYPE_ORDER[a.type] ?? 99) - (QUESTION_TYPE_ORDER[b.type] ?? 99);
    if (td !== 0) return td;
    const nd = compareExternalNo(a.externalNo, b.externalNo);
    if (nd !== 0) return nd;
    return a.createdAt.localeCompare(b.createdAt);
  }
  if (sortBy === 'external_no') {
    const nd = compareExternalNo(a.externalNo, b.externalNo);
    if (nd !== 0) return nd;
    return a.createdAt.localeCompare(b.createdAt);
  }
  // created_desc
  const cd = b.createdAt.localeCompare(a.createdAt);
  if (cd !== 0) return cd;
  return compareExternalNo(a.externalNo, b.externalNo);
}

export function listQuestions(
  db: DatabaseSync,
  filter: QuestionFilter,
): { items: Question[]; total: number; page: number; pageSize: number } {
  const where: string[] = ['q.course_id = ?', 'q.deleted_at IS NULL'];
  const params: Array<string | number> = [filter.courseId];

  if (filter.bankId) {
    where.push('q.bank_id = ?');
    params.push(filter.bankId);
  }
  if (filter.chapter) {
    where.push('q.chapter = ?');
    params.push(filter.chapter);
  }
  if (filter.type) {
    where.push('q.type = ?');
    params.push(filter.type);
  }
  if (filter.difficulty) {
    where.push('q.difficulty = ?');
    params.push(filter.difficulty);
  }
  if (filter.wrongOnly) {
    where.push(`(w.status = 'active' OR q.tags_json LIKE '%"历史错题"%')`);
  }
  if (filter.hasImages) {
    where.push(
      `((q.explanation_images_json IS NOT NULL AND TRIM(q.explanation_images_json) NOT IN ('', '[]')) OR q.stem LIKE '%/assets/diagrams/%' OR q.answer_json LIKE '%/assets/diagrams/%' OR q.explanation LIKE '%/assets/diagrams/%')`,
    );
  }
  if (filter.search && filter.search.trim()) {
    const like = `%${filter.search.trim()}%`;
    where.push(
      '(q.stem LIKE ? OR q.explanation LIKE ? OR q.external_no LIKE ? OR q.source_ref LIKE ? OR q.chapter LIKE ? OR q.options_json LIKE ? OR q.answer_json LIKE ? OR q.tags_json LIKE ? OR COALESCE(q.sub_type, \'\') LIKE ?)',
    );
    params.push(like, like, like, like, like, like, like, like, like);
  }

  const whereSql = where.join(' AND ');
  const page = Math.max(1, filter.page || 1);
  const pageSize = Math.max(1, Math.min(1000, filter.pageSize || 30));
  const offset = (page - 1) * pageSize;
  const sortBy: QuestionSortBy = filter.sortBy || 'created_desc';
  const tagFilter = filter.tag?.trim();

  // For natural sorting or exact tag matching, sort in JS over the SQL-filtered set
  if (sortBy !== 'created_desc' || tagFilter) {
    const rows = db
      .prepare(`
        SELECT q.*, b.name AS bank_name, w.status AS wrong_book_status, w.wrong_count AS wrong_count
        FROM questions q
        LEFT JOIN question_banks b ON b.id = q.bank_id
        LEFT JOIN wrong_book w ON w.question_id = q.id AND w.course_id = q.course_id
        WHERE ${whereSql}
      `)
      .all(...params) as unknown as RawQuestionRow[];

    let mapped = rows.map(mapQuestionRow);
    if (tagFilter) {
      mapped = mapped.filter((q) => q.tags.includes(tagFilter) || q.subType === tagFilter);
    }
    mapped.sort((a, b) => compareQuestions(a, b, sortBy));

    return {
      items: mapped.slice(offset, offset + pageSize),
      total: mapped.length,
      page,
      pageSize,
    };
  }

  const totalRow = db
    .prepare(`
      SELECT COUNT(*) AS c
      FROM questions q
      LEFT JOIN wrong_book w ON w.question_id = q.id AND w.course_id = q.course_id
      WHERE ${whereSql}
    `)
    .get(...params) as { c: number };

  const rows = db
    .prepare(`
      SELECT q.*, b.name AS bank_name, w.status AS wrong_book_status, w.wrong_count AS wrong_count
      FROM questions q
      LEFT JOIN question_banks b ON b.id = q.bank_id
      LEFT JOIN wrong_book w ON w.question_id = q.id AND w.course_id = q.course_id
      WHERE ${whereSql}
      ORDER BY q.created_at DESC, q.external_no ASC
      LIMIT ? OFFSET ?
    `)
    .all(...params, pageSize, offset) as unknown as RawQuestionRow[];

  return {
    items: rows.map(mapQuestionRow),
    total: Number(totalRow.c || 0),
    page,
    pageSize,
  };
}

export function getQuestionFacets(
  db: DatabaseSync,
  courseId: string,
  bankId?: string,
): QuestionFacets {
  const where = ['q.course_id = ?', 'q.deleted_at IS NULL'];
  const params: Array<string | number> = [courseId];
  if (bankId) {
    where.push('q.bank_id = ?');
    params.push(bankId);
  }

  const rows = db
    .prepare(`
      SELECT q.type, q.sub_type, q.difficulty, q.chapter, q.tags_json, q.explanation_images_json,
             q.stem, q.answer_json, q.explanation, w.status AS wrong_book_status
      FROM questions q
      LEFT JOIN wrong_book w ON w.question_id = q.id AND w.course_id = q.course_id
      WHERE ${where.join(' AND ')}
    `)
    .all(...params) as Array<{
    type: QuestionType;
    sub_type: string | null;
    difficulty: Difficulty;
    chapter: string;
    tags_json: string;
    explanation_images_json: string;
    stem: string;
    answer_json: string;
    explanation: string;
    wrong_book_status: WrongBookStatus | null;
  }>;

  const byType: Partial<Record<QuestionType, number>> = {};
  const byDifficulty: Partial<Record<Difficulty, number>> = {};
  const chapterMap = new Map<string, number>();
  const tagMap = new Map<string, number>();
  let wrongCount = 0;
  let withImagesCount = 0;

  for (const r of rows) {
    byType[r.type] = (byType[r.type] || 0) + 1;
    byDifficulty[r.difficulty] = (byDifficulty[r.difficulty] || 0) + 1;

    const ch = r.chapter || '未分章节';
    chapterMap.set(ch, (chapterMap.get(ch) || 0) + 1);

    const tags = safeJsonParse<string[]>(r.tags_json, []);
    const imgs = safeJsonParse<string[]>(r.explanation_images_json, []);
    const hasInlineImg =
      r.stem.includes('/assets/diagrams/') ||
      r.answer_json.includes('/assets/diagrams/') ||
      r.explanation.includes('/assets/diagrams/');
    if (imgs.length > 0 || hasInlineImg) withImagesCount++;
    if (r.wrong_book_status === 'active' || tags.includes('历史错题')) {
      wrongCount++;
    }

    const seenTags = new Set<string>(tags);
    if (r.sub_type) seenTags.add(r.sub_type);
    for (const t of seenTags) {
      if (t && t.trim()) {
        tagMap.set(t, (tagMap.get(t) || 0) + 1);
      }
    }
  }

  const chapters = Array.from(chapterMap.entries())
    .sort(([a], [b]) => compareChapter(a, b))
    .map(([chapter, count]) => ({ chapter, count }));

  const tags = Array.from(tagMap.entries())
    .sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : a[0].localeCompare(b[0], 'zh-CN')))
    .map(([tag, count]) => ({ tag, count }));

  return {
    total: rows.length,
    byType,
    byDifficulty,
    chapters,
    tags,
    wrongCount,
    withImagesCount,
  };
}

export function getAllCourseQuestions(db: DatabaseSync, courseId: string): Question[] {
  const rows = db
    .prepare(`
      SELECT q.*, b.name AS bank_name
      FROM questions q
      LEFT JOIN question_banks b ON b.id = q.bank_id
      WHERE q.course_id = ? AND q.deleted_at IS NULL
      ORDER BY q.created_at ASC, q.external_no ASC
    `)
    .all(courseId) as unknown as RawQuestionRow[];
  return rows.map(mapQuestionRow);
}

export function getQuestionById(db: DatabaseSync, id: string, includeDeleted = false): Question | null {
  const row = db
    .prepare(`
      SELECT q.*, b.name AS bank_name
      FROM questions q
      LEFT JOIN question_banks b ON b.id = q.bank_id
      WHERE q.id = ? ${includeDeleted ? '' : 'AND q.deleted_at IS NULL'}
    `)
    .get(id) as unknown as RawQuestionRow | undefined;
  return row ? mapQuestionRow(row) : null;
}

export function getExistingContentHashes(db: DatabaseSync, courseId: string): Set<string> {
  const rows = db
    .prepare('SELECT type, stem, answer_json, options_json, content_hash FROM questions WHERE course_id = ? AND deleted_at IS NULL')
    .all(courseId) as Array<{
    type: QuestionType;
    stem: string;
    answer_json: string;
    options_json: string;
    content_hash: string;
  }>;
  const set = new Set<string>();
  for (const r of rows) {
    set.add(r.content_hash);
    const ans = safeJsonParse<string | string[]>(r.answer_json, '');
    const opts = safeJsonParse<QuestionOption[]>(r.options_json, []);
    set.add(computeQuestionContentHash(r.type, r.stem, ans, opts));
  }
  return set;
}

function resolveOwnedBankId(db: DatabaseSync, courseId: string, bankId?: string): string {
  const course = getCourseById(db, courseId);
  if (!course) {
    throw new HttpValidationError('目标课程不存在。', 404);
  }
  if (bankId) {
    const bank = getBankForCourse(db, courseId, bankId);
    if (!bank) {
      throw new HttpValidationError('指定的题库包不存在或不属于当前课程。', 400);
    }
    return bank.id;
  }
  return ensureDefaultBank(db, courseId).id;
}

export function createQuestion(
  db: DatabaseSync,
  input: Omit<Question, 'id' | 'contentHash' | 'createdAt' | 'updatedAt' | 'bankName'>,
): Question {
  const errors = validateQuestionInput(input);
  if (errors.length > 0) {
    throw new HttpValidationError(`题目校验失败：${errors.join('；')}`, 400, errors);
  }

  const bankId = resolveOwnedBankId(db, input.courseId, input.bankId || undefined);
  const { valid: safeImages } = sanitizeExplanationImages(input.explanationImages);
  const now = new Date().toISOString();
  const id = genId('q');
  const contentHash = computeQuestionContentHash(input.type, input.stem, input.answer, input.options);

  db.prepare(`
    INSERT INTO questions (
      id, course_id, bank_id, external_no, chapter, type, sub_type, difficulty,
      default_score, stem, options_json, answer_json, accepted_aliases_json,
      scoring_points_json, explanation, explanation_images_json, source_ref,
      tags_json, content_hash, deleted_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
  `).run(
    id,
    input.courseId,
    bankId,
    input.externalNo || '',
    input.chapter || '未分章节',
    input.type,
    input.subType ?? null,
    input.difficulty || 'medium',
    Number(input.defaultScore) || 1,
    input.stem.trim(),
    JSON.stringify(input.options ?? []),
    JSON.stringify(input.answer),
    JSON.stringify(input.acceptedAliases ?? []),
    JSON.stringify(input.scoringPoints ?? []),
    input.explanation || '',
    JSON.stringify(safeImages),
    input.sourceRef || '',
    JSON.stringify(input.tags ?? []),
    contentHash,
    now,
    now,
  );

  return getQuestionById(db, id)!;
}

export function updateQuestion(
  db: DatabaseSync,
  id: string,
  patch: Partial<Omit<Question, 'id' | 'courseId' | 'createdAt' | 'updatedAt' | 'bankName'>>,
): Question | null {
  const existing = getQuestionById(db, id);
  if (!existing) return null;

  const nextBankId =
    patch.bankId !== undefined ? resolveOwnedBankId(db, existing.courseId, patch.bankId) : existing.bankId;
  const nextType = patch.type ?? existing.type;
  const nextStem = patch.stem !== undefined ? patch.stem.trim() : existing.stem;
  const nextOptions = patch.options !== undefined ? patch.options : existing.options;
  const nextAnswer = patch.answer !== undefined ? patch.answer : existing.answer;
  const nextDifficulty = patch.difficulty ?? existing.difficulty;
  const nextScore = patch.defaultScore ?? existing.defaultScore;
  const nextAliases = patch.acceptedAliases !== undefined ? patch.acceptedAliases : existing.acceptedAliases;
  const nextPoints = patch.scoringPoints !== undefined ? patch.scoringPoints : existing.scoringPoints;
  const nextImages = patch.explanationImages !== undefined ? patch.explanationImages : existing.explanationImages;

  const errors = validateQuestionInput({
    type: nextType,
    difficulty: nextDifficulty,
    defaultScore: nextScore,
    stem: nextStem,
    options: nextOptions,
    answer: nextAnswer,
    acceptedAliases: nextAliases,
    scoringPoints: nextPoints,
    explanationImages: nextImages,
  });
  if (errors.length > 0) {
    throw new HttpValidationError(`题目校验失败：${errors.join('；')}`, 400, errors);
  }

  const { valid: safeImages } = sanitizeExplanationImages(nextImages);
  const now = new Date().toISOString();
  const contentHash = computeQuestionContentHash(nextType, nextStem, nextAnswer, nextOptions);

  db.prepare(`
    UPDATE questions SET
      bank_id = ?, external_no = ?, chapter = ?, type = ?, sub_type = ?, difficulty = ?,
      default_score = ?, stem = ?, options_json = ?, answer_json = ?,
      accepted_aliases_json = ?, scoring_points_json = ?, explanation = ?,
      explanation_images_json = ?, source_ref = ?, tags_json = ?,
      content_hash = ?, updated_at = ?
    WHERE id = ?
  `).run(
    nextBankId,
    patch.externalNo ?? existing.externalNo,
    patch.chapter ?? existing.chapter,
    nextType,
    patch.subType !== undefined ? patch.subType || null : existing.subType ?? null,
    nextDifficulty,
    nextScore,
    nextStem,
    JSON.stringify(nextOptions),
    JSON.stringify(nextAnswer),
    JSON.stringify(nextAliases),
    JSON.stringify(nextPoints),
    patch.explanation ?? existing.explanation,
    JSON.stringify(safeImages),
    patch.sourceRef ?? existing.sourceRef,
    JSON.stringify(patch.tags ?? existing.tags),
    contentHash,
    now,
    id,
  );

  return getQuestionById(db, id);
}

/**
 * Soft-deletes a question if referenced by any historical or active exam_items
 * so past exam transcripts and in-progress papers remain intact.
 */
export function deleteQuestion(db: DatabaseSync, id: string): { deleted: boolean; softDeleted: boolean } {
  const existing = getQuestionById(db, id);
  if (!existing) return { deleted: false, softDeleted: false };

  const refRow = db
    .prepare('SELECT COUNT(*) AS c FROM exam_items WHERE question_id = ?')
    .get(id) as { c: number };

  if (Number(refRow.c) > 0) {
    const now = new Date().toISOString();
    runInTransaction(db, () => {
      // Ensure any legacy exam_items without snapshot get a frozen copy before hiding the question
      db.prepare(`
        UPDATE exam_items
        SET question_snapshot_json = ?
        WHERE question_id = ? AND question_snapshot_json IS NULL
      `).run(JSON.stringify(existing), id);

      db.prepare('UPDATE questions SET deleted_at = ?, updated_at = ? WHERE id = ?').run(now, now, id);
    });
    return { deleted: true, softDeleted: true };
  }

  const res = db.prepare('DELETE FROM questions WHERE id = ?').run(id);
  return { deleted: Number(res.changes) > 0, softDeleted: false };
}

export function bulkImportQuestions(
  db: DatabaseSync,
  options: {
    courseId: string;
    bankId?: string;
    newBankName?: string;
    sourceType?: QuestionBank['sourceType'];
    items: ParsedQuestionDraft[];
    skipDuplicates?: boolean;
  },
): { bank: QuestionBank; insertedCount: number; skippedDuplicates: number } {
  const course = getCourseById(db, options.courseId);
  if (!course) {
    throw new HttpValidationError('目标课程不存在。', 404);
  }
  if (options.bankId) {
    const owned = getBankForCourse(db, options.courseId, options.bankId);
    if (!owned) {
      throw new HttpValidationError('指定的题库包不存在或不属于当前课程。', 400);
    }
  }

  // Validate all incoming rows before opening write transaction
  const rowErrors: string[] = [];
  for (let i = 0; i < options.items.length; i++) {
    const item = options.items[i];
    const errs = validateQuestionInput(item);
    if (errs.length > 0) {
      rowErrors.push(`第 ${i + 1} 题（${item?.externalNo || item?.stem?.slice(0, 14) || '无题干'}）：${errs.join('、')}`);
    }
  }
  if (rowErrors.length > 0) {
    throw new HttpValidationError(
      `导入阻断：共有 ${rowErrors.length} 道题目未通过校验，请校对后再入库。首条原因：${rowErrors[0]}`,
      422,
      rowErrors,
    );
  }

  const existingHashes = getExistingContentHashes(db, options.courseId);
  const skipDuplicates = options.skipDuplicates !== false;

  return runInTransaction(db, () => {
    let bank: QuestionBank;
    if (options.bankId) {
      bank = getBankForCourse(db, options.courseId, options.bankId)!;
    } else if (options.newBankName && options.newBankName.trim()) {
      bank = createBank(db, {
        courseId: options.courseId,
        name: options.newBankName.trim(),
        description: `于 ${new Date().toLocaleDateString('zh-CN')} 导入`,
        sourceType: options.sourceType || 'markdown',
      });
    } else {
      bank = ensureDefaultBank(db, options.courseId);
    }

    const now = new Date().toISOString();
    const insertStmt = db.prepare(`
      INSERT INTO questions (
        id, course_id, bank_id, external_no, chapter, type, sub_type, difficulty,
        default_score, stem, options_json, answer_json, accepted_aliases_json,
        scoring_points_json, explanation, explanation_images_json, source_ref,
        tags_json, content_hash, deleted_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
    `);

    let insertedCount = 0;
    let skippedDuplicates = 0;

    for (let i = 0; i < options.items.length; i++) {
      const item = options.items[i];
      const hash = computeQuestionContentHash(item.type, item.stem, item.answer, item.options);
      if (skipDuplicates && existingHashes.has(hash)) {
        skippedDuplicates++;
        continue;
      }
      existingHashes.add(hash);

      const { valid: safeImages } = sanitizeExplanationImages(item.explanationImages);
      const qId = genId('q');
      insertStmt.run(
        qId,
        options.courseId,
        bank.id,
        item.externalNo || `IMP-${String(i + 1).padStart(3, '0')}`,
        item.chapter || '未分章节',
        item.type,
        item.subType ?? null,
        item.difficulty || 'medium',
        Number(item.defaultScore) || 1,
        item.stem.trim(),
        JSON.stringify(item.options ?? []),
        JSON.stringify(item.answer),
        JSON.stringify(item.acceptedAliases ?? []),
        JSON.stringify(item.scoringPoints ?? []),
        item.explanation || '',
        JSON.stringify(safeImages),
        item.sourceRef || '',
        JSON.stringify(item.tags ?? []),
        hash,
        now,
        now,
      );
      insertedCount++;
    }

    return { bank, insertedCount, skippedDuplicates };
  });
}

// ============================================================
// Exam Sessions & Grading Persistence
// ============================================================

export function getCandidateHistory(db: DatabaseSync, courseId: string): CandidateHistory {
  const practicedRows = db
    .prepare(`
      SELECT DISTINCT ei.question_id
      FROM exam_items ei
      JOIN exam_sessions es ON es.id = ei.session_id
      WHERE es.course_id = ? AND ei.is_graded = 1
    `)
    .all(courseId) as Array<{ question_id: string }>;

  const wrongRows = db
    .prepare(`SELECT question_id, wrong_count FROM wrong_book WHERE course_id = ? AND status = 'active'`)
    .all(courseId) as Array<{ question_id: string; wrong_count: number }>;

  return {
    practicedIds: new Set(practicedRows.map((r) => r.question_id)),
    wrongWeightByQuestionId: new Map(wrongRows.map((r) => [r.question_id, Number(r.wrong_count || 1)])),
  };
}

export function createExamSession(
  db: DatabaseSync,
  input: {
    courseId: string;
    title: string;
    mode: SessionMode;
    feedbackMode: FeedbackMode;
    blueprintId?: string;
    durationMinutes: number;
    items: GeneratedPaperItem[];
  },
): ExamSessionDetail {
  const nowDate = new Date();
  const now = nowDate.toISOString();
  const durationMinutes = Math.max(1, Math.min(360, Math.round(Number(input.durationMinutes) || 60)));
  const deadlineAt =
    input.mode === 'mock_exam'
      ? new Date(nowDate.getTime() + durationMinutes * 60_000).toISOString()
      : null;

  const sessionId = genId('sess');
  const maxScore = Number(input.items.reduce((s, it) => s + it.maxScore, 0).toFixed(1));
  const objectiveMax = Number(
    input.items
      .filter((it) => !SUBJECTIVE_TYPES.includes(it.question.type))
      .reduce((s, it) => s + it.maxScore, 0)
      .toFixed(1),
  );
  const subjectiveMax = Number((maxScore - objectiveMax).toFixed(1));

  runInTransaction(db, () => {
    db.prepare(`
      INSERT INTO exam_sessions (
        id, course_id, title, mode, feedback_mode, blueprint_id, duration_minutes,
        elapsed_seconds, status, total_score, max_score, objective_score, objective_max_score,
        subjective_score, subjective_max_score, question_count, answered_count, correct_count,
        started_at, deadline_at, submitted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'in_progress', 0, ?, 0, ?, 0, ?, ?, 0, 0, ?, ?, NULL)
    `).run(
      sessionId,
      input.courseId,
      input.title,
      input.mode,
      input.feedbackMode,
      input.blueprintId ?? null,
      durationMinutes,
      maxScore,
      objectiveMax,
      subjectiveMax,
      input.items.length,
      now,
      deadlineAt,
    );

    const insertItem = db.prepare(`
      INSERT INTO exam_items (
        id, session_id, question_id, order_index, max_score,
        user_answer_json, flagged, is_graded, is_correct, auto_score,
        final_score, manual_adjusted, grading_detail_json, question_snapshot_json
      ) VALUES (?, ?, ?, ?, ?, NULL, 0, 0, NULL, NULL, NULL, 0, NULL, ?)
    `);

    input.items.forEach((it, idx) => {
      insertItem.run(
        genId('item'),
        sessionId,
        it.question.id,
        idx,
        it.maxScore,
        JSON.stringify(it.question),
      );
    });
  });

  return getExamSessionDetail(db, sessionId)!;
}

function mapSessionRow(r: Record<string, unknown>): ExamSession {
  const startedAt = String(r.started_at);
  const status = String(r.status) as ExamSession['status'];
  const durationMinutes = Number(r.duration_minutes || 60);
  const storedElapsed = Number(r.elapsed_seconds || 0);
  const mode = String(r.mode) as SessionMode;
  const deadlineAt = r.deadline_at ? String(r.deadline_at) : null;

  // For in-progress timed mock exams, compute monotonic elapsed time from server clock
  let effectiveElapsed = storedElapsed;
  if (status === 'in_progress' && mode === 'mock_exam') {
    const startedMs = Date.parse(startedAt);
    if (Number.isFinite(startedMs)) {
      const wallElapsed = Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
      effectiveElapsed = Math.min(durationMinutes * 60, Math.max(storedElapsed, wallElapsed));
    }
  }

  return {
    id: String(r.id),
    courseId: String(r.course_id),
    title: String(r.title),
    mode,
    feedbackMode: String(r.feedback_mode || 'after_submit') as FeedbackMode,
    blueprintId: r.blueprint_id ? String(r.blueprint_id) : undefined,
    durationMinutes,
    elapsedSeconds: effectiveElapsed,
    status,
    totalScore: Number(r.total_score || 0),
    maxScore: Number(r.max_score || 0),
    objectiveScore: Number(r.objective_score || 0),
    objectiveMaxScore: Number(r.objective_max_score || 0),
    subjectiveScore: Number(r.subjective_score || 0),
    subjectiveMaxScore: Number(r.subjective_max_score || 0),
    questionCount: Number(r.question_count || 0),
    answeredCount: Number(r.answered_count || 0),
    correctCount: Number(r.correct_count || 0),
    startedAt,
    deadlineAt,
    submittedAt: r.submitted_at ? String(r.submitted_at) : null,
    serverNow: new Date().toISOString(),
  };
}

export function listExamSessions(db: DatabaseSync, courseId: string, limit = 25): ExamSession[] {
  const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 25)));
  const rows = db
    .prepare('SELECT * FROM exam_sessions WHERE course_id = ? ORDER BY started_at DESC LIMIT ?')
    .all(courseId, safeLimit) as Array<Record<string, unknown>>;
  return rows.map(mapSessionRow);
}

export function countExamSessions(db: DatabaseSync, courseId: string): number {
  const row = db
    .prepare('SELECT COUNT(*) as c FROM exam_sessions WHERE course_id = ?')
    .get(courseId) as { c: number } | undefined;
  return Number(row?.c || 0);
}

export function getExamSessionDetail(db: DatabaseSync, sessionId: string): ExamSessionDetail | null {
  const sRow = db.prepare('SELECT * FROM exam_sessions WHERE id = ?').get(sessionId) as
    | Record<string, unknown>
    | undefined;
  if (!sRow) return null;

  const session = mapSessionRow(sRow);

  const itemRows = db
    .prepare(`
      SELECT ei.*,
             q.id AS q_id, q.course_id AS q_course_id, q.bank_id AS q_bank_id,
             b.name AS q_bank_name, q.external_no AS q_external_no, q.chapter AS q_chapter,
             q.type AS q_type, q.sub_type AS q_sub_type, q.difficulty AS q_difficulty,
             q.default_score AS q_default_score, q.stem AS q_stem, q.options_json AS q_options_json,
             q.answer_json AS q_answer_json, q.accepted_aliases_json AS q_accepted_aliases_json,
             q.scoring_points_json AS q_scoring_points_json, q.explanation AS q_explanation,
             q.explanation_images_json AS q_explanation_images_json, q.source_ref AS q_source_ref,
             q.tags_json AS q_tags_json, q.content_hash AS q_content_hash,
             q.created_at AS q_created_at, q.updated_at AS q_updated_at
      FROM exam_items ei
      LEFT JOIN questions q ON q.id = ei.question_id
      LEFT JOIN question_banks b ON b.id = q.bank_id
      WHERE ei.session_id = ?
      ORDER BY ei.order_index ASC
    `)
    .all(sessionId) as Array<Record<string, unknown>>;

  const items: ExamItem[] = itemRows.map((r) => {
    // Prefer frozen question snapshot created at exam start to isolate history from later bank edits/deletes
    const snapshot = r.question_snapshot_json
      ? safeJsonParse<Question | null>(String(r.question_snapshot_json), null)
      : null;

    const question: Question | undefined =
      snapshot ||
      (r.q_id
        ? mapQuestionRow({
            id: String(r.q_id),
            course_id: String(r.q_course_id),
            bank_id: String(r.q_bank_id),
            bank_name: r.q_bank_name ? String(r.q_bank_name) : undefined,
            external_no: String(r.q_external_no || ''),
            chapter: String(r.q_chapter || ''),
            type: String(r.q_type) as QuestionType,
            sub_type: r.q_sub_type ? String(r.q_sub_type) : null,
            difficulty: String(r.q_difficulty) as Difficulty,
            default_score: Number(r.q_default_score || 1),
            stem: String(r.q_stem || ''),
            options_json: String(r.q_options_json || '[]'),
            answer_json: String(r.q_answer_json || '""'),
            accepted_aliases_json: String(r.q_accepted_aliases_json || '[]'),
            scoring_points_json: String(r.q_scoring_points_json || '[]'),
            explanation: String(r.q_explanation || ''),
            explanation_images_json: String(r.q_explanation_images_json || '[]'),
            source_ref: String(r.q_source_ref || ''),
            tags_json: String(r.q_tags_json || '[]'),
            content_hash: String(r.q_content_hash || ''),
            created_at: String(r.q_created_at || ''),
            updated_at: String(r.q_updated_at || ''),
          })
        : undefined);

    return {
      id: String(r.id),
      sessionId: String(r.session_id),
      questionId: String(r.question_id),
      orderIndex: Number(r.order_index),
      maxScore: Number(r.max_score),
      userAnswer: r.user_answer_json ? safeJsonParse<string | string[]>(String(r.user_answer_json), '') : null,
      flagged: Boolean(r.flagged),
      isGraded: Boolean(r.is_graded),
      isCorrect: r.is_correct === null || r.is_correct === undefined ? null : Boolean(r.is_correct),
      autoScore: r.auto_score === null || r.auto_score === undefined ? null : Number(r.auto_score),
      finalScore: r.final_score === null || r.final_score === undefined ? null : Number(r.final_score),
      manualAdjusted: Boolean(r.manual_adjusted),
      gradingDetail: r.grading_detail_json
        ? safeJsonParse<GradingDetail | null>(String(r.grading_detail_json), null)
        : null,
      question,
    };
  });

  // Compute breakdown stats by type and chapter
  const typeAgg = new Map<QuestionType, { count: number; score: number; maxScore: number }>();
  const chapAgg = new Map<string, { count: number; score: number; maxScore: number }>();

  for (const it of items) {
    if (!it.question) continue;
    const score = it.finalScore ?? 0;
    const tCur = typeAgg.get(it.question.type) || { count: 0, score: 0, maxScore: 0 };
    tCur.count++;
    tCur.score += score;
    tCur.maxScore += it.maxScore;
    typeAgg.set(it.question.type, tCur);

    const cCur = chapAgg.get(it.question.chapter) || { count: 0, score: 0, maxScore: 0 };
    cCur.count++;
    cCur.score += score;
    cCur.maxScore += it.maxScore;
    chapAgg.set(it.question.chapter, cCur);
  }

  return {
    ...session,
    items,
    byTypeStats: Array.from(typeAgg.entries()).map(([type, v]) => ({
      type,
      count: v.count,
      score: Number(v.score.toFixed(1)),
      maxScore: Number(v.maxScore.toFixed(1)),
      accuracy: v.maxScore > 0 ? Math.round((v.score / v.maxScore) * 1000) / 10 : 0,
    })),
    byChapterStats: Array.from(chapAgg.entries()).map(([chapter, v]) => ({
      chapter,
      count: v.count,
      score: Number(v.score.toFixed(1)),
      maxScore: Number(v.maxScore.toFixed(1)),
      accuracy: v.maxScore > 0 ? Math.round((v.score / v.maxScore) * 1000) / 10 : 0,
    })),
  };
}

function isNonEmptyAnswer(ans: string | string[] | null): boolean {
  if (ans === null || ans === undefined) return false;
  if (Array.isArray(ans)) return ans.some((s) => String(s || '').trim().length > 0);
  return String(ans).trim().length > 0;
}

function recomputeSessionTotals(db: DatabaseSync, sessionId: string): void {
  const detail = getExamSessionDetail(db, sessionId);
  if (!detail) return;
  let totalScore = 0;
  let objectiveScore = 0;
  let subjectiveScore = 0;
  let answeredCount = 0;
  let correctCount = 0;

  for (const it of detail.items) {
    if (isNonEmptyAnswer(it.userAnswer)) answeredCount++;
    if (it.isGraded) {
      const sc = it.finalScore ?? 0;
      totalScore += sc;
      if (it.question && SUBJECTIVE_TYPES.includes(it.question.type)) {
        subjectiveScore += sc;
      } else {
        objectiveScore += sc;
      }
      if (it.isCorrect) correctCount++;
    }
  }

  db.prepare(`
    UPDATE exam_sessions
    SET total_score = ?, objective_score = ?, subjective_score = ?,
        answered_count = ?, correct_count = ?
    WHERE id = ?
  `).run(
    Number(totalScore.toFixed(1)),
    Number(objectiveScore.toFixed(1)),
    Number(subjectiveScore.toFixed(1)),
    answeredCount,
    correctCount,
    sessionId,
  );
}

function countAnsweredItemsFast(db: DatabaseSync, sessionId: string): number {
  const rows = db
    .prepare('SELECT user_answer_json FROM exam_items WHERE session_id = ? AND user_answer_json IS NOT NULL')
    .all(sessionId) as Array<{ user_answer_json: string }>;
  let count = 0;
  for (const r of rows) {
    const ans = safeJsonParse<string | string[] | null>(r.user_answer_json, null);
    if (isNonEmptyAnswer(ans)) count++;
  }
  return count;
}

function isPastDeadline(deadlineAt: string | null | undefined, graceMs = 0): boolean {
  if (!deadlineAt) return false;
  const ms = Date.parse(deadlineAt);
  if (!Number.isFinite(ms)) return false;
  return Date.now() > ms + graceMs;
}

export function saveExamItemProgress(
  db: DatabaseSync,
  sessionId: string,
  payload: {
    itemId?: string;
    userAnswer?: string | string[] | null;
    flagged?: boolean;
    elapsedSeconds?: number;
  },
): SaveProgressResult | null {
  const sRow = db
    .prepare('SELECT id, status, mode, duration_minutes, elapsed_seconds, started_at, deadline_at FROM exam_sessions WHERE id = ?')
    .get(sessionId) as Record<string, unknown> | undefined;
  if (!sRow) return null;

  if (String(sRow.status) === 'submitted') {
    throw new HttpValidationError('试卷已提交，不能再修改原始作答或用时。', 409);
  }

  const deadlineAt = sRow.deadline_at ? String(sRow.deadline_at) : null;
  if (payload.userAnswer !== undefined && isPastDeadline(deadlineAt, 0)) {
    throw new HttpValidationError('限时模拟考试已到截止时间，无法继续修改答案，请直接交卷。', 409);
  }

  let savedFlagged: boolean | undefined;
  let answeredCount = 0;
  let nextElapsed = Number(sRow.elapsed_seconds || 0);

  runInTransaction(db, () => {
    if (payload.itemId) {
      const existing = db
        .prepare('SELECT id, user_answer_json, flagged, is_graded FROM exam_items WHERE id = ? AND session_id = ?')
        .get(payload.itemId, sessionId) as
        | { id: string; user_answer_json: string | null; flagged: number; is_graded: number }
        | undefined;
      if (!existing) {
        throw new HttpValidationError('试卷中不存在该题目记录。', 404);
      }
      if (existing.is_graded === 1 && payload.userAnswer !== undefined) {
        throw new HttpValidationError('该题已完成判分，无法再修改答案。', 409);
      }

      const nextAns =
        payload.userAnswer !== undefined
          ? payload.userAnswer === null
            ? null
            : JSON.stringify(payload.userAnswer)
          : existing.user_answer_json;
      const nextFlagged = payload.flagged !== undefined ? (payload.flagged ? 1 : 0) : existing.flagged;
      savedFlagged = Boolean(nextFlagged);
      db.prepare('UPDATE exam_items SET user_answer_json = ?, flagged = ? WHERE id = ?').run(
        nextAns,
        nextFlagged,
        payload.itemId,
      );
    }

    // Monotonic elapsed time (never regresses)
    const wallElapsed =
      String(sRow.mode) === 'mock_exam' && Number.isFinite(Date.parse(String(sRow.started_at)))
        ? Math.max(0, Math.floor((Date.now() - Date.parse(String(sRow.started_at))) / 1000))
        : 0;
    const reqElapsed =
      payload.elapsedSeconds !== undefined && Number.isFinite(payload.elapsedSeconds)
        ? Math.max(0, Math.round(payload.elapsedSeconds))
        : 0;
    nextElapsed = Math.max(nextElapsed, reqElapsed, wallElapsed);
    if (String(sRow.mode) === 'mock_exam') {
      nextElapsed = Math.min(Number(sRow.duration_minutes || 60) * 60, nextElapsed);
    }

    answeredCount = countAnsweredItemsFast(db, sessionId);
    db.prepare('UPDATE exam_sessions SET elapsed_seconds = ?, answered_count = ? WHERE id = ?').run(
      nextElapsed,
      answeredCount,
      sessionId,
    );
  });

  return {
    ok: true,
    sessionId,
    itemId: payload.itemId,
    flagged: savedFlagged,
    answeredCount,
    elapsedSeconds: nextElapsed,
    serverNow: new Date().toISOString(),
  };
}

export function syncWrongBookOnGrade(
  db: DatabaseSync,
  courseId: string,
  questionId: string,
  userAnswer: string | string[] | null,
  isCorrect: boolean,
  ratio: number,
  settings: AppSettings,
): void {
  // Ensure question still exists in questions table (not deleted)
  const qExists = db.prepare('SELECT id FROM questions WHERE id = ?').get(questionId);
  if (!qExists) return;

  const now = new Date().toISOString();
  const existing = db
    .prepare('SELECT * FROM wrong_book WHERE question_id = ?')
    .get(questionId) as Record<string, unknown> | undefined;

  if (!isCorrect) {
    if (existing) {
      db.prepare(`
        UPDATE wrong_book
        SET wrong_count = wrong_count + 1,
            consecutive_correct = 0,
            status = 'active',
            last_user_answer_json = ?,
            last_score_ratio = ?,
            last_wrong_at = ?,
            updated_at = ?
        WHERE id = ?
      `).run(
        userAnswer === null ? null : JSON.stringify(userAnswer),
        ratio,
        now,
        now,
        String(existing.id),
      );
    } else {
      db.prepare(`
        INSERT INTO wrong_book (
          id, course_id, question_id, wrong_count, consecutive_correct, status,
          last_user_answer_json, last_score_ratio, note, first_wrong_at, last_wrong_at, updated_at
        ) VALUES (?, ?, ?, 1, 0, 'active', ?, ?, '', ?, ?, ?)
      `).run(
        genId('wb'),
        courseId,
        questionId,
        userAnswer === null ? null : JSON.stringify(userAnswer),
        ratio,
        now,
        now,
        now,
      );
    }
  } else if (existing && String(existing.status) === 'active') {
    const nextConsecutive = Number(existing.consecutive_correct || 0) + 1;
    const nextStatus: WrongBookStatus =
      nextConsecutive >= settings.wrongMasteryThreshold ? 'mastered' : 'active';
    db.prepare(`
      UPDATE wrong_book
      SET consecutive_correct = ?, status = ?, last_score_ratio = ?, updated_at = ?
      WHERE id = ?
    `).run(nextConsecutive, nextStatus, ratio, now, String(existing.id));
  }
}

function syncWrongBookOnManualAdjust(
  db: DatabaseSync,
  courseId: string,
  questionId: string,
  userAnswer: string | string[] | null,
  prevIsCorrect: boolean,
  nextIsCorrect: boolean,
  ratio: number,
  settings: AppSettings,
): void {
  const qExists = db.prepare('SELECT id FROM questions WHERE id = ?').get(questionId);
  if (!qExists) return;

  const now = new Date().toISOString();
  const existing = db
    .prepare('SELECT * FROM wrong_book WHERE question_id = ?')
    .get(questionId) as Record<string, unknown> | undefined;

  if (prevIsCorrect === nextIsCorrect) {
    if (existing) {
      db.prepare('UPDATE wrong_book SET last_score_ratio = ?, updated_at = ? WHERE id = ?').run(
        ratio,
        now,
        String(existing.id),
      );
    }
    return;
  }

  if (prevIsCorrect && !nextIsCorrect) {
    // Flipped from correct -> wrong: add or reactivate in wrong_book
    if (existing) {
      db.prepare(`
        UPDATE wrong_book
        SET wrong_count = wrong_count + 1,
            consecutive_correct = 0,
            status = 'active',
            last_user_answer_json = ?,
            last_score_ratio = ?,
            last_wrong_at = ?,
            updated_at = ?
        WHERE id = ?
      `).run(
        userAnswer === null ? null : JSON.stringify(userAnswer),
        ratio,
        now,
        now,
        String(existing.id),
      );
    } else {
      db.prepare(`
        INSERT INTO wrong_book (
          id, course_id, question_id, wrong_count, consecutive_correct, status,
          last_user_answer_json, last_score_ratio, note, first_wrong_at, last_wrong_at, updated_at
        ) VALUES (?, ?, ?, 1, 0, 'active', ?, ?, '', ?, ?, ?)
      `).run(
        genId('wb'),
        courseId,
        questionId,
        userAnswer === null ? null : JSON.stringify(userAnswer),
        ratio,
        now,
        now,
        now,
      );
    }
    return;
  }

  // Flipped from wrong -> correct
  if (!existing) return;

  // Count how many graded wrong attempts remain for this question
  const gradedHistory = db
    .prepare(`
      SELECT ei.is_correct
      FROM exam_items ei
      JOIN exam_sessions es ON es.id = ei.session_id
      WHERE es.course_id = ? AND ei.question_id = ? AND ei.is_graded = 1
      ORDER BY COALESCE(es.submitted_at, es.started_at) ASC, ei.order_index ASC
    `)
    .all(courseId, questionId) as Array<{ is_correct: number }>;

  const remainingWrongCount = gradedHistory.filter((r) => !r.is_correct).length;
  let trailingCorrect = 0;
  for (let i = gradedHistory.length - 1; i >= 0; i--) {
    if (gradedHistory[i].is_correct) trailingCorrect++;
    else break;
  }

  const prevWrongCount = Number(existing.wrong_count || 1);
  const hasUserNote = Boolean(String(existing.note || '').trim());

  if (remainingWrongCount === 0 && prevWrongCount <= 1 && !hasUserNote) {
    // Only entered wrong_book due to this single adjusted item; cleanly remove
    db.prepare('DELETE FROM wrong_book WHERE id = ?').run(String(existing.id));
    return;
  }

  const nextWrongCount = Math.max(remainingWrongCount, Math.max(0, prevWrongCount - 1));
  const nextStatus: WrongBookStatus =
    nextWrongCount === 0 || trailingCorrect >= settings.wrongMasteryThreshold ? 'mastered' : 'active';
  db.prepare(`
    UPDATE wrong_book
    SET wrong_count = ?, consecutive_correct = ?, status = ?, last_score_ratio = ?, updated_at = ?
    WHERE id = ?
  `).run(Math.max(1, nextWrongCount), trailingCorrect, nextStatus, ratio, now, String(existing.id));
}

export function gradeSingleExamItem(
  db: DatabaseSync,
  sessionId: string,
  itemId: string,
  userAnswer?: string | string[] | null,
): ExamSessionDetail | null {
  const detail = getExamSessionDetail(db, sessionId);
  if (!detail) return null;
  if (detail.status === 'submitted') {
    throw new HttpValidationError('试卷已提交，不能重复执行自动判题。', 409);
  }
  const item = detail.items.find((i) => i.id === itemId);
  if (!item || !item.question) return null;

  // Idempotent guard: already-graded item must not accumulate wrong_book / mastery counts again
  if (item.isGraded) {
    return detail;
  }

  const settings = getPublicAppSettings(db);
  const effectiveAnswer =
    isPastDeadline(detail.deadlineAt, 0)
      ? item.userAnswer
      : userAnswer !== undefined
        ? userAnswer
        : item.userAnswer;
  const grading = gradeQuestion(item.question, effectiveAnswer, item.maxScore, settings);

  runInTransaction(db, () => {
    const res = db
      .prepare(`
        UPDATE exam_items
        SET user_answer_json = ?, is_graded = 1, is_correct = ?, auto_score = ?,
            final_score = ?, manual_adjusted = 0, grading_detail_json = ?
        WHERE id = ? AND session_id = ? AND is_graded = 0
      `)
      .run(
        effectiveAnswer === null ? null : JSON.stringify(effectiveAnswer),
        grading.isCorrect ? 1 : 0,
        grading.autoScore,
        grading.autoScore,
        JSON.stringify(grading),
        itemId,
        sessionId,
      );
    if (Number(res.changes) > 0) {
      syncWrongBookOnGrade(
        db,
        detail.courseId,
        item.questionId,
        effectiveAnswer,
        grading.isCorrect,
        grading.ratio,
        settings,
      );
      recomputeSessionTotals(db, sessionId);
    }
  });

  return getExamSessionDetail(db, sessionId);
}

export function submitExamSession(
  db: DatabaseSync,
  sessionId: string,
  options?: {
    elapsedSeconds?: number;
    answers?: Record<string, string | string[] | null>;
  },
): ExamSessionDetail | null {
  const detail = getExamSessionDetail(db, sessionId);
  if (!detail) return null;

  // Idempotent guard: re-submitting an already submitted session returns the frozen result
  if (detail.status === 'submitted') {
    return detail;
  }

  const settings = getPublicAppSettings(db);
  const now = new Date().toISOString();
  // Allow only a 1-second grace window for client auto-submit right at 00:00;
  // late answers typed after deadline are NOT accepted in timed mock exams.
  const pastDeadline = isPastDeadline(detail.deadlineAt, 1000);

  runInTransaction(db, () => {
    const updateItem = db.prepare(`
      UPDATE exam_items
      SET user_answer_json = ?, is_graded = 1, is_correct = ?, auto_score = ?, final_score = ?, grading_detail_json = ?
      WHERE id = ? AND is_graded = 0
    `);

    for (const item of detail.items) {
      if (!item.question) continue;
      if (item.isGraded && item.gradingDetail) continue;

      let effectiveAnswer = item.userAnswer;
      if (!pastDeadline && options?.answers && Object.prototype.hasOwnProperty.call(options.answers, item.id)) {
        effectiveAnswer = options.answers[item.id] ?? null;
      }

      const grading = gradeQuestion(item.question, effectiveAnswer, item.maxScore, settings);
      const res = updateItem.run(
        effectiveAnswer === null ? null : JSON.stringify(effectiveAnswer),
        grading.isCorrect ? 1 : 0,
        grading.autoScore,
        grading.autoScore,
        JSON.stringify(grading),
        item.id,
      );
      if (Number(res.changes) > 0) {
        syncWrongBookOnGrade(
          db,
          detail.courseId,
          item.questionId,
          effectiveAnswer,
          grading.isCorrect,
          grading.ratio,
          settings,
        );
      }
    }

    const reqElapsed =
      options?.elapsedSeconds !== undefined && Number.isFinite(options.elapsedSeconds)
        ? Math.max(0, Math.round(options.elapsedSeconds))
        : 0;
    let finalElapsed = Math.max(detail.elapsedSeconds, reqElapsed);
    if (detail.mode === 'mock_exam') {
      finalElapsed = Math.min(detail.durationMinutes * 60, finalElapsed);
    }

    db.prepare(`
      UPDATE exam_sessions
      SET status = 'submitted',
          elapsed_seconds = ?,
          submitted_at = COALESCE(submitted_at, ?)
      WHERE id = ?
    `).run(finalElapsed, now, sessionId);
    recomputeSessionTotals(db, sessionId);
  });

  return getExamSessionDetail(db, sessionId);
}

export function adjustExamItemScore(
  db: DatabaseSync,
  sessionId: string,
  itemId: string,
  finalScore: number,
  extraDetail?: Partial<GradingDetail>,
): ExamSessionDetail | null {
  const detail = getExamSessionDetail(db, sessionId);
  if (!detail) return null;
  const item = detail.items.find((i) => i.id === itemId);
  if (!item) return null;
  if (!item.isGraded) {
    throw new HttpValidationError('该题尚未判分，无法调整得分。', 409);
  }
  const settings = getPublicAppSettings(db);

  const clamped = Math.max(0, Math.min(item.maxScore, Math.round(finalScore * 2) / 2));
  const ratio = item.maxScore > 0 ? Number((clamped / item.maxScore).toFixed(4)) : 0;
  const isSubjective = item.question ? SUBJECTIVE_TYPES.includes(item.question.type) : false;
  const prevIsCorrect = Boolean(item.isCorrect);
  const nextIsCorrect = isSubjective ? ratio >= settings.subjectivePassRatio : clamped >= item.maxScore;

  const nextDetail: GradingDetail | null = item.gradingDetail
    ? { ...item.gradingDetail, ...extraDetail, ratio, isCorrect: nextIsCorrect }
    : null;

  runInTransaction(db, () => {
    db.prepare(`
      UPDATE exam_items
      SET final_score = ?, is_correct = ?, manual_adjusted = 1, grading_detail_json = ?
      WHERE id = ?
    `).run(clamped, nextIsCorrect ? 1 : 0, nextDetail ? JSON.stringify(nextDetail) : null, itemId);

    syncWrongBookOnManualAdjust(
      db,
      detail.courseId,
      item.questionId,
      item.userAnswer,
      prevIsCorrect,
      nextIsCorrect,
      ratio,
      settings,
    );
    recomputeSessionTotals(db, sessionId);
  });

  return getExamSessionDetail(db, sessionId);
}

export function deleteExamSession(db: DatabaseSync, sessionId: string): boolean {
  const res = db.prepare('DELETE FROM exam_sessions WHERE id = ?').run(sessionId);
  return Number(res.changes) > 0;
}

// ============================================================
// Wrong Book
// ============================================================

export function listWrongBook(
  db: DatabaseSync,
  filter: {
    courseId: string;
    status?: WrongBookStatus | 'all';
    type?: QuestionType;
    chapter?: string;
    sortBy?: 'wrong_count' | 'last_wrong_at';
  },
): WrongBookEntry[] {
  const where: string[] = ['w.course_id = ?', 'q.deleted_at IS NULL'];
  const params: Array<string> = [filter.courseId];

  if (filter.status && filter.status !== 'all') {
    where.push('w.status = ?');
    params.push(filter.status);
  }
  if (filter.type) {
    where.push('q.type = ?');
    params.push(filter.type);
  }
  if (filter.chapter) {
    where.push('q.chapter = ?');
    params.push(filter.chapter);
  }

  const orderSql =
    filter.sortBy === 'wrong_count'
      ? 'w.wrong_count DESC, w.last_wrong_at DESC'
      : 'w.last_wrong_at DESC, w.wrong_count DESC';

  const rows = db
    .prepare(`
      SELECT w.*,
             q.id AS q_id, q.course_id AS q_course_id, q.bank_id AS q_bank_id,
             b.name AS q_bank_name, q.external_no AS q_external_no, q.chapter AS q_chapter,
             q.type AS q_type, q.sub_type AS q_sub_type, q.difficulty AS q_difficulty,
             q.default_score AS q_default_score, q.stem AS q_stem, q.options_json AS q_options_json,
             q.answer_json AS q_answer_json, q.accepted_aliases_json AS q_accepted_aliases_json,
             q.scoring_points_json AS q_scoring_points_json, q.explanation AS q_explanation,
             q.explanation_images_json AS q_explanation_images_json, q.source_ref AS q_source_ref,
             q.tags_json AS q_tags_json, q.content_hash AS q_content_hash,
             q.created_at AS q_created_at, q.updated_at AS q_updated_at
      FROM wrong_book w
      JOIN questions q ON q.id = w.question_id
      LEFT JOIN question_banks b ON b.id = q.bank_id
      WHERE ${where.join(' AND ')}
      ORDER BY ${orderSql}
    `)
    .all(...params) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    courseId: String(r.course_id),
    questionId: String(r.question_id),
    wrongCount: Number(r.wrong_count || 1),
    consecutiveCorrect: Number(r.consecutive_correct || 0),
    status: String(r.status) as WrongBookStatus,
    lastUserAnswer: r.last_user_answer_json
      ? safeJsonParse<string | string[]>(String(r.last_user_answer_json), '')
      : null,
    lastScoreRatio: Number(r.last_score_ratio || 0),
    note: String(r.note || ''),
    firstWrongAt: String(r.first_wrong_at),
    lastWrongAt: String(r.last_wrong_at),
    updatedAt: String(r.updated_at),
    question: mapQuestionRow({
      id: String(r.q_id),
      course_id: String(r.q_course_id),
      bank_id: String(r.q_bank_id),
      bank_name: r.q_bank_name ? String(r.q_bank_name) : undefined,
      external_no: String(r.q_external_no || ''),
      chapter: String(r.q_chapter || ''),
      type: String(r.q_type) as QuestionType,
      sub_type: r.q_sub_type ? String(r.q_sub_type) : null,
      difficulty: String(r.q_difficulty) as Difficulty,
      default_score: Number(r.q_default_score || 1),
      stem: String(r.q_stem || ''),
      options_json: String(r.q_options_json || '[]'),
      answer_json: String(r.q_answer_json || '""'),
      accepted_aliases_json: String(r.q_accepted_aliases_json || '[]'),
      scoring_points_json: String(r.q_scoring_points_json || '[]'),
      explanation: String(r.q_explanation || ''),
      explanation_images_json: String(r.q_explanation_images_json || '[]'),
      source_ref: String(r.q_source_ref || ''),
      tags_json: String(r.q_tags_json || '[]'),
      content_hash: String(r.q_content_hash || ''),
      created_at: String(r.q_created_at || ''),
      updated_at: String(r.q_updated_at || ''),
    }),
  }));
}

export function updateWrongBookEntry(
  db: DatabaseSync,
  id: string,
  patch: { note?: string; status?: WrongBookStatus },
): boolean {
  const existing = db.prepare('SELECT * FROM wrong_book WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return false;
  const now = new Date().toISOString();
  const nextNote = patch.note !== undefined ? patch.note : String(existing.note || '');
  const nextStatus = patch.status ?? (String(existing.status) as WrongBookStatus);
  const nextConsecutive = patch.status === 'active' ? 0 : Number(existing.consecutive_correct || 0);
  db.prepare(`
    UPDATE wrong_book SET note = ?, status = ?, consecutive_correct = ?, updated_at = ?
    WHERE id = ?
  `).run(nextNote, nextStatus, nextConsecutive, now, id);
  return true;
}

export function deleteWrongBookEntry(db: DatabaseSync, id: string): boolean {
  const res = db.prepare('DELETE FROM wrong_book WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function getHistoricalWrongStatus(db: DatabaseSync, courseId: string): {
  available: boolean;
  total: number;
  alreadyImported: number;
} {
  const row = db.prepare('SELECT value_json FROM app_settings WHERE key = ?').get('se_historical_wrong_nos') as
    | { value_json: string }
    | undefined;
  const nos = safeJsonParse<string[]>(row?.value_json, []);
  if (nos.length === 0) {
    return { available: false, total: 0, alreadyImported: 0 };
  }
  const placeholders = nos.map(() => '?').join(',');
  const matching = db
    .prepare(`SELECT id FROM questions WHERE course_id = ? AND deleted_at IS NULL AND external_no IN (${placeholders})`)
    .all(courseId, ...nos) as Array<{ id: string }>;

  if (matching.length === 0) return { available: false, total: 0, alreadyImported: 0 };

  const existing = db
    .prepare(`SELECT COUNT(*) AS c FROM wrong_book WHERE course_id = ? AND question_id IN (${matching.map(() => '?').join(',')})`)
    .get(courseId, ...matching.map((m) => m.id)) as { c: number };

  return {
    available: Number(existing.c) < matching.length,
    total: matching.length,
    alreadyImported: Number(existing.c),
  };
}

export function importHistoricalSeWrongQuestions(db: DatabaseSync, courseId: string): { importedCount: number } {
  const row = db.prepare('SELECT value_json FROM app_settings WHERE key = ?').get('se_historical_wrong_nos') as
    | { value_json: string }
    | undefined;
  const nos = safeJsonParse<string[]>(row?.value_json, []);
  if (nos.length === 0) {
    return { importedCount: 0 };
  }
  const placeholders = nos.map(() => '?').join(',');
  const matching = db
    .prepare(`SELECT id, external_no FROM questions WHERE course_id = ? AND deleted_at IS NULL AND external_no IN (${placeholders})`)
    .all(courseId, ...nos) as Array<{ id: string; external_no: string }>;

  const now = new Date().toISOString();
  let importedCount = 0;

  runInTransaction(db, () => {
    for (const q of matching) {
      const exists = db.prepare('SELECT id FROM wrong_book WHERE question_id = ?').get(q.id);
      if (exists) continue;
      db.prepare(`
        INSERT INTO wrong_book (
          id, course_id, question_id, wrong_count, consecutive_correct, status,
          last_user_answer_json, last_score_ratio, note, first_wrong_at, last_wrong_at, updated_at
        ) VALUES (?, ?, ?, 1, 0, 'active', NULL, 0, ?, ?, ?, ?)
      `).run(genId('wb'), courseId, q.id, '预置易错题', now, now, now);
      importedCount++;
    }
  });

  return { importedCount };
}

// ============================================================
// Full Backup & Restore (with secret redaction, staging validation & rollback copy)
// ============================================================

export function exportFullBackup(db: DatabaseSync): Record<string, unknown> {
  const rawSettings = db
    .prepare(`SELECT key, value_json, updated_at FROM app_settings WHERE key != 'llm_secret'`)
    .all() as Array<{ key: string; value_json: string; updated_at: string }>;

  // Defensive strip of llmApiKey from any settings row
  const sanitizedSettings = rawSettings.map((row) => {
    if (row.key === 'settings') {
      const parsed = safeJsonParse<Record<string, unknown>>(row.value_json, {});
      delete parsed.llmApiKey;
      delete parsed.hasLlmApiKey;
      delete parsed.clearLlmApiKey;
      return { ...row, value_json: JSON.stringify(parsed) };
    }
    return row;
  });

  return {
    version: '1.1.0',
    exportedAt: new Date().toISOString(),
    scope: 'full_database_without_secrets_or_binary_images',
    courses: db.prepare('SELECT * FROM courses').all(),
    question_banks: db.prepare('SELECT * FROM question_banks').all(),
    questions: db.prepare('SELECT * FROM questions').all(),
    exam_sessions: db.prepare('SELECT * FROM exam_sessions').all(),
    exam_items: db.prepare('SELECT * FROM exam_items').all(),
    wrong_book: db.prepare('SELECT * FROM wrong_book').all(),
    app_settings: sanitizedSettings,
    course_mindmaps: db.prepare('SELECT * FROM course_mindmaps').all(),
    mindmap_node_states: db.prepare('SELECT * FROM mindmap_node_states').all(),
  };
}

function insertBackupIntoDb(
  targetDb: DatabaseSync,
  validated: ReturnType<typeof validateBackupPayload>,
): void {
  const s = (v: unknown, fb = ''): string => (v === null || v === undefined ? fb : String(v));
  const ns = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
  const n = (v: unknown, fb = 0): number => (v === null || v === undefined ? fb : Number(v));
  const nn = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

  targetDb.exec(`
    DELETE FROM mindmap_node_states;
    DELETE FROM course_mindmaps;
    DELETE FROM exam_items;
    DELETE FROM exam_sessions;
    DELETE FROM wrong_book;
    DELETE FROM questions;
    DELETE FROM question_banks;
    DELETE FROM courses;
    DELETE FROM app_settings WHERE key != 'llm_secret';
  `);

  const insCourse = targetDb.prepare(
    'INSERT INTO courses (id, name, code, description, color, is_builtin, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  for (const c of validated.courses) {
    insCourse.run(
      s(c.id),
      s(c.name),
      s(c.code),
      s(c.description),
      s(c.color, '#2563EB'),
      c.is_builtin ? 1 : 0,
      s(c.created_at),
      s(c.updated_at),
    );
  }

  const insBank = targetDb.prepare(
    'INSERT INTO question_banks (id, course_id, name, description, source_type, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  );
  for (const b of validated.question_banks) {
    insBank.run(s(b.id), s(b.course_id), s(b.name), s(b.description), s(b.source_type, 'manual'), s(b.created_at));
  }

  const insQ = targetDb.prepare(`
    INSERT INTO questions (
      id, course_id, bank_id, external_no, chapter, type, sub_type, difficulty,
      default_score, stem, options_json, answer_json, accepted_aliases_json,
      scoring_points_json, explanation, explanation_images_json, source_ref,
      tags_json, content_hash, deleted_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const q of validated.questions) {
    insQ.run(
      s(q.id),
      s(q.course_id),
      s(q.bank_id),
      s(q.external_no),
      s(q.chapter, '未分章节'),
      s(q.type),
      ns(q.sub_type),
      s(q.difficulty, 'medium'),
      n(q.default_score, 1),
      s(q.stem),
      s(q.options_json, '[]'),
      s(q.answer_json, '""'),
      s(q.accepted_aliases_json, '[]'),
      s(q.scoring_points_json, '[]'),
      s(q.explanation),
      s(q.explanation_images_json, '[]'),
      s(q.source_ref),
      s(q.tags_json, '[]'),
      s(q.content_hash),
      ns(q.deleted_at),
      s(q.created_at),
      s(q.updated_at),
    );
  }

  const insSess = targetDb.prepare(`
    INSERT INTO exam_sessions (
      id, course_id, title, mode, feedback_mode, blueprint_id, duration_minutes,
      elapsed_seconds, status, total_score, max_score, objective_score, objective_max_score,
      subjective_score, subjective_max_score, question_count, answered_count, correct_count,
      started_at, deadline_at, submitted_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const sess of validated.exam_sessions) {
    insSess.run(
      s(sess.id),
      s(sess.course_id),
      s(sess.title),
      s(sess.mode),
      s(sess.feedback_mode, 'after_submit'),
      ns(sess.blueprint_id),
      n(sess.duration_minutes, 60),
      n(sess.elapsed_seconds, 0),
      s(sess.status, 'in_progress'),
      n(sess.total_score, 0),
      n(sess.max_score, 0),
      n(sess.objective_score, 0),
      n(sess.objective_max_score, 0),
      n(sess.subjective_score, 0),
      n(sess.subjective_max_score, 0),
      n(sess.question_count, 0),
      n(sess.answered_count, 0),
      n(sess.correct_count, 0),
      s(sess.started_at),
      ns(sess.deadline_at),
      ns(sess.submitted_at),
    );
  }

  const insItem = targetDb.prepare(`
    INSERT INTO exam_items (
      id, session_id, question_id, order_index, max_score, user_answer_json,
      flagged, is_graded, is_correct, auto_score, final_score, manual_adjusted,
      grading_detail_json, question_snapshot_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const it of validated.exam_items) {
    insItem.run(
      s(it.id),
      s(it.session_id),
      s(it.question_id),
      n(it.order_index, 0),
      n(it.max_score, 1),
      ns(it.user_answer_json),
      it.flagged ? 1 : 0,
      it.is_graded ? 1 : 0,
      nn(it.is_correct),
      nn(it.auto_score),
      nn(it.final_score),
      it.manual_adjusted ? 1 : 0,
      ns(it.grading_detail_json),
      ns(it.question_snapshot_json),
    );
  }

  const insWb = targetDb.prepare(`
    INSERT INTO wrong_book (
      id, course_id, question_id, wrong_count, consecutive_correct, status,
      last_user_answer_json, last_score_ratio, note, first_wrong_at, last_wrong_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const w of validated.wrong_book) {
    insWb.run(
      s(w.id),
      s(w.course_id),
      s(w.question_id),
      n(w.wrong_count, 1),
      n(w.consecutive_correct, 0),
      s(w.status, 'active'),
      ns(w.last_user_answer_json),
      n(w.last_score_ratio, 0),
      s(w.note),
      s(w.first_wrong_at),
      s(w.last_wrong_at),
      s(w.updated_at),
    );
  }

  const insSet = targetDb.prepare('INSERT OR REPLACE INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)');
  let restoredSettingsRow = false;
  for (const st of validated.app_settings) {
    const key = s(st.key);
    if (key === 'llm_secret') continue; // Never overwrite local secrets from backup JSON
    let valJson = s(st.value_json);
    if (key === 'settings') {
      restoredSettingsRow = true;
      const parsed = safeJsonParse<Record<string, unknown>>(valJson, {});
      delete parsed.llmApiKey;
      delete parsed.hasLlmApiKey;
      delete parsed.clearLlmApiKey;
      valJson = JSON.stringify(parsed);
    }
    insSet.run(key, valJson, s(st.updated_at, new Date().toISOString()));
  }

  if (!restoredSettingsRow) {
    const { llmApiKey: _omit, ...publicDefaults } = DEFAULT_APP_SETTINGS;
    insSet.run('settings', JSON.stringify(publicDefaults), new Date().toISOString());
  }

  const insMindMap = targetDb.prepare(`
    INSERT INTO course_mindmaps (
      id, course_id, title, description, source_label, video_url, is_builtin, tree_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const mm of validated.course_mindmaps) {
    insMindMap.run(
      s(mm.id),
      s(mm.course_id),
      s(mm.title),
      s(mm.description),
      s(mm.source_label),
      s(mm.video_url),
      mm.is_builtin ? 1 : 0,
      s(mm.tree_json, '{}'),
      s(mm.created_at, new Date().toISOString()),
      s(mm.updated_at, new Date().toISOString()),
    );
  }

  const insNodeState = targetDb.prepare(`
    INSERT INTO mindmap_node_states (
      course_id, map_id, node_id, status, note, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const nsRow of validated.mindmap_node_states) {
    insNodeState.run(
      s(nsRow.course_id),
      s(nsRow.map_id),
      s(nsRow.node_id),
      s(nsRow.status, 'unseen'),
      s(nsRow.note),
      s(nsRow.updated_at, new Date().toISOString()),
    );
  }
}

function createRollbackCopy(db: DatabaseSync, dbPath?: string): string | null {
  if (!dbPath || !fs.existsSync(dbPath)) return null;
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    const backupsDir = path.join(path.dirname(dbPath), 'backups');
    fs.mkdirSync(backupsDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const copyPath = path.join(backupsDir, `pre-restore-${stamp}.db`);
    fs.copyFileSync(dbPath, copyPath);

    // Keep only the 5 most recent pre-restore snapshots
    const files = fs
      .readdirSync(backupsDir)
      .filter((f) => f.startsWith('pre-restore-') && f.endsWith('.db'))
      .sort()
      .reverse();
    for (const stale of files.slice(5)) {
      fs.rmSync(path.join(backupsDir, stale), { force: true });
    }
    return copyPath;
  } catch {
    return null;
  }
}

export function restoreFullBackup(
  db: DatabaseSync,
  backup: unknown,
  options?: { dbPath?: string; allowEmpty?: boolean },
): {
  restoredCourses: number;
  restoredQuestions: number;
  restoredSessions: number;
  restoredWrongBook: number;
  rollbackBackupPath: string | null;
} {
  // 1. Strict schema, enum, JSON & referential validation before touching live DB
  const validated = validateBackupPayload(backup, { allowEmpty: options?.allowEmpty });

  // 2. Stage into an isolated in-memory SQLite DB and verify foreign_key_check & integrity_check
  const stagingDb = new DatabaseSync(':memory:');
  try {
    stagingDb.exec('PRAGMA foreign_keys = ON;');
    createSchema(stagingDb);
    insertBackupIntoDb(stagingDb, validated);
    const fkErrors = stagingDb.prepare('PRAGMA foreign_key_check;').all();
    if (fkErrors.length > 0) {
      throw new HttpValidationError('备份暂存校验失败：存在外键引用不一致。已拒绝恢复以保护现有数据。', 422);
    }
    const integrity = stagingDb.prepare('PRAGMA integrity_check;').get() as { integrity_check?: string };
    if (integrity?.integrity_check !== 'ok') {
      throw new HttpValidationError('备份暂存校验失败：数据库完整性检查未通过。', 422);
    }
  } finally {
    stagingDb.close();
  }

  // 3. Save a rollback snapshot of the live DB before modifying it
  const rollbackBackupPath = createRollbackCopy(db, options?.dbPath);

  // 4. Commit atomically into live DB
  runInTransaction(db, () => {
    insertBackupIntoDb(db, validated);
  });

  return {
    restoredCourses: validated.courses.length,
    restoredQuestions: validated.questions.length,
    restoredSessions: validated.exam_sessions.length,
    restoredWrongBook: validated.wrong_book.length,
    rollbackBackupPath,
  };
}

// ============================================================
// Course Mind Maps & Node Mastery Persistence
// ============================================================

const VALID_MINDMAP_STATUSES = new Set<MindMapMasteryStatus>(['unseen', 'learning', 'mastered']);

function loadMindMapNodeStates(
  db: DatabaseSync,
  courseId: string,
  mapId: string,
): Record<string, MindMapNodeState> {
  const rows = db
    .prepare(
      'SELECT node_id, status, note, updated_at FROM mindmap_node_states WHERE course_id = ? AND map_id = ?',
    )
    .all(courseId, mapId) as Array<{
    node_id: string;
    status: string;
    note: string;
    updated_at: string;
  }>;

  const map: Record<string, MindMapNodeState> = {};
  for (const r of rows) {
    const status = VALID_MINDMAP_STATUSES.has(r.status as MindMapMasteryStatus)
      ? (r.status as MindMapMasteryStatus)
      : 'unseen';
    map[r.node_id] = {
      nodeId: r.node_id,
      status,
      note: r.note || '',
      updatedAt: r.updated_at,
    };
  }
  return map;
}

function mapMindMapRow(db: DatabaseSync, row: Record<string, unknown>): CourseMindMap {
  const id = String(row.id);
  const courseId = String(row.course_id);
  const fallbackRoot: MindMapNode = { id: 'root', title: String(row.title || '知识导图'), children: [] };
  const root = safeJsonParse<MindMapNode>(String(row.tree_json || ''), fallbackRoot);
  return {
    id,
    courseId,
    title: String(row.title || ''),
    description: String(row.description || ''),
    sourceLabel: String(row.source_label || ''),
    videoUrl: row.video_url ? String(row.video_url) : undefined,
    isBuiltin: Boolean(row.is_builtin),
    root,
    nodeStates: loadMindMapNodeStates(db, courseId, id),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function listCourseMindMaps(db: DatabaseSync, courseId: string): CourseMindMap[] {
  const rows = db
    .prepare(
      'SELECT * FROM course_mindmaps WHERE course_id = ? ORDER BY is_builtin DESC, created_at ASC',
    )
    .all(courseId) as Array<Record<string, unknown>>;
  return rows.map((r) => mapMindMapRow(db, r));
}

export function getCourseMindMap(
  db: DatabaseSync,
  courseId: string,
  mapId: string,
): CourseMindMap | null {
  const row = db
    .prepare('SELECT * FROM course_mindmaps WHERE course_id = ? AND id = ?')
    .get(courseId, mapId) as Record<string, unknown> | undefined;
  return row ? mapMindMapRow(db, row) : null;
}

export function createCourseMindMap(
  db: DatabaseSync,
  input: {
    courseId: string;
    title: string;
    description?: string;
    sourceLabel?: string;
    videoUrl?: string;
    root: MindMapNode;
  },
): CourseMindMap {
  const course = getCourseById(db, input.courseId);
  if (!course) {
    throw new HttpValidationError('目标课程不存在。', 404);
  }
  const title = input.title.trim();
  if (!title) {
    throw new HttpValidationError('思维导图标题不能为空。', 400);
  }
  if (!input.root || typeof input.root !== 'object' || !String(input.root.title || '').trim()) {
    throw new HttpValidationError('思维导图根节点内容无效。', 400);
  }
  const id = genId('map');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO course_mindmaps (
      id, course_id, title, description, source_label, video_url, is_builtin, tree_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
  `).run(
    id,
    input.courseId,
    title,
    (input.description || '').trim(),
    (input.sourceLabel || '自定义导入').trim(),
    (input.videoUrl || '').trim(),
    JSON.stringify(input.root),
    now,
    now,
  );
  return getCourseMindMap(db, input.courseId, id)!;
}

export function deleteCourseMindMap(db: DatabaseSync, courseId: string, mapId: string): boolean {
  const existing = db
    .prepare('SELECT id, is_builtin FROM course_mindmaps WHERE course_id = ? AND id = ?')
    .get(courseId, mapId) as { id: string; is_builtin: number } | undefined;
  if (!existing) return false;
  if (existing.is_builtin) {
    throw new HttpValidationError('内置课程思维导图不可删除。', 400);
  }
  const res = db
    .prepare('DELETE FROM course_mindmaps WHERE course_id = ? AND id = ?')
    .run(courseId, mapId);
  return Number(res.changes) > 0;
}

export function upsertMindMapNodeState(
  db: DatabaseSync,
  input: {
    courseId: string;
    mapId: string;
    nodeId: string;
    status?: MindMapMasteryStatus;
    note?: string;
  },
): MindMapNodeState {
  const mapRow = db
    .prepare('SELECT id FROM course_mindmaps WHERE course_id = ? AND id = ?')
    .get(input.courseId, input.mapId) as { id: string } | undefined;
  if (!mapRow) {
    throw new HttpValidationError('目标思维导图不存在。', 404);
  }
  const nodeId = input.nodeId.trim();
  if (!nodeId || nodeId.length > 160) {
    throw new HttpValidationError('无效的导图节点标识。', 400);
  }

  const existing = db
    .prepare(
      'SELECT status, note FROM mindmap_node_states WHERE course_id = ? AND map_id = ? AND node_id = ?',
    )
    .get(input.courseId, input.mapId, nodeId) as { status: string; note: string } | undefined;

  const nextStatus: MindMapMasteryStatus =
    input.status !== undefined
      ? VALID_MINDMAP_STATUSES.has(input.status)
        ? input.status
        : 'unseen'
      : (existing?.status as MindMapMasteryStatus) || 'unseen';
  const nextNote = input.note !== undefined ? String(input.note).slice(0, 2000) : existing?.note || '';
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO mindmap_node_states (course_id, map_id, node_id, status, note, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (course_id, map_id, node_id)
    DO UPDATE SET status = excluded.status, note = excluded.note, updated_at = excluded.updated_at
  `).run(input.courseId, input.mapId, nodeId, nextStatus, nextNote, now);

  return {
    nodeId,
    status: nextStatus,
    note: nextNote,
    updatedAt: now,
  };
}

export function resetMindMapStates(db: DatabaseSync, courseId: string, mapId: string): number {
  const res = db
    .prepare('DELETE FROM mindmap_node_states WHERE course_id = ? AND map_id = ?')
    .run(courseId, mapId);
  return Number(res.changes);
}

export function generateMindMapFromBank(
  db: DatabaseSync,
  courseId: string,
  customTitle?: string,
): CourseMindMap {
  const course = getCourseById(db, courseId);
  if (!course) {
    throw new HttpValidationError('目标课程不存在。', 404);
  }
  const chapters = getChapterStats(db, courseId);
  if (chapters.length === 0) {
    throw new HttpValidationError('当前课程暂无题目，请先导入题库后再自动生成导图。', 400);
  }

  const rows = db
    .prepare('SELECT chapter, type, tags_json FROM questions WHERE course_id = ? AND deleted_at IS NULL')
    .all(courseId) as Array<{ chapter: string; type: string; tags_json: string }>;

  const tagsByChapter = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const ch = row.chapter || '未分章节';
    const tags = safeJsonParse<string[]>(row.tags_json, []);
    let counter = tagsByChapter.get(ch);
    if (!counter) {
      counter = new Map<string, number>();
      tagsByChapter.set(ch, counter);
    }
    for (const rawTag of tags) {
      const t = String(rawTag || '').trim();
      if (!t || t.length > 32) continue;
      counter.set(t, (counter.get(t) || 0) + 1);
    }
  }

  const TYPE_NAME: Record<string, string> = {
    single_choice: '单选题',
    multiple_choice: '多选题',
    true_false: '判断题',
    fill_blank: '填空题',
    term_definition: '名词解释',
    short_answer: '简答题',
    comprehensive: '综合应用题',
  };
  const COLORS: Array<MindMapNode['colorKey']> = ['amber', 'emerald', 'sky', 'violet', 'rose', 'teal'];

  const chapterNodes: MindMapNode[] = chapters.map((ch, idx) => {
    const colorKey = COLORS[idx % COLORS.length];
    const typeSummary = Object.entries(ch.byType)
      .filter(([, cnt]) => Number(cnt) > 0)
      .map(([type, cnt]) => `${TYPE_NAME[type] || type} ${cnt} 题`)
      .join(' · ');

    const tagCounts = Array.from(tagsByChapter.get(ch.chapter)?.entries() || [])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);

    const children: MindMapNode[] =
      tagCounts.length > 0
        ? tagCounts.map(([tag, cnt], tIdx) => ({
            id: `gen-ch-${idx + 1}-tag-${tIdx + 1}`,
            title: tag,
            subtitle: `${cnt} 题关联`,
            colorKey,
            mappedChapters: [ch.chapter],
            searchKeywords: [tag],
            details: [`所属章节：${ch.chapter}`, `题库中包含「${tag}」标签的题目约 ${cnt} 道，点击右侧抽屉可直接读题或刷题。`],
          }))
        : Object.entries(ch.byType)
            .filter(([, cnt]) => Number(cnt) > 0)
            .map(([type, cnt], tIdx) => ({
              id: `gen-ch-${idx + 1}-type-${tIdx + 1}`,
              title: `${TYPE_NAME[type] || type}`,
              subtitle: `${cnt} 题`,
              colorKey,
              mappedChapters: [ch.chapter],
              details: [`${ch.chapter} 包含 ${cnt} 道${TYPE_NAME[type] || type}。`],
            }));

    return {
      id: `gen-ch-${idx + 1}`,
      title: ch.chapter,
      subtitle: `${ch.total} 题`,
      colorKey,
      mappedChapters: [ch.chapter],
      details: [`题量统计：共 ${ch.total} 题`, ...(typeSummary ? [`题型分布：${typeSummary}`] : [])],
      children,
    };
  });

  const title = (customTitle || '').trim() || `${course.name} · 题库章节知识框架`;
  const root: MindMapNode = {
    id: 'root',
    title: course.name,
    subtitle: `共 ${chapters.length} 章 · 题库自动生成`,
    colorKey: 'root',
    details: [
      `本导图由「${course.name}」当前题库的 ${chapters.length} 个章节与高频标签自动生成。`,
      '每个节点已自动关联对应章节题库，点击节点即可在右侧抽屉读题、即时刷题与记录笔记。',
    ],
    children: chapterNodes,
  };

  return createCourseMindMap(db, {
    courseId,
    title,
    description: `基于「${course.name}」题库 ${chapters.length} 个章节与高频考点标签自动构建`,
    sourceLabel: '题库自动生成',
    root,
  });
}
