/** Marketing site landing path (skip when logged in on desktop; go straight to workspace) */
export function isPublicLandingPath(pathname: string): boolean {
  const p = (pathname || '').replace(/\/+$/, '') || '/';
  return (
    p === '/' ||
    p === '/zh-CN' ||
    p === '/discover' ||
    p === '/zh-CN/discover'
  );
}
