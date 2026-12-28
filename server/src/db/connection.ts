import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DEFAULT_APP_SETTINGS, type AppSettings } from '@shared/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export type SeedInitStatus = 'seeded' | 'existing' | 'missing_seed' | 'skipped';

export interface DatabaseContext {
  db: DatabaseSync;
  dbPath: string;
  dataDir: string;
  assetsDir: string;
  seedDir: string;
  seedStatus: SeedInitStatus;
  close: () => void;
}

export function resolveSeedDir(customSeedDir?: string): string {
  if (customSeedDir) return path.resolve(customSeedDir);
  if (process.env.EXAM_STUDIO_SEED_DIR) {
    return path.resolve(process.env.EXAM_STUDIO_SEED_DIR);
  }
  // Prefer paths relative to the built/source module location before process.cwd()
  // so packaged/desktop apps do not accidentally pick up files from arbitrary working directories.
  const candidates = [
    path.resolve(__dirname, '../../seed'),
    path.resolve(__dirname, '../../../seed'),
    path.resolve(process.cwd(), 'seed'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'software_engineering.json'))) {
      return dir;
    }
  }
  return candidates[0];
}

export function runInTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    throw err;
  }
}

export function initDatabase(options?: {
  dataDir?: string;
  seedDir?: string;
  skipAutoSeed?: boolean;
}): DatabaseContext {
  const dataDir = path.resolve(
    options?.dataDir || process.env.EXAM_STUDIO_DATA_DIR || path.resolve(__dirname, '../../data'),
  );
  const assetsDir = path.join(dataDir, 'assets');
  const diagramsDir = path.join(assetsDir, 'diagrams');
  const seedDir = resolveSeedDir(options?.seedDir);

  fs.mkdirSync(diagramsDir, { recursive: true });

  const dbPath = path.join(dataDir, 'quiz-studio.db');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  createSchema(db);
  migrateSchema(db);
  ensureDefaultSettings(db);

  let seedStatus: SeedInitStatus = 'skipped';
  if (!options?.skipAutoSeed) {
    seedStatus = seedIfEmpty(db, seedDir, diagramsDir);
  }

  return {
    db,
    dbPath,
    dataDir,
    assetsDir,
    seedDir,
    seedStatus,
    close: () => {
      db.close();
    },
  };
}

export function createSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS courses (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#2563EB',
      is_builtin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS question_banks (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      source_type TEXT NOT NULL DEFAULT 'manual',
      created_at TEXT NOT NULL,
      UNIQUE (id, course_id),
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL,
      bank_id TEXT NOT NULL,
      external_no TEXT NOT NULL DEFAULT '',
      chapter TEXT NOT NULL DEFAULT '未分章节',
      type TEXT NOT NULL,
      sub_type TEXT,
      difficulty TEXT NOT NULL DEFAULT 'medium',
      default_score REAL NOT NULL DEFAULT 1,
      stem TEXT NOT NULL,
      options_json TEXT NOT NULL DEFAULT '[]',
      answer_json TEXT NOT NULL,
      accepted_aliases_json TEXT NOT NULL DEFAULT '[]',
      scoring_points_json TEXT NOT NULL DEFAULT '[]',
      explanation TEXT NOT NULL DEFAULT '',
      explanation_images_json TEXT NOT NULL DEFAULT '[]',
      source_ref TEXT NOT NULL DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      content_hash TEXT NOT NULL,
      deleted_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
      FOREIGN KEY (bank_id, course_id) REFERENCES question_banks(id, course_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exam_sessions (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL,
      title TEXT NOT NULL,
      mode TEXT NOT NULL,
      feedback_mode TEXT NOT NULL DEFAULT 'after_submit',
      blueprint_id TEXT,
      duration_minutes INTEGER NOT NULL DEFAULT 60,
      elapsed_seconds INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'in_progress',
      total_score REAL NOT NULL DEFAULT 0,
      max_score REAL NOT NULL DEFAULT 0,
      objective_score REAL NOT NULL DEFAULT 0,
      objective_max_score REAL NOT NULL DEFAULT 0,
      subjective_score REAL NOT NULL DEFAULT 0,
      subjective_max_score REAL NOT NULL DEFAULT 0,
      question_count INTEGER NOT NULL DEFAULT 0,
      answered_count INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      started_at TEXT NOT NULL,
      deadline_at TEXT,
      submitted_at TEXT,
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exam_items (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      question_id TEXT NOT NULL,
      order_index INTEGER NOT NULL,
      max_score REAL NOT NULL,
      user_answer_json TEXT,
      flagged INTEGER NOT NULL DEFAULT 0,
      is_graded INTEGER NOT NULL DEFAULT 0,
      is_correct INTEGER,
      auto_score REAL,
      final_score REAL,
      manual_adjusted INTEGER NOT NULL DEFAULT 0,
      grading_detail_json TEXT,
      question_snapshot_json TEXT,
      FOREIGN KEY (session_id) REFERENCES exam_sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS wrong_book (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL,
      question_id TEXT NOT NULL UNIQUE,
      wrong_count INTEGER NOT NULL DEFAULT 1,
      consecutive_correct INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      last_user_answer_json TEXT,
      last_score_ratio REAL NOT NULL DEFAULT 0,
      note TEXT NOT NULL DEFAULT '',
      first_wrong_at TEXT NOT NULL,
      last_wrong_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
      FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS course_mindmaps (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      source_label TEXT NOT NULL DEFAULT '',
      video_url TEXT NOT NULL DEFAULT '',
      is_builtin INTEGER NOT NULL DEFAULT 0,
      tree_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS mindmap_node_states (
      course_id TEXT NOT NULL,
      map_id TEXT NOT NULL,
      node_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'unseen',
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      PRIMARY KEY (course_id, map_id, node_id),
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
      FOREIGN KEY (map_id) REFERENCES course_mindmaps(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_banks_course ON question_banks(course_id);
    CREATE INDEX IF NOT EXISTS idx_questions_course_type ON questions(course_id, type);
    CREATE INDEX IF NOT EXISTS idx_questions_course_chapter ON questions(course_id, chapter);
    CREATE INDEX IF NOT EXISTS idx_questions_course_bank ON questions(course_id, bank_id);
    CREATE INDEX IF NOT EXISTS idx_questions_course_hash ON questions(course_id, content_hash);
    CREATE INDEX IF NOT EXISTS idx_sessions_course ON exam_sessions(course_id, started_at DESC);
    CREATE INDEX IF NOT EXISTS idx_exam_items_session ON exam_items(session_id, order_index);
    CREATE INDEX IF NOT EXISTS idx_exam_items_question ON exam_items(question_id);
    CREATE INDEX IF NOT EXISTS idx_wrong_book_course ON wrong_book(course_id, status);
    CREATE INDEX IF NOT EXISTS idx_mindmaps_course ON course_mindmaps(course_id);
    CREATE INDEX IF NOT EXISTS idx_mindmap_states_map ON mindmap_node_states(course_id, map_id);
  `);
}

function hasColumn(db: DatabaseSync, table: string, column: string): boolean {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return rows.some((r) => r.name === column);
}

function migrateSchema(db: DatabaseSync): void {
  if (!hasColumn(db, 'questions', 'deleted_at')) {
    db.exec('ALTER TABLE questions ADD COLUMN deleted_at TEXT;');
  }
  if (!hasColumn(db, 'exam_sessions', 'deadline_at')) {
    db.exec('ALTER TABLE exam_sessions ADD COLUMN deadline_at TEXT;');
  }
  if (!hasColumn(db, 'exam_items', 'question_snapshot_json')) {
    db.exec('ALTER TABLE exam_items ADD COLUMN question_snapshot_json TEXT;');
  }
  // Ensure unique index on question_banks(id, course_id) for older databases
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_banks_id_course ON question_banks(id, course_id);');

  // Migrate legacy embedded llmApiKey out of public 'settings' into dedicated 'llm_secret' key
  const row = db.prepare('SELECT value_json FROM app_settings WHERE key = ?').get('settings') as
    | { value_json: string }
    | undefined;
  if (row) {
    try {
      const parsed = JSON.parse(row.value_json) as Record<string, unknown>;
      if (typeof parsed.llmApiKey === 'string') {
        const legacyKey = parsed.llmApiKey.trim();
        const now = new Date().toISOString();
        if (legacyKey) {
          const existingSecret = db
            .prepare('SELECT value_json FROM app_settings WHERE key = ?')
            .get('llm_secret') as { value_json: string } | undefined;
          if (!existingSecret) {
            db.prepare('INSERT OR REPLACE INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)').run(
              'llm_secret',
              JSON.stringify({ llmApiKey: legacyKey }),
              now,
            );
          }
        }
        delete parsed.llmApiKey;
        db.prepare('UPDATE app_settings SET value_json = ?, updated_at = ? WHERE key = ?').run(
          JSON.stringify(parsed),
          now,
          'settings',
        );
      }
    } catch {
      // ignore malformed legacy json
    }
  }
}

function ensureDefaultSettings(db: DatabaseSync): void {
  const row = db.prepare('SELECT value_json FROM app_settings WHERE key = ?').get('settings') as
    | { value_json: string }
    | undefined;
  if (!row) {
    const now = new Date().toISOString();
    const { llmApiKey: _omit, ...publicDefaults } = DEFAULT_APP_SETTINGS satisfies AppSettings;
    db.prepare('INSERT INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)').run(
      'settings',
      JSON.stringify(publicDefaults),
      now,
    );
  }
}

interface SeedPayload {
  version?: string;
  course: {
    code: string;
    name: string;
    description: string;
    color: string;
    isBuiltin: boolean;
  };
  banks: Array<{
    key: string;
    name: string;
    description: string;
    sourceType: string;
  }>;
  historicalWrongExternalNos?: string[];
  questions: Array<{
    bankKey: string;
    externalNo: string;
    chapter: string;
    type: string;
    subType: string | null;
    difficulty: string;
    defaultScore: number;
    stem: string;
    options: unknown[];
    answer: unknown;
    acceptedAliases: unknown[];
    scoringPoints: unknown[];
    explanation: string;
    explanationImages: string[];
    sourceRef: string;
    tags: string[];
    contentHash: string;
  }>;
}

function seedIfEmpty(db: DatabaseSync, seedDir: string, targetDiagramsDir: string): SeedInitStatus {
  const countRow = db.prepare('SELECT COUNT(*) as c FROM courses').get() as { c: number };
  if (countRow.c > 0) {
    copySeedDiagrams(seedDir, targetDiagramsDir);
    syncBuiltinSeedUpdates(db, seedDir);
    syncBuiltinMindMaps(db, seedDir);
    return 'existing';
  }

  const seedFile = path.join(seedDir, 'software_engineering.json');
  if (!fs.existsSync(seedFile)) {
    return 'missing_seed';
  }

  copySeedDiagrams(seedDir, targetDiagramsDir);

  const payload = JSON.parse(fs.readFileSync(seedFile, 'utf-8')) as SeedPayload;
  const now = new Date().toISOString();
  const courseId = 'course-se-2026';

  runInTransaction(db, () => {
    db.prepare(`
      INSERT INTO courses (id, name, code, description, color, is_builtin, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      courseId,
      payload.course.name,
      payload.course.code,
      payload.course.description,
      payload.course.color,
      payload.course.isBuiltin ? 1 : 0,
      now,
      now,
    );

    const bankIdMap = new Map<string, string>();
    const insertBank = db.prepare(`
      INSERT INTO question_banks (id, course_id, name, description, source_type, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const bank of payload.banks) {
      const bankId = `bank-se-${bank.key}`;
      bankIdMap.set(bank.key, bankId);
      insertBank.run(bankId, courseId, bank.name, bank.description, bank.sourceType, now);
    }

    const insertQuestion = db.prepare(`
      INSERT INTO questions (
        id, course_id, bank_id, external_no, chapter, type, sub_type, difficulty,
        default_score, stem, options_json, answer_json, accepted_aliases_json,
        scoring_points_json, explanation, explanation_images_json, source_ref,
        tags_json, content_hash, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const q of payload.questions) {
      const bankId = bankIdMap.get(q.bankKey) || Array.from(bankIdMap.values())[0];
      const qId = `q-se-${q.bankKey}-${q.externalNo.toLowerCase()}-${crypto.randomBytes(2).toString('hex')}`;
      insertQuestion.run(
        qId,
        courseId,
        bankId,
        q.externalNo,
        q.chapter,
        q.type,
        q.subType ?? null,
        q.difficulty,
        q.defaultScore,
        q.stem,
        JSON.stringify(q.options ?? []),
        JSON.stringify(q.answer),
        JSON.stringify(q.acceptedAliases ?? []),
        JSON.stringify(q.scoringPoints ?? []),
        q.explanation ?? '',
        JSON.stringify(q.explanationImages ?? []),
        q.sourceRef ?? '',
        JSON.stringify(q.tags ?? []),
        q.contentHash,
        now,
        now,
      );
    }

    if (payload.historicalWrongExternalNos?.length) {
      db.prepare(`
        INSERT OR REPLACE INTO app_settings (key, value_json, updated_at)
        VALUES (?, ?, ?)
      `).run('se_historical_wrong_nos', JSON.stringify(payload.historicalWrongExternalNos), now);
    }

    db.prepare(`
      INSERT OR REPLACE INTO app_settings (key, value_json, updated_at)
      VALUES (?, ?, ?)
    `).run('se_seed_version', JSON.stringify(payload.version || '1.0.0'), now);
  });

  syncBuiltinMindMaps(db, seedDir);
  return 'seeded';
}

/**
 * Safely merge newly added built-in seed banks and questions into an existing database
 * (e.g. when upgrading ExamStudio from v1.0.5 -> v1.0.6) without touching user progress,
 * exam sessions, wrong book entries, or custom courses/banks.
 */
function syncBuiltinSeedUpdates(db: DatabaseSync, seedDir: string): void {
  const seedFile = path.join(seedDir, 'software_engineering.json');
  if (!fs.existsSync(seedFile)) return;

  const courseId = 'course-se-2026';
  const builtinCourse = db
    .prepare('SELECT id FROM courses WHERE id = ?')
    .get(courseId) as { id: string } | undefined;
  if (!builtinCourse) return;

  let payload: SeedPayload;
  try {
    payload = JSON.parse(fs.readFileSync(seedFile, 'utf-8')) as SeedPayload;
  } catch {
    return;
  }

  const targetVersion = payload.version || '1.0.0';
  const versionRow = db
    .prepare('SELECT value_json FROM app_settings WHERE key = ?')
    .get('se_seed_version') as { value_json: string } | undefined;
  let currentVersion = '';
  if (versionRow) {
    try {
      currentVersion = String(JSON.parse(versionRow.value_json) || '');
    } catch {
      currentVersion = '';
    }
  }

  const existingBankRows = db
    .prepare('SELECT id FROM question_banks WHERE course_id = ?')
    .all(courseId) as Array<{ id: string }>;
  const existingBankIds = new Set(existingBankRows.map((r) => r.id));
  const hasMissingBank = payload.banks.some((b) => !existingBankIds.has(`bank-se-${b.key}`));

  if (currentVersion === targetVersion && !hasMissingBank) {
    return;
  }

  const now = new Date().toISOString();
  runInTransaction(db, () => {
    db.prepare(`
      UPDATE courses SET description = ?, updated_at = ?
      WHERE id = ? AND is_builtin = 1
    `).run(payload.course.description, now, courseId);

    const existingBankRowsInTx = db
      .prepare('SELECT id, name FROM question_banks WHERE course_id = ?')
      .all(courseId) as Array<{ id: string; name: string }>;
    const existingBankIdSet = new Set(existingBankRowsInTx.map((r) => r.id));
    const existingBankByName = new Map(existingBankRowsInTx.map((r) => [r.name, r.id]));

    // Collect existing rows (active & soft-deleted) to both update built-in questions in-place
    // (preserving id, wrong_book, exam_items) and insert brand-new questions without duplicates.
    const existingRows = db
      .prepare('SELECT id, bank_id, external_no, content_hash, deleted_at FROM questions WHERE course_id = ?')
      .all(courseId) as Array<{
      id: string;
      bank_id: string;
      external_no: string;
      content_hash: string;
      deleted_at: string | null;
    }>;
    const existingHashes = new Set(existingRows.map((r) => r.content_hash));
    const existingByBankNo = new Map(existingRows.map((r) => [`${r.bank_id}::${r.external_no}`, r]));

    const insertBank = db.prepare(`
      INSERT OR IGNORE INTO question_banks (id, course_id, name, description, source_type, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const updateBank = db.prepare(`
      UPDATE question_banks SET name = ?, description = ?
      WHERE id = ? AND course_id = ?
    `);
    const bankMetaMap = new Map(payload.banks.map((b) => [b.key, b]));
    const bankIdMap = new Map<string, string>();
    for (const bank of payload.banks) {
      const canonicalId = `bank-se-${bank.key}`;
      if (existingBankIdSet.has(canonicalId)) {
        bankIdMap.set(bank.key, canonicalId);
        updateBank.run(bank.name, bank.description, canonicalId, courseId);
      } else if (existingBankByName.has(bank.name)) {
        // Legacy bank already exists under an earlier ID (e.g. bank-se-quiz_1215)
        const legacyId = existingBankByName.get(bank.name)!;
        bankIdMap.set(bank.key, legacyId);
        updateBank.run(bank.name, bank.description, legacyId, courseId);
      } else {
        bankIdMap.set(bank.key, canonicalId);
      }
    }

    const insertQuestion = db.prepare(`
      INSERT INTO questions (
        id, course_id, bank_id, external_no, chapter, type, sub_type, difficulty,
        default_score, stem, options_json, answer_json, accepted_aliases_json,
        scoring_points_json, explanation, explanation_images_json, source_ref,
        tags_json, content_hash, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const updateQuestion = db.prepare(`
      UPDATE questions
      SET chapter = ?, type = ?, sub_type = ?, difficulty = ?, default_score = ?,
          stem = ?, options_json = ?, answer_json = ?, accepted_aliases_json = ?,
          scoring_points_json = ?, explanation = ?, explanation_images_json = ?,
          source_ref = ?, tags_json = ?, content_hash = ?, updated_at = ?
      WHERE id = ? AND deleted_at IS NULL
    `);

    for (const q of payload.questions) {
      const bankId = bankIdMap.get(q.bankKey) || Array.from(bankIdMap.values())[0];
      const bankNoKey = `${bankId}::${q.externalNo}`;
      const existingMatch = existingByBankNo.get(bankNoKey);
      if (existingMatch) {
        if (existingMatch.deleted_at === null) {
          updateQuestion.run(
            q.chapter,
            q.type,
            q.subType ?? null,
            q.difficulty,
            q.defaultScore,
            q.stem,
            JSON.stringify(q.options ?? []),
            JSON.stringify(q.answer),
            JSON.stringify(q.acceptedAliases ?? []),
            JSON.stringify(q.scoringPoints ?? []),
            q.explanation ?? '',
            JSON.stringify(q.explanationImages ?? []),
            q.sourceRef ?? '',
            JSON.stringify(q.tags ?? []),
            q.contentHash,
            now,
            existingMatch.id,
          );
          existingHashes.add(q.contentHash);
        }
        continue;
      }
      if (existingHashes.has(q.contentHash)) {
        continue;
      }
      if (!existingBankIdSet.has(bankId)) {
        const meta = bankMetaMap.get(q.bankKey);
        if (meta) {
          insertBank.run(bankId, courseId, meta.name, meta.description, meta.sourceType, now);
          existingBankIdSet.add(bankId);
        }
      }
      const qId = `q-se-${q.bankKey}-${q.externalNo.toLowerCase()}-${crypto.randomBytes(2).toString('hex')}`;
      insertQuestion.run(
        qId,
        courseId,
        bankId,
        q.externalNo,
        q.chapter,
        q.type,
        q.subType ?? null,
        q.difficulty,
        q.defaultScore,
        q.stem,
        JSON.stringify(q.options ?? []),
        JSON.stringify(q.answer),
        JSON.stringify(q.acceptedAliases ?? []),
        JSON.stringify(q.scoringPoints ?? []),
        q.explanation ?? '',
        JSON.stringify(q.explanationImages ?? []),
        q.sourceRef ?? '',
        JSON.stringify(q.tags ?? []),
        q.contentHash,
        now,
        now,
      );
      existingHashes.add(q.contentHash);
      existingByBankNo.set(bankNoKey, {
        id: qId,
        bank_id: bankId,
        external_no: q.externalNo,
        content_hash: q.contentHash,
        deleted_at: null,
      });
    }

    db.prepare(`
      INSERT OR REPLACE INTO app_settings (key, value_json, updated_at)
      VALUES (?, ?, ?)
    `).run('se_seed_version', JSON.stringify(targetVersion), now);
  });
}

const DIAGRAM_EXT_RE = /\.(?:png|svg|jpg|jpeg|webp)$/i;

function copySeedDiagrams(seedDir: string, targetDiagramsDir: string): void {
  const srcDir = path.join(seedDir, 'diagrams');
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(targetDiagramsDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir)) {
    if (!DIAGRAM_EXT_RE.test(entry)) continue;
    const srcPath = path.join(srcDir, entry);
    const dstPath = path.join(targetDiagramsDir, entry);
    if (!fs.existsSync(dstPath)) {
      fs.copyFileSync(srcPath, dstPath);
    } else {
      const srcStat = fs.statSync(srcPath);
      const dstStat = fs.statSync(dstPath);
      if (srcStat.size !== dstStat.size || srcStat.mtimeMs > dstStat.mtimeMs + 1000) {
        fs.copyFileSync(srcPath, dstPath);
      }
    }
  }
}

interface BuiltinMindMapSeedFile {
  version?: string;
  id: string;
  courseId: string;
  title: string;
  description?: string;
  sourceLabel?: string;
  videoUrl?: string;
  root: unknown;
}

/**
 * Sync built-in course mind maps from seed/mindmaps/*.json without touching
 * user-saved mastery states or notes in mindmap_node_states.
 */
function syncBuiltinMindMaps(db: DatabaseSync, seedDir: string): void {
  const mindmapsDir = path.join(seedDir, 'mindmaps');
  if (!fs.existsSync(mindmapsDir)) return;

  const files = fs
    .readdirSync(mindmapsDir)
    .filter((f) => f.endsWith('.json'))
    .sort();

  for (const fileName of files) {
    const filePath = path.join(mindmapsDir, fileName);
    let payload: BuiltinMindMapSeedFile;
    try {
      payload = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as BuiltinMindMapSeedFile;
    } catch {
      continue;
    }
    if (!payload?.id || !payload?.courseId || !payload?.title || !payload?.root) continue;

    const courseExists = db
      .prepare('SELECT id FROM courses WHERE id = ?')
      .get(payload.courseId) as { id: string } | undefined;
    if (!courseExists) continue;

    const settingKey = `mindmap_seed_ver_${payload.id}`;
    const targetVersion = String(payload.version || '1.0.0');
    const verRow = db
      .prepare('SELECT value_json FROM app_settings WHERE key = ?')
      .get(settingKey) as { value_json: string } | undefined;
    let currentVersion = '';
    if (verRow) {
      try {
        currentVersion = String(JSON.parse(verRow.value_json) || '');
      } catch {
        currentVersion = '';
      }
    }

    const existingMap = db
      .prepare('SELECT id FROM course_mindmaps WHERE id = ?')
      .get(payload.id) as { id: string } | undefined;

    if (existingMap && currentVersion === targetVersion) {
      continue;
    }

    const now = new Date().toISOString();
    runInTransaction(db, () => {
      if (existingMap) {
        db.prepare(`
          UPDATE course_mindmaps
          SET title = ?, description = ?, source_label = ?, video_url = ?, tree_json = ?, updated_at = ?
          WHERE id = ? AND is_builtin = 1
        `).run(
          payload.title,
          payload.description || '',
          payload.sourceLabel || '',
          payload.videoUrl || '',
          JSON.stringify(payload.root),
          now,
          payload.id,
        );
      } else {
        db.prepare(`
          INSERT INTO course_mindmaps (
            id, course_id, title, description, source_label, video_url, is_builtin, tree_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
        `).run(
          payload.id,
          payload.courseId,
          payload.title,
          payload.description || '',
          payload.sourceLabel || '',
          payload.videoUrl || '',
          JSON.stringify(payload.root),
          now,
          now,
        );
      }

      db.prepare(`
        INSERT OR REPLACE INTO app_settings (key, value_json, updated_at)
        VALUES (?, ?, ?)
      `).run(settingKey, JSON.stringify(targetVersion), now);
    });
  }
}
