import type {
  ChapterStat,
  CourseMindMap,
  MindMapColorKey,
  MindMapMasteryStatus,
  MindMapNode,
  MindMapNodeState,
} from '@shared/types';

export type MindMapPaletteMode = 'original' | 'editorial';

export interface FlattenedNodeMeta {
  node: MindMapNode;
  parentId: string | null;
  depth: number;
  pathIds: string[];
  pathTitles: string[];
  branchColor: MindMapColorKey;
  isLeaf: boolean;
}

export interface AggregatedChapterMetrics {
  chapters: string[];
  total: number;
  practiced: number;
  wrongActive: number;
  accuracy: number;
  coveragePct: number;
}

export interface MindMapColorStyle {
  bg: string;
  border: string;
  text: string;
  accent: string;
  line: string;
  softBg: string;
}

export const ORIGINAL_PALETTE: Record<MindMapColorKey, MindMapColorStyle> = {
  root: {
    bg: '#1E3A5F',
    border: '#162C49',
    text: '#FFFFFF',
    accent: '#38BDF8',
    line: '#64748B',
    softBg: '#EFF6FF',
  },
  amber: {
    bg: '#FFF8EB',
    border: '#D97706',
    text: '#78350F',
    accent: '#D97706',
    line: '#F59E0B',
    softBg: '#FEF3C7',
  },
  emerald: {
    bg: '#ECFDF5',
    border: '#059669',
    text: '#064E3B',
    accent: '#059669',
    line: '#10B981',
    softBg: '#D1FAE5',
  },
  sky: {
    bg: '#F0F9FF',
    border: '#0284C7',
    text: '#0C4A6E',
    accent: '#0284C7',
    line: '#38BDF8',
    softBg: '#E0F2FE',
  },
  violet: {
    bg: '#F5F3FF',
    border: '#7C3AED',
    text: '#4C1D95',
    accent: '#7C3AED',
    line: '#8B5CF6',
    softBg: '#EDE9FE',
  },
  rose: {
    bg: '#FFF1F2',
    border: '#E11D48',
    text: '#881337',
    accent: '#E11D48',
    line: '#FB7185',
    softBg: '#FFE4E6',
  },
  teal: {
    bg: '#F0FDFA',
    border: '#0D9488',
    text: '#134E4A',
    accent: '#0D9488',
    line: '#14B8A6',
    softBg: '#CCFBF1',
  },
  slate: {
    bg: '#F8FAFC',
    border: '#64748B',
    text: '#1E293B',
    accent: '#475569',
    line: '#94A3B8',
    softBg: '#F1F5F9',
  },
};

export const ORIGINAL_DARK_PALETTE: Record<MindMapColorKey, MindMapColorStyle> = {
  root: {
    bg: '#0E4F5C',
    border: '#32B8B2',
    text: '#F0FDFA',
    accent: '#5EEAD4',
    line: '#4E7085',
    softBg: 'rgba(50, 184, 178, 0.16)',
  },
  amber: {
    bg: 'rgba(217, 119, 6, 0.14)',
    border: '#D97706',
    text: '#FDE68A',
    accent: '#F59E0B',
    line: '#D97706',
    softBg: 'rgba(245, 158, 11, 0.2)',
  },
  emerald: {
    bg: 'rgba(5, 150, 105, 0.14)',
    border: '#10B981',
    text: '#A7F3D0',
    accent: '#34D399',
    line: '#10B981',
    softBg: 'rgba(16, 185, 129, 0.2)',
  },
  sky: {
    bg: 'rgba(2, 132, 199, 0.14)',
    border: '#38BDF8',
    text: '#BAE6FD',
    accent: '#38BDF8',
    line: '#0EA5E9',
    softBg: 'rgba(56, 189, 248, 0.2)',
  },
  violet: {
    bg: 'rgba(124, 58, 237, 0.15)',
    border: '#A78BFA',
    text: '#DDD6FE',
    accent: '#A78BFA',
    line: '#8B5CF6',
    softBg: 'rgba(167, 139, 250, 0.2)',
  },
  rose: {
    bg: 'rgba(225, 29, 72, 0.14)',
    border: '#FB7185',
    text: '#FECDD3',
    accent: '#FB7185',
    line: '#F43F5E',
    softBg: 'rgba(251, 113, 133, 0.2)',
  },
  teal: {
    bg: 'rgba(13, 148, 136, 0.16)',
    border: '#2DD4BF',
    text: '#99F6E4',
    accent: '#2DD4BF',
    line: '#14B8A6',
    softBg: 'rgba(45, 212, 191, 0.2)',
  },
  slate: {
    bg: 'rgba(100, 116, 139, 0.15)',
    border: '#94A3B8',
    text: '#E2E8F0',
    accent: '#94A3B8',
    line: '#64748B',
    softBg: 'rgba(148, 163, 184, 0.2)',
  },
};

export function getNodeVisualStyle(
  colorKey: MindMapColorKey,
  paletteMode: MindMapPaletteMode,
  isDark: boolean,
): MindMapColorStyle {
  if (paletteMode === 'editorial') {
    if (colorKey === 'root') {
      return {
        bg: 'var(--accent-solid)',
        border: 'var(--accent)',
        text: '#FFFFFF',
        accent: '#FFFFFF',
        line: 'var(--border-strong)',
        softBg: 'var(--accent-soft)',
      };
    }
    return {
      bg: 'var(--bg-surface)',
      border: 'var(--border-default)',
      text: 'var(--text-primary)',
      accent: 'var(--accent)',
      line: 'var(--border-strong)',
      softBg: 'var(--bg-subtle)',
    };
  }
  const table = isDark ? ORIGINAL_DARK_PALETTE : ORIGINAL_PALETTE;
  return table[colorKey] || table.slate;
}

export function flattenMindMap(root: MindMapNode): Map<string, FlattenedNodeMeta> {
  const map = new Map<string, FlattenedNodeMeta>();

  const walk = (
    node: MindMapNode,
    parentId: string | null,
    depth: number,
    pathIds: string[],
    pathTitles: string[],
    inheritedColor: MindMapColorKey,
  ) => {
    const branchColor: MindMapColorKey =
      depth === 0 ? 'root' : node.colorKey || (inheritedColor === 'root' ? 'teal' : inheritedColor);
    const nextPathIds = [...pathIds, node.id];
    const nextPathTitles = [...pathTitles, node.title];
    const children = node.children || [];

    map.set(node.id, {
      node,
      parentId,
      depth,
      pathIds: nextPathIds,
      pathTitles: nextPathTitles,
      branchColor,
      isLeaf: children.length === 0,
    });

    for (const child of children) {
      walk(child, node.id, depth + 1, nextPathIds, nextPathTitles, branchColor);
    }
  };

  walk(root, null, 0, [], [], 'root');
  return map;
}

export function collectSubtreeChapters(node: MindMapNode): string[] {
  const set = new Set<string>();
  const walk = (n: MindMapNode) => {
    if (Array.isArray(n.mappedChapters)) {
      for (const ch of n.mappedChapters) {
        if (ch && ch.trim()) set.add(ch.trim());
      }
    }
    for (const c of n.children || []) {
      walk(c);
    }
  };
  walk(node);
  return Array.from(set);
}

export function aggregateNodeChapterStats(
  node: MindMapNode,
  chapterStatMap: Map<string, ChapterStat>,
): AggregatedChapterMetrics | null {
  const chapters =
    node.mappedChapters && node.mappedChapters.length > 0
      ? node.mappedChapters
      : collectSubtreeChapters(node);

  if (chapters.length === 0) return null;

  let total = 0;
  let practiced = 0;
  let correct = 0;
  let wrongActive = 0;
  const matchedChapters: string[] = [];

  for (const ch of chapters) {
    const stat = chapterStatMap.get(ch);
    if (!stat) continue;
    matchedChapters.push(ch);
    total += stat.total;
    practiced += stat.practiced;
    correct += stat.correct;
    wrongActive += stat.wrongActive;
  }

  if (matchedChapters.length === 0) return null;

  const accuracy = practiced > 0 ? Math.round((correct / practiced) * 100) : 0;
  const coveragePct = total > 0 ? Math.round((practiced / total) * 100) : 0;
  return {
    chapters: matchedChapters,
    total,
    practiced,
    wrongActive,
    accuracy,
    coveragePct,
  };
}

export function computeSearchMatches(
  root: MindMapNode,
  query: string,
): { matchedIds: Set<string>; ancestorIds: Set<string>; orderedMatchIds: string[] } {
  const q = query.trim().toLowerCase();
  const matchedIds = new Set<string>();
  const ancestorIds = new Set<string>();
  const orderedMatchIds: string[] = [];

  if (!q) return { matchedIds, ancestorIds, orderedMatchIds };

  const walk = (node: MindMapNode, ancestors: string[]) => {
    const haystacks = [
      node.title,
      node.subtitle || '',
      ...(node.details || []),
      ...(node.keyPoints || []),
      ...(node.searchKeywords || []),
      ...(node.mappedChapters || []),
    ]
      .join(' ')
      .toLowerCase();

    if (haystacks.includes(q)) {
      matchedIds.add(node.id);
      orderedMatchIds.push(node.id);
      for (const aid of ancestors) ancestorIds.add(aid);
    }

    const nextAncestors = [...ancestors, node.id];
    for (const child of node.children || []) {
      walk(child, nextAncestors);
    }
  };

  walk(root, []);
  return { matchedIds, ancestorIds, orderedMatchIds };
}

export function buildCollapsedSetForDepth(root: MindMapNode, maxExpandedDepth: number): Set<string> {
  const collapsed = new Set<string>();
  const walk = (node: MindMapNode, depth: number) => {
    const children = node.children || [];
    if (children.length > 0) {
      if (depth >= maxExpandedDepth) {
        collapsed.add(node.id);
      }
      for (const child of children) {
        walk(child, depth + 1);
      }
    }
  };
  walk(root, 0);
  return collapsed;
}

export function findNodeIdsByChapter(root: MindMapNode, chapter: string): string[] {
  const target = chapter.trim();
  if (!target) return [];
  const exact: string[] = [];
  const walk = (node: MindMapNode) => {
    if (node.mappedChapters?.some((c) => c === target || c.includes(target) || target.includes(c))) {
      exact.push(node.id);
    }
    for (const child of node.children || []) {
      walk(child);
    }
  };
  walk(root);
  return exact;
}

export function countMasteryProgress(
  flatMap: Map<string, FlattenedNodeMeta>,
  nodeStates: Record<string, MindMapNodeState>,
): { total: number; mastered: number; learning: number; pct: number } {
  let total = 0;
  let mastered = 0;
  let learning = 0;
  for (const [id, meta] of flatMap.entries()) {
    if (meta.depth === 0) continue;
    total++;
    const status: MindMapMasteryStatus = nodeStates[id]?.status || 'unseen';
    if (status === 'mastered') mastered++;
    else if (status === 'learning') learning++;
  }
  const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
  return { total, mastered, learning, pct };
}

export function formatSecondsToTimestamp(seconds?: number): string {
  if (seconds === undefined || seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return '';
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function buildVideoJumpUrl(videoUrl?: string, timestamp?: number): string | null {
  if (!videoUrl) return null;
  try {
    const u = new URL(videoUrl);
    if (timestamp !== undefined && Number.isFinite(timestamp) && timestamp >= 0) {
      u.searchParams.set('t', String(Math.floor(timestamp)));
    }
    return u.toString();
  } catch {
    return videoUrl;
  }
}

export function exportMindMapToMarkdown(mindmap: CourseMindMap): string {
  const lines: string[] = [];
  const walk = (node: MindMapNode, depth: number) => {
    if (depth === 0) {
      lines.push(`# ${node.title}`);
    } else if (depth <= 3) {
      lines.push(`${'#'.repeat(depth + 1)} ${node.title}${node.subtitle ? `（${node.subtitle}）` : ''}`);
    } else {
      const indent = '  '.repeat(depth - 4);
      lines.push(`${indent}- **${node.title}**${node.subtitle ? `（${node.subtitle}）` : ''}`);
    }
    for (const d of node.details || []) {
      const prefix = depth >= 4 ? `${'  '.repeat(depth - 3)}- ` : '- ';
      lines.push(`${prefix}${d}`);
    }
    for (const kp of node.keyPoints || []) {
      const prefix = depth >= 4 ? `${'  '.repeat(depth - 3)}- ` : '- ';
      lines.push(`${prefix}【考点】${kp}`);
    }
    if (depth <= 2) lines.push('');
    for (const child of node.children || []) {
      walk(child, depth + 1);
    }
  };
  walk(mindmap.root, 0);
  return lines.join('\n').trim() + '\n';
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
