import { useEffect } from 'react';
import { DesktopWorkspaceShell } from '@/components/layout/DesktopWorkspaceShell';
import { MobileNavigationShell } from '@/components/layout/MobileNavigationShell';
import { useExperienceShell } from '@/hooks/useExperienceShell';
import { useWorkspaceLayoutStore } from '@/stores/workspaceLayoutStore';
import { CommandPaletteHost } from '@/desktop/CommandPaletteHost';
import { useCommandShortcuts } from '@/desktop/useCommandShortcuts';
import { ImpersonationBanner } from '@/components/layout/ImpersonationBanner';

/**
 * Experience shell entry: desktop workspace vs mobile nav by breakpoint.
 * Feature pages output panel content only; no shell detection.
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
