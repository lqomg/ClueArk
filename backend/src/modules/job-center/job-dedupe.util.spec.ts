import { buildDedupeKey } from './job-dedupe.util';
import type { EnqueueInput } from './job.types';

function localizeInput(
  payload: Record<string, unknown>,
): EnqueueInput {
  return {
    type: 'localize_developments',
    payload: payload as EnqueueInput['payload'],
    trigger: 'intel',
  };
}

describe('buildDedupeKey localize_developments', () => {
  const developmentId = '6af3c282e987c32745511fb5';
  const monitorId = '6af172e62041b7eb6386fd4e';

  it('includes sourceHash for single-development jobs', () => {
    expect(
      buildDedupeKey(
        localizeInput({
          monitorId,
          locales: ['zh-CN', 'ja', 'ko'],
          developmentIds: [developmentId],
          sourceHash: 'abc123',
        }),
      ),
    ).toBe(`localize:${developmentId}:ja+ko+zh-CN:abc123`);
  });

  it('falls back without sourceHash for single-development jobs', () => {
    expect(
      buildDedupeKey(
        localizeInput({
          monitorId,
          locale: 'zh-CN',
          developmentIds: [developmentId],
        }),
      ),
    ).toBe(`localize:${developmentId}:zh-CN`);
  });

  it('scopes multi-id batches by sorted development ids', () => {
    expect(
      buildDedupeKey(
        localizeInput({
          monitorId,
          locale: 'zh-CN',
          developmentIds: ['bbb', 'aaa'],
        }),
      ),
    ).toBe(`localize:${monitorId}:zh-CN:ids:aaa,bbb`);
  });

  it('keeps recentLimit-only jobs on monitor+locale', () => {
    expect(
      buildDedupeKey(
        localizeInput({
          monitorId,
          locale: 'zh-CN',
          recentLimit: 40,
        }),
      ),
    ).toBe(`localize:${monitorId}:zh-CN`);
  });
});

describe('buildDedupeKey reindex_monitor settleCatchup', () => {
  const monitorId = '6af172e62041b7eb6386fd4e';

  it('uses distinct dedupe key for settleCatchup so it does not collide with standard reindex', () => {
    expect(
      buildDedupeKey({
        type: 'reindex_monitor',
        payload: { monitorId, backfill: false },
        trigger: 'api',
      }),
    ).toBe(`reindex:${monitorId}`);

    expect(
      buildDedupeKey({
        type: 'reindex_monitor',
        payload: { monitorId, backfill: false, settleCatchup: true },
        trigger: 'pipeline',
      }),
    ).toBe(`reindex:catchup:${monitorId}`);
  });
});
