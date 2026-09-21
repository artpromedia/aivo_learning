#!/usr/bin/env bash
# =============================================================================
# fetch-restore-receipt.sh — READ-ONLY retrieval of the latest backup-restore
# drill receipt from the cluster, for the production promotion gate.
# -----------------------------------------------------------------------------
# The drill (infra/backup/verify-restore.sh) publishes its hashed/signed
# receipt into configmap/backup-restore-receipt (namespace aivo-system). This
# script copies the ConfigMap keys to files the verifier consumes
# (scripts/ci/verify-restore-receipt.mjs) and records the image digest the
# CronJob CURRENTLY runs, so the verifier can bind the receipt to the binary
# that actually produced it.
#
# Usage:
#   bash scripts/ci/fetch-restore-receipt.sh --out <dir> \
#     [--namespace aivo-system] [--configmap backup-restore-receipt] \
#     [--cronjob backup-restore-verify]
#
# Output files in <dir>: receipt.json, receipt.sha256, receipt.hmac (when
# present), receipt.hmac-key-id (when present), live-image-digest (may be
# empty when the CronJob is not deployed — the verifier then binds to the
# manifest pin only).
#
# Fail closed: no ConfigMap / no receipt.json key == exit 1 (no evidence).
# Only `kubectl get` is used — this script never mutates the cluster.
# =============================================================================
set -euo pipefail

NAMESPACE="aivo-system"
CONFIGMAP="backup-restore-receipt"
CRONJOB="backup-restore-verify"
OUT=""

while [ "$#" -gt 0 ]; do
  case "$1" in
    --namespace) NAMESPACE="${2:-}"; shift 2 ;;
    --configmap) CONFIGMAP="${2:-}"; shift 2 ;;
    --cronjob)   CRONJOB="${2:-}"; shift 2 ;;
    --out)       OUT="${2:-}"; shift 2 ;;
    -h|--help)   sed -n '2,25p' "$0" >&2; exit 0 ;;
    *) echo "ERROR: unknown argument: $1" >&2; exit 2 ;;
  esac
done
[ -n "$OUT" ] || { echo "ERROR: --out <dir> is required" >&2; exit 2; }
command -v kubectl >/dev/null 2>&1 || { echo "ERROR: kubectl is required" >&2; exit 1; }
command -v jq >/dev/null 2>&1 || { echo "ERROR: jq is required" >&2; exit 1; }

mkdir -p "$OUT"
cm_json="$(mktemp)"
trap 'rm -f "$cm_json"' EXIT

if ! kubectl -n "$NAMESPACE" get configmap "$CONFIGMAP" -o json >"$cm_json" 2>/dev/null; then
  echo "::error title=No restore drill receipt::configmap/${CONFIGMAP} not found in ${NAMESPACE} — the backup-restore-verify drill has never published a receipt to this cluster. Deploy the backup-dr component, let the CronJob run (or trigger it: kubectl -n ${NAMESPACE} create job --from=cronjob/${CRONJOB} restore-drill-manual), then re-run." >&2
  exit 1
fi

receipt="$(jq -r '.data["receipt.json"] // empty' "$cm_json")"
if [ -z "$receipt" ]; then
  echo "::error title=Empty restore drill receipt::configmap/${CONFIGMAP} has no receipt.json key." >&2
  exit 1
fi
# Byte-exact copy of the stored file contents (jq -j adds no newline), so the
# sha256 sidecar the drill computed over its file still matches.
jq -j '.data["receipt.json"]' "$cm_json" >"$OUT/receipt.json"
jq -r '.data["receipt.sha256"] // empty' "$cm_json" >"$OUT/receipt.sha256"
if [ "$(jq -r '.data["receipt.hmac"] // empty' "$cm_json")" != "" ]; then
  jq -r '.data["receipt.hmac"]' "$cm_json" >"$OUT/receipt.hmac"
  jq -r '.data["receipt.hmac-key-id"] // empty' "$cm_json" >"$OUT/receipt.hmac-key-id"
else
  rm -f "$OUT/receipt.hmac" "$OUT/receipt.hmac-key-id"
fi

# The image the CronJob currently runs (empty when not deployed).
live=""
if img="$(kubectl -n "$NAMESPACE" get cronjob "$CRONJOB" \
      -o 'jsonpath={.spec.jobTemplate.spec.template.spec.containers[0].image}' 2>/dev/null)"; then
  case "$img" in
    *@sha256:*) live="sha256:${img##*@sha256:}" ;;
  esac
fi
printf '%s' "$live" >"$OUT/live-image-digest"

echo "receipt fetched from configmap/${CONFIGMAP} (${NAMESPACE}) → ${OUT}/receipt.json (sha256 $(cat "$OUT/receipt.sha256"))"
if [ -n "$live" ]; then
  echo "cronjob/${CRONJOB} runs image digest ${live}"
else
  echo "::warning title=CronJob image unknown::cronjob/${CRONJOB} not found in ${NAMESPACE} (or not digest-pinned) — the receipt will be bound to the release manifest pin only."
fi
