import React from 'react';
import {
  CheckCircle,
  Eye,
  EyeSlash,
  Fire,
  NotePencil,
  VideoCamera,
} from '@phosphor-icons/react';
import type {
  ChapterStat,
  MindMapColorKey,
  MindMapMasteryStatus,
  MindMapNode,
  MindMapNodeState,
} from '@shared/types';
import {
  aggregateNodeChapterStats,
  formatSecondsToTimestamp,
  getNodeVisualStyle,
  type MindMapPaletteMode,
} from './mindmapUtils';
import { MindMapDiagramBlock } from './MindMapDiagramBlock';

interface MindMapOutlineViewProps {
  root: MindMapNode;
  selectedNodeId: string;
  matchedIds: Set<string>;
  nodeStates: Record<string, MindMapNodeState>;
  chapterStatMap: Map<string, ChapterStat>;
  paletteMode: MindMapPaletteMode;
  isDark: boolean;
  showHeatmap: boolean;
  recallMaskMode: boolean;
  revealedIds: Set<string>;
  onSelectNode: (nodeId: string) => void;
  onToggleReveal: (nodeId: string) => void;
}

const OutlineItem: React.FC<{
  node: MindMapNode;
  depth: number;
  inheritedColor: MindMapColorKey;
  selectedNodeId: string;
  matchedIds: Set<string>;
  nodeStates: Record<string, MindMapNodeState>;
  chapterStatMap: Map<string, ChapterStat>;
  paletteMode: MindMapPaletteMode;
  isDark: boolean;
  showHeatmap: boolean;
  recallMaskMode: boolean;
  revealedIds: Set<string>;
  onSelectNode: (nodeId: string) => void;
  onToggleReveal: (nodeId: string) => void;
}> = ({
  node,
  depth,
  inheritedColor,
  selectedNodeId,
  matchedIds,
  nodeStates,
  chapterStatMap,
  paletteMode,
  isDark,
  showHeatmap,
  recallMaskMode,
  revealedIds,
  onSelectNode,
  onToggleReveal,
}) => {
  const branchColor: MindMapColorKey =
    depth === 0 ? 'root' : node.colorKey || (inheritedColor === 'root' ? 'teal' : inheritedColor);
  const visual = getNodeVisualStyle(branchColor, paletteMode, isDark);
  const isSelected = selectedNodeId === node.id;
  const isMatched = matchedIds.has(node.id);
  const state = nodeStates[node.id];
  const mastery: MindMapMasteryStatus = state?.status || 'unseen';
  const hasNote = Boolean(state?.note?.trim());
  const children = node.children || [];
  const hasDetails =
    (node.details && node.details.length > 0) ||
    (node.keyPoints && node.keyPoints.length > 0) ||
    (node.diagrams && node.diagrams.length > 0);
  const isMasked = recallMaskMode && hasDetails && depth >= 2 && !revealedIds.has(node.id);
  const heat = showHeatmap && depth >= 1 && depth <= 2 ? aggregateNodeChapterStats(node, chapterStatMap) : null;

  return (
    <div className={depth === 1 ? 'surface-card overflow-hidden' : ''}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelectNode(node.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectNode(node.id);
          }
        }}
        className={`rounded-md transition-colors ${
          depth === 1
            ? 'border-b px-4 py-3'
            : depth === 2
              ? 'px-3 py-2'
              : 'px-2.5 py-1.5'
        }`}
        style={{
          backgroundColor: isSelected
            ? 'var(--accent-soft)'
            : isMatched
              ? 'rgba(245, 158, 11, 0.14)'
              : depth === 1
                ? visual.bg
                : 'transparent',
          borderColor: depth === 1 ? 'var(--border-subtle)' : undefined,
          borderLeft: depth >= 2 ? `2px solid ${isSelected ? 'var(--accent)' : visual.border}` : undefined,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              className={
                depth === 1
                  ? 'text-base font-bold'
                  : depth === 2
                    ? 'text-sm font-semibold'
                    : 'text-[13px] font-medium'
              }
              style={{ color: depth === 1 ? visual.text : 'var(--text-primary)' }}
            >
              {node.title}
            </span>
            {node.subtitle && (
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {node.subtitle}
              </span>
            )}
            {node.videoTimestamp !== undefined && (
              <span
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10.5px] font-semibold"
                style={{ backgroundColor: visual.softBg, color: visual.accent }}
              >
                <VideoCamera size={11} weight="fill" />
                {formatSecondsToTimestamp(node.videoTimestamp)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs">
            {heat && (
              <span
                className="rounded px-1.5 py-0.5 text-[11px] font-medium tabular-nums"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
              >
                {heat.practiced > 0 ? `得分 ${heat.accuracy}% · 覆盖 ${heat.coveragePct}%` : `题库 ${heat.total} 题`}
                {heat.wrongActive > 0 ? ` · ${heat.wrongActive} 错` : ''}
              </span>
            )}
            {mastery === 'mastered' && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color: 'var(--success)' }}>
                <CheckCircle size={13} weight="fill" />
                已掌握
              </span>
            )}
            {mastery === 'learning' && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color: 'var(--warning)' }}>
                <Fire size={13} weight="fill" />
                重点
              </span>
            )}
            {hasNote && <NotePencil size={14} weight="duotone" style={{ color: 'var(--accent)' }} />}
          </div>
        </div>

        {hasDetails && (
          <div className="mt-1.5 space-y-1 pl-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {isMasked ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleReveal(node.id);
                }}
                className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--accent)',
                }}
              >
                <EyeSlash size={13} />
                遮罩背诵中 · 点击翻开 {(node.details?.length || 0) + (node.keyPoints?.length || 0)} 条要点
              </button>
            ) : (
              <>
                {(node.details || []).map((d, i) => (
                  <div key={i}>• {d}</div>
                ))}
                {(node.keyPoints || []).map((kp, i) => (
                  <div
                    key={`kp-${i}`}
                    className="inline-block mr-2 rounded px-2 py-0.5 text-[11.5px] font-medium"
                    style={{ backgroundColor: visual.softBg, color: visual.accent }}
                  >
                    ★ {kp}
                  </div>
                ))}
                {node.diagrams && node.diagrams.length > 0 && (
                  <div className="mt-2 max-w-2xl">
                    <MindMapDiagramBlock diagrams={node.diagrams} />
                  </div>
                )}
                {recallMaskMode && revealedIds.has(node.id) && (
                  <div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleReveal(node.id);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] opacity-75 hover:opacity-100"
                    >
                      <Eye size={12} /> 重新遮罩
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {children.length > 0 && (
        <div className={depth === 1 ? 'space-y-2 p-3' : 'mt-1.5 space-y-1.5 pl-4'}>
          {children.map((child) => (
            <OutlineItem
              key={child.id}
              node={child}
              depth={depth + 1}
              inheritedColor={branchColor}
              selectedNodeId={selectedNodeId}
              matchedIds={matchedIds}
              nodeStates={nodeStates}
              chapterStatMap={chapterStatMap}
              paletteMode={paletteMode}
              isDark={isDark}
              showHeatmap={showHeatmap}
              recallMaskMode={recallMaskMode}
              revealedIds={revealedIds}
              onSelectNode={onSelectNode}
              onToggleReveal={onToggleReveal}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const MindMapOutlineView: React.FC<MindMapOutlineViewProps> = ({
  root,
  selectedNodeId,
  matchedIds,
  nodeStates,
  chapterStatMap,
  paletteMode,
  isDark,
  showHeatmap,
  recallMaskMode,
  revealedIds,
  onSelectNode,
  onToggleReveal,
}) => {
  return (
    <div className="h-full overflow-y-auto pr-1 space-y-4 pb-8">
      {(root.children || []).map((branch) => (
        <OutlineItem
          key={branch.id}
          node={branch}
          depth={1}
          inheritedColor={branch.colorKey || 'teal'}
          selectedNodeId={selectedNodeId}
          matchedIds={matchedIds}
          nodeStates={nodeStates}
          chapterStatMap={chapterStatMap}
          paletteMode={paletteMode}
          isDark={isDark}
          showHeatmap={showHeatmap}
          recallMaskMode={recallMaskMode}
          revealedIds={revealedIds}
          onSelectNode={onSelectNode}
          onToggleReveal={onToggleReveal}
        />
      ))}
    </div>
  );
};
