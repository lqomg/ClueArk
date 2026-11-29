import { Types } from 'mongoose';
import { AlertFanoutService } from './alert-fanout.service';

describe('AlertFanoutService', () => {
  const monitorId = new Types.ObjectId().toString();
  const ownerUserId = new Types.ObjectId().toString();
  const feedItemId = new Types.ObjectId().toString();
  const sourceId = new Types.ObjectId().toString();
  const clusterId = new Types.ObjectId().toString();
  const subA = new Types.ObjectId().toString();
  const subB = new Types.ObjectId().toString();
  const subMuted = new Types.ObjectId().toString();

  let alertModel: {
    insertMany: jest.Mock;
    find: jest.Mock;
    updateMany: jest.Mock;
    updateOne: jest.Mock;
  };
  let subscriptions: { listByMonitor: jest.Mock };
  let alerts: { createOrGet: jest.Mock };
  let alertNotify: { notifyFromAlert: jest.Mock };
  let alertTranslatedQuote: { ensureAlertTranslatedQuote: jest.Mock };
  let decisions: { record: jest.Mock; attachAlertId: jest.Mock };
  let userPreferences: { getLocaleOrDefault: jest.Mock };
  let translations: { translatePlainText: jest.Mock };
  let service: AlertFanoutService;

  const baseParams = () => ({
    monitorId,
    ownerUserId,
    monitorTitle: 'Official Trump',
    titleI18n: { en: 'Trump', 'zh-CN': '特朗普' },
    feedItemId,
    sourceId,
    clusterId,
    quote: 'Hello world statement',
    authorScreenName: 'realdonaldtrump',
    sourceDisplayName: 'Truth Social',
    itemTitle: 'Statement',
    itemPublishedAt: new Date(Date.now() - 2 * 3600_000),
    itemIngestedAt: new Date(Date.now() - 3600_000),
    requestedNotificationMode: 'realtime' as const,
    reasonCode: 'llm_wake' as const,
    sourceRole: 'primary',
    stages: [],
    llm: null,
    urgency: {
      score: 0.8,
      version: 'v1',
      breakdown: {
        eventImpact: 0.8,
        sourceAuthority: 0.8,
        semanticRelevance: 0.8,
        timeliness: 0.8,
        directSignal: 0.8,
      },
    },
    fanoutSubscribers: true,
    created: true,
    textChanged: false,
  });

  beforeEach(() => {
    alertModel = {
      insertMany: jest.fn().mockResolvedValue([]),
      find: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue([]) }),
      updateMany: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({}) }),
      updateOne: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({}) }),
    };
    subscriptions = { listByMonitor: jest.fn().mockResolvedValue([]) };
    alerts = {
      createOrGet: jest.fn().mockResolvedValue({
        alert: { _id: new Types.ObjectId(), notified: false },
        created: true,
      }),
    };
    alertNotify = { notifyFromAlert: jest.fn().mockResolvedValue('notified') };
    alertTranslatedQuote = {
      ensureAlertTranslatedQuote: jest.fn().mockImplementation(async (alert: {
        translatedQuote?: string;
        quote?: string;
        userId?: { toString(): string } | string;
      }) => {
        if (String(alert.translatedQuote ?? '').trim()) return alert;
        const uid = String(alert.userId ?? '');
        if (uid === subB) {
          alert.translatedQuote = '你好世界声明';
        } else {
          alert.translatedQuote = String(alert.quote ?? '');
        }
        return alert;
      }),
    };
    decisions = {
      record: jest.fn().mockResolvedValue(new Types.ObjectId().toString()),
      attachAlertId: jest.fn().mockResolvedValue(undefined),
    };
    userPreferences = {
      getLocaleOrDefault: jest.fn().mockImplementation(async (uid: string) => {
        if (uid === subB) return 'zh-CN';
        return 'en';
      }),
    };
    translations = {
      translatePlainText: jest.fn().mockResolvedValue({ text: '你好世界声明' }),
    };
    const developments = { attachAlertId: jest.fn().mockResolvedValue(undefined) };
    const loggerService = {
      createLogger: () => ({
        debug: jest.fn(),
        warn: jest.fn(),
        log: jest.fn(),
        error: jest.fn(),
      }),
    };
    service = new AlertFanoutService(
      alertModel as never,
      subscriptions as never,
      alerts as never,
      alertNotify as never,
      alertTranslatedQuote as never,
      decisions as never,
      userPreferences as never,
      translations as never,
      developments as never,
      loggerService as never,
    );
  });

  it('creates canonical only when fanoutSubscribers=false (historical_backfill)', async () => {
    const result = await service.fanoutWake({ ...baseParams(), fanoutSubscribers: false });
    expect(result.alertsCreated).toBe(1);
    expect(alerts.createOrGet).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: ownerUserId,
        suppressReason: 'official_canonical',
        dedupeKey: `${monitorId}:${ownerUserId}:${clusterId}`,
      }),
    );
    expect(decisions.attachAlertId).toHaveBeenCalled();
    expect(subscriptions.listByMonitor).not.toHaveBeenCalled();
    expect(alertNotify.notifyFromAlert).not.toHaveBeenCalled();
  });

  it('fans out and notifies new cards with push', async () => {
    const subCreatedAt = new Date('2026-07-01T00:00:00.000Z');
    subscriptions.listByMonitor.mockResolvedValue([
      { monitorId, userId: subA, createdAt: subCreatedAt, muted: false, pushOnDevelopmentUpdate: false },
      { monitorId, userId: subB, createdAt: subCreatedAt, muted: false, pushOnDevelopmentUpdate: false },
      { monitorId, userId: subMuted, createdAt: subCreatedAt, muted: true, pushOnDevelopmentUpdate: false },
    ]);

    const alertDocs = [subA, subB, subMuted].map((uid) => ({
      _id: new Types.ObjectId(),
      userId: new Types.ObjectId(uid),
      quote: 'Hello world statement',
      translatedQuote: '',
      notified: false,
      suppressReason: uid === subMuted ? 'muted' : '',
    }));
    alertModel.insertMany.mockResolvedValue(alertDocs);
    alertModel.find.mockReturnValue({ exec: jest.fn().mockResolvedValue(alertDocs) });

    const result = await service.fanoutWake(baseParams());
    expect(result.alertsCreated).toBe(1 + 3);
    expect(alertModel.insertMany).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          dedupeKey: `${monitorId}:${subA}:${clusterId}`,
          suppressReason: '',
        }),
      ]),
      { ordered: false },
    );
    expect(translations.translatePlainText).toHaveBeenCalledTimes(1);
    expect(alertNotify.notifyFromAlert).toHaveBeenCalledTimes(2);
    expect(alertNotify.notifyFromAlert).toHaveBeenCalledWith(
      expect.objectContaining({ enqueuePush: true }),
    );
  });

  it('does not notify on evidence-only upsert', async () => {
    subscriptions.listByMonitor.mockResolvedValue([
      {
        monitorId,
        userId: subA,
        createdAt: new Date('2026-07-01T00:00:00.000Z'),
        muted: false,
        pushOnDevelopmentUpdate: false,
      },
    ]);
    const alertDoc = {
      _id: new Types.ObjectId(),
      userId: new Types.ObjectId(subA),
      translatedQuote: 'x',
      notified: false,
      suppressReason: '',
    };
    alertModel.insertMany.mockResolvedValue([alertDoc]);
    alertModel.find.mockReturnValue({ exec: jest.fn().mockResolvedValue([alertDoc]) });

    await service.fanoutWake({
      ...baseParams(),
      created: false,
      textChanged: false,
    });

    expect(alertNotify.notifyFromAlert).not.toHaveBeenCalled();
  });

  it('pushes upsert only for subscribers who opted in', async () => {
    const subCreatedAt = new Date('2026-07-01T00:00:00.000Z');
    subscriptions.listByMonitor.mockResolvedValue([
      { monitorId, userId: subA, createdAt: subCreatedAt, muted: false, pushOnDevelopmentUpdate: false },
      { monitorId, userId: subB, createdAt: subCreatedAt, muted: false, pushOnDevelopmentUpdate: true },
    ]);
    const alertDocs = [subA, subB].map((uid) => ({
      _id: new Types.ObjectId(),
      userId: new Types.ObjectId(uid),
      quote: 'Hello world statement',
      translatedQuote: 'x',
      notified: uid === subA,
      suppressReason: '',
    }));
    alertModel.insertMany.mockResolvedValue(alertDocs);
    alertModel.find.mockReturnValue({ exec: jest.fn().mockResolvedValue(alertDocs) });

    await service.fanoutWake({
      ...baseParams(),
      created: false,
      textChanged: true,
    });

    expect(alertNotify.notifyFromAlert).toHaveBeenCalledTimes(1);
    const byUser = new Map(
      alertNotify.notifyFromAlert.mock.calls.map((call) => [
        String(call[0].alert.userId),
        call[0].enqueuePush as boolean,
      ]),
    );
    expect(byUser.get(subA)).toBeUndefined();
    expect(byUser.get(subB)).toBe(true);
  });

  it('skips duplicate key conflicts on insertMany without throwing', async () => {
    subscriptions.listByMonitor.mockResolvedValue([
      {
        monitorId,
        userId: subA,
        createdAt: new Date('2026-07-01T00:00:00.000Z'),
        muted: false,
        pushOnDevelopmentUpdate: false,
      },
    ]);
    const err = Object.assign(new Error('E11000 duplicate key'), {
      insertedDocs: [],
      writeErrors: [{ code: 11000 }],
    });
    alertModel.insertMany.mockRejectedValue(err);
    const existing = {
      _id: new Types.ObjectId(),
      userId: new Types.ObjectId(subA),
      translatedQuote: 'already',
      notified: true,
      suppressReason: '',
    };
    alertModel.find.mockReturnValueOnce({ exec: jest.fn().mockResolvedValue([existing]) });

    await expect(
      service.fanoutWake({ ...baseParams(), created: false, textChanged: false }),
    ).resolves.toEqual({ alertsCreated: 1 });
    expect(alertNotify.notifyFromAlert).not.toHaveBeenCalled();
  });
});
