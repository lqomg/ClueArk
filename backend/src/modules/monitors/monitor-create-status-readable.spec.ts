import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { MonitorsService } from './monitors.service';

describe('MonitorsService.getCreateStatus (readable)', () => {
  const monitorId = new Types.ObjectId();
  const systemUserId = new Types.ObjectId();
  const subscriberId = new Types.ObjectId().toString();

  function buildService(opts: {
    isSubscribed: boolean;
    isOfficial?: boolean;
  }) {
    const doc = {
      _id: monitorId,
      userId: systemUserId,
      isOfficial: opts.isOfficial ?? true,
      deletedAt: null,
      createStatus: 'ready',
      createStep: 'done',
      createError: '',
      sourceCoverageStatus: 'ok',
      baselineStatus: 'ready',
      sourceIds: [],
    };
    const monitorModel = {
      findOne: jest.fn().mockImplementation((filter: Record<string, unknown>) => {
        const q = {
          exec: jest.fn().mockImplementation(async () => {
            // owned lookup: userId matches current user
            if (filter.userId && String(filter.userId) === subscriberId) {
              return null;
            }
            if (filter.isOfficial === true && opts.isOfficial !== false) {
              return doc;
            }
            if (filter.userId && String(filter.userId) === String(systemUserId)) {
              return doc;
            }
            return null;
          }),
        };
        return q;
      }),
    };
    const subscriptions = {
      isSubscribed: jest.fn().mockResolvedValue(opts.isSubscribed),
    };
    const service = Object.create(MonitorsService.prototype) as MonitorsService;
    Object.assign(service, {
      monitorModel,
      subscriptions,
    });
    return { service, subscriptions };
  }

  it('allows subscribed user to read official create-status', async () => {
    const { service, subscriptions } = buildService({ isSubscribed: true });
    const st = await service.getCreateStatus(String(monitorId), subscriberId);
    expect(st.createStatus).toBe('ready');
    expect(subscriptions.isSubscribed).toHaveBeenCalledWith(String(monitorId), subscriberId);
  });

  it('rejects non-subscriber for official monitor', async () => {
    const { service } = buildService({ isSubscribed: false });
    await expect(
      service.getCreateStatus(String(monitorId), subscriberId),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
