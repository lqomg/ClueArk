# 信源说明

观枢当前支持的信源类型，以及如何通过**进程内 Adapter 注册表**扩展。

English: [`sources.md`](./sources.md)

## 文档形状

Mongo `Source` 文档：

| 字段 | 作用 |
|------|------|
| `kind` | `rss` \| `web` \| `social`（见 `SOURCE_KIND`） |
| `config` | 静态配置（由对应 Adapter 的 `parseConfig` 校验） |
| `crawl` | 运行态：`lastSuccessAt` / `lastErrorAt` / `lastError` / `cursor` / `contentHash` |
| `fingerprint` | 身份键；**公式在 Adapter**；是否冲突由 `SourcesService` 查库判定 |

各 kind 的 `config` 约定（类型定义见 `backend/src/modules/sources/source-config.types.ts`）：

- `rss`: `{ feedUrl, siteUrl?, titleHint? }`
- `web`: `{ url, mode?, 选择器..., includePatterns?, excludePatterns? }`
- `social`: `{ platform, userId, screenName, profileUrl?, bio? }`（水位在 `crawl.cursor`）

内置信源：`data/built-in-catalog.json`（条目使用 `config`）。

Schema：`backend/src/modules/sources/schemas/source.schema.ts`。

## 类型与 Adapter

| 类型 | Worker 任务 | Adapter |
|------|-------------|---------|
| `rss` | `source_poll` | `RssSourceAdapter` |
| `web` | `source_poll` | `WebSourceAdapter` |
| `social` | `crawl_social` | `SocialSourceAdapter` |

目录：`backend/src/modules/sources/adapters/`。

接口契约：`source-ingest.adapter.ts` 中的 `SourceIngestAdapter`（`parseConfig` / `buildFingerprint` / `toJobEnqueue` / `ingest` 等）。  
注册：`SourcesModule` 通过 `SOURCE_INGEST_ADAPTERS` 注入列表，由 `SourceAdapterRegistry` 按 `kind` 路由。

### 指纹与去重

1. **信源身份**：`adapter.buildFingerprint(config)`；`SourcesService` 做唯一性冲突。
2. **条目去重**：`FeedIngestService`（guid / itemKey）；Adapter 保证标准化条目有稳定外部 id。

共享工具：`fingerprint.util.ts`（如 `fingerprintUrlKey`）。

### 社交平台 / 上游

| 平台 | Handler |
|------|---------|
| `x` | `XPlatformHandler` |
| `truthsocial` | `TruthSocialPlatformHandler` |

**默认上游是 Twidata**（DI token：`SOCIAL_UPSTREAM`，在 `TwidataModule` 绑定为 `TwidataSocialUpstream`）。  
环境变量：`TWIDATA_BASE_URL`、`TWIDATA_API_KEY`。

社交拉帖与具体供应商解耦：业务只依赖 `SocialUpstream` 接口（`fetchPosts` → `SocialIngestItemDto[]`），再经 `FeedIngestService.ingestSocialBatch` 写入统一的 `FeedItem`。因此 **可以换成别的 X / Twitter 数据源**，例如：

- [X / Twitter 官方 API](https://developer.x.com/)
- 第三方聚合服务（如 [TweetAPI](https://tweetapi.com/) 等）
- 自建代理 / 其它兼容协议

仓库**未内置**上述替代实现；默认仅提供 Twidata。更换方式是实现自己的 `SocialUpstream` 并改 DI 绑定（见下方「新上游」），**不是**改某个 `SOCIAL_VENDOR=` 环境变量即可热切换。Truth Social 若仍要用，新上游也需自行覆盖对应 `supportsPlatform` / `fetchPosts` 分支。

## 如何扩展

扩展分三层，按改动量从小到大：

1. **新社交平台**（仍是 `kind=social`）— 只加平台差异
2. **新上游**（替换拉帖供应商，如官方 X API / TweetAPI）— 实现 `SocialUpstream`
3. **新 kind**（全新信源类型）— 实现完整 `SourceIngestAdapter`

### 1. 新社交平台

适用于：还是社交账号模型，只是多一个站点（例如 Mastodon）。

参考模板（**不要**注册到生产 Module）：

- `backend/src/modules/sources/adapters/social/example.platform-handler.ts`
- 现网示例：`x.platform-handler.ts`、`truthsocial.platform-handler.ts`

步骤：

1. 在 `social-platform.ts` 增加平台常量，并更新 `SOCIAL_PLATFORMS` / `parseSocialPlatform`。
2. 新增 `SocialPlatformHandler`（至少实现 `profileUrl`、`pickNewerPostId`）。
3. 在 `SourcesModule` 注册到 `SOCIAL_PLATFORM_HANDLERS`。
4. 让当前 `SocialUpstream` 认识该平台（`supportsPlatform` + `fetchPosts` 分支，或新增上游方法）。
5. 同步管理端：`admin-web/src/shared/constants/index.ts` 的 `SOCIAL_PLATFORMS`，以及表单文案。

Handler 骨架：

```typescript
import { Injectable } from '@nestjs/common';
import { SOCIAL_PLATFORM } from '../../social-platform';
import {
  defaultPickNewerPostId,
  type SocialPlatformHandler,
} from './social-platform.handler';

@Injectable()
export class MastodonPlatformHandler implements SocialPlatformHandler {
  readonly platform = SOCIAL_PLATFORM.MASTODON; // 先在 social-platform.ts 声明

  profileUrl(screenName: string): string {
    const sn = screenName.replace(/^@/, '').trim();
    return `https://mastodon.social/@${encodeURIComponent(sn)}`;
  }

  pickNewerPostId(current: string | null | undefined, candidate: string): string {
    return defaultPickNewerPostId(current, candidate);
  }
}
```

在 `SourcesModule` 中挂上（与现有 `X` / `TruthSocial` 并列）：

```typescript
{
  provide: SOCIAL_PLATFORM_HANDLERS,
  useFactory: (x, truth, mastodon) => [x, truth, mastodon],
  inject: [XPlatformHandler, TruthSocialPlatformHandler, MastodonPlatformHandler],
}
```

### 2. 新上游（SocialUpstream）

适用于：换一套拉帖 API（官方 X、TweetAPI、自建网关等），平台 Handler（`x` / `truthsocial` URL、水位比较）通常可复用。

| 角色 | 文件 |
|------|------|
| 接口 | `adapters/social/social-upstream.ts` |
| 默认实现 | `adapters/social/twidata.social-upstream.ts` |
| 映射参考（Twidata → ingest DTO） | `backend/src/modules/twidata/social-fetch.mapper.ts` |
| 测试桩 | `adapters/social/stub.social-upstream.ts` |
| DI 绑定 | `backend/src/modules/twidata/twidata.module.ts` |
| 消费方 | `SocialFetchService`（`@Inject(SOCIAL_UPSTREAM)`） |

最小实现形状：

```typescript
@Injectable()
export class MySocialUpstream implements SocialUpstream {
  readonly id = 'my-upstream'; // 例如 'x-official' / 'tweetapi'

  isConfigured(): boolean {
    return Boolean(this.config.get('MY_UPSTREAM_API_KEY'));
  }

  supportsPlatform(platform: SocialPlatform): boolean {
    // 只接 X 时可仅返回 platform === SOCIAL_PLATFORM.X
    return platform === SOCIAL_PLATFORM.X || platform === SOCIAL_PLATFORM.TRUTHSOCIAL;
  }

  async fetchPosts(query: SocialUpstreamFetchQuery): Promise<SocialUpstreamFetchResult> {
    // 1) 调官方 X / TweetAPI / 自建 API
    // 2) 映射为 SocialIngestItemDto[]（字段约定见 dto/social-ingest.dto.ts）
    return { items, fetched: items.length };
  }
}
```

换绑（替换默认 Twidata）：

```typescript
{ provide: SOCIAL_UPSTREAM, useExisting: MySocialUpstream }
```

并保证该 Module 被 `SourcesModule` / Worker 依赖链 import。映射完成后，下游入库与 RSS/Web 一样进入统一 `FeedItem`。

### 3. 新 kind（SourceIngestAdapter）

适用于：RSS / Web / Social 都盖不住的全新采集形态。

对照实现：`rss.source-adapter.ts`、`web.source-adapter.ts`、`social.source-adapter.ts`。

建议清单：

| 步骤 | 位置 |
|------|------|
| 增加 kind 常量 | `source-kind.ts` 的 `SOURCE_KIND` / `SOURCE_KINDS` |
| 定义 `config` 类型 | `source-config.types.ts`，并入 `SourceConfig` 联合类型 |
| 实现 Adapter | 新建 `*.source-adapter.ts`，实现 `SourceIngestAdapter` |
| 注册 Adapter | `SourcesModule` 的 `SOURCE_INGEST_ADAPTERS` factory |
| Worker 任务 | `toJobEnqueue` 返回的 job type；必要时扩展 `job.types` 与消费者 |
| 管理端表单 | `admin-web/.../constants` 的 `SOURCE_KINDS` + `SOURCE_ADAPTER_FORM_META`；表单字段组件 |
| 内置目录（可选） | `data/built-in-catalog.json` |

`parseConfig` / `buildFingerprint` 示例（仿 RSS）：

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

注册：

```typescript
{
  provide: SOURCE_INGEST_ADAPTERS,
  useFactory: (rss, web, social, my) => [rss, web, social, my],
  inject: [RssSourceAdapter, WebSourceAdapter, SocialSourceAdapter, MySourceAdapter],
}
```

`formMeta` 供管理端展示（后端字段见 `source-form.meta.ts`）；前端镜像列表在 `SOURCE_ADAPTER_FORM_META`，两边保持一致。

## 相关

- 架构：[`architecture.md`](./architecture.md)
- 环境变量：[`.env.example`](../.env.example)
