import {
  EMPTY_TOPIC_SCOPE,
  normalizeTopicScope,
  parseTopicScopeFromPlan,
  topicScopeEquals,
  serializeTopicScopeForMatch,
} from './topic-scope.util';

describe('topic-scope.util', () => {
  it('normalizes focus/exclude lists with dedupe and caps', () => {
    const scope = normalizeTopicScope({
      focus: [' Codex reset ', 'codex reset', 'limits'],
      exclude: [' lawsuits ', ''],
      notes: '  weekly cadence  ',
    });
    expect(scope.focus).toEqual(['Codex reset', 'limits']);
    expect(scope.exclude).toEqual(['lawsuits']);
    expect(scope.notes).toBe('weekly cadence');
  });

  it('parses plan payload and falls back to empty scope', () => {
    expect(parseTopicScopeFromPlan(undefined)).toEqual(EMPTY_TOPIC_SCOPE);
    expect(parseTopicScopeFromPlan({ focus: ['a'], exclude: ['b'], notes: 'n' })).toEqual({
      focus: ['a'],
      exclude: ['b'],
      notes: 'n',
    });
  });

  it('compares scopes by value', () => {
    const a = { focus: ['a'], exclude: [], notes: '' };
    const b = { focus: ['a'], exclude: [], notes: 'x' };
    expect(topicScopeEquals(a, a)).toBe(true);
    expect(topicScopeEquals(a, b)).toBe(false);
  });

  it('serializes match lines', () => {
    const lines = serializeTopicScopeForMatch({
      focus: ['quota reset'],
      exclude: ['lawsuits'],
      notes: 'OpenAI only',
    });
    expect(lines.focusLine).toBe('Focus: quota reset');
    expect(lines.excludeLine).toBe('Exclude: lawsuits');
    expect(lines.notesLine).toBe('Scope Notes: OpenAI only');
  });
});
