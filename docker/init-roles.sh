#!/bin/sh
# =============================================================================
# docker/init-roles.sh
# Author: Gianmarco Raimondi
# Ensures internal Supabase database roles have passwords synchronized with
# POSTGRES_PASSWORD before Auth, PostgREST, Realtime, and Storage connect.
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

psql -v ON_ERROR_STOP=1 -v pw="$PGPASSWORD" <<'SQL'
CREATE SCHEMA IF NOT EXISTS _realtime AUTHORIZATION supabase_admin;

SELECT format('ALTER ROLE %I WITH PASSWORD %L;', rolname, :'pw')
FROM pg_roles
WHERE rolname IN (
  'postgres',
  'supabase_admin',
  'supabase_auth_admin',
  'supabase_storage_admin',
  'authenticator',
  'supabase_read_only_user'
)
\gexec
SQL

echo "Supabase internal role passwords synchronized."
