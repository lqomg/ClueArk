/** 对象存储抽象：当前由 Cloudflare R2（S3 兼容）实现 */
export const OBJECT_STORAGE = Symbol('OBJECT_STORAGE');

export interface ObjectStorage {
  /** R2 凭证齐备时为 true；未配置时上传类功能不可用 */
  isEnabled(): boolean;
  /** 上传对象（幂等：同 key 重复 put 内容一致） */
  put(key: string, buffer: Buffer, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
  /** 由 key 拼公开访问 URL（R2 自定义域 / r2.dev） */
  publicUrl(key: string): string;
}
