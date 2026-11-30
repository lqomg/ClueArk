import { Types } from 'mongoose';
import { MonitorsService } from './monitors.service';

describe('MonitorsService.buildListPreviews', () => {
  it('slims latest development and pairs alert quotes by monitor order', async () => {
    const monitorId = new Types.ObjectId().toHexString();
    const item = {
      id: 'dev_1',
      monitorId,
      title: 'Crossing',
      summary: 'Secret',
      lastMeaningfulAt: '2026-08-28T04:00:00.000Z',
      timelineAt: '2026-08-20T00:00:00.000Z',
      occurredAt: '2026-08-20T00:00:00.000Z',
      createdAt: '2026-08-20T00:00:00.000Z',
      primarySourceDisplayName: 'Reuters',
      primarySourceAvatarUrl: null,
      sourcePreviews: [
        { sourceId: 's1', displayName: 'A', avatarUrl: null },
        { sourceId: 's2', displayName: 'B', avatarUrl: null },
        { sourceId: 's3', displayName: 'C', avatarUrl: null },
        { sourceId: 's4', displayName: 'D', avatarUrl: null },
      ],
    };
    const listLatestPerMonitor = jest.fn().mockResolvedValue(new Map([[monitorId, item]]));
    const localizeDevelopments = jest.fn().mockImplementation(async (items: unknown[]) => items);
    const service = Object.create(MonitorsService.prototype) as MonitorsService;
    Object.assign(service, {
      developments: { listLatestPerMonitor },
      developmentLocalization: { localizeDevelopments },
    });

    const out = await (
      service as unknown as {
        buildListPreviews: (
          userId: string,
          locale: string,
          monitorIds: string[],
          recentHours: number,
          alertQuotes: Array<string | null>,
        ) => Promise<Map<string, { development: unknown; alertQuote: string | null }>>;
      }
    ).buildListPreviews('user_1', 'zh-CN', [monitorId], 2160, ['translated quote']);

    expect(listLatestPerMonitor).toHaveBeenCalledWith([monitorId], 2160);
    expect(localizeDevelopments).toHaveBeenCalledWith([item], 'zh-CN', { userId: 'user_1' }, {
      waitForLlm: false,
    });
    expect(out.get(monitorId)).toEqual({
      development: {
        id: 'dev_1',
        title: 'Crossing',
        summary: 'Secret',
        lastMeaningfulAt: '2026-08-28T04:00:00.000Z',
        timelineAt: '2026-08-20T00:00:00.000Z',
        occurredAt: '2026-08-20T00:00:00.000Z',
        createdAt: '2026-08-20T00:00:00.000Z',
        primarySourceDisplayName: 'Reuters',
        primarySourceAvatarUrl: null,
        sourcePreviews: [
          { sourceId: 's1', displayName: 'A', avatarUrl: null },
          { sourceId: 's2', displayName: 'B', avatarUrl: null },
          { sourceId: 's3', displayName: 'C', avatarUrl: null },
        ],
      },
      alertQuote: 'translated quote',
    });
  });

  it('returns null development when the monitor has no latest item', async () => {
    const monitorId = new Types.ObjectId().toHexString();
    const service = Object.create(MonitorsService.prototype) as MonitorsService;
    Object.assign(service, {
      developments: { listLatestPerMonitor: jest.fn().mockResolvedValue(new Map()) },
      developmentLocalization: { localizeDevelopments: jest.fn() },
    });
    const out = await (
      service as unknown as {
        buildListPreviews: (
          userId: string,
          locale: string,
          monitorIds: string[],
          recentHours: number,
          alertQuotes: Array<string | null>,
        ) => Promise<Map<string, { development: unknown; alertQuote: string | null }>>;
      }
    ).buildListPreviews('user_1', 'en', [monitorId], 24, [null]);
    expect(out.get(monitorId)).toEqual({ development: null, alertQuote: null });
  });
});
