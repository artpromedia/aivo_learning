#!/usr/bin/env bash
set -eu
# Insert /api/auth/clerk/session -> web-learner on app.aivolearning.com, before the /api/auth -> identity-svc rule.
python3 - <<'EOF' > /tmp/ingress-patch.json
import json, subprocess
d = json.loads(subprocess.check_output(
    ["kubectl", "-n", "aivo-prod", "get", "ingress", "aivo-web-ingress", "-o", "json"]))
patched = False
for r in d["spec"]["rules"]:
    if r.get("host") == "app.aivolearning.com":
        paths = r["http"]["paths"]
        if any(p["path"] == "/api/auth/clerk/session" for p in paths):
            print("[]"); raise SystemExit  # already present -> empty patch
        idx = next(i for i, p in enumerate(paths) if p["path"] == "/api/auth")
        paths.insert(idx, {
            "path": "/api/auth/clerk/session",
            "pathType": "Prefix",
            "backend": {"service": {"name": "web-learner", "port": {"number": 3000}}},
        })
        patched = True
if not patched:
    raise SystemExit("app host rule not found")
print(json.dumps([{"op": "replace", "path": "/spec/rules", "value": d["spec"]["rules"]}]))
EOF
if [ "$(cat /tmp/ingress-patch.json)" != "[]" ]; then
  kubectl -n aivo-prod patch ingress aivo-web-ingress --type=json --patch-file=/tmp/ingress-patch.json
else
  echo "carve-out already present"
fi
sleep 5
echo "=== verify from outside (via ingress IP with Host header) ==="
curl -sk -o /tmp/r.txt -w "app host /api/auth/clerk/session -> %{http_code}\n" \
  -X POST -H "Host: app.aivolearning.com" -H "content-type: application/json" -d '{}' \
  https://10.0.0.2/api/auth/clerk/session
cat /tmp/r.txt; echo
curl -sk -o /tmp/r2.txt -w "app host /api/auth/clerk/exchange (identity, native) -> %{http_code}\n" \
  -X POST -H "Host: app.aivolearning.com" -H "content-type: application/json" -H "authorization: Bearer bogus" -d '{}' \
  https://10.0.0.2/api/auth/clerk/exchange
cat /tmp/r2.txt; echo
curl -sk -o /tmp/r3.txt -w "app host /api/auth/clerk/webhooks (identity) -> %{http_code}\n" \
  -X POST -H "Host: app.aivolearning.com" -H "content-type: application/json" -d '{}' \
  https://10.0.0.2/api/auth/clerk/webhooks
cat /tmp/r3.txt; echo
