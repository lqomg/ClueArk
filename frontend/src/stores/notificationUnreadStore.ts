import { create } from 'zustand';
import { getNotificationUnreadCount } from '@/api/notifications';
import { useAuthStore } from '@/stores/authStore';

interface NotificationUnreadState {
  count: number;
  refresh: () => Promise<void>;
  reset: () => void;
  applyDelta: (n: number) => void;
}

export const useNotificationUnreadStore = create<NotificationUnreadState>((set) => ({
  count: 0,

  refresh: async () => {
    const token = useAuthStore.getState().token;
    if (!token) {
      set({ count: 0 });
      return;
    }
    try {
      const n = await getNotificationUnreadCount();
      set({ count: n });
    } catch {
      /* ignore */
    }
  },

  reset: () => set({ count: 0 }),

  applyDelta: (n: number) => set((s) => ({ count: Math.max(0, s.count + n) })),
}));
