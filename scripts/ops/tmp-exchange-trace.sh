#!/usr/bin/env bash
set -u
ns=aivo-prod
echo "=== 1. web-learner bridge env (lengths only) ==="
kubectl -n $ns exec deploy/web-learner -- node -e '
const e=process.env;
const len=k=>(e[k]||"").length;
console.log("  IDENTITY_SVC_URL:", e.IDENTITY_SVC_URL||"(unset)");
console.log("  COOKIE_SECRET len:", len("COOKIE_SECRET"));
console.log("  SESSION_SECRET len:", len("SESSION_SECRET"));
console.log("  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY:", (e.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY||"(unset)").slice(0,14)+"...");
console.log("  AUTH_PROVIDER:", e.AUTH_PROVIDER, "| NEXT_PUBLIC:", e.NEXT_PUBLIC_AUTH_PROVIDER);'
echo ""
echo "=== 2. web-learner logs: bridge faults (3h) ==="
kubectl -n $ns logs deploy/web-learner --since=3h --all-containers 2>&1 \
  | grep -Ei "clerk|/api/auth|identity_unconfigured|identity_unreachable|session_write|bridge_failed|COOKIE_SECRET|500" | tail -20
echo ""
echo "=== 3. identity-svc: exchange traffic + refusal reasons (3h) ==="
kubectl -n $ns logs deploy/identity-svc --since=3h --all-containers 2>&1 \
  | grep -Ei "clerk" | grep -vi "adult auth: enabled" | tail -25
