jest.mock('p-limit', () => ({
  __esModule: true,
  default: () => (fn: () => Promise<unknown>) => fn(),
}));

import { Types } from 'mongoose';
import { PushNotificationService } from './push-notification.service';
import {
  isPermanentPushTokenError,
  isTransientPushError,
  resolvePushDeliveryStatus,
} from './notification-delivery.util';

describe('push delivery outcome', () => {
  it('marks all-success delivery as delivered', () => {
    expect(resolvePushDeliveryStatus(3, 0)).toBe('delivered');
  });

  it('marks mixed delivery as partial so successful devices are not retried', () => {
    expect(resolvePushDeliveryStatus(1, 2)).toBe('partial');
  });

  it('classifies provider outages as transient but invalid tokens as permanent', () => {
    expect(isTransientPushError('upstream timeout')).toBe(true);
    expect(isTransientPushError('Unregistered')).toBe(false);
    // FCM practical error code is NotRegistered (not Unregistered)
    expect(isPermanentPushTokenError('NotRegistered')).toBe(true);
    expect(isTransientPushError('NotRegistered')).toBe(false);
    expect(isPermanentPushTokenError('messaging/registration-token-not-registered')).toBe(true);
  });
});

describe('PushNotificationService delivery lease', () => {
  it('releases a claimed sending lease when preparation throws', async () => {
    const userId = new Types.ObjectId().toHexString();
    const notificationId = new Types.ObjectId().toHexString();
    const claimed = {
      _id: new Types.ObjectId(notificationId),
      userId: new Types.ObjectId(userId),
      monitorId: new Types.ObjectId(),
      deliveryStatus: 'sending',
      attempts: 1,
      monitorTitle: 'Monitor',
      title: 'Title',
      body: 'Body',
    };
    const updateOne = jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    });
    const notificationModel = {
      findById: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            ...claimed,
            deliveryStatus: 'pending',
            attempts: 0,
          }),
        }),
      }),
      findOneAndUpdate: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue(claimed),
        }),
      }),
      updateOne,
    };
    const userModel = {
      findById: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue({ locale: 'en' }),
          }),
        }),
      }),
    };
    const devices = {
      findPushTargets: jest.fn().mockRejectedValue(new Error('device_lookup_failed')),
    };
    const loggerService = {
      createLogger: jest.fn().mockReturnValue({
        debug: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        log: jest.fn(),
      }),
    };
    const service = new PushNotificationService(
      notificationModel as never,
      userModel as never,
      devices as never,
      { isReady: false } as never,
      { get: jest.fn().mockReturnValue(undefined) } as never,
      { t: jest.fn((key: string) => key) } as never,
      loggerService as never,
    );

    await expect(
      service.sendAlertPush({ userId, notificationId }),
    ).rejects.toThrow('device_lookup_failed');

    expect(updateOne).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: new Types.ObjectId(notificationId),
        deliveryStatus: 'sending',
        sendingAt: expect.any(Date),
      }),
      {
        $set: {
          deliveryStatus: 'failed',
          sendingAt: null,
          lastError: 'device_lookup_failed',
        },
      },
    );
  });

  it('skips inbox-only notifications instead of claiming a send_push lease', async () => {
    const userId = new Types.ObjectId().toHexString();
    const notificationId = new Types.ObjectId().toHexString();
    const findOneAndUpdate = jest.fn();
    const notificationModel = {
      findById: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: new Types.ObjectId(notificationId),
            userId: new Types.ObjectId(userId),
            deliveryStatus: 'inbox',
          }),
        }),
      }),
      findOneAndUpdate,
    };
    const userModel = {
      findById: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue({ locale: 'en' }),
          }),
        }),
      }),
    };
    const loggerService = {
      createLogger: jest.fn().mockReturnValue({
        debug: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        log: jest.fn(),
      }),
    };
    const service = new PushNotificationService(
      notificationModel as never,
      userModel as never,
      { findPushTargets: jest.fn() } as never,
      { isReady: false } as never,
      { get: jest.fn().mockReturnValue(undefined) } as never,
      { t: jest.fn((key: string) => key) } as never,
      loggerService as never,
    );

    const result = await service.sendAlertPush({ userId, notificationId });
    expect(result).toEqual({ skipped: true, reason: 'inbox_only' });
    expect(findOneAndUpdate).not.toHaveBeenCalled();
  });
});
