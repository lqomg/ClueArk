import type { SocialPlatform } from './social-platform';
import type { SourceWebMode } from './source-web';

/** Static RSS config (no crawl runtime). */
export type RssSourceConfig = {
  feedUrl: string;
  siteUrl?: string;
  titleHint?: string;
};

/** Static web config (selectors / patterns; hash lives in crawl.contentHash). */
export type WebSourceConfig = {
  url: string;
  mode?: SourceWebMode;
  listItemSelector?: string;
  linkSelector?: string;
  titleSelector?: string;
  summarySelector?: string;
  publishedAtSelector?: string;
  includePatterns?: string[];
  excludePatterns?: string[];
};

/** Static social account config (watermark lives in crawl.cursor). */
export type SocialSourceConfig = {
  platform: SocialPlatform;
  userId: string;
  screenName: string;
  profileUrl?: string;
  bio?: string;
};

export type SourceConfig = RssSourceConfig | WebSourceConfig | SocialSourceConfig;

export type SourceCrawlStateView = {
  lastSuccessAt?: Date | string | null;
  lastErrorAt?: Date | string | null;
  lastError?: string;
  cursor?: string | null;
  contentHash?: string;
};
