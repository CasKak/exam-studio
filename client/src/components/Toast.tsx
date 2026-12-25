import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle, Info, WarningCircle, X } from '@phosphor-icons/react';

type ToastKind = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

interface ToastCtx {
  notify: (message: string, kind?: ToastKind) => void;
}

const ToastContext = createContext<ToastCtx>({ notify: () => {} });

export const useToast = () => useContext(ToastContext);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, kind: ToastKind = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, kind, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex max-w-sm flex-col gap-2">
        {toasts.map((t) => {
          const Icon =
            t.kind === 'success' ? CheckCircle : t.kind === 'error' ? WarningCircle : Info;
          const border =
            t.kind === 'success'
              ? 'var(--success-border)'
              : t.kind === 'error'
                ? 'var(--danger-border)'
                : 'var(--accent-border)';
          const color =
            t.kind === 'success'
              ? 'var(--success)'
              : t.kind === 'error'
                ? 'var(--danger)'
                : 'var(--accent)';
          return (
            <div
              key={t.id}
              className="pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm shadow-lg"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: border,
                color: 'var(--text-primary)',
              }}
            >
              <Icon size={18} weight="fill" style={{ color, flexShrink: 0, marginTop: 2 }} />
              <span className="flex-1 leading-snug">{t.message}</span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="opacity-60 hover:opacity-100"
                aria-label="关闭提示"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};
