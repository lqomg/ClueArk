export const SOURCE_WEB_MODES = ['list', 'sitemap', 'single_page'] as const;

export type SourceWebMode = (typeof SOURCE_WEB_MODES)[number];
