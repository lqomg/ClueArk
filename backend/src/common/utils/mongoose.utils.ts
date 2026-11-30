import { Document, Types } from 'mongoose';

type PopulatedRef = Types.ObjectId | { _id?: Types.ObjectId | string } | string | null | undefined;

/** After populate, ref may be a subdocument; normalize to id string */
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

/** After populate, ref may be a subdocument; use ObjectId in binding / $elemMatch queries */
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
 * Convert a Mongoose Document to a plain object
 * @param doc Mongoose Document or plain object
 * @returns Plain JavaScript object
 */
export function toPlainObject<T>(doc: T | (Document & T)): T & {_id: string} {
  if (!doc) {
    return doc as T & {_id: string};
  }
  
  // Check whether value is a Mongoose Document
  if (typeof (doc as any).toObject === 'function') {
    return (doc as any).toObject() as T & {_id: string};
  }
  
  return doc as T & {_id: string};
}

/**
 * Convert a Mongoose Document to a plain object omitting fields
 * @param doc Mongoose Document or plain object
 * @param excludeFields Field names to omit
 * @returns Plain object without excluded fields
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
