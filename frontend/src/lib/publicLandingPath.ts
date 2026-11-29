/** 官网落地路径（桌面端已登录时应跳过，直达工作台） */
export function isPublicLandingPath(pathname: string): boolean {
  const p = (pathname || '').replace(/\/+$/, '') || '/';
  return (
    p === '/' ||
    p === '/zh-CN' ||
    p === '/discover' ||
    p === '/zh-CN/discover'
  );
}
