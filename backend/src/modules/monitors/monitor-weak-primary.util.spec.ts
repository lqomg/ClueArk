import { isWeakPrimaryCandidate } from './monitor-weak-primary.util';

describe('isWeakPrimaryCandidate', () => {
  it('flags help center URLs and titles', () => {
    expect(
      isWeakPrimaryCandidate({
        displayName: 'Testin众测帮助中心',
        url: 'https://www.ztestin.com/help',
      }),
    ).toBe(true);
    expect(
      isWeakPrimaryCandidate({
        url: 'https://example.com/support/tickets',
      }),
    ).toBe(true);
    expect(
      isWeakPrimaryCandidate({
        displayName: 'FAQ',
        url: 'https://example.com/faq',
      }),
    ).toBe(true);
  });

  it('allows normal notice / hall pages', () => {
    expect(
      isWeakPrimaryCandidate({
        displayName: '泽众众测平台',
        url: 'https://zc.alltesting.cn/',
      }),
    ).toBe(false);
    expect(
      isWeakPrimaryCandidate({
        displayName: '银联新闻中心',
        url: 'https://cn.unionpay.com/upowhtml/cn/templates/newsCenter/newsCenter.html',
      }),
    ).toBe(false);
  });
});
