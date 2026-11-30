import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuthStore } from '@/stores/authStore';
import { RequireAuth } from '@/routes/RequireAuth';
import { AppShell } from '@/components/layout/AppShell';
import { ConfirmProvider } from '@/components/ui';
import { ImpersonatePage } from '@/pages/auth/impersonate';
import { RegisterPage } from '@/pages/auth/register';
import { ForgotPasswordPage } from '@/pages/auth/forgot-password';
import { publicLoginPath } from '@/pages/auth/utils';
import { LegalTermsPage } from '@/pages/legal/terms';
import { LegalPrivacyPage } from '@/pages/legal/privacy';
import {
  NotificationDeepLink,
  NotificationsIndexRedirect,
} from '@/pages/app/notifications/NotificationDeepLink';
import { HomePage } from '@/pages/app/home';
import { ExplorePage } from '@/pages/app/explore';
import { MyTopicsPage } from '@/pages/app/my-topics';
import { HengChatRoutePage } from '@/pages/app/chats';
import { TopicReadPage } from '@/pages/app/topics/TopicReadPage';
import { TopicDevelopmentPage } from '@/pages/app/topics/development';
import { TopicFeedItemPage } from '@/pages/app/topics/item';
import { ProfilePage } from '@/pages/app/me';
import { useDesktopShellBootstrap } from '@/hooks/useDesktopShellBootstrap';
import { NotificationAlertHost } from '@/components/notifications/NotificationAlertHost';
import { MonitorSettingsRedirect } from '@/pages/app/topics/settings';
import { AppNavigationBridge } from '@/components/notifications/AppNavigationBridge';
import { useNotificationRuntimeBootstrap } from '@/notifications/notificationRuntime';
import { useDesktopExternalLinks } from '@/hooks/useDesktopExternalLinks';
import { ThemeBootstrap } from '@/components/ThemeBootstrap';
import { PublicDiscoveryPage } from '@/pages/public/discover';
import { DeleteAccountPage } from '@/pages/public/delete-account';
import { DocumentSeo } from '@/components/seo/DocumentSeo';
import { PublicLocaleSync } from '@/components/i18n/PublicLocaleSync';
import { GuestAuthDialogHost } from '@/components/auth/GuestAuthDialogHost';

function AppBootstrap() {
  const hydrateAuth = useAuthStore((s) => s.hydrate);
  useEffect(() => {
    hydrateAuth();
  }, [hydrateAuth]);
  return null;
}

function DesktopExternalLinksBootstrap() {
  useDesktopExternalLinks();
  return null;
}

function DesktopShellBootstrap() {
  useDesktopShellBootstrap();
  return null;
}

function NotificationRuntimeBootstrap() {
  useNotificationRuntimeBootstrap();
  return null;
}

function GuestOnly({ children }: { children: React.ReactElement }) {
  const token = useAuthStore((s) => s.token);
  const location = useLocation();
  if (token) {
    const to = (location.state as { from?: string } | null)?.from || '/app/home';
    return <Navigate to={to} replace />;
  }
  return children;
}

/** Legacy full-page /login entry: unified to public home auth dialog */
function LoginRedirect() {
  const location = useLocation();
  const token = useAuthStore((s) => s.token);
  if (token) {
    const to = (location.state as { from?: string } | null)?.from || '/app/home';
    return <Navigate to={to} replace />;
  }
  const params = new URLSearchParams(location.search);
  const from =
    params.get('from') ||
    (location.state as { from?: string } | null)?.from ||
    null;
  return <Navigate to={publicLoginPath(from)} replace />;
}

export default function App() {
  return (
    <ConfirmProvider>
      <ThemeBootstrap />
      <AppBootstrap />
      <DesktopShellBootstrap />
      <DesktopExternalLinksBootstrap />
      <NotificationRuntimeBootstrap />
      <AppNavigationBridge />
      <NotificationAlertHost />
      <GuestAuthDialogHost />
      <DocumentSeo />
      <PublicLocaleSync />
      <Routes>
        <Route
          path="/login"
          element={<LoginRedirect />}
        />
        <Route
          path="/register"
          element={
            <GuestOnly>
              <RegisterPage />
            </GuestOnly>
          }
        />
        <Route
          path="/forgot-password"
          element={
            <GuestOnly>
              <ForgotPasswordPage />
            </GuestOnly>
          }
        />
        <Route path="/impersonate" element={<ImpersonatePage />} />
        <Route path="/legal/terms" element={<LegalTermsPage />} />
        <Route path="/legal/privacy" element={<LegalPrivacyPage />} />
        <Route path="/app" element={<AppShell />}>
          <Route index element={<Navigate to="home" replace />} />
          <Route path="home" element={<HomePage />} />
          <Route path="explore" element={<ExplorePage />} />
          <Route
            path="my-topics"
            element={
              <RequireAuth>
                <MyTopicsPage />
              </RequireAuth>
            }
          />
          <Route
            path="chats"
            element={
              <RequireAuth>
                <HengChatRoutePage />
              </RequireAuth>
            }
          />
          <Route
            path="chats/:sessionId"
            element={
              <RequireAuth>
                <HengChatRoutePage />
              </RequireAuth>
            }
          />
          <Route path="topics/:id" element={<TopicReadPage />} />
          <Route path="topics/:id/developments/:developmentId" element={<TopicDevelopmentPage />} />
          <Route path="topics/:id/items/:itemId" element={<TopicFeedItemPage />} />
          <Route path="items/:itemId" element={<TopicFeedItemPage />} />
          <Route
            path="notifications"
            element={
              <RequireAuth>
                <NotificationsIndexRedirect />
              </RequireAuth>
            }
          />
          <Route
            path="notifications/:id"
            element={
              <RequireAuth>
                <NotificationDeepLink />
              </RequireAuth>
            }
          />
          <Route path="topics/:id/settings" element={<MonitorSettingsRedirect />} />
          <Route
            path="me"
            element={
              <RequireAuth>
                <ProfilePage />
              </RequireAuth>
            }
          />
        </Route>
        <Route path="/" element={<PublicDiscoveryPage />} />
        <Route path="/zh-CN" element={<PublicDiscoveryPage />} />
        <Route path="/discover" element={<PublicDiscoveryPage />} />
        <Route path="/zh-CN/discover" element={<Navigate to="/zh-CN" replace />} />
        <Route path="/delete-account" element={<DeleteAccountPage />} />
        <Route path="*" element={<Navigate to="/app/home" replace />} />
      </Routes>
    </ConfirmProvider>
  );
}
