/**
 * Shared academic diagram SVG primitives matching ExamStudio's clean slate/ice-blue visual system.
 */

export const FONT = "'PingFang SC','Microsoft YaHei','Noto Sans SC',sans-serif";

export const COLORS = {
  bg: '#F8FAFC',
  frameStroke: '#CBD5E1',
  cardFill: '#FFFFFF',
  nodeFill: '#ECF4FA',
  nodeStroke: '#334E68',
  entityFill: '#FFFFFF',
  entityStroke: '#334E68',
  tealFill: '#ECFEFF',
  tealStroke: '#0F766E',
  tealText: '#0F766E',
  amberFill: '#FFFBEB',
  amberStroke: '#D97706',
  amberText: '#B45309',
  redFill: '#FEF2F2',
  redStroke: '#DC2626',
  redText: '#B91C1C',
  greenFill: '#ECFDF5',
  greenStroke: '#059669',
  greenText: '#047857',
  text: '#1E293B',
  muted: '#64748B',
  line: '#334E68',
};

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function svgDoc(w, h, title, body, idPrefix = 'dg') {
  const headerH = title ? 36 : 0;
  const totalH = h + headerH;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${totalH}" width="${w}" height="${totalH}" font-family="${FONT}">
  <defs>
    <marker id="${idPrefix}-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 0 1.2 L 9.5 5 L 0 8.8 z" fill="${COLORS.line}"/>
    </marker>
    <marker id="${idPrefix}-arr-red" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 0 1.2 L 9.5 5 L 0 8.8 z" fill="${COLORS.redStroke}"/>
    </marker>
    <marker id="${idPrefix}-arr-teal" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 0 1.2 L 9.5 5 L 0 8.8 z" fill="${COLORS.tealStroke}"/>
    </marker>
    <marker id="${idPrefix}-open" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto">
      <path d="M 1 1.5 L 9 5 L 1 8.5" fill="none" stroke="${COLORS.line}" stroke-width="1.6"/>
    </marker>
    <marker id="${idPrefix}-open-teal" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto">
      <path d="M 1 1.5 L 9 5 L 1 8.5" fill="none" stroke="${COLORS.tealStroke}" stroke-width="1.6"/>
    </marker>
    <marker id="${idPrefix}-tri" viewBox="0 0 14 14" refX="13" refY="7" markerWidth="10" markerHeight="10" orient="auto">
      <path d="M 1 1.5 L 13 7 L 1 12.5 z" fill="#FFFFFF" stroke="${COLORS.line}" stroke-width="1.5"/>
    </marker>
    <marker id="${idPrefix}-dia-open" viewBox="0 0 16 12" refX="1" refY="6" markerWidth="12" markerHeight="9" orient="auto">
      <path d="M 1 6 L 8 1.5 L 15 6 L 8 10.5 z" fill="#FFFFFF" stroke="${COLORS.line}" stroke-width="1.4"/>
    </marker>
    <marker id="${idPrefix}-dia-fill" viewBox="0 0 16 12" refX="1" refY="6" markerWidth="12" markerHeight="9" orient="auto">
      <path d="M 1 6 L 8 1.5 L 15 6 L 8 10.5 z" fill="${COLORS.line}" stroke="${COLORS.line}" stroke-width="1.4"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="${w}" height="${totalH}" rx="12" fill="#FFFFFF"/>
  ${title ? `<text x="16" y="24" font-size="14" font-weight="700" fill="${COLORS.line}">${esc(title)}</text>` : ''}
  <g transform="translate(0, ${headerH})">
    <rect x="8" y="4" width="${w - 16}" height="${h - 12}" rx="10" fill="${COLORS.bg}" stroke="${COLORS.frameStroke}" stroke-width="1.2"/>
    ${body
      .replaceAll('url(#arr)', `url(#${idPrefix}-arr)`)
      .replaceAll('url(#arr-red)', `url(#${idPrefix}-arr-red)`)
      .replaceAll('url(#arr-teal)', `url(#${idPrefix}-arr-teal)`)
      .replaceAll('url(#open)', `url(#${idPrefix}-open)`)
      .replaceAll('url(#open-teal)', `url(#${idPrefix}-open-teal)`)
      .replaceAll('url(#tri)', `url(#${idPrefix}-tri)`)
      .replaceAll('url(#dia-open)', `url(#${idPrefix}-dia-open)`)
      .replaceAll('url(#dia-fill)', `url(#${idPrefix}-dia-fill)`)}
  </g>
</svg>
`;
}

export function multiText(x, y, lines, { size = 12.5, weight = 600, fill = COLORS.text, anchor = 'middle', lineH = 16, underline = false } = {}) {
  const arr = Array.isArray(lines) ? lines : String(lines).split('\n');
  const startY = y - ((arr.length - 1) * lineH) / 2;
  return arr
    .map(
      (ln, idx) =>
        `<text x="${x}" y="${startY + idx * lineH}" text-anchor="${anchor}" dominant-baseline="central" font-size="${size}" font-weight="${weight}" fill="${fill}"${underline ? ' text-decoration="underline"' : ''}>${esc(ln)}</text>`,
    )
    .join('');
}

export function box(x, y, w, h, label, { fill = '#FFFFFF', stroke = COLORS.nodeStroke, rx = 0, size = 12.5, weight = 600, textColor = COLORS.text, dash = '', sw = 1.6 } = {}) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>${label ? multiText(x + w / 2, y + h / 2, label, { size, weight, fill: textColor }) : ''}`;
}

export function processNode(x, y, w, h, label, opts = {}) {
  return box(x, y, w, h, label, { fill: COLORS.nodeFill, rx: 12, ...opts });
}

export function entityNode(x, y, w, h, label, opts = {}) {
  return box(x, y, w, h, label, { fill: '#FFFFFF', rx: 2, ...opts });
}

export function circleProc(cx, cy, r, label, { fill = COLORS.nodeFill, stroke = COLORS.nodeStroke, size = 12, weight = 600, textColor = COLORS.text, sw = 1.6 } = {}) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>${label ? multiText(cx, cy, label, { size, weight, fill: textColor, lineH: 15 }) : ''}`;
}

/** Standard DFD open-right data store (parallel top/bottom + left divider for id) */
export function dataStore(x, y, w, h, label, id = '', { stroke = COLORS.nodeStroke, fill = '#FFFFFF', textColor = COLORS.text } = {}) {
  const idW = id ? 34 : 0;
  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="none"/>
    <line x1="${x}" y1="${y}" x2="${x + w}" y2="${y}" stroke="${stroke}" stroke-width="1.6"/>
    <line x1="${x}" y1="${y + h}" x2="${x + w}" y2="${y + h}" stroke="${stroke}" stroke-width="1.6"/>
    <line x1="${x}" y1="${y}" x2="${x}" y2="${y + h}" stroke="${stroke}" stroke-width="1.6"/>
    ${id ? `<line x1="${x + idW}" y1="${y}" x2="${x + idW}" y2="${y + h}" stroke="${stroke}" stroke-width="1.3"/>${multiText(x + idW / 2, y + h / 2, id, { size: 12, weight: 700, fill: textColor })}` : ''}
    ${multiText(x + idW + (w - idW) / 2, y + h / 2, label, { size: 12, weight: 600, fill: textColor })}
  </g>`;
}

export function diamond(cx, cy, rx, ry, label, { fill = '#FFFFFF', stroke = COLORS.nodeStroke, size = 11.5, weight = 600, textColor = COLORS.text, sw = 1.6 } = {}) {
  const pts = `${cx},${cy - ry} ${cx + rx},${cy} ${cx},${cy + ry} ${cx - rx},${cy}`;
  return `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>${label ? multiText(cx, cy, label, { size, weight, fill: textColor, lineH: 14 }) : ''}`;
}

export function ellipseNode(cx, cy, rx, ry, label, { fill = '#FFFFFF', stroke = COLORS.nodeStroke, size = 11.5, weight = 500, textColor = COLORS.text, underline = false, sw = 1.4 } = {}) {
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>${label ? multiText(cx, cy, label, { size, weight, fill: textColor, underline, lineH: 14 }) : ''}`;
}

export function terminator(cx, cy, w, h, label, opts = {}) {
  return box(cx - w / 2, cy - h / 2, w, h, label, { fill: '#FFFFFF', rx: h / 2, ...opts });
}

export function parallelogram(cx, cy, w, h, label, { fill = '#FFFFFF', stroke = COLORS.nodeStroke, size = 11.5 } = {}) {
  const skew = 12;
  const x = cx - w / 2;
  const y = cy - h / 2;
  const pts = `${x + skew},${y} ${x + w},${y} ${x + w - skew},${y + h} ${x},${y + h}`;
  return `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>${multiText(cx, cy, label, { size, weight: 600 })}`;
}

function parsePathEndpoints(d) {
  // Tokenize SVG path commands and numbers
  const tokens = d.match(/[A-Za-z]|[-+]?\d*\.?\d+/g) || [];
  let i = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let startX = 0;
  let startY = 0;
  let firstNextX = null;
  let firstNextY = null;
  let prevX = 0;
  let prevY = 0;
  let hasStart = false;

  const num = () => Number(tokens[i++]);

  while (i < tokens.length) {
    if (/^[A-Za-z]$/.test(tokens[i])) {
      cmd = tokens[i++];
    }
    if (cmd === 'M') {
      cx = num();
      cy = num();
      if (!hasStart) {
        startX = cx;
        startY = cy;
        hasStart = true;
      }
      prevX = cx;
      prevY = cy;
      cmd = 'L';
    } else if (cmd === 'L') {
      const nx = num();
      const ny = num();
      if (firstNextX === null) {
        firstNextX = nx;
        firstNextY = ny;
      }
      prevX = cx;
      prevY = cy;
      cx = nx;
      cy = ny;
    } else if (cmd === 'Q') {
      const qx = num();
      const qy = num();
      const nx = num();
      const ny = num();
      if (firstNextX === null) {
        firstNextX = qx;
        firstNextY = qy;
      }
      prevX = qx;
      prevY = qy;
      cx = nx;
      cy = ny;
    } else if (cmd === 'C') {
      const c1x = num();
      const c1y = num();
      const c2x = num();
      const c2y = num();
      const nx = num();
      const ny = num();
      if (firstNextX === null) {
        firstNextX = c1x;
        firstNextY = c1y;
      }
      prevX = c2x;
      prevY = c2y;
      cx = nx;
      cy = ny;
    } else {
      i++;
    }
  }
  return {
    startX,
    startY,
    firstNextX: firstNextX ?? cx,
    firstNextY: firstNextY ?? cy,
    prevX,
    prevY,
    endX: cx,
    endY: cy,
  };
}

function renderArrowHead(x, y, angleRad, kind, color) {
  const deg = (angleRad * 180) / Math.PI;
  if (kind.includes('open')) {
    return `<path d="M -8 -4.5 L 0 0 L -8 4.5" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" transform="translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${deg.toFixed(1)})"/>`;
  }
  if (kind.includes('tri')) {
    return `<polygon points="-11,-5.5 0,0 -11,5.5" fill="#FFFFFF" stroke="${color}" stroke-width="1.5" transform="translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${deg.toFixed(1)})"/>`;
  }
  return `<polygon points="-8.5,-4 0,0 -8.5,4" fill="${color}" transform="translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${deg.toFixed(1)})"/>`;
}

function renderStartDecor(x, y, angleRad, kind, color) {
  const deg = (angleRad * 180) / Math.PI;
  if (kind.includes('dia-open')) {
    return `<polygon points="0,0 6.5,-4.5 13,0 6.5,4.5" fill="#FFFFFF" stroke="${color}" stroke-width="1.4" transform="translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${deg.toFixed(1)})"/>`;
  }
  if (kind.includes('dia-fill')) {
    return `<polygon points="0,0 6.5,-4.5 13,0 6.5,4.5" fill="${color}" stroke="${color}" stroke-width="1.4" transform="translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${deg.toFixed(1)})"/>`;
  }
  return '';
}

export function arrow(d, { stroke = COLORS.line, sw = 1.5, dash = '', marker = 'url(#arr)', markerStart = '' } = {}) {
  const ep = parsePathEndpoints(d);
  let headSvg = '';
  let startSvg = '';
  if (marker) {
    const color = marker.includes('red')
      ? COLORS.redStroke
      : marker.includes('teal')
        ? COLORS.tealStroke
        : stroke;
    const dx = ep.endX - ep.prevX;
    const dy = ep.endY - ep.prevY;
    if (Math.hypot(dx, dy) > 0.5) {
      headSvg = renderArrowHead(ep.endX, ep.endY, Math.atan2(dy, dx), marker, color);
    }
  }
  if (markerStart) {
    const dx = ep.firstNextX - ep.startX;
    const dy = ep.firstNextY - ep.startY;
    if (Math.hypot(dx, dy) > 0.5) {
      startSvg = renderStartDecor(ep.startX, ep.startY, Math.atan2(dy, dx), markerStart, stroke);
    }
  }
  return `<g><path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>${headSvg}${startSvg}</g>`;
}

export function lineSeg(x1, y1, x2, y2, { stroke = COLORS.line, sw = 1.5, dash = '', marker = '' } = {}) {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''}${marker ? ` marker-end="${marker}"` : ''}/>`;
}

export function labelPill(x, y, text, { size = 11.5, fill = COLORS.text, bg = COLORS.bg, weight = 500 } = {}) {
  const lines = String(text).split('\n');
  const lineH = size + 3;
  const maxW = Math.max(
    24,
    ...lines.map((ln) => [...ln].reduce((acc, ch) => acc + (ch.charCodeAt(0) > 127 ? size * 0.98 : size * 0.6), 8)),
  );
  const h = lines.length * lineH + 4;
  return `<g><rect x="${x - maxW / 2}" y="${y - h / 2}" width="${maxW}" height="${h}" rx="3" fill="${bg}" opacity="0.92"/>${multiText(x, y, lines, { size, weight, fill, lineH })}</g>`;
}

export function actor(cx, cy, label, { stroke = COLORS.line, size = 12 } = {}) {
  const lineCount = String(label).split('\n').length;
  const labelY = cy + 36 + (lineCount - 1) * 7;
  return `<g>
    <circle cx="${cx}" cy="${cy - 22}" r="8" fill="#FFFFFF" stroke="${stroke}" stroke-width="1.6"/>
    <line x1="${cx}" y1="${cy - 14}" x2="${cx}" y2="${cy + 6}" stroke="${stroke}" stroke-width="1.6"/>
    <line x1="${cx - 13}" y1="${cy - 6}" x2="${cx + 13}" y2="${cy - 6}" stroke="${stroke}" stroke-width="1.6"/>
    <line x1="${cx}" y1="${cy + 6}" x2="${cx - 10}" y2="${cy + 22}" stroke="${stroke}" stroke-width="1.6"/>
    <line x1="${cx}" y1="${cy + 6}" x2="${cx + 10}" y2="${cy + 22}" stroke="${stroke}" stroke-width="1.6"/>
    ${multiText(cx, labelY, label, { size, weight: 600, fill: COLORS.text, lineH: 15 })}
  </g>`;
}

export function umlClass(x, y, w, name, attrs = [], methods = [], { headerFill = COLORS.nodeFill, stroke = COLORS.nodeStroke } = {}) {
  const headH = 28;
  const lineH = 16;
  const attrH = attrs.length > 0 ? attrs.length * lineH + 10 : 14;
  const methH = methods.length > 0 ? methods.length * lineH + 10 : 14;
  const totalH = headH + attrH + methH;
  let out = `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${totalH}" rx="4" fill="#FFFFFF" stroke="${stroke}" stroke-width="1.6"/>
    <rect x="${x}" y="${y}" width="${w}" height="${headH}" rx="4" fill="${headerFill}" stroke="${stroke}" stroke-width="1.6"/>
    <line x1="${x}" y1="${y + headH}" x2="${x + w}" y2="${y + headH}" stroke="${stroke}" stroke-width="1.3"/>
    <line x1="${x}" y1="${y + headH + attrH}" x2="${x + w}" y2="${y + headH + attrH}" stroke="${stroke}" stroke-width="1.3"/>
    ${multiText(x + w / 2, y + headH / 2, name, { size: 12.5, weight: 700, fill: COLORS.text })}`;
  attrs.forEach((a, idx) => {
    out += `<text x="${x + 8}" y="${y + headH + 12 + idx * lineH}" font-size="11" fill="${COLORS.text}">${esc(a)}</text>`;
  });
  methods.forEach((m, idx) => {
    out += `<text x="${x + 8}" y="${y + headH + attrH + 12 + idx * lineH}" font-size="11" fill="${COLORS.muted}">${esc(m)}</text>`;
  });
  out += `</g>`;
  return { svg: out, height: totalH };
}

export function stateInit(cx, cy) {
  return `<circle cx="${cx}" cy="${cy}" r="7" fill="${COLORS.line}"/>`;
}

export function stateFinal(cx, cy) {
  return `<g><circle cx="${cx}" cy="${cy}" r="9.5" fill="#FFFFFF" stroke="${COLORS.line}" stroke-width="1.6"/><circle cx="${cx}" cy="${cy}" r="5.5" fill="${COLORS.line}"/></g>`;
}
