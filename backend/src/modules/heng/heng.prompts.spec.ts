import { buildHengSystemPrompt, hengFallbackAssistantText } from './heng.prompts';
import {
  hengDeletedMonitorSystemNote,
  hengLinkedMonitorSystemNote,
} from './heng-ui-copy';

describe('heng.prompts', () => {
  it('injects target language label for each supported locale', () => {
    expect(buildHengSystemPrompt('zh-CN')).toContain('简体中文');
    expect(buildHengSystemPrompt('en')).toContain('英语');
    expect(buildHengSystemPrompt('ja')).toContain('日语');
    expect(buildHengSystemPrompt('ko')).toContain('韩语');
  });

  it('requires user-facing copy in the target language', () => {
    const en = buildHengSystemPrompt('en');
    expect(en).toContain('must be in 英语');
    expect(en).toContain('ask_user prompt, hint, and option label/detail must be in 英语');
    expect(en).toContain('Write title, description, and criteriaPrompt entirely in 英语');
    expect(en).not.toContain('回复用简体中文');
    expect(en).not.toContain('ask_user 的 prompt、hint、选项 label/detail 必须用');
  });

  it('uses detail-first ask_user guidance and leaves single/multi choice to the agent', () => {
    const zh = buildHengSystemPrompt('zh-CN');
    const en = buildHengSystemPrompt('en');

    expect(zh).toContain('活的专题简报');
    expect(zh).toContain('宁可先把关键细节问清楚');
    expect(zh).toContain('单选（single）还是多选（multi），由你根据问题性质自行决定');
    expect(zh).toContain('禁止对用户说「问询工具不可用」');
    expect(zh).not.toContain('第一档');
    expect(zh).not.toContain('第二档');
    expect(zh).not.toContain('第三档');

    expect(en).toContain('living topic brief');
    expect(en).toContain('Prefer asking to pin down key details');
    expect(en).toContain('single-choice (single) or multi-choice (multi) is entirely your call');
    expect(en).toContain('never tell the user the inquiry tool is unavailable');
    expect(en).not.toContain('Tier 1');
  });

  it('aims for 10–20 quality sources, forbids padding, and requires web_search + suggest when first-hand is thin', () => {
    const zh = buildHengSystemPrompt('zh-CN');
    const en = buildHengSystemPrompt('en');

    expect(zh).toContain('争取 10～20 个');
    expect(zh).toContain('宁缺毋滥');
    expect(zh).toContain('可以少于 10');
    expect(zh).toContain('禁止「为凑数」');
    expect(zh).toContain('完全可以作为参考源');
    expect(zh).toContain('必须先 web_search');
    expect(zh).toContain('再对候选逐条 suggest_source');
    expect(zh).toContain('previously_rejected');
    expect(zh).toContain('禁止把政策截止日期表');
    expect(zh).not.toContain('合计通常 5～10 个');

    expect(en).toContain('aim for 10–20');
    expect(en).toContain('Prefer fewer over padding');
    expect(en).toContain('even under 10');
    expect(en).toContain('fine as reference sources');
    expect(en).toContain('MUST web_search');
    expect(en).toContain('suggest_source on those candidates');
    expect(en).toContain('previously_rejected');
    expect(en).toContain('policy-deadline tables');
    expect(en).not.toContain('usually 5–10 sourceIds');
  });

  it('branches upsert field rules and few-shots by locale family', () => {
    const zh = buildHengSystemPrompt('zh-CN');
    const en = buildHengSystemPrompt('en');
    const ja = buildHengSystemPrompt('ja');

    expect(zh).toContain('通常 8～20 字');
    expect(zh).toContain('2～3 句');
    expect(zh).toContain('title="特朗普最新表态与政策喊话"');
    expect(zh).not.toContain("title=\"Trump's latest statements and policy talk\"");
    expect(zh).toContain('可执行边界');
    expect(zh).toContain('自然产量与「记」规则匹配');
    expect(zh).toContain('数值/等级门槛');

    expect(en).toContain('Do NOT mix Chinese into title/description/criteriaPrompt');
    expect(en).toContain('about 8–18 words');
    expect(en).toContain('2–3 sentences');
    expect(en).toContain("title=\"Trump's latest statements and policy talk\"");
    expect(en).toContain('executable boundaries');
    expect(en).toContain('natural volume matches the Keep rules');
    expect(en).toContain('numeric/grade threshold');
    expect(en).not.toContain('通常 8～20 字');
    expect(en).not.toContain('title="特朗普最新表态与政策喊话"');

    // ja/ko share English few-shot skeleton with target language tag
    expect(ja).toContain("title=\"Trump's latest statements and policy talk\"");
    expect(ja).toContain('entirely in 日语');
    expect(ja).toContain('All user-visible replies must be in 日语');
  });

  it('returns localized fallback assistant text', () => {
    expect(hengFallbackAssistantText('en', 'continue')).toContain('sort this out');
    expect(hengFallbackAssistantText('zh-CN', 'ask_choice')).toContain('先选一下');
    expect(hengFallbackAssistantText('ja', 'continue')).toContain('整理');
    expect(hengFallbackAssistantText('ko', 'ask_choice')).toContain('선택');
  });

  it('localizes deleted-monitor system notes by UI locale', () => {
    const en = hengDeletedMonitorSystemNote('en', {
      title: 'AI daily brief',
      monitorId: 'm1',
    });
    expect(en).toContain('AI daily brief');
    expect(en).toContain('monitorId=m1');
    expect(en).toContain('recreate:true');
    expect(en).not.toContain('已被用户删除');

    const zh = hengDeletedMonitorSystemNote('zh-CN', {
      title: '',
      monitorId: 'm2',
    });
    expect(zh).toContain('未命名');
    expect(zh).toContain('已被用户删除');
  });

  it('mentions list_my_monitors and recent developments tools', () => {
    const zh = buildHengSystemPrompt('zh-CN');
    const en = buildHengSystemPrompt('en');
    expect(zh).toContain('list_my_monitors');
    expect(zh).toContain('get_monitor_detail');
    expect(zh).toContain('get_monitor_recent_developments');
    expect(zh).toContain('官方订阅只读');
    expect(en).toContain('list_my_monitors');
    expect(en).toContain('get_monitor_detail');
    expect(en).toContain('get_monitor_recent_developments');
    expect(en).toContain('subscribed official is read-only');
  });

  it('localizes linked-monitor system notes by UI locale', () => {
    const en = hengLinkedMonitorSystemNote('en', 'monitorId=m1\ntitle=Claude releases');
    expect(en).toContain('linked to the user-owned topic');
    expect(en).toContain('monitorId=m1');
    expect(en).toContain('Claude releases');
    expect(en).not.toContain('本会话已关联');

    const zh = hengLinkedMonitorSystemNote('zh-CN', 'monitorId=m2\ntitle=测试专题');
    expect(zh).toContain('本会话已关联');
    expect(zh).toContain('测试专题');
    expect(zh).toContain('get_monitor_detail');

    const sub = hengLinkedMonitorSystemNote(
      'zh-CN',
      'monitorId=m3\ntitle=官方专题',
      'subscribed_official',
    );
    expect(sub).toContain('官方专题');
    expect(sub).toContain('只读');
    expect(sub).toContain('get_monitor_recent_developments');
    expect(sub).toContain('禁止对该专题调用');
  });
});
