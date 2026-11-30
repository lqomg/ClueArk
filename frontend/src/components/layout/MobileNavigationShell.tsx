import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ProductMark } from '@/components/brand/ProductMark';
import { AppTopBarProvider } from '@/components/layout/AppTopBar';
import { ToastHost } from '@/components/ui/Toast';
import { useConfirm } from '@/components/ui';
import { APP_NAV_ITEMS } from '@/components/layout/navItems';
import { NotificationInboxPopover } from '@/components/notifications/NotificationInboxPopover';
import { useNotificationUnread } from '@/hooks/useNotificationUnread';
import { useAuthStore } from '@/stores/authStore';
import { useGuestAuthDialogStore } from '@/stores/guestAuthDialogStore';
import { useNotificationPopoverStore } from '@/stores/notificationPopoverStore';
import { cn } from '@/lib/cn';

/** Mobile nav shell: top + bottom bar + stack (shared Outlet) */
export function MobileNavigationShell() {
  const token = useAuthStore((s) => s.token);
  const clear = useAuthStore((s) => s.clear);
  const requireGuestAuth = useGuestAuthDialogStore((s) => s.requireGuestAuth);
  const navigate = useNavigate();
  const location = useLocation();
  const { count: unreadCount } = useNotificationUnread();
  const { t } = useTranslation();
  const { confirm } = useConfirm();
  const inboxOpen = useNotificationPopoverStore((s) => s.open);
  const toggleInbox = useNotificationPopoverStore((s) => s.toggle);
  const mobileItems = APP_NAV_ITEMS.filter((i) => i.mobile !== false);
  const bleedApp = location.pathname.startsWith('/app');

  async function logout() {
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

  function openLogin(redirect?: string) {
    requireGuestAuth({
      intent: {
        type: 'login',
        label: t('public.loginContext'),
        redirect: redirect || location.pathname + location.search,
      },
      onSuccess: () => {
        if (redirect) navigate(redirect);
      },
    });
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-ark-bg font-sans text-ark-text">
      <header className="shrink-0 border-b border-ark-border bg-ark-sidebar">
        <div className="flex items-center justify-between px-4 py-2.5">
          <ProductMark variant="compact" to="/app/home" className="text-ark-text" />
          {token ? (
            <button
              type="button"
              className="inline-flex size-9 items-center justify-center rounded-md text-ark-muted transition hover:bg-ark-surface hover:text-ark-text"
              aria-label={t('nav.logout')}
              onClick={() => void logout()}
            >
              <LogOut className="size-4" strokeWidth={1.75} />
            </button>
          ) : (
            <button
              type="button"
              className="rounded-md px-2.5 py-1.5 text-[12px] font-medium text-ark-text transition hover:bg-ark-surface"
              onClick={() => openLogin()}
            >
              {t('nav.loginRegister')}
            </button>
          )}
        </div>
      </header>

      <AppTopBarProvider>
        <main
          id="app-main-scroll"
          className={cn(
            'tex-linen flex min-h-0 flex-1 flex-col overflow-hidden pb-[calc(3.5rem+env(safe-area-inset-bottom)+0.75rem)]',
            bleedApp ? 'px-0 py-0' : 'px-4 py-3',
          )}
        >
          <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col overflow-hidden">
            <Outlet />
          </div>
        </main>
      </AppTopBarProvider>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#DDE1DC] bg-white pb-[env(safe-area-inset-bottom)] touch-manipulation"
        aria-label={t('a11y.primaryNav')}
      >
        <ul className="mx-auto flex h-14 max-w-7xl items-stretch justify-around px-1">
          {mobileItems.map(({ to, end, icon: Icon, labelKey, match, badge }) => {
            if (badge === 'notifications') {
              return (
                <li key={to} className="flex min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (!token) {
                        openLogin('/app/notifications');
                        return;
                      }
                      toggleInbox();
                    }}
                    className={cn(
                      'relative flex min-h-[3.5rem] w-full flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition-colors',
                      inboxOpen ? 'text-[#1F2320]' : 'text-[#8A918B] hover:text-[#1F2320]',
                    )}
                    aria-label={t(labelKey)}
                    aria-expanded={inboxOpen}
                  >
                    <span className="relative inline-flex">
                      <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
                      {unreadCount > 0 ? (
                        <span className="absolute -right-2 -top-1 min-w-[0.9rem] rounded-full bg-red-500 px-0.5 text-center text-[9px] font-semibold leading-none text-white tabular-nums">
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                      ) : null}
                    </span>
                    <span className="max-w-full truncate leading-tight">{t(labelKey)}</span>
                  </button>
                </li>
              );
            }
            const active = match
              ? match(location.pathname)
              : end
                ? location.pathname === to
                : location.pathname === to || location.pathname.startsWith(`${to}/`);
            const needsAuth = to === '/app/me' || to === '/app/my-topics' || to === '/app/chats';
            return (
              <li key={to} className="flex min-w-0 flex-1">
                <NavLink
                  to={to}
                  end={end}
                  onClick={(e) => {
                    if (needsAuth && !token) {
                      e.preventDefault();
                      openLogin(to);
                    }
                  }}
                  className={cn(
                    'relative flex min-h-[3.5rem] w-full flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition-colors',
                    active ? 'text-[#1F2320]' : 'text-[#8A918B] hover:text-[#1F2320]',
                  )}
                  aria-current={active ? 'page' : undefined}
                >
                  <span className="relative inline-flex">
                    <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
                  </span>
                  <span className="max-w-full truncate leading-tight">{t(labelKey)}</span>
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      <ToastHost />
      <NotificationInboxPopover />
    </div>
  );
}
