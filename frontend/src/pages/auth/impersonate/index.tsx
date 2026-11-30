import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { exchangeImpersonation } from '@/api/auth';
import { authUserFromTokenResponse, useAuthStore } from '@/stores/authStore';
import { changeWebLanguage } from '@/i18n';

function readCodeFromHash(): string {
  const raw = window.location.hash.replace(/^#/, '').trim();
  if (!raw) return '';
  const fromQuery = new URLSearchParams(raw).get('code');
  return (fromQuery ?? raw).trim();
}

export function ImpersonatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = readCodeFromHash();
    if (!code) {
      setError(t('impersonation.missingCode'));
      return;
    }
    let cancelled = false;
    void exchangeImpersonation(code)
      .then((data) => {
        if (cancelled) return;
        const user = authUserFromTokenResponse(data);
        setSession(data.access_token, user, { impersonation: true });
        changeWebLanguage(user.locale);
        window.history.replaceState(null, '', '/app/home');
        navigate('/app/home', { replace: true });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : t('impersonation.failed'));
      });
    return () => {
      cancelled = true;
    };
  }, [navigate, setSession, t]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-ark-bg px-6">
      <p className={`text-sm ${error ? 'text-ark-danger' : 'text-ark-muted'}`}>
        {error ?? t('impersonation.exchanging')}
      </p>
    </div>
  );
}
