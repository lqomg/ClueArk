import { normalizeSemanticFacets, resolveAdmissionTerms } from './monitor-semantic.util';

describe('normalizeSemanticFacets', () => {
  it('keeps valid facets and caps at 6', () => {
    const f = normalizeSemanticFacets([
      { kind: 'entity', text: '  SpaceX ' },
      { kind: 'entity', text: 'spacex' },
      { kind: 'bogus', text: 'x' },
      { kind: 'intent', text: 'launch cadence' },
    ]);
    expect(f).toEqual([
      { kind: 'entity', text: 'SpaceX' },
      { kind: 'intent', text: 'launch cadence' },
    ]);
  });
});

describe('resolveAdmissionTerms', () => {
  it('uses entities and keywords only', () => {
    expect(
      resolveAdmissionTerms({
        entities: ['Starship', '  SpaceX '],
        keywords: ['发射', '发射'],
      }),
    ).toEqual({
      entities: ['Starship', 'SpaceX'],
      keywords: [],
    });
  });
});
