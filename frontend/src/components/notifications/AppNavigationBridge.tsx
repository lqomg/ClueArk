import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  registerNotificationNavigate,
  unregisterNotificationNavigate,
} from '@/notifications/notificationNavigation';

/** Register react-router navigate for non-React modules (notification runtime, Tauri bridge) */
export function AppNavigationBridge() {
  const navigate = useNavigate();
  useEffect(() => {
    registerNotificationNavigate(navigate);
    return () => unregisterNotificationNavigate();
  }, [navigate]);
  return null;
}
