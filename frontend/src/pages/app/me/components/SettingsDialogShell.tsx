import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

export type SettingsNavItem = {
  id: string;
  label: string;
  icon: ReactNode;
  group?: string;
};

type Props = {
  title: string;
  navItems: SettingsNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  sidebarHeader?: ReactNode;
  children: ReactNode;
};

/** Neodrop-style two-column settings dialog: overlay + centered card. */
export function SettingsDialogShell({
  title,
  navItems,
  activeId,
  onSelect,
  sidebarHeader,
  children,
}: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  function close() {
    if (window.history.length > 1) navigate(-1);
    else navigate('/app/home', { replace: true });
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- close via navigate
  }, []);

  const groups = navItems.reduce<Array<{ name?: string; items: SettingsNavItem[] }>>((acc, item) => {
    const name = item.group;
    const last = acc[acc.length - 1];
    if (last && last.name === name) last.items.push(item);
    else acc.push({ name, items: [item] });
    return acc;
  }, []);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-6">
      <button
        type="button"
        className="absolute inset-0 bg-black/30 backdrop-blur-[1px]"
        aria-label={t('common.close')}
        onClick={close}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-dialog-title"
        className={cn(
          'relative z-[1] flex w-full max-w-4xl overflow-hidden bg-white shadow-[0_24px_80px_rgba(0,0,0,0.18)]',
          'h-[min(92dvh,44rem)] rounded-t-2xl sm:rounded-2xl',
          'border border-neutral-200',
        )}
      >
        <aside className="flex w-[11.5rem] shrink-0 flex-col border-r border-neutral-100 bg-neutral-50/80 sm:w-56">
          {sidebarHeader ? <div className="border-b border-neutral-100 px-3 py-3.5 sm:px-4">{sidebarHeader}</div> : null}
          <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label={t('profile.title')}>
            {groups.map((group, gi) => (
              <div key={group.name ?? `g-${gi}`} className={cn(gi > 0 && 'mt-4')}>
                {group.name ? (
                  <p className="mb-1.5 px-2.5 text-[11px] font-medium text-neutral-400">
                    {group.name}
                  </p>
                ) : null}
                <ul className="m-0 list-none space-y-0.5 p-0">
                  {group.items.map((item) => {
                    const active = item.id === activeId;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onSelect(item.id)}
                          className={cn(
                            'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] transition',
                            active
                              ? 'bg-white font-medium text-neutral-900 shadow-sm ring-1 ring-neutral-200/80'
                              : 'text-neutral-600 hover:bg-white/70 hover:text-neutral-900',
                          )}
                        >
                          <span
                            className={cn(
                              'grid size-7 shrink-0 place-items-center rounded-lg',
                              active ? 'bg-neutral-100 text-neutral-800' : 'text-neutral-400',
                            )}
                          >
                            {item.icon}
                          </span>
                          <span className="min-w-0 truncate">{item.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-neutral-100 px-4 py-3.5 sm:px-6">
            <h2 id="settings-dialog-title" className="text-[15px] font-semibold text-neutral-900">
              {title}
            </h2>
            <button
              type="button"
              onClick={close}
              className="inline-grid size-8 place-items-center rounded-lg text-neutral-400 transition hover:bg-neutral-50 hover:text-neutral-700"
              aria-label={t('common.close')}
            >
              <X className="size-4" strokeWidth={1.75} aria-hidden />
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">{children}</div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
