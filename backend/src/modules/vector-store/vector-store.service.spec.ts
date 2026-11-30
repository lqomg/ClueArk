jest.mock('@qdrant/js-client-rest', () => ({
  QdrantClient: jest.fn().mockImplementation(() => ({})),
}));

import { VectorStoreService } from './vector-store.service';

function buildService() {
  const config = {
    get: jest.fn((key: string) => {
      if (key === 'QDRANT_URL') return 'http://127.0.0.1:6333';
      if (key === 'FEED_EMBEDDING_DIMENSIONS') return '3';
      return undefined;
    }),
  };
  const loggerService = {
    createLogger: jest.fn().mockReturnValue({
      debug: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      log: jest.fn(),
    }),
  };
  return new VectorStoreService(config as never, loggerService as never);
}

describe('VectorStoreService.replaceMonitorFacets', () => {
  it('validates the whole replacement before mutating Qdrant', async () => {
    const service = buildService();
    const client = {
      delete: jest.fn(),
      upsert: jest.fn(),
    };
    Object.assign(service as unknown as Record<string, unknown>, {
      client,
      ready: true,
    });

    await expect(
      service.replaceMonitorFacets(
        '64b64b64b64b64b64b64b64b',
        '64c64c64c64c64c64c64c64c',
        [
          { kind: 'intent', text: 'intent' },
          { kind: 'event', text: 'event' },
        ],
        [[1, 2, 3], [1, 2]],
        0.5,
      ),
    ).rejects.toThrow('embedding_dimension_mismatch');

    expect(client.upsert).not.toHaveBeenCalled();
    expect(client.delete).not.toHaveBeenCalled();
  });

  it('upserts stable points before deleting stale facets', async () => {
    const service = buildService();
    const events: string[] = [];
    const upsert = jest.fn().mockImplementation(async () => {
      events.push('upsert');
    });
    const client = {
      upsert,
      delete: jest.fn().mockImplementation(async () => {
        events.push('delete');
      }),
    };
    Object.assign(service as unknown as Record<string, unknown>, {
      client,
      ready: true,
    });
    const facets = [
      { kind: 'intent' as const, text: 'intent' },
      { kind: 'event' as const, text: 'event' },
    ];
    const vectors = [[1, 2, 3], [3, 2, 1]];

    await service.replaceMonitorFacets(
      '64b64b64b64b64b64b64b64b',
      '64c64c64c64c64c64c64c64c',
      facets,
      vectors,
      0.5,
    );
    const firstIds = (
      upsert.mock.calls[0][1] as {
        points: Array<{ id: string }>;
      }
    ).points.map((point) => point.id);

    await service.replaceMonitorFacets(
      '64b64b64b64b64b64b64b64b',
      '64c64c64c64c64c64c64c64c',
      facets,
      vectors,
      0.5,
    );
    const secondIds = (
      upsert.mock.calls[1][1] as {
        points: Array<{ id: string }>;
      }
    ).points.map((point) => point.id);

    expect(events.slice(0, 2)).toEqual(['upsert', 'delete']);
    expect(secondIds).toEqual(firstIds);
    expect(client.delete).toHaveBeenCalledWith(
      'monitor_facets',
      expect.objectContaining({
        filter: expect.objectContaining({
          must_not: [{ has_id: secondIds }],
        }),
      }),
    );
  });

  it('upserts a batch of feed items in a single Qdrant call and validates dimensions', async () => {
    const service = buildService();
    const client = {
      upsert: jest.fn().mockResolvedValue(undefined),
    };
    Object.assign(service as unknown as Record<string, unknown>, {
      client,
      ready: true,
    });

    await service.upsertFeedItemsBatch([
      {
        id: '64b64b64b64b64b64b64b601',
        vector: [0.1, 0.2, 0.3],
        payload: {
          feedItemId: '64b64b64b64b64b64b64b601',
          sourceId: '64c64c64c64c64c64c64c601',
          publishedAt: 1700000000000,
          title: 'Item 1',
          link: 'https://example.com/1',
          itemKey: 'k1',
          embeddingKind: 'full',
          clusterId: '64b64b64b64b64b64b64b601',
        },
      },
      {
        id: '64b64b64b64b64b64b64b602',
        vector: [0.4, 0.5, 0.6],
        payload: {
          feedItemId: '64b64b64b64b64b64b64b602',
          sourceId: '64c64c64c64c64c64c64c601',
          publishedAt: 1700000001000,
          title: 'Item 2',
          link: 'https://example.com/2',
          itemKey: 'k2',
          embeddingKind: 'full',
          clusterId: '64b64b64b64b64b64b64b602',
        },
      },
    ]);

    expect(client.upsert).toHaveBeenCalledTimes(1);
    const [, body] = client.upsert.mock.calls[0] as [string, { wait: boolean; points: unknown[] }];
    expect(body.wait).toBe(true);
    expect(body.points).toHaveLength(2);
  });
});
