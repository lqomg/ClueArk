# ClueArk 单机部署

一套根目录 `docker-compose.yml`：gateway、web、admin-web、backend、worker、MongoDB、Redis、Qdrant。  
社交采集：env `TWIDATA_API_KEY`。建议机器 ≥ **2C8G**（Compose 内 memory limit 可按机器改）。

## 首次

```bash
cp .env.example .env
# 填写：JWT / Mongo / ADMIN_PASSWORD、FEED_EMBEDDING_API_KEY；可选 LLM_*、TWIDATA_*
docker compose up -d --build
```

| 入口 | 地址 |
|------|------|
| 用户产品 | `http://<host>:${GATEWAY_PORT:-80}/` |
| 运营后台 | `http://<host>:${ADMIN_PORT:-8081}/`（`ADMIN_EMAIL` / `ADMIN_PASSWORD`） |
| API | 经 gateway 的 `/api`（backend 仅默认绑本机 `:3000`） |

Mongo / Redis / Qdrant 默认只绑 **127.0.0.1**。

## 日常更新

```bash
chmod +x deploy-main.sh   # 首次
./deploy-main.sh          # git pull + compose up -d --build
```

或手动：`docker compose up -d --build`。  
**勿** `docker compose down -v`（会删数据卷）。

## Gateway

配置：`deploy/gateway.conf`（用户站 + `/api` + 分享 OG）。改完后：

```bash
docker compose up -d gateway
# 或
docker exec clueark-gateway nginx -s reload
```

运营后台不经 gateway Host 分流，走 `ADMIN_PORT`。若自建反代，把该端口或 `admin-web:80` 挂到自己的域名即可。

## 故障：`/api` 502 但 backend 正常

`web` / `admin-web` 内 Nginx 已用 Docker DNS；仍 502 时可：

```bash
docker compose restart web admin-web gateway
```
