/** 通知「原文」仅接受 http(s) 外链；站内深链不算原文。 */
export function isExternalHttpUrl(url: string | null | undefined): boolean {
  return /^https?:\/\//i.test(String(url ?? '').trim());
}

export function pickNotificationSourceLink(params: {
  feedItemLink?: string | null;
  /** 无外链时的回退（通常为站内路径，客户端不当作原文） */
  fallbackLink: string;
}): string {
  const external = String(params.feedItemLink ?? '').trim();
  if (isExternalHttpUrl(external)) return external.slice(0, 2048);
  return params.fallbackLink.slice(0, 2048);
}
