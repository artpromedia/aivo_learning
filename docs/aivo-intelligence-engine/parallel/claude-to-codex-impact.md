# Claude → Codex product-impact notes

Running log of core-lane changes that affect the product lane. Newest first.
Machine-readable requests from Codex to Claude live in
`codex-to-claude-api-needs.md` (Codex-owned; created by the Codex lane).

---

## 2026-12-05 — Contracts 1.8.0: learner support profile (additive, special-needs fix Phase 0)

`@aivo/aivo-intelligence-contracts` is now **1.8.0**. The full contract, the
rules and the wire shapes are in the "Contracts" section of
`docs/release/special-needs-fix/COORDINATION.md`. Nothing existing changed
shape; every artifact `$id` moved to `/1.8.0/`.

- **New (`learner-support.ts`, zero-dependency):**
  - `LearnerSupportProfile`: communication, access, sensory, regulation,
    energy, health-safety flags, early learning stage, per-subject academic
    placement, content exclusions, parent accommodations, reported context,
    and provenance per section;
  - THE rules `presentationFor`, `academicTargetFor`, `subjectsAndTutorsFor`,
    `speechRequiredFor`, `supportContextFor`, `trialEvidenceKind`,
    `adultAlertIssues`;
  - `TrialRecord`, `AdultAlert` (its reasons include `need_help` and
    `pin_help`, which the learner surface already sent, and its recipient
    roles include the school `counselor`), and the closed vocabularies they
    use;
  - the learner safety screen, now `learner-safety-route/2` (CC12): a
    category on every routed result, one English and Spanish lexicon with
    word boundaries, replies that never claim an adult was told, and crisis
    resources only from verified rows. The Python copy pins to
    `fixtures/learner-safety-lexicon.json`.
- **The rule this version exists for (decision D1):** communication, access,
  sensory and regulation decide presentation only. Only per-subject academic
  placement, an assessed early learning stage and an explicit adult choice
  decide academic demand. `learner-support.test.ts` proves it over every
  persona fixture.
- **Wire:** the profile, presentation, trial and alert shapes are camelCase.
  The one snake_case block is `support_context`, which generation requests
  carry (artifact `SupportContext`); it holds no name, diagnosis, IEP text or
  raw id.
- **Zod (`./schema`) and artifacts:** `LearnerSupportProfile`,
  `LearnerPresentation`, `SupportContext`, `TrialRecord`, `AdultAlert`.
- **Python parity:** `fixtures/learner-support-parity.json` (vocabularies,
  rule tables, 23 synthetic profiles, 69 expected cases). A Python copy of a
  rule is pinned to this file by a test; `fixtures:check` fails when the file
  is stale.
- **Moved, unchanged:** `DomainPlacement` and the access-plan response modes
  now have their one definition here. `@aivo/pedagogy` re-exports them, so
  `import { DomainPlacement, ResponseMode } from "@aivo/pedagogy"` still
  works and means the same thing.
- **Also in this change, outside this package:** five events in
  `@aivo/events` (`learner.support_profile.updated`,
  `iep.plan.accommodations_changed`, `learner.adult_alert.raised`,
  `learner.trial.recorded`, `learner.content_exclusion.changed`), whose
  payloads carry ids and closed codes only; LevelVariant v2 fields and
  activity `topics` in `@aivo/content-pack` (optional, carried and not yet
  applied); `AccessSupportSettings` in `@aivo/accessibility-contract`.
- **Action for the product lane:** none yet. No producer emits the events
  and no column stores the profile until the tasks on the coordination board
  land. Do not read `functioningLevel` in new code; read `presentationFor`.

## 2026-11-06 — Contracts 1.7.0: placement areas for every subject (additive, BK-F3)

`@aivo/aivo-intelligence-contracts` is now **1.7.0**. Design:
`docs/assessment/four-area-discovery/bk-f3-discovery-areas-design.md`.
Nothing existing changed shape; every artifact `$id` moved to `/1.7.0/`.

- **Wire:** `GET …/profile/family-view` is `family-learning-profile/2.1`.
  It is the 2.0 view, unchanged field for field, plus `placementAreas`:
  - `{ version: "placement-areas/1", servedBank, areas[] }`;
  - one row per subject the server reports, with `subject`, `discoveryArea`,
    `subdomain?`, `state`, `reason` and `placementSubjectKey`.

  `discovery` is still exactly the four Discovery areas.
- **Area set:**
  - the five Discovery subjects (math, reading, writing, speech, social) are
    always reported, from their own section of `discovery`;
  - every other subject is reported when the bank the baseline serves now
    holds placement items for it, or the governing revision holds a
    placement for it.

  A subject without a row has no state.
- **Zero-dependency helpers (`discovery.ts`, `family-profile.ts`):**
  - `derivePlacementAreas`: THE rule. The server uses it, and so does a
    client reading a 2.0 or 1.0 server.
  - `DISCOVERY_SUBJECT_IDS`, `placementAreaSourceOf`.
  - `PLACEMENT_AREA_REASONS`: the coverage reasons plus `placement_evidence`
    and `no_placement_yet`.
  - `PLACEMENT_AREA_GROUPS` / `placementAreaGroupOf`: the five FE-S4 groups.
  - `isFamilyViewVersion2x`: a 2.x reader reads any 2.y as 2.0.
- **Zod (`./schema`):**
  - `placementAreasSchema`;
  - `familyLearningProfileViewV2_1Schema`, whose rows must equal the rule
    over the view's own `discovery` and placements;
  - artifacts `PlacementAreas` and `FamilyLearningProfileViewV2_1`.

  The 2.0 schema and the `FamilyLearningProfileView` artifact are unchanged.
- **Action for the product lane (FE-S4):**
  - render subjects from `placementAreasOf(view)`
    (`apps/web/src/lib/family/learning-profile-model.ts`); a subject it
    does not return shows no state;
  - group with `placementAreaGroupOf`;
  - find a row's level through its `placementSubjectKey`, never through a
    sibling subject.

## 2026-09-25 — Contracts 1.6.0: four-area Discovery baseline vocabulary (additive)

`@aivo/aivo-intelligence-contracts` is now **1.6.0** (one additive minor bump,
implementation contract §2 in
`docs/assessment/four-area-discovery/IMPLEMENTATION-CONTRACT.md`). Nothing
existing changed shape; every artifact `$id` moved to `/1.6.0/`. No server
emits the new wires yet — family-view stays `family-learning-profile/1.0`
until the P03 projector ships, and `care-team-view` arrives with P05 — so
this is the vocabulary to build against, not a live behaviour change.

- **Zero-dependency types + helpers (RN-safe, `@aivo/aivo-intelligence-contracts`):**
  - `discovery.ts` — `DISCOVERY_AREA_KEYS` (`math`, `ela`, `speech`, `sel`,
    exactly four, in display order), `ELA_SUBDOMAIN_KEYS`, coverage states /
    closed reasons, `DiscoveryBundleCoverage`, `resolveDiscoverySubject`
    (THE spelling resolver: canonical subject, ELA-umbrella flag, area) and
    `discoveryAreaForSubject` (its area — SEL is the `social` subject;
    `social-studies`/`history`/`science` map to no area; ELA umbrella
    spellings map to the area with no subdomain),
    `rollUpElaCoverage` (never an average), `isCountedCoverageState` (the
    "n of 4" count) and `legacyInferredCoverage` (the ONE legacy rule).
  - `subject-measurement.ts` — `SubjectMeasurement` (server-side; θ/SE never
    on family wires), `MeasurementClaim` (`point` | `range` | `policy_band` |
    `legacy_uncalibrated` | `unmeasured`), `OPERATIONAL_GRADE_BANDS`.
  - `learner-profile-sections.ts` — `CommunicationProfile` (the MEASURED
    Speech section) and `SelProfile`, compile-time `AssertNoAcademicKeys`
    guards, and `ReportedCommunication` (the 1.0 adult-reported shape, which
    moves to the `reportedCommunication` wire key in 2.0).
  - `family-profile.ts` — `FamilyLearningProfileViewV2` /
    `FamilyAcademicPlacementV2` (`family-learning-profile/2.0`),
    `RoleScopedPlacementSummary` + `OMITTED_GROUPS` (caregiver is
    supports-only; `CARE_TEAM_V1_ALWAYS_OMITTED_GROUPS` —
    independent_vs_supported, guardian_notes, evidence_provenance — are
    listed for every role, so their locked rows always render; `omitted`
    names grant-withheld groups, never absent data), and
    **`resolvePlacementPrecisionDisplay`** — the shared point rule. A
    `range` claim always carries its `bandLabel` (the display degrades to
    it); the 1.0 `evidenceSufficiency` key is always present (array or null).
  - `instructional-context.ts` — `SubjectInstructionalContext`, its
    fingerprint and cross-field issue codes (the P04 resolver lands in
    `@aivo/pedagogy`). A recognized `subjectRequested` must resolve
    (`resolveDiscoverySubject`) to exactly the context's subject, area and
    subdomain (`subject_request_mismatch`): a `social_studies` request is
    never SEL, `science` never Math, an umbrella never one subdomain. A
    subject without its own band is delivered the labelled aggregate band
    (`aggregate_policy`), as the lesson path does today.
- **Zod (`./schema`, in `CONTRACT_SCHEMAS`):** `DiscoveryBundleCoverage`,
  `MeasurementClaim`, `SubjectMeasurement`, `CommunicationProfile`,
  `SelProfile`, `FamilyLearningProfileView`, `RoleScopedPlacementSummary`,
  `SubjectInstructionalContext` — with fixtures in `./fixtures` and generated
  JSON Schema artifacts whose draft-07 refinements carry the four-area rules
  (exactly four areas, no science area, caregiver withholds academic levels,
  no academic keys on Speech/SEL).
- **Python consumers:** `schemas/golden/instructional-context.cases.json` is
  the parity corpus for the ai-svc/brain-svc pydantic twin (valid contexts
  with fingerprints, reject cases naming the rule each must fail, and a
  `subjectResolutions` table the twin's restated resolver must match —
  request resolution is Zod/Python only, draft-07 cannot normalize spellings).
- **Action for Codex (web + native, P06/D01):** import these types; the
  handoff's local `family-learning-profile.v2.ts` / `team.v2.ts` types become
  re-exports or adapters. Decide precision ONLY with
  `resolvePlacementPrecisionDisplay` — never from `exactGradeEquivalent` or
  `calibration` — so web and native cannot drift; count areas with
  `isCountedCoverageState`; call `legacyInferredCoverage` only against a 1.0
  server. Key profile caches on `learnerId + revisionId +
  authorization.fingerprint`.

## 2026-08-10 — ADR 0012 consolidation levers live (core-lane half)

- family-svc `POST /api/family/learners/:learnerId/brain-approval` now
  retires behind `AIVO_BRAIN_CANONICAL_WRITES` (410 with
  `{error: "brain_approval_sync_retired", canonical}` and an audit event).
  Default OFF — web's approvalSync keeps working unchanged, but every legacy
  use now logs `brain_approval_sync_legacy_use`.
- **Action for Codex:** point the web approval flow at brain-svc's canonical
  `POST /api/brain/{learnerId}/approve` (same human decision, same bearer),
  then the flag flips and the workaround dies. Drift between the legacy
  `learner_brain_profiles` store and canonical `brain_states` is now
  measured continuously (brain-svc `GET /internal/consolidation/drift`) and
  backfillable (`POST /internal/consolidation/backfill`, dry-run default).
- Clone jobs for learners with an existing brain no longer discard newly
  approved evidence: a newer approved profile revision triggers an in-place
  rebuild born `pending_parent_review` (structural change record, re-ack
  required). Watch surfaces should expect `rebuild_new_evidence` snapshots
  and stage-annotated `brain_clone_job_events`.

## 2026-08-10 — Bootstrap grounding amendment (still contract 1.0.0)

Repo-audit findings landed after the initial bootstrap commit; the contracts
were grounded in persisted reality BEFORE any consumer exists, so this is a
bootstrap stabilization, not a post-freeze break. Cherry-pick both bootstrap
commits together. Changes:

- `VersionPins.observedStateVersion` is now an **integer** (matches
  `learner_observed_state_checkpoints.version` and every other persisted
  column; it was never a string anywhere in main).
- `brainRevisionId` is documented as the composite `<brainStateId>@v<brainVersion>`
  (a Brain revision in main is the pair, not a single id) — helpers
  `composeBrainRevisionId` / `parseBrainRevisionId` ship in the package.
- New `BrainIdentity` contract = the exact pin quad tutor-svc already emits
  (`brainStateId`, `brainVersion`, `brainApprovalStatus`, `profileRevisionId`,
  all nullable); approval statuses mirror ADR 0042.
- `GovernedProfileRevisionRef` now carries `profileVersion` +
  `bundleSnapshotId` and uses the persisted `review_status` vocabulary
  (`pending_review`, `approved`, `superseded`).
- `LearnerSkillState` re-grounded on the real `learner_skill_mastery` row:
  `pMastery`, `theta`, `pInit`, `nObs`, `independentObs`, `supportedObs`,
  `accessBarrierCount`, dual mastery flags, `recentP`, `modelVersion`,
  `calibrationVersion`. Trend vocabulary is now
  `rising|stable|declining|volatile|unknown` (what mastery-svc actually
  emits, not `improving`).
- New `LEGACY_SUBJECT_ALIASES` + `canonicalizeSubject()` — use these at every
  boundary that touches skill-graphs subjects (`ela`, `sel`, `life_skills`,
  `pe_health`, `stem_engineering`, `creative_arts`, `world_languages`) or
  @aivo/scoring keys (`life-skills` → canonical `life`). Unknown subjects
  resolve to `null`, never to an invented slug.
- Product-plane heads-up (no core-lane fix possible — Codex-owned files):
  `apps/web/src/server/brain/llm.ts` routes tier-1 through per-student LoRA
  adapters. Charter invariant 14 says learner personalization lives in
  governed data and minimized runtime context, **not per-student model
  weights**. Flagging for product-lane decision; the core lane's model
  gateway will not serve per-student adapters.

## 2026-08-10 — V1 contract bootstrap published

- `@aivo/aivo-intelligence-contracts@1.0.0` exists as of this commit. See
  `CONTRACT_FREEZE_V1.md` for the frozen set and change rules.
- **Action for Codex:** before implementing contract-dependent capability-pack
  work, cherry-pick this bootstrap commit (or recreate the files byte-exact)
  per the parallel execution protocol. Do not author a competing contract
  package.
- Golden fixtures are exported at
  `@aivo/aivo-intelligence-contracts/fixtures`; they include honest
  non-success shapes (`unavailableStateEnvelopeFixture`, a
  `unvalidated-modality` capability inside `tutorCapabilityPackFixture`, an
  ineligible `ActionCandidate`). Product surfaces should render these states,
  not treat them as errors.
- The `TutorCapabilityPack` schema rejects packs whose `subjects` deviate from
  the canonical 14-tutor/16-subject mapping, and rejects `contractVersion`
  values other than `1.0.0` — pin the package rather than hard-coding.
- The `UnavailableStateEnvelope` cannot express `ready`; surfaces receiving it
  should show the truthful state (e.g. `insufficient-bank`) with the machine
  `reasonCodes` mapped to localized copy on the product side (non-localized
  `message` strings in `ApiErrorEnvelope` are intentionally not for display).
- Branch note: the core lane develops on `claude/prompt-implementation-q7mqt1`
  (this session's designated branch), which serves as the charter's
  `claude/aivo-core-intelligence-plane`.

## 2026-08-10 — A3 privacy batch + shared event envelope

- **Anonymized research export changed shape** (research-svc
  `GET /api/research/export/anonymized`): `participantId` is now a keyed,
  tenant-scoped, stable pseudonym `p<keyVersion>_<hex16>` (was positional
  `P0001`…). Any researcher/platform-admin surface rendering the export
  should treat the id as opaque and stable across exports under the same key
  version. District-admin exports are now scoped to the admin's tenant. When
  the pseudonym keyring (`AIVO_PSEUDONYM_KEY_V<N>` secrets) is not
  configured the route answers a **503 `UnavailableStateEnvelope`**
  (`reasonCodes: ["pseudonym-keyring-not-configured"]`) instead of emitting
  unkeyed ids — surfaces should render the truthful unavailable state.
- **Consent API is purpose-aware** (data-governance-svc): consent writes
  accept optional `purpose` (closed six-value vocabulary from
  `@aivo/aivo-intelligence-contracts/privacy`), `effectiveFrom`,
  `effectiveUntil`. Unknown purposes are rejected with 400. `current()`
  consent reads now enforce the effective period **in addition to**
  revocation. The web BFF's forwarded consent types map to purposes via
  `CONSENT_TYPE_PURPOSES` (unknown types authorize nothing — fail closed);
  if the product plane adds consent types, extend the contracts map first.
- **Shared event envelope exists** (`@aivo/events` `./envelope`):
  `ENVELOPE_VERSION=1`, correlation/causation ids, `subjectFor(type)` as the
  one JetStream subject rule, plus decision-plane event names
  (`learning.next_action.decided`, `learning.policy_outcome.recorded`, …).
  **Action for Codex:** `apps/web`'s local EVENTS registry copy has unequal
  membership with `packages/events`; when convenient, re-export from
  `@aivo/events` instead of maintaining the divergent copy (GL-X-1 web
  side). New web-side producers should emit the versioned envelope.

## 2026-08-10 — ApiErrorEnvelope adoption in the four core Python services

- ai-svc, brain-svc, mastery-svc and curriculum-svc now answer their ad-hoc
  error paths (plain-string `HTTPException`s, request-validation failures)
  with the frozen `ApiErrorEnvelope` shape:
  `{"error": {"code", "message", "retryable", "correlationId?", "details?"}}`
  — FastAPI's default `{"detail": ...}` body is gone from those paths.
  Status codes are unchanged, and structured bodies that were already
  contract shapes (503 unavailable envelopes, the 410 retirement notice,
  gate diagnostics) are untouched. We verified no TS consumer parsed the
  old `detail` strings; if any product-plane code does, read
  `error.message` (human text) / `error.code` (closed machine vocabulary)
  instead. Send `x-correlation-id` to get it echoed back in the envelope.

## 2026-08-10 — curriculum authority, measurement and routing changes

- **Curriculum packs now have a LIFECYCLE** (GL-A4-5). A newly authored
  pack starts as `draft` and does NOT serve until it walks
  draft → in_review → approved; only `approved` packs reach learners.
  `DELETE /admin/packs/{id}` is now a tombstone-RETIRE (the row survives,
  auditable and restorable), and an ordinary content upsert can never
  change lifecycle — publishing happens only through
  `POST /admin/packs/{id}/lifecycle`. Any product surface that created a
  pack and expected it to serve immediately must now approve it.
  `GET /admin/packs` is the authoring view that includes drafts and
  tombstones.
- **Curriculum overlays** (GL-A4-6): `/lookup` accepts `schoolId`,
  `classId`, `learnerId`. Resolution is narrowest-wins and does NOT stack
  — a class overlay replaces the district sequence rather than adding to
  it. An overlay-bound pack no longer appears in the plain district view.
- **`/skills/{id}/path` is internationalized** (GL-A4-6): it now takes the
  same jurisdiction arguments as `/lookup` (country + region/postalCode,
  or districtId). A bare `zipCode` still works, so existing callers are
  unaffected — but non-US learners are no longer locked out.
- **New `misconception` node kind** (GL-A4-4): `GET /misconceptions`
  (subject- or skill-scoped) plus `misconceptionIds` on served skills.
  Treat these as vocabulary for remediation/distractor design, never as a
  claim about a learner.
- **Grade bands**: `@aivo/scoring` now exports `EXTENDED_GRADE_BANDS` /
  `normalizeExtendedGradeBand`, which preserve PRE_K and ADULT. Use these
  for CONTENT TARGETING; `normalizeGradeBand` remains the K-12
  delivery-level path (it floors PRE_K and cannot express ADULT).
- **θ estimation changed** (GL-A5-3): the baseline engine now applies the
  authored 3-PL guessing parameter. For a calibrated multiple-choice bank,
  a correct answer on a guessable item moves θ less than before. Any
  surface displaying θ or a placement derived from a calibrated bank
  should expect slightly lower values for low-ability learners — that is
  the correction, not a regression. Uncalibrated banks are unchanged.

## Wave: international routability + training pipelines (GL-A4-3, GL-A8-7)

- **International curriculum now actually resolves** (GL-A4-3). The
  frameworks registry declared a `grade_band_scheme` for 19 countries but
  the platform could parse only the US one, and band filtering was an
  exact match on the jurisdiction-native label. The 18 seeded GB/AE/NG
  skills — spelled `Year-1`, `Grade-1`, `Primary-3` — were compiled into
  the served snapshot and dropped by every band-scoped query. They now
  resolve. **If a product surface previously showed international
  districts as empty at a given grade, it will now return content**; that
  is the fix, not a regression.
- **`@aivo/scoring` exports a grade-scheme registry**: `GRADE_SCHEMES`,
  `resolveSchemeGradeBand`, `bandsForSchemeLabel`, `describeSchemeMapping`.
  Use it wherever a jurisdiction-native band label has to be interpreted.
  Two things to know before you do:
  - the equivalences are **age-anchored**, not a content alignment.
    England's `Year 1` and Australia's `Year 1` resolve one rung apart,
    which is why this is a per-scheme table and not a smarter regex. Do
    not present a mapping as an official standards alignment.
  - resolution reports three outcomes, not two: `resolved`,
    `scheme-not-mapped` (the country has a framework, nobody authored its
    band table — 7 of them, listed in `UNMAPPED_SCHEME_CODES`) and
    `label-not-recognized` (a data error). Surface the middle one as
    "not supported yet" rather than "no such grade".
- **`GET /api/curriculum/jurisdictions/resolve` gained `gradeBands[]`** —
  each entry is `{label, normalizedBands, entryAge, exitAge}` in ladder
  order, so a picker can be built from the API instead of a hardcoded
  list. `gradeBandsUnavailableReason` is set instead when the jurisdiction's
  scheme has no authored table. Purely additive.
- **Authoring international curriculum is a product-lane task.** The
  source catalogues live in `packages/content-pack/data/<jurisdiction>/`,
  which is Codex-owned, so the core lane did not add seeds. Volume is
  still 18 skills across 3 countries. Two things to know when authoring:
  the snapshot compiler is now **fail-closed** — a band label the scheme
  table does not recognize is a BUILD ERROR, not a silently-unroutable
  row — and adding a new country needs its scheme authored in
  `packages/scoring/src/grade-scheme.ts` first.
- **No model has been trained** (GL-A8-7). The Track A/B training
  pipelines now exist as real, tested code under `ml/`, but there is no
  licensed corpus, no trained tokenizer and no artifact. Nothing in the
  product lane changes: `model-serving-svc` still serves nothing from the
  AIVO family, and ai-svc still routes to the hosted cascade because the
  self-hosted allowlist is empty. Any roadmap item that assumed
  "self-hosted models land soon" should read `ml/README.md` first — its
  status table is the honest picture.

## Wave: AIVO-engine-first routing with Anthropic fallback (GL-A8-2 extension)

- **Default routing posture is now configurable to AIVO-first.** With
  `AIVO_SELF_HOSTED_DEFAULT_MODEL=aivo-educore` (plus the gateway URL),
  every ai-svc completion — text and chat — tries the AIVO Adaptive
  Intelligence Engine's serving plane first and falls back to the hosted
  cascade, whose head is Anthropic, on any problem. Until an AIVO model is
  trained (GL-A8-7 remainder), **100% of calls will fall back**; that is
  the design, not a defect — the plane answers with its honest unavailable
  envelope, the fallback is measured in `routing_counters()`, and the
  moment a trained deployment goes live the same config serves it with no
  code change.
- **Latency note for product surfaces**: a per-model circuit breaker
  (default 30 s) means an empty plane costs one probe per window, not one
  per request — learner-facing latency is unchanged in steady state.
  Responses served self-hosted will carry `self_hosted: true` and a
  `deployment_id`; hosted responses are shaped exactly as before.
- **Streaming is unaffected**: stream requests go straight to the hosted
  cascade (the self-hosted invoke surface is request/response, and a
  shimmed stream would break the caller's contract).
- Everything is opt-in env config; unset = prior behavior, and
  `AIVO_SELF_HOSTED_FIRST=off` is the instant kill switch. See
  `services/ai-svc/.env.example`.

## Wave: codex product-plane integration (PART B audit closure)

- **The codex product branch is merged** and its NO_GO blocker is
  addressed. The branch was authored in a clone with no remotes, so it
  could not see the contract bootstrap and correctly HELD the adapter
  work. Post-merge, `packages/tutor-capability-packs` now implements the
  frozen `TutorCapabilityPack` (contracts 1.1.0) as a pure projection of
  the product catalogue in `@aivo/content-pack` — closing **C2C-001 / B1**.
- **What the adapter refuses to do is load-bearing**: it emits only the
  capability kinds the product catalogue can evidence (lesson-delivery,
  homework-support, explainer). Assessment-probe, baseline-assessment,
  rubric-feedback and goal-tracking readiness must come from core read
  models — a product-metadata projection asserting them would be
  fabricated evidence. The 13-state product readiness vocabulary maps to
  the frozen 7-state machine vocabulary through an explicit table, and the
  product state always survives as `product:<STATE>` in reasonCodes.
- **C2C-002 (durable outbox receipts)** — partial today: decision
  receipts, the adaptive outcome loop and revision CAS exist as core
  primitives, but the single idempotent command-ingestion +
  receipt-lookup API the request describes is not yet composed. Remains
  open, honestly.
- **C2C-003 (admin readiness read models)** — partial today:
  model-serving exposes deployments/stages/scorecards, ai-svc exposes
  routing counters and budget ledger state, egress posture is enforced
  and inspectable. The unified admin read-model surface is not yet
  composed. Remains open.
- **C2C-004 (governed local multimodal)** — OCR exists inside the
  assessment flow; capability-discovery APIs for ASR/TTS/vision do not
  exist yet. Remains open.

## Wave: PART B remaining surfaces delivered (C2C-002 / C2C-003 / C2C-004)

- **C2C-002 — durable settlement (learning-svc)**:
  `POST /api/learning/settlement/commands` (idempotent; identical replay
  returns the ORIGINAL frozen `AppliedDecisionReceipt` with
  `replayed: true`; divergent payload under the same commandId → 409
  conflict envelope carrying the settled truth), `GET
  .../commands/:commandId` (404 = not settled; the client honestly stays
  `sync_pending`), `GET .../receipts?learnerId&since` (ordered
  reconciliation feed with `nextSince` cursor for reconnect/resume/device
  change). Actor attribution (`learner` / `co-view` / `assisted`, with
  actorId mandatory for the assisted kinds) is immutable — rows are
  insert-only. **Client adoption is the remaining product step**: the
  existing web/mobile outbox states stay as they are; `settled_confirmed`
  should be driven by this receipt, and a fresh device reconciles from the
  feed instead of trusting local state.
- **C2C-003 — model readiness**: `GET /api/model-serving/readiness`
  composes the per-family-model matrix from the SAME deployment bindings
  the inference gateway enforces (never-deployed is `observed: null` with
  a reason — unknown stays distinct from zero; `servable` is the
  gateway's own active-traffic condition; scorecard dataOrigin and
  rollback target ride along). The platform-admin console
  `/platform/model-readiness` renders it with no fixtures and an honest
  unavailable state; RBAC mirrors ai-governance (read-only console,
  matrix row recorded in the role-matrix test).
- **C2C-004 — multimodal discovery**: `GET /api/ai/multimodal/capabilities`
  reports ONLY detected engines and enforced configuration: tesseract
  with its real version and installed language packs (explicitly labeled
  an availability fact, not an instructional certification — that gate
  stays with `gateInstructionalLocale`); local ASR/TTS/vision honestly
  UNAVAILABLE today; hosted whisper/vision fallbacks disclosed with
  `egress: "hosted-vendor"` per modality; consent purposes
  (`voice-capture`, `camera-document-capture`) carried so clients gate
  BEFORE capture.
- Still open, honestly: device-lab execution (iOS/Android/Pad,
  screen-reader, visual, load) and instructional content certification —
  neither is closable by code in this environment.
