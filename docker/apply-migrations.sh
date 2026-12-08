#!/bin/sh
# =============================================================================
# docker/apply-migrations.sh
# Author: Gianmarco Raimondi
# Idempotently applies SQL migrations from /migrations (and optionally
# /seed.sql when APPLY_SEED=true) after Auth and Storage schemas are ready.
# =============================================================================
set -eu

export PGHOST="${PGHOST:-db}"
export PGPORT="${PGPORT:-5432}"
export PGUSER="${PGUSER:-supabase_admin}"
export PGDATABASE="${PGDATABASE:-postgres}"

echo "Waiting for database ${PGHOST}:${PGPORT}..."
until pg_isready -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$PGDATABASE" >/dev/null 2>&1; do
  sleep 1
done

echo "Waiting for Supabase Auth (auth.jwt) and Storage (storage.buckets)..."
i=0
until [ "$(psql -At -v ON_ERROR_STOP=1 -c "SELECT (to_regprocedure('auth.jwt()') IS NOT NULL AND to_regclass('storage.buckets') IS NOT NULL AND to_regprocedure('storage.foldername(text)') IS NOT NULL)::int;")" = "1" ]; do
  i=$((i + 1))
  if [ "$i" -ge 60 ]; then
    echo "Timed out waiting for Auth/Storage database schemas." >&2
    exit 1
  fi
  sleep 1
done

psql -v ON_ERROR_STOP=1 <<'SQL'
CREATE SCHEMA IF NOT EXISTS pharos_internal;
CREATE TABLE IF NOT EXISTS pharos_internal.docker_migrations (
  filename TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
SQL

for file in /migrations/*.sql; do
  [ -f "$file" ] || continue
  base=$(basename "$file")
  already=$(psql -At -v ON_ERROR_STOP=1 -c "SELECT 1 FROM pharos_internal.docker_migrations WHERE filename = '${base}';")
  if [ "$already" = "1" ]; then
    echo "Migration already applied, skipping: ${base}"
    continue
  fi
  echo "Applying migration: ${base}"
  if [ -s "$file" ]; then
    psql -v ON_ERROR_STOP=1 -f "$file"
  fi
  psql -v ON_ERROR_STOP=1 -c "INSERT INTO pharos_internal.docker_migrations (filename) VALUES ('${base}');"
done

if [ "${APPLY_SEED:-false}" = "true" ] && [ -f /seed.sql ]; then
  echo "Applying local development seed..."
  psql -v ON_ERROR_STOP=1 -f /seed.sql
fi

echo "Database migrations completed successfully."
