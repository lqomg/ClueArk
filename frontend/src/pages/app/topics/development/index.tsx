import { ArrowLeft, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getMonitorDevelopment } from '@/api/developments';
import { getMonitor } from '@/api/monitors';
import { toast } from '@/stores/useToastStore';
import type { MonitorDevelopment } from '@/types/models';
import { TopicArticleSkeleton } from '@/components/layout/PageContentSkeleton';
import {
  DevelopmentDetailView,
  DevelopmentSourceMeta,
} from '@/components/monitors/DevelopmentDetailView';
import { developmentFactLine } from '@/pages/app/topics/components/TopicChangeRow';
import { normalizeUserTimeZone } from '@/lib/datetime';
import { useAuthStore } from '@/stores/authStore';
import { developmentShareUrl, monitorOverviewPath } from '@/pages/app/topics/paths';

async function shareDevelopmentPage(
  developmentId: string,
  title: string,
  summary: string,
  copiedHint: string,
  lang?: string | null,
): Promise<void> {
  const url = developmentShareUrl(developmentId, { lang });
  const text = summary ? `${title}\n${summary}\n${url}` : `${title}\n${url}`;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ title, text, url });
      return;
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
  }
  if (!url || !navigator.clipboard?.writeText) {
    throw new Error('share_unavailable');
  }
  await navigator.clipboard.writeText(url);
  toast.success(copiedHint);
}

export function TopicDevelopmentPage() {
  const { id = '', developmentId = '' } = useParams<{ id: string; developmentId: string }>();
  const [searchParams] = useSearchParams();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const timeZone = normalizeUserTimeZone(useAuthStore((state) => state.user?.timeZone));
  const [development, setDevelopment] = useState<MonitorDevelopment | null>(null);
  const [topicTitle, setTopicTitle] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const focusItemId = (searchParams.get('item') ?? '').trim() || null;

  useEffect(() => {
    if (!id || !developmentId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDevelopment(null);
    setTopicTitle(null);
    void getMonitorDevelopment(id, developmentId)
      .then((detail) => {
        if (cancelled) return;
        setDevelopment(detail);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : t('common.loadFailed'));
        setDevelopment(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    void getMonitor(id)
      .then((monitor) => {
        if (cancelled) return;
        const title = monitor.title?.trim();
        setTopicTitle(title || null);
      })
      .catch(() => {
        if (!cancelled) setTopicTitle(null);
      });
    return () => {
      cancelled = true;
    };
  }, [id, developmentId, t]);

  const topicPath = monitorOverviewPath(id);
  const backLabel = topicTitle || t('monitors.backToTopic');

  if (loading && !development) {
    return <TopicArticleSkeleton backTo={topicPath} backLabel={backLabel} />;
  }

  if (error || !development) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-start justify-center gap-4 bg-white px-6">
        <p className="text-[14px] text-red-600">{error || t('common.loadFailed')}</p>
        <button
          type="button"
          onClick={() => navigate(topicPath)}
          className="text-[13px] text-neutral-500 underline-offset-4 hover:underline"
        >
          {t('monitors.backToTopic')}
        </button>
      </div>
    );
  }

  const factLine = developmentFactLine(development.structuredFact);

  return (
    <div className="page-content-enter min-h-0 flex-1 overflow-y-auto bg-white">
      <div className="mx-auto w-full max-w-3xl px-5 pb-16 sm:px-8">
        <header className="flex items-center justify-between gap-3 border-b border-neutral-200 py-4">
          <Link
            to={topicPath}
            className="inline-flex min-w-0 items-center gap-2 text-[13px] text-neutral-500 hover:text-neutral-900"
            title={backLabel}
          >
            <ArrowLeft className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{backLabel}</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              void shareDevelopmentPage(
                development.id,
                development.title,
                development.summary,
                t('topic.linkCopied'),
                i18n.language,
              ).catch(() => {
                toast.error(t('topic.shareFailed'));
              });
            }}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900"
            aria-label={t('topic.share')}
            title={t('topic.share')}
          >
            <Share2 className="size-4" aria-hidden />
          </button>
        </header>

        <article className="py-8">
          <h1 className="text-[clamp(1.65rem,3vw,2.35rem)] font-semibold leading-[1.12] tracking-[-0.03em] text-neutral-900">
            {development.title}
          </h1>
          <DevelopmentSourceMeta development={development} timeZone={timeZone} />
          {factLine ? (
            <p className="mt-6 text-[22px] font-medium leading-snug tracking-[-0.02em] text-neutral-900">
              {factLine}
            </p>
          ) : null}
          <div className={factLine ? 'mt-4' : 'mt-6'}>
            <DevelopmentDetailView
              monitorId={id}
              development={development}
              timeZone={timeZone}
              part="reading"
            />
          </div>
          <div className="mt-10">
            <DevelopmentDetailView
              monitorId={id}
              development={development}
              timeZone={timeZone}
              focusFeedItemId={focusItemId}
              part="evidence"
            />
          </div>
        </article>
      </div>
    </div>
  );
}
