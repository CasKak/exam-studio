import type { CourseMindMap } from '@shared/types';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a 100% offline, zero-dependency interactive HTML mind map
 * that can be opened directly in any modern browser or printed to PDF.
 */
export function buildStandaloneMindMapHtml(mindmap: CourseMindMap): string {
  const safeJson = JSON.stringify(mindmap).replace(/<\/script/gi, '<\\/script');
  const docTitle = escapeHtml(mindmap.title || '课程知识思维导图');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${docTitle} · 交互式思维导图</title>
<style>
  :root {
    --bg: #f5f8fa;
    --surface: #ffffff;
    --subtle: #eef3f7;
    --ink: #18334a;
    --ink-2: #3b556b;
    --muted: #647b8c;
    --border: #cbd8e3;
    --accent: #006f6c;
    --accent-soft: #e6f4f3;
    --shadow: 0 2px 8px rgba(24, 51, 74, 0.08);
  }
  html.dark {
    --bg: #0b131a;
    --surface: #13202b;
    --subtle: #1a2a38;
    --ink: #ecf3f8;
    --ink-2: #c4d5e3;
    --muted: #8ea6b8;
    --border: #2a4052;
    --accent: #2dd4bf;
    --accent-soft: rgba(45, 212, 191, 0.14);
    --shadow: 0 3px 12px rgba(0, 0, 0, 0.35);
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; height: 100%; overflow: hidden;
    background: var(--bg); color: var(--ink);
    font-family: "PingFang SC", "Microsoft YaHei", "Segoe UI", system-ui, sans-serif;
    line-height: 1.55;
  }
  .app { display: flex; flex-direction: column; height: 100vh; }
  .toolbar {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
    padding: 10px 16px; background: var(--surface); border-bottom: 1px solid var(--border);
    z-index: 20; box-shadow: 0 1px 4px rgba(0,0,0,0.04);
  }
  .brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .brand-badge {
    width: 32px; height: 32px; border-radius: 8px; background: var(--accent); color: #fff;
    display: grid; place-items: center; font-weight: 800; font-size: 15px; flex-shrink: 0;
  }
  .brand h1 { margin: 0; font-size: 15px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .brand .sub { font-size: 11.5px; color: var(--muted); }
  .controls { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .btn, .input, .select {
    height: 32px; border-radius: 6px; border: 1px solid var(--border);
    background: var(--surface); color: var(--ink); font-size: 12px; font-weight: 600;
    padding: 0 10px; cursor: pointer; display: inline-flex; align-items: center; gap: 5px;
    transition: all 0.15s ease;
  }
  .btn:hover { border-color: var(--accent); color: var(--accent); }
  .btn.active { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }
  .input { width: 190px; font-weight: 400; cursor: text; }
  .input:focus { outline: 2px solid var(--accent-soft); border-color: var(--accent); }
  .workspace { flex: 1; display: flex; min-height: 0; position: relative; }
  .canvas-viewport {
    flex: 1; position: relative; overflow: hidden; cursor: grab; user-select: none;
    background-image: radial-gradient(rgba(100,116,139,0.22) 1px, transparent 1px);
    background-size: 22px 22px;
  }
  html.dark .canvas-viewport {
    background-image: radial-gradient(rgba(148,163,184,0.14) 1px, transparent 1px);
  }
  .canvas-viewport.dragging { cursor: grabbing; }
  .canvas-stage {
    display: inline-block; transform-origin: 0 0; padding: 48px;
  }
  .branch { display: flex; align-items: center; }
  .node-wrap { display: flex; align-items: center; flex-shrink: 0; }
  .node-card {
    border-radius: 10px; border: 1.5px solid var(--border); padding: 8px 12px;
    box-shadow: var(--shadow); cursor: pointer; transition: box-shadow 0.15s, border-color 0.15s;
    position: relative;
  }
  .node-card.depth-0 { min-width: 170px; max-width: 220px; padding: 12px 18px; text-align: center; border-width: 2px; }
  .node-card.depth-1 { min-width: 190px; max-width: 250px; padding: 10px 14px; border-width: 2px; }
  .node-card.depth-2 { min-width: 175px; max-width: 270px; }
  .node-card.depth-3, .node-card.depth-4, .node-card.depth-5 { min-width: 170px; max-width: 340px; }
  .node-card.selected { box-shadow: 0 0 0 3px rgba(0, 111, 108, 0.28), var(--shadow); border-color: var(--accent) !important; }
  .node-card.matched { box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.4); border-color: #f59e0b !important; }
  .node-title { font-weight: 700; word-break: break-word; }
  .depth-0 .node-title { font-size: 16px; font-weight: 800; }
  .depth-1 .node-title { font-size: 14px; }
  .depth-2 .node-title { font-size: 13px; }
  .depth-3 .node-title, .depth-4 .node-title, .depth-5 .node-title { font-size: 12.5px; font-weight: 600; }
  .node-sub { font-size: 11px; opacity: 0.8; margin-top: 2px; }
  .node-meta { display: flex; align-items: center; gap: 5px; margin-top: 4px; flex-wrap: wrap; }
  .pill {
    display: inline-flex; align-items: center; gap: 3px; font-size: 10.5px; font-weight: 600;
    padding: 1px 6px; border-radius: 99px; background: rgba(148,163,184,0.16);
  }
  .pill.video { text-decoration: none; color: inherit; }
  .pill.mastered { background: rgba(5,150,105,0.16); color: #059669; }
  .pill.learning { background: rgba(217,119,6,0.16); color: #d97706; }
  .node-details {
    margin-top: 6px; padding-top: 6px; border-top: 1px solid rgba(128,128,128,0.18);
    font-size: 11.5px; line-height: 1.5;
  }
  .node-details div { margin-bottom: 3px; word-break: break-word; }
  .node-kp {
    margin-top: 4px; padding: 3px 7px; border-radius: 5px; font-weight: 600; font-size: 11px;
  }
  .mask-btn {
    width: 100%; border: 1px dashed currentColor; background: transparent; color: inherit;
    border-radius: 6px; padding: 5px 8px; font-size: 11px; font-weight: 600; cursor: pointer; opacity: 0.85;
  }
  .toggle-btn {
    margin-left: 5px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 99px;
    border: 1.5px solid var(--border); background: var(--surface); color: var(--ink);
    font-size: 10px; font-weight: 800; cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
  }
  .children-col { display: flex; flex-direction: column; gap: 12px; padding: 4px 0; }
  svg.conn { flex-shrink: 0; overflow: visible; pointer-events: none; align-self: stretch; }
  .inspector {
    width: 340px; max-width: 90vw; background: var(--surface); border-left: 1px solid var(--border);
    display: flex; flex-direction: column; overflow: hidden; z-index: 15;
  }
  .inspector.hidden { display: none; }
  .insp-head { padding: 14px 16px; border-bottom: 1px solid var(--border); background: var(--subtle); }
  .insp-path { font-size: 11px; color: var(--muted); margin-bottom: 3px; }
  .insp-title { margin: 0; font-size: 16px; font-weight: 800; }
  .insp-body { flex: 1; overflow-y: auto; padding: 14px 16px; font-size: 13px; }
  .insp-body ul { margin: 8px 0; padding-left: 18px; }
  .insp-body li { margin-bottom: 6px; }
  .status-group { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 10px 0 14px; }
  .status-btn {
    padding: 6px 8px; border-radius: 6px; border: 1px solid var(--border); background: var(--surface);
    color: var(--ink-2); font-size: 12px; font-weight: 600; cursor: pointer;
  }
  .status-btn.active { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
  .outline-view {
    flex: 1; overflow-y: auto; padding: 24px 32px 60px; max-width: 1040px; margin: 0 auto; width: 100%;
  }
  .outline-card {
    background: var(--surface); border: 1px solid var(--border); border-radius: 10px;
    margin-bottom: 18px; overflow: hidden; box-shadow: var(--shadow);
  }
  .outline-h1 { padding: 12px 16px; font-size: 16px; font-weight: 800; border-bottom: 1px solid var(--border); }
  .outline-children { padding: 12px 16px; }
  .outline-node { padding: 6px 10px; margin: 6px 0; border-left: 3px solid var(--border); border-radius: 0 6px 6px 0; }
  .hint-bar {
    position: absolute; bottom: 12px; left: 12px; padding: 5px 10px; border-radius: 6px;
    background: var(--surface); border: 1px solid var(--border); font-size: 11px; color: var(--muted);
    opacity: 0.92; pointer-events: none;
  }
  .diag-box {
    margin-top: 7px; border: 1px solid #cbd5e1; border-radius: 7px; overflow: hidden;
    background: #ffffff; cursor: zoom-in; transition: box-shadow 0.15s;
  }
  .diag-box:hover { box-shadow: 0 3px 10px rgba(0,111,108,0.18); border-color: #006f6c; }
  .diag-head {
    display: flex; justify-content: space-between; align-items: center; gap: 6px;
    padding: 4px 8px; background: #f1f5f9; border-bottom: 1px solid #e2e8f0;
    font-size: 10.5px; font-weight: 700; color: #1e293b;
  }
  .diag-head span:last-child { color: #006f6c; flex-shrink: 0; }
  .diag-svg { padding: 6px; background: #ffffff; }
  .diag-box.compact .diag-svg { max-height: 148px; overflow: hidden; padding: 4px; }
  .diag-cap { padding: 5px 8px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 11px; color: #475569; }
  .lightbox {
    position: fixed; inset: 0; z-index: 999; background: rgba(15, 23, 42, 0.78);
    display: none; align-items: center; justify-content: center; padding: 20px;
    backdrop-filter: blur(2px);
  }
  .lightbox.open { display: flex; }
  .lightbox-panel {
    width: 100%; max-width: 960px; max-height: 92vh; background: #ffffff; border-radius: 12px;
    overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 20px 50px rgba(0,0,0,0.4);
  }
  .lightbox-head {
    display: flex; justify-content: space-between; align-items: center; gap: 12px;
    padding: 12px 16px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; color: #0f172a;
  }
  .lightbox-body { flex: 1; overflow: auto; padding: 18px; display: flex; justify-content: center; align-items: center; background: #ffffff; }
  @media print {
    html, body { height: auto; overflow: visible; background: #fff; }
    .toolbar, .inspector, .hint-bar, .lightbox { display: none !important; }
    .outline-view { max-width: 100%; padding: 0; overflow: visible; }
    .diag-box { break-inside: avoid; }
  }
</style>
</head>
<body>
<div class="app">
  <header class="toolbar">
    <div class="brand">
      <div class="brand-badge">图</div>
      <div>
        <h1 id="mapTitle">${docTitle}</h1>
        <div class="sub" id="mapSub"></div>
      </div>
    </div>
    <div class="controls">
      <input id="searchInput" class="input" type="search" placeholder="搜索节点/知识点/口诀..." />
      <span id="searchStats" style="font-size:11.5px;color:var(--muted);min-width:46px;"></span>
      <button class="btn" data-depth="1">1级</button>
      <button class="btn" data-depth="2">2级</button>
      <button class="btn" data-depth="3">3级</button>
      <button class="btn active" data-depth="99">全部展开</button>
      <button class="btn" id="btnView">大纲讲义</button>
      <button class="btn" id="btnMask">遮罩背诵</button>
      <button class="btn" id="btnTheme">深色</button>
      <button class="btn" id="btnFit">适配全屏</button>
      <button class="btn" id="btnZoomOut">-</button>
      <span id="zoomLabel" style="font-size:11.5px;font-weight:700;min-width:38px;text-align:center;">90%</span>
      <button class="btn" id="btnZoomIn">+</button>
      <button class="btn" id="btnPrint">打印/PDF</button>
    </div>
  </header>

  <div class="workspace">
    <div class="canvas-viewport" id="viewport">
      <div class="canvas-stage" id="stage"></div>
      <div class="hint-bar">拖拽空白处平移 · 滚轮缩放 · 单击节点查看详情/标记掌握 · 双击节点折叠/展开</div>
    </div>
    <div class="outline-view" id="outlineView" style="display:none;"></div>
    <aside class="inspector" id="inspector">
      <div class="insp-head">
        <div class="insp-path" id="inspPath">节点详情</div>
        <h2 class="insp-title" id="inspTitle">点击左侧任意节点</h2>
      </div>
      <div class="insp-body" id="inspBody">
        <p style="color:var(--muted);">点击思维导图中的任意节点查看完整要点、例题图示、口诀、B 站对应时间戳，并标记你的复习掌握状态（自动保存在本机浏览器）。</p>
      </div>
    </aside>
  </div>
</div>

<div class="lightbox" id="lightbox">
  <div class="lightbox-panel" id="lightboxPanel">
    <div class="lightbox-head">
      <div>
        <div id="lbTitle" style="font-size:14px;font-weight:800;"></div>
        <div id="lbCap" style="font-size:11.5px;color:#475569;margin-top:2px;"></div>
      </div>
      <button class="btn" id="lbClose" type="button">关闭 (Esc)</button>
    </div>
    <div class="lightbox-body" id="lbBody"></div>
  </div>
</div>

<script>
const MINDMAP = ${safeJson};
const STORAGE_KEY = 'examstudio_standalone_mm_' + (MINDMAP.id || 'default');

const PALETTE_LIGHT = {
  root:    { bg: '#1E3A5F', border: '#162C49', text: '#FFFFFF', line: '#64748B', soft: '#EFF6FF', accent: '#38BDF8' },
  amber:   { bg: '#FFF8EB', border: '#D97706', text: '#78350F', line: '#F59E0B', soft: '#FEF3C7', accent: '#B45309' },
  emerald: { bg: '#ECFDF5', border: '#059669', text: '#064E3B', line: '#10B981', soft: '#D1FAE5', accent: '#047857' },
  sky:     { bg: '#F0F9FF', border: '#0284C7', text: '#0C4A6E', line: '#38BDF8', soft: '#E0F2FE', accent: '#0369A1' },
  violet:  { bg: '#F5F3FF', border: '#7C3AED', text: '#4C1D95', line: '#8B5CF6', soft: '#EDE9FE', accent: '#6D28D9' },
  rose:    { bg: '#FFF1F2', border: '#E11D48', text: '#881337', line: '#FB7185', soft: '#FFE4E6', accent: '#BE123C' },
  teal:    { bg: '#F0FDFA', border: '#0D9488', text: '#134E4A', line: '#14B8A6', soft: '#CCFBF1', accent: '#0F766E' },
  slate:   { bg: '#F8FAFC', border: '#64748B', text: '#1E293B', line: '#94A3B8', soft: '#F1F5F9', accent: '#475569' }
};
const PALETTE_DARK = {
  root:    { bg: '#0E4F5C', border: '#32B8B2', text: '#F0FDFA', line: '#4E7085', soft: 'rgba(45,212,191,0.18)', accent: '#5EEAD4' },
  amber:   { bg: 'rgba(217,119,6,0.16)', border: '#D97706', text: '#FDE68A', line: '#D97706', soft: 'rgba(245,158,11,0.22)', accent: '#FBBF24' },
  emerald: { bg: 'rgba(5,150,105,0.16)', border: '#10B981', text: '#A7F3D0', line: '#10B981', soft: 'rgba(16,185,129,0.22)', accent: '#34D399' },
  sky:     { bg: 'rgba(2,132,199,0.16)', border: '#38BDF8', text: '#BAE6FD', line: '#0EA5E9', soft: 'rgba(56,189,248,0.22)', accent: '#38BDF8' },
  violet:  { bg: 'rgba(124,58,237,0.16)', border: '#A78BFA', text: '#DDD6FE', line: '#8B5CF6', soft: 'rgba(167,139,250,0.22)', accent: '#C4B5FD' },
  rose:    { bg: 'rgba(225,29,72,0.16)', border: '#FB7185', text: '#FECDD3', line: '#F43F5E', soft: 'rgba(251,113,133,0.22)', accent: '#FDA4AF' },
  teal:    { bg: 'rgba(13,148,136,0.18)', border: '#2DD4BF', text: '#99F6E4', line: '#14B8A6', soft: 'rgba(45,212,191,0.22)', accent: '#5EEAD4' },
  slate:   { bg: 'rgba(100,116,139,0.16)', border: '#94A3B8', text: '#E2E8F0', line: '#64748B', soft: 'rgba(148,163,184,0.22)', accent: '#CBD5E1' }
};

let state = {
  view: 'canvas',
  dark: false,
  mask: false,
  revealed: new Set(),
  collapsed: new Set(),
  selectedId: MINDMAP.root.id,
  search: '',
  matched: new Set(),
  tx: 40, ty: 40, scale: 0.85,
  progress: {}
};

try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) state.progress = JSON.parse(saved) || {};
} catch {}

const flat = new Map();
function indexTree(node, depth, pathTitles, color) {
  const c = depth === 0 ? 'root' : (node.colorKey || (color === 'root' ? 'teal' : color));
  const nextTitles = [...pathTitles, node.title];
  flat.set(node.id, { node, depth, pathTitles: nextTitles, color: c });
  (node.children || []).forEach(ch => indexTree(ch, depth + 1, nextTitles, c));
}
indexTree(MINDMAP.root, 0, [], 'root');

function fmtTime(sec) {
  if (typeof sec !== 'number' || !Number.isFinite(sec)) return '';
  return String(Math.floor(sec/60)).padStart(2,'0') + ':' + String(Math.floor(sec%60)).padStart(2,'0');
}
function videoLink(sec) {
  if (!MINDMAP.videoUrl) return null;
  try {
    const u = new URL(MINDMAP.videoUrl);
    if (typeof sec === 'number') u.searchParams.set('t', String(Math.floor(sec)));
    return u.toString();
  } catch { return MINDMAP.videoUrl; }
}
function getStyle(colorKey) {
  const pal = state.dark ? PALETTE_DARK : PALETTE_LIGHT;
  return pal[colorKey] || pal.slate;
}
function saveProgress() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress)); } catch {}
}
function updateHeaderStats() {
  const total = Math.max(0, flat.size - 1);
  let mastered = 0;
  for (const [id, m] of flat) {
    if (m.depth > 0 && state.progress[id] === 'mastered') mastered++;
  }
  const sub = document.getElementById('mapSub');
  sub.textContent = (MINDMAP.sourceLabel || '离线交互还原版') + ' · 共 ' + total + ' 个知识节点 · 已掌握 ' + mastered + '/' + total;
}

let diagRenderSeq = 0;
function scopeSvg(svg, scope) {
  const s = scope.replace(/[^a-zA-Z0-9_-]/g, '');
  return svg
    .replace(/id="([^"]+)"/g, 'id="' + s + '-$1"')
    .replace(/url\\(#([^)]+)\\)/g, 'url(#' + s + '-$1)');
}
function openLightbox(diag) {
  document.getElementById('lbTitle').textContent = diag.title || '例题图示';
  document.getElementById('lbCap').textContent = diag.caption || '';
  document.getElementById('lbBody').innerHTML = scopeSvg(diag.svg, 'lb-' + (++diagRenderSeq));
  document.getElementById('lightbox').classList.add('open');
}
function closeLightbox() {
  document.getElementById('lightbox').classList.remove('open');
}
document.getElementById('lbClose').onclick = closeLightbox;
document.getElementById('lightbox').onclick = (e) => { if (e.target.id === 'lightbox') closeLightbox(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLightbox(); });

function createDiagramEl(diag, compact) {
  const box = document.createElement('div');
  box.className = 'diag-box' + (compact ? ' compact' : '');
  const head = document.createElement('div');
  head.className = 'diag-head';
  head.innerHTML = '<span>🖼 ' + diag.title + '</span><span>点击放大</span>';
  box.appendChild(head);
  const body = document.createElement('div');
  body.className = 'diag-svg';
  body.innerHTML = scopeSvg(diag.svg, 'd' + (++diagRenderSeq));
  box.appendChild(body);
  if (!compact && diag.caption) {
    const cap = document.createElement('div');
    cap.className = 'diag-cap';
    cap.textContent = diag.caption;
    box.appendChild(cap);
  }
  box.onclick = (e) => { e.stopPropagation(); openLightbox(diag); };
  return box;
}

function buildBranchEl(node, depth, parentColor) {
  const color = depth === 0 ? 'root' : (node.colorKey || (parentColor === 'root' ? 'teal' : parentColor));
  const st = getStyle(color);
  const children = node.children || [];
  const hasChildren = children.length > 0;
  const isCollapsed = hasChildren && state.collapsed.has(node.id);
  const isSelected = state.selectedId === node.id;
  const isMatched = state.matched.has(node.id);
  const prog = state.progress[node.id] || 'unseen';
  const hasDetails = (node.details && node.details.length) || (node.keyPoints && node.keyPoints.length) || (node.diagrams && node.diagrams.length);
  const isMasked = state.mask && depth >= 2 && hasDetails && !state.revealed.has(node.id);

  const branch = document.createElement('div');
  branch.className = 'branch';

  const wrap = document.createElement('div');
  wrap.className = 'node-wrap';

  const card = document.createElement('div');
  card.className = 'node-card depth-' + Math.min(depth, 5) + (isSelected ? ' selected' : '') + (isMatched ? ' matched' : '');
  card.dataset.nodeId = node.id;
  card.style.background = st.bg;
  card.style.borderColor = st.border;
  card.style.color = st.text;

  const titleEl = document.createElement('div');
  titleEl.className = 'node-title';
  titleEl.textContent = node.title;
  card.appendChild(titleEl);

  if (node.subtitle) {
    const subEl = document.createElement('div');
    subEl.className = 'node-sub';
    subEl.textContent = node.subtitle;
    card.appendChild(subEl);
  }

  if (depth > 0 && (prog !== 'unseen' || typeof node.videoTimestamp === 'number')) {
    const meta = document.createElement('div');
    meta.className = 'node-meta';
    if (prog === 'mastered') {
      const p = document.createElement('span'); p.className = 'pill mastered'; p.textContent = '✓ 已掌握'; meta.appendChild(p);
    } else if (prog === 'learning') {
      const p = document.createElement('span'); p.className = 'pill learning'; p.textContent = '★ 重点'; meta.appendChild(p);
    }
    if (typeof node.videoTimestamp === 'number') {
      const a = document.createElement('a');
      a.className = 'pill video';
      a.href = videoLink(node.videoTimestamp) || '#';
      a.target = '_blank';
      a.textContent = '▶ ' + fmtTime(node.videoTimestamp);
      a.onclick = e => e.stopPropagation();
      meta.appendChild(a);
    }
    card.appendChild(meta);
  }

  if (depth >= 2 && hasDetails) {
    const det = document.createElement('div');
    det.className = 'node-details';
    if (isMasked) {
      const mb = document.createElement('button');
      mb.className = 'mask-btn';
      mb.textContent = '🙈 遮罩背诵中 · 点击翻开';
      mb.onclick = (e) => { e.stopPropagation(); state.revealed.add(node.id); state.selectedId = node.id; render(); };
      det.appendChild(mb);
    } else {
      (node.details || []).forEach(line => {
        const d = document.createElement('div');
        d.textContent = '• ' + line;
        det.appendChild(d);
      });
      (node.keyPoints || []).forEach(kp => {
        const k = document.createElement('div');
        k.className = 'node-kp';
        k.style.background = st.soft;
        k.style.color = st.accent;
        k.textContent = '★ ' + kp;
        det.appendChild(k);
      });
      (node.diagrams || []).forEach(dg => {
        det.appendChild(createDiagramEl(dg, true));
      });
    }
    card.appendChild(det);
  }

  card.onclick = (e) => {
    e.stopPropagation();
    if (isMasked) state.revealed.add(node.id);
    state.selectedId = node.id;
    renderInspector();
    document.querySelectorAll('.node-card.selected').forEach(el => el.classList.remove('selected'));
    card.classList.add('selected');
  };
  card.ondblclick = (e) => {
    e.stopPropagation();
    if (hasChildren) {
      if (state.collapsed.has(node.id)) state.collapsed.delete(node.id);
      else state.collapsed.add(node.id);
      render();
    }
  };
  wrap.appendChild(card);

  if (hasChildren) {
    const tb = document.createElement('button');
    tb.className = 'toggle-btn';
    tb.textContent = isCollapsed ? String(children.length) : '‹';
    if (isCollapsed) { tb.style.background = st.border; tb.style.color = '#fff'; tb.style.borderColor = st.border; }
    else { tb.style.borderColor = st.border; tb.style.color = st.accent; }
    tb.onclick = (e) => {
      e.stopPropagation();
      if (state.collapsed.has(node.id)) state.collapsed.delete(node.id);
      else state.collapsed.add(node.id);
      render();
    };
    wrap.appendChild(tb);
  }

  branch.appendChild(wrap);

  if (hasChildren && !isCollapsed) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'conn');
    svg.setAttribute('width', '38');
    svg.dataset.parentColor = color;
    svg.dataset.depth = String(depth);
    branch.appendChild(svg);

    const col = document.createElement('div');
    col.className = 'children-col';
    children.forEach(ch => {
      const item = document.createElement('div');
      item.appendChild(buildBranchEl(ch, depth + 1, color));
      col.appendChild(item);
    });
    branch.appendChild(col);
  }

  return branch;
}

function drawAllConnectors() {
  const stage = document.getElementById('stage');
  const svgs = stage.querySelectorAll('svg.conn');
  const sc = state.scale || 1;
  svgs.forEach(svg => {
    const branch = svg.parentElement;
    const card = branch.querySelector(':scope > .node-wrap > .node-card');
    const col = branch.querySelector(':scope > .children-col');
    if (!card || !col) return;
    const colRect = col.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const h = Math.max(col.offsetHeight, 20);
    svg.setAttribute('height', String(h));
    svg.innerHTML = '';
    const py = (cardRect.top + cardRect.height / 2 - colRect.top) / sc;
    const depth = Number(svg.dataset.depth || 0);
    const parentColor = svg.dataset.parentColor || 'slate';
    const children = Array.from(col.children);
    children.forEach(wrapper => {
      const cCard = wrapper.querySelector('.node-card');
      if (!cCard) return;
      const cr = cCard.getBoundingClientRect();
      const cy = (cr.top + cr.height / 2 - colRect.top) / sc;
      const meta = flat.get(cCard.dataset.nodeId);
      const lineStyle = getStyle(depth === 0 && meta ? meta.color : parentColor);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M 0 ' + py + ' C 18 ' + py + ', 20 ' + cy + ', 38 ' + cy);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', lineStyle.line);
      path.setAttribute('stroke-width', depth === 0 ? '2.4' : '1.7');
      path.setAttribute('stroke-linecap', 'round');
      svg.appendChild(path);
    });
  });
}

function renderInspector() {
  const meta = flat.get(state.selectedId);
  if (!meta) return;
  const { node, pathTitles, depth } = meta;
  document.getElementById('inspPath').textContent = pathTitles.slice(0, -1).join(' / ') || '课程根节点';
  document.getElementById('inspTitle').textContent = node.title;
  const body = document.getElementById('inspBody');
  body.innerHTML = '';

  if (depth > 0) {
    const grp = document.createElement('div');
    grp.className = 'status-group';
    const cur = state.progress[node.id] || 'unseen';
    [['unseen','未学'], ['learning','重点'], ['mastered','已掌握']].forEach(([val, lbl]) => {
      const b = document.createElement('button');
      b.className = 'status-btn' + (cur === val ? ' active' : '');
      b.textContent = lbl;
      b.onclick = () => { state.progress[node.id] = val; saveProgress(); updateHeaderStats(); render(); };
      grp.appendChild(b);
    });
    body.appendChild(grp);
  }

  if (node.subtitle) {
    const p = document.createElement('p');
    p.style.color = 'var(--muted)';
    p.textContent = node.subtitle;
    body.appendChild(p);
  }
  if (node.details && node.details.length) {
    const h = document.createElement('div');
    h.style.fontWeight = '700'; h.textContent = '核心要点与详细内容';
    body.appendChild(h);
    const ul = document.createElement('ul');
    node.details.forEach(d => { const li = document.createElement('li'); li.textContent = d; ul.appendChild(li); });
    body.appendChild(ul);
  }
  if (node.keyPoints && node.keyPoints.length) {
    const box = document.createElement('div');
    box.style.cssText = 'padding:10px 12px;border-radius:8px;background:var(--accent-soft);margin:10px 0;';
    const h = document.createElement('div');
    h.style.cssText = 'font-weight:700;color:var(--accent);margin-bottom:4px;';
    h.textContent = '高频考点 / 速记口诀';
    box.appendChild(h);
    node.keyPoints.forEach(kp => {
      const d = document.createElement('div'); d.style.marginBottom = '3px'; d.textContent = '★ ' + kp; box.appendChild(d);
    });
    body.appendChild(box);
  }
  if (node.diagrams && node.diagrams.length) {
    const dh = document.createElement('div');
    dh.style.cssText = 'font-weight:700;margin-top:12px;margin-bottom:4px;';
    dh.textContent = '配套例题图 / 模型图示（点击放大）';
    body.appendChild(dh);
    node.diagrams.forEach(dg => body.appendChild(createDiagramEl(dg, false)));
  }
  if (node.mappedChapters && node.mappedChapters.length) {
    const chBox = document.createElement('div');
    chBox.style.marginTop = '10px';
    chBox.innerHTML = '<div style="font-weight:700;margin-bottom:4px;">对应教材 / 题库章节</div>' +
      node.mappedChapters.map(c => '<span class="pill" style="margin:2px 4px 2px 0;">' + c + '</span>').join('');
    body.appendChild(chBox);
  }
  const vl = videoLink(node.videoTimestamp);
  if (vl) {
    const a = document.createElement('a');
    a.href = vl; a.target = '_blank';
    a.className = 'btn';
    a.style.cssText = 'margin-top:14px;width:100%;justify-content:center;text-decoration:none;';
    a.textContent = typeof node.videoTimestamp === 'number'
      ? '▶ 跳转 B 站视频 ' + fmtTime(node.videoTimestamp)
      : '▶ 打开配套 B 站视频';
    body.appendChild(a);
  }
}

function renderOutline() {
  const out = document.getElementById('outlineView');
  out.innerHTML = '';
  (MINDMAP.root.children || []).forEach(branch => {
    const card = document.createElement('div');
    card.className = 'outline-card';
    const st = getStyle(branch.colorKey || 'teal');
    const h1 = document.createElement('div');
    h1.className = 'outline-h1';
    h1.style.background = st.bg; h1.style.color = st.text;
    h1.textContent = branch.title + (branch.subtitle ? ' · ' + branch.subtitle : '');
    card.appendChild(h1);

    const box = document.createElement('div');
    box.className = 'outline-children';
    function addNode(n, d) {
      const el = document.createElement('div');
      el.className = 'outline-node';
      el.style.marginLeft = ((d - 2) * 16) + 'px';
      el.style.borderLeftColor = st.border;
      const t = document.createElement('div');
      t.style.fontWeight = d === 2 ? '700' : '600';
      t.textContent = n.title + (n.subtitle ? '（' + n.subtitle + '）' : '');
      el.appendChild(t);
      if (n.details && n.details.length) {
        n.details.forEach(line => {
          const p = document.createElement('div');
          p.style.cssText = 'font-size:12.5px;color:var(--ink-2);margin-top:2px;';
          p.textContent = '• ' + line;
          el.appendChild(p);
        });
      }
      if (n.keyPoints && n.keyPoints.length) {
        n.keyPoints.forEach(kp => {
          const p = document.createElement('div');
          p.style.cssText = 'font-size:12px;color:var(--accent);font-weight:600;margin-top:2px;';
          p.textContent = '★ ' + kp;
          el.appendChild(p);
        });
      }
      if (n.diagrams && n.diagrams.length) {
        n.diagrams.forEach(dg => {
          const wrap = document.createElement('div');
          wrap.style.maxWidth = '680px';
          wrap.appendChild(createDiagramEl(dg, false));
          el.appendChild(wrap);
        });
      }
      box.appendChild(el);
      (n.children || []).forEach(c => addNode(c, d + 1));
    }
    (branch.children || []).forEach(c => addNode(c, 2));
    card.appendChild(box);
    out.appendChild(card);
  });
}

function applyTransform() {
  const stage = document.getElementById('stage');
  stage.style.transform = 'translate(' + state.tx + 'px,' + state.ty + 'px) scale(' + state.scale + ')';
  document.getElementById('zoomLabel').textContent = Math.round(state.scale * 100) + '%';
}

function fitToView() {
  const vp = document.getElementById('viewport');
  const stage = document.getElementById('stage');
  const vw = vp.clientWidth, vh = vp.clientHeight;
  const sw = stage.scrollWidth, sh = stage.scrollHeight;
  if (!sw || !sh) return;
  const sc = Math.max(0.28, Math.min(1.0, Math.min((vw - 64)/sw, (vh - 64)/sh)));
  state.scale = sc;
  state.tx = Math.max(20, (vw - sw * sc) / 2);
  state.ty = Math.max(20, (vh - sh * sc) / 2);
  applyTransform();
}

function render() {
  updateHeaderStats();
  const vp = document.getElementById('viewport');
  const out = document.getElementById('outlineView');
  if (state.view === 'canvas') {
    vp.style.display = 'block';
    out.style.display = 'none';
    const stage = document.getElementById('stage');
    stage.innerHTML = '';
    stage.appendChild(buildBranchEl(MINDMAP.root, 0, 'root'));
    applyTransform();
    requestAnimationFrame(drawAllConnectors);
  } else {
    vp.style.display = 'none';
    out.style.display = 'block';
    renderOutline();
  }
  renderInspector();
}

// Drag & Wheel
const vp = document.getElementById('viewport');
let drag = null;
vp.addEventListener('pointerdown', e => {
  if (e.button !== 0 || e.target.closest('.node-card') || e.target.closest('button')) return;
  drag = { sx: e.clientX, sy: e.clientY, ox: state.tx, oy: state.ty };
  vp.classList.add('dragging');
  vp.setPointerCapture(e.pointerId);
});
vp.addEventListener('pointermove', e => {
  if (!drag) return;
  state.tx = drag.ox + (e.clientX - drag.sx);
  state.ty = drag.oy + (e.clientY - drag.sy);
  applyTransform();
});
vp.addEventListener('pointerup', e => {
  if (!drag) return;
  drag = null;
  vp.classList.remove('dragging');
  try { vp.releasePointerCapture(e.pointerId); } catch {}
});
vp.addEventListener('wheel', e => {
  e.preventDefault();
  const rect = vp.getBoundingClientRect();
  const px = e.clientX - rect.left, py = e.clientY - rect.top;
  const next = Math.max(0.25, Math.min(2.2, state.scale * (e.deltaY < 0 ? 1.1 : 1/1.1)));
  const r = next / state.scale;
  state.tx = px - (px - state.tx) * r;
  state.ty = py - (py - state.ty) * r;
  state.scale = next;
  applyTransform();
}, { passive: false });

// Controls
document.querySelectorAll('[data-depth]').forEach(btn => {
  btn.onclick = () => {
    const maxD = Number(btn.dataset.depth);
    document.querySelectorAll('[data-depth]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.collapsed.clear();
    for (const [id, m] of flat) {
      if ((m.node.children || []).length > 0 && m.depth >= maxD) state.collapsed.add(id);
    }
    render();
    requestAnimationFrame(fitToView);
  };
});

document.getElementById('searchInput').addEventListener('input', e => {
  const q = e.target.value.trim().toLowerCase();
  state.matched.clear();
  if (q) {
    function walk(n, ancestors) {
      const txt = [n.title, n.subtitle || '', ...(n.details || []), ...(n.keyPoints || [])].join(' ').toLowerCase();
      if (txt.includes(q)) {
        state.matched.add(n.id);
        ancestors.forEach(a => state.collapsed.delete(a));
      }
      (n.children || []).forEach(c => walk(c, [...ancestors, n.id]));
    }
    walk(MINDMAP.root, []);
    document.getElementById('searchStats').textContent = state.matched.size + ' 命中';
  } else {
    document.getElementById('searchStats').textContent = '';
  }
  render();
});

document.getElementById('btnView').onclick = (e) => {
  state.view = state.view === 'canvas' ? 'outline' : 'canvas';
  e.target.textContent = state.view === 'canvas' ? '大纲讲义' : '全景脑图';
  e.target.classList.toggle('active', state.view === 'outline');
  render();
};
document.getElementById('btnMask').onclick = (e) => {
  state.mask = !state.mask;
  state.revealed.clear();
  e.target.classList.toggle('active', state.mask);
  render();
};
document.getElementById('btnTheme').onclick = (e) => {
  state.dark = !state.dark;
  document.documentElement.classList.toggle('dark', state.dark);
  e.target.textContent = state.dark ? '浅色' : '深色';
  render();
};
document.getElementById('btnFit').onclick = fitToView;
document.getElementById('btnZoomIn').onclick = () => { state.scale = Math.min(2.2, state.scale * 1.15); applyTransform(); };
document.getElementById('btnZoomOut').onclick = () => { state.scale = Math.max(0.25, state.scale / 1.15); applyTransform(); };
document.getElementById('btnPrint').onclick = () => {
  const prev = state.view;
  state.view = 'outline';
  render();
  setTimeout(() => { window.print(); state.view = prev; render(); }, 150);
};

render();
setTimeout(fitToView, 80);
</script>
</body>
</html>`;
}
