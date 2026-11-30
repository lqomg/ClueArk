import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyRound, Mail, MonitorSmartphone, Shield, Smartphone, UserRound } from 'lucide-react';
import { changePassword as changePasswordApi, getMe, saveProfile } from '@/api/users';
import {
  AccountSettingsSection,
  SecuritySettingsSection,
} from '@/pages/app/me/components/AccountSettingsSections';
import { BindEmailSection, BindPhoneSection } from '@/pages/app/me/components/BindCredentialSections';
import { DesktopPreferencesSection } from '@/pages/app/me/components/DesktopPreferencesSection';
import { SettingsDialogShell, type SettingsNavItem } from '@/pages/app/me/components/SettingsDialogShell';
import { authUserFromTokenResponse, useAuthStore } from '@/stores/authStore';
import type { AuthTokenResponse } from '@/pages/auth/types';
import { normalizeUserTimeZone } from '@/lib/datetime';
import { getWebLocale, normalizeLocale, type WebSupportedLocale } from '@/lib/localeStorage';
import { changeWebLanguage } from '@/i18n';
import { UserAvatar } from '@/components/user/UserAvatar';
import { userDisplayName } from '@/lib/user-display';
import { useExperienceShell } from '@/hooks/useExperienceShell';
import { toast } from '@/stores/useToastStore';
import type { MeResponse } from './types';

type SectionId = 'account' | 'security' | 'phone' | 'email' | 'desktop';

function savedUsername(me: MeResponse | null, user: { username?: string } | null): string {
  return (me?.username ?? user?.username ?? '').trim();
}

function savedTimeZone(me: MeResponse | null, user: { timeZone?: string } | null): string {
  return normalizeUserTimeZone(me?.timeZone ?? user?.timeZone);
}

function savedLocale(me: MeResponse | null, user: { locale?: string } | null): WebSupportedLocale {
  return normalizeLocale(me?.locale ?? user?.locale ?? getWebLocale());
}

export function ProfilePage() {
  const { t } = useTranslation();
  const shell = useExperienceShell();
  const user = useAuthStore((s) => s.user);
  const impersonation = useAuthStore((s) => s.impersonation);
  const patchUser = useAuthStore((s) => s.patchUser);
  const setSession = useAuthStore((s) => s.setSession);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [usernameDraft, setUsernameDraft] = useState('');
  const [tzDraft, setTzDraft] = useState('');
  const [localeDraft, setLocaleDraft] = useState<WebSupportedLocale>(getWebLocale());
  const [profileSaving, setProfileSaving] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwdLoading, setPwdLoading] = useState(false);
  const [section, setSection] = useState<SectionId>('account');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getMe();
        if (!cancelled) {
          setMe(data);
          setUsernameDraft(data.username ?? '');
          setTzDraft(normalizeUserTimeZone(data.timeZone));
          const locale = savedLocale(data, null);
          setLocaleDraft(locale);
          changeWebLanguage(locale);
          patchUser({
            username: data.username,
            email: data.email,
            phone: data.phone,
            timeZone: data.timeZone,
            locale: data.locale,
          });
        }
      } catch {
        if (!cancelled) setMe(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [patchUser]);

  const profileDirty = useMemo(() => {
    const username = usernameDraft.trim();
    if (!username) return false;
    return (
      username !== savedUsername(me, user) ||
      tzDraft !== savedTimeZone(me, user) ||
      localeDraft !== savedLocale(me, user)
    );
  }, [usernameDraft, tzDraft, localeDraft, me, user]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const username = usernameDraft.trim();
    if (!username) {
      toast.error(t('profile.username') + ' required');
      return;
    }
    const timeZone = tzDraft.trim();
    const normalized = normalizeUserTimeZone(timeZone);
    if (normalized !== timeZone) {
      toast.error('Invalid timezone');
      return;
    }
    if (!profileDirty) return;

    setProfileSaving(true);
    try {
      const updated = await saveProfile({ username, timeZone, locale: localeDraft });
      setMe(updated);
      setUsernameDraft(updated.username);
      setTzDraft(normalizeUserTimeZone(updated.timeZone));
      const nextLocale = savedLocale(updated, null);
      setLocaleDraft(nextLocale);
      changeWebLanguage(nextLocale);
      patchUser({ username: updated.username, timeZone: updated.timeZone, locale: updated.locale });
      toast.success(t('profile.saved'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setProfileSaving(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    const isSetMode = me?.hasPassword !== true;
    setPwdLoading(true);
    try {
      const res = await changePasswordApi(
        isSetMode ? { newPassword } : { oldPassword, newPassword },
      );
      if (res?.access_token && user) {
        setSession(res.access_token, user);
      }
      setOldPassword('');
      setNewPassword('');
      setMe((prev) => (prev ? { ...prev, hasPassword: true } : prev));
      toast.success(t(isSetMode ? 'profile.passwordSet' : 'profile.passwordUpdated'));
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t(isSetMode ? 'profile.setPasswordFailed' : 'profile.passwordUpdateFailed'),
      );
    } finally {
      setPwdLoading(false);
    }
  }

  const email = me?.email ?? user?.email ?? '';
  const phone = me?.phone ?? user?.phone ?? '';
  const preview = userDisplayName({ email, phone, username: usernameDraft || user?.username });
  const avatarUser = {
    id: me?._id ?? user?.id,
    email,
    phone,
    username: usernameDraft || user?.username,
  };

  function handleBound(data: AuthTokenResponse) {
    const next = authUserFromTokenResponse(data);
    setSession(data.access_token, next);
    setMe((prev) =>
      prev
        ? { ...prev, email: next.email, phone: next.phone, username: next.username }
        : prev,
    );
    patchUser({ email: next.email, phone: next.phone, username: next.username });
  }

  const accountGroup = t('profile.accountEyebrow');
  const connectGroup = t('profile.connectGroup');

  const navItems: SettingsNavItem[] = [
    {
      id: 'account',
      label: t('profile.accountTitle'),
      icon: <UserRound className="size-3.5" strokeWidth={1.75} aria-hidden />,
      group: accountGroup,
    },
    ...(impersonation
      ? []
      : [
          {
            id: 'security' as const,
            label: t(me?.hasPassword === true ? 'profile.security' : 'profile.setPassword'),
            icon: <Shield className="size-3.5" strokeWidth={1.75} aria-hidden />,
            group: accountGroup,
          },
        ]),
    ...(impersonation
      ? []
      : [
          {
            id: 'phone' as const,
            label: t('profile.bindPhone'),
            icon: <Smartphone className="size-3.5" strokeWidth={1.75} aria-hidden />,
            group: connectGroup,
          },
          {
            id: 'email' as const,
            label: t('profile.bindEmail'),
            icon: <Mail className="size-3.5" strokeWidth={1.75} aria-hidden />,
            group: connectGroup,
          },
        ]),
    ...(shell === 'desktop'
      ? [
          {
            id: 'desktop' as const,
            label: t('profile.desktopSection'),
            icon: <MonitorSmartphone className="size-3.5" strokeWidth={1.75} aria-hidden />,
            group: t('profile.desktopEyebrow'),
          },
        ]
      : []),
  ];

  const activeTitle =
    navItems.find((item) => item.id === section)?.label ?? t('profile.title');

  const sidebarHeader = (
    <div className="flex items-center gap-2.5">
      <UserAvatar user={avatarUser} size={36} />
      <div className="min-w-0">
        <p className="truncate text-[13px] font-semibold text-neutral-900">{preview}</p>
        <p className="truncate text-[11px] text-neutral-400">{email || phone || '—'}</p>
      </div>
    </div>
  );

  return (
    <>
      {/* Keep outlet height so sidebar/workspace stay visible behind the dialog */}
      <div className="min-h-0 flex-1" aria-hidden />
      <SettingsDialogShell
        title={activeTitle}
        navItems={navItems}
        activeId={section}
        onSelect={(id) => setSection(id as SectionId)}
        sidebarHeader={sidebarHeader}
      >
        {section === 'account' ? (
          <AccountSettingsSection
            email={email}
            phone={phone}
            usernameDraft={usernameDraft}
            onUsernameChange={setUsernameDraft}
            tzDraft={tzDraft}
            onTzChange={setTzDraft}
            localeDraft={localeDraft}
            onLocaleChange={setLocaleDraft}
            onSaveProfile={handleSaveProfile}
            profileDirty={profileDirty}
            profileSaving={profileSaving}
          />
        ) : null}
        {section === 'security' && !impersonation ? (
          <SecuritySettingsSection
            hasPassword={me?.hasPassword === true}
            oldPassword={oldPassword}
            newPassword={newPassword}
            onOldPasswordChange={setOldPassword}
            onNewPasswordChange={setNewPassword}
            onChangePassword={changePassword}
            pwdLoading={pwdLoading}
          />
        ) : null}
        {section === 'phone' && !impersonation ? (
          <BindPhoneSection phone={phone} onBound={handleBound} />
        ) : null}
        {section === 'email' && !impersonation ? (
          <BindEmailSection email={email} onBound={handleBound} />
        ) : null}
        {section === 'desktop' ? <DesktopPreferencesSection embedded /> : null}
        {section === 'security' && impersonation ? (
          <p className="flex items-center gap-2 text-[13px] text-neutral-400">
            <KeyRound className="size-4" aria-hidden />
            {t('profile.securityHint')}
          </p>
        ) : null}
      </SettingsDialogShell>
    </>
  );
}
