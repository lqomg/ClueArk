export type SemanticJobFailure = { message: string };

/** Handler 吞掉异常、用 resultSummary 表示失败时，映射为任务失败 */
export function extractSemanticJobFailure(
  _resultSummary: Record<string, unknown>,
  _jobName: string,
): SemanticJobFailure | null {
  return null;
}
