import React, { useId, useMemo, useState } from 'react';
import { ArrowsOutSimple, Image as ImageIcon } from '@phosphor-icons/react';
import type { MindMapDiagram } from '@shared/types';
import { InteractiveLightboxModal } from '../ImageLightbox';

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

  if (!diagrams || diagrams.length === 0) return null;

  const lightboxNode = (
    <InteractiveLightboxModal
      open={Boolean(lightboxDiagram)}
      resetKey={lightboxDiagram?.id ?? null}
      title={lightboxDiagram?.title}
      subtitle={lightboxDiagram?.caption}
      ariaLabel={lightboxDiagram ? `${lightboxDiagram.title} 放大预览` : '思维导图配图灯箱'}
      onClose={() => setLightboxDiagram(null)}
    >
      {lightboxDiagram && (
        <div
          className="flex justify-center [&_svg]:max-h-[calc(90vh-120px)] [&_svg]:w-[min(880px,82vw)] [&_svg]:max-w-[calc(94vw-72px)] [&_svg]:h-auto"
          dangerouslySetInnerHTML={{ __html: lightboxSvg }}
        />
      )}
    </InteractiveLightboxModal>
  );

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
