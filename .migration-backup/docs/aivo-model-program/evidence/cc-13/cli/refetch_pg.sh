#!/usr/bin/env bash
# CC-13 fix pass (2026-09-02): re-fetch the 30 Project Gutenberg bibliographic records and fetch each
# item's canonical UTF-8 plain-text file ONCE (single file, sequential, 3 s wait between requests —
# slower than PG's documented 'wget -w 2' harvester profile). Bytes stay in the scratchpad; only
# metadata (status, final URL, sha256, length, ETag/Last-Modified) is recorded.
set -u
cd "$(dirname "$0")"
ids="1 5 11 12 16 21 45 55 74 76 84 98 113 120 205 215 236 289 514 1228 1257 1342 1400 1661 1952 2591 2701 2781 14474 19942"
echo "start $(date -u +%Y-%m-%dT%H:%M:%SZ)"
for id in $ids; do
  bash fetch_one.sh "pg-bibrec-${id}-r2" "https://www.gutenberg.org/ebooks/${id}"
  sleep 3
  bash fetch_one.sh "pg-text-${id}" "https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt"
  sleep 3
done
echo "end $(date -u +%Y-%m-%dT%H:%M:%SZ)"
