jest.mock('bcrypt', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
  genSalt: jest.fn(),
}));

import { Types } from 'mongoose';
import { MonitorsService } from './monitors.service';

describe('MonitorsService.listOfficialCatalog', () => {
  it('returns ready official monitors with subscribed flags', async () => {
    const midA = new Types.ObjectId();
    const midB = new Types.ObjectId();
    const ownerId = new Types.ObjectId();
    const userId = new Types.ObjectId().toString();
    const sort = jest.fn().mockReturnThis();
    const monitorModel = {
      find: jest.fn().mockReturnValue({
        sort,
        select: jest.fn().mockReturnThis(),
        lean: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue([
          {
            _id: midA,
            userId: ownerId,
            title: 'fallback',
            titleI18n: { en: 'Trump', 'zh-CN': '特朗普' },
            description: 'd1-en',
            descriptionI18n: { en: 'd1-en', 'zh-CN': '中文说明' },
            topicPrompt: 't1',
            sourceIds: [new Types.ObjectId()],
            createStatus: 'ready',
            isOfficial: true,
          },
          {
            _id: midB,
            userId: ownerId,
            title: 'Other',
            titleI18n: {},
            description: '',
            topicPrompt: 't2',
            sourceIds: [],
            createStatus: 'ready',
            isOfficial: true,
          },
        ]),
      }),
    };
    const subscriptions = {
      listByUser: jest.fn().mockResolvedValue([
        {
          monitorId: String(midA),
          userId,
          createdAt: new Date('2026-08-01T00:00:00.000Z'),
          muted: false,
        },
      ]),
    };
    const userPreferences = {
      getLocaleOrDefault: jest.fn().mockResolvedValue('zh-CN'),
      getTimeZoneOrDefault: jest.fn().mockResolvedValue('Asia/Shanghai'),
    };
    const alertMetrics = {
      listAlertsInWindow: jest.fn().mockImplementation(async (id: string) => {
        if (id === String(midA)) {
          return [{ publishedAt: new Date('2026-08-01T01:00:00.000Z') }];
        }
        return [];
      }),
      countDevelopmentsInWindow: jest.fn().mockResolvedValue(0),
      latestDevelopmentActivityMs: jest.fn().mockResolvedValue(0),
      computeMetricsFromAlerts: jest.fn().mockImplementation((alerts: unknown[]) => {
        if (alerts.length) {
          return {
            heatIndex: 72,
            newLast24h: 3,
            totalInWindow: 3,
            lastActivityAt: '2026-08-01T01:00:00.000Z',
            trend: [],
          };
        }
        return {
          heatIndex: 0,
          newLast24h: 0,
          totalInWindow: 0,
          lastActivityAt: null,
          trend: [],
        };
      }),
    };
    const loggerService = {
      createLogger: () => ({
        debug: jest.fn(),
        warn: jest.fn(),
        log: jest.fn(),
        error: jest.fn(),
      }),
    };
    const developments = {
      listForMonitor: jest.fn().mockImplementation(async (id: string) => {
        if (id === String(midA)) {
          return {
            items: [
              {
                id: 'dev-a1',
                title: '进展 A1',
                occurredAt: '2026-08-02T10:00:00.000Z',
                timelineAt: '2026-08-02T10:00:00.000Z',
                timePrecision: 'instant',
              },
              {
                id: 'dev-a2',
                title: '进展 A2',
                occurredAt: '2026-08-01T08:00:00.000Z',
                timelineAt: '2026-08-01T08:00:00.000Z',
                timePrecision: 'day',
              },
            ],
            total: 2,
          };
        }
        return { items: [], total: 0 };
      }),
    };
    const developmentLocalization = {
      localizeDevelopments: jest
        .fn()
        .mockImplementation(async (items: Array<{ id: string; title: string }>) => items),
    };

    const service = Object.create(MonitorsService.prototype) as MonitorsService;
    Object.assign(service, {
      monitorModel,
      subscriptions,
      userPreferences,
      alertMetrics,
      developments,
      developmentLocalization,
      logger: loggerService.createLogger(),
      defaultRecentHours: () => 720,
      officialCatalogBaseCache: new Map(),
      officialCatalogInflight: new Map(),
      officialReadyMetaCache: new Map(),
      platform: () => ({ app: { defaultLocale: 'en', defaultTimezone: 'Asia/Shanghai' } }),
    });

    const rows = await service.listOfficialCatalog(userId);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      id: String(midA),
      title: '特朗普',
      description: '中文说明',
      subscribed: true,
      sourceCount: 1,
      heatIndex: 72,
      newLast24h: 3,
      recentDevelopments: [
        {
          id: 'dev-a1',
          title: '进展 A1',
          timelineAt: '2026-08-02T10:00:00.000Z',
          timePrecision: 'instant',
        },
        {
          id: 'dev-a2',
          title: '进展 A2',
          timelineAt: '2026-08-01T08:00:00.000Z',
          timePrecision: 'day',
        },
      ],
    });
    expect(rows[1]).toMatchObject({
      id: String(midB),
      title: 'Other',
      subscribed: false,
      sourceCount: 0,
      heatIndex: 0,
      newLast24h: 0,
      recentDevelopments: [],
    });
    expect(monitorModel.find).toHaveBeenCalledWith({
      isOfficial: true,
      deletedAt: null,
      pausedAt: null,
      createStatus: 'ready',
    });
    expect(sort).toHaveBeenCalledWith({ displayOrder: 1, createdAt: -1 });

    // Second call should hit 1h cache, no Mongo find
    monitorModel.find.mockClear();
    const cached = await service.listOfficialCatalog(userId);
    expect(cached).toHaveLength(2);
    expect(monitorModel.find).not.toHaveBeenCalled();

    // Different visitor timezones still hit same locale bucket
    monitorModel.find.mockClear();
    await service.listOfficialCatalog(null, 'zh-CN');
    expect(monitorModel.find).not.toHaveBeenCalled();

    // Guest: skip subscription query
    subscriptions.listByUser.mockClear();
    const guestRows = await service.listOfficialCatalog(null, 'zh-CN');
    expect(guestRows.every((r) => r.subscribed === false)).toBe(true);
    expect(subscriptions.listByUser).not.toHaveBeenCalled();
  });
});
