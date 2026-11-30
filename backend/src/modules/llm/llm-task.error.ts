import type { LlmJobCallMeta } from './llm-job-meta.util';

export type LlmTaskErrorKind = 'json_invalid' | 'call_failed';

/** LLM 任务失败时携带 callLogId，便于任务 resultSummary 与运营后台关联 */
export class LlmTaskError extends Error {
  constructor(
    message: string,
    public readonly callMeta: LlmJobCallMeta,
    /** json_invalid = 模型已应答但 JSON 不可解析（可同 provider 重试）；call_failed = 网络/HTTP 层失败 */
    public readonly kind: LlmTaskErrorKind = 'call_failed',
  ) {
    super(message);
    this.name = 'LlmTaskError';
  }
}
