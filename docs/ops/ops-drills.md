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
rollback target (`serving-gate-not-on-rollback-target` otherwise), including its immutable artifact
digest (`serving-gate-not-on-rollback-digest`). Both source and target digests must be known before
mutation. Rolling FORWARD is the reviewed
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
`repo:artpromedia@50024149/aivo_learning@1274550560:environment:staging:job_workflow_ref:artpromedia/aivo_learning/.github/workflows/ops-drill-model-rollback.yml@refs/heads/main`
(the post-rename immutable subject, `docs/ops/model-readiness-audit.md` §5)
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

Dispatch requires `expected_ack_user` (the actual PagerDuty user ID) and
`expected_escalation_policy` (the approved policy ID), in addition to `owner`.
The provider must report exactly one incident with the exact dedup key and a complete
log-entry history. A user reference alone is not human evidence: the acknowledgement
must use a documented human channel (`website`, `web_trigger`, `sms`, `email`), match
the specified owner and policy, and follow provider delivery. The owner must resolve
the incident within the same approved window; the producer polls until both the human
acknowledgement and a subsequent resolution exist. It records `incidentId`,
`alertToPageSeconds`, `alertToAckSeconds`, `acknowledgedAt`, and `resolvedAt`.
API auto-acknowledgement and unresolved incidents cannot produce a passing record.
The `ops-drill-alert-provider` artifact retains closed-shape provider incident/history
observations (IDs, timestamps and channel classes only, never contact details or tokens),
including failed observations when available. Its SHA-256 is bound into the drill record
as `providerObservationSha256`; retain the downloaded bytes with the run and latest attempt.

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
  -f environment=production -f candidate_sha=<sha> -f ack_timeout_minutes=15 -f owner=platform-oncall \
  -f expected_ack_user=<PagerDuty-user-id> -f expected_escalation_policy=<policy-id>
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
`repo:artpromedia@50024149/aivo_learning@1274550560:environment:<env>:job_workflow_ref:artpromedia/aivo_learning/.github/workflows/reusable-model-serving-gate.yml@refs/heads/main`.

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

## P09 candidate-bound execution schedule (prepared, NOT executed)

Before scheduling, the release operator freezes the full candidate SHA, byte-identical
release-manifest SHA-256 and immutable deployment/model image digests. Each canonical
producer resolves the candidate manifest from `build-artifacts.yml` rather than accepting
an operator-written record. Retain run ID AND latest attempt, environment, original
artifact bytes, approval history, owner, start/end timestamps and measurements. The
certificate's `opsDrillMaxAgeHours` currently permits 2160h; it additionally requires the
exact candidate/manifest and the producer's environment contract. A stale/mismatched or
failed observation stays HOLD. Never label this schedule, local fixtures or staging as
production execution. Production resource presence is unknown without authorized access.

| Order / operator | Producer / target | Approved-window actions and retained observations |
| --- | --- | --- |
| 1 — backup/database/platform | `backup-restore-bootstrap.yml`, `backup-restore-drill.yml` / isolated production recovery target | Consume P02 only after readback proves current PG15/WAL/backup identity, existing matching signed sentinel, provenance and approved suspended plan/apply/check/run. Preserve fresh canonical HMAC receipt; do not regenerate secrets or enable schedules without separate approval. |
| 2 — staging release/platform | `rollback.yml` / staging, then normal forward deployment | Record both the current verified candidate and genuinely previously verified release/build run and manifest. If no historical target exists, qualify an earlier release through the normal staging pipeline first. Under the deploy lock dispatch rollback with `environment=staging`, `target=both`, `components=all` and the verified `to_run_id`; capture service health plus critical tenant-bound write/read/cleanup results. Roll forward through the normal staging producer, repeat those write/read checks, retain both manifests and all latest attempts. `undo` alone is not proof of a verified target; never manufacture historical deployments. |
| 3 — model/platform | `ops-drill-model-rollback.yml` / staging only | After P05 proves the actual binding, approved workload grant and successful eval, name the active deployment and pool. Capture source/target digest, single rollback response and post-rollback serving gate; the served deployment AND artifact digest must equal the rollback target. Forward restoration remains separately approved normal promotion. |
| 4 — paging owner + independent approver | `ops-drill-alert-routing.yml` / explicitly selected environment | Approve one synthetic page and owner/policy IDs, bounded acknowledgement/closure window and exact route. Human owner acknowledges through a documented human channel, then resolves it. Preserve provider incident/history, alert-to-delivery and alert-to-human-ack seconds and closure timestamp. Read-only API auto-ack is never human proof. |
| 5 — performance/platform + budget approver | `ops-drill-capacity-cost.yml` / staging first | Run each committed profile only within approved load envelope. Profile stages now drive the actual k6 scenario, retain p95/p99/errors/request rate/observed VUs and before/after nonempty HPA/pod inventory, unchanged ceilings, restart/OOM observations and zero-VU drain. This is a BFF smoke/read surface, NOT the complete pilot workload or GPU cost certification. |
| 6 — model/FinOps | approved `e2e/load/k6-model-concurrency.js` staging ladder and P05 canonical route/GPU producers | Only after funded authority: measure real generation bursts, provider throttling, queue age, p95/p99, timeout/error counts, GPU headroom, cost/session, measured cost ceiling, admission/retry/backpressure and drain. Enforce approved spend/time stops; use measured sustainable throughput, not license count. Prepared RunPod instructions above are NOT execution evidence. |
| 7 — incident owners + independent mitigators | `ops-drill-incident-exercise.yml` / isolated approved target | One run each for the six canonical runbooks listed below; assign named real owners and scope before dispatch. Record observable fault/detection, reviewed mitigation and recovered-state measurements/times in the incident journal, with start and mitigation job times as approval bounds, not simulated response measurements. Repeat only under a renewed window. |

The incident certificate requires all six dispatch choices, not four illustrative scenarios:
`docs/devops/production-deployment-runbook.md`, `docs/devops/rollback-runbook.md`,
`docs/devops/db-rollback-runbook.md`, `docs/runbooks/district-dashboard-outage.md`,
`docs/runbooks/dsar-export-credential-exposure.md`, and
`docs/runbooks/verification-email-not-received.md`.

Incident mitigation uses a distinct protected Environment,
`staging-incident-mitigation` or `production-incident-mitigation`. The repository operator
must configure required reviewers and prevent self-review/bypass there before dispatch;
an unprotected auto-created environment yields no accepted approval history and fails
closed. Start approval remains on the original Environment. The producer requires one
start review and one separate mitigation review, with different human IDs and neither
the dispatcher nor rerun actor; reusing approval on the same Environment cannot pass.

The full pilot workload must additionally cover concurrent lessons, baseline creation,
SSE connections and district-roster peaks using isolated synthetic tenant fixtures and
the actual authenticated routes. Retain route-level distributions, queue/connection
headroom, error/timeout classifications, fixture cleanup, admission and drain results.
No such measurements are available here, and the BFF smoke producer cannot substitute
for them. Until those observations and funded GPU/cost evidence have an approved
canonical producer accepted by P11, capacity acceptance stays HOLD; no synthetic cost or
manually written producer record is allowed. P10 must wire any new declared producer to
P11 additively, not weaken its requirements or infer authority from this document.

### Current prerequisites and owner actions

- Repository/platform operator: provide authorized Actions run/artifact/history reads;
  the current read-only probe returned 403, so no latest operational attempt was refreshed.
- Platform/release/backup operator: approved staging/production kubeconfig and scoped RBAC,
  real frozen candidate build/manifest, verified historical rollback target and P02 receipt.
- Model operator: P05 qualified live staging route/immutable binding and workload trust.
- Paging owner/provider operator: approved route, read-only PagerDuty token and internal
  route token, owner/policy IDs, approved page window and genuine acknowledgement/closure.
- Performance/FinOps: approved synthetic load envelope, funded GPU provider access, spend
  ceiling and budget-stop authority. No paid GPU operation was requested or performed.
- Incident/repository owners: actual runbook owners, independent reviewers and protected
  mitigation Environments, isolated fault plans and observable recovered-state checks.

No operation in this schedule has been dispatched by this remediation. No production
mutation, page, funded GPU work, real human drill or traffic activation is claimed.
P11 retains GO authority and P01 controlled-rollout authority: **HOLD**.
