#!/usr/bin/env bash
set -uo pipefail
NS=aivo-staging
POD="$(kubectl -n "$NS" get pods -l app.kubernetes.io/name=identity-svc -o jsonpath='{.items[0].metadata.name}')"
DBURL="$(kubectl -n "$NS" exec "$POD" -- node -e 'console.log(process.env.DATABASE_URL || "")')"
PGPOD="$(kubectl -n "$NS" get pods -o name | grep -Ei 'postgres|pgsql|db-' | head -n1)"
echo "identity pod: $POD | pg pod: ${PGPOD:-none}"
SQL_USERS="select role, email, (clerk_user_id is not null) as clerk, created_at::date from users where email ~* 'e2e|maestro|clerk_test|fixture' order by role, email limit 40;"
SQL_LEARNERS="select display_name, id from learners where display_name in ('Mia','Leo','Xenia') limit 10;"
if [ -n "${PGPOD}" ]; then
  kubectl -n "$NS" exec -i "${PGPOD#pod/}" -- psql "$DBURL" -c "$SQL_USERS" -c "$SQL_LEARNERS"
else
  # No postgres pod in-namespace: run psql from a temp pod on the cluster
  kubectl -n "$NS" run tmp-psql --rm -i --restart=Never --image=postgres:16-alpine --env="DBURL=$DBURL" -- \
    sh -c 'psql "$DBURL" -c "select role, email, (clerk_user_id is not null) as clerk, created_at::date from users where email ~* '"'"'e2e|maestro|clerk_test|fixture'"'"' order by role, email limit 40;" -c "select display_name, id from learners where display_name in ('"'"'Mia'"'"','"'"'Leo'"'"','"'"'Xenia'"'"') limit 10;"'
fi
