# 信源说明

观枢当前支持的信源类型，以及如何通过**进程内 Adapter 注册表**扩展。

English: [`sources.md`](./sources.md)

## 文档形状

Mongo `Source`（不再并列 `rss` / `web` / `social` 字段）：

| 字段 | 作用 |
|------|------|
| `kind` | `rss` \| `web` \| `social` |
| `config` | 静态配置（由 Adapter `parseConfig` 校验） |
| `crawl` | 运行态：`lastSuccessAt` / `lastErrorAt` / `lastError` / `cursor` / `contentHash` |
| `fingerprint` | 身份键；**公式在 Adapter**；是否冲突由 `SourcesService` 查库判定 |

各 kind 的 `config` 约定：

- `rss`: `{ feedUrl, siteUrl?, titleHint? }`
- `web`: `{ url, mode?, 选择器..., includePatterns?, excludePatterns? }`
- `social`: `{ platform, userId, screenName, profileUrl?, bio? }`（水位在 `crawl.cursor`）

内置信源：`data/built-in-catalog.json`（条目使用 `config`）。

## 类型与 Adapter

| 类型 | Worker 任务 | Adapter |
|------|-------------|---------|
| `rss` | `source_poll` | `RssSourceAdapter` |
| `web` | `source_poll` | `WebSourceAdapter` |
| `social` | `crawl_social` | `SocialSourceAdapter` |

代码：`backend/src/modules/sources/adapters/`。

### 指纹与去重

1. **信源身份**：`adapter.buildFingerprint(config)`；`SourcesService` 做唯一性冲突。
2. **条目去重**：`FeedIngestService`（guid / itemKey）；Adapter 保证标准化条目有稳定外部 id。

`fingerprint.util.ts` 只保留无 kind 工具（如 `fingerprintUrlKey`），不再有 kind 总开关。

### 社交平台 / 上游

默认 `SocialUpstream` 为 Twidata（`SOCIAL_UPSTREAM`）。环境变量：`TWIDATA_BASE_URL`、`TWIDATA_API_KEY`。

## 如何扩展

- **新平台**：枚举 + `SocialPlatformHandler` + Upstream 支持，在 `SourcesModule` 注册。
- **新上游**：实现 `SocialUpstream`，改绑 `SOCIAL_UPSTREAM`。
- **新 kind**：扩 `SOURCE_KIND` + `config` 约定 + `SourceIngestAdapter`（含 `parseConfig` / `buildFingerprint`）+ admin `SOURCE_ADAPTER_FORM_META`。

## 相关

- 架构：[`architecture.md`](./architecture.md)
- 环境变量：[`.env.example`](../.env.example)
