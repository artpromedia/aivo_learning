#!/usr/bin/env bash
# =============================================================================
# smoke-all.sh
# -----------------------------------------------------------------------------
# Post-deploy health smoke test for every deployable AIVO service/webapp listed
# in ci/components.json. The shallow health-endpoint check is REQUIRED (fail
# closed): every probed component must return HTTP 200. Deep dependency checks
# exposed in health payloads are logged. Critical exceptions where a deeper
# readiness endpoint is also REQUIRED in in-cluster smoke (because the shallow
# /health / /api/health intentionally remains a dependency-free liveness
# probe):
#   - comms-svc     /api/comms/health  (transactional-email rail)
#   - web-learner   /api/ready         (Clerk auth wiring + session-exchange
#                                       upstream readiness)
#   - identity-svc  /ready             (DB reachable + Clerk 0228 schema
#                                       objects present)
#   - admin-svc     /ready             (DB + district-overview schema +
#                                       migration floor + district capability
#                                       consistent + enterprise flags
#                                       ConfigMap actually mounted — the
#                                       2026-08 district dashboard outage
#                                       shipped green on /health alone)
#
# Usage (pick one target mode):
#   A) explicit base URL (same host serves all probed paths):
#        smoke-all.sh --base-url https://app.aivolearning.com
#   B) in-cluster (derive ClusterIP service DNS per component):
#        smoke-all.sh --manifest release/release-manifest.json --env staging
#
#   [--components a,b]   only probe these components
#   [--timeout 10]       per-request curl timeout (seconds)
#
# In-cluster mode probes http://<k8sDeployment>.<namespace>.svc.cluster.local:<port><health>.
# Requires: curl, jq. (In-cluster mode is meant to run from a pod / job in-cluster.)
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/../.." >/dev/null 2>&1 && pwd)"
COMPONENTS_JSON="${COMPONENTS_JSON:-${REPO_ROOT}/ci/components.json}"

BASE_URL=""
MANIFEST=""
ENVIRONMENT=""
COMPONENTS=""
TIMEOUT="${SMOKE_TIMEOUT:-10}"

usage() {
  cat >&2 <<'EOF'
Usage:
  smoke-all.sh --base-url <url> [--components a,b] [--timeout N]
  smoke-all.sh --manifest <path> --env <staging|production> [--components a,b] [--timeout N]
EOF
}
die() { echo "ERROR: $*" >&2; exit 1; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --base-url)   BASE_URL="${2:-}"; shift 2 ;;
    --manifest)   MANIFEST="${2:-}"; shift 2 ;;
    --env)        ENVIRONMENT="${2:-}"; shift 2 ;;
    --components) COMPONENTS="${2:-}"; shift 2 ;;
    --timeout)    TIMEOUT="${2:-}"; shift 2 ;;
    -h|--help)    usage; exit 0 ;;
    *) die "unknown argument: $1" ;;
  esac
done

command -v jq >/dev/null 2>&1 || die "jq is required"
command -v curl >/dev/null 2>&1 || die "curl is required"
[ -f "${COMPONENTS_JSON}" ] || die "components.json not found: ${COMPONENTS_JSON}"

NAMESPACE=""
if [ -z "${BASE_URL}" ]; then
  [ -n "${MANIFEST}" ] || { usage; die "provide --base-url OR (--manifest + --env)"; }
  [ -f "${MANIFEST}" ] || die "manifest not found: ${MANIFEST}"
  case "${ENVIRONMENT}" in
    staging|production) : ;;
    *) usage; die "--env must be staging or production for in-cluster mode" ;;
  esac
  NAMESPACE="$(jq -r --arg e "${ENVIRONMENT}" '.environments[$e].namespace // empty' "${COMPONENTS_JSON}")"
  [ -n "${NAMESPACE}" ] || die "no namespace for env ${ENVIRONMENT}"
fi

# Requested-component filter.
declare -A WANT=()
if [ -n "${COMPONENTS}" ]; then
  IFS=',' read -r -a arr <<< "${COMPONENTS}"
  for c in "${arr[@]}"; do c="$(echo "${c}" | tr -d '[:space:]')"; [ -n "${c}" ] && WANT["${c}"]=1; done
fi

# Limit to components present in the manifest, if given.
declare -A IN_MANIFEST=()
if [ -n "${MANIFEST}" ]; then
  while IFS= read -r n; do IN_MANIFEST["${n}"]=1; done < <(jq -r '.images | keys[]' "${MANIFEST}")
fi

# Deployable components with a health endpoint.
mapfile -t CANDIDATES < <(jq -r '
  .components[]
  | select(.kind=="node-service" or .kind=="python-service" or .kind=="webapp")
  | select(.health != null)
  | .name' "${COMPONENTS_JSON}")

REQUIRED_FAIL=()
PASSED=()
ADVISORY=()
WAIVED=()
HELD=()

for name in "${CANDIDATES[@]}"; do
  [ -n "${COMPONENTS}" ] && [ -z "${WANT[${name}]:-}" ] && continue
  [ -n "${MANIFEST}" ] && [ -z "${IN_MANIFEST[${name}]:-}" ] && continue

  health="$(jq -r --arg n "${name}" '.components[]|select(.name==$n)|.health' "${COMPONENTS_JSON}")"
  port="$(jq -r --arg n "${name}" '.components[]|select(.name==$n)|.port' "${COMPONENTS_JSON}")"
  k8s="$(jq -r --arg n "${name}" '.components[]|select(.name==$n)|.k8sDeployment // empty' "${COMPONENTS_JSON}")"
  # Components with operator-provisioned deploy prerequisites (components.json
  # deployPrerequisites) may legitimately be HELD by the deploy — never
  # installed, so no Service and no DNS name. Only THOSE components may turn an
  # unresolvable in-cluster host into a hold; everything else stays fail-closed.
  prereqs="$(jq -r --arg n "${name}" \
    '.components[]|select(.name==$n)|(.deployPrerequisites // [])|map("\(.kind)/\(.name)")|join(" ")' \
    "${COMPONENTS_JSON}")"
  smoke_mode="$(jq -r --arg n "${name}" '.components[]|select(.name==$n)|.smokeMode // empty' "${COMPONENTS_JSON}")"

  # smokeMode=netpol-deny: the service's NetworkPolicy admits a CLOSED caller
  # set and this probe pod is deliberately not in it (values-*-model-serving-svc
  # header: no test pod may ever carry a caller label). The REQUIRED check
  # INVERTS: any HTTP answer proves the fail-closed ingress leaks. Actual
  # health is certified by the deploy gate — the readiness probe on the
  # namespaced health route gates `rollout status`, so an unhealthy gateway
  # can never have reached this step. curl 6 (no DNS = no Service) still
  # distinguishes a deploy HOLD on missing prerequisites from a proven deny.
  if [ "${smoke_mode}" = "netpol-deny" ]; then
    # No public route to probe (ingressHost null); external mode has nothing to prove.
    [ -n "${BASE_URL}" ] && continue
    [ -n "${k8s}" ] || { REQUIRED_FAIL+=("${name}: no k8sDeployment for in-cluster URL"); continue; }
    url="http://${k8s}.${NAMESPACE}.svc.cluster.local:${port}${health}"
    curl_rc=0
    code="$(curl -sS --max-time "${TIMEOUT}" -o /dev/null -w '%{http_code}' "${url}" 2>/dev/null)" || curl_rc=$?
    [ "${curl_rc}" -eq 0 ] || code="000"
    if [ "${curl_rc}" -eq 6 ] && [ -n "${prereqs}" ]; then
      HELD+=("${name}: ${url} has no Service (component held on ${prereqs})")
      echo "HELD ${name} -> ${url} [no Service — deploy held on ${prereqs}]" >&2
    elif [ "${code}" = "000" ]; then
      PASSED+=("${name}")
      echo "PASS ${name} netpol-closed ingress -> ${url} [no route from unauthorized pod, as required]"
    else
      REQUIRED_FAIL+=("${name}: netpol-deny expected NO answer from ${url} but got HTTP ${code} — the closed caller set leaks")
      echo "FAIL ${name} netpol-deny -> ${url} [${code}] (an unauthorized pod could connect)" >&2
    fi
    continue
  fi

  if [ -n "${BASE_URL}" ]; then
    url="${BASE_URL%/}${health}"
  else
    [ -n "${k8s}" ] || { REQUIRED_FAIL+=("${name}: no k8sDeployment for in-cluster URL"); continue; }
    url="http://${k8s}.${NAMESPACE}.svc.cluster.local:${port}${health}"
  fi

  # REQUIRED: shallow health must return 200. Capture body for advisory parse.
  body_file="$(mktemp)"
  curl_rc=0
  code="$(curl -sS --max-time "${TIMEOUT}" -o "${body_file}" -w '%{http_code}' "${url}")" || curl_rc=$?
  [ "${curl_rc}" -eq 0 ] || code="000"
  if [ "${code}" = "200" ]; then
    PASSED+=("${name}")
    echo "PASS ${name} -> ${url} [200]"
  elif [ -z "${BASE_URL}" ] && [ -n "${prereqs}" ] && [ "${curl_rc}" -eq 6 ]; then
    # curl 6 = could not resolve host: the ClusterIP Service does not exist,
    # i.e. the deploy HELD this component on its missing prerequisite(s)
    # (scripts/deploy/deploy-from-manifest.sh). A deployed-but-broken pod
    # still has its Service (DNS resolves, HTTP fails) and fails below.
    HELD+=("${name}: ${url} has no Service (component held on ${prereqs})")
    echo "HELD ${name} -> ${url} [no Service — deploy held on ${prereqs}]" >&2
    rm -f "${body_file}"
    continue
  else
    REQUIRED_FAIL+=("${name}: ${url} returned ${code} (want 200)")
    echo "FAIL ${name} -> ${url} [${code}]" >&2
  fi

  # ADVISORY (best-effort): inspect aggregated dependency checks in the payload.
  for dep in database db postgres redis cache event-bus eventBus events object-store objectStore s3 email email-sink billing auth; do
    dep_status="$(jq -r --arg d "${dep}" '
      (.checks[$d].status? // .dependencies[$d].status? // .details[$d].status? // empty)' \
      "${body_file}" 2>/dev/null || true)"
    if [ -n "${dep_status}" ]; then
      echo "  advisory: ${name}.${dep} = ${dep_status}"
      ADVISORY+=("${name}.${dep}=${dep_status}")
    fi
  done
  rm -f "${body_file}"

  # REQUIRED critical rail: /health for comms-svc intentionally proves only
  # process liveness. In-cluster release certification must additionally prove
  # authenticated Postmark access, the email_outbox migration/table, and that
  # the drain worker has not been disabled. This is skipped for --base-url mode
  # because the public app origin does not route the internal comms endpoint.
  if [ "${name}" = "comms-svc" ] && [ -z "${BASE_URL}" ]; then
    deep_url="http://${k8s}.${NAMESPACE}.svc.cluster.local:${port}/api/comms/health"
    deep_body="$(mktemp)"
    deep_code="$(curl -sS --max-time "${TIMEOUT}" -o "${deep_body}" -w '%{http_code}' "${deep_url}" || echo 000)"
    if [ "${deep_code}" = "200" ]; then
      echo "PASS ${name} transactional-email rail -> ${deep_url} [200]"
    else
      detail="$(jq -c '.checks // .' "${deep_body}" 2>/dev/null || cat "${deep_body}" 2>/dev/null || true)"
      # TEMPORARY waiver: SMOKE_ALLOW_DEGRADED_POSTMARK=1 (staging only, set by
      # the deploy workflow while the provider token rotation is pending)
      # excuses a failure of the `postmark` credential sub-check ONLY. Any
      # other failing sub-check — db, emailOutbox/worker posture — still fails
      # the gate, as does a payload we cannot classify (fail closed).
      # NB: `.ok? == false` deliberately — jq's `//` treats false as absent, so
      # `(.ok? // true) == false` would never match a failing check.
      failing="$(jq -r '(.checks // .) | to_entries[]
          | select((.value|type) == "object" and (.value.ok? == false))
          | .key' "${deep_body}" 2>/dev/null | sort -u | xargs || true)"
      if [ "${SMOKE_ALLOW_DEGRADED_POSTMARK:-0}" = "1" ] && [ "${failing}" = "postmark" ]; then
        WAIVED+=("${name}: postmark credential sub-check WAIVED (SMOKE_ALLOW_DEGRADED_POSTMARK=1) ${detail}")
        echo "WARN ${name} transactional-email rail degraded -> ${deep_url} [${deep_code}]: postmark credential check failing but WAIVED pending provider-token rotation. ${detail}" >&2
      else
        REQUIRED_FAIL+=("${name}: transactional-email rail ${deep_url} returned ${deep_code} (want 200) ${detail}")
        echo "FAIL ${name} transactional-email rail -> ${deep_url} [${deep_code}] ${detail}" >&2
      fi
    fi
    rm -f "${deep_body}"
  fi

  # REQUIRED critical rails: same shape as the comms-svc exception above.
  # web-learner's /api/health, identity-svc's /health, and admin-svc's
  # /health intentionally prove only process liveness; in-cluster release
  # certification must additionally prove deep readiness:
  #   - web-learner  GET /api/ready — the app's auth wiring (Clerk keys, the
  #     session-exchange upstream) is actually usable, not just the process up.
  #   - identity-svc GET /ready — DB reachable AND the Clerk 0228 schema
  #     objects are present (the schema gate behind the readinessProbe).
  #   - admin-svc    GET /ready — DB reachable, district-overview schema and
  #     migration floor present, district capability state consistent, and
  #     the aivo-enterprise-flags ConfigMap genuinely mounted.
  # Skipped for --base-url mode for the same reason as comms-svc: these are
  # certified against the ClusterIP service, not the public origin.
  if [ -z "${BASE_URL}" ]; then
    ready_path=""; ready_label=""
    case "${name}" in
      web-learner)  ready_path="/api/ready"; ready_label="auth readiness" ;;
      identity-svc) ready_path="/ready";     ready_label="clerk-schema readiness" ;;
      # admin-svc /ready: DB + district-overview schema + migration floor +
      # district capability consistency + enterprise-flags mount proof. This
      # is the gate the 2026-08 district dashboard outage lacked: /health
      # was green while every district route 404'd.
      admin-svc)    ready_path="/ready";     ready_label="district-capability readiness" ;;
    esac
    if [ -n "${ready_path}" ]; then
      ready_url="http://${k8s}.${NAMESPACE}.svc.cluster.local:${port}${ready_path}"
      ready_body="$(mktemp)"
      ready_code="$(curl -sS --max-time "${TIMEOUT}" -o "${ready_body}" -w '%{http_code}' "${ready_url}" || echo 000)"
      if [ "${ready_code}" = "200" ]; then
        echo "PASS ${name} ${ready_label} -> ${ready_url} [200]"
      else
        detail="$(jq -c '.checks // .' "${ready_body}" 2>/dev/null || cat "${ready_body}" 2>/dev/null || true)"
        REQUIRED_FAIL+=("${name}: ${ready_label} ${ready_url} returned ${ready_code} (want 200) ${detail}")
        echo "FAIL ${name} ${ready_label} -> ${ready_url} [${ready_code}] ${detail}" >&2
      fi

      # ------------------------------------------------------------------
      # admin-svc DEEP release certification (district dashboard class of
      # outage — 2026-08). A green /ready is necessary but certification
      # additionally names each condition so a regression reads as itself:
      #   1. database / district_schema / migrations / district_capability /
      #      district_routes / enterprise_config checks each individually ok;
      #   2. the effective district capability is ENABLED whenever the
      #      customer web console ships enabled (SMOKE_EXPECT_DISTRICT_ENABLED,
      #      default 1 — flag parity between web and admin-svc is enforced at
      #      render time by scripts/ci/check-flag-parity.mjs, so a disabled or
      #      missing capability here fails PRODUCTION certification);
      #   3. the district overview route EXISTS for unauthenticated callers:
      #      401/403 prove routing + auth; 404 is the outage signature and
      #      always fails.
      # ------------------------------------------------------------------
      if [ "${name}" = "admin-svc" ]; then
        for chk in database district_schema migrations district_capability district_routes enterprise_config; do
          chk_ok="$(jq -r --arg c "${chk}" '.checks[$c].ok // false' "${ready_body}" 2>/dev/null || echo false)"
          if [ "${chk_ok}" = "true" ]; then
            echo "PASS ${name} readiness check '${chk}' ok"
          else
            chk_detail="$(jq -c --arg c "${chk}" '.checks[$c] // {}' "${ready_body}" 2>/dev/null || true)"
            REQUIRED_FAIL+=("${name}: readiness check '${chk}' not ok ${chk_detail}")
            echo "FAIL ${name} readiness check '${chk}' ${chk_detail}" >&2
          fi
        done

        expect_enabled="${SMOKE_EXPECT_DISTRICT_ENABLED:-1}"
        cap_enabled="$(jq -r '.checks.district_capability.enabled // false' "${ready_body}" 2>/dev/null || echo false)"
        cap_source="$(jq -r '.checks.district_capability.source // "unknown"' "${ready_body}" 2>/dev/null || echo unknown)"
        if [ "${expect_enabled}" = "1" ] && [ "${cap_enabled}" != "true" ]; then
          REQUIRED_FAIL+=("${name}: district capability is DISABLED or missing (enabled=${cap_enabled}, source=${cap_source}) while the customer console is enabled — release certification refused")
          echo "FAIL ${name} district capability enabled=${cap_enabled} source=${cap_source} (expected enabled)" >&2
        else
          echo "PASS ${name} district capability enabled=${cap_enabled} source=${cap_source} (expect_enabled=${expect_enabled})"
        fi

        probe_url="http://${k8s}.${NAMESPACE}.svc.cluster.local:${port}/admin/districts/route-probe/overview?period=7d"
        probe_code="$(curl -sS --max-time "${TIMEOUT}" -o /dev/null -w '%{http_code}' "${probe_url}" || echo 000)"
        case "${probe_code}" in
          401|403)
            echo "PASS ${name} district route probe -> ${probe_url} [${probe_code}] (route exists, auth enforced)"
            ;;
          404)
            REQUIRED_FAIL+=("${name}: district route probe returned 404 — the overview route is ABSENT from this deployment (the 2026-08 outage signature); release certification refused")
            echo "FAIL ${name} district route probe -> ${probe_url} [404]" >&2
            ;;
          503)
            if [ "${expect_enabled}" = "1" ]; then
              REQUIRED_FAIL+=("${name}: district route probe returned 503 (capability disabled?) while the console is enabled")
              echo "FAIL ${name} district route probe -> ${probe_url} [503]" >&2
            else
              echo "PASS ${name} district route probe -> ${probe_url} [503] (typed disable expected: SMOKE_EXPECT_DISTRICT_ENABLED=0)"
            fi
            ;;
          *)
            REQUIRED_FAIL+=("${name}: district route probe ${probe_url} returned ${probe_code} (want 401/403)")
            echo "FAIL ${name} district route probe -> ${probe_url} [${probe_code}]" >&2
            ;;
        esac
      fi

      rm -f "${ready_body}"
    fi
  fi
done

echo
echo "==================== smoke-all summary ===================="
echo "health passed: ${PASSED[*]:-<none>}"
[ "${#ADVISORY[@]}" -gt 0 ] && echo "advisory dependency checks logged: ${#ADVISORY[@]}"
if [ "${#HELD[@]}" -gt 0 ]; then
  echo "HELD components (deploy prerequisites not provisioned — not probed):" >&2
  for h in "${HELD[@]}"; do echo "  - ${h}" >&2; done
fi
if [ "${#WAIVED[@]}" -gt 0 ]; then
  echo "WAIVED checks (temporary — remove the waiver once resolved):" >&2
  for w in "${WAIVED[@]}"; do echo "  - ${w}" >&2; done
fi
if [ "${#REQUIRED_FAIL[@]}" -gt 0 ]; then
  echo "REQUIRED health failures:" >&2
  for f in "${REQUIRED_FAIL[@]}"; do echo "  - ${f}" >&2; done
  exit 1
fi
if [ "${#PASSED[@]}" -eq 0 ]; then
  die "no components were probed (check --components / --manifest filters)"
fi
if [ "${#WAIVED[@]}" -gt 0 ]; then
  echo "OK: all required health checks passed (${#WAIVED[@]} waived — see above)."
else
  echo "OK: all required health checks passed."
fi
