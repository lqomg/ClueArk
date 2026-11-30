<div align="center">
  <img src="./assets/clueark-icon.svg" width="96" height="96" alt="ClueArk Logo" />

  <h1>ClueArk 观枢</h1>

  <p>
    <a href="./README_ZH.md">简体中文</a> |
    <a href="./README.md">English</a>
  </p>

  <p>
    <strong>完全开源的 AI 情报工作台，面向个人与团队</strong>
  </p>

  <p>
    ClueArk <strong>整栈 MIT 开源</strong>：用户前端、运营后台、API 与 Worker 均在本仓库。围绕「专题」组织信息：一句话描述意图，后端用 LLM 扩写说明并绑定公开信源；Embedding 驱动语义时间线、匹配通知与定时研判摘要。统一接入 <strong>RSS/Atom</strong>、<strong>网页列表</strong>与<strong>社交信源</strong>（X / Truth Social，经 Twidata）。可用 Docker Compose 私有化部署。
  </p>
</div>

开源地址：[https://github.com/lqomg/ClueArk](https://github.com/lqomg/ClueArk)

演示地址：[https://clueark.com](https://clueark.com)

> 技术栈：React + TypeScript + NestJS + MongoDB + Redis + Qdrant + Docker。

<p align="center">
  <img width="960" alt="观枢官网：创建专题与活专题进展" src="./assets/home-zh.png" />
</p>

<p align="center">
  <img width="960" alt="观枢产品宣传：专题 · 进展 · 提醒" src="./assets/promo-social-zh.png" />
</p>

## 功能特性

- **完全开源**：MIT；可 fork、自托管、改整栈。
- **统一信源模型**：内置与用户自建共用类型与指纹（`rss` / `web` / `social`）。
- **AI 专题**：一句话创建 → LLM 说明 / 关键词 / 实体与绑源；设置里可调信源与 `minCosine`。
- **多类采集**：RSS/Atom；网页列表（后端拉取，可选 LLM 辅助选择器）；社交经 Twidata（X、Truth Social）。
- **衡（Heng）对话**：站内聊天（`/app/chats`），需配置 OpenAI 兼容的 `LLM_*`。
- **Embeddings + Qdrant**：语义时间线、门禁与聚类；向量不进 Mongo。
- **异步流水线**：BullMQ worker — 采集 → 向量化 → 匹配 / 门禁 → 通知 / 富化 / 快照 / Brief。
- **快照与进展**：列表快读；产品内进展流与证据下钻。
- **Compose 单机栈**：Gateway、MongoDB、Redis、Qdrant、API、Worker、用户前端、运营后台。

## 路线图

> `[x]` 已实现 · `[ ]` 规划中 · `[~]` 部分完成

### 已实现

- [x] AI 专题（创建、绑源、语义时间线；`/app/topics`）
- [x] 进展模型 + 门禁流水线 + 产品 UI（`/app/topics/:id`、`…/developments/:id`）
- [x] RSS / Web / Social 信源 + 内置目录
- [x] Embeddings + Qdrant 匹配、聚类、admission / author 门禁
- [x] LLM 富化、站内通知、滚动 Brief
- [x] 首页分栏（简报 / 已订阅 / 推荐）+ 发现页
- [x] 衡对话（OpenAI 兼容 LLM）
- [x] `monitor_snapshots`、用户时区、i18n（zh-CN / en / ja / ko）
- [x] 运营后台 + Compose 一键部署 + 邮箱验证码（可选 Google / Apple / 短信）

### 规划中

- [ ] 更完整的对话辅助创建 / 调专题
- [ ] 官方专题目录与一键订阅
- [ ] 更完整的多语言进展本地化
- [~] 在 Twidata X + Truth 之外扩展更多社交 / 热点源
- [ ] Web 端实时推送（SSE / WebSocket）；移动端 FCM / APNs 可按 env 选配

欢迎通过 [Issues](https://github.com/lqomg/ClueArk/issues) 讨论优先级或认领任务。

## 专题（机制）

- **创建**：短意图 → LLM 标题 / 说明 / 关键词 / 实体 + 绑源；描述向量进 **Qdrant**。
- **时间线 / 门禁**：Qdrant 候选 → admission → LLM author（wake/drop）→ 写进展 + 通知；`LEGACY_COSINE_TIMELINE=1` 回滚旧余弦命中通知。
- **进展**：集合 `monitor_developments`；产品页 `/app/topics/:id` 与 `…/developments/:id`；运营后台只读。
- **Brief**：异步 `run_brief`；证据来自 Qdrant。
- **路由**：`/app/topics`、`/app/my-topics`；旧 `/app/monitors*` 仍兼容重定向。

## 信源类型

| 类型 | 说明 |
|------|------|
| **RSS / Atom** | 标准订阅 |
| **Web** | 列表 URL + CSS 选择器（API 内探测 / LLM 建议选择器） |
| **Social** | X 或 Truth Social 账号，经 Twidata（`TWIDATA_API_KEY`） |

种子：`data/built-in-catalog.json`（`BUILTIN_CATALOG_PATH`）。

## 演示

- **用户产品：** [https://clueark.com](https://clueark.com)
- **运营后台（自托管）：** `http://<host>:${ADMIN_PORT:-8081}`；`ADMIN_EMAIL` / `ADMIN_PASSWORD`

## 技术栈

| 部分 | 技术 |
|------|------|
| 用户前端 | React 18、TypeScript、Vite、Tailwind、Zustand |
| 运营后台 | React 18、Vite、Ant Design |
| 后端 | NestJS、MongoDB、Redis/BullMQ、Qdrant |

## 仓库结构

```
├── backend/           # API + worker
├── frontend/          # 用户 Web
├── admin-web/         # 运营后台
├── data/              # 内置信源种子
├── deploy/            # 网关配置与部署说明
├── assets/            # README 图与品牌标
├── docker-compose.yml
├── .env.example
└── LICENSE            # MIT
```

## 环境要求

- **部署：** Docker Compose v2（建议约 2C8G，见 `deploy/README.md`）
- **本地开发：** Node 20+、MongoDB、Redis、Qdrant

### 进程启动必填（缺失则退出）

| 变量 | 用途 |
|------|------|
| `REDIS_URL` | BullMQ + worker 心跳 |
| `QDRANT_URL` | 向量库 |
| `FEED_EMBEDDING_API_KEY` | 专题 / 时间线 Embedding |

### 实用部署强烈建议

| 变量 | 用途 |
|------|------|
| `JWT_SECRET`、Mongo 密码、`ADMIN_PASSWORD` | 鉴权与数据库 |
| `LLM_BASE_URL` + `LLM_API_KEY` + `LLM_MODEL` | OpenAI 兼容 Chat LLM（专题、富化、Brief、衡） |
| `TWIDATA_API_KEY` | 社交采集（可选） |

细节见根目录 [`.env.example`](./.env.example)（Compose）与 [`backend/.env.example`](./backend/.env.example)（本地 API/worker）。

## 部署（Compose）

```bash
git clone https://github.com/lqomg/ClueArk.git
cd ClueArk
cp .env.example .env
# 填上表必填项
docker compose up -d --build
```

- **用户 Web：** `http://<host>:${GATEWAY_PORT:-80}/`
- **运营后台：** `http://<host>:${ADMIN_PORT:-8081}/`
- **API：** 经 gateway 的 `/api`

日常更新：`./deploy-main.sh`（见 [`deploy/README.md`](deploy/README.md)）。  
有数据卷时**不要**随便 `docker compose down -v`。

## 本地开发

```bash
cd backend && cp .env.example .env   # Redis / Qdrant / Embedding；可选 LLM_* / TWIDATA_*
npm install && npm run dev          # API + worker

cd frontend && npm install && npm run dev
cd admin-web && npm install && npm run dev
```

## 合规

遵守法律、站点条款与 robots.txt；抓取与第三方 API 使用责任由部署方承担。

## 许可证

**[MIT License](LICENSE)** — 本仓库内完整产品均为开源。

## 贡献

欢迎 Issue / PR。提交信息宜简洁（`fix` / `feat`）。自托管说明见 [`deploy/README.md`](deploy/README.md)。
