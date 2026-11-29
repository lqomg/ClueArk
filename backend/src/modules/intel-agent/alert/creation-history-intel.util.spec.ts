import { resolveCreationHistoryIntelSkip } from './creation-history-intel.util';

describe('resolveCreationHistoryIntelSkip', () => {
  const seededAt = new Date('2026-11-05T08:00:00.000Z');

  it('skips historical while baseline is pending', () => {
    expect(
      resolveCreationHistoryIntelSkip({
        requestedMode: 'realtime',
        effectiveMode: 'historical_backfill',
        baselineStatus: 'pending',
      }),
    ).toEqual({ skip: true, reason: 'baseline_pending' });
  });

  it('skips implicit historical while baseline is catching_up, but allows realtime', () => {
    expect(
      resolveCreationHistoryIntelSkip({
        requestedMode: 'realtime',
        effectiveMode: 'historical_backfill',
        baselineStatus: 'catching_up',
      }),
    ).toEqual({ skip: true, reason: 'baseline_pending' });

    expect(
      resolveCreationHistoryIntelSkip({
        requestedMode: 'realtime',
        effectiveMode: 'realtime',
        baselineStatus: 'catching_up',
      }),
    ).toEqual({ skip: false });
  });

  it('allows pure realtime while baseline is pending', () => {
    expect(
      resolveCreationHistoryIntelSkip({
        requestedMode: 'realtime',
        effectiveMode: 'realtime',
        baselineStatus: 'pending',
      }),
    ).toEqual({ skip: false });
  });

  it('skips downgraded historical items ingested before history seed', () => {
    expect(
      resolveCreationHistoryIntelSkip({
        requestedMode: 'realtime',
        effectiveMode: 'historical_backfill',
        baselineStatus: 'ready',
        historySeededAt: seededAt,
        itemIngestedAt: new Date('2026-11-05T07:59:00.000Z'),
      }),
    ).toEqual({ skip: true, reason: 'pre_seed_corpus' });
  });

  it('allows explicit historical_backfill even before seed cutoff', () => {
    expect(
      resolveCreationHistoryIntelSkip({
        requestedMode: 'historical_backfill',
        effectiveMode: 'historical_backfill',
        baselineStatus: 'ready',
        historySeededAt: seededAt,
        itemIngestedAt: new Date('2026-11-05T07:59:00.000Z'),
      }),
    ).toEqual({ skip: false });
  });

  it('allows realtime after seed for newly ingested items', () => {
    expect(
      resolveCreationHistoryIntelSkip({
        requestedMode: 'realtime',
        effectiveMode: 'realtime',
        baselineStatus: 'ready',
        historySeededAt: seededAt,
        itemIngestedAt: new Date('2026-11-05T09:00:00.000Z'),
      }),
    ).toEqual({ skip: false });
  });

  it('skips when feed item is already bound as development evidence', () => {
    expect(
      resolveCreationHistoryIntelSkip({
        requestedMode: 'realtime',
        effectiveMode: 'realtime',
        baselineStatus: 'ready',
        evidenceAlreadyBound: true,
      }),
    ).toEqual({ skip: true, reason: 'already_baseline_evidence' });
  });
});
