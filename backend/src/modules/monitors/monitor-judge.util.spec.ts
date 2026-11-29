import {
  DEFAULT_MONITOR_JUDGE,
  normalizeMonitorJudge,
  pickDefinedJudgePatch,
  pickMonitorJudge,
  resolveEffectiveCriteriaPrompt,
  sanitizeCriteriaPrompt,
} from './monitor-judge.util';

describe('normalizeMonitorJudge', () => {
  it('clamps quoteMaxLength', () => {
    expect(normalizeMonitorJudge({ quoteMaxLength: 10 }).quoteMaxLength).toBe(200);
    expect(normalizeMonitorJudge({ quoteMaxLength: 99999 }).quoteMaxLength).toBe(8000);
  });

  it('keeps criteria prompt', () => {
    const n = normalizeMonitorJudge({
      criteriaPrompt: '  wake on guidance change  ',
    });
    expect(n.criteriaPrompt).toBe('wake on guidance change');
    expect(n.quoteMaxLength).toBe(DEFAULT_MONITOR_JUDGE.quoteMaxLength);
  });

  it('drops unknown keys', () => {
    const n = normalizeMonitorJudge({
      criteriaPrompt: 'x',
      extraField: 'nope',
    } as Record<string, unknown>);
    expect(n).toEqual({ quoteMaxLength: 4000, criteriaPrompt: 'x' });
    expect(n).not.toHaveProperty('extraField');
  });
});

describe('pickDefinedJudgePatch', () => {
  it('drops undefined own properties and unknown keys', () => {
    const patch = pickDefinedJudgePatch({
      criteriaPrompt: 'keep me',
      extraField: 'nope',
      semanticHighFloor: 0.6,
    } as Record<string, unknown>);
    expect(patch).toEqual({ criteriaPrompt: 'keep me' });
  });
});

describe('resolveEffectiveCriteriaPrompt', () => {
  it('prefers custom then default', () => {
    expect(
      resolveEffectiveCriteriaPrompt(
        { ...DEFAULT_MONITOR_JUDGE, criteriaPrompt: 'custom' },
        'default',
      ),
    ).toBe('custom');
    expect(resolveEffectiveCriteriaPrompt(DEFAULT_MONITOR_JUDGE, 'default')).toBe('default');
  });
});

describe('helpers', () => {
  it('pickMonitorJudge / sanitize', () => {
    expect(pickMonitorJudge({ quoteMaxLength: 500, criteriaPrompt: 'x' })).toEqual({
      quoteMaxLength: 500,
      criteriaPrompt: 'x',
    });
    expect(sanitizeCriteriaPrompt('  hi  ')).toBe('hi');
  });
});
