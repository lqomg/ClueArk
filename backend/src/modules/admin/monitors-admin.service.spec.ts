import { Types } from 'mongoose';
import { MonitorsAdminService } from './monitors-admin.service';

function execResult<T>(result: T) {
  return { exec: jest.fn().mockResolvedValue(result) };
}

function findChain<T>(result: T) {
  const chain = {
    select: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(result),
  };
  return chain;
}

function findOneLeanChain<T>(result: T) {
  return {
    lean: jest.fn().mockReturnValue(execResult(result)),
  };
}

function aggregateChain<T>(result: T) {
  return { exec: jest.fn().mockResolvedValue(result) };
}

describe('MonitorsAdminService ops overview', () => {
  it('returns a single monitor operational overview for admin detail pages', async () => {
    jest.useFakeTimers({ now: new Date('2026-07-09T10:00:00.000Z') });
    const monitorId = new Types.ObjectId();
    const userId = new Types.ObjectId();
    const sourceId = new Types.ObjectId();
    const alertId = new Types.ObjectId();
    const notificationId = new Types.ObjectId();
    const jobId = new Types.ObjectId();
    const llmCallLogId = new Types.ObjectId();
    const now = new Date('2026-07-09T10:00:00.000Z');
    const monitor = {
      _id: monitorId,
      userId,
      title: 'AI model launches',
      sourceIds: [sourceId],
      minCosine: 0.46,
      createStatus: 'ready',
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    const alert = {
      _id: alertId,
      monitorId,
      feedItemId: new Types.ObjectId(),
      quote: 'xAI releases Grok 4.5',
      reasonCode: 'event_signal',
      notificationMode: 'realtime',
      sourceDisplayName: 'xAI',
      suppressReason: '',
      publishedAt: now,
      createdAt: now,
    };
    const notification = {
      _id: notificationId,
      userId,
      monitorId,
      alertId,
      title: 'AI model launches',
      body: alert.quote,
      readAt: null,
      createdAt: now,
    };
    const source = {
      _id: sourceId,
      kind: 'rss',
      displayName: 'VentureBeat AI',
      enabled: true,
      lastPolledAt: now,
      nextPollAt: new Date('2026-07-09T10:30:00.000Z'),
      social: null,
      web: null,
    };
    const job = {
      _id: jobId,
      type: 'item_ready',
      status: 'failed',
      queue: 'intel',
      trigger: 'pipeline',
      sourceId,
      monitorId,
      feedItemId: null,
      attempts: 3,
      maxAttempts: 3,
      errorMessage: 'match failed',
      createdAt: now,
      scheduledAt: now,
      startedAt: now,
      completedAt: now,
      durationMs: 1200,
    };
    const llmCallLog = {
      _id: llmCallLogId,
      task: 'heng',
      status: 'json_invalid',
      invocationContext: 'job',
      jobId,
      feedItemId: null,
      monitorId,
      userId,
      providerSlug: 'deepseek',
      model: 'deepseek-chat',
      latencyMs: 2300,
      errorMessage: 'invalid json',
      createdAt: now,
    };

    const ServiceCtor = MonitorsAdminService as unknown as new (...args: unknown[]) => MonitorsAdminService;
    const service = new ServiceCtor(
      {
        findOne: jest.fn().mockReturnValue(findOneLeanChain(monitor)),
      } as never,
      {
        findManyByIds: jest.fn().mockResolvedValue([
          { id: String(userId), email: 'owner@example.com', username: 'owner' },
        ]),
      } as never,
      {} as never,
      {
        getCached: jest.fn().mockReturnValue({
          monitor: { defaultMinCosine: 0.45, defaultRecentHours: 720 },
          app: { defaultTimezone: 'Asia/Shanghai' },
        }),
      } as never,
      {
        listAlertsInWindow: jest.fn().mockResolvedValue([{ publishedAt: now }]),
        countDevelopmentsInWindow: jest.fn().mockResolvedValue(0),
        latestDevelopmentActivityMs: jest.fn().mockResolvedValue(0),
        computeMetricsFromAlerts: jest.fn().mockReturnValue({
          heatIndex: 7.5,
          newLast24h: 2,
          totalInWindow: 12,
          lastActivityAt: now.toISOString(),
          trend: [{ date: '2026-07-09', count: 2 }],
        }),
      } as never,
      {
        find: jest.fn().mockReturnValue(findChain([alert])),
        countDocuments: jest.fn().mockReturnValue(execResult(1)),
      } as never,
      {
        find: jest.fn().mockReturnValue(findChain([notification])),
        countDocuments: jest.fn().mockReturnValue(execResult(1)),
      } as never,
      {
        countDocuments: jest
          .fn()
          .mockReturnValueOnce(execResult(3))
          .mockReturnValueOnce(execResult(1))
          .mockReturnValueOnce(execResult(2))
          .mockReturnValueOnce(execResult(0))
          .mockReturnValueOnce(execResult(0))
          .mockReturnValueOnce(execResult(7))
          .mockReturnValueOnce(execResult(2))
          .mockReturnValueOnce(execResult(5))
          .mockReturnValueOnce(execResult(1))
          .mockReturnValueOnce(execResult(0)),
      } as never,
      {
        find: jest.fn().mockReturnValue(findChain([source])),
      } as never,
      {
        find: jest.fn().mockReturnValue(findChain([job])),
        aggregate: jest.fn().mockReturnValue(
          aggregateChain([
            { _id: 'failed', count: 1 },
            { _id: 'completed', count: 2 },
          ]),
        ),
      } as never,
      {
        find: jest.fn().mockReturnValue(findChain([llmCallLog])),
        aggregate: jest.fn().mockReturnValue(
          aggregateChain([
            { _id: 'json_invalid', count: 1 },
            { _id: 'succeeded', count: 1 },
          ]),
        ),
      } as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await expect(service.getOpsOverview(String(monitorId))).resolves.toMatchObject({
        monitorId: String(monitorId),
        owner: { id: String(userId), email: 'owner@example.com', username: 'owner' },
        intelligence: expect.objectContaining({
          status: 'ready',
          metrics: expect.objectContaining({ newLast24h: 2, totalInWindow: 12 }),
          chartKeywords: [],
        }),
        alerts: expect.objectContaining({
          total: 1,
          items: [
            expect.objectContaining({
              id: String(alertId),
              body: 'xAI releases Grok 4.5',
              reasonCode: 'event_signal',
            }),
          ],
        }),
        notifications: expect.objectContaining({
          total: 1,
          items: [expect.objectContaining({ id: String(notificationId), alertId: String(alertId) })],
        }),
        diagnostics: expect.objectContaining({
          health: expect.objectContaining({
            level: 'warning',
            reasons: expect.arrayContaining([
              '最近 24 小时有任务失败',
              '最近 24 小时有 LLM 调用失败',
            ]),
          }),
          pipeline: expect.objectContaining({
            feedItems24h: expect.objectContaining({
              total: 3,
              embedded: 1,
              matched: 2,
              failed: 0,
              pending: 0,
            }),
            feedItems168h: expect.objectContaining({
              total: 7,
              embedded: 2,
              matched: 5,
              failed: 1,
              pending: 0,
            }),
            alerts24h: 1,
            notifications24h: 1,
          }),
          sources: expect.objectContaining({
            total: 1,
            enabled: 1,
            disabled: 0,
            stale: 0,
            errored: 0,
            items: [
              expect.objectContaining({
                id: String(sourceId),
                displayName: 'VentureBeat AI',
                enabled: true,
                stale: false,
                hasRecentError: false,
              }),
            ],
          }),
          jobs: expect.objectContaining({
            failed24h: 1,
            statusCounts: expect.objectContaining({ failed: 1, completed: 2 }),
            items: [expect.objectContaining({ id: String(jobId), status: 'failed' })],
          }),
          llm: expect.objectContaining({
            total24h: 2,
            failed24h: 1,
            statusCounts: expect.objectContaining({ json_invalid: 1, succeeded: 1 }),
            latestFailure: expect.objectContaining({ id: String(llmCallLogId), errorMessage: 'invalid json' }),
          }),
        }),
    });
    jest.useRealTimers();
  });
});

describe('MonitorsAdminService monitor actions', () => {
  function makeService(scheduler: Record<string, unknown>, monitorLean: Record<string, unknown>) {
    const ServiceCtor = MonitorsAdminService as unknown as new (...args: unknown[]) => MonitorsAdminService;
    return new ServiceCtor(
      {
        findOne: jest.fn().mockReturnValue(findOneLeanChain(monitorLean)),
      } as never,
      {} as never,
      {} as never,
      { getCached: jest.fn().mockReturnValue({ monitor: { defaultMinCosine: 0.45 } }) } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      scheduler as never,
      {} as never,
    );
  }

  it('rebuilds the monitor vector with backfill', async () => {
    const monitorId = new Types.ObjectId();
    const userId = new Types.ObjectId();
    const scheduler = {
      enqueueReindexMonitor: jest.fn().mockResolvedValue({ jobId: 'reindex-1', skipped: false }),
    };
    const service = makeService(scheduler, { _id: monitorId, userId });

    await expect(service.rebuildVector(String(monitorId))).resolves.toEqual({
      jobId: 'reindex-1',
      skipped: false,
    });
    expect(scheduler.enqueueReindexMonitor).toHaveBeenCalledWith(String(monitorId), true, {
      trigger: 'manual',
    });
  });
});
