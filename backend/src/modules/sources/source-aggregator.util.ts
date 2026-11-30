/** News aggregator / search RSS: must not enter pool via suggest_source acceptance. */

const AGGREGATOR_HOST_SUFFIXES = [
  'news.google.com',
  'news.google.co.jp',
  'news.google.com.hk',
  'news.google.com.tw',
] as const;

export function isAggregatorFeedUrl(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl.trim()).hostname.toLowerCase().replace(/^www\./, '');
    return AGGREGATOR_HOST_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`),
    );
  } catch {
    return false;
  }
}
