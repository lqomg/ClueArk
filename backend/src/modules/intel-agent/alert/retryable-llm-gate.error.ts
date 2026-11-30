import { RetryableIntelError } from './retryable-intel.error';

/** Transient LLM failure for BullMQ / upstream retry (author path and legacy gate). */
export class RetryableLlmGateError extends RetryableIntelError {
  constructor(message: string) {
    super(message, 'llm');
    this.name = 'RetryableLlmGateError';
  }
}