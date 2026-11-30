/** 桌面工作站布局与断点契约（与 Tailwind md=768 / xl=1280 对齐） */

export const WORKSPACE_BREAKPOINTS = {
  /** 桌面壳：≥ 768 */
  desktopMin: 768,
} as const;

export const WORKSPACE_NAV_WIDTH = {
  expanded: 260,
  collapsed: 64,
} as const;

export const WORKSPACE_LAYOUT_STORAGE_KEY = 'clueark.workspace.layout.v2';
