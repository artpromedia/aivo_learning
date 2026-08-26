#!/usr/bin/env bash
set -u
echo "=== ingress-nginx: clerk/session/signin traffic (90m) ==="
for p in $(kubectl -n ingress-nginx get pods -o name 2>/dev/null | head -3); do
  kubectl -n ingress-nginx logs "$p" --since=90m 2>/dev/null
done | grep -E "clerk|signin" | grep -vE "\.js|\.css|\.png|\.woff" | tail -40
