import { create } from 'zustand';
import type { UserRole } from '@/constants/user-role';
import { normalizeUserTimeZone } from '@/lib/datetime';
import { normalizeLocale, type WebSupportedLocale } from '@/lib/localeStorage';
import type { AuthTokenResponse } from '@/pages/auth/types';
import { useNotificationUnreadStore } from '@/stores/notificationUnreadStore';
import { getAuthStorage, type AuthStorageData } from '@/lib/authStorage';
export interface AuthUser {
  id: string;
  email?: string;
  phone?: string;
  username: string;
  timeZone: string;
  locale: WebSupportedLocale;
  /** Backend JWT validates DB role; regular users are `user` */
  role?: UserRole;
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  impersonation: boolean;
  setSession: (token: string, user: AuthUser, opts?: { impersonation?: boolean }) => void;
  patchUser: (patch: Partial<Pick<AuthUser, 'username' | 'email' | 'phone' | 'timeZone' | 'locale'>>) => void;
  clear: () => void;
  hydrate: () => void;
}

export function normalizeAuthUser(partial: {
  id: string;
  email?: string;
  phone?: string;
  username: string;
  timeZone?: string | null;
  locale?: string | null;
  role?: UserRole;
}): AuthUser {
  return {
    id: partial.id,
    email: partial.email,
    phone: partial.phone,
    username: partial.username,
    role: partial.role,
    timeZone: normalizeUserTimeZone(partial.timeZone),
    locale: normalizeLocale(partial.locale),
  };
}

export function authUserFromTokenResponse(data: AuthTokenResponse): AuthUser {
  const uid = data.user.id || data.user._id;
  return normalizeAuthUser({
    id: uid,
    email: data.user.email,
    phone: data.user.phone,
    username: data.user.username,
    role: data.user.role,
    timeZone: data.user.timeZone,
    locale: data.user.locale,
  });
}

function readStorage(): { token: string | null; user: AuthUser | null; impersonation: boolean } {
  const data = getAuthStorage().read();
  if (!data) return { token: null, user: null, impersonation: false };
  return {
    token: data.token,
    impersonation: data.impersonation === true,
    user: normalizeAuthUser({
      id: data.user.id,
      email: data.user.email,
      phone: data.user.phone,
      username: data.user.username,
      role: data.user.role as UserRole | undefined,
      timeZone: data.user.timeZone,
      locale: data.user.locale,
    }),
  };
}

function writeStorage(token: string, user: AuthUser, impersonation: boolean): void {
  const payload: AuthStorageData = {
    token,
    impersonation: impersonation || undefined,
    user: {
      id: user.id,
      email: user.email,
      phone: user.phone,
      username: user.username,
      role: user.role,
      timeZone: user.timeZone,
      locale: user.locale,
    },
  };
  getAuthStorage().write(payload);
}

const initial = readStorage();

export const useAuthStore = create<AuthState>((set) => ({
  token: initial.token,
  user: initial.user,
  impersonation: initial.impersonation,
  setSession: (token, user, opts) => {
    const normalized = normalizeAuthUser(user);
    const impersonation = opts?.impersonation === true;
    writeStorage(token, normalized, impersonation);
    set({ token, user: normalized, impersonation });
  },
  patchUser: (patch) =>
    set((s) => {
      if (!s.user || !s.token) return s;
      const user = normalizeAuthUser({ ...s.user, ...patch });
      writeStorage(s.token, user, s.impersonation);
      return { user };
    }),
  clear: () => {
    getAuthStorage().clear();
    useNotificationUnreadStore.getState().reset();
    void import('@/pages/app/home/homeFeedSession').then(({ clearHomeFeedSession }) => {
      clearHomeFeedSession();
    });
    void import('@/stores/hengChatStore').then(({ useHengChatStore }) => {
      useHengChatStore.setState({
        session: null,
        live: null,
        draft: '',
        error: null,
        restoring: false,
        busy: false,
      });
    });
    set({ token: null, user: null, impersonation: false });
  },
  hydrate: () => {
    const { token, user, impersonation } = readStorage();
    set({ token, user, impersonation });
  },
}));
