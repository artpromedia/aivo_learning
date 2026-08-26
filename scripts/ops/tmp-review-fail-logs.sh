#!/usr/bin/env bash
# Why did the review tap fail? Both sides of the bridge, last 30 minutes.
set -uo pipefail
echo "=== web-learner bridge logs (clerk-review) ==="
kubectl -n aivo-prod logs -l app.kubernetes.io/name=web-learner --all-containers --prefix --since=30m 2>/dev/null | grep -i "clerk-review" | tail -n 10
echo "=== identity-svc review-route hits ==="
kubectl -n aivo-prod logs -l app.kubernetes.io/name=identity-svc --all-containers --prefix --since=30m 2>/dev/null | grep -i "clerk/review" | tail -n 10
echo "=== identity-svc 401/verify failures (last 30m) ==="
kubectl -n aivo-prod logs -l app.kubernetes.io/name=identity-svc --all-containers --prefix --since=30m 2>/dev/null | grep -Ei "unauthorized|verify|azp|authorized_part|jwt" | grep -vi http_request | tail -n 10
echo "=== exchange decisions for the last 30m (identity_review?) ==="
kubectl -n aivo-prod logs -l app.kubernetes.io/name=identity-svc --all-containers --prefix --since=30m 2>/dev/null | grep -Ei "identity_review|collision|exchange" | tail -n 8
