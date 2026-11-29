import {
  mentionsExistingDevelopment,
  toAttachCandidatePayload,
  validateAttachChoice,
} from './attach-choice.util';

describe('validateAttachChoice', () => {
  const ids = ['507f1f77bcf86cd799439099'];

  it('accepts a candidate id', () => {
    expect(
      validateAttachChoice({
        attachRaw: '507f1f77bcf86cd799439099',
        candidateIds: ids,
        reason: 'same launch',
      }),
    ).toEqual({ ok: true, attachDevelopmentId: '507f1f77bcf86cd799439099' });
  });

  it('accepts empty attach when creating a distinct fact', () => {
    expect(
      validateAttachChoice({
        attachRaw: '',
        candidateIds: ids,
        reason: 'different object: Oman bombing threat vs Korea drills',
      }),
    ).toEqual({ ok: true, attachDevelopmentId: null });
  });

  it('rejects attach ids not in the candidate set', () => {
    expect(
      validateAttachChoice({
        attachRaw: 'not-a-candidate',
        candidateIds: ids,
        reason: 'new product',
      }),
    ).toEqual({ ok: false, reason: 'invalid_id' });
  });

  it('rejects empty attach when reason claims continuation', () => {
    expect(
      validateAttachChoice({
        attachRaw: '',
        candidateIds: ids,
        reason: '这是已有进展的延续，韩演缩减的后续报道',
      }),
    ).toEqual({ ok: false, reason: 'continuation_without_attach' });
  });

  it('rejects English follow-up language with empty attach', () => {
    expect(
      validateAttachChoice({
        attachRaw: '',
        candidateIds: ids,
        reason: 'follow-up on the same event',
      }),
    ).toEqual({ ok: false, reason: 'continuation_without_attach' });
  });

  it('allows empty attach when there are no candidates', () => {
    expect(
      validateAttachChoice({
        attachRaw: '',
        candidateIds: [],
        reason: 'follow-up on the same event',
      }),
    ).toEqual({ ok: true, attachDevelopmentId: null });
  });
});

describe('mentionsExistingDevelopment', () => {
  it('detects Chinese continuation', () => {
    expect(mentionsExistingDevelopment('同一事实的复述')).toBe(true);
  });

  it('does not flag a distinct-fact reason', () => {
    expect(mentionsExistingDevelopment('独立事实：备忘录到期并恢复封锁')).toBe(false);
  });
});

describe('toAttachCandidatePayload', () => {
  it('truncates to limit and shortens summary', () => {
    const out = toAttachCandidatePayload(
      [
        { id: 'a', title: 't1', summary: 'x'.repeat(400) },
        { id: 'b', title: 't2', summary: 'y' },
      ],
      1,
    );
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe('a');
    expect(out[0].summary).toHaveLength(300);
  });
});
