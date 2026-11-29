import {
  buildEvidenceImageKey,
  isDisplayableEvidenceImageUrl,
  isValidEvidenceImageKey,
  resolveEvidenceDisplayImageUrl,
  sniffEvidenceImageExt,
} from './evidence-image-key.util';

describe('evidence-image-key.util', () => {
  it('sniffs jpeg and builds content-addressed key', () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    expect(sniffEvidenceImageExt(jpeg)).toBe('jpg');
    const key = buildEvidenceImageKey(jpeg, 'jpg');
    expect(isValidEvidenceImageKey(key)).toBe(true);
    expect(key.startsWith('evidence-images/')).toBe(true);
  });

  it('rejects ico for evidence images', () => {
    const ico = Buffer.from([0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
    expect(sniffEvidenceImageExt(ico)).toBeNull();
  });

  it('prefers R2 public url over original', () => {
    const url = resolveEvidenceDisplayImageUrl(
      'evidence-images/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg',
      'https://origin.example/a.jpg',
      (key) => `https://cdn.example/${key}`,
    );
    expect(url).toBe(
      'https://cdn.example/evidence-images/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg',
    );
  });

  it('falls back to original when no key', () => {
    expect(
      resolveEvidenceDisplayImageUrl('', 'https://origin.example/a.jpg', (k) => `https://cdn/${k}`),
    ).toBe('https://origin.example/a.jpg');
  });

  it('filters video and profile avatars from display set', () => {
    expect(isDisplayableEvidenceImageUrl('https://img.example/a.png')).toBe(true);
    expect(
      isDisplayableEvidenceImageUrl(
        'https://video.twimg.com/amplify_video/1/vid/avc1/1920x1080/x.mp4',
      ),
    ).toBe(false);
    expect(
      isDisplayableEvidenceImageUrl(
        'https://pbs.twimg.com/profile_images/1/bHg3ipfD_400x400.jpg',
      ),
    ).toBe(false);
    expect(
      isDisplayableEvidenceImageUrl('https://cdn.example/evidence-images/aaa.jpg', {
        fromStorage: true,
      }),
    ).toBe(true);
  });
});
