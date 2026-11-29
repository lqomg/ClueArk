import { DevelopmentsService } from './developments.service';
import { Types } from 'mongoose';

describe('DevelopmentsService.findMergeCandidate', () => {
  const i18n = { t: (k: string) => k };

  it('returns null for invalid ids', async () => {
    const svc = new DevelopmentsService({} as never, {} as never, i18n as never);
    expect(await svc.findMergeCandidate('bad', 'also-bad')).toBeNull();
  });

  it('hits mergeScopeKey first', async () => {
    const monitorId = new Types.ObjectId();
    const developmentId = new Types.ObjectId();
    const key = new Types.ObjectId().toHexString();
    const exec = jest.fn().mockResolvedValue({
      _id: developmentId,
      monitorId,
      title: 'by-key',
      summary: 'scope hit',
      mergeScopeKey: key,
    });
    const developmentModel = {
      findOne: jest.fn().mockReturnValue({
        sort: () => ({ lean: () => ({ exec }) }),
      }),
    };
    const svc = new DevelopmentsService(
      developmentModel as never,
      {} as never,
      i18n as never,
    );

    const row = await svc.findMergeCandidate(String(monitorId), key);

    expect(row?.id).toBe(String(developmentId));
    expect(row?.title).toBe('by-key');
    expect(developmentModel.findOne).toHaveBeenCalledTimes(1);
    expect(developmentModel.findOne.mock.calls[0]?.[0]).toEqual({
      monitorId,
      mergeScopeKey: key,
    });
  });

  it('falls back to clusterIds when mergeScopeKey misses', async () => {
    const monitorId = new Types.ObjectId();
    const clusterId = new Types.ObjectId();
    const developmentId = new Types.ObjectId();
    const exec = jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        _id: developmentId,
        monitorId,
        title: 'by-cluster',
        summary: 'cluster alias after soft merge',
        mergeScopeKey: 'other-scope',
        clusterIds: [clusterId],
      });
    const developmentModel = {
      findOne: jest.fn().mockReturnValue({
        sort: () => ({ lean: () => ({ exec }) }),
      }),
    };
    const svc = new DevelopmentsService(
      developmentModel as never,
      {} as never,
      i18n as never,
    );

    const row = await svc.findMergeCandidate(String(monitorId), String(clusterId));

    expect(row?.id).toBe(String(developmentId));
    expect(row?.title).toBe('by-cluster');
    expect(developmentModel.findOne).toHaveBeenCalledTimes(2);
    expect(developmentModel.findOne.mock.calls[1]?.[0]).toEqual({
      monitorId,
      clusterIds: clusterId,
    });
  });
});
