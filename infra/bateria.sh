#!/usr/bin/env bash
# Bateria contra a Gemini real (gasta créditos). Usa a base de testes, para não encher a de desenvolvimento.
set -euo pipefail
cd "$(dirname "$0")/.."
bash infra/db-local.sh
DATABASE_URL=postgres://postgres@127.0.0.1:54330/emma_test EMMA_SMTP_HOST= EMMA_MAIL_FROM= LOG_LEVEL=silent \
  node_modules/.bin/tsx --env-file=.env apps/voice/test/bateria.ts "$@"
