#!/usr/bin/env bash
# Cluster Postgres só deste projeto, na porta 54330 (não toca no Postgres do sistema).
set -euo pipefail
cd "$(dirname "$0")/.."
PORT=54330
if [ ! -d .data/pg ]; then initdb -D .data/pg -U postgres --auth=trust -E UTF8 >/dev/null; fi
pg_ctl -D .data/pg status >/dev/null 2>&1 || pg_ctl -D .data/pg -o "-p $PORT -k /tmp -h 127.0.0.1" -l .data/pg.log start >/dev/null
for name in emma emma_test; do
  psql -h 127.0.0.1 -p $PORT -U postgres -tAc "select 1 from pg_database where datname='$name'" | grep -q 1 || createdb -h 127.0.0.1 -p $PORT -U postgres "$name"
done
echo "Postgres pronto em 127.0.0.1:$PORT"
