import { Types } from 'mongoose';
import { NotificationsService } from './notifications.service';

function queryChain<T>(rows: T[]) {
  const exec = jest.fn().mockResolvedValue(rows);
  const lean = jest.fn().mockReturnValue({ exec });
  const limit = jest.fn().mockReturnValue({ lean });
  const sort = jest.fn().mockReturnValue({ limit });
  const select = jest.fn().mockReturnValue({ sort });
  return { select };
}

describe('NotificationsService.requeueRecoverablePushDeliveries', () => {
  it('re-enqueues pending and failed deliveries below the attempt cap', async () => {
    const notificationA = new Types.ObjectId();
    const notificationB = new Types.ObjectId();
    const userA = new Types.ObjectId();
    const userB = new Types.ObjectId();
    const find = jest.fn().mockReturnValue(
      queryChain([
        { _id: notificationA, userId: userA, deliveryStatus: 'pending', attempts: 0 },
        { _id: notificationB, userId: userB, deliveryStatus: 'failed', attempts: 4 },
      ]),
    );
    const scheduler = {
      enqueue: jest.fn().mockResolvedValue({ jobId: 'job-1', skipped: false }),
    };
    const loggerService = {
      createLogger: jest.fn().mockReturnValue({
        debug: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        log: jest.fn(),
      }),
    };
    const service = new NotificationsService(
      { find } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      scheduler as never,
      {} as never,
      {} as never,
      loggerService as never,
    );

    const result = await (
      service as unknown as {
        requeueRecoverablePushDeliveries: (limit?: number) => Promise<number>;
      }
    ).requeueRecoverablePushDeliveries(20);

    expect(result).toBe(2);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        attempts: { $lt: 5 },
        $or: expect.arrayContaining([
          { deliveryStatus: { $in: ['pending', 'failed'] } },
        ]),
      }),
    );
    expect(scheduler.enqueue).toHaveBeenNthCalledWith(1, {
      type: 'send_push',
      payload: { userId: String(userA), notificationId: String(notificationA) },
      trigger: 'cron',
      dedupeKey: `push:${String(notificationA)}`,
    });
    expect(scheduler.enqueue).toHaveBeenNthCalledWith(2, {
      type: 'send_push',
      payload: { userId: String(userB), notificationId: String(notificationB) },
      trigger: 'cron',
      dedupeKey: `push:${String(notificationB)}`,
    });
  });

  it('does not treat inbox-only notifications as recoverable push deliveries', async () => {
    const find = jest.fn().mockReturnValue(queryChain([]));
    const scheduler = {
      enqueue: jest.fn().mockResolvedValue({ jobId: 'job-1', skipped: false }),
    };
    const loggerService = {
      createLogger: jest.fn().mockReturnValue({
        debug: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        log: jest.fn(),
      }),
    };
    const service = new NotificationsService(
      { find } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      scheduler as never,
      {} as never,
      {} as never,
      loggerService as never,
    );

    await service.requeueRecoverablePushDeliveries(20);

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        $or: [
          { deliveryStatus: { $in: ['pending', 'failed'] } },
          {
            deliveryStatus: 'sending',
            sendingAt: { $lt: expect.any(Date) },
          },
        ],
      }),
    );
    const filter = find.mock.calls[0][0] as {
      $or: Array<{ deliveryStatus?: { $in?: string[] } }>;
    };
    expect(filter.$or[0].deliveryStatus?.$in).not.toContain('inbox');
    expect(scheduler.enqueue).not.toHaveBeenCalled();
  });

  it('reclaims an expired sending lease before re-enqueueing push', async () => {
    const notificationId = new Types.ObjectId();
    const userId = new Types.ObjectId();
    const sendingAt = new Date(Date.now() - 10 * 60_000);
    const find = jest.fn().mockReturnValue(
      queryChain([
        {
          _id: notificationId,
          userId,
          deliveryStatus: 'sending',
          attempts: 1,
          sendingAt,
        },
      ]),
    );
    const updateOne = jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    });
    const scheduler = {
      enqueue: jest.fn().mockResolvedValue({ jobId: 'job-1', skipped: false }),
    };
    const loggerService = {
      createLogger: jest.fn().mockReturnValue({
        debug: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        log: jest.fn(),
      }),
    };
    const service = new NotificationsService(
      { find, updateOne } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      scheduler as never,
      {} as never,
      {} as never,
      loggerService as never,
    );

    await service.requeueRecoverablePushDeliveries(20);

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        $or: [
          { deliveryStatus: { $in: ['pending', 'failed'] } },
          {
            deliveryStatus: 'sending',
            sendingAt: { $lt: expect.any(Date) },
          },
        ],
      }),
    );
    expect(updateOne).toHaveBeenCalledWith(
      {
        _id: notificationId,
        deliveryStatus: 'sending',
        sendingAt,
      },
      {
        $set: {
          deliveryStatus: 'failed',
          sendingAt: null,
          lastError: 'push_sending_lease_expired',
        },
      },
    );
    expect(scheduler.enqueue).toHaveBeenCalledTimes(1);
  });
});

function buildNotificationsService(opts: {
  findOne?: unknown;
  create?: jest.Mock;
  save?: jest.Mock;
  enqueue?: jest.Mock;
}) {
  const createdId = new Types.ObjectId();
  const notificationModel = {
    find: jest.fn(),
    findOne: jest.fn().mockReturnValue({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(opts.findOne ?? null),
      }),
      exec: jest.fn().mockResolvedValue(opts.findOne ?? null),
    }),
    create: opts.create ?? jest.fn().mockResolvedValue({ _id: createdId }),
    updateOne: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({}) }),
  };
  const scheduler = {
    enqueue: opts.enqueue ?? jest.fn().mockResolvedValue({ jobId: 'job-1', skipped: false }),
  };
  const loggerService = {
    createLogger: jest.fn().mockReturnValue({
      debug: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      log: jest.fn(),
    }),
  };
  const service = new NotificationsService(
    notificationModel as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { getConnection: jest.fn().mockReturnValue(null) } as never,
    scheduler as never,
    {} as never,
    {} as never,
    loggerService as never,
  );
  return { service, notificationModel, scheduler, createdId };
}

describe('NotificationsService.createFromAlert', () => {
  const params = {
    userId: new Types.ObjectId().toString(),
    monitorId: new Types.ObjectId().toString(),
    alertId: new Types.ObjectId().toString(),
    dedupeKey: 'alert:m:u:c',
    title: 'New card',
    body: 'Summary',
    link: '/app/topics/x',
    monitorTitle: 'Tesla',
    feedItemId: null,
    clusterId: null,
  };

  it('creates inbox without enqueueing push when enqueuePush is false', async () => {
    const { service, scheduler, notificationModel } = buildNotificationsService({});
    await service.createFromAlert({ ...params, enqueuePush: false });
    expect(notificationModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ deliveryStatus: 'inbox' }),
    );
    expect(scheduler.enqueue).not.toHaveBeenCalled();
  });

  it('enqueues push when enqueuePush is true', async () => {
    const { service, scheduler, createdId } = buildNotificationsService({});
    await service.createFromAlert({ ...params, enqueuePush: true });
    expect(scheduler.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'send_push',
        payload: { userId: params.userId, notificationId: String(createdId) },
        dedupeKey: `push:${String(createdId)}`,
      }),
    );
  });
});

describe('NotificationsService.refreshFromAlertAndPush', () => {
  it('updates title/body and enqueues a unique push job', async () => {
    const existingId = new Types.ObjectId();
    const save = jest.fn().mockResolvedValue(undefined);
    const existing = {
      _id: existingId,
      title: 'old',
      body: 'old body',
      save,
    };
    const enqueue = jest.fn().mockResolvedValue({ jobId: 'job-2', skipped: false });
    const { service } = buildNotificationsService({ findOne: existing, enqueue });
    const ok = await service.refreshFromAlertAndPush({
      userId: new Types.ObjectId().toString(),
      dedupeKey: 'alert:m:u:c',
      title: 'Updated card',
      body: 'New summary',
    });
    expect(ok).toBe(true);
    expect(existing.title).toBe('Updated card');
    expect(existing.body).toBe('New summary');
    expect(save).toHaveBeenCalled();
    expect(enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'send_push',
        payload: expect.objectContaining({ notificationId: String(existingId) }),
        dedupeKey: expect.stringMatching(new RegExp(`^push:${String(existingId)}:upd:`)),
      }),
    );
  });

  it('promotes inbox-only delivery to pending before re-pushing', async () => {
    const existingId = new Types.ObjectId();
    const save = jest.fn().mockResolvedValue(undefined);
    const existing = {
      _id: existingId,
      title: 'old',
      body: 'old body',
      deliveryStatus: 'inbox',
      lastError: '',
      save,
    };
    const enqueue = jest.fn().mockResolvedValue({ jobId: 'job-2', skipped: false });
    const { service } = buildNotificationsService({ findOne: existing, enqueue });
    await service.refreshFromAlertAndPush({
      userId: new Types.ObjectId().toString(),
      dedupeKey: 'alert:m:u:c',
      title: 'Updated card',
      body: 'New summary',
    });
    expect(existing.deliveryStatus).toBe('pending');
    expect(save).toHaveBeenCalled();
    expect(enqueue).toHaveBeenCalled();
  });
});
