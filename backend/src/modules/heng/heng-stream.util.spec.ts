import {
  activityFromToolCall,
  activityFromToolOutput,
  HENG_ACTIVITY_LINK_TITLE_MAX,
} from './heng-stream.util';

describe('heng-stream.util activities', () => {
  it('summarizes list_my_monitors, get_monitor_detail, and recent developments', () => {
    const listStart = activityFromToolCall({
      rawItem: {
        callId: 'list1',
        name: 'list_my_monitors',
        arguments: JSON.stringify({ limit: 10 }),
      },
    });
    const listDone = activityFromToolOutput(
      {
        rawItem: { callId: 'list1', name: 'list_my_monitors' },
        output: { ok: true, count: 2, monitors: [{ monitorId: 'a' }, { monitorId: 'b' }] },
      },
      listStart,
      'zh-CN',
    );
    expect(listDone.summary).toContain('2');

    const getStart = activityFromToolCall({
      rawItem: {
        callId: 'get1',
        name: 'get_monitor_detail',
        arguments: JSON.stringify({ monitorId: 'm1', attach: true }),
      },
    });
    const getDone = activityFromToolOutput(
      {
        rawItem: { callId: 'get1', name: 'get_monitor_detail' },
        output: { ok: true, title: 'Claude 发布', attached: true },
      },
      getStart,
      'zh-CN',
    );
    expect(getDone.summary).toContain('Claude 发布');
    expect(getDone.summary).toContain('对齐');

    const devStart = activityFromToolCall({
      rawItem: {
        callId: 'dev1',
        name: 'get_monitor_recent_developments',
        arguments: JSON.stringify({ monitorId: 'm1', limit: 5 }),
      },
    });
    const devDone = activityFromToolOutput(
      {
        rawItem: { callId: 'dev1', name: 'get_monitor_recent_developments' },
        output: {
          ok: true,
          title: 'Claude 发布',
          count: 3,
          developments: [{ developmentId: 'd1' }],
        },
      },
      devStart,
      'zh-CN',
    );
    expect(devDone.summary).toContain('3');
    expect(devDone.summary).toContain('Claude 发布');
  });

  it('starts a tool activity from call args', () => {
    const activity = activityFromToolCall({
      rawItem: {
        callId: 'c1',
        name: 'web_search',
        arguments: JSON.stringify({ query: 'openai news' }),
      },
    });
    expect(activity).toMatchObject({
      id: 'c1',
      tool: 'web_search',
      phase: 'start',
      query: 'openai news',
      ok: true,
      entities: [],
    });
  });

  it('summarizes bind_sources with entities and avatar', () => {
    const start = activityFromToolCall({
      rawItem: {
        callId: 'bind1',
        name: 'bind_sources',
        arguments: JSON.stringify({ sourceIds: ['a'] }),
      },
    });
    const done = activityFromToolOutput(
      {
        rawItem: { callId: 'bind1', name: 'bind_sources' },
        output: {
          ok: true,
          bound: [
            {
              sourceId: 's1',
              displayName: 'OpenAI Blog',
              kind: 'rss',
              avatarUrl: 'https://cdn.example/a.png',
            },
          ],
        },
      },
      start,
      'zh-CN',
    );
    expect(done.ok).toBe(true);
    expect(done.summary).toBe('已绑定 1 个信源');
    expect(done.entities).toEqual([
      {
        id: 's1',
        label: 'OpenAI Blog',
        avatarUrl: 'https://cdn.example/a.png',
        kind: 'rss',
      },
    ]);
  });

  it('humanizes bind failure codes', () => {
    const done = activityFromToolOutput(
      {
        rawItem: { callId: 'bind2', name: 'bind_sources' },
        output: { ok: false, error: 'monitor_invalid_or_disabled_source' },
      },
      undefined,
      'zh-CN',
    );
    expect(done.ok).toBe(false);
    expect(done.summary).toBe('信源无效或未启用');
  });

  it('does not treat empty bind success as done', () => {
    const done = activityFromToolOutput(
      {
        rawItem: { callId: 'bind3', name: 'bind_sources' },
        output: { ok: true, bound: [] },
      },
      undefined,
      'zh-CN',
    );
    expect(done.ok).toBe(false);
    expect(done.summary).toBe('没有绑定到可用信源');
  });

  it('summarizes organize_baseline from the tool summary', () => {
    const done = activityFromToolOutput(
      {
        rawItem: { callId: 'base1', name: 'organize_baseline' },
        output: { ok: true, baselineStatus: 'ready', developments: 3, summary: '已写成 3 条进展' },
      },
      undefined,
      'zh-CN',
    );
    expect(done.ok).toBe(true);
    expect(done.summary).toBe('已写成 3 条进展');
  });

  it('summarizes recommend_sources candidates', () => {
    const done = activityFromToolOutput(
      {
        rawItem: { callId: 'rec1', name: 'recommend_sources' },
        output: {
          ok: true,
          candidates: [
            { sourceId: 's1', displayName: 'Donald J. Trump', kind: 'social' },
            { sourceId: 's2', displayName: 'The White House — News', kind: 'rss' },
          ],
        },
      },
      undefined,
      'zh-CN',
    );
    expect(done.ok).toBe(true);
    expect(done.summary).toBe('找到 2 个候选信源');
    expect(done.entities).toHaveLength(2);
    expect(done.entities[0]?.label).toBe('Donald J. Trump');
  });

  it('truncates link titles that fall back to a long URL', () => {
    const longUrl = `https://www.federalregister.gov/${'a'.repeat(1200)}`;
    const activity = activityFromToolCall({
      rawItem: {
        callId: 'fetch1',
        name: 'web_fetch',
        arguments: JSON.stringify({ url: longUrl }),
      },
    });
    expect(activity.links[0]?.url.length).toBeGreaterThan(1000);
    expect(activity.links[0]?.title.length).toBe(HENG_ACTIVITY_LINK_TITLE_MAX);
  });

  it('localizes bind summaries for English UI', () => {
    const done = activityFromToolOutput(
      {
        rawItem: { callId: 'bind-en', name: 'bind_sources' },
        output: {
          ok: true,
          bound: [{ sourceId: 's1', displayName: 'OpenAI Blog', kind: 'rss' }],
        },
      },
      undefined,
      'en',
    );
    expect(done.summary).toBe('Bound 1 source');
  });
});
