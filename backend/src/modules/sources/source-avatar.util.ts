import { createHash } from 'crypto';

export type AvatarExt = 'jpg' | 'png' | 'webp' | 'gif' | 'ico';

const ALLOWED_MIME: Record<string, AvatarExt> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
  'image/ico': 'ico',
};

const EXT_TO_MIME: Record<AvatarExt, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  /** Generic ICO MIME; uploads may use image/vnd.microsoft.icon */
  ico: 'image/x-icon',
};

export const SOURCE_AVATAR_MAX_BYTES = 2 * 1024 * 1024;

export function avatarExtForMime(mimetype: string): AvatarExt | null {
  return ALLOWED_MIME[mimetype.toLowerCase().trim()] ?? null;
}

/** multer fileFilter: known image MIME or octet-stream (magic-byte check). */
export function isAllowedAvatarUploadMime(mimetype: string): boolean {
  const m = mimetype.toLowerCase().trim();
  if (!m || m === 'application/octet-stream') return true;
  return avatarExtForMime(m) != null;
}

export function avatarMimeForExt(ext: AvatarExt): string {
  return EXT_TO_MIME[ext];
}

/** Sniff image type from magic bytes; block fake mimetype arbitrary uploads. */
export function sniffAvatarExt(buffer: Buffer): AvatarExt | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'png';
  // RIFF....WEBP
  if (
    buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
    buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50
  ) {
    return 'webp';
  }
  // GIF87a / GIF89a
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) return 'gif';
  // ICO: reserved=0, type=1 (ICON; type=2 CUR cursor rejected)
  if (
    buffer.length >= 6 &&
    buffer[0] === 0x00 &&
    buffer[1] === 0x00 &&
    buffer[2] === 0x01 &&
    buffer[3] === 0x00
  ) {
    const count = buffer[4] | (buffer[5] << 8);
    if (count >= 1 && count <= 64) return 'ico';
  }
  return null;
}

/** Content-addressed key: same image same key (idempotent, dedupe, immutable cache); shared bucket across envs. */
export function buildSourceAvatarKey(buffer: Buffer, ext: AvatarExt): string {
  const hash = createHash('sha256').update(buffer).digest('hex').slice(0, 32);
  return `source-avatars/${hash}.${ext}`;
}

const AVATAR_KEY_RE = /^source-avatars\/[a-f0-9]{32}\.(jpg|png|webp|gif|ico)$/;

/** Validate import/write avatarKey shape; block arbitrary paths/strings in DB. */
export function isValidSourceAvatarKey(key: string): boolean {
  return AVATAR_KEY_RE.test(key);
}
