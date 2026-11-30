import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DependencyList,
  type ReactNode,
} from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/stores/authStore';
import { userDisplayName } from '@/lib/user-display';
import { cn } from '@/lib/cn';

type AppTopBarContextValue = {
  setSlot: (node: ReactNode | null) => void;
};

const AppTopBarContext = createContext<AppTopBarContextValue | null>(null);

function hideAppTopBar(pathname: string): boolean {
  return pathname.startsWith('/app');
}

/** Compact top bar layout tokens shared across monitor pages */
export const APP_TOPBAR_HEIGHT_CLASS = 'h-12';

export function AppTopBarProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  const hideHeader = hideAppTopBar(location.pathname);
  const [slot, setSlotState] = useState<ReactNode | null>(null);
  const setSlot = useCallback((node: ReactNode | null) => {
    setSlotState(node);
  }, []);
  const value = useMemo(() => ({ setSlot }), [setSlot]);
  const displayName = user ? userDisplayName(user) : null;

  return (
    <AppTopBarContext.Provider value={value}>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {hideHeader ? null : (
        <header
          className={`${APP_TOPBAR_HEIGHT_CLASS} relative z-10 flex shrink-0 items-center justify-between px-4 md:px-5 tex-paper`}
        >
          <div className="flex min-h-0 min-w-0 flex-1 items-center gap-4 overflow-x-auto overflow-y-visible [scrollbar-width:thin]">
            {slot}
          </div>
          {displayName ? (
            <div className="ml-4 flex shrink-0 items-center">
              <Link
                to="/app/me"
                className={cn(
                  'max-w-[10rem] truncate text-sm font-medium text-ark-muted transition-colors',
                  'hover:text-ark-text focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ark-accent/40',
                  'sm:max-w-[14rem]',
                )}
                aria-label={t('layout.profileAria')}
                title={displayName}
              >
                {displayName}
              </Link>
            </div>
          ) : null}
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1 tex-leather" aria-hidden />
        </header>
        )}
        {children}
      </div>
    </AppTopBarContext.Provider>
  );
}

/**
 * Register page top actions on global TopBar; deps must cover state read in render.
 */
export function useAppTopBar(render: () => ReactNode, deps: DependencyList) {
  const ctx = useContext(AppTopBarContext);
  if (!ctx) {
    throw new Error('useAppTopBar 须在 AppTopBarProvider 内使用');
  }
  const { setSlot } = ctx;
  const renderRef = useRef(render);
  renderRef.current = render;
  useLayoutEffect(() => {
    setSlot(renderRef.current());
    return () => setSlot(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Caller controls update timing via deps
  }, deps);
}
