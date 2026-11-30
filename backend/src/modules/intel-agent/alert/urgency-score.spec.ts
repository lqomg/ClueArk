import { MONITOR_SOURCE_ROLE } from '../../monitors/monitor-source-role';
import {
  URGENCY_SCORE_VERSION,
  URGENCY_TIER_SCORE,
  clamp01,
  computeUrgencyScore,
  computeWeightedUrgencyScore,
  resolveUrgencyDisplayTier,
  type UrgencyScoreInputs,
} from './urgency-score';

function base(partial: Partial<UrgencyScoreInputs> = {}): UrgencyScoreInputs {
  return {
    semanticScore: 0.8,
    minCosine: 0.45,
    sourceRole: MONITOR_SOURCE_ROLE.Reference,
    admissionReasons: ['semantic_high'],
    importance: 'high',
    mergeMode: 'upsert_text',
    llmFailed: false,
    notificationMode: 'realtime',
    created: true,
    textChanged: true,
    ...partial,
  };
}

describe('urgency-score', () => {
  it('clamps to [0,1]', () => {
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(0)).toBe(0);
    expect(clamp01(0.5)).toBe(0.5);
    expect(clamp01(2)).toBe(1);
    expect(clamp01(Number.NaN)).toBe(0);
  });

  it('is deterministic for the same inputs and uses v4 display encoding', () => {
    const a = computeUrgencyScore(base());
    const b = computeUrgencyScore(base());
    expect(a).toEqual(b);
    expect(a.version).toBe(URGENCY_SCORE_VERSION);
    expect(a.version).toBe('v4');
    expect(a.score).toBe(URGENCY_TIER_SCORE.high);
  });

  it('uses neutral semanticRelevance when semanticScore is missing', () => {
    const withScore = computeUrgencyScore(base({ semanticScore: 0.45 }));
    const missing = computeUrgencyScore(base({ semanticScore: null }));
    expect(missing.breakdown.semanticRelevance).toBe(0.5);
    expect(withScore.breakdown.semanticRelevance).toBe(0);
  });

  it('normalizes semanticRelevance against minCosine', () => {
    const mid = computeUrgencyScore(
      base({ semanticScore: 0.725, minCosine: 0.45 }),
    );
    // (0.725 - 0.45) / (1 - 0.45) = 0.5
    expect(mid.breakdown.semanticRelevance).toBe(0.5);
  });

  it('maps source roles to authority weights', () => {
    expect(
      computeUrgencyScore(base({ sourceRole: MONITOR_SOURCE_ROLE.PrimarySubjectFeed }))
        .breakdown.sourceAuthority,
    ).toBe(1);
    expect(
      computeUrgencyScore(base({ sourceRole: MONITOR_SOURCE_ROLE.Reference })).breakdown
        .sourceAuthority,
    ).toBe(0.65);
    expect(
      computeUrgencyScore(base({ sourceRole: MONITOR_SOURCE_ROLE.NoisyContext })).breakdown
        .sourceAuthority,
    ).toBe(0.25);
    expect(computeUrgencyScore(base({ sourceRole: 'unknown' })).breakdown.sourceAuthority).toBe(
      0.5,
    );
  });

  it('maps importance to eventImpact without topping critical at 1.0', () => {
    expect(computeUrgencyScore(base({ importance: 'critical' })).breakdown.eventImpact).toBe(
      0.95,
    );
    expect(computeUrgencyScore(base({ importance: 'high' })).breakdown.eventImpact).toBe(0.85);
    expect(computeUrgencyScore(base({ importance: 'medium' })).breakdown.eventImpact).toBe(0.5);
    expect(computeUrgencyScore(base({ importance: null })).breakdown.eventImpact).toBe(0.45);
    expect(computeUrgencyScore(base({ llmFailed: true })).breakdown.eventImpact).toBe(0.35);
  });

  it('dampens eventImpact for evidence_only mergeMode', () => {
    const upsert = computeUrgencyScore(
      base({ importance: 'critical', mergeMode: 'upsert_text' }),
    );
    const evidence = computeUrgencyScore(
      base({ importance: 'critical', mergeMode: 'evidence_only' }),
    );
    expect(upsert.breakdown.eventImpact).toBe(0.95);
    expect(evidence.breakdown.eventImpact).toBe(0.8075); // 0.95 * 0.85
    expect(computeWeightedUrgencyScore(base({ mergeMode: 'evidence_only' }))).toBeLessThan(
      computeWeightedUrgencyScore(base({ mergeMode: 'upsert_text' })),
    );
  });

  it('ranks critical > high > medium on eventImpact', () => {
    const critical = computeUrgencyScore(base({ importance: 'critical' }));
    const high = computeUrgencyScore(base({ importance: 'high' }));
    const medium = computeUrgencyScore(base({ importance: 'medium' }));
    expect(critical.breakdown.eventImpact).toBeGreaterThan(high.breakdown.eventImpact);
    expect(high.breakdown.eventImpact).toBeGreaterThan(medium.breakdown.eventImpact);
  });

  it('down-ranks historical backfill on timeliness', () => {
    expect(computeUrgencyScore(base({ notificationMode: 'realtime' })).breakdown.timeliness).toBe(
      1,
    );
    expect(
      computeUrgencyScore(base({ notificationMode: 'historical_backfill' })).breakdown.timeliness,
    ).toBe(0.25);
  });

  it('scores directSignal from admission reasons', () => {
    expect(
      computeUrgencyScore(base({ admissionReasons: ['primary_authored'] })).breakdown.directSignal,
    ).toBe(1);
    expect(
      computeUrgencyScore(base({ admissionReasons: ['entity_keyword_hit'] })).breakdown
        .directSignal,
    ).toBe(0.65);
    expect(
      computeUrgencyScore(base({ admissionReasons: ['semantic_high'] })).breakdown.directSignal,
    ).toBe(0.4);
  });
});

describe('resolveUrgencyDisplayTier / v4 score encoding', () => {
  it('maps create + high/critical to high regardless of source role', () => {
    expect(
      resolveUrgencyDisplayTier({
        importance: 'high',
        created: true,
        textChanged: true,
        llmFailed: false,
        notificationMode: 'realtime',
      }),
    ).toBe('high');
    const referenceCreate = computeUrgencyScore(
      base({
        sourceRole: MONITOR_SOURCE_ROLE.Reference,
        admissionReasons: ['semantic_high'],
        importance: 'high',
        created: true,
        textChanged: true,
      }),
    );
    expect(referenceCreate.score).toBe(URGENCY_TIER_SCORE.high);
    expect(referenceCreate.score).toBeGreaterThanOrEqual(0.75);
  });

  it('maps create + medium to medium', () => {
    const out = computeUrgencyScore(base({ importance: 'medium', created: true }));
    expect(out.score).toBe(URGENCY_TIER_SCORE.medium);
    expect(out.score).toBeGreaterThanOrEqual(0.45);
    expect(out.score).toBeLessThan(0.75);
  });

  it('maps merge upsert_text + high to medium, + critical to high', () => {
    const highUpdate = computeUrgencyScore(
      base({ importance: 'high', created: false, textChanged: true }),
    );
    expect(highUpdate.score).toBe(URGENCY_TIER_SCORE.medium);

    const criticalUpdate = computeUrgencyScore(
      base({ importance: 'critical', created: false, textChanged: true }),
    );
    expect(criticalUpdate.score).toBe(URGENCY_TIER_SCORE.high);
  });

  it('maps evidence_only to low', () => {
    const out = computeUrgencyScore(
      base({
        importance: 'critical',
        mergeMode: 'evidence_only',
        created: false,
        textChanged: false,
      }),
    );
    expect(out.score).toBe(URGENCY_TIER_SCORE.low);
    expect(out.score).toBeLessThan(0.45);
  });

  it('never marks historical backfill as high', () => {
    const out = computeUrgencyScore(
      base({
        importance: 'critical',
        created: true,
        notificationMode: 'historical_backfill',
      }),
    );
    expect(out.score).toBe(URGENCY_TIER_SCORE.medium);
    expect(out.score).toBeLessThan(0.75);
  });

  it('maps llm failure to low even on create + critical', () => {
    const out = computeUrgencyScore(
      base({
        importance: 'critical',
        created: true,
        llmFailed: true,
      }),
    );
    expect(out.score).toBe(URGENCY_TIER_SCORE.low);
  });
});
