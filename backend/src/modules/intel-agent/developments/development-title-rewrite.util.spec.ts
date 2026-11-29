import {
  needsDevelopmentSummaryRewrite,
  needsDevelopmentTitleRewrite,
} from './development-title-rewrite.util';

describe('development-title-rewrite.util', () => {
  it('flags 300-char and ellipsis titles', () => {
    expect(needsDevelopmentTitleRewrite(`${'a'.repeat(300)}`)).toBe(true);
    expect(needsDevelopmentTitleRewrite(`${'短'.repeat(40)}…`)).toBe(true);
    expect(needsDevelopmentTitleRewrite('Normal short title about a release')).toBe(false);
  });

  it('flags schema field leakage in title', () => {
    expect(
      needsDevelopmentTitleRewrite(
        'Trump names Miller Chief of Staff.structuredFact.kind=state_change whyItMatters',
      ),
    ).toBe(true);
  });

  it('flags truncated summaries', () => {
    expect(needsDevelopmentSummaryRewrite('He said it was a joke and then...')).toBe(true);
    expect(needsDevelopmentSummaryRewrite('Complete sentence about the change.')).toBe(false);
  });
});
