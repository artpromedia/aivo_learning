#!/usr/bin/env bash
set -uo pipefail
NS=aivo-staging
echo "=== live identity-svc env (test-mode related, names only) ==="
kubectl -n "$NS" exec deploy/identity-svc -- node -e '
const e = process.env;
console.log("IDENTITY_TEST_MODE:", e.IDENTITY_TEST_MODE ?? "(unset)");
console.log("FIXTURE_AUTH_TOKEN len:", (e.FIXTURE_AUTH_TOKEN||"").length);
console.log("NODE_ENV:", e.NODE_ENV);
'
echo "=== identity-svc ExternalSecret carries the field? ==="
kubectl -n "$NS" get externalsecret identity-svc-secrets -o jsonpath='{.spec.data[*].secretKey}' 2>/dev/null | tr ' ' '\n' | grep -i fixture || echo "no FIXTURE key in identity-svc-secrets ES"
kubectl -n "$NS" get externalsecret identity-svc -o jsonpath='{.spec.data[*].secretKey}' 2>/dev/null | tr ' ' '\n' | grep -i fixture || echo "no FIXTURE key in identity-svc ES"
echo "=== k8s secret has it? ==="
kubectl -n "$NS" get secret identity-svc-secrets -o go-template='{{ if index .data "FIXTURE_AUTH_TOKEN" }}FIXTURE_AUTH_TOKEN present (len {{ len (index .data "FIXTURE_AUTH_TOKEN") }}){{ else }}FIXTURE_AUTH_TOKEN ABSENT{{ end }}' 2>/dev/null; echo
