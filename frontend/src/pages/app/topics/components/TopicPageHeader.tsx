import { useEffect, useState } from 'react';
import { AtSign, Globe, MessageCircle, Newspaper, Rss, Share2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { PUBLIC_CATEGORY_KEYS } from '@/pages/public/discover/constants';
import { createHengSession } from '@/api/heng';
import { subscribeMonitor } from '@/api/monitors';
import type { Monitor, MonitorBoundSourceChip } from '@/types/models';
import { relTimeIso } from '@/lib/datetime';
import { cn } from '@/lib/cn';
import { toHengLinkedTopicContext } from '@/lib/hengLinkedTopic';
import { toast } from '@/stores/useToastStore';
import { useAuthStore } from '@/stores/authStore';
import { useGuestAuthDialogStore } from '@/stores/guestAuthDialogStore';
import { useHengChatStore } from '@/stores/hengChatStore';
import { useMonitorWorkspaceStore } from '@/stores/monitorWorkspaceStore';
import { TopicMonitorMenu } from '@/pages/app/topics/components/TopicMonitorMenu';
import { monitorShareUrl } from '@/pages/app/topics/paths';

type WatchTone = 'green' | 'danger' | 'warm' | 'neutral';

type Props = {
  monitor: Monitor;
  timeZone: string;
  watchLabel: string;
  watchTone: WatchTone;
  onMonitorChange: (next: Monitor) => void;
};

const TONE_TEXT: Record<WatchTone, string> = {
  green: 'text-emerald-800',
  danger: 'text-red-700',
  warm: 'text-amber-800',
  neutral: 'text-neutral-700',
};

const TONE_DOT: Record<WatchTone, string> = {
  green: 'bg-emerald-600',
  danger: 'bg-red-600',
  warm: 'bg-amber-600',
  neutral: 'bg-neutral-400',
};

function SourceKindIcon({ kind }: { kind: MonitorBoundSourceChip['kind'] }) {
  if (kind === 'rss') return <Rss className="size-3 shrink-0 text-orange-600" aria-hidden />;
  if (kind === 'social') return <AtSign className="size-3 shrink-0 text-sky-600" aria-hidden />;
  return <Globe className="size-3 shrink-0 text-emerald-600" aria-hidden />;
}

function SourceMark({ source }: { source: MonitorBoundSourceChip }) {
  const [broken, setBroken] = useState(false);
  const url = (source.avatarUrl ?? '').trim();
  if (!url || broken) return <SourceKindIcon kind={source.kind} />;
  return (
    <img
      src={url}
      alt=""
      className="size-3.5 shrink-0 rounded-full object-cover"
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
    />
  );
}

function SourceChip({ source }: { source: MonitorBoundSourceChip }) {
  return (
    <span className="inline-flex max-w-[14rem] items-center gap-1 rounded-md border border-neutral-200 bg-white px-1.5 py-0.5 text-left text-[11px] leading-4 text-neutral-700">
      <SourceMark source={source} />
      <span className="truncate">{source.displayName}</span>
    </span>
  );
}

function TopicCoverThumb({
  coverUrl,
  title,
}: {
  coverUrl: string;
  title: string;
}) {
  const { t } = useTranslation();
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [coverUrl]);

  if (!coverUrl || broken) {
    return (
      <div
        className="flex aspect-[3/2] w-[7.5rem] shrink-0 items-center justify-center rounded-[14px] border border-neutral-200 bg-neutral-50"
        aria-hidden
      >
        <Newspaper className="size-7 text-neutral-300" />
      </div>
    );
  }

  return (
    <img
      src={coverUrl}
      alt={t('topic.coverLabel')}
      title={title}
      className="aspect-[3/2] w-[7.5rem] shrink-0 rounded-[14px] bg-[#fcfcfb] object-cover"
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
    />
  );
}

async function shareTopicPage(
  monitorId: string,
  title: string,
  description: string,
  copiedHint: string,
  lang?: string | null,
): Promise<void> {
  const url = monitorShareUrl(monitorId, { lang });
  const text = description ? `${title}\n${description}\n${url}` : `${title}\n${url}`;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ title, text, url });
      return;
    }
  } catch (error) {
    // User cancel should not fall through to clipboard.
    if (error instanceof DOMException && error.name === 'AbortError') return;
  }
  if (!url || !navigator.clipboard?.writeText) {
    throw new Error('share_unavailable');
  }
  await navigator.clipboard.writeText(url);
  toast.success(copiedHint);
}

export function TopicPageHeader({
  monitor,
  timeZone,
  watchLabel,
  watchTone,
  onMonitorChange,
}: Props) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const bumpTopicList = useMonitorWorkspaceStore((s) => s.bumpTopicList);
  const requireGuestAuth = useGuestAuthDialogStore((s) => s.requireGuestAuth);
  const startNewChat = useHengChatStore((s) => s.startNewChat);
  const setHengDraft = useHengChatStore((s) => s.setDraft);
  const openLinkedSession = useHengChatStore((s) => s.openLinkedSession);
  const [subscribing, setSubscribing] = useState(false);
  const [openingHeng, setOpeningHeng] = useState(false);
  const description =
    monitor.description.trim() || monitor.topicPrompt.trim() || t('topic.defaultDescription');
  const categoryLabel =
    monitor.isOfficial && monitor.publicCategory
      ? t(PUBLIC_CATEGORY_KEYS[monitor.publicCategory])
      : '';
  const boundSources = monitor.boundSources ?? [];
  const sourceCount = Math.max(
    monitor.patrolPulse?.sourceCount ?? 0,
    monitor.sourceIds?.length ?? 0,
    boundSources.length,
  );
  const patrolAt = monitor.patrolPulse?.lastPatrolAt
    ? relTimeIso(String(monitor.patrolPulse.lastPatrolAt), timeZone)
    : '';
  const patrolLabel = patrolAt
    ? monitor.patrolPulse?.showFilterLine
      ? t('topic.patrolledFiltered', {
          time: patrolAt,
          count: monitor.patrolPulse.dropCount,
        })
      : t('topic.patrolledAt', { time: patrolAt })
    : '';
  const coverUrl = monitor.coverImageUrl?.trim() ?? '';
  const needsSubscribe = Boolean(monitor.isOfficial) && !monitor.subscribedAt;
  // Others' non-official topic: read-only, no owner menu, prompt Heng for similar
  const isForeignTopic = !monitor.isOfficial && monitor.isOwner === false;
  /** Owner or subscribed official topic: can ask Heng for status */
  const showAskHeng = Boolean(monitor.isOwner || monitor.subscribedAt);

  const onShare = () => {
    void shareTopicPage(
      monitor.id,
      monitor.title,
      description,
      t('topic.linkCopied'),
      i18n.language,
    ).catch(() => {
      toast.error(t('topic.shareFailed'));
    });
  };

  const onFollowSimilar = () => {
    const draft = [monitor.title.trim(), description].filter(Boolean).join('\n');
    const go = () => {
      startNewChat();
      setHengDraft(draft);
      navigate('/app/chats');
    };
    if (!useAuthStore.getState().token) {
      requireGuestAuth({
        intent: { type: 'create', prompt: draft, label: monitor.title },
        onSuccess: go,
      });
      return;
    }
    go();
  };

  const onAskHeng = async (draft?: string) => {
    if (openingHeng) return;
    const go = async () => {
      setOpeningHeng(true);
      const linked = toHengLinkedTopicContext(monitor);
      try {
        const session = await createHengSession({ monitorId: monitor.id });
        openLinkedSession({
          session,
          linked,
          draft: String(draft ?? '').trim(),
        });
        navigate(`/app/chats/${encodeURIComponent(session.id)}`);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : t('topic.openHengFailed'));
      } finally {
        setOpeningHeng(false);
      }
    };
    if (!useAuthStore.getState().token) {
      requireGuestAuth({ onSuccess: () => void go() });
      return;
    }
    await go();
  };

  const onSubscribe = async () => {
    if (subscribing || !needsSubscribe) return;
    if (!useAuthStore.getState().token) {
      requireGuestAuth({ onSuccess: () => onSubscribe() });
      return;
    }
    setSubscribing(true);
    try {
      const sub = await subscribeMonitor(monitor.id);
      onMonitorChange({
        ...monitor,
        subscribedAt: sub.subscribedAt,
        subscriptionMuted: sub.muted,
        subscriptionPushOnDevelopmentUpdate: sub.pushOnDevelopmentUpdate ?? false,
        subscriptionEmailOnDevelopmentUpdate: sub.emailOnDevelopmentUpdate ?? false,
      });
      bumpTopicList();
      toast.success(t('monitors.official.subscribed'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('monitors.official.subscribeFailed'));
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <section className="pt-6">
      {/* Match mobile: cover + actions top, full-width title below */}
      <div className="flex items-start justify-between gap-4">
        <TopicCoverThumb coverUrl={coverUrl} title={monitor.title} />
        <div className="flex items-center gap-1.5 pt-0.5">
          {needsSubscribe ? (
            <button
              type="button"
              onClick={() => void onSubscribe()}
              disabled={subscribing}
              className="btn-primary inline-flex h-8 items-center rounded-full px-3 text-[12px] font-medium disabled:opacity-60"
            >
              {t('monitors.official.subscribe')}
            </button>
          ) : null}
          {isForeignTopic ? (
            <button
              type="button"
              onClick={onFollowSimilar}
              className="btn-primary inline-flex h-8 items-center rounded-full px-3 text-[12px] font-medium"
            >
              {t('topic.followSimilar')}
            </button>
          ) : null}
          {showAskHeng ? (
            <button
              type="button"
              onClick={() => void onAskHeng()}
              disabled={openingHeng}
              aria-label={t('topic.askHeng')}
              title={t('topic.askHeng')}
              className="inline-flex size-8 items-center justify-center rounded-full border border-neutral-200 text-neutral-500 hover:bg-neutral-50 hover:text-neutral-900 disabled:opacity-60"
            >
              <MessageCircle className="size-3.5" aria-hidden />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onShare}
            aria-label={t('topic.share')}
            title={t('topic.share')}
            className="inline-flex size-8 items-center justify-center rounded-full border border-neutral-200 text-neutral-500 hover:bg-neutral-50 hover:text-neutral-900"
          >
            <Share2 className="size-3.5" aria-hidden />
          </button>
          {!needsSubscribe && !isForeignTopic ? (
            <TopicMonitorMenu monitor={monitor} onMonitorChange={onMonitorChange} />
          ) : null}
        </div>
      </div>

      <h1 className="mt-5 font-serif text-[1.5rem] font-semibold leading-snug tracking-[-0.02em] text-balance text-neutral-900">
        {monitor.title}
      </h1>

      <p className="mt-2.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[12px] leading-5 text-neutral-500">
        {categoryLabel ? <span>{categoryLabel}</span> : null}
        <span className={cn('inline-flex items-center gap-1.5 font-medium', TONE_TEXT[watchTone])}>
          <span className={cn('size-1.5 rounded-full', TONE_DOT[watchTone])} aria-hidden />
          {watchLabel}
        </span>
        <span className="tabular-nums">{t('topic.connectedSourceCount', { count: sourceCount })}</span>
        {patrolLabel ? <span>{patrolLabel}</span> : null}
      </p>

      <p
        className="mt-3 line-clamp-3 text-[14px] leading-7 text-neutral-600"
        title={description}
      >
        {description}
      </p>

      {boundSources.length || sourceCount > 0 ? (
        <ul className="mt-3 flex list-none flex-wrap items-center gap-1.5 p-0">
          <li className="text-[12px] leading-4 text-neutral-500">
            {t('topic.connectedSources')}
            <span className="ml-1 tabular-nums text-neutral-600">({sourceCount})</span>
          </li>
          {boundSources.slice(0, 8).map((source) => (
            <li key={source.id} className="max-w-full">
              <SourceChip source={source} />
            </li>
          ))}
          {boundSources.length > 8 ? (
            <li
              className="text-[12px] leading-4 text-neutral-400"
              title={boundSources
                .slice(8)
                .map((s) => s.displayName)
                .join('、')}
              aria-hidden
            >
              …
            </li>
          ) : null}
        </ul>
      ) : null}
    </section>
  );
}
