/** 全站信源类型：与 Mongo / API 保持一致。 */
export const SOURCE_KIND = {
  RSS: 'rss',
  SOCIAL: 'social',
  WEB: 'web',
} as const;

export type SourceKind = (typeof SOURCE_KIND)[keyof typeof SOURCE_KIND];

export const SOURCE_KINDS = [
  SOURCE_KIND.RSS,
  SOURCE_KIND.SOCIAL,
  SOURCE_KIND.WEB,
] as const satisfies readonly SourceKind[];
