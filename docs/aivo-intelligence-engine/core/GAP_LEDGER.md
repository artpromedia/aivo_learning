# Gap Ledger — Core Intelligence Plane

- **Audited base:** `AUDITED_BASE_SHA=11b3d51327b69b6fe4c3c1f0c952a90ff97e8278`
- **Companion:** `CURRENT_STATE_MATRIX.md` (what is real; do not reimplement)
- Status values: `open`, `in-progress`, `closed@<sha>`, `handoff` (product-lane
  ownership — recorded in `../parallel/claude-to-codex-impact.md`).

Every row was VERIFIED against source at the audited base — these are not
assumptions. Earlier gap claims not listed here were found already fixed in
main (the audit's explicit purpose; e.g. ADR 0012 step 2 approved-read
selectors, instruction-side revision pinning 0178/0184, teach-gate parity,
bank-insufficiency fail-closed states all EXIST and were wrongly presumed
missing by older documents).

## Closed this lane (with evidence)

| id | Gap | Status |
|---|---|---|
| GL-A0-1 | No shared machine-contract package; 4 subject vocabularies coexisted with no map; no readiness/error-envelope vocabulary anywhere | closed@ec0efa46+19ba2732 — `@aivo/aivo-intelligence-contracts@1.0.0` (19 contracts, JSON Schemas, fixtures, 76 tests) |
| GL-A1-1 | `GET /api/brain/{learner}/next-action` read the LATEST brain row — adaptation from unapproved revisions | closed@5e5ad15d — teach-gate filter + cold-start fallback + regression tests (325 brain-svc tests green) |
| GL-A7-1 | Next-skill decision invisible: no candidate set, no reason codes, no decision record, planner persistence returned void with no receipt | closed@1054fffe — `decideNextSkill` full record; `adaptive_next_action_decisions` (migration 0197 + reviewed down); receipts; learning-svc is the first contracts consumer |
| GL-A2-1 | Explainer event insert + ledger transition non-atomic; CAS result discarded; duplicates answered a stale ledger; `accepted` constant | closed@87da257c — one transaction, checked CAS with bounded reconciliation, current-ledger duplicates, `ledgerAdvanced` fact, concurrency tests |

## Workstream A1 — Brain consolidation (ADR 0012 completion)

| id | Verified gap | Status |
|---|---|---|
| GL-A1-2 | No consolidation flag anywhere; ADR 0012 step 3 unimplemented | closed@91d61307 — AIVO_BRAIN_CANONICAL_WRITES flag: family-svc workaround retires with an honest 410 naming the canonical writer; legacy uses logged + audited so the window is measurable |
| GL-A1-3 | No drift-reconciliation job or alert for the dual-write window | closed@91d61307 — consolidation.detect_drift classifies web-approved learners vs canonical store (missing_canonical/approval_mismatch/status_conflict); bounded-cadence sweep in the clone worker loop emits metrics + PII-free log; GET /internal/consolidation/drift (service-token, fail-closed) |
| GL-A1-4 | No backfill for legacy web lifecycle decisions | closed@91d61307 — POST /internal/consolidation/backfill (dry-run by default): recorded parent approvals flip the canonical status with web-row provenance in a consolidation_backfill snapshot (never profile content); missing canonical rows enqueue a real clone job through the real gates; declines against teachable rows are surfaced for humans, never automated |
| GL-A1-5 | Web-local Brain write path still live (`apps/web/src/server/services/brain/*` writes + approves a web-BFF-local row) | handoff (apps/web is product-lane) + open (canonical write API, core lane) |
| GL-A1-6 | family-svc brain-approval workaround still live | closed@91d61307 (core-lane half) — retirement lever shipped (410 behind AIVO_BRAIN_CANONICAL_WRITES + deprecation logging); flipping the flag awaits the product-lane direct brain-svc call (handoff noted in claude-to-codex-impact.md) |
| GL-A1-7 | `brain_clone_job_events.stage` never populated; no stage-annotated ledger | closed@731efee8 — worker emits StageId-annotated events for every milestone it genuinely performs (gathering_input, checking_evidence, creating_brain, review_approval); the 9 web-declared in-flight statuses stay unemitted by design (no progress theater — the ledger narrates real milestones) |
| GL-A1-8 | `generatorVersion`/`assessmentVersions` never written; no supersede-on-newer-evidence transition | closed@731efee8 — completion transitions stamp generator_version + the full evidence-pin set (incl. queued sourceSnapshotHash); the missing state-machine edge is implemented: existing brain + newer approved profile revision → rebuild_brain_from_new_evidence (profile-derived fields refreshed from new evidence, OBSERVED state preserved, born pending_parent_review, snapshot trigger rebuild_new_evidence, structural change record) instead of silently discarding new evidence |

## Workstream A2 — Explainer server/data hardening (remaining)

| id | Verified gap | Status |
|---|---|---|
| GL-A2-2 | Assignment freshness rewrite: no CAS, no revision history | closed@965dffd8 — version-CAS'd rewrite in one transaction with bounded reconcile-retry; the replaced revision is preserved as an append-only explainer_assignment_replaced history event |
| GL-A2-3 | Quota accounting was a global read-then-act count(*) race | closed@965dffd8 — lesson_explainer_daily_quota (migration 0199): atomic per-(day, tenant) upsert-increment reservation whose RETURNING value decides the grant; overshoot releases the never-consumed slot; tenants have independent pools; concurrency-proven in tests |
| GL-A2-4 | SHA-256 binding escape hatch (`unhashed:` sentinel) | closed@965dffd8 — a lesson served without a real content hash gets NO explainer (logged); exact binding is now unconditional |
| GL-A2-5 | Erasure surface missed explainer AND adaptive-plane learner rows | closed@965dffd8 — erase() now removes adaptive_lesson_plans, adaptive_mastery_evidence, adaptive_explainability_events, adaptive_next_action_decisions, access_barrier_events, lesson_explainer_events, serve receipts, and session assignments (session-id collected pre-delete); PII-free shared assets stay by design; DB test proves counts + absence |
| GL-A2-6 | No serve-decision receipts | closed@965dffd8 — lesson_explainer_serve_receipts (migration 0199): one durable receipt per serve decision for feature-enabled tenants (strategy, cacheHit, quotaDegraded, outcome incl. retired_cell/replaced_stale); kill-switch outcomes stay metric-only by design (no per-prepare rows for disabled tenants) |

## Workstream A3 — Privacy, purpose, lineage

| id | Verified gap | Status |
|---|---|---|
| GL-A3-1 | No purpose-based governance: consentType is unconstrained varchar(80); only enumerated vocabulary is 2 forwarded types in the web BFF | closed@34c686bf — contracts `./privacy`: the charter's six DATA_PURPOSES (closed vocabulary) + CONSENT_TYPE_PURPOSES map (unknown types authorize NOTHING — fail closed) + `PurposeGrant` schema/fixture/JSON-Schema artifact; data-governance-svc twin literals with artifact-parity test; consents.purpose column (migration 0202 + service chain 0003, reviewed downs); route 400s unknown purposes |
| GL-A3-2 | No effective periods / lawful basis / jurisdiction on any consent shape | closed@34c686bf — consents.effective_from/effective_until (migration 0202); `PurposeGrant.effectiveFrom/effectiveUntil/lawfulBasis/jurisdiction` with `isPurposeActive` gate; both consent stores enforce expiry in `current()` alongside revocation (expiry is NOT revocation — both gates apply); Postgres expiry test |
| GL-A3-3 | Three divergent consent stores (governance consents, users consent_records, speech_buddy_consents) unreconciled | closed@206e836a — the governance ledger is declared CANONICAL and consent-reconciliation.ts classifies every divergence (missing_canonical / state_conflict / orphaned — user-keyed rows resolved to learners, unresolvable rows are a finding not a filter; agreement counted, never listed; latest-ledger-state semantics); GET /api/internal/reports/consent-reconciliation (service-token, fail-closed 503 without DB, PII-free id samples bounded at 200); migration of legacy rows stays human-driven off this report (same posture as the A1-4 backfill); 3 tests incl. real three-store seed |
| GL-A3-4 | Audit receipts unsigned (sha256 chain only, no signer identity); DSAR erasure receipt is an unsigned jsonb blob | closed@a6b128bf — @aivo/security ./receipt-signing: HMAC-SHA256 over (alg, keyVersion, signer, signedAt, canonical-payload-hash) with a rotatable versioned keyring (AIVO_RECEIPT_SIGNING_KEY_V<N>) — a receipt cannot be altered, re-attributed or re-dated without the key; issue-list verification (timing-safe), fail-closed signing; DSAR erasure receipts now carry the signature block (unsigned only when no keyring, honestly null + loud log — DSAR fulfilment is legally time-bound); signAuditAnchor gives the sha256 chain the signer identity it lacked (anchoring a chain head now requires the key, not table access); 8 tests incl. rotation + tamper/re-attribution detection |
| GL-A3-5 | No pseudonymization primitive (research export uses positional P-numbers, unstable and tenant-unscoped) | closed@34c686bf — `@aivo/security` keyed pseudonyms: HMAC-SHA256 over NUL-separated (scope, subject), versioned rotatable keyring (AIVO_PSEUDONYM_KEY_V<N>), `p<v>_<hex16>` form, fail-closed (no key ⇒ error, never unkeyed ids); research-svc export adopts it — stable tenant-scoped participant ids, rows sorted (row order no longer mirrors insertion), district-admin exports tenant-scoped, 503 unavailable envelope when the keyring is absent; 13 unit + 4 DB-backed integration tests |
| GL-A3-6 | Legal hold modeled twice, incompletely; no legal-hold entity | closed@3675f1d2 — legal_holds entity (migration 0207 + reviewed down): scoped tenant/district/learner with custodian + matter provenance, explicit release lifecycle (released by whom, why — never silently disappears; single-shot release guarded by the WHERE clause), optional expiry; deletion workflow now takes holds from the SERVER (caller-asserted retentionHolds ignored — a requester could previously un-hold by omission) and RE-CHECKS at the irreversible hard-delete step (409 blocked_by_legal_hold for late-placed holds); place/release/list routes (release = platform_admin + mandatory reason), audited; retention under an active hold is the `legal-hold` DATA_PURPOSE; 5 new tests incl. Postgres roundtrip |
| GL-A3-7 | No membership-inference / inversion / memorization / poisoning test harness | closed@pending-a37 — privacy_harness.py runs the four charter-named attacks against a trained DKT checkpoint and reports MEASUREMENTS not verdicts: membership inference (loss-threshold attack AUC, members vs held-out), memorization (planted-canary NLL exposure vs identical unplanted controls), inversion probe (skill-presence recoverable from the final output vector, AUC), poisoning impact (label-flip on a target skill → measured prediction shift); versioned report envelope (harness + model versions) so runs stay comparable; the harness is an INSTRUMENT — its tests prove it DETECTS planted leakage (overfit > regularized membership AUC; planted canary cheaper than control; poison shifts the target down), never asserting a model 'is safe'; 5 tests (torch-gated, run in the mastery-svc DKT CI matrix) |

## Workstream A4 — Curriculum authority

| id | Verified gap | Status |
|---|---|---|
| GL-A4-1 | curriculumVersion had no producer | closed@74792615 — build_snapshot computes a deterministic content hash (cv-<16hex>) baked into the snapshot; served on /lookup responses and the new GET /api/curriculum/version (with honest coverage counts); consumers can now pin VersionPins.curriculumVersion |
| GL-A4-2 | Served catalogue covered 2 of 16 subjects | closed@74792615 — @aivo/skill-graphs exports data/catalogue.generated.json (434 skills, drift-gated by export:check); build_snapshot merges it at lower precedence (official imports win the 47 id collisions); one aivo_global pack per subject makes the platform baseline visible to every district until it curates; snapshot now serves 1538 skills across all 16 canonical subjects |
| GL-A4-3 | Grade coverage stops at 8 (no 9-12 anywhere); international seeds are stubs (18 skills total) | open |
| GL-A4-4 | Node kinds limited to district/skill/pack; course/unit/standard/objective live only in unserved curriculum-alignment tables; no misconception model | open |
| GL-A4-5 | No approval/review/retirement lifecycle; hard deletes with no tombstones; no license metadata on entities | open |
| GL-A4-6 | Overlays district-only (school/class/learner overlay tables exist but unserved); `/path` still US-zipCode-only | open |
| GL-A4-7 | Skill-id formats diverged between the two graph sources | closed@74792615 (authority side) — normalizeCurriculumSkillId in @aivo/skill-graphs is the single conversion; the exporter emits normalized ids (originals preserved in source provenance) so the same standard has ONE id in the authority; runtime mastery rows keep seed ids until A6 registry work maps them |

## Workstream A5 — Assessment (remaining)

| id | Verified gap | Status |
|---|---|---|
| GL-A5-1 | No AccessBarrierEvent in the assessment path: a barrier-confounded run scores into θ like any response | closed@3cfef82e — recordAccessBarrier in @aivo/adaptive-baseline (skip-machinery exclusion, streak-transparent, separate tally), threaded through submitServerResponse/respondToItem, access_barrier_events table (migration 0198), /respond accepts accessBarrier{kind} validated against ACCESS_BARRIER_KINDS with the event row committed in the session transaction |
| GL-A5-2 | No item-exposure control (pure max-information selection; no Sympson-Hetter/caps) | closed@02e9fe80 — randomesque top-K exposure control in the CAT engine (opt-in `exposureControl` on PickOptions): selection picks deterministically among near-best candidates (score window + topK, FNV-1a over per-session seed × position) so same-θ learners stop converging on the same items; the seed is minted per run (route randomUUID), persisted on the session, and threaded through resume + retest so replays are identical; a clearly-worse item is never served; Sympson-Hetter exposure probabilities deliberately NOT faked — they require simulation against a real examinee population (standing follow-up when field data accumulates); 5 engine tests, assessment-svc 381/381 |
| GL-A5-3 | θ is Elo-SGD not MLE/EAP; stored 3-PL c-parameter never used | open (documented-adequate for current bands; revisit at A5 completion) |
| GL-A5-4 | No adult/post-secondary instruments; PRE_K floors to K inconsistently between vocabularies | open |
| GL-A5-5 | Version-pin format inconsistency (`sha256:` prefixed vs bare hex vs FNV-1a; bank version varchar vs integer for the same concept) | closed@e05bffb0 (grammar) — contracts `./pins`: ONE algorithm-marked grammar (`sha256:<hex64>` content digests vs `fnv1a64-<hex16>` drift fingerprints vs `cv-<hex16>` curriculum pins) with fail-closed normalizers (bare hex64 upgraded, bare hex16 stays AMBIGUOUS → unknown, never guessed); item-pool snapshot hash now emits the marked form and every drift gate compares via `snapshotFingerprintsEqual` so legacy-pinned sessions still match; bank-version column-type unification (varchar vs integer) is a separate data migration — remaining follow-up |
| GL-A5-6 | No DIF analysis pipeline; field-test → promote workflow not systematized | open |

## Workstream A6 — Learner state (remaining)

| id | Verified gap | Status |
|---|---|---|
| GL-A6-1 | Skill-state shape defined 4× with no cross-check | closed@fc4ca21c (TS side) — contracts ./codecs: mastery-svc wire JSON and checkpoint-compact codecs to/from the canonical shape (subject canonicalization, honest-absence for fields a form does not carry, never-invented trends), schema-validated round-trip tests; Python-side parity remains follow-up |
| GL-A6-2 | No goal-progress state for speech/SEL/EF/life/PE beyond generic BKT p (contract exists; no producer) | closed@1f4170d9 — goal_progress_measurements (migration 0206 + reviewed down): append-only structured capture in the contracts CLOSED measure vocabulary (compliance proxies unrepresentable), row-explicit improvement direction, supported/independent channels; family-svc producer computes LearnerGoalProgressState per (goal, channel) with the derived status table (met/maintained/regressing/progressing/emerging/not-started, both directions); legacy free-text progress is NEVER parsed — prose stays honestly absent; out-of-vocabulary rows excluded AND reported; POST measurement + GET producer routes with access checks + audit; every produced state validates against the frozen contract schema (6 tests) |
| GL-A6-3 | No multidimensional rubric state anywhere | open |
| GL-A6-4 | learner_skill_mastery has no evidence-age column; staleness approximated per-run; SubjectRollup fields mostly never populated | closed@08ddbfb4 (evidence-age core) — last_evidence_at column (migration 0205 + reviewed down, backfilled from real evidence timestamps, NULL stays honest "never observed"); stamped by mastery-svc on EVERY observation incl. access barriers (evidence of contact, not ability); additive on the wire (SkillMastery.last_evidence_at); SubjectRollup population remains follow-up |
| GL-A6-5 | No FK/registry validation between skill-graph ids and mastery skill ids — unknown skills silently create rows | closed@08ddbfb4 — skill_registry.py validates NEW mastery rows against the exported A4 catalogue (normalize: lowercase + first hyphen→dot, matching curriculum-svc); warn mode (default) logs+counts without breaking live learning, AIVO_MASTERY_SKILL_REGISTRY=enforce rejects with the validation-failed envelope (skillId + not-in-skill-catalogue details), unavailable registry degrades LOUDLY instead of blocking, existing rows grandfathered; 9 tests incl. route-level envelope |
| GL-A6-6 | No runtime link from DKT serving env-vars to model_scorecards at request time (CI-side gate only); no artifact digest on served state | closed@07a46fed — the loaded checkpoint's bytes are digested at load (`sha256:` canonical grammar) and a RUNTIME gate refuses DKT unless a PASSED model_scorecards row matches the exact (model_version, artifact_digest): no row / failed row / mismatched digest / unavailable table ⇒ loud refusal with BKT (the native honest fallback) still serving; verification cached per checkpoint; DKT-served rows stamp the digest as their calibration identity; AIVO_DKT_SCORECARD_GATE=off is the rollback lever; 4 gate tests |
| GL-A6-7 | Baseline θ and BKT θ never reconciled or versioned together | closed@4cfccc34 — theta_reconciliation.py: per-subject baseline anchor (`baseline:<subject>` rows) vs observation-weighted live BKT θ, drift classified in logit units (aligned ≤0.5 / drifted ≤1.5 / diverged), BOTH sides' versions carried together (anchor model version + BKT model/calibration versions + RECONCILIATION_VERSION); honest absence states (no-baseline-anchor / no-bkt-evidence — never a fabricated 0 drift; zero-observation rows are not evidence); GET /api/mastery/theta-reconciliation/{learner} registered before the catch-all; 4 tests |

## Workstream A7 — Policy (remaining)

| id | Verified gap | Status |
|---|---|---|
| GL-A7-2 | recommendation-svc candidates are boolean rule matches with count-proxy confidence; no calibrated scores, no ranking | closed@5dcb8b83 — candidate-scoring.ts: confidence is now the shrunk mean of PER-ITEM evidence strengths (explicit weight > signal confidence > documented default; Beta prior 0.5/2 pulls small sets toward uncertain; cap 0.95 — a rule engine never claims certainty; empty evidence = the prior, never invented confidence); candidates ranked deterministically strongest-first; SCORING_VERSION pinned — true OUTCOME calibration is the standing follow-up fed by adaptive_policy_outcomes (GL-A7-3), and recalibration must bump the version |
| GL-A7-3 | No closed loop from applied decision to measured outcome | closed@fc4ca21c — adaptive_policy_outcomes (migration 0200 + reviewed down): every session completion joins its applied decision to an evidence-derived outcome (mastery-gain reward from real movement, closed vocabulary — banned proxies unrepresentable); golden-path proves decision→outcome linkage end-to-end |
| GL-A7-4 | policyVersion ungoverned | closed@fc4ca21c — POLICY_VERSION_REGISTRY in the contracts package (owner + decision kind per id, additive-only with retirement flags); recommendation-svc parity test pins its three literals; unregistered ids are a contract violation |
| GL-A7-5 | No learned ranker (shadow-first) — deterministic floor only, which is the charter's production floor; shadow ranker not started | open |
| GL-A7-6 | recommendation-svc has zero runtime validation and no shared-contract consumption | closed@5dcb8b83 — runtime-validation.ts (house issue-list pattern): field-level validation of both write bodies (per-signal source/metric/summary/value/weight/occurredAt/metadata, batch bounds; propose type checked against a compile-time-verified twin of the recommendation-type union), failures leave as the ApiErrorEnvelope shape; POLICY_VERSION_REGISTRY consumed AT RUNTIME — boot-time assert fails the service when a stamped policy id is unregistered; 19 tests |

## Workstream A8 — Self-hosted model plane

| id | Verified gap | Status |
|---|---|---|
| GL-A8-1 | No model gateway service (model-serving-svc absent); nothing serves any AIVO_MODEL_FAMILY id | open |
| GL-A8-2 | Hosted-provider-only routing (LiteLLM) — charter invariant 13 unmet. Gateway divergence partially closed@451141cc (brain-svc upstream timeout + AST parity gate on MODEL_PRIORITY); circuit-breaker/budget alignment and the hosted-provider exit itself remain | open (partial) |
| GL-A8-3 | Per-student LoRA serving in apps/web conflicts with invariant 14 (personalization ≠ per-student weights) | handoff (product-lane decision; core gateway will not serve per-student adapters) |
| GL-A8-4 | Egress network policy does not model LLM-provider hosts at all (no allowlist, no egress proxy, no per-tenant policy); no-egress enforcement unbuilt | open |
| GL-A8-5 | No deployment stages (offline→shadow→staging→canary→production), no rollback bindings, no dataset-manifest concept, no dataOrigin on any eval (invariant 19 has no runtime carrier) | open |
| GL-A8-6 | Two unreconciled scorecard systems (ai-svc sealed image scorecard vs contracts ModelScorecardRef vs mastery model_scorecards) | open |
| GL-A8-7 | Track A/Track B training pipelines (corpus, dedup, tokenizer, distributed pretraining, distillation) not started | open |

## Workstream A9 — MLOps/SRE (remaining)

| id | Verified gap | Status |
|---|---|---|
| GL-A9-1 | No provider/routing decision receipts binding generated output to (model, prompt version, gates, deployment) | closed@a3e8ae74 — ai_routing_receipts (migration 0204 + reviewed down): one receipt per served completion — attempted chain with per-model outcomes (skipped_breaker/error/served), system-prompt hash + registered prompt version (content_generation/tutor_chat threaded), OUTPUT hash, tokens/cost/cache, AIVO_DEPLOYMENT_ID; route layer appends the quality-gate verdict (names+verdicts, never content); honest durable:false log-line receipt when the DB is unreachable — serving never blocks on receipts |
| GL-A9-2 | Budget enforcement per-replica in-process only; no fleet-wide quota surface; 429s carry free text not `quota-exhausted` envelopes | closed@a3e8ae74 — FleetBudgetLedger over ai_tenant_budget_ledger (migration 0203 + reviewed down): atomic upsert-increment whose RETURNING value decides warn/cap crossings (N replicas share ONE cap; warn crossing claimed exactly once fleet-wide; cross-replica block proven in tests); DB failure degrades LOUDLY to the in-process per-replica floor (never fails open, never blocks serving); budget 429s now carry the `quota-exhausted` ApiErrorEnvelope with spend/cap details; DB suites run in the billing-integration CI job (real migrated schema) |
| GL-A9-3 | ai-svc / brain-svc / mastery-svc / curriculum-svc emit ad-hoc errors, not ApiErrorEnvelope/UnavailableStateEnvelope (contract exists; adoption pending) | closed@0f3f8d84 — `error_envelopes.py` twin (identical module in all four services, parity-tested against the frozen ApiErrorEnvelope artifact): plain-string HTTPExceptions and request-validation failures leave as contract envelopes (status→closed-code map, retryability, correlation-id echo); ad-hoc issue LISTS normalize into `details.errors`; already-structured dict bodies (unavailable envelopes, retirement notices) pass through untouched; 10 handler/parity tests per service; no TS consumer parsed the old `detail` strings (verified) — product-lane note in impact log |

## Cross-cutting — events & validation

| id | Verified gap | Status |
|---|---|---|
| GL-X-1 | No event-envelope schema version anywhere; three divergent envelopes with live field drift; EVENTS registry duplicated (packages/events vs web) with unequal membership | closed@34c686bf (core side) — `@aivo/events` `./envelope`: `ENVELOPE_VERSION=1`, `AivoEventEnvelope`, structural guard + issue-list validator, `makeEnvelope` (throws on invalid); existing envelopes stay valid producers during migration; the web-side registry copy is Codex-owned — reconciliation recorded in claude-to-codex-impact.md |
| GL-X-2 | Services mirror event payloads by hand instead of depending on @aivo/events at runtime; JetStream subject helper not exported | open (partial) — `subjectFor(type)` now exported as the ONE subject rule; runtime adoption across services remains |
| GL-X-3 | No decision-plane event names (next-best-action, policy outcome, capability pack, deployment binding) | closed@34c686bf — EVENTS gains NEXT_ACTION_DECIDED, POLICY_OUTCOME_RECORDED, ACCESS_BARRIER_RECORDED, BRAIN_REBUILT_NEW_EVIDENCE, MODEL_DEPLOYMENT_ACTIVATED, TUTOR_CAPABILITY_PACK_PUBLISHED, CURRICULUM_VERSION_PUBLISHED (25 envelope tests) |
| GL-X-4 | correlationId/causationId not carried by the shared envelope | closed@34c686bf — envelope carries correlationId + causationId (outbox rows already stored causation; the TS envelope now does too) |
