import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCheck, RefreshCw } from 'lucide-react';
import {
  getNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/api/notifications';
import type { NotificationItem } from '@/types/models';
import { useNotificationUnread } from '@/hooks/useNotificationUnread';
import { notificationRuntime } from '@/notifications/notificationRuntime';
import { useNotificationWorkspaceStore } from '@/stores/notificationWorkspaceStore';
import { useNotificationUnreadStore } from '@/stores/notificationUnreadStore';
import { useNotificationPopoverStore } from '@/stores/notificationPopoverStore';
import { useWorkspaceLayoutStore } from '@/stores/workspaceLayoutStore';
import { WORKSPACE_NAV_WIDTH } from '@/workspace/constants';
import { cn } from '@/lib/cn';
import {
  applyThreadRead,
  filterInboxItems,
  groupInboxThreads,
  inboxThreadListItem,
  notificationPrimaryText,
  notificationSecondaryText,
  resolveDevelopmentEvent,
  notificationTargetPath,
  type InboxThread,
  type InboxTypeFilter,
} from '@/pages/app/notifications/utils';
import { formatNotificationListTime, normalizeUserTimeZone } from '@/lib/datetime';
import { useAuthStore } from '@/stores/authStore';

type FilterTab = 'all' | 'created' | 'updated';

function PopoverRow({
  item,
  threadCount,
  onSelect,
}: {
  item: NotificationItem;
  threadCount: number;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const viewerTz = useAuthStore((s) => normalizeUserTimeZone(s.user?.timeZone));
  const primary = notificationPrimaryText(item);
  const snippet = notificationSecondaryText(item);
  const unread = !item.readAt;
  const source =
    item.sourceDisplayName?.trim() ||
    (item.authorScreenName?.trim() ? `@${item.authorScreenName.trim()}` : '') ||
    item.monitorTitle.trim() ||
    t('notifications.unnamedMonitor');
  const { display: timeLabel } = formatNotificationListTime(item.createdAt, viewerTz);
  const initial = (source.replace(/^@/, '').charAt(0) || '通').toUpperCase();

  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full gap-3 border-b border-neutral-100 px-4 py-3 text-left transition hover:bg-neutral-50"
    >
      <span className="relative mt-0.5 shrink-0">
        <span className="grid size-9 place-items-center rounded-full bg-neutral-100 text-[12px] font-semibold text-neutral-600">
          {initial}
        </span>
        {unread ? (
          <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-sky-500 ring-2 ring-white" aria-hidden />
        ) : null}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block line-clamp-2 text-[13px] leading-snug text-neutral-900',
            unread && 'font-semibold',
          )}
        >
          {primary}
        </span>
        <span className="mt-0.5 block truncate text-[11px] text-neutral-400">
          {timeLabel}
          {threadCount > 1 ? ` · ${t('notifications.threadCount', { count: threadCount })}` : ''}
          {source ? ` · ${source}` : ''}
        </span>
        {snippet ? (
          <span className="mt-1 block truncate text-[12px] leading-relaxed text-neutral-500">
            {snippet}
          </span>
        ) : null}
      </span>
    </button>
  );
}

export function NotificationInboxPopover() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const open = useNotificationPopoverStore((s) => s.open);
  const pendingId = useNotificationPopoverStore((s) => s.pendingId);
  const setOpen = useNotificationPopoverStore((s) => s.setOpen);
  const clearPending = useNotificationPopoverStore((s) => s.clearPending);
  const navCollapsed = useWorkspaceLayoutStore((s) => s.navCollapsed);
  const { refresh: refreshUnread, count: unreadBadge } = useNotificationUnread(0);

  const items = useNotificationWorkspaceStore((s) => s.items);
  const setItems = useNotificationWorkspaceStore((s) => s.setItems);
  const upsertItem = useNotificationWorkspaceStore((s) => s.upsertItem);
  const setInitialLoading = useNotificationWorkspaceStore((s) => s.setInitialLoading);
  const setRefreshing = useNotificationWorkspaceStore((s) => s.setRefreshing);
  const initialLoading = useNotificationWorkspaceStore((s) => s.initialLoading);
  const applyUnreadDelta = useNotificationUnreadStore((s) => s.applyDelta);

  const [tab, setTab] = useState<FilterTab>('all');
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const reqSeq = useRef(0);
  const readInflightRef = useRef(new Set<string>());
  const panelRef = useRef<HTMLDivElement>(null);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' = 'refresh') => {
      const seq = ++reqSeq.current;
      if (mode === 'initial') setInitialLoading(true);
      else setRefreshing(true);
      setError(null);
      try {
        const res = await listNotifications(1, 50);
        if (seq !== reqSeq.current) return;
        const prevRead = new Map(
          useNotificationWorkspaceStore.getState().items.map((row) => [row.id, row.readAt]),
        );
        setItems(
          res.items.map((row) => ({
            ...row,
            readAt: row.readAt ?? prevRead.get(row.id) ?? null,
          })),
          res.total,
        );
      } catch (e) {
        if (seq !== reqSeq.current) return;
        setError(e instanceof Error ? e.message : t('common.loadFailed'));
      } finally {
        if (seq === reqSeq.current) {
          setInitialLoading(false);
          setRefreshing(false);
          void refreshUnread();
        }
      }
    },
    [refreshUnread, setInitialLoading, setItems, setRefreshing, t],
  );

  useEffect(() => {
    if (!open) return;
    void load(items.length === 0 ? 'initial' : 'refresh');
    const unsubscribe = notificationRuntime.subscribe((payload) => {
      if (payload?.notificationId) {
        void getNotification(payload.notificationId)
          .then((full) => {
            upsertItem(full);
            void refreshUnread();
          })
          .catch(() => void load('refresh'));
        return;
      }
      void load('refresh');
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- open gate
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  useEffect(() => {
    if (!open || !pendingId) return;
    let cancelled = false;
    void (async () => {
      try {
        let row = useNotificationWorkspaceStore.getState().items.find((n) => n.id === pendingId);
        if (!row) {
          row = await getNotification(pendingId);
          if (cancelled) return;
          upsertItem(row);
        }
        clearPending();
        if (!row.readAt) {
          const now = new Date().toISOString();
          useNotificationWorkspaceStore.getState().patchItem(row.id, { readAt: now });
          applyUnreadDelta(-1);
          void markNotificationRead(row.id).catch(() => undefined);
        }
        navigate(notificationTargetPath(row));
        setOpen(false);
      } catch {
        if (!cancelled) clearPending();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyUnreadDelta, clearPending, navigate, open, pendingId, setOpen, upsertItem]);

  const typeFilter: InboxTypeFilter =
    tab === 'all' ? 'all' : tab === 'created' ? 'created' : tab === 'updated' ? 'updated' : 'all';

  const filteredItems = useMemo(
    () => filterInboxItems(items, { read: 'all', type: typeFilter }),
    [items, typeFilter],
  );

  const threads = useMemo(() => groupInboxThreads(filteredItems), [filteredItems]);

  const tabCounts = useMemo(() => {
    const unread = (list: NotificationItem[]) => list.filter((n) => !n.readAt).length;
    return {
      all: unread(items),
      created: unread(items.filter((n) => resolveDevelopmentEvent(n) === 'created')),
      updated: unread(items.filter((n) => resolveDevelopmentEvent(n) === 'updated')),
    };
  }, [items]);

  const markThreadRead = useCallback(
    (thread: InboxThread) => {
      const pendingIds = thread.items
        .filter((row) => !row.readAt && !readInflightRef.current.has(row.id))
        .map((row) => row.id);
      if (pendingIds.length === 0) return;
      pendingIds.forEach((id) => readInflightRef.current.add(id));
      const now = new Date().toISOString();
      const { items: nextItems, markedIds } = applyThreadRead(
        useNotificationWorkspaceStore.getState().items,
        thread,
        now,
      );
      if (markedIds.length === 0) return;
      setItems(nextItems, useNotificationWorkspaceStore.getState().total);
      applyUnreadDelta(-pendingIds.length);
      for (const id of pendingIds) {
        void markNotificationRead(id).catch(() => {
          readInflightRef.current.delete(id);
        });
      }
    },
    [applyUnreadDelta, setItems],
  );

  function selectThread(thread: InboxThread) {
    markThreadRead(thread);
    navigate(notificationTargetPath(thread.latest));
    setOpen(false);
  }

  async function onMarkAllRead() {
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      const now = new Date().toISOString();
      setItems(
        useNotificationWorkspaceStore.getState().items.map((n) => ({ ...n, readAt: n.readAt ?? now })),
        useNotificationWorkspaceStore.getState().total,
      );
      void refreshUnread();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('notifications.operationFailed'));
    } finally {
      setMarkingAll(false);
    }
  }

  if (!open || typeof document === 'undefined') return null;

  const desktopLeft =
    (navCollapsed ? WORKSPACE_NAV_WIDTH.collapsed : WORKSPACE_NAV_WIDTH.expanded) + 12;

  const tabs: { id: FilterTab; label: string; count: number }[] = [
    { id: 'all', label: t('notifications.popoverTabAll'), count: tabCounts.all },
    { id: 'created', label: t('notifications.popoverTabNew'), count: tabCounts.created },
    { id: 'updated', label: t('notifications.popoverTabUpdated'), count: tabCounts.updated },
  ];

  return createPortal(
    <div className="fixed inset-0 z-[90]" role="presentation">
      <button
        type="button"
        className="absolute inset-0 bg-black/10"
        aria-label={t('common.close')}
        onClick={() => setOpen(false)}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="notification-inbox-title"
        className={cn(
          'absolute flex w-[min(100vw-1.5rem,22.5rem)] flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-[0_20px_50px_rgba(0,0,0,0.14)]',
          'bottom-[calc(4.25rem+env(safe-area-inset-bottom))] left-1/2 max-h-[min(70vh,32rem)] -translate-x-1/2',
          'sm:bottom-6 sm:left-[var(--sidebar-edge)] sm:translate-x-0',
        )}
        style={{ ['--sidebar-edge' as string]: `${desktopLeft}px` }}
      >
        <header className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
          <h2 id="notification-inbox-title" className="text-[15px] font-semibold text-neutral-900">
            {t('nav.notifications')}
            {unreadBadge > 0 ? (
              <span className="ml-2 text-[12px] font-medium text-neutral-400">{unreadBadge}</span>
            ) : null}
          </h2>
          <button
            type="button"
            onClick={() => void load('refresh')}
            className="inline-grid size-8 place-items-center rounded-lg text-neutral-400 transition hover:bg-neutral-50 hover:text-neutral-700"
            aria-label={t('common.refreshing')}
          >
            <RefreshCw className="size-3.5" aria-hidden />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {error ? (
            <p className="px-4 py-3 text-[12px] text-red-600" role="alert">
              {error}
            </p>
          ) : null}
          {initialLoading && items.length === 0 ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="flex gap-3">
                  <div className="size-9 animate-pulse rounded-full bg-neutral-100" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="h-3 w-[80%] animate-pulse rounded bg-neutral-100" />
                    <div className="h-2.5 w-[40%] animate-pulse rounded bg-neutral-100" />
                  </div>
                </div>
              ))}
            </div>
          ) : threads.length === 0 ? (
            <p className="px-4 py-10 text-center text-[13px] text-neutral-400">
              {items.length === 0 ? t('notifications.empty') : t('notifications.emptyFilter')}
            </p>
          ) : (
            <ul className="m-0 list-none p-0">
              {threads.map((thread) => {
                const n = inboxThreadListItem(thread);
                return (
                  <li key={thread.key}>
                    <PopoverRow
                      item={n}
                      threadCount={thread.items.length}
                      onSelect={() => selectThread(thread)}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <footer className="flex items-center gap-1 border-t border-neutral-100 bg-neutral-50/80 px-2 py-2">
          <div className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto">
            {tabs.map((entry) => {
              const active = tab === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setTab(entry.id)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium transition',
                    active
                      ? 'bg-sky-500 text-white'
                      : 'text-neutral-500 hover:bg-white hover:text-neutral-800',
                  )}
                >
                  {entry.label}
                  {entry.count > 0 ? (
                    <span
                      className={cn(
                        'min-w-[1rem] rounded-full px-1 text-center text-[10px] tabular-nums',
                        active ? 'bg-white/25' : 'bg-sky-500 text-white',
                      )}
                    >
                      {entry.count > 99 ? '99+' : entry.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={markingAll || unreadBadge <= 0}
            onClick={() => void onMarkAllRead()}
            className="inline-grid size-8 shrink-0 place-items-center rounded-lg text-neutral-500 transition hover:bg-white hover:text-neutral-800 disabled:opacity-40"
            aria-label={t('notifications.markAllRead')}
            title={t('notifications.markAllRead')}
          >
            <CheckCheck className="size-4" aria-hidden />
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
