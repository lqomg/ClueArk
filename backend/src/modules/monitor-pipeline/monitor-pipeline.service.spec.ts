import { Types } from 'mongoose';
import { MonitorPipelineService } from './monitor-pipeline.service';

function execResult<T>(result: T) {
  return { exec: jest.fn().mockResolvedValue(result) };
}

describe('MonitorPipelineService', () => {
  it('embeds a new feed item with title and summary text', async () => {
    const feedItemId = new Types.ObjectId();
    const sourceId = new Types.ObjectId();
    const clusterId = new Types.ObjectId();
    const item = {
      _id: feedItemId,
      title: 'OpenAI releases a new model',
      summary: 'The model is now available through the developer API.',
      link: 'https://example.com/model',
      itemKey: 'model-release',
      publishedAt: new Date('2026-07-14T00:00:00.000Z'),
    };
    const embeddings = {
      isEnabled: jest.fn().mockReturnValue(true),
      embedBatch: jest.fn().mockResolvedValue([[0.1, 0.2, 0.3]]),
    };
    const vectorStore = {
      isEnabled: jest.fn().mockReturnValue(true),
      upsertFeedItem: jest.fn().mockResolvedValue(undefined),
    };
    const feedItemModel = {
      findById: jest.fn().mockReturnValue(execResult(item)),
      updateOne: jest.fn().mockReturnValue(execResult({ modifiedCount: 1 })),
    };
    const service = new MonitorPipelineService(
      feedItemModel as never,
      {} as never,
      {} as never,
      embeddings as never,
      {
        resolveAndPersist: jest.fn().mockResolvedValue({ clusterId }),
      } as never,
      vectorStore as never,
      {} as never,
      {} as never,
      {} as never,
      {
        createLogger: jest.fn().mockReturnValue({ debug: jest.fn(), warn: jest.fn() }),
      } as never,
    );

    await service.embedItem(String(feedItemId), String(sourceId));

    expect(embeddings.embedBatch).toHaveBeenCalledWith(
      ['OpenAI releases a new model\nThe model is now available through the developer API.'],
      { textType: 'document' },
    );
    expect(vectorStore.upsertFeedItem).toHaveBeenCalledWith(
      String(feedItemId),
      [0.1, 0.2, 0.3],
      expect.objectContaining({ embeddingKind: 'full' }),
    );
  });

  it('rebuilds monitor vectors from match text during reindex even when a vector already exists', async () => {
    const monitorId = new Types.ObjectId();
    const sourceId = new Types.ObjectId();
    const monitor = {
      _id: monitorId,
      userId: new Types.ObjectId(),
      topicPrompt: 'Track major AI model launches',
      description: 'Follow important model release milestones across AI labs.',
      entities: ['xAI', 'Grok', 'OpenAI'],
      keywords: ['model launch', 'release'],
      topicScope: { focus: [], exclude: [], notes: '' },
      sourceIds: [sourceId],
      minCosine: 0.46,
      deletedAt: null,
    };
    const newVector = [0.12, 0.34, 0.56];
    const monitorModel = {
      findById: jest.fn().mockReturnValue(execResult(monitor)),
      updateOne: jest.fn().mockReturnValue(execResult({ modifiedCount: 1 })),
    };
    const embeddings = {
      embedBatch: jest.fn().mockResolvedValue([newVector]),
    };
    const vectorStore = {
      getMonitorVector: jest.fn().mockResolvedValue([0.99, 0.98, 0.97]),
      upsertMonitor: jest.fn().mockResolvedValue(undefined),
      deleteMonitorFacets: jest.fn().mockResolvedValue(undefined),
    };
    const tuning = {
      getEffectiveForMonitor: jest.fn().mockResolvedValue({
        vectorTuning: {
          extraEntities: ['DeepSeek'],
          extraKeywords: ['reasoning model'],
          vectorAddendum: 'Treat DeepSeek releases as comparable model launch milestones.',
        },
      }),
    };
    const loggerService = {
      createLogger: jest.fn().mockReturnValue({ debug: jest.fn(), warn: jest.fn() }),
    };

    const service = new MonitorPipelineService(
      {} as never,
      monitorModel as never,
      {} as never,
      embeddings as never,
      {} as never,
      vectorStore as never,
      {} as never,
      {} as never,
      tuning as never,
      loggerService as never,
    );

    await service.reindexMonitor(String(monitorId), false);

    expect(embeddings.embedBatch).toHaveBeenCalledWith(
      [expect.stringContaining('Entities: xAI, Grok, OpenAI')],
      {
        textType: 'query',
        instruct:
          'Given a monitoring topic, retrieve relevant news posts and social updates.',
      },
    );
    expect(embeddings.embedBatch).toHaveBeenCalledWith(
      [expect.stringContaining('Keywords: model launch, release')],
      expect.objectContaining({ textType: 'query' }),
    );
    expect(embeddings.embedBatch).toHaveBeenCalledWith(
      [expect.stringContaining('Tuning Entities: DeepSeek')],
      expect.objectContaining({ textType: 'query' }),
    );
    expect(embeddings.embedBatch).toHaveBeenCalledWith(
      [
        expect.stringContaining(
          'Tuning Vector Guidance: Treat DeepSeek releases as comparable model launch milestones.',
        ),
      ],
      expect.objectContaining({ textType: 'query' }),
    );
    expect(vectorStore.upsertMonitor).toHaveBeenCalledWith(
      String(monitorId),
      newVector,
      expect.objectContaining({
        monitorId: String(monitorId),
        sourceIds: [String(sourceId)],
        minCosine: 0.46,
      }),
    );
  });

  it('catchup only enqueues items that are not yet embedded', async () => {
    const sourceId = new Types.ObjectId();
    const pendingId = new Types.ObjectId();
    const findItems = jest.fn().mockReturnValue({
      select: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockReturnValue({
              exec: jest.fn().mockResolvedValue([{ _id: pendingId, sourceId }]),
            }),
          }),
        }),
      }),
    });
    const feedItemModel = { find: findItems };
    const sourceModel = {
      find: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue([{ _id: sourceId }]),
          }),
        }),
      }),
    };
    const enqueueProcessNewItem = jest.fn().mockResolvedValue(undefined);
    const service = new MonitorPipelineService(
      feedItemModel as never,
      {} as never,
      sourceModel as never,
      {} as never,
      {} as never,
      {} as never,
      { enqueueProcessNewItem } as never,
      {} as never,
      {} as never,
      {
        createLogger: jest.fn().mockReturnValue({ debug: jest.fn(), warn: jest.fn() }),
      } as never,
    );

    await service.enqueueUnembeddedCatchup(10);

    const filter = findItems.mock.calls[0]?.[0] as {
      $or?: Array<Record<string, unknown>>;
    };
    expect(filter.$or).toEqual(
      expect.arrayContaining([
        { pipelineStatus: null },
        { pipelineStatus: { $exists: false } },
        { pipelineStatus: 'failed' },
      ]),
    );
    expect(filter.$or).not.toEqual(
      expect.arrayContaining([{ pipelineStatus: 'embedded' }]),
    );
    expect(enqueueProcessNewItem).toHaveBeenCalledWith(String(pendingId), String(sourceId), {
      trigger: 'cron',
    });
  });

  it('short-circuits embedItem without calling embeddings API when item was already sync-embedded in Qdrant', async () => {
    const feedItemId = new Types.ObjectId();
    const sourceId = new Types.ObjectId();
    const clusterId = new Types.ObjectId();
    const item = {
      _id: feedItemId,
      title: 'Already embedded item',
      summary: 'Synced during baseline',
      link: 'https://example.com/synced',
      itemKey: 'synced-1',
      publishedAt: new Date('2026-11-10T12:00:00.000Z'),
      pipelineStatus: 'embedded',
      clusterId,
    };
    const embeddings = {
      isEnabled: jest.fn().mockReturnValue(true),
      embedBatch: jest.fn(),
    };
    const vectorStore = {
      isEnabled: jest.fn().mockReturnValue(true),
      getFeedItemVector: jest.fn().mockResolvedValue([0.1, 0.2, 0.3]),
      upsertFeedItem: jest.fn(),
    };
    const incrementalCluster = {
      resolveAndPersist: jest.fn(),
    };
    const feedItemModel = {
      findById: jest.fn().mockReturnValue(execResult(item)),
      updateOne: jest.fn(),
    };
    const service = new MonitorPipelineService(
      feedItemModel as never,
      {} as never,
      {} as never,
      embeddings as never,
      incrementalCluster as never,
      vectorStore as never,
      {} as never,
      {} as never,
      {} as never,
      {
        createLogger: jest.fn().mockReturnValue({ debug: jest.fn(), warn: jest.fn() }),
      } as never,
    );

    const ready = await service.embedItem(String(feedItemId), String(sourceId));

    expect(ready).toEqual({
      feedItemId: String(feedItemId),
      sourceId: String(sourceId),
      clusterId: String(clusterId),
      publishedAt: '2026-11-10T12:00:00.000Z',
    });
    expect(embeddings.embedBatch).not.toHaveBeenCalled();
    expect(incrementalCluster.resolveAndPersist).not.toHaveBeenCalled();
    expect(vectorStore.upsertFeedItem).not.toHaveBeenCalled();
  });
});
