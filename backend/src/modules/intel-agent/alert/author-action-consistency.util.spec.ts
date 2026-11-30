import {
  coerceWakeDropConsistency,
  textLooksLikeDropRationale,
} from './author-action-consistency.util';

describe('author-action-consistency.util', () => {
  it('detects drop rationale phrases', () => {
    expect(textLooksLikeDropRationale('条目过短且无可核验独立事实，判为 drop')).toBe(true);
    expect(textLooksLikeDropRationale('不足以支撑一张新卡')).toBe(true);
    expect(textLooksLikeDropRationale('不值得上时间线')).toBe(true);
    expect(
      textLooksLikeDropRationale(
        'NVIDIA Board Restores Huang',
        'Board voted unanimously to restore CEO.',
      ),
    ).toBe(false);
  });

  it('coerces wake with drop-like text to drop', () => {
    const out = coerceWakeDropConsistency({
      action: 'wake',
      title: '条目仅为指向董事会声明的短链，无独立可核验事实，drop',
      summary: '判为 drop。',
      reason: '不足以支撑一张新卡',
    });
    expect(out).toEqual({
      action: 'drop',
      coerced: true,
      reason: 'wake_text_looks_like_drop_rationale',
    });
  });

  it('leaves clean wake untouched', () => {
    const out = coerceWakeDropConsistency({
      action: 'wake',
      title: 'NVIDIA Board Restores Huang as CEO',
      summary: 'Board voted unanimously.',
      reason: 'formal board action',
    });
    expect(out.coerced).toBe(false);
    expect(out.action).toBe('wake');
  });

  it('leaves drop untouched', () => {
    const out = coerceWakeDropConsistency({
      action: 'drop',
      title: 'noise',
      summary: '不值得上时间线',
      reason: 'drop',
    });
    expect(out.coerced).toBe(false);
    expect(out.action).toBe('drop');
  });
});
