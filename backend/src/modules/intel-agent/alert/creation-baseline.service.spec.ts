import { Types } from 'mongoose';
import { CreationBaselineService } from './creation-baseline.service';

describe('CreationBaselineService sync micro-batch embed & settleCatchup', () => {
  it('sync-embeds unembedded bound items before Qdrant admission so newly suggested RSS/Web items form baseline developments', async () => {
    const monitorId = new Types.ObjectId();
    const userId = new Types.ObjectId();
    const sourceId = new Types.ObjectId();
    const itemId = new Types.ObjectId();
    const now = new Date('2026-11-11T08:00:00.000Z');

    const monitorDoc = {
      _id: monitorId,
      userId,
      title: '美国对华半导体出口管制新规',
      description: '追踪 BIS 规则发布',
      topicPrompt: '追踪 BIS 规则发布',
      criteriaPromptDefault: '记：BIS 正式规则发布；丢：评论',
      judge: { quoteMaxLength: 280, criteriaPrompt: '记：BIS 正式规则发布；丢：评论' },
      entities: ['BIS', '出口管制'],
      keywords: [],
      minCosine: 0.46,
      sourceIds: [sourceId],
      sourceBindings: [{ sourceId, role: 'primary_subject_feed', feedStrictness: 'filtered' }],
      deletedAt: null,
    };

    const unembeddedItem = {
      _id: itemId,
      sourceId,
      title: 'BIS issues new interim final rule on semiconductor export controls',
      summary: 'Formal BIS rulemaking published today.',
      link: 'https://bis.gov/rule-1',
      itemKey: 'bis-rule-1',
      publishedAt: new Date('2026-11-05T14:00:00.000Z'),
      timePrecision: 'instant',
      pipelineStatus: null,
      social: null,
    };

    const monitorModel = {
      findById: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(monitorDoc),
      }),
    };

    let vectorUpserted = false;
    const feedItemModel = {
      find: jest.fn().mockImplementation((filter: Record<string, unknown>) => {
        // First query: unembedded items
        if (Array.isArray(filter.$or)) {
          return {
            sort: () => ({
              limit: () => ({
                select: () => ({
                  lean: () => ({ exec: async () => [unembeddedItem] }),
                }),
              }),
            }),
          };
        }
        // Vector hits or primary items query
        if (filter._id && typeof filter._id === 'object' && '$in' in (filter._id as object)) {
          return {
            select: () => ({
              lean: () => ({ exec: async () => [unembeddedItem] }),
            }),
          };
        }
        return {
          sort: () => ({
            limit: () => ({
              select: () => ({
                lean: () => ({ exec: async () => [] }),
              }),
            }),
          }),
        };
      }),
    };

    const sourceModel = {
      find: jest.fn().mockImplementation((filter: Record<string, unknown>) => ({
        select: () => ({
          lean: () => ({
            exec: async () =>
              filter.kind === 'social'
                ? []
                : [{ _id: sourceId, displayName: 'BIS Official' }],
          }),
        }),
      })),
    };

    const vectorStore = {
      isEnabled: jest.fn().mockReturnValue(true),
      upsertFeedItemsBatch: jest.fn().mockImplementation(async () => {
        vectorUpserted = true;
      }),
      getMonitorVector: jest.fn().mockResolvedValue([0.5, 0.5, 0.5]),
      searchFeedItemsByMonitorVectorBound: jest.fn().mockImplementation(async () =>
        vectorUpserted ? [{ feedItemId: String(itemId), score: 0.78 }] : [],
      ),
    };

    const embeddings = {
      isEnabled: jest.fn().mockReturnValue(true),
      embedBatch: jest.fn().mockResolvedValue([[0.5, 0.5, 0.5]]),
    };

    const incrementalCluster = {
      resolveBatchAndPersist: jest
        .fn()
        .mockResolvedValue(new Map([[String(itemId), itemId]])),
    };

    const llm = {
      completeJsonForTask: jest.fn().mockResolvedValue({
        data: {
          conclusion: 'BIS 发布新规',
          developments: [
            {
              title: 'BIS 发布半导体出口管制临时最终规则',
              summary: '美国商务部 BIS 正式公布新规。',
              itemIds: ['1'],
              occurredOn: '2026-11-05T14:00:00.000Z',
            },
          ],
        },
      }),
    };

    const developments = {
      upsertAuthoredByScope: jest.fn().mockResolvedValue({
        development: { id: 'dev-1' },
        created: true,
        textChanged: true,
      }),
    };

    const service = new CreationBaselineService(
      monitorModel as never,
      feedItemModel as never,
      sourceModel as never,
      vectorStore as never,
      llm as never,
      developments as never,
      { createLogger: () => ({ log: jest.fn(), warn: jest.fn(), debug: jest.fn() }) } as never,
      embeddings as never,
      incrementalCluster as never,
    );

    const res = await service.build(String(monitorId), undefined, { locale: 'zh-CN' });

    expect(embeddings.embedBatch).toHaveBeenCalledTimes(1);
    expect(incrementalCluster.resolveBatchAndPersist).toHaveBeenCalledTimes(1);
    expect(vectorStore.upsertFeedItemsBatch).toHaveBeenCalledTimes(1);
    expect(res).toEqual({ admitted: 1, developments: 1 });
    expect(developments.upsertAuthoredByScope).toHaveBeenCalledWith(
      expect.objectContaining({
        mergeScopeKey: `bl:ev-${String(itemId)}`,
        occurredAt: now ? new Date('2026-11-05T14:00:00.000Z') : expect.any(Date),
      }),
    );
  });

  it('settles catchup incrementally by attaching duplicate social items to existing developments and creating new ones', async () => {
    const monitorId = new Types.ObjectId();
    const userId = new Types.ObjectId();
    const socialSourceId = new Types.ObjectId();
    const rssItemId = new Types.ObjectId();
    const socialDupItemId = new Types.ObjectId();
    const socialNewItemId = new Types.ObjectId();

    const monitorDoc = {
      _id: monitorId,
      userId,
      title: 'OpenAI 新模型发布',
      description: '追踪官方模型动态',
      topicPrompt: '追踪官方模型动态',
      criteriaPromptDefault: '记：官方发布；丢：二手评论',
      judge: { quoteMaxLength: 280, criteriaPrompt: '记：官方发布；丢：二手评论' },
      entities: ['OpenAI'],
      keywords: [],
      minCosine: 0.46,
      baselineStatus: 'catching_up',
      baselineCatchupSourceIds: [socialSourceId],
      sourceIds: [socialSourceId],
      sourceBindings: [{ sourceId: socialSourceId, role: 'primary_subject_feed', feedStrictness: 'filtered' }],
      deletedAt: null,
    };

    const socialItems = [
      {
        _id: socialDupItemId,
        sourceId: socialSourceId,
        title: 'We launched GPT-6 today',
        summary: 'Official X announcement for GPT-6.',
        publishedAt: new Date('2026-11-08T18:05:00.000Z'),
        timePrecision: 'instant',
        pipelineStatus: 'embedded',
        social: { authoredText: 'We launched GPT-6 today', sourceFeedEligible: true },
      },
      {
        _id: socialNewItemId,
        sourceId: socialSourceId,
        title: 'API pricing cut by 50% starting today',
        summary: 'Official X announcement on API pricing.',
        publishedAt: new Date('2026-11-10T16:00:00.000Z'),
        timePrecision: 'instant',
        pipelineStatus: 'embedded',
        social: { authoredText: 'API pricing cut by 50% starting today', sourceFeedEligible: true },
      },
    ];

    const monitorModel = {
      findById: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(monitorDoc),
      }),
      updateOne: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
      }),
    };

    const feedItemModel = {
      find: jest.fn().mockImplementation((filter: Record<string, unknown>) => {
        if (Array.isArray(filter.$or)) {
          return {
            sort: () => ({
              limit: () => ({
                select: () => ({
                  lean: () => ({ exec: async () => [] }),
                }),
              }),
            }),
          };
        }
        return {
          sort: () => ({
            limit: () => ({
              select: () => ({
                lean: () => ({ exec: async () => socialItems }),
              }),
            }),
          }),
          select: () => ({
            lean: () => ({ exec: async () => socialItems }),
          }),
        };
      }),
    };

    const sourceModel = {
      find: jest.fn().mockImplementation((filter: Record<string, unknown>) => ({
        select: () => ({
          lean: () => ({
            exec: async () =>
              filter.kind === 'social'
                ? [{ _id: socialSourceId }]
                : [{ _id: socialSourceId, displayName: '@OpenAI' }],
          }),
        }),
      })),
    };

    const vectorStore = {
      isEnabled: jest.fn().mockReturnValue(true),
      getMonitorVector: jest.fn().mockResolvedValue([0.5, 0.5, 0.5]),
      searchFeedItemsByMonitorVectorBound: jest.fn().mockResolvedValue([]),
    };

    const developments = {
      listForMonitor: jest.fn().mockResolvedValue({
        items: [
          {
            id: 'existing-dev-1',
            title: 'OpenAI 正式发布 GPT-6',
            occurredAt: '2026-11-08T18:00:00.000Z',
            evidenceItemIds: [String(rssItemId)],
          },
        ],
        total: 1,
      }),
      countForMonitor: jest.fn().mockResolvedValue(2),
      merge: jest.fn().mockResolvedValue({ id: 'existing-dev-1' }),
      upsertAuthoredByScope: jest.fn().mockResolvedValue({
        development: { id: 'new-dev-2' },
        created: true,
        textChanged: true,
      }),
    };

    const userPreferences = {
      getLocaleOrDefault: jest.fn().mockResolvedValue('zh-CN'),
    };

    const llm = {
      completeJsonForTask: jest.fn().mockResolvedValue({
        data: {
          attach: [{ existingId: 'E1', itemIds: ['2'] }],
          developments: [
            {
              key: 'api-price-cut',
              title: 'OpenAI 宣布 API 价格下调 50%',
              summary: '官方宣布 API 调用价格减半。',
              itemIds: ['1'],
              occurredOn: '2026-11-10T16:00:00.000Z',
            },
          ],
        },
      }),
    };

    const service = new CreationBaselineService(
      monitorModel as never,
      feedItemModel as never,
      sourceModel as never,
      vectorStore as never,
      llm as never,
      developments as never,
      { createLogger: () => ({ log: jest.fn(), warn: jest.fn(), debug: jest.fn() }) } as never,
      { isEnabled: () => false } as never,
      {} as never,
      userPreferences as never,
    );

    const out = await service.settleCatchup(String(monitorId));

    expect(out.settled).toBe(true);
    expect(developments.merge).toHaveBeenCalledWith(
      'existing-dev-1',
      String(monitorId),
      expect.objectContaining({
        evidenceItemIds: [String(socialDupItemId)],
        recordMeaningfulUpdate: false,
      }),
    );
    expect(developments.upsertAuthoredByScope).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'OpenAI 宣布 API 价格下调 50%',
        evidenceItemIds: [String(socialNewItemId)],
      }),
    );
    expect(monitorModel.updateOne).toHaveBeenCalledWith(
      expect.objectContaining({ _id: monitorId }),
      expect.objectContaining({
        $set: expect.objectContaining({
          baselineStatus: 'ready',
          baselineCatchupSourceIds: [],
          baselineCatchupUntil: null,
          productStatus: 'watching',
        }),
      }),
    );
  });
});
