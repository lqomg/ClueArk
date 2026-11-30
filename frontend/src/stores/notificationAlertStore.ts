import { create } from 'zustand';
import type { NotificationCreatedPayload } from '@/realtime/notificationSocket';

const MAX_ALERTS = 3;
const DEFAULT_TTL_MS = 12_000;

export type NotificationAlertItem = {
  id: string;
  notificationId: string;
  title: string;
  body: string;
  monitorTitle: string;
  severity: string;
  createdAt: string;
  expiresAt: number;
};

interface NotificationAlertStore {
  alerts: NotificationAlertItem[];
  pushFromPayload: (payload: NotificationCreatedPayload, ttlMs?: number) => void;
  dismiss: (id: string) => void;
  dismissAll: () => void;
}

export const useNotificationAlertStore = create<NotificationAlertStore>((set) => ({
  alerts: [],

  pushFromPayload: (payload, ttlMs = DEFAULT_TTL_MS) => {
    const now = Date.now();
    const item: NotificationAlertItem = {
      id: `${payload.notificationId}:${now}`,
      notificationId: payload.notificationId,
      title: payload.title,
      body: payload.body,
      monitorTitle: (payload.monitorTitle ?? payload.body ?? '').trim(),
      severity: payload.severity ?? 'info',
      createdAt: payload.createdAt,
      expiresAt: now + ttlMs,
    };
    set((state) => ({
      alerts: [item, ...state.alerts.filter((a) => a.notificationId !== payload.notificationId)].slice(
        0,
        MAX_ALERTS,
      ),
    }));
  },

  dismiss: (id) => {
    set((state) => ({ alerts: state.alerts.filter((a) => a.id !== id) }));
  },

  dismissAll: () => {
    set({ alerts: [] });
  },
}));

/** For non-component callers such as notificationRuntime */
export function pushNotificationAlert(
  payload: NotificationCreatedPayload,
  ttlMs?: number,
): void {
  useNotificationAlertStore.getState().pushFromPayload(payload, ttlMs);
}
