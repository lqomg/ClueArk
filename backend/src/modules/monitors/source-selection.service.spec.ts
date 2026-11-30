import { SourceSelectionService } from './source-selection.service';

function chainResult<T>(result: T) {
  return {
    sort: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(result),
  };
}

function candidate(partial: {
  id: string;
  displayName: string;
  kind?: string;
  score?: number;
  recentTopicHits?: number;
  recentTopicEntityHits?: number;
  recentTopicAvgScore?: number;
}) {
  return {
    id: partial.id,
    displayName: partial.displayName,
    kind: partial.kind ?? 'rss',
    score: partial.score ?? 1,
    profile: {
      summary: '',
      coverage: '',
      exclusions: '',
      tags: [],
      geoMarkets: [],
      verticals: [],
      industries: [],
      languages: [],
      contentTypes: [],
      updateCadence: 'daily',
      audience: 'professional',
      sourceRole: 'media',
    },
    recentTopicHits: partial.recentTopicHits,
    recentTopicAvgScore: partial.recentTopicAvgScore,
    recentTopicEntityHits: partial.recentTopicEntityHits,
  };
}

describe('SourceSelectionService', () => {
  const emptyIntent = {
    description: 'niche local policy monitor',
    keywords: [],
    entities: [],
    tags: [],
    geoMarkets: [],
    verticals: [],
    industries: [],
    languages: [],
    contentTypes: [],
    sourceRoles: [],
    updateCadences: [],
    audiences: [],
  };

  it('does not pad candidates from unrelated enabled sources when semantic and structured recall are empty', async () => {
    const sourceModel = {
      find: jest
        .fn()
        .mockReturnValueOnce(chainResult([{ _id: '507f1f77bcf86cd799439011' }]))
        .mockReturnValueOnce(
          chainResult([
            {
              _id: '507f1f77bcf86cd799439011',
              kind: 'rss',
              displayName: 'Generic Tech News',
              sourceProfile: {
                summary: 'General technology news',
                coverage: 'Broad global technology updates unrelated to the requested local policy topic.',
                tags: ['technology'],
                geoMarkets: ['global'],
                verticals: ['tech-news'],
                industries: ['technology'],
                languages: ['en'],
                contentTypes: ['news'],
                updateCadence: 'daily',
                audience: 'professional',
                sourceRole: 'media',
                confidence: 'manual',
              },
            },
          ]),
        ),
    };
    const vectorStore = {
      searchSourceProfilesByVector: jest.fn().mockResolvedValue([]),
    };
    const loggerService = {
      createLogger: jest.fn().mockReturnValue({
        debug: jest.fn(),
      }),
    };

    const service = new SourceSelectionService(
      sourceModel as never,
      vectorStore as never,
      loggerService as never,
    );

    await expect(
      service.selectCandidates({
        intent: emptyIntent,
        queryVector: [0.1, 0.2],
        limit: 30,
      }),
    ).resolves.toEqual([]);
  });

  it('aggregates behavior evidence across monitor semantic facets', async () => {
    const sourceId = '507f1f77bcf86cd799439011';
    const vectorStore = {
      searchFeedItemsByMonitorVectorGlobal: jest
        .fn()
        .mockResolvedValueOnce([
          { score: 0.82, payload: { sourceId, clusterId: 'c1', title: 'Facet A' } },
        ])
        .mockResolvedValueOnce([
          { score: 0.88, payload: { sourceId, clusterId: 'c2', title: 'Facet B' } },
        ]),
    };
    const service = new SourceSelectionService(
      {} as never,
      vectorStore as never,
      { createLogger: jest.fn().mockReturnValue({ debug: jest.fn(), warn: jest.fn() }) } as never,
    );

    const result = await service.collectBehaviorCandidates(undefined, [[0.1], [0.2]]);

    expect(vectorStore.searchFeedItemsByMonitorVectorGlobal).toHaveBeenCalledTimes(2);
    expect(result.get(sourceId)).toEqual({
      hitCount: 2,
      avgScore: 0.85,
      sampleTitles: ['Facet A', 'Facet B'],
      hardHitCount: 0,
      hardSampleTitles: [],
    });
  });

  it('marks hard behavior when hit titles contain monitor entities', async () => {
    const sourceId = '507f1f77bcf86cd799439011';
    const vectorStore = {
      searchFeedItemsByMonitorVectorGlobal: jest.fn().mockResolvedValue([
        {
          score: 0.9,
          payload: { sourceId, clusterId: 'c1', title: 'Jeon Jong-seo joins new drama' },
        },
        {
          score: 0.8,
          payload: { sourceId, clusterId: 'c2', title: 'Busan festival Korean cinema lineup' },
        },
      ]),
    };
    const service = new SourceSelectionService(
      {} as never,
      vectorStore as never,
      { createLogger: jest.fn().mockReturnValue({ debug: jest.fn(), warn: jest.fn() }) } as never,
    );

    const result = await service.collectBehaviorCandidates([0.1], [], {
      entities: ['全钟瑞', 'Jeon Jong-seo'],
    });

    const evidence = result.get(sourceId);
    expect(evidence).toMatchObject({
      hitCount: 2,
      hardHitCount: 1,
      hardSampleTitles: ['Jeon Jong-seo joins new drama'],
      sampleTitles: ['Jeon Jong-seo joins new drama', 'Busan festival Korean cinema lineup'],
    });
    expect(evidence!.avgScore).toBeCloseTo(0.85, 10);
  });

  it('keeps soft-only evidence when titles lack entities (no hard hits)', async () => {
    const sourceId = '507f1f77bcf86cd799439011';
    const vectorStore = {
      searchFeedItemsByMonitorVectorGlobal: jest.fn().mockResolvedValue([
        {
          score: 0.88,
          payload: { sourceId, clusterId: 'c1', title: 'Busan festival Korean cinema lineup' },
        },
        {
          score: 0.81,
          payload: { sourceId, clusterId: 'c2', title: 'Another festival roundup' },
        },
      ]),
    };
    const service = new SourceSelectionService(
      {} as never,
      vectorStore as never,
      { createLogger: jest.fn().mockReturnValue({ debug: jest.fn(), warn: jest.fn() }) } as never,
    );

    const result = await service.collectBehaviorCandidates([0.1], [], {
      entities: ['全钟瑞', 'Jeon Jong-seo'],
    });

    expect(result.get(sourceId)).toEqual({
      hitCount: 2,
      avgScore: 0.845,
      sampleTitles: ['Busan festival Korean cinema lineup', 'Another festival roundup'],
      hardHitCount: 0,
      hardSampleTitles: [],
    });
  });

  it('includes soft-threshold behavior sources in catalog evidence map', async () => {
    const sourceId = '507f1f77bcf86cd799439012';
    const vectorStore = {
      searchFeedItemsByMonitorVectorGlobal: jest.fn().mockResolvedValue([
        { score: 0.72, payload: { sourceId, clusterId: 'c1', title: 'Soft hit' } },
        { score: 0.7, payload: { sourceId, clusterId: 'c2', title: 'Soft hit 2' } },
      ]),
    };
    const service = new SourceSelectionService(
      {} as never,
      vectorStore as never,
      { createLogger: jest.fn().mockReturnValue({ debug: jest.fn(), warn: jest.fn() }) } as never,
    );

    const result = await service.collectBehaviorCandidates([0.1]);
    expect(result.get(sourceId)).toEqual({
      hitCount: 2,
      avgScore: 0.71,
      sampleTitles: ['Soft hit', 'Soft hit 2'],
      hardHitCount: 0,
      hardSampleTitles: [],
    });
  });

  it('assembles catalog with behavior quota then profile fallback, then leftover behavior', () => {
    const service = new SourceSelectionService(
      {} as never,
      {} as never,
      { createLogger: jest.fn().mockReturnValue({ debug: jest.fn() }) } as never,
    );

    const mk = (
      id: string,
      opts: { hits?: number; avg?: number; score: number; role?: string },
    ) => ({
      id,
      displayName: id,
      kind: 'rss',
      score: opts.score,
      profile: {
        summary: '',
        coverage: '',
        exclusions: '',
        tags: [],
        geoMarkets: [],
        verticals: [],
        industries: [],
        languages: [],
        contentTypes: [],
        updateCadence: '',
        audience: '',
        sourceRole: opts.role ?? 'media',
      },
      ...(opts.hits
        ? {
            recentTopicHits: opts.hits,
            recentTopicAvgScore: opts.avg ?? 0.8,
            sampleMatchedTitles: ['t'],
          }
        : {}),
    });

    const candidates = [
      mk('b1', { hits: 5, avg: 0.9, score: 200 }),
      mk('b2', { hits: 4, avg: 0.85, score: 190 }),
      mk('b3', { hits: 3, avg: 0.8, score: 180 }),
      mk('b4', { hits: 2, avg: 0.78, score: 170 }),
      mk('p1', { score: 95 }),
      mk('p2', { score: 90 }),
      mk('p3', { score: 85 }),
    ];

    const assembled = (
      service as unknown as {
        assembleCatalog: (
          c: typeof candidates,
          limit: number,
        ) => typeof candidates;
      }
    ).assembleCatalog(candidates, 6);

    expect(assembled).toHaveLength(6);
    // 45% of 6 => 2 behavior seats first, then profile fallback, then leftover behavior
    const ids = assembled.map((c) => c.id);
    expect(ids.slice(0, 2)).toEqual(['b1', 'b2']);
    expect(ids).toEqual(expect.arrayContaining(['p1', 'p2', 'p3']));
    expect(ids.filter((id) => id.startsWith('b')).length).toBeGreaterThanOrEqual(2);
  });

  it('rankForTrackMode prefers entity-backed and subject social sources in activity mode', () => {
    const service = new SourceSelectionService(
      {} as never,
      {} as never,
      { createLogger: jest.fn().mockReturnValue({ debug: jest.fn() }) } as never,
    );
    const ranked = service.rankForTrackMode(
      [
        candidate({
          id: 'media',
          displayName: 'Politico White House',
          kind: 'rss',
          score: 300,
          recentTopicHits: 20,
          recentTopicAvgScore: 0.9,
        }),
        candidate({
          id: 'trump-social',
          displayName: 'Donald J. Trump',
          kind: 'social',
          score: 50,
          recentTopicHits: 0,
        }),
        candidate({
          id: 'entity-hit',
          displayName: 'AP Politics',
          kind: 'rss',
          score: 200,
          recentTopicHits: 8,
          recentTopicEntityHits: 3,
          recentTopicAvgScore: 0.7,
        }),
      ],
      'activity',
      ['Donald Trump', 'Trump'],
    );
    expect(ranked.map((c) => c.id)).toEqual(['entity-hit', 'trump-social', 'media']);
  });

  it('rankForTrackMode leaves order unchanged for state_change', () => {
    const service = new SourceSelectionService(
      {} as never,
      {} as never,
      { createLogger: jest.fn().mockReturnValue({ debug: jest.fn() }) } as never,
    );
    const input = [
      candidate({ id: 'a', displayName: 'A', score: 10 }),
      candidate({ id: 'b', displayName: 'B', score: 9 }),
    ];
    expect(service.rankForTrackMode(input, 'state_change', ['A']).map((c) => c.id)).toEqual([
      'a',
      'b',
    ]);
  });
});
