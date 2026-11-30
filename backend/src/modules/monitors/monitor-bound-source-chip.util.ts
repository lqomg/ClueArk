import { SOURCE_KIND, SOURCE_KINDS, type SourceKind } from '../sources/source-kind';
import { parseSocialPlatform, SOCIAL_PLATFORM, socialProfileUrl } from '../sources/social-platform';
import type { RssSourceConfig, SocialSourceConfig, WebSourceConfig } from '../sources/source-config.types';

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
  config?: Record<string, unknown> | null;
};

function chipDescription(doc: ChipDoc): string {
  const profile = String(doc.sourceProfile?.summary ?? '').trim();
  if (profile) return profile.slice(0, 500);
  const cfg = (doc.config ?? {}) as SocialSourceConfig;
  const bio = String(cfg.bio ?? '').trim();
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
  const cfg = (doc.config ?? {}) as Record<string, unknown>;
  if (kind === SOURCE_KIND.RSS) {
    const rss = cfg as RssSourceConfig;
    return httpLink(rss.siteUrl) || httpLink(rss.feedUrl);
  }
  if (kind === SOURCE_KIND.WEB) return httpLink((cfg as WebSourceConfig).url);
  if (kind === SOURCE_KIND.SOCIAL) {
    const social = cfg as SocialSourceConfig;
    const profile = httpLink(social.profileUrl);
    if (profile) return profile;
    const sn = String(social.screenName ?? '')
      .replace(/^@/, '')
      .trim();
    if (!sn) return '';
    const platform = parseSocialPlatform(String(social.platform ?? '')) ?? SOCIAL_PLATFORM.X;
    return httpLink(socialProfileUrl(platform, sn));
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
