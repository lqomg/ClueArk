import type { LlmTaskKind } from './llm-task.types';

/** 与路由任务或专用输出契约对应的 schema 键 */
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
  /** 默认与 task 相同；同一路由任务可有不同输出形状 */
  schemaKey?: LlmJsonSchemaKey;
};
