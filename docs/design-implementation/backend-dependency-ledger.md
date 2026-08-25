# Aivo Redesign — Backend Dependency Ledger (W6 §11)

Classification of every W6 §11 dependency:
**A** already supported · **B** implemented in this branch · **C** feature-gated truthful state · **D** blocked by external dependency.

## §11-A Existing backend-supported behavior (compose only)

| Dependency | Class | Evidence |
|---|---|---|
| Lesson runs with saved stage/step; home deep-links exact run | **A** | `useLessonSession` / `machine.ts` (`RESUME_WINDOW_DAYS=7`, pause/resume); `resolveLearnerMission` in `apps/web/src/components/home/contract.ts` |
| Canonical tutor registry + tiers drives discovery/workbench/homework routing | **A** | `@aivo/billing-entitlements` `TUTOR_CATALOG`/`resolveLearnerTutorAccess`; `@aivo/brand` `tutors.ts`; `lesson-shell/src/registry.ts` (`detectHomeworkTutor`) |
| Six-stage lesson rhythm → roadmap | **A** | `LESSON_STAGES` ready/learn/guided/practice/show/reflect in `lesson-shell` |
| IEP canonical data model (versions, lifecycle, consent/signature, audit, evidence links) | **A** | `packages/iep-contracts` v1.0.0 (15-state lifecycle, content-hash, apply-saga); `services/iep-svc` 21 route files |
| Homework intake/session contracts | **A** (split) | `HomeworkIntakeClient`/`HomeworkSessionClient` + tutor-svc `/api/tutors/homework/*`; NOTE: three parallel homework stacks exist (tutor-svc live path, homework-svc engine, lesson-shell homework mode) — the redesign composes over the live path and must not add a fourth |

## §11-D Backend / data-contract dependencies

| Dependency | Class | Plan / blocker |
|---|---|---|
| Recommendation reason codes (learner-safe "because…", never scores) | **C** | Recommender does not emit reason codes today. UI renders reasons only when the API provides them; otherwise the "why" pill is omitted (truthful absence, no fabricated reasons) |
| Item-level homework states (`not_seen…saved_for_later`) persisted per item | **B (shipped: web-local half)** | Shared typed contract in `@aivo/lesson-shell` (homework-journey); `web_homework_item_progress` + learner-self routes where the server applies the reducer (Phase 6). The tutor-svc twin of the same shapes remains the follow-up for the service topology |
| 7-rung homework hint ladder with per-item hint state | **B (shipped)** | `HOMEWORK_HINT_LADDER` in the shared contract: closed kind vocabulary (reread/prompt/scaffold/review_chat) makes the no-answer-before-7 guardrail structural; per-item hintStep persists monotonic via the progress routes (Phase 6) |
| Delivered-vs-prescribed service minutes + partial/missed reasons + make-up obligations | **C** | iep-svc has service prescriptions; a delivery ledger endpoint is not exposed for the overview. UI shows "Delivery log not yet available" with last-good timestamp when absent |
| Evidence freshness metadata (source/timestamp/sufficiency) per goal measurement; last-good snapshots | **A / C** | Goal measurement plumbing exists (validators, observations); freshness rendered where present; upstream-down uses last-good timestamps, never zeros |
| Consent-withdrawal + age-of-majority transfer rules | **A** | iep-svc consent authority: guardian until `rightsTransferredAt`, then eligible student; consent never inferred from signature |
| PWN delivery receipts (portal/print/email) | **C** | PWN issuance is 409-gated in iep-svc; delivery-receipt channel tracking not present — UI shows issuance state truthfully, receipts section gated until service support |
| Locked-tutor "ask my grown-up" request + parent notification | **A** | billing-svc `POST /upgrade-requests` (deduped + outbox parent email) + `/parent/billing/upgrade` deep link |
| LessonRun saved stage/step on the learner home read | **C** | `listLessonRuns` carries no stage/step; the W1 mission stage meter and "step x of y" meta render ONLY when the wire provides them (omitted today, never invented). Needs an additive field from the lesson-shell session store |
| Tutor "unavailable/resting" signal | **C** | No wire field marks a tutor temporarily unavailable; the W1 unavailable card/badge renders only on a real signal (today: never). Needs registry/health field on the tutors read |
| Learner-self entitlement read (fixed this branch) | **B** | Pre-existing defect: `/api/billing/learners/:id/plan` + `/usage` were gated on adult `progress:read`, so a learner could never resolve their own tutor list in the self-contained topology (discovery permanently errored). Fixed with `authorizeLearnerRead` + the F-15 learner-self scope branch (GET, own record only) |
| District data-freshness heartbeat per school | **C** | Not present; district home renders per-school freshness only where the API provides it, "freshness unavailable" otherwise |
| Meeting participant/excusal list + readback | **A** | iep-svc meetings routes (participants; excusal readback verified during Phase 7 against the actual response shape) |
| Browsable unlinked evidence rows | **C** | Evidence links exist; a browsable unlinked-evidence queue endpoint is verified/added in Phase 7, else feature-gated with truthful empty state |
| Guardian signature capture vs. hash reads (W5 §6.10) | **D — service gap** | iep-svc admits a guardian `POST /versions/:id/signatures` (signerRole parent_guardian) but gates `GET .../signature-status`/`signatures` behind requireStaffOnLearner — a guardian may sign yet cannot READ the content hash a signature must bind to. The family signature screen therefore renders the honest not-available state with NO sign control (never a blind hash); it lights up unmodified when iep-svc admits families to the status read. Decline reality also recorded: `POST /consents/:id/decision` accepts no reason field and triggers nothing beyond the row update — the prototype's reason picker and "team reaches out" promises do not ship |
| Structured recommendation modification (not JSON editing) | **A/B** | `RecommendationReview` + typed-patch union (23 `IEP_PATCH_KINDS`) exist; human-readable modification editor built over the typed patches in Phase 7 |

## §11-C New interaction primitives — implementation status at Phase 0

| Primitive | Existing base | Delta |
|---|---|---|
| Virtual manipulatives / number line | `ManipulativeDropZone`, `StepActivity` step kinds (`manipulate`) | **B (this branch)**: `visualSchema.bars` gains per-series color + an authored `numberline` with an in-place bars↔line representation switch (Phase 4). The grade-band math tools (`FractionLine`, `BalanceAlgebra`, `AngleTool`, `CoordinatePlane`, `FunctionGrapher`) existed but no template composed a `band-*` scene — Phase 4 authors Nova band lessons so they are reachable |
| Reading passage w/ narrator highlight + dyslexia mode + glossed words | `StepVisualView` sentence visual | **B (this branch)**: new `visualSchema.passage` (sentence-grained, authored `narrated` highlight, tap-to-hear `terms`); dyslexia control seeded from the saved accessibility profile (Phase 4, Sage) |
| Rhythm sequencer + audio captions | `RhythmPads`, `PlaybackNonAudioTwin` | Cadence 2×8 grid + captions (Phase 5) |
| Block editor w/ keyboard reorder; code runner | `CodeGrid`, `CodeCalcRunner` | Pixel run/step/reset console (Phase 5) |
| Recording/playback + waveform | `SpeakPanel`, `RecordingConsent` | **Phase 4 outcome**: real mic-error surfacing + truthful denied state shipped; waveform and "Hear me" playback deliberately NOT shipped — `middleware.ts` sends `Permissions-Policy: microphone=()` (capture impossible at the app's own origin) and no consent record exists for retaining audio. **D — blocked on that header + a speech-capture consent flow** |
| Paint canvas | `CanvasInk` (freehand ink exists) | Muse palette/inspiration composition (Phase 5) |
| Interactive map layer (real geo) | none | **D — external**: licensed East Africa map layer not in handoff; asset contract + truthful alternate (Phase 5) |
| Movement timer / demos | `MovePanel` | **D — external**: recorded standing/seated demo media not in handoff; media contract + truthful alternate (Phase 5) |
| OCR region-linking UI + math-expression correction | none (uploads jump to READY/FAILED) | W3 review screens (Phase 6) |
| 7-rung ladder service + problem-contextual chat threading | 4-rung lesson ladder; tutor-svc chat | Phase 6 (see §11-D) |
| Switch-scanning focus engine + AAC board | `useScanTarget`, `@aivo/aac-bridge`, `AccessibilityProfile.aac*` | wire into new shells (Phases 2–6) |
| Version-conflict merge view; import bulk-accept audit | iep-contracts conflict/versioning | Phase 7 UI |
| Read-aloud (TTS) with word highlight; family translation | read-aloud present in stage runtime; i18n pipeline exists (`messages/`, crowdin) | family ES strings (Phase 8), word-highlight (Phase 3) |

## Test-topology limitations (evidence scope, not production gaps)

- **W4/W5 data-bearing pixel evidence** — the self-contained local topology
  runs no iep-svc and leaves `iep_canonical_cutover` off, so every canonical
  staff/family/student surface renders the shared not-enabled state. The
  designed data-bearing layouts cannot be produced here, so the W4/W5 browser
  goldens capture the not-enabled state ONLY (named `-notenabled-`, each
  asserting the marker before snapshotting). Designed-content coverage is the
  jsdom composition tests (`src/components/staff-iep/**`,
  `src/components/family-iep/**`) against mocked canonical payloads;
  prototype-fidelity pixel evidence for these surfaces requires the service
  topology (iep-svc up + a cut-over tenant) and is out of scope for this
  environment. W1/W2 are pixel-verified against committed prototype
  references; W3 goldens are real-content self-snapshots (no W3 prototype
  reference exists to diff against).

## External blockers (verbatim production behavior until supplied)

1. **Atlas licensed map layer** — Explorer deck renders the region activity with the licensed-layer slot in `unavailable` state: branded truthful card ("The map for this lesson isn't ready yet") + fully functional non-map clue-matching alternative. No emoji/fake map.
2. **Vigor recorded movement media (standing + seated)** — Movement mat renders illustrated instruction contract state: text+diagram instructions remain fully usable; media slot shows truthful "Demo video coming from your school" state. No stock/emoji substitutes.

## W5 §6.4–6.7 family engagement — endpoint reality (Phase 8)

Investigated against `services/iep-svc/src/routes/*` + the legacy `apps/web/src/app/api/iep/**` plane before building `/family/:learnerId/{request,requests/:id,recommendations/:id,meetings/next}`. Classification per the top-of-file scheme:

| Dependency | Class | Evidence / plan |
|---|---|---|
| Family-scoped "request a change" WRITE | **C — no endpoint** | No family-callable write exists anywhere: canonical `POST /api/iep/plans/:planId/recommendations` accepts staff JWTs (`origin: team_member` via `requireStaffOnLearner`) or the internal service token (`origin: brain_engine`) only — the `parent_request` origin value exists in `CreateRecommendationInput` but no HTTP route accepts it; canonical meeting creation (`POST /plans/:planId/meetings`) and every other meeting write is `requireStaffOnLearner`; the agent's `submit_recommendation` tool is `audiences: STAFF` in `TOOL_REGISTRY`; legacy `POST /api/iep/:learnerId/proposal/:proposalId/agree` needs `iep:write`, only *decides* an existing recommendation, and 410-retires at cutover. UI shipped: §6.4 wizard is a prepare-and-bring surface (printable/copyable request + real `FamilyAskAgent` `parent_explanation` entry, drafts on-device with honest copy) — no fake submit. Needs: a guardian-authorized `origin: parent_request` recommendation (or dedicated family-request) write in iep-svc |
| Trackable family request entity (READ) | **C — no endpoint** | Nothing real is created by the wizard (above), so `/family/:learnerId/requests/:requestId` renders the honest absent state (`TrackRequestAbsent`) — no invented timeline. Unblocks together with the write above |
| Family-facing recommendation READ + respond | **C — no endpoint** | `GET /api/iep/recommendations/:id` and the plan list are `requireStaffOnLearner` (guardian → 403); `POST /recommendations/:id/decision` requires ACTIVE team membership with `canApprove` (`requireTeamMembership` filters to case_manager/team_member/service_provider); the family overview read model exposes NO recommendations. The parent's real, family-authorized decision point in the chain is CONSENT (`POST /consents/:id/decision`, guardian-gated) which the overview DOES expose (`consentsPending`) — so `/family/:learnerId/recommendations/:recId` renders the honest state + real pending-consent facts + agent entry, decline-weight equality in copy. Needs: a family projection of open recommendations (plain-language typed-patch rendering) + a family respond/acknowledge call if product wants §6.6 verbatim |
| Family-visible meeting detail | **A (partial) / C** | Real family read = family overview `meetings`: `{id, meetingType, status, agreedTime, purpose}` only (iep-svc `read-models.ts` deliberately excludes team fields; `GET /meetings/:id`, participants, readiness, excusals are all staff-only). §6.7 renders exactly those fields + authored prep guidance; attendees/location/agenda/interpreter are honestly deferred to the school, excusal/consent implications omitted (no family-visible field). Needs (for §6.7 verbatim): family projection of participants/agenda/interpreter/location |

Pre-existing catalog wrinkle observed while adding `familyIep.engage` (not fixed here — outside file ownership): `learner.lesson.homework.upload*` (6 keys) exist in every non-en catalog but were removed from `en.json` at HEAD, so `src/i18n/__tests__/coverage.test.ts` orphan checks fail for all locales independently of this phase's strings.
