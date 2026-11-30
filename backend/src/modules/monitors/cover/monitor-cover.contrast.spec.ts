import { contrastRatio, hexLuminance, inkOn, pickOnColor } from './monitor-cover.contrast';

describe('monitor-cover.contrast', () => {
  it('computes luminance for light and dark', () => {
    expect(hexLuminance('#ffffff')).toBeGreaterThan(0.9);
    expect(hexLuminance('#000000')).toBeLessThan(0.05);
  });

  it('picks light ink on dark surfaces', () => {
    expect(inkOn('#22201a')).toBe('#f7f4ee');
    expect(contrastRatio('#22201a', inkOn('#22201a'))).toBeGreaterThanOrEqual(4.5);
  });

  it('picks dark ink on light surfaces', () => {
    expect(inkOn('#f4f0e6')).toBe('#141210');
    expect(contrastRatio('#f4f0e6', inkOn('#f4f0e6'))).toBeGreaterThanOrEqual(4.5);
  });

  it('avoids same-color candidates when better options exist', () => {
    const picked = pickOnColor('#22201a', ['#22201a', '#f4f0e6'], 4.5);
    expect(picked).toBe('#f4f0e6');
  });
});
