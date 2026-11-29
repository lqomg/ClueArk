import { useEffect, useState } from 'react';
import { App as AntApp, ConfigProvider, Spin } from 'antd';
import { BrowserRouter } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AppRouter } from '@/app/AppRouter';
import { AuthBootstrap } from '@/features/auth/AuthBootstrap';
import { useAuthStore } from '@/features/auth/authStore';
import { antdLocaleFor } from '@/i18n/antdLocale';
import type { AdminSupportedLocale } from '@/i18n/localeStorage';

function AppContent() {
  const authReady = useAuthStore((s) => s.authReady);

  if (!authReady) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Spin size="large" />
      </div>
    );
  }

  return <AppRouter />;
}

export function App() {
  const { i18n } = useTranslation();
  const [locale, setLocale] = useState<AdminSupportedLocale>(
    (i18n.language as AdminSupportedLocale) || 'en',
  );

  useEffect(() => {
    const onLang = (lng: string) => setLocale(lng as AdminSupportedLocale);
    i18n.on('languageChanged', onLang);
    setLocale((i18n.language as AdminSupportedLocale) || 'en');
    return () => {
      i18n.off('languageChanged', onLang);
    };
  }, [i18n]);

  return (
    <ConfigProvider
      locale={antdLocaleFor(locale)}
      theme={{
        token: {
          colorPrimary: '#1677ff',
          borderRadius: 6,
        },
      }}
    >
      <AntApp>
        <BrowserRouter>
          <AuthBootstrap />
          <AppContent />
        </BrowserRouter>
      </AntApp>
    </ConfigProvider>
  );
}
