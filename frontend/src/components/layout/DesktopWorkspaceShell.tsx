import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { PanelLeft, PlusSquare, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ProductMark } from '@/components/brand/ProductMark';
import { AppTopBarProvider } from '@/components/layout/AppTopBar';
import { DesktopSidebarAppDownload } from '@/components/layout/DesktopSidebarAppDownload';
import { DesktopSidebarProfile } from '@/components/layout/DesktopSidebarProfile';
import { DesktopSidebarLibrary } from '@/components/layout/DesktopSidebarLibrary';
import { ToastHost } from '@/components/ui/Toast';
import { APP_NAV_ITEMS, type AppNavItem } from '@/components/layout/navItems';
import { NotificationInboxPopover } from '@/components/notifications/NotificationInboxPopover';
import { useCommandPaletteStore } from '@/desktop/commandPaletteStore';
import { useAuthStore } from '@/stores/authStore';
import { useGuestAuthDialogStore } from '@/stores/guestAuthDialogStore';
import { useHengChatStore } from '@/stores/hengChatStore';
import { useWorkspaceLayoutStore } from '@/stores/workspaceLayoutStore';
import { WORKSPACE_NAV_WIDTH } from '@/workspace/constants';
import { cn } from '@/lib/cn';

function shellNavClass(isActive: boolean, collapsed: boolean) {
  return cn(
    'relative flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] transition',
    collapsed && 'justify-center px-2',
    isActive
      ? 'bg-ark-surface-high font-medium text-ark-text'
      : 'font-medium text-ark-muted hover:bg-ark-surface hover:text-ark-text',
  );
}

/** Desktop intel workspace shell: light sidebar + main area */
export function DesktopWorkspaceShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const navCollapsed = useWorkspaceLayoutStore((s) => s.navCollapsed);
  const toggleNavCollapsed = useWorkspaceLayoutStore((s) => s.toggleNavCollapsed);
  const togglePalette = useCommandPaletteStore((s) => s.toggle);
  const startNewChat = useHengChatStore((s) => s.startNewChat);
  const token = useAuthStore((s) => s.token);
  const requireGuestAuth = useGuestAuthDialogStore((s) => s.requireGuestAuth);
  const bleedApp = location.pathname.startsWith('/app');

  const navWidth = navCollapsed ? WORKSPACE_NAV_WIDTH.collapsed : WORKSPACE_NAV_WIDTH.expanded;
  const desktopItems = APP_NAV_ITEMS.filter((i) => i.desktop !== false && i.desktopSlot !== 'end');

  function onCreate() {
    const go = () => {
      startNewChat();
      navigate('/app/chats');
    };
    if (!token) {
      requireGuestAuth({
        intent: { type: 'create', prompt: '', label: t('home.createTopic') },
        onSuccess: go,
      });
      return;
    }
    go();
  }

  function renderNavItem(item: AppNavItem) {
    const Icon = item.icon;
    const needsAuth = item.to === '/app/my-topics';
    return (
      <NavLink
        key={item.id}
        to={item.to}
        end={item.end}
        title={t(item.labelKey)}
        onClick={(e) => {
          if (needsAuth && !token) {
            e.preventDefault();
            requireGuestAuth({
              intent: { type: 'login', label: t('public.loginContext'), redirect: item.to },
              onSuccess: () => navigate(item.to),
            });
          }
        }}
        className={({ isActive }) => shellNavClass(isActive, navCollapsed)}
      >
        {({ isActive }) => (
          <>
            <Icon
              className={cn('size-[18px] shrink-0', isActive ? 'text-ark-text' : 'text-ark-muted')}
              strokeWidth={1.75}
            />
            {!navCollapsed ? <span className="min-w-0 flex-1 truncate">{t(item.labelKey)}</span> : null}
          </>
        )}
      </NavLink>
    );
  }

  return (
    <div className="flex h-screen min-h-0 flex-row overflow-hidden bg-ark-bg font-sans text-ark-text">
      <aside
        className="flex shrink-0 flex-col border-r border-ark-border bg-ark-sidebar"
        style={{ width: navWidth }}
      >
        <div className={cn('flex flex-col', navCollapsed ? 'p-2' : 'px-3 pb-2 pt-3')}>
          <div
            className={cn(
              'mb-3 flex items-center',
              navCollapsed ? 'justify-center' : 'justify-between gap-1',
            )}
          >
            {navCollapsed ? (
              <ProductMark variant="icon" to="/app/home" className="text-ark-text" />
            ) : (
              <>
                <ProductMark variant="sidebar" to="/app/home" className="min-w-0 text-ark-text" />
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => togglePalette()}
                    className="inline-grid size-8 place-items-center rounded-lg text-ark-muted transition hover:bg-ark-surface hover:text-ark-text"
                    aria-label={t('workspace.openCommandPalette')}
                    title={t('workspace.openCommandPalette')}
                  >
                    <Search className="size-4" strokeWidth={1.75} aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={toggleNavCollapsed}
                    className="inline-grid size-8 place-items-center rounded-lg text-ark-muted transition hover:bg-ark-surface hover:text-ark-text"
                    aria-label={t('workspace.collapseNav')}
                    title={t('workspace.collapseNav')}
                  >
                    <PanelLeft className="size-4" strokeWidth={1.75} aria-hidden />
                  </button>
                </div>
              </>
            )}
          </div>

          {navCollapsed ? (
            <button
              type="button"
              onClick={toggleNavCollapsed}
              className="mb-2 inline-grid size-10 place-items-center self-center rounded-xl text-ark-muted transition hover:bg-ark-surface hover:text-ark-text"
              aria-label={t('workspace.expandNav')}
              title={t('workspace.expandNav')}
            >
              <PanelLeft className="size-4" strokeWidth={1.75} aria-hidden />
            </button>
          ) : null}

          <button
            type="button"
            onClick={onCreate}
            className={cn(
              'btn-primary inline-flex items-center justify-center gap-2 rounded-full text-[13.5px] font-medium',
              desktopItems.length > 0 ? 'mb-3' : 'mb-1',
              navCollapsed ? 'size-10 self-center p-0' : 'w-full px-4 py-2.5',
            )}
            aria-label={t('nav.create')}
            title={t('nav.create')}
          >
            <PlusSquare className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
            {!navCollapsed ? t('nav.create') : null}
          </button>

          {desktopItems.length > 0 ? (
            <nav className="space-y-0.5" aria-label={t('a11y.primaryNav')}>
              {desktopItems.map(renderNavItem)}
            </nav>
          ) : null}
        </div>

        <div className={cn('flex min-h-0 flex-1 flex-col', navCollapsed ? 'px-1' : 'px-2')}>
          <DesktopSidebarLibrary collapsed={navCollapsed} />
        </div>

        <DesktopSidebarAppDownload collapsed={navCollapsed} />
        <DesktopSidebarProfile collapsed={navCollapsed} />
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <AppTopBarProvider>
          <main
            id="app-main-scroll"
            className={cn(
              'tex-linen flex min-h-0 flex-1 flex-col overflow-hidden',
              bleedApp ? 'p-0' : 'px-3 py-2.5',
            )}
          >
            <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
              <Outlet />
            </div>
          </main>
        </AppTopBarProvider>
        <ToastHost />
      </div>
      <NotificationInboxPopover />
    </div>
  );
}
