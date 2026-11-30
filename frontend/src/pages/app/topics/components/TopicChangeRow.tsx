import { ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SourceAvatar } from '@/components/sources/SourceAvatar';
import { formatDevelopmentListTime } from '@/lib/datetime';
import { metricDisplayValue } from '@/lib/metricDisplay';
import { openExternalUrl } from '@/lib/openExternalUrl';
import { cn } from '@/lib/cn';
import { monitorFeedItemPath } from '@/pages/app/topics/paths';
import {
  DevelopmentEvidenceImages,
  type DevelopmentEvidenceImage,
} from '@/components/monitors/DevelopmentEvidenceImages';

type PrimaryEvidence = {
  feedItemId: string;
  title: string;
  link: string;
};

type Props = {
  title: string;
  summary: string;
  timelineAt: string;
  /** Latest substantive update; show "updated" when later than primary stamp */
  lastMeaningfulAt?: string | null;
  showSubstantiveUpdate?: boolean;
  timePrecision?: 'instant' | 'day';
  timeZone: string;
  sourceName: string;
  sourceAvatarUrl?: string | null;
  structuredFact?: Record<string, unknown> | null;
  href: string;
  monitorId: string;
  developmentId: string;
  primaryEvidence?: PrimaryEvidence | null;
  evidenceImages?: DevelopmentEvidenceImage[];
  extraEvidenceCount: number;
};

function factKind(fact: Record<string, unknown> | null | undefined): string {
  return String(fact?.kind ?? '').trim();
}

export function developmentFactLine(fact: Record<string, unknown> | null | undefined): string | null {
  const kind = factKind(fact);
  if (!fact) return null;
  if (kind === 'quote' && fact.quote) return `“${String(fact.quote)}”`;
  if (kind === 'metric' && fact.value) {
    const metric = String(fact.metric ?? '').trim();
    const value = metricDisplayValue(fact.value, fact.unit);
    return metric ? `${metric} ${value}` : value;
  }
  if (kind === 'release') {
    const extra = [fact.version, fact.price, fact.availability].filter(Boolean).map(String);
    if (!extra.length) return null;
    const product = String(fact.product ?? '').trim();
    return [product, ...extra].filter(Boolean).join(' · ');
  }
  if (kind === 'location_event' && fact.action) {
    return [fact.actor, fact.action, fact.location, fact.status].filter(Boolean).map(String).join(' · ');
  }
  if (kind === 'policy') {
    const line = [fact.issuer, fact.instrument, fact.stage].filter(Boolean).map(String).join(' · ');
    return line || null;
  }
  if (kind === 'state_change' && fact.to) {
    const from = fact.from ? `${String(fact.from)} → ` : '';
    const entity = fact.entity ? `${String(fact.entity)} ` : '';
    return `${entity}${from}${String(fact.to)}`;
  }
  return null;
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

export function TopicChangeRow({
  title,
  summary,
  timelineAt,
  lastMeaningfulAt = null,
  showSubstantiveUpdate = false,
  timePrecision = 'instant',
  timeZone,
  sourceName,
  sourceAvatarUrl = null,
  structuredFact,
  href,
  monitorId,
  developmentId,
  primaryEvidence,
  evidenceImages = [],
  extraEvidenceCount,
}: Props) {
  const { t } = useTranslation();
  const started = formatDevelopmentListTime(timelineAt, timeZone, timePrecision);
  const updated =
    showSubstantiveUpdate && lastMeaningfulAt
      ? formatDevelopmentListTime(lastMeaningfulAt, timeZone, 'instant')
      : null;
  /** Substantive update: primary activity time; story start becomes "started …" */
  const showUpdatePrimary = Boolean(updated?.display && lastMeaningfulAt);
  const startedLabel = started.display;
  const quote = quoteText(structuredFact, title);
  const prose = summary.trim();
  const summaryLine = prose && prose !== title.trim() ? prose : '';
  const evidenceTitle = primaryEvidence?.title.trim() ?? '';
  const evidenceLink = primaryEvidence?.link.trim() ?? '';
  const resolvedSource = sourceName.trim();
  const hasEvidenceBody = Boolean(primaryEvidence && (evidenceTitle || evidenceLink || quote));
  const showEvidence = hasEvidenceBody || Boolean(resolvedSource);
  const evidenceHref =
    primaryEvidence && monitorId
      ? monitorFeedItemPath(monitorId, primaryEvidence.feedItemId, { developmentId })
      : '';

  return (
    <article className="relative border-b border-neutral-100 py-5 pl-6">
      <span
        className="absolute left-0 top-7 size-2 -translate-x-1/2 rounded-full bg-neutral-900 ring-2 ring-white"
        aria-hidden
      />
      <Link
        to={href}
        className="block text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
      >
        {showUpdatePrimary || startedLabel ? (
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[12px] leading-5 text-neutral-500">
            {showUpdatePrimary && lastMeaningfulAt && updated ? (
              <time
                dateTime={lastMeaningfulAt}
                title={updated.absolute}
                className="tabular-nums text-neutral-800"
              >
                {updated.display}
              </time>
            ) : null}
            {showUpdatePrimary && startedLabel ? (
              <time
                dateTime={timelineAt}
                title={started.absolute}
                className="tabular-nums text-neutral-400"
              >
                {t('monitors.developmentStartedOn', { date: startedLabel })}
              </time>
            ) : null}
            {!showUpdatePrimary && startedLabel ? (
              <time dateTime={timelineAt} title={started.absolute} className="tabular-nums">
                {startedLabel}
              </time>
            ) : null}
          </div>
        ) : null}
        <div
          className={cn(
            'flex items-start gap-3',
            showUpdatePrimary || startedLabel ? 'mt-2' : null,
          )}
        >
          <div className="min-w-0 flex-1">
            <span className="block text-[17px] font-semibold leading-snug text-neutral-900">{title}</span>
            {summaryLine ? (
              <span className="mt-2 block line-clamp-3 text-[14px] leading-7 text-neutral-700">
                {summaryLine}
              </span>
            ) : null}
          </div>
          <DevelopmentEvidenceImages images={evidenceImages} layout="aside" className="mt-0" />
        </div>
      </Link>
      {showEvidence ? (
        <div className="mt-3 rounded-lg bg-neutral-100 px-3.5 py-3">
          <div className="flex items-center justify-between gap-3 text-[12px] leading-5">
            <div className="flex min-w-0 items-center gap-1.5">
              {resolvedSource ? (
                <>
                  <SourceAvatar name={resolvedSource} avatarUrl={sourceAvatarUrl} size="xs" />
                  <span className="truncate text-neutral-600">{resolvedSource}</span>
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
          ) : null}
          {quote ? (
            <p className="mt-2 line-clamp-2 font-serif text-[15px] italic leading-7 text-neutral-800">
              “{quote}”
            </p>
          ) : null}
          {extraEvidenceCount > 0 && href ? (
            <Link
              to={href}
              className="mt-2 inline-block text-[12px] leading-5 text-neutral-600 hover:text-neutral-900"
            >
              {t('topic.moreEvidence', { count: extraEvidenceCount })}
            </Link>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
