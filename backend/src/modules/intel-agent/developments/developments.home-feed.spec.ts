jest.mock('bcrypt', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
  genSalt: jest.fn(),
}));

import { Types } from 'mongoose';
import { DevelopmentsService } from './developments.service';
import {
  decodeHomeFeedCursor,
  encodeHomeFeedCursor,
  HomeFeedController,
  toHomeFeedItem,
} from './home-feed.controller';

describe('DevelopmentsService.listForUserHomeFeed', () => {
  const i18n = { t: (k: string) => k };

  it('returns [] when no valid monitor ids', async () => {
    const aggregate = jest.fn();
    const svc = new DevelopmentsService(
      { aggregate } as never,
      { aggregate: jest.fn() } as never,
      i18n as never,
    );
    await expect(svc.listForUserHomeFeed(['nope', ''], 2160)).resolves.toEqual([]);
    expect(aggregate).not.toHaveBeenCalled();
  });

  it('filters by activityAt, sorts desc, fetches limit+1 for hasMore', async () => {
    const monitorA = new Types.ObjectId();
    const id = new Types.ObjectId();
    const aggregate = jest.fn((_pipeline: Array<Record<string, unknown>>) => ({
      exec: jest.fn().mockResolvedValue([
        {
          _id: id,
          monitorId: monitorA,
          title: 'crossing',
          summary: 'secret',
          occurredAt: new Date('2026-08-28T04:00:00Z'),
          timelineAt: new Date('2026-08-20T00:00:00Z'),
          lastMeaningfulAt: new Date('2026-08-28T10:00:00Z'),
        },
      ]),
    }));
    const svc = new DevelopmentsService(
      { aggregate } as never,
      { aggregate: jest.fn() } as never,
      i18n as never,
    );
    const out = await svc.listForUserHomeFeed([String(monitorA)], 2160, { limit: 20 });
    expect(out).toHaveLength(1);
    const pipeline = aggregate.mock.calls[0][0] as Array<Record<string, unknown>>;
    const limit = pipeline.find((s) => Boolean(s.$limit)) as { $limit: number };
    expect(limit.$limit).toBe(21);
    const sort = pipeline.find((s) => Boolean(s.$sort)) as { $sort: { _activityAt: number } };
    expect(sort.$sort._activityAt).toBe(-1);
    const addFields = pipeline.find((s) => Boolean(s.$addFields)) as {
      $addFields: { _activityAt: unknown };
    };
    expect(addFields.$addFields._activityAt).toEqual({
      $max: ['$lastMeaningfulAt', '$occurredAt', '$timelineAt'],
    });
  });

  it('applies cursor as activityAt/_id upper bound', async () => {
    const monitorA = new Types.ObjectId();
    const cursorId = new Types.ObjectId();
    const aggregate = jest.fn((_pipeline: Array<Record<string, unknown>>) => ({
      exec: jest.fn().mockResolvedValue([]),
    }));
    const svc = new DevelopmentsService(
      { aggregate } as never,
      { aggregate: jest.fn() } as never,
      i18n as never,
    );
    await svc.listForUserHomeFeed([String(monitorA)], 2160, {
      limit: 10,
      cursorActivityAt: new Date('2026-08-20T00:00:00.000Z'),
      cursorId: String(cursorId),
    });
    const pipeline = aggregate.mock.calls[0][0] as Array<Record<string, unknown>>;
    const matches = pipeline.filter((s) => Boolean(s.$match)) as Array<{
      $match: Record<string, unknown>;
    }>;
    expect(matches.length).toBeGreaterThanOrEqual(2);
    expect(matches[1].$match).toMatchObject({
      $and: expect.any(Array),
    });
  });
});

describe('home feed cursor codec', () => {
  it('round-trips activityAt and id', () => {
    const id = new Types.ObjectId().toHexString();
    const encoded = encodeHomeFeedCursor('2026-08-20T00:00:00.000Z', id);
    expect(decodeHomeFeedCursor(encoded)).toEqual({
      activityAt: '2026-08-20T00:00:00.000Z',
      id,
    });
  });
});

describe('toHomeFeedItem', () => {
  it('builds the home card payload with subscribed flag', () => {
    const item = {
      id: 'dev_1',
      monitorId: 'mon_1',
      title: 't',
      summary: 'nope',
      whyItMatters: 'why',
      watchNext: 'next',
      structuredFact: null,
      type: 'new_fact',
      severity: 'high',
      evidenceItemIds: ['507f1f77bcf86cd799439011', '507f1f77bcf86cd799439012'],
      occurredAt: '2026-08-20T00:00:00.000Z',
      timelineAt: '2026-08-20T00:00:00.000Z',
      lastMeaningfulAt: '2026-08-28T04:00:00.000Z',
      sourcePreviews: [{ sourceId: 's1', displayName: 'A', avatarUrl: null }],
      primarySourceDisplayName: '路透',
      primarySourceAvatarUrl: 'https://example.com/a.png',
      primaryEvidence: {
        feedItemId: '507f1f77bcf86cd799439011',
        title: '证据标题',
        link: 'https://example.com/story',
      },
    };
    const slim = toHomeFeedItem(item as never, { title: '霍尔木兹', coverImageUrl: null }, true, false);
    expect(slim.subscribed).toBe(false);
    expect(slim.timelineAt).toBe('2026-08-20T00:00:00.000Z');
    expect(slim.lastMeaningfulAt).toBe('2026-08-28T04:00:00.000Z');
    expect(slim.timePrecision).toBe('instant');
    expect(slim.primarySourceDisplayName).toBe('路透');
    expect(slim.primarySourceAvatarUrl).toBe('https://example.com/a.png');
    expect(slim.primaryEvidence).toEqual({
      feedItemId: '507f1f77bcf86cd799439011',
      title: '证据标题',
      link: 'https://example.com/story',
    });
    expect(slim.evidenceCount).toBe(2);
    expect(slim.evidenceItemIds).toEqual([
      '507f1f77bcf86cd799439011',
      '507f1f77bcf86cd799439012',
    ]);
    expect(slim.evidenceImages).toEqual([]);
  });

  it('passes through evidenceImages capped at three', () => {
    const item = {
      id: 'dev_2',
      monitorId: 'mon_1',
      title: 't',
      summary: 's',
      whyItMatters: '',
      watchNext: '',
      structuredFact: null,
      type: 'new_fact',
      severity: 'medium',
      evidenceItemIds: ['a'],
      occurredAt: '2026-08-20T00:00:00.000Z',
      timelineAt: '2026-08-20T00:00:00.000Z',
      lastMeaningfulAt: null,
      sourcePreviews: [],
      evidenceImages: [
        { feedItemId: '1', url: 'https://cdn.example/1.jpg' },
        { feedItemId: '2', url: 'https://cdn.example/2.jpg' },
        { feedItemId: '3', url: 'https://cdn.example/3.jpg' },
        { feedItemId: '4', url: 'https://cdn.example/4.jpg' },
      ],
    };
    const slim = toHomeFeedItem(item as never, { title: 't', coverImageUrl: null }, false, true);
    expect(slim.evidenceImages).toHaveLength(3);
  });
});

describe('HomeFeedController', () => {
  function buildCtrl(opts: {
    listReadableMetaForUser?: jest.Mock;
    listOfficialReadyMetaForViewer?: jest.Mock;
    listForUserHomeFeed?: jest.Mock;
    localizeDevelopments?: jest.Mock;
    getCursorsForUser?: jest.Mock;
    markHomeVisit?: jest.Mock;
  }) {
    const listReadableMetaForUser =
      opts.listReadableMetaForUser ??
      jest.fn().mockResolvedValue([
        { id: 'm1', title: '霍尔木兹', coverImageUrl: null, sourceIds: [], sourceCount: 0 },
      ]);
    const listOfficialReadyMetaForViewer =
      opts.listOfficialReadyMetaForViewer ??
      jest.fn().mockResolvedValue([
        { id: 'm1', title: '霍尔木兹', coverImageUrl: null, subscribed: true },
        { id: 'm2', title: '官方 B', coverImageUrl: null, subscribed: false },
      ]);
    const listForUserHomeFeed = opts.listForUserHomeFeed ?? jest.fn().mockResolvedValue([]);
    const localizeDevelopments = opts.localizeDevelopments ?? jest.fn().mockResolvedValue([]);
    const getCursorsForUser = opts.getCursorsForUser ?? jest.fn().mockResolvedValue(new Map());
    const markHomeVisit = opts.markHomeVisit ?? jest.fn().mockResolvedValue(undefined);
    const buildDutyReportForMonitors = jest.fn().mockResolvedValue(null);
    const ctrl = new HomeFeedController(
      { listForUserHomeFeed } as never,
      { localizeDevelopments } as never,
      { enqueueMissingForViewer: jest.fn().mockResolvedValue(undefined) } as never,
      { getLocaleOrDefault: jest.fn().mockResolvedValue('zh-CN') } as never,
      {
        listReadableMetaForUser,
        listOfficialReadyMetaForViewer,
        buildDutyReportForMonitors,
      } as never,
      { getCursorsForUser, markHomeVisit } as never,
      { getCached: () => ({ app: { defaultLocale: 'en', defaultTimezone: 'Asia/Shanghai' } }) } as never,
      { buildForUser: jest.fn() } as never,
    );
    return { ctrl, listForUserHomeFeed, markHomeVisit, localizeDevelopments, buildDutyReportForMonitors };
  }

  const authed = { userId: 'user_1', role: 'user' as const, locale: 'zh-CN' };

  function row(id: string, monitorId = 'm1') {
    return {
      id,
      monitorId,
      type: 'new_fact',
      severity: 'medium',
      title: id,
      summary: 's',
      whyItMatters: '',
      watchNext: '',
      structuredFact: null,
      evidenceItemIds: [],
      occurredAt: '2026-08-20T00:00:00.000Z',
      timelineAt: '2026-08-20T00:00:00.000Z',
      lastMeaningfulAt: '2026-08-20T00:00:00.000Z',
      sourcePreviews: [],
    };
  }

  it('returns first page with nextCursor when hasMore', async () => {
    const page = [row('d1'), row('d2'), row('d3')];
    const { ctrl, markHomeVisit, listForUserHomeFeed } = buildCtrl({
      listForUserHomeFeed: jest.fn().mockResolvedValue(page),
      localizeDevelopments: jest.fn().mockImplementation(async (items: unknown[]) => items),
    });

    const out = await ctrl.homeFeed(authed, { limit: 2 } as never, {});

    expect(listForUserHomeFeed).toHaveBeenCalledWith(['m1'], 720, {
      limit: 2,
      cursorActivityAt: undefined,
      cursorId: undefined,
    });
    expect(out.items).toHaveLength(2);
    expect(out.hasMore).toBe(true);
    expect(out.nextCursor).toBe(encodeHomeFeedCursor('2026-08-20T00:00:00.000Z', 'd2'));
    expect(markHomeVisit).toHaveBeenCalled();
  });

  it('skips markHomeVisit on cursor page', async () => {
    const cursor = encodeHomeFeedCursor('2026-08-20T00:00:00.000Z', new Types.ObjectId().toHexString());
    const { ctrl, markHomeVisit, listForUserHomeFeed } = buildCtrl({
      listForUserHomeFeed: jest.fn().mockResolvedValue([row('d9')]),
      localizeDevelopments: jest.fn().mockImplementation(async (items: unknown[]) => items),
    });

    const out = await ctrl.homeFeed(authed, { limit: 20, cursor } as never, {});

    expect(out.hasMore).toBe(false);
    expect(out.nextCursor).toBeNull();
    expect(markHomeVisit).not.toHaveBeenCalled();
    expect(listForUserHomeFeed.mock.calls[0][2].cursorId).toBeTruthy();
  });

  it('recommended tab excludes already-subscribed official monitors', async () => {
    const { ctrl, listForUserHomeFeed, markHomeVisit } = buildCtrl({
      listForUserHomeFeed: jest.fn().mockResolvedValue([row('d2', 'm2')]),
      localizeDevelopments: jest.fn().mockImplementation(async (items: unknown[]) => items),
    });

    const out = await ctrl.homeFeed(authed, { tab: 'recommended', limit: 20 } as never, {});

    expect(listForUserHomeFeed).toHaveBeenCalledWith(['m2'], 720, {
      limit: 20,
      cursorActivityAt: undefined,
      cursorId: undefined,
    });
    expect(out.tab).toBe('recommended');
    expect(out.items).toHaveLength(1);
    expect(out.items[0].monitorId).toBe('m2');
    expect(out.items[0].subscribed).toBe(false);
    expect(out.unreadCount).toBe(0);
    expect(markHomeVisit).not.toHaveBeenCalled();
  });

  it('recommended tab returns empty when all official topics are subscribed', async () => {
    const { ctrl, listForUserHomeFeed } = buildCtrl({
      listOfficialReadyMetaForViewer: jest.fn().mockResolvedValue([
        { id: 'm1', title: '霍尔木兹', coverImageUrl: null, subscribed: true },
        { id: 'm2', title: '官方 B', coverImageUrl: null, subscribed: true },
      ]),
    });

    const out = await ctrl.homeFeed(authed, { tab: 'recommended' } as never, {});

    expect(listForUserHomeFeed).not.toHaveBeenCalled();
    expect(out.items).toEqual([]);
    expect(out.hasMore).toBe(false);
    expect(out.nextCursor).toBeNull();
  });

  it('guest subscribed tab returns empty without reading private monitors', async () => {
    const listReadableMetaForUser = jest.fn();
    const enqueueMissingForViewer = jest.fn();
    const ctrl = new HomeFeedController(
      { listForUserHomeFeed: jest.fn() } as never,
      { localizeDevelopments: jest.fn() } as never,
      { enqueueMissingForViewer } as never,
      { getLocaleOrDefault: jest.fn() } as never,
      { listReadableMetaForUser, listOfficialReadyMetaForViewer: jest.fn() } as never,
      { getCursorsForUser: jest.fn(), markHomeVisit: jest.fn() } as never,
      { getCached: () => ({ app: { defaultLocale: 'en', defaultTimezone: 'Asia/Shanghai' } }) } as never,
      { buildForUser: jest.fn() } as never,
    );
    const out = await ctrl.homeFeed(null, { tab: 'subscribed' } as never, {});
    expect(out.items).toEqual([]);
    expect(out.readableMonitorCount).toBe(0);
    expect(listReadableMetaForUser).not.toHaveBeenCalled();
    expect(enqueueMissingForViewer).not.toHaveBeenCalled();
  });

  it('guest recommended does not enqueue localize jobs', async () => {
    const enqueueMissingForViewer = jest.fn().mockResolvedValue(undefined);
    const listOfficialReadyMetaForViewer = jest.fn().mockResolvedValue([
      { id: 'm2', title: '官方 B', coverImageUrl: null, subscribed: false },
    ]);
    const localizeDevelopments = jest
      .fn()
      .mockImplementation(async (items: unknown[]) => items);
    const ctrl = new HomeFeedController(
      {
        listForUserHomeFeed: jest.fn().mockResolvedValue([
          {
            id: 'd2',
            monitorId: 'm2',
            type: 'new_fact',
            severity: 'medium',
            title: 'd2',
            summary: 's',
            whyItMatters: '',
            watchNext: '',
            structuredFact: null,
            evidenceItemIds: [],
            occurredAt: '2026-08-20T00:00:00.000Z',
            timelineAt: '2026-08-20T00:00:00.000Z',
            lastMeaningfulAt: '2026-08-20T00:00:00.000Z',
            sourcePreviews: [],
          },
        ]),
      } as never,
      { localizeDevelopments } as never,
      { enqueueMissingForViewer } as never,
      { getLocaleOrDefault: jest.fn() } as never,
      { listReadableMetaForUser: jest.fn(), listOfficialReadyMetaForViewer } as never,
      { getCursorsForUser: jest.fn(), markHomeVisit: jest.fn() } as never,
      { getCached: () => ({ app: { defaultLocale: 'en', defaultTimezone: 'Asia/Shanghai' } }) } as never,
      { buildForUser: jest.fn() } as never,
    );
    const out = await ctrl.homeFeed(null, { tab: 'recommended', limit: 20 } as never, {
      'x-lang': 'zh-CN',
    });
    expect(out.items).toHaveLength(1);
    expect(enqueueMissingForViewer).not.toHaveBeenCalled();
  });
});
