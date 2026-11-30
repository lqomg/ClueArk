/** Same as app: same seed → same avatar index. */
export function hashAvatarSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function avatarIndexForSeed(seed: string, count: number): number {
  if (count <= 0) return 0;
  return hashAvatarSeed(seed || 'guest') % count;
}

/** Prefer userId so nickname changes do not change avatar. */
export function userAvatarSeed(user: {
  id?: string | null;
  email?: string | null;
  phone?: string | null;
  username?: string | null;
} | null | undefined): string {
  if (!user) return 'guest';
  const id = (user.id ?? '').trim();
  if (id) return id;
  const email = (user.email ?? '').trim().toLowerCase();
  if (email) return email;
  const phone = (user.phone ?? '').trim();
  if (phone) return phone;
  const username = (user.username ?? '').trim().toLowerCase();
  if (username) return username;
  return 'guest';
}
