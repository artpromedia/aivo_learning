#!/usr/bin/env bash
set -uo pipefail
NS=aivo-prod
echo "=== app-host ingress paths (is the session pin still live?) ==="
kubectl -n "$NS" get ingress aivo-web-ingress -o json | python3 -c '
import json,sys
ing=json.load(sys.stdin)
for r in ing["spec"]["rules"]:
    if r["host"]=="app.aivolearning.com":
        for p in r["http"]["paths"]:
            b=p["backend"]["service"]
            print(r["host"], p["path"], "->", b["name"], b["port"]["number"])
'
echo "=== other ingresses touching /api/auth on the app host ==="
kubectl -n "$NS" get ingress -o json | python3 -c '
import json,sys
for ing in json.load(sys.stdin)["items"]:
    for r in ing["spec"].get("rules",[]):
        if r.get("host")=="app.aivolearning.com":
            for p in r["http"]["paths"]:
                if "/api" in p["path"]:
                    b=p["backend"]["service"]
                    print(ing["metadata"]["name"], p["path"], "->", b["name"], b["port"]["number"])
'
echo "=== POST bridge from outside (no body): status + typed fault ==="
curl -s -m 15 -X POST -H "content-type: application/json" -d '{}' -D - -o /tmp/bridge-body.txt https://app.aivolearning.com/api/auth/clerk/session | tr -d '\r' | grep -Ei '^(HTTP|content-type|cf-ray)'
head -c 400 /tmp/bridge-body.txt; echo
echo "=== web-learner logs (last 3m) ==="
kubectl -n "$NS" logs deploy/web-learner --since=3m --all-containers 2>&1 | tail -n 12
echo "=== identity-svc http_request (last 3m) ==="
kubectl -n "$NS" logs deploy/identity-svc --since=3m --all-containers 2>&1 | grep http_request | tail -n 6
