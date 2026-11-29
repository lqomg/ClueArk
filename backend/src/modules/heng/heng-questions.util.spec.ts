import {
  HENG_OPTION_DETAIL_MAX,
  HENG_OPTION_LABEL_MAX,
  HENG_QUESTION_PROMPT_MAX,
} from './heng-session.limits';
import { normalizeHengQuestions, userHasNamedSubject } from './heng-questions.util';

describe('normalizeHengQuestions', () => {
  it('allows multiple questions of the same selection type up to 3 and drops short option lists', () => {
    const questions = normalizeHengQuestions([
      {
        id: 'layer',
        prompt: '盯哪一层？',
        hint: '点一下就发出去',
        selection: 'single',
        options: [
          { id: 'policy', label: '国家政策与时间节点', detail: '报名、考试、国家线' },
          { id: 'school', label: '具体院校与专业', detail: '招生简章、复试细则' },
        ],
      },
      {
        id: 'again',
        prompt: '再选一次',
        selection: 'single',
        options: [
          { id: 'a', label: '甲' },
          { id: 'b', label: '乙' },
        ],
      },
      {
        prompt: '还可以再收窄',
        selection: 'multi',
        options: [{ id: 'only', label: '只有一个' }],
      },
      {
        prompt: '还可以再收窄',
        selection: 'multi',
        options: [
          { id: 'exam', label: '统考' },
          { id: 'rec', label: '推免' },
        ],
      },
    ]);

    expect(questions.map((question) => question.selection)).toEqual(['single', 'single', 'multi']);
    expect(questions[0]?.options).toHaveLength(2);
    expect(questions[2]?.options.map((option) => option.label)).toEqual(['统考', '推免']);
  });

  it('coerces selection aliases and clips overlong fields instead of dropping', () => {
    const longPrompt = '请确认你更想盯哪一类一手发言内容，避免后续推送变成口水评论汇总。'.repeat(3);
    const questions = normalizeHengQuestions([
      {
        id: 1,
        prompt: longPrompt,
        hint: null,
        selection: 'Single',
        options: [
          { id: null, label: '本人公开发言与正式表态为主，尽量排除转述评论', detail: null },
          { label: '关税贸易/联储/外交人事等核心议题优先' },
        ],
      },
    ]);

    expect(questions).toHaveLength(1);
    expect(questions[0]?.selection).toBe('single');
    expect(questions[0]?.prompt.length).toBeLessThanOrEqual(HENG_QUESTION_PROMPT_MAX);
    expect(questions[0]?.options).toHaveLength(2);
    expect(questions[0]?.options[0]?.id.length).toBeGreaterThan(0);
  });

  it('keeps English option label/detail within raised schema-aligned limits', () => {
    const label =
      'M6.8+, plus any deadly or tsunami-generating quake below that threshold';
    const detail =
      'Every catalog M6.8+ quake worldwide; ignore anything below that even if damaging.';
    const questions = normalizeHengQuestions([
      {
        prompt: 'What magnitude/impact scope should count as an event worth tracking?',
        selection: 'single',
        options: [
          { id: 'strict', label: 'Strictly M6.8+ only', detail },
          { id: 'plus', label, detail: `${detail} `.repeat(8) },
        ],
      },
    ]);
    expect(questions).toHaveLength(1);
    expect(questions[0]?.options[0]?.detail).toBe(detail);
    expect(questions[0]?.options[0]?.detail.length).toBeLessThanOrEqual(HENG_OPTION_DETAIL_MAX);
    expect(questions[0]?.options[1]?.label).toBe(label);
    expect(questions[0]?.options[1]?.label.length).toBeLessThanOrEqual(HENG_OPTION_LABEL_MAX);
    expect(questions[0]?.options[1]?.detail.length).toBe(HENG_OPTION_DETAIL_MAX);
  });
});

describe('userHasNamedSubject', () => {
  it('treats a bare greeting as no subject', () => {
    expect(userHasNamedSubject([], '你好')).toBe(false);
    expect(userHasNamedSubject([], 'hello')).toBe(false);
  });

  it('allows a questionnaire once the user names something', () => {
    expect(userHasNamedSubject([], '我想监控考研的最新动态')).toBe(true);
    expect(userHasNamedSubject([{ role: 'user', text: '你好' }], '特朗普')).toBe(true);
  });
});
