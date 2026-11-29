import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Button } from './button';

export type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({
  open,
  title,
  description,
  confirmText,
  cancelText,
  danger,
  loading,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  const resolvedConfirm = confirmText ?? t('common.confirm');
  const resolvedCancel = cancelText ?? t('common.cancel');
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loading, onCancel]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-ark-bg/85 backdrop-blur-sm"
        aria-label={resolvedCancel}
        disabled={loading}
        onClick={onCancel}
      />
      <div
        role="dialog"
        aria-modal
        aria-labelledby="confirm-dialog-title"
        aria-describedby={description ? 'confirm-dialog-desc' : undefined}
        className="relative z-10 w-full max-w-lg rounded-2xl border border-neutral-200/80 bg-white p-6 shadow-[0_24px_64px_rgba(15,23,42,0.18)] sm:p-7"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id="confirm-dialog-title" className="text-lg font-semibold tracking-tight text-neutral-900">
          {title}
        </h2>
        {description ? (
          <p id="confirm-dialog-desc" className="mt-2 text-sm leading-relaxed text-neutral-500">
            {description}
          </p>
        ) : null}
        <div className="mt-6 flex justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            size="md"
            disabled={loading}
            className="border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
            onClick={onCancel}
          >
            {resolvedCancel}
          </Button>
          <Button
            type="button"
            variant="primary"
            size="md"
            disabled={loading}
            className={cn(danger && 'bg-red-600 text-white shadow-none hover:bg-red-500')}
            onClick={onConfirm}
          >
            {resolvedConfirm}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
