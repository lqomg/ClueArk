import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { getLegalTermsPath } from '@/lib/legalUrls';

/** Redirect to official terms document */
export function LegalTermsPage() {
  const { i18n } = useTranslation();

  useEffect(() => {
    window.location.replace(getLegalTermsPath(i18n.language));
  }, [i18n.language]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-white text-[13px] text-neutral-500">
      正在打开用户协议…
    </div>
  );
}
