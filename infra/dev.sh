#!/usr/bin/env bash
# Arranca os quatro serviços; Ctrl+C termina-os todos.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] || { cp .env.example .env; sed -i.bak "s/^APP_SECRET=.*/APP_SECRET=$(openssl rand -hex 32)/" .env && rm .env.bak; echo "criado .env"; }
bash infra/db-local.sh
pnpm db:migrate
TSX="$PWD/node_modules/.bin/tsx"
trap 'kill 0' INT TERM EXIT
"$TSX" --env-file=.env apps/api/src/server.ts &
"$TSX" --env-file=.env apps/voice/src/server.ts &
"$TSX" --env-file=.env apps/worker/src/worker.ts &
(cd apps/web && pnpm dev) &
wait
