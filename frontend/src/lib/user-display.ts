/** Display name and avatar initials (sidebar, profile, shared) */
export interface UserDisplayFields {
  email?: string;
  phone?: string;
  username?: string | null;
}

export function userDisplayName(user: UserDisplayFields): string {
  const name = user.username?.trim();
  if (name) return name;
  const email = user.email?.trim();
  if (email) return email.split('@')[0] || email;
  const phone = user.phone?.trim();
  if (phone) return phone;
  return '用户';
}

export function userInitials(user: UserDisplayFields): string {
  const name = user.username?.trim();
  if (name) {
    // Numeric QQ-style ids: use last two digits; avoid meaningless initials like "14"
    if (/^\d+$/.test(name)) {
      return name.slice(-2);
    }
    const letters = name.replace(/[^\p{L}\p{N}]/gu, '');
    if (letters.length >= 2) return letters.slice(0, 2).toUpperCase();
    if (letters.length === 1) return letters.toUpperCase();
  }
  const local = user.email?.split('@')[0] ?? user.phone?.slice(-4) ?? '';
  if (/^\d+$/.test(local) && local.length >= 2) return local.slice(-2);
  return (local.slice(0, 2) || 'U').toUpperCase();
}
