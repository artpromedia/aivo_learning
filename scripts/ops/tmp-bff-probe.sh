#!/usr/bin/env bash
# READ-ONLY: who serves /api/bff/family on staging, and what did IT log at 14:58?
set -uo pipefail
echo "== ingress paths (staging) =="
kubectl -n aivo-staging get ingress -o json 2>/dev/null | python3 -c '
import json,sys
d=json.load(sys.stdin)
for ing in d["items"]:
    for r in ing["spec"].get("rules",[]):
        for p in r.get("http",{}).get("paths",[]):
            b=p.get("backend",{}).get("service",{})
            print(f"  {ing[\"metadata\"][\"name\"]}  {r.get(\"host\",\"*\")}{p.get(\"path\",\"\")} -> {b.get(\"name\")}:{b.get(\"port\",{}).get(\"number\")}")
' | grep -iE "bff|family|auth|parent" | head -20
echo "== bff/web pod 403s around 14:58 =="
for d in $(kubectl -n aivo-staging get deploy -o name 2>/dev/null | grep -iE "bff|web" ); do
  echo "--- $d"
  kubectl -n aivo-staging logs "$d" --since=5h --tail=40000 2>/dev/null | grep -E "learners/.*/detail|pin-login" | grep -E "403|401" | tail -6
done
echo "== family-svc requests for detail (ANY status, 5h) =="
kubectl -n aivo-staging logs deploy/family-svc --since=5h --tail=40000 2>/dev/null | grep -E "learners/.*/detail" | tail -6
