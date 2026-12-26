import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  type Difficulty,
  type Question,
  type QuestionOption,
  type QuestionSortBy,
  type QuestionType,
} from '@shared/types';

export type ReaderMode = 'study' | 'self_test' | 'table';

export const ORDERED_QUESTION_TYPES: QuestionType[] = [
  'single_choice',
  'multiple_choice',
  'fill_blank',
  'true_false',
  'term_definition',
  'short_answer',
  'comprehensive',
];

const CN_NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

export const TYPE_READING_HINTS: Record<QuestionType, string> = {
  single_choice: '每题只有一个正确选项。',
  multiple_choice: '每题有两个及以上正确选项。',
  fill_blank: '读完整句，避免重复填写空格旁已有的文字。',
  true_false: 'A 表示对，B 表示错。',
  term_definition: '先给出准确定义，再点出关键特征或作用。',
  short_answer: '按要点分条记忆，重点关注核心术语与对比维度。',
  comprehensive: '结合场景分步拆解，含图题可点击参考图放大核对。',
};

export function getChineseSectionPrefix(index: number): string {
  return CN_NUMERALS[index] ? `${CN_NUMERALS[index]}、` : `${index + 1}. `;
}

export function getQuestionDisplayNo(q: Question, fallbackIndex: number): string {
  const no = (q.externalNo || '').trim();
  if (no) return no;
  return String(fallbackIndex + 1).padStart(3, '0');
}

export function getShortNavLabel(q: Question, fallbackIndex: number): string {
  const no = (q.externalNo || '').trim();
  if (!no) return String(fallbackIndex + 1).padStart(3, '0');
  // Strip leading Q only if pure Q+digits to keep 5-col grid super compact, or keep as-is when short
  return no.length <= 4 ? no : no.slice(0, 5);
}

export function isQuestionWrongMarked(q: Question): boolean {
  return q.wrongBookStatus === 'active' || q.tags.includes('历史错题');
}

export function getDisplayOptions(q: Question): QuestionOption[] {
  if (q.type === 'true_false') {
    return [
      { key: 'A', text: '对' },
      { key: 'B', text: '错' },
    ];
  }
  return q.options || [];
}

/**
 * Mirrors build.py's smart column check:
 * use 2-column grid for concise options, auto-switch to 1-column when any option is long.
 */
export function shouldUseSingleColumnOptions(options: QuestionOption[]): boolean {
  if (options.length === 0) return false;
  return options.some((o) => {
    let weighted = 0;
    for (const ch of o.text) {
      weighted += ch.charCodeAt(0) > 127 ? 1 : 0.55;
    }
    return weighted > 23;
  });
}

export function formatEditorialAnswer(q: Question): string {
  if (q.type === 'true_false') {
    const val = Array.isArray(q.answer) ? q.answer[0] : q.answer;
    return val === 'A' ? 'A  对' : 'B  错';
  }
  if (q.type === 'single_choice') {
    const key = String(Array.isArray(q.answer) ? q.answer[0] || '' : q.answer || '').trim().toUpperCase();
    const opt = q.options.find((o) => o.key.toUpperCase() === key);
    return opt ? `${opt.key}  ${opt.text}` : key;
  }
  if (q.type === 'multiple_choice') {
    const keys = (Array.isArray(q.answer) ? q.answer : [String(q.answer || '')]).map((k) => k.trim().toUpperCase());
    return keys
      .map((k) => {
        const opt = q.options.find((o) => o.key.toUpperCase() === k);
        return opt ? `${opt.key}  ${opt.text}` : k;
      })
      .join('；');
  }
  if (Array.isArray(q.answer)) {
    return q.answer.join('；');
  }
  return String(q.answer || '');
}

export interface ReadingSection {
  id: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  items: Array<{ question: Question; globalIndex: number }>;
}

export function groupQuestionsForReading(
  questions: Question[],
  sortBy: QuestionSortBy,
): ReadingSection[] {
  if (questions.length === 0) return [];

  if (sortBy === 'type_no') {
    const map = new Map<QuestionType, Array<{ question: Question; globalIndex: number }>>();
    questions.forEach((question, globalIndex) => {
      const arr = map.get(question.type) || [];
      arr.push({ question, globalIndex });
      map.set(question.type, arr);
    });
    const sections: ReadingSection[] = [];
    let secIdx = 0;
    for (const t of ORDERED_QUESTION_TYPES) {
      const items = map.get(t);
      if (!items || items.length === 0) continue;
      const label = QUESTION_TYPE_LABELS[t];
      sections.push({
        id: `sec-type-${t}`,
        title: `${getChineseSectionPrefix(secIdx)}${label}`,
        shortTitle: label,
        subtitle: `共 ${items.length} 题。${TYPE_READING_HINTS[t]}`,
        items,
      });
      secIdx++;
    }
    return sections;
  }

  if (sortBy === 'chapter_no') {
    const map = new Map<string, Array<{ question: Question; globalIndex: number }>>();
    questions.forEach((question, globalIndex) => {
      const ch = question.chapter || '未分章节';
      const arr = map.get(ch) || [];
      arr.push({ question, globalIndex });
      map.set(ch, arr);
    });
    return Array.from(map.entries()).map(([chapter, items], idx) => ({
      id: `sec-chap-${idx}`,
      title: chapter,
      shortTitle: chapter,
      subtitle: `共 ${items.length} 题`,
      items,
    }));
  }

  return [
    {
      id: 'sec-all',
      title: '全部题目',
      shortTitle: '全部题目',
      subtitle: `共 ${questions.length} 题`,
      items: questions.map((question, globalIndex) => ({ question, globalIndex })),
    },
  ];
}

export interface DirectoryGroupRow {
  key: string;
  groupLabel: string;
  rangeLabel: string;
  count: number;
  firstQuestionId: string;
}

export function buildDirectoryRows(
  sections: ReadingSection[],
  sortBy: QuestionSortBy,
): DirectoryGroupRow[] {
  const rows: DirectoryGroupRow[] = [];

  if (sortBy === 'chapter_no') {
    for (const sec of sections) {
      if (sec.items.length === 0) continue;
      const first = sec.items[0];
      const last = sec.items[sec.items.length - 1];
      const firstNo = getQuestionDisplayNo(first.question, first.globalIndex);
      const lastNo = getQuestionDisplayNo(last.question, last.globalIndex);
      rows.push({
        key: sec.id,
        groupLabel: sec.shortTitle,
        rangeLabel: firstNo === lastNo ? firstNo : `${firstNo} – ${lastNo}`,
        count: sec.items.length,
        firstQuestionId: first.question.id,
      });
    }
    return rows;
  }

  // PDF Page 2 style: chunk every 10 questions inside each section
  const CHUNK_SIZE = 10;
  for (const sec of sections) {
    for (let i = 0; i < sec.items.length; i += CHUNK_SIZE) {
      const slice = sec.items.slice(i, i + CHUNK_SIZE);
      const first = slice[0];
      const last = slice[slice.length - 1];
      const firstNo = getQuestionDisplayNo(first.question, first.globalIndex);
      const lastNo = getQuestionDisplayNo(last.question, last.globalIndex);
      rows.push({
        key: `${sec.id}-${i}`,
        groupLabel: sec.shortTitle,
        rangeLabel: firstNo === lastNo ? firstNo : `${firstNo} – ${lastNo}`,
        count: slice.length,
        firstQuestionId: first.question.id,
      });
    }
  }
  return rows;
}

/**
 * Matches user jump input like "56", "056", "Q056", "A12", "#15" against displayed questions.
 */
export function findQuestionByJumpQuery(rawQuery: string, questions: Question[]): Question | null {
  const cleaned = rawQuery.trim().replace(/^#/, '').replace(/^第/, '').replace(/题$/, '').trim();
  if (!cleaned || questions.length === 0) return null;
  const upper = cleaned.toUpperCase();

  // 1. Exact case-insensitive externalNo match
  const exact = questions.find((q) => q.externalNo.trim().toUpperCase() === upper);
  if (exact) return exact;

  // 2. Normalized alphanumeric match (e.g. "A1" -> "A01", "Q56" -> "Q056")
  const alphaNum = upper.match(/^([A-Z]+)[-_ ]?0*(\d+)$/);
  if (alphaNum) {
    const [, prefix, numStr] = alphaNum;
    const match = questions.find((q) => {
      const m = q.externalNo.trim().toUpperCase().match(/^([A-Z]+)[-_ ]?0*(\d+)$/);
      return m && m[1] === prefix && m[2] === numStr;
    });
    if (match) return match;
  }

  // 3. Pure number match: first match numeric externalNo (with or without leading letter/zeros)
  if (/^\d+$/.test(cleaned)) {
    const targetNum = Number(cleaned);
    const byNo = questions.find((q) => {
      const m = q.externalNo.trim().match(/^[A-Za-z]*0*(\d+)$/);
      return m && Number(m[1]) === targetNum;
    });
    if (byNo) return byNo;

    // 4. Fallback: 1-based list position
    if (targetNum >= 1 && targetNum <= questions.length) {
      return questions[targetNum - 1];
    }
  }

  return null;
}

export interface ReaderFilterSnapshot {
  courseId: string;
  bankId: string;
  chapter: string;
  type: QuestionType | '';
  diff: Difficulty | '';
  tag: string;
  wrongOnly: boolean;
  hasImages: boolean;
  search: string;
  sortBy: QuestionSortBy;
  page: number;
}

export interface ReadingBookmark {
  questionId: string;
  displayNo: string;
  stemPreview: string;
  indexInList: number;
  totalInList: number;
  filterKey: string;
}

const BOOKMARK_STORAGE_PREFIX = 'exam_studio_reader_bookmark_v1:';

export function buildReaderFilterKey(snapshot: ReaderFilterSnapshot): string {
  return JSON.stringify([
    snapshot.courseId,
    snapshot.bankId,
    snapshot.chapter,
    snapshot.type,
    snapshot.diff,
    snapshot.tag,
    snapshot.wrongOnly ? 1 : 0,
    snapshot.hasImages ? 1 : 0,
    snapshot.search.trim().toLowerCase(),
    snapshot.sortBy,
    snapshot.page,
  ]);
}

export function countActiveFilters(
  snapshot: Pick<
    ReaderFilterSnapshot,
    'chapter' | 'type' | 'diff' | 'tag' | 'wrongOnly' | 'hasImages' | 'search'
  >,
): number {
  let count = 0;
  if (snapshot.chapter) count++;
  if (snapshot.type) count++;
  if (snapshot.diff) count++;
  if (snapshot.tag) count++;
  if (snapshot.wrongOnly) count++;
  if (snapshot.hasImages) count++;
  if (snapshot.search.trim()) count++;
  return count;
}

export function summarizeReaderScope(params: {
  bankName?: string;
  chapter?: string;
  type?: QuestionType | '';
  diff?: Difficulty | '';
  tag?: string;
  wrongOnly?: boolean;
  hasImages?: boolean;
  search?: string;
}): string {
  const parts: string[] = [];
  parts.push(params.bankName || '全部题库包');
  if (params.chapter) parts.push(params.chapter);
  if (params.type) parts.push(QUESTION_TYPE_LABELS[params.type]);
  if (params.diff) parts.push(DIFFICULTY_LABELS[params.diff]);
  if (params.tag) parts.push(`#${params.tag}`);
  if (params.wrongOnly) parts.push('仅错题');
  if (params.hasImages) parts.push('含图');
  if (params.search && params.search.trim()) {
    const kw = params.search.trim();
    parts.push(`“${kw.length > 10 ? `${kw.slice(0, 10)}…` : kw}”`);
  }
  return parts.join(' · ');
}

export function buildReadingBookmark(
  question: Question,
  indexZeroBased: number,
  totalInList: number,
  pageOffset: number,
  filterKey: string,
): ReadingBookmark {
  const cleanedStem = question.stem.replace(/\s+/g, ' ').trim();
  const stemPreview = cleanedStem.length > 42 ? `${cleanedStem.slice(0, 42)}…` : cleanedStem;
  return {
    questionId: question.id,
    displayNo: getQuestionDisplayNo(question, pageOffset + indexZeroBased),
    stemPreview,
    indexInList: pageOffset + indexZeroBased + 1,
    totalInList,
    filterKey,
  };
}

export function readReadingBookmark(courseId: string): ReadingBookmark | null {
  if (!courseId || typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(`${BOOKMARK_STORAGE_PREFIX}${courseId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ReadingBookmark>;
    if (
      typeof parsed.questionId === 'string' &&
      typeof parsed.displayNo === 'string' &&
      typeof parsed.filterKey === 'string' &&
      typeof parsed.indexInList === 'number' &&
      typeof parsed.totalInList === 'number'
    ) {
      return {
        questionId: parsed.questionId,
        displayNo: parsed.displayNo,
        stemPreview: typeof parsed.stemPreview === 'string' ? parsed.stemPreview : '',
        indexInList: parsed.indexInList,
        totalInList: parsed.totalInList,
        filterKey: parsed.filterKey,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeReadingBookmark(courseId: string, bookmark: ReadingBookmark | null): void {
  if (!courseId || typeof sessionStorage === 'undefined') return;
  try {
    const key = `${BOOKMARK_STORAGE_PREFIX}${courseId}`;
    if (!bookmark) {
      sessionStorage.removeItem(key);
    } else {
      sessionStorage.setItem(key, JSON.stringify(bookmark));
    }
  } catch {
    // ignore storage errors
  }
}
