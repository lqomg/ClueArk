import {
  badgeForSeverity,
  colorIndexForMonitorId,
  maxSeverityOf,
  MorningBriefingService,
  normalizeBriefingTimeZone,
} from './morning-briefing.service';
import { startOfLocalDayUtc } from '../../../common/utils/timezone.utils';
import type { DevelopmentListItem } from './developments.service';

function baseDev(
  overrides: Partial<DevelopmentListItem> & { id: string; monitorId: string },
): DevelopmentListItem {
  return {
    id: overrides.id,
    monitorId: overrides.monitorId,
    title: '标题',
    summary: '摘要',
    rationale: '',
    whyItMatters: '',
    watchNext: '',
    structuredFact: null,
    type: 'update',
    severity: 'medium',
    noveltyScore: 0,
    confidence: 0,
    evidenceItemIds: ['e1'],
    clusterIds: [],
    primaryEvidenceItemId: null,
    alertIds: [],
    gateDecisionId: null,
    shouldNotify: false,
    suppressReason: '',
    stateDelta: {
      addedFacts: [],
      changedFacts: [],
      openQuestions: [],
      watchNext: [],
    },
    occurredAt: '2026-11-20T10:00:00.000Z',
    timelineAt: '2026-11-20T10:00:00.000Z',
    timePrecision: 'instant',
    lastMeaningfulAt: '2026-11-20T10:00:00.000Z',
    updates: [],
    locale: 'zh-CN',
    createdAt: '2026-11-20T10:00:00.000Z',
    ...overrides,
  };
}

describe('morning-briefing helpers', () => {
  it('normalizes timezone', () => {
    expect(normalizeBriefingTimeZone('Asia/Shanghai')).toBe('Asia/Shanghai');
    expect(normalizeBriefingTimeZone('nope')).toBe('Asia/Shanghai');
  });

  it('maps severity to badge', () => {
    expect(badgeForSeverity('critical')).toBe('important');
    expect(badgeForSeverity('high')).toBe('high');
    expect(badgeForSeverity('medium')).toBeNull();
    expect(badgeForSeverity('low')).toBeNull();
  });

  it('picks max severity', () => {
    expect(
      maxSeverityOf([
        { severity: 'low' },
        { severity: 'high' },
        { severity: 'medium' },
      ]),
    ).toBe('high');
    expect(maxSeverityOf([{ severity: 'critical' }, { severity: 'high' }])).toBe(
      'critical',
    );
  });

  it('colorIndex is stable in palette', () => {
    const a = colorIndexForMonitorId('507f1f77bcf86cd799439011');
    const b = colorIndexForMonitorId('507f1f77bcf86cd799439011');
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(3);
  });
});

describe('MorningBriefingService', () => {
  function createService(opts: {
    readable?: Array<{ id: string; title: string }>;
    developments?: DevelopmentListItem[];
  }) {
    const listReadableMetaForUser = jest
      .fn()
      .mockResolvedValue(opts.readable ?? []);
    const listForMorningBriefing = jest
      .fn()
      .mockResolvedValue(opts.developments ?? []);
    const localizeDevelopments = jest
      .fn()
      .mockImplementation(async (items: DevelopmentListItem[]) => items);
    const enqueueMissingForViewer = jest.fn().mockResolvedValue(undefined);
    const service = new MorningBriefingService(
      { listForMorningBriefing } as never,
      { localizeDevelopments } as never,
      { enqueueMissingForViewer } as never,
      { listReadableMetaForUser } as never,
    );
    return {
      service,
      listReadableMetaForUser,
      listForMorningBriefing,
      localizeDevelopments,
      enqueueMissingForViewer,
    };
  }

  it('returns empty overview for guest with local_day window', async () => {
    const { service, listReadableMetaForUser } = createService({});
    const out = await service.buildForUser({
      userId: null,
      locale: 'zh-CN',
      timeZone: 'Asia/Shanghai',
    });
    expect(out.readableMonitorCount).toBe(0);
    expect(out.windowKind).toBe('local_day');
    expect(out.timeZone).toBe('Asia/Shanghai');
    expect(out.windowStart).toBeTruthy();
    expect(out.topics).toEqual([]);
    expect(out.pulses).toEqual([]);
    expect(out.overview).toContain('还没有专题');
    expect(listReadableMetaForUser).not.toHaveBeenCalled();
  });

  it('quiet day: all readable in quietTopics, empty topics', async () => {
    const { service } = createService({
      readable: [
        { id: 'm1', title: '专题甲' },
        { id: 'm2', title: '专题乙' },
      ],
      developments: [],
    });
    const out = await service.buildForUser({
      userId: 'u1',
      locale: 'zh-CN',
      timeZone: 'Asia/Shanghai',
    });
    expect(out.topics).toEqual([]);
    expect(out.quietTopics).toEqual([
      { monitorId: 'm1', title: '专题甲' },
      { monitorId: 'm2', title: '专题乙' },
    ]);
    expect(out.stats.pulseCount).toBe(0);
    expect(out.stats.quietMonitorCount).toBe(2);
    expect(out.overview).toContain('今日');
    expect(out.overview).toContain('值守');
  });

  it('groups by topic, badges by max severity, pulses chronological', async () => {
    const { service, enqueueMissingForViewer, listForMorningBriefing } = createService({
      readable: [
        { id: 'm1', title: '霍尔木兹' },
        { id: 'm2', title: 'AI 芯片' },
        { id: 'm3', title: '静音专题' },
      ],
      developments: [
        baseDev({
          id: 'd1',
          monitorId: 'm1',
          title: '要事进展',
          severity: 'critical',
          timelineAt: '2026-11-20T12:00:00.000Z',
          evidenceItemIds: ['a', 'b'],
        }),
        baseDev({
          id: 'd2',
          monitorId: 'm1',
          title: '普通进展',
          severity: 'medium',
          timelineAt: '2026-11-20T11:00:00.000Z',
        }),
        baseDev({
          id: 'd3',
          monitorId: 'm2',
          title: '高优进展',
          severity: 'high',
          timelineAt: '2026-11-20T13:00:00.000Z',
        }),
      ],
    });

    const out = await service.buildForUser({
      userId: 'u1',
      locale: 'zh-CN',
      timeZone: 'Asia/Shanghai',
    });

    expect(out.stats.pulseCount).toBe(3);
    expect(out.stats.activeMonitorCount).toBe(2);
    expect(out.stats.quietMonitorCount).toBe(1);
    expect(out.stats.importantCount).toBe(1);
    expect(out.stats.highCount).toBe(1);
    expect(out.quietTopics).toEqual([{ monitorId: 'm3', title: '静音专题' }]);
    expect(out.overview).toBe('');
    expect(out.windowKind).toBe('local_day');

    const sinceArg = listForMorningBriefing.mock.calls[0][1] as Date;
    expect(sinceArg).toBeInstanceOf(Date);
    expect(sinceArg.toISOString()).toBe(
      startOfLocalDayUtc(new Date(), 'Asia/Shanghai').toISOString(),
    );

    expect(out.topics[0].monitorId).toBe('m1');
    expect(out.topics[0].badge).toBe('important');
    expect(out.topics[0].statusLine).toBe('要事进展');
    expect(out.topics[0].developments[0].id).toBe('d1');
    expect(out.topics[0].developments[0].evidenceCount).toBe(2);

    expect(out.topics[1].monitorId).toBe('m2');
    expect(out.topics[1].badge).toBe('high');

    expect(out.pulses.map((p) => p.developmentId)).toEqual(['d2', 'd1', 'd3']);
    expect(enqueueMissingForViewer).toHaveBeenCalled();
  });
});
