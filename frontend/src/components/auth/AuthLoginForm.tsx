import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  login as loginApi,
  loginWithOtp,
  loginWithPhone,
  sendLoginCode,
  sendPhoneLoginCode,
} from '@/api/auth';
import { normalizeCnMobile } from '@/lib/phone';
import { isLikelyMainlandChina } from '@/lib/mainlandChina';
import { normalizeLocale } from '@/lib/localeStorage';
import { useOtpResendCooldown } from '@/hooks/useOtpResendCooldown';
import { OtpSendCodeButton } from '@/pages/auth/components/OtpSendCodeButton';
import { GoogleSignInButton, isGoogleSignInEnabled } from '@/pages/auth/components/GoogleSignInButton';
import { CnPhoneField } from '@/pages/auth/components/CnPhoneField';
import { LoginMethodLinks } from '@/pages/auth/components/LoginMethodLinks';
import { authErrBoxClass, isOtpRateLimitedError } from '@/pages/auth/utils';
import type { AuthLoginMode, AuthTokenResponse } from '@/pages/auth/types';
import { readLastLoginMode, writeLastLoginMode } from '@/pages/auth/lastLoginMode';
import { AuthEmailRegisterForm } from './AuthEmailRegisterForm';
import { getAuthFormTone, type AuthFormTone } from './AuthBrandingLayout';

type Props = {
  from?: string;
  compact?: boolean;
  tone?: AuthFormTone;
  initialMode?: AuthLoginMode;
  onAuthenticated: (data: AuthTokenResponse) => Promise<void> | void;
  onCancel?: () => void;
  onModeChange?: (mode: AuthLoginMode) => void;
};

/** Default phone only for Chinese UI + mainland TZ; English etc. default email/password, avoid forcing +86 abroad. */
function preferPhoneLoginDefault(language: string): boolean {
  return isLikelyMainlandChina() && normalizeLocale(language) === 'zh-CN';
}

function resolveInitialMode(
  initialMode: AuthLoginMode | undefined,
  language: string,
): AuthLoginMode {
  if (initialMode) return initialMode;
  const remembered = readLastLoginMode();
  if (remembered) return remembered;
  return preferPhoneLoginDefault(language) ? 'phone' : 'password';
}

export function AuthLoginForm({
  from = '/app/home',
  compact = false,
  tone,
  initialMode,
  onAuthenticated,
  onModeChange,
}: Props) {
  const { t, i18n } = useTranslation();
  const formTone: AuthFormTone = tone ?? (compact ? 'app' : 'brand');
  const styles = getAuthFormTone(formTone);
  const inputClass = styles.inputClass;
  const inputFlexClass = `${styles.inputClass} min-w-0 flex-1`;
  const fieldLabelClass = styles.fieldLabelClass;
  const primaryBtnClass = styles.primaryBtnClass;
  const mainland = isLikelyMainlandChina();
  const phoneDefault = preferPhoneLoginDefault(i18n.language);
  const [mode, setMode] = useState<AuthLoginMode>(() =>
    resolveInitialMode(initialMode, i18n.language),
  );
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [phone, setPhone] = useState('');
  const [phoneCode, setPhoneCode] = useState('');
  const [phoneSent, setPhoneSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const { remaining: otpCooldown, startCooldown: startOtpCooldown, resetCooldown: resetOtpCooldown } =
    useOtpResendCooldown();

  useEffect(() => {
    if (!compact) return;
    const id = window.setTimeout(() => firstFieldRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [compact, mode]);

  useEffect(() => {
    onModeChange?.(mode);
  }, [mode, onModeChange]);

  function switchMode(next: AuthLoginMode) {
    setMode(next);
    writeLastLoginMode(next);
    setError(null);
    setOtpSent(false);
    setOtpCode('');
    setPhoneSent(false);
    setPhoneCode('');
    resetOtpCooldown();
  }

  async function onPasswordSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      writeLastLoginMode('password');
      await onAuthenticated(await loginApi({ account, password }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.loginFailed'));
    } finally {
      setLoading(false);
    }
  }

  async function onSendOtp() {
    setError(null);
    setSendingOtp(true);
    try {
      await sendLoginCode({ email: otpEmail });
      setOtpSent(true);
      startOtpCooldown();
    } catch (err) {
      if (isOtpRateLimitedError(err)) startOtpCooldown();
      setError(err instanceof Error ? err.message : t('auth.sendFailed'));
    } finally {
      setSendingOtp(false);
    }
  }

  async function onOtpSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      writeLastLoginMode('otp');
      await onAuthenticated(await loginWithOtp({ email: otpEmail, code: otpCode }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.loginFailed'));
    } finally {
      setLoading(false);
    }
  }

  async function onSendPhone() {
    setError(null);
    const normalized = normalizeCnMobile(phone);
    if (!normalized) {
      setError(t('auth.phoneInvalid'));
      return;
    }
    setSendingOtp(true);
    try {
      await sendPhoneLoginCode({ phone: normalized });
      setPhoneSent(true);
      startOtpCooldown();
    } catch (err) {
      if (isOtpRateLimitedError(err)) startOtpCooldown();
      setError(err instanceof Error ? err.message : t('auth.sendFailed'));
    } finally {
      setSendingOtp(false);
    }
  }

  async function onPhoneSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const normalized = normalizeCnMobile(phone);
      if (!normalized) {
        setError(t('auth.phoneInvalid'));
        return;
      }
      writeLastLoginMode('phone');
      await onAuthenticated(await loginWithPhone({ phone: normalized, code: phoneCode }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.loginFailed'));
    } finally {
      setLoading(false);
    }
  }

  const requiredMark = (
    <span className={formTone === 'app' ? 'text-neutral-400' : 'text-ark-accent opacity-60'}>*</span>
  );
  const subtitle =
    mode === 'register'
      ? t('auth.registerSubtitle')
      : mode === 'phone'
        ? t('auth.loginSubtitlePhone')
        : t('auth.loginSubtitle');
  const spacing = compact ? 'space-y-3.5' : 'space-y-3.5';
  const forgotLinkClass =
    formTone === 'app'
      ? 'text-xs text-neutral-500 transition-colors hover:text-neutral-800 hover:underline'
      : 'text-xs text-[#3a2416] transition-colors hover:underline';
  const registerLinkClass =
    formTone === 'app'
      ? 'font-medium text-neutral-700 underline underline-offset-[3px] decoration-neutral-300 hover:decoration-neutral-600'
      : 'font-medium text-[#3a2416] underline underline-offset-[3px] decoration-[#3a2416]/45 hover:decoration-[#3a2416]';

  if (mode === 'register') {
    return (
      <div className="flex flex-col gap-3">
        <AuthEmailRegisterForm
          tone={formTone}
          compact={compact}
          onAuthenticated={onAuthenticated}
          onBackToLogin={compact ? undefined : () => switchMode(phoneDefault ? 'phone' : 'password')}
        />
        <LoginMethodLinks
          mainland={mainland}
          mode={mode}
          onSwitch={switchMode}
          tone={formTone}
          preferPhoneDefault={phoneDefault}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {mode === 'password' ? (
        <form className={spacing} onSubmit={onPasswordSubmit}>
          {error ? <div className={authErrBoxClass}>{error}</div> : null}
          <div className="space-y-1.5">
            <label className={fieldLabelClass}>
              {t('auth.email')} {requiredMark}
            </label>
            <input
              ref={firstFieldRef}
              type="email"
              className={inputClass}
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              autoComplete="email"
              placeholder={t('auth.emailPlaceholder')}
              required
            />
          </div>
          <div className="space-y-1.5">
            <label className={fieldLabelClass}>
              {t('auth.password')} {requiredMark}
            </label>
            <input
              type="password"
              className={inputClass}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder={t('auth.password')}
              required
            />
          </div>
          <div className="flex justify-end pr-1 pt-1">
            <Link to="/forgot-password" className={forgotLinkClass}>
              {t('auth.forgotPasswordQuestion')}
            </Link>
          </div>
          <button type="submit" disabled={loading} className={primaryBtnClass}>
            <span className="relative z-10">{loading ? '…' : t('auth.login')}</span>
          </button>
        </form>
      ) : mode === 'otp' ? (
        <form className={spacing} onSubmit={onOtpSubmit}>
          {error ? <div className={authErrBoxClass}>{error}</div> : null}
          <div className="space-y-1.5">
            <label className={fieldLabelClass}>
              {t('auth.email')} {requiredMark}
            </label>
            <div className="flex min-w-0 items-stretch gap-2">
              <input
                ref={firstFieldRef}
                type="email"
                className={inputFlexClass}
                value={otpEmail}
                onChange={(e) => setOtpEmail(e.target.value)}
                autoComplete="email"
                placeholder={t('auth.emailPlaceholder')}
                required
              />
              <OtpSendCodeButton
                onClick={() => void onSendOtp()}
                sending={sendingOtp}
                sent={otpSent}
                cooldown={otpCooldown}
                emailReady={!!otpEmail.trim()}
                tone={formTone}
              />
            </div>
            {otpSent ? (
              <p className="pl-1 text-[11px] leading-relaxed text-neutral-400">
                {t('auth.codeSentLogin')}
                {otpCooldown > 0 ? (
                  <span className="mt-0.5 block text-neutral-400/80">
                    {t('auth.resendInSeconds', { seconds: otpCooldown })}
                  </span>
                ) : null}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <label className={fieldLabelClass}>
              {t('auth.codeLabel')} {requiredMark}
            </label>
            <input
              className={`${inputClass} max-w-[12rem] tracking-widest`}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              maxLength={6}
              required
            />
          </div>
          <button type="submit" disabled={loading || otpCode.length !== 6} className={primaryBtnClass}>
            <span className="relative z-10">{loading ? '…' : t('auth.login')}</span>
          </button>
        </form>
      ) : (
        <form className={spacing} onSubmit={onPhoneSubmit}>
          {error ? <div className={authErrBoxClass}>{error}</div> : null}
          <div className="space-y-1.5">
            <label className={fieldLabelClass}>
              {t('auth.phone')} {requiredMark}
            </label>
            <div className="flex min-w-0 items-stretch gap-2">
              <CnPhoneField
                value={phone}
                onChange={setPhone}
                placeholder={t('auth.phonePlaceholder')}
                required
                tone={formTone}
              />
              <OtpSendCodeButton
                onClick={() => void onSendPhone()}
                sending={sendingOtp}
                sent={phoneSent}
                cooldown={otpCooldown}
                emailReady={!!normalizeCnMobile(phone)}
                tone={formTone}
              />
            </div>
            <p className="pl-1 text-[11px] leading-relaxed text-neutral-400">
              {phoneSent ? t('auth.codeSentPhone') : t('auth.phoneHint')}
              {phoneSent && otpCooldown > 0 ? (
                <span className="mt-0.5 block text-neutral-400/80">
                  {t('auth.resendInSeconds', { seconds: otpCooldown })}
                </span>
              ) : null}
            </p>
          </div>
          <div className="space-y-1.5">
            <label className={fieldLabelClass}>
              {t('auth.codeLabel')} {requiredMark}
            </label>
            <input
              className={`${inputClass} max-w-[12rem] tracking-widest`}
              value={phoneCode}
              onChange={(e) => setPhoneCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              maxLength={6}
              required
            />
          </div>
          <button type="submit" disabled={loading || phoneCode.length < 4} className={primaryBtnClass}>
            <span className="relative z-10">{loading ? '…' : t('auth.login')}</span>
          </button>
        </form>
      )}

      <div className="relative pt-1">
        <div className="absolute inset-0 flex items-center">
          <span className={`w-full border-t ${styles.dividerLineClass}`} />
        </div>
        <div className={`relative flex justify-center text-[11px] font-medium text-neutral-400`}>
          <span className={`${styles.dividerBgClass} px-4`}>{t('auth.orDivider')}</span>
        </div>
      </div>
      {isGoogleSignInEnabled() ? (
        <GoogleSignInButton from={from} onAuthenticated={onAuthenticated} onError={setError} tone={formTone} />
      ) : null}
      <LoginMethodLinks
        mainland={mainland}
        mode={mode}
        onSwitch={switchMode}
        tone={formTone}
        preferPhoneDefault={phoneDefault}
        extra={
          <button type="button" onClick={() => switchMode('register')} className={registerLinkClass}>
            {t('auth.emailRegisterInstead')}
          </button>
        }
      />
      <p className="text-center text-[11px] leading-relaxed text-neutral-400">{subtitle}</p>
    </div>
  );
}
