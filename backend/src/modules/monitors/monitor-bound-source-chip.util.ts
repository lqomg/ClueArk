import { SOURCE_KIND, SOURCE_KINDS, type SourceKind } from '../sources/source-kind';
import { openUrlForSource } from '../sources/fingerprint.util';

export type MonitorBoundSourceChip = {
  id: string;
  displayName: string;
  kind: SourceKind;
  openUrl: string;
  avatarUrl: string | null;
  /** Profile summary / social bio / note for detail popover */
  description: string;
};

type ChipDoc = {
  _id?: unknown;
  displayName?: unknown;
  kind?: unknown;
  note?: unknown;
  avatarKey?: string | null;
  sourceProfile?: { summary?: string } | null;
  rss?: { feedUrl?: string; siteUrl?: string } | null;
  social?: {
    platform?: string;
    screenName?: string;
    profileUrl?: string;
    bio?: string;
  } | null;
  web?: { url?: string } | null;
};

function chipDescription(doc: ChipDoc): string {
  const profile = String(doc.sourceProfile?.summary ?? '').trim();
  if (profile) return profile.slice(0, 500);
  const bio = String(doc.social?.bio ?? '').trim();
  if (bio) return bio.slice(0, 500);
  const note = String(doc.note ?? '').trim();
  return note ? note.slice(0, 500) : '';
}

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

/** RSS: prefer site page; fall back to feed URL when no site. */
export function boundSourceChipOpenUrl(doc: ChipDoc): string {
  const kind = String(doc.kind ?? '');
  if (kind === SOURCE_KIND.RSS) {
    return httpLink(doc.rss?.siteUrl) || httpLink(doc.rss?.feedUrl);
  }
  if (kind === SOURCE_KIND.WEB) return httpLink(doc.web?.url);
  if (kind === SOURCE_KIND.SOCIAL) {
    const profile = httpLink(doc.social?.profileUrl);
    if (profile) return profile;
    return httpLink(
      openUrlForSource(SOURCE_KIND.SOCIAL, undefined, doc.social ?? undefined, undefined),
    );
  }
  return '';
}

export function boundSourceChipsFromDocs(
  sourceIds: string[],
  docs: ChipDoc[],
  resolveAvatarUrl: (key: string | null) => string | null = () => null,
): MonitorBoundSourceChip[] {
  const byId = new Map<string, MonitorBoundSourceChip>();
  for (const doc of docs) {
    const id = String(doc._id ?? '');
    const kind = String(doc.kind ?? '');
    const displayName = String(doc.displayName ?? '').trim();
    if (!id || !displayName || !(SOURCE_KINDS as readonly string[]).includes(kind)) continue;
    const avatarKey = typeof doc.avatarKey === 'string' ? doc.avatarKey.trim() : '';
    byId.set(id, {
      id,
      displayName: displayName.slice(0, 200),
      kind: kind as SourceKind,
      openUrl: boundSourceChipOpenUrl(doc),
      avatarUrl: resolveAvatarUrl(avatarKey || null),
      description: chipDescription(doc),
    });
  }
  const seen = new Set<string>();
  const chips: MonitorBoundSourceChip[] = [];
  for (const id of sourceIds) {
    if (seen.has(id)) continue;
    const chip = byId.get(id);
    if (!chip) continue;
    seen.add(id);
    chips.push(chip);
  }
  return chips;
}
