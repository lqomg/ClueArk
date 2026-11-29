import { normalizeStructuredFact } from './structured-fact.util';

describe('normalizeStructuredFact', () => {
  it('accepts a valid quote fact and clips fields', () => {
    const out = normalizeStructuredFact({
      kind: 'quote',
      quote: '  hello  ',
      speaker: 'A',
      role: 'CEO',
      venue: 'NY',
      injected: '<script>',
    });
    expect(out).toEqual({
      kind: 'quote',
      quote: 'hello',
      speaker: 'A',
      role: 'CEO',
      venue: 'NY',
    });
  });

  it('rejects unknown kinds and incomplete facts', () => {
    expect(normalizeStructuredFact({ kind: 'meme', quote: 'x' })).toBeNull();
    expect(normalizeStructuredFact({ kind: 'quote', quote: '' })).toBeNull();
    expect(normalizeStructuredFact({ kind: 'metric', metric: 'CPI' })).toBeNull();
    expect(normalizeStructuredFact(null)).toBeNull();
    expect(normalizeStructuredFact('quote')).toBeNull();
  });

  it('normalizes metric / location / state_change shapes', () => {
    expect(
      normalizeStructuredFact({
        kind: 'metric',
        metric: 'CPI',
        value: '3.2',
        unit: '%',
        prior: '3.0',
      }),
    ).toEqual({ kind: 'metric', metric: 'CPI', value: '3.2%' });
    expect(
      normalizeStructuredFact({
        kind: 'location_event',
        action: 'struck',
        location: 'Strait',
      }),
    ).toMatchObject({ kind: 'location_event', action: 'struck', location: 'Strait' });
    expect(
      normalizeStructuredFact({
        kind: 'state_change',
        entity: 'X',
        from: 'open',
        to: 'closed',
      }),
    ).toMatchObject({ kind: 'state_change', to: 'closed', from: 'open' });
  });
});
