import {
  applyPrimarySubjectFeedInference,
  shouldInferPrimarySubjectFeed,
} from './monitor-primary-subject-inference.util';
import { MONITOR_FEED_STRICTNESS, MONITOR_SOURCE_ROLE } from './monitor-source-role';

describe('monitor primary subject inference', () => {
  const context = {
    title: '特朗普最新发言',
    description: '监控美国总统特朗普在 X 平台的最新发言和贴文动态。',
    topicPrompt: 'Trump X posts',
    keywords: ['Trump', 'X'],
    entities: ['Donald Trump', '特朗普'],
  };

  it('infers primary subject feed for matching social account', () => {
    expect(
      shouldInferPrimarySubjectFeed(context, {
        id: '1',
        kind: 'social',
        displayName: 'Donald J. Trump',
        screenName: 'realdonaldtrump',
      }),
    ).toBe(true);
  });

  it('rejects commentary or repost mirror accounts even when platform or subject words match', () => {
    expect(
      shouldInferPrimarySubjectFeed(
        {
          title: '特朗普最新表态',
          description: '追踪特朗普最新发言与 Truth Social 表态',
          topicPrompt: '特朗普最新表态',
          keywords: [],
          entities: ['特朗普', 'Truth Social'],
        },
        {
          id: 'mirror',
          kind: 'social',
          displayName: 'Commentary Donald J. Trump Posts From Truth Social',
          screenName: 'TrumpDailyPosts',
        },
      ),
    ).toBe(false);
  });

  it('does not infer without subject-feed intent', () => {
    expect(
      shouldInferPrimarySubjectFeed(
        {
          title: '特朗普关税政策',
          description: '特朗普关税政策相关新闻与评论。',
          topicPrompt: 'Trump trade policy',
          keywords: ['tariff', 'Trump'],
          entities: ['Donald Trump', '特朗普'],
        },
        {
          id: '1',
          kind: 'social',
          displayName: 'Donald J. Trump',
          screenName: 'realdonaldtrump',
        },
      ),
    ).toBe(false);
  });

  it('upgrades reference binding when inference matches', () => {
    const out = applyPrimarySubjectFeedInference(
      [
        {
          sourceId: '1',
          role: MONITOR_SOURCE_ROLE.Reference,
          feedStrictness: MONITOR_FEED_STRICTNESS.Filtered,
        },
      ],
      [
        {
          id: '1',
          kind: 'social',
          displayName: 'Donald J. Trump',
          screenName: 'realdonaldtrump',
        },
      ],
      context,
    );
    expect(out[0]?.role).toBe(MONITOR_SOURCE_ROLE.PrimarySubjectFeed);
  });
});
