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
# RUN on a host with kubectl + psql access to the cluster (e.g. aivo-app1):
#   bash provision-web-db.sh staging
#   bash provision-web-db.sh production
set -euo pipefail

ENV="${1:?usage: provision-web-db.sh <staging|production>}"
case "${ENV}" in
  staging)    NS=aivo-staging; DBNAME=aivo_web_staging ;;
  production) NS=aivo-prod;    DBNAME=aivo_web ;;
  *) echo "ERROR: unknown environment '${ENV}' (want staging|production)" >&2; exit 1 ;;
esac

command -v kubectl >/dev/null || { echo "ERROR: kubectl not found" >&2; exit 1; }
command -v psql    >/dev/null || { echo "ERROR: psql not found (apt install postgresql-client)" >&2; exit 1; }

# Same Postgres server + credentials as the services, different database.
ADMIN_URL="$(kubectl -n "${NS}" get secret aivo-common-env -o jsonpath='{.data.DATABASE_URL}' | base64 -d)"
[ -n "${ADMIN_URL}" ] || { echo "ERROR: aivo-common-env in ${NS} has no DATABASE_URL" >&2; exit 1; }

# Swap the database (path) component; keep host/user/password/query intact.
WEB_URL="$(printf '%s' "${ADMIN_URL}" | sed -E "s#(postgres(ql)?://[^/]+)/[^?]*#\1/${DBNAME}#")"
if [ "${WEB_URL}" = "${ADMIN_URL}" ]; then
  echo "ERROR: could not rewrite database name in DATABASE_URL (unexpected format)" >&2
  exit 1
fi

echo "==> Ensuring database ${DBNAME} exists..."
if psql "${ADMIN_URL}" -v ON_ERROR_STOP=1 -tAc \
     "SELECT 1 FROM pg_database WHERE datname='${DBNAME}'" | grep -q 1; then
  echo "    already exists — leaving as-is."
else
  # CREATE DATABASE needs CREATEDB on the role; if this fails, run it once as
  # the postgres superuser:  CREATE DATABASE <name> OWNER <services-role>;
  psql "${ADMIN_URL}" -v ON_ERROR_STOP=1 -c "CREATE DATABASE ${DBNAME}" \
    || { echo "ERROR: CREATE DATABASE failed — create it as superuser, then re-run." >&2; exit 1; }
  echo "    created."
fi

echo "==> Writing secret aivo-web-env (DATABASE_URL) in ${NS}..."
kubectl -n "${NS}" create secret generic aivo-web-env \
  --from-literal=DATABASE_URL="${WEB_URL}" \
  --dry-run=client -o yaml | kubectl apply -f -

echo "==> Restarting web-learner and waiting for rollout..."
kubectl -n "${NS}" rollout restart deployment/web-learner
kubectl -n "${NS}" rollout status deployment/web-learner --timeout=300s

echo "OK — web-learner in ${NS} now runs on its own database (${DBNAME})."
echo "No values were printed; the URL lives only in the aivo-web-env secret."
