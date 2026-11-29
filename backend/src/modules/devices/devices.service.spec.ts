import { Types } from 'mongoose';
import { DevicesService } from './devices.service';

describe('DevicesService markTokenInvalid + diagnose', () => {
  function buildService(docs: Array<Record<string, unknown>> = []) {
    const updateOne = jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    });
    const find = jest.fn().mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue(docs),
        }),
      }),
    });
    const deviceModel = { updateOne, find };
    const loggerService = {
      createLogger: () => ({
        log: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn(),
      }),
    };
    const svc = new DevicesService(deviceModel as never, loggerService as never);
    return { svc, updateOne };
  }

  it('markTokenInvalid disables device, clears token, stores error', async () => {
    const { svc, updateOne } = buildService();
    const id = new Types.ObjectId();
    await svc.markTokenInvalid(id, 'NotRegistered');
    expect(updateOne).toHaveBeenCalledWith(
      { _id: id },
      {
        $set: {
          enabled: false,
          token: '',
          lastPushError: 'NotRegistered',
          tokenInvalidAt: expect.any(Date),
        },
      },
    );
  });

  it('diagnosePushReadiness distinguishes muted vs token invalid', async () => {
    const userId = new Types.ObjectId().toHexString();
    const muted = buildService([
      {
        channel: 'fcm',
        enabled: true,
        notificationEnabled: false,
        token: 'abc',
        lastPushError: '',
        tokenInvalidAt: null,
      },
    ]);
    await expect(muted.svc.diagnosePushReadiness(userId)).resolves.toMatchObject({
      reason: 'notifications_disabled',
      muted: 1,
      pushable: 0,
    });

    const invalid = buildService([
      {
        channel: 'fcm',
        enabled: false,
        notificationEnabled: true,
        token: '',
        lastPushError: 'NotRegistered',
        tokenInvalidAt: new Date(),
      },
    ]);
    await expect(invalid.svc.diagnosePushReadiness(userId)).resolves.toMatchObject({
      reason: 'push_token_invalid',
      tokenInvalid: 1,
    });
  });
});
