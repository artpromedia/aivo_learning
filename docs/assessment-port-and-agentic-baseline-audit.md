---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Assessment Port & Agentic Baseline — Audit and Implementation Report

**Source repo:** `AIVO-LMS` · **Target repo:** `AIVO-LEARNING-ENTERPRISE-READY`
**Date:** 2026-06-25 · **Branch:** `claude/cool-rubin-65mu82`
**Machine-readable matrix:** [`./assessment-port-and-agentic-baseline-matrix.json`](./assessment-port-and-agentic-baseline-matrix.json) (49 rows)

---

## 0. How to read this report

This document does two things:

1. **Audits** whether the complete parent-assessment system from `AIVO-LMS` has been
   ported into the target, and whether its outputs genuinely inform a comprehensive,
   adaptive learner baseline — tracing every signal from UI → persistence → planning →
   learner interaction → scoring → insight → parent reporting → lesson personalization.
2. **Implements** the single highest-leverage P0 fix end-to-end (a real, tested,
   evidence-backed parent-insight engine that removes the "single global functioning
   level" shortcut) and lands the audit artifacts.

This is a multi-phase initiative (the brief spans 7 phases). **It is not all done.** What
*is* done is stated plainly in §6 and §8; everything else is enumerated as a prioritized
backlog in §7 and the matrix. No stub or mock is presented as finished work.

---

## 1. Non-negotiable clinical & product boundary

AIVO is an educational personalization platform, **not** a medical diagnostic service. The
implementation in this change enforces the boundary in code, not just in prose:

- The parent-insight engine (`services/assessment-svc/src/services/parent-insight.ts`)
  **never** asserts a learner "has"/"does not have" a condition. A
  `assertNoDiagnosticClaims()` guard scans all AIVO-authored narrative for diagnostic
  patterns and **throws** before a profile can ship; the route fails closed on violation.
- A reported diagnosis is stored as a `DocumentedCondition` with `usedToSetAbility: false`
  and is provably *not* used to set ability — a unit test asserts the academic priors are
  byte-identical with and without a diagnosis present.
- Access/communication/motor support needs (AAC, hand-over-hand, switch, eye-gaze) emit an
  explicit *access ≠ ability* guard insight and never lower academic priors.
- Referral indicators carry fixed uncertainty + qualified-professional language and
  `isDiagnosis: false`.
- Every insight distinguishes the seven required evidence classes via `evidenceType`
  (`reported` / `observed` / `documented` / `inferred`), `confidence`,
  `contradictions`, `missingEvidence`, plus an instructional/assessment implication split.

---

## 2. Method

Four read-only tracing passes mapped both repos end-to-end (parent-assessment ×2,
adaptive-baseline ×2). Findings below cite concrete files. The engine and route added in
this change were verified with `node --test` (16/16 passing) and `tsc --strict`
(clean) — see §8.

---

## 3. Seam A — Parent assessment: rich intake vs. thin canonical model

### 3.1 Source (`AIVO-LMS`) — rich but already truncating

- **Intake:** a 12-step / 17-section / 40+-field wizard.
  `apps/web-v2/app/parent/learners/[learnerId]/assessment/page.tsx` +
  `apps/web-v2/lib/validators/parent-assessment.ts` (basics, developmental history,
  strengths, frustration, grade/subjects, attention, pace, communication + learning
  profile, reading, math, sensory, accommodations, homework, goals, motivation, concerns).
- **Three competing stores:** `web_parent_assessments` (full JSONB,
  `packages/db/.../web-domain.ts`), the sparse canonical `parent_assessments`
  (`packages/db/.../assessments.ts`), and an in-memory map.
- **Truncation:** `services/assessment-svc/.../parent-assessment.ts` persists only
  `communicationMode/deviceInteraction/responseMethod/attentionSpan/diagnoses/responses`;
  `services/brain-svc/.../clone_pipeline.py` derives a coarse functioning level from 3
  signals and uses diagnoses as a global signal.

### 3.2 Target (`AIVO-LEARNING-ENTERPRISE-READY`) — regressed and orphaned

- **Intake regressed to 6 sections / 10 questions:**
  `apps/web/src/lib/assessment/instrument.ts` captures only `focus`, `interests`,
  `sensory`, `energy`, `comfort` (reading/math), `goals`. **No** diagnoses, communication
  mode, developmental history, writing/language, working memory, frustration triggers,
  motor access, accommodations, pace, or concerns.
- **Canonical service flow is orphaned:**
  `services/assessment-svc/src/routes/parent-assessment.ts` (`POST /api/assessments/parent`)
  and `services/assessment-svc/src/services/level-router.ts` exist and write
  `parent_assessments` + `learner_functioning_levels` + `learners.functioningLevel` — but
  **the web app never calls them.** Web writes its own `learner_assessments` instead.
- **The only "insight" is a single global level.** `determineFunctioningLevel()` collapses
  3 signals into one of `STANDARD/SUPPORTED/LOW_VERBAL/NON_VERBAL/PRE_SYMBOLIC`. The brief
  explicitly forbids "a single global 'functioning level' as a substitute for a
  multidimensional profile."
- **Diagnoses captured but ignored** — `parent_assessments.diagnoses` is logged in audit
  (`diagnosisCount`) and never read downstream.
- **Web BFF does not audit section saves;** no assessment-specific consent linkage.

**Verdict:** The parent assessment is **partially ported and disconnected.** The richer
source capability was *not* carried over to the target web/mobile UI, and the target's own
canonical service path is dead code.

---

## 4. Seam B — The baseline learners actually experience

### 4.1 The adaptive engine is real…

`packages/adaptive-baseline/src/index.ts` is a genuine 2-PL IRT engine: `itemProbability`,
`itemInformation` (Fisher), an Elo-style θ update, `pickNextItem`, SE-based `shouldStop`
(MIN 6 / MAX 20), `buildLearningProfile` (modality fit, processing speed, frustration
tolerance), and `estimateSubjectThetas` (per-subject θ). The DB even has the right tables:
`adaptiveBaselineSessions`, `learnerProfiles`, `baselineItemResponseLogs` (calibration),
`baselineItemAudits` (responsible-AI).

### 4.2 …but the visible baseline does not use it

- The production baseline is a **prebuilt fixed batch of ~42 LLM-generated MCQs**:
  `services/assessment-svc/src/routes/learner-baseline.ts` → ai-svc
  `/api/ai/generate-baseline` (`services/ai-svc/.../routes/generate.py`, "Generate EXACTLY
  6 questions per subject for these 7 subjects … 42 questions total"). The whole set is
  returned at once.
- The server-authoritative `/api/assessments/adaptive-baseline/{start,respond,finalize}`
  routes exist but are **never called by any client** (grep: zero non-test callers);
  `adaptive_baseline_sessions` is never populated.
- Persistence stores only `score`/`total`/`responses`
  (`apps/web/src/app/api/learners/[learnerId]/baseline/route.ts`). **No θ, no
  multidimensional profile, no downstream adaptation** beyond the global functioning level.

This is precisely the anti-pattern the brief calls out: "An LLM generates a fixed batch of
42 multiple-choice questions and that batch is described as agentic," and "the adaptive
service is used only for tests."

**Verdict:** The production baseline is **NOT adaptive and NOT server-authoritative.** The
adaptive engine is well-built but unwired aspirational infrastructure.

---

## 5. Duplicate-model analysis (brief §3)

| Representation | File | Role | Problem |
|---|---|---|---|
| `learner_assessments` | `apps/web/src/server/db/schema/assessments.ts` | Web intake answers (role-tagged) | Source of truth for the thin 6-section UI |
| `web_parent_assessments` | `packages/db/.../web-domain.ts` | Web draft buffer (JSONB) | Redundant with the above |
| `parent_assessments` | `packages/db/.../assessments.ts` | Canonical service model | **Orphaned** — never written by web |
| `learner_functioning_levels` | `packages/db/.../assessments.ts` | Derived global level | Built from the orphaned table |

There is **no single canonical parent-assessment source of truth.** The brief requires one
owned by `assessment-svc`. This change adds the **canonical insight contracts** in the
service (`CanonicalParentAssessment` + `ParentAssessmentInsightProfile`) and a route that
normalizes both response-key conventions into them — the first concrete step toward
unification — but the *persistence* unification + backfill remains open (P0 in §7).

---

## 6. Data-flow: current vs. intended

**Current (target, as audited):**

```text
Parent (web) ──► learner_assessments (6 sections)        [thin]
                 web_parent_assessments (draft)           [redundant]
parent_assessments / level-router ── orphaned ──► learners.functioningLevel  [single global level]
diagnoses ──► (logged, then ignored)

Learner ──► "Start baseline" ──► ai-svc generate-baseline ──► 42 fixed MCQs ──► score/total
            (adaptive-baseline engine + start/respond/finalize routes = UNUSED)
            ──► learners.functioningLevel only ──► lessons
```

**Intended (brief) — and where this change lands:**

```text
Parent intake (rich, canonical)
  └─► canonical parent_assessments  ◄── teacher / therapist / IEP informants
        └─► [NEW] ParentAssessmentInsightProfile  (domain insights, contradictions,
              missing evidence, confidence, referral indicators — non-diagnostic)
              └─► assessment planner (evidence requirements per domain)
                    └─► server-authoritative adaptive baseline session (item-by-item)
                          └─► evidence synthesis ─► comprehensive baseline profile
                                └─► parent / staff result  +  lesson personalization
```

The bracketed `[NEW]` node is implemented and tested in this change; the planner →
server-authoritative session → comprehensive profile → personalization chain is the P0
backlog.

---

## 7. Prioritized gap backlog (mapped to the brief's phases)

### P0 — blocks the core promise
- **Unify the canonical parent-assessment model + persistence** (Phase 1). Retire the
  orphaned/duplicate stores; one store owned by `assessment-svc`; idempotent web/mobile
  sync + backfill. *(Contracts landed; persistence open.)*
- **Capture the missing intake areas in web/mobile** (Phase 1) — diagnoses, communication
  mode, device/response method, developmental history, writing/language, motor access,
  accommodations, concerns. The engine already consumes them once captured.
- **Route the production baseline through the server-authoritative adaptive session**
  (Phase 3) — call `start/respond/finalize`, persist `adaptive_baseline_sessions`
  per-item, retire the fixed 42-MCQ batch behind a flag.
- **Make the item bank server-authoritative** (Phase 3) — immutable versioned bank
  snapshot; server resolves scoring key/params; reject unserved/stale/duplicate items.
- **Produce + persist the multidimensional baseline profile and consume it downstream**
  (Phases 5–6) — populate `learner_profiles`; persist personalization decisions with
  provenance.

### P1 — major gaps
- Deprecate the single global functioning level as the primary profile (Phase 2). *(Engine
  replacement landed; level-router retirement open.)*
- Evidence-sufficiency stopping with per-domain `DomainEvidenceRequirement` (Phase 4).
- Calibrated/versioned item banks: IRT params, exposure control, DIF review, recalibration
  (Phase 3/7).
- Valid nonverbal/AAC/switch/eye-gaze/pre-symbolic baseline paths in the runner (Phase 4).
- Surface insights in parent/teacher/therapist/learner/quality views (Phase 5). *(Engine +
  route expose the data; UIs open.)*
- Audit web section-saves; assessment-specific + sensitive-data consent (Phase 1/7).

### P2 — secondary
- Restore remaining intake fields (motivation, routines, pace, sensory-seeking, EF ratings).
- Render rich activity surfaces with server-side scoring instead of MCQ collapse (Phase 4).

The full per-capability breakdown (15 columns × 49 rows) is in the matrix JSON.

---

## 8. What this change implements (verified)

Three coherent slices landed across the audit's Phase 2 (insights), Phase 1
(canonicalization), and Phase 3 (server-authoritative adaptive baseline). All logic is
pure and unit-tested; the routes are typechecked against the real module types.

### Phase 2 — evidence-backed parent insights
- `services/assessment-svc/src/services/parent-insight.ts` — pure, deterministic insight
  engine + clinical-boundary guard. Produces a `ParentAssessmentInsightProfile`:
  evidence-backed strengths/interests; `DomainInsight`s for communication, social
  interaction, sensory, executive function, emotional regulation, adaptive skills, motor
  access, attention & endurance; `AcademicDomainPrior`s (reported comfort → **hypothesis to
  test**, never a placement); modality hypotheses; access requirements; accommodation
  evidence; planning constraints; documented conditions; contradictions; missing evidence;
  referral indicators; confidence-by-domain. `assertNoDiagnosticClaims()` fails closed.
- `services/assessment-svc/src/routes/parent-insights.ts` —
  `GET /api/assessments/parent/:learnerId/insights`.

### Phase 1 — one canonical parent-assessment model
- `services/assessment-svc/src/services/canonical-assessment.ts` — the single schema:
  `CANONICAL_SCHEMA_VERSION` + `CANONICAL_SECTIONS`, an **idempotent** `normalizeToCanonical`
  (maps both the web `${section}.${field}` and the legacy validator keys + scalar columns
  into one model), `validateCanonicalAssessment`, `canonicalToSections` (versioned JSONB
  envelope), `backfillLegacyParentRow`, and `normalizeInformants`.
- Wiring: `routes/parent-assessment.ts` (POST) now normalizes + validates + persists a
  versioned canonical envelope alongside the legacy keys; `routes/parent-insights.ts`
  reads it via `backfillLegacyParentRow` (so the route and POST share one normalizer).

### Phase 3 — server-authoritative adaptive baseline
- `services/assessment-svc/src/services/baseline-bank.ts` — server-authoritative bank:
  `ScoredBankItem` (psychometrics + answer key), immutable content-hashed `BankSnapshot`,
  `toRenderSafeItem` (strips difficulty/discrimination/skill/subject/key) + `assertRenderSafe`,
  server-side `scoreResponse`, and `verifySnapshot` drift detection.
- `services/assessment-svc/src/services/baseline-session.ts` — orchestrator wrapping the
  real `@aivo/adaptive-baseline` engine + runner; the client sends only
  `{ servedActivityId, response, responseTimeMs }`, never the bank or `correct`.
- `services/assessment-svc/src/services/baseline-bank-provider.ts` — builds the snapshot
  from `@aivo/item-bank` (deterministic per learner → stable hash).
- `services/assessment-svc/src/routes/baseline-run.ts` —
  `POST /api/baseline/:learnerId/{start,respond,finalize}`; persists `adaptive_baseline_sessions`
  per item and upserts the multidimensional `learner_profiles` on finalize.

**Edited:** `lib/audit.ts` (+`PARENT_INSIGHT_GENERATED`), `index.ts` (route registration).

**Verification**
- `node --test`: **39/39 passing** — parent-insight (17), canonical-assessment (9),
  baseline-session (13: psychometric simulations + §6 security invariants — higher ability ⇒
  harder items + higher θ, struggle ⇒ easier, reading difficulty does not suppress math,
  per-subject θ can differ, the selector spans domains; render-safety, server scoring,
  unserved/stale/duplicate rejection, snapshot-drift rejection, resume).
- `tsc --strict` (the service's ES2022 + bundler settings): every new module clean; both
  wired routes clean against the real module types (external workspace deps stubbed for the
  isolated check).
- Runtime-verified via Node's native type-stripping (the workspace has no installed
  `node_modules`); the committed tests use the repo's standard `tsx --test` convention and
  run under CI unchanged.

### Follow-up wave (items 1–4) — calibration, intake breadth, downstream effect

- **Item 3 — IRT calibration.** `services/assessment-svc/src/services/baseline-difficulty.ts`
  derives per-item difficulty (authored IRT when present, else a transparent grade-band-distance
  proxy relative to the learner) and is wired into the bank provider — replacing the uniform
  `difficulty:1`. 7 unit tests.
- **Item 2 — intake breadth.** The shared instrument
  (`apps/web/src/lib/assessment/instrument.ts`) gains 11 sections (communication mode, device
  interaction, response method, diagnoses, services, writing, motor access, frustration,
  accommodations, pace, parent concerns) whose option ids are the canonical enum values. They
  auto-render on web + mobile (no renderer change), have full `en.json` + mobile copy (verified:
  no rendering gaps, i18n coverage gate passes), and flow into the canonical model via the
  extended `normalizeToCanonical` (new keys + enum mapping, unit-tested).
- **Item 4 — downstream effect + provenance.** Baseline finalize
  (`routes/baseline-run.ts`) now calls `applyBaselineDeliveryLevel` (writes
  `learners.curriculumAlignment` → consumed by learning-svc for lesson difficulty/pacing) and
  records an auditable decision-provenance entry in `brain_profile_changes`
  (`baseline-decision-provenance.ts`: evidence, rule version, confidence, effective date;
  non-diagnostic). 5 unit tests.

**Verification (this wave):** `node --test` **53/53** across the five assessment-svc suites;
`tsc --strict` clean for every module + the wired routes/provider; the instrument + mobile copy
typecheck and the i18n coverage gate passes (verified by running its own logic over all 10 locales).

### Client cutover + bridge (item 1 client side + item 2 bridge)

- **Feature flag** `adaptiveBaselineV2` (`packages/feature-flags`) gates the cutover (env
  `AIVO_FEATURE_ADAPTIVE_BASELINE_V2`, tenant-overridable, defaults OFF). All four flag sites +
  the meta entry + the flag test literal updated; verified the resolver returns it (OFF by
  default, ON when set) and the package typechecks (the only `tsc` notes are pre-existing
  `process`/`@types/node` ones).
- **Web client API** `apps/web/src/lib/api/baseline-new.ts` —
  `start/respond/finalize` via the BFF proxy (`/api/bff/assessment/api/baseline/*`, which mints the
  learner JWT); the client sends only a raw choice, never the bank/params/correctness. Typechecks
  against the real `viaServiceWrite`/`Result` shapes.
- **Adaptive runner page** `apps/web/src/app/onboarding/baseline-adaptive/page.tsx` — one
  render-safe item at a time, server-scored; completion → brain-review. *(React/Next — written to
  match the existing baseline page; compile-only here, needs `pnpm web:build`/E2E to verify.)*
- **Web→assessment-svc bridge** `apps/web/src/server/services/assessment/sync.ts`, wired into the
  section-save route: best-effort push of the web instrument answers to assessment-svc's parent
  endpoint (which normalizes them into the canonical envelope). No-op in PGlite mode or until the
  required canonical fields exist; never blocks the save. Typechecks against the real token-mint +
  service-URL shapes.

**Still required (needs the running app / data to verify):** route the onboarding flow to
`/onboarding/baseline-adaptive` when the flag is on (the page + flag + client API are ready);
runtime/E2E verification of the runner page + bridge; populate authored IRT params in the
item-bank seeds + add the recalibration/quarantine loop; retire the duplicate
`web_parent_assessments` store + run the backfill; promote the canonical contracts to a shared
`@aivo/assessment-contracts` package; surface the insight/baseline profile in the
parent/teacher/learner UIs.

---

## 9. Definition-of-done status

| Brief DoD item | Status |
|---|---|
| Complete parent assessment ported & verified (web+mobile) | ◑ canonical model + persistence landed; web/mobile capture UI open |
| One canonical, versioned parent-assessment source of truth | ◑ **schema + idempotent normalizer + validation + backfill + POST persistence landed**; retire duplicate stores open |
| Parent responses → evidence-backed, domain-specific insights | ✅ **implemented + tested** |
| Live baseline uses server-authoritative adaptive session | ◑ **server API implemented + tested**; client cutover open |
| Next activity selected on accumulated evidence | ✅ **server-side selection + simulations passing**; client cutover open |
| Academic item banks calibrated & versioned | ◑ versioned immutable snapshot + hash + **derived difficulty (grade-band proxy / authored-IRT-ready)** landed; seed IRT params + recalibration loop open |
| Coverage across academic/communication/EF/sensory/motor/SEL/adaptive | ◑ insight side covered **+ intake broadened to 17 sections (comms/device/motor/accommodations/etc.)**; baseline task breadth via bank open |
| Nonverbal/AAC/switch/eye-gaze/pre-symbolic valid paths | ◑ flagged from intake + access requirements emitted; runner surfaces open |
| Rich activities rendered, not reduced to MCQ | ◑ render-safe surface contract landed; non-MCQ surfaces open |
| Completion gated by evidence sufficiency | ◑ SE + MIN/MAX stop wired; per-domain requirements open (Phase 4) |
| Result includes confidence, contradictions, missing evidence, provenance | ✅ insight profile + baseline snapshot ref/provenance |
| Results produce concrete lesson/support changes | ◑ finalize writes learner_profiles **+ applies the delivery level (→ learning-svc) + records provenance**; parent-facing UI/approval open |
| AIVO never presents output as a diagnosis | ✅ **guarded in code + tested** |
| Professional referral recommended w/o diagnostic certainty | ✅ **implemented + tested** |
| All P0/P1 gaps implemented | ◑ 8 P0/P1 core slices landed (see matrix `DONE(core)`); rest backlogged |
| Unit/integration/sim/security/a11y/E2E pass | ◑ 39 unit + simulation + security tests added; integration/a11y/E2E open |

✅ done · ◑ partial · ❌ open

---

## 10. Recommended next step

The Phase 1 canonical model and the Phase 3 server-authoritative baseline API are now
landed and tested server-side. The remaining critical-path work is **client cutover and
calibration**:

1. Point the production web + mobile baseline runners at `POST /api/baseline/*` and retire
   the ai-svc fixed 42-MCQ batch behind a tenant-scoped flag (compare adaptive vs. legacy
   before removing the fallback).
2. Add the missing parent-intake sections to web/mobile (diagnoses, communication mode,
   device/response method, developmental history, writing/language, motor access,
   accommodations, concerns) — the canonical model and insight engine already consume them.
3. Calibrate authored IRT `b`/`a` parameters into the bank snapshot so item-by-item
   difficulty adaptation is psychometrically grounded, and add the recalibration/quarantine
   loop (Phase 7).
4. Consume the `learner_profiles` artifact in lesson selection/pacing with decision
   provenance (Phase 6), and surface insights/profile in the parent/teacher/learner views
   (Phase 5).
