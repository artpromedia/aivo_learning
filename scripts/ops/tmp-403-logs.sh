#!/usr/bin/env bash
# READ-ONLY: why did family-svc 403 the fixture learner reads at ~14:58?
set -uo pipefail
echo "== family-svc pods =="
kubectl -n aivo-staging get deploy 2>/dev/null | grep -iE "family|bff" || true
echo "== family-svc refusals (last 4h) =="
kubectl -n aivo-staging logs deploy/family-svc --since=4h --tail=20000 2>/dev/null | grep -iE "\"statusCode\":403|forbidden|denied" | tail -10
echo "== identity-svc pin-login (last 4h) =="
kubectl -n aivo-staging logs deploy/identity-svc --since=4h --tail=20000 2>/dev/null | grep -iE "pin" | grep -viE "pinned" | tail -10
