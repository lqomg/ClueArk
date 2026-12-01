# Sources · 信源说明

What ClueArk can ingest today, and how to extend via the **in-process Adapter Registry**.

中文版：[`sources_zh.md`](./sources_zh.md)

## Document shape

Mongo `Source` document:

| Field | Role |
|-------|------|
| `kind` | `rss` \| `web` \| `social` (`SOURCE_KIND`) |
| `config` | Static kind config (validated by the Adapter’s `parseConfig`) |
| `crawl` | Runtime: `lastSuccessAt`, `lastErrorAt`, `lastError`, `cursor`, `contentHash` |
| `fingerprint` | Unique identity key; **formula lives on the Adapter**; conflict checks stay in `SourcesService` |

`config` by kind (types in `backend/src/modules/sources/source-config.types.ts`):

- `rss`: `{ feedUrl, siteUrl?, titleHint? }`
- `web`: `{ url, mode?, selectors..., includePatterns?, excludePatterns? }`
- `social`: `{ platform, userId, screenName, profileUrl?, bio? }` (watermark → `crawl.cursor`)

Built-in seeds: `data/built-in-catalog.json` (entries use `config`).

Schema: `backend/src/modules/sources/schemas/source.schema.ts`.

## Kinds & adapters

| Kind | Worker job | Adapter |
|------|------------|---------|
| `rss` | `source_poll` | `RssSourceAdapter` |
| `web` | `source_poll` | `WebSourceAdapter` |
| `social` | `crawl_social` | `SocialSourceAdapter` |

Code: `backend/src/modules/sources/adapters/`.

Contract: `SourceIngestAdapter` in `source-ingest.adapter.ts` (`parseConfig` / `buildFingerprint` / `toJobEnqueue` / `ingest`, …).  
Registration: `SourcesModule` injects `SOURCE_INGEST_ADAPTERS`; `SourceAdapterRegistry` routes by `kind`.

### Fingerprint & dedupe

1. **Source identity**: `adapter.buildFingerprint(config)` → string; `SourcesService` enforces uniqueness.
2. **Item dedupe**: `FeedIngestService` (guid / itemKey); adapters need stable external ids on normalized items.

Shared helpers: `fingerprint.util.ts` (e.g. `fingerprintUrlKey`).

### Social platforms / upstream

| Platform | Handler |
|----------|---------|
| `x` | `XPlatformHandler` |
| `truthsocial` | `TruthSocialPlatformHandler` |

**Built-in upstreams: Twidata + TweetAPI** (DI token `SOCIAL_UPSTREAM`, selected by `RoutedSocialUpstream`).

| Deploy hint | `SOCIAL_UPSTREAM_VENDOR` | X API key | Notes |
|-------------|--------------------------|-----------|-------|
| Mainland China worker | `twidata` (default) | `TWIDATA_API_KEY` | Default base `https://twidata.wvovw.com` |
| Overseas worker | `tweetapi` | `TWEETAPI_API_KEY` | Default base `https://api.tweetapi.com` |

**Truth Social always uses Twidata** (independent of the X vendor). Overseas Truth still needs a reachable Twidata key.

Social fetch is vendor-agnostic: callers use `SocialUpstream` (`resolveXUser` / `fetchPosts` → `SocialIngestItemDto[]`), then `FeedIngestService.ingestSocialBatch`. You can still add:

- [X / Twitter official API](https://developer.x.com/)
- A self-hosted proxy or other protocol

New vendors: implement `SocialUpstream`, wire into `RoutedSocialUpstream` (or rebind DI), and extend `SOCIAL_UPSTREAM_VENDOR`.

## How to extend

Three layers, smallest change first:

1. **New social platform** (still `kind=social`)
2. **New upstream** (swap vendor: official X API / TweetAPI / …) — implement `SocialUpstream`
3. **New kind** — full `SourceIngestAdapter`

### 1. New social platform

Use when the account model stays the same; only the site differs (e.g. Mastodon).

Template (**do not** register in production Module):

- `backend/src/modules/sources/adapters/social/example.platform-handler.ts`
- Live examples: `x.platform-handler.ts`, `truthsocial.platform-handler.ts`

Steps:

1. Add the platform in `social-platform.ts` (`SOCIAL_PLATFORM` / `SOCIAL_PLATFORMS` / `parseSocialPlatform`).
2. Implement `SocialPlatformHandler` (`profileUrl`, `pickNewerPostId`).
3. Register it on `SOCIAL_PLATFORM_HANDLERS` in `SourcesModule`.
4. Teach the current `SocialUpstream` about the platform (`supportsPlatform` + `fetchPosts`, or new upstream methods).
5. Sync admin: `admin-web/src/shared/constants/index.ts` (`SOCIAL_PLATFORMS`) and form labels.

Handler sketch:

```typescript
import { Injectable } from '@nestjs/common';
import { SOCIAL_PLATFORM } from '../../social-platform';
import {
  defaultPickNewerPostId,
  type SocialPlatformHandler,
} from './social-platform.handler';

@Injectable()
export class MastodonPlatformHandler implements SocialPlatformHandler {
  readonly platform = SOCIAL_PLATFORM.MASTODON; // declare in social-platform.ts first

  profileUrl(screenName: string): string {
    const sn = screenName.replace(/^@/, '').trim();
    return `https://mastodon.social/@${encodeURIComponent(sn)}`;
  }

  pickNewerPostId(current: string | null | undefined, candidate: string): string {
    return defaultPickNewerPostId(current, candidate);
  }
}
```

Wire in `SourcesModule` (alongside X / Truth Social):

```typescript
{
  provide: SOCIAL_PLATFORM_HANDLERS,
  useFactory: (x, truth, mastodon) => [x, truth, mastodon],
  inject: [XPlatformHandler, TruthSocialPlatformHandler, MastodonPlatformHandler],
}
```

### 2. New upstream (`SocialUpstream`)

Use when swapping the post-fetch API (official X, TweetAPI, self-hosted gateway, …). Platform handlers (`x` / `truthsocial` URLs, watermark compare) usually stay.

| Role | File |
|------|------|
| Interface | `adapters/social/social-upstream.ts` |
| Router | `adapters/social/routed.social-upstream.ts` (`SOCIAL_UPSTREAM_VENDOR`) |
| Twidata | `adapters/social/twidata.social-upstream.ts` |
| TweetAPI | `adapters/social/tweetapi.social-upstream.ts` |
| Mapping (Twidata) | `backend/src/modules/twidata/social-fetch.mapper.ts` |
| Mapping (TweetAPI) | `backend/src/modules/tweetapi/social-fetch.mapper.ts` |
| Stub | `adapters/social/stub.social-upstream.ts` |
| DI binding | `backend/src/modules/twidata/twidata.module.ts` → `RoutedSocialUpstream` |
| Consumers | `SocialFetchService` / `SocialXResolverService` (`@Inject(SOCIAL_UPSTREAM)`) |

Minimal shape:

```typescript
@Injectable()
export class MySocialUpstream implements SocialUpstream {
  readonly id = 'my-upstream'; // e.g. 'x-official' / 'tweetapi'

  isConfigured(): boolean {
    return Boolean(this.config.get('MY_UPSTREAM_API_KEY'));
  }

  supportsPlatform(platform: SocialPlatform): boolean {
    // X-only providers may return platform === SOCIAL_PLATFORM.X
    return platform === SOCIAL_PLATFORM.X || platform === SOCIAL_PLATFORM.TRUTHSOCIAL;
  }

  async fetchPosts(query: SocialUpstreamFetchQuery): Promise<SocialUpstreamFetchResult> {
    // 1) Call official X / TweetAPI / your gateway
    // 2) Map to SocialIngestItemDto[] (see dto/social-ingest.dto.ts)
    return { items, fetched: items.length };
  }
}
```

Rebind (replace default Twidata):

```typescript
{ provide: SOCIAL_UPSTREAM, useExisting: MySocialUpstream }
```

Ensure the Module is imported on the `SourcesModule` / Worker dependency chain. After mapping, items land in the same `FeedItem` store as RSS/Web.

### 3. New kind (`SourceIngestAdapter`)

Use when RSS / Web / Social cannot cover the ingest shape.

Reference: `rss.source-adapter.ts`, `web.source-adapter.ts`, `social.source-adapter.ts`.

Checklist:

| Step | Where |
|------|--------|
| Add kind constant | `SOURCE_KIND` / `SOURCE_KINDS` in `source-kind.ts` |
| Define `config` type | `source-config.types.ts`; extend `SourceConfig` union |
| Implement adapter | New `*.source-adapter.ts` implementing `SourceIngestAdapter` |
| Register adapter | `SOURCE_INGEST_ADAPTERS` factory in `SourcesModule` |
| Worker job | Job type from `toJobEnqueue`; extend `job.types` + consumer if needed |
| Admin form | `SOURCE_KINDS` + `SOURCE_ADAPTER_FORM_META` in admin constants; form fields |
| Built-in catalog (optional) | `data/built-in-catalog.json` |

`parseConfig` / `buildFingerprint` sketch (RSS-like):

```typescript
parseConfig(raw: Record<string, unknown>): MySourceConfig {
  const endpoint = String(raw.endpoint ?? '').trim();
  if (!endpoint) throw new BadRequestException('my_endpoint_required');
  return { endpoint };
}

buildFingerprint(config: SourceConfig | Record<string, unknown>): string | null {
  const endpoint = String((config as MySourceConfig).endpoint ?? '').trim();
  const key = endpoint ? fingerprintUrlKey(endpoint) : null;
  return key ? `mykind|${key}` : null;
}
```

Register:

```typescript
{
  provide: SOURCE_INGEST_ADAPTERS,
  useFactory: (rss, web, social, my) => [rss, web, social, my],
  inject: [RssSourceAdapter, WebSourceAdapter, SocialSourceAdapter, MySourceAdapter],
}
```

`formMeta` drives admin display (see `source-form.meta.ts`); keep the frontend mirror `SOURCE_ADAPTER_FORM_META` in sync.

## Related

- Architecture: [`architecture.md`](./architecture.md)
- Env: [`.env.example`](../.env.example)
