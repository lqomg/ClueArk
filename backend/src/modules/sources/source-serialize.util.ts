import type { SourceConfig, SourceCrawlStateView } from './source-config.types';
import { type SourceKind } from './source-kind';
import { normalizeSourceProfile, type SourceProfilePayload } from './source-profile';

export type ResolveAvatarUrl = (key: string | null) => string | null;

export type AdminSourceView = ReturnType<typeof serializeSource>;

export type SourceOpenUrlFn = (doc: {
  kind?: string | null;
  config?: SourceConfig | Record<string, unknown> | null;
  crawl?: SourceCrawlStateView | null;
}) => string;

export function serializeSource(
  doc: Record<string, unknown>,
  resolveAvatarUrl: ResolveAvatarUrl,
  openUrl: SourceOpenUrlFn = () => '',
) {
  const kind = doc.kind as SourceKind;
  const config = (doc.config ?? {}) as Record<string, unknown>;
  const crawl = (doc.crawl ?? {}) as SourceCrawlStateView;
  const sourceProfile = doc.sourceProfile as SourceProfilePayload | null | undefined;
  const normalizedProfile = normalizeSourceProfile(sourceProfile, {
    fallbackSummary: String(doc.note ?? ''),
    updatedAt: sourceProfile?.updatedAt ?? null,
  });
  const avatarKey = (doc.avatarKey as string | null | undefined) ?? null;
  const toIso = (v: unknown) => (v instanceof Date ? v.toISOString() : null);

  return {
    id: String(doc._id),
    kind,
    displayName: doc.displayName,
    avatarKey,
    avatarUrl: resolveAvatarUrl(avatarKey),
    fingerprint: doc.fingerprint,
    config,
    crawl: {
      lastSuccessAt: toIso(crawl.lastSuccessAt) ?? (typeof crawl.lastSuccessAt === 'string' ? crawl.lastSuccessAt : null),
      lastErrorAt: toIso(crawl.lastErrorAt) ?? (typeof crawl.lastErrorAt === 'string' ? crawl.lastErrorAt : null),
      lastError: String(crawl.lastError ?? ''),
      cursor: crawl.cursor ?? null,
      contentHash: String(crawl.contentHash ?? ''),
    },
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
    openUrl: openUrl({ kind, config, crawl }),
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
