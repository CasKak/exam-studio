import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowCounterClockwise,
  ArrowsOutSimple,
  DownloadSimple,
  Eye,
  EyeSlash,
  Fire,
  ListBullets,
  MagicWand,
  MagnifyingGlass,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  Palette,
  Plus,
  Trash,
  TreeStructure,
} from '@phosphor-icons/react';
import type {
  ChapterStat,
  CourseMindMap,
  MindMapMasteryStatus,
} from '@shared/types';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { useToast } from '../components/Toast';
import { Badge } from '../components/Badge';
import { MindMapCanvas } from '../components/mindmap/MindMapCanvas';
import { MindMapOutlineView } from '../components/mindmap/MindMapOutlineView';
import { MindMapInspectorDrawer } from '../components/mindmap/MindMapInspectorDrawer';
import { MindMapImportModal } from '../components/mindmap/MindMapImportModal';
import { buildStandaloneMindMapHtml } from '../components/mindmap/standaloneHtmlExporter';
import {
  buildCollapsedSetForDepth,
  computeSearchMatches,
  countMasteryProgress,
  downloadTextFile,
  exportMindMapToMarkdown,
  findNodeIdsByChapter,
  flattenMindMap,
  type MindMapPaletteMode,
} from '../components/mindmap/mindmapUtils';

export const MindMapPage: React.FC = () => {
  const { activeCourse, activeCourseId, settings } = useApp();
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [mindmaps, setMindmaps] = useState<CourseMindMap[]>([]);
  const [activeMapId, setActiveMapId] = useState<string>('');
  const [chapters, setChapters] = useState<ChapterStat[]>([]);
  const [loading, setLoading] = useState(true);

  // Canvas / Outline interaction states
  const [viewMode, setViewMode] = useState<'canvas' | 'outline'>('canvas');
  const [paletteMode, setPaletteMode] = useState<MindMapPaletteMode>('original');
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [recallMaskMode, setRecallMaskMode] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set());
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [expandLevel, setExpandLevel] = useState<number>(3);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [matchCursor, setMatchCursor] = useState(0);
  const [zoomPct, setZoomPct] = useState(90);
  const [focusSignal, setFocusSignal] = useState(0);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [generatingQuick, setGeneratingQuick] = useState(false);

  const zoomControlRef = useRef<{
    zoomIn: () => void;
    zoomOut: () => void;
    fitToView: () => void;
    centerOnNode: (nodeId: string) => void;
  } | null>(null);

  const isDark =
    settings.theme === 'dark' ||
    (settings.theme === 'system' &&
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark'));

  const activeMap = useMemo(
    () => mindmaps.find((m) => m.id === activeMapId) || mindmaps[0] || null,
    [mindmaps, activeMapId],
  );

  const chapterStatMap = useMemo(() => {
    const map = new Map<string, ChapterStat>();
    for (const ch of chapters) map.set(ch.chapter, ch);
    return map;
  }, [chapters]);

  const flatMap = useMemo(
    () => (activeMap ? flattenMindMap(activeMap.root) : new Map()),
    [activeMap],
  );

  const searchResult = useMemo(
    () => (activeMap ? computeSearchMatches(activeMap.root, searchQuery) : { matchedIds: new Set<string>(), ancestorIds: new Set<string>(), orderedMatchIds: [] }),
    [activeMap, searchQuery],
  );

  const masteryStats = useMemo(
    () => (activeMap ? countMasteryProgress(flatMap, activeMap.nodeStates) : { total: 0, mastered: 0, learning: 0, pct: 0 }),
    [activeMap, flatMap],
  );

  const loadCourseData = useCallback(async (courseId: string) => {
    if (!courseId) return;
    setLoading(true);
    try {
      const [mmRes, chRes] = await Promise.all([
        api.listMindMaps(courseId),
        api.listChapters(courseId),
      ]);
      setMindmaps(mmRes.mindmaps);
      setChapters(chRes.chapters);
      if (mmRes.mindmaps.length > 0) {
        const first = mmRes.mindmaps[0];
        setActiveMapId(first.id);
        setSelectedNodeId(first.root.id);
        setCollapsedIds(buildCollapsedSetForDepth(first.root, 3));
        setExpandLevel(3);
      } else {
        setActiveMapId('');
        setSelectedNodeId('');
      }
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (activeCourseId) {
      setSearchQuery('');
      setRevealedIds(new Set());
      loadCourseData(activeCourseId);
    }
  }, [activeCourseId, loadCourseData]);

  // Handle deep-link query ?chapter=... or ?node=...
  useEffect(() => {
    if (!activeMap) return;
    const targetNodeParam = searchParams.get('node');
    const targetChapterParam = searchParams.get('chapter');
    if (!targetNodeParam && !targetChapterParam) return;

    let targetId = '';
    if (targetNodeParam && flatMap.has(targetNodeParam)) {
      targetId = targetNodeParam;
    } else if (targetChapterParam) {
      const matched = findNodeIdsByChapter(activeMap.root, targetChapterParam);
      if (matched.length > 0) targetId = matched[0];
    }

    if (targetId) {
      const meta = flatMap.get(targetId);
      if (meta) {
        setCollapsedIds((prev) => {
          const next = new Set(prev);
          for (const anc of meta.pathIds) next.delete(anc);
          return next;
        });
        setSelectedNodeId(targetId);
        setDrawerOpen(true);
        setFocusSignal((s) => s + 1);
      }
      setSearchParams({}, { replace: true });
    }
  }, [activeMap, flatMap, searchParams, setSearchParams]);

  // Auto-expand ancestor path when searching
  useEffect(() => {
    if (!searchQuery.trim() || searchResult.orderedMatchIds.length === 0) return;
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      for (const anc of searchResult.ancestorIds) next.delete(anc);
      return next;
    });
    setMatchCursor(0);
    setSelectedNodeId(searchResult.orderedMatchIds[0]);
    setFocusSignal((s) => s + 1);
  }, [searchQuery, searchResult.ancestorIds, searchResult.orderedMatchIds]);

  const handleSelectMap = (mapId: string) => {
    const found = mindmaps.find((m) => m.id === mapId);
    if (!found) return;
    setActiveMapId(found.id);
    setSelectedNodeId(found.root.id);
    setCollapsedIds(buildCollapsedSetForDepth(found.root, expandLevel));
    setRevealedIds(new Set());
  };

  const handleExpandDepth = (depth: number) => {
    if (!activeMap) return;
    setExpandLevel(depth);
    setCollapsedIds(buildCollapsedSetForDepth(activeMap.root, depth));
    window.setTimeout(() => zoomControlRef.current?.fitToView(), 80);
  };

  const handleToggleCollapse = (nodeId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const handleToggleReveal = (nodeId: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const handleSaveNodeState = async (
    nodeId: string,
    patch: { status?: MindMapMasteryStatus; note?: string },
  ) => {
    if (!activeCourseId || !activeMap) return;
    const res = await api.updateMindMapNodeState(activeCourseId, activeMap.id, nodeId, patch);
    setMindmaps((prev) =>
      prev.map((m) =>
        m.id === activeMap.id
          ? {
              ...m,
              nodeStates: {
                ...m.nodeStates,
                [nodeId]: res.state,
              },
            }
          : m,
      ),
    );
  };

  const handleResetProgress = async () => {
    if (!activeCourseId || !activeMap) return;
    if (!window.confirm(`确定清空《${activeMap.title}》的节点掌握状态与批注记录吗？`)) return;
    try {
      await api.resetMindMapStates(activeCourseId, activeMap.id);
      setMindmaps((prev) =>
        prev.map((m) => (m.id === activeMap.id ? { ...m, nodeStates: {} } : m)),
      );
      notify('已重置本导图的掌握进度', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleDeleteCurrentMap = async () => {
    if (!activeCourseId || !activeMap || activeMap.isBuiltin) return;
    if (!window.confirm(`确定删除自定义导图《${activeMap.title}》吗？`)) return;
    try {
      await api.deleteMindMap(activeCourseId, activeMap.id);
      const nextList = mindmaps.filter((m) => m.id !== activeMap.id);
      setMindmaps(nextList);
      setActiveMapId(nextList[0]?.id || '');
      setSelectedNodeId(nextList[0]?.root.id || '');
      notify('已删除自定义导图', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleQuickGenerateFromBank = async () => {
    if (!activeCourseId || !activeCourse) return;
    setGeneratingQuick(true);
    try {
      const res = await api.generateMindMapFromBank(activeCourseId);
      setMindmaps((prev) => [...prev, res.mindmap]);
      setActiveMapId(res.mindmap.id);
      setSelectedNodeId(res.mindmap.root.id);
      setCollapsedIds(buildCollapsedSetForDepth(res.mindmap.root, 3));
      notify(`已为《${activeCourse.name}》生成题库章节联动导图`, 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setGeneratingQuick(false);
    }
  };

  const handleNextMatch = () => {
    const ids = searchResult.orderedMatchIds;
    if (ids.length === 0) return;
    const nextIdx = (matchCursor + 1) % ids.length;
    setMatchCursor(nextIdx);
    setSelectedNodeId(ids[nextIdx]);
    setDrawerOpen(true);
    setFocusSignal((s) => s + 1);
  };

  const handleExportHtml = () => {
    if (!activeMap) return;
    const html = buildStandaloneMindMapHtml(activeMap);
    downloadTextFile(`${activeMap.title}_交互导图.html`, html, 'text/html;charset=utf-8');
    notify('已导出独立离线 HTML 导图', 'success');
  };

  const handleExportMarkdown = () => {
    if (!activeMap) return;
    const md = exportMindMapToMarkdown(activeMap);
    downloadTextFile(`${activeMap.title}.md`, md, 'text/markdown;charset=utf-8');
    notify('已导出 Markdown 大纲', 'success');
  };

  const selectedMeta = selectedNodeId ? flatMap.get(selectedNodeId) || null : null;

  if (!activeCourse) {
    return (
      <div className="surface-card p-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
        正在加载课程数据...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3" style={{ height: 'calc(100vh - 5.5rem)' }}>
      {/* Compact Header & Toolbar */}
      <section className="surface-card shrink-0 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <TreeStructure size={20} weight="duotone" style={{ color: 'var(--accent)' }} />
            {mindmaps.length > 1 ? (
              <select
                aria-label="切换知识导图"
                value={activeMap?.id || ''}
                onChange={(e) => handleSelectMap(e.target.value)}
                className="input-field py-1 text-sm font-bold max-w-[300px]"
              >
                {mindmaps.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            ) : (
              <h1 className="m-0 text-base font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {activeMap ? activeMap.title : `${activeCourse.name} · 知识导图`}
              </h1>
            )}
            {activeMap?.isBuiltin && <Badge variant="accent">内置精编</Badge>}
            {activeMap && (
              <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                已掌握 <strong style={{ color: 'var(--success)' }}>{masteryStats.mastered}</strong> / {masteryStats.total}（{masteryStats.pct}%）
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="btn-primary py-1.5 px-3 text-xs"
            >
              <Plus size={14} weight="bold" />
              导入 / 生成导图
            </button>
            {activeMap && (
              <>
                <button
                  type="button"
                  onClick={handleExportHtml}
                  className="btn-secondary py-1.5 px-2.5 text-xs"
                  title="导出单文件离线交互式 HTML"
                >
                  <DownloadSimple size={14} />
                  导出 HTML
                </button>
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="btn-ghost py-1.5 px-2 text-xs"
                  title="导出 Markdown 大纲"
                >
                  导出 MD
                </button>
                <button
                  type="button"
                  onClick={handleResetProgress}
                  className="btn-ghost p-1.5 text-xs"
                  title="重置本导图掌握进度与批注"
                >
                  <ArrowCounterClockwise size={15} />
                </button>
                {!activeMap.isBuiltin && (
                  <button
                    type="button"
                    onClick={handleDeleteCurrentMap}
                    className="btn-ghost p-1.5 text-xs"
                    style={{ color: 'var(--danger)' }}
                    title="删除当前自定义导图"
                  >
                    <Trash size={15} />
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Second row: Search + Depth + Mode + Heatmap + Recall Mask + Zoom */}
        {activeMap && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Search */}
              <div className="relative flex items-center">
                <MagnifyingGlass
                  size={14}
                  className="pointer-events-none absolute left-2.5"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleNextMatch();
                  }}
                  placeholder="搜索知识点/模型/口诀..."
                  className="input-field py-1 pl-8 pr-2.5 text-xs w-44 sm:w-52"
                />
              </div>
              {searchQuery.trim() && (
                <button
                  type="button"
                  onClick={handleNextMatch}
                  className="btn-secondary py-1 px-2 text-[11px] tabular-nums"
                  title="回车或点击跳转下一个匹配节点"
                >
                  {searchResult.orderedMatchIds.length > 0
                    ? `${matchCursor + 1}/${searchResult.orderedMatchIds.length} 下一个`
                    : '0 命中'}
                </button>
              )}

              {/* Depth buttons */}
              {viewMode === 'canvas' && (
                <div className="inline-flex rounded-md border overflow-hidden" style={{ borderColor: 'var(--border-default)' }}>
                  {[
                    { d: 1, label: '1级' },
                    { d: 2, label: '2级' },
                    { d: 3, label: '3级' },
                    { d: 99, label: '全展' },
                  ].map((item) => (
                    <button
                      key={item.d}
                      type="button"
                      onClick={() => handleExpandDepth(item.d)}
                      className="px-2 py-1 text-[11px] font-semibold transition-colors"
                      style={{
                        backgroundColor: expandLevel === item.d ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        color: expandLevel === item.d ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}

              {/* View toggle */}
              <button
                type="button"
                onClick={() => setViewMode((v) => (v === 'canvas' ? 'outline' : 'canvas'))}
                className="btn-secondary py-1 px-2.5 text-xs"
              >
                {viewMode === 'canvas' ? <ListBullets size={14} /> : <TreeStructure size={14} />}
                {viewMode === 'canvas' ? '大纲讲义' : '全景脑图'}
              </button>

              {/* Palette toggle */}
              <button
                type="button"
                onClick={() => setPaletteMode((p) => (p === 'original' ? 'editorial' : 'original'))}
                className="btn-secondary py-1 px-2.5 text-xs"
                title="切换原图彩色还原 / 学术护眼主题"
              >
                <Palette size={14} />
                {paletteMode === 'original' ? '原图彩色' : '学术主题'}
              </button>

              {/* Heatmap toggle */}
              <button
                type="button"
                onClick={() => setShowHeatmap((h) => !h)}
                className="btn-secondary py-1 px-2.5 text-xs"
                style={
                  showHeatmap
                    ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }
                    : undefined
                }
                title="在导图分支上叠加各章刷题覆盖率、得分率与错题红标"
              >
                <Fire size={14} weight={showHeatmap ? 'fill' : 'regular'} />
                刷题热力
              </button>

              {/* Active recall mask toggle */}
              <button
                type="button"
                onClick={() => {
                  setRecallMaskMode((m) => !m);
                  setRevealedIds(new Set());
                }}
                className="btn-secondary py-1 px-2.5 text-xs"
                style={
                  recallMaskMode
                    ? { backgroundColor: 'var(--warning-soft)', borderColor: 'var(--warning)', color: 'var(--warning)' }
                    : undefined
                }
                title="遮罩隐藏要点与口诀，主动回忆后点击单个节点翻开核对"
              >
                {recallMaskMode ? <EyeSlash size={14} weight="fill" /> : <Eye size={14} />}
                遮罩背诵
              </button>
            </div>

            {/* Right zoom & drawer controls */}
            <div className="flex items-center gap-1">
              {viewMode === 'canvas' && (
                <>
                  <button
                    type="button"
                    onClick={() => zoomControlRef.current?.zoomOut()}
                    className="btn-ghost p-1.5"
                    title="缩小"
                    aria-label="缩小"
                  >
                    <MagnifyingGlassMinus size={15} />
                  </button>
                  <span className="min-w-[38px] text-center text-[11px] font-semibold tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    {zoomPct}%
                  </span>
                  <button
                    type="button"
                    onClick={() => zoomControlRef.current?.zoomIn()}
                    className="btn-ghost p-1.5"
                    title="放大"
                    aria-label="放大"
                  >
                    <MagnifyingGlassPlus size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => zoomControlRef.current?.fitToView()}
                    className="btn-secondary py-1 px-2 text-xs"
                    title="适配全屏"
                  >
                    <ArrowsOutSimple size={13} />
                    适配
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setDrawerOpen((o) => !o)}
                className="btn-secondary py-1 px-2.5 text-xs"
              >
                {drawerOpen ? '隐藏抽屉' : '考点抽屉'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Main Content Area */}
      {loading ? (
        <div className="surface-card flex flex-1 items-center justify-center text-sm" style={{ color: 'var(--text-muted)' }}>
          正在加载课程知识导图...
        </div>
      ) : !activeMap ? (
        <div className="surface-card flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-2xl"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <TreeStructure size={30} weight="duotone" />
          </div>
          <div className="max-w-md space-y-1.5">
            <h2 className="m-0 text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
              《{activeCourse.name}》还没有知识导图
            </h2>
            <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              你可以一键按当前课程的题库章节自动生成联动骨架图，也可以复制 AI 导图提示词把教材目录/PPT 整理成 Markdown 或 JSON 直接导入。
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={generatingQuick || activeCourse.questionCount === 0}
              onClick={handleQuickGenerateFromBank}
              className="btn-primary"
            >
              <MagicWand size={16} />
              {generatingQuick ? '正在生成...' : '由本题库章节一键生成导图'}
            </button>
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="btn-secondary"
            >
              <Plus size={15} />
              导入 Markdown / JSON 或复制 AI 提示词
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 min-h-0 gap-3">
          <div className="flex-1 min-w-0 min-h-0">
            {viewMode === 'canvas' ? (
              <MindMapCanvas
                root={activeMap.root}
                selectedNodeId={selectedNodeId}
                collapsedIds={collapsedIds}
                matchedIds={searchResult.matchedIds}
                nodeStates={activeMap.nodeStates}
                chapterStatMap={chapterStatMap}
                paletteMode={paletteMode}
                isDark={isDark}
                showHeatmap={showHeatmap}
                recallMaskMode={recallMaskMode}
                revealedIds={revealedIds}
                focusSignal={focusSignal}
                zoomControlRef={zoomControlRef}
                onSelectNode={(id) => {
                  setSelectedNodeId(id);
                  setDrawerOpen(true);
                }}
                onToggleCollapse={handleToggleCollapse}
                onToggleReveal={handleToggleReveal}
                onZoomChange={setZoomPct}
              />
            ) : (
              <MindMapOutlineView
                root={activeMap.root}
                selectedNodeId={selectedNodeId}
                matchedIds={searchResult.matchedIds}
                nodeStates={activeMap.nodeStates}
                chapterStatMap={chapterStatMap}
                paletteMode={paletteMode}
                isDark={isDark}
                showHeatmap={showHeatmap}
                recallMaskMode={recallMaskMode}
                revealedIds={revealedIds}
                onSelectNode={(id) => {
                  setSelectedNodeId(id);
                  setDrawerOpen(true);
                }}
                onToggleReveal={handleToggleReveal}
              />
            )}
          </div>

          {drawerOpen && (
            <div className="w-[340px] xl:w-[370px] shrink-0 min-h-0 hidden md:block">
              <MindMapInspectorDrawer
                courseId={activeCourseId}
                mapId={activeMap.id}
                videoUrl={activeMap.videoUrl}
                meta={selectedMeta}
                nodeState={selectedNodeId ? activeMap.nodeStates[selectedNodeId] : undefined}
                chapterStatMap={chapterStatMap}
                recallMaskMode={recallMaskMode}
                isRevealed={selectedNodeId ? revealedIds.has(selectedNodeId) : false}
                onToggleReveal={handleToggleReveal}
                onSaveNodeState={handleSaveNodeState}
                onClose={() => setDrawerOpen(false)}
              />
            </div>
          )}
        </div>
      )}

      <MindMapImportModal
        open={importModalOpen}
        courseId={activeCourseId}
        courseName={activeCourse.name}
        questionCount={activeCourse.questionCount}
        onClose={() => setImportModalOpen(false)}
        onCreated={(created) => {
          setMindmaps((prev) => [...prev, created]);
          setActiveMapId(created.id);
          setSelectedNodeId(created.root.id);
          setCollapsedIds(buildCollapsedSetForDepth(created.root, 3));
        }}
      />
    </div>
  );
};
