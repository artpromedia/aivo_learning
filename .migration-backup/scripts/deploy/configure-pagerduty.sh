#!/bin/bash
# Configure PagerDuty (and optionally Slack/Opsgenie) paging keys in production.
#
# Wires the TWO places alerting credentials live:
#   1. Secret aivo-common-env (ns aivo)          -> OPS_ALERTS_PAGERDUTY_ROUTING_KEY
#      consumed by alerts-proxy-svc (services/alerts-proxy-svc/src/channels.ts)
#   2. Secret ops-alerts-direct-paging (ns platform-ops) -> PAGERDUTY_DIRECT_ROUTING_KEY
#      consumed by the alerts-proxy-liveness external monitor, the dead-man's
#      switch that pages DIRECTLY if alerts-proxy itself goes down
#      (infra/k8s/ops-alerts-external-monitor.yaml).
#
# Usage (run on the bastion, or anywhere kubectl points at the prod cluster):
#   ./configure-pagerduty.sh                       # prompts for keys (input hidden)
#   PD_ROUTING_KEY=xxxx ./configure-pagerduty.sh   # non-interactive
#
# Optional env, same pattern:
#   SLACK_WEBHOOK_URL   -> OPS_ALERTS_SLACK_WEBHOOK_URL   (aivo-common-env)
#   OPSGENIE_API_KEY    -> OPS_ALERTS_OPSGENIE_API_KEY    (aivo-common-env)
#                       -> OPSGENIE_DIRECT_API_KEY        (ops-alerts-direct-paging)
#
# The PagerDuty value is an Events API v2 ROUTING key (a.k.a. integration key,
# 32 hex chars): PagerDuty -> Service -> Integrations -> Events API v2.
# NOT a REST API key.
#
# Idempotent: re-running replaces the keys. Secrets are never echoed.
set -euo pipefail

NS_APP="aivo"
NS_OPS="platform-ops"

# ── collect keys ─────────────────────────────────────────────────────────────
if [ -z "${PD_ROUTING_KEY:-}" ]; then
  read -r -s -p "PagerDuty Events API v2 routing key: " PD_ROUTING_KEY; echo
fi
# Strip whitespace/CR (Windows terminals paste \r; keys are never spaced).
PD_ROUTING_KEY=$(printf '%s' "$PD_ROUTING_KEY" | tr -d '[:space:]\r')
if [ -z "$PD_ROUTING_KEY" ]; then
  echo "ERROR: no PagerDuty routing key provided" >&2; exit 1
fi
if ! printf '%s' "$PD_ROUTING_KEY" | grep -qE '^[A-Za-z0-9]{20,64}$'; then
  echo "ERROR: value does not look like an Events API v2 routing key (alphanumeric, ~32 chars)." >&2
  echo "       Got length $(printf '%s' "$PD_ROUTING_KEY" | wc -c) with non-alphanumeric characters — is this a REST API key instead?" >&2
  echo "       Use: PagerDuty -> Services -> <service> -> Integrations -> Events API v2 -> Integration Key." >&2
  exit 1
fi
case "$PD_ROUTING_KEY" in
  REPLACE_ME|changeme|test) echo "ERROR: placeholder value refused" >&2; exit 1;;
esac

# ── 1. alerts-proxy-svc channel key (aivo-common-env) ────────────────────────
patch_common_env() {
  local key="$1" val="$2"
  local b64; b64=$(printf '%s' "$val" | base64 -w0)
  kubectl patch secret aivo-common-env -n "$NS_APP" --type merge \
    -p "{\"data\":{\"$key\":\"$b64\"}}" >/dev/null
  echo "  aivo-common-env/$key updated"
}

echo "==> Patching $NS_APP/aivo-common-env"
patch_common_env OPS_ALERTS_PAGERDUTY_ROUTING_KEY "$PD_ROUTING_KEY"
[ -n "${SLACK_WEBHOOK_URL:-}" ] && patch_common_env OPS_ALERTS_SLACK_WEBHOOK_URL "$SLACK_WEBHOOK_URL"
[ -n "${OPSGENIE_API_KEY:-}" ]  && patch_common_env OPS_ALERTS_OPSGENIE_API_KEY "$OPSGENIE_API_KEY"

# ── 2. dead-man's-switch direct-paging secret (platform-ops) ─────────────────
echo "==> Patching $NS_OPS/ops-alerts-direct-paging"
kubectl create namespace "$NS_OPS" --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl create secret generic ops-alerts-direct-paging -n "$NS_OPS" \
  --from-literal=PAGERDUTY_DIRECT_ROUTING_KEY="$PD_ROUTING_KEY" \
  --from-literal=OPSGENIE_DIRECT_API_KEY="${OPSGENIE_API_KEY:-}" \
  --dry-run=client -o yaml | kubectl apply -f - >/dev/null
echo "  ops-alerts-direct-paging updated"

# ── 3. restart consumers so the new env is picked up ─────────────────────────
echo "==> Restarting alerts-proxy-svc"
kubectl rollout restart deploy/alerts-proxy-svc -n "$NS_APP" >/dev/null
kubectl rollout status  deploy/alerts-proxy-svc -n "$NS_APP" --timeout=180s

if kubectl get cronjob alerts-proxy-liveness -n "$NS_OPS" >/dev/null 2>&1; then
  echo "  (external monitor cronjob picks up the secret on its next run)"
else
  echo "  WARN: alerts-proxy-liveness cronjob not found in $NS_OPS —"
  echo "        apply infra/k8s/ops-alerts-external-monitor.yaml to enable the dead-man's switch"
fi

# ── 4. verify: channel must report configured (health endpoint hides secrets) ─
echo "==> Verifying channel state"
POD=$(kubectl get pods -n "$NS_APP" --no-headers | grep alerts-proxy-svc | grep Running | head -1 | cut -d" " -f1)
kubectl exec -n "$NS_APP" "$POD" -- node -e '
fetch("http://localhost:3000/api/alerts/health")
  .then(async r => {
    const j = await r.json();
    console.log(JSON.stringify({ channels: j.channels, channelDetail: j.channelDetail, missingRequired: j.missingRequired, productionReady: j.productionReady }, null, 2));
    if (!Array.isArray(j.channels) || !j.channels.includes("pagerduty")) {
      console.error("PagerDuty channel NOT configured"); process.exit(1);
    }
    const pd = (j.channelDetail ?? []).find(c => c.id === "pagerduty");
    console.log("PagerDuty channel configured via", pd && pd.via);
  })
  .catch(e => { console.error("health probe failed:", e.message); process.exit(1); });
'

echo "==> Done. Send a real test page (uses INTERNAL_SERVICE_TOKEN from the pod env):"
cat <<'EOF'
    POD=$(kubectl get pods -n aivo --no-headers | grep alerts-proxy-svc | grep Running | head -1 | cut -d" " -f1)
    kubectl exec -n aivo $POD -- node -e '
    fetch("http://localhost:3000/api/alerts/page", {
      method: "POST",
      headers: { "content-type": "application/json", "x-service-token": process.env.INTERNAL_SERVICE_TOKEN },
      body: JSON.stringify({ service: "ops-test", title: "PagerDuty wiring test", message: "Test page from configure-pagerduty.sh - safe to resolve", severity: "info" }),
    }).then(async r => console.log(r.status, await r.text()));
    '
EOF
