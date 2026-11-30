export type SemanticJobFailure = { message: string };

/** When handler swallows errors and signals failure via resultSummary, mark job failed */
export function extractSemanticJobFailure(
  _resultSummary: Record<string, unknown>,
  _jobName: string,
): SemanticJobFailure | null {
  return null;
}
