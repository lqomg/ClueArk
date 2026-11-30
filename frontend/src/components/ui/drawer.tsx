import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { IconButton } from './icon-button';

export type DrawerProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** Bottom fixed actions (cancel/submit) */
  footer?: ReactNode;
  /** Header right (left of close), e.g. share */
  headerRight?: ReactNode;
  /** Panel max width, default max-w-xl */
  panelClassName?: string;
};

/**
 * Right drawer: overlay click, Esc, top-right close.
 * Lock body scroll when open.
 */
export function Drawer({ open, onClose, title, description, children, footer, headerRight, panelClassName }: DrawerProps) {
  const { t } = useTranslation();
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
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-ark-bg/55"
        aria-label={t('a11y.closeDrawer')}
        onClick={onClose}
      />
      <aside
        className={cn(
          'relative z-10 flex h-full w-full max-w-full flex-col border-l border-ark-border/40 bg-ark-surface sm:max-w-xl',
          panelClassName,
        )}
        role="dialog"
        aria-modal
        aria-labelledby="drawer-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-ark-border/30 px-4 py-3 sm:px-5 sm:py-4">
          <div className="min-w-0 pr-2">
            <h2 id="drawer-title" className="font-serif text-lg font-semibold tracking-wide text-ark-text">
              {title}
            </h2>
            {description ? <p className="mt-1 text-xs leading-relaxed text-ark-muted">{description}</p> : null}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {headerRight}
            <IconButton type="button" aria-label={t('common.close')} onClick={onClose} className="shrink-0 text-ark-muted">
              <X size={20} strokeWidth={2} aria-hidden />
            </IconButton>
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 py-4 sm:px-5">{children}</div>
        {footer ? (
          <footer className="shrink-0 border-t border-ark-border/30 bg-ark-sidebar px-4 py-3 sm:px-5 sm:py-4">
            {footer}
          </footer>
        ) : null}
      </aside>
    </div>,
    document.body,
  );
}
