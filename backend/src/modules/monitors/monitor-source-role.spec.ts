import { sourceIdsFromBindings } from './monitor-source-role';

describe('sourceIdsFromBindings', () => {
  it('returns unique sourceIds in first-seen order', () => {
    expect(
      sourceIdsFromBindings([
        { sourceId: 'a' },
        { sourceId: 'b' },
        { sourceId: 'a' },
        { sourceId: '  c  ' },
      ]),
    ).toEqual(['a', 'b', 'c']);
  });

  it('handles empty / invalid input', () => {
    expect(sourceIdsFromBindings(null)).toEqual([]);
    expect(sourceIdsFromBindings(undefined)).toEqual([]);
    expect(sourceIdsFromBindings([{ sourceId: '' }, { sourceId: null }])).toEqual([]);
  });
});
