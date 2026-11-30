import { IntelAgentService } from './intel-agent.service';
import { RetryableIntelError } from './alert/retryable-intel.error';

describe('IntelAgentService item.ready lifecycle', () => {
  const feedItemId = '507f1f77bcf86cd799439011';
  const sourceId = '507f1f77bcf86cd799439012';

  function buildService(opts?: {
    evaluatedMonitorCount?: number;
    vector?: number[] | null;
    evaluateItem?: jest.Mock;
  }) {
    const updateOne = jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({}) });
    const feedItem = { _id: feedItemId, sourceId };
    const feedItemModel = {
      findById: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue(feedItem),
        }),
      }),
      updateOne,
    };
    const alertEvaluate = {
      evaluateItem:
        opts?.evaluateItem ??
        jest.fn().mockResolvedValue({
          matched: 0,
          alertsCreated: 0,
          dropped: 0,
          evaluatedMonitorCount: opts?.evaluatedMonitorCount ?? 0,
        }),
    };
    const monitorModel = {
      find: jest.fn().mockReturnValue({
        select: () => ({
          lean: () => ({ exec: jest.fn().mockResolvedValue([]) }),
        }),
      }),
    };
    const vectorStore = {
      isEnabled: () => true,
      getFeedItemVector: jest.fn().mockResolvedValue(
        opts && 'vector' in opts ? opts.vector : [1, 0],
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
    const service = new IntelAgentService(
      feedItemModel as never,
      monitorModel as never,
      vectorStore as never,
      {} as never,
      alertEvaluate as never,
      logger as never,
    );
    return { service, updateOne, alertEvaluate, feedItem, vectorStore };
  }

  const payload = {
    feedItemId,
    sourceId,
    clusterId: feedItemId,
    publishedAt: '2026-08-03T00:00:00.000Z',
  };

  it('keeps an item embedded when no ready monitor was evaluated', async () => {
    const { service, updateOne, alertEvaluate, feedItem, vectorStore } = buildService({
      evaluatedMonitorCount: 0,
    });

    await service.processItemReady(payload);

    expect(alertEvaluate.evaluateItem).toHaveBeenCalledWith(
      expect.objectContaining({
        feedItemId,
        sourceId,
        feedItem,
        itemVec: [1, 0],
      }),
    );
    expect(vectorStore.getFeedItemVector).toHaveBeenCalledTimes(1);
    expect(updateOne).toHaveBeenCalledWith(
      expect.objectContaining({ _id: feedItemId }),
      { $set: { pipelineStatus: 'embedded' } },
    );
  });

  it('marks an item matched after at least one monitor evaluation', async () => {
    const { service, updateOne } = buildService({ evaluatedMonitorCount: 1 });

    await service.processItemReady(payload);

    expect(updateOne).toHaveBeenCalledWith(
      expect.objectContaining({ _id: feedItemId }),
      { $set: { pipelineStatus: 'matched' } },
    );
  });

  it('throws retryable error when vector is missing and does not mark failed', async () => {
    const { service, updateOne } = buildService({ vector: null });

    await expect(service.processItemReady(payload)).rejects.toMatchObject({
      name: 'RetryableIntelError',
      kind: 'vector_missing',
    });
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('keeps matched status when some monitors already finished and others need retry', async () => {
    const { service, updateOne } = buildService({
      evaluateItem: jest.fn().mockRejectedValue(
        new RetryableIntelError('intel_monitor_eval_retry', 'monitor_eval', {
          failedMonitorIds: ['507f1f77bcf86cd799439099'],
          completedMonitorCount: 2,
          evaluatedMonitorCount: 3,
          matched: 2,
          alertsCreated: 1,
          dropped: 1,
        }),
      ),
    });

    await expect(service.processItemReady(payload)).rejects.toBeInstanceOf(RetryableIntelError);
    expect(updateOne).toHaveBeenCalledWith(
      expect.objectContaining({ _id: feedItemId }),
      { $set: { pipelineStatus: 'matched' } },
    );
    expect(updateOne).not.toHaveBeenCalledWith(
      expect.anything(),
      { $set: { pipelineStatus: 'failed' } },
    );
  });

  it('does not mark failed on vector-less retryable errors with no completed monitors', async () => {
    const { service, updateOne } = buildService({
      evaluateItem: jest.fn().mockRejectedValue(
        new RetryableIntelError('intel_monitor_eval_retry', 'monitor_eval', {
          failedMonitorIds: ['507f1f77bcf86cd799439099'],
          completedMonitorCount: 0,
        }),
      ),
    });

    await expect(service.processItemReady(payload)).rejects.toBeInstanceOf(RetryableIntelError);
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('marks failed on non-retryable evaluate errors', async () => {
    const { service, updateOne } = buildService({
      evaluateItem: jest.fn().mockRejectedValue(new Error('boom')),
    });

    await expect(service.processItemReady(payload)).rejects.toThrow('boom');
    expect(updateOne).toHaveBeenCalledWith(
      expect.objectContaining({ _id: feedItemId }),
      { $set: { pipelineStatus: 'failed' } },
    );
  });
});
