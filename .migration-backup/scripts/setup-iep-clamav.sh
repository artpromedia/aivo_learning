#!/usr/bin/env bash
# scripts/setup-iep-clamav.sh — deploy the in-cluster ClamAV daemon and PROVE
# it detects malware before any service is pointed at it.
#
# Consumers (both opt-in via CLAMAV_HOST):
#   * assessment-svc IEP uploads  (fail-CLOSED in prod when scanner unreachable)
#   * family-svc curriculum uploads (honest-degrade: "unavailable", never "clean")
#
# What this script does:
#   1. kubectl apply infra/k8s/base/clamav.yaml (Deployment + Service, ns aivo)
#   2. waits for rollout (first start downloads/loads the signature DB)
#   3. streams the EICAR test string through the Service via INSTREAM and
#      requires a FOUND verdict; streams a clean buffer and requires OK
#   4. only then prints the env flip to run per service
#
# Never set CLAMAV_HOST before step 3 passes: assessment-svc prod fails closed,
# so pointing it at a broken scanner takes IEP uploads down.
#
# Usage: scripts/setup-iep-clamav.sh [--namespace aivo] [--context <kubectl-ctx>]
set -euo pipefail

NAMESPACE="aivo"
KCTX=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --namespace) NAMESPACE="$2"; shift 2 ;;
    --context) KCTX=(--context "$2"); shift 2 ;;
    *) echo "unknown flag: $1" >&2; exit 2 ;;
  esac
done

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "==> applying infra/k8s/base/clamav.yaml (namespace ${NAMESPACE})"
kubectl "${KCTX[@]}" apply -f "${ROOT}/infra/k8s/base/clamav.yaml"

echo "==> waiting for clamd rollout (first boot loads the signature DB; can take minutes)"
kubectl "${KCTX[@]}" -n "${NAMESPACE}" rollout status deployment/clamav --timeout=15m

# INSTREAM round-trips run from a throwaway in-cluster pod so the proof goes
# through the same Service DNS the services will use. The EICAR string is
# assembled from parts so this script's own bytes never contain the contiguous
# signature. NUL (the clamd z-command terminator) is built at runtime via
# String.fromCharCode so this file stays plain ASCII.
PROOF_JS='
const net = require("net");
const NUL = String.fromCharCode(0);
const eicar = Buffer.from(
  "X5O!P%@AP[4\\PZX54(P^)7CC)7}$" + "EICAR-STANDARD-ANTIVIRUS" + "-TEST-FILE!$H+H*",
  "ascii");
const clean = Buffer.from("curriculum syllabus week 1: fractions", "utf8");
function scan(body) {
  return new Promise((resolve, reject) => {
    const s = net.createConnection({ host: "clamav", port: 3310, timeout: 30000 });
    let out = "";
    s.on("error", reject);
    s.on("timeout", () => reject(new Error("clamd timeout")));
    s.on("data", (c) => {
      out += c.toString();
      if (out.includes(NUL) || out.includes("\n")) { s.destroy(); resolve(out.trim()); }
    });
    s.on("connect", () => {
      s.write("zINSTREAM" + NUL);
      const size = Buffer.alloc(4); size.writeUInt32BE(body.length, 0);
      s.write(size); s.write(body); s.write(Buffer.alloc(4));
    });
  });
}
(async () => {
  const bad = await scan(eicar);
  if (!bad.includes("FOUND")) { console.error("EICAR NOT DETECTED: " + bad); process.exit(1); }
  console.log("eicar verdict: " + bad);
  const ok = await scan(clean);
  if (!ok.includes("OK") || ok.includes("FOUND")) { console.error("clean buffer misjudged: " + ok); process.exit(1); }
  console.log("clean verdict: " + ok);
  console.log("PROOF PASSED");
})().catch((e) => { console.error(String(e)); process.exit(1); });
'

echo "==> proving EICAR detection through the clamav Service"
kubectl "${KCTX[@]}" -n "${NAMESPACE}" run clamav-proof --rm -i --restart=Never \
  --image=node:22-alpine --quiet -- node -e "${PROOF_JS}"

cat <<EOF

==> clamd is healthy and detecting. Enable scanning per service by setting:
      CLAMAV_HOST=clamav        # Service DNS in namespace ${NAMESPACE}
      CLAMAV_PORT=3310          # optional; this is the default
    on assessment-svc (IEP uploads, fail-closed in prod) and family-svc
    (curriculum uploads, honest-degrade). Track the flip in
    docs/devops/environment-credential-matrix.json (SEC-002/SEC-003).
EOF
