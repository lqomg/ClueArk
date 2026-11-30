import { MONITOR_FEED_STRICTNESS } from '../../monitors/monitor-source-role';
import {
  BASELINE_GROUP_CAP,
  PRIMARY_LIMIT_PER_SOURCE,
  buildBaselineCatchupSystemPrompt,
  buildBaselineCatchupUserPrompt,
  buildBaselineGroupSystemPrompt,
  buildBaselineGroupUserPrompt,
  formatBaselineCatalogLine,
  isUtcMidnightInstant,
  normalizeBaselineCatchupOutput,
  normalizeBaselineGroups,
  parseBaselineOccurredInstant,
  primaryBaselineFeedEligibleFilter,
  resolveBaselineIntentSummary,
  resolveBaselineOccurredAt,
  resolveBaselinePersistLocale,
  resolveMergePrimaryAt,
  selectNewestBaselineGroups,
  type BaselineGroup,
} from './creation-baseline.util';

describe('primaryBaselineFeedEligibleFilter', () => {
  it('excludes sourceFeedEligible=false under Filtered / default', () => {
    expect(primaryBaselineFeedEligibleFilter(MONITOR_FEED_STRICTNESS.Filtered)).toEqual({
      'social.sourceFeedEligible': { $ne: false },
    });
    expect(primaryBaselineFeedEligibleFilter(undefined)).toEqual({
      'social.sourceFeedEligible': { $ne: false },
    });
    expect(primaryBaselineFeedEligibleFilter(null)).toEqual({
      'social.sourceFeedEligible': { $ne: false },
    });
  });

  it('skips feed filter when All', () => {
    expect(primaryBaselineFeedEligibleFilter(MONITOR_FEED_STRICTNESS.All)).toBeNull();
  });

  it('keeps a positive per-source primary limit', () => {
    expect(PRIMARY_LIMIT_PER_SOURCE).toBeGreaterThan(0);
    expect(PRIMARY_LIMIT_PER_SOURCE).toBeLessThanOrEqual(80);
  });
});

describe('baseline locale + intent helpers', () => {
  it('resolves intent from topicPrompt and keeps override', () => {
    expect(
      resolveBaselineIntentSummary({
        title: 'AI launches',
        topicPrompt: 'Flagship model releases at major labs',
      }),
    ).toContain('AI launches');
    expect(
      resolveBaselineIntentSummary({
        title: 'AI launches',
        topicPrompt: 'long scope',
        intentSummary: '  short override  ',
      }),
    ).toBe('short override');
  });

  it('system prompt requires user locale, ISO occurredOn, and hard criteria', () => {
    const en = buildBaselineGroupSystemPrompt('en');
    expect(en).toContain('locale=en');
    expect(en).toContain('英语');
    expect(en).toContain('ISO 8601');
    expect(en).toContain('hard cap 140 characters');
    expect(en).toContain('门禁准则');
    expect(en).toContain('宁少勿滥');
    expect(en).not.toMatch(/occurredOn 填该进展可从标题\/摘要推断的事件日，格式 YYYY-MM-DD/);
    const zh = buildBaselineGroupSystemPrompt('zh-CN');
    expect(zh).toContain('locale=zh-CN');
    expect(zh).toContain('简体中文');
    expect(zh).toContain('硬上限 80 字');
    expect(zh).toContain('硬约束');
  });

  it('user prompt puts intent summary and criteria above catalog', () => {
    const text = buildBaselineGroupUserPrompt({
      title: 'Flagship AI',
      intentSummary: 'Track major lab launches',
      criteriaPrompt: 'Keep: official model launches; Drop: rumor benchmarks',
      catalogLines: ['1 | item | 2026-10-01T12:00:00.000Z | OpenAI | GPT-6'],
    });
    expect(text).toContain('意图摘要：Track major lab launches');
    expect(text).toContain(
      '门禁准则（硬约束）：Keep: official model launches; Drop: rumor benchmarks',
    );
    expect(text).toContain('1 | item |');
  });

  it('user prompt omits empty criteria block', () => {
    const text = buildBaselineGroupUserPrompt({
      title: 'Flagship AI',
      intentSummary: 'Track major lab launches',
      criteriaPrompt: '   ',
      catalogLines: ['1 | item | 2026-10-01T12:00:00.000Z | OpenAI | GPT-6'],
    });
    expect(text).not.toContain('门禁准则');
  });

  it('persist locale normalizes to supported', () => {
    expect(resolveBaselinePersistLocale('en-US')).toBe('en');
    expect(resolveBaselinePersistLocale(undefined)).toBe('en');
  });
});

describe('formatBaselineCatalogLine', () => {
  it('keeps full ISO publishedAt and optional summary', () => {
    const line = formatBaselineCatalogLine(1, {
      publishedAt: new Date('2026-10-28T20:03:00.000Z'),
      sourceName: 'OpenAI News',
      title: 'GPT-6 Astra',
      summary: 'We are releasing GPT-6 Astra today.',
    });
    expect(line).toBe(
      '1 | item | 2026-10-28T20:03:00.000Z | OpenAI News | GPT-6 Astra | We are releasing GPT-6 Astra today.',
    );
  });
});

describe('normalizeBaselineGroups', () => {
  const index = new Map([
    ['1', 'aaa'],
    ['2', 'bbb'],
    ['3', 'ccc'],
  ]);

  it('keeps cited items and drops unknown ids', () => {
    const groups = normalizeBaselineGroups(
      {
        developments: [
          {
            key: 'greenland',
            title: '格陵兰协议',
            summary: '达成安全协议',
            itemIds: ['1', '9'],
            occurredOn: '2026-03-01T15:30:00.000Z',
          },
          {
            key: 'ban',
            title: '禁止进白宫',
            summary: '多家媒体被禁',
            itemIds: ['2'],
            occurredOn: '',
          },
        ],
      },
      index,
    );
    expect(groups).toEqual([
      {
        key: 'greenland',
        title: '格陵兰协议',
        summary: '达成安全协议',
        itemIds: ['aaa'],
        occurredOn: '2026-03-01T15:30:00.000Z',
      },
      {
        key: 'ban',
        title: '禁止进白宫',
        summary: '多家媒体被禁',
        itemIds: ['bbb'],
        occurredOn: null,
      },
    ]);
  });

  it('assigns an item to the first development that cites it', () => {
    const groups = normalizeBaselineGroups(
      {
        developments: [
          {
            key: 'a',
            title: '甲',
            summary: '一件事',
            itemIds: ['1', '2'],
            occurredOn: '2026-01-01T12:00:00.000Z',
          },
          {
            key: 'b',
            title: '乙',
            summary: '另一件事',
            itemIds: ['2', '3'],
            occurredOn: '2026-01-02T12:00:00.000Z',
          },
        ],
      },
      index,
    );
    expect(groups[0]?.itemIds).toEqual(['aaa', 'bbb']);
    expect(groups[1]?.itemIds).toEqual(['ccc']);
  });

  it('drops a group with no valid items', () => {
    expect(
      normalizeBaselineGroups(
        {
          developments: [
            { key: 'x', title: '空', summary: '没有条目', itemIds: ['8'], occurredOn: '' },
          ],
        },
        index,
      ),
    ).toEqual([]);
  });

  it('drops search-only tokens that are no longer accepted', () => {
    const groups = normalizeBaselineGroups(
      {
        developments: [
          {
            key: 's',
            title: '检索局面',
            summary: '公开报道称进展',
            itemIds: ['S1'],
            occurredOn: '2026-02-10T08:00:00.000Z',
          },
        ],
      },
      new Map(),
    );
    expect(groups).toEqual([]);
  });

  it('rejects date-only and invalid occurredOn', () => {
    const dateOnly = normalizeBaselineGroups(
      {
        developments: [
          {
            key: 'day',
            title: '仅日期',
            summary: '摘要',
            itemIds: ['1'],
            occurredOn: '2026-03-01',
          },
        ],
      },
      index,
    );
    expect(dateOnly[0]?.occurredOn).toBeNull();

    const bad = normalizeBaselineGroups(
      {
        developments: [
          {
            key: 'bad',
            title: '坏日期',
            summary: '摘要',
            itemIds: ['2'],
            occurredOn: '2026-13-99',
          },
        ],
      },
      index,
    );
    expect(bad[0]?.occurredOn).toBeNull();
  });
});

describe('resolveMergePrimaryAt midnight hardening', () => {
  it('detects UTC midnight instants', () => {
    expect(isUtcMidnightInstant(new Date('2026-11-12T00:00:00.000Z'))).toBe(true);
    expect(isUtcMidnightInstant(new Date('2026-11-12T13:49:13.000Z'))).toBe(false);
  });

  it('does not let a midnight fake-instant pull an existing clock stamp earlier', () => {
    const existingAt = new Date('2026-11-12T13:49:13.000Z');
    const resolved = resolveMergePrimaryAt({
      existingAt,
      existingPrecision: 'instant',
      incomingAt: new Date('2026-11-12T00:00:00.000Z'),
      incomingPrecision: 'instant',
    });
    expect(resolved.occurredAt.toISOString()).toBe(existingAt.toISOString());
    expect(resolved.timePrecision).toBe('instant');
  });

  it('still keeps the earlier real clock when both are true instants', () => {
    const resolved = resolveMergePrimaryAt({
      existingAt: new Date('2026-11-12T13:49:13.000Z'),
      existingPrecision: 'instant',
      incomingAt: new Date('2026-11-12T12:00:00.000Z'),
      incomingPrecision: 'instant',
    });
    expect(resolved.occurredAt.toISOString()).toBe('2026-11-12T12:00:00.000Z');
  });
});

describe('resolveBaselineOccurredAt', () => {
  const periodEnd = new Date('2026-03-15T12:00:00.000Z');

  it('uses earliest evidence publishedAt when occurredOn is date-only', () => {
    const out = resolveBaselineOccurredAt({
      evidenceTimes: [
        { publishedAt: new Date('2026-03-10T18:00:00.000Z'), timePrecision: 'instant' },
        { publishedAt: new Date('2026-03-05T09:30:00.000Z'), timePrecision: 'instant' },
      ],
      occurredOn: '2026-03-01',
      periodEnd,
    });
    expect(out.usedPeriodEndFallback).toBe(false);
    expect(out.occurredAt.toISOString()).toBe('2026-03-05T09:30:00.000Z');
    expect(out.timePrecision).toBe('instant');
  });

  it('prefers inferred instant when earlier than evidence publish', () => {
    const out = resolveBaselineOccurredAt({
      evidenceTimes: [
        { publishedAt: new Date('2026-03-10T18:00:00.000Z'), timePrecision: 'instant' },
      ],
      occurredOn: '2026-03-10T15:00:00.000Z',
      periodEnd,
    });
    expect(out.occurredAt.toISOString()).toBe('2026-03-10T15:00:00.000Z');
    expect(out.timePrecision).toBe('instant');
  });

  it('clamps inferred instant that is after earliest evidence publish', () => {
    const out = resolveBaselineOccurredAt({
      evidenceTimes: [
        { publishedAt: new Date('2026-03-10T18:00:00.000Z'), timePrecision: 'instant' },
      ],
      occurredOn: '2026-03-10T20:00:00.000Z',
      periodEnd,
    });
    expect(out.occurredAt.toISOString()).toBe('2026-03-10T18:00:00.000Z');
  });

  it('prefers instant evidence over earlier day midnight', () => {
    const out = resolveBaselineOccurredAt({
      evidenceTimes: [
        { publishedAt: new Date('2026-03-05T00:00:00.000Z'), timePrecision: 'day' },
        { publishedAt: new Date('2026-03-05T14:30:00.000Z'), timePrecision: 'instant' },
      ],
      occurredOn: null,
      periodEnd,
    });
    expect(out.occurredAt.toISOString()).toBe('2026-03-05T14:30:00.000Z');
    expect(out.timePrecision).toBe('instant');
  });

  it('uses day precision when all evidence is day-only', () => {
    const out = resolveBaselineOccurredAt({
      evidenceTimes: [
        { publishedAt: new Date('2026-03-05T00:00:00.000Z'), timePrecision: 'day' },
        { publishedAt: new Date('2026-03-08T00:00:00.000Z'), timePrecision: 'day' },
      ],
      occurredOn: null,
      periodEnd,
    });
    expect(out.occurredAt.toISOString()).toBe('2026-03-05T00:00:00.000Z');
    expect(out.timePrecision).toBe('day');
  });

  it('falls back to periodEnd when nothing is usable', () => {
    const out = resolveBaselineOccurredAt({
      evidenceTimes: [],
      occurredOn: '',
      periodEnd,
    });
    expect(out.usedPeriodEndFallback).toBe(true);
    expect(out.occurredAt).toBe(periodEnd);
    expect(out.timePrecision).toBe('instant');
  });
});

describe('parseBaselineOccurredInstant', () => {
  it('accepts ISO instants and rejects date-only', () => {
    expect(parseBaselineOccurredInstant('2026-02-28T15:01:02.000Z')?.toISOString()).toBe(
      '2026-02-28T15:01:02.000Z',
    );
    expect(parseBaselineOccurredInstant('2026-02-28')).toBeNull();
    expect(parseBaselineOccurredInstant('')).toBeNull();
  });
});

describe('selectNewestBaselineGroups', () => {
  const periodEnd = new Date('2026-10-30T12:00:00.000Z');

  it(`keeps the newest ${BASELINE_GROUP_CAP} by occurredAt and drops older`, () => {
    const groups: BaselineGroup[] = [];
    const evidenceById = new Map<string, { publishedAt: Date; timePrecision: 'instant' }>();
    const total = BASELINE_GROUP_CAP + 5;
    for (let i = 0; i < total; i += 1) {
      const id = `item-${i}`;
      const publishedAt = new Date(Date.UTC(2026, 0, 1 + i, 12, 0, 0));
      evidenceById.set(id, { publishedAt, timePrecision: 'instant' });
      groups.push({
        key: `g${i}`,
        title: `事件 ${i}`,
        summary: `摘要 ${i}`,
        itemIds: [id],
        occurredOn: null,
      });
    }
    const kept = selectNewestBaselineGroups(groups, evidenceById, periodEnd, BASELINE_GROUP_CAP);
    expect(kept).toHaveLength(BASELINE_GROUP_CAP);
    expect(kept[0]?.key).toBe(`g${total - 1}`);
    expect(kept[kept.length - 1]?.key).toBe('g5');
    expect(kept.some((g) => g.key === 'g0')).toBe(false);
  });

  it('returns all groups when under the cap', () => {
    const groups: BaselineGroup[] = [
      {
        key: 'a',
        title: 'A',
        summary: 'sa',
        itemIds: ['1'],
        occurredOn: '2026-01-01T00:00:00.000Z',
      },
    ];
    const evidenceById = new Map([
      ['1', { publishedAt: new Date('2026-01-01T00:00:00.000Z'), timePrecision: 'instant' as const }],
    ]);
    expect(selectNewestBaselineGroups(groups, evidenceById, periodEnd, 40)).toEqual(groups);
  });
});

describe('buildBaselineGroupSystemPrompt cap', () => {
  it(`mentions max ${BASELINE_GROUP_CAP} developments`, () => {
    expect(buildBaselineGroupSystemPrompt('zh-CN')).toContain(`最多 ${BASELINE_GROUP_CAP} 条进展`);
  });
});

describe('deterministic non-ASCII fallback key & catchup output parser', () => {
  it('derives deterministic ev-<firstItemId> key when title is CJK and rec.key is absent', () => {
    const idx = new Map([
      ['1', '507f1f77bcf86cd799439011'],
      ['2', '507f1f77bcf86cd799439012'],
    ]);
    const groups = normalizeBaselineGroups(
      {
        developments: [
          {
            title: '教育部公布全国复试分数线',
            summary: '正式发布分数线通知',
            itemIds: ['1', '2'],
            occurredOn: '',
          },
        ],
      },
      idx,
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]?.key).toBe('ev-507f1f77bcf86cd799439011');
  });

  it('parses catchup attach + developments without reusing attached items in new developments', () => {
    const existingMap = new Map([['E1', 'dev-existing-1']]);
    const itemMap = new Map([
      ['1', 'item-1'],
      ['2', 'item-2'],
      ['3', 'item-3'],
    ]);
    const sys = buildBaselineCatchupSystemPrompt('zh-CN');
    expect(sys).toContain('attach');
    const userPrompt = buildBaselineCatchupUserPrompt({
      title: '某专题',
      intentSummary: '关注核心动态',
      criteriaPrompt: '记：官方发布；丢：转述',
      existingLines: ['E1 | 2026-11-01T10:00:00.000Z | 首次官宣发布'],
      catalogLines: ['1 | item | 2026-11-01T10:05:00.000Z | Official X | Same launch post'],
    });
    expect(userPrompt).toContain('E1 |');
    expect(userPrompt).toContain('1 | item |');

    const parsed = normalizeBaselineCatchupOutput(
      {
        attach: [{ existingId: 'E1', itemIds: ['1', '2'] }],
        developments: [
          {
            title: '重复引用已被 attach 的条目',
            summary: '会被丢弃',
            itemIds: ['1'],
            occurredOn: '',
          },
          {
            title: '全新独立表态',
            summary: '新发布的实质内容',
            itemIds: ['2', '3'],
            occurredOn: '2026-11-08T09:00:00.000Z',
          },
        ],
      },
      existingMap,
      itemMap,
    );
    expect(parsed.attachments).toEqual([
      { developmentId: 'dev-existing-1', itemIds: ['item-1', 'item-2'] },
    ]);
    expect(parsed.groups).toEqual([
      {
        key: 'ev-item-3',
        title: '全新独立表态',
        summary: '新发布的实质内容',
        itemIds: ['item-3'],
        occurredOn: '2026-11-08T09:00:00.000Z',
      },
    ]);
  });
});
