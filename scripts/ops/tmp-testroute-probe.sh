#!/usr/bin/env bash
set -uo pipefail
NS=aivo-staging
echo "=== staging ingress paths containing api (host, path, backend) ==="
kubectl -n "$NS" get ingress -o json | python3 -c '
import json,sys
for ing in json.load(sys.stdin)["items"]:
    for r in ing["spec"].get("rules",[]):
        host=r.get("host","?")
        for p in r.get("http",{}).get("paths",[]):
            path=p["path"]
            if "/api" in path or "__test__" in path:
                b=p["backend"]["service"]
                print(ing["metadata"]["name"], host, path, "->", b["name"])
' | grep -E "__test__|/api/auth |/api/auth$|staging" | head -20
echo "=== public probe ==="
curl -s -o /dev/null -w 'GET /api/__test__/health: %{http_code}\n' -m 10 https://staging.aivolearning.com/api/__test__/health
echo "=== in-cluster probe (direct to identity-svc) ==="
kubectl -n "$NS" exec deploy/web-learner -- sh -c 'wget -qO- -T 5 http://identity-svc:3000/api/__test__/health 2>&1 | head -c 200' || true
echo
