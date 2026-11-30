import { Types } from 'mongoose';
import type {
  DevelopmentEvent,
  NotificationKind,
} from './schemas/notification.schema';
import type {
  AlertReasonCode,
  UrgencyBreakdown,
} from '../alert/schemas/monitor-alert.schema';

export type NotificationListItemDto = {
  id: string;
  monitorId: string;
  monitorTitle: string;
  alertId: string;
  title: string;
  body: string;
  feedItemId: string | null;
  link: string;
  readAt: string | null;
  createdAt: string | null;
  alertLabel: string;
  notificationKind: NotificationKind;
  /** alert: created/updated; legacy/null defaults (UI shows created). */
  developmentEvent: DevelopmentEvent | null;
  /** Source display name that triggered the alert */
  sourceDisplayName: string;
  sourceId: string | null;
  sourceAvatarUrl: string | null;
  /** Linked development (read path from Alert; null if none) */
  developmentId: string | null;
  authorScreenName: string;
  /** Legacy audit field; do not derive urgency tier from this */
  reasonCode: AlertReasonCode | null;
  urgencyScore: number | null;
  urgencyVersion: string | null;
  urgencyBreakdown: UrgencyBreakdown | null;
};

export type NotificationAlertEnrichment = {
  sourceDisplayName?: string;
  sourceId?: string | null;
  sourceAvatarUrl?: string | null;
  developmentId?: string | null;
  authorScreenName?: string;
  reasonCode?: AlertReasonCode | string | null;
  urgencyScore?: number | null;
  urgencyVersion?: string | null;
  urgencyBreakdown?: UrgencyBreakdown | null;
};

export function toNotificationListItemDto(
  n: {
    _id: Types.ObjectId;
    monitorId: Types.ObjectId;
    monitorTitle?: string;
    alertId?: Types.ObjectId;
    title?: string;
    body?: string;
    feedItemId?: Types.ObjectId | null;
    link: string;
    readAt?: Date | null;
    createdAt?: Date;
    notificationKind?: NotificationKind;
    developmentEvent?: DevelopmentEvent | null;
  },
  alertLabel = '',
  enrich: NotificationAlertEnrichment = {},
): NotificationListItemDto {
  const reasonRaw = (enrich.reasonCode ?? '').toString().trim();
  const reasonCode = (reasonRaw || null) as AlertReasonCode | null;
  const urgencyScore =
    typeof enrich.urgencyScore === 'number' && Number.isFinite(enrich.urgencyScore)
      ? enrich.urgencyScore
      : null;
  const developmentEvent =
    n.developmentEvent === 'created' || n.developmentEvent === 'updated'
      ? n.developmentEvent
      : null;

  return {
    id: String(n._id),
    monitorId: String(n.monitorId),
    monitorTitle: (n.monitorTitle ?? '').trim(),
    alertId: n.alertId ? String(n.alertId) : '',
    title: String(n.title ?? '').trim(),
    body: String(n.body ?? '').trim(),
    feedItemId: n.feedItemId ? String(n.feedItemId) : null,
    link: n.link,
    notificationKind: n.notificationKind ?? 'alert',
    developmentEvent,
    readAt: n.readAt ? new Date(n.readAt).toISOString() : null,
    createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : null,
    alertLabel,
    sourceDisplayName: (enrich.sourceDisplayName ?? '').trim(),
    sourceId: enrich.sourceId?.trim() ? enrich.sourceId.trim() : null,
    sourceAvatarUrl:
      typeof enrich.sourceAvatarUrl === 'string' && enrich.sourceAvatarUrl.trim()
        ? enrich.sourceAvatarUrl.trim()
        : null,
    developmentId:
      typeof enrich.developmentId === 'string' && enrich.developmentId.trim()
        ? enrich.developmentId.trim()
        : null,
    authorScreenName: (enrich.authorScreenName ?? '').trim(),
    reasonCode,
    urgencyScore,
    urgencyVersion:
      typeof enrich.urgencyVersion === 'string' && enrich.urgencyVersion.trim()
        ? enrich.urgencyVersion.trim()
        : null,
    urgencyBreakdown: enrich.urgencyBreakdown ?? null,
  };
}
