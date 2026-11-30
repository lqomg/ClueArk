import { Types } from 'mongoose';
import { resolveEvidenceDisplayImageUrl } from './evidence-image-key.util';

/** Resolve source.avatarKey to public URL; null when object storage is not configured. */
export type ResolveAvatarUrl = (key: string | null) => string | null;

/** Resolve evidence imageKey to public URL; null when object storage is not configured. */
export type ResolveEvidenceImagePublicUrl = ((key: string) => string) | null;

function publishedAtToIso(doc: Record<string, unknown>): string {
  const pa = doc.publishedAt;
  if (pa instanceof Date && !Number.isNaN(pa.getTime())) return pa.toISOString();
  throw new Error('feed_item_published_at_required');
}

export function serializeFeedItem(
  doc: Record<string, unknown>,
  resolveAvatarUrl?: ResolveAvatarUrl,
  resolveEvidenceImagePublicUrl: ResolveEvidenceImagePublicUrl = null,
) {
  const sid = doc.sourceId;
  let sourceDisplayName = '';
  let sourceIdStr = '';
  let sourceAvatarUrl: string | null = null;
  if (sid && typeof sid === 'object' && '_id' in sid) {
    const o = sid as { _id: Types.ObjectId; displayName?: string; avatarKey?: string | null };
    sourceIdStr = String(o._id);
    sourceDisplayName = o.displayName ?? '';
    if (resolveAvatarUrl) {
      sourceAvatarUrl = resolveAvatarUrl(o.avatarKey ?? null);
    }
  } else if (sid instanceof Types.ObjectId) {
    sourceIdStr = String(sid);
  } else if (typeof sid === 'string') {
    sourceIdStr = sid;
  }

  const social = doc.social as
    | {
        platform?: string;
        postId?: string;
        postType?: string;
        authorScreenName?: string;
        referencedAuthorScreenName?: string;
        hasMedia?: boolean;
        expandedUrls?: string[];
        authoredText?: string;
        quotedText?: string;
        linkPreviews?: Array<{ url?: string; title?: string; description?: string; providerName?: string }>;
        contentRole?: string;
        quality?: string;
        semanticEligible?: boolean;
        sourceFeedEligible?: boolean;
        skipReason?: string;
      }
    | null
    | undefined;

  const imageUrl = resolveEvidenceDisplayImageUrl(
    doc.imageKey,
    doc.imageUrl,
    resolveEvidenceImagePublicUrl,
  );

  return {
    id: String(doc._id),
    sourceId: sourceIdStr,
    sourceDisplayName,
    sourceAvatarUrl,
    title: doc.title as string,
    link: doc.link as string,
    summary: (doc.summary as string) ?? '',
    /** Display: prefer R2 public URL, else original imageUrl. */
    imageUrl,
    publishedAt: publishedAtToIso(doc),
    timePrecision: doc.timePrecision === 'day' ? 'day' : 'instant',
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    social: social
      ? {
          platform: social.platform ?? '',
          postId: social.postId ?? '',
          postType: social.postType ?? 'unknown',
          authorScreenName: social.authorScreenName ?? '',
          referencedAuthorScreenName: social.referencedAuthorScreenName ?? '',
          hasMedia: social.hasMedia === true,
          expandedUrls: Array.isArray(social.expandedUrls) ? social.expandedUrls : [],
          authoredText: social.authoredText ?? '',
          quotedText: social.quotedText ?? '',
          linkPreviews: Array.isArray(social.linkPreviews) ? social.linkPreviews : [],
          contentRole: social.contentRole ?? 'unknown',
          quality: social.quality ?? 'normal',
          semanticEligible: social.semanticEligible !== false,
          sourceFeedEligible: social.sourceFeedEligible !== false,
          skipReason: social.skipReason ?? '',
        }
      : null,
  };
}
