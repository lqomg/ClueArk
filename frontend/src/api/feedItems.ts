import { http } from './http';
import { getWebLocale } from '@/lib/localeStorage';
import type { FeedItem } from '@/types/models';

export interface FeedItemTranslationResponse {
  feedItemId: string;
  locale: string;
  title: string;
  summary: string;
  cached: boolean;
}

export interface FeedItemDetail extends FeedItem {
  monitorId: string | null;
  monitorTitle: string | null;
}

export async function getFeedItemTranslation(
  feedItemId: string,
  locale = getWebLocale(),
): Promise<FeedItemTranslationResponse> {
  const { data } = await http.get<FeedItemTranslationResponse>(
    `/feed-items/${encodeURIComponent(feedItemId)}/translation`,
    { params: { locale } },
  );
  return data;
}

export async function getFeedItem(feedItemId: string, monitorId?: string | null): Promise<FeedItemDetail> {
  const { data } = await http.get<FeedItemDetail>(`/feed-items/${encodeURIComponent(feedItemId)}`, {
    params: monitorId ? { monitorId } : undefined,
  });
  return data;
}
