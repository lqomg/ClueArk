import { useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { deleteAccountByCredentials } from '@/api/auth';
import { ProductMark } from '@/components/brand/ProductMark';
import { LanguageSwitcher } from '@/components/i18n/LanguageSwitcher';
import { useAuthStore } from '@/stores/authStore';

export function DeleteAccountPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await deleteAccountByCredentials({ email: email.trim(), password });
      const state = useAuthStore.getState();
      if (state.user?.email?.toLowerCase() === email.trim().toLowerCase()) {
        state.clear();
      }
      setDone(true);
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : t('auth.deleteAccountFailed'));
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    'h-11 w-full rounded-xl border border-neutral-200 bg-white px-3.5 text-[14px] text-neutral-900 outline-none placeholder:text-neutral-400 focus:border-neutral-400 focus:ring-2 focus:ring-neutral-100';

  return (
    <div className="flex min-h-dvh flex-col bg-white text-neutral-900">
      <header className="mx-auto flex h-14 w-full max-w-[1600px] items-center justify-between px-5 sm:px-6 lg:px-10">
        <ProductMark variant="sidebar" to="/" className="shrink-0" />
        <LanguageSwitcher />
      </header>
      <main className="flex flex-1 items-start justify-center px-5 pb-20 pt-10">
        <div className="w-full max-w-[26rem]">
          {done ? (
            <div className="text-center">
              <CheckCircle2 className="mx-auto size-10 text-emerald-600" aria-hidden />
              <h1 className="mt-4 text-[22px] font-semibold tracking-[-0.02em]">
                {t('auth.deleteAccountSuccessTitle')}
              </h1>
              <p className="mx-auto mt-2 max-w-[20rem] text-[13px] leading-5 text-neutral-500">
                {t('auth.deleteAccountSuccessBody')}
              </p>
              <Link
                to="/"
                className="btn-primary mt-6 inline-flex min-h-10 items-center rounded-full px-5 text-[13px] font-medium"
              >
                {t('auth.deleteAccountBackHome')}
              </Link>
            </div>
          ) : (
            <>
              <h1 className="text-[22px] font-semibold tracking-[-0.02em]">
                {t('auth.deleteAccountTitle')}
              </h1>
              <p className="mt-2 text-[13px] leading-5 text-neutral-500">
                {t('auth.deleteAccountBody')}
              </p>
              <div className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-[12px] leading-5 text-red-700">
                {t('auth.deleteAccountWarning')}
              </div>
              {error ? (
                <p className="mt-4 text-[13px] leading-5 text-[#B85C4B]" role="alert">
                  {error}
                </p>
              ) : null}
              <form className="mt-5 flex flex-col gap-3" onSubmit={(event) => void onSubmit(event)}>
                <div>
                  <label htmlFor="delete-account-email" className="mb-1.5 block text-[13px] font-medium">
                    {t('auth.email')}
                  </label>
                  <input
                    id="delete-account-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={inputClass}
                    placeholder="your@email.com"
                  />
                </div>
                <div>
                  <label htmlFor="delete-account-password" className="mb-1.5 block text-[13px] font-medium">
                    {t('auth.password')}
                  </label>
                  <input
                    id="delete-account-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={inputClass}
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="mt-1 inline-flex min-h-10 items-center justify-center rounded-full bg-red-600 px-5 text-[13px] font-medium text-white transition hover:bg-red-700 disabled:opacity-50"
                >
                  {t('auth.deleteAccountSubmit')}
                </button>
                <Link
                  to="/"
                  className="inline-flex min-h-10 items-center justify-center rounded-full border border-neutral-200 px-5 text-[13px] font-medium text-neutral-800 transition hover:border-neutral-400"
                >
                  {t('auth.deleteAccountBackHome')}
                </Link>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
