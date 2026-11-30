import type { LoginMode } from '@/pages/auth/types';

const STORAGE_KEY = 'clueark_last_login_mode';

/** Persisted login method (excludes register) */
export type PersistedLoginMode = Exclude<LoginMode, 'register'>;

function isPersistedLoginMode(value: string): value is PersistedLoginMode {
  return value === 'password' || value === 'otp' || value === 'phone';
}

/** Read last login method; null if missing or invalid */
export function readLastLoginMode(): PersistedLoginMode | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)?.trim() ?? '';
    return isPersistedLoginMode(raw) ? raw : null;
  } catch {
    return null;
  }
}

/** Remember chosen login method for default next time dialog opens */
export function writeLastLoginMode(mode: LoginMode): void {
  if (mode === 'register') return;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* Ignore quota or private mode */
  }
}
