/** 展示用用户名与头像缩写（侧栏、个人中心等共用） */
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
    // 纯数字 QQ 号等：取末两位，避免头像显示「14」这类无辨识缩写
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
