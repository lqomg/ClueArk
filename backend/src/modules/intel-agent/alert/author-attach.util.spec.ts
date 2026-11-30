import { resolveAuthorAttachTarget, resolveAuthoredMergeMode } from './author-attach.util';

describe('resolveAuthorAttachTarget', () => {
  const candidates = [
    { id: 'dev-a', mergeScopeKey: 'scope-a' },
    { id: 'dev-b', mergeScopeKey: 'scope-b' },
  ];

  it('uses fallback when attach id is empty', () => {
    expect(resolveAuthorAttachTarget('', candidates, 'new-scope')).toEqual({
      mergeScopeKey: 'new-scope',
      attached: false,
    });
  });

  it('attaches when id is in candidates', () => {
    expect(resolveAuthorAttachTarget('dev-b', candidates, 'new-scope')).toEqual({
      mergeScopeKey: 'scope-b',
      attached: true,
    });
  });

  it('ignores ids not in the candidate set', () => {
    expect(resolveAuthorAttachTarget('dev-z', candidates, 'new-scope')).toEqual({
      mergeScopeKey: 'new-scope',
      attached: false,
    });
  });
});

describe('resolveAuthoredMergeMode', () => {
  it('forces upsert_text when creating', () => {
    expect(resolveAuthoredMergeMode(false, 'evidence_only')).toBe('upsert_text');
  });

  it('keeps evidence_only when attaching', () => {
    expect(resolveAuthoredMergeMode(true, 'evidence_only')).toBe('evidence_only');
  });
});
