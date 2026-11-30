/** Site-wide source kinds: aligned with Mongo / API. */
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
