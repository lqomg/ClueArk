# Architecture · 架构说明

How ClueArk turns a **Heng conversation** into a gated **development timeline**.  
观枢如何把「衡里的一次对话」变成门禁后的进展时间线。Install steps stay in the root README.

## Product shape · 产品形态

Personal topic monitoring. Owned topics are created and retuned **through Heng**; users can also **subscribe** to admin-published official topics on Explore.

## Stack · 技术栈

| Layer | Pieces |
|-------|--------|
| User / admin UI | `frontend/` (React), `admin-web/` (React + Ant Design) |
| API + worker | `backend/` (NestJS); `PROCESS_ROLE=api` or `worker` |
| Data | MongoDB (documents), Redis (BullMQ + pub/sub), Qdrant (vectors) |
| Edge | `deploy/gateway.conf` Nginx → web + `/api` |

## Heng create loop · 衡建专题

Owned-topic write path goes through Heng agent tools:

1. Clarify with `ask_user` when needed  
2. `upsert_monitor` → `MonitorsService.createOwned` / update  
3. `recommend_sources` → optional `web_search` / `suggest_source` → `bind_sources`  
4. `organize_baseline` — write early developments from ~90 days of bound in-corpus items  

For subscribed **official** topics, Heng uses `get_monitor_recent_developments` to summarize progress.

## Runtime pipeline · 运行时流水线

Worker job types (see `backend/src/modules/job-center/job.types.ts`):

| Job | Role |
|-----|------|
| `source_poll` | RSS / web ingest |
| `crawl_social` | X / Truth via Twidata |
| `process_new_item` | Embed → cluster → Qdrant → enqueue `item_ready` |
| `item_ready` | Recall bound topics → admission / judge → author **development** → fanout notify |
| `reindex_monitor` / `reindex_feed_embeddings` | Reindex / backfill |
| `localize_developments` | Background locale for developments |
| `extract_evidence_image` | Evidence image extract / rehost |
| `monitor_coverage_repair` | Source coverage repair |
| `send_push` / `send_email` | Delivery |

Home **morning briefing** is an API aggregation over developments for the user’s local day.

Optional: `LEGACY_COSINE_TIMELINE=1` uses the older cosine-hit notification path.

## Source kinds · 信源类型

| Kind | Role |
|------|------|
| `rss` | Standard RSS/Atom |
| `web` | List URL + CSS selectors (API probe / optional LLM selector assist) |
| `social` | X or Truth Social via `SocialUpstream` (default Twidata / `TWIDATA_API_KEY`; swappable — see [`sources.md`](./sources.md)) |

Ingest is routed through an in-process `SourceAdapterRegistry` (`backend/src/modules/sources/adapters/`).  
`Source` documents use `kind` + static `config` + runtime `crawl`.  
Fingerprint formulas live on adapters; duplicate conflicts are enforced in `SourcesService`.  
Built-in seeds: `data/built-in-catalog.json`.  
Full source guide: [`sources.md`](./sources.md) · [中文](./sources_zh.md).

## Process roles · 进程角色

- **API** — HTTP, auth, admin, product APIs; waits for worker readiness heartbeat in Redis.
- **Worker** — BullMQ consumers + cron ticks (poll, crawl, catch-up, coverage, push retry, job retention).

Startup requires: `REDIS_URL`, `QDRANT_URL`, `FEED_EMBEDDING_API_KEY`.  
`LLM_BASE_URL` + `LLM_API_KEY` + `LLM_MODEL` power **Heng** and **LLM development authoring**.

## Product routes (high level)

- `/app/chats` — Heng  
- `/app/home` — morning briefing + feeds  
- `/app/explore` — official catalog  
- `/app/my-topics` — owned + subscribed  
- `/app/topics/:id` (+ developments / items) — timeline & evidence  
- Legacy `/app/monitors*` redirects to topics  

## Qdrant collections (defaults)

Configured via env (see `.env.example`):

- `QDRANT_COLLECTION_FEED`
- `QDRANT_COLLECTION_MONITORS`
- `QDRANT_COLLECTION_SOURCE_PROFILES`

## Related

- Sources: [`sources.md`](./sources.md) · [中文](./sources_zh.md)
- Deploy: [`deploy/README.md`](../deploy/README.md)
- Compose: [`docker-compose.yml`](../docker-compose.yml)
- Contribute: [`CONTRIBUTING.md`](../CONTRIBUTING.md)
