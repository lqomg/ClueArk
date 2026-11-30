import { Types } from 'mongoose';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { MonitorSubscriptionsService } from './monitor-subscriptions.service';

function leanExec<T>(result: T) {
  return {
    lean: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(result),
    }),
  };
}

describe('MonitorSubscriptionsService', () => {
  const monitorId = new Types.ObjectId().toString();
  const userId = new Types.ObjectId().toString();
  let subModel: {
    find: jest.Mock;
    findOne: jest.Mock;
    exists: jest.Mock;
    updateOne: jest.Mock;
    deleteOne: jest.Mock;
    findOneAndUpdate: jest.Mock;
    deleteMany: jest.Mock;
    aggregate: jest.Mock;
  };
  let monitorModel: { find: jest.Mock; findOne: jest.Mock };
  let service: MonitorSubscriptionsService;

  beforeEach(() => {
    subModel = {
      find: jest.fn(),
      findOne: jest.fn(),
      exists: jest.fn(),
      updateOne: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({}) }),
      deleteOne: jest.fn(),
      findOneAndUpdate: jest.fn(),
      deleteMany: jest.fn(),
      aggregate: jest.fn(),
    };
    monitorModel = {
      find: jest.fn(),
      findOne: jest.fn(),
    };
    const loggerService = {
      createLogger: () => ({
        debug: jest.fn(),
        warn: jest.fn(),
        log: jest.fn(),
        error: jest.fn(),
      }),
    };
    service = new MonitorSubscriptionsService(
      subModel as never,
      monitorModel as never,
      loggerService as never,
    );
  });

  it('subscribe upserts without rewriting createdAt on existing rows', async () => {
    const createdAt = new Date('2026-07-01T00:00:00.000Z');
    monitorModel.findOne.mockReturnValue({
      select: jest.fn().mockReturnValue(
        leanExec({
          _id: new Types.ObjectId(monitorId),
          pausedAt: null,
          createStatus: 'ready',
        }),
      ),
    });
    subModel.findOne.mockReturnValue(
      leanExec({
        monitorId: new Types.ObjectId(monitorId),
        userId: new Types.ObjectId(userId),
        createdAt,
        muted: false,
      }),
    );

    const row = await service.subscribe(monitorId, userId);
    expect(row.createdAt).toEqual(createdAt);
    expect(subModel.updateOne).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        $set: { muted: false },
        $setOnInsert: expect.objectContaining({
          createdAt: expect.any(Date),
        }),
      }),
      { upsert: true },
    );
  });

  it('subscribe rejects paused official monitors', async () => {
    monitorModel.findOne.mockReturnValue({
      select: jest.fn().mockReturnValue(
        leanExec({
          _id: new Types.ObjectId(monitorId),
          pausedAt: new Date(),
          createStatus: 'ready',
        }),
      ),
    });
    await expect(service.subscribe(monitorId, userId)).rejects.toBeInstanceOf(BadRequestException);
    expect(subModel.updateOne).not.toHaveBeenCalled();
  });

  it('unsubscribe hard-deletes and throws when missing', async () => {
    subModel.deleteOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue({ deletedCount: 1 }),
    });
    await expect(service.unsubscribe(monitorId, userId)).resolves.toBeUndefined();

    subModel.deleteOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue({ deletedCount: 0 }),
    });
    await expect(service.unsubscribe(monitorId, userId)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('patchPreferences updates muted only', async () => {
    subModel.findOneAndUpdate.mockReturnValue(
      leanExec({
        monitorId: new Types.ObjectId(monitorId),
        userId: new Types.ObjectId(userId),
        createdAt: new Date(),
        muted: true,
        pushOnDevelopmentUpdate: false,
        emailOnDevelopmentUpdate: false,
      }),
    );
    const row = await service.patchPreferences(monitorId, userId, { muted: true });
    expect(row.muted).toBe(true);
    expect(subModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.anything(),
      { $set: { muted: true } },
      { new: true },
    );
  });

  it('patchPreferences updates push flag only', async () => {
    subModel.findOneAndUpdate.mockReturnValue(
      leanExec({
        monitorId: new Types.ObjectId(monitorId),
        userId: new Types.ObjectId(userId),
        createdAt: new Date(),
        muted: false,
        pushOnDevelopmentUpdate: true,
      }),
    );
    const row = await service.patchPreferences(monitorId, userId, {
      pushOnDevelopmentUpdate: true,
    });
    expect(row.pushOnDevelopmentUpdate).toBe(true);
    expect(subModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.anything(),
      { $set: { pushOnDevelopmentUpdate: true } },
      { new: true },
    );
  });

  it('patchPreferences rejects empty patch', async () => {
    await expect(service.patchPreferences(monitorId, userId, {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(subModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('listByMonitor always hits the database (no process cache)', async () => {
    subModel.find.mockReturnValue({
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue([
          {
            monitorId: new Types.ObjectId(monitorId),
            userId: new Types.ObjectId(userId),
            createdAt: new Date(),
            muted: false,
          },
        ]),
      }),
    });
    await service.listByMonitor(monitorId);
    await service.listByMonitor(monitorId);
    expect(subModel.find).toHaveBeenCalledTimes(2);
  });
});
