#!/usr/bin/env bash
# Prerequisites: Node, PostgreSQL 16+ server tools and a built workspace.
# From the repository root, build these services and their dependencies:
# pnpm --filter @aivo/family-svc... --filter @aivo/identity-svc... --filter @aivo/recommendation-svc... --workspace-concurrency=1 run build
# Run as a regular user: bash e2e/continuity/run.sh
set -euo pipefail
umask 077
here="$(cd "$(dirname "$0")" && pwd)"
bin="${PG_BINDIR:-}"
if [[ -z "$bin" ]] && command -v pg_config >/dev/null; then bin="$(pg_config --bindir)"; fi
if [[ -z "$bin" ]] && command -v initdb >/dev/null; then bin="$(dirname "$(command -v initdb)")"; fi
if [[ ! -x "$bin/initdb" || ! -x "$bin/pg_ctl" ]]; then
  echo 'Install PostgreSQL server tools or set PG_BINDIR to their directory.' >&2
  exit 1
fi
tmp="$(mktemp -d "${TMPDIR:-/tmp}/aivo-school-link.XXXXXXXX")"
cleanup() {
  if [[ -f "$tmp/db/postmaster.pid" ]]; then "$bin/pg_ctl" -D "$tmp/db" -m fast -w stop >/dev/null; fi
  rm -rf "$tmp"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Choose an unused loopback port. Never use an existing database, signing key or service URL.
port="$(node -e 'const s=require("node:net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
random() { node -p 'require("node:crypto").randomBytes(24).toString("hex")'; }
random > "$tmp/pw"
share=()
if [[ -n "${PG_SHAREDIR:-}" ]]; then share=(-L "$PG_SHAREDIR"); fi
"$bin/initdb" -D "$tmp/db" -U school_link_fixture -E UTF8 --auth=scram-sha-256 --pwfile="$tmp/pw" "${share[@]}" >/dev/null
"$bin/pg_ctl" -D "$tmp/db" -l "$tmp/postgres.log" -w -o "-h 127.0.0.1 -p $port -c unix_socket_directories=''" start >/dev/null
mkdir "$tmp/keys"
cd "$tmp"
env -i PATH="$PATH" HOME="$tmp" NODE_ENV=test JWT_KEY_DIR="$tmp/keys" INTERNAL_SERVICE_TOKEN="$(random)" \
  DATABASE_URL="postgres://school_link_fixture:$(cat "$tmp/pw")@127.0.0.1:$port/postgres" \
  node --test "$here/school-link.test.mjs"
