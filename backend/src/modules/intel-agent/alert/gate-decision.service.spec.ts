import { Types } from 'mongoose';
import { GateDecisionService, emptyGateActionStats } from './gate-decision.service';

describe('GateDecisionService.countByAction*', () => {
  const monitorId = new Types.ObjectId().toHexString();

  function buildService(aggregateResult: Array<{ _id: string; count: number }>) {
    const aggregate = jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(aggregateResult),
    });
    const service = new GateDecisionService(
      { aggregate } as never,
      {} as never,
      { isEnabled: () => false, publicUrl: () => '', put: jest.fn(), delete: jest.fn() } as never,
      { t: (k: string) => k } as never,
      {
        createLogger: () => ({
          warn: jest.fn(),
          log: jest.fn(),
          debug: jest.fn(),
          error: jest.fn(),
        }),
      } as never,
    );
    return { service, aggregate };
  }

  it('emptyGateActionStats returns zeros', () => {
    expect(emptyGateActionStats()).toEqual({ wake: 0, drop: 0, total: 0 });
  });

  it('countByAction returns zeros for invalid monitorId', async () => {
    const { service, aggregate } = buildService([]);
    await expect(service.countByAction('not-an-id', 24)).resolves.toEqual(emptyGateActionStats());
    expect(aggregate).not.toHaveBeenCalled();
  });

  it('countByActionForMonitors returns zeros for empty monitor list', async () => {
    const { service, aggregate } = buildService([]);
    await expect(service.countByActionForMonitors([], 24)).resolves.toEqual(emptyGateActionStats());
    expect(aggregate).not.toHaveBeenCalled();
  });

  it('aggregates wake only', async () => {
    const { service, aggregate } = buildService([{ _id: 'wake', count: 5 }]);
    await expect(service.countByAction(monitorId, 168)).resolves.toEqual({
      wake: 5,
      drop: 0,
      total: 5,
    });
    expect(aggregate).toHaveBeenCalledTimes(1);
    const pipeline = aggregate.mock.calls[0][0] as Array<Record<string, unknown>>;
    expect(pipeline[0]).toMatchObject({
      $match: expect.objectContaining({
        monitorId: expect.any(Types.ObjectId),
        createdAt: expect.objectContaining({ $gte: expect.any(Date) }),
      }),
    });
  });

  it('aggregates wake and drop', async () => {
    const { service } = buildService([
      { _id: 'wake', count: 2 },
      { _id: 'drop', count: 7 },
    ]);
    await expect(
      service.countByActionForMonitors([monitorId, new Types.ObjectId().toHexString()], 24),
    ).resolves.toEqual({
      wake: 2,
      drop: 7,
      total: 9,
    });
  });

  it('upserts one decision per monitor, item, and notification mode', async () => {
    const findOneAndUpdate = jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue({ _id: new Types.ObjectId() }),
    });
    const service = new GateDecisionService(
      { findOneAndUpdate } as never,
      {} as never,
      { isEnabled: () => false, publicUrl: () => '', put: jest.fn(), delete: jest.fn() } as never,
      { t: (k: string) => k } as never,
      { createLogger: () => ({ warn: jest.fn(), log: jest.fn(), debug: jest.fn(), error: jest.fn() }) } as never,
    );

    const id = await service.record({
      monitorId,
      userId: new Types.ObjectId().toHexString(),
      feedItemId: new Types.ObjectId().toHexString(),
      sourceId: new Types.ObjectId().toHexString(),
      finalAction: 'drop',
      stages: [{ stage: 'admission', action: 'drop', reasonCode: 'semantic_low' }],
      notificationMode: 'realtime',
    });

    expect(id).toMatch(/^[a-f0-9]{24}$/);
    expect(findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        monitorId: expect.any(Types.ObjectId),
        feedItemId: expect.any(Types.ObjectId),
        notificationMode: 'realtime',
      }),
      expect.objectContaining({ $set: expect.any(Object), $setOnInsert: expect.any(Object) }),
      expect.objectContaining({ upsert: true, new: true }),
    );
  });

  it('does not treat a wake decision as complete until an alert is attached', async () => {
    const exists = jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(null),
    });
    const service = new GateDecisionService(
      { exists } as never,
      {} as never,
      { isEnabled: () => false, publicUrl: () => '' } as never,
      { t: (k: string) => k } as never,
      {
        createLogger: () => ({
          warn: jest.fn(),
          log: jest.fn(),
          debug: jest.fn(),
          error: jest.fn(),
        }),
      } as never,
    );
    const feedItemId = new Types.ObjectId().toHexString();

    await service.exists(monitorId, feedItemId, 'realtime');

    expect(exists).toHaveBeenCalledWith(
      expect.objectContaining({
        $or: [
          {
            finalAction: 'drop',
            admissionOutcome: { $nin: ['missed'] },
          },
          { finalAction: 'wake', alertId: { $type: 'objectId' } },
        ],
      }),
    );
  });
});
