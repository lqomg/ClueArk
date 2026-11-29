import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  bindEmail,
  bindPhone,
  sendBindEmailCode,
  sendBindPhoneCode,
} from '@/api/auth';
import { Button, FormField, Input } from '@/components/ui';
import { normalizeCnMobile, sanitizeCnMobileInput } from '@/lib/phone';
import type { AuthTokenResponse } from '@/pages/auth/types';
import { useOtpResendCooldown } from '@/hooks/useOtpResendCooldown';
import { FormFeedback } from './FormFeedback';

export function BindPhoneSection({
  phone,
  onBound,
}: {
  phone?: string;
  onBound: (data: AuthTokenResponse) => void;
}) {
  const { t } = useTranslation();
  const [phoneDraft, setPhoneDraft] = useState('');
  const [phoneCode, setPhoneCode] = useState('');
  const [phoneErr, setPhoneErr] = useState<string | null>(null);
  const [phoneMsg, setPhoneMsg] = useState<string | null>(null);
  const [sendingPhone, setSendingPhone] = useState(false);
  const [phoneSent, setPhoneSent] = useState(false);
  const [savingPhone, setSavingPhone] = useState(false);
  const phoneCd = useOtpResendCooldown();

  async function onSendPhone() {
    setPhoneErr(null);
    setPhoneMsg(null);
    const normalized = normalizeCnMobile(phoneDraft);
    if (!normalized) {
      setPhoneErr(t('auth.phoneInvalid'));
      return;
    }
    setSendingPhone(true);
    try {
      await sendBindPhoneCode({ phone: normalized });
      setPhoneSent(true);
      phoneCd.startCooldown();
    } catch (e) {
      setPhoneErr(e instanceof Error ? e.message : t('auth.sendFailed'));
    } finally {
      setSendingPhone(false);
    }
  }

  async function onBindPhone(e: React.FormEvent) {
    e.preventDefault();
    setPhoneErr(null);
    setPhoneMsg(null);
    const normalized = normalizeCnMobile(phoneDraft);
    if (!normalized) {
      setPhoneErr(t('auth.phoneInvalid'));
      return;
    }
    setSavingPhone(true);
    try {
      const data = await bindPhone({ phone: normalized, code: phoneCode });
      onBound(data);
      setPhoneMsg(t('profile.phoneBound'));
      setPhoneDraft('');
      setPhoneCode('');
    } catch (err) {
      setPhoneErr(err instanceof Error ? err.message : t('auth.loginFailed'));
    } finally {
      setSavingPhone(false);
    }
  }

  return (
    <form className="mx-auto flex max-w-xl flex-col gap-4" onSubmit={onBindPhone}>
      <p className="text-[13px] leading-relaxed text-neutral-500">{t('profile.bindPhoneHint')}</p>
      {phone ? (
        <p className="text-[13px] text-neutral-700">
          {t('profile.phone')}：{phone}
        </p>
      ) : null}
      {phoneErr ? <FormFeedback type="error" message={phoneErr} /> : null}
      {phoneMsg ? <FormFeedback type="success" message={phoneMsg} /> : null}
      <FormField label={t('auth.phone')} id="bind-phone">
        <div className="flex items-stretch rounded-xl border border-neutral-200 bg-white focus-within:border-neutral-400 focus-within:ring-1 focus-within:ring-neutral-300">
          <span className="flex select-none items-center border-r border-neutral-100 px-3 text-sm font-medium tabular-nums text-neutral-400">
            +86
          </span>
          <Input
            id="bind-phone"
            value={phoneDraft}
            onChange={(e) => setPhoneDraft(sanitizeCnMobileInput(e.target.value))}
            placeholder={t('auth.phonePlaceholder')}
            inputMode="numeric"
            autoComplete="tel"
            className="border-0 bg-transparent focus:border-transparent focus:ring-0"
          />
        </div>
      </FormField>
      <div className="flex flex-wrap gap-2">
        <Input
          value={phoneCode}
          onChange={(e) => setPhoneCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="000000"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          className="max-w-[8rem] tracking-widest"
        />
        <Button
          type="button"
          variant="secondary"
          disabled={sendingPhone || phoneCd.remaining > 0 || !normalizeCnMobile(phoneDraft)}
          onClick={() => void onSendPhone()}
        >
          {phoneCd.remaining > 0
            ? t('auth.resendInSeconds', { seconds: phoneCd.remaining })
            : t('auth.sendCode')}
        </Button>
      </div>
      {phoneSent ? <p className="text-[12px] text-neutral-400">{t('auth.codeSentPhone')}</p> : null}
      <div className="flex justify-end border-t border-neutral-100 pt-4">
        <Button type="submit" variant="primary" disabled={savingPhone || phoneCode.length < 4}>
          {t('profile.bindPhone')}
        </Button>
      </div>
    </form>
  );
}

export function BindEmailSection({
  email,
  onBound,
}: {
  email?: string;
  onBound: (data: AuthTokenResponse) => void;
}) {
  const { t } = useTranslation();
  const [emailDraft, setEmailDraft] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [emailErr, setEmailErr] = useState<string | null>(null);
  const [emailMsg, setEmailMsg] = useState<string | null>(null);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const emailCd = useOtpResendCooldown();

  async function onSendEmail() {
    setEmailErr(null);
    setEmailMsg(null);
    if (!emailDraft.trim()) return;
    setSendingEmail(true);
    try {
      await sendBindEmailCode({ email: emailDraft.trim() });
      emailCd.startCooldown();
    } catch (e) {
      setEmailErr(e instanceof Error ? e.message : t('auth.sendFailed'));
    } finally {
      setSendingEmail(false);
    }
  }

  async function onBindEmail(e: React.FormEvent) {
    e.preventDefault();
    setEmailErr(null);
    setEmailMsg(null);
    setSavingEmail(true);
    try {
      const data = await bindEmail({ email: emailDraft.trim(), code: emailCode });
      onBound(data);
      setEmailMsg(t('profile.emailBound'));
      setEmailDraft('');
      setEmailCode('');
    } catch (err) {
      setEmailErr(err instanceof Error ? err.message : t('auth.loginFailed'));
    } finally {
      setSavingEmail(false);
    }
  }

  return (
    <form className="mx-auto flex max-w-xl flex-col gap-4" onSubmit={onBindEmail}>
      <p className="text-[13px] leading-relaxed text-neutral-500">{t('profile.bindEmailHint')}</p>
      {email ? (
        <p className="text-[13px] text-neutral-700">
          {t('profile.email')}：{email}
        </p>
      ) : null}
      {emailErr ? <FormFeedback type="error" message={emailErr} /> : null}
      {emailMsg ? <FormFeedback type="success" message={emailMsg} /> : null}
      <FormField label={t('auth.email')} id="bind-email">
        <Input
          id="bind-email"
          type="email"
          value={emailDraft}
          onChange={(e) => setEmailDraft(e.target.value)}
          placeholder={t('auth.emailPlaceholder')}
          autoComplete="email"
        />
      </FormField>
      <div className="flex flex-wrap gap-2">
        <Input
          value={emailCode}
          onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="000000"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          className="max-w-[8rem] tracking-widest"
        />
        <Button
          type="button"
          variant="secondary"
          disabled={sendingEmail || emailCd.remaining > 0 || !emailDraft.trim()}
          onClick={() => void onSendEmail()}
        >
          {emailCd.remaining > 0
            ? t('auth.resendInSeconds', { seconds: emailCd.remaining })
            : t('auth.sendCode')}
        </Button>
      </div>
      <div className="flex justify-end border-t border-neutral-100 pt-4">
        <Button type="submit" variant="primary" disabled={savingEmail || emailCode.length !== 6}>
          {t('profile.bindEmail')}
        </Button>
      </div>
    </form>
  );
}
