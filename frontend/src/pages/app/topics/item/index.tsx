import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getFeedItem, type FeedItemDetail } from '@/api/feedItems';
import { TopicArticleSkeleton } from '@/components/layout/PageContentSkeleton';
import { SocialContentRoleBadge } from '@/components/feed/SocialContentRoleBadge';
import { SourceAvatar } from '@/components/sources/SourceAvatar';
import { Button } from '@/components/ui';
import { useFeedItemTranslation } from '@/hooks/useFeedItemTranslation';
import { formatDevelopmentListTime, normalizeUserTimeZone } from '@/lib/datetime';
import { openExternalUrl } from '@/lib/openExternalUrl';
import {
  monitorDevelopmentPath,
  monitorOverviewPath,
} from '@/pages/app/topics/paths';
import { useAuthStore } from '@/stores/authStore';

export function TopicFeedItemPage() {
  const { id: topicIdParam = '', itemId = '' } = useParams<{ id?: string; itemId: string }>();
  const [searchParams] = useSearchParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const tz = useAuthStore((s) => normalizeUserTimeZone(s.user?.timeZone));
  const developmentId = (searchParams.get('developmentId') ?? '').trim() || null;
  const [item, setItem] = useState<FeedItemDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const topicId = topicIdParam.trim() || item?.monitorId || '';

  useEffect(() => {
    if (!itemId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setItem(null);
    void getFeedItem(itemId, topicIdParam.trim() || null)
      .then((res) => {
        if (!cancelled) setItem(res);
      })
      .catch(() => {
        if (!cancelled) setError(t('feed.readerLoadFailed'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [itemId, topicIdParam, t]);

  const { showTranslation, translating, toggleTranslation, resolveTitle, resolveSummary } =
    useFeedItemTranslation(itemId);

  const displayTitle = item ? resolveTitle(item.title) : '';
  const displaySummary = item ? resolveSummary(item.summary?.trim() ?? '') : '';
  const header = item ? formatDevelopmentListTime(item.publishedAt, tz) : null;
  const resolvedMonitorId = topicId || item?.monitorId || null;

  const backToDevelopment =
    developmentId && resolvedMonitorId
      ? monitorDevelopmentPath(resolvedMonitorId, developmentId)
      : null;
  const backToTopic = resolvedMonitorId ? monitorOverviewPath(resolvedMonitorId) : '/app/home';
  const skeletonBack = backToDevelopment || backToTopic;
  const skeletonBackLabel = backToDevelopment
    ? t('monitors.backToDevelopment')
    : resolvedMonitorId
      ? t('monitors.backToTopic')
      : t('nav.home');

  if (loading && !item) {
    return <TopicArticleSkeleton backTo={skeletonBack} backLabel={skeletonBackLabel} />;
  }

  if (error || !item) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-start justify-center gap-4 bg-white px-6">
        <p className="text-[14px] text-red-600">{error || t('common.loadFailed')}</p>
        <button
          type="button"
          onClick={() => navigate(backToDevelopment || backToTopic)}
          className="text-[13px] text-neutral-500 underline-offset-4 hover:underline"
        >
          {backToDevelopment ? t('monitors.backToDevelopment') : t('monitors.backToTopic')}
        </button>
      </div>
    );
  }

  return (
    <div className="page-content-enter min-h-0 flex-1 overflow-y-auto bg-white">
      <div className="mx-auto w-full max-w-3xl px-5 pb-16 sm:px-8">
        <header className="flex items-center gap-4 border-b border-neutral-200 py-4">
          <Link
            to={backToDevelopment || backToTopic}
            className="inline-flex items-center gap-2 text-[13px] text-neutral-500 hover:text-neutral-900"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {backToDevelopment ? t('monitors.backToDevelopment') : t('monitors.backToTopic')}
          </Link>
          {item.monitorTitle ? (
            <span className="truncate text-[13px] text-neutral-400">{item.monitorTitle}</span>
          ) : null}
        </header>

        <article className="py-8">
          <div className="flex min-w-0 items-center gap-2 text-[13px] text-neutral-500">
            <SourceAvatar
              name={item.sourceDisplayName}
              avatarUrl={item.sourceAvatarUrl}
              size="sm"
              className="!h-5 !min-h-5 !min-w-5 !w-5 !text-[9px]"
            />
            <span className="font-medium">{item.sourceDisplayName}</span>
            <SocialContentRoleBadge contentRole={item.social?.contentRole} />
            {header ? (
              <>
                <span className="text-neutral-300">·</span>
                <span className="tabular-nums text-neutral-400">{header.display}</span>
              </>
            ) : null}
          </div>

          <h1 className="mt-4 text-[clamp(1.55rem,2.8vw,2.2rem)] font-semibold leading-[1.15] tracking-[-0.03em] text-neutral-900 [overflow-wrap:anywhere]">
            {displayTitle}
          </h1>

          {displaySummary ? (
            <div className="mt-5 rounded-2xl bg-neutral-50 px-4 py-4">
              <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-neutral-600 [overflow-wrap:anywhere]">
                {displaySummary}
              </p>
            </div>
          ) : (
            <p className="mt-5 text-[14px] text-neutral-400">{t('feed.readerNoSummary')}</p>
          )}

          <div className="mt-6 flex flex-wrap gap-2">
            {item.link ? (
              <Button type="button" variant="outline" size="sm" onClick={() => void openExternalUrl(item.link!)}>
                {t('notifications.openSource')}
              </Button>
            ) : null}
            <Button type="button" variant="outline" size="sm" disabled={translating} onClick={() => void toggleTranslation()}>
              {translating
                ? t('feed.translating')
                : showTranslation
                  ? t('feed.showOriginal')
                  : t('feed.toggleOriginalTranslation')}
            </Button>
          </div>
        </article>
      </div>
    </div>
  );
}
