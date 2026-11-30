/**
 * 登录态存储抽象。
 *
 * 当前默认实现为 `localStorage`（Web 与桌面共用）。
 * 桌面端在 `localStorage` 之外同步镜像到 Tauri `clueark-auth.dat`，
 * 供开机自启（静默托盘）时恢复会话并连接通知 WebSocket。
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
  /** 运营模拟登录：仅本浏览器会话，与用户自己的登录无关 */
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
      /* 配额或隐私模式忽略 */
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
 * 桌面端后续可调用此函数替换为安全存储实现；
 * 替换实现需保证 read() 同步可用（启动 hydrate 不等待 IPC）。
 */
export function setAuthStorage(storage: AuthStorage): void {
  impl = storage;
}
