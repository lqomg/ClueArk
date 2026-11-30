import {
  buildMonitorCoverUploadKey,
  coverExtForMime,
  isAllowedCoverUploadMime,
  isValidMonitorCoverKey,
  sniffCoverExt,
} from './monitor-cover-upload.util';

describe('monitor-cover-upload.util', () => {
  it('accepts jpeg/png/webp mime and octet-stream', () => {
    expect(coverExtForMime('image/jpeg')).toBe('jpg');
    expect(coverExtForMime('image/png')).toBe('png');
    expect(coverExtForMime('image/webp')).toBe('webp');
    expect(isAllowedCoverUploadMime('image/jpeg')).toBe(true);
    expect(isAllowedCoverUploadMime('application/octet-stream')).toBe(true);
    expect(isAllowedCoverUploadMime('image/gif')).toBe(false);
  });

  it('sniffs magic bytes', () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(sniffCoverExt(jpeg)).toBe('jpg');

    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(sniffCoverExt(png)).toBe('png');

    const webp = Buffer.alloc(12, 0);
    webp[0] = 0x52;
    webp[1] = 0x49;
    webp[2] = 0x46;
    webp[3] = 0x46;
    webp[8] = 0x57;
    webp[9] = 0x45;
    webp[10] = 0x42;
    webp[11] = 0x50;
    expect(sniffCoverExt(webp)).toBe('webp');
  });

  it('builds and validates cover keys', () => {
    const buf = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
    const key = buildMonitorCoverUploadKey(buf, 'jpg');
    expect(key).toMatch(/^monitor-covers\/[a-f0-9]{32}\.jpg$/);
    expect(isValidMonitorCoverKey(key)).toBe(true);
    expect(isValidMonitorCoverKey('source-avatars/abc.jpg')).toBe(false);
  });
});
