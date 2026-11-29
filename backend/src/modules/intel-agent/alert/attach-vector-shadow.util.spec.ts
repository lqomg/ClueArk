import {
  ATTACH_VECTOR_SHADOW,
  classifyAttachVectorShadowBand,
  pickAttachVectorShadowHit,
} from './attach-vector-shadow.util';

describe('attach-vector-shadow.util', () => {
  it('classifies prefer / gray / none bands', () => {
    expect(classifyAttachVectorShadowBand(0.85)).toBe('prefer');
    expect(classifyAttachVectorShadowBand(0.82)).toBe('prefer');
    expect(classifyAttachVectorShadowBand(0.75)).toBe('gray');
    expect(classifyAttachVectorShadowBand(0.68)).toBe('gray');
    expect(classifyAttachVectorShadowBand(0.67)).toBe('none');
    expect(classifyAttachVectorShadowBand(null)).toBe('none');
  });

  it('picks best in-window candidate and ignores out-of-window', () => {
    const itemPublishedAtMs = Date.parse('2026-11-23T12:00:00.000Z');
    const near = Date.parse('2026-11-23T10:00:00.000Z');
    const far = Date.parse('2026-11-01T10:00:00.000Z');
    const itemVec = [1, 0, 0];
    const vectors = new Map<string, number[]>([
      ['ev-near-hi', [0.9, 0.1, 0]],
      ['ev-near-lo', [0.5, 0.5, 0]],
      ['ev-far-hi', [1, 0, 0]],
    ]);
    const hit = pickAttachVectorShadowHit({
      itemVec,
      itemPublishedAtMs,
      vectorsByFeedItemId: vectors,
      candidates: [
        { id: 'dev-far', primaryEvidenceItemId: 'ev-far-hi', timelineAtMs: far },
        { id: 'dev-lo', primaryEvidenceItemId: 'ev-near-lo', timelineAtMs: near },
        { id: 'dev-hi', primaryEvidenceItemId: 'ev-near-hi', timelineAtMs: near },
      ],
      windowHours: ATTACH_VECTOR_SHADOW.windowHours,
    });
    expect(hit.inWindow).toBe(2);
    expect(hit.scored).toBe(2);
    expect(hit.bestDevelopmentId).toBe('dev-hi');
    expect(hit.band).toBe('prefer');
    expect(hit.bestCosine).toBeGreaterThan(0.82);
  });
});
