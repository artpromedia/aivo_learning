# Runbook — Baseline Readiness & AI Content Delivery Operations

**Domain:** ADR 0014 (care-team baseline readiness, LLM item presentation,
LLM lesson scripts, Brain Clone consumption).
**Dashboard:** `infra/grafana/baseline-readiness-ops.json` (uid
`aivo-baseline-readiness-ops`).
**Alerts:** `infra/prometheus/baseline-readiness-alerts.yaml`.
**Contract of record for names/modes:**
`docs/assessment/baseline-readiness-ai-delivery-matrix.json`.

---

## 1. How readiness gating works (30-second model)

- **assessment-svc owns the one resolver**:
  `GET /api/assessments/baseline/:learnerId/readiness`
  (`readinessVersion: "baseline-readiness-2.0"`,
  `services/assessment-svc/src/services/baseline-readiness.ts`). It re-reads
  canonical evidence rows (`parent_assessments`, `teacher_assessments`,
  `therapist_assessments`, `iep_profiles`, evidence rows) against the
  learner's ACTIVE `baseline_requirement_sets` version on **every**
  evaluation. Completion is derived, never stored as truth.
- **Server gates, not frontend states**:
  - Baseline **start** refuses with `409 baseline_prerequisites_incomplete`
    and creates **no session row**; on success it **pins** the active
    requirement set (`requirement_set_id`, `requirement_set_version`,
    `policy_hash`, `readiness_snapshot_id`) on `adaptive_baseline_sessions`.
  - Baseline **finalize** re-evaluates the **pinned** set inside the finalize
    transaction; a blocked run parks as a typed resumable 409 with all
    learner responses preserved. Mid-run policy edits apply prospectively.
  - **Brain Clone worker** (brain-svc `clone_job_worker.py`) rechecks the
    same canonical endpoint before every build and parks
    `awaiting_required_inputs` with structured blocker codes; an unreachable
    resolver **fails closed** (`readiness_unavailable`) — it never builds
    blind.
  - Web/mobile BFFs are projections. They may overlay local outbox states
    (`submitted_sync_pending` / `submitted_sync_failed`) for display but can
    never change `canStart`/`canFinalize`.
- **Optional requirements never block**; `waived` requirements (waivedAt set,
  not reinstated) never block. Every gate decision persists a
  `baseline_readiness_snapshots` row and readiness changes publish
  `baseline.readiness_changed` through the transactional outbox.

## 2. Blocker-code catalogue

### Readiness resolver blocker codes (`baseline_readiness_blocked_total{reason}`, readiness `blockers[].code`)

Source of truth: `READINESS_BLOCKER_CODES` in
`services/assessment-svc/src/services/baseline-readiness.ts`.

| Code | Meaning | Default next action |
| --- | --- | --- |
| `required_member_not_invited` | Requirement has no anchoring invite/relationship yet | `invite_member` |
| `required_invite_pending` | Invite sent, not yet accepted | `resend_invite` |
| `required_assessment_incomplete` | Relationship accepted, canonical requirement-grade evidence missing | `remind_member` |
| `required_member_declined` | Invitee declined — parent decision needed | `resolve_declined_member` |
| `required_invite_expired` | Anchoring invite expired | `resend_invite` |
| `required_relationship_suspended` | Relationship suspended — pending evidence invalid for satisfaction | `resolve_suspended_member` |
| `required_relationship_revoked` | Relationship revoked — counted links were invalidated | `replace_or_waive_member` |
| `required_document_missing` | Document-type requirement (IEP / support plan / other evidence) unsatisfied | `upload_document` |

### Clone-worker park reasons (`clone_waiting_required_inputs_total{reason}`)

| Reason | Meaning |
| --- | --- |
| `consent_missing` | COPPA gate: no granted, unrevoked consent row — the job parks visibly, never builds |
| `readiness_unavailable` | assessment-svc readiness unreachable/non-200 — fail-closed park, re-checked on cadence and on events |
| *(any code above)* | `canFinalize=false` park; the label is the blocker-code **family** (text before any `:` detail), deduped per park decision |
| `not_finalizable` | `canFinalize=false` with no usable blocker codes in the projection (resolver bug — investigate) |

The job ledger (`brain_clone_job_events`) stores the full namespaced list
(`readiness:<code>;...`) in `failure_reason`; the metric intentionally
carries only bounded families.

### Lesson/item generation gates

- `lesson_generation_failure_total{gate}`: `flag_off`, `ai_unreachable`,
  `quality_gate_failed`, `invalid_json`, `schema_invalid`, `cached_invalid`
  (the typed `LessonGenerationFailureReason` union — also the persisted
  `fallback_reason` on `lesson_sessions`).
- `assessment_generation_failure_total{gate}`: the item-presentation
  pipeline's failed gate codes (schema, deterministic
  **`answer_verification`** against the blueprint binding, semantic skill
  equivalence, readability, PII, safety, accessibility, duplicate/exposure).
  `gate="answer_verification"` spikes correspond to `409 stale_served_item`
  on `/respond` — stale clients at low volume, tampering/replay probing at
  high volume.

## 3. Reading the dashboard

Import `infra/grafana/baseline-readiness-ops.json`. Panel guide, top to
bottom:

1. **Readiness evaluations / Gate blocks (stats)** — evaluation volume vs
   refusals. Blocks at ~0 with evaluations flowing = healthy families ready;
   a jump in blocks right after a policy rollout means the new requirement
   set is stricter than families can satisfy yet (expected, but verify the
   dominant reason).
2. **Blocked by reason** — which rung of the ladder is failing fleet-wide.
   `required_assessment_incomplete` dominating is normal life;
   `required_relationship_*` spikes track family-svc lifecycle storms;
   `required_document_missing` spikes usually follow a district policy push.
3. **Requirement status heatmap (role × status)** — watch the
   `submitted_sync_failed` and `invalid` cells; they should be ~empty.
4. **Submission sync outcomes + canonical lag** — `canonical_committed` is
   the only requirement-satisfying outcome. Lag p95 over ~5 min means the
   evidence ladder is honest but slow — parents are staring at
   "sync pending" screens.
5. **Source-mode mix (items, lessons)** — should match the deployed
   `AIVO_BASELINE_ITEM_MODE` / `AIVO_LESSON_SCRIPT_MODE`. `reviewed_bank`
   or `authored` only = the deterministic defaults; any `unknown` series is
   a producer bug (alert fires).
6. **Fallback shares + fallback reasons** — degradation trend under the
   `*_preferred` modes. Break down by reason before blaming ai-svc.
7. **Generation failures by gate / latency p95** — pipeline health for both
   content kinds side by side.
8. **Clone parks + recheck latency** — parked clones by reason;
   recheck p95 near the 5 s client timeout predicts imminent
   `readiness_unavailable` parks.
9. **Relationship outbox** — the family-svc→assessment-svc durable mirror.
   `failed` with zero `delivered` = readiness is going stale on relationship
   changes (alert fires).

## 4. Replay procedures

### 4.1 Adaptive-event outbox dead letters (family-svc mirror, lesson source events, readiness events)

Poison rows never block the queue; after `max_attempts` they land in
`status='dead_letter'` on `adaptive_event_outbox` with `last_error`.

1. Inspect before replaying (never replay blind):

   ```sql
   SELECT id, source_service, event_type, audience, attempts, last_error, created_at
   FROM adaptive_event_outbox
   WHERE status = 'dead_letter'
   ORDER BY created_at
   LIMIT 50;
   ```

2. Fix the cause (usually `ASSESSMENT_SVC_URL` / `INTERNAL_SERVICE_TOKEN`
   wiring, or a receiving route returning non-2xx).
3. Flip back to pending — programmatically via
   `replayDeadLetters(db, { sourceService, ids? })`
   (`packages/db/src/adaptive-outbox.ts`), or SQL for an ad-hoc slice:

   ```sql
   UPDATE adaptive_event_outbox
   SET status = 'pending', next_attempt_at = now(), last_error = NULL
   WHERE status = 'dead_letter' AND source_service = 'family-svc';
   ```

   The fleet-safe drain redelivers on its next pass. Delivery is idempotent
   (`idempotency_key` end to end) — double replay is safe.
4. Verify: `relationship_event_outbox_total{status="delivered"}` (or the
   relevant service's series) resumes climbing and the backlog panel drains.

### 4.2 Brain Clone jobs

- **Parked (`awaiting_required_inputs`)** — normally self-healing: the worker
  re-checks on a fixed cadence and any readiness-relevant event hits the
  internal recheck route. Force an immediate recheck for one learner:

  ```bash
  curl -X POST "$BRAIN_SVC_URL/api/brain/internal/readiness-recheck" \
    -H "x-service-token: $INTERNAL_SERVICE_TOKEN" \
    -H "content-type: application/json" \
    -d '{"learnerId": "<learner uuid>", "reason": "manual_ops_recheck"}'
  ```

- **Dead-lettered (`failed`, `failure_code='max_retries_exceeded'`)** — read
  the `brain_clone_job_events` ledger for the last error, fix the cause,
  then requeue:

  ```sql
  UPDATE brain_clone_jobs
  SET status = 'queued', retry_count = 0, failed_at = NULL, updated_at = now()
  WHERE id = '<job id>' AND status = 'failed';
  ```

  Never delete ledger events — they are the append-only history the watch UI
  replays.

### 4.3 Blocked finalize runs

Nothing to replay: a finalize 409 preserves all learner responses and the
run stays resumable. Resolve the blockers (invite/remind/waive per the
next-action table) and the family retries finalize; the pinned set — not the
live one — is what must pass.

## 5. Content-mode certification & rollback

Both switches are **env-only + boot-verified** — rollback is an env flip and
a restart, no deploy, no data change. Every serve remains honestly labeled
in provenance columns and source events regardless of mode.

### `AIVO_LESSON_SCRIPT_MODE` (learning-svc) — target `llm_required`

The target for every environment is `llm_required`: a generated lesson, or
an honest typed unavailable state — never an authored substitute. The full
operator procedure (eval, seal, wire, flip, expand, pause, return) is
[generated-lesson-pilot.md](generated-lesson-pilot.md).

- **Deployable values:** `authored_only` and `llm_required`. `authored_only`
  is the pin while an environment is **pending certification**; the boot log
  says so on every start (`lesson serving: authored_only — PENDING
  CERTIFICATION, target llm_required`). `llm_preferred` (authored fallback)
  is for local development and tests only: staging and production refuse to
  boot with it, and the CI gate rejects it.
- **Certification gate:** `llm_required` requires a sealed generated-lesson
  certification scorecard binding model policy + prompt version + schema
  version + runtime image digest + evaluator version
  (`services/learning-svc/src/certification/verify-lesson-scorecard.ts`).
  Boot validation (`assertLessonScriptModeBoot`) also refuses to boot
  production/staging on an unknown mode value; dev warns and runs
  `authored_only`.
- **Kill switch (pause):** `AIVO_KILL_GENERATED_LESSONS` truthy, or
  `AIVO_FEATURE_GENERATED_LESSONS` falsy, stops all generation. In an
  `llm_required` deployment that **pauses** lessons: a fresh start answers
  503 `lesson_generation_paused` (no model call, no session, nothing charged
  or scored) and saved sessions stay resumable on the version they were
  served. It does **not** switch learners to authored templates. Under the
  `authored_only` pin the switch changes nothing.
- **Incident under `llm_required` (safety/correctness SLO breach or
  generation outage):**
  1. Pause: engage the kill switch and restart learning-svc; the boot log
     records `lesson serving: PAUSED`.
  2. Verify on the dashboard: `lesson_generation_total{source_mode="generated"}`
     stops rising, `lesson_serving_refusal_total{code="lesson_generation_paused"}`
     rises, and no `authored`/`authored_fallback` serve appears in its place.
  3. In-flight sessions are unaffected — provenance and the serving-decision
     receipt were stamped at serve.
  4. Optionally retire bad cached scripts without a deploy:
     `UPDATE generated_lesson_scripts SET status='retired', retired_at=now(),
     retirement_reason='<why>' WHERE ...` — retired rows never serve again.
  5. Release the switch once the cause is fixed; boot verifies the sealed
     scorecard again. Moving the pin back to `authored_only` is a separate,
     approved configuration change, described in the pilot runbook.

### `AIVO_BASELINE_ITEM_MODE` (assessment-svc) — `llm_required | llm_preferred | reviewed_bank`

- **Certification gate:** `llm_required` is certification-gated before
  production (sealed assessment-generation artifact); boot validation
  (`assertBaselineItemModeBoot`,
  `services/assessment-svc/src/services/baseline-item-mode.ts`) fails closed
  to `reviewed_bank` semantics on invalid configuration in prod/staging.
- **Rollback:** set `AIVO_BASELINE_ITEM_MODE=reviewed_bank`, restart
  assessment-svc. The frozen bank is always the measurement authority, so
  rollback affects presentation only — never scoring, stopping, or
  placement. Answered items are never regenerated; already-served generated
  items still verify against their frozen `baseline_generated_items` rows.
- **Exemptions (never generated in any mode):** PRE_SYMBOLIC observational
  pathways and adult structured instruments.

### `AIVO_BASELINE_ESTIMATOR` (assessment-svc) — `sgd | posterior`

- **What it selects:** which ability estimator's θ lands in the finalized
  placement (`result.finalTheta` + its 0.1-rounded `thetaPlacement` twin).
  `sgd` (the default — and the value used for ANY unset/unknown setting) is
  the live Elo-walk estimator (`elo-sgd-3pl/1.0.0`); `posterior` serves the
  EAP posterior mean (`aivo-posterior/1.0.0`,
  `packages/adaptive-baseline/src/estimation.ts`).
- **Shadow-first cutover:** EVERY finalize computes BOTH estimators over the
  same independent evidence and persists the comparison (θs, SEs, versions,
  |Δ|, ±2·SE agreement) in the session state (`estimatorShadow`) and in the
  `BASELINE_ASSESSMENT_COMPLETED` audit details. Flip to `posterior` only
  after reviewing measured agreement across real sessions — never on
  assumption. The per-subject estimates follow the same setting: the one
  kernel (`aivo-irt-kernel/1.0.0`) runs the configured estimator on each
  canonical subject's own evidence (a per-subject posterior that is
  prior-only or non-converged falls back to SGD with its reason recorded on
  that subject's measurement record), so flipping the variable moves new
  subject placements too.
- **Fail-closed:** in `posterior` mode a prior-only (zero usable evidence)
  or non-converged (bound-pinned) posterior NEVER serves — finalize falls
  back to SGD and logs `baseline_estimator_posterior_fallback` with the
  typed reason; the audit row carries `estimatorFallbackReason`.
- **Rollback:** unset the variable (or set `sgd`) and restart
  assessment-svc. Already-finalized placements are untouched — the serving
  estimator + version are stamped per session, so a mixed history stays
  attributable.

### `AIVO_SCALE_ARTIFACT_PINS` (assessment-svc) — calibration-artifact pins

- **Format:** a comma list of `<key>@<version>#sha256:<hex64>`, each naming
  one immutable `measurement_scale_artifacts` row (imported with
  `pnpm assessment:scale-artifact:import`). Unset / empty = no artifact:
  every subject claim is a policy band (the shipped state — no production
  artifact exists).
- **What the loader checks (per pin):** the row exists; the digest
  recomputed from its stored document equals the stored digest AND the pin;
  `validateScaleArtifact` passes (validity window, not withdrawn, approval
  for `production`). NODE_ENV `production` / `staging` also refuses a
  `test_only` artifact. Two pins for one subject are ambiguous: neither is
  used.
- **Fail closed, never crash:** a refused pin, a missing row or an
  unreadable table leaves that subject without an artifact (band output);
  the baseline finalizes as usual. The boot line `baseline scale artifacts:`
  lists each loaded pin and each refusal with its reason codes
  (configuration only — no learner data).
- **Lifecycle:** loaded once per process. A pin change, an import or a
  withdrawal takes effect on the next restart / deploy. Expiry does not wait
  for a restart: every claim re-checks the artifact's validity window at the
  finalize's own clock, so an artifact past `validTo` backs no claim from that
  instant (claims fall back to the policy band). Activation does not wait
  either: a pin refused only as `not_yet_valid` (deployed ahead of its
  artifact's `validFrom`) is cached only until that instant, and the first
  finalize at or after it re-reads and re-validates the pin. Which artifact backed
  each claim is recorded on the revision (`measurement_lineage.scaleArtifacts`)
  and on each claim (`claim.artifact`).

## 6. PII rules for traces, logs and metrics

- **Metrics labels are machine codes only** — blocker-code families, typed
  reasons, roles, statuses, source modes, model names, tutor slugs. Never
  learner/tenant/member ids, names, or emails in a label (cardinality and
  privacy both forbid it).
- **Readiness payloads** carry member display names for authorized UIs;
  everything that leaves the request path (metrics, events, clone job
  ledger `failure_reason`, `lesson.source_served` payloads) carries **ids +
  machine codes only**. The family-svc mirror payload is
  `{learnerId, relationshipId, role, userId, kind, reason}` — pinned by test
  to contain no emails/names.
- **Trace spans / structured logs**: the shared logger redacts
  token/key/secret/password/credential/auth keys, but redaction is a
  backstop — do not put assessment response content, free-text observations,
  or member emails in span attributes or log fields. Log ids and codes;
  fetch content from the DB when investigating.
- The generated-lesson cache key is cross-learner **by design**
  (tutor, skill, gradeTarget, deliveryLevel, accessPlanClass, locale,
  promptVersion, modelPolicyVersion) and must never gain learner-identifying
  segments.

## 7. Known observability gaps (do not "fix" by inventing signals)

- **Mobile completion without canonical submit**: there is no
  `client_completion_without_canonical_total` metric because no real
  client-side signal exists to back it. The mobile submit gate renders
  success only on canonical acknowledgement (DEF-12/13), so the class of bug
  this would catch is pinned by tests instead of a metric. The nearest real
  server-side signal is the `ParentAssessmentCanonicalCompletionStalled`
  alert (submission events materially exceeding canonical commits). If a
  client telemetry pipeline lands later, emit the counter from the BFF on a
  *received client event*, never synthesize it server-side.
- **`assessment_generation_failure_total{gate="answer_verification"}`** is
  the agreed name for stale-served-item verification failures; if the panel
  is empty while `409 stale_served_item` responses appear in access logs,
  the emitter has drifted — fix the emitter, not the dashboard.
