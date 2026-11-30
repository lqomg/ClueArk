import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { MonitorDevelopment } from '@/types/models';
import { SourceAvatar } from '@/components/sources/SourceAvatar';
import { DevelopmentEvidenceLink } from '@/components/monitors/DevelopmentEvidenceLink';
import { cn } from '@/lib/cn';
import { monitorFeedItemPath } from '@/pages/app/topics/paths';
import { DevelopmentEvidenceImages } from '@/components/monitors/DevelopmentEvidenceImages';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(utc);
dayjs.extend(timezone);

type Props = {
  monitorId: string;
  development: MonitorDevelopment;
  timeZone: string;
  focusFeedItemId?: string | null;
  /** reading: body. evidence: source article for this item. */
  part?: 'reading' | 'evidence';
};

function formatWhen(iso: string, tz: string, precision: 'instant' | 'day' = 'instant'): string {
  const d = dayjs(iso).tz(tz);
  if (!d.isValid()) return '';
  if (precision === 'day') return d.format('M/D');
  return `${d.format('M/D')} ${d.format('HH:mm')}`;
}

export function DevelopmentDetailView({
  monitorId,
  development,
  timeZone,
  focusFeedItemId = null,
  part = 'reading',
}: Props) {
  const { t } = useTranslation();
  const focusRef = useRef<HTMLLIElement | null>(null);
  const evidenceIds = development.evidenceItemIds ?? [];
  const beats = [...(development.updates ?? [])].sort((a, b) => {
    const ta = Date.parse(a.at);
    const tb = Date.parse(b.at);
    return (Number.isFinite(ta) ? ta : 0) - (Number.isFinite(tb) ? tb : 0);
  });
  const focusId = (focusFeedItemId ?? '').trim() || null;

  useEffect(() => {
    if (!focusId) return;
    const timer = window.setTimeout(() => {
      focusRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [focusId, development.id]);

  if (part === 'evidence') {
    return (
      <section className="border-t border-neutral-200 pt-8">
        <h2 className="text-[15px] font-medium text-neutral-900">
          {t('monitors.developmentSourcesTitle')}
        </h2>
        <div className="mt-4">
          {evidenceIds.length === 0 ? (
            <p className="text-[13px] leading-6 text-neutral-600">{t('monitors.evidenceEmpty')}</p>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {evidenceIds.map((itemId) => {
                const focused = Boolean(focusId && itemId === focusId);
                return (
                  <li
                    key={itemId}
                    id={`development-evidence-${itemId}`}
                    ref={focused ? focusRef : undefined}
                    className={cn(
                      'border-b border-neutral-200 py-4 first:pt-0 last:border-0',
                      focused && 'rounded-md bg-neutral-50 px-3',
                    )}
                  >
                    <DevelopmentEvidenceLink
                      feedItemId={itemId}
                      monitorId={monitorId}
                      developmentId={development.id}
                      compact
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-7">
      {development.whyItMatters ? (
        <p className="max-w-[68ch] text-[16px] leading-7 text-neutral-800">{development.whyItMatters}</p>
      ) : development.summary ? (
        <p className="max-w-[68ch] text-[16px] leading-7 text-neutral-800">{development.summary}</p>
      ) : null}

      {/* Evidence images below body, short contain strip */}
      <DevelopmentEvidenceImages
        images={development.evidenceImages ?? []}
        layout="stack"
        density="detail"
        className="mt-0"
      />

      {beats.length > 1 ? (
        <section>
          <h2 className="mb-3 text-[13px] font-semibold text-neutral-900">
            {t('monitors.developmentBeatsTitle')}
          </h2>
          <ol className="space-y-2">
            {beats.map((beat, index) => {
              const when = formatWhen(beat.at, timeZone);
              const targetId = beat.feedItemId;
              const stamp = when ? (
                <span className="shrink-0 text-[12px] tabular-nums text-neutral-400">{when}</span>
              ) : null;
              const title = <span className="min-w-0 leading-snug">{beat.title.trim() || '—'}</span>;
              return (
                <li key={`${beat.at}-${targetId ?? 'none'}-${index}`} className="text-[14px] text-neutral-800">
                  {targetId ? (
                    <Link
                      to={monitorFeedItemPath(monitorId, targetId, { developmentId: development.id })}
                      className="flex items-baseline gap-2 hover:text-neutral-950"
                    >
                      {stamp}
                      {title}
                    </Link>
                  ) : (
                    <div className="flex items-baseline gap-2">
                      {stamp}
                      {title}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}
    </div>
  );
}

export function DevelopmentSourceMeta({
  development,
  timeZone,
}: {
  development: MonitorDevelopment;
  timeZone: string;
}) {
  const { t } = useTranslation();
  const when = formatWhen(
    development.occurredAt || development.timelineAt || '',
    timeZone,
    development.timePrecision === 'day' ? 'day' : 'instant',
  );
  const sourceName = development.primarySourceDisplayName?.trim();
  const evidenceCount = development.evidenceItemIds?.length ?? 0;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-neutral-500">
      {sourceName ? (
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <SourceAvatar name={sourceName} avatarUrl={development.primarySourceAvatarUrl} size="xs" />
          <span className="truncate">{sourceName}</span>
        </span>
      ) : null}
      {sourceName ? <span aria-hidden>·</span> : null}
      <span>{t('monitors.evidenceCountShort', { count: evidenceCount })}</span>
      {when ? (
        <>
          <span aria-hidden>·</span>
          <span className="tabular-nums text-neutral-400">{when}</span>
        </>
      ) : null}
    </div>
  );
}
