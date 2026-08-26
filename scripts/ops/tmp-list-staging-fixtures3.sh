#!/usr/bin/env bash
set -uo pipefail
NS=aivo-staging
POD="$(kubectl -n "$NS" get pods -l app.kubernetes.io/name=identity-svc -o jsonpath='{.items[0].metadata.name}')"
DBURL="$(kubectl -n "$NS" exec "$POD" -- node -e 'console.log(process.env.DATABASE_URL || "")')"
kubectl -n "$NS" run tmp-psql-fixtures --rm -i --restart=Never --image=postgres:16-alpine --env="DBURL=$DBURL" --command -- \
  psql "$DBURL" \
  -c "select role, email, (clerk_user_id is not null) as clerk_linked, created_at::date as created from users where email ~* 'e2e|maestro|clerk_test|fixture' order by role, email limit 40;" \
  -c "select display_name, id from learners where display_name in ('Mia','Leo','Xenia') limit 10;"
