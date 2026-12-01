export class TweetApiHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: string,
  ) {
    super(message);
    this.name = 'TweetApiHttpError';
  }
}

export function isTweetApiConfigMissingError(err: unknown): boolean {
  return err instanceof Error && err.message === 'tweetapi_api_key_missing';
}
