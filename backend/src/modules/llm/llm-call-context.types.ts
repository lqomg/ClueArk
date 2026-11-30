/** Where the LLM call occurred */
export type LlmInvocationContext = 'job' | 'api' | 'internal';

/** Correlation context for llm_call_logs (from business layer to router) */
export type LlmCallContext = {
  invocationContext?: LlmInvocationContext;
  jobId?: string;
  feedItemId?: string;
  monitorId?: string;
  userId?: string;
  /** LLM call index within the same job/flow (0-based) */
  callIndex?: number;
};
