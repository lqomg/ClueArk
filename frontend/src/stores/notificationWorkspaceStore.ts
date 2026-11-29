import { create } from 'zustand';
import type { NotificationItem } from '@/types/models';

type NotificationWorkspaceState = {
  selectedId: string | null;
  items: NotificationItem[];
  total: number;
  initialLoading: boolean;
  refreshing: boolean;
  error: string | null;
  setSelectedId: (id: string | null) => void;
  setItems: (items: NotificationItem[], total?: number) => void;
  upsertItem: (item: NotificationItem) => void;
  patchItem: (id: string, patch: Partial<NotificationItem>) => void;
  removeItem: (id: string) => void;
  setInitialLoading: (v: boolean) => void;
  setRefreshing: (v: boolean) => void;
  setError: (e: string | null) => void;
};

export const useNotificationWorkspaceStore = create<NotificationWorkspaceState>((set) => ({
  selectedId: null,
  items: [],
  total: 0,
  initialLoading: true,
  refreshing: false,
  error: null,
  setSelectedId: (selectedId) => set({ selectedId }),
  setItems: (items, total) =>
    set((s) => ({
      items,
      total: typeof total === 'number' ? total : s.total,
    })),
  upsertItem: (item) =>
    set((s) => {
      const idx = s.items.findIndex((x) => x.id === item.id);
      if (idx === -1) {
        return { items: [item, ...s.items], total: s.total + 1 };
      }
      const next = s.items.slice();
      next[idx] = { ...next[idx], ...item };
      return { items: next };
    }),
  patchItem: (id, patch) =>
    set((s) => ({
      items: s.items.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    })),
  removeItem: (id) =>
    set((s) => ({
      items: s.items.filter((x) => x.id !== id),
      total: Math.max(0, s.total - 1),
      selectedId: s.selectedId === id ? null : s.selectedId,
    })),
  setInitialLoading: (initialLoading) => set({ initialLoading }),
  setRefreshing: (refreshing) => set({ refreshing }),
  setError: (error) => set({ error }),
}));
