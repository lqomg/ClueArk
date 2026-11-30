import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { feedItemStandalonePath, monitorFeedItemPath } from '@/pages/app/topics/paths';

export function FeedItemTitleButton({
  feedItemId,
  monitorId,
  developmentId,
  title,
  className,
  disabled,
}: {
  feedItemId: string;
  monitorId?: string | null;
  developmentId?: string | null;
  title: string;
  className?: string;
  disabled?: boolean;
}) {
  if (disabled || !feedItemId) {
    return <span className={className}>{title}</span>;
  }

  const to = monitorId
    ? monitorFeedItemPath(monitorId, feedItemId, { developmentId: developmentId ?? undefined })
    : feedItemStandalonePath(feedItemId, { developmentId: developmentId ?? undefined });

  return (
    <Link to={to} className={cn('cursor-pointer text-left transition-colors hover:text-ark-accent', className)}>
      {title}
    </Link>
  );
}
