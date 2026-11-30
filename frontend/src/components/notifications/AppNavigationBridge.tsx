import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  registerNotificationNavigate,
  unregisterNotificationNavigate,
} from '@/notifications/notificationNavigation';

/** 向非 React 模块（通知运行时、Tauri 桥）注册 react-router navigate */
export function AppNavigationBridge() {
  const navigate = useNavigate();
  useEffect(() => {
    registerNotificationNavigate(navigate);
    return () => unregisterNotificationNavigate();
  }, [navigate]);
  return null;
}
