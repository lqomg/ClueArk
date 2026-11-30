import { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { MessageCircle, SquarePen, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { deleteHengSession, listHengSessions, type HengSessionSummary } from '@/api/heng';
import { listMonitors } from '@/api/monitors';
import type { MonitorWithListMetrics } from '@/types/models';
import { cn } from '@/lib/cn';
import { useConfirm } from '@/components/ui';
import { useAuthStore } from '@/stores/authStore';
import { useGuestAuthDialogStore } from '@/stores/guestAuthDialogStore';
import { useHengChatStore } from '@/stores/hengChatStore';
import { useMonitorWorkspaceStore } from '@/stores/monitorWorkspaceStore';

type Props = {
  collapsed: boolean;
};

type LibraryTab = 'topics' | 'heng';

/**
 * Lightweight sidebar library: pill tabs + icon rows (topics ↔ Heng chats).
 */
export function DesktopSidebarLibrary({ collapsed }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const onChatsRoute = location.pathname.startsWith('/app/chats');
  const [tab, setTab] = useState<LibraryTab>(onChatsRoute ? 'heng' : 'topics');
  const busy = useHengChatStore((s) => s.busy);
  const restoring = useHengChatStore((s) => s.restoring);
  const startNewChat = useHengChatStore((s) => s.startNewChat);

  useEffect(() => {
    if (onChatsRoute) setTab('heng');
  }, [onChatsRoute]);

  if (collapsed) return null;

  return (
    <section className="mt-3 flex min-h-0 flex-1 flex-col" aria-label={t('nav.library')}>
      <div className="mb-2 flex items-center gap-1 px-1" role="tablist" aria-label={t('nav.library')}>
        <TabButton
          active={tab === 'topics'}
          onClick={() => setTab('topics')}
          label={t('nav.libraryTopics')}
        />
        <TabButton
          active={tab === 'heng'}
          onClick={() => setTab('heng')}
          label={t('nav.libraryChats')}
        />
        <button
          type="button"
          disabled={busy || restoring}
          onClick={() => {
            setTab('heng');
            startNewChat();
            navigate('/app/chats');
          }}
          className="ml-auto inline-grid size-7 place-items-center rounded-md text-neutral-300 transition hover:bg-neutral-50 hover:text-neutral-600 disabled:opacity-40"
          aria-label={t('home.hengNewChat')}
          title={t('home.hengNewChat')}
        >
          <SquarePen className="size-3.5" strokeWidth={1.75} aria-hidden />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto" role="tabpanel">
        {/* Keep both sides mounted to avoid tab flash on full remount */}
        <div className={tab === 'topics' ? undefined : 'hidden'} aria-hidden={tab !== 'topics'}>
          <TopicsList />
        </div>
        <div className={tab === 'heng' ? undefined : 'hidden'} aria-hidden={tab !== 'heng'}>
          <HengSessionList />
        </div>
      </div>
    </section>
  );
}

function TabButton({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        'rounded-full px-2.5 py-1 text-[13px] transition',
        active
          ? 'bg-neutral-100 font-semibold text-neutral-900'
          : 'font-normal text-neutral-400 hover:text-neutral-700',
      )}
    >
      {label}
    </button>
  );
}

function TopicsList() {
  const { t } = useTranslation();
  const token = useAuthStore((s) => s.token);
  const requireGuestAuth = useGuestAuthDialogStore((s) => s.requireGuestAuth);
  const topicListEpoch = useMonitorWorkspaceStore((s) => s.topicListEpoch);
  const [items, setItems] = useState<MonitorWithListMetrics[] | null>(null);

  useEffect(() => {
    if (!token) {
      setItems([]);
      return;
    }
    let cancelled = false;
    void listMonitors('?recentHours=24')
      .then((rows) => {
        if (!cancelled) setItems(rows);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [topicListEpoch, token]);

  if (!token) {
    return (
      <div className="px-2.5 py-4">
        <p className="text-[12px] leading-relaxed text-neutral-400">{t('nav.guestLibraryHint')}</p>
        <button
          type="button"
          className="mt-2 text-[12px] font-medium text-neutral-800 underline-offset-2 hover:underline"
          onClick={() =>
            requireGuestAuth({ intent: { type: 'login', label: t('public.loginContext') } })
          }
        >
          {t('auth.login')}
        </button>
      </div>
    );
  }

  if (items === null) return <ListSkeleton />;
  const list = items;

  if (list.length === 0) {
    return (
      <p className="px-2.5 py-4 text-[12px] leading-relaxed text-neutral-400">
        {t('nav.topicsEmpty')}
      </p>
    );
  }

  return (
    <ul className="m-0 list-none space-y-0.5 p-0">
      {list.map((m) => {
        const title = m.title || t('notifications.unnamedMonitor');
        return (
          <li key={m.id}>
            <NavLink
              to={`/app/topics/${encodeURIComponent(m.id)}`}
              title={title}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] transition',
                  isActive
                    ? 'bg-neutral-50 font-medium text-neutral-900'
                    : 'text-neutral-700 hover:bg-neutral-50/80',
                )
              }
            >
              <span
                className="flex size-5 shrink-0 items-center justify-center rounded-md bg-neutral-100 text-[10px] font-medium text-neutral-500"
                aria-hidden
              >
                {title.slice(0, 1)}
              </span>
              <span className="min-w-0 flex-1 truncate">{title}</span>
            </NavLink>
          </li>
        );
      })}
    </ul>
  );
}

function HengSessionList() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { confirm } = useConfirm();
  const routeSessionIdRaw = location.pathname.match(/^\/app\/chats\/([^/]+)/)?.[1] ?? null;
  const routeSessionId = routeSessionIdRaw ? decodeURIComponent(routeSessionIdRaw) : null;
  const token = useAuthStore((s) => s.token);
  const requireGuestAuth = useGuestAuthDialogStore((s) => s.requireGuestAuth);
  const sessionListEpoch = useHengChatStore((s) => s.sessionListEpoch);
  const busy = useHengChatStore((s) => s.busy);
  const restoring = useHengChatStore((s) => s.restoring);
  const startNewChat = useHengChatStore((s) => s.startNewChat);
  const afterSessionDeleted = useHengChatStore((s) => s.afterSessionDeleted);
  const [rows, setRows] = useState<HengSessionSummary[] | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Fetch list on first mount / epoch change only; open session highlights only
  useEffect(() => {
    if (!token) {
      setRows([]);
      return;
    }
    let cancelled = false;
    void listHengSessions()
      .then((list) => {
        if (!cancelled) setRows(list);
      })
      .catch(() => {
        if (!cancelled) setRows([]);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionListEpoch, token]);

  if (!token) {
    return (
      <div className="px-2.5 py-4">
        <p className="text-[12px] leading-relaxed text-neutral-400">{t('nav.guestLibraryHint')}</p>
        <button
          type="button"
          className="mt-2 text-[12px] font-medium text-neutral-800 underline-offset-2 hover:underline"
          onClick={() =>
            requireGuestAuth({ intent: { type: 'login', label: t('public.loginContext') } })
          }
        >
          {t('auth.login')}
        </button>
      </div>
    );
  }

  async function handleDelete(row: HengSessionSummary) {
    if (busy || restoring || deletingId) return;
    const ok = await confirm({
      title: t('home.hengDeleteChat'),
      description: t('home.hengDeleteChatConfirm'),
      confirmText: t('common.delete'),
      danger: true,
    });
    if (!ok) return;
    setDeletingId(row.id);
    try {
      await deleteHengSession(row.id);
      setRows((prev) => (prev ? prev.filter((r) => r.id !== row.id) : prev));
      afterSessionDeleted(row.id);
      if (routeSessionId === row.id) {
        startNewChat();
        navigate('/app/chats', { replace: true });
      }
    } catch {
      /* keep row; user can retry */
    } finally {
      setDeletingId(null);
    }
  }

  if (rows === null) return <ListSkeleton />;

  if (!rows.length) {
    return (
      <p className="px-2.5 py-4 text-[12px] leading-relaxed text-neutral-400">
        {t('nav.hengChatsEmpty')}
      </p>
    );
  }

  return (
    <ul className="m-0 list-none space-y-0.5 p-0">
      {rows.map((row) => {
        const active = row.id === routeSessionId;
        const deleting = deletingId === row.id;
        return (
          <li key={row.id} className="group relative">
            <button
              type="button"
              disabled={busy || restoring || deleting}
              onClick={() => navigate(`/app/chats/${encodeURIComponent(row.id)}`)}
              title={row.preview}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-lg py-1.5 pl-2 pr-8 text-left text-[13px] transition disabled:opacity-40',
                active
                  ? 'bg-neutral-50 font-medium text-neutral-900'
                  : 'text-neutral-700 hover:bg-neutral-50/80',
              )}
            >
              <span
                className={cn(
                  'inline-grid size-5 shrink-0 place-items-center rounded-md',
                  active ? 'bg-neutral-200/80 text-neutral-700' : 'bg-neutral-100 text-neutral-400',
                )}
                aria-hidden
              >
                <MessageCircle className="size-3" strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1 truncate">{row.preview}</span>
            </button>
            <button
              type="button"
              disabled={busy || restoring || deleting}
              onClick={(e) => {
                e.stopPropagation();
                void handleDelete(row);
              }}
              className={cn(
                'absolute right-1 top-1/2 inline-grid size-6 -translate-y-1/2 place-items-center rounded-md text-neutral-300 transition',
                'opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
                'hover:bg-red-50 hover:text-ark-danger disabled:opacity-40',
              )}
              aria-label={t('home.hengDeleteChat')}
              title={t('home.hengDeleteChat')}
            >
              <Trash2 className="size-3.5" strokeWidth={1.75} aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-1 px-2 py-1">
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="flex items-center gap-2.5 py-1.5">
          <div className="size-5 shrink-0 animate-pulse rounded-md bg-neutral-100" />
          <div className="h-3.5 flex-1 animate-pulse rounded bg-neutral-100" />
        </div>
      ))}
    </div>
  );
}
