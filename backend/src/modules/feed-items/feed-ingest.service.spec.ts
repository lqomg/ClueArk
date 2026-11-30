import { Types } from 'mongoose';
import { FeedIngestService } from './feed-ingest.service';

describe('FeedIngestService historical_backfill tagging on first ingest', () => {
  it('enqueues historical_backfill on social source first crawl (lastSuccessAt == null) and default realtime on subsequent crawls', async () => {
    const sourceId = new Types.ObjectId();
    const itemOid1 = new Types.ObjectId();
    const itemOid2 = new Types.ObjectId();

    let lastSuccessAt: Date | null = null;
    const sourceModel = {
      findOne: jest.fn().mockImplementation(() => ({
        lean: () => ({
          exec: async () => ({
            _id: sourceId,
            enabled: true,
            kind: 'social',
            social: {
              platform: 'x',
              screenName: 'openai',
              lastSuccessAt,
            },
          }),
        }),
      })),
      findById: jest.fn().mockReturnValue({
        select: () => ({
          lean: () => ({
            exec: async () => ({ _id: sourceId, enabled: true, deletedAt: null }),
          }),
        }),
      }),
    };

    const feedItemModel = {
      bulkWrite: jest
        .fn()
        .mockResolvedValueOnce({ upsertedCount: 1, upsertedIds: { 0: itemOid1 } })
        .mockResolvedValueOnce({ upsertedCount: 1, upsertedIds: { 0: itemOid2 } }),
      updateMany: jest.fn().mockReturnValue({ exec: async () => ({}) }),
    };

    const enqueueProcessNewItem = jest.fn().mockResolvedValue({ jobId: 'j1', skipped: false });
    const service = new FeedIngestService(
      sourceModel as never,
      feedItemModel as never,
      { enqueueProcessNewItem } as never,
    );

    await service.ingestSocialBatch({
      sourceId: String(sourceId),
      fetchRunId: 'run-1',
      fetchedAt: new Date().toISOString(),
      items: [
        {
          guid: '1001',
          link: 'https://x.com/openai/status/1001',
          title: 'First crawl historical post',
          summary: 'First crawl historical post body',
          publishedAt: '2026-11-10T10:00:00.000Z',
        },
      ],
    } as never);

    expect(enqueueProcessNewItem).toHaveBeenNthCalledWith(
      1,
      String(itemOid1),
      String(sourceId),
      {
        trigger: 'pipeline',
        notificationMode: 'historical_backfill',
      },
    );

    lastSuccessAt = new Date('2026-11-11T00:00:00.000Z');
    await service.ingestSocialBatch({
      sourceId: String(sourceId),
      fetchRunId: 'run-2',
      fetchedAt: new Date().toISOString(),
      items: [
        {
          guid: '1002',
          link: 'https://x.com/openai/status/1002',
          title: 'Incremental new post',
          summary: 'Incremental new post body',
          publishedAt: '2026-11-11T01:00:00.000Z',
        },
      ],
    } as never);

    expect(enqueueProcessNewItem).toHaveBeenNthCalledWith(
      2,
      String(itemOid2),
      String(sourceId),
      {
        trigger: 'pipeline',
      },
    );
  });
});
