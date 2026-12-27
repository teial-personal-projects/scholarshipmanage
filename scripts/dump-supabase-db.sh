#!/usr/bin/env bash
# Dump Supabase Postgres roles, schema, and data into separate SQL files.
# Run scripts/dump-supabase-db.sh --help for examples.
# 1. Start Docker Desktop and keep the engine running during the remote dump.
# 2. Copy the Postgres URI from Supabase Connect. Replace [YOUR-PASSWORD]
#    including the brackets. In the raw password, encode % as %25 first,
#    then / as %2F and @ as %40. Leave the URI's own slashes intact.
# 3. From the project root, run the script with the full URI in single quotes.

set -euo pipefail

usage() {
  cat <<'USAGE'
Usage:
  scripts/dump-supabase-db.sh DATABASE_URL [OUTPUT_DIRECTORY]

Arguments:
  DATABASE_URL       Percent-encoded Postgres connection string from Supabase.
  OUTPUT_DIRECTORY   Directory for roles.sql, schema.sql, and data.sql
                     (default: current directory).

You may set DB_URL instead of passing DATABASE_URL:
  DB_URL='postgresql://postgres:PASSWORD@db.PROJECT_REF.supabase.co:5432/postgres' scripts/dump-supabase-db.sh [OUTPUT_DIRECTORY]

Steps:
  1. Open Docker Desktop and wait for the engine to start. Keep it running
     while the CLI runs the backup tools locally against the remote database.
  2. Copy the Postgres URI from Supabase Connect. Replace [YOUR-PASSWORD],
     including the brackets, with your encoded database password.
     Start with the raw password. Replace % with %25 first, then / with %2F
     and @ with %40. Leave * and _ as-is. Encode the password only once.
     Example: demo%/test becomes demo%25%2Ftest.
  3. From the project root, run either example with your full URI in single
     quotes. Keep the slashes in postgresql:// and /postgres intact.

Examples:
  scripts/dump-supabase-db.sh \
    'postgresql://postgres.PROJECT_REF:PASSWORD@aws-0-REGION.pooler.supabase.com:5432/postgres'

  DB_URL='postgresql://postgres:demo%40pass@db.example.supabase.co:5432/postgres' scripts/dump-supabase-db.sh backups/supabase
USAGE
}

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  usage
  exit 0
fi


if [[ -n "${DB_URL:-}" ]]; then
  DATABASE_URL="$DB_URL"
  OUTPUT_DIRECTORY="${1:-.}"
elif [[ -n "${1:-}" ]]; then
  DATABASE_URL="$1"
  OUTPUT_DIRECTORY="${2:-.}"
else
  echo "Error: provide DATABASE_URL as the first argument or set DB_URL." >&2
  usage >&2
  exit 1
fi

if [[ "$DATABASE_URL" != postgres://* && "$DATABASE_URL" != postgresql://* ]]; then
  echo "Error: DATABASE_URL must start with postgres:// or postgresql://." >&2
  exit 1
fi

if ! command -v supabase >/dev/null 2>&1; then
  echo "Error: the Supabase CLI is not installed or is not on PATH." >&2
  exit 1
fi

mkdir -p "$OUTPUT_DIRECTORY"

echo "Dumping roles, schema, and data to $OUTPUT_DIRECTORY"

supabase db dump \
  --remote="$DATABASE_URL" \
  -f "$OUTPUT_DIRECTORY/roles.sql" \
  --role-only --debug

supabase db dump \
  --remote="$DATABASE_URL" \
  -f "$OUTPUT_DIRECTORY/schema.sql"

supabase db dump \
  --remote="$DATABASE_URL" \
  -f "$OUTPUT_DIRECTORY/data.sql" \
  --use-copy \
  --data-only \
  -x "storage.buckets_vectors" \
  -x "storage.vector_indexes"

echo "Database dump complete:"
echo "  $OUTPUT_DIRECTORY/roles.sql"
echo "  $OUTPUT_DIRECTORY/schema.sql"
echo "  $OUTPUT_DIRECTORY/data.sql"
