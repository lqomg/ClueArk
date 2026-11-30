import { http } from '@/shared/api/http';
import type {
  AdminFeedItemDetail,
  AdminFeedItemListResponse,
  AdminReindexFeedEmbeddingsResponse,
} from '@/shared/types';

export async function listFeedItems(
  params: Record<string, string | number | undefined>,
): Promise<AdminFeedItemListResponse> {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') q.set(k, String(v));
  });
  const { data } = await http.get<AdminFeedItemListResponse>(`/admin/feed-items?${q}`);
  return data;
}

export async function getFeedItem(id: string): Promise<AdminFeedItemDetail> {
  const { data } = await http.get<AdminFeedItemDetail>(`/admin/feed-items/${id}`);
  return data;
}

export type ReindexFeedEmbeddingsBody = {
  publishedAfter?: string;
  publishedBefore?: string;
  batchLimit?: number;
};

export async function reindexFeedEmbeddings(
  body: ReindexFeedEmbeddingsBody = {},
): Promise<AdminReindexFeedEmbeddingsResponse> {
  const { data } = await http.post<AdminReindexFeedEmbeddingsResponse>(
    '/admin/feed-items/reindex-embeddings',
    body,
  );
  return data;
}
