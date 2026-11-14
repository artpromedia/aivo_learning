# Backend design note — adult assessments → discovery (BD-1, BD-2, BD-3 Stage 1)

Gate A note for the red-team brief "from adult assessments to discovery"
(2026-11-06, owner decisions H-1…H-5). This lands Stage 1: the hand-off fixes
(BD-1), carrying adult answers into discovery as presentation (BD-2), and the
curriculum link that exists today (BD-3 with the interim PreK route). BD-4
(sectioned discovery across every relevant domain) and BD-5 (the play-based
PreK discovery) are Stage 2 and depend on K12-3 content; their preconditions
moved forward here (see "Graph promotion").

No feature flag, deploy, secret or console change is part of this work.
`AIVO_BASELINE_DISCOVERY_SECTIONS` is untouched.

## BD-1 — unblock the hand-off

1. **"I'm not sure" never blocks.** The web canonical builder
   (`apps/web/src/server/services/assessment/sync.ts`) maps an
   unsure/not-observed/doesn't-apply knowledge state on the three access
   questions to the explicit value `unknown`; assessment-svc accepts
   `unknown` on the parent endpoint's three enums and every consumer reads it
   as "no access signal — presentation defaults" (`deriveLegacyAccessCompatLevel`
   falls through to STANDARD). `unknown` satisfies requirement-grade
   completeness, so readiness flips. The one-off idempotent re-drive for rows
   parked as `sync_failed`/`missing_access_profile_fields` is
   `apps/web/scripts/redrive-missing-access-syncs.ts` (dry-run by default;
   `--commit` re-queues; never run against a shared environment without the
   operator runbook).
2. **Guardian consent is part of readiness.** The canonical record is the
   governance `consents` ledger (`consentType: child_data_collection` — the
   same table brain-svc's clone gate and speech-eval's capture gate read).
   The readiness loader evaluates it on every load; a missing consent adds
   the blocker `required_guardian_consent` and forces `canStart=false` even
   under an advisory start gate (consent is a legal precondition, not a
   policy preference). `canFinalize` is not consent-gated: a run that already
   started was gated at start, and parking its answers helps nobody.
   `/start` additionally refuses with the typed 409
   `guardian_consent_required` / `action: record_consent` (defence in depth
   beside the web BFF's pre-collection gate). Blocker codes now live in
   `@aivo/events` (`BASELINE_READINESS_BLOCKER_CODES`) as the producer
   contract.
3. **comms matches the producer's codes.** The "needs your decision"
   classifier imports `BASELINE_READINESS_DECISION_CODES` from `@aivo/events`
   and matches by equality; the old hand-copied list (`member_declined`, …)
   never matched anything the producer emits, so the notification never sent.
4. **learners.\* overwrite guard.** `learners.functioningLevel` /
   `learners.communicationMode` derive from the PRIMARY parent's latest row
   only, and not even from that when a human-approved adaptive-profile
   revision governs. Caregiver and co-parent submissions still record their
   own canonical rows and `learner_functioning_levels` history (now with
   `submitterRelationship` and `appliedToLearner` in the signals).
5. **Outbox atomicity.** The two `assessment.canonical_completed` outbox rows
   (brain + comms audiences) are enqueued INSIDE the transaction that inserts
   the canonical parent/teacher/therapist row
   (`enqueueCanonicalCompletionEvents`); readiness recompute runs after
   commit. A new fleet-safe sweeper
   (`jobs/canonical-completion-reconciliation.ts`, every 10 min) backfills
   outbox rows for completed assessments that have none and recomputes those
   learners' readiness — idempotent on the outbox key.
6. **Notifications.** On the "ready" transition comms notifies the parent (as
   before), every adult who contributed a completed assessment (in-app +
   push, template `baseline_ready_contributor`), and the learner — IN-APP
   ONLY (no push, no email; template `discovery_ready_learner`). "Confirmed —
   counted" stays requirement-grade-only.

## BD-2 — adult answers reach discovery (presentation only)

1. **Automatic synthesis.** Each completed canonical submission triggers the
   evidence-profile synthesis (same feature gate as the manual route,
   `AIVO_FEATURE_EVIDENCE_PROFILE_SYNTHESIS`), idempotent per evidence set
   (an unchanged bundle appends nothing), best-effort, revision stays
   `pending_review`.
2. **Deterministic presentation-only access context at /start.**
   `baseline-access-context.ts` now merges, in precedence order with
   per-field sources recorded: IEP/official > approved revision (or a
   presentation-approved one) > primary parent's canonical row >
   teacher/therapist accommodation lists > caregiver row. New fields:
   extended time, breaks, sensory (reduced motion / reduced audio), interests
   (theming only). No LLM anywhere; `unknown` contributes nothing.
3. **Rule A pinned by test:** identical θ seeds and an unsteered item pool
   whatever the access answers say
   (`test/baseline-access-presentation-only.test.ts`).
4. **H-2/H-3.** Presentation fields apply at /start straight from canonical
   rows, before any approval. The review route gained
   `action: "approve_presentation"`, allowed for the primary parent (and
   reviewers): it stamps `presentation_approved_by/at` (migration 0386) and
   NEVER touches `review_status`, placements or `effective_at`; a
   presentation-approved revision feeds the access context's revision tier
   only. Pinned by `test/profile-presentation-approval.test.ts`.
5. **Teacher-reported grade** is the second starting-point hypothesis: used
   for the θ seed only when the enrolled grade is absent/unparseable, and the
   chosen seed source is logged (`baseline_start_theta_seed_source`).

## BD-3 — the curriculum link that exists today

1. **Schema (migration 0387).** `assessment_bank_items` gains
   `graph_skill_id` + `sub_domain` (`standard_code` existed). New table
   `baseline_skill_evidence` (one row per answered graph-mapped item:
   outcome correct/incorrect/skipped + difficulty + standard code), with the
   `aivo_privacy_erasure_fence` trigger like every subject-keyed table.
2. **Import.** The importer fills `graph_skill_id` from the ADJUDICATED
   crosswalk's mapped entries only (needs_review/unmapped stay null — never
   guessed), derives `sub_domain` from the catalogue id's own structure,
   prints the per-(subject, grade) graph-skill coverage report, REQUIRES a
   graph skill on every item for v3+ banks, and syncs graph identity onto an
   already-frozen version on identical re-import (identity is adjudication
   metadata, outside the content hash — the frozen v2 re-import backfilled
   100/321 items).
3. **Loader + snapshot.** The bank loader keeps `graphSkillId`, `subDomain`
   and `standardCode` (previously dropped); they ride on `ScoredBankItem` as
   hash-excluded server-side metadata, so pinned snapshots keep verifying.
4. **Write-back.** The finalize transaction writes `baseline_skill_evidence`
   rows (stage `skill_evidence`) — SEL tasks excluded, skips never recorded
   as wrong, idempotent per (session, item). The `baseline:<subject>` mastery
   anchors are byte-identical to before.
5. **Planner.** learning-svc's lesson-shell overlays the baseline evidence
   into the prerequisite walk at the LOWEST precedence (sessions, then entry
   check, then baseline): incorrect → gap, correct → met (never
   session-grade mastery — `masteredSkillIds` is untouched), skip → unknown,
   newest session wins, subject-filtered. With no rows, behaviour is
   byte-identical to today.
6. **PreK (interim; the full mode is BD-5).** `parseGrade` knows PreK as its
   own grade below K (and "Pre-Kindergarten" no longer mis-parses as K).
   `/start` for a PreK learner never opens a scored K-12 run: it completes
   immediately as the observational session (`prek_observational_interim_v1`),
   writes the honest interim placement (delivery at K — the explicit PRE_K→K
   projection — `measured_band_extended: "PRE_K"`, every subject
   `not_measured`, no θ anywhere), enqueues the lifecycle events, and lessons
   can start straight away. Idempotent on replay.

## Graph promotion (owner instruction, 2026-11-06)

At the project owner's direction ("banks/graphs are all approved") the 32
draft Wave 1/2 skill graphs were promoted `draft → reviewed` (the promotion
is recorded in each seed file), the catalogue and crosswalk were regenerated,
and the serving-boundary test now pins the PROMOTED state. The v3 K12-3 item
tranche was deliberately left `status: draft`: its own validator
(`scripts/curriculum/k12-3-validate-bank.mjs`, enforced in CI) requires
per-item named SME reviewers through the K12-3 promotion pipeline, and
flipping 18,810 `reviewer: null` fields here would fabricate attribution.
Promoting that tranche needs the reviewer attribution to stamp.

**Superseded later on 2026-11-06, and confirmed on 2026-11-14.** The paragraph
above describes this branch when the note was written. The owner then chose
to record the review as an owner attestation that names no individual
reviewer (commit `993a95a6e`): the v3 bank is `status: reviewed`, and the
bank and all 18,810 items carry reviewer `owner-attested:2026-11-06`.
Provenance stays `ai_drafted`. On 2026-11-14 the owner confirmed that their
approval covers the bank, and `bank.json` now carries an `attestation`
(`owner-attested:2026-11-14`) bound to the sha256 of the item content. The
current record is `docs/curriculum/k12-3/README.md`. Import, calibration and
runtime delivery of v3 items are still separate decisions.

## Test evidence

- assessment-svc: full suite green locally on a fresh Postgres with v1+v2
  banks imported, except two pre-existing environment failures also present
  on the merge base (`problem-session-ledger-service-auth` and the
  certified-database gate). New suites: `bd1-handoff`,
  `baseline-access-presentation-only`, `profile-presentation-approval`,
  `bd3-curriculum-link`; consent-aware fixtures across the baseline suites
  (the fixture now records consent the way real onboarding does).
- comms-svc: suite green; the decision-code tests now pin the PRODUCER's
  codes and prove the legacy copies never match.
- packages/db: migration cycle + fence tests green (the new table carries
  the erasure fence); skill-graphs and curriculum script suites green.
- apps/web: builder tests pin the `unknown` mapping both ways.
- e2e: `baseline-readiness.e2e.spec.ts` gained the consent-blocker scenario;
  the pass-count floor rose 16 → 17; `newFamily` records consent like real
  onboarding (and S28a's family explicitly does not).

## Deferred (Stage 2)

- BD-4 sectioned discovery across every relevant domain (needs K12-3 items
  keyed to graph skills, per subject).
- BD-5 play-based PreK discovery (needs the 199 PreK universe entries
  authored and SME-reviewed).
- ~~v3 item-tranche review promotion (needs named reviewer attribution).~~
  Done as an owner attestation; see the note under "Graph promotion". An
  independent subject-specialist review with named reviewers is not recorded.
- FD-1…FD-4 are the frontend hand-off (Devin).
