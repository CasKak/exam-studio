import { afterEach, describe, expect, it } from 'vitest';
import type { Question } from '@shared/types';
import {
  buildReaderFilterKey,
  buildReadingBookmark,
  countActiveFilters,
  readReadingBookmark,
  summarizeReaderScope,
  writeReadingBookmark,
  type ReaderFilterSnapshot,
} from '../readerUtils';

function makeQuestion(overrides: Partial<Question> = {}): Question {
  return {
    id: 'q-42',
    courseId: 'course-se',
    bankId: 'bank-1',
    bankName: '课堂测验题库',
    externalNo: 'Q042',
    type: 'single_choice',
    subType: '',
    chapter: '第 3 章 需求分析',
    difficulty: 'medium',
    defaultScore: 1,
    stem: '软件需求规格说明书（SRS）最重要的作用是什么？这是一道用于测试预览截断长度的较长题干内容示例。',
    options: [
      { key: 'A', text: '作为验收和开发的共同基准' },
      { key: 'B', text: '替代详细设计文档' },
    ],
    answer: 'A',
    acceptedAliases: [],
    scoringPoints: [],
    explanation: '',
    explanationImages: [],
    tags: [],
    sourceRef: '',
    contentHash: 'hash-42',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

const baseSnapshot: ReaderFilterSnapshot = {
  courseId: 'course-se',
  bankId: '',
  chapter: '',
  type: '',
  diff: '',
  tag: '',
  wrongOnly: false,
  hasImages: false,
  search: '',
  sortBy: 'type_no',
  page: 1,
};

describe('bank-reader bookmark & scope helpers', () => {
  const originalSessionStorage = globalThis.sessionStorage;

  afterEach(() => {
    Object.defineProperty(globalThis, 'sessionStorage', {
      configurable: true,
      writable: true,
      value: originalSessionStorage,
    });
  });

  it('produces stable filter keys and differentiates any changed dimension', () => {
    const k1 = buildReaderFilterKey(baseSnapshot);
    const k2 = buildReaderFilterKey({ ...baseSnapshot, search: '   ' });
    expect(k1).toBe(k2);

    const kSearchCase = buildReaderFilterKey({ ...baseSnapshot, search: ' UML ' });
    const kSearchLower = buildReaderFilterKey({ ...baseSnapshot, search: 'uml' });
    expect(kSearchCase).toBe(kSearchLower);
    expect(kSearchCase).not.toBe(k1);

    expect(buildReaderFilterKey({ ...baseSnapshot, bankId: 'bank-1' })).not.toBe(k1);
    expect(buildReaderFilterKey({ ...baseSnapshot, type: 'single_choice' })).not.toBe(k1);
    expect(buildReaderFilterKey({ ...baseSnapshot, wrongOnly: true })).not.toBe(k1);
    expect(buildReaderFilterKey({ ...baseSnapshot, page: 2 })).not.toBe(k1);
  });

  it('counts active filters accurately', () => {
    expect(countActiveFilters(baseSnapshot)).toBe(0);
    expect(
      countActiveFilters({
        ...baseSnapshot,
        chapter: '第 1 章',
        type: 'fill_blank',
        wrongOnly: true,
        search: '瀑布模型',
      }),
    ).toBe(4);
    expect(countActiveFilters({ ...baseSnapshot, search: '   ' })).toBe(0);
  });

  it('summarizes reader scope concisely', () => {
    expect(summarizeReaderScope({})).toBe('全部题库包');
    expect(
      summarizeReaderScope({
        bankName: '课堂测验题库',
        type: 'single_choice',
        wrongOnly: true,
        hasImages: true,
        search: '这是一个超过十个字符的搜索词',
      }),
    ).toBe('课堂测验题库 · 单选题 · 仅错题 · 含图 · “这是一个超过十个字符…”');
  });

  it('builds bookmark with truncated stem preview and 1-based global index', () => {
    const q = makeQuestion();
    const filterKey = buildReaderFilterKey(baseSnapshot);
    const bm = buildReadingBookmark(q, 41, 688, 0, filterKey);
    expect(bm.questionId).toBe('q-42');
    expect(bm.displayNo).toBe('Q042');
    expect(bm.indexInList).toBe(42);
    expect(bm.totalInList).toBe(688);
    expect(bm.stemPreview.endsWith('…')).toBe(true);
    expect(bm.stemPreview.length).toBe(43);
  });

  it('persists, reads, and clears bookmarks safely via sessionStorage', () => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'sessionStorage', {
      configurable: true,
      writable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    });

    const bm = buildReadingBookmark(makeQuestion(), 10, 100, 0, buildReaderFilterKey(baseSnapshot));
    expect(readReadingBookmark('course-se')).toBeNull();

    writeReadingBookmark('course-se', bm);
    expect(readReadingBookmark('course-se')).toEqual(bm);

    // Corrupt payload should fail safely
    store.set('exam_studio_reader_bookmark_v1:course-se', '{bad json');
    expect(readReadingBookmark('course-se')).toBeNull();

    writeReadingBookmark('course-se', null);
    expect(readReadingBookmark('course-se')).toBeNull();
  });
});
