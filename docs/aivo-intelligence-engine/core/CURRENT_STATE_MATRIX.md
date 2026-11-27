---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Current-State Source-of-Truth Matrix — Core Intelligence Plane

- **Audited base:** `AUDITED_BASE_SHA=11b3d51327b69b6fe4c3c1f0c952a90ff97e8278` (origin/main)
- **Audit timestamp:** `2026-08-10T00:37:39Z`
- **Method:** ten parallel read-only subsystem audits (assessment, brain,
  learner-state, curriculum, learning/next-action, AI/model plane, data/events
  backbone, privacy/tenancy, explainer server-side, contract conventions).

> **STALE SNAPSHOT (CC-37 certification, 2026-09-03, HEAD
> `feca6ca27ff96561f5ed560d1c7f7ab107cb0b1f`):** this matrix is pinned at base
> `11b3d513` (2026-08-10) and its "outranks stale documentation" rule no longer holds for
> the model plane. For model-plane facts,
> `docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json` (CI-verified by
> `scripts/ci/check-model-program-truth.mjs`) is authoritative. Statements proven false at
> HEAD include: "Self-hosted inference exists ONLY as the apps/web per-student LoRA path"
> (model-serving-svc is the live governed gateway; the per-student adapter SERVING path was
> deleted at CC-06 — `apps/web/src/server/services/brain/personalization.ts`), and
> "Journaled Drizzle chain (0000→0197)" (the chain now runs to 0258, every forward
> migration with a reviewed down file). Non-model-plane rows were not re-audited by CC-37.

This matrix records what is REAL in main — the current-repository rule: this
document outranks historical branch names, old SHAs, prior gap claims, and
stale documentation. The companion `GAP_LEDGER.md` records what is verified
missing. Do not reimplement anything in the left column.

## Assessment & psychometrics (assessment-svc, @aivo/adaptive-baseline, @aivo/item-bank, @aivo/scoring)

**Real and load-bearing:**
- Append-only canonical evidence ledger `assessment_evidence` (ADR 0009) with
  full contributor/setting/independence provenance; corrections append,
  nothing updates. Immutable evidence bundles (`assessment_bundle_snapshots`,
  sha256 content hash) make synthesis replayable.
- Real 2-PL CAT engine (`@aivo/adaptive-baseline`): Fisher information,
  Elo-style SGD θ updates, nearest-θ selection, subject-balance, frustration
  ceiling, typed stopping decisions (`max_items`, `skip_streak`,
  `bank_exhausted`, `placement_stable`, `se_below_threshold`,
  `min_items_pending`), per-subject θ estimation, deterministic θ-trajectory
  replay feeding item calibration.
- Independent vs supported channels are structurally separate end to end:
  θ-updating `administered` ledger vs a `supportedRetest` ledger that never
  touches θ; `DomainPlacement` carries independent/supported/instructional
  levels distinctly; skips are measurement-neutral.
- Immutable versioned item banks (`assessment_bank_versions` review_state +
  frozen; `assessment_bank_items` with IRT params), content-addressed serving
  snapshots with drift errors, render-safety boundary (FORBIDDEN_RENDER_KEYS,
  server-side scoring), frozen per-serve item instances with per-instance
  gate verdicts.
- Honest insufficient-bank state: `assessBankCoverage` → fail-closed
  `bank_insufficient` HTTP 503 in prod/staging.
- Care-team readiness domain (ADR 0014): versioned immutable requirement
  sets (policyHash lineage), append-only evidence links, immutable readiness
  snapshots; start pins the set, finalize re-evaluates the PINNED set.
- Deterministic (no-LLM) profile synthesis (`profile-synthesizer/1.0.0`)
  writing `learner_adaptive_profiles` revisions `pending_review`; approval is
  a human act. Rule A: adult reports never touch θ/placement; required
  accommodations only from `official_iep_504`.
- (This branch) Measurement-grade posterior estimation beside the live SGD
  walk: `estimation.ts` EAP/MAP/bounded-ML (versioned `aivo-posterior/1.0.0`,
  deterministic quadrature, honest SE + convergence diagnostics, prior-only
  fallback); every finalize persists a two-estimator shadow comparison;
  serving selection is the explicit host env `AIVO_BASELINE_ESTIMATOR`
  (default sgd, boot-logged, posterior mode fails closed to SGD).
- (This branch) Adult/post-secondary support is an explicit, bank-derived
  capability state: adult bands are recognized (never parseGrade-nulled onto
  the child bank), unsupported adult runs refuse with a typed 409 carrying
  the capability report, and `GET /api/baseline/capability/adult` serves the
  live coverage/requirements report. The 3-PL engine is full 3-PL (not 2-PL)
  since the GL-A5-3 c-parameter closure.

## Brain & governed profile (brain-svc, subject-brain-svc)

**Real and load-bearing:**
- Durable Brain-clone job state machine (`brain_clone_jobs` +
  `brain_clone_job_events`), real worker with optimistic claim under a pg
  advisory lock, fail-closed COPPA-consent and readiness gates, retry/backoff
  with dead-letter, PII-safe `readiness:` blocker codes.
- Revision identity: a Brain revision is the PAIR (brain_state_id,
  brain_version) — rows version in place; `brain_state_snapshots` is the
  per-revision row. Governed profile revision = `learner_adaptive_profiles`
  uuid pinned as `learning_profile_revision_id` + `learning_profile_version`
  + `bundle_snapshot_id`.
- Approved-revision selectors (ADR 0012 step 2): `GET /{learner}/approved`
  and `?approved=true` filter `approval_status IN ('approved','amended')`;
  plain GET stays latest-wins for review surfaces by design.
- Teach gate as a mirrored two-stack contract (TS `canTeach` + Python
  `can_teach`) with CI parity tests; learning-svc enforces it at session
  entry. Approval evidence store (`brain_profile_approvals`, append-only,
  consent+RAI versions, ipHash). Change/ack timeline with structural⇒ack
  invariant. Provenance stores (sources/decisions/evidence/conflicts/
  corrections).
- Instruction-side revision pinning (migrations 0178/0184): brain_state_id,
  brain_version, brain_approval_status, profile_revision_id on
  tutor_sessions, lesson_sessions, learning_paths, homework_sessions,
  gradebook_entries; tutor-svc `BrainIdentity` returns all-null rather than
  fabricating provenance.
- (This branch) ONE canonical Brain writer end to end: apps/web
  approve/regenerate call brain-svc's canonical lifecycle APIs behind
  AIVO_BRAIN_CANONICAL_WRITES (fail-closed — a canonical refusal fails the
  web action with the local mirror untouched; retired family-svc sync not
  called under the flag). Real-DB lifecycle E2E
  (test_brain_lifecycle_realdb.py) proves create→review→approve→teach,
  durable approval evidence, unapproved-latest-cannot-teach, and
  older-approved-stays-pinned against the actual Postgres schema.

## Learner state & knowledge tracing (mastery-svc, @aivo/skill-graphs)

**Real and load-bearing:**
- Full online BKT (pure functions, per-subject params, cold-start tilt,
  idempotent ingest) AND a PyTorch-LSTM DKT behind the identical contract
  with checkpoint I/O, AUC evaluation, and three-way backend gating
  (`AIVO_MODEL_BACKEND`, `DKT_MIN_OBS`, dark-launch). BKT is the committed
  floor and fallback.
- Persisted per-(learner, skill) state (`learner_skill_mastery`): p_mastery,
  theta (logit scale), n_obs, independent/supported obs kept separate,
  access_barrier_count, dual mastery flags, uncertainty (binomial credible
  width), trend over a rolling window (`rising|stable|declining`), recent_p,
  model/calibration versions. Barriers never move the posterior.
- Immutable observed-state checkpoints (`learner_observed_state_checkpoints`)
  with unique monotonic integer version per learner; version pinned into
  `adaptive_mastery_evidence.observed_state_version` and
  `profile_recommendations_v2.base_observed_state_version`.
- Calibration machinery: temporal-holdout replay (excludes supported +
  barrier observations) producing Brier/log-loss/ECE/AUC, thresholds
  registry, and a `model_scorecards` table gating promotion by exact
  model_version + artifact_digest + config_hash + stage.
- 56+ standards-anchored seed skill graphs across all 16 subjects (ASHA,
  CASEL, CEC, SHAPE anchors) with DAG validation and topological sort.
- (This branch) TS↔Python skill-state codec parity: `mastery_svc/codecs.py`
  twins the contracts codecs, the live wire read is encoded BY the codec,
  and `test_codecs_parity.py` pins both sides against the frozen schema
  artifact + the exact TS fixture literals. SubjectRollup checkpoints carry
  ALL documented fields (meanUncertainty, evidenceAgeDays,
  weightedMastery/standardCoverage against the learner's assigned PUBLISHED
  curriculum version with a `curriculumVersionId` pin; honest nulls, never
  fabricated for unobserved subjects).

## Curriculum authority (curriculum-svc, @aivo/pedagogy, @aivo/content-pack)

**Real and load-bearing:**
- Read-only FastAPI over a deterministically compiled, CI-gated snapshot
  (106 districts / 1151 skills / 28 packs); three entity kinds (districts,
  skills, contentPacks) with cycle-tolerant prerequisite paths and
  district-scoped visibility enforced in the catalogue (403 outside).
- Internationalized jurisdiction model (19 countries) that never silently
  maps non-US to CCSS; honest 400/404 exception classes. Official CCSS K-8
  import that never invents standards (ADR 0041).
- `@aivo/pedagogy` three-concept separation: CurriculumTarget (never lowered
  by access), AccessPlan, MasteryEvidenceOutcome; only an
  authorizedModifiedTarget (iep|teacher|parent) may lower a target grade.
- (This branch) The GEN-ED alignment hierarchy (sources → versions → units →
  objectives → validated standards, ADR 0043) is SERVED, not just modeled:
  brain-svc `/api/brain/curriculum-entities` lookup APIs with exact version
  pins, lifecycle as stored (`servable` explicit), verified source-authority
  jurisdiction provenance + licensing, source anchors, and skill REFS only
  (no duplicate model).

## Learning sessions & next-best-action (learning-svc, recommendation-svc)

**Real and load-bearing:**
- Deterministic adaptive planner (`adaptive-planner/1`): CurriculumTarget ×
  AccessPlan × mastery state + prerequisite bridge; typed 422 on
  unresolvable grade; persisted plans + explainability events; honest
  PREPARE_STATUSES vocabulary with a documented gate priority order.
- Skill sequencing over the seed graphs windowed [deliveryLevel..gradeTarget]
  with prerequisite consistency, mastered-skip, recency rotation, nearest-band
  fallback. (As of this branch: full decision records persisted in
  `adaptive_next_action_decisions` — see gap ledger closures.)
- Teach gate fails closed with typed `brain_not_approved` + exact revision
  identity. Serve provenance persisted AND evented in one transaction
  (`lesson.source_served`); fallbacks always carry a typed reason.
- Evidence leaves only through the transactional outbox
  (`adaptive_event_outbox`) with idempotency keys and bounded retries, to
  recommendation-svc and mastery-svc.
- recommendation-svc: findings/proposals/apply saga with AppliedReceipt,
  before/after state snapshots, model-scorecard DB gate.
- (This branch) Policy-ranker lifecycle is complete up to (and capped at)
  canary eligibility: shadow harness (serves nothing) → dataset extraction
  rules (allowlist features, tenant surrogates) → deterministic SNIPS
  trainer → `promotion.py` scorecard workflow (dataset digest pin, holdout
  reproduction, tenant safety, reward guardrails, fairness floor, uplift,
  ECE, agreement analysis) whose verdict tops out at `promote_to_canary`;
  the deterministic floor keeps serving and no runtime canary loader exists
  until a real passing scorecard does.

## AI service & model plane (ai-svc; infra/lora)

**Real and load-bearing:**
- Hosted-provider routing via LiteLLM with ordered fallback chain, per-request
  timeouts, safety circuit breaker, per-tenant daily budget ledger, prompt
  caching, structured completion telemetry.
- Multi-layer safety: regex quality gates (safety, pii_leak, readability vs
  delivery level, compliance), optional LLM semantic safety, always-on
  injection guard, deterministic locale-aware replacement text — flagged
  output never reaches a child. Fail-safe speech-buddy safety judge.
- Sealed agent certification scorecard (schema v2) binding gitSha + image
  digests + prompt versions + content sha256s; boot verification refuses
  uncertified production/staging. Prompt-version pinning registry.
- responsible-ai-svc model registry (ModelRecord/Version/Card/EvalRun/
  Incident) with honest `not_evaluated` sentinel.
- Self-hosted inference exists ONLY as the apps/web per-student LoRA path
  (infra/lora, LoRAX/vLLM) — outside the services plane, with an
  eval-before-serve adapter gate.

## Data & events backbone (@aivo/db, @aivo/events)

**Real and load-bearing:**
- Journaled Drizzle chain (0000→0197) + hand-written chains, every forward
  migration with a reviewed down file (`db:check:down` CI gate), documented
  IRREVERSIBLE convention, full up→seed→down→up cycle verifier, guarded
  rollback tooling with advisory locks.
- Reviewed down migrations are ARTIFACTS: regeneration must never clobber
  them (enforced by review; see 1de3865c for the restoration precedent).
- Transactional outboxes where they matter (assessment→brain clone jobs,
  learning-svc adaptive events).

## Privacy, consent, tenancy (data-governance-svc et al.)

**Real and load-bearing:**
- DSAR lifecycle with statutory SLA clocks (gdpr 30 / ccpa 45 / ferpa 45
  days), step-up on erasure, fan-out fulfillment with reconciliation
  checksums; GDPR Art. 20 export bundles with per-service sha256 digests.
- Durable consent ledger with revocation stamping; fail-closed internal
  consent upsert (503 when token unconfigured). Retention policies per data
  class with purge|anonymize dispositions and legal-hold blocking. 15-class
  data catalog with owning services and sensitivity tiers.
- Audit events as a sha256 hash chain (unsigned — see gap ledger).

## Explainer server-side (learning-svc + 0196 tables)

**Real and load-bearing:**
- Three real tables (assets / session assignments / append-only events);
  duplicate idempotency via partial unique index on (session, clientEventId);
  pure shared ledger transitions with settled-state absorption; cache-key
  unique index for concurrency-safe compose; SHA-256 lesson-content binding
  via canonical JSON. (As of this branch: atomic event+ledger transaction,
  checked CAS with reconciliation, honest duplicate/advanced reporting — see
  gap ledger closures.)

## Contract conventions (packages/*-contract, admin-contracts, tutor-surface-protocol)

- House style: zero-dependency `as const` vocabularies + literal types;
  boolean `is<Thing>` guards; issue-list validators that return every
  problem; envelope-over-exception reads (`AdminSourceResult` with
  state/reasonCode/retryable); weakest-input-state inheritance
  (`worstState`); `clientOperationId` + `replayed` idempotency; version
  constants as literal types. Zod only in accessibility-contract's `./schema`
  entry — the pattern `@aivo/aivo-intelligence-contracts` follows.
