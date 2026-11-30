const CN_MOBILE_RE = /^1[3-9]\d{9}$/;

export function sanitizeCnMobileInput(input: string): string {
  let digits = String(input ?? '').replace(/\D/g, '');
  if (digits.startsWith('0086')) digits = digits.slice(4);
  else if (digits.startsWith('86')) digits = digits.slice(2);
  return digits.slice(0, 11);
}

export function normalizeCnMobile(input: string): string | null {
  const phone = sanitizeCnMobileInput(input);
  return CN_MOBILE_RE.test(phone) ? phone : null;
}

export function maskCnMobile(phone: string): string {
  const normalized = normalizeCnMobile(phone) ?? phone.replace(/\D/g, '');
  if (normalized.length !== 11) return phone || '—';
  return `${normalized.slice(0, 3)}****${normalized.slice(7)}`;
}
