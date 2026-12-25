import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MagnifyingGlassPlus, X } from '@phosphor-icons/react';
import { isTopOverlay, popOverlay, pushOverlay } from './overlayStack';

interface ImageGalleryProps {
  images: string[];
  title?: string;
}

export const ReferenceImageGallery: React.FC<ImageGalleryProps> = ({ images, title = '参考图示' }) => {
  const [activeSrc, setActiveSrc] = useState<string | null>(null);
  const overlayIdRef = useRef<symbol>(Symbol('lightbox'));
  const triggerBtnRef = useRef<HTMLButtonElement | null>(null);

  const closeLightbox = useCallback(() => {
    setActiveSrc(null);
    window.requestAnimationFrame(() => {
      triggerBtnRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!activeSrc) return;
    const id = overlayIdRef.current;
    pushOverlay(id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTopOverlay(id)) {
        e.preventDefault();
        e.stopPropagation();
        closeLightbox();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      popOverlay(id);
    };
  }, [activeSrc, closeLightbox]);

  if (!images || images.length === 0) return null;

  return (
    <div className="mt-3 space-y-2">
      <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
        {title}（点击放大查看高清原图）
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {images.map((src, idx) => (
          <button
            key={src + idx}
            type="button"
            onClick={(e) => {
              triggerBtnRef.current = e.currentTarget;
              setActiveSrc(src);
            }}
            className="group relative overflow-hidden rounded-xl border p-2 text-left transition-all hover:shadow-md"
            style={{
              backgroundColor: '#FFFFFF',
              borderColor: 'var(--border-strong)',
            }}
          >
            <img
              src={src}
              alt={`${title} ${idx + 1}`}
              className="max-h-64 w-full object-contain"
              loading="lazy"
            />
            <span
              className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium opacity-85 transition-opacity group-hover:opacity-100"
              style={{
                backgroundColor: 'rgba(15, 23, 42, 0.78)',
                color: '#FFFFFF',
              }}
            >
              <MagnifyingGlassPlus size={14} weight="bold" />
              放大
            </span>
          </button>
        ))}
      </div>

      {activeSrc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="高清参考图灯箱"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={closeLightbox}
        >
          <div
            className="relative max-h-[92vh] max-w-[94vw] overflow-auto rounded-2xl bg-white p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={closeLightbox}
              aria-label="关闭大图预览"
              className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/85 text-white hover:bg-slate-900"
            >
              <X size={18} weight="bold" />
            </button>
            <img
              src={activeSrc}
              alt="参考图放大预览"
              className="max-h-[85vh] max-w-full object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
