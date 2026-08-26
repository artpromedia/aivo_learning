#!/usr/bin/env bash
set -uo pipefail
NS=aivo-prod
echo "=== live ingress rules for apex/www ==="
kubectl -n "$NS" get ingress aivo-web-ingress -o json | python3 -c '
import json,sys
ing=json.load(sys.stdin)
for r in ing["spec"]["rules"]:
    h=r.get("host","")
    if h in ("aivolearning.com","www.aivolearning.com"):
        for p in r["http"]["paths"]:
            b=p["backend"]["service"]
            print(f"{h} {p.get(\"path\")} -> {b[\"name\"]}:{b[\"port\"][\"number\"]}")
'
echo "=== web deployments and images ==="
kubectl -n "$NS" get deploy -o json | python3 -c '
import json,sys
for d in json.load(sys.stdin)["items"]:
    n=d["metadata"]["name"]
    if "web" in n or "marketing" in n:
        img=d["spec"]["template"]["spec"]["containers"][0]["image"]
        print(f"{n}: ready={d[\"status\"].get(\"readyReplicas\",0)} image={img[-90:]}")
'
echo "=== POST probe against each candidate service (in-cluster) ==="
for svc in web-marketing web-learner; do
  if kubectl -n "$NS" get svc "$svc" >/dev/null 2>&1; then
    code=$(kubectl -n "$NS" run tmp-probe-$RANDOM --rm -i --restart=Never --image=curlimages/curl:8.8.0 -q -- \
      -s -o /dev/null -w '%{http_code}' -X POST -m 8 -H "Host: www.aivolearning.com" "http://$svc.$NS.svc.cluster.local:3000/api/auth/clerk/session" 2>/dev/null | tail -c 3)
    echo "$svc POST www-host /api/auth/clerk/session -> $code"
  else
    echo "$svc: service does not exist"
  fi
done
