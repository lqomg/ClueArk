import { Navigate, useParams } from 'react-router-dom';
import { monitorOverviewPath } from '@/pages/app/topics/paths';

/** 旧设置页深链：回到专题阅读页（提醒策略已收入专题顶栏菜单）。 */
export function MonitorSettingsRedirect() {
  const { id = '' } = useParams<{ id: string }>();
  if (!id) return <Navigate to="/app/home" replace />;
  return <Navigate to={monitorOverviewPath(id)} replace />;
}
