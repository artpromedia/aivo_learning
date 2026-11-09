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
# present), receipt.hmac-key-id (when present), live-image-digest. The
# installed CronJob must be readable and pinned to a nonzero backup-dr digest.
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

umask 077
mkdir -p "$OUT"
rm -f -- "$OUT/receipt.json" "$OUT/receipt.sha256" "$OUT/receipt.hmac" \
  "$OUT/receipt.hmac-key-id" "$OUT/live-image-digest"
cm_json="$(mktemp)"
trap 'rm -f "$cm_json"' EXIT

if ! kubectl --request-timeout=30s -n "$NAMESPACE" get configmap "$CONFIGMAP" --ignore-not-found -o json >"$cm_json" 2>/dev/null; then
  echo "::error title=Restore receipt access unavailable::Cannot read configmap/${CONFIGMAP} in ${NAMESPACE}; check credentials, RBAC and API availability. Absence has not been established." >&2
  exit 1
fi
if [ ! -s "$cm_json" ]; then
  echo "::error title=No restore drill receipt::configmap/${CONFIGMAP} not found in ${NAMESPACE}. Use the approved bootstrap plan/apply and drill check/run workflows; do not waive the promotion gate." >&2
  exit 1
fi
if ! jq -e --arg ns "$NAMESPACE" --arg name "$CONFIGMAP" '.kind == "ConfigMap" and .metadata.namespace == $ns and .metadata.name == $name' "$cm_json" >/dev/null 2>&1; then
  echo "::error title=Restore receipt identity invalid::Unexpected or malformed ConfigMap identity; receipt contents suppressed." >&2
  exit 1
fi
if ! img="$(kubectl --request-timeout=30s -n "$NAMESPACE" get cronjob "$CRONJOB" --ignore-not-found \
      -o 'jsonpath={.spec.jobTemplate.spec.template.spec.containers[0].image}' 2>/dev/null)"; then
  echo "::error title=Restore image access unavailable::Cannot read cronjob/${CRONJOB} in ${NAMESPACE}; absence has not been established." >&2
  exit 1
fi
if [[ ! "$img" =~ ^ghcr.io/artpromedia/aivo-pgbackrest@sha256:[0-9a-f]{64}$ ]] ||
   [[ "$img" == *"@sha256:$(printf '%064d' 0)" ]]; then
  echo "::error title=Restore image invalid::cronjob/${CRONJOB} is absent or lacks a nonzero immutable backup-dr image; refusing unknown live identity." >&2
  exit 1
fi
live="${img##*@}"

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

printf '%s' "$live" >"$OUT/live-image-digest"

echo "receipt fetched from configmap/${CONFIGMAP} (${NAMESPACE}) → ${OUT}/receipt.json"
echo "cronjob/${CRONJOB} runs image digest ${live}"
