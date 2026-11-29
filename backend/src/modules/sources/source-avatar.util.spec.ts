import {
  avatarExtForMime,
  buildSourceAvatarKey,
  isAllowedAvatarUploadMime,
  isValidSourceAvatarKey,
  sniffAvatarExt,
} from './source-avatar.util';

describe('source-avatar.util', () => {
  it('accepts ico mime types', () => {
    expect(avatarExtForMime('image/x-icon')).toBe('ico');
    expect(avatarExtForMime('image/vnd.microsoft.icon')).toBe('ico');
    expect(avatarExtForMime('IMAGE/X-ICON')).toBe('ico');
    expect(isAllowedAvatarUploadMime('image/vnd.microsoft.icon')).toBe(true);
    expect(isAllowedAvatarUploadMime('application/octet-stream')).toBe(true);
    expect(isAllowedAvatarUploadMime('text/plain')).toBe(false);
  });

  it('sniffs ICO magic (type=1) and rejects CUR (type=2)', () => {
    const ico = Buffer.alloc(22, 0);
    ico[2] = 0x01; // type ICON
    ico[4] = 0x01; // count=1
    expect(sniffAvatarExt(ico)).toBe('ico');

    const cur = Buffer.alloc(22, 0);
    cur[2] = 0x02; // type CUR
    cur[4] = 0x01;
    expect(sniffAvatarExt(cur)).toBeNull();
  });

  it('builds and validates .ico avatar keys', () => {
    const buf = Buffer.from([0, 0, 1, 0, 1, 0]);
    const key = buildSourceAvatarKey(buf, 'ico');
    expect(key).toMatch(/^source-avatars\/[a-f0-9]{32}\.ico$/);
    expect(isValidSourceAvatarKey(key)).toBe(true);
  });
});
