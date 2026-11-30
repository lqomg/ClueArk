/** Embedding text role: asymmetric retrieval must distinguish query vs document. */
export const EMBEDDING_TEXT_TYPE = {
  Query: 'query',
  Document: 'document',
} as const;

export type EmbeddingTextType =
  (typeof EMBEDDING_TEXT_TYPE)[keyof typeof EMBEDDING_TEXT_TYPE];

export type EmbedBatchOptions = {
  /** Default document (clustering / item corpus). */
  textType?: EmbeddingTextType;
  /**
   * Only when textType=query (DashScope native API).
   * English instruct to steer retrieval intent.
   */
  instruct?: string;
};

/** Monitor vector: retrieve relevant posts/articles by monitor intent. */
export const MONITOR_RETRIEVAL_INSTRUCT =
  'Given a monitoring topic, retrieve relevant news posts and social updates.';

/** Source selection: retrieve relevant source profiles by monitor intent. */
export const SOURCE_SELECTION_INSTRUCT =
  'Given a monitoring intent, retrieve relevant information sources and publishers.';
