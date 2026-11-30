# 信源说明

观枢当前支持的信源类型、社交采集如何接入，以及如何自行扩展。

English: [`sources.md`](./sources.md)

## 信源类型（全站）

与 Mongo / API 对齐（`SOURCE_KIND`）：

| 类型 | 作用 | Worker 任务 |
|------|------|-------------|
| `rss` | RSS / Atom | `source_poll` |
| `web` | HTML 页面（选择器 / sitemap / 单页） | `source_poll` |
| `social` | 社交账号（X / Truth Social） | `crawl_social` |

内置信源种子：`data/built-in-catalog.json`（`BUILTIN_CATALOG_PATH`）。

### `web` 模式

| 模式 | 作用 |
|------|------|
| `list` | 列表 / 公告 / 文章索引页 + CSS 选择器（默认） |
| `sitemap` | 站点地图 URL |
| `single_page` | 单页 |

### `social` 平台

| 平台 | 作用 |
|------|------|
| `x` | X（Twitter） |
| `truthsocial` | Truth Social |

## 社交上游（默认 Twidata）

**当前实现**对接 [Twidata](https://twidata.wvovw.com)（`backend/src/modules/twidata/`）。  
若部署环境需要**中国大陆可达性更好**的社交采集，推荐以 Twidata 作为默认上游。

| 环境变量 | 作用 |
|----------|------|
| `TWIDATA_BASE_URL` | API 根地址（默认 `https://twidata.wvovw.com`） |
| `TWIDATA_API_KEY` | Bearer 密钥；未配置时跳过社交抓取 |

这是**部署建议**，不是运行时自动选区——代码里没有区域选择逻辑。

未配置 `TWIDATA_API_KEY` 时，`rss` / `web` 仍可工作；`social` 信源不会被抓取。

## 更换或新增社交上游

社交采集**目前不是**改个环境变量就能换上游。抓取逻辑绑定了 Twidata 的请求/响应形态（`TwidataClient`、`TwidataXService`、`TwidataTruthService`、`SocialFetchService`）。

把 `TWIDATA_BASE_URL` 指到不兼容的 API（例如 **X Corp** 官方 API，或 **wexapi.io** 等第三方）**不会**直接可用，除非对方协议与 Twidata 一致。

若要接其他上游，需要：

1. 实现与 `SocialFetchService` 同职责的适配层（解析账号 → 拉时间线/帖子 → 归一成 feed item）。
2. 挂到 worker 的 `crawl_social` 任务路径上。
3. 保持平台枚举（X / Truth Social 等）与实际支持范围一致。

X Corp 官方 API、wexapi.io 等只是**可自行扩展的上游示例**，**不是**内置可选 Provider。

## 后续计划

我们计划持续扩展信源能力：

- 在 `rss` / `web` / `social` 之外增加更多 **kind**
- 扩展更多 **社交平台** 和/或 **上游 Provider**
- 逐步把采集后端做成更清晰的可插拔适配，降低换源成本

当前线上仍以上述三类为准。更广的社交 / 热点源也写在根目录 README 路线图中。

## 相关文档

- 架构：[`architecture.md`](./architecture.md)
- 环境变量模板：[`.env.example`](../.env.example)
- 部署：[`../deploy/README.md`](../deploy/README.md)
