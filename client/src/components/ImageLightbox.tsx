import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowCounterClockwise,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  X,
} from '@phosphor-icons/react';
import { isTopOverlay, popOverlay, pushOverlay } from './overlayStack';

const MIN_SCALE = 0.4;
const MAX_SCALE = 5;
const STEP_ZOOM_FACTOR = 1.25;

interface TransformState {
  scale: number;
  tx: number;
  ty: number;
}

const INITIAL_TRANSFORM: TransformState = { scale: 1, tx: 0, ty: 0 };

function clampScale(value: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));
}

export interface InteractiveLightboxModalProps {
  open: boolean;
  resetKey?: string | null;
  title?: string;
  subtitle?: string;
  ariaLabel?: string;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Full-viewport interactive diagram lightbox supporting:
 * - Cursor-centered mouse-wheel / trackpad zoom (40% – 500%)
 * - Click-and-drag panning with pointer capture
 * - Double-click to zoom in (200%) at cursor or reset to fit
 * - Toolbar controls & keyboard shortcuts (+, -, 0, Esc)
 */
export const InteractiveLightboxModal: React.FC<InteractiveLightboxModalProps> = ({
  open,
  resetKey,
  title,
  subtitle,
  ariaLabel = '高清参考图灯箱',
  onClose,
  children,
}) => {
  const overlayIdRef = useRef<symbol>(Symbol('lightbox'));
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState<TransformState>(INITIAL_TRANSFORM);
  const transformRef = useRef<TransformState>(INITIAL_TRANSFORM);
  const [isDragging, setIsDragging] = useState(false);
  const [isSmoothTransition, setIsSmoothTransition] = useState(false);

  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startTx: number;
    startTy: number;
  } | null>(null);

  const commitTransform = useCallback(
    (updater: TransformState | ((prev: TransformState) => TransformState), smooth = false) => {
      setIsSmoothTransition(smooth);
      setTransform((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        transformRef.current = next;
        return next;
      });
    },
    [],
  );

  // Reset pan/zoom whenever modal opens or content identity changes
  useEffect(() => {
    if (!open) return;
    commitTransform(INITIAL_TRANSFORM, false);
    setIsDragging(false);
    dragRef.current = null;
  }, [open, resetKey, title, commitTransform]);

  const zoomAtPoint = useCallback(
    (nextScaleRaw: number, clientX?: number, clientY?: number, smooth = false) => {
      const stage = stageRef.current;
      commitTransform((prev) => {
        const nextScale = clampScale(nextScaleRaw);
        if (Math.abs(nextScale - prev.scale) < 1e-4) return prev;
        if (!stage || clientX === undefined || clientY === undefined) {
          const ratio = nextScale / prev.scale;
          return {
            scale: nextScale,
            tx: prev.tx * ratio,
            ty: prev.ty * ratio,
          };
        }
        const rect = stage.getBoundingClientRect();
        const mx = clientX - (rect.left + rect.width / 2);
        const my = clientY - (rect.top + rect.height / 2);
        const ratio = nextScale / prev.scale;
        return {
          scale: nextScale,
          tx: mx - (mx - prev.tx) * ratio,
          ty: my - (my - prev.ty) * ratio,
        };
      }, smooth);
    },
    [commitTransform],
  );

  const zoomByStep = useCallback(
    (direction: 1 | -1) => {
      const factor = direction > 0 ? STEP_ZOOM_FACTOR : 1 / STEP_ZOOM_FACTOR;
      zoomAtPoint(transformRef.current.scale * factor, undefined, undefined, true);
    },
    [zoomAtPoint],
  );

  const resetView = useCallback(() => {
    commitTransform(INITIAL_TRANSFORM, true);
  }, [commitTransform]);

  // Overlay stack + keyboard shortcuts + body scroll lock
  useEffect(() => {
    if (!open) return;
    const id = overlayIdRef.current;
    pushOverlay(id);
    const prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (!isTopOverlay(id)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomByStep(1);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        zoomByStep(-1);
      } else if (e.key === '0') {
        e.preventDefault();
        resetView();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevBodyOverflow;
      popOverlay(id);
    };
  }, [open, onClose, zoomByStep, resetView]);

  // Native non-passive wheel listener so zooming over the stage never scrolls the page
  useEffect(() => {
    if (!open) return;
    const stage = stageRef.current;
    if (!stage) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const clampedDelta = Math.max(-180, Math.min(180, e.deltaY));
      const factor = Math.exp(-clampedDelta * 0.002);
      const targetScale = transformRef.current.scale * factor;
      zoomAtPoint(targetScale, e.clientX, e.clientY, false);
    };

    stage.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      stage.removeEventListener('wheel', handleWheel);
    };
  }, [open, zoomAtPoint]);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsSmoothTransition(false);
    setIsDragging(true);
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startTx: transformRef.current.tx,
      startTy: transformRef.current.ty,
    };
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      commitTransform(
        (prev) => ({
          ...prev,
          tx: drag.startTx + dx,
          ty: drag.startTy + dy,
        }),
        false,
      );
    },
    [commitTransform],
  );

  const endDrag = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (transformRef.current.scale <= 1.05) {
        zoomAtPoint(2, e.clientX, e.clientY, true);
      } else {
        resetView();
      }
    },
    [zoomAtPoint, resetView],
  );

  if (!open || typeof document === 'undefined') return null;

  const zoomPercent = Math.round(transform.scale * 100);
  const isDefaultView =
    Math.abs(transform.scale - 1) < 0.01 &&
    Math.abs(transform.tx) < 1 &&
    Math.abs(transform.ty) < 1;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-3 sm:p-5 backdrop-blur-xs"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="flex h-[90vh] w-[94vw] max-w-[1440px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top toolbar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/95 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-slate-800">
              {title || '高清大图预览'}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-slate-500">
              {subtitle ? `${subtitle} · ` : ''}
              滚轮缩放 · 按住拖拽移动 · 双击放大/还原
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs">
              <button
                type="button"
                onClick={() => zoomByStep(-1)}
                disabled={transform.scale <= MIN_SCALE + 1e-3}
                aria-label="缩小图片"
                title="缩小 (-)"
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <MagnifyingGlassMinus size={15} weight="bold" />
              </button>
              <button
                type="button"
                onClick={resetView}
                title="点击重置视图 (0)"
                aria-label="当前缩放比例，点击重置"
                className="min-w-[52px] cursor-pointer rounded-md px-1.5 py-1 text-center font-mono text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
              >
                {zoomPercent}%
              </button>
              <button
                type="button"
                onClick={() => zoomByStep(1)}
                disabled={transform.scale >= MAX_SCALE - 1e-3}
                aria-label="放大图片"
                title="放大 (+)"
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <MagnifyingGlassPlus size={15} weight="bold" />
              </button>
            </div>

            <button
              type="button"
              onClick={resetView}
              disabled={isDefaultView}
              title="还原适应窗口 (0)"
              aria-label="重置缩放与位置"
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ArrowCounterClockwise size={14} weight="bold" />
              <span className="hidden sm:inline">适应窗口</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭大图预览"
              title="关闭 (Esc)"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-slate-900 text-white transition-colors hover:bg-slate-700"
            >
              <X size={16} weight="bold" />
            </button>
          </div>
        </div>

        {/* Interactive pan & zoom stage */}
        <div
          ref={stageRef}
          data-testid="lightbox-stage"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onDoubleClick={handleDoubleClick}
          className={`relative flex-1 overflow-hidden select-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          style={{
            touchAction: 'none',
            backgroundColor: '#F8FAFC',
            backgroundImage:
              'radial-gradient(circle, rgba(148, 163, 184, 0.25) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        >
          <div className="flex h-full w-full items-center justify-center p-4 sm:p-6">
            <div
              data-testid="lightbox-transform-layer"
              className={`flex max-h-full max-w-full items-center justify-center rounded-xl bg-white p-2 shadow-sm ring-1 ring-slate-200/80 ${
                isSmoothTransition ? 'transition-transform duration-150 ease-out' : ''
              }`}
              style={{
                transform: `translate3d(${transform.tx}px, ${transform.ty}px, 0) scale(${transform.scale})`,
                transformOrigin: 'center center',
              }}
            >
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};

interface ImageGalleryProps {
  images: string[];
  title?: string;
}

export const DiagramLightboxModal: React.FC<{
  src: string | null;
  caption?: string;
  onClose: () => void;
}> = ({ src, caption, onClose }) => {
  return (
    <InteractiveLightboxModal
      open={Boolean(src)}
      resetKey={src}
      title={caption || '参考图高清预览'}
      ariaLabel="高清参考图灯箱"
      onClose={onClose}
    >
      {src && (
        <img
          src={src}
          alt={caption || '参考图放大预览'}
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          className="block max-h-[calc(90vh-110px)] max-w-[calc(94vw-72px)] object-contain select-none"
        />
      )}
    </InteractiveLightboxModal>
  );
};

export const ReferenceImageGallery: React.FC<ImageGalleryProps> = ({ images, title = '参考图示' }) => {
  const [activeSrc, setActiveSrc] = useState<string | null>(null);
  const triggerBtnRef = useRef<HTMLButtonElement | null>(null);

  const closeLightbox = useCallback(() => {
    setActiveSrc(null);
    window.requestAnimationFrame(() => {
      triggerBtnRef.current?.focus();
    });
  }, []);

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

      <DiagramLightboxModal src={activeSrc} caption={title} onClose={closeLightbox} />
    </div>
  );
};
