import type { LlmTaskKind } from './llm-task.types';

/** Schema key for routed task or dedicated output contract */
export type LlmJsonSchemaKey =
  | LlmTaskKind
  | 'feedItemTranslationBatch'
  | 'baselineDevelopments'
  | 'baselineCatchupDevelopments';

export type LlmResponseJsonSchema = {
  name: string;
  strict?: boolean;
  schema: Record<string, unknown>;
};

export type LlmCompletionOptions = {
  /** Defaults to task; same routed task may have different output shapes */
  schemaKey?: LlmJsonSchemaKey;
};
