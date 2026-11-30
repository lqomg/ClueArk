import { Types } from 'mongoose';

const OBJECT_ID_HEX = /^[a-f0-9]{24}$/i;

/** LLM source selection may prefix ids (e.g. id_); normalize to 24-char hex ObjectId or null. */
export function normalizeLlmSourceObjectId(raw: unknown): string | null {
  let s = String(raw ?? '').trim();
  if (!s) return null;

  if (s.startsWith('id_')) s = s.slice(3).trim();

  if (OBJECT_ID_HEX.test(s) && Types.ObjectId.isValid(s)) {
    return s.toLowerCase();
  }

  const embedded = s.match(/([a-f0-9]{24})/i);
  if (embedded && Types.ObjectId.isValid(embedded[1])) {
    return embedded[1].toLowerCase();
  }

  return null;
}
