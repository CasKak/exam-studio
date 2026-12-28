import React, { useCallback, useRef, useState } from 'react';
import { Lightbulb, MagnifyingGlassPlus } from '@phosphor-icons/react';
import { DiagramLightboxModal } from './ImageLightbox';

interface MarkdownContentProps {
  text: string;
  className?: string;
}

const SAFE_MD_IMG_RE = /^!\[([^\]]*)\]\((\/assets\/diagrams\/[A-Za-z0-9._-]+\.(?:png|jpg|jpeg|webp|svg))\)$/;
const INLINE_DIAGRAM_GLOBAL_RE = /!\[[^\]]*\]\((\/assets\/diagrams\/[A-Za-z0-9._-]+\.(?:png|jpg|jpeg|webp|svg))\)/gi;

/**
 * Extract all safe local diagram image URLs embedded via Markdown image syntax.
 */
export function extractInlineDiagramUrls(text: string | string[] | null | undefined): string[] {
  if (!text) return [];
  const raw = Array.isArray(text) ? text.join('\n') : String(text);
  const urls: string[] = [];
  let m: RegExpExecArray | null;
  const re = new RegExp(INLINE_DIAGRAM_GLOBAL_RE.source, 'gi');
  while ((m = re.exec(raw)) !== null) {
    if (!urls.includes(m[1])) urls.push(m[1]);
  }
  return urls;
}

/**
 * Filter out explanationImages that are already rendered inline in stem/answer/explanation
 * so no diagram is ever shown twice on the same question card.
 */
export function filterExtraExplanationImages(
  explanationImages: string[] | undefined,
  ...inlineTexts: Array<string | string[] | null | undefined>
): string[] {
  if (!explanationImages || explanationImages.length === 0) return [];
  const inlineSet = new Set<string>();
  for (const t of inlineTexts) {
    for (const u of extractInlineDiagramUrls(t)) {
      inlineSet.add(u);
    }
  }
  return explanationImages.filter((src) => !inlineSet.has(src));
}

/**
 * Expand inline circled-numeral enumerations (e.g. `1. 图形工具：① ...；② ...；③ ...`)
 * into clean vertical, indented sub-lines for effortless reading.
 */
function expandInlineCircledLines(rawLines: string[]): string[] {
  const result: string[] = [];
  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      result.push(rawLine);
      continue;
    }
    // Keep images, markdown tables, and mnemonic lines intact
    if (
      SAFE_MD_IMG_RE.test(trimmed) ||
      trimmed.startsWith('|') ||
      trimmed.startsWith('【记忆口诀】') ||
      trimmed.startsWith('【记忆钩子】') ||
      trimmed.startsWith('记忆口诀：') ||
      trimmed.startsWith('记忆钩子：')
    ) {
      result.push(rawLine);
      continue;
    }

    // Only expand when a single line contains at least two distinct circled enumerations (① and ②)
    // and they introduce actual items (not brief prose refs like "①和②" / "①、②")
    const hasFirst = /①(?![、，,和与至～\-）)])/.test(trimmed);
    const hasSecond = /②(?![、，,和与至～\-）)])/.test(trimmed);
    if (hasFirst && hasSecond) {
      // Split right before each circled numeral preceded by punctuation or whitespace (or heading colon)
      const splitTokens = trimmed.split(/(?<=[：:；;。！？\s])(?=[①②③④⑤⑥⑦⑧⑨⑩](?![、，,和与至～\-）)]))/g);
      if (splitTokens.length >= 2) {
        const leadingSpaces = rawLine.match(/^(\s*)/)?.[1] ?? '';
        const firstPart = splitTokens[0].trim();
        const isParentHead = Boolean(firstPart && !/^[①②③④⑤⑥⑦⑧⑨⑩]/.test(firstPart));
        if (firstPart) {
          result.push(leadingSpaces + firstPart);
        }
        const subIndent = isParentHead ? '   ' : leadingSpaces;
        for (let k = 1; k < splitTokens.length; k++) {
          const item = splitTokens[k].trim();
          if (item) result.push(subIndent + item);
        }
        continue;
      }
    }

    result.push(rawLine);
  }
  return result;
}

interface ParsedLineLayout {
  kind: 'plain' | 'mnemonic' | 'cn_heading' | 'numbered' | 'circled' | 'sub_numbered' | 'bullet';
  marker?: string;
  body: string;
  indentLevel: number;
}

function classifyLine(rawLine: string): ParsedLineLayout {
  const leadingSpaces = rawLine.match(/^(\s*)/)?.[1]?.replace(/\t/g, '  ').length ?? 0;
  const trimmed = rawLine.trim();

  // Mnemonic / memory hook callout
  const mnMatch = trimmed.match(/^(?:【(记忆口诀|记忆钩子)】|(记忆口诀|记忆钩子)[:：])\s*(.+)$/);
  if (mnMatch) {
    const label = mnMatch[1] || mnMatch[2] || '记忆口诀';
    return { kind: 'mnemonic', marker: label, body: mnMatch[3].trim(), indentLevel: 0 };
  }

  // Circled numeral items ①..⑩ (always vertically indented cleanly)
  const circledMatch = trimmed.match(/^([①②③④⑤⑥⑦⑧⑨⑩])\s*(.+)$/);
  if (circledMatch) {
    return {
      kind: 'circled',
      marker: circledMatch[1],
      body: circledMatch[2].trim(),
      indentLevel: leadingSpaces >= 2 ? 2 : 1,
    };
  }

  // Parenthesized sub-items （1） / (1) / ⑴ / (a) / a.
  const subNumMatch = trimmed.match(/^((?:[（(]\s*(?:\d{1,2}|[a-z])\s*[）)])|[⑴⑵⑶⑷⑸⑹⑺⑻⑼⑽]|(?:[a-g][\.．、]))\s*(.+)$/);
  if (subNumMatch) {
    return {
      kind: 'sub_numbered',
      marker: subNumMatch[1],
      body: subNumMatch[2].trim(),
      indentLevel: leadingSpaces >= 2 ? 2 : 1,
    };
  }

  // Bullet items (- / • / ·)
  const bulletMatch = trimmed.match(/^([-•·])\s+(.+)$/);
  if (bulletMatch) {
    return {
      kind: 'bullet',
      marker: '•',
      body: bulletMatch[2].trim(),
      indentLevel: leadingSpaces >= 2 ? 2 : 1,
    };
  }

  // Major Chinese headings (一、二、...)
  const cnHeadingMatch = trimmed.match(/^([一二三四五六七八九十]+、)\s*(.+)$/);
  if (cnHeadingMatch) {
    return {
      kind: 'cn_heading',
      marker: cnHeadingMatch[1],
      body: cnHeadingMatch[2].trim(),
      indentLevel: 0,
    };
  }

  // Top-level numbered items (1. / 1、 / 1）)
  const numMatch = trimmed.match(/^(\d{1,2}[\.．、\)）])\s*(.+)$/);
  if (numMatch) {
    return {
      kind: 'numbered',
      marker: numMatch[1].replace(/[．]/, '.'),
      body: numMatch[2].trim(),
      indentLevel: leadingSpaces >= 2 ? 1 : 0,
    };
  }

  return {
    kind: 'plain',
    body: trimmed,
    indentLevel: leadingSpaces >= 3 ? 1 : 0,
  };
}

/**
 * Lightweight, zero-dependency Markdown renderer tailored for exam stems,
 * diagrams (with click-to-zoom lightbox), pseudocode blocks, tables,
 * structured indented numbered/circled lists, and memory mnemonic callouts.
 */
export const MarkdownContent: React.FC<MarkdownContentProps> = ({ text, className = '' }) => {
  const [lightbox, setLightbox] = useState<{ src: string; caption?: string } | null>(null);
  const triggerBtnRef = useRef<HTMLButtonElement | null>(null);

  const closeLightbox = useCallback(() => {
    setLightbox(null);
    window.requestAnimationFrame(() => {
      triggerBtnRef.current?.focus();
    });
  }, []);

  if (!text) return null;

  // Split by fenced code blocks first
  const parts = text.split(/(```[\s\S]*?```)/g);

  return (
    <>
      <div className={`space-y-2 leading-relaxed ${className}`}>
        {parts.map((part, idx) => {
          if (part.startsWith('```') && part.endsWith('```')) {
            const inner = part.slice(3, -3).replace(/^[a-zA-Z0-9_-]*\r?\n/, '');
            return (
              <pre
                key={idx}
                className="overflow-x-auto rounded-lg border px-4 py-3 text-[13px] leading-6 font-mono font-normal"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <code>{inner}</code>
              </pre>
            );
          }

          const lines = expandInlineCircledLines(part.split(/\r?\n/));
          const nodes: React.ReactNode[] = [];
          let i = 0;

          while (i < lines.length) {
            const rawLine = lines[i];
            const trimmed = rawLine.trim();

            if (!trimmed) {
              i++;
              continue;
            }

            // 1. Standalone Markdown diagram image(s): ![caption](/assets/diagrams/...)
            const imgMatch = trimmed.match(SAFE_MD_IMG_RE);
            if (imgMatch) {
              const imgGroup: Array<{ alt: string; src: string }> = [];
              while (i < lines.length) {
                const curTrim = lines[i].trim();
                if (!curTrim) {
                  // Peek ahead to group adjacent diagram lines separated by at most one blank line
                  if (i + 1 < lines.length && SAFE_MD_IMG_RE.test(lines[i + 1].trim())) {
                    i++;
                    continue;
                  }
                  break;
                }
                const m = curTrim.match(SAFE_MD_IMG_RE);
                if (!m) break;
                imgGroup.push({ alt: m[1].trim(), src: m[2].trim() });
                i++;
              }

              nodes.push(
                <div
                  key={`img-grp-${idx}-${i}`}
                  className={`my-2.5 grid gap-3 ${imgGroup.length >= 2 ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}
                >
                  {imgGroup.map((img, gi) => (
                    <figure key={`${img.src}-${gi}`} className="m-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          triggerBtnRef.current = e.currentTarget;
                          setLightbox({ src: img.src, caption: img.alt || '参考图示' });
                        }}
                        className="group relative block w-full overflow-hidden rounded-xl border p-2.5 text-left transition-all hover:shadow-md"
                        style={{
                          backgroundColor: '#FFFFFF',
                          borderColor: 'var(--border-strong)',
                        }}
                      >
                        <img
                          src={img.src}
                          alt={img.alt || '参考图示'}
                          className="mx-auto max-h-[360px] w-full object-contain"
                          loading="lazy"
                        />
                        <span
                          className="no-print absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium opacity-80 transition-opacity group-hover:opacity-100"
                          style={{
                            backgroundColor: 'rgba(15, 23, 42, 0.78)',
                            color: '#FFFFFF',
                          }}
                        >
                          <MagnifyingGlassPlus size={13} weight="bold" />
                          放大
                        </span>
                      </button>
                      {img.alt && (
                        <figcaption
                          className="mt-1 text-center text-xs font-medium"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {img.alt}
                        </figcaption>
                      )}
                    </figure>
                  ))}
                </div>,
              );
              continue;
            }

            // 2. Markdown Table
            if (
              trimmed.startsWith('|') &&
              i + 1 < lines.length &&
              /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())
            ) {
              const tableLines: string[] = [];
              while (i < lines.length && lines[i].trim().startsWith('|')) {
                tableLines.push(lines[i].trim());
                i++;
              }
              const parseRow = (row: string) =>
                row
                  .replace(/^\|/, '')
                  .replace(/\|$/, '')
                  .split('|')
                  .map((c) => c.trim());
              const headers = parseRow(tableLines[0]);
              const bodyRows = tableLines.slice(2).map(parseRow);
              nodes.push(
                <div key={`tbl-${idx}-${i}`} className="overflow-x-auto my-2">
                  <table
                    className="w-full border-collapse text-sm font-normal"
                    style={{ borderColor: 'var(--border-default)' }}
                  >
                    <thead>
                      <tr style={{ backgroundColor: 'var(--bg-subtle)' }}>
                        {headers.map((h, hi) => (
                          <th
                            key={hi}
                            className="border px-3 py-1.5 text-left font-semibold"
                            style={{ borderColor: 'var(--border-default)' }}
                          >
                            {renderInline(h)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {bodyRows.map((row, ri) => (
                        <tr key={ri}>
                          {row.map((cell, ci) => (
                            <td
                              key={ci}
                              className="border px-3 py-1.5 tabular-nums"
                              style={{ borderColor: 'var(--border-default)' }}
                            >
                              {renderInline(cell)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>,
              );
              continue;
            }

            // 3. Structured typography lines
            const layout = classifyLine(rawLine);

            if (layout.kind === 'mnemonic') {
              nodes.push(
                <div
                  key={`mn-${idx}-${i}`}
                  className="mt-2.5 flex items-start gap-2 rounded-lg border px-3 py-2 text-[13.5px] leading-relaxed"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent-border)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Lightbulb
                    size={16}
                    weight="fill"
                    className="mt-0.5 shrink-0"
                    style={{ color: 'var(--accent)' }}
                  />
                  <div className="min-w-0 flex-1 break-words">
                    <span className="mr-1.5 font-bold" style={{ color: 'var(--accent)' }}>
                      {layout.marker || '记忆口诀'}：
                    </span>
                    <span className="font-medium">{renderInline(layout.body)}</span>
                  </div>
                </div>,
              );
            } else if (layout.kind === 'cn_heading') {
              nodes.push(
                <div
                  key={`h-${idx}-${i}`}
                  className="pt-1.5 font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <span>{layout.marker}</span>
                  <span>{renderInline(layout.body)}</span>
                </div>,
              );
            } else if (layout.kind === 'numbered') {
              nodes.push(
                <div
                  key={`num-${idx}-${i}`}
                  className={`flex items-baseline gap-2 ${layout.indentLevel > 0 ? 'pl-5' : ''}`}
                >
                  <span
                    className="shrink-0 font-semibold tabular-nums"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {layout.marker}
                  </span>
                  <div className="min-w-0 flex-1 break-words">{renderInline(layout.body)}</div>
                </div>,
              );
            } else if (layout.kind === 'circled') {
              nodes.push(
                <div
                  key={`cir-${idx}-${i}`}
                  className={`flex items-baseline gap-2 ${layout.indentLevel >= 2 ? 'pl-6' : 'pl-5'}`}
                >
                  <span
                    className="shrink-0 font-semibold"
                    style={{ color: 'var(--accent)' }}
                  >
                    {layout.marker}
                  </span>
                  <div className="min-w-0 flex-1 break-words">{renderInline(layout.body)}</div>
                </div>,
              );
            } else if (layout.kind === 'sub_numbered') {
              nodes.push(
                <div
                  key={`sub-${idx}-${i}`}
                  className={`flex items-baseline gap-2 ${layout.indentLevel >= 2 ? 'pl-6' : 'pl-4'}`}
                >
                  <span
                    className="shrink-0 font-medium tabular-nums"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {layout.marker}
                  </span>
                  <div className="min-w-0 flex-1 break-words">{renderInline(layout.body)}</div>
                </div>,
              );
            } else if (layout.kind === 'bullet') {
              nodes.push(
                <div
                  key={`bul-${idx}-${i}`}
                  className={`flex items-baseline gap-2 ${layout.indentLevel >= 2 ? 'pl-6' : 'pl-4'}`}
                >
                  <span
                    className="shrink-0 font-bold"
                    style={{ color: 'var(--accent)' }}
                  >
                    {layout.marker}
                  </span>
                  <div className="min-w-0 flex-1 break-words">{renderInline(layout.body)}</div>
                </div>,
              );
            } else {
              nodes.push(
                <p
                  key={`p-${idx}-${i}`}
                  className={`m-0 whitespace-pre-wrap break-words ${layout.indentLevel > 0 ? 'pl-5' : ''}`}
                >
                  {renderInline(layout.body)}
                </p>,
              );
            }
            i++;
          }

          return <React.Fragment key={idx}>{nodes}</React.Fragment>;
        })}
      </div>

      <DiagramLightboxModal
        src={lightbox?.src ?? null}
        caption={lightbox?.caption}
        onClose={closeLightbox}
      />
    </>
  );
};

function renderInline(line: string): React.ReactNode {
  // Handle inline `code` and **bold**
  const tokens = line.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code
          key={i}
          className="rounded px-1.5 py-0.5 text-[0.9em] font-mono font-normal"
          style={{ backgroundColor: 'var(--bg-subtle)' }}
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}
