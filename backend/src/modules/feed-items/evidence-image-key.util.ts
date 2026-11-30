import { createHash } from 'crypto';
import { sniffAvatarExt, avatarMimeForExt, type AvatarExt } from '../sources/source-avatar.util';

/** 证据配图上限（大于头像；过大 og 图跳过转存，仍可用原链） */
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

/** 内容寻址：同图同 key，幂等去重 */
export function buildEvidenceImageKey(buffer: Buffer, ext: EvidenceImageExt): string {
  const hash = createHash('sha256').update(buffer).digest('hex').slice(0, 32);
  return `evidence-images/${hash}.${ext}`;
}

const KEY_RE = /^evidence-images\/[a-f0-9]{32}\.(jpg|png|webp|gif)$/;

export function isValidEvidenceImageKey(key: string): boolean {
  return KEY_RE.test(key);
}

/** 读路径：有 key 且存储可用则用公开 URL，否则回落原链 */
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
 * 进展卡片可展示的配图：排除视频、头像/名片小图等噪声。
 * R2 key 已转存的视为可信，不按原链启发式过滤。
 */
export function isDisplayableEvidenceImageUrl(url: string, opts?: { fromStorage?: boolean }): boolean {
  const u = String(url ?? '').trim();
  if (!u || !/^https?:\/\//i.test(u)) return false;
  if (opts?.fromStorage) return true;
  if (/\.(mp4|m3u8|webm|mov)(\?|#|$)/i.test(u)) return false;
  if (/video\.twimg\.com|amplify_video|tweet_video/i.test(u)) return false;
  // X/社交头像、名片缩略图：塞进时间线会又丑又空
  if (/\/profile_images\//i.test(u)) return false;
  if (/pbs\.twimg\.com\/profile_images/i.test(u)) return false;
  if (/_normal\.(jpg|jpeg|png|webp)/i.test(u)) return false;
  if (/_400x400\.(jpg|jpeg|png|webp)/i.test(u)) return false;
  return true;
}
