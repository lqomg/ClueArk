import { Types } from 'mongoose';

const OBJECT_ID_HEX = /^[a-f0-9]{24}$/i;

/** LLM 信源选择可能给 id 加 id_ 等前缀；归一化为 24 位 hex ObjectId，无效则 null。 */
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
