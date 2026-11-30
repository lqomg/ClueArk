/** Mainland China mobile: leading 1, 11 digits; store digits only. */

const CN_MOBILE_RE = /^1[3-9]\d{9}$/;

export function normalizeCnMobile(input: string): string | null {
  const raw = String(input ?? '').trim();
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  let phone = digits;
  if (digits.startsWith('0086') && digits.length === 15) {
    phone = digits.slice(4);
  } else if (digits.startsWith('86') && digits.length === 13) {
    phone = digits.slice(2);
  }
  return CN_MOBILE_RE.test(phone) ? phone : null;
}

export function maskCnMobile(phone: string): string {
  const normalized = normalizeCnMobile(phone) ?? String(phone ?? '').replace(/\D/g, '');
  if (normalized.length !== 11) return '***';
  return `${normalized.slice(0, 3)}****${normalized.slice(7)}`;
}

export function isDuplicateKeyError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && (error as { code?: number }).code === 11000);
}
