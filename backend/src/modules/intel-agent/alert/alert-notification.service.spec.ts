import { Types } from 'mongoose';
import { AlertNotificationService } from './alert-notification.service';

describe('AlertNotificationService.notifyFromAlert', () => {
  const alertId = new Types.ObjectId();
  const monitorId = new Types.ObjectId();
  const userId = new Types.ObjectId();

  function buildAlert(overrides: Record<string, unknown> = {}) {
    return {
      _id: alertId,
      monitorId,
      userId,
      feedItemId: null,
      clusterId: null,
      notified: false,
      notificationMode: 'realtime',
      suppressReason: '',
      dedupeKey: `${monitorId}:${userId}:c`,
      developmentTitle: 'Card title',
      developmentSummary: 'Card summary',
      translatedQuote: '',
      quote: 'quote',
      ...overrides,
    };
  }

  function buildService(opts?: { create?: jest.Mock; refresh?: jest.Mock; markNotified?: jest.Mock }) {
    const notifications = {
      createFromAlert: opts?.create ?? jest.fn().mockResolvedValue({ _id: new Types.ObjectId() }),
      refreshFromAlertAndPush: opts?.refresh ?? jest.fn().mockResolvedValue(true),
    };
    const alerts = {
      markNotified: opts?.markNotified ?? jest.fn().mockResolvedValue(undefined),
    };
    const feedItemModel = {
      findById: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }),
        }),
      }),
    };
    const userPreferences = {
      getLocaleOrDefault: jest.fn().mockResolvedValue('zh-CN'),
    };
    const developmentsLocalize = {
      localizeDevelopments: jest.fn().mockImplementation(async (items: Array<{ title: string; summary: string }>) => items),
    };
    const loggerService = {
      createLogger: () => ({
        debug: jest.fn(),
        warn: jest.fn(),
        log: jest.fn(),
        error: jest.fn(),
      }),
    };
    const service = new AlertNotificationService(
      alerts as never,
      notifications as never,
      feedItemModel as never,
      userPreferences as never,
      developmentsLocalize as never,
      loggerService as never,
    );
    return { service, notifications, alerts };
  }

  it('creates inbox without push on first notify when enqueuePush is false', async () => {
    const { service, notifications, alerts } = buildService();
    const result = await service.notifyFromAlert({
      alert: buildAlert() as never,
      monitorTitle: 'Tesla',
      enqueuePush: false,
    });
    expect(result).toBe('notified');
    expect(notifications.createFromAlert).toHaveBeenCalledWith(
      expect.objectContaining({ enqueuePush: false }),
    );
    expect(notifications.refreshFromAlertAndPush).not.toHaveBeenCalled();
    expect(alerts.markNotified).toHaveBeenCalled();
  });

  it('links a development notification to the topic progress deep link', async () => {
    const { service, notifications } = buildService();
    const developmentId = new Types.ObjectId();

    await service.notifyFromAlert({
      alert: buildAlert({ developmentId }) as never,
      monitorTitle: 'Tesla',
      enqueuePush: false,
    });

    expect(notifications.createFromAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        link: `/app/topics/${monitorId}?developmentId=${developmentId}`,
      }),
    );
  });

  it('skips already notified when not pushing again', async () => {
    const { service, notifications } = buildService();
    const result = await service.notifyFromAlert({
      alert: buildAlert({ notified: true }) as never,
      monitorTitle: 'Tesla',
      enqueuePush: false,
    });
    expect(result).toBe('already_notified');
    expect(notifications.createFromAlert).not.toHaveBeenCalled();
    expect(notifications.refreshFromAlertAndPush).not.toHaveBeenCalled();
  });

  it('refreshes existing inbox and re-pushes when already notified', async () => {
    const { service, notifications, alerts } = buildService();
    const result = await service.notifyFromAlert({
      alert: buildAlert({ notified: true }) as never,
      monitorTitle: 'Tesla',
      enqueuePush: true,
    });
    expect(result).toBe('notified');
    expect(notifications.createFromAlert).not.toHaveBeenCalled();
    expect(notifications.refreshFromAlertAndPush).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Card title',
        body: 'Card summary',
      }),
    );
    expect(alerts.markNotified).not.toHaveBeenCalled();
  });
});
