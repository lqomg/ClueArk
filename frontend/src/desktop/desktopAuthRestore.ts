import { isTauri } from '@/lib/platform';
import type { UserRole } from '@/constants/user-role';
import {
  AUTH_STORAGE_KEY,
  getAuthStorage,
  parseAuthStorageData,
  type AuthStorageData,
} from '@/lib/authStorage';
import { normalizeAuthUser, useAuthStore } from '@/stores/authStore';

function applyAuthStorageData(data: AuthStorageData): void {
  const user = normalizeAuthUser({
    id: data.user.id,
    email: data.user.email,
    phone: data.user.phone,
    username: data.user.username,
    role: data.user.role as UserRole | undefined,
    timeZone: data.user.timeZone,
    locale: data.user.locale,
  });
  getAuthStorage().write(data);
  useAuthStore.setState({ token: data.token, user });
}

/**
 * 桌面端启动：从 Tauri 安全存储恢复登录态（优先于仅 localStorage 的场景），
 * 并将现有 localStorage 会话回填到安全存储。
 */
export async function restoreDesktopAuthSession(): Promise<boolean> {
  if (!isTauri()) return false;

  const { secureStorageGet, secureStorageSet } = await import('@/desktop/tauriBridge');
  const localData = getAuthStorage().read();

  const secureRaw = await secureStorageGet(AUTH_STORAGE_KEY);
  const secureData = secureRaw ? parseAuthStorageData(secureRaw) : null;

  if (secureData) {
    const current = useAuthStore.getState();
    if (current.token !== secureData.token || current.user?.id !== secureData.user.id) {
      applyAuthStorageData(secureData);
    } else if (!localData) {
      getAuthStorage().write(secureData);
    }
    return true;
  }

  if (localData) {
    await secureStorageSet(AUTH_STORAGE_KEY, JSON.stringify(localData));
    const current = useAuthStore.getState();
    if (!current.token) {
      applyAuthStorageData(localData);
    }
    return true;
  }

  return false;
}
