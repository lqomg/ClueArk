import type { LoginMode } from '@/pages/auth/types';

const STORAGE_KEY = 'clueark_last_login_mode';

/** 可记忆的登录方式（不含注册） */
export type PersistedLoginMode = Exclude<LoginMode, 'register'>;

function isPersistedLoginMode(value: string): value is PersistedLoginMode {
  return value === 'password' || value === 'otp' || value === 'phone';
}

/** 读取上次登录方式；无记录或非法值返回 null */
export function readLastLoginMode(): PersistedLoginMode | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)?.trim() ?? '';
    return isPersistedLoginMode(raw) ? raw : null;
  } catch {
    return null;
  }
}

/** 记住本次选用的登录方式，供下次打开弹层默认选中 */
export function writeLastLoginMode(mode: LoginMode): void {
  if (mode === 'register') return;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* 配额或隐私模式忽略 */
  }
}
