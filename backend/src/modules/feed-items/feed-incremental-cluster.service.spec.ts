import { Types } from 'mongoose';
import { FeedIncrementalClusterService } from './feed-incremental-cluster.service';

describe('FeedIncrementalClusterService.resolveBatchAndPersist', () => {
  it('acquires Redis lock once, merges intra-batch near-duplicates, and persists in one bulkWrite', async () => {
    const redis = {
      set: jest.fn().mockResolvedValue('OK'),
      eval: jest.fn().mockResolvedValue(1),
    };
    const id1 = new Types.ObjectId();
    const id2 = new Types.ObjectId();
    const id3 = new Types.ObjectId();

    const feedItemModel = {
      find: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              lean: jest.fn().mockReturnValue({
                exec: jest.fn().mockResolvedValue([]),
              }),
            }),
          }),
        }),
      }),
      bulkWrite: jest.fn().mockResolvedValue({ modifiedCount: 3 }),
    };

    const systemSettings = {
      getCached: () => ({ cluster: { candidateCap: 300 } }),
      getResolvedClusterParams: () => ({
        lookbackDays: 7,
        maxPairHours: 48,
        simTitle: 0.85,
      }),
    };

    const service = new FeedIncrementalClusterService(
      feedItemModel as never,
      systemSettings as never,
      { getConnection: () => redis } as never,
      {
        createLogger: () => ({ debug: jest.fn(), warn: jest.fn() }),
      } as never,
    );

    const clusterById = await service.resolveBatchAndPersist([
      {
        feedItemId: id1,
        publishedAt: new Date('2026-11-10T10:00:00.000Z'),
        titleVector: [1, 0, 0],
      },
      {
        feedItemId: id2,
        publishedAt: new Date('2026-11-10T11:00:00.000Z'),
        titleVector: [0.99, 0.01, 0],
      },
      {
        feedItemId: id3,
        publishedAt: new Date('2026-11-10T12:00:00.000Z'),
        titleVector: [0, 1, 0],
      },
    ]);

    expect(redis.set).toHaveBeenCalledTimes(1);
    expect(redis.eval).toHaveBeenCalledTimes(1);
    expect(feedItemModel.find).toHaveBeenCalledTimes(1);
    expect(feedItemModel.bulkWrite).toHaveBeenCalledTimes(1);

    expect(String(clusterById.get(String(id1)))).toBe(String(id1));
    // id2 matches id1 in-memory within the same batch
    expect(String(clusterById.get(String(id2)))).toBe(String(id1));
    expect(String(clusterById.get(String(id3)))).toBe(String(id3));
  });
});
