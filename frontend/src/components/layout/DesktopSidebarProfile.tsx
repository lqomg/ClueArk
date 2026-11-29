import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bell, LogOut, Settings2 } from 'lucide-react';
import { useConfirm } from '@/components/ui';
import { UserAvatar } from '@/components/user/UserAvatar';
import { useNotificationUnread } from '@/hooks/useNotificationUnread';
import { useAuthStore } from '@/stores/authStore';
import { useGuestAuthDialogStore } from '@/stores/guestAuthDialogStore';
import { useNotificationPopoverStore } from '@/stores/notificationPopoverStore';
import { cn } from '@/lib/cn';

type Props = {
  collapsed: boolean;
};

export function DesktopSidebarProfile({ collapsed }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { confirm } = useConfirm();
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const clear = useAuthStore((s) => s.clear);
  const requireGuestAuth = useGuestAuthDialogStore((s) => s.requireGuestAuth);
  const { count: unreadCount } = useNotificationUnread();
  const inboxOpen = useNotificationPopoverStore((s) => s.open);
  const toggleInbox = useNotificationPopoverStore((s) => s.toggle);
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const username = (user?.username ?? '').trim() || t('nav.profile');
  const email = (user?.email ?? '').trim();

  useEffect(() => {
    if (!menuOpen) return;
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  async function logout() {
    setMenuOpen(false);
    const ok = await confirm({
      title: t('nav.logoutConfirmTitle'),
      description: t('nav.logoutConfirmDesc'),
      confirmText: t('nav.logout'),
      danger: true,
    });
    if (!ok) return;
    clear();
    navigate('/', { replace: true });
  }

  if (!token) {
    return (
      <div className={cn('border-t border-neutral-100', collapsed ? 'p-2' : 'p-2.5')}>
        <button
          type="button"
          onClick={() =>
            requireGuestAuth({ intent: { type: 'login', label: t('public.loginContext') } })
          }
          className={cn(
            'flex w-full items-center justify-center rounded-xl border border-neutral-200 bg-white px-3 py-2 text-[13px] font-medium text-neutral-800 transition hover:bg-neutral-50',
            collapsed && 'px-1.5',
          )}
        >
          {collapsed ? t('auth.login') : t('nav.loginRegister')}
        </button>
      </div>
    );
  }

  const menuItemClass =
    'flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[13px] text-neutral-800 transition hover:bg-neutral-50';

  const menu =
    menuOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            role="menu"
            className="fixed z-[95] w-60 overflow-hidden rounded-2xl border border-neutral-200 bg-white py-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.12)]"
            style={{
              left: collapsed ? 72 : 12,
              bottom: 64,
            }}
          >
            <div className="border-b border-neutral-100 px-3.5 py-3">
              <p className="truncate text-[13px] font-semibold text-neutral-900">{username}</p>
              {email ? <p className="mt-0.5 truncate text-[11px] text-neutral-400">{email}</p> : null}
            </div>
            <Link
              role="menuitem"
              to="/app/me"
              onClick={() => setMenuOpen(false)}
              className={menuItemClass}
            >
              <Settings2 className="size-4 text-neutral-500" strokeWidth={1.75} aria-hidden />
              {t('nav.profile')}
            </Link>
            <div className="my-1 h-px bg-neutral-100" aria-hidden />
            <button
              type="button"
              role="menuitem"
              onClick={() => void logout()}
              className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[13px] text-red-600 transition hover:bg-red-50"
            >
              <LogOut className="size-4" strokeWidth={1.75} aria-hidden />
              {t('nav.logout')}
            </button>
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={rootRef} className={cn('relative border-t border-neutral-100', collapsed ? 'p-2' : 'p-2.5')}>
      <div className={cn('flex items-center gap-1', collapsed && 'flex-col')}>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label={t('nav.accountMenu')}
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1.5 py-1.5 text-left transition hover:bg-neutral-50',
            collapsed && 'justify-center px-0',
          )}
        >
          <UserAvatar user={user} size={32} />
          {!collapsed ? (
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-neutral-900">{username}</span>
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => toggleInbox()}
          aria-label={t('nav.notifications')}
          aria-expanded={inboxOpen}
          className={cn(
            'relative inline-grid size-8 shrink-0 place-items-center rounded-lg text-neutral-500 transition hover:bg-neutral-50 hover:text-neutral-800',
            inboxOpen && 'bg-neutral-100 text-neutral-900',
          )}
        >
          <Bell className="size-4" strokeWidth={1.75} aria-hidden />
          {unreadCount > 0 ? (
            <span className="absolute right-0.5 top-0.5 min-w-[0.9rem] rounded-full bg-sky-500 px-0.5 text-center text-[9px] font-semibold leading-[0.9rem] text-white tabular-nums">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          ) : null}
        </button>
      </div>
      {menu}
    </div>
  );
}
