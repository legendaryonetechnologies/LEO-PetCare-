import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}

interface ToastContextValue {
  showToast: (title: string, tone?: ToastTone, description?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (title: string, tone: ToastTone = 'success', description?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
      window.setTimeout(() => dismiss(id), 4200);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="no-print fixed bottom-4 right-4 z-[90] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((toast) => {
          const Icon =
            toast.tone === 'error'
              ? AlertCircle
              : toast.tone === 'info'
                ? Info
                : toast.tone === 'warning'
                  ? AlertCircle
                  : CheckCircle2;
          const borderColor =
            toast.tone === 'error'
              ? 'border-rose-300 dark:border-rose-800'
              : toast.tone === 'warning'
                ? 'border-amber-300 dark:border-amber-800'
                : toast.tone === 'info'
                  ? 'border-lavender-300 dark:border-lavender-800'
                  : 'border-mint-300 dark:border-mint-800';
          const iconColor =
            toast.tone === 'error'
              ? 'text-rose-600 dark:text-rose-400'
              : toast.tone === 'warning'
                ? 'text-amber-600 dark:text-amber-400'
                : toast.tone === 'info'
                  ? 'text-lavender-600 dark:text-lavender-400'
                  : 'text-mint-600 dark:text-mint-400';

          return (
            <div
              key={toast.id}
              className={`pointer-events-auto surface-card rounded-xl border ${borderColor} p-3.5 shadow-lg flex items-start gap-3 transition-all`}
            >
              <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${iconColor}`} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-ink">{toast.title}</p>
                {toast.description && (
                  <p className="text-xs text-ink-secondary mt-0.5 leading-relaxed">{toast.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
                className="text-ink-muted hover:text-ink p-0.5 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
