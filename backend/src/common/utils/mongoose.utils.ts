import { Document, Types } from 'mongoose';

type PopulatedRef = Types.ObjectId | { _id?: Types.ObjectId | string } | string | null | undefined;

/** populate 后 ref 可能是子文档；统一解析为 id 字符串 */
export function resolveRefIdString(ref: PopulatedRef, fallback = ''): string {
  if (ref == null) return fallback;
  if (typeof ref === 'string') {
    const s = ref.trim();
    return s || fallback;
  }
  if (ref instanceof Types.ObjectId) return String(ref);
  if (typeof ref === 'object' && '_id' in ref && ref._id != null) {
    return ref._id instanceof Types.ObjectId ? String(ref._id) : String(ref._id);
  }
  return fallback;
}

/** populate 后 ref 可能是子文档；查询 binding / $elemMatch 须用 ObjectId */
export function resolveRefObjectId(ref: PopulatedRef, fallbackId = ''): Types.ObjectId {
  if (ref && typeof ref === 'object' && '_id' in ref && ref._id) {
    return ref._id instanceof Types.ObjectId ? ref._id : new Types.ObjectId(String(ref._id));
  }
  if (fallbackId && Types.ObjectId.isValid(fallbackId)) {
    return new Types.ObjectId(fallbackId);
  }
  if (ref instanceof Types.ObjectId) return ref;
  const str = resolveRefIdString(ref, fallbackId);
  if (str && Types.ObjectId.isValid(str)) return new Types.ObjectId(str);
  return new Types.ObjectId(String(ref));
}

/**
 * 将 Mongoose Document 转换为普通对象
 * @param doc Mongoose Document 或普通对象
 * @returns 普通 JavaScript 对象
 */
export function toPlainObject<T>(doc: T | (Document & T)): T & {_id: string} {
  if (!doc) {
    return doc as T & {_id: string};
  }
  
  // 检查是否是 Mongoose Document
  if (typeof (doc as any).toObject === 'function') {
    return (doc as any).toObject() as T & {_id: string};
  }
  
  return doc as T & {_id: string};
}

/**
 * 将 Mongoose Document 转换为普通对象并排除指定字段
 * @param doc Mongoose Document 或普通对象
 * @param excludeFields 要排除的字段名数组
 * @returns 排除指定字段后的普通对象
 */
export function toPlainObjectWithoutFields<T extends Record<string, any>>(
  doc: T | (Document & T),
  excludeFields: (keyof T)[],
): Partial<T> {
  const plainObject = toPlainObject(doc);
  
  const result: any = { ...plainObject };
  excludeFields.forEach(field => {
    delete result[field];
  });
  
  return result;
}
