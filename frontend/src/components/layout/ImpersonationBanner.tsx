import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/stores/authStore';

export function ImpersonationBanner() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const impersonation = useAuthStore((s) => s.impersonation);
  const email = useAuthStore((s) => s.user?.email);
  const clear = useAuthStore((s) => s.clear);

  if (!impersonation || !email) return null;

  return (
    <div className="flex shrink-0 items-center justify-between gap-3 bg-ark-warn/15 px-4 py-2 text-xs text-ark-warn md:px-5">
      <p className="min-w-0 truncate">{t('impersonation.banner', { email })}</p>
      <button
        type="button"
        className="shrink-0 font-medium text-ark-warn underline-offset-2 hover:underline"
        onClick={() => {
          clear();
          navigate('/', { replace: true });
        }}
      >
        {t('impersonation.exit')}
      </button>
    </div>
  );
}
