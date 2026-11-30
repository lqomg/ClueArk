import { ArrowLeft } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getMonitorDevelopmentByAlert, listMonitorDevelopments, markMonitorRead } from '@/api/developments';
import { createHengSession } from '@/api/heng';
import { getMonitor, getMonitorCreateStatus } from '@/api/monitors';
import type { Monitor, MonitorDevelopment } from '@/types/models';
import { TopicOverviewSkeleton } from '@/components/layout/PageContentSkeleton';
import { MonitorCreateHints } from '@/components/monitors/MonitorCreateHints';
import { MonitorCreateLoadingBanner } from '@/components/monitors/MonitorCreateProgress';
import { TopicChangeRow } from './components/TopicChangeRow';
import { TopicPageHeader } from './components/TopicPageHeader';
import { normalizeUserTimeZone } from '@/lib/datetime';
import { toHengLinkedTopicContext } from '@/lib/hengLinkedTopic';
import { useAuthStore } from '@/stores/authStore';
import { useHengChatStore } from '@/stores/hengChatStore';
import { monitorDevelopmentPath } from '@/pages/app/topics/paths';
import { developmentHasSubstantiveUpdate, sortTopicDevelopments } from './topicTimeline.util';

export function TopicReadPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = useAuthStore((state) => state.token);
  const timeZone = normalizeUserTimeZone(useAuthStore((state) => state.user?.timeZone));
  const [monitor, setMonitor] = useState<Monitor | null>(null);
  const [developments, setDevelopments] = useState<MonitorDevelopment[] | null>(null);
  const [developmentError, setDevelopmentError] = useState<string | null>(null);
  const [creationStatus, setCreationStatus] = useState<Awaited<
    ReturnType<typeof getMonitorCreateStatus>
  > | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadedIdRef = useRef<string | null>(null);
  const developmentId = (searchParams.get('developmentId') ?? '').trim();
  const alertId = (searchParams.get('alertId') ?? '').trim();

  const load = useCallback(
    async (opts?: { soft?: boolean; signal?: { cancelled: boolean } }) => {
      if (!id) return;
      const soft = opts?.soft === true && loadedIdRef.current === id;
      const isCancelled = () => opts?.signal?.cancelled === true;

      if (!soft) {
        setLoading(true);
        setMonitor(null);
        setDevelopments(null);
        setCreationStatus(null);
      }
      setError(null);
      setDevelopmentError(null);

      try {
        const [monitorResult, developmentResult] = await Promise.allSettled([
          getMonitor(id),
          listMonitorDevelopments(id, { page: 1, pageSize: 40, recentHours: 2160 }),
        ]);
        if (isCancelled()) return;
        if (monitorResult.status === 'rejected') {
          throw monitorResult.reason instanceof Error
            ? monitorResult.reason
            : new Error(t('common.loadFailed'));
        }
        setMonitor(monitorResult.value);
        setCreationStatus(null);
        if (developmentResult.status === 'fulfilled') {
          setDevelopments(developmentResult.value.items);
        } else {
          setDevelopments([]);
          setDevelopmentError(
            developmentResult.reason instanceof Error
              ? developmentResult.reason.message
              : t('common.loadFailed'),
          );
        }
        loadedIdRef.current = id;
        if (token) {
          void markMonitorRead(id).catch(() => {
            /* Reading cursor is best-effort. */
          });
        }
      } catch (e) {
        if (isCancelled()) return;
        setError(e instanceof Error ? e.message : t('common.loadFailed'));
        if (!soft) {
          setMonitor(null);
          setDevelopments([]);
        }
      } finally {
        if (!isCancelled()) setLoading(false);
      }
    },
    [id, t, token],
  );

  useEffect(() => {
    const signal = { cancelled: false };
    void load({ signal });
    return () => {
      signal.cancelled = true;
    };
  }, [load]);

  const shouldPollStatus = Boolean(
    monitor &&
      (monitor.createStatus === 'processing' ||
        monitor.productStatus === 'researching' ||
        monitor.baselineStatus === 'pending' ||
        monitor.baselineStatus === 'catching_up'),
  );

  useEffect(() => {
    if (!id || !shouldPollStatus) return;
    let cancelled = false;
    const check = async () => {
      try {
        const status = await getMonitorCreateStatus(id);
        if (cancelled) return;
        setCreationStatus(status);
        setMonitor((previous) =>
          previous
            ? {
                ...previous,
                createStatus: status.createStatus,
                createStep: status.createStep,
                baselineStatus: status.baselineStatus,
                productStatus: status.productStatus ?? previous.productStatus,
                createHints: status.createHints ?? previous.createHints,
                sourceCoverageStatus:
                  status.sourceCoverageStatus ?? previous.sourceCoverageStatus,
              }
            : previous,
        );
        const stillWaiting =
          status.createStatus === 'processing' ||
          status.productStatus === 'researching' ||
          status.baselineStatus === 'pending' ||
          status.baselineStatus === 'catching_up';
        if (!stillWaiting) {
          void load({ soft: true });
        }
      } catch {
        /* The topic remains readable while a transient status request fails. */
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [id, load, shouldPollStatus]);

  useEffect(() => {
    if (!id) return;
    if (developmentId) {
      navigate(monitorDevelopmentPath(id, developmentId), { replace: true });
      return;
    }
    if (!alertId || developments === null) return;
    let cancelled = false;
    void getMonitorDevelopmentByAlert(id, alertId)
      .then((remote) => {
        if (!cancelled) navigate(monitorDevelopmentPath(id, remote.id), { replace: true });
      })
      .catch(() => {
        /* A stale notification link must not block the topic from rendering. */
      });
    return () => {
      cancelled = true;
    };
  }, [alertId, developmentId, developments, id, navigate]);

  const timeline = useMemo(
    () => (developments?.length ? sortTopicDevelopments(developments) : []),
    [developments],
  );

  const watchState = useMemo(() => {
    if (!monitor) return null;
    if (monitor.createStatus === 'processing' || monitor.productStatus === 'researching') {
      return { label: t('topic.statePreparing'), tone: 'neutral' as const };
    }
    if (monitor.createStatus === 'failed' || monitor.productStatus === 'failed') {
      return { label: t('topic.stateFailed'), tone: 'danger' as const };
    }
    if (monitor.baselineStatus === 'catching_up') {
      return { label: t('topic.stateCatchingUp'), tone: 'neutral' as const };
    }
    if (monitor.productStatus === 'insufficient_evidence' || monitor.baselineStatus === 'empty') {
      return { label: t('topic.stateInsufficient'), tone: 'warm' as const };
    }
    if (monitor.productStatus === 'watch_pending' || monitor.baselineStatus === 'pending') {
      return { label: t('topic.statePreparing'), tone: 'neutral' as const };
    }
    if (!monitor.sourceIds?.length) {
      return { label: t('topic.stateResearchOnly'), tone: 'warm' as const };
    }
    // Ready but no recent development: still watching, not "preparing"
    return { label: t('topic.stateWatching'), tone: 'green' as const };
  }, [developments, monitor, t]);

  if (loading && !monitor) {
    return <TopicOverviewSkeleton backLabel={t('nav.home')} />;
  }

  if (error || !monitor || !watchState) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-start justify-center gap-4 bg-white px-6 sm:px-10">
        <p className="text-[14px] text-red-600">{error || t('common.loadFailed')}</p>
        <Link to="/app/home" className="text-[13px] text-neutral-500 underline-offset-4 hover:underline">
          {t('nav.home')}
        </Link>
      </div>
    );
  }

  return (
    <div className="page-content-enter flex min-h-0 flex-1 flex-col bg-white">
      <header className="border-b border-neutral-200 px-5 py-4 sm:px-8">
        <button
          type="button"
          onClick={() => navigate('/app/home')}
          className="inline-flex items-center gap-2 text-[13px] text-neutral-500 hover:text-neutral-900"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t('nav.home')}
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-5 pb-16 sm:px-8">
          <TopicPageHeader
            monitor={monitor}
            timeZone={timeZone}
            watchLabel={watchState.label}
            watchTone={watchState.tone}
            onMonitorChange={setMonitor}
          />

          {monitor.createStatus === 'processing' ? (
            <section className="space-y-3 border-b border-neutral-200 py-5">
              <MonitorCreateLoadingBanner
                createStep={monitor.createStep}
                createStatus={monitor.createStatus}
              />
              <MonitorCreateHints hints={monitor.createHints} />
            </section>
          ) : null}

          {monitor.createStatus !== 'processing' && (monitor.createHints?.length ?? 0) > 0 ? (
            <section className="border-b border-neutral-200 py-4">
              <MonitorCreateHints hints={monitor.createHints} />
            </section>
          ) : null}

          {monitor.createStatus === 'failed' ? (
            <section className="border-b border-red-100 bg-red-50/50 py-5 text-red-700">
              <p className="text-[13px] font-medium">{t('topic.issueFailedTitle')}</p>
              <p className="mt-1 text-[13px] leading-6">
                {creationStatus?.createError || t('topic.issueFailedBody')}
              </p>
            </section>
          ) : null}

          <main className="min-w-0">
            <section className="mt-6 border-t border-neutral-200 pb-2 pt-5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[15px] font-semibold text-neutral-900">{t('topic.changesTitle')}</h2>
                {developments?.length ? (
                  <span className="text-[12px] tabular-nums text-neutral-600">{developments.length}</span>
                ) : null}
              </div>

              {developments === null ? (
                <div className="mt-5 space-y-3">
                  <div className="h-24 animate-pulse bg-neutral-100" />
                  <div className="h-24 animate-pulse bg-neutral-100" />
                </div>
              ) : timeline.length ? (
                <div className="relative mt-1">
                  <div className="absolute bottom-3 left-0 top-3 w-px -translate-x-1/2 bg-neutral-200" aria-hidden />
                  {timeline.map((item) => {
                    const primaryId = item.primaryEvidence?.feedItemId ?? '';
                    const extraEvidenceIds = item.evidenceItemIds.filter((evidenceId) => evidenceId !== primaryId);
                    return (
                      <TopicChangeRow
                        key={item.id}
                        title={item.title}
                        summary={item.summary}
                        structuredFact={item.structuredFact}
                        timelineAt={item.occurredAt || item.timelineAt || item.createdAt || ''}
                        lastMeaningfulAt={item.lastMeaningfulAt}
                        showSubstantiveUpdate={developmentHasSubstantiveUpdate(item)}
                        timePrecision={item.timePrecision}
                        timeZone={timeZone}
                        sourceName={item.primarySourceDisplayName ?? item.sourcePreviews?.[0]?.displayName ?? ''}
                        sourceAvatarUrl={
                          item.primarySourceAvatarUrl ?? item.sourcePreviews?.[0]?.avatarUrl ?? null
                        }
                        href={monitorDevelopmentPath(id, item.id)}
                        monitorId={id}
                        developmentId={item.id}
                        primaryEvidence={item.primaryEvidence}
                        evidenceImages={item.evidenceImages}
                        extraEvidenceCount={extraEvidenceIds.length}
                      />
                    );
                  })}
                </div>
              ) : (
                <div className="mt-5 space-y-3">
                  <p className="text-[14px] leading-7 text-neutral-600">
                    {monitor.sourceCoverageStatus === 'weak' ||
                    monitor.sourceCoverageStatus === 'no_sources' ||
                    monitor.createHints?.includes('coverage_weak')
                      ? t('monitors.coverage.weakEmpty')
                      : t('topic.noChanges')}
                  </p>
                  {monitor.sourceCoverageStatus === 'weak' ||
                  monitor.sourceCoverageStatus === 'no_sources' ||
                  monitor.createHints?.includes('coverage_weak') ? (
                    <button
                      type="button"
                      onClick={() => {
                        void (async () => {
                          try {
                            const session = await createHengSession({ monitorId: id });
                            useHengChatStore.getState().openLinkedSession({
                              session,
                              linked: toHengLinkedTopicContext(monitor),
                              draft: t('topic.coverageWeakDraft'),
                            });
                            navigate(`/app/chats/${encodeURIComponent(session.id)}`);
                          } catch (e) {
                            setError(
                              e instanceof Error ? e.message : t('topic.openHengFailed'),
                            );
                          }
                        })();
                      }}
                      className="text-[13px] font-medium text-neutral-900 underline underline-offset-2 hover:text-neutral-700"
                    >
                      {t('topic.coverageWeakCta')}
                    </button>
                  ) : null}
                </div>
              )}
              {developmentError && monitor.productStatus !== 'researching' ? (
                <p className="py-4 text-[12px] text-red-700">{developmentError}</p>
              ) : null}
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}
