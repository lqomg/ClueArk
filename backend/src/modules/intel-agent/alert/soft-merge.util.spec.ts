import {
  listUnmergedGrayZonePairs,
  planDevelopmentConsolidations,
  titleNearDupOverlap,
  tokenizeTitleForNearDup,
} from './soft-merge.util';

describe('tokenizeTitleForNearDup', () => {
  it('keeps product-like tokens and drops monitor entities / stopwords', () => {
    const toks = tokenizeTitleForNearDup('Meta 正式发布 Muse Glimmer 开源模型', [
      'Meta',
      'OpenAI',
    ]);
    expect(toks).toContain('muse');
    expect(toks).toContain('glimmer');
    expect(toks).not.toContain('meta');
    expect(toks).not.toContain('发布');
  });

  it('folds hyphen and space so Grok-4.6 matches Grok 4.6', () => {
    const hyphen = tokenizeTitleForNearDup('xAI launches Grok-4.6', ['xAI', 'Grok']);
    const spaced = tokenizeTitleForNearDup(
      'SpaceXAI releases Grok 4.6, claiming GPT-5.6 Sol',
      ['xAI', 'Grok'],
    );
    expect(hyphen).toContain('grok46');
    expect(spaced).toContain('grok46');
  });
});

describe('titleNearDupOverlap', () => {
  it('scores same-event paraphrase high without relying on OpenAI entity', () => {
    const { jaccard, shared } = titleNearDupOverlap(
      'Meta发布Muse Glimmer 30B开源编程模型',
      'Meta正式开源Muse Glimmer模型',
      ['Meta', 'OpenAI'],
    );
    expect(shared).toBeGreaterThanOrEqual(2);
    expect(jaccard).toBeGreaterThanOrEqual(0.4);
  });

  it('does not merge different products that only share excluded entity', () => {
    const { shared, jaccard } = titleNearDupOverlap(
      'OpenAI正式发布GPT-5.6系列',
      'OpenAI宣布ChatGPT降价',
      ['OpenAI'],
    );
    // GPT-5.6 vs ChatGPT / price cut — shared content tokens should be low
    expect(shared < 2 || jaccard < 0.55).toBe(true);
  });
});

describe('planDevelopmentConsolidations', () => {
  it('merges title-near rows in window into keeper/loser edges', () => {
    const edges = planDevelopmentConsolidations(
      [
        {
          id: '1',
          mergeScopeKey: 'a',
          title: 'Meta发布Muse Glimmer开源模型',
          summary: '',
          timelineAtMs: 1000,
          evidenceItemIds: ['e1'],
          clusterIds: ['c1'],
          primaryEvidenceItemId: 'e1',
        },
        {
          id: '2',
          mergeScopeKey: 'b',
          title: 'Meta正式开源Muse Glimmer模型',
          summary: '',
          timelineAtMs: 2000,
          evidenceItemIds: ['e2', 'e3'],
          clusterIds: ['c2'],
          primaryEvidenceItemId: 'e2',
        },
        {
          id: '3',
          mergeScopeKey: 'c',
          title: 'DeepSeek V4 Flash released',
          summary: '',
          timelineAtMs: 1500,
          evidenceItemIds: ['e4'],
          clusterIds: ['c3'],
          primaryEvidenceItemId: 'e4',
        },
      ],
      {
        windowHours: 72,
        minCosine: 0.99,
        minTitleJaccard: 0.4,
        minSharedTokens: 2,
        excludeTerms: ['Meta'],
      },
    );
    expect(edges).toHaveLength(1);
    expect(edges[0].keeperId).toBe('2'); // more evidence
    expect(edges[0].loserId).toBe('1');
    expect(edges[0].reason).toBe('near_dup');
  });

  it('merges rows that share clusterIds even when titles differ', () => {
    const edges = planDevelopmentConsolidations(
      [
        {
          id: 'nbc',
          mergeScopeKey: 'cluster-b',
          title: 'Trump Orders Reduction of US-SK Joint Military Exercises',
          summary: '',
          timelineAtMs: 2000,
          evidenceItemIds: ['e2'],
          clusterIds: ['cluster-a', 'cluster-b'],
          primaryEvidenceItemId: 'e2',
        },
        {
          id: 'ap',
          mergeScopeKey: 'cluster-a',
          title: 'Trump Instructs Hegseth to Reduce US-SK Military Drills',
          summary: '',
          timelineAtMs: 1000,
          evidenceItemIds: ['e1', 'e3'],
          clusterIds: ['cluster-a'],
          primaryEvidenceItemId: 'e1',
        },
      ],
      {
        windowHours: 72,
        minCosine: 0.99,
        minTitleJaccard: 0.99,
        minSharedTokens: 8,
        excludeTerms: ['Trump'],
      },
    );
    expect(edges).toHaveLength(1);
    expect(edges[0]).toEqual({ keeperId: 'ap', loserId: 'nbc', reason: 'cluster' });
  });

  it('does not merge gray-zone cosine 0.70 without shared cluster', () => {
    const a = [1, 0, 0, 0];
    const b = [0.7, Math.sqrt(1 - 0.49), 0, 0];
    const rows = [
      {
        id: 'oman',
        mergeScopeKey: 'cluster-oman',
        title: 'Trump threatens to bomb Oman',
        summary: '',
        timelineAtMs: 1000,
        evidenceItemIds: ['e1'],
        clusterIds: ['cluster-oman'],
        primaryEvidenceItemId: 'e1',
        vector: a,
      },
      {
        id: 'seoul',
        mergeScopeKey: 'cluster-seoul',
        title: 'US and Iran discuss shipping lanes in Seoul',
        summary: '',
        timelineAtMs: 2000,
        evidenceItemIds: ['e2', 'e3'],
        clusterIds: ['cluster-seoul'],
        primaryEvidenceItemId: 'e2',
        vector: b,
      },
    ];
    const opts = {
      windowHours: 72,
      minCosine: 0.78,
      minTitleJaccard: 0.99,
      minSharedTokens: 8,
      excludeTerms: ['Trump', 'US', 'Iran'],
    };
    expect(planDevelopmentConsolidations(rows, opts)).toEqual([]);
    const pairs = listUnmergedGrayZonePairs(rows, [], {
      windowHours: 72,
      minScore: 0.65,
      maxScoreExclusive: 0.78,
      limit: 40,
    });
    expect(pairs).toHaveLength(1);
    expect(pairs[0].keeperId).toBe('seoul');
    expect(pairs[0].loserId).toBe('oman');
    expect(pairs[0].score).toBeGreaterThan(0.69);
    expect(pairs[0].score).toBeLessThan(0.71);
  });

  it('excludes already identity-merged pairs from gray-zone recall', () => {
    const a = [1, 0, 0, 0];
    const b = [0.7, Math.sqrt(1 - 0.49), 0, 0];
    const rows = [
      {
        id: 'ap',
        mergeScopeKey: 'cluster-a',
        title: 'Drills reduced',
        summary: '',
        timelineAtMs: 1000,
        evidenceItemIds: ['e1', 'e3'],
        clusterIds: ['cluster-a'],
        primaryEvidenceItemId: 'e1',
        vector: a,
      },
      {
        id: 'nbc',
        mergeScopeKey: 'cluster-b',
        title: 'Exercises cut',
        summary: '',
        timelineAtMs: 2000,
        evidenceItemIds: ['e2'],
        clusterIds: ['cluster-a', 'cluster-b'],
        primaryEvidenceItemId: 'e2',
        vector: b,
      },
    ];
    const identity = planDevelopmentConsolidations(rows, {
      windowHours: 72,
      minCosine: 0.78,
      minTitleJaccard: 0.99,
      minSharedTokens: 8,
    });
    expect(identity).toEqual([{ keeperId: 'ap', loserId: 'nbc', reason: 'cluster' }]);
    expect(
      listUnmergedGrayZonePairs(rows, identity, {
        windowHours: 72,
        minScore: 0.65,
        maxScoreExclusive: 0.78,
        limit: 40,
      }),
    ).toEqual([]);
  });
});

