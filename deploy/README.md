# ClueArk single-host deploy

One root `docker-compose.yml`: gateway, web, admin-web, backend, worker, MongoDB, Redis, Qdrant.  
Social ingest: env `TWIDATA_API_KEY` (default Twidata; details in [`docs/sources.md`](../docs/sources.md)). Recommended machine ≥ **4C8G** (Compose memory limits can be adjusted per host).

## First run

```bash
cp .env.example .env
# Fill in: JWT / Mongo / ADMIN_PASSWORD, FEED_EMBEDDING_API_KEY; optional LLM_*, TWIDATA_*
docker compose up -d --build
```

| Entry | URL |
|------|------|
| Product | `http://<host>:${GATEWAY_PORT:-80}/` |
| Admin | `http://<host>:${ADMIN_PORT:-8081}/` (`ADMIN_EMAIL` / `ADMIN_PASSWORD`) |
| API | `/api` via gateway (backend binds localhost `:3000` by default) |

Mongo / Redis / Qdrant bind **127.0.0.1** by default.

## Routine updates

```bash
chmod +x deploy-main.sh   # once
./deploy-main.sh          # git pull + compose up -d --build
```

Or manually: `docker compose up -d --build`.  
**Do not** run `docker compose down -v` (it deletes data volumes).

## Gateway

Config: `deploy/gateway.conf` (product site + `/api` + share OG). After changes:

```bash
docker compose up -d gateway
# or
docker exec clueark-gateway nginx -s reload
```

Admin is not Host-routed through gateway; it uses `ADMIN_PORT`. For your own reverse proxy, expose that port or `admin-web:80` on your domain.

## Troubleshooting: `/api` 502 while backend is healthy

Nginx inside `web` / `admin-web` already uses Docker DNS; if you still get 502:

```bash
docker compose restart web admin-web gateway
```
