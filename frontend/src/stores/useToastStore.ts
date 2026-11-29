import { create } from 'zustand';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

interface ToastState {
  visible: boolean;
  message: string;
  type: ToastType;
  duration: number;
}

interface ToastStore extends ToastState {
  show: (message: string, type?: ToastType, duration?: number) => void;
  hide: () => void;
  success: (message: string, duration?: number) => void;
  error: (message: string, duration?: number) => void;
  info: (message: string, duration?: number) => void;
  warning: (message: string, duration?: number) => void;
}

const DEFAULT_DURATION = 2800;

export const useToastStore = create<ToastStore>((set) => ({
  visible: false,
  message: '',
  type: 'info',
  duration: DEFAULT_DURATION,

  show: (message, type = 'info', duration = DEFAULT_DURATION) => {
    set({ visible: true, message, type, duration });
  },

  hide: () => {
    set({ visible: false });
  },

  success: (message, duration) => {
    set({ visible: true, message, type: 'success', duration: duration ?? DEFAULT_DURATION });
  },

  error: (message, duration) => {
    set({ visible: true, message, type: 'error', duration: duration ?? DEFAULT_DURATION });
  },

  info: (message, duration) => {
    set({ visible: true, message, type: 'info', duration: duration ?? DEFAULT_DURATION });
  },

  warning: (message, duration) => {
    set({ visible: true, message, type: 'warning', duration: duration ?? DEFAULT_DURATION });
  },
}));

export const toast = {
  show: (message: string, type?: ToastType, duration?: number) =>
    useToastStore.getState().show(message, type, duration),
  hide: () => useToastStore.getState().hide(),
  success: (message: string, duration?: number) => useToastStore.getState().success(message, duration),
  error: (message: string, duration?: number) => useToastStore.getState().error(message, duration),
  info: (message: string, duration?: number) => useToastStore.getState().info(message, duration),
  warning: (message: string, duration?: number) => useToastStore.getState().warning(message, duration),
};
