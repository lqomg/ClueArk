import { create } from 'zustand';

type NotificationPopoverState = {
  open: boolean;
  /** After open, prefer selecting / following that notification */
  pendingId: string | null;
  setOpen: (open: boolean) => void;
  toggle: () => void;
  openInbox: (pendingId?: string | null) => void;
  clearPending: () => void;
};

export const useNotificationPopoverStore = create<NotificationPopoverState>((set) => ({
  open: false,
  pendingId: null,
  setOpen: (open) => set((s) => ({ open, pendingId: open ? s.pendingId : null })),
  toggle: () => set((s) => ({ open: !s.open, pendingId: s.open ? null : s.pendingId })),
  openInbox: (pendingId = null) => set({ open: true, pendingId }),
  clearPending: () => set({ pendingId: null }),
}));
