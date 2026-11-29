import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Bell, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNotificationAlertStore,
  type NotificationAlertItem,
} from '@/stores/notificationAlertStore';
import { notificationDetailPath } from '@/notifications/notificationNavigation';
import { cn } from '@/lib/cn';

function severityAccent(severity: string): string {
  switch (severity) {
    case 'high':
    case 'critical':
      return 'border-ark-danger/40';
    case 'low':
      return 'border-ark-border/35';
    default:
      return 'border-ark-accent/35';
  }
}

function AlertCard({
  alert,
  onView,
  onDismiss,
}: {
  alert: NotificationAlertItem;
  onView: () => void;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();

  return (
    <article
      role="status"
      aria-live="polite"
      className={cn(
        'pointer-events-auto w-full max-w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border bg-ark-surface',
        severityAccent(alert.severity),
      )}
    >
      <div className="flex items-start gap-3 p-4">
        <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-ark-surface-high text-ark-text">
          <Bell className="size-4" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] text-ark-muted">
            {t('notifications.alert.badge')}
            {alert.monitorTitle ? (
              <span className="ml-1.5 font-normal normal-case tracking-normal text-ark-muted">
                · {alert.monitorTitle}
              </span>
            ) : null}
          </p>
          <h3 className="mt-1 text-sm font-semibold leading-snug text-ark-text [overflow-wrap:anywhere]">
            {alert.title}
          </h3>
          {alert.body && alert.body !== alert.title && alert.body !== alert.monitorTitle ? (
            <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-ark-muted [overflow-wrap:anywhere]">
              {alert.body}
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onView}
              className="rounded-full bg-ark-accent px-3 py-1.5 text-xs font-semibold text-ark-on-accent transition hover:opacity-95"
            >
              {t('notifications.alert.view')}
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="rounded-full border border-ark-border/40 px-3 py-1.5 text-xs font-medium text-ark-muted transition hover:bg-ark-surface-high hover:text-ark-text"
            >
              {t('notifications.alert.dismiss')}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 rounded-md p-1 text-ark-muted transition hover:bg-ark-surface-high/50 hover:text-ark-text"
          aria-label={t('notifications.alert.dismiss')}
        >
          <X className="size-4" />
        </button>
      </div>
    </article>
  );
}

export function NotificationAlertHost() {
  const alerts = useNotificationAlertStore((s) => s.alerts);
  const dismiss = useNotificationAlertStore((s) => s.dismiss);
  const navigate = useNavigate();
  const { t } = useTranslation();

  useEffect(() => {
    if (!alerts.length) return;
    const timers = alerts.map((alert) => {
      const delay = Math.max(0, alert.expiresAt - Date.now());
      return window.setTimeout(() => dismiss(alert.id), delay);
    });
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [alerts, dismiss]);

  if (!alerts.length || typeof document === 'undefined') return null;

  function openNotification(alert: NotificationAlertItem) {
    dismiss(alert.id);
    navigate(notificationDetailPath(alert.notificationId));
  }

  return createPortal(
    <div
      className="pointer-events-none fixed inset-x-0 top-4 z-[110] flex flex-col items-end gap-3 px-4 md:inset-x-auto md:right-5 md:top-5 md:max-w-none"
      aria-label={t('notifications.alert.regionLabel')}
    >
      {alerts.map((alert) => (
        <AlertCard
          key={alert.id}
          alert={alert}
          onView={() => openNotification(alert)}
          onDismiss={() => dismiss(alert.id)}
        />
      ))}
    </div>,
    document.body,
  );
}
