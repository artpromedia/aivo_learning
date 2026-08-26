#!/usr/bin/env bash
set -u
echo "=== ingress pods ==="
kubectl -n ingress-nginx get pods -o wide --no-headers
echo ""
echo "=== ALL ingress pods: callback/clerk/session traffic (last 20m) ==="
for p in $(kubectl -n ingress-nginx get pods -o name | grep -v admission); do
  kubectl -n ingress-nginx logs "$p" --since=20m 2>/dev/null
done | grep -E "callback|clerk" | tail -30
echo ""
echo "=== ALL ingress pods: ANY app.aivolearning.com traffic (last 20m, first 15 lines) ==="
for p in $(kubectl -n ingress-nginx get pods -o name | grep -v admission); do
  kubectl -n ingress-nginx logs "$p" --since=20m 2>/dev/null
done | grep "app.aivolearning" | tail -15
