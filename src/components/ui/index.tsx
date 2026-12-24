import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export function BrandLogo({
  size = 'md',
  showText = true,
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = React.useState(false);
  const dim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';

  return (
    <div className={`flex items-center gap-2.5 min-w-0 ${className}`}>
      {!imgFailed ? (
        <img
          src="https://www.legendaryone.in/logo.png"
          alt="Legendary One Logo"
          onError={() => setImgFailed(true)}
          className={`${dim} rounded-xl object-contain bg-white border border-lavender-200 dark:border-lavender-800/60 p-0.5 shrink-0`}
        />
      ) : (
        <div
          className={`${dim} rounded-xl bg-lavender-600 text-white font-display font-bold flex items-center justify-center shrink-0 text-xs shadow-sm`}
          aria-label="LEO PetCare logo"
        >
          LP
        </div>
      )}
      {showText && (
        <div className="min-w-0 leading-tight">
          <div className="font-display font-bold text-sm sm:text-[15px] text-ink truncate">
            LEO PetCare
          </div>
          <div className="text-[10.5px] font-medium text-ink-muted truncate">
            Powered by Legendary One
          </div>
        </div>
      )}
    </div>
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'mint' | 'ghost' | 'danger' | 'outline';
  size?: 'xs' | 'sm' | 'md';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-1.5 font-medium rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap';
  const sizes = {
    xs: 'px-2.5 py-1 text-xs',
    sm: 'px-3 py-1.5 text-xs sm:text-sm',
    md: 'px-4 py-2 text-sm',
  };
  const variants = {
    primary: 'bg-lavender-600 hover:bg-lavender-700 text-white shadow-xs',
    mint: 'bg-mint-600 hover:bg-mint-700 text-white shadow-xs',
    secondary:
      'bg-lavender-100 hover:bg-lavender-200 text-lavender-800 dark:bg-lavender-900/40 dark:hover:bg-lavender-900/60 dark:text-lavender-200',
    outline:
      'border border-line surface-card hover:bg-lavender-50 dark:hover:bg-lavender-900/20 text-ink',
    ghost: 'hover:bg-lavender-100/70 dark:hover:bg-lavender-900/30 text-ink-secondary hover:text-ink',
    danger: 'bg-rose-600 hover:bg-rose-700 text-white',
  };
  return (
    <button
      type={type}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...rest}
    />
  );
}

export function Badge({
  children,
  tone = 'lavender',
  className = '',
}: {
  children: React.ReactNode;
  tone?: 'lavender' | 'mint' | 'amber' | 'rose' | 'slate' | 'sky';
  className?: string;
}) {
  const tones = {
    lavender: 'bg-lavender-100 text-lavender-800 dark:bg-lavender-900/40 dark:text-lavender-200',
    mint: 'bg-mint-100 text-mint-800 dark:bg-mint-900/40 dark:text-mint-200',
    amber: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
    rose: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200',
    slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    sky: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize whitespace-nowrap ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusChip({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const label = normalized.replace(/_/g, ' ');
  let tone: React.ComponentProps<typeof Badge>['tone'] = 'slate';

  if (['paid', 'collected', 'completed', 'active', 'ready'].includes(normalized)) tone = 'mint';
  else if (['in_progress', 'checked_in', 'scheduled', 'gold', 'platinum'].includes(normalized)) tone = 'lavender';
  else if (['partial', 'draft', 'silver', 'pending'].includes(normalized)) tone = 'amber';
  else if (['voided', 'cancelled', 'no_show', 'refunded', 'overdue', 'expired'].includes(normalized)) tone = 'rose';
  else if (['posted'].includes(normalized)) tone = 'sky';

  return <Badge tone={tone}>{label}</Badge>;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`surface-card w-full ${maxWidth} rounded-2xl shadow-2xl border border-line max-h-[90vh] flex flex-col overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-line shrink-0">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
            {subtitle && <p className="text-xs text-ink-muted mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-lavender-100/60 dark:hover:bg-lavender-900/30"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-5 py-4 overflow-y-auto flex-1">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-line bg-[var(--bg-subtle)] flex items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="surface-card w-full max-w-xl h-full shadow-2xl border-l border-line flex flex-col">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-line shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-ink truncate">{title}</h2>
            {subtitle && <p className="text-xs text-ink-muted mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-lavender-100/60 dark:hover:bg-lavender-900/30"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-line bg-[var(--bg-subtle)] flex items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      maxWidth="max-w-md"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} size="sm" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-ink-secondary leading-relaxed">{message}</p>
    </Modal>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-4">
      <div className="w-12 h-12 rounded-2xl bg-lavender-100 dark:bg-lavender-900/35 text-lavender-600 dark:text-lavender-300 flex items-center justify-center mb-3">
        <Icon className="w-6 h-6" />
      </div>
      <h3 className="font-display font-semibold text-base text-ink">{title}</h3>
      <p className="text-sm text-ink-muted max-w-sm mt-1">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function FormField({
  label,
  required,
  error,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-ink-secondary flex items-center gap-1">
        {label}
        {required && <span className="text-rose-500">*</span>}
      </span>
      {children}
      {hint && !error && <span className="block text-[11px] text-ink-muted">{hint}</span>}
      {error && <span className="block text-[11px] font-medium text-rose-600 dark:text-rose-400">{error}</span>}
    </label>
  );
}

export const inputCls =
  'w-full rounded-xl border border-line bg-[var(--bg-surface)] px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-lavender-500 focus:ring-2 focus:ring-lavender-500/20 outline-none transition';

export const selectCls =
  'w-full rounded-xl border border-line bg-[var(--bg-surface)] px-3 py-2 text-sm text-ink focus:border-lavender-500 focus:ring-2 focus:ring-lavender-500/20 outline-none transition cursor-pointer';
