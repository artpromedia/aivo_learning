#!/usr/bin/env bash
# =============================================================================
# provision-web-db.sh — give the web-learner BFF its OWN Postgres database.
# =============================================================================
# WHY: the web app owns a separate schema + Drizzle migration journal
# (apps/web/src/server/db). Pointing its DATABASE_URL at the platform
# services' database (packages/db, aivo-common-env) makes two migration
# systems fight over one DB — the on-connect migrator hits existing tables
# ("relation \"learners\" already exists"), /api/health 503s, and every
# web-learner rollout times out.
#
# WHAT: creates database aivo_web_<env> on the same Postgres server the
# services use (same host/credentials, different database), writes the
# aivo-web-env secret that infra/k8s/web/base/web-learner.yaml consumes,
# and restarts the deployment.
#
# RUN on any host with kubectl access to the cluster:
#   bash provision-web-db.sh staging
#   bash provision-web-db.sh production
# Add --no-restart when the caller only needs the DB + secret provisioned
# before applying a new Deployment revision (for example in CI/CD).
set -euo pipefail

RESTART_DEPLOYMENT=1
BOOTSTRAP_JOB_TTL_SECONDS="${BOOTSTRAP_JOB_TTL_SECONDS:-300}"
BOOTSTRAP_WAIT_TIMEOUT_SECONDS="${BOOTSTRAP_WAIT_TIMEOUT_SECONDS:-180}"
ENV=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    staging|production)
      [ -z "${ENV}" ] || { echo "ERROR: environment specified more than once" >&2; exit 1; }
      ENV="$1"
      shift
      ;;
    --no-restart)
      RESTART_DEPLOYMENT=0
      shift
      ;;
    *)
      echo "ERROR: usage: provision-web-db.sh <staging|production> [--no-restart]" >&2
      exit 1
      ;;
  esac
done

[ -n "${ENV}" ] || { echo "ERROR: usage: provision-web-db.sh <staging|production> [--no-restart]" >&2; exit 1; }
case "${ENV}" in
  staging)    NS=aivo-staging; DBNAME=aivo_web_staging ;;
  production) NS=aivo-prod;    DBNAME=aivo_web ;;
  *) echo "ERROR: unknown environment '${ENV}' (want staging|production)" >&2; exit 1 ;;
esac
case "${DBNAME}" in
  aivo_web_staging|aivo_web) : ;;
  *) echo "ERROR: unexpected database name '${DBNAME}'" >&2; exit 1 ;;
esac

command -v kubectl >/dev/null || { echo "ERROR: kubectl not found" >&2; exit 1; }

# Same Postgres server + credentials as the services, different database.
ADMIN_URL="$(kubectl -n "${NS}" get secret aivo-common-env -o jsonpath='{.data.DATABASE_URL}' | base64 -d)"
[ -n "${ADMIN_URL}" ] || { echo "ERROR: aivo-common-env in ${NS} has no DATABASE_URL" >&2; exit 1; }

# Swap the database (path) component; keep host/user/password/query intact.
WEB_URL="$(printf '%s' "${ADMIN_URL}" | sed -E "s#(postgres(ql)?://[^/]+)/[^?]*#\1/${DBNAME}#")"
if [ "${WEB_URL}" = "${ADMIN_URL}" ]; then
  echo "ERROR: could not rewrite database name in DATABASE_URL (unexpected format)" >&2
  exit 1
fi

EXISTING_WEB_URL="$(kubectl -n "${NS}" get secret aivo-web-env -o jsonpath='{.data.DATABASE_URL}' 2>/dev/null | base64 -d || true)"
if [ -n "${EXISTING_WEB_URL}" ] && [ "${EXISTING_WEB_URL}" != "${WEB_URL}" ]; then
  echo "ERROR: aivo-web-env in ${NS} already exists with a different DATABASE_URL; refusing to overwrite it." >&2
  exit 1
fi

if command -v uuidgen >/dev/null 2>&1; then
  bootstrap_suffix="$(uuidgen | tr '[:upper:]' '[:lower:]')"
else
  bootstrap_suffix="$(date +%s%N)-$$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')"
fi
bootstrap_job="aivo-web-db-bootstrap-${bootstrap_suffix}"
bootstrap_secret="${bootstrap_job}-env"
bootstrap_env="$(mktemp)"
web_env="$(mktemp)"
delete_bootstrap_job=1
cleanup() {
  rm -f "${bootstrap_env}" "${web_env}"
  if [ "${delete_bootstrap_job}" -eq 1 ]; then
    kubectl -n "${NS}" delete job "${bootstrap_job}" --ignore-not-found >/dev/null 2>&1 || true
  fi
  kubectl -n "${NS}" delete secret "${bootstrap_secret}" --ignore-not-found >/dev/null 2>&1 || true
}
trap cleanup EXIT

printf 'ADMIN_URL=%s\n' "${ADMIN_URL}" > "${bootstrap_env}"

echo "==> Ensuring database ${DBNAME} exists..."
kubectl -n "${NS}" create secret generic "${bootstrap_secret}" \
  --from-env-file="${bootstrap_env}" \
  --dry-run=client -o yaml | kubectl apply -f - >/dev/null

cat <<EOF | kubectl -n "${NS}" apply -f - >/dev/null
apiVersion: batch/v1
kind: Job
metadata:
  name: ${bootstrap_job}
spec:
  backoffLimit: 0
  ttlSecondsAfterFinished: ${BOOTSTRAP_JOB_TTL_SECONDS}
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: ensure-db
          image: postgres:16-alpine
          imagePullPolicy: IfNotPresent
          env:
            - name: ADMIN_URL
              valueFrom:
                secretKeyRef:
                  name: ${bootstrap_secret}
                  key: ADMIN_URL
            - name: DBNAME
              value: ${DBNAME}
          command: ["/bin/sh", "-ceu"]
          args:
            - |
              # The query prints 1 or nothing; its answer is compared whole
              # rather than piped into grep -q.
              if [ "\$(psql "\${ADMIN_URL}" -v ON_ERROR_STOP=1 -tAc "SELECT 1 FROM pg_database WHERE datname = '\${DBNAME}'")" = "1" ]; then
                echo "database \${DBNAME} already exists"
              else
                # Default ownership follows the connected services role from
                # ADMIN_URL, matching the original manual provisioning flow.
                psql "\${ADMIN_URL}" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"\${DBNAME}\""
                echo "database \${DBNAME} created"
              fi
EOF

if ! kubectl -n "${NS}" wait --for=condition=complete "job/${bootstrap_job}" --timeout="${BOOTSTRAP_WAIT_TIMEOUT_SECONDS}s"; then
  failed_status="$(kubectl -n "${NS}" get "job/${bootstrap_job}" -o jsonpath='{.status.conditions[?(@.type=="Failed")].status}' 2>/dev/null || true)"
  delete_bootstrap_job=0
  if ! kubectl -n "${NS}" logs "job/${bootstrap_job}"; then
    echo "WARN: bootstrap job ${bootstrap_job} has no logs available yet in ${NS}" >&2
  fi
  if ! kubectl -n "${NS}" describe "job/${bootstrap_job}"; then
    echo "WARN: bootstrap job ${bootstrap_job} could not be described in ${NS}" >&2
  fi
  if [ "${failed_status}" = "True" ]; then
    echo "ERROR: bootstrap job ${bootstrap_job} failed while ensuring database ${DBNAME} inside ${NS}; the failed job will be kept for up to ${BOOTSTRAP_JOB_TTL_SECONDS}s for inspection. Run 'kubectl -n ${NS} logs job/${bootstrap_job}' and 'kubectl -n ${NS} describe job/${bootstrap_job}' to investigate." >&2
  else
    echo "ERROR: timed out after ${BOOTSTRAP_WAIT_TIMEOUT_SECONDS}s waiting for bootstrap job ${bootstrap_job} while ensuring database ${DBNAME} inside ${NS}; the incomplete job will be kept for up to ${BOOTSTRAP_JOB_TTL_SECONDS}s for inspection. Run 'kubectl -n ${NS} logs job/${bootstrap_job}' and 'kubectl -n ${NS} describe job/${bootstrap_job}' to investigate." >&2
  fi
  exit 1
fi
kubectl -n "${NS}" logs "job/${bootstrap_job}" || true

echo "==> Writing secret aivo-web-env (DATABASE_URL) in ${NS}..."
printf 'DATABASE_URL=%s\n' "${WEB_URL}" > "${web_env}"
kubectl -n "${NS}" create secret generic aivo-web-env \
  --from-env-file="${web_env}" \
  --dry-run=client -o yaml | kubectl apply -f -

if [ "${RESTART_DEPLOYMENT}" -eq 1 ]; then
  echo "==> Restarting web-learner and waiting for rollout..."
  kubectl -n "${NS}" rollout restart deployment/web-learner
  kubectl -n "${NS}" rollout status deployment/web-learner --timeout=300s
fi

echo "OK — web-learner in ${NS} now runs on its own database (${DBNAME})."
echo "No values were printed; the URL lives only in the aivo-web-env secret."
