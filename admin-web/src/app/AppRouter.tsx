import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from '@/layouts/AdminLayout';
import { GuestOnly, RequireAdmin } from '@/features/auth/RequireAdmin';
import { LoginPage } from '@/features/auth/LoginPage';
import { UsersPage } from '@/features/users/UsersPage';
import { MonitorsPage } from '@/features/monitors/MonitorsPage';
import { MonitorDetailPage } from '@/features/monitors/MonitorDetailPage';
import { OfficialMonitorsPage } from '@/features/official-monitors/OfficialMonitorsPage';
import { SourcesPage } from '@/features/sources/SourcesPage';
import { PolicyPage } from '@/features/policy/PolicyPage';
import { JobsPage } from '@/features/jobs/JobsPage';
import { FeedItemsPage } from '@/features/feed-items/FeedItemsPage';
import { LlmCallLogsPage } from '@/features/llm-call-logs/LlmCallLogsPage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';
export function AppRouter() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <GuestOnly>
            <LoginPage />
          </GuestOnly>
        }
      />
      <Route
        path="/"
        element={
          <RequireAdmin>
            <AdminLayout />
          </RequireAdmin>
        }
      >
        <Route index element={<Navigate to="/users" replace />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="monitors" element={<MonitorsPage />} />
        <Route path="monitors/:id" element={<MonitorDetailPage />} />
        <Route path="official-monitors" element={<OfficialMonitorsPage />} />
        <Route path="sources" element={<SourcesPage />} />
        <Route path="feed-items" element={<FeedItemsPage />} />
        <Route path="llm-call-logs" element={<LlmCallLogsPage />} />
        <Route path="policy" element={<PolicyPage />} />
        <Route path="jobs" element={<JobsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/users" replace />} />
    </Routes>
  );
}
