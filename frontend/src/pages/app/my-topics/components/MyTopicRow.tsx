import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { MonitorWithListMetrics } from '@/types/models';

type Props = {
  item: MonitorWithListMetrics;
};

export function MyTopicRow({ item }: Props) {
  const { t } = useTranslation();
  const cover = item.coverImageUrl?.trim() ?? '';
  const title = item.title || t('notifications.unnamedMonitor');
  const desc = (item.description || item.topicPrompt || '').trim();
  const newCount = item.metrics?.newLast24h ?? 0;

  return (
    <Link
      to={`/app/topics/${encodeURIComponent(item.id)}`}
      className="-mx-2 flex items-start gap-3 rounded-xl px-2 py-3 transition hover:bg-neutral-50"
    >
      {cover ? (
        <img
          src={cover}
          alt=""
          className="size-10 shrink-0 rounded-lg object-cover"
          loading="lazy"
        />
      ) : (
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-[12px] font-medium text-neutral-500"
          aria-hidden
        >
          {title.slice(0, 1)}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-medium text-ark-text">{title}</p>
        {desc ? (
          <p className="mt-0.5 line-clamp-1 text-[12.5px] leading-relaxed text-ark-muted">{desc}</p>
        ) : null}
        <p className="mt-1 text-[12px] text-neutral-400">
          {newCount > 0
            ? t('monitors.official.metric24h', { count: newCount })
            : t('myTopics.noRecentActivity')}
        </p>
      </div>
    </Link>
  );
}
