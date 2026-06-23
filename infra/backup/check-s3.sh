#!/usr/bin/env bash
#
# check-s3.sh — one-off connectivity test: proves the backup-dr-secrets S3
# credentials + Hetzner endpoint work, by listing the bucket from a throwaway
# pod. Safe + non-destructive (read-only ls; pod auto-deleted). Run on the node.
#
set -euo pipefail
export KUBECONFIG="${KUBECONFIG:-/etc/rancher/k3s/k3s.yaml}"
NS="${NS:-aivo-system}"
SECRET="${SECRET:-backup-dr-secrets}"
ENDPOINT="${ENDPOINT:-hel1.your-objectstorage.com}"

BUCKET="$(kubectl -n "$NS" get secret "$SECRET" -o jsonpath='{.data.BACKUP_BUCKET}' | base64 -d)"
echo "Testing  s3://$BUCKET  via  https://$ENDPOINT"

kubectl -n "$NS" delete pod s3check --ignore-not-found >/dev/null 2>&1 || true
BUCKET="$BUCKET" EP="$ENDPOINT" python3 - > /tmp/s3check.json <<'PY'
import json, os
b, ep = os.environ["BUCKET"], os.environ["EP"]
cmd = ("aws s3 ls s3://%s --endpoint-url https://%s && echo __S3_OK__ "
       "|| (echo __S3_FAIL__; exit 0)") % (b, ep)
print(json.dumps({
  "apiVersion": "v1", "kind": "Pod", "metadata": {"name": "s3check"},
  "spec": {"restartPolicy": "Never", "containers": [{
    "name": "c", "image": "amazon/aws-cli:latest",
    "envFrom": [{"secretRef": {"name": "backup-dr-secrets"}}],
    "command": ["sh", "-c", cmd]}]}}))
PY

kubectl -n "$NS" apply -f /tmp/s3check.json >/dev/null
echo "waiting for the check pod to finish..."
for _ in $(seq 1 40); do
  phase="$(kubectl -n "$NS" get pod s3check -o jsonpath='{.status.phase}' 2>/dev/null || true)"
  case "$phase" in Succeeded|Failed) break;; esac
  sleep 3
done

echo "---- result ----"
kubectl -n "$NS" logs s3check 2>&1 | tail -30
kubectl -n "$NS" delete pod s3check --ignore-not-found >/dev/null 2>&1 || true
rm -f /tmp/s3check.json
