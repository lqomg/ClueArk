import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { getLegalPrivacyPath } from '@/lib/legalUrls';

/** Redirect to official privacy policy document */
export function LegalPrivacyPage() {
  const { i18n } = useTranslation();

  useEffect(() => {
    window.location.replace(getLegalPrivacyPath(i18n.language));
  }, [i18n.language]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-white text-[13px] text-neutral-500">
      正在打开隐私政策…
    </div>
  );
}
