import { useTranslation } from 'react-i18next';
import { KeyRound } from 'lucide-react';
import { Button, FormField, Input, Select } from '@/components/ui';
import { COMMON_IANA_TIME_ZONES } from '@/lib/datetime';
import type { WebSupportedLocale } from '@/lib/localeStorage';

export function AccountSettingsSection({
  email,
  phone,
  usernameDraft,
  onUsernameChange,
  tzDraft,
  onTzChange,
  localeDraft,
  onLocaleChange,
  onSaveProfile,
  profileDirty,
  profileSaving,
}: {
  email?: string;
  phone?: string;
  usernameDraft: string;
  onUsernameChange: (value: string) => void;
  tzDraft: string;
  onTzChange: (value: string) => void;
  localeDraft: WebSupportedLocale;
  onLocaleChange: (value: WebSupportedLocale) => void;
  onSaveProfile: (e: React.FormEvent) => void;
  profileDirty: boolean;
  profileSaving: boolean;
}) {
  const { t } = useTranslation();

  return (
    <form className="mx-auto flex max-w-xl flex-col gap-5" onSubmit={onSaveProfile}>
      <p className="text-[13px] leading-relaxed text-neutral-500">{t('profile.accountHint')}</p>

      <FormField label={t('profile.username')} id="profile-username">
        <Input
          id="profile-username"
          value={usernameDraft}
          onChange={(e) => onUsernameChange(e.target.value)}
          placeholder={t('profile.displayNamePlaceholder')}
          maxLength={64}
          autoComplete="username"
        />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t('profile.email')} id="profile-email">
          <Input id="profile-email" value={email || '—'} readOnly disabled className="text-neutral-400" />
        </FormField>
        <FormField label={t('profile.phone')} id="profile-phone">
          <Input id="profile-phone" value={phone || '—'} readOnly disabled className="text-neutral-400" />
        </FormField>
      </div>

      <SettingsPrefRow
        title={t('profile.timezone')}
        hint={t('profile.accountHint')}
        control={
          <Select
            id="profile-timezone"
            value={tzDraft}
            onChange={(e) => onTzChange(e.target.value)}
            className="min-w-[10rem] max-w-[14rem]"
          >
            {COMMON_IANA_TIME_ZONES.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </Select>
        }
      />

      <SettingsPrefRow
        title={t('profile.language')}
        hint={t('profile.subtitle')}
        control={
          <Select
            id="profile-locale"
            value={localeDraft}
            onChange={(e) => onLocaleChange(e.target.value as WebSupportedLocale)}
            className="min-w-[8rem]"
          >
            <option value="zh-CN">{t('profile.langZhCN')}</option>
            <option value="en">{t('profile.langEn')}</option>
            <option value="ja">{t('profile.langJa')}</option>
            <option value="ko">{t('profile.langKo')}</option>
          </Select>
        }
      />

      <div className="flex justify-end border-t border-neutral-100 pt-4">
        <Button type="submit" variant="primary" size="md" disabled={!profileDirty || profileSaving}>
          {profileSaving ? t('profile.saving') : t('profile.save')}
        </Button>
      </div>
    </form>
  );
}

export function SecuritySettingsSection({
  hasPassword,
  oldPassword,
  newPassword,
  onOldPasswordChange,
  onNewPasswordChange,
  onChangePassword,
  pwdLoading,
}: {
  hasPassword: boolean;
  oldPassword: string;
  newPassword: string;
  onOldPasswordChange: (value: string) => void;
  onNewPasswordChange: (value: string) => void;
  onChangePassword: (e: React.FormEvent) => void;
  pwdLoading: boolean;
}) {
  const { t } = useTranslation();
  const canSubmit = Boolean(newPassword) && (hasPassword ? Boolean(oldPassword) : true);

  return (
    <form className="mx-auto flex max-w-xl flex-col gap-5" onSubmit={onChangePassword}>
      <p className="text-[13px] leading-relaxed text-neutral-500">
        {t(hasPassword ? 'profile.securityHint' : 'profile.setPasswordHint')}
      </p>
      {hasPassword ? (
        <FormField label={t('profile.oldPassword')} id="profile-old-password">
          <Input
            id="profile-old-password"
            type="password"
            placeholder={t('profile.oldPasswordPlaceholder')}
            value={oldPassword}
            onChange={(e) => onOldPasswordChange(e.target.value)}
            autoComplete="current-password"
          />
        </FormField>
      ) : null}
      <FormField label={t('profile.newPassword')} id="profile-new-password">
        <Input
          id="profile-new-password"
          type="password"
          placeholder={t('auth.passwordPlaceholder')}
          value={newPassword}
          onChange={(e) => onNewPasswordChange(e.target.value)}
          autoComplete="new-password"
        />
      </FormField>
      <div className="flex items-center justify-between gap-3 border-t border-neutral-100 pt-4">
        <p className="inline-flex items-center gap-1.5 text-[11px] text-neutral-400">
          <KeyRound className="size-3.5" aria-hidden />
          {t('profile.passwordHint')}
        </p>
        <Button type="submit" variant="primary" size="md" disabled={pwdLoading || !canSubmit}>
          {pwdLoading
            ? t(hasPassword ? 'profile.updatingPassword' : 'profile.settingPassword')
            : t(hasPassword ? 'profile.updatePassword' : 'profile.setPassword')}
        </Button>
      </div>
    </form>
  );
}

function SettingsPrefRow({
  title,
  hint,
  control,
}: {
  title: string;
  hint: string;
  control: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-neutral-100 bg-neutral-50/50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-neutral-900">{title}</p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-neutral-400">{hint}</p>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}
