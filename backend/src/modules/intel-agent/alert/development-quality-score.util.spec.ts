import { computeDevelopmentQualityScores } from './development-quality-score.util';

describe('computeDevelopmentQualityScores', () => {
  it('scores new critical cards higher on novelty than evidence_only attaches', () => {
    const created = computeDevelopmentQualityScores({
      attached: false,
      mergeMode: 'upsert_text',
      importance: 'critical',
      evidenceCount: 1,
      sourceRole: 'primary_subject_feed',
    });
    const evidenceOnly = computeDevelopmentQualityScores({
      attached: true,
      mergeMode: 'evidence_only',
      importance: 'medium',
      evidenceCount: 4,
      sourceRole: 'reference_source',
    });
    expect(created.noveltyScore).toBeGreaterThan(evidenceOnly.noveltyScore);
    expect(created.confidence).toBeGreaterThan(0.5);
    expect(evidenceOnly.confidence).toBeGreaterThan(0.5);
  });

  it('keeps scores in 0..1', () => {
    const out = computeDevelopmentQualityScores({
      attached: true,
      mergeMode: 'upsert_text',
      importance: 'critical',
      evidenceCount: 99,
      sourceRole: 'primary_subject_feed',
    });
    expect(out.confidence).toBeLessThanOrEqual(1);
    expect(out.noveltyScore).toBeLessThanOrEqual(1);
    expect(out.confidence).toBeGreaterThanOrEqual(0);
    expect(out.noveltyScore).toBeGreaterThanOrEqual(0);
  });
});
