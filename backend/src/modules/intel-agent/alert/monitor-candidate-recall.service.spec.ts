import { MonitorCandidateRecallService } from './monitor-candidate-recall.service';

function findChain<T>(value: T) {
  const chain = {
    select: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(value),
  };
  return chain;
}

describe('MonitorCandidateRecallService', () => {
  it('returns only monitors that bound the source', async () => {
    const boundId = '507f1f77bcf86cd799439011';
    const sourceId = '507f1f77bcf86cd799439013';
    const find = jest.fn().mockReturnValue(findChain([{ _id: boundId, userId: 'u1' }]));
    const service = new MonitorCandidateRecallService({ find } as never);

    const result = await service.recall({ sourceId });

    expect(result.map((row) => String(row.monitor._id))).toEqual([boundId]);
    expect(result[0]?.origins).toEqual(['bound_source']);
    expect(find).toHaveBeenCalledTimes(1);
    expect(String(find.mock.calls[0]?.[0].sourceIds)).toBe(sourceId);
    expect(find.mock.calls[0]?.[0].createStatus).toBe('ready');
  });

  it('skips createStatus=ready filter when monitorIds are explicit (cold-start)', async () => {
    const sourceId = '507f1f77bcf86cd799439013';
    const monitorId = '507f1f77bcf86cd799439011';
    const find = jest.fn().mockReturnValue(findChain([{ _id: monitorId }]));
    const service = new MonitorCandidateRecallService({ find } as never);

    await service.recall({
      sourceId,
      monitorIds: [monitorId],
    });

    expect(find.mock.calls[0]?.[0]).not.toHaveProperty('createStatus');
    expect(String(find.mock.calls[0]?.[0]._id.$in[0])).toBe(monitorId);
    expect(String(find.mock.calls[0]?.[0].sourceIds)).toBe(sourceId);
  });

  it('returns empty when sourceId is invalid', async () => {
    const find = jest.fn();
    const service = new MonitorCandidateRecallService({ find } as never);
    await expect(service.recall({ sourceId: 'not-an-id' })).resolves.toEqual([]);
    expect(find).not.toHaveBeenCalled();
  });
});
