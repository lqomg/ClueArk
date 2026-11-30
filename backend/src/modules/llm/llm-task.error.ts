import type { LlmJobCallMeta } from './llm-job-meta.util';

export type LlmTaskErrorKind = 'json_invalid' | 'call_failed';

/** LLM task failures carry callLogId for resultSummary and admin correlation */
export class LlmTaskError extends Error {
  constructor(
    message: string,
    public readonly callMeta: LlmJobCallMeta,
    /** json_invalid = model replied but JSON unparseable (retry same provider); call_failed = network/HTTP failure */
    public readonly kind: LlmTaskErrorKind = 'call_failed',
  ) {
    super(message);
    this.name = 'LlmTaskError';
  }
}
