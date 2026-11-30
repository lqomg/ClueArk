import { buildMonitorMatchText } from './monitor-match-text.util';

describe('buildMonitorMatchText', () => {
  it('includes topic, description, entities, keywords, and topic scope for monitor embeddings', () => {
    const text = buildMonitorMatchText({
      topicPrompt: 'Track major AI model launches',
      description: 'Follow important model release milestones across AI labs.',
      entities: ['OpenAI', 'xAI', 'Grok', 'xAI'],
      keywords: ['model launch', 'release', 'Grok 4.5'],
      topicScope: {
        focus: ['model releases', 'benchmark results'],
        exclude: ['executive departures'],
        notes: 'Only flagship models',
      },
    });

    expect(text).toContain('Topic: Track major AI model launches');
    expect(text).toContain('Description: Follow important model release milestones across AI labs.');
    expect(text).toContain('Entities: OpenAI, xAI, Grok');
    expect(text).toContain('Keywords: model launch, release, Grok 4.5');
    expect(text).toContain('Focus: model releases, benchmark results');
    expect(text).toContain('Exclude: executive departures');
    expect(text).toContain('Scope Notes: Only flagship models');
    expect(text).not.toContain('Intent:');
  });

  it('includes operator tuning fields when rebuilding monitor vectors', () => {
    const text = buildMonitorMatchText({
      topicPrompt: 'Track major AI model launches',
      description: 'Follow important model release milestones across AI labs.',
      entities: ['OpenAI'],
      keywords: ['model launch'],
      topicScope: { focus: ['releases'], exclude: [], notes: '' },
      tuning: {
        extraEntities: ['xAI', 'Grok'],
        extraKeywords: ['Grok 4.5', 'model release'],
        vectorAddendum: 'Treat xAI/Grok product launches as first-class model release milestones.',
      },
    });

    expect(text).toContain('Tuning Entities: xAI, Grok');
    expect(text).toContain('Tuning Keywords: Grok 4.5, model release');
    expect(text).toContain(
      'Tuning Vector Guidance: Treat xAI/Grok product launches as first-class model release milestones.',
    );
  });

  it('keeps English retrieval aliases when mixed into keywords/entities', () => {
    const text = buildMonitorMatchText({
      topicPrompt: '跟踪特斯拉自动驾驶政策',
      description: '关注特斯拉 FSD 与监管动态',
      entities: ['特斯拉', 'Tesla', 'FSD'],
      keywords: ['自动驾驶', 'autonomous driving', 'FSD'],
    });
    expect(text).toContain('Tesla');
    expect(text).toContain('autonomous driving');
    expect(text).toContain('特斯拉');
  });
});
