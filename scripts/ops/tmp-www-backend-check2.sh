#!/usr/bin/env bash
set -euo pipefail
NS=aivo-prod
echo "=== live ingress backends (apex/www) ==="
kubectl -n "$NS" get ingress aivo-web-ingress -o json | python3 -c '
import json,sys
ing=json.load(sys.stdin)
for r in ing["spec"]["rules"]:
    if r["host"] in ("aivolearning.com","www.aivolearning.com"):
        for p in r["http"]["paths"]:
            b=p["backend"]["service"]
            print(r["host"], p["path"], "->", b["name"], b["port"]["number"])
'
echo "=== web-marketing deployment (legacy?) ==="
kubectl -n "$NS" get deploy web-marketing -o jsonpath='{.spec.template.spec.containers[0].image}' 2>&1 | head -c 200; echo
kubectl -n "$NS" get pods 2>/dev/null | grep -i marketing | head -n 4
