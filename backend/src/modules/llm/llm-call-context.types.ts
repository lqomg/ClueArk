/** LLM 调用发生场景 */
export type LlmInvocationContext = 'job' | 'api' | 'internal';

/** 写入 llm_call_logs 的关联上下文（由业务层传入 router） */
export type LlmCallContext = {
  invocationContext?: LlmInvocationContext;
  jobId?: string;
  feedItemId?: string;
  monitorId?: string;
  userId?: string;
  /** 同一 job / 业务流程内的第几次 LLM 调用（从 0 起） */
  callIndex?: number;
};
