#!/usr/bin/env bash
# Which git revision are the staging family/tutor images built from?
set -uo pipefail
for d in family-svc tutor-svc identity-svc; do
  IMG=$(kubectl -n aivo-staging get deploy "$d" -o jsonpath='{.spec.template.spec.containers[0].image}')
  echo "== $d: $IMG"
  kubectl -n aivo-staging get deploy "$d" -o jsonpath='{.metadata.annotations}' | python3 -c 'import json,sys
try:
    a=json.load(sys.stdin)
    for k,v in a.items():
        if "revision" in k or "sha" in k or "cause" in k: print("  ", k, "=", str(v)[:120])
except Exception as e: print("  no annotations parse", e)'
  POD=$(kubectl -n aivo-staging get pods -o name | grep "$d" | head -1)
  kubectl -n aivo-staging exec "${POD#pod/}" -- sh -c 'printenv GIT_COMMIT GIT_SHA APP_VERSION 2>/dev/null | head -3' 2>/dev/null || echo "  (no env markers)"
done
