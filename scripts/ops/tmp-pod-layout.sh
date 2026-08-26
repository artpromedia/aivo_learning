#!/usr/bin/env bash
set -uo pipefail
kubectl -n aivo-prod exec deploy/identity-svc -- sh -c '
ls /app | head -20
echo ---node_modules---
ls /app/node_modules 2>/dev/null | head -8
echo ---tools---
which pnpm node npx 2>/dev/null
echo ---postgres-module---
ls -d /app/node_modules/postgres /app/node_modules/.pnpm/postgres* 2>/dev/null | head -3
echo ---package-scripts---
node -e "const p=require(\"/app/package.json\"); console.log(p.name); console.log(Object.keys(p.scripts||{}).join(\", \"))" 2>/dev/null
'
