#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash infra/db-local.sh
psql -q -h 127.0.0.1 -p 54330 -U postgres -d emma_test -c 'drop schema public cascade; create schema public;' 2>/dev/null
DATABASE_URL=postgres://postgres@127.0.0.1:54330/emma_test APP_SECRET=test-secret-test-secret-test-secret-123 \
  EMMA_OPENAI_API_KEY= EMMA_OPENROUTER_API_KEY= EMMA_GEMINI_API_KEY= VOICE_ENGINE= EMMA_SMTP_HOST= EMMA_MAIL_FROM= ANALYSIS_MODEL= LOG_LEVEL=silent pnpm exec vitest run --no-file-parallelism
