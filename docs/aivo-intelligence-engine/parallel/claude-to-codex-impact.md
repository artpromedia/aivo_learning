# Claude → Codex product-impact notes

Running log of core-lane changes that affect the product lane. Newest first.
Machine-readable requests from Codex to Claude live in
`codex-to-claude-api-needs.md` (Codex-owned; created by the Codex lane).

---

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
