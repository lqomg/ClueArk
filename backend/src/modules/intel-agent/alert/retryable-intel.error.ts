export type RetryableIntelKind = 'vector_missing' | 'monitor_eval' | 'llm';

export type RetryableIntelExtra = {
  failedMonitorIds?: string[];
  completedMonitorCount?: number;
  evaluatedMonitorCount?: number;
  matched?: number;
  alertsCreated?: number;
  dropped?: number;
};

/** Transient intel-layer failure: BullMQ item_ready should retry; do not mark the feed item terminal failed. */
export class RetryableIntelError extends Error {
  readonly retryable = true as const;
  readonly kind: RetryableIntelKind;
  readonly extra: RetryableIntelExtra;

  constructor(
    message: string,
    kind: RetryableIntelKind = 'llm',
    extra: RetryableIntelExtra = {},
  ) {
    super(message);
    this.name = 'RetryableIntelError';
    this.kind = kind;
    this.extra = extra;
  }
}

export function isRetryableIntelError(error: unknown): error is RetryableIntelError {
  return error instanceof RetryableIntelError;
}