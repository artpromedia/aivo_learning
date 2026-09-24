# P11 operations drills and the post-rollout serving gate — producers and run packages (g2)

Release review 2026-09-23, prompts P01 / P03 / P11 (final-gap group g2). The production
certificate (`docs/release/production-certificate-requirements.json`) counts an operations drill
or a serving-gate document **only** as the output of its declared producer workflow run: read back
through the Actions API, on the candidate commit, dispatched with the drill's inputs (run title),
with the drill's jobs green, and — for these producers — as the exact bytes of the run's own
artifact. This note is the operator reference for those producers.

| State | Value |
| --- | --- |
| code-complete | yes — workflows, helpers (`scripts/ci/ops-drill.mjs`, `scripts/ci/model-serving-identity.mjs`) and tests in this repository |
| integrated | integration branch only (`wf/g2`) — not merged to `main` |
| deployed | no — none of these workflows has run; GitHub assigns their workflow ids on the first push to `main` |
| measured | no — no drill, page, load profile, game day or serving gate has been executed |
| stage-authorized | no — nothing here authorizes a stage, traffic or a funded operation |

Until a real run exists the certificate reads each of these conditions as **BLOCKED_REAL_ENV**
(`evidence-missing`: the producer exists, its run does not); a record that names any other run, a
rehearsal, another commit or another environment is **HOLD**. Nothing in this change marks a drill
executed.

## 1. What each producer publishes

| Condition | Producer (dispatch-only) | Artifact (file `…json`) | Measurements (read from the run) |
| --- | --- | --- | --- |
| `model.serving-gate` | `model-production-readiness.yml` with `run_serving_gate=true` → job `serving-gate / gate` (`reusable-model-serving-gate.yml`) | `serving-gate-<environment>` (`serving-gate-evidence.json`) | the gate document itself (pools, runtime identities, canary receipts) |
| `ops.model-rollback` | `ops-drill-model-rollback.yml` | `ops-drill-model-rollback` (`ops-drill-record.json`) | `rollbackSeconds` = the `rollback` job; `servingGateAfterRollback` = the `serving-gate-after-rollback / gate` job |
| `ops.alert-routing` | `ops-drill-alert-routing.yml` | `ops-drill-alert-routing` | `alertToPageSeconds`, `acknowledgedBy` from the run's own record (paging-provider records) |
| `ops.capacity-cost-limits` | `ops-drill-capacity-cost.yml` (+ the P09 funded drill, prepared only) | `ops-drill-capacity-cost` | `peakLoad`, `costCeilingRespected` from the run's own record |
| `ops.incident-runbooks` | `ops-drill-incident-exercise.yml` (one run per listed runbook) | `ops-drill-incident-exercise` | `runbooksExercised`, `timeToMitigateSeconds` and `approvals` (who approved each gate) from each run's own record; satisfied only when the passed records cover **every** listed runbook |

Every drill run has a `preflight` job (the run **is** the drill for the candidate: `candidate_sha`
equals the run's own commit, the workflow file is the drill's, the environment is allowed; the
candidate's release manifest is resolved by deploy-production's own rule and its sha256 recorded)
and a `record` job that builds the `aivo.ops-drill-record/v1` document from the Actions environment
and the drill jobs' outputs (`scripts/ci/ops-drill.mjs record`). The record is published for every
drill that passed preflight; its `outcome` is `passed` only when every drill job succeeded with
complete facts, otherwise `failed` (and the run fails). Measurements the certificate reads from the
record (`artifact:<field>`) count only when the record's bytes are that run's artifact.

**Dispatch every drill from the candidate's ref** (`--ref <branch at the candidate commit>`,
usually `main` at the candidate): the certificate binds the run's head SHA, and the workload-identity
grants below name `@refs/heads/main`.

## 2. Model rollback drill (`ops-drill-model-rollback.yml`)

Layer 3 of `docs/aivo-model-program/ROLLBACK_RUNBOOK.md` through the deployed route, then the
post-rollout serving gate. Preconditions read first (`read`): the named deployment is the pool's
ACTIVE canary/production binding with an available rollback target. Then ONE
`POST /api/model-serving/internal/deployments/<id>/rollback` with a single-use
`model-serving:rollback` assertion; the gateway re-verifies the target's scorecard in the same
transaction. The receipt must name exactly that binding and its target; an unreadable or refused
answer is never reported as rolled back. The serving gate must then GO with the pool served by the
rollback target (`serving-gate-not-on-rollback-target` otherwise). Rolling FORWARD is the reviewed
promotion path, not part of the drill. The drill shares the model readiness audit's concurrency
group (`model-production-readiness-<env>`), so no audit observes a binding mid-rollback.

**Staging only.** A binding rollback changes what an environment serves. In production that is a
mutation the P01 post-rollout verdict must see, and the P01 `postRolloutQuiescence` watch list
(`scripts/ci/candidate-evidence-policy.json`) does not watch this file yet. (A watch entry no longer
needs a numeric workflow id, which this file has none of until it is on `main`: an entry without
`workflowId` is watched by its file name — see below.) Until it is watched there, the drill cannot
target production in any layer: the dispatch choice offers only `staging`, `ops-drill.mjs preflight` refuses anything
else, the workflow holds only `STAGING_KUBE_CONFIG`, and the certificate producer's run title
(`^Ops drill model-rollback staging — …`) matches staging runs only.
`production-mutation-graph.test.mjs` fails if any of these offers production while the workflow is
unwatched. The certificate's `ops.model-rollback` is satisfied by a staging run.

Prerequisites (staging Environment): the `model-serving-workload-trust` grants
`["read", "rollback"]` to
`repo:artpromedia/AIVO-LEARNING-ENTERPRISE-READY:environment:staging:job_workflow_ref:artpromedia/AIVO-LEARNING-ENTERPRISE-READY/.github/workflows/ops-drill-model-rollback.yml@refs/heads/main`
(plus the serving gate's grant, §6); `STAGING_KUBE_CONFIG` with `get` on services and `port-forward`
on `service/model-serving-svc`; the repository OIDC subject includes `job_workflow_ref`
(`docs/ops/model-readiness-audit.md` §5).

```bash
gh workflow run ops-drill-model-rollback.yml --ref main \
  -f environment=staging -f candidate_sha=<sha> -f pool=aivo-tutor \
  -f deployment_id=<active canary deployment id> -f owner=model-platform-oncall
```

Expected evidence: run title `Ops drill model-rollback staging — <sha>: aivo-tutor`; jobs
`preflight`, `rollback`, `serving-gate-after-rollback / gate`, `record` green; artifacts
`ops-drill-model-rollback` (record: `measurements.deactivated/activated/fromDigest/toDigest`,
`servingGateAfterRollback: GO`) and `serving-gate-staging`. Today no traffic binding exists
anywhere (`MODEL_PROGRAM_TRUTH.json`: zero active canary/production bindings), so the precondition
step answers `rollback-precondition:binding-not-active` — BLOCKED_REAL_ENV until a qualified
traffic activation exists.

## 3. Alert routing drill (`ops-drill-alert-routing.yml`)

ONE page through the production paging route: `alerts-proxy-svc` `POST /api/alerts/page`
(severity `critical`, title `[DRILL] synthetic page — alert-routing drill run <run>.<attempt>`, no
customer/learner/tenant data), which must report delivery to `pagerduty`. It deliberately does NOT
use the Alertmanager webhook route (`/api/alerts/webhook`), which would also open a PUBLIC
status-page incident. The same Environment-gated job then reads the paging provider's own records
with a READ-ONLY key: the incident for the page's dedup key (`ops-drill:<title>`), its creation time
(`alertToPageSeconds`) and the first acknowledgement, which must be a PERSON (`user_reference`)
on the incident's escalation policy — an integration/API acknowledgement is
`acknowledged-by-non-human`. The on-call owner resolves the drill incident afterwards.

Prerequisites (Environment secrets, each read only by the step that uses it, never printed):
`ALERTS_PROXY_SERVICE_TOKEN` (the paging route's service credential — see the follow-up in §7) and
`PAGERDUTY_API_TOKEN` (a PagerDuty REST API key with **read-only** access); `<ENV>_KUBE_CONFIG`
with `get` on services and `port-forward` on `service/alerts-proxy-svc`.

```bash
gh workflow run ops-drill-alert-routing.yml --ref main \
  -f environment=production -f candidate_sha=<sha> -f ack_timeout_minutes=15 -f owner=platform-oncall
```

Expected evidence: `Ops drill alert-routing production — <sha>`; `page` job output
`alert_to_page_seconds`, `acknowledged_by=user:<PagerDuty user id>`,
`escalation_policy=<policy id>`; artifact `ops-drill-alert-routing`.

## 4. Capacity and cost drill (`ops-drill-capacity-cost.yml`)

The committed load profile (`baseline` 10 VUs / `pilot-peak` 50 / `classroom-burst` 100 —
`scripts/ci/ops-drill.mjs` `LOAD_PROFILES`) driven through `e2e/load/k6-smoke.js` against the
deployed web entry point (`vars.STAGING_BASE_URL` or `https://staging.aivolearning.com`; production
`https://app.aivolearning.com`). The script's own thresholds are unchanged and fail the run when
breached. HPA and pod state are read (`kubectl get` only) before and after: `costCeilingRespected`
is true only if no HPA exceeded `maxReplicas`, none reported `ScalingLimited/TooManyReplicas`, and
no container restarted or was OOM-killed in the window. k6 v0.54.0 is downloaded from its GitHub
release and checked against the release's checksum file.

The condition ALSO needs the executed P09 capped funded-operations drill
(`infra/runpod/drills/p09-funded-operations-drill.json`, executed only under explicit budget
authority — `docs/aivo-model-program/RUNPOD_FUNDED_OPERATIONS.md`); this workflow never spends.

Prerequisites: `<ENV>_KUBE_CONFIG` with `get` on `hpa` and `pods` in the environment namespace.

```bash
gh workflow run ops-drill-capacity-cost.yml --ref main \
  -f environment=staging -f candidate_sha=<sha> -f profile=pilot-peak -f owner=platform-capacity
```

## 5. Incident game day (`ops-drill-incident-exercise.yml`)

A record of a human exercise of ONE listed runbook. The Environment's required reviewers — for a
game day, the runbook owners — approve `start` when the exercise begins and `mitigated` when they
declare the scenario mitigated. Each gated job's first step (which GitHub runs only after that
gate's approval) records its time and reads the run's Environment review history
(`GET /repos/{repo}/actions/runs/{id}/approvals`, a read-only `actions: read` token; state,
Environment names and reviewer login/id/type only — never the review comment). GitHub keeps no
time on an approval, so each gate's time is that first step, and `timeToMitigateSeconds` is the
difference between the two gates.

The record is `passed` only if:

- at `start` the history holds exactly ONE approval of the drill's Environment and at `mitigated`
  exactly TWO (the start gate's plus the mitigated gate's) — so each gate was approved once;
- each approver is a PERSON (GitHub user type `User`; a bot or app approval is
  `approval-by-non-human`), and neither the one who dispatched the run nor the one who re-ran it
  (`approval-self-review`) — a game day is dispatched by one person and approved by the owners;
- no review was rejected, and the history was readable.

**An Environment without required reviewers leaves no approval, so the exercise FAILS**
(`approval-missing:start`) — however quickly its gates open. `deploy-staging.yml` auto-deploys
through the `staging` Environment, so staging is not expected to have required reviewers: run the
game day in an Environment whose required reviewers are the runbook owners (production requires
its reviewers; `docs/devops/production-deployment-runbook.md`). The drill touches no system in any
Environment: no credential, cluster access or write permission is involved. A rejection, a
timeout or a re-run (whose extra approvals are ambiguous) fails the drill (recorded `failed`) —
dispatch a new run instead.

```bash
gh workflow run ops-drill-incident-exercise.yml --ref main \
  -f environment=production -f candidate_sha=<sha> \
  -f runbook=docs/runbooks/district-dashboard-outage.md -f scenario=dashboard-db-failover -f owner=platform-oncall
```

Run it once **per listed runbook** (the six in `ops.incident-runbooks`), each dispatched by someone
other than its approvers. The certificate reads each record's `approvals` itself (each required gate
approved by exactly one person who is not the dispatcher) and is satisfied only when passed, fresh
(≤ 90 days) records of the candidate together cover **every** listed runbook; until then it reads
`drill-runbooks-not-exercised` (BLOCKED_REAL_ENV) and names the runbooks still missing.

## 6. The post-rollout serving gate (`model-production-readiness.yml` → `reusable-model-serving-gate.yml`)

See `docs/ops/model-readiness-audit.md` §9: dispatched with `run_serving_gate=true`, the gate runs
after the SAME run's audit concluded GO, for exactly the committed pools
(`scripts/ci/production-release-scope.json` `model.requiredPools`), with a `model-serving:read` and
a separate `model-serving:invoke` assertion bound to the reusable file. Trust grant per
Environment: `["read", "invoke"]` to
`repo:artpromedia/AIVO-LEARNING-ENTERPRISE-READY:environment:<env>:job_workflow_ref:artpromedia/AIVO-LEARNING-ENTERPRISE-READY/.github/workflows/reusable-model-serving-gate.yml@refs/heads/main`.

## 7. Binding a run to the certificate, and what is still open

After a run, commit a pointer (never the evidence itself) under
`docs/release/certificate-evidence/<sha>/`:

```json
{ "drillKind": "model-rollback", "workflowRun": { "id": "<run id>" } }
```

(`ops-drill-<kind>.json`; one pointer per game-day run, e.g.
`ops-drill-incident-exercise-district-dashboard-outage.json`; `serving-gate.json` =
`{ "workflowRun": { "id": "<run id>" } }`). The
certificate CLI reads the run and its artifact through the Actions API and replaces the pointer with
the artifact's bytes (`docs/release/production-certificate-runbook.md` §5).

Open, outside this change (reported as follow-ups):

- **Workflow ids.** The new drill workflows have no numeric workflow id until they exist on `main`.
  A model rollback in production would change what production serves after a post-rollout verdict,
  so the model-rollback drill is **staging-only** (§2) until the P01 `postRolloutQuiescence` watch
  list names it. The watch can now name a workflow by file (an entry with no
  `workflowId` lists `workflows/<file>/runs` and counts every run of that path), so no id is needed
  first. Enabling production is still one reviewed change, not made here: the watch entry
  (`{ "workflowPath": ".github/workflows/ops-drill-model-rollback.yml", "mutationJobs": ["rollback"],
  "nonProductionTitle": "^Ops drill model-rollback staging " }`), the dispatch choice, `DRILLS` in
  `ops-drill.mjs`, the production credential and Environment approval, and the certificate producer's
  run title — the graph test checks they move together.
- **Paging credential.** `alerts-proxy-svc` accepts only the shared `INTERNAL_SERVICE_TOKEN` on
  `/api/alerts/page`; a drill-scoped workload identity for the paging route would remove the shared
  credential from the drill's Environment.
- **Execution.** Every run package above needs the real clusters, the paging provider, the
  Environment reviewers and (for P09) budget authority: BLOCKED_REAL_ENV here.
