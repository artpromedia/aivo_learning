#!/usr/bin/env bash
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL is required}"

result="$(psql "${DATABASE_URL}" -X -v ON_ERROR_STOP=1 -Atq \
  -c "SELECT CASE WHEN max(backed_up_at) > now() - interval '26 hours' THEN 'fresh' ELSE 'stale' END FROM ops_backup_markers")"
if [ "${result}" != "fresh" ]; then
  echo "ERROR: no backup marker newer than 26 hours" >&2
  exit 1
fi
echo "Backup marker is fresh."
