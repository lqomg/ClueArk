import { createHash } from 'crypto';
import { sniffAvatarExt, avatarMimeForExt, type AvatarExt } from '../sources/source-avatar.util';

/** Evidence image size cap (larger than avatars; huge og images skip rehost, keep original URL). */
export const EVIDENCE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export type EvidenceImageExt = Exclude<AvatarExt, 'ico'>;

const EVIDENCE_EXT = new Set<EvidenceImageExt>(['jpg', 'png', 'webp', 'gif']);

export function sniffEvidenceImageExt(buffer: Buffer): EvidenceImageExt | null {
  const ext = sniffAvatarExt(buffer);
  if (!ext || !EVIDENCE_EXT.has(ext as EvidenceImageExt)) return null;
  return ext as EvidenceImageExt;
}

export function evidenceImageMimeForExt(ext: EvidenceImageExt): string {
  return avatarMimeForExt(ext);
}

/** Content-addressed: same image same key, idempotent dedupe. */
export function buildEvidenceImageKey(buffer: Buffer, ext: EvidenceImageExt): string {
  const hash = createHash('sha256').update(buffer).digest('hex').slice(0, 32);
  return `evidence-images/${hash}.${ext}`;
}

const KEY_RE = /^evidence-images\/[a-f0-9]{32}\.(jpg|png|webp|gif)$/;

export function isValidEvidenceImageKey(key: string): boolean {
  return KEY_RE.test(key);
}

/** Read path: public URL when key + storage available, else original link. */
export function resolveEvidenceDisplayImageUrl(
  imageKey: unknown,
  imageUrl: unknown,
  publicUrl: ((key: string) => string) | null,
): string {
  const key = String(imageKey ?? '').trim();
  if (key && publicUrl) {
    try {
      return publicUrl(key).slice(0, 2048);
    } catch {
      /* fall through */
    }
  }
  return String(imageUrl ?? '').trim().slice(0, 2048);
}

/**
 * Development card display images: exclude video, avatar/card thumbnails, etc.
 * Rehosted R2 keys are trusted; do not heuristic-filter by original URL.
 */
export function isDisplayableEvidenceImageUrl(url: string, opts?: { fromStorage?: boolean }): boolean {
  const u = String(url ?? '').trim();
  if (!u || !/^https?:\/\//i.test(u)) return false;
  if (opts?.fromStorage) return true;
  if (/\.(mp4|m3u8|webm|mov)(\?|#|$)/i.test(u)) return false;
  if (/video\.twimg\.com|amplify_video|tweet_video/i.test(u)) return false;
  // X/social avatars, card thumbnails: ugly noise on timeline
  if (/\/profile_images\//i.test(u)) return false;
  if (/pbs\.twimg\.com\/profile_images/i.test(u)) return false;
  if (/_normal\.(jpg|jpeg|png|webp)/i.test(u)) return false;
  if (/_400x400\.(jpg|jpeg|png|webp)/i.test(u)) return false;
  return true;
}
