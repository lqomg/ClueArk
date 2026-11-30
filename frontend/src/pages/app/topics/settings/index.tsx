import { Navigate, useParams } from 'react-router-dom';
import { monitorOverviewPath } from '@/pages/app/topics/paths';

/** Legacy settings deep link → topic read (notify policy in header menu). */
export function MonitorSettingsRedirect() {
  const { id = '' } = useParams<{ id: string }>();
  if (!id) return <Navigate to="/app/home" replace />;
  return <Navigate to={monitorOverviewPath(id)} replace />;
}
