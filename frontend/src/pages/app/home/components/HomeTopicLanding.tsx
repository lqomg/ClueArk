import { useEffect, useRef } from 'react';
import { MessageCircle, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type {
  HomeFeedDutyReport,
  HomeFeedItem,
  HomeFeedTab,
  MorningBriefingResponse,
} from '@/types/models';
import { DevelopmentCard } from '@/components/monitors/DevelopmentCard';
import { cn } from '@/lib/cn';
import { relTimeIso } from '@/lib/datetime';
import { HomeMorningBriefing } from './HomeMorningBriefing';

type Props = {
  tab: HomeFeedTab;
  items: HomeFeedItem[];
  briefing: MorningBriefingResponse | null;
  briefingLoaded: boolean;
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  timeZone: string;
  readableMonitorCount: number;
  dutyReport: HomeFeedDutyReport | null;
  showCreateHint: boolean;
  isGuest: boolean;
  onTabChange: (tab: HomeFeedTab) => void;
  onRetry: () => void;
  onLoadMore: () => void;
  onOpenHeng: () => void;
};

export function HomeTopicLanding({
  tab,
  items,
  briefing,
  briefingLoaded,
  loading,
  loadingMore,
  hasMore,
  error,
  timeZone,
  readableMonitorCount,
  dutyReport,
  showCreateHint,
  isGuest,
  onTabChange,
  onRetry,
  onLoadMore,
  onOpenHeng,
}: Props) {
  const { t } = useTranslation();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const isBriefing = tab === 'briefing';

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [tab]);

  useEffect(() => {
    if (isBriefing) return;
    const node = sentinelRef.current;
    const root = scrollRef.current;
    if (!node || !root || !hasMore || loading) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onLoadMore();
      },
      { root, rootMargin: '240px', threshold: 0 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, isBriefing, loading, onLoadMore, items.length]);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-ark-bg text-ark-text">
      <div className="shrink-0 px-6 pt-14 sm:px-8 sm:pt-16">
        <div className="mx-auto w-full max-w-2xl">
          <div
            className="flex items-end gap-5"
            role="tablist"
            aria-label={`${t('home.tabBriefing')} / ${t('home.tabSubscribed')} / ${t('home.tabRecommended')}`}
          >
            {(
              [
                ['briefing', 'home.tabBriefing'],
                ['subscribed', 'home.tabSubscribed'],
                ['recommended', 'home.tabRecommended'],
              ] as const
            ).map(([id, labelKey]) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onTabChange(id)}
                  className={cn(
                    'border-b pb-1 text-[14px] leading-none transition-colors',
                    active
                      ? 'border-ark-text font-semibold text-ark-text'
                      : 'border-transparent font-normal text-ark-muted hover:text-ark-text',
                  )}
                >
                  {t(labelKey)}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <div className="px-6 pb-32 pt-6 sm:px-8">
          <main className="mx-auto w-full min-w-0 max-w-2xl">
            {error ? (
              <div
                className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50/80 px-4 py-3 text-[13px] text-red-700"
                role="alert"
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex items-center gap-1.5 font-medium underline-offset-4 hover:underline"
                >
                  <RefreshCw className="size-3.5" aria-hidden />
                  {t('common.refreshing')}
                </button>
              </div>
            ) : null}

            {isBriefing ? (
              <HomeMorningBriefing
                data={briefing}
                loading={loading && !briefingLoaded}
                timeZone={timeZone}
                onOpenHeng={onOpenHeng}
                onGoFollowing={() => onTabChange('subscribed')}
                isGuest={isGuest}
              />
            ) : (
              <section aria-busy={loading}>
                {loading ? (
                  <div className="space-y-8">
                    {Array.from({ length: 4 }, (_, i) => (
                      <div key={i} className="space-y-3 py-2">
                        <div className="h-3 w-24 animate-pulse rounded bg-neutral-100" />
                        <div className="h-5 w-[80%] animate-pulse rounded bg-neutral-100" />
                        <div className="h-4 w-full animate-pulse rounded bg-neutral-100" />
                      </div>
                    ))}
                  </div>
                ) : items.length ? (
                  <>
                    <div>
                      {items.map((item) => (
                        <DevelopmentCard
                          key={`${tab}:${item.id}`}
                          item={toCard(item)}
                          timeZone={timeZone}
                          density="compact"
                        />
                      ))}
                    </div>
                    <div ref={sentinelRef} className="h-8" aria-hidden />
                    {loadingMore ? (
                      <p className="py-4 text-center text-[12px] text-neutral-400">
                        {t('common.loading')}
                      </p>
                    ) : null}
                    {!hasMore ? (
                      <p className="py-4 text-center text-[12px] text-neutral-300">
                        {t('home.feedEnd')}
                      </p>
                    ) : null}
                  </>
                ) : tab === 'subscribed' && readableMonitorCount > 0 ? (
                  <div className="py-16">
                    <p className="text-[17px] font-medium text-neutral-900">
                      {t('home.dutyEmptyTitle')}
                    </p>
                    <p className="mt-3 max-w-md text-[14px] leading-relaxed text-neutral-400">
                      {formatDutyBody(t, timeZone, dutyReport, readableMonitorCount)}
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenHeng()}
                      className="mt-8 inline-flex items-center gap-2 text-[13px] font-medium text-neutral-500 transition hover:text-neutral-900"
                    >
                      <MessageCircle className="size-4" aria-hidden />
                      {t('home.createTopic')}
                    </button>
                  </div>
                ) : tab === 'subscribed' ? (
                  <div className="py-16">
                    <p className="text-[17px] font-medium text-neutral-900">
                      {t('home.feedEmptyTitle')}
                    </p>
                    <p className="mt-3 max-w-sm text-[14px] leading-relaxed text-neutral-400">
                      {t('home.feedEmptyBody')}
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenHeng()}
                      className="btn-primary mt-8 inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-medium"
                    >
                      <MessageCircle className="size-4" aria-hidden />
                      {t('home.createTopic')}
                    </button>
                  </div>
                ) : (
                  <div className="py-16">
                    <p className="text-[17px] font-medium text-neutral-900">
                      {t('home.recommendedEmptyTitle')}
                    </p>
                    <p className="mt-3 max-w-sm text-[14px] leading-relaxed text-neutral-400">
                      {t('home.recommendedEmptyBody')}
                    </p>
                  </div>
                )}
              </section>
            )}

            {showCreateHint && tab === 'subscribed' && items.length > 0 ? (
              <button
                type="button"
                onClick={() => onOpenHeng()}
                className="mt-10 inline-flex items-center gap-2 text-[13px] font-medium text-neutral-500 transition hover:text-neutral-900"
              >
                <MessageCircle className="size-4" aria-hidden />
                {t('home.createTopic')}
              </button>
            ) : null}
          </main>
        </div>
      </div>
    </div>
  );
}

function formatDutyBody(
  t: (key: string, opts?: Record<string, unknown>) => string,
  timeZone: string,
  dutyReport: HomeFeedDutyReport | null,
  fallbackCount: number,
): string {
  const count = dutyReport?.monitorCount ?? fallbackCount;
  const sources = dutyReport?.sourceCount ?? 0;
  const parts: string[] = [];
  if (dutyReport?.lastPatrolAt) {
    parts.push(t('home.dutyPatrolled', { time: relTimeIso(dutyReport.lastPatrolAt, timeZone) }));
  }
  parts.push(t('home.dutyWatching', { count, sources }));
  if (dutyReport?.showFilterLine) {
    parts.push(t('home.dutyFiltered', { count: dutyReport.dropCount }));
  } else if (dutyReport && dutyReport.reviewedCount === 0) {
    parts.push(t('home.dutyQuiet'));
  }
  return parts.join(' · ');
}

function toCard(item: HomeFeedItem) {
  return {
    id: item.id,
    monitorId: item.monitorId,
    monitorTitle: item.monitorTitle,
    title: item.title,
    summary: item.summary,
    whyItMatters: item.whyItMatters,
    watchNext: item.watchNext,
    structuredFact: item.structuredFact,
    severity: item.severity,
    timelineAt: item.occurredAt || item.timelineAt,
    lastMeaningfulAt: item.lastMeaningfulAt ?? null,
    timePrecision: item.timePrecision,
    evidenceCount: item.evidenceCount,
    sourceCount: item.sourceCount,
    unread: item.unread,
    sourceName:
      item.primarySourceDisplayName ||
      item.sourcePreviews?.[0]?.displayName ||
      '',
    sourceAvatarUrl: item.primarySourceAvatarUrl ?? item.sourcePreviews?.[0]?.avatarUrl ?? null,
    primaryEvidence: item.primaryEvidence ?? null,
    evidenceImages: item.evidenceImages ?? [],
  };
}
