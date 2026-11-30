import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { listMonitors } from '@/api/monitors';
import type { MonitorWithListMetrics } from '@/types/models';
import { useMonitorWorkspaceStore } from '@/stores/monitorWorkspaceStore';
import { MyTopicRow } from './components/MyTopicRow';
import { cn } from '@/lib/cn';

type MyTopicsTab = 'owned' | 'subscribed';

export function MyTopicsPage() {
  const { t } = useTranslation();
  const topicListEpoch = useMonitorWorkspaceStore((s) => s.topicListEpoch);
  const [items, setItems] = useState<MonitorWithListMetrics[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<MyTopicsTab>('owned');
  const didAutoTab = useRef(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const rows = await listMonitors('?recentHours=24');
      setItems(rows);
    } catch (e) {
      setItems([]);
      setError(e instanceof Error ? e.message : t('myTopics.loadFailed'));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load, topicListEpoch]);

  const { owned, subscribed } = useMemo(() => {
    const list = items ?? [];
    return {
      owned: list.filter((m) => !m.isOfficial),
      subscribed: list.filter((m) => Boolean(m.isOfficial)),
    };
  }, [items]);

  // First visit only: when owned empty but has subs, default to "My subscriptions"
  useEffect(() => {
    if (items === null || didAutoTab.current) return;
    didAutoTab.current = true;
    if (owned.length === 0 && subscribed.length > 0) setTab('subscribed');
  }, [items, owned.length, subscribed.length]);

  const visible = tab === 'owned' ? owned : subscribed;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-ark-bg text-ark-text">
      <div className="shrink-0 px-6 pt-14 sm:px-8 sm:pt-16">
        <div className="mx-auto w-full max-w-3xl">
          <div
            className="flex items-end gap-5"
            role="tablist"
            aria-label={t('myTopics.title')}
          >
            {(
              [
                ['owned', 'myTopics.owned', owned.length],
                ['subscribed', 'myTopics.subscribed', subscribed.length],
              ] as const
            ).map(([id, labelKey, count]) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(id)}
                  className={cn(
                    'border-b pb-1 text-[14px] leading-none transition-colors',
                    active
                      ? 'border-ark-text font-semibold text-ark-text'
                      : 'border-transparent font-normal text-ark-muted hover:text-ark-text',
                  )}
                >
                  {t(labelKey)}
                  <span
                    className={cn(
                      'ml-1.5 tabular-nums',
                      active ? 'text-ark-muted' : 'text-neutral-400',
                    )}
                  >
                    {items === null ? '–' : count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-6 pb-8 pt-6 sm:px-8">
          {items === null ? (
            <ListSkeleton />
          ) : error ? (
            <div className="px-1 py-10 text-center">
              <p className="text-[13px] text-ark-muted">{error}</p>
              <button
                type="button"
                className="mt-3 text-[13px] font-medium text-ark-text underline-offset-2 hover:underline"
                onClick={() => void load()}
              >
                {t('workspace.retry')}
              </button>
            </div>
          ) : visible.length === 0 ? (
            <EmptyState tab={tab} />
          ) : (
            <ul className="m-0 list-none p-0">
              {visible.map((item) => (
                <li key={item.id}>
                  <MyTopicRow item={item} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyState({ tab }: { tab: MyTopicsTab }) {
  const { t } = useTranslation();
  const isOwned = tab === 'owned';
  return (
    <div className="px-1 py-12 text-center">
      <p className="text-[13px] text-ark-muted">
        {isOwned ? t('myTopics.ownedEmpty') : t('myTopics.subscribedEmpty')}
      </p>
      <Link
        to={isOwned ? '/app/chats' : '/app/explore'}
        className="mt-3 inline-block text-[13px] font-medium text-ark-text underline-offset-2 hover:underline"
      >
        {isOwned ? t('myTopics.createWithHeng') : t('myTopics.browseOfficial')}
      </Link>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div aria-busy="true">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="animate-pulse py-3.5">
          <div className="flex items-start gap-3">
            <div className="size-10 rounded-lg bg-neutral-100" />
            <div className="min-w-0 flex-1 space-y-2 pt-0.5">
              <div className="h-3.5 w-1/2 rounded bg-neutral-100" />
              <div className="h-3 w-4/5 rounded bg-neutral-100" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
