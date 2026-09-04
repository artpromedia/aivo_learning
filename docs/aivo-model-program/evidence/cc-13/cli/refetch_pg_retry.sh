#!/usr/bin/env bash
# Single retry of the 7 requests that timed out at the egress proxy (curl 28) during the 2026-09-02 pass.
set -u
cd "$(dirname "$0")"
echo "retry start $(date -u +%Y-%m-%dT%H:%M:%SZ)"
for k in pg-text-45 pg-bibrec-76-r2 pg-text-76 pg-bibrec-205-r2 pg-bibrec-289-r2 pg-text-289 pg-bibrec-1661-r2; do
  mv "fetch/$k.meta.json" "fetch/$k.timeout1.meta.json" 2>/dev/null
  id="${k//[^0-9]/}"
  case "$k" in
    pg-text-*) url="https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt" ;;
    *) url="https://www.gutenberg.org/ebooks/${id}" ;;
  esac
  bash fetch_one.sh "$k" "$url"
  sleep 3
done
echo "retry end $(date -u +%Y-%m-%dT%H:%M:%SZ)"
