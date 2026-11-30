import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { getAuthFormTone, type AuthFormTone } from '@/components/auth/AuthBrandingLayout';
import type { LoginMode } from '../types';

export function LoginMethodLinks({
  mainland,
  mode,
  onSwitch,
  extra,
  tone = 'brand',
  preferPhoneDefault = mainland,
}: {
  mainland: boolean;
  mode: LoginMode;
  onSwitch: (mode: LoginMode) => void;
  extra?: ReactNode;
  tone?: AuthFormTone;
  /** Match default login: link "back to login" to phone only for Chinese mainland */
  preferPhoneDefault?: boolean;
}) {
  const { t } = useTranslation();
  const styles = getAuthFormTone(tone);
  const items: { mode: LoginMode; label: string }[] =
    mode === 'register'
      ? [
          {
            mode: preferPhoneDefault ? 'phone' : 'password',
            label: t('auth.hasAccount'),
          },
        ]
      : mainland
        ? mode === 'phone'
          ? [{ mode: 'password', label: t('auth.useEmail') }]
          : [
              { mode: 'phone', label: t('auth.usePhone') },
              mode === 'password'
                ? { mode: 'otp', label: t('auth.otpMode') }
                : { mode: 'password', label: t('auth.passwordMode') },
            ]
        : [
            ...(mode !== 'password' ? [{ mode: 'password' as const, label: t('auth.passwordMode') }] : []),
            ...(mode !== 'otp' ? [{ mode: 'otp' as const, label: t('auth.otpMode') }] : []),
            ...(mode !== 'phone' ? [{ mode: 'phone' as const, label: t('auth.usePhone') }] : []),
          ];

  return (
    <nav
      className={`flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[13px] leading-relaxed ${styles.navMutedClass}`}
      aria-label={t('auth.loginModeNav')}
    >
      {items.map((item, i) => (
        <span key={item.mode} className="inline-flex items-center gap-2.5">
          {i > 0 ? <span aria-hidden>·</span> : null}
          <button type="button" onClick={() => onSwitch(item.mode)} className={styles.linkClass}>
            {item.label}
          </button>
        </span>
      ))}
      {extra ? (
        <span className="inline-flex items-center gap-2.5">
          {items.length > 0 ? <span aria-hidden>·</span> : null}
          {extra}
        </span>
      ) : null}
    </nav>
  );
}
