import type { WebSupportedLocale } from '@/lib/localeStorage';

export interface MeResponse {
  _id: string;
  email?: string;
  phone?: string;
  username: string;
  timeZone: string;
  locale: WebSupportedLocale;
  /** Whether login password is set; phone/Google accounts may be false */
  hasPassword?: boolean;
}
