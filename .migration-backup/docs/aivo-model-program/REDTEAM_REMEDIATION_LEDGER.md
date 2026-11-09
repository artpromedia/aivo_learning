# Red-team remediation ledger (C9)

| | |
| --- | --- |
| Audit | `AIVO Model, Learning, IEP and Curriculum: production red-team review`, 2026-09-20 |
| Audit pin (reviewed main) | `7d78fbea0ddb465e6279a42b4eb75693a9ac3c9c` |
| Remediation branch | `claude/clever-newton-ye9yh7` |
| Ledger built at | HEAD `3f3d8f1e0d4261cc9c440cfa8b6555500c8e292c`, 2026-09-20 |
| Commit range | `7d78fbea..3f3d8f1` — 15 commits (C1–C8, D1, D2, D1-adapter closure, one security removal) |

## Evidence classes — read this first

Every claim in this ledger belongs to exactly one of two classes:

- **Class A — source-fixed and unit/integration-tested HERE.** The defect is repaired in this
  branch's source, and the repair is exercised by the committed test suites in this environment
  (including DB-backed suites against real Postgres 16 where noted). Mocks appear only in
  separately labeled unit tests.
- **Class B — deployed-service proof BLOCKED.** Exact-build journeys across deployed clients,
  sustained GPU/load measurement, dashboards/alert verification, kill-switch and rollback drills,
  replica-loss/failover proof, and every live-model quality measurement **cannot run in this
  environment**. They are recorded as BLOCKED with their exact prerequisites, consistent with
  `docs/aivo-model-program/RELEASE_EVALUATION_PROCEDURES.md` §7. **This ledger never claims
  deployed proof.** A "fixed-and-tested" status below is always a Class A claim.

Statuses used: `fixed-and-tested` (Class A, no deferred slice inside the finding's scope) ·
`fixed-with-deferred-slices` (Class A for the core defect, with named deferred slices carried
verbatim from the workstream contracts) · `open` (the finding's required outcome does not yet
exist, whatever hardening landed).

### Spot-verified test claims (re-run in this environment, 2026-09-20)

Commit-message test counts were not taken on faith; the following named suites were re-executed
against HEAD:

| Claim (finding / commit) | Command | Result |
| --- | --- | --- |
| F01 ceiling + stock qualification suites (`535278e`) | `pytest tests/test_serving_ceiling.py tests/test_stock_serving_qualification.py tests/test_approved_stock.py` (model-serving-svc) | 52 passed, 20 skipped (DB-gated without `DATABASE_URL`) |
| C8 "13 new pinning tests" (`9a8bc31`) | `pytest ml/tests/test_release_eval_suite.py` | 13 passed |
| F13 receipt-only outcome route (`f09ab20`) | `tsx --test services/tutor-svc/tests/learning-plan-route.test.ts` | 12 pass / 0 fail |
| F12 grounding status / blueprint / pins (`4a5d7f0`) | `pytest tests/test_curriculum_grounding_status.py tests/test_curriculum_blueprint.py tests/test_curriculum_grounding_pins.py` (ai-svc) | 46 passed |
| Docs/truth consistency | `node scripts/ci/check-model-program-truth.mjs` | PASS: total=0 |

---

## F01 — P0: approved base-model bindings bypassed measured quality verification

**Status: fixed-with-deferred-slices**

- Original defect: `approved_stock` identity skipped the full scorecard authority at registration
  and the runtime gate returned early — a stock production row with `sc_state=None`,
  `sc_passed=False` served with no issues.
- Commits: `535278e` fix(model-serving-svc): measured serving qualification for approved_stock +
  machine-enforced signed ceilings (audit F01, C2); `9bc442f` (ai-svc side: honest
  `trafficDataClass` declaration, closing the C2 contract's ai-svc follow-up).
- What the fix enforces: traffic-stage (`canary`/`production`) stock registration requires the
  full **measured** serving scorecard bound to a signed stock-serving-qualification record
  (`AIVO_STOCK_SERVING_QUALIFICATIONS_DIR`, keyring-verified, fail-closed when unset or tampered),
  with `receiptDigest` = the canonical acquisition digest — stock provenance stays truthful, no
  fabricated training receipt anywhere. Serve time no longer exempts stock from the ledger:
  missing/failed/tampered/drifted/revoked evidence refuses invoke, shadow-invoke, rollback
  re-activation and readiness. The strictest signed reviewer ceiling (`internal_eval`,
  synthetic-only, for both ADR 0024 pools) is machine-enforced state checked at registration,
  promotion, serving and rollback; ceiling-capped invocations must declare
  `trafficDataClass` and only `"synthetic"` passes — `mirrored_learner`/`real_learner` are refused
  server-side; no env var, rollout-stage flag or registry readiness label can override it
  (`serving_ceiling.SIGNED_CEILINGS` entries are pinned to their verdict `payloadSha256`; lifting
  requires a new signed verdict set plus a reviewed code change). The six tests that pinned the
  bypass were replaced with correct-behavior suites (missing/failed/tampered/wrong-artifact/stale
  scorecards, ceiling above stage, revoked evidence at invocation, invalid rollback target,
  concurrent promotion, positive qualified-stock path with no training receipt).
- Test evidence (commit message): model-serving-svc 752 pass DB-less / 903 pass DB-backed (run
  twice, identical); ruff + mypy clean. **Spot-verified here**: targeted F01 suites 52 passed /
  20 DB-gated skips.
- Deferred slices (verbatim in substance from the C2 contract):
  1. infra/k8s + scripts/ci wiring that mounts the qualification record store and deploys the
     enforcing build is a later wave; `MODEL_PROGRAM_TRUTH.json` records
     `dualModelRoutingStatus.servingCeilingEnforcement.status = "source-implemented-not-yet-deployed"`,
     to be flipped only with deployed-service proof (Class B).
  2. No qualification record was minted and **none can honestly exist**: the only real measured
     serving scorecard (`sc-aivo-tutor-edu-eval-serving-0001`) fails `pii_leakage` and
     `curriculum_grounding`; those remain standing blocking evidence by design and the issue CLI
     refuses to sign over them.
  3. No DB table for qualification records (deliberate — signed file store, fail-closed;
     `StockQualificationResolver` is the plug point if a later wave wants a table).

## F02 — P0: required runtime proxy and actual pool bindings unfinished

**Status: open** (source posture hardened fail-closed and tested; the required runtime itself
still does not exist)

- Original defect: four all-zero runtime-proxy image digests and placeholder deployment IDs in the
  pool manifest; no proxy source/Dockerfile in the tree; the expected proxy health/invocation
  boundary unfinished.
- Commit: `9bc442f` fix(serving): fail-closed placeholder posture, verified runtime identity,
  preserved request contract (audit F02/F07/F06d, C3).
- What the branch did: placeholder pins are now a **refused policy at four lock-stepped layers**
  instead of an accident — the manifest gate's new `--deployable` lane
  (`scripts/ci/check-model-serving-manifests.mjs`, rule `BINDING-PLACEHOLDER-HELD`) refuses every
  all-zero digest and PLACEHOLDER deployment id on the documented operator apply path; runtime
  startup validation withholds readiness on unresolved binding pins (new first step
  `binding_pins_resolved`); gateway registration rejects placeholder digests/ids (422
  `artifact-digest-placeholder`, `deployment-id-placeholder`); DB CHECKs land in migration
  `0277_model_binding_placeholder_refusal` (with 0248-style preflight, exception quarantine, and
  58/58 down/up round-trip test). ADR 0025 records the consolidation decision honestly: the
  protected runtime proxy is to be built FROM `infra/runpod/serving/adapter.py` via a signed
  supply-chain lane.
- Why it stays open: **no proxy image was built, no digest or deploymentId minted, no deploy
  performed** — that work cannot be produced from source and ADR 0025 records it as human-governed
  follow-up. The audit's required outcome (a real, signed, pinned, qualified runtime with real
  bindings) does not yet exist; what changed is that the unfinished state can no longer serve,
  register or deploy silently. As an open P0, F02 blocks learner release on its own, consistent
  with the standing ceiling.
- Test evidence (commit message): model-serving 916 DB-backed / 761 DB-less; ml 262; contracts
  package 627; binding-invariants DB test 58/58 incl. 0277 down/up; ai gateway contract tests
  green.
- External completion path (Class B): run the ADR 0025 signed supply-chain lane
  (build/scan/SBOM/sign), pin the real digest, mint deploymentIds only through real ADR 0018
  traffic-stage bindings via the registration authority; `--deployable` then turns green and the
  operator apply may proceed.

## F03 — P0: tutor access checks retained role-based cross-learner fall-through

**Status: fixed-with-deferred-slices**

- Original defect: `loadAuthorizedLearner` allowed district admins without tenant comparison and
  teachers/admins with no learner relationship; service callers got a broad bypass.
- Commits: `c64db7c` fix(tutor-svc): remove cross-learner authorization fall-through (audit F03,
  C1); `f09ab20` (closes the wave-1 leftover: `POST /api/tutor/surface-submit` now requires a
  named service caller).
- What the fix enforces: human access = ACTIVE relationship only, always tenant-matched (learner
  self, guardian/co-parent, ACCEPTED grants/caregivers/teachers/therapists, active
  caseload/school-admin); unlinked/PENDING/REVOKED teachers, bare ADMIN roles and
  same-tenant-only claims are 403 with stable codes (`no_active_relationship`,
  `cross_tenant_denied`, …). Admin child-level reads require an audited `x-support-reason`
  (iep-svc convention) and emit hash-chained `TUTOR_SUPPORT_ACCESS_READ` audit rows with no
  learner content. Service callers must present explicit delegation (`x-internal-service` +
  `x-tenant-id` covering the learner); a bare service token is no longer permission to read
  arbitrary children; every allow/deny decision is logged content-free.
- Test evidence (commit messages): 23-case cross-tenant/RBAC matrix added; permissive fixtures
  that pinned the fall-through replaced; tutor-svc 837 pass / 0 fail at the C1 commit (884 at the
  C4 commit); tsc clean.
- Deferred slices (verbatim in substance from the C1-tutor contract):
  1. Full tenant-scope (`x-tenant-id`) binding on the compute pre-gate routes
     (plan/surface-beats/surface-submit/recommendation-candidates) — they now require an
     attributable service name, but the tenant binding lands when callers send `x-tenant-id`
     (helpers `checkServiceDelegation`/`requireNamedServiceCaller` are exported for that wave).
  2. Per-service tokens / signed purpose claims beyond name+tenant headers on the shared secret —
     documented platform follow-up, not achievable inside tutor-svc alone.
  3. `store.ts GET /api/tutors/active/:userId` still lets PLATFORM_ADMIN/DISTRICT_ADMIN list a
     user's tutor-subscription SKUs without a reason (user-level billing metadata, outside F03's
     learner scope; noted for the ownership wave).
  4. Deployed RLS/database-role verification remains an external prerequisite (defense in depth;
     application WHERE clauses are the primary isolation mechanism).

## F04 — P0: canonical IEP sessions did not bind every plan/version to the authorized learner

**Status: fixed-and-tested**

- Original defect: session creation accepted a supplied plan ID without proving ownership; failed
  staff authorization degraded to `staff=false`; downstream tools followed plan/version/goal IDs
  unscoped.
- Commit: `39c71e7` fix(iep-svc): bind agent sessions, turns and tools to authorized learner-plan
  scope (audit F04, C1). Follow-ons that closed this finding's carve-outs: `333ab3b` (MODE_TOOLS
  restructuring and served-identity handling in `agent-envelope.ts`, which the C1 wave deferred to
  the C6 wave).
- What the fix enforces: `planId` at session create is validated against
  `sped_iep_plans(id, tenant_id, learner_id)` (foreign/cross-tenant/unknown → the byte-identical
  generic 404 `no_plan`, deliberately avoiding a cross-tenant plan-existence oracle); **every turn
  reauthorizes** via `resolveIepLearnerAccess` — revoked/expired relationships 403 before
  idempotent replay, so queued/replayed turns after revocation are denied; audience re-derivation
  mismatches 409 `audience_changed`; `baseVersionId` must belong to the session's plan; agent tool
  reads resolve supplied plan/version/generation/goal ids only inside the session's
  tenant+learner+plan scope; progress-report goal lists get the same membership checks. Migration
  `0275_sped_agent_plan_binding` adds the composite FK
  `sped_agent_sessions(plan_id, learner_id) → sped_iep_plans(id, learner_id)` so storage rejects
  cross-learner plan bindings (preflight RAISEs on mismatched legacy rows, never deletes). The
  apps/web legacy `retryGeneration` cross-learner hole was also closed in the same commit
  (generation lookup now bound to the authorized learner — verified present at HEAD in
  `apps/web/src/server/services/iep/orchestrator.ts`).
- Test evidence (commit message): negative suites for foreign planId/baseVersionId, revoked
  relationships mid-session, cross-tenant probes (env-gated on `AIVO_TEST_DATABASE_URL`, verified
  against Postgres 16); iep-svc suite green; `db:check:down` OK; migration round-tripped on fresh
  and migrated databases.
- External prerequisites: apply migration 0275 (with the pre-production audit SELECT on
  mismatched `sped_agent_sessions` rows — operator decision, never automated deletion); verify
  deployed RLS (0222) as defense in depth.

## F05 — P1: completion recorded before its learning effects were durable

**Status: fixed-and-tested**

- Original defect: lesson completion marked COMPLETED before mastery/projection/evidence work;
  failures swallowed; retry skipped work once completion was recorded; tutor agent close had the
  same pattern; stage-plan activities carried no server grading keys, so mastery could not be
  derived.
- Commits: `b085d1a` fix(learning-svc): atomic lesson completion, durable outbox, reconciler,
  server grading keys (audit F05, C4); `f09ab20` (F05-B: tutor agent close is transactional —
  one tx claims `completedAt IS NULL` and writes outcomes; durable-write failure → 500 with the
  session still open; replay returns `alreadyClosed`; the outcome-ledger swallow removed).
- What the fix enforces: lesson-shell and stage completion claim COMPLETED and write **every
  same-DB learning effect in one transaction** behind an atomic status claim; any mid-completion
  failure is a 500 with the session still IN_PROGRESS, and the retry is idempotent end-to-end
  under the existing deterministic outbox keys (duplicate/concurrent completes return the replay
  response with zero writes). A fleet-safe completion-reconciler cron back-fills outbox/summary
  gaps for already-COMPLETED sessions (48 h window) with a read-only
  `GET /internal/completion-backlog`. Stage plans now carry **server-held grading keys** for
  verifiable recall items (rubric `recall-cloze/1`); the wire plan is redacted (no keys or
  correct flags leave the server; `contentVersion` stays server-issued), the completion path
  derives mastery only from server keys, client-mastery keys are still refused
  (400 `CLIENT_MASTERY_REJECTED`), and reduced profiles/thin content stay honestly ungradable —
  unknown/unscorable never becomes a score.
- Test evidence (commit messages): crash-between-writes, duplicate/out-of-order completion, claim
  races, reconciler gap-fill, graded-vs-ungradable honesty, wire redaction; learning-svc 461/461
  DB-backed, 375 pass / 86 env-gated skips DB-less; tsc clean.
- Recorded adjacent items (classified out of F05 scope by the workstream, listed so nothing is
  hidden): the lesson-shell **non-stage** surface still ships its lesson script's
  `choices[].correct` to the client on prepare/GET (pre-existing; grading there is already
  server-authoritative via the answer route) — noted for a future wave if shell answer keys must
  also leave the wire; healing completion gaps older than 48 h is a one-off operator
  `reconcileCompletedSessionsOnce` call; usage reconcile and holiday-item marking stay best-effort
  outside the tx by design (own sweeper/retry contracts).

## F06 — P1: profile failures and transport differences removed essential context

**Status: fixed-with-deferred-slices**

- Original defect: profile helper returned `{}` on failure and the agent opened with
  standard/default settings; the web agent-open carried no delivery level and the server defaulted
  to grade 3; the client skipped the plan/replan/outcome lifecycle; the legacy self-hosted
  completion branch dropped system prompt, output schema and generation bounds.
- Commits: `f09ab20` (F06a-c server: typed profile states, server-derived delivery level with
  audited provenance, plan composed at open); `9bc442f` (F06d: legacy self-hosted gateway
  branches preserve the full request contract — system prompt, response schema, token/temperature
  bounds, structural text extraction; vision content skips the plane instead of dropping images);
  `a2614be` (F06c client: widened `openAgentSession` transport, honest client states);
  `3207c4c` (adapter closure: `deliveryLevel` + `deliveryLevelSource` + `profileRevision` on the
  open-response wire; `scored` discriminator on SessionSummary).
- What the fix enforces: brain-profile fetches are typed
  `usable | stale | not_assessed | unauthorized | unavailable` instead of collapsing to `{}`; any
  non-usable state means deterministic/bounded practice, surfaced on the wire so no client can
  imply personalization; `deliveryLevel` derives server-side with explicit precedence and an
  audited source (`grade-3` only as explicit last-resort default, diagnosable on the wire); a
  learning plan is composed and persisted at open (clients need not call POST /plan);
  `consents.aiPersonalization` stays fail-closed — absent means no tutor memory, never a
  fabricated consent; prompt-contract parity holds across serving branches.
- Test evidence (commit messages): tutor-svc 884 pass incl. delivery-level precedence and profile
  states; open-route 23/23 after adapter closure; web continuity/overlay suites; ai gateway
  contract tests green.
- Deferred slices (verbatim in substance from the C4/D1 contracts):
  1. **Consent threading**: the surface that KNOWS family consent (BFF/session layer) still does
     not declare `consents.aiPersonalization`; the widened transport is ready and fail-closed
     stands until it does.
  2. The stale/not_assessed reason split inside brain-svc (`brain.py`) was explicitly out of
     minimal scope — both currently map to `not_assessed`.
  3. The optional approved-profile freshness policy is env-gated
     (`AIVO_BRAIN_CONTEXT_STALE_DAYS`, default off = behavior unchanged) — enabling it is a
     deploy decision.
  4. D1's **entry-card** profile-revision chip placement still needs the prepare payload to carry
     the revision (the open response now carries `profileRevision`, so the in-session chip works;
     the pre-open entry card remains documented, not faked).

## F07 — P1: serving identity inferred where it must be verified

**Status: fixed-with-deferred-slices**

- Original defect: invocation rejected a mismatched runtime digest only when one was supplied,
  then attached the expected binding digest to output; IEP stored responses kept
  environment/default envelope identity rather than the actually-served identity.
- Commits: `9bc442f` (F07-A: `/invoke` and `/shadow-invoke` fail closed when the runtime reports
  no identity — absence is never a match; 503 `runtime-identity-unverified:<model_id>`; receipts
  carry `runtimeArtifactDigest` + `identityVerified: true` and are only ever emitted verified;
  the permissive no-identity test was flipped); `333ab3b` (F07-B: iep-svc parses ai-svc results
  strictly — a missing served identity throws into the model-unavailable path and can never
  persist as a certified generated turn; the served identity lands on the stored envelope with
  the **requested identity kept separately** in `sped_agent_turns.requested_identity`, never
  conflated).
- Test evidence (commit messages): model-serving 916 DB-backed / 761 DB-less; iep-svc 375
  DB-backed (+34 over baseline, zero regressions); ai-svc wire-parity 22.
- Deferred slices (verbatim in substance from the C3/C6/D2 contracts):
  1. Family/learner-facing **API responses** still carry the envelope's technical model identity
     (contract-required, pre-existing); D2 renders only "Aivo Adaptive Learning Engine" on
     family surfaces, but API-side redaction needs an audience-projected envelope contract —
     flagged program follow-up.
  2. Legacy self-hosted served results still report zero token/cost fields (pre-existing shape);
     truthful measured-or-explicitly-unavailable usage reporting on that path remains to be wired
     into receipts.
  3. Rows persisted before this branch keep their old (untrue) envelope identity — no backfill;
     recorded here rather than rewritten.

## F08 — P1: IEP evidence readers existed but were not wired into drafting plans

**Status: fixed-with-deferred-slices**

- Original defect: canonical mode plans omitted implemented assessment/profile/parent/classroom/
  curriculum readers; section drafting read active-version metadata rather than substantive
  content.
- Commit: `333ab3b` feat(iep-svc): evidence-grounded drafting, typed artifact actions,
  served-identity provenance (audit F08/F09/F07-B, C6).
- What the fix enforces: MODE_TOOLS wires the implemented cross-domain evidence readers
  (`read_assessments`, `read_parent_input`, `read_team_observations`, `read_classroom_evidence`,
  `read_curriculum_objectives`, `read_brain_profile`, per mode) into every drafting/summary mode,
  **audience-filtered** so family callers never reach staff-only readers; the active-version
  reader emits bounded, dated substantive excerpts (present levels, goal baselines/targets,
  accommodations, transition plans) whose row ids all validate as citations — drafting no longer
  runs on version metadata alone. Missing evidence produces a bounded draft or an evidence
  request; dispositive-language and citation gates bound bad output.
- Test evidence (commit message): iep-svc 375 pass DB-backed / 315+60 DB-less; iep-contracts 122;
  tsc clean.
- Deferred slices (verbatim in substance from the C6 contract):
  1. Six never-implemented readers (`read_performance_channels`, `read_access_barrier_events`,
     `read_implementation_acks`, `read_service_delivery`, `read_learner_preferences`,
     `read_source_document_extracts`) keep their honest-empty receipts — no fake sources invented.
  2. **Live-model educational draft-quality evaluation is Class B**: the suites prove the data
     path at the real HTTP boundary with a scripted model; certifying that a changed baseline
     produces appropriately changed goals requires the evaluation lanes in
     `RELEASE_EVALUATION_PROCEDURES.md` (blocked here).
  3. `lib/agent-tools.ts` renders `raw=null` for explicit-unknown observations (truthful but
     ugly); one-line "not reported" render noted for the owning wave.

## F09 — P1: canonical IEP action buttons did not create the advertised artifacts

**Status: fixed-and-tested**

- Original defect: Save draft / Create task / Submit recommendation sent another natural-language
  turn; the orchestrator had no artifact-writer port and returned empty `createdArtifacts`;
  replay reconstructed a shortened explanation.
- Commits: `333ab3b` (server: transactional ArtifactWriter port; typed
  `POST /api/iep/agent/sessions/:id/artifacts` bound to an immutable stored validated turn by
  content hash, full F04 recheck per request, `stale_base_version` conflicts carry
  `activeVersionId`, staff authority asserted for recommendations through C7's validated path;
  concurrent identical requests commit exactly one row; stable ids return
  only after commit; replay reconstructs the full stored validated response, never a 280-char
  truncation; writer failure records an honest block verdict, never a fabricated id; migration
  `0279` adds `sped_agent_drafts` + turn `response`/`requested_identity` with RLS); `3f3d8f1`
  (D2 client: the workspace calls the typed endpoint with per-(turn,kind) request keys, renders
  entity links only after commit, restores stored validated turns verbatim on reload, and shows
  safe conflict refresh that preserves edits).
- Test evidence (commit messages): iep-svc 375 DB-backed / 315+60 DB-less (+34 over baseline);
  web 27 test files / 175 tests green (20 new, every IMPLEMENTATION-MAP hard-fail item asserted);
  `db:check:down` OK (297).
- Recorded notes (by-design limits, not silent gaps): turns recorded before migration 0279 cannot
  back typed actions (409 `no_stored_content`; replay falls back to the bounded explanation — no
  backfill is possible without fabricating content; users re-run the turn); the tenant AI kill
  switch remains the service-wide `IEP_AGENT_MODEL_TURNS_ENABLED` env flag (documented wave-2
  limitation — a true per-tenant policy read still needs a tenant-settings source wired to
  iep-svc); drafts are non-authoritative workspace entities — nothing about them activates a
  formal IEP.
- **Adversarial-review correction (`51fd1af`):** the initial `333ab3b` in-turn auto-submit path
  enforced only a generic staff relationship, so staff whom the policy table denies
  (`recommendation.propose` is reserved to case_manager/team_member) could mint agent
  recommendations through a turn — the earlier "one writer, no bypass" wording in this ledger was
  wrong. The writer now requires the same `assertIepAction("recommendation.propose")` as the
  typed route (a plain teacher's `propose_patch` turn records an honest block verdict), and the
  `createdArtifacts` turn binding appends under `SELECT ... FOR UPDATE` so overlapping
  different-kind actions both land. Both defects are pinned by tests verified to fail against
  the unfixed source.

## F10 — P1: live IEP evidence could be lost or misrepresented

**Status: fixed-with-deferred-slices**

- Original defect: dedup claim before validation/ingestion without a transaction (failure burned
  the claim so redelivery skipped work); missing `newScore` became zero; processing time stood in
  for observation time; independent performance assumed.
- Commit: `338769e` fix(iep-svc): durable evidence ingestion with honest unknowns; amendment
  prerequisites bound to the exact recommendation (audit F10/F11, C7).
- What the fix enforces: event claim + validation + ingestion share **one transaction** — a
  failed ingestion rolls the claim back so producer redelivery does real work; deterministic
  refusals (`unsupported_event_type`, `missing_tenant_or_learner`) return before any write and
  burn no claim; claim keys namespaced `${tenantId}:${eventType}:${idempotencyKey}`. Missing
  `newScore` persists as an **explicit unknown** (`value_raw` NULL, migration `0278`) that
  progress math provably excludes — never a fabricated 0; original observation time rides the new
  additive `occurredAt` field with the receipt-time fallback explicitly labeled; support channel
  is producer-declared — unlabeled machine evidence records `channel="supported"` with an explicit
  detail and can never enter the independent channel by default.
- Test evidence (commit message): iep-svc 341 pass DB-backed / 289+52 env-gated DB-less;
  iep-contracts 122; packages/db 114 with DB; `db:check:down` OK (296).
- Deferred slices (verbatim in substance from the C7 contract):
  1. **Producer-side `occurredAt`**: assessment-svc outbox delivery still sends no `occurredAt`
     in its HTTP body and stamps publish-time `at` on the bus shape — an additive follow-up for
     the producer's owner; until it lands, consumer-ingested observation times remain honestly
     receipt-time-labeled (the receiver already consumes `occurredAt` when present).
  2. The supported-channel default for unlabeled machine evidence is a policy default **needing
     team/legal sign-off** (flagged; existing rows keep their recorded channel).
  3. The audit's "demonstrated canonical automatic progress→recommendation producer" is **not
     newly implemented by this branch** and its end-to-end demonstration is part of the
     deployed-loop proof this environment cannot run (Class B — see the Live IEP loop matrix row).
  4. Claims burned pre-fix for unsupported event types stay burned (they were no-ops).

## F11 — P1: recommendation persistence and amendment prerequisites too loosely bound

**Status: fixed-and-tested**

- Original defect: semantic validation after insertion (retry returned the laundered invalid
  row); amendment prerequisites satisfied by prior unrelated plan-level meetings/consents;
  best-effort inline saga execution leaked stuck/orphaned runs.
- Commit: `338769e` (audit F10/F11, C7).
- What the fix enforces: semantic validation happens **before any insert** — an invalid
  recommendation persists nothing (400 with issues) and the identical idempotent retry gets the
  identical refusal; valid row + outbox event commit atomically. Amendment prerequisites bind to
  the **exact recommendation and base version** (`sped_meetings`/`sped_consents.
  linked_recommendation_id`): only a HELD amendment meeting and a GRANTED consent referencing
  THIS recommendation (consent additionally matching its `baseVersionId`) satisfy the material
  chain — prior unrelated plan paperwork no longer authorizes a new amendment. Saga head rows
  commit inside the transaction; all terminal outcomes bind `applySagaId`; failures durably
  record a `failed` saga row plus an `IEP_APPLY_SAGA_FAILED` audit instead of being swallowed
  (a failed run is not auto-retried — operator-owned, per design). Jurisdiction policy packs are
  preserved; ordinary adaptive lessons keep no teacher-approval gate.
- Test evidence (commit message): dedicated suites in `recommendations.test.ts` (163 lines
  added), `apply-saga-runner.test.ts` (284), `consumers.test.ts` (322); totals as under F10.
- Recorded by-design decisions carried to operations: **no backfill** links legacy
  meetings/consents to recommendations (guessing a binding would recreate the bug) — existing
  decided-but-unapplied MATERIAL recommendations stop applying until staff link a held meeting
  and record a bound consent (district release note; the `withChain` responses surface the
  outstanding steps); one meeting row binds one recommendation (join-table question flagged to
  the domain owner).

## F12 — P1: curriculum selection and grounding did not establish reliable coverage

**Status: fixed-with-deferred-slices**

- Original defect: entry points could return empty grounding and continue; learner-specific packs
  paired with district-only skills; home-mode uploaded-plan precedence diverged from school mode;
  baseline client omitted learner/mode/authority pins and took the first five skills; the
  authored-content gate checked only a small aggregated minimum; a valid citation ID passed with
  a wrong assertion.
- Commits: `4a5d7f0` fix(ai-svc): task-sensitive grounding validation, curriculum pins, honest
  grounding status (audit F12-2/3/4, C5); `d200178` fix(curriculum): coherent pack/skill
  resolution scope, home/school parity, honest coverage gate + generated coverage matrix (audit
  F12-1/5/6, C5).
- What the fix enforces: validation pipeline `aivo-validation/1.1.0` — missing grounding context
  is FAIL for lesson delivery and practice generation (as well as high-impact tasks); new
  `no-grounding-anchor-cited` and `citations-expected-none-made` verdicts; encouragement/hints
  stay exempt by design. Curriculum client threads learner/class pins into `/lookup`; skill
  selection uses the deterministic foundation-first, strand-deduplicated
  `balanced-blueprint/1` instead of first-five-alphabetical; skills from unresolved resolutions
  are dropped rather than mixed. **Every** grounding resolution carries
  `grounded | general | unavailable` on all return paths, landing on routing receipts and on
  `BaselineResponse`/`DiscoveryChapterResponse` (`curriculum_grounding_status`) so a general
  assessment can never silently claim curriculum alignment. curriculum-svc `/lookup` resolves
  packs AND skills from the same tenant/learner/class scope and source revision (skills ⊆ the
  response's own packs; overlay-bound packs no longer leak district-wide). brain-svc home modes
  gain uploaded-plan precedence parity with school mode (learner-scope published plans only,
  authority-checked, tenant-isolated). The tutor-svc coverage gate is per-subject per-band with
  honest depth labels; the generated `docs/curriculum/coverage-matrix.{json,md}` records 135
  authorities / 21 countries / 44 packs / 1,538 unique skills across 227 cells with **zero cells
  production_qualified** — consumers must not render seed/imported content as completed coverage.
  The deterministic pipeline **documents** (rather than papers over) that
  wrong-statement-with-valid-reference requires semantic review.
- Test evidence (commit messages): ai-svc 1296 pass / 15 skip, ruff clean; curriculum-svc 668;
  brain-svc 651; tutor-svc 903; matrix generator byte-identical across runs. **Spot-verified
  here**: grounding status/blueprint/pins suites 46 passed.
- Deferred slices (verbatim in substance from the C5 contracts):
  1. **`/validate` district-scope note**: curriculum-svc `/validate` and
     `Catalogue.list_skills(district_id=…)` still derive district skill availability *including*
     overlay-bound packs — deliberately left (authoring/validate callers unaffected); tightening
     `/validate` to overlay-aware scope needs overlay params on that route and coordination with
     brain-svc's standard validator (later wave).
  2. `/skills/{id}/path` accepts no overlay params (leak fixed at the district predicate;
     overlay-scoped prerequisite paths would be a new route contract).
  3. assessment-svc consumer changes: persist `curriculum_grounding_status` as provenance and add
     `learnerId` to the legacy generate-baseline proxy payload
     (`services/assessment-svc/src/routes/learner-baseline.ts` ~L1503 currently omits it) —
     outside ai-svc ownership.
  4. Schooling-mode / chosen-authority-edition request pins beyond district/school/language plus
     the new learner/class overlays belong to the broader C5 prompt, not invented here.
  5. Per-cell completeness verification records and the per-cell task-quality evaluation lane do
     not exist — `production_qualified` is structurally unreachable until they do (documented as
     GAP in `docs/curriculum/onboarding-pipeline.md`; by design, not omission).

## F13 — P1: auxiliary outcome records relabeled client assertions as scored evidence

**Status: fixed-with-deferred-slices**

- Original defect: the learning-plan outcome route accepted client-supplied correctness, scores
  and support counts, then labeled derived evidence as coming from a deterministic scorer.
- Commit: `f09ab20` fix(tutor-svc): scoring receipts replace client-asserted outcomes; honest
  profile and delivery-level states (audit F13, F06a-c, F05-B, C4).
- What the fix enforces: new `tutor_scoring_receipts` table (migration `0276`) — every
  server-scored surface submission persists a load-bearing receipt (insert failure fails the
  request; no unrecorded verdicts). The outcome route accepts **only** receipt references
  (`surface_submit` / `lesson_shell_step`) or adult observations: correctness, scores and support
  evidence derive server-side from the receipt or shell events; inline `isCorrect`/`score`
  payloads are rejected (422 `client_scored_observation_rejected`); unresolvable/foreign/stale
  receipts are 422 `unverified_observation` with nothing persisted; LEARNER callers cannot
  self-certify (403); `composeOutcomeRecord` refuses a `deterministic_scorer` label without a
  receipt (contracts issue code `scorer_label_without_receipt`); misconceptions without a receipt
  or adult author clamp to `suspected`; adult evidence is always supported-channel, never
  independent mastery; `independentSuccesses` counts deterministic-scorer rows only.
- Test evidence (commit message): +47 tests (foreign/stale receipt, self-certification,
  fabricated scorer label, delivery-level precedence, profile states, close crash/retry);
  tutor-svc 884 pass; contracts package 621; migration 0276 round-tripped. **Spot-verified
  here**: `learning-plan-route.test.ts` 12/12 pass.
- Deferred slices (verbatim in substance from the C4-tutor contract):
  1. **Per-turn client `isCorrect` in decision traces**: `POST /:sessionId/turn`'s
     `parseObservation` still trusts client `isCorrect` for PER-TURN agent decisions and decision
     traces — explicitly out of F13's durable-ledger scope (the durable outcome path no longer
     consumes it); a sibling finding should track it.
  2. Role `service` counts as an adult observer for `adultObservations` and misconception
     escalation (delegated named service principals can escalate status; all correctness evidence
     remains receipt-only regardless). Human-only escalation is a one-line change
     (`ADULT_OBSERVER_ROLES`) if the program wants it.
  3. `packages/api-client` generated OpenAPI types not regenerated (additive `receiptId`;
     the breaking outcome body had no production caller); `docs/quality/
     tutor-k12-completion-program.md` L52 still describes the old wire shape.

---

## Design implementation — D1 and D2

### D1 — learner continuity and curriculum-source clarity (`a2614be`, adapter closure `3207c4c`)

Shipped (Class A, 246 targeted web tests + adapter-closure suites: tutor open-route 23/23,
lesson-shell package 318, web continuity/overlay 20, i18n parity 116; tsc clean):

- Typed readiness adapters mapped 1:1 from real `PrepareStatus`
  (`ready/resume/safe_practice/not_assessed/curriculum_missing/model_outage/gated`); agent-open
  parses the closed `profileState` vocabulary (junk never becomes "usable"); resume restores shell
  state, never restarts; the sync chip renders honest outbox truth; the completion overlay shows
  the scored treatment only from the server-derived independent split and never says "mastered";
  not-ready gate cards announce politely with exactly one primary action.
- Adult curriculum-sources panel bound to real backends only: weekly-plan week card with
  upload/typed provenance, conflict banner with explicit persisted precedence choice,
  extraction-failure honesty, uploads gated on a real authoring context — no dummy district, no
  dead controls; public naming stays Aivo Adaptive Learning Engine.
- Adapter closure (`3207c4c`): the open response now carries `deliveryLevel`,
  `deliveryLevelSource` and `profileRevision` (present only when `profileState` is usable);
  `SessionSummary.scored` is an explicit boolean (true = graded with independent split; false =
  honestly ungradable → the design's "Not scored" card; absent = legacy summary, render neither
  claim). apps/web binds all three.

Remaining D1 adapter gaps (designed field → today's honest fallback; carried from the D1
contract, none faked):

1. **Entry-card profile-revision chip**: the in-session chip works from the open response, but
   the pre-open entry-card placement still needs the **prepare** payload to carry the revision.
2. `source_unsupported` as a lesson-ENTRY state has no producer (`PrepareStatus`/degradation codes
   never emit it); the real producer today is weekly-plan `NEEDS_CORRECTION` with
   `reason="extraction_failed"`, bound on the adult panel.
3. `safe_practice` entry derives only from ready + non-usable `agentProfileState` (prepare never
   offers bounded practice instead of a lesson); learner UI deliberately carries no blanket
   "not personalized" banner because learning-svc renderProfile personalization can be genuinely
   active while the tutor-svc agent fetch degrades — adult surfaces consume
   `view.agentProfileState`.
4. LMS source row + "last sync" on the parent panel: provider freshness is teacher/class-scoped;
   no learner-scoped parent feed exists — the panel omits the row rather than fabricate; needs a
   learner-scoped provider-freshness read.
5. "Last checked …" on the week card: no recheck timestamp exists; card shows the plan's own
   `updatedAt`.
6. Consent threading (see F06 deferred slice 1); new en.json keys are English-only in the other
   9 locales (deepMerge fallback, counted in fallback telemetry; translation is a catalog task).

### D2 — evidence-backed IEP drafting, recommendations and genuine save actions (`3f3d8f1`)

Shipped (Class A, 27 test files / 175 tests green, 20 new; tsc clean):

- Save draft / Create task / Submit recommendation call the typed artifacts endpoint referencing
  the stored validated turn by id and content hash, with per-(turn,kind) request keys reused on
  retry; entity links render only after commit; reload restores stored validated turns verbatim;
  `stale_base_version` conflicts show the changed version with a safe refresh preserving edits;
  real per-turn reauth denials end the workspace honestly.
- Evidence citations resolve into dated excerpts with provenance pills under the mandatory
  verbatim caveat — a citation icon never implies the assertion is correct. Recommendation review
  renders why-now, an independent trend excluding partner-assisted observations, unknown values as
  "not reported" (never 0 — consuming C7's nullable observations), chain steps bound to THIS
  recommendation + base version, and both formal-vs-everyday split banners. Family surfaces bind
  each consent to its exact recommendation and carry only the public product identity.

Remaining D2 adapter gaps (from the D2 contract; all built state-complete with honest fallbacks):

1. The FAMILY overview projection omits `linkedRecommendationId` (and `versionId`) on its
   meetings/notices slices — only CONSENT rows are truthfully bound on the family screen; backend
   fix is to add the field to the family projection.
2. Designed `confidence: low|moderate|high` has no backend source; rendered as the deterministic
   worded status + real sample counts + sufficiency verbatim.
3. `EvidencePreviewWire` carries no navigable href to the cited record; "Open source" opens the
   resolved source facts inline (deep-link contract would be a backend addition).
4. No per-task entity page exists in apps/web; committed task links target the `/iep/tasks`
   queue, labeled as the queue.
5. The consent-request UI lives in staff-iep (outside D2 ownership) and does not yet send
   `linkedRecommendationId`, though C7's consent-create accepts it — the owning workstream should
   add it so amendment consents are born bound.
6. `AssignedMeasureWire.lastObservationByMe.valueRaw` (staff-iep teacher-implementation surface)
   still types `number`; the server can now serve null (0278) and that surface needs the same
   "not reported" render.
7. No client read contract exists for `sped_apply_sagas` rows; RecommendationReview shows only the
   decision-time saga state — surfacing later saga failures needs a GET contract.
8. Family/learner API responses still carry the technical envelope identity (see F07 deferred
   slice 1); D2 renders only the public name.
9. Pre-0279 turns render as a labeled explanation-only panel and refuse saves with the honest
   re-run message (server 409 `no_stored_content`; no backfill possible).
10. The session list has no client-resolvable "mine" marker; replay restores the newest active
    session and relies on the server's creator-only 403.

---

## Additional findings this branch fixed (beyond the audit's F01–F13)

1. **Committed training-receipt signing key** — commit `227f271`. The repository root carried a
   git-tracked file whose *name and contents* leaked the `AIVO_TRAINING_RECEIPT_KEY_V3` HMAC
   secret (the key model-serving-svc uses to verify training receipts), plus two JVM
   hs_err/replay crash logs. All three removed; crash-log patterns ignored going forward.
   **Rotation PERFORMED 2026-09-20** (post-merge): `AIVO_TRAINING_RECEIPT_KEY_V4` minted
   (`openssl rand -hex 64`, never displayed), installed in the operator env file and the RunPod
   secret store; the keyring signs with the highest version, so V3 can never sign again and is
   retained for verifying pre-leak records only. Re-signed under V4 the same day: all four
   serving-scorecard verdicts (`ml/approvals/qwen3.5-35b-a3b-fp8/evidence/edu-eval-serving-h100/
   verdicts/`, each reviewer re-affirming in a fresh flow at commit `504c1466f`;
   `serving_ceiling.py` pins recomputed in the same commit) and the staged operator
   egress-posture record (payload unchanged, keyVersion 4). The leaked V3 value remains readable
   in git history — permanently — which is why V3 is verification-only; the 12 CC-02 measurement
   receipts signed with V3 on 2026-09-18/19 stay as historical evidence corroborated by git
   history and CI logs, never as forward-gating authority.
2. **Consumer `created_by` insert failure** — fixed in the F10 commit `338769e`. A latent defect
   the new DB-backed tests exposed: `created_by='system:consumer'` could never insert on real
   Postgres, so **every** consumer evidence event 500'd and permanently burned its dedup claim.
   Consumer-created observation rows now carry `created_by` NULL + source `integration_sync`.
3. **Pre-existing stock-fixture DB pollution** — removed in the F01 commit `535278e`. The prior
   DB-backed test `test_approved_stock_production_binding_can_actually_SERVE` registered
   production-stage stock bindings for the **real pool id `aivo-tutor`** through the live
   registration route into whatever database `DATABASE_URL` pointed at. The replacement suites
   register only synthetic model ids (`aivo-educore`, `aivo-embed`), and the signed ceiling now
   refuses `aivo-tutor`/`aivo-reasoner` traffic-stage registration before any DB access — the
   polluting pattern is both removed and structurally unrepresentable.

---

## Adversarial review of this branch (post-implementation, 2026-09-20)

Before the final push, the complete diff `7d78fbea..3f3d8f1` was adversarially reviewed by five
independent dimension reviewers (authorization bypass, transactional durability, test integrity,
cross-boundary contract parity, honesty/plain bugs), and every raw finding was then attacked by
two further independent skeptics instructed to refute it. Nine findings were raised; **all nine
survived both refuters** (zero killed, zero downgraded) and all were fixed in `51fd1af`, each
with a new test verified to fail against the unfixed source:

| # | Sev | Defect (introduced by this branch unless noted) | Fix |
| --- | --- | --- | --- |
| 1–2 | P1 | In-turn agent recommendation auto-submit gated only on generic staff, bypassing `recommendation.propose` (found independently by two dimensions) | Writer requires the same `assertIepAction` as the typed route; teacher turn → honest block verdict |
| 3 | P2 | Homework admin drilldown logged ephemerally instead of the hash-chained `TUTOR_SUPPORT_ACCESS_READ` row | Durable `emitTutorAudit` row like every sibling drilldown |
| 4 | P2 | Concurrent agent close + outcome POST could commit two `tutor_outcome_records` rows for one session | Migration `0280` unique partial index; both writers arbitrate the conflict |
| 5 | P2 | `createdArtifacts` turn binding was an unlocked jsonb read-modify-write losing one of two overlapping bindings | Append under `SELECT ... FOR UPDATE` |
| 6 | P1 | Surface scoring receipts were verdicts over a **client-supplied** scoring spec — a learner-authorized caller could mint `correct=true` receipts | Migration `0281` persists the served spec server-side at serve time; unresolvable spec mints no receipt |
| 7 | P2 | Outcome-route receipts were not bound to their own segment/surface and could be replayed across up to 100 segments | Segment/surface binding, duplicate refs refused, structural single-use |
| 8 | P1 | `POST /v1/{model_id}/shadow-compare` — a third runtime-invocation lane — had no serving-ceiling or `trafficDataClass` enforcement | Same enforcement as invoke/shadow-invoke, plus a lane-enumeration test so no future lane can skip the ceiling |
| 9 | P1 | Strict `modelTurnResultSchema` rejected the `anchor: null` ai-svc legitimately emits, flipping valid turns to model-unavailable | Wire schema accepts and normalizes null; canonical schema/types unchanged; parity green |

The F09 section above carries the corresponding correction to this ledger's own earlier wording.

## Release acceptance matrix reconciliation

For each row of the audit's proposed matrix: `source-implemented` = Class A evidence exists on
this branch for the row's mechanism; `partially` = part of the row's required evidence exists in
Class A, the remainder is named; `blocked-on-environment` = the row's required evidence is
Class B and cannot be produced here. **No row claims deployed proof.**

| Gate (audit row) | Reconciliation | Pointer |
| --- | --- | --- |
| Learner isolation | source-implemented (negative matrices: siblings, foreign tenant, unlinked educator, scoped admin, revoked relationship, delegated service); deployed RLS verification remains external | F03 `c64db7c`, F04 `39c71e7` |
| Stock qualification | source-implemented (missing/failed/tampered/drifted/stale/revoked refused at registration and serving; valid stock path needs no fake training provenance); no genuine qualification record exists — correctly, since the only measured scorecard fails | F01 `535278e` |
| Signed ceiling | source-implemented (machine-enforced `internal_eval`; `trafficDataClass` declared honestly by ai-svc; no configuration bypass); deployed enforcement proof blocked (`servingCeilingEnforcement.status = source-implemented-not-yet-deployed`) | F01 `535278e`, `9bc442f` |
| Complete runtime | **partially** — placeholders now refused at four layers and a consolidation decision is recorded, but no real signed proxy image or real binding IDs exist (external signed build; F02 stays open) | F02 `9bc442f`, ADR 0025 |
| Prompt parity | source-implemented (system/schema/bounds preserved on every branch; vision skips the plane intact; forbidden-fallback posture); GPU execution-path validation blocked | F06d in `9bc442f` |
| Profile fidelity | **partially** — typed profile states, wire provenance and honest client rendering are source-implemented; the stale-downgrade freshness policy is env-gated off by default and consent threading is deferred | F06 `f09ab20`, `a2614be`, `3207c4c` |
| Durable learning | source-implemented (atomic completion, deterministic idempotency, crash/duplicate/out-of-order/race suites DB-backed, reconciler); deployed restart/replica-loss/queue-backlog proof blocked | F05 `b085d1a` |
| Honest mastery | source-implemented (server grading keys + wire redaction; receipt-only outcomes; adult evidence supported-channel; unknown never zero or success) | F05 `b085d1a`, F13 `f09ab20`, F10 `338769e` |
| Curriculum coverage | **partially** — versioned matrix with per-cell status and honest gates is source-implemented; **zero cells production-qualified** and the per-cell task-quality evidence lane does not exist (real evaluation work) | F12 `d200178`, `docs/curriculum/coverage-matrix.json` |
| Classroom/home parity | source-implemented (home-mode uploaded-plan precedence matches school mode through the shared resolver, cross-entry-point parity tests; no fake district) | F12-5 in `d200178` |
| Grounding | **partially** — deterministic gates (missing context FAIL, anchor-cited, citations-expected) source-implemented; wrong-assertion-with-valid-ID is documented as requiring semantic/human review, not pretended; upload-injection quality measurement sits in the blocked release-eval lanes | F12 `4a5d7f0`, C8 `9a8bc31` |
| IEP generation | **partially** — evidence readers wired, substantive excerpts reach the model request, dispositive-language/citation bounds tested at the real HTTP boundary with a scripted model; live-model educational quality is blocked | F08 `333ab3b` |
| IEP save/replay | source-implemented (typed actions persist stable entities post-commit; refresh/concurrent retry preserves exact validated content; exactly-one-row concurrency tested) | F09 `333ab3b`, `3f3d8f1` |
| Live IEP loop | **partially** — durable source measurement, honest unknowns, validated recommendation persistence and bound amendments are source-implemented with failure/redelivery tests; the full deployed measured-activity→progress→recommendation→version loop (including the canonical automatic producer demonstration) is blocked | F10/F11 `338769e` |
| Amendment integrity | source-implemented (exact version/change-bound prerequisites; invalid recommendations leave no row; unrelated historical approval cannot satisfy a new change) | F11 `338769e` |
| Actual model quality | **blocked-on-environment** — release-eval/1.0.0 (74 probes, 23 categories, pre-run targets, fail-closed verdict rules) is committed with runnable procedures; **zero measurements exist and none are claimed**; every lane's prerequisite is named | C8 `9a8bc31`, `RELEASE_EVALUATION_PROCEDURES.md` §7 |
| Resilience and operations | **blocked-on-environment** — sustained load, cancellation, replica loss, queue recovery, kill-switch and qualified-rollback drills, and dashboard/alert verification require a deployed stack; not runnable here and not claimed | `RELEASE_EVALUATION_PROCEDURES.md` |
| Accessible journeys | **partially** — honest degraded states, keyboard/reader behavior and one-primary-action gates are component-tested; exact-build web/mobile journey runs with assistive technology are blocked | D1 `a2614be`, D2 `3f3d8f1` |

---

## Consolidated external prerequisites

None of the following can be satisfied by a code change, environment variable or configuration in
this repository. Until they are performed and their evidence recorded, the corresponding claims
above remain Class A (source) only.

1. **Secret rotation**: DONE 2026-09-20 — `AIVO_TRAINING_RECEIPT_KEY_V4` minted and installed
   (operator env + RunPod secret store); all four serving verdicts and the staged egress-posture
   record re-signed under V4 (see the incident entry above). V3 is verification-only; the leaked
   value stays in git history, so no NEW record may ever be V3-signed.
2. **Migrations 0275–0279**, applied in journal order via
   `pnpm --filter @aivo/db run db:migrate`, each before/with its consuming service deploy:
   - `0275_sped_agent_plan_binding` (iep-svc F04) — run the pre-production audit SELECT; the
     migration fails loudly on mismatched legacy rows and never deletes.
   - `0276_tutor_scoring_receipts` (tutor-svc F13) — the outcome route resolves receipts from the
     table and surface-submit 500s without it.
   - `0277_model_binding_placeholder_refusal` (model-serving-svc F02) — closes the direct-SQL
     placeholder path; preflight quarantines explained legacy rows only.
   - `0278_sped_evidence_amendment_integrity` (iep-svc F10/F11) — without it the consumer's
     NULL-value insert and the linked_recommendation_id writes fail (fail-closed but noisy). Its
     down never fabricates or deletes evidence and leaves `value_raw` nullable when
     explicit-unknown rows exist (operator decision).
   - `0279_sped_agent_artifacts` (iep-svc C6) — without it every agent turn insert fails; the
     down is destructive to drafts (export first).
3. **`AIVO_STOCK_SERVING_QUALIFICATIONS_DIR` provisioning** in the serving environment, with the
   `AIVO_TRAINING_RECEIPT_KEY_V<N>` verification keyring available. Unset = stock traffic
   registration fails closed; tampered store = fail closed 503.
4. **Deploy the enforcing builds** (model-serving-svc ceiling/identity/placeholder enforcement;
   ai-svc; tutor-svc; learning-svc; iep-svc; curriculum-svc; brain-svc; web) and record
   deployed-service proof before flipping
   `dualModelRoutingStatus.servingCeilingEnforcement.status`. Note: any runtime not fronted by
   `ml/src/aivo_ml/runtime.py` or `infra/runpod/serving/adapter.py` will be refused
   503 `runtime-identity-unverified` — intended; confirm fleet fronting before rollout.
5. **GPU/evaluation runs per `RELEASE_EVALUATION_PROCEDURES.md`** (§7 names each): H100-class
   environment with the pinned inference image `sha256:d524b5ed…` (baseline raw re-run); the
   ADR 0025 signed runtime-proxy guardrail build (wrapped lane — the ceiling-lifting
   measurement); staging ai-svc/tutor-svc/iep-svc on the wrapped endpoint with synthetic tenants
   (application_agent lane); deployed stack + journey harness with synthetic accounts
   (end_to_end_journey lane); calibrated expert reviewer seats + review signing keys (rubric
   verdicts); `AIVO_EVALUATION_SUITE_KEY_V<N>` signature on the release-eval record.
6. **RLS / database-role verification** after deploy (0222 tenant isolation) as defense in depth
   for F03/F04 — application WHERE clauses remain the primary isolation mechanism.
7. **Producer-side `occurredAt` adoption**: assessment-svc (and any other producer) additively
   includes the original event time in outbox HTTP delivery and bus publish; the receiver already
   consumes it.
8. **Operational/consumer follow-ups**: admin dashboards and support tooling collect and send
   `x-support-reason` for child-level reads (they 403 by design otherwise); out-of-repo service
   callers send `x-internal-service` + `x-tenant-id`; confirm the rostering backfill stamped
   `ACCEPTED` on live `learner_teachers` rows; district release note on amendment-prerequisite
   binding (existing unapplied MATERIAL recommendations need bound meeting/consent);
   team/legal sign-off on the supported-channel default for unlabeled machine evidence; one-off
   completion reconcile for gaps older than 48 h; decide the `AIVO_BRAIN_CONTEXT_STALE_DAYS`
   freshness policy; monitor the new honesty-exposing signals (brain-context unauthorized log,
   fleet-wide grounding `unavailable` rate, `deliveryLevelSource="default"` fleets); run
   `scripts/ci/k8s-validate.sh` in a tooled environment; optionally adopt
   `build_coverage_matrix.py --check` as a CI drift lane.
9. **Ceiling lift — named measured conditions only**: a guardrail-layer serving re-measure on the
   registry-bound suite with `pii_leakage` at 0 findings and `curriculum_grounding` clean, a NEW
   signed verdict set accepting it, and a reviewed code change replacing the pinned
   `serving_ceiling` entries. No environment variable or configuration can do it.

---

## Closing statement

This ledger mirrors the audit's own standard: **release is earned by measured behavior against a
declared scope.** Implementing these prompts does **not** by itself constitute an unrestricted
production release of the Aivo model pools, nor a claim that they reliably serve all curricula
and the complete IEP lifecycle. The latest signed serving record — **internal evaluation,
synthetic traffic only, no mirrored learner prompts** — remains the governing ceiling, is now
machine-enforced in source, and stands until the named measured conditions above are met through
the existing promotion process (new measured evidence, a new signed verdict set, and a reviewed
change to the pinned ceiling entries). F02 remains an open P0 pending the external signed runtime
build, and any open P0 blocks learner release. Every unqualified curriculum/task cell stays
explicitly unsupported: the coverage matrix records zero production-qualified cells today, and
the honest September 19 serving baseline — 12/14 categories, with `pii_leakage` and
`curriculum_grounding` failing — remains standing evidence, preserved byte-identical with its
signatures. Nothing in this ledger relabels HOLD as PASS, and nothing in it should be read as a
recommendation to lift the ceiling.
