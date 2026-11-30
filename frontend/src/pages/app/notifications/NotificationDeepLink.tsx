import { useEffect } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useNotificationPopoverStore } from '@/stores/notificationPopoverStore';

/** Notification deep link: open popover and focus notification. */
export function NotificationDeepLink() {
  const { id = '' } = useParams<{ id: string }>();
  const openInbox = useNotificationPopoverStore((s) => s.openInbox);

  useEffect(() => {
    openInbox(id.trim() || undefined);
  }, [id, openInbox]);

  return <Navigate to="/app/home" replace />;
}

export function NotificationsIndexRedirect() {
  const openInbox = useNotificationPopoverStore((s) => s.openInbox);

  useEffect(() => {
    openInbox();
  }, [openInbox]);

  return <Navigate to="/app/home" replace />;
}
