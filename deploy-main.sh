#!/usr/bin/env bash
# ClueArk single-host update: git pull → compose up
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

COMPOSE_FILE="docker-compose.yml"

echo "==> Working directory: $ROOT"

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "Error: $COMPOSE_FILE not found" >&2
  exit 1
fi

if [[ ! -f ".env" ]]; then
  echo "Error: .env not found" >&2
  exit 1
fi

echo "==> git pull"
git pull --ff-only

echo "==> docker compose up"
docker compose -f "$COMPOSE_FILE" up -d --build

echo "==> Container status"
docker compose -f "$COMPOSE_FILE" ps

echo "==> Done (do not run docker compose down -v)"
