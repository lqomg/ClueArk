# Sources · 信源说明

What ClueArk can ingest today, and how to extend via the **in-process Adapter Registry**.  
观枢当前支持的信源类型，以及如何通过进程内 Adapter 注册表扩展。

中文版：[`sources_zh.md`](./sources_zh.md)

## Document shape

Mongo `Source` (no parallel `rss` / `web` / `social` fields):

| Field | Role |
|-------|------|
| `kind` | `rss` \| `web` \| `social` (`SOURCE_KIND`) |
| `config` | Static kind config (validated by the Adapter) |
| `crawl` | Runtime: `lastSuccessAt`, `lastErrorAt`, `lastError`, `cursor`, `contentHash` |
| `fingerprint` | Unique identity key; **formula lives on the Adapter**; conflict checks stay in `SourcesService` |

Example `config` by kind:

- `rss`: `{ feedUrl, siteUrl?, titleHint? }`
- `web`: `{ url, mode?, selectors..., includePatterns?, excludePatterns? }`
- `social`: `{ platform, userId, screenName, profileUrl?, bio? }` (watermark → `crawl.cursor`)

Built-in seeds: `data/built-in-catalog.json` (entries use `config`).

## Kinds & adapters

| Kind | Worker job | Adapter |
|------|------------|---------|
| `rss` | `source_poll` | `RssSourceAdapter` |
| `web` | `source_poll` | `WebSourceAdapter` |
| `social` | `crawl_social` | `SocialSourceAdapter` |

Code: `backend/src/modules/sources/adapters/`.

### Fingerprint & dedupe

1. **Source identity**: `adapter.buildFingerprint(config)` → string; `SourcesService` enforces uniqueness.
2. **Item dedupe**: `FeedIngestService` (guid / itemKey); adapters only need stable external ids on normalized items.

`fingerprint.util.ts` only keeps shared helpers (`fingerprintUrlKey`, `contentHash`) — no kind switch.

### Social platforms / upstream

| Platform | Handler |
|----------|---------|
| `x` | `XPlatformHandler` |
| `truthsocial` | `TruthSocialPlatformHandler` |

Default `SocialUpstream`: `TwidataSocialUpstream` (`SOCIAL_UPSTREAM`). Env: `TWIDATA_BASE_URL`, `TWIDATA_API_KEY`.

## How to extend

- **New social platform**: enum + `SocialPlatformHandler` + upstream support; register in `SourcesModule`.
- **New upstream**: implement `SocialUpstream`, rebind `SOCIAL_UPSTREAM`.
- **New kind**: `SOURCE_KIND` + typed `config` convention + `SourceIngestAdapter` (`parseConfig`, `buildFingerprint`, `ingest`, …) + admin `SOURCE_ADAPTER_FORM_META`.

## Related

- Architecture: [`architecture.md`](./architecture.md)
- Env: [`.env.example`](../.env.example)
