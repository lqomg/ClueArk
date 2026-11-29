/**
 * 监控终审配置（LLM author：wake|drop + 进展文案）。
 * 注意：语义/关键词准入在 admission，不在此对象。
 * 研判准则唯一来源：criteriaPrompt（空则回退 criteriaPromptDefault）；
 * attach / delta / author 三步均读取同一准则。
 */
export type MonitorJudgeSettings = {
  /** Alert quote / 推送正文最大字符（代码默认；用户页一般不暴露） */
  quoteMaxLength: number;
  /** 研判准则提示词；空则用监控上的 criteriaPromptDefault */
  criteriaPrompt: string;
};

export const MONITOR_JUDGE_KEYS = [
  'quoteMaxLength',
  'criteriaPrompt',
] as const satisfies ReadonlyArray<keyof MonitorJudgeSettings>;
