import type { WebSupportedLocale } from '@/lib/localeStorage';

export interface MeResponse {
  _id: string;
  email?: string;
  phone?: string;
  username: string;
  timeZone: string;
  locale: WebSupportedLocale;
  /** 是否已设置登录密码；手机号 / Google 等账号可能为 false */
  hasPassword?: boolean;
}
