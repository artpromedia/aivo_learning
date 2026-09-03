# 14-Tutor Agentic Completeness — K-12 Implementation Program

**Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` (audited reference — this
branch starts exactly there).
**Branch:** `claude/tutor-implementation-e2e-k12-ra8xda`
**Source of requirements:** the AIVO 14-Tutor Agentic Completeness red-team
prompt pack (Prompt 0A shared foundation + 14 per-tutor prompts) and the
design-handoff package (Foundation Shell V2 + 14 world specs + QA Master
Matrix, G1–G6 production paths).

## What this program implements

### 1. Shared foundation (Prompt 0A)

- **Frozen contracts** in `@aivo/aivo-intelligence-contracts`:
  `TutorLearningPlanV2`, `TutorAdaptiveStateV2`, `TutorMisconceptionEvidence`,
  `TutorMasteryEvidence`, `TutorTransferEvidence`, `TutorRetentionSchedule`,
  `TutorPlanRevision`/`TutorReplanRequest`, `TutorOutcomeRecordV1`, and the
  versioned per-tutor `TutorPedagogyPack` (`tutor-plan.ts`,
  `tutor-pedagogy.ts`). Validators fail closed: a plan that skips
  prerequisites, context, independent application, novel transfer, or
  retrieval is invalid by construction; mastery criteria cannot be built from
  completion/time/praise signals; adaptive state refuses clinical and
  identity material by shape and by key-scan; learner-facing rationale is
  validated clinical-language-free.
- **Three-layer architecture** in `services/tutor-svc`:
  - `TutorLearningPlanner` (`src/agent/planner.ts`) — deterministic
    pre-session composition from the tutor definition, its pedagogy pack, a
    reviewed content pack, signed skill graphs, and the consent-minimized
    adaptive state. Never a model call; refuses non-authored bands without
    the explicit scaffold affordance.
  - The existing bounded turn agent (`src/agent/orchestrator.ts`), now fed a
    versioned pedagogy/plan context block (`src/agent/pedagogy-context.ts`).
    The guard chain (action policy → SessionMachine mirror → ladder) is
    unchanged; richer context never widens what the model may do.
  - `TutorOutcomeUpdater` (`src/agent/outcome-updater.ts`) — post-session
    evidence bundle with supported vs independent channels separated at
    capture (support consumed downgrades, never upgrades), transfer counted
    only when independent + demonstrated + genuinely novel, retention
    schedule anchored, and adult recommendations human-gated by shape.
  - Server-authoritative remediation (`src/agent/replan.ts`) — replacement
    segments come from the reviewed pack's reteach/instruction material and
    the taxonomy's structural remediation; cross-phase remediation inserts
    (never deletes a required phase); refusals are honest; versions bump and
    the cursor is pinned so revision cannot desynchronize the shell.
- **Persistence** (`packages/db`, migration `0259_tutor_learning_plans` (renumbered from 0248 when the model-program migration chain 0248-0258 merged)):
  `tutor_learning_plans` (immutable, versioned plan documents — revisions
  insert the next version) and `tutor_outcome_records` (outcome bundles with
  a denormalized `next_review_at` for the retrieval scheduler).
- **Routes** (`src/routes/learningPlan.ts`): `POST/GET
  /api/tutor/agent/session/:sessionId/plan`, `POST …/replan`,
  `POST …/outcome` — all behind the existing auth/RBAC/learner-scope gates;
  learners read the clinical-language-free projection, adults/service read
  full provenance.

### 2. Per-tutor pedagogy packs

One versioned `TutorPedagogyPack` per tutor under
`src/agent/pedagogy/<tutor>.pedagogy.ts`: teaching cycle, domain
representation ladder, misconception taxonomy (namespaced
`<tutor>.<code>`, each entry with observable signals and STRUCTURAL
remediation), tool policy with domain rules, transfer context families,
complete PRE_K–12 register ladder with age-respect notes at grade 6+, safety
boundaries (hard gates for echo/compass/pixel/spark/harmony/chrono/vigor/
muse with escalation paths), and honest fallbacks. Registry + validation:
`src/agent/pedagogy/registry.ts`, certified by
`tests/agent-pedagogy-packs.test.ts`.

### 3. Honest K-12 coverage

- **The machine gate now exists**: `pnpm curriculum:coverage`
  (`services/tutor-svc/scripts/curriculum-coverage-check.ts`) — the check
  every tutor mode file cites. An authored band requires ≥3 active
  production items (summed over the tutor's subjects, counted only through
  `@aivo/item-bank` coverage-query) AND a production-ready skill graph
  covering the band. Violations exit 1; promotable scaffold bands are
  reported without being auto-flipped.
- **Graph readiness substrate**: `@aivo/skill-graphs` now carries
  `SkillGraphStatus`/`SkillGraphAttestation` and an attestation registry
  (`src/attestations.ts`). A graph backs an authored claim only when it is
  non-draft AND attested. Pre-K foundations graphs (0.1.0-draft, single
  placeholder skills) remain unattested by design.
- **Content depth**: per-band production items authored across every tutor's
  subjects to clear the ≥3-per-band bar for K-12, and skill-graph band gaps
  closed additively (speech K-2 nodes, executive function 8-12, K-2 band
  nodes for the K2 graphs, HS bands where missing).

## Provenance and review posture (read this before trusting a claim)

- Items and graph extensions added by this program were **authored in a
  Claude Code session** grounded in the shipped skill graphs and published
  standards frameworks. They pass the machine gates (typecheck, band decode,
  graph validation, coverage counts) and are recorded here for **operator
  ratification** — the same DELEGATED posture the training-dataset approvals
  use (`ml/datasets/tutor-agent/RIGHTS_AND_REVIEW.md`, reason codes in
  `src/agent/profiles.ts`).
- Graph attestations added by this program record **exactly what was
  checked** (standards-code spot checks, prerequisite sanity, band labels).
  `aivo-production-posture@1118c73` entries record the pre-existing
  production posture of graphs that already backed authored bands at the
  audited SHA; they invent no new review.
- **Human subject-matter review remains required before any newly promoted
  band is exposed to production learners.** The coverage gate makes the
  claim checkable; it does not substitute for the human review the release
  rule demands.

## Release rule (unchanged, now enforceable)

A tutor × band ships only when: coverage gate green for the band AND the
per-tutor scorecard passes at the exact release SHA AND lifecycle admits it
(`tutor_agent_lifecycle` stage + rollout percent + kill switches). All 14
tutors remain `deploymentStage: "offline"`, `rolloutPercent: 0` — nothing in
this program flips production exposure by itself. Certification evidence
binds to digests via the existing eval-gate/scorecard machinery
(`src/agent/eval-gate.ts`, `src/certification/verify-scorecard.ts`).

## Test surface added by this program

- `tests/agent-learning-plan.test.ts` — foundation behavior (adaptive-state
  redaction/consent, planner loop-completeness and refusals, structural
  replan, evidence-channel integrity, mastery integrity).
- `tests/agent-pedagogy-packs.test.ts` — 14 packs × declared bands ×
  age-respect × hard gates.
- `tests/agent-k12-journey.test.ts` — every tutor × K-12 band × declared
  functioning level: plan composition, full journey (miss → replan →
  independent + novel transfer → mastery), supported-only evidence withheld
  from mastery, honest failure paths. Journey fixtures certify the
  MACHINERY; `pnpm curriculum:coverage` certifies real content — both must
  be green, neither substitutes for the other.
- Contract tests in `@aivo/aivo-intelligence-contracts`
  (`tutor-plan.test.ts`).
