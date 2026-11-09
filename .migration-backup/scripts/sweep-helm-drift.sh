#!/usr/bin/env bash
# Detect drift between helm-stored values and the live Deployment for every
# release in a namespace. Compares image, replicas, and every key in
# .Values.env against the matching live env entry.
#
# Why: `helm upgrade --reuse-values` will silently revert any out-of-band
# kubectl patches made to the live Deployment, which can replay empty-string
# placeholders that override envFrom (this exact bug took web-canary off
# /signin/district in the 2026-06-28 rollout). Run this BEFORE any rollout.
#
# Usage:
#   ./scripts/sweep-helm-drift.sh                       # namespace=aivo, no skips
#   ./scripts/sweep-helm-drift.sh aivo web-canary,foo   # skip release(s)
#   ./scripts/sweep-helm-drift.sh aivo-staging
#
# Exit codes:
#   0  no drift
#   1  drift detected (details printed)
#   2  precondition failed (no helm / no kubectl / no python3)
#
# Output files (in $PWD):
#   drift-clean.txt    one release per line, helm and live in sync
#   drift-drifted.txt  one release per line, drift detected
#
# Run on a host that has helm + kubectl + python3 (typical: k3s control-plane
# with KUBECONFIG=/etc/rancher/k3s/k3s.yaml).
set -uo pipefail

NS="${1:-aivo}"
SKIPS_CSV="${2:-}"

# Comma-separated → space-separated for [ "$x" = "$y" ] loop
SKIPS="${SKIPS_CSV//,/ }"

# Resolve kubectl: prefer plain kubectl; fall back to k3s kubectl which exists
# on the bastion.
if command -v kubectl >/dev/null 2>&1; then
  KUBECTL="kubectl"
elif command -v k3s >/dev/null 2>&1; then
  KUBECTL="k3s kubectl"
else
  echo "ERROR: neither kubectl nor k3s found in PATH" >&2
  exit 2
fi

command -v helm    >/dev/null 2>&1 || { echo "ERROR: helm not found in PATH"    >&2; exit 2; }
command -v python3 >/dev/null 2>&1 || { echo "ERROR: python3 not found in PATH" >&2; exit 2; }

if [ -z "${KUBECONFIG:-}" ] && [ -r /etc/rancher/k3s/k3s.yaml ]; then
  export KUBECONFIG=/etc/rancher/k3s/k3s.yaml
fi

mapfile -t RELS < <(helm -n "$NS" list -q --deployed --failed 2>/dev/null | sort)

if [ ${#RELS[@]} -eq 0 ]; then
  echo "No helm releases found in namespace '$NS'." >&2
  exit 0
fi

WORK=$(mktemp -d)
# shellcheck disable=SC2064
trap "rm -rf $WORK" EXIT

CLEAN=()
DRIFTED=()
MISSING=()
DRIFT_DETAILS=""

for rel in "${RELS[@]}"; do
  [ -z "$rel" ] && continue
  for s in $SKIPS; do [ "$rel" = "$s" ] && continue 2; done

  if ! $KUBECTL -n "$NS" get deploy "$rel" >/dev/null 2>&1; then
    MISSING+=("$rel")
    continue
  fi

  helm -n "$NS" get values "$rel" -a -o json 2>/dev/null > "$WORK/$rel.helm.json"
  $KUBECTL -n "$NS" get deploy "$rel" -o json   2>/dev/null > "$WORK/$rel.live.json"

  drift_json=$(python3 - "$WORK/$rel.helm.json" "$WORK/$rel.live.json" <<'PY'
import json, sys
helm = json.load(open(sys.argv[1]))
live = json.load(open(sys.argv[2]))

helm_env_raw = helm.get("env") or {}
helm_env = {k: ("" if v is None else str(v)) for k, v in helm_env_raw.items()}

helm_repo = (helm.get("image") or {}).get("repository", "")
helm_tag  = (helm.get("image") or {}).get("tag", "")
helm_reps = helm.get("replicaCount", 1)

c = live["spec"]["template"]["spec"]["containers"][0]
live_image = c.get("image", "")
live_reps  = live["spec"].get("replicas", 1)

live_env_map = {}
for e in c.get("env") or []:
    name = e.get("name")
    if not name: continue
    if e.get("value") is not None:
        live_env_map[name] = ("value", str(e["value"]))
    elif "valueFrom" in e:
        live_env_map[name] = ("valueFrom", e["valueFrom"])
    else:
        live_env_map[name] = ("none", None)

drift = {"image": None, "replicas": None, "env": []}

if f"{helm_repo}:{helm_tag}" != live_image:
    drift["image"] = {"helm": f"{helm_repo}:{helm_tag}", "live": live_image}

if str(helm_reps) != str(live_reps):
    drift["replicas"] = {"helm": helm_reps, "live": live_reps}

for k, helm_v in helm_env.items():
    if k not in live_env_map:
        # Empty-string helm value with no live env entry is NOT drift — the
        # chart now skips rendering empty values (see deployment.yaml). The
        # live key is presumably coming from envFrom, which is what we want.
        if helm_v == "":
            continue
        drift["env"].append({"name": k, "helm": helm_v[:80], "live": "<MISSING>"})
        continue
    kind, val = live_env_map[k]
    if kind == "value":
        if val != helm_v:
            drift["env"].append({"name": k, "helm": helm_v[:80], "live": val[:80]})
    elif kind == "valueFrom":
        # A valueFrom in live where helm has a literal value IS drift, unless
        # helm's literal is empty (which is rendered as absent in the new
        # chart, so envFrom / valueFrom wins by design).
        if helm_v != "":
            drift["env"].append({"name": k, "helm": helm_v[:80], "live": "<valueFrom>"})

print(json.dumps(drift))
PY
)

  has_drift=$(echo "$drift_json" | python3 -c 'import sys,json;d=json.load(sys.stdin);print("y" if d["image"] or d["replicas"] or d["env"] else "n")')

  if [ "$has_drift" = "n" ]; then
    CLEAN+=("$rel")
  else
    DRIFTED+=("$rel")
    DRIFT_DETAILS="$DRIFT_DETAILS"$'\n'"--- $rel ---"$'\n'"$(echo "$drift_json" | python3 -m json.tool)"
  fi
done

echo "=== Helm vs Live drift sweep ==="
echo "namespace : $NS"
echo "skipping  : ${SKIPS_CSV:-<none>}"
echo "releases  : ${#RELS[@]}"
echo ""
echo "CLEAN: ${#CLEAN[@]}"
[ ${#CLEAN[@]} -gt 0 ] && printf '  %s\n' "${CLEAN[@]}"
echo ""
echo "DRIFTED: ${#DRIFTED[@]}"
[ ${#DRIFTED[@]} -gt 0 ] && printf '  %s\n' "${DRIFTED[@]}"
echo ""
echo "MISSING DEPLOY: ${#MISSING[@]}"
[ ${#MISSING[@]} -gt 0 ] && printf '  %s\n' "${MISSING[@]}"

if [ ${#DRIFTED[@]} -gt 0 ]; then
  echo ""
  echo "=== DRIFT DETAILS ==="
  printf '%s\n' "$DRIFT_DETAILS"
fi

: > drift-clean.txt
: > drift-drifted.txt
[ ${#CLEAN[@]} -gt 0 ]   && printf '%s\n' "${CLEAN[@]}"   > drift-clean.txt
[ ${#DRIFTED[@]} -gt 0 ] && printf '%s\n' "${DRIFTED[@]}" > drift-drifted.txt

[ ${#DRIFTED[@]} -eq 0 ]
