import { ArrowUpRight, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SourceAvatar } from '@/components/sources/SourceAvatar';
import { formatDevelopmentListTime } from '@/lib/datetime';
import { metricDisplayValue } from '@/lib/metricDisplay';
import { openExternalUrl } from '@/lib/openExternalUrl';
import { cn } from '@/lib/cn';
import { monitorFeedItemPath } from '@/pages/app/topics/paths';
import { developmentHasSubstantiveUpdate } from '@/pages/app/topics/topicTimeline.util';
import {
  DevelopmentEvidenceImages,
  type DevelopmentEvidenceImage,
} from '@/components/monitors/DevelopmentEvidenceImages';

export type DevelopmentCardModel = {
  id: string;
  monitorId?: string;
  monitorTitle?: string;
  title: string;
  summary: string;
  whyItMatters?: string;
  watchNext?: string;
  structuredFact?: Record<string, unknown> | null;
  severity?: string;
  timelineAt: string;
  /** Latest substantive activity; when later than timelineAt, primary time uses it; story start becomes "started at" */
  lastMeaningfulAt?: string | null;
  timePrecision?: 'instant' | 'day';
  evidenceCount?: number;
  sourceCount?: number;
  unread?: boolean;
  sourceName?: string;
  sourceAvatarUrl?: string | null;
  primaryEvidence?: {
    feedItemId: string;
    title: string;
    link: string;
  } | null;
  evidenceImages?: DevelopmentEvidenceImage[];
};

type Props = {
  item: DevelopmentCardModel;
  timeZone: string;
  density?: 'expanded' | 'compact';
  onSelect?: () => void;
  href?: string;
  className?: string;
};

function factKind(fact: Record<string, unknown> | null | undefined): string {
  return String(fact?.kind ?? '').trim();
}

function compactText(value: string): string {
  return value.replace(/\s+/g, '').toLowerCase();
}

function quoteText(fact: Record<string, unknown> | null | undefined, title: string): string {
  if (factKind(fact) !== 'quote') return '';
  const quote = String(fact?.quote ?? '').trim();
  if (!quote || compactText(quote) === compactText(title)) return '';
  return quote;
}

function StructuredFactBlock({ fact }: { fact: Record<string, unknown> }) {
  const kind = factKind(fact);
  if (kind === 'quote' && fact.quote) {
    return (
      <blockquote className="mt-3 border-l-2 border-neutral-900 pl-3 text-[17px] font-medium leading-snug text-neutral-900">
        “{String(fact.quote)}”
        {Boolean(fact.speaker || fact.venue) ? (
          <footer className="mt-2 text-[12px] font-normal text-neutral-500">
            {[fact.speaker, fact.role, fact.venue].filter(Boolean).map(String).join(' · ')}
          </footer>
        ) : null}
      </blockquote>
    );
  }
  if (kind === 'metric' && fact.value) {
    return (
      <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-2">
        <div>
          <p className="text-[11px] uppercase tracking-[0.12em] text-neutral-400">
            {String(fact.metric ?? '')}
          </p>
          <p className="mt-1 text-[32px] font-semibold leading-none tracking-tight text-neutral-900">
            {metricDisplayValue(fact.value, fact.unit)}
          </p>
        </div>
      </div>
    );
  }
  if (kind === 'location_event' && fact.action) {
    return (
      <div className="mt-3 text-[15px] leading-relaxed text-neutral-800">
        {[fact.location, fact.actor, fact.action, fact.status].filter(Boolean).map(String).join(' · ')}
      </div>
    );
  }
  if (kind === 'release' && fact.product) {
    return (
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-neutral-800">
        <span className="font-semibold">{String(fact.product)}</span>
        {fact.version ? <span>{String(fact.version)}</span> : null}
        {fact.price ? <span>{String(fact.price)}</span> : null}
        {fact.availability ? <span className="text-neutral-500">{String(fact.availability)}</span> : null}
      </div>
    );
  }
  if (kind === 'policy') {
    return (
      <div className="mt-3 text-[14px] leading-relaxed text-neutral-800">
        {[fact.issuer, fact.instrument, fact.stage, fact.effectiveDate]
          .filter(Boolean)
          .map(String)
          .join(' · ')}
      </div>
    );
  }
  if (kind === 'state_change' && fact.to) {
    return (
      <div className="mt-3 text-[15px] text-neutral-800">
        {fact.entity ? <span className="font-medium">{String(fact.entity)}：</span> : null}
        {fact.from ? <span className="text-neutral-500">{String(fact.from)} → </span> : null}
        <span className="font-semibold">{String(fact.to)}</span>
      </div>
    );
  }
  return null;
}

export function DevelopmentCard({
  item,
  timeZone,
  density = 'compact',
  onSelect,
  href,
  className,
}: Props) {
  const { t } = useTranslation();
  const precision = item.timePrecision === 'day' ? 'day' : 'instant';
  const showUpdatePrimary = developmentHasSubstantiveUpdate({
    occurredAt: item.timelineAt,
    timelineAt: item.timelineAt,
    lastMeaningfulAt: item.lastMeaningfulAt,
  });
  const activityTime =
    showUpdatePrimary && item.lastMeaningfulAt
      ? formatDevelopmentListTime(item.lastMeaningfulAt, timeZone, 'instant')
      : null;
  const startedTime = formatDevelopmentListTime(item.timelineAt, timeZone, precision);
  const fact = item.structuredFact ?? null;
  const expanded = density === 'expanded';
  const link =
    href ??
    (item.monitorId
      ? `/app/topics/${encodeURIComponent(item.monitorId)}/developments/${encodeURIComponent(item.id)}`
      : undefined);
  const sourceName = String(item.sourceName ?? '').trim();
  const sourceAvatarUrl = item.sourceAvatarUrl ?? null;
  const primaryEvidence = item.primaryEvidence ?? null;
  const evidenceTitle = primaryEvidence?.title.trim() ?? '';
  const evidenceLink = primaryEvidence?.link.trim() ?? '';
  const quote = quoteText(fact, item.title);
  const hasEvidenceBody = Boolean(primaryEvidence && (evidenceTitle || evidenceLink || quote));
  const showEvidence = hasEvidenceBody || Boolean(sourceName);
  const evidenceHref =
    primaryEvidence && item.monitorId
      ? monitorFeedItemPath(item.monitorId, primaryEvidence.feedItemId, { developmentId: item.id })
      : '';
  const extraEvidenceCount = Math.max(0, (item.evidenceCount ?? 0) - (primaryEvidence ? 1 : 0));
  const summaryLine = (() => {
    const prose = String(item.whyItMatters || item.summary || '').trim();
    return prose && prose !== item.title.trim() ? prose : '';
  })();

  const topicHref = item.monitorId
    ? `/app/topics/${encodeURIComponent(item.monitorId)}`
    : undefined;

  /** Header: topic/time/unread only; sources in source row. Time like app: relative in window / ≥24h absolute; activity stamp + "started" on substantive update */
  const metaRow = (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-neutral-400">
      {item.monitorTitle ? (
        <>
          {topicHref ? (
            <Link
              to={topicHref}
              className="font-medium text-neutral-500 hover:text-neutral-900 hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              {item.monitorTitle}
            </Link>
          ) : (
            <span className="font-medium text-neutral-500">{item.monitorTitle}</span>
          )}
          <span aria-hidden>·</span>
        </>
      ) : null}
      {showUpdatePrimary && activityTime && item.lastMeaningfulAt ? (
        <>
          <time
            dateTime={item.lastMeaningfulAt}
            title={activityTime.absolute}
            className="tabular-nums text-neutral-800"
          >
            {activityTime.display}
          </time>
          {startedTime.display ? (
            <>
              <span aria-hidden>·</span>
              <time dateTime={item.timelineAt} title={startedTime.absolute} className="tabular-nums">
                {t('monitors.developmentStartedOn', { date: startedTime.display })}
              </time>
            </>
          ) : null}
        </>
      ) : (
        <time dateTime={item.timelineAt} title={startedTime.absolute}>
          {startedTime.display}
        </time>
      )}
      {item.unread ? (
        <>
          <span aria-hidden>·</span>
          <span className="font-medium text-neutral-800">{t('home.unread')}</span>
        </>
      ) : null}
    </div>
  );

  const bodyContent = (
    <>
      {expanded && fact ? <StructuredFactBlock fact={fact} /> : null}

      <div className={cn('flex items-start gap-3', expanded ? 'mt-3' : 'mt-2')}>
        <div className="min-w-0 flex-1">
          <h2
            className={cn(
              'font-semibold leading-snug tracking-[-0.01em] text-neutral-900',
              expanded ? 'text-[20px]' : 'text-[16px]',
            )}
          >
            {item.title}
          </h2>

          {!expanded && fact && factKind(fact) === 'metric' && fact.value ? (
            <p className="mt-2 text-[18px] font-semibold text-neutral-900">
              {metricDisplayValue(fact.value, fact.unit)}
            </p>
          ) : null}

          {expanded ? (
            summaryLine ? (
              <p className="mt-3 text-[14px] leading-relaxed text-neutral-600">{summaryLine}</p>
            ) : null
          ) : summaryLine && !(fact && factKind(fact) === 'quote') ? (
            <p className="mt-2 line-clamp-3 text-[14px] leading-relaxed text-neutral-500">{summaryLine}</p>
          ) : null}
        </div>
        <DevelopmentEvidenceImages
          images={item.evidenceImages ?? []}
          layout="aside"
          className="mt-0"
        />
      </div>

      {!showEvidence && (item.sourceCount || item.evidenceCount) ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-neutral-400">
          {item.sourceCount != null && item.sourceCount > 0 ? (
            <span>
              {item.sourceCount} {t('home.sources')}
            </span>
          ) : null}
          {item.evidenceCount != null && item.evidenceCount > 0 ? (
            <>
              {item.sourceCount != null && item.sourceCount > 0 ? <span aria-hidden>·</span> : null}
              <span>
                {item.evidenceCount} {t('home.evidence')}
              </span>
            </>
          ) : null}
          <span className="ml-auto inline-flex items-center gap-1 font-medium text-neutral-600">
            {t('common.view')}
            <ArrowUpRight className="size-3.5" aria-hidden />
          </span>
        </div>
      ) : null}
    </>
  );

  const evidenceBlock = showEvidence ? (
    <div className="mt-3 rounded-lg bg-neutral-100 px-3.5 py-3">
      <div className="flex items-center justify-between gap-3 text-[12px] leading-5">
        <div className="flex min-w-0 items-center gap-1.5">
          {sourceName ? (
            <>
              <SourceAvatar name={sourceName} avatarUrl={sourceAvatarUrl} size="xs" />
              <span className="truncate text-neutral-600">{sourceName}</span>
            </>
          ) : (
            <span className="text-neutral-500">{t('monitors.evidenceDrawerTitle')}</span>
          )}
        </div>
        {evidenceLink ? (
          <button
            type="button"
            className="inline-flex shrink-0 items-center gap-1 text-neutral-700 hover:text-neutral-900"
            onClick={() => void openExternalUrl(evidenceLink)}
          >
            {t('topic.originalLink')}
            <ExternalLink className="size-3" aria-hidden />
          </button>
        ) : null}
      </div>
      {evidenceTitle && evidenceHref ? (
        <Link
          to={evidenceHref}
          className={cn(
            'mt-2 block line-clamp-2 text-[14px] leading-6 text-neutral-900 hover:underline',
            'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900',
          )}
        >
          {evidenceTitle}
        </Link>
      ) : evidenceTitle ? (
        <p className="mt-2 line-clamp-2 text-[14px] leading-6 text-neutral-900">{evidenceTitle}</p>
      ) : null}
      {quote ? (
        <p className="mt-2 line-clamp-2 font-serif text-[15px] italic leading-7 text-neutral-800">
          “{quote}”
        </p>
      ) : null}
      {extraEvidenceCount > 0 && link ? (
        <Link
          to={link}
          className="mt-2 inline-block text-[12px] leading-5 text-neutral-600 hover:text-neutral-900"
        >
          {t('topic.moreEvidence', { count: extraEvidenceCount })}
        </Link>
      ) : null}
    </div>
  ) : null;

  const shellClass = cn(
    'w-full text-left transition',
    expanded
      ? 'rounded-2xl border border-neutral-200 bg-white px-5 py-5 shadow-[0_1px_0_rgba(0,0,0,0.03)]'
      : 'border-b border-neutral-100 py-5',
    className,
  );

  if (onSelect) {
    return (
      <article className={shellClass}>
        {metaRow}
        <button type="button" onClick={onSelect} className="mt-2 block w-full text-left">
          {bodyContent}
        </button>
        {evidenceBlock}
      </article>
    );
  }

  return (
    <article className={shellClass}>
      {metaRow}
      {link ? (
        <Link
          to={link}
          className="mt-2 block text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
        >
          {bodyContent}
        </Link>
      ) : (
        <div className="mt-2">{bodyContent}</div>
      )}
      {evidenceBlock}
    </article>
  );
}
