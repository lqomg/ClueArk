/** Embedding 文本角色：检索非对称任务须区分 query / document */
export const EMBEDDING_TEXT_TYPE = {
  Query: 'query',
  Document: 'document',
} as const;

export type EmbeddingTextType =
  (typeof EMBEDDING_TEXT_TYPE)[keyof typeof EMBEDDING_TEXT_TYPE];

export type EmbedBatchOptions = {
  /** 默认 document（聚类 / 条目底库） */
  textType?: EmbeddingTextType;
  /**
   * 仅 textType=query 时生效（DashScope 原生 API）。
   * 英文 instruct，引导检索意图。
   */
  instruct?: string;
};

/** 监控向量：用监控意图检索相关帖文/报道 */
export const MONITOR_RETRIEVAL_INSTRUCT =
  'Given a monitoring topic, retrieve relevant news posts and social updates.';

/** 选源：用监控意图检索相关信源画像 */
export const SOURCE_SELECTION_INSTRUCT =
  'Given a monitoring intent, retrieve relevant information sources and publishers.';
