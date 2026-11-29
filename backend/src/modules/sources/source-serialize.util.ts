import { openUrlForSource } from './fingerprint.util';
import { type SourceKind } from './source-kind';
import { SOCIAL_PLATFORM } from './social-platform';
import { normalizeSourceProfile, type SourceProfilePayload } from './source-profile';

export type ResolveAvatarUrl = (key: string | null) => string | null;

export type AdminSourceView = ReturnType<typeof serializeSource>;

export function serializeSource(doc: Record<string, unknown>, resolveAvatarUrl: ResolveAvatarUrl) {
  const kind = doc.kind as SourceKind;
  const rss = doc.rss as { feedUrl?: string; siteUrl?: string; titleHint?: string } | undefined;
  const social = doc.social as
    | {
        platform?: string;
        userId?: string;
        screenName?: string;
        profileUrl?: string;
        bio?: string;
        lastSeenPostId?: string | null;
        lastSuccessAt?: Date | null;
        lastErrorAt?: Date | null;
        lastError?: string;
      }
    | undefined;
  const web = doc.web as
    | {
        url?: string;
        mode?: string;
        listItemSelector?: string;
        linkSelector?: string;
        titleSelector?: string;
        summarySelector?: string;
        publishedAtSelector?: string;
        includePatterns?: string[];
        excludePatterns?: string[];
        lastContentHash?: string;
        lastSuccessAt?: Date | null;
        lastErrorAt?: Date | null;
        lastError?: string;
      }
    | undefined;
  const sourceProfile = doc.sourceProfile as SourceProfilePayload | null | undefined;
  const normalizedProfile = normalizeSourceProfile(sourceProfile, {
    fallbackSummary: String(doc.note ?? ''),
    updatedAt: sourceProfile?.updatedAt ?? null,
  });
  const avatarKey = (doc.avatarKey as string | null | undefined) ?? null;
  return {
    id: String(doc._id),
    kind,
    displayName: doc.displayName,
    avatarKey,
    avatarUrl: resolveAvatarUrl(avatarKey),
    fingerprint: doc.fingerprint,
    rss: rss ?? null,
    social: social
      ? {
          platform: social.platform ?? SOCIAL_PLATFORM.X,
          userId: social.userId ?? '',
          screenName: social.screenName ?? '',
          profileUrl: social.profileUrl ?? '',
          bio: social.bio ?? '',
          lastSeenPostId: social.lastSeenPostId ?? null,
          lastSuccessAt: social.lastSuccessAt instanceof Date ? social.lastSuccessAt.toISOString() : null,
          lastErrorAt: social.lastErrorAt instanceof Date ? social.lastErrorAt.toISOString() : null,
          lastError: social.lastError ?? '',
        }
      : null,
    web: web
      ? {
          url: web.url ?? '',
          mode: web.mode ?? 'list',
          listItemSelector: web.listItemSelector ?? '',
          linkSelector: web.linkSelector ?? '',
          titleSelector: web.titleSelector ?? '',
          summarySelector: web.summarySelector ?? '',
          publishedAtSelector: web.publishedAtSelector ?? '',
          includePatterns: Array.isArray(web.includePatterns) ? web.includePatterns : [],
          excludePatterns: Array.isArray(web.excludePatterns) ? web.excludePatterns : [],
          lastContentHash: web.lastContentHash ?? '',
          lastSuccessAt: web.lastSuccessAt instanceof Date ? web.lastSuccessAt.toISOString() : null,
          lastErrorAt: web.lastErrorAt instanceof Date ? web.lastErrorAt.toISOString() : null,
          lastError: web.lastError ?? '',
        }
      : null,
    note: doc.note ?? '',
    sourceProfile: {
      ...normalizedProfile,
      updatedAt: normalizedProfile.updatedAt instanceof Date ? normalizedProfile.updatedAt.toISOString() : null,
    },
    enabled: doc.enabled !== false,
    monitoredByCount:
      typeof doc.monitoredByCount === 'number' && Number.isFinite(doc.monitoredByCount)
        ? Math.max(0, Math.floor(doc.monitoredByCount))
        : 0,
    sortOrder: typeof doc.sortOrder === 'number' ? doc.sortOrder : 0,
    pollIntervalSec: typeof doc.pollIntervalSec === 'number' ? doc.pollIntervalSec : null,
    lastPolledAt: doc.lastPolledAt instanceof Date ? doc.lastPolledAt.toISOString() : null,
    nextPollAt: doc.nextPollAt instanceof Date ? doc.nextPollAt.toISOString() : null,
    openUrl: openUrlForSource(kind, rss, social, web),
    expandOrigin: doc.expandOrigin
      ? {
          monitorId: String((doc.expandOrigin as { monitorId?: string }).monitorId ?? ''),
          expandJobId: (doc.expandOrigin as { expandJobId?: string }).expandJobId ?? null,
          requestedAt:
            (doc.expandOrigin as { requestedAt?: Date }).requestedAt instanceof Date
              ? (doc.expandOrigin as { requestedAt: Date }).requestedAt.toISOString()
              : null,
        }
      : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}