import { Types, type Model } from 'mongoose';

type LeanIdDoc = {
  _id?: Types.ObjectId;
  avatarKey?: string | null;
  sourceId?: Types.ObjectId;
  title?: string;
  link?: string;
  imageUrl?: string;
  imageKey?: string;
};

type LeanSourceDoc = {
  _id?: Types.ObjectId;
  displayName?: string;
  avatarKey?: string | null;
};

export type FeedItemSourceMeta = {
  sourceId: string;
  displayName: string;
  avatarUrl: string | null;
  title: string;
  /** 仅 http(s)；其它协议在读路径丢弃 */
  link: string;
  /** 原始外链配图 */
  imageUrl: string;
  /** R2 object key（未转存为空） */
  imageKey: string;
};

function httpLink(raw: unknown): string {
  const value = String(raw ?? '').trim();
  if (!value) return '';
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

/** 批量：sourceId → 公开头像 URL（无头像或无效 id 不写入） */
export async function loadSourceAvatarUrlByIds(
  sourceModel: Model<unknown>,
  resolveAvatarUrl: (key: string | null) => string | null,
  sourceIds: Iterable<string>,
): Promise<Map<string, string | null>> {
  const unique = [
    ...new Set(
      [...sourceIds]
        .map((id) => String(id ?? '').trim())
        .filter((id) => Types.ObjectId.isValid(id)),
    ),
  ];
  const out = new Map<string, string | null>();
  if (!unique.length) return out;

  const rows = (await sourceModel
    .find({ _id: { $in: unique.map((id) => new Types.ObjectId(id)) } })
    .select({ avatarKey: 1 })
    .lean()
    .exec()) as LeanIdDoc[];

  for (const row of rows) {
    const id = String(row._id ?? '');
    if (!id) continue;
    out.set(id, resolveAvatarUrl(row.avatarKey ?? null));
  }
  return out;
}

/** 批量：feedItemId → 所属信源头像 URL */
export async function loadSourceAvatarUrlByFeedItemIds(
  feedItemModel: Model<unknown>,
  sourceModel: Model<unknown>,
  resolveAvatarUrl: (key: string | null) => string | null,
  feedItemIds: Iterable<string>,
): Promise<Map<string, string | null>> {
  const meta = await loadSourceMetaByFeedItemIds(
    feedItemModel,
    sourceModel,
    resolveAvatarUrl,
    feedItemIds,
  );
  const out = new Map<string, string | null>();
  for (const [fid, row] of meta) {
    out.set(fid, row.avatarUrl);
  }
  return out;
}

/**
 * 批量：feedItemId → 信源展示名 + 头像 URL（读路径补全，避免列表 N+1）。
 */
export async function loadSourceMetaByFeedItemIds(
  feedItemModel: Model<unknown>,
  sourceModel: Model<unknown>,
  resolveAvatarUrl: (key: string | null) => string | null,
  feedItemIds: Iterable<string>,
): Promise<Map<string, FeedItemSourceMeta>> {
  const unique = [
    ...new Set(
      [...feedItemIds]
        .map((id) => String(id ?? '').trim())
        .filter((id) => Types.ObjectId.isValid(id)),
    ),
  ];
  const out = new Map<string, FeedItemSourceMeta>();
  if (!unique.length) return out;

  const items = (await feedItemModel
    .find({ _id: { $in: unique.map((id) => new Types.ObjectId(id)) } })
    .select({ sourceId: 1, title: 1, link: 1, imageUrl: 1, imageKey: 1 })
    .lean()
    .exec()) as LeanIdDoc[];

  const feedToSource = new Map<string, string>();
  const feedCopy = new Map<
    string,
    { title: string; link: string; imageUrl: string; imageKey: string }
  >();
  for (const item of items) {
    const fid = String(item._id ?? '');
    if (!fid || !item.sourceId) continue;
    feedToSource.set(fid, String(item.sourceId));
    feedCopy.set(fid, {
      title: String(item.title ?? '').trim().slice(0, 500),
      link: httpLink(item.link),
      imageUrl: String(item.imageUrl ?? '').trim(),
      imageKey: String(item.imageKey ?? '').trim(),
    });
  }
  if (!feedToSource.size) return out;

  const sourceIds = [...new Set(feedToSource.values())];
  const sources = (await sourceModel
    .find({ _id: { $in: sourceIds.map((id) => new Types.ObjectId(id)) } })
    .select({ displayName: 1, avatarKey: 1 })
    .lean()
    .exec()) as LeanSourceDoc[];

  const sourceMeta = new Map<string, { displayName: string; avatarUrl: string | null }>();
  for (const row of sources) {
    const id = String(row._id ?? '');
    if (!id) continue;
    sourceMeta.set(id, {
      displayName: String(row.displayName ?? '').trim(),
      avatarUrl: resolveAvatarUrl(row.avatarKey ?? null),
    });
  }

  for (const [fid, sid] of feedToSource) {
    const meta = sourceMeta.get(sid);
    const copy = feedCopy.get(fid);
    out.set(fid, {
      sourceId: sid,
      displayName: meta?.displayName ?? '',
      avatarUrl: meta?.avatarUrl ?? null,
      title: copy?.title ?? '',
      link: copy?.link ?? '',
      imageUrl: copy?.imageUrl ?? '',
      imageKey: copy?.imageKey ?? '',
    });
  }
  return out;
}
