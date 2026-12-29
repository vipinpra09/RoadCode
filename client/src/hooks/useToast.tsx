import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import React, { createContext, useCallback, useContext, useState } from 'react';
import { cn } from '../lib/utils';

type ToastVariant = 'default' | 'success' | 'warning' | 'error';

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  toast: (opts: { title: string; description?: string; variant?: ToastVariant }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    ({
      title,
      description,
      variant = 'default',
    }: {
      title: string;
      description?: string;
      variant?: ToastVariant;
    }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev, { id, title, description, variant }]);
      setTimeout(() => dismiss(id), 4500);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      >
        {items.map((item) => (
          <div
            key={item.id}
            role="status"
            className={cn(
              'flex items-start gap-3 rounded-xl border bg-[var(--rc-surface)] p-4 shadow-elevated transition-[transform,opacity] duration-200',
              item.variant === 'error' &&
                'border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)]',
              item.variant === 'warning' &&
                'border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)]',
              item.variant === 'success' &&
                'border-[var(--rc-success-border)] bg-[var(--rc-success-bg)]',
              item.variant === 'default' && 'border-[var(--rc-border)]',
            )}
          >
            {item.variant === 'success' && (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--rc-success-text)]" />
            )}
            {item.variant === 'warning' && (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--rc-warning-text)]" />
            )}
            {item.variant === 'error' && (
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--rc-danger-text)]" />
            )}
            {item.variant === 'default' && (
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-[var(--rc-primary)]" />
            )}
            <div className="flex-1 text-sm">
              <p className="font-semibold text-[var(--rc-text)]">{item.title}</p>
              {item.description && (
                <p className="mt-0.5 text-[var(--rc-text-secondary)]">{item.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
