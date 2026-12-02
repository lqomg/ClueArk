<div align="center">
  <img src="./assets/clueark-icon.svg" width="96" height="96" alt="ClueArk Logo" />

  <h1>ClueArk 观枢</h1>

  <p>
    <a href="./README_ZH.md">简体中文</a> |
    <a href="./README.md">English</a>
  </p>

  <p>
    <strong>开源的个人主题事态监测。</strong><br />
    把你关心的事，收成一条会自己更新的事态时间线。<strong>衡</strong>帮你定题与绑源，系统过滤噪音，只在真正重要时提醒。
  </p>

  <p>
    <a href="https://github.com/lqomg/ClueArk/blob/main/LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-blue.svg" /></a>
    <a href="https://clueark.com"><img alt="Demo" src="https://img.shields.io/badge/Demo-clueark.com-0ea5e9" /></a>
  </p>
</div>

**演示：** [clueark.com](https://clueark.com) · **仓库：** [github.com/lqomg/ClueArk](https://github.com/lqomg/ClueArk)

MIT · 用户前端、运营后台、API、Worker 均在本仓库。Docker Compose 可私有化部署。

<p align="center">
  <img width="960" alt="观枢首页：专题与进展" src="./assets/home-zh.png" />
</p>

## 适合谁

- 个人跟踪某一领域（政策、科技、市场、人物、机构等）
- 需要私有化部署的主题监测场景

## 功能

- **衡创建与调专题** — 在 `/app/chats` 对话完成定题、荐源、绑源与基线整理（约 90 天）
- **官方专题** — 发现页（`/app/explore`）浏览并订阅；衡可查询已订阅专题的进展
- **统一信源** — RSS/Atom、网页列表、社交（X / Truth Social；默认经 Twidata，可自行实现 `SocialUpstream` 换成官方 X API、TweetAPI 等，见 [`docs/sources_zh.md`](docs/sources_zh.md)）
- **门禁时间线** — 采集 → 向量化（Qdrant）→ 匹配 / 门禁 → LLM 撰写进展 → 通知
- **首页** — 早报 + 已订阅 / 推荐进展流
- **运营后台** — 独立端口的运维 UI（用户、信源、官方专题、任务等）
- **Compose 单机栈** — Gateway、MongoDB、Redis、Qdrant、API、Worker、用户站、后台

## 快速开始（Docker Compose）

**环境：** Docker Compose v2。建议约 **4C8G**（见 [`deploy/README.md`](deploy/README.md)；小机器可用 override 下调内存限制）。

```bash
git clone https://github.com/lqomg/ClueArk.git
cd ClueArk
cp .env.example .env
```

编辑 `.env` — 能启动并使用衡 + 情报流水线的最小配置：

```env
# 鉴权 / 数据库（首次部署必改）
MONGO_INITDB_ROOT_PASSWORD=replace_with_strong_password
MONGODB_PASSWORD=replace_with_strong_password
JWT_SECRET=replace_with_long_random_string
ADMIN_PASSWORD=replace_with_strong_password

# 启动必填
REDIS_URL=redis://redis:6379
QDRANT_URL=http://qdrant:6333
FEED_EMBEDDING_API_KEY=your_embedding_api_key

# 建议配置（OpenAI 兼容 Chat LLM — 衡 + 进展撰写）
LLM_BASE_URL=https://api.deepseek.com
LLM_API_KEY=your_llm_api_key
LLM_MODEL=deepseek-chat
```

```bash
docker compose up -d --build
```

| 入口 | 地址 |
|------|------|
| 用户产品 | `http://<host>:${GATEWAY_PORT:-80}/` |
| 运营后台 | `http://<host>:${ADMIN_PORT:-8081}/`（`ADMIN_EMAIL` / `ADMIN_PASSWORD`） |
| API | 经 gateway 的 `/api` |

日常更新：`./deploy-main.sh`。保留数据卷时请避免 `docker compose down -v`。

完整变量：[`.env.example`](./.env.example) · 部署说明：[`deploy/README.md`](deploy/README.md)

### 配置与能力

| 配置 | 开启的能力 |
|------|------------|
| `REDIS_URL` / `QDRANT_URL` / `FEED_EMBEDDING_API_KEY` | 进程启动与语义匹配主链路 |
| `LLM_*` | 衡、荐源/基线，以及 LLM 撰写进展 |
| `TWIDATA_API_KEY` | 默认社交上游 Twidata（X / Truth Social）。换官方 X API / TweetAPI 等需自实现 `SocialUpstream` — [`docs/sources_zh.md`](docs/sources_zh.md) |
| 邮件 / OAuth / 短信相关变量 | 对应登录与通知通道（密码登录与种子管理员默认可用） |

## 本地开发

**环境：** Node 20+，以及 MongoDB、Redis、Qdrant（可用 Compose 只起基础服务）。

```bash
# 可选：只起依赖
docker compose up -d mongodb redis qdrant

cd backend && cp .env.example .env   # REDIS / Qdrant / Embedding 指向本机服务
npm install && npm run dev          # API + worker

cd frontend && npm install && npm run dev
cd admin-web && npm install && npm run dev
```

本地 API/worker 用 [`backend/.env.example`](backend/.env.example)；除非主机名能解析，否则不要把 Compose 服务名写进裸机 `.env`。

## 仓库结构

```
├── backend/           # NestJS API + worker
├── frontend/          # 用户 Web（React）
├── admin-web/         # 运营后台
├── data/              # 内置信源种子
├── deploy/            # 网关与部署说明
├── docs/              # 更深文档（架构等）
├── docker-compose.yml
└── .env.example
```

技术栈：React + TypeScript + NestJS + MongoDB + Redis/BullMQ + Qdrant。

衡、门禁与 Worker 流水线如何串起来：[`docs/architecture.md`](docs/architecture.md)。  
信源类型、默认 Twidata 与自行扩展社交上游：[`docs/sources_zh.md`](docs/sources_zh.md) · [English](docs/sources.md)。

## 路线图

> 方向：从「监测一条事」延伸为「一个专题的全部数据，直接变成可发布的稿件 / 视频」。内容生产链路为后期重点投入。

### 近期 — 先把监测做准、做快（本产品当前用户可感知）

- [ ] 衡「改已有专题」：增量加 / 删单个信源、改基线时间窗（当前约 90 天）、改关键词；改完可预览差异（新增 / 删除的基线进展数、覆盖信源数），确认后才重跑
- [ ] 误召回纠正：对单条进展标「不相关」，触发门禁收紧，避免同类噪音反复推送
- [ ] 官方专题目录：按政策 / 科技 / AI / 财经 / 人物分类，支持关键词搜索与标签；展示订阅量、近 7 日进展数、覆盖信源数
- [ ] 实时投递：进展写入后 30 秒内经 SSE 推送到首页 / 收件箱；移动端 FCM / APNs 按 `.env` 开关（未配置时自动降级为 Web 通知 + 邮件）
- [ ] 多语言进展：在现有 `localize_developments` 基础上补齐 zh / en 双语进展正文与标题
- [~] 扩展信源（不改 Twidata 默认链路）：X List、BlueSky、YouTube RSS 等；新增社交上游按 [`docs/sources_zh.md`](docs/sources_zh.md) 自实现 `SocialUpstream`

### 中期 — 专题数据出口：先让内容「能创作」（自媒体 MVP）

- [ ] 专题导出：时间线一键导出 Markdown / HTML / PDF，含证据来源链接（基于现有分享卡片扩展）
- [ ] 稿件生成器（仅草稿）：LLM 按平台套模板生成多版本——公众号长文、知乎、小红书图文、微博 / X 短帖；风格档：快讯 / 解读 / 深度；每段自动标注来源、可回溯原文
- [ ] 人工编辑台（必经）：草稿可逐句编辑；未通过编辑确认的稿件不得进入发布队列
- [ ] 封面 / 证据图：复用 `extract_evidence_image` 提取并重托管，生成图文封面与信息图卡

### 后期 — 自媒体全流程：数据 → 稿件 / 视频 → 分发（重点投入）

- [ ] 视频生成器：进展 → 口播脚本 → 分镜 → TTS 配音 → 字幕 → 素材合成，支持图文轮播 + 旁白，输出 9:16 竖屏与 16:9 横屏
- [ ] 平台分发（分三级，见下方备注）：
  - L1 一键复制 / 下载 / 跳转打开对应创作页（所有平台均可）
  - L2 官方 API 自动发：YouTube / X / Bilibili 等开放 API 的平台
  - L3 半自动：公众号 / 头条 / 抖音 / 小红书等无完整开放 API 的平台，仍以人工发布为准
- [ ] 续写闭环：发布后专题有新进展时，以上篇已发布稿件为上下文自动生成「追更」草稿；选题库沉淀：选题 → 大纲 → 稿件 → 已发布

优先级讨论：[Issues](https://github.com/lqomg/ClueArk/issues)。

## 贡献

欢迎 Issue / PR，见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。

## 合规

遵守法律、站点条款与 `robots.txt`；抓取与第三方 API 使用责任由部署方承担。

## 许可证

**[MIT](LICENSE)** — 本仓库内完整产品均为开源。

名称与标识（**ClueArk** / **观枢**）另见 [商标与品牌政策](TRADEMARKS.md)。MIT 约束的是代码；并不授予将 fork 表述为官方项目的权利。
