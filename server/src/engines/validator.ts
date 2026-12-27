import {
  SUBJECTIVE_TYPES,
  type Difficulty,
  type QuestionOption,
  type QuestionType,
  type ScoringPoint,
} from '@shared/types';

export class HttpValidationError extends Error {
  status: number;
  details?: string[];

  constructor(message: string, status = 400, details?: string[]) {
    super(message);
    this.name = 'HttpValidationError';
    this.status = status;
    this.details = details;
  }
}

export const VALID_QUESTION_TYPES = new Set<QuestionType>([
  'single_choice',
  'multiple_choice',
  'true_false',
  'fill_blank',
  'term_definition',
  'short_answer',
  'comprehensive',
]);

export const VALID_DIFFICULTIES = new Set<Difficulty>(['easy', 'medium', 'hard']);

export const VALID_SESSION_MODES = new Set([
  'mock_exam',
  'type_practice',
  'chapter_practice',
  'wrong_book',
]);

export const VALID_FEEDBACK_MODES = new Set(['after_submit', 'instant']);
export const VALID_SESSION_STATUSES = new Set(['in_progress', 'submitted']);
export const VALID_WRONG_STATUSES = new Set(['active', 'mastered']);
export const VALID_BANK_SOURCE_TYPES = new Set([
  'seed',
  'manual',
  'markdown',
  'json',
  'excel',
  'csv',
]);

const SAFE_IMAGE_PATH_RE = /^\/assets\/diagrams\/[A-Za-z0-9._-]+\.(?:png|jpg|jpeg|webp|svg)$/i;

export function isSafeExplanationImage(src: string): boolean {
  if (typeof src !== 'string') return false;
  if (src.includes('..') || src.includes('\\')) return false;
  return SAFE_IMAGE_PATH_RE.test(src.trim());
}

export function sanitizeExplanationImages(images: unknown): {
  valid: string[];
  invalid: string[];
} {
  if (!Array.isArray(images)) return { valid: [], invalid: [] };
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const img of images) {
    const s = String(img ?? '').trim();
    if (!s) continue;
    if (isSafeExplanationImage(s)) {
      if (!valid.includes(s)) valid.push(s);
    } else {
      invalid.push(s);
    }
  }
  return { valid, invalid };
}

export interface QuestionValidationInput {
  type: string;
  difficulty?: string;
  defaultScore?: unknown;
  stem?: unknown;
  options?: unknown;
  answer?: unknown;
  acceptedAliases?: unknown;
  scoringPoints?: unknown;
  explanationImages?: unknown;
}

export function validateQuestionInput(input: QuestionValidationInput): string[] {
  const errors: string[] = [];

  if (!input || typeof input !== 'object') {
    return ['题目对象无效'];
  }

  const type = String(input.type || '') as QuestionType;
  if (!VALID_QUESTION_TYPES.has(type)) {
    errors.push(`未知或不支持的题型「${input.type ?? ''}」`);
    return errors;
  }

  if (input.difficulty !== undefined && !VALID_DIFFICULTIES.has(String(input.difficulty) as Difficulty)) {
    errors.push(`无效难度「${input.difficulty}」`);
  }

  const score = Number(input.defaultScore);
  if (input.defaultScore !== undefined && (!Number.isFinite(score) || score <= 0 || score > 200)) {
    errors.push(`分值必须为大于 0 且不超过 200 的有效数字`);
  }

  const stem = typeof input.stem === 'string' ? input.stem.trim() : '';
  if (!stem) {
    errors.push('题干不能为空');
  }

  const options: QuestionOption[] = Array.isArray(input.options)
    ? input.options.filter((o): o is QuestionOption => Boolean(o && typeof o === 'object'))
    : [];

  if (type === 'single_choice' || type === 'multiple_choice') {
    if (options.length < 2) {
      errors.push(`${type === 'single_choice' ? '单选题' : '多选题'}至少需要 2 个有效选项`);
    }
    const keys = new Set<string>();
    for (const opt of options) {
      const k = String(opt.key || '').trim().toUpperCase();
      const t = String(opt.text || '').trim();
      if (!k || !/^[A-Z]$/.test(k)) {
        errors.push(`选项键「${opt.key ?? ''}」不合法，应为 A–Z 字母`);
      } else if (keys.has(k)) {
        errors.push(`选项键「${k}」重复`);
      } else {
        keys.add(k);
      }
      if (!t) {
        errors.push(`选项 ${k || '?'} 内容不能为空`);
      }
    }

    if (type === 'single_choice') {
      const ans = Array.isArray(input.answer)
        ? String(input.answer[0] ?? '').trim().toUpperCase()
        : String(input.answer ?? '').trim().toUpperCase();
      if (!ans) {
        errors.push('单选题缺少正确答案');
      } else if (keys.size >= 2 && !keys.has(ans)) {
        errors.push(`单选题答案「${ans}」不在选项（${Array.from(keys).join('、')}）中`);
      }
    } else {
      const ansList = Array.isArray(input.answer)
        ? input.answer.map((a) => String(a ?? '').trim().toUpperCase()).filter(Boolean)
        : String(input.answer ?? '')
            .trim()
            .toUpperCase()
            .replace(/[^A-Z]/g, '')
            .split('')
            .filter(Boolean);
      const uniqueAns = Array.from(new Set(ansList));
      if (uniqueAns.length === 0) {
        errors.push('多选题缺少正确答案');
      } else if (keys.size >= 2) {
        const invalidKeys = uniqueAns.filter((k) => !keys.has(k));
        if (invalidKeys.length > 0) {
          errors.push(`多选题答案「${invalidKeys.join('、')}」不在选项（${Array.from(keys).join('、')}）中`);
        }
      }
    }
  } else if (type === 'true_false') {
    const rawAns = Array.isArray(input.answer)
      ? String(input.answer[0] ?? '').trim().toLowerCase()
      : String(input.answer ?? '').trim().toLowerCase();
    if (!['a', 'b', '对', '错', '正确', '错误', 'true', 'false', 't', 'f', '√', '×'].includes(rawAns)) {
      errors.push(`判断题答案「${rawAns || '空'}」无法识别，应为 A/B 或 对/错`);
    }
  } else if (type === 'fill_blank') {
    const blanks = Array.isArray(input.answer)
      ? input.answer.map((v) => String(v ?? '').trim()).filter(Boolean)
      : String(input.answer ?? '')
          .split(/[；;]/)
          .map((v) => v.trim())
          .filter(Boolean);
    if (blanks.length === 0) {
      errors.push('填空题答案不能为空');
    }
    const stemBlankCount = (stem.match(/_{2,}/g) || []).length;
    if (stemBlankCount > 1 && blanks.length > 0 && blanks.length < stemBlankCount) {
      errors.push(`填空题题干含 ${stemBlankCount} 个空位，但答案仅有 ${blanks.length} 项`);
    }
  } else if (SUBJECTIVE_TYPES.includes(type)) {
    const ansText = Array.isArray(input.answer)
      ? input.answer.join('\n').trim()
      : String(input.answer ?? '').trim();
    if (!ansText) {
      errors.push('主观题参考答案不能为空');
    }
    if (Array.isArray(input.scoringPoints) && input.scoringPoints.length > 0) {
      for (let i = 0; i < input.scoringPoints.length; i++) {
        const pt = input.scoringPoints[i] as Partial<ScoringPoint>;
        if (!pt || typeof pt !== 'object') {
          errors.push(`第 ${i + 1} 条得分点格式无效`);
          continue;
        }
        const w = Number(pt.weight);
        if (!Number.isFinite(w) || w <= 0) {
          errors.push(`第 ${i + 1} 条得分点权重必须大于 0`);
        }
        if (!String(pt.label || '').trim()) {
          errors.push(`第 ${i + 1} 条得分点描述不能为空`);
        }
      }
    }
  }

  if (Array.isArray(input.explanationImages)) {
    const { invalid } = sanitizeExplanationImages(input.explanationImages);
    if (invalid.length > 0) {
      errors.push(`包含不合法的参考图路径：${invalid[0]}`);
    }
  }

  return errors;
}

const REQUIRED_BACKUP_TABLES = [
  'courses',
  'question_banks',
  'questions',
  'exam_sessions',
  'exam_items',
  'wrong_book',
  'app_settings',
] as const;

const SUPPORTED_BACKUP_VERSIONS = new Set(['1.0.0', '1.1.0']);

function parseJsonStringField(raw: unknown, fieldName: string, rowLabel: string): unknown {
  if (typeof raw !== 'string') {
    throw new HttpValidationError(`备份校验失败：${rowLabel} 的 ${fieldName} 必须为 JSON 字符串。`, 422);
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpValidationError(`备份校验失败：${rowLabel} 的 ${fieldName} 不是合法 JSON。`, 422);
  }
}

export interface ValidatedBackup {
  version: string;
  courses: Array<Record<string, unknown>>;
  question_banks: Array<Record<string, unknown>>;
  questions: Array<Record<string, unknown>>;
  exam_sessions: Array<Record<string, unknown>>;
  exam_items: Array<Record<string, unknown>>;
  wrong_book: Array<Record<string, unknown>>;
  app_settings: Array<Record<string, unknown>>;
  course_mindmaps: Array<Record<string, unknown>>;
  mindmap_node_states: Array<Record<string, unknown>>;
}

export function validateBackupPayload(
  backup: unknown,
  options?: { allowEmpty?: boolean },
): ValidatedBackup {
  if (!backup || typeof backup !== 'object' || Array.isArray(backup)) {
    throw new HttpValidationError('备份文件格式无效：根节点必须为 JSON 对象。', 400);
  }

  const obj = backup as Record<string, unknown>;

  if (typeof obj.version !== 'string' || !SUPPORTED_BACKUP_VERSIONS.has(obj.version)) {
    throw new HttpValidationError(
      `不支持或缺少备份版本号（version=${String(obj.version ?? '缺失')}），仅支持：${Array.from(SUPPORTED_BACKUP_VERSIONS).join(', ')}。`,
      422,
    );
  }

  const missingTables: string[] = [];
  for (const key of REQUIRED_BACKUP_TABLES) {
    if (!(key in obj) || !Array.isArray(obj[key])) {
      missingTables.push(key);
    }
  }
  if (missingTables.length > 0) {
    throw new HttpValidationError(
      `备份文件缺少必需数据表或格式不是数组：${missingTables.join('、')}。已拒绝恢复以保护现有数据。`,
      422,
    );
  }

  const courses = obj.courses as Array<Record<string, unknown>>;
  const banks = obj.question_banks as Array<Record<string, unknown>>;
  const questions = obj.questions as Array<Record<string, unknown>>;
  const sessions = obj.exam_sessions as Array<Record<string, unknown>>;
  const items = obj.exam_items as Array<Record<string, unknown>>;
  const wrongBook = obj.wrong_book as Array<Record<string, unknown>>;
  const settings = obj.app_settings as Array<Record<string, unknown>>;

  if (!options?.allowEmpty && courses.length === 0 && questions.length === 0) {
    throw new HttpValidationError(
      '备份文件中课程与题目均为空。为防止误清库，已拒绝空备份恢复（如需清空请明确勾选允许空库恢复）。',
      422,
    );
  }

  const requirePlainRow = (row: unknown, table: string, idx: number): Record<string, unknown> => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      throw new HttpValidationError(`备份校验失败：${table}[${idx}] 必须为对象。`, 422);
    }
    return row as Record<string, unknown>;
  };

  const requireNonEmptyId = (row: Record<string, unknown>, field: string, label: string): string => {
    const val = typeof row[field] === 'string' ? row[field].trim() : '';
    if (!val) throw new HttpValidationError(`备份校验失败：${label} 缺少有效的 ${field}。`, 422);
    return val;
  };

  // 1. Validate courses
  const courseIds = new Set<string>();
  courses.forEach((raw, idx) => {
    const label = `courses[${idx}]`;
    const r = requirePlainRow(raw, 'courses', idx);
    const id = requireNonEmptyId(r, 'id', label);
    if (courseIds.has(id)) throw new HttpValidationError(`备份校验失败：courses 存在重复主键 ${id}。`, 422);
    courseIds.add(id);
    if (typeof r.name !== 'string' || !r.name.trim()) {
      throw new HttpValidationError(`备份校验失败：${label} 缺少课程名称。`, 422);
    }
  });

  // 2. Validate question_banks
  const bankCourseMap = new Map<string, string>();
  banks.forEach((raw, idx) => {
    const label = `question_banks[${idx}]`;
    const r = requirePlainRow(raw, 'question_banks', idx);
    const id = requireNonEmptyId(r, 'id', label);
    const cid = requireNonEmptyId(r, 'course_id', label);
    if (bankCourseMap.has(id)) throw new HttpValidationError(`备份校验失败：question_banks 存在重复主键 ${id}。`, 422);
    if (!courseIds.has(cid)) {
      throw new HttpValidationError(`备份校验失败：${label} 引用了不存在的课程 ${cid}。`, 422);
    }
    if (r.source_type !== undefined && !VALID_BANK_SOURCE_TYPES.has(String(r.source_type))) {
      throw new HttpValidationError(`备份校验失败：${label} 的 source_type「${r.source_type}」无效。`, 422);
    }
    bankCourseMap.set(id, cid);
  });

  // 3. Validate questions
  const questionCourseMap = new Map<string, string>();
  questions.forEach((raw, idx) => {
    const label = `questions[${idx}]`;
    const r = requirePlainRow(raw, 'questions', idx);
    const id = requireNonEmptyId(r, 'id', label);
    const cid = requireNonEmptyId(r, 'course_id', label);
    const bid = requireNonEmptyId(r, 'bank_id', label);
    if (questionCourseMap.has(id)) throw new HttpValidationError(`备份校验失败：questions 存在重复主键 ${id}。`, 422);
    if (!courseIds.has(cid)) {
      throw new HttpValidationError(`备份校验失败：${label} 引用了不存在的课程 ${cid}。`, 422);
    }
    const bankCourseId = bankCourseMap.get(bid);
    if (!bankCourseId) {
      throw new HttpValidationError(`备份校验失败：${label} 引用了不存在的题库包 ${bid}。`, 422);
    }
    if (bankCourseId !== cid) {
      throw new HttpValidationError(`备份校验失败：${label} 的题库包 ${bid} 不属于课程 ${cid}。`, 422);
    }

    const qType = String(r.type || '') as QuestionType;
    if (!VALID_QUESTION_TYPES.has(qType)) {
      throw new HttpValidationError(`备份校验失败：${label} 的题型「${r.type}」无效。`, 422);
    }
    if (r.difficulty !== undefined && !VALID_DIFFICULTIES.has(String(r.difficulty) as Difficulty)) {
      throw new HttpValidationError(`备份校验失败：${label} 的难度「${r.difficulty}」无效。`, 422);
    }
    const score = Number(r.default_score ?? 1);
    if (!Number.isFinite(score) || score <= 0) {
      throw new HttpValidationError(`备份校验失败：${label} 的分值无效。`, 422);
    }
    if (typeof r.stem !== 'string' || !r.stem.trim()) {
      throw new HttpValidationError(`备份校验失败：${label} 题干为空。`, 422);
    }

    parseJsonStringField(r.options_json ?? '[]', 'options_json', label);
    parseJsonStringField(r.answer_json, 'answer_json', label);
    parseJsonStringField(r.accepted_aliases_json ?? '[]', 'accepted_aliases_json', label);
    parseJsonStringField(r.scoring_points_json ?? '[]', 'scoring_points_json', label);
    const imgs = parseJsonStringField(r.explanation_images_json ?? '[]', 'explanation_images_json', label);
    if (!Array.isArray(imgs)) {
      throw new HttpValidationError(`备份校验失败：${label} 的 explanation_images_json 必须为数组。`, 422);
    }
    const { invalid } = sanitizeExplanationImages(imgs);
    if (invalid.length > 0) {
      throw new HttpValidationError(`备份校验失败：${label} 包含非法的参考图路径「${invalid[0]}」。`, 422);
    }
    parseJsonStringField(r.tags_json ?? '[]', 'tags_json', label);
    questionCourseMap.set(id, cid);
  });

  // 4. Validate exam_sessions
  const sessionIds = new Set<string>();
  sessions.forEach((raw, idx) => {
    const label = `exam_sessions[${idx}]`;
    const r = requirePlainRow(raw, 'exam_sessions', idx);
    const id = requireNonEmptyId(r, 'id', label);
    const cid = requireNonEmptyId(r, 'course_id', label);
    if (sessionIds.has(id)) throw new HttpValidationError(`备份校验失败：exam_sessions 存在重复主键 ${id}。`, 422);
    if (!courseIds.has(cid)) {
      throw new HttpValidationError(`备份校验失败：${label} 引用了不存在的课程 ${cid}。`, 422);
    }
    if (!VALID_SESSION_MODES.has(String(r.mode || ''))) {
      throw new HttpValidationError(`备份校验失败：${label} 的模式「${r.mode}」无效。`, 422);
    }
    if (r.feedback_mode !== undefined && !VALID_FEEDBACK_MODES.has(String(r.feedback_mode))) {
      throw new HttpValidationError(`备份校验失败：${label} 的反馈模式无效。`, 422);
    }
    if (r.status !== undefined && !VALID_SESSION_STATUSES.has(String(r.status))) {
      throw new HttpValidationError(`备份校验失败：${label} 的状态「${r.status}」无效。`, 422);
    }
    sessionIds.add(id);
  });

  // 5. Validate exam_items
  const itemIds = new Set<string>();
  items.forEach((raw, idx) => {
    const label = `exam_items[${idx}]`;
    const r = requirePlainRow(raw, 'exam_items', idx);
    const id = requireNonEmptyId(r, 'id', label);
    const sid = requireNonEmptyId(r, 'session_id', label);
    const qid = requireNonEmptyId(r, 'question_id', label);
    if (itemIds.has(id)) throw new HttpValidationError(`备份校验失败：exam_items 存在重复主键 ${id}。`, 422);
    if (!sessionIds.has(sid)) {
      throw new HttpValidationError(`备份校验失败：${label} 引用了不存在的会话 ${sid}。`, 422);
    }
    if (!questionCourseMap.has(qid) && !r.question_snapshot_json) {
      throw new HttpValidationError(`备份校验失败：${label} 引用了不存在的题目 ${qid}。`, 422);
    }
    if (r.user_answer_json !== null && r.user_answer_json !== undefined) {
      parseJsonStringField(r.user_answer_json, 'user_answer_json', label);
    }
    if (r.grading_detail_json !== null && r.grading_detail_json !== undefined) {
      parseJsonStringField(r.grading_detail_json, 'grading_detail_json', label);
    }
    if (r.question_snapshot_json !== null && r.question_snapshot_json !== undefined) {
      parseJsonStringField(r.question_snapshot_json, 'question_snapshot_json', label);
    }
    itemIds.add(id);
  });

  // 6. Validate wrong_book
  const wbIds = new Set<string>();
  wrongBook.forEach((raw, idx) => {
    const label = `wrong_book[${idx}]`;
    const r = requirePlainRow(raw, 'wrong_book', idx);
    const id = requireNonEmptyId(r, 'id', label);
    const cid = requireNonEmptyId(r, 'course_id', label);
    const qid = requireNonEmptyId(r, 'question_id', label);
    if (wbIds.has(id)) throw new HttpValidationError(`备份校验失败：wrong_book 存在重复主键 ${id}。`, 422);
    if (!courseIds.has(cid)) {
      throw new HttpValidationError(`备份校验失败：${label} 引用了不存在的课程 ${cid}。`, 422);
    }
    if (!questionCourseMap.has(qid)) {
      throw new HttpValidationError(`备份校验失败：${label} 引用了不存在的题目 ${qid}。`, 422);
    }
    if (r.status !== undefined && !VALID_WRONG_STATUSES.has(String(r.status))) {
      throw new HttpValidationError(`备份校验失败：${label} 的状态无效。`, 422);
    }
    if (r.last_user_answer_json !== null && r.last_user_answer_json !== undefined) {
      parseJsonStringField(r.last_user_answer_json, 'last_user_answer_json', label);
    }
    wbIds.add(id);
  });

  // 7. Validate app_settings
  settings.forEach((raw, idx) => {
    const label = `app_settings[${idx}]`;
    const r = requirePlainRow(raw, 'app_settings', idx);
    requireNonEmptyId(r, 'key', label);
    parseJsonStringField(r.value_json, 'value_json', label);
  });

  // 8. Validate optional course_mindmaps & mindmap_node_states (backward-compatible)
  const rawMindMaps = Array.isArray(obj.course_mindmaps) ? obj.course_mindmaps : [];
  const rawMindMapStates = Array.isArray(obj.mindmap_node_states) ? obj.mindmap_node_states : [];
  const mindMapIds = new Set<string>();
  const validMasteryStatuses = new Set(['unseen', 'learning', 'mastered']);

  const courseMindMaps: Array<Record<string, unknown>> = [];
  rawMindMaps.forEach((raw, idx) => {
    const label = `course_mindmaps[${idx}]`;
    const r = requirePlainRow(raw, 'course_mindmaps', idx);
    const id = requireNonEmptyId(r, 'id', label);
    const cid = requireNonEmptyId(r, 'course_id', label);
    if (mindMapIds.has(id)) throw new HttpValidationError(`备份校验失败：course_mindmaps 存在重复主键 ${id}。`, 422);
    if (!courseIds.has(cid)) {
      throw new HttpValidationError(`备份校验失败：${label} 引用了不存在的课程 ${cid}。`, 422);
    }
    parseJsonStringField(r.tree_json, 'tree_json', label);
    mindMapIds.add(id);
    courseMindMaps.push(r);
  });

  const mindMapNodeStates: Array<Record<string, unknown>> = [];
  rawMindMapStates.forEach((raw, idx) => {
    const label = `mindmap_node_states[${idx}]`;
    const r = requirePlainRow(raw, 'mindmap_node_states', idx);
    const cid = requireNonEmptyId(r, 'course_id', label);
    const mid = requireNonEmptyId(r, 'map_id', label);
    requireNonEmptyId(r, 'node_id', label);
    if (!courseIds.has(cid)) {
      throw new HttpValidationError(`备份校验失败：${label} 引用了不存在的课程 ${cid}。`, 422);
    }
    if (!mindMapIds.has(mid)) {
      throw new HttpValidationError(`备份校验失败：${label} 引用了不存在的导图 ${mid}。`, 422);
    }
    if (r.status !== undefined && !validMasteryStatuses.has(String(r.status))) {
      throw new HttpValidationError(`备份校验失败：${label} 的掌握状态无效。`, 422);
    }
    mindMapNodeStates.push(r);
  });

  return {
    version: obj.version,
    courses,
    question_banks: banks,
    questions,
    exam_sessions: sessions,
    exam_items: items,
    wrong_book: wrongBook,
    app_settings: settings,
    course_mindmaps: courseMindMaps,
    mindmap_node_states: mindMapNodeStates,
  };
}
