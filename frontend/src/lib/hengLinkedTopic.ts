import type { HengMonitorPreview, HengSession } from '@/api/heng';

/** 从专题详情进衡时本地带上的轻量上下文（不单靠接口 monitorPreview） */
export type HengLinkedTopicContext = {
  id: string;
  title: string;
  coverImageUrl?: string;
  productStatus?: string;
  baselineStatus?: string;
};

export function toHengLinkedTopicContext(input: {
  id: string;
  title?: string | null;
  coverImageUrl?: string | null;
  productStatus?: string | null;
  baselineStatus?: string | null;
}): HengLinkedTopicContext {
  return {
    id: input.id,
    title: String(input.title ?? '').trim(),
    coverImageUrl: String(input.coverImageUrl ?? '').trim() || undefined,
    productStatus: input.productStatus ?? undefined,
    baselineStatus: input.baselineStatus ?? undefined,
  };
}

export function linkedTopicToPreview(
  topic: HengLinkedTopicContext | null | undefined,
): HengMonitorPreview | null {
  if (!topic?.id) return null;
  return {
    id: topic.id,
    title: topic.title || '',
    coverImageUrl: topic.coverImageUrl ?? '',
    productStatus: topic.productStatus ?? '',
    baselineStatus: topic.baselineStatus ?? '',
  };
}

/** 接口 preview 优先；缺省用本地专题上下文补齐标题/封面 */
export function mergeHengMonitorPreview(
  session: HengSession | null | undefined,
  linked: HengLinkedTopicContext | null | undefined,
): HengMonitorPreview | null {
  const fromApi = session?.monitorPreview;
  if (fromApi && !fromApi.deleted && fromApi.id) {
    return {
      ...fromApi,
      title: fromApi.title?.trim() || linked?.title || fromApi.title,
      coverImageUrl: fromApi.coverImageUrl || linked?.coverImageUrl || '',
    };
  }
  if (fromApi?.deleted) return fromApi;
  return linkedTopicToPreview(linked);
}

export function withLocalMonitorPreview(
  session: HengSession,
  linked: HengLinkedTopicContext | null | undefined,
): HengSession {
  const preview = mergeHengMonitorPreview(session, linked);
  if (!preview) return session;
  return {
    ...session,
    monitorId: session.monitorId || preview.id,
    monitorPreview: preview,
  };
}
