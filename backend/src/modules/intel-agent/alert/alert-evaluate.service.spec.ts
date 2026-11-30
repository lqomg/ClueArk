import { AlertEvaluateService } from './alert-evaluate.service';
import { RetryableIntelError } from './retryable-intel.error';
import { RetryableLlmGateError } from './retryable-llm-gate.error';

const feedItemId = '507f1f77bcf86cd799439011';
const sourceId = '507f1f77bcf86cd799439012';
const monitorA = '507f1f77bcf86cd7994390aa';
const monitorB = '507f1f77bcf86cd7994390bb';
const monitorC = '507f1f77bcf86cd7994390cc';

/** Fixed within the 90-day history window so test cases are not skipped as stale_out_of_window as the calendar drifts */
const RECENT_ITEM_AT = new Date(Date.now() - 7 * 24 * 3600_000);

function monitorDoc(id: string) {
  return {
    _id: id,
    userId: '507f1f77bcf86cd7994390dd',
    title: 'Tesla',
    entities: ['Tesla'],
    keywords: [],
    sourceIds: [sourceId],
    sourceBindings: [],
    minCosine: 0.99,
    judge: {},
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

function dropAuthorResult() {
  return {
    action: 'drop' as const,
    importance: 'medium' as const,
    title: '',
    summary: '',
    mergeMode: 'upsert_text' as const,
    attachDevelopmentId: null,
    reason: 'noise',
    promptHash: '',
    callLogId: '',
    latencyMs: 1,
    failed: false,
  };
}

function upsertTextDeltaResult() {
  return {
    mergeMode: 'upsert_text' as const,
    reason: 'has increment',
    promptHash: 'delta-1',
    callLogId: 'delta-1',
    latencyMs: 1,
    failed: false,
    hasNewVerifiableFact: null,
  };
}

function wakeAuthorResult() {
  return {
    action: 'wake' as const,
    importance: 'high' as const,
    title: 'New development title',
    summary: 'New development summary with facts',
    mergeMode: 'upsert_text' as const,
    attachDevelopmentId: null,
    reason: 'new fact',
    promptHash: 'auth-1',
    callLogId: 'auth-1',
    latencyMs: 1,
    failed: false,
  };
}

describe('AlertEvaluateService monitor isolation', () => {
  function buildService(authorImpl: (monitorId: string) => Promise<unknown>) {
    const item = {
      _id: feedItemId,
      sourceId,
      title: 'Tesla launches Roadster',
      summary: 'Event coverage',
      publishedAt: RECENT_ITEM_AT,
      createdAt: RECENT_ITEM_AT,
      social: null,
    };
    const feedItemModel = {
      findById: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue(item),
        }),
      }),
    };
    const sourceModel = { exists: jest.fn().mockResolvedValue(null) };
    const vectorStore = {
      getFeedItemVector: jest.fn().mockResolvedValue([1, 0]),
      getMonitorVectors: jest.fn().mockResolvedValue(
        new Map([monitorA, monitorB, monitorC].map((id) => [id, [1, 0]])),
      ),
      getFeedItemVectors: jest.fn().mockResolvedValue(new Map()),
    };
    const decisions = {
      exists: jest.fn().mockResolvedValue(false),
      record: jest.fn().mockResolvedValue('decision-1'),
      attachAlertId: jest.fn(),
    };
    const authorDevelopment = {
      author: jest.fn((input: { monitorId: string }) => authorImpl(input.monitorId)),
      chooseAttach: jest.fn(),
      judgeDelta: jest.fn(),
    };
    const developments = {
      findMergeCandidate: jest.fn().mockResolvedValue(null),
      listForEditorCatalog: jest.fn().mockResolvedValue([]),
      getOne: jest.fn().mockResolvedValue(null),
      upsertAuthoredByScope: jest.fn(),
      attachAlertId: jest.fn(),
      hasEvidenceItem: jest.fn().mockResolvedValue(false),
    };
    const candidateRecall = {
      recall: jest.fn().mockResolvedValue(
        [monitorA, monitorB, monitorC].map((id) => ({
          monitor: monitorDoc(id),
          origins: ['bound_source'],
        })),
      ),
    };
    const logger = {
      createLogger: () => ({
        debug: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        log: jest.fn(),
      }),
    };
    const service = new AlertEvaluateService(
      feedItemModel as never,
      sourceModel as never,
      vectorStore as never,
      { createOrGet: jest.fn() } as never,
      decisions as never,
      authorDevelopment as never,
      developments as never,
      { notifyFromAlert: jest.fn() } as never,
      { fanoutWake: jest.fn() } as never,
      candidateRecall as never,
      { enqueueForDevelopment: jest.fn() } as never,
      { getLocaleOrDefault: jest.fn().mockResolvedValue('en') } as never,
      logger as never,
    );
    return { service, authorDevelopment, decisions };
  }

  it('finishes other monitors when one LLM call is retryable, then throws', async () => {
    const seen: string[] = [];
    const { service, authorDevelopment, decisions } = buildService(async (monitorId) => {
      seen.push(monitorId);
      if (monitorId === monitorB) {
        throw new RetryableLlmGateError('rate limited');
      }
      return dropAuthorResult();
    });

    await expect(
      service.evaluateItem({
        feedItemId,
        sourceId,
        clusterId: feedItemId,
      }),
    ).rejects.toMatchObject({
      name: 'RetryableIntelError',
      kind: 'monitor_eval',
      extra: {
        failedMonitorIds: [monitorB],
        completedMonitorCount: 2,
        evaluatedMonitorCount: 3,
        matched: 2,
        dropped: 2,
        alertsCreated: 0,
      },
    });

    expect(seen).toEqual([monitorA, monitorB, monitorC]);
    expect(authorDevelopment.author).toHaveBeenCalledTimes(3);
    const recordedMonitors = decisions.record.mock.calls.map(
      (call: Array<{ monitorId: string }>) => call[0].monitorId,
    );
    expect(recordedMonitors).toEqual([monitorA, monitorC]);
  });

  it('isolates unexpected monitor errors so later monitors still run', async () => {
    const seen: string[] = [];
    const { service, decisions } = buildService(async (monitorId) => {
      seen.push(monitorId);
      if (monitorId === monitorB) {
        throw new TypeError('boom');
      }
      return dropAuthorResult();
    });

    const err = await service
      .evaluateItem({
        feedItemId,
        sourceId,
        clusterId: feedItemId,
      })
      .catch((e: unknown) => e);

    expect(err).toBeInstanceOf(RetryableIntelError);
    expect((err as RetryableIntelError).extra.failedMonitorIds).toEqual([monitorB]);
    expect(seen).toEqual([monitorA, monitorB, monitorC]);
    const recordedMonitors = decisions.record.mock.calls.map(
      (call: Array<{ monitorId: string }>) => call[0].monitorId,
    );
    expect(recordedMonitors).toEqual([monitorA, monitorC]);
  });
});

describe('AlertEvaluateService two-step editor', () => {
  function listedCard(
    id: string,
    opts: { title?: string; summary?: string; timelineAt?: string; mergeScopeKey?: string } = {},
  ) {
    return {
      id,
      title: opts.title ?? `title-${id}`,
      summary: opts.summary ?? `summary-${id}`,
      // Same window as RECENT_ITEM_AT to avoid falsely killing near-duplicate test cases under a 72h window on the same claim
      timelineAt: opts.timelineAt ?? RECENT_ITEM_AT.toISOString(),
      mergeScopeKey: opts.mergeScopeKey ?? `scope-${id}`,
    };
  }

  function queryExec(rows: unknown[]) {
    return {
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue(rows),
        }),
      }),
    };
  }

  function buildService(opts: {
    sameCluster?: (ReturnType<typeof listedCard> & {
      evidenceItemIds?: string[];
      primaryEvidenceItemId?: string | null;
    }) | null;
    listed?: ReturnType<typeof listedCard>[];
    chooseAttach?: unknown;
    author?: unknown;
    judgeDelta?: unknown;
    itemTitle?: string;
    itemSummary?: string;
    evidenceItems?: Array<{
      _id: string;
      sourceId: string;
      title: string;
      summary: string;
      publishedAt: Date;
    }>;
    sources?: Array<{ _id: string; displayName: string }>;
  }) {
    const item = {
      _id: feedItemId,
      sourceId,
      title: opts.itemTitle ?? 'Tesla launches Roadster',
      summary: opts.itemSummary ?? 'Event coverage',
      publishedAt: RECENT_ITEM_AT,
      createdAt: RECENT_ITEM_AT,
      social: null,
    };
    const authorDevelopment = {
      author: jest.fn().mockResolvedValue(opts.author ?? dropAuthorResult()),
      chooseAttach: jest.fn().mockResolvedValue(
        opts.chooseAttach ?? {
          ok: true,
          attachDevelopmentId: null,
          reason: 'new',
          callLogId: 'att-1',
          latencyMs: 1,
        },
      ),
      judgeDelta: jest.fn().mockResolvedValue(opts.judgeDelta ?? upsertTextDeltaResult()),
    };
    const developments = {
      findMergeCandidate: jest.fn().mockResolvedValue(opts.sameCluster ?? null),
      listForEditorCatalog: jest.fn().mockResolvedValue(opts.listed ?? []),
      getOne: jest.fn().mockResolvedValue(null),
      upsertAuthoredByScope: jest.fn().mockResolvedValue({
        development: {
          id: '507f1f77bcf86cd799439199',
          title: 'kept title',
          summary: 'kept summary',
        },
        created: false,
        textChanged: false,
      }),
      attachAlertId: jest.fn(),
      hasEvidenceItem: jest.fn().mockResolvedValue(false),
    };
    const decisions = {
      exists: jest.fn().mockResolvedValue(false),
      record: jest.fn().mockResolvedValue('decision-1'),
      attachAlertId: jest.fn(),
    };
    const service = new AlertEvaluateService(
      {
        findById: jest.fn().mockReturnValue({
          populate: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue(item),
          }),
        }),
        find: jest.fn().mockReturnValue(queryExec(opts.evidenceItems ?? [])),
      } as never,
      {
        exists: jest.fn().mockResolvedValue(null),
        find: jest.fn().mockReturnValue(queryExec(opts.sources ?? [])),
      } as never,
      {
        getFeedItemVector: jest.fn().mockResolvedValue([1, 0]),
        getMonitorVectors: jest.fn().mockResolvedValue(
          new Map([[monitorA, [1, 0]]]),
        ),
      } as never,
      {
        createOrGet: jest.fn().mockResolvedValue({
          alert: { _id: 'alert-1', updateOne: jest.fn() },
          created: false,
        }),
      } as never,
      decisions as never,
      authorDevelopment as never,
      developments as never,
      { notifyFromAlert: jest.fn() } as never,
      { fanoutWake: jest.fn() } as never,
      {
        recall: jest.fn().mockResolvedValue([
          { monitor: monitorDoc(monitorA), origins: ['bound_source'] },
        ]),
      } as never,
      { enqueueForDevelopment: jest.fn() } as never,
      { getLocaleOrDefault: jest.fn().mockResolvedValue('en') } as never,
      {
        createLogger: () => ({
          debug: jest.fn(),
          warn: jest.fn(),
          error: jest.fn(),
          log: jest.fn(),
        }),
      } as never,
    );
    return { service, authorDevelopment, developments, decisions };
  }

  it('skips identity LLM when the same cluster already has a card', async () => {
    const same = listedCard('507f1f77bcf86cd799439199', {
      mergeScopeKey: feedItemId,
      summary: 'cluster card full text',
    });
    const { service, authorDevelopment } = buildService({ sameCluster: same });
    await service.evaluateItem({ feedItemId, sourceId, clusterId: feedItemId });
    expect(authorDevelopment.chooseAttach).not.toHaveBeenCalled();
    expect(authorDevelopment.judgeDelta).toHaveBeenCalledTimes(1);
    expect(authorDevelopment.author).toHaveBeenCalledWith(
      expect.objectContaining({
        decidedAttachDevelopmentId: same.id,
        existingAttached: { title: same.title, summary: same.summary },
        deltaDecidedUpsertText: true,
        locale: 'en',
      }),
    );
  });

  it('skips identity LLM when the catalog is empty', async () => {
    const { service, authorDevelopment } = buildService({ listed: [] });
    await service.evaluateItem({ feedItemId, sourceId, clusterId: feedItemId });
    expect(authorDevelopment.chooseAttach).not.toHaveBeenCalled();
    expect(authorDevelopment.judgeDelta).not.toHaveBeenCalled();
    expect(authorDevelopment.author).toHaveBeenCalledWith(
      expect.objectContaining({
        decidedAttachDevelopmentId: null,
        deltaDecidedUpsertText: false,
      }),
    );
  });

  it('force-attaches via title near-dup without calling identity LLM', async () => {
    // monitor entities exclude "Tesla"; keep ≥3 shared content tokens after that.
    const sameClaim = listedCard('507f1f77bcf86cd799439188', {
      title: 'Board unanimously restores Roadster launch and director roles',
      summary: 'Official board vote restores the Roadster launch program.',
      mergeScopeKey: 'scope-roadster',
    });
    const { service, authorDevelopment } = buildService({
      listed: [sameClaim],
      itemTitle: 'Board unanimously restores Roadster launch and director roles today',
    });
    await service.evaluateItem({
      feedItemId,
      sourceId,
      clusterId: '507f1f77bcf86cd799439177',
    });
    expect(authorDevelopment.chooseAttach).not.toHaveBeenCalled();
    expect(authorDevelopment.judgeDelta).toHaveBeenCalledTimes(1);
    expect(authorDevelopment.author).toHaveBeenCalledWith(
      expect.objectContaining({
        decidedAttachDevelopmentId: sameClaim.id,
        existingAttached: { title: sameClaim.title, summary: sameClaim.summary },
      }),
    );
  });

  it('does not force near-dup attach when catalog card is outside 72h window', async () => {
    const stale = listedCard('507f1f77bcf86cd799439188', {
      title: 'Board unanimously restores Roadster launch and director roles',
      summary: 'Official board vote restores the Roadster launch program.',
      mergeScopeKey: 'scope-roadster',
      timelineAt: new Date(Date.now() - 30 * 24 * 3600_000).toISOString(),
    });
    const { service, authorDevelopment } = buildService({
      listed: [stale],
      itemTitle: 'Board unanimously restores Roadster launch and director roles today',
    });
    await service.evaluateItem({
      feedItemId,
      sourceId,
      clusterId: '507f1f77bcf86cd799439177',
    });
    expect(authorDevelopment.chooseAttach).toHaveBeenCalledTimes(1);
    expect(authorDevelopment.author).toHaveBeenCalledWith(
      expect.objectContaining({
        decidedAttachDevelopmentId: null,
      }),
    );
  });

  it('sends the unfiltered catalog to identity LLM', async () => {
    const listed = [
      listedCard('507f1f77bcf86cd799439101'),
      listedCard('507f1f77bcf86cd799439102'),
      listedCard('507f1f77bcf86cd799439103'),
    ];
    const { service, authorDevelopment } = buildService({ listed });
    await service.evaluateItem({ feedItemId, sourceId, clusterId: feedItemId });
    expect(authorDevelopment.chooseAttach).toHaveBeenCalledTimes(1);
    const payload = authorDevelopment.chooseAttach.mock.calls[0][0];
    expect(payload.catalog.map((c: { id: string }) => c.id)).toEqual(
      listed.map((c) => c.id),
    );
    expect(payload.judge).toEqual(expect.objectContaining({ quoteMaxLength: 4000 }));
    expect(payload.promptDefault).toEqual(expect.any(String));
  });

  it('falls back to create and still runs author when attach is invalid', async () => {
    const listed = [listedCard('507f1f77bcf86cd799439101')];
    const { service, authorDevelopment } = buildService({
      listed,
      chooseAttach: {
        ok: false,
        reason: 'invalid_id',
        callLogId: 'att-bad',
        latencyMs: 2,
      },
    });
    await service.evaluateItem({ feedItemId, sourceId, clusterId: feedItemId });
    expect(authorDevelopment.judgeDelta).not.toHaveBeenCalled();
    expect(authorDevelopment.author).toHaveBeenCalledWith(
      expect.objectContaining({
        decidedAttachDevelopmentId: null,
        existingAttached: null,
        deltaDecidedUpsertText: false,
      }),
    );
  });

  it('hydrates full text for a catalog card outside the focus set', async () => {
    const listed = Array.from({ length: 21 }, (_, i) =>
      listedCard(`507f1f77bcf86cd7994391${String(i).padStart(2, '0')}`, {
        timelineAt: `2026-08-${String(21 - i).padStart(2, '0')}T00:00:00.000Z`,
        summary: `full-${i}`,
      }),
    );
    const oldest = listed[20];
    const { service, authorDevelopment } = buildService({
      listed,
      chooseAttach: {
        ok: true,
        attachDevelopmentId: oldest.id,
        reason: 'same fact',
        callLogId: 'att-old',
        latencyMs: 3,
      },
    });
    await service.evaluateItem({ feedItemId, sourceId, clusterId: feedItemId });
    const authorInput = authorDevelopment.author.mock.calls[0][0];
    expect(authorInput.decidedAttachDevelopmentId).toBe(oldest.id);
    expect(authorInput.existingAttached).toEqual({
      title: oldest.title,
      summary: oldest.summary,
    });
    expect(authorInput.focus.some((c: { id: string }) => c.id === oldest.id)).toBe(false);
    expect(authorInput.catalog.some((c: { id: string }) => c.id === oldest.id)).toBe(true);
  });

  it('loads bounded cardEvidence for the attached development', async () => {
    const primaryId = '507f1f77bcf86cd799439201';
    const olderId = '507f1f77bcf86cd799439202';
    const sourceA = '507f1f77bcf86cd7994392aa';
    const sourceB = '507f1f77bcf86cd7994392bb';
    const same = {
      ...listedCard('507f1f77bcf86cd799439199', {
        mergeScopeKey: feedItemId,
        summary: 'cluster card full text',
      }),
      evidenceItemIds: [primaryId, olderId, feedItemId],
      primaryEvidenceItemId: primaryId,
    };
    const { service, authorDevelopment } = buildService({
      sameCluster: same,
      evidenceItems: [
        {
          _id: primaryId,
          sourceId: sourceA,
          title: 'First Bessent line',
          summary: 'economic tactics',
          publishedAt: new Date('2026-08-14T07:35:13.000Z'),
        },
        {
          _id: olderId,
          sourceId: sourceB,
          title: 'Follow-up',
          summary: 'allies asked',
          publishedAt: new Date('2026-08-15T00:00:00.000Z'),
        },
      ],
      sources: [
        { _id: sourceA, displayName: 'CNBC' },
        { _id: sourceB, displayName: 'Hindu' },
      ],
    });
    await service.evaluateItem({ feedItemId, sourceId, clusterId: feedItemId });
    expect(authorDevelopment.judgeDelta).toHaveBeenCalledWith(
      expect.objectContaining({
        existing: { title: same.title, summary: same.summary },
        cardEvidence: [
          expect.objectContaining({
            sourceDisplayName: 'CNBC',
            title: 'First Bessent line',
          }),
          expect.objectContaining({
            sourceDisplayName: 'Hindu',
            title: 'Follow-up',
          }),
        ],
      }),
    );
    expect(authorDevelopment.author).toHaveBeenCalledWith(
      expect.objectContaining({
        decidedAttachDevelopmentId: same.id,
        deltaDecidedUpsertText: true,
        cardEvidence: [
          expect.objectContaining({
            sourceDisplayName: 'CNBC',
            title: 'First Bessent line',
            quote: 'economic tactics',
            publishedAt: '2026-08-14T07:35:13.000Z',
          }),
          expect.objectContaining({
            sourceDisplayName: 'Hindu',
            title: 'Follow-up',
            quote: 'allies asked',
            publishedAt: '2026-08-15T00:00:00.000Z',
          }),
        ],
      }),
    );
  });

  it('skips author when delta is evidence_only and only adds evidence', async () => {
    const same = listedCard('507f1f77bcf86cd799439199', {
      mergeScopeKey: feedItemId,
      title: 'Bessent sanctions line',
      summary: 'cluster card full text',
    });
    const { service, authorDevelopment, developments } = buildService({
      sameCluster: same,
      judgeDelta: {
        mergeMode: 'evidence_only',
        reason: 'reprint',
        promptHash: 'd-ev',
        callLogId: 'delta-ev',
        latencyMs: 2,
        failed: false,
        hasNewVerifiableFact: false,
      },
    });
    await service.evaluateItem({ feedItemId, sourceId, clusterId: feedItemId });
    expect(authorDevelopment.author).not.toHaveBeenCalled();
    expect(authorDevelopment.judgeDelta).toHaveBeenCalledWith(
      expect.objectContaining({
        judge: expect.objectContaining({ quoteMaxLength: 4000 }),
      }),
    );
    expect(developments.upsertAuthoredByScope).toHaveBeenCalledWith(
      expect.objectContaining({
        title: same.title,
        summary: same.summary,
        mergeMode: 'evidence_only',
        primaryEvidenceItemId: feedItemId,
      }),
    );
  });

  it('ends at delta_drop when reprint has no new verifiable fact', async () => {
    const same = listedCard('507f1f77bcf86cd799439199', {
      mergeScopeKey: feedItemId,
      summary: 'cluster card full text',
    });
    const { service, authorDevelopment, developments, decisions } = buildService({
      sameCluster: same,
      judgeDelta: {
        mergeMode: 'drop',
        reason: 'reprint of the same launch',
        promptHash: 'd-drop',
        callLogId: 'delta-drop',
        latencyMs: 2,
        failed: false,
        hasNewVerifiableFact: false,
      },
    });
    const out = await service.evaluateItem({ feedItemId, sourceId, clusterId: feedItemId });
    expect(out).toEqual(
      expect.objectContaining({ dropped: 1, alertsCreated: 0 }),
    );
    expect(authorDevelopment.author).not.toHaveBeenCalled();
    expect(developments.upsertAuthoredByScope).not.toHaveBeenCalled();
    expect(decisions.record).toHaveBeenCalledWith(
      expect.objectContaining({
        finalAction: 'drop',
        stages: expect.arrayContaining([
          expect.objectContaining({ reasonCode: 'delta_drop' }),
        ]),
      }),
    );
  });

  it('ends at delta_drop when drop omits hasNewVerifiableFact', async () => {
    const same = listedCard('507f1f77bcf86cd799439199', {
      mergeScopeKey: feedItemId,
      summary: 'cluster card full text',
    });
    const { service, authorDevelopment, developments } = buildService({
      sameCluster: same,
      judgeDelta: {
        mergeMode: 'drop',
        reason: 'off card',
        promptHash: 'd-drop',
        callLogId: 'delta-drop',
        latencyMs: 2,
        failed: false,
        hasNewVerifiableFact: null,
      },
    });
    await service.evaluateItem({ feedItemId, sourceId, clusterId: feedItemId });
    expect(authorDevelopment.author).not.toHaveBeenCalled();
    expect(developments.upsertAuthoredByScope).not.toHaveBeenCalled();
  });

  it('detaches and runs author when delta drops off-card with a new fact', async () => {
    const same = listedCard('507f1f77bcf86cd799439199', {
      mergeScopeKey: feedItemId,
      title: 'Board announced resignation',
      summary: 'cluster card full text',
    });
    const { service, authorDevelopment, developments } = buildService({
      sameCluster: same,
      judgeDelta: {
        mergeMode: 'drop',
        reason: 'different official version',
        promptHash: 'd-drop',
        callLogId: 'delta-drop',
        latencyMs: 2,
        failed: false,
        hasNewVerifiableFact: true,
      },
    });
    await service.evaluateItem({ feedItemId, sourceId, clusterId: feedItemId });
    expect(authorDevelopment.author).toHaveBeenCalledWith(
      expect.objectContaining({
        decidedAttachDevelopmentId: null,
        existingAttached: null,
        deltaDecidedUpsertText: false,
        deltaDetachHandoff: {
          reason: 'different official version',
          detachedFrom: {
            title: 'Board announced resignation',
            summary: 'cluster card full text',
          },
        },
      }),
    );
    expect(developments.upsertAuthoredByScope).not.toHaveBeenCalled();
  });

  it('creates a new card when delta drops off-card but author wakes', async () => {
    const attached = listedCard('507f1f77bcf86cd799439199', {
      mergeScopeKey: feedItemId,
      title: 'IFT-13 recovery',
      summary: 'IFT-13 recovery progress',
    });
    const { service, authorDevelopment, developments } = buildService({
      sameCluster: attached,
      judgeDelta: {
        mergeMode: 'drop',
        reason: 'different flight test',
        promptHash: 'd-drop',
        callLogId: 'delta-drop',
        latencyMs: 2,
        failed: false,
        hasNewVerifiableFact: true,
      },
      author: wakeAuthorResult(),
    });
    developments.upsertAuthoredByScope.mockResolvedValue({
      development: {
        id: '507f1f77bcf86cd799439288',
        title: 'New development title',
        summary: 'New development summary with facts',
      },
      created: true,
      textChanged: true,
    });
    await service.evaluateItem({ feedItemId, sourceId, clusterId: feedItemId });
    expect(authorDevelopment.author).toHaveBeenCalledWith(
      expect.objectContaining({
        decidedAttachDevelopmentId: null,
        existingAttached: null,
        deltaDetachHandoff: {
          reason: 'different flight test',
          detachedFrom: {
            title: 'IFT-13 recovery',
            summary: 'IFT-13 recovery progress',
          },
        },
      }),
    );
    expect(developments.upsertAuthoredByScope).toHaveBeenCalled();
  });

  it('still drops when delta fails closed', async () => {
    const same = listedCard('507f1f77bcf86cd799439199', {
      mergeScopeKey: feedItemId,
      summary: 'cluster card full text',
    });
    const { service, authorDevelopment, developments } = buildService({
      sameCluster: same,
      judgeDelta: {
        mergeMode: 'drop',
        reason: 'llm_error',
        promptHash: 'd-fail',
        callLogId: '',
        latencyMs: null,
        failed: true,
        hasNewVerifiableFact: null,
      },
    });
    await service.evaluateItem({ feedItemId, sourceId, clusterId: feedItemId });
    expect(authorDevelopment.author).not.toHaveBeenCalled();
    expect(developments.upsertAuthoredByScope).not.toHaveBeenCalled();
  });

  it('runs author upsert when delta reports qualitative same-phase fact', async () => {
    const same = listedCard('507f1f77bcf86cd799439199', {
      mergeScopeKey: feedItemId,
      title: 'Sol pricing card',
      summary: 'Copilot 50% discount only',
    });
    const { service, authorDevelopment } = buildService({
      sameCluster: same,
      judgeDelta: {
        mergeMode: 'upsert_text',
        reason: 'adds named eligibility window for same discount claim',
        promptHash: 'd-up',
        callLogId: 'delta-up',
        latencyMs: 2,
        failed: false,
        hasNewVerifiableFact: true,
      },
      author: wakeAuthorResult(),
    });
    await service.evaluateItem({ feedItemId, sourceId, clusterId: feedItemId });
    expect(authorDevelopment.author).toHaveBeenCalledWith(
      expect.objectContaining({
        decidedAttachDevelopmentId: same.id,
        deltaDecidedUpsertText: true,
      }),
    );
  });

  it('does not run delta on create', async () => {
    const { service, authorDevelopment } = buildService({ listed: [] });
    await service.evaluateItem({ feedItemId, sourceId, clusterId: feedItemId });
    expect(authorDevelopment.judgeDelta).not.toHaveBeenCalled();
    expect(authorDevelopment.author).toHaveBeenCalledTimes(1);
  });
});

describe('AlertEvaluateService preloaded feedItem/itemVec', () => {
  it('skips Mongo findById and Qdrant retrieve when both are preloaded', async () => {
    const item = {
      _id: feedItemId,
      sourceId,
      title: 'Preloaded',
      summary: 'Reuse caller loads',
      publishedAt: new Date(Date.now() - 200 * 24 * 3600_000),
      createdAt: new Date(),
      social: null,
    };
    const feedItemModel = {
      findById: jest.fn(),
    };
    const vectorStore = {
      getFeedItemVector: jest.fn(),
      getMonitorVectors: jest.fn(),
      getFeedItemVectors: jest.fn(),
    };
    const logger = {
      createLogger: () => ({
        debug: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        log: jest.fn(),
      }),
    };
    const service = new AlertEvaluateService(
      feedItemModel as never,
      { exists: jest.fn() } as never,
      vectorStore as never,
      { createOrGet: jest.fn() } as never,
      { exists: jest.fn(), record: jest.fn(), attachAlertId: jest.fn() } as never,
      { author: jest.fn(), chooseAttach: jest.fn(), judgeDelta: jest.fn() } as never,
      {
        findMergeCandidate: jest.fn(),
        listForEditorCatalog: jest.fn(),
        getOne: jest.fn(),
        upsertAuthoredByScope: jest.fn(),
        attachAlertId: jest.fn(),
        hasEvidenceItem: jest.fn().mockResolvedValue(false),
      } as never,
      { notifyFromAlert: jest.fn() } as never,
      { fanoutWake: jest.fn() } as never,
      { recall: jest.fn() } as never,
      { enqueueForDevelopment: jest.fn() } as never,
      { getLocaleOrDefault: jest.fn().mockResolvedValue('en') } as never,
      logger as never,
    );

    await expect(
      service.evaluateItem({
        feedItemId,
        sourceId,
        clusterId: feedItemId,
        feedItem: item as never,
        itemVec: [1, 0],
      }),
    ).resolves.toEqual({
      matched: 0,
      alertsCreated: 0,
      dropped: 0,
      evaluatedMonitorCount: 0,
    });
    expect(feedItemModel.findById).not.toHaveBeenCalled();
    expect(vectorStore.getFeedItemVector).not.toHaveBeenCalled();
  });
});

describe('AlertEvaluateService stale publishedAt', () => {
  it('skips evaluation when publishedAt is older than the 90-day history window', async () => {
    const item = {
      _id: feedItemId,
      sourceId,
      title: 'Old kaoyan notice',
      summary: 'Historical enrollment news',
      publishedAt: new Date(Date.now() - 200 * 24 * 3600_000),
      createdAt: new Date(),
      social: null,
    };
    const feedItemModel = {
      findById: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue(item),
        }),
      }),
    };
    const candidateRecall = { recall: jest.fn() };
    const vectorStore = {
      getFeedItemVector: jest.fn(),
      getMonitorVectors: jest.fn(),
      getFeedItemVectors: jest.fn(),
    };
    const logger = {
      createLogger: () => ({
        debug: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        log: jest.fn(),
      }),
    };
    const service = new AlertEvaluateService(
      feedItemModel as never,
      { exists: jest.fn() } as never,
      vectorStore as never,
      { createOrGet: jest.fn() } as never,
      { exists: jest.fn(), record: jest.fn(), attachAlertId: jest.fn() } as never,
      { author: jest.fn(), chooseAttach: jest.fn(), judgeDelta: jest.fn() } as never,
      {
        findMergeCandidate: jest.fn(),
        listForEditorCatalog: jest.fn(),
        getOne: jest.fn(),
        upsertAuthoredByScope: jest.fn(),
        attachAlertId: jest.fn(),
        hasEvidenceItem: jest.fn().mockResolvedValue(false),
      } as never,
      { notifyFromAlert: jest.fn() } as never,
      { fanoutWake: jest.fn() } as never,
      candidateRecall as never,
      { enqueueForDevelopment: jest.fn() } as never,
      { getLocaleOrDefault: jest.fn().mockResolvedValue('en') } as never,
      logger as never,
    );

    await expect(
      service.evaluateItem({
        feedItemId,
        sourceId,
        clusterId: feedItemId,
      }),
    ).resolves.toEqual({
      matched: 0,
      alertsCreated: 0,
      dropped: 0,
      evaluatedMonitorCount: 0,
    });
    expect(candidateRecall.recall).not.toHaveBeenCalled();
    expect(vectorStore.getFeedItemVector).not.toHaveBeenCalled();
  });
});
