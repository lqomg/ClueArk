/** 采集层 → 情报层唯一事件契约（BullMQ `intel` / `item_ready`） */
export type ItemReadyPayload = {
  feedItemId: string;
  sourceId: string;
  clusterId: string;
  /** UTC ISO 8601 */
  publishedAt: string;
  /**
   * 可选。reindex catch-up 等历史补齐路径应传 historical_backfill，避免冷启动误推送。
   * 缺省由情报层按「条目入库是否早于监控创建」再裁定。
   */
  notificationMode?: 'realtime' | 'historical_backfill';
};
