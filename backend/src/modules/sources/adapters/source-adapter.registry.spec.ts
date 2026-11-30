import { SOURCE_KIND } from '../source-kind';
import { SourceAdapterRegistry } from './source-adapter.registry';
import type {
  SourceAdapterView,
  SourceIngestAdapter,
  SourceJobEnqueue,
} from './source-ingest.adapter';
import type { SourceFormMeta } from './source-form.meta';
import type { CrawlSocialPayload, SourcePollPayload } from '../../job-center/job.types';
import type { SourceConfig } from '../source-config.types';

function fakeAdapter(
  kind: (typeof SOURCE_KIND)[keyof typeof SOURCE_KIND],
  jobType: 'source_poll' | 'crawl_social',
): SourceIngestAdapter {
  const formMeta: SourceFormMeta = {
    kind,
    labelKey: `test.${kind}`,
    jobType,
    requiresExternalConfig: jobType === 'crawl_social',
  };
  return {
    kind,
    formMeta,
    parseConfig: (raw) => raw as SourceConfig,
    buildFingerprint: (_config: SourceConfig | Record<string, unknown>) => `${kind}|fp`,
    openUrl: (_s: SourceAdapterView) => 'https://example.com',
    lastSuccessAt: () => null,
    canEnqueue: () => true,
    isIngestConfigured: () => true,
    toJobEnqueue: (source: SourceAdapterView): SourceJobEnqueue | null => {
      if (jobType === 'crawl_social') {
        return {
          type: 'crawl_social',
          payload: {
            sourceId: String(source._id ?? '1'),
            platform: 'x',
            userId: '1',
            screenName: 'a',
          },
        };
      }
      return {
        type: 'source_poll',
        payload: { sourceId: String(source._id ?? '1'), kind: kind as 'rss' | 'web' },
      };
    },
    ingest: async (_p: SourcePollPayload | CrawlSocialPayload) => ({ upserted: 0 }),
  };
}

describe('SourceAdapterRegistry', () => {
  it('registers all kinds and routes get/pollKinds', () => {
    const registry = new SourceAdapterRegistry([
      fakeAdapter(SOURCE_KIND.RSS, 'source_poll'),
      fakeAdapter(SOURCE_KIND.WEB, 'source_poll'),
      fakeAdapter(SOURCE_KIND.SOCIAL, 'crawl_social'),
    ]);
    registry.onModuleInit();

    expect(registry.get(SOURCE_KIND.RSS).kind).toBe(SOURCE_KIND.RSS);
    expect(registry.pollKinds().sort()).toEqual([SOURCE_KIND.RSS, SOURCE_KIND.WEB].sort());
    expect(registry.socialCrawlKinds()).toEqual([SOURCE_KIND.SOCIAL]);
    expect(registry.formMetas()).toHaveLength(3);
  });

  it('allows a fourth fake kind when registered after init via register()', () => {
    const registry = new SourceAdapterRegistry([
      fakeAdapter(SOURCE_KIND.RSS, 'source_poll'),
      fakeAdapter(SOURCE_KIND.WEB, 'source_poll'),
      fakeAdapter(SOURCE_KIND.SOCIAL, 'crawl_social'),
    ]);
    registry.onModuleInit();

    const extra = fakeAdapter(SOURCE_KIND.RSS, 'source_poll');
    expect(() => registry.register(extra)).toThrow(/duplicate/);
  });

  it('throws when a required kind is missing', () => {
    const registry = new SourceAdapterRegistry([
      fakeAdapter(SOURCE_KIND.RSS, 'source_poll'),
      fakeAdapter(SOURCE_KIND.WEB, 'source_poll'),
    ]);
    expect(() => registry.onModuleInit()).toThrow(/source_adapter_missing/);
  });
});
