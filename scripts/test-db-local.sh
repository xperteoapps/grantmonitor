#!/usr/bin/env bash
# Szybka walidacja migracji na czystym Postgresie 16 (+pgvector) bez Supabase CLI.
# Docelowo w CI: `supabase start` + testy vitest/pgTAP. Ten skrypt to szybki bezpiecznik.
set -euo pipefail
PORT=${PORT:-5433}
psql -h /tmp -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q -c "drop database if exists gm_test" -c "create database gm_test"
psql -h /tmp -p "$PORT" -U postgres -d gm_test -v ON_ERROR_STOP=1 -q -f tests/db/00_supabase_stub.sql
for f in supabase/migrations/*.sql; do
  psql -h /tmp -p "$PORT" -U postgres -d gm_test -v ON_ERROR_STOP=1 -q -f "$f"
done
psql -h /tmp -p "$PORT" -U postgres -d gm_test -At -f tests/db/01_rls_smoke.sql
