import { createHash } from 'crypto';

/** 运营上传封面允许的扩展名（与自动生成 PNG 同目录前缀） */
export type CoverUploadExt = 'jpg' | 'png' | 'webp';

const ALLOWED_MIME: Record<string, CoverUploadExt> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const EXT_TO_MIME: Record<CoverUploadExt, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/** 运营上传封面上限（裁剪后一般远小于此） */
export const MONITOR_COVER_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;

export function coverExtForMime(mimetype: string): CoverUploadExt | null {
  return ALLOWED_MIME[mimetype.toLowerCase().trim()] ?? null;
}

/** multer fileFilter：已知图片 MIME，或 octet-stream（交给魔数校验） */
export function isAllowedCoverUploadMime(mimetype: string): boolean {
  const m = mimetype.toLowerCase().trim();
  if (!m || m === 'application/octet-stream') return true;
  return coverExtForMime(m) != null;
}

export function coverMimeForExt(ext: CoverUploadExt): string {
  return EXT_TO_MIME[ext];
}

/** 按文件头魔数识别图片类型，防止伪造 mimetype 写入任意内容 */
export function sniffCoverExt(buffer: Buffer): CoverUploadExt | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'png';
  }
  // RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

/** 内容寻址 key：同图同 key（幂等、可去重） */
export function buildMonitorCoverUploadKey(buffer: Buffer, ext: CoverUploadExt): string {
  const hash = createHash('sha256').update(buffer).digest('hex').slice(0, 32);
  return `monitor-covers/${hash}.${ext}`;
}

const COVER_KEY_RE = /^monitor-covers\/[a-f0-9]{32}\.(jpg|png|webp)$/;

export function isValidMonitorCoverKey(key: string): boolean {
  return COVER_KEY_RE.test(key);
}
