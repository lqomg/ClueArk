import { DevelopmentsService } from './developments.service';
import { Types } from 'mongoose';

describe('DevelopmentsService.hydrateLastMeaningfulAt via listForMonitor', () => {
  const i18n = { t: (k: string) => k };
  const monitorId = new Types.ObjectId();
  const oldDevId = new Types.ObjectId();
  const newDevId = new Types.ObjectId();

  it('fills missing lastMeaningfulAt from max realtime alert publishedAt', async () => {
    const developmentModel = {
      countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(2) }),
      find: jest.fn().mockReturnValue({
        sort: () => ({
          skip: () => ({
            limit: () => ({
              lean: () => ({
                exec: jest.fn().mockResolvedValue([
                  {
                    _id: oldDevId,
                    monitorId,
                    title: 'old',
                    summary: 'legacy',
                    occurredAt: new Date('2026-08-14T07:35:13Z'),
                    timelineAt: new Date('2026-08-14T07:35:13Z'),
                  },
                  {
                    _id: newDevId,
                    monitorId,
                    title: 'new',
                    summary: 'stored',
                    occurredAt: new Date('2026-08-10T00:00:00Z'),
                    timelineAt: new Date('2026-08-10T00:00:00Z'),
                    lastMeaningfulAt: new Date('2026-08-19T08:00:00Z'),
                  },
                ]),
              }),
            }),
          }),
        }),
      }),
    };
    const aggregate = jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue([
        { _id: oldDevId, lastAt: new Date('2026-08-20T21:17:10Z') },
      ]),
    });
    const svc = new DevelopmentsService(
      developmentModel as never,
      { aggregate } as never,
      i18n as never,
    );

    const out = await svc.listForMonitor(String(monitorId), { page: 1, pageSize: 20 });

    expect(out.items[0].lastMeaningfulAt).toBe('2026-08-20T21:17:10.000Z');
    expect(out.items[1].lastMeaningfulAt).toBe('2026-08-19T08:00:00.000Z');
    expect(aggregate).toHaveBeenCalled();
    const match = aggregate.mock.calls[0][0][0].$match;
    expect(match.notificationMode).toEqual({ $ne: 'historical_backfill' });
  });

  it('skips alert lookup when every card already has lastMeaningfulAt', async () => {
    const developmentModel = {
      countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(1) }),
      find: jest.fn().mockReturnValue({
        sort: () => ({
          skip: () => ({
            limit: () => ({
              lean: () => ({
                exec: jest.fn().mockResolvedValue([
                  {
                    _id: newDevId,
                    monitorId,
                    title: 'new',
                    summary: 'stored',
                    lastMeaningfulAt: new Date('2026-08-19T08:00:00Z'),
                    occurredAt: new Date('2026-08-10T00:00:00Z'),
                    timelineAt: new Date('2026-08-10T00:00:00Z'),
                  },
                ]),
              }),
            }),
          }),
        }),
      }),
    };
    const aggregate = jest.fn();
    const svc = new DevelopmentsService(
      developmentModel as never,
      { aggregate } as never,
      i18n as never,
    );

    await svc.listForMonitor(String(monitorId), { page: 1, pageSize: 20 });
    expect(aggregate).not.toHaveBeenCalled();
  });
});

describe('DevelopmentsService.hydratePrimarySources via listForMonitor', () => {
  const i18n = { t: (k: string) => k };
  const monitorId = new Types.ObjectId();
  const feedId = new Types.ObjectId();
  const sourceId = new Types.ObjectId();
  const devId = new Types.ObjectId();

  it('fills primary source name and avatar from the primary evidence item', async () => {
    const developmentModel = {
      countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(1) }),
      find: jest.fn().mockReturnValue({
        sort: () => ({
          skip: () => ({
            limit: () => ({
              lean: () => ({
                exec: jest.fn().mockResolvedValue([
                  {
                    _id: devId,
                    monitorId,
                    title: 't',
                    summary: 's',
                    evidenceItemIds: [feedId],
                    primaryEvidenceItemId: feedId,
                    occurredAt: new Date('2026-08-10T00:00:00Z'),
                    timelineAt: new Date('2026-08-10T00:00:00Z'),
                    lastMeaningfulAt: new Date('2026-08-19T08:00:00Z'),
                  },
                ]),
              }),
            }),
          }),
        }),
      }),
    };
    const feedItemModel = {
      find: jest.fn().mockReturnValue({
        select: () => ({
          lean: () => ({
            exec: jest.fn().mockResolvedValue([
              {
                _id: feedId,
                sourceId,
                title: '关税讲话原文',
                link: 'https://example.com/speech',
              },
            ]),
          }),
        }),
      }),
    };
    const sourceModel = {
      find: jest.fn().mockReturnValue({
        select: () => ({
          lean: () => ({
            exec: jest.fn().mockResolvedValue([
              { _id: sourceId, displayName: '路透社', avatarKey: 'avatars/reuters.png' },
            ]),
          }),
        }),
      }),
    };
    const storage = {
      isEnabled: () => true,
      publicUrl: (key: string) => `https://cdn.example/${key}`,
    };
    const svc = new DevelopmentsService(
      developmentModel as never,
      { aggregate: jest.fn() } as never,
      i18n as never,
      feedItemModel as never,
      sourceModel as never,
      storage as never,
    );

    const out = await svc.listForMonitor(String(monitorId), { page: 1, pageSize: 20 });
    expect(out.items[0].primarySourceDisplayName).toBe('路透社');
    expect(out.items[0].primarySourceAvatarUrl).toBe('https://cdn.example/avatars/reuters.png');
    expect(out.items[0].sourcePreviews).toEqual([
      {
        sourceId: String(sourceId),
        displayName: '路透社',
        avatarUrl: 'https://cdn.example/avatars/reuters.png',
      },
    ]);
    expect(out.items[0].primaryEvidence).toEqual({
      feedItemId: String(feedId),
      title: '关税讲话原文',
      link: 'https://example.com/speech',
    });
  });

  it('drops non-http primary evidence links', async () => {
    const developmentModel = {
      countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(1) }),
      find: jest.fn().mockReturnValue({
        sort: () => ({
          skip: () => ({
            limit: () => ({
              lean: () => ({
                exec: jest.fn().mockResolvedValue([
                  {
                    _id: devId,
                    monitorId,
                    title: 't',
                    summary: 's',
                    evidenceItemIds: [feedId],
                    primaryEvidenceItemId: feedId,
                    occurredAt: new Date('2026-08-10T00:00:00Z'),
                    timelineAt: new Date('2026-08-10T00:00:00Z'),
                    lastMeaningfulAt: new Date('2026-08-19T08:00:00Z'),
                  },
                ]),
              }),
            }),
          }),
        }),
      }),
    };
    const feedItemModel = {
      find: jest.fn().mockReturnValue({
        select: () => ({
          lean: () => ({
            exec: jest.fn().mockResolvedValue([
              { _id: feedId, sourceId, title: '原文', link: 'javascript:alert(1)' },
            ]),
          }),
        }),
      }),
    };
    const sourceModel = {
      find: jest.fn().mockReturnValue({
        select: () => ({
          lean: () => ({
            exec: jest.fn().mockResolvedValue([{ _id: sourceId, displayName: '路透社', avatarKey: null }]),
          }),
        }),
      }),
    };
    const svc = new DevelopmentsService(
      developmentModel as never,
      { aggregate: jest.fn() } as never,
      i18n as never,
      feedItemModel as never,
      sourceModel as never,
      { isEnabled: () => false, publicUrl: () => null } as never,
    );
    const out = await svc.listForMonitor(String(monitorId), { page: 1, pageSize: 20 });
    expect(out.items[0].primaryEvidence).toEqual({
      feedItemId: String(feedId),
      title: '原文',
      link: '',
    });
  });

  it('dedupes sources and keeps the primary source first', async () => {
    const feedPrimary = new Types.ObjectId();
    const feedOther = new Types.ObjectId();
    const feedDup = new Types.ObjectId();
    const primarySource = new Types.ObjectId();
    const otherSource = new Types.ObjectId();
    const developmentModel = {
      countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(1) }),
      find: jest.fn().mockReturnValue({
        sort: () => ({
          skip: () => ({
            limit: () => ({
              lean: () => ({
                exec: jest.fn().mockResolvedValue([
                  {
                    _id: devId,
                    monitorId,
                    title: 't',
                    summary: 's',
                    evidenceItemIds: [feedOther, feedPrimary, feedDup],
                    primaryEvidenceItemId: feedPrimary,
                    occurredAt: new Date('2026-08-10T00:00:00Z'),
                    timelineAt: new Date('2026-08-10T00:00:00Z'),
                    lastMeaningfulAt: new Date('2026-08-19T08:00:00Z'),
                  },
                ]),
              }),
            }),
          }),
        }),
      }),
    };
    const feedItemModel = {
      find: jest.fn().mockReturnValue({
        select: () => ({
          lean: () => ({
            exec: jest.fn().mockResolvedValue([
              { _id: feedPrimary, sourceId: primarySource },
              { _id: feedOther, sourceId: otherSource },
              { _id: feedDup, sourceId: primarySource },
            ]),
          }),
        }),
      }),
    };
    const sourceModel = {
      find: jest.fn().mockReturnValue({
        select: () => ({
          lean: () => ({
            exec: jest.fn().mockResolvedValue([
              { _id: otherSource, displayName: '彭博', avatarKey: 'avatars/bbg.png' },
              { _id: primarySource, displayName: '路透社', avatarKey: 'avatars/reuters.png' },
            ]),
          }),
        }),
      }),
    };
    const svc = new DevelopmentsService(
      developmentModel as never,
      { aggregate: jest.fn() } as never,
      i18n as never,
      feedItemModel as never,
      sourceModel as never,
      {
        isEnabled: () => true,
        publicUrl: (key: string) => `https://cdn.example/${key}`,
      } as never,
    );

    const out = await svc.listForMonitor(String(monitorId), { page: 1, pageSize: 20 });
    expect(out.items[0].primarySourceDisplayName).toBe('路透社');
    expect(out.items[0].sourcePreviews?.map((row) => row.displayName)).toEqual(['路透社', '彭博']);
  });
});
