import { useEffect } from 'react';
import { DesktopWorkspaceShell } from '@/components/layout/DesktopWorkspaceShell';
import { MobileNavigationShell } from '@/components/layout/MobileNavigationShell';
import { useExperienceShell } from '@/hooks/useExperienceShell';
import { useWorkspaceLayoutStore } from '@/stores/workspaceLayoutStore';
import { CommandPaletteHost } from '@/desktop/CommandPaletteHost';
import { useCommandShortcuts } from '@/desktop/useCommandShortcuts';
import { ImpersonationBanner } from '@/components/layout/ImpersonationBanner';

/**
 * 体验壳入口：按断点选择桌面工作站 / 移动导航。
 * 业务页面只输出面板内容，不自行判断壳层。
 */
export function AppShell() {
  const shell = useExperienceShell();
  const hydrateLayout = useWorkspaceLayoutStore((s) => s.hydrate);

  useEffect(() => {
    void hydrateLayout();
  }, [hydrateLayout]);

  useCommandShortcuts(shell === 'desktop');

  return (
    <>
      <ImpersonationBanner />
      {shell === 'desktop' ? <DesktopWorkspaceShell /> : <MobileNavigationShell />}
      {shell === 'desktop' ? <CommandPaletteHost /> : null}
    </>
  );
}
