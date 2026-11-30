import { fillLastMeaningfulAtIfMissing, isoFromUnknown } from './last-meaningful-at.util';

describe('last-meaningful-at.util', () => {
  it('isoFromUnknown returns ISO for Date and string', () => {
    const d = new Date('2026-08-20T21:17:10Z');
    expect(isoFromUnknown(d)).toBe('2026-08-20T21:17:10.000Z');
    expect(isoFromUnknown('2026-08-20T21:17:10Z')).toBe('2026-08-20T21:17:10.000Z');
  });

  it('isoFromUnknown returns null for empty or invalid', () => {
    expect(isoFromUnknown(null)).toBeNull();
    expect(isoFromUnknown('')).toBeNull();
    expect(isoFromUnknown('not-a-date')).toBeNull();
  });

  it('fillLastMeaningfulAtIfMissing only writes when stored is null', () => {
    const missing = { lastMeaningfulAt: null as string | null };
    fillLastMeaningfulAtIfMissing(missing, '2026-08-20T21:17:10Z');
    expect(missing.lastMeaningfulAt).toBe('2026-08-20T21:17:10.000Z');

    const kept = { lastMeaningfulAt: '2026-08-14T07:35:13.000Z' };
    fillLastMeaningfulAtIfMissing(kept, '2026-08-20T21:17:10Z');
    expect(kept.lastMeaningfulAt).toBe('2026-08-14T07:35:13.000Z');
  });
});
