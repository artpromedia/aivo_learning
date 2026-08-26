#!/usr/bin/env bash
# Full live path list for the app host, prod web ingress.
set -uo pipefail
kubectl -n aivo-prod get ingress aivo-web-ingress -o json > /tmp/ing.json
python3 - <<'PY'
import json
o = json.load(open("/tmp/ing.json"))
for r in o["spec"]["rules"]:
    if r["host"] != "app.aivolearning.com":
        continue
    for p in r["http"]["paths"]:
        b = p["backend"]["service"]
        print(p.get("pathType", "?").ljust(8), p["path"].ljust(40), "->", b["name"] + ":" + str(b["port"]["number"]))
PY
