import type { NotificationItem } from '@/types/models';
import { monitorDevelopmentPath, monitorOverviewPath } from '@/pages/app/topics/paths';

export const NOTIFICATION_HIGH_SCORE_THRESHOLD = 0.65;

export function isHighRiskNotification(confidence: number): boolean {
  return Number.isFinite(confidence) && confidence >= NOTIFICATION_HIGH_SCORE_THRESHOLD;
}

export function notificationAlertId(n: NotificationItem): string {
  return n.alertId.trim();
}

/** 通知主文：优先 title，否则 body / 监控名 */
export function notificationPrimaryText(n: NotificationItem): string {
  const title = n.title.trim();
  const body = n.body.trim();
  const monitor = n.monitorTitle.trim();
  return title || body || monitor;
}

/** 与主文不同的次要说明（不含监控名重复） */
export function notificationSecondaryText(n: NotificationItem): string | null {
  const primary = notificationPrimaryText(n);
  const title = n.title.trim();
  const body = n.body.trim();
  const monitor = n.monitorTitle.trim();
  for (const candidate of [body, title]) {
    if (!candidate || candidate === primary || candidate === monitor) continue;
    return candidate;
  }
  return null;
}

export function notificationDescription(n: NotificationItem): string | null {
  return notificationSecondaryText(n);
}

/** 通知 → 进展（高亮对应 wake 抽出的事态）或专题页 */
export function notificationTargetPath(n: NotificationItem): string {
  const monitorId = n.monitorId?.trim();
  if (!monitorId) return '/app/home';
  if (n.developmentId?.trim()) return monitorDevelopmentPath(monitorId, n.developmentId.trim());
  const params = new URLSearchParams();
  if (n.alertId?.trim()) params.set('alertId', n.alertId.trim());
  const qs = params.toString();
  return `/app/topics/${encodeURIComponent(monitorId)}${qs ? `?${qs}` : ''}`;
}

/** 通知 → 进展（高亮对应 wake 抽出的事态） */
export function monitorAlertTimelinePath(monitorId: string, _alertId?: string): string {
  return `/app/topics/${encodeURIComponent(monitorId)}`;
}

export function monitorNotificationTimelinePath(monitorId: string): string {
  return monitorOverviewPath(monitorId);
}

export type InboxThread = {
  key: string;
  latest: NotificationItem;
  items: NotificationItem[];
};

export type InboxReadFilter = 'unread' | 'all';
export type InboxTypeFilter = 'all' | 'created' | 'updated';

export type InboxMonitorGroup = {
  monitorId: string;
  monitorTitle: string;
  threads: InboxThread[];
  unreadCount: number;
};

/** 缺省按「新进展」展示 */
export function resolveDevelopmentEvent(item: NotificationItem): 'created' | 'updated' {
  if (item.developmentEvent === 'updated') return 'updated';
  return 'created';
}

export function filterInboxItems(
  items: NotificationItem[],
  opts: {
    read: InboxReadFilter;
    type: InboxTypeFilter;
    /** 当前选中线程的条目：标已读后仍留在未读列表，避免左侧「点一下就消失」 */
    pinnedIds?: ReadonlySet<string>;
  },
): NotificationItem[] {
  const pinned = opts.pinnedIds;
  return items.filter((item) => {
    const isPinned = Boolean(pinned?.has(item.id));
    if (opts.read === 'unread' && item.readAt && !isPinned) return false;
    if (opts.type === 'all') return true;
    const ev = resolveDevelopmentEvent(item);
    if (opts.type === 'created') return ev === 'created' || isPinned;
    if (opts.type === 'updated') return ev === 'updated' || isPinned;
    return true;
  });
}

/** 同一进展收成一行；没有 developmentId 的各算各的。新的在前。 */
export function groupInboxThreads(items: NotificationItem[]): InboxThread[] {
  const buckets = new Map<string, NotificationItem[]>();
  const order: string[] = [];
  for (const item of items) {
    const key = (item.developmentId ?? '').trim() || `n:${item.id}`;
    if (!buckets.has(key)) {
      buckets.set(key, []);
      order.push(key);
    }
    buckets.get(key)!.push(item);
  }
  const threads: InboxThread[] = order.map((key) => {
    const group = [...(buckets.get(key) ?? [])].sort((a, b) => {
      const ta = Date.parse(a.createdAt ?? '') || 0;
      const tb = Date.parse(b.createdAt ?? '') || 0;
      return tb - ta;
    });
    return { key, latest: group[0]!, items: group };
  });
  threads.sort((a, b) => {
    const ta = Date.parse(a.latest.createdAt ?? '') || 0;
    const tb = Date.parse(b.latest.createdAt ?? '') || 0;
    return tb - ta;
  });
  return threads;
}

/** 按监控分段；组内已按时间排好，组间按组内最新一条。 */
export function groupThreadsByMonitor(threads: InboxThread[]): InboxMonitorGroup[] {
  const buckets = new Map<string, InboxThread[]>();
  const order: string[] = [];
  for (const thread of threads) {
    const id = thread.latest.monitorId || '_';
    if (!buckets.has(id)) {
      buckets.set(id, []);
      order.push(id);
    }
    buckets.get(id)!.push(thread);
  }
  const groups: InboxMonitorGroup[] = order.map((monitorId) => {
    const groupThreads = buckets.get(monitorId) ?? [];
    const title =
      groupThreads[0]?.latest.monitorTitle?.trim() ||
      groupThreads[0]?.latest.title?.trim() ||
      '';
    const unreadCount = groupThreads.reduce(
      (n, th) => n + (th.items.some((row) => !row.readAt) ? 1 : 0),
      0,
    );
    return {
      monitorId,
      monitorTitle: title,
      threads: groupThreads,
      unreadCount,
    };
  });
  groups.sort((a, b) => {
    const ta = Date.parse(a.threads[0]?.latest.createdAt ?? '') || 0;
    const tb = Date.parse(b.threads[0]?.latest.createdAt ?? '') || 0;
    return tb - ta;
  });
  return groups;
}

/** 列表行已读态：会话里任意一条未读则整行未读。 */
export function inboxThreadListItem(thread: InboxThread): NotificationItem {
  return {
    ...thread.latest,
    readAt: thread.items.every((row) => row.readAt) ? thread.latest.readAt : null,
  };
}

export function unreadIdsInThread(thread: InboxThread): string[] {
  return thread.items.filter((row) => !row.readAt).map((row) => row.id);
}

export function findInboxThread(threads: InboxThread[], id: string): InboxThread | undefined {
  return threads.find((thread) => thread.items.some((row) => row.id === id));
}

/** 打开会话时本地立刻标已读，避免等详情请求回来才改列表。 */
export function applyThreadRead(
  items: NotificationItem[],
  thread: InboxThread,
  readAt: string,
): { items: NotificationItem[]; markedIds: string[] } {
  const markedIds = unreadIdsInThread(thread);
  if (markedIds.length === 0) return { items, markedIds };
  const unread = new Set(markedIds);
  return {
    items: items.map((row) => (unread.has(row.id) ? { ...row, readAt: row.readAt ?? readAt } : row)),
    markedIds,
  };
}

export function inboxThreadSources(thread: InboxThread): Array<{ name: string; avatarUrl: string | null }> {
  const seen = new Set<string>();
  const out: Array<{ name: string; avatarUrl: string | null }> = [];
  for (const item of thread.items) {
    const name =
      item.sourceDisplayName?.trim() ||
      (item.authorScreenName?.trim() ? `@${item.authorScreenName.trim()}` : '');
    const id = item.sourceId?.trim() || name;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ name: name || id, avatarUrl: item.sourceAvatarUrl ?? null });
    if (out.length >= 3) break;
  }
  return out;
}
