import { MONITOR_SOURCE_ROLE } from '../monitors/monitor-source-role';
import {
  formatHengMonitorDetailBlock,
  toHengMonitorDetail,
  toHengMonitorListItem,
} from './heng-monitor-context.util';

describe('heng-monitor-context.util', () => {
  it('maps list items with source count and statuses', () => {
    const item = toHengMonitorListItem({
      _id: 'abc',
      title: 'Claude releases',
      trackMode: 'state_change',
      notifyPolicy: 'important',
      productStatus: 'watching',
      baselineStatus: 'ready',
      sourceCoverageStatus: 'ready',
      sourceIds: ['s1', 's2'],
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    });
    expect(item).toMatchObject({
      monitorId: 'abc',
      title: 'Claude releases',
      sourceCount: 2,
      updatedAt: '2026-01-02T00:00:00.000Z',
    });
  });

  it('splits primary vs reference sources and formats a compact block', () => {
    const detail = toHengMonitorDetail(
      {
        _id: 'm1',
        title: '特朗普表态',
        description: '盯本人表态',
        trackMode: 'activity',
        notifyPolicy: 'all',
        productStatus: 'watching',
        baselineStatus: 'ready',
        sourceCoverageStatus: 'ready',
        sourceIds: ['s1', 's2'],
        sourceBindings: [
          { sourceId: 's1', role: MONITOR_SOURCE_ROLE.PrimarySubjectFeed },
          { sourceId: 's2', role: MONITOR_SOURCE_ROLE.Reference },
        ],
        entities: ['特朗普', 'Donald Trump'],
        topicScope: { focus: ['关税'], exclude: ['旧闻'] },
        judge: { criteriaPrompt: '记：本人新帖；丢：转述' },
        updatedAt: new Date('2026-03-01T00:00:00.000Z'),
      },
      new Map([
        ['s1', 'Truth Social'],
        ['s2', 'Reuters'],
      ]),
    );
    expect(detail.primarySources).toEqual([
      { sourceId: 's1', displayName: 'Truth Social' },
    ]);
    expect(detail.referenceSources).toEqual([
      { sourceId: 's2', displayName: 'Reuters' },
    ]);
    const block = formatHengMonitorDetailBlock(detail);
    expect(block).toContain('monitorId=m1');
    expect(block).toContain('primarySources=Truth Social(s1)');
    expect(block).toContain('criteriaPrompt=记：本人新帖；丢：转述');
  });
});
