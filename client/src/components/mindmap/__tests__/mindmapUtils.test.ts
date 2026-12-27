import { describe, expect, it } from 'vitest';
import type { ChapterStat, MindMapNode } from '@shared/types';
import {
  aggregateNodeChapterStats,
  buildCollapsedSetForDepth,
  computeSearchMatches,
  countMasteryProgress,
  findNodeIdsByChapter,
  flattenMindMap,
} from '../mindmapUtils';

const SAMPLE_ROOT: MindMapNode = {
  id: 'root',
  title: '软件工程',
  colorKey: 'root',
  children: [
    {
      id: 'c1',
      title: '一、软件与软件工程',
      colorKey: 'amber',
      mappedChapters: ['第 1 章 从程序到软件', '第 3 章 软件过程模型和开发方法'],
      children: [
        {
          id: 'c1-1',
          title: '瀑布模型',
          details: ['阶段顺序执行，文档驱动'],
          keyPoints: ['缺点：不灵活、难调整'],
        },
      ],
    },
    {
      id: 'c2',
      title: '五、软件测试与维护',
      colorKey: 'rose',
      mappedChapters: ['第 13 章 软件测试'],
      children: [
        {
          id: 'c2-1',
          title: '白盒测试',
          details: ['语句覆盖、判定覆盖、条件组合覆盖'],
        },
      ],
    },
  ],
};

describe('mindmapUtils', () => {
  it('flattens tree, computes search matches, and returns ancestor path', () => {
    const flat = flattenMindMap(SAMPLE_ROOT);
    expect(flat.size).toBe(5);
    expect(flat.get('c1-1')?.pathIds).toEqual(['root', 'c1', 'c1-1']);
    expect(flat.get('c1-1')?.branchColor).toBe('amber');

    const res = computeSearchMatches(SAMPLE_ROOT, '条件组合');
    expect(res.matchedIds.has('c2-1')).toBe(true);
    expect(res.ancestorIds.has('c2')).toBe(true);
    expect(res.ancestorIds.has('root')).toBe(true);
  });

  it('aggregates chapter heatmap metrics and finds chapter nodes', () => {
    const stats = new Map<string, ChapterStat>([
      [
        '第 1 章 从程序到软件',
        { chapter: '第 1 章 从程序到软件', total: 10, practiced: 5, correct: 4, wrongActive: 1, accuracy: 80, byType: {} },
      ],
      [
        '第 3 章 软件过程模型和开发方法',
        { chapter: '第 3 章 软件过程模型和开发方法', total: 30, practiced: 15, correct: 12, wrongActive: 2, accuracy: 80, byType: {} },
      ],
    ]);

    const agg = aggregateNodeChapterStats(SAMPLE_ROOT.children![0], stats);
    expect(agg).not.toBeNull();
    expect(agg?.total).toBe(40);
    expect(agg?.practiced).toBe(20);
    expect(agg?.wrongActive).toBe(3);
    expect(agg?.accuracy).toBe(80);
    expect(agg?.coveragePct).toBe(50);

    expect(findNodeIdsByChapter(SAMPLE_ROOT, '第 13 章 软件测试')).toEqual(['c2']);
  });

  it('computes collapsed depth sets and mastery progress', () => {
    const collapsed1 = buildCollapsedSetForDepth(SAMPLE_ROOT, 1);
    expect(collapsed1.has('c1')).toBe(true);
    expect(collapsed1.has('root')).toBe(false);

    const flat = flattenMindMap(SAMPLE_ROOT);
    const prog = countMasteryProgress(flat, {
      c1: { nodeId: 'c1', status: 'mastered', note: '', updatedAt: '' },
      'c1-1': { nodeId: 'c1-1', status: 'learning', note: '', updatedAt: '' },
    });
    expect(prog.total).toBe(4);
    expect(prog.mastered).toBe(1);
    expect(prog.learning).toBe(1);
    expect(prog.pct).toBe(25);
  });
});
