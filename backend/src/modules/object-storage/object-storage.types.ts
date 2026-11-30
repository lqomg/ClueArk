/** Object storage abstraction; Cloudflare R2 (S3-compatible) today */
export const OBJECT_STORAGE = Symbol('OBJECT_STORAGE');

export interface ObjectStorage {
  /** true when R2 credentials are complete; uploads unavailable when not configured */
  isEnabled(): boolean;
  /** Upload object (idempotent: same key repeat put with same body) */
  put(key: string, buffer: Buffer, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
  /** Public URL from key (R2 custom domain / r2.dev) */
  publicUrl(key: string): string;
}
