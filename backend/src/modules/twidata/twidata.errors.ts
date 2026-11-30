export class TwidataHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: string,
  ) {
    super(message);
    this.name = 'TwidataHttpError';
  }
}

export function isTwidataConfigMissingError(err: unknown): boolean {
  return err instanceof Error && err.message === 'twidata_api_key_missing';
}
