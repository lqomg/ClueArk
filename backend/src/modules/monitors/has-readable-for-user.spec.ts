import { Types } from 'mongoose';
import { MonitorsService } from './monitors.service';

describe('MonitorsService.hasReadableForUser', () => {
  const userId = new Types.ObjectId().toString();

  function buildService(opts: {
    ownedCount: number;
    subIds?: string[];
    subscribedOfficialCount?: number;
  }) {
    const countDocuments = jest.fn().mockImplementation((filter: Record<string, unknown>) => ({
      exec: jest.fn().mockImplementation(async () => {
        if (filter.userId && filter.isOfficial !== true) return opts.ownedCount;
        if (filter.isOfficial === true) return opts.subscribedOfficialCount ?? 0;
        return 0;
      }),
    }));
    const monitorModel = { countDocuments };
    const subscriptions = {
      listMonitorIdsByUser: jest.fn().mockResolvedValue(opts.subIds ?? []),
    };
    const logger = { debug: jest.fn(), log: jest.fn(), warn: jest.fn() };
    const service = Object.create(MonitorsService.prototype) as MonitorsService;
    Object.assign(service, { monitorModel, subscriptions, logger });
    return { service, countDocuments, subscriptions };
  }

  it('returns owned count and still loads subscriptions for the union', async () => {
    const { service, countDocuments, subscriptions } = buildService({ ownedCount: 2 });
    await expect(service.hasReadableForUser(userId)).resolves.toEqual({
      hasMonitors: true,
      count: 2,
    });
    expect(countDocuments).toHaveBeenCalledTimes(1);
    expect(subscriptions.listMonitorIdsByUser).toHaveBeenCalledWith(userId);
  });

  it('adds subscribed official monitors that are not already owned', async () => {
    const subId = new Types.ObjectId().toString();
    const { service, countDocuments } = buildService({
      ownedCount: 1,
      subIds: [subId],
      subscribedOfficialCount: 2,
    });
    await expect(service.hasReadableForUser(userId)).resolves.toEqual({
      hasMonitors: true,
      count: 3,
    });
    expect(countDocuments).toHaveBeenCalledTimes(2);
    const subFilter = countDocuments.mock.calls[1][0] as Record<string, unknown>;
    expect(subFilter.isOfficial).toBe(true);
    expect((subFilter.userId as { $ne: Types.ObjectId }).$ne.toString()).toBe(userId);
  });

  it('returns true when no owned but a subscribed official monitor exists', async () => {
    const subId = new Types.ObjectId().toString();
    const { service, subscriptions } = buildService({
      ownedCount: 0,
      subIds: [subId],
      subscribedOfficialCount: 1,
    });
    await expect(service.hasReadableForUser(userId)).resolves.toEqual({
      hasMonitors: true,
      count: 1,
    });
    expect(subscriptions.listMonitorIdsByUser).toHaveBeenCalledWith(userId);
  });

  it('returns false when owned empty and subscriptions are stale or unofficial', async () => {
    const { service } = buildService({
      ownedCount: 0,
      subIds: [new Types.ObjectId().toString()],
      subscribedOfficialCount: 0,
    });
    await expect(service.hasReadableForUser(userId)).resolves.toEqual({
      hasMonitors: false,
      count: 0,
    });
  });

  it('skips the subscribed countDocuments when there are no subscriptions', async () => {
    const { service, countDocuments } = buildService({ ownedCount: 0, subIds: [] });
    await expect(service.hasReadableForUser(userId)).resolves.toEqual({
      hasMonitors: false,
      count: 0,
    });
    expect(countDocuments).toHaveBeenCalledTimes(1);
  });
});
