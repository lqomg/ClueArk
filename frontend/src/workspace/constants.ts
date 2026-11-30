/** Desktop workspace layout and breakpoint contract (aligned with Tailwind md=768 / xl=1280) */

export const WORKSPACE_BREAKPOINTS = {
  /** Desktop shell: ≥ 768 */
  desktopMin: 768,
} as const;

export const WORKSPACE_NAV_WIDTH = {
  expanded: 260,
  collapsed: 64,
} as const;

export const WORKSPACE_LAYOUT_STORAGE_KEY = 'clueark.workspace.layout.v2';
