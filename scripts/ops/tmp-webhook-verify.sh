#!/usr/bin/env bash
set -u
echo "=== ingress: webhook deliveries (last 15m) ==="
kubectl -n ingress-nginx logs ingress-nginx-controller-97757b58c-495jx --since=15m 2>/dev/null \
  | grep -E "Svix|clerk/webhooks" | grep -oE '\[19/Aug[^]]*\] "POST [^"]*" [0-9]{3}|\[aivo-[a-z-]*-3000\]' | paste - - | tail -12
echo ""
echo "=== identity-svc: webhook processing (15m) ==="
kubectl -n aivo-prod logs deploy/identity-svc --since=15m --all-containers 2>&1 \
  | grep -Ei "webhook" | tail -10
echo ""
echo "=== clerk_webhook_events rows (prod) ==="
kubectl -n aivo-prod exec deploy/identity-svc -- node -e '
const fs=require("fs");const d="/app/node_modules/.pnpm";
const pg=require(d+"/"+fs.readdirSync(d).find(x=>x.startsWith("postgres@"))+"/node_modules/postgres");
const sql=pg(process.env.DATABASE_URL,{max:1});
sql.unsafe("select count(*)::int n, max(created_at) newest from clerk_webhook_events")
  .then(r=>console.log("  rows:",r[0].n,"newest:",r[0].newest))
  .finally(()=>sql.end());'
