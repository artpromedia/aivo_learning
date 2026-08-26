#!/usr/bin/env bash
# Add the www -> web-learner rule to the LIVE ingress (idempotent), mirroring
# the reconciled repo file. Middleware then owns www canonicalization.
set -euo pipefail
NS=aivo-prod
kubectl -n "$NS" get ingress aivo-web-ingress -o json | python3 -c '
import json,sys
ing=json.load(sys.stdin)
rules=ing["spec"]["rules"]
www=[r for r in rules if r["host"]=="www.aivolearning.com"]
path={"path":"/","pathType":"Prefix","backend":{"service":{"name":"web-learner","port":{"number":3000}}}}
if www:
    www[0]["http"]["paths"]=[path]
else:
    apex_i=next(i for i,r in enumerate(rules) if r["host"]=="aivolearning.com")
    rules.insert(apex_i+1,{"host":"www.aivolearning.com","http":{"paths":[path]}})
for k in ("creationTimestamp","resourceVersion","uid","generation","managedFields"):
    ing["metadata"].pop(k,None)
ing.pop("status",None)
print(json.dumps(ing))
' > /tmp/ingress-www.json
kubectl apply -f /tmp/ingress-www.json
rm -f /tmp/ingress-www.json
echo "--- verify ---"
kubectl -n "$NS" get ingress aivo-web-ingress -o json | python3 -c '
import json,sys
ing=json.load(sys.stdin)
for r in ing["spec"]["rules"]:
    if r["host"] in ("aivolearning.com","www.aivolearning.com"):
        for p in r["http"]["paths"]:
            b=p["backend"]["service"]
            print(r["host"], p["path"], "->", b["name"], b["port"]["number"])
'
