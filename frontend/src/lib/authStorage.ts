/**
 * Auth session storage abstraction.
 *
 * Default implementation is `localStorage` (shared by web and desktop).
 * Desktop also mirrors to Tauri `clueark-auth.dat` alongside `localStorage`,
 * so autostart (silent tray) can restore the session and connect the notification WebSocket.
 */
const AUTH_STORAGE_KEY = 'clueark_auth';

export { AUTH_STORAGE_KEY };

export interface AuthStorageData {
  token: string;
  user: {
    id: string;
    email?: string;
    phone?: string;
    username: string;
    role?: string;
    timeZone?: string | null;
    locale?: string | null;
  };
  /** Ops impersonation login: browser session only, unrelated to the user's own login */
  impersonation?: boolean;
}

export interface AuthStorage {
  read(): AuthStorageData | null;
  write(data: AuthStorageData): void;
  clear(): void;
}

export function parseAuthStorageData(raw: string): AuthStorageData | null {
  try {
    const parsed = JSON.parse(raw) as AuthStorageData;
    if (!parsed?.token || !parsed?.user?.id || !parsed.user.username) {
      return null;
    }
    if (!parsed.user.email && !parsed.user.phone) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function mirrorAuthToDesktopStore(data: AuthStorageData | null): void {
  if (typeof window === 'undefined') return;
  void import('@/lib/platform')
    .then(({ isTauri }) => {
      if (!isTauri()) return;
      return import('@/desktop/tauriBridge');
    })
    .then((bridge) => {
      if (!bridge) return;
      if (!data) {
        void bridge.secureStorageRemove(AUTH_STORAGE_KEY);
        return;
      }
      void bridge.secureStorageSet(AUTH_STORAGE_KEY, JSON.stringify(data));
    })
    .catch(() => {});
}

class LocalStorageAuthStorage implements AuthStorage {
  read(): AuthStorageData | null {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) return null;
      return parseAuthStorageData(raw);
    } catch {
      return null;
    }
  }

  write(data: AuthStorageData): void {
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(data));
    } catch {
      /* Ignore quota or private mode */
    }
    mirrorAuthToDesktopStore(data);
  }

  clear(): void {
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    mirrorAuthToDesktopStore(null);
  }
}

let impl: AuthStorage = new LocalStorageAuthStorage();

export function getAuthStorage(): AuthStorage {
  return impl;
}

/**
 * Desktop may replace this with a secure storage implementation later;
 * replacement must keep read() synchronous (startup hydrate does not await IPC).
 */
export function setAuthStorage(storage: AuthStorage): void {
  impl = storage;
}
