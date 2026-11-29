import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { useToastStore, type ToastType } from '@/stores/useToastStore';
import { cn } from '@/lib/cn';

const TYPE_STYLES: Record<ToastType, string> = {
  success: 'border-ark-green-text/30 bg-ark-surface text-ark-text',
  error: 'border-ark-danger/30 bg-ark-surface text-ark-text',
  info: 'border-ark-accent/30 bg-ark-surface text-ark-text',
  warning: 'border-ark-warn/30 bg-ark-surface text-ark-text',
};

const TYPE_ICONS: Record<ToastType, typeof CheckCircle2> = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
  warning: AlertTriangle,
};

const TYPE_ICON_CLASS: Record<ToastType, string> = {
  success: 'text-ark-green-text',
  error: 'text-ark-danger',
  info: 'text-ark-accent',
  warning: 'text-ark-warn',
};

export function ToastHost() {
  const { visible, message, type, duration, hide } = useToastStore();

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(hide, duration);
    return () => window.clearTimeout(timer);
  }, [visible, message, duration, hide]);

  if (!visible || typeof document === 'undefined') return null;

  const Icon = TYPE_ICONS[type];

  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[120] flex justify-center px-4 md:top-6">
      <div
        role={type === 'error' ? 'alert' : 'status'}
        aria-live="polite"
        className={cn(
          'pointer-events-auto flex max-w-md items-start gap-2.5 rounded-md border px-4 py-3 text-sm leading-snug',
          TYPE_STYLES[type],
        )}
      >
        <Icon className={cn('mt-0.5 size-4 shrink-0', TYPE_ICON_CLASS[type])} aria-hidden />
        <p className="min-w-0 [overflow-wrap:anywhere]">{message}</p>
      </div>
    </div>,
    document.body,
  );
}
