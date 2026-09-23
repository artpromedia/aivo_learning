# Rollback & Recovery Runbook

> Operator procedure to revert a bad release in `aivo-staging` or `aivo-prod`.
> Two mechanisms: **(A) K8s revision rollback** (fast, previous ReplicaSet/Helm
> revision) and **(B) digest re-pin** (deterministic, re-deploy a known-good
> staging-certified manifest). Workflow: `rollback.yml`. **Fail-closed: if any
> requested target fails to roll back or verify, the whole job fails — it never
> warns-and-finishes-green (no partial green).**

## Emergency rollback path vs. forward promotion (P01)

`rollback.yml` is the **documented emergency rollback path**. It is deliberately
**not** behind the forward-promotion candidate-evidence verdict
(`verify-candidate-evidence` / `verify-post-rollout-evidence` in
`deploy-production.yml`): recovering from a bad release must stay possible while
evidence is red. Its barriers are different and are graph-tested
(`scripts/ci/__tests__/production-mutation-graph.test.mjs`,
`scripts/ci/production-mutation-inventory.json`): `workflow_dispatch` only, the
target GitHub Environment (production reviewer approval), the shared
`deploy-<environment>` concurrency lock, and it only rolls back to the previous
ReplicaSet/revision or re-pins a release manifest produced by a
**Build & Publish Artifacts** run. It never promotes a new candidate and never
enables model traffic. A rollback is **not** a release: it records no
FULL_PRODUCTION_GO / PARTIAL_SCOPED_GO.

Mechanism B below re-runs `deploy-production.yml` and therefore passes the full
candidate-evidence verdict for `<good-sha>` — its CI/Security/E2E/staging
evidence must still be fresh (policy maximum 168 h). For an older build whose
evidence has aged out, use `rollback.yml -f to_commit=<good-sha>` (emergency
path) and then run a fresh certified promotion.

## When to use which

| Situation | Mechanism |
|---|---|
| Just deployed, previous ReplicaSet still healthy | A — revision rollback (fastest) |
| Need a specific known-good build, or several releases back | B — digest re-pin to a prior `staging-certified-<sha>` |
| A service deployed by helm | A — `helm rollback`, or B via helm with prior digest |
| Web app deployed by kustomize | A — `kubectl rollout undo`, or B re-pin prior digest |

## Preconditions

- Know the failing `environment` and the `target` surface(s).
- For production: the `production` Environment reviewer must approve (rollback.yml
  binds to the Environment). The job shares the `deploy-<environment>` concurrency
  lock, so a rollback can never race an in-flight deploy.
- For digest re-pin: know the last-good `<good-sha>` whose `staging-certified-<good-sha>`
  markers still exist.

## A. K8s revision rollback (`rollback.yml`)

```bash
gh workflow run rollback.yml -f environment=production -f target=both
# target: web-learner | web-help-center | both
gh run watch $(gh run list --workflow rollback.yml --limit 1 --json databaseId -q '.[0].databaseId')
```
The job records `rollout history`, runs `kubectl rollout undo deployment/<d>`, then
`kubectl rollout status --timeout=300s` per target. Manual equivalents:

```bash
export KUBECONFIG=~/.kube/aivo-prod
kubectl -n aivo-prod rollout history deployment/web-learner
kubectl -n aivo-prod rollout undo deployment/web-learner
kubectl -n aivo-prod rollout status deployment/web-learner --timeout=300s
# helm-managed service:
helm -n aivo-prod history identity-svc
helm -n aivo-prod rollback identity-svc <prev-revision> --wait --timeout 5m
```

## B. Digest re-pin (re-deploy a known-good certified build)

Re-run the production deploy with an earlier staging-certified commit — this pins
the exact prior digests, not a floating tag:

```bash
gh workflow run deploy-production.yml -f git_sha=<good-sha>
```
`verify-promotion` re-confirms `<good-sha>` is still staging-certified before it
deploys. For a single service via helm, set `--set image.digest=<prior-good-digest>`
from the prior `release-manifest.json`. **Never** roll back to a mutable tag.

## Multi-target / multi-service rollback

- Iterate over targets but **abort the whole operation on the first failure**. The
  aggregate result must be all-green. A half-rolled-back release is an incident,
  not a success.
- If a partial rollback occurs (some services reverted, one stuck), **page on-call,
  freeze deploys (the concurrency lock holds), and resolve forward or fully revert
  the affected services** before declaring recovery.

## Database rollback compatibility

- Migrations are **forward-only**; recovery prefers **roll-forward** (a new
  corrective migration), not destructive auto-revert.
- Application rollback (A or B) is only safe if the schema is **backward-compatible**
  with the older image. The expand-and-contract discipline keeps the previous image
  runnable against the new schema, so a code rollback does not require a schema
  rollback.
- A migration that makes app rollback unsafe must be flagged at author time
  (expand step only; contract deferred). If the DB itself must be reverted, that is
  a **manual, approved** operation using `infra/backup` restore into a verified
  state — never an automatic destructive revert during rollback.

## Fail-visibly-on-partial rule

If ANY requested component fails to roll back, or its `rollout status` /
`helm rollback --wait` fails, the rollback **fails loudly** (non-zero, alert
fired). It must never print a warning and exit green. Treat a failed/partial
rollback as an active incident.

## Verification

```bash
kubectl -n <ns> get deploy
kubectl -n <ns> rollout status deploy/<target> --timeout=300s
kubectl -n <ns> get pods -l app.kubernetes.io/part-of=aivo --field-selector=status.phase!=Running   # empty
# health + host-routing smoke as in the deploy runbooks
```

## Evidence to record

previous image digest · previous Helm revision · revision/sha rolled back to ·
migration compatibility note · initiator · approver (prod) · final all-green
result · incident link if partial.

## Recovery testing

Exercise `infra/backup/verify-restore.sh` (and
`infra/backup/restore-verify-cronjob.yaml`) regularly in a **non-production**
namespace before relying on it for a real DB restore.
