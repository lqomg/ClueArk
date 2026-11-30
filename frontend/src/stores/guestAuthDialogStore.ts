import { create } from 'zustand';
import type { PublicAuthIntent } from '@/pages/auth/types';

type GuestSuccess = () => void | Promise<void>;

interface RequireGuestAuthOptions {
  intent?: PublicAuthIntent;
  onSuccess?: GuestSuccess;
}

interface GuestAuthDialogState {
  open: boolean;
  intent: PublicAuthIntent | null;
  onSuccess: GuestSuccess | null;
  requireGuestAuth: (options?: RequireGuestAuthOptions) => void;
  closeGuestAuth: () => void;
  /** Take and clear post-login success callback */
  consumeSuccess: () => GuestSuccess | null;
}

const DEFAULT_INTENT: PublicAuthIntent = { type: 'login', label: '' };

export const useGuestAuthDialogStore = create<GuestAuthDialogState>((set, get) => ({
  open: false,
  intent: null,
  onSuccess: null,
  requireGuestAuth: (options) =>
    set({
      open: true,
      intent: options?.intent ?? DEFAULT_INTENT,
      onSuccess: options?.onSuccess ?? null,
    }),
  closeGuestAuth: () => set({ open: false, intent: null, onSuccess: null }),
  consumeSuccess: () => {
    const cb = get().onSuccess;
    set({ onSuccess: null });
    return cb;
  },
}));
