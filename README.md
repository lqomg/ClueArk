<div align="center">
  <img src="./assets/clueark-icon.svg" width="96" height="96" alt="ClueArk Logo" />

  <h1>ClueArk</h1>

  <p>
    <a href="./README_ZH.md">简体中文</a> |
    <a href="./README.md">English</a>
  </p>

  <p>
    <strong>Open-source AI intelligence workspace for individuals and teams.</strong>
  </p>

  <p>
    ClueArk is <strong>fully open source under MIT</strong>: user app, admin console, API, and worker ship in this repository—no proprietary core. Organize information around <strong>topics</strong>: describe an intent in one sentence; the backend expands the brief with an LLM, binds public sources, and drives a semantic timeline, match notifications, and scheduled briefs. Ingest <strong>RSS/Atom</strong>, <strong>web list pages</strong>, and <strong>social</strong> (X / Truth Social via Twidata). Self-host with Docker Compose.
  </p>
</div>

Repository: [https://github.com/lqomg/ClueArk](https://github.com/lqomg/ClueArk)

Demo: [https://clueark.com](https://clueark.com)

> Stack: React + TypeScript + NestJS + MongoDB + Redis + Qdrant + Docker.

<p align="center">
  <img width="960" alt="ClueArk app home — topics, developments, and evidence" src="./assets/home-en.png" />
</p>

<p align="center">
  <img width="960" alt="ClueArk promo — living topic briefs" src="./assets/promo-social-en.png" />
</p>

## Features

- **Fully open source**: MIT; fork, self-host, and modify the entire stack.
- **Unified source model**: Built-in and user-created sources share kinds and fingerprinting (`rss` / `web` / `social`).
- **AI-assisted topics**: One-sentence intent → LLM brief, keywords/entities, recommended bindings; tune sources and `minCosine` in settings.
- **Multiple ingestion paths**: RSS/Atom; web list pages (backend fetch + optional LLM selector assist); social via Twidata (X, Truth Social).
- **Heng chat**: In-app chat (`/app/chats`) for topic-aware conversation (needs OpenAI-compatible `LLM_*`).
- **Embeddings + Qdrant**: Semantic timeline, admission gate, and clustering; vectors stay out of MongoDB.
- **Async pipeline**: BullMQ worker — ingest → embed → match / gate → notify / enrich / snapshot / brief.
- **Monitor snapshots & developments**: Fast list reads; development stream + evidence drill-down in the product UI.
- **Docker Compose stack**: Gateway, MongoDB, Redis, Qdrant, API, Worker, user web, admin web.

## Roadmap

> `[x]` shipped · `[ ]` planned · `[~]` partial

### Shipped

- [x] AI topics (create, bind sources, semantic timeline; `/app/topics`)
- [x] Developments model + gate pipeline + product UI (`/app/topics/:id`, `…/developments/:id`)
- [x] RSS / Web / Social sources + built-in catalog
- [x] Embeddings + Qdrant match, clustering, admission / author gate
- [x] LLM enrichment, in-app notifications, rolling briefs
- [x] Home tabs (briefing / subscribed / recommended) + explore
- [x] Heng chat (OpenAI-compatible LLM)
- [x] `monitor_snapshots`, user timezone, i18n (zh-CN / en / ja / ko)
- [x] Admin console + Compose one-click deploy + email OTP (optional Google / Apple / SMS)

### Planned

- [ ] Richer chat-assisted topic create / tune
- [ ] Official topic catalog and one-click subscribe
- [ ] Richer multi-locale development localization
- [~] Broader social / hot-source coverage beyond Twidata X + Truth
- [ ] Real-time push to web clients (SSE / WebSocket); mobile FCM / APNs optional via env

Discuss priorities via [Issues](https://github.com/lqomg/ClueArk/issues).

## How topics work

- **Create**: Short intent → LLM title/description/keywords/entities + bound sources; description vector in **Qdrant**.
- **Timeline / gate**: Qdrant candidates → admission → LLM author (wake/drop) → development + notify; `LEGACY_COSINE_TIMELINE=1` restores cosine-hit notifications.
- **Developments**: `monitor_developments`; product UI at `/app/topics/:id` and `…/developments/:id`; admin read-only.
- **Briefs**: Async `run_brief` jobs; evidence from Qdrant.
- **Routes**: `/app/topics`, `/app/my-topics`; legacy `/app/monitors*` redirects.

## Source types

| Type | Description |
|------|-------------|
| **RSS / Atom** | Standard feeds |
| **Web** | List URL + CSS selectors (probe / LLM suggest selectors in API) |
| **Social** | X or Truth Social account via Twidata (`TWIDATA_API_KEY`) |

Seeds: **`data/built-in-catalog.json`** (`BUILTIN_CATALOG_PATH`).

## Demo

- **User app:** [https://clueark.com](https://clueark.com)
- **Admin (self-host):** `http://<host>:${ADMIN_PORT:-8081}`; `ADMIN_EMAIL` / `ADMIN_PASSWORD`

## Tech stack

| Area | Stack |
|------|-------|
| User app | React 18, TypeScript, Vite, Tailwind, Zustand |
| Admin | React 18, Vite, Ant Design |
| Backend | NestJS, MongoDB, Redis/BullMQ, Qdrant |

## Layout

```
├── backend/           # API + worker
├── frontend/          # User web
├── admin-web/         # Admin console
├── data/              # Built-in source seeds
├── deploy/            # Gateway config + deploy notes
├── assets/            # README images & brand mark
├── docker-compose.yml
├── .env.example
└── LICENSE            # MIT
```

## Requirements

- **Deploy:** Docker Compose v2 (≈ 2C8G recommended; see `deploy/README.md`)
- **Local dev:** Node 20+, MongoDB, Redis, Qdrant

### Required at process start (exits if missing)

| Key | Purpose |
|-----|---------|
| `REDIS_URL` | BullMQ + worker heartbeat |
| `QDRANT_URL` | Vector store |
| `FEED_EMBEDDING_API_KEY` | Embeddings for topics / timeline |

### Strongly recommended for a useful deploy

| Key | Purpose |
|-----|---------|
| `JWT_SECRET`, Mongo passwords, `ADMIN_PASSWORD` | Auth & DB |
| `LLM_BASE_URL` + `LLM_API_KEY` + `LLM_MODEL` | OpenAI-compatible chat LLM (topics, enrich, briefs, Heng) |
| `TWIDATA_API_KEY` | Social ingestion (optional) |

Details: root [`.env.example`](./.env.example) (Compose) and [`backend/.env.example`](./backend/.env.example) (local API/worker).

## Deploy (Compose)

```bash
git clone https://github.com/lqomg/ClueArk.git
cd ClueArk
cp .env.example .env
# fill required keys above
docker compose up -d --build
```

- **User web:** `http://<host>:${GATEWAY_PORT:-80}/`
- **Admin:** `http://<host>:${ADMIN_PORT:-8081}/`
- **API:** via gateway `/api`

Day-to-day update: `./deploy-main.sh` (see [`deploy/README.md`](deploy/README.md)).  
Do **not** run `docker compose down -v` on a live volume unless you intend to wipe data.

## Local development

```bash
cd backend && cp .env.example .env   # Redis / Qdrant / embedding; optional LLM_* / TWIDATA_*
npm install && npm run dev          # API + worker

cd frontend && npm install && npm run dev
cd admin-web && npm install && npm run dev
```

## Compliance

Respect laws, site terms, and `robots.txt`. You are responsible for how you crawl and use third-party APIs.

## License

**[MIT License](LICENSE)** — the complete product in this repository is open source.

## Contributing

Issues and PRs welcome. Prefer concise commits (`fix` / `feat`). Self-host notes: [`deploy/README.md`](deploy/README.md).
