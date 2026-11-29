#!/usr/bin/env bash
# ClueArk 单机一键更新：git pull → compose up
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

COMPOSE_FILE="docker-compose.yml"

echo "==> 工作目录: $ROOT"

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "错误: 找不到 $COMPOSE_FILE" >&2
  exit 1
fi

if [[ ! -f ".env" ]]; then
  echo "错误: 找不到 .env" >&2
  exit 1
fi

echo "==> git pull"
git pull --ff-only

echo "==> docker compose up"
docker compose -f "$COMPOSE_FILE" up -d --build

echo "==> 容器状态"
docker compose -f "$COMPOSE_FILE" ps

echo "==> 完成（勿执行 docker compose down -v）"
