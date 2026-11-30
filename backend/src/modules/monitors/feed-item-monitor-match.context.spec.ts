import {
  FEED_ITEM_MATCH_KIND,
  buildFeedItemMonitorMatchContext,
  inferMatchKind,
} from './feed-item-monitor-match.context';
import { MONITOR_SOURCE_ROLE } from './monitor-source-role';

describe('feed-item-monitor-match.context', () => {
  const bindings = [
    {
      sourceId: 'abc123',
      role: MONITOR_SOURCE_ROLE.PrimarySubjectFeed,
      feedStrictness: 'filtered',
    },
  ];

  it('infers primary_subject_feed when score is 1 on subject source', () => {
    const ctx = buildFeedItemMonitorMatchContext({
      bindings,
      fallbackSourceIds: ['abc123'],
      sourceId: 'abc123',
      relevanceScore: 1,
      feedItem: {
        social: { authorScreenName: 'realDonaldTrump', postType: 'original' },
      },
    });
    expect(ctx.matchKind).toBe(FEED_ITEM_MATCH_KIND.PrimarySubjectFeed);
    expect(ctx.relevanceScoreKind).toBe('subject_binding');
    expect(ctx.authorScreenName).toBe('realDonaldTrump');
    expect(ctx.sourceRole).toBe(MONITOR_SOURCE_ROLE.PrimarySubjectFeed);
  });

  it('uses semantic match for cosine scores below subject binding', () => {
    const ctx = buildFeedItemMonitorMatchContext({
      bindings,
      fallbackSourceIds: ['abc123'],
      sourceId: 'abc123',
      relevanceScore: 0.72,
      matchKind: FEED_ITEM_MATCH_KIND.Semantic,
    });
    expect(ctx.matchKind).toBe(FEED_ITEM_MATCH_KIND.Semantic);
    expect(ctx.relevanceScoreKind).toBe('cosine');
  });

  it('respects explicit matchKind', () => {
    expect(
      inferMatchKind(MONITOR_SOURCE_ROLE.PrimarySubjectFeed, 0.8, FEED_ITEM_MATCH_KIND.Semantic),
    ).toBe(FEED_ITEM_MATCH_KIND.Semantic);
  });
});
