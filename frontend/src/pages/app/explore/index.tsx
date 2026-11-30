import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { listOfficialCatalog, subscribeMonitor } from '@/api/monitors';
import type { OfficialCatalogItem, PublicMonitorCategory } from '@/types/models';
import { useAuthStore } from '@/stores/authStore';
import { useGuestAuthDialogStore } from '@/stores/guestAuthDialogStore';
import { useMonitorWorkspaceStore } from '@/stores/monitorWorkspaceStore';
import { toast } from '@/stores/useToastStore';
import { PUBLIC_CATEGORY_KEYS, PUBLIC_CATEGORY_ORDER } from '@/pages/public/discover/constants';
import { ExploreCatalogCard } from './components/ExploreCatalogCard';
import { cn } from '@/lib/cn';

type CategoryFilter = 'all' | PublicMonitorCategory;

export function ExplorePage() {
  const { t } = useTranslation();
  const token = useAuthStore((s) => s.token);
  const requireGuestAuth = useGuestAuthDialogStore((s) => s.requireGuestAuth);
  const bumpTopicList = useMonitorWorkspaceStore((s) => s.bumpTopicList);
  const [items, setItems] = useState<OfficialCatalogItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [subscribingId, setSubscribingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const rows = await listOfficialCatalog();
      setItems(rows);
    } catch (e) {
      setItems([]);
      setError(e instanceof Error ? e.message : t('explore.loadFailed'));
    }
  }, [t]);

  // Refetch on token change (login/logout) for subscribed state
  useEffect(() => {
    void load();
  }, [load, token]);

  const visible = useMemo(() => {
    if (!items) return [];
    if (category === 'all') return items;
    return items.filter((row) => row.publicCategory === category);
  }, [items, category]);

  async function onSubscribe(row: OfficialCatalogItem) {
    if (row.subscribed || subscribingId) return;
    if (!useAuthStore.getState().token) {
      requireGuestAuth({ onSuccess: () => onSubscribe(row) });
      return;
    }
    setSubscribingId(row.id);
    try {
      const sub = await subscribeMonitor(row.id);
      setItems((prev) =>
        prev
          ? prev.map((item) =>
              item.id === row.id
                ? {
                    ...item,
                    subscribed: true,
                    subscribedAt: sub.subscribedAt,
                    subscriptionMuted: sub.muted,
                  }
                : item,
            )
          : prev,
      );
      bumpTopicList();
      toast.success(t('monitors.official.subscribed'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('monitors.official.subscribeFailed'));
    } finally {
      setSubscribingId(null);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-ark-bg text-ark-text">
      <div className="shrink-0 border-b border-ark-border px-5 pb-4 pt-6 sm:px-8 sm:pt-8">
        <div className="mx-auto w-full max-w-5xl">
          <h1 className="text-[20px] font-semibold tracking-tight">{t('explore.title')}</h1>
          <p className="mt-1 text-[13px] text-ark-muted">{t('explore.subtitle')}</p>
          <div
            className="mt-4 flex flex-wrap gap-1.5"
            role="tablist"
            aria-label={t('explore.categoryFilter')}
          >
            <CategoryChip
              active={category === 'all'}
              label={t('explore.categoryAll')}
              onClick={() => setCategory('all')}
            />
            {PUBLIC_CATEGORY_ORDER.map((id) => (
              <CategoryChip
                key={id}
                active={category === id}
                label={t(PUBLIC_CATEGORY_KEYS[id])}
                onClick={() => setCategory(id)}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl px-5 py-5 sm:px-8 sm:py-6">
          {items === null ? (
            <CatalogSkeleton />
          ) : error ? (
            <div className="rounded-2xl border border-ark-border bg-ark-surface px-4 py-8 text-center">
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
            <p className="px-1 py-10 text-center text-[13px] text-ark-muted">{t('explore.empty')}</p>
          ) : (
            <ul className="m-0 grid list-none gap-5 p-0 sm:grid-cols-2">
              {visible.map((row) => (
                <li key={row.id}>
                  <ExploreCatalogCard
                    item={row}
                    subscribing={subscribingId === row.id}
                    onSubscribe={() => void onSubscribe(row)}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function CategoryChip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        'rounded-full px-3 py-1 text-[12px] transition',
        active
          ? 'bg-ark-text font-medium text-ark-bg'
          : 'bg-ark-surface text-ark-muted hover:bg-ark-surface-high hover:text-ark-text',
      )}
    >
      {label}
    </button>
  );
}

function CatalogSkeleton() {
  return (
    <ul className="m-0 grid list-none gap-5 p-0 sm:grid-cols-2" aria-busy="true">
      {Array.from({ length: 4 }).map((_, i) => (
        <li
          key={i}
          className="animate-pulse overflow-hidden rounded-2xl border border-ark-border bg-ark-surface"
        >
          <div className="aspect-[32/9] bg-neutral-100" />
          <div className="space-y-2 px-4 py-3.5">
            <div className="h-4 w-3/4 rounded bg-neutral-100" />
            <div className="h-3 w-full rounded bg-neutral-100" />
            <div className="h-3 w-5/6 rounded bg-neutral-100" />
            <div className="pt-2">
              <div className="h-8 w-20 rounded-full bg-neutral-100" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
