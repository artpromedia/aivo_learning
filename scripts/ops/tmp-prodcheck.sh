set -e
echo "── deployed images (aivo-prod) ──"
kubectl -n aivo-prod get deploy -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.spec.template.spec.containers[0].image}{"\n"}{end}' </dev/null | sed 's/.*sha-/sha-/' | paste - - 2>/dev/null || kubectl -n aivo-prod get deploy -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.spec.template.spec.containers[0].image}{"\n"}{end}' </dev/null
echo "── rollout status ──"
for d in identity-svc family-svc tutor-svc web-learner; do kubectl -n aivo-prod rollout status deploy/$d --timeout=10s </dev/null 2>&1 | tail -1; done
echo "── CLERK_MIGRATION_ENABLED in live identity pods ──"
for p in $(kubectl -n aivo-prod get pods -l app.kubernetes.io/name=identity-svc -o jsonpath='{.items[*].metadata.name}' </dev/null); do
  v=$(kubectl -n aivo-prod exec "$p" -- printenv CLERK_MIGRATION_ENABLED </dev/null 2>/dev/null || echo unset)
  echo "$p: $v"
done
echo "── public health ──"
curl -sS https://app.aivolearning.com/api/health | head -c 400; echo
curl -sS -o /dev/null -w "app /api/ready -> %{http_code}\n" https://app.aivolearning.com/api/ready
curl -sS -o /dev/null -w "help-center -> %{http_code}\n" https://help.aivolearning.com/api/health 2>/dev/null || true
echo "── exchange probe (unauthenticated shape check: expect 4xx JSON, not 5xx) ──"
curl -sS -o /tmp/exch.json -w "POST clerk exchange -> %{http_code}\n" -X POST https://app.aivolearning.com/api/auth/clerk/exchange -H "content-type: application/json" -d '{}'
head -c 300 /tmp/exch.json; echo
