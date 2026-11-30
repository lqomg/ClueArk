/** Ingest → intel layer event contract (BullMQ `intel` / `item_ready`). */
export type ItemReadyPayload = {
  feedItemId: string;
  sourceId: string;
  clusterId: string;
  /** UTC ISO 8601 */
  publishedAt: string;
  /**
   * Optional. Historical catch-up (e.g. reindex) should pass `historical_backfill` to avoid cold-start mispush.
   * Default: intel layer decides from whether item ingest predates monitor creation.
   */
  notificationMode?: 'realtime' | 'historical_backfill';
};