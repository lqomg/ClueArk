import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getFeedItem } from '@/api/feedItems';
import { FeedItemTitleButton } from '@/components/feed/FeedItemTitleButton';
import { SourceAvatar } from '@/components/sources/SourceAvatar';
import { cn } from '@/lib/cn';

type Props = {
  feedItemId: string;
  monitorId: string;
  developmentId?: string | null;
  className?: string;
  /** When true, show the feed item summary under the title (notification detail). */
  showSummary?: boolean;
  /** Narrow row: source and two-line title only. */
  compact?: boolean;
};

type LoadState = 'loading' | 'ready' | 'unavailable';

/**
 * Source list item: lazy title/source; skeleton while loading, unavailable fallback.
 */
export function DevelopmentEvidenceLink({
  feedItemId,
  monitorId,
  developmentId = null,
  className,
  showSummary = false,
  compact = false,
}: Props) {
  const { t } = useTranslation();
  const [state, setState] = useState<LoadState>('loading');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [sourceAvatarUrl, setSourceAvatarUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setState('loading');
    setTitle('');
    setSummary('');
    setSourceName('');
    setSourceAvatarUrl(null);
    void getFeedItem(feedItemId, monitorId)
      .then((item) => {
        if (cancelled) return;
        const next = item.title?.trim();
        setSummary(item.summary?.trim() ?? '');
        setSourceName(String(item.sourceDisplayName ?? '').trim());
        setSourceAvatarUrl(item.sourceAvatarUrl ?? null);
        if (next) {
          setTitle(next);
          setState('ready');
          return;
        }
        setState('unavailable');
      })
      .catch(() => {
        if (cancelled) return;
        setState('unavailable');
      });
    return () => {
      cancelled = true;
    };
  }, [feedItemId, monitorId]);

  if (state === 'loading') {
    return (
      <div
        className={cn('flex min-h-[1.25rem] flex-col gap-1.5', className)}
        aria-busy="true"
        aria-live="polite"
      >
        <span className="sr-only">{t('common.loading')}</span>
        <div className="flex items-center gap-1.5">
          <div className="size-4 animate-pulse rounded-full bg-ark-surface-high/60" />
          <div className="h-2.5 w-20 animate-pulse rounded bg-ark-surface-high/45" />
        </div>
        <div className="h-3.5 w-[72%] max-w-md animate-pulse rounded bg-ark-surface-high/60" />
        {showSummary ? (
          <div className="h-3 w-[88%] max-w-lg animate-pulse rounded bg-ark-surface-high/40" />
        ) : null}
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      {sourceName ? (
        <div className="flex items-center gap-1.5">
          <SourceAvatar name={sourceName} avatarUrl={sourceAvatarUrl} size="xs" />
          <span className="truncate text-[11px] text-ark-muted">{sourceName}</span>
        </div>
      ) : null}
      <FeedItemTitleButton
        feedItemId={feedItemId}
        monitorId={monitorId}
        developmentId={developmentId}
        title={state === 'ready' ? title : t('monitors.developments.evidenceUnavailable')}
        className={cn(
          'text-left text-sm leading-snug text-neutral-800 hover:underline [overflow-wrap:anywhere]',
          compact && 'line-clamp-2',
          state === 'unavailable' && 'text-neutral-400 hover:text-neutral-800',
        )}
      />
      {showSummary && summary ? (
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-ark-muted line-clamp-3 [overflow-wrap:anywhere]">
          {summary}
        </p>
      ) : null}
    </div>
  );
}
