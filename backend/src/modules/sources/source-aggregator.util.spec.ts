import { isAggregatorFeedUrl } from './source-aggregator.util';

describe('isAggregatorFeedUrl', () => {
  it('rejects Google News search RSS', () => {
    expect(
      isAggregatorFeedUrl(
        'https://news.google.com/rss/search?q=%E8%80%83%E7%A0%94&hl=zh-CN&gl=CN&ceid=CN:zh-Hans',
      ),
    ).toBe(true);
  });

  it('allows official notice pages', () => {
    expect(isAggregatorFeedUrl('https://yz.chsi.com.cn/kyzx/kydt/')).toBe(false);
    expect(isAggregatorFeedUrl('https://admission.pku.edu.cn/')).toBe(false);
  });

  it('returns false for invalid url', () => {
    expect(isAggregatorFeedUrl('not-a-url')).toBe(false);
  });
});
