/** Notification "source article" accepts http(s) only; in-app deep links are not articles. */
export function isExternalHttpUrl(url: string | null | undefined): boolean {
  return /^https?:\/\//i.test(String(url ?? '').trim());
}

export function pickNotificationSourceLink(params: {
  feedItemLink?: string | null;
  /** Fallback when no external link (usually in-app path; clients must not treat as article). */
  fallbackLink: string;
}): string {
  const external = String(params.feedItemLink ?? '').trim();
  if (isExternalHttpUrl(external)) return external.slice(0, 2048);
  return params.fallbackLink.slice(0, 2048);
}