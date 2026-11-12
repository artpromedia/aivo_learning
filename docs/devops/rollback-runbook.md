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
evidence is red. It can, however, **never promote a build production has not
released** — that is enforced, not just stated, and graph-tested
(`scripts/ci/__tests__/production-mutation-graph.test.mjs`,
`scripts/rollback/__tests__/rollback-from-manifest.test.mjs`,
`scripts/ci/production-mutation-inventory.json`):

- `workflow_dispatch` only; the rollback job binds the target GitHub Environment
  (production reviewer approval) and shares the `deploy-<environment>`
  concurrency lock.
- **Previous-ReplicaSet revert** (no `to_run_id`/`to_commit`): `kubectl rollout
  undo` — a state production already ran.
- **Re-pin** (`to_run_id` or `to_commit`):
  1. `resolve-target` (read-only) accepts only a **successful Build & Publish
     Artifacts run on `main`** of this repository, pinned by workflow path
     `.github/workflows/build-artifacts.yml` **and** numeric id `302784704` —
     never a `deploy-staging` / `deploy-production` run that also carries a
     `release-manifest` artifact. The manifest's `commit` and `runId` must bind
     to that run (and to `to_commit` when given).
  2. In **production**, `verify-rollback-target` runs the canonical verifier in
     phase **`rollback-target`**: the target commit's newest `deploy-production`
     installation must have ended in a **verified-rollout post-rollout verdict**
     (`ROLLOUT_VERIFIED` / `ROLLOUT_VERIFIED_PARTIAL`, online evaluator, produced by
     that run, HMAC-verified when the key is configured) for **byte-identical
     manifest bytes**. A newer, never-released, CI-red or staging-only build is
     refused (`production-release:evidence-missing`,
     `…:manifest-digest-mismatch`, …). It does **not** re-check current CI — a
     rollback must work while evidence is red. If `to_commit` resolves to a
     newer Build & Publish run of the same commit than the one production
     released, the bytes differ and it HOLDs: pass `to_run_id=<buildRunId>`
     from the release verdict (`candidate.manifest.buildRunId` of the
     `candidate-evidence-post-rollout` artifact) instead.
  3. The rollback job re-verifies that same-run verdict (`verify --same-run
     --expect-manifest …`) before `rollback-from-manifest.sh --env <env> --only
     node-service,python-service --to-manifest target/release-manifest.json`
     re-pins the backend and smokes exactly the re-pinned components.
- It never enables model traffic. A rollback is **not** a release: it records no
  ROLLOUT_VERIFIED / ROLLOUT_VERIFIED_PARTIAL (and no production GO — only the
  P11 certificate issues one). Its run title (`Rollback <environment>
  — …`) lets the post-rollout quiescence check of any in-flight promotion see
  that production changed (that promotion then HOLDs and must be re-run).

Limits (honest): a production re-pin needs a release that went through the P01
post-rollout verdict (artifact retention 90 days; the 30 newest
`deploy-production` dispatches are searched). Releases older than that, or made
before P01, can only be reached by the previous-ReplicaSet revert, or by a fresh
certified promotion (mechanism B).

Mechanism B below re-runs `deploy-production.yml` and therefore passes the full
candidate-evidence verdict for `<good-sha>` — its CI/Security/E2E/staging
evidence must still be fresh (policy maximum 168 h; re-run the lanes for
`<good-sha>` if it aged out).

## When to use which

| Situation | Mechanism |
|---|---|
| Just deployed, previous ReplicaSet still healthy | A — revision rollback (fastest) |
| Need a specific known-good build, or several releases back | B — certified re-promotion of `<good-sha>`, or (emergency) `rollback.yml -f to_commit=<good-sha>` re-pin of a release production installed with a verified-rollout verdict (`rollback-target`) |
| A service deployed by helm | A — `helm rollback`, or B via helm with prior digest |
| Web app deployed by kustomize | A — `kubectl rollout undo`, or B re-pin prior digest |

## Preconditions

- Know the failing `environment` and the `target` surface(s).
- For production: the `production` Environment reviewer must approve (rollback.yml
  binds to the Environment). The job shares the `deploy-<environment>` concurrency
  lock, so a rollback can never race an in-flight deploy.
- For digest re-pin: know the last-good `<good-sha>` whose `staging-certified-<good-sha>`
  markers still exist (mechanism B), or — emergency `rollback.yml` re-pin in
  production — a `<good-sha>` production released with a verified-rollout post-rollout verdict.
  Preview the gate read-only: `GITHUB_TOKEN=… node scripts/ci/verify-candidate-evidence.mjs
  evaluate --phase rollback-target --sha <good-sha> --manifest release-manifest.json --out /tmp/rt.json`
  (a local preview is never a decision; the workflow evaluates it again).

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

### Migrations flagged unsafe for app rollback (author-time register)

Each row is the flag its author raised; the migration's SQL header carries the
detail. An image rollback of the named service to a build older than the
migration is **not** a recovery: roll forward, or first roll the database back
through that migration's down file (manual, approved —
[`db-rollback-runbook.md`](./db-rollback-runbook.md)). Migrations complete
before pods roll, so the older image also serves the new schema for the length
of every rollout that crosses the row.

| Migration | Older image | What it does against the new schema | Recovery |
| --- | --- | --- | --- |
| `packages/db/drizzle/0297_p01_discovery_bundle_sessions.sql` — one in-progress Discovery bundle per learner (partial unique index) | `assessment-svc` built before 0297 | 500 instead of a run on `POST /api/baseline/:learnerId/start` for a learner whose in-progress run has nothing left to serve, and for the loser of two concurrent starts; 500 on `/respond` for an abandoned run while the learner has a newer in-progress run; 500 on the flag-gated client-authoritative start when a run is in progress. That image's error handler echoes a 5xx's message, so the concurrent-start and `/respond` cases put the driver's query parameters — the learner's serialized run state — in the response body | roll forward; a pre-0297 image runs again only after the 0297 down migration |
| `packages/db/drizzle/0394_baseline_finalization_state.sql` — durable `awaiting_finalization` run state; the one-unfinished-run index now also covers runs awaiting finalization | `assessment-svc` built before 0394 | answers the typed, retryable `409 baseline_session_in_progress` on `POST /api/baseline/:learnerId/start` for a learner whose run is awaiting finalization: the index refuses a second run and that image cannot offer the finalize, so the learner cannot move until pods roll forward. It still writes `status='completed'` on a run's last answer; current code treats such a row as awaiting finalization and the reconciliation worker normalizes it, so nothing is lost once pods have rolled. It does not take the consent gate lock, so a withdrawal recorded during its write is not serialized with it | roll forward; a pre-0394 image runs for longer than a rollout only after the 0394 down migration (which maps `awaiting_finalization` back to `completed` and drops the reconciliation ledger) |
| `apps/web/src/server/db/migrations/0073_consent_decision_authority.sql` — one active consent decision per (tenant, learner, authority), enforced by a partial unique index | `web` built before 0073 | its `recordConsent` inserts a new active row on every grant, so the second grant for a learner (onboarding then brain review, a re-grant on the privacy page, the AI opt-in) fails on the index with a 500 and the consent is not recorded. Its withdrawal ends one row and reports success while a district decision recorded by current code stays active | roll forward; a pre-0073 image runs again only after the 0073 down migration (superseded decisions become revoked, never active) |
| `apps/web/src/server/db/migrations/0074_assessment_actor_scope_outbox_snapshot.sql` — adult-instrument drafts keyed by (tenant, learner, respondent, role); outbox delivers the submitted snapshot | `web` built before 0074 | reads and submits a draft by (learner, respondent) only. Once one person holds drafts for a learner in two roles, that image shows whichever row the database returns first and its submit marks both rows submitted. Its outbox worker ignores the stored snapshot and delivers the live answers, so an edit made after submit can be delivered under the earlier version's id | roll forward; a pre-0074 image runs again only after the 0074 down migration, which refuses while any person holds two roles' drafts for one learner, and only with the outbox drained (`status = 'pending'` count is 0) |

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
