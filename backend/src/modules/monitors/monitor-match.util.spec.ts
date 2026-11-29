import { normalizeMinCosine } from './monitor-match.util';

describe('normalizeMinCosine', () => {
  it('clamps invalid values to default', () => {
    expect(normalizeMinCosine(undefined)).toBe(0.45);
    expect(normalizeMinCosine(1.5)).toBe(1);
    expect(normalizeMinCosine(-0.1)).toBe(0);
  });

  it('preserves valid values', () => {
    expect(normalizeMinCosine(0.46)).toBe(0.46);
  });
});
