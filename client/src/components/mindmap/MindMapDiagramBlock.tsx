import React, { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowsOutSimple, Image as ImageIcon, X } from '@phosphor-icons/react';
import type { MindMapDiagram } from '@shared/types';

function scopeSvgIds(svg: string, scope: string): string {
  const safeScope = scope.replace(/[^a-zA-Z0-9_-]/g, '');
  return svg
    .replace(/id="([^"]+)"/g, `id="${safeScope}-$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${safeScope}-$1)`);
}

interface MindMapDiagramBlockProps {
  diagrams: MindMapDiagram[];
  compact?: boolean;
}

export const MindMapDiagramBlock: React.FC<MindMapDiagramBlockProps> = ({
  diagrams,
  compact = false,
}) => {
  const baseId = useId();
  const [lightboxDiagram, setLightboxDiagram] = useState<MindMapDiagram | null>(null);

  const scopedDiagrams = useMemo(
    () =>
      diagrams.map((d, idx) => ({
        diagram: d,
        scopedSvg: scopeSvgIds(d.svg, `${baseId}-i${idx}`),
      })),
    [diagrams, baseId],
  );

  const lightboxSvg = useMemo(
    () => (lightboxDiagram ? scopeSvgIds(lightboxDiagram.svg, `${baseId}-lb`) : ''),
    [lightboxDiagram, baseId],
  );

  useEffect(() => {
    if (!lightboxDiagram) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxDiagram(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxDiagram]);

  if (!diagrams || diagrams.length === 0) return null;

  const lightboxNode =
    lightboxDiagram && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setLightboxDiagram(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 sm:p-6 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border bg-white shadow-2xl"
              style={{ borderColor: '#CBD5E1' }}
            >
              <div
                className="flex items-center justify-between gap-3 border-b px-4 py-3"
                style={{ backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' }}
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold" style={{ color: '#0F172A' }}>
                    {lightboxDiagram.title}
                  </div>
                  {lightboxDiagram.caption && (
                    <div className="mt-0.5 text-xs" style={{ color: '#475569' }}>
                      {lightboxDiagram.caption}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setLightboxDiagram(null)}
                  className="rounded-md border p-1.5 hover:bg-slate-100 cursor-pointer"
                  style={{ borderColor: '#CBD5E1', color: '#334155' }}
                  aria-label="关闭大图预览"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="flex-1 overflow-auto bg-white p-4 sm:p-6 flex items-center justify-center">
                <div
                  className="w-full flex justify-center [&_svg]:w-full [&_svg]:max-w-[880px] [&_svg]:h-auto"
                  dangerouslySetInnerHTML={{ __html: lightboxSvg }}
                />
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <div className={compact ? 'mt-2 space-y-2' : 'space-y-3'}>
        {scopedDiagrams.map(({ diagram, scopedSvg }) => (
          <div
            key={diagram.id}
            draggable={false}
            onDragStart={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.stopPropagation();
              setLightboxDiagram(diagram);
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                setLightboxDiagram(diagram);
              }
            }}
            className="group/diag overflow-hidden rounded-md border bg-white transition-all hover:shadow-md"
            style={{ borderColor: 'var(--border-default)' }}
            title="点击查看大图（也可按住拖拽画布）"
          >
            <div
              className="flex items-center justify-between gap-1.5 border-b px-2 py-1 text-[10.5px] font-semibold"
              style={{
                backgroundColor: '#F1F5F9',
                borderColor: '#E2E8F0',
                color: '#1E293B',
              }}
            >
              <span className="flex items-center gap-1 truncate">
                <ImageIcon size={12} weight="duotone" style={{ color: '#006F6C' }} />
                <span className="truncate">{diagram.title}</span>
              </span>
              <span
                className="inline-flex shrink-0 items-center gap-0.5 text-[10px] opacity-80 group-hover/diag:opacity-100 cursor-zoom-in"
                style={{ color: '#006F6C' }}
              >
                <ArrowsOutSimple size={11} />
                放大
              </span>
            </div>
            <div
              className={
                compact
                  ? 'p-1.5 bg-white [&_svg]:w-full [&_svg]:h-auto [&_svg]:block'
                  : 'p-2 bg-white [&_svg]:w-full [&_svg]:h-auto [&_svg]:block'
              }
              dangerouslySetInnerHTML={{ __html: scopedSvg }}
            />
            {diagram.caption && (
              <div
                className={
                  compact
                    ? 'border-t px-2 py-1 text-[10px] leading-snug'
                    : 'border-t px-2.5 py-1.5 text-[11px] leading-snug'
                }
                style={{
                  backgroundColor: '#F8FAFC',
                  borderColor: '#E2E8F0',
                  color: '#475569',
                }}
              >
                {diagram.caption}
              </div>
            )}
          </div>
        ))}
      </div>

      {lightboxNode}
    </>
  );
};
