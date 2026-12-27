import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  CaretRight,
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

interface MindMapCanvasProps {
  root: MindMapNode;
  selectedNodeId: string;
  collapsedIds: Set<string>;
  matchedIds: Set<string>;
  nodeStates: Record<string, MindMapNodeState>;
  chapterStatMap: Map<string, ChapterStat>;
  paletteMode: MindMapPaletteMode;
  isDark: boolean;
  showHeatmap: boolean;
  recallMaskMode: boolean;
  revealedIds: Set<string>;
  focusSignal: number;
  zoomControlRef?: React.MutableRefObject<{
    zoomIn: () => void;
    zoomOut: () => void;
    fitToView: () => void;
    centerOnNode: (nodeId: string) => void;
  } | null>;
  onSelectNode: (nodeId: string) => void;
  onToggleCollapse: (nodeId: string) => void;
  onToggleReveal: (nodeId: string) => void;
  onZoomChange?: (zoomPct: number) => void;
}

interface TreeBranchProps {
  node: MindMapNode;
  depth: number;
  inheritedColor: MindMapColorKey;
  selectedNodeId: string;
  collapsedIds: Set<string>;
  matchedIds: Set<string>;
  nodeStates: Record<string, MindMapNodeState>;
  chapterStatMap: Map<string, ChapterStat>;
  paletteMode: MindMapPaletteMode;
  isDark: boolean;
  showHeatmap: boolean;
  recallMaskMode: boolean;
  revealedIds: Set<string>;
  onSelectNode: (nodeId: string) => void;
  onToggleCollapse: (nodeId: string) => void;
  onToggleReveal: (nodeId: string) => void;
}

const CONNECTOR_WIDTH = 38;

const MindMapBranch: React.FC<TreeBranchProps> = ({
  node,
  depth,
  inheritedColor,
  selectedNodeId,
  collapsedIds,
  matchedIds,
  nodeStates,
  chapterStatMap,
  paletteMode,
  isDark,
  showHeatmap,
  recallMaskMode,
  revealedIds,
  onSelectNode,
  onToggleCollapse,
  onToggleReveal,
}) => {
  const branchColor: MindMapColorKey =
    depth === 0 ? 'root' : node.colorKey || (inheritedColor === 'root' ? 'teal' : inheritedColor);
  const visual = getNodeVisualStyle(branchColor, paletteMode, isDark);

  const children = node.children || [];
  const hasChildren = children.length > 0;
  const isCollapsed = hasChildren && collapsedIds.has(node.id);
  const isSelected = selectedNodeId === node.id;
  const isMatched = matchedIds.has(node.id);
  const state = nodeStates[node.id];
  const mastery: MindMapMasteryStatus = state?.status || 'unseen';
  const hasNote = Boolean(state?.note?.trim());

  const isLeaf = !hasChildren;
  const hasContentDetails =
    (node.details && node.details.length > 0) ||
    (node.keyPoints && node.keyPoints.length > 0) ||
    (node.diagrams && node.diagrams.length > 0);
  const isMasked = recallMaskMode && (isLeaf || hasContentDetails) && depth >= 2 && !revealedIds.has(node.id);

  const heat = showHeatmap && depth >= 1 && depth <= 2 ? aggregateNodeChapterStats(node, chapterStatMap) : null;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const childrenColRef = useRef<HTMLDivElement | null>(null);
  const [connectorData, setConnectorData] = useState<{
    height: number;
    parentY: number;
    childYs: number[];
  }>({ height: 0, parentY: 0, childYs: [] });

  const measureConnectors = useCallback(() => {
    if (!hasChildren || isCollapsed || !childrenColRef.current || !cardRef.current || !containerRef.current) {
      return;
    }
    const colEl = childrenColRef.current;
    const colRect = colEl.getBoundingClientRect();
    const cardRect = cardRef.current.getBoundingClientRect();
    const scale = colEl.offsetHeight > 0 ? colRect.height / colEl.offsetHeight : 1;
    const safeScale = scale > 0.05 ? scale : 1;

    const parentY = (cardRect.top + cardRect.height / 2 - colRect.top) / safeScale;
    const childYs: number[] = [];
    const childWrappers = Array.from(colEl.children) as HTMLElement[];

    for (const wrapper of childWrappers) {
      const targetCard = wrapper.querySelector<HTMLElement>('[data-mm-card="1"]');
      if (targetCard) {
        const r = targetCard.getBoundingClientRect();
        childYs.push((r.top + r.height / 2 - colRect.top) / safeScale);
      } else {
        const r = wrapper.getBoundingClientRect();
        childYs.push((r.top + r.height / 2 - colRect.top) / safeScale);
      }
    }

    const height = Math.max(colEl.offsetHeight, 10);
    setConnectorData((prev) => {
      if (
        Math.abs(prev.height - height) < 0.5 &&
        Math.abs(prev.parentY - parentY) < 0.5 &&
        prev.childYs.length === childYs.length &&
        prev.childYs.every((v, idx) => Math.abs(v - childYs[idx]) < 0.5)
      ) {
        return prev;
      }
      return { height, parentY, childYs };
    });
  }, [hasChildren, isCollapsed]);

  useLayoutEffect(() => {
    measureConnectors();
  }, [measureConnectors, children.length, isCollapsed, isMasked, showHeatmap, paletteMode, isDark]);

  useEffect(() => {
    if (!hasChildren || isCollapsed || !childrenColRef.current) return;
    const observer = new ResizeObserver(() => {
      measureConnectors();
    });
    observer.observe(childrenColRef.current);
    if (cardRef.current) observer.observe(cardRef.current);
    return () => observer.disconnect();
  }, [hasChildren, isCollapsed, measureConnectors]);

  const heatColor =
    heat && heat.practiced > 0
      ? heat.accuracy >= 80
        ? '#059669'
        : heat.accuracy >= 60
          ? '#D97706'
          : '#DC2626'
      : '#94A3B8';

  const hasDiagrams = Boolean(node.diagrams && node.diagrams.length > 0);
  const cardWidthClass =
    depth === 0
      ? 'min-w-[160px] max-w-[210px] px-4 py-3 text-center'
      : depth === 1
        ? 'min-w-[180px] max-w-[240px] px-3.5 py-2.5'
        : depth === 2
          ? hasDiagrams
            ? 'min-w-[310px] max-w-[400px] px-3.5 py-2.5'
            : 'min-w-[180px] max-w-[270px] px-3 py-2'
          : hasDiagrams
            ? 'min-w-[320px] max-w-[420px] px-3.5 py-2.5'
            : 'min-w-[170px] max-w-[330px] px-3 py-2';

  return (
    <div ref={containerRef} className="flex items-center">
      {/* Node Card */}
      <div className="relative flex items-center shrink-0">
        <div
          ref={cardRef}
          data-mm-card="1"
          data-mm-node-id={node.id}
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            if (isMasked) {
              onToggleReveal(node.id);
            }
            onSelectNode(node.id);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (hasChildren) onToggleCollapse(node.id);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectNode(node.id);
            }
          }}
          className={`group relative rounded-lg border transition-all select-none cursor-grab active:cursor-grabbing ${cardWidthClass}`}
          style={{
            backgroundColor: visual.bg,
            borderColor: isSelected
              ? 'var(--accent)'
              : isMatched
                ? '#F59E0B'
                : visual.border,
            borderWidth: depth <= 1 || isSelected || isMatched ? '2px' : '1.5px',
            color: visual.text,
            boxShadow: isSelected
              ? '0 0 0 3px var(--accent-soft), var(--shadow-sm)'
              : isMatched
                ? '0 0 0 3px rgba(245, 158, 11, 0.28)'
                : 'var(--shadow-xs)',
          }}
        >
          {/* Left mastery accent indicator */}
          {depth > 0 && mastery !== 'unseen' && (
            <span
              className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r"
              style={{
                backgroundColor: mastery === 'mastered' ? '#059669' : '#D97706',
              }}
              title={mastery === 'mastered' ? '已掌握' : '重点复习中'}
            />
          )}

          {/* Header row */}
          <div className="flex items-start justify-between gap-1.5">
            <div className="min-w-0 flex-1">
              <div
                className={`leading-snug break-words ${
                  depth === 0
                    ? 'text-base font-extrabold tracking-tight'
                    : depth === 1
                      ? 'text-[14px] font-bold'
                      : depth === 2
                        ? 'text-[13px] font-semibold'
                        : 'text-[12.5px] font-medium'
                }`}
              >
                {node.title}
              </div>
              {node.subtitle && (
                <div
                  className="mt-0.5 text-[11px] leading-tight opacity-80"
                  style={{ color: depth === 0 ? 'rgba(255,255,255,0.85)' : undefined }}
                >
                  {node.subtitle}
                </div>
              )}
            </div>

            {/* Status / Note / Video badges */}
            {depth > 0 && (
              <div className="flex items-center gap-1 shrink-0 pt-0.5">
                {mastery === 'mastered' && (
                  <CheckCircle size={14} weight="fill" style={{ color: '#059669' }} aria-label="已掌握" />
                )}
                {mastery === 'learning' && (
                  <Fire size={14} weight="fill" style={{ color: '#D97706' }} aria-label="重点复习" />
                )}
                {hasNote && (
                  <NotePencil size={13} weight="duotone" style={{ color: visual.accent }} aria-label="有个人批注" />
                )}
                {node.videoTimestamp !== undefined && (
                  <span
                    className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-mono font-semibold"
                    style={{ backgroundColor: visual.softBg, color: visual.accent }}
                    title={`B 站视频 ${formatSecondsToTimestamp(node.videoTimestamp)}`}
                  >
                    <VideoCamera size={10} weight="fill" />
                    {formatSecondsToTimestamp(node.videoTimestamp)}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Inline compact details for leaf / detail cards */}
          {depth >= 2 && hasContentDetails && (
            <div className="mt-1.5 border-t pt-1.5 text-[11.5px] leading-relaxed" style={{ borderColor: 'rgba(128,128,128,0.18)' }}>
              {isMasked ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleReveal(node.id);
                    onSelectNode(node.id);
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium transition-colors"
                  style={{
                    backgroundColor: visual.softBg,
                    color: visual.accent,
                  }}
                >
                  <EyeSlash size={13} />
                  遮罩背诵中 · 点击翻开要点
                </button>
              ) : (
                <div className="space-y-1">
                  {(node.details || []).slice(0, isLeaf ? 8 : 5).map((line, idx) => (
                    <div key={idx} className="opacity-90 break-words">
                      • {line}
                    </div>
                  ))}
                  {(node.details || []).length > (isLeaf ? 8 : 5) && (
                    <div className="text-[10.5px] font-medium opacity-75">
                      … 还有 {(node.details || []).length - (isLeaf ? 8 : 5)} 条，点击右侧抽屉查看全部
                    </div>
                  )}
                  {(node.keyPoints || []).slice(0, 4).map((kp, idx) => (
                    <div
                      key={`kp-${idx}`}
                      className="rounded px-1.5 py-0.5 text-[11px] font-medium"
                      style={{ backgroundColor: visual.softBg, color: visual.accent }}
                    >
                      ★ {kp}
                    </div>
                  ))}
                  {node.diagrams && node.diagrams.length > 0 && (
                    <MindMapDiagramBlock diagrams={node.diagrams} compact />
                  )}
                  {recallMaskMode && revealedIds.has(node.id) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleReveal(node.id);
                      }}
                      className="inline-flex items-center gap-1 text-[10px] opacity-70 hover:opacity-100"
                    >
                      <Eye size={11} /> 重新遮罩
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Heatmap overlay bar for mapped chapters */}
          {heat && (
            <div
              className="mt-2 flex items-center justify-between gap-2 rounded px-1.5 py-1 text-[10.5px] tabular-nums"
              style={{
                backgroundColor: isDark ? 'rgba(15, 23, 42, 0.45)' : 'rgba(255, 255, 255, 0.72)',
                border: '1px solid rgba(148, 163, 184, 0.22)',
              }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: heatColor }}
                />
                <span className="truncate font-medium">
                  {heat.practiced > 0 ? `得分 ${heat.accuracy}%` : `题库 ${heat.total} 题`}
                </span>
                <span className="opacity-70">
                  ({heat.coveragePct}%)
                </span>
              </div>
              {heat.wrongActive > 0 && (
                <span
                  className="shrink-0 rounded px-1 py-0.2 font-semibold"
                  style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                >
                  {heat.wrongActive} 错
                </span>
              )}
            </div>
          )}
        </div>

        {/* Collapse / Expand toggle button */}
        {hasChildren && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse(node.id);
            }}
            className="ml-1 flex h-5 min-w-5 items-center justify-center rounded-full border px-1 text-[10px] font-bold transition-transform hover:scale-110"
            style={{
              backgroundColor: isCollapsed ? visual.accent : 'var(--bg-surface)',
              borderColor: visual.border,
              color: isCollapsed ? '#FFFFFF' : visual.accent,
            }}
            title={isCollapsed ? `展开 ${children.length} 个子节点` : '折叠子节点'}
            aria-label={isCollapsed ? `展开 ${node.title}` : `折叠 ${node.title}`}
          >
            {isCollapsed ? (
              <span>{children.length}</span>
            ) : (
              <CaretRight size={10} weight="bold" className="rotate-180" />
            )}
          </button>
        )}
      </div>

      {/* SVG Bezier Connectors + Children Column */}
      {hasChildren && !isCollapsed && (
        <>
          <svg
            width={CONNECTOR_WIDTH}
            height={Math.max(connectorData.height, 20)}
            className="shrink-0 overflow-visible pointer-events-none"
            style={{ alignSelf: 'stretch' }}
          >
            {connectorData.childYs.map((cy, idx) => {
              const py = connectorData.parentY;
              const c1x = CONNECTOR_WIDTH * 0.48;
              const c2x = CONNECTOR_WIDTH * 0.52;
              const childNode = children[idx];
              const childColorKey: MindMapColorKey =
                childNode?.colorKey || (branchColor === 'root' ? 'teal' : branchColor);
              const childVisual = getNodeVisualStyle(childColorKey, paletteMode, isDark);
              const strokeColor = depth === 0 ? childVisual.line : visual.line;
              return (
                <path
                  key={childNode?.id || idx}
                  d={`M 0 ${py} C ${c1x} ${py}, ${c2x} ${cy}, ${CONNECTOR_WIDTH} ${cy}`}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={depth === 0 ? 2.4 : 1.7}
                  strokeLinecap="round"
                  opacity={0.85}
                />
              );
            })}
          </svg>

          <div ref={childrenColRef} className="flex flex-col gap-3 py-1">
            {children.map((child) => (
              <div key={child.id}>
                <MindMapBranch
                  node={child}
                  depth={depth + 1}
                  inheritedColor={branchColor}
                  selectedNodeId={selectedNodeId}
                  collapsedIds={collapsedIds}
                  matchedIds={matchedIds}
                  nodeStates={nodeStates}
                  chapterStatMap={chapterStatMap}
                  paletteMode={paletteMode}
                  isDark={isDark}
                  showHeatmap={showHeatmap}
                  recallMaskMode={recallMaskMode}
                  revealedIds={revealedIds}
                  onSelectNode={onSelectNode}
                  onToggleCollapse={onToggleCollapse}
                  onToggleReveal={onToggleReveal}
                />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export const MindMapCanvas: React.FC<MindMapCanvasProps> = ({
  root,
  selectedNodeId,
  collapsedIds,
  matchedIds,
  nodeStates,
  chapterStatMap,
  paletteMode,
  isDark,
  showHeatmap,
  recallMaskMode,
  revealedIds,
  focusSignal,
  zoomControlRef,
  onSelectNode,
  onToggleCollapse,
  onToggleReveal,
  onZoomChange,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const [transform, setTransform] = useState({ x: 40, y: 40, scale: 0.9 });
  const transformRef = useRef(transform);
  transformRef.current = transform;

  const dragRef = useRef<{
    pressed: boolean;
    moved: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ pressed: false, moved: false, pointerId: -1, startX: 0, startY: 0, originX: 0, originY: 0 });
  const suppressNextClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    return () => {
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
    };
  }, []);

  const applyTransform = useCallback(
    (next: { x: number; y: number; scale: number }) => {
      const clampedScale = Math.max(0.28, Math.min(2.2, next.scale));
      const finalT = { x: next.x, y: next.y, scale: clampedScale };
      setTransform(finalT);
      onZoomChange?.(Math.round(clampedScale * 100));
    },
    [onZoomChange],
  );

  const fitToView = useCallback(() => {
    const vp = viewportRef.current;
    const content = contentRef.current;
    if (!vp || !content) return;
    const vpW = vp.clientWidth;
    const vpH = vp.clientHeight;
    const contentW = content.scrollWidth;
    const contentH = content.scrollHeight;
    if (contentW <= 0 || contentH <= 0) return;

    const pad = 48;
    const scaleX = (vpW - pad * 2) / contentW;
    const scaleY = (vpH - pad * 2) / contentH;
    const nextScale = Math.max(0.35, Math.min(1.05, Math.min(scaleX, scaleY)));
    const x = Math.max(24, (vpW - contentW * nextScale) / 2);
    const y = Math.max(24, (vpH - contentH * nextScale) / 2);
    applyTransform({ x, y, scale: nextScale });
  }, [applyTransform]);

  const centerOnNode = useCallback(
    (nodeId: string) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const target = vp.querySelector<HTMLElement>(`[data-mm-node-id="${CSS.escape(nodeId)}"]`);
      if (!target) return;
      const vpRect = vp.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const cur = transformRef.current;
      const dx = vpRect.left + vpRect.width / 2 - (targetRect.left + targetRect.width / 2);
      const dy = vpRect.top + vpRect.height / 2 - (targetRect.top + targetRect.height / 2);
      applyTransform({ x: cur.x + dx, y: cur.y + dy, scale: cur.scale });
    },
    [applyTransform],
  );

  const zoomBy = useCallback(
    (factor: number, clientX?: number, clientY?: number) => {
      const vp = viewportRef.current;
      const cur = transformRef.current;
      const nextScale = Math.max(0.28, Math.min(2.2, cur.scale * factor));
      if (!vp) {
        applyTransform({ ...cur, scale: nextScale });
        return;
      }
      const rect = vp.getBoundingClientRect();
      const px = (clientX ?? rect.left + rect.width / 2) - rect.left;
      const py = (clientY ?? rect.top + rect.height / 2) - rect.top;
      const ratio = nextScale / cur.scale;
      const nx = px - (px - cur.x) * ratio;
      const ny = py - (py - cur.y) * ratio;
      applyTransform({ x: nx, y: ny, scale: nextScale });
    },
    [applyTransform],
  );

  useEffect(() => {
    if (!zoomControlRef) return;
    zoomControlRef.current = {
      zoomIn: () => zoomBy(1.18),
      zoomOut: () => zoomBy(1 / 1.18),
      fitToView,
      centerOnNode,
    };
  }, [zoomControlRef, zoomBy, fitToView, centerOnNode]);

  // Initial fit on root change
  useEffect(() => {
    const timer = window.setTimeout(() => {
      fitToView();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [root.id, fitToView]);

  // Center when focusSignal bumps
  useEffect(() => {
    if (focusSignal <= 0 || !selectedNodeId) return;
    const timer = window.setTimeout(() => {
      centerOnNode(selectedNodeId);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [focusSignal, selectedNodeId, centerOnNode]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
        zoomBy(factor, e.clientX, e.clientY);
      } else if (e.shiftKey) {
        const cur = transformRef.current;
        applyTransform({ ...cur, x: cur.x - e.deltaY });
      } else {
        // Default wheel zooms smoothly like modern mind map canvases (XMind/Miro)
        const factor = e.deltaY < 0 ? 1.09 : 1 / 1.09;
        zoomBy(factor, e.clientX, e.clientY);
      }
    }
  };

  const DRAG_THRESHOLD_PX = 5;

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    const target = e.target as HTMLElement;
    if (target.closest('[role="dialog"]')) return;
    if (e.button === 0 && target.closest('button, a, input, textarea, select')) return;
    // Prevent native text selection & browser "super drag to search" (HTML5 dragstart)
    e.preventDefault();
    window.getSelection()?.removeAllRanges();
  };

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    const target = e.target as HTMLElement;
    if (target.closest('[role="dialog"]')) return;
    // Allow dragging from anywhere (empty space, node cards, text boxes, diagrams),
    // only excluding explicit interactive controls on left-click.
    if (e.button === 0 && target.closest('button, a, input, textarea, select')) return;
    e.preventDefault();
    window.getSelection()?.removeAllRanges();
    dragRef.current = {
      pressed: true,
      moved: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: transformRef.current.x,
      originY: transformRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.pressed || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      drag.moved = true;
      setDragging(true);
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture failures
      }
    }
    setTransform((prev) => ({
      ...prev,
      x: drag.originX + dx,
      y: drag.originY + dy,
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.pressed || drag.pointerId !== e.pointerId) return;
    const didMove = drag.moved;
    drag.pressed = false;
    drag.moved = false;
    drag.pointerId = -1;
    if (didMove) {
      setDragging(false);
      suppressNextClickRef.current = true;
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
      suppressTimerRef.current = window.setTimeout(() => {
        suppressNextClickRef.current = false;
        suppressTimerRef.current = null;
      }, 150);
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressNextClickRef.current) {
      e.stopPropagation();
      e.preventDefault();
      suppressNextClickRef.current = false;
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
        suppressTimerRef.current = null;
      }
    }
  };

  return (
    <div
      ref={viewportRef}
      draggable={false}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onDragStart={handleDragStart}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onClickCapture={handleClickCapture}
      className={`relative h-full w-full overflow-hidden rounded-lg border select-none [&_*]:select-none ${
        dragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      style={{
        backgroundColor: isDark ? '#0B131A' : '#F8FAFC',
        borderColor: 'var(--border-default)',
        backgroundImage: isDark
          ? 'radial-gradient(rgba(148,163,184,0.14) 1px, transparent 1px)'
          : 'radial-gradient(rgba(100,116,139,0.2) 1px, transparent 1px)',
        backgroundSize: '22px 22px',
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
    >
      <div
        ref={contentRef}
        className="inline-block origin-top-left p-10"
        style={{
          transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
          transition: dragging ? 'none' : 'transform 120ms cubic-bezier(0.2, 0.8, 0.2, 1)',
        }}
      >
        <MindMapBranch
          node={root}
          depth={0}
          inheritedColor="root"
          selectedNodeId={selectedNodeId}
          collapsedIds={collapsedIds}
          matchedIds={matchedIds}
          nodeStates={nodeStates}
          chapterStatMap={chapterStatMap}
          paletteMode={paletteMode}
          isDark={isDark}
          showHeatmap={showHeatmap}
          recallMaskMode={recallMaskMode}
          revealedIds={revealedIds}
          onSelectNode={onSelectNode}
          onToggleCollapse={onToggleCollapse}
          onToggleReveal={onToggleReveal}
        />
      </div>

      {/* Subtle bottom-left interaction hint */}
      <div
        className="pointer-events-none absolute bottom-3 left-3 rounded-md border px-2.5 py-1 text-[11px] backdrop-blur-sm"
        style={{
          backgroundColor: isDark ? 'rgba(18, 30, 40, 0.82)' : 'rgba(255, 255, 255, 0.86)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-muted)',
        }}
      >
        任意位置按住拖拽平移 · 滚轮缩放 · 单击节点联动题库与笔记 · 双击节点折叠/展开
      </div>
    </div>
  );
};
