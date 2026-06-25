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

**New files**
- `services/assessment-svc/src/services/parent-insight.ts` — pure, deterministic,
  dependency-free insight engine + canonical contracts + clinical-boundary guard.
- `services/assessment-svc/src/routes/parent-insights.ts` —
  `GET /api/assessments/parent/:learnerId/insights`; loads the canonical parent row +
  teacher/therapist informants, normalizes both repos' response-key conventions into the
  canonical model, runs the engine, fails closed on any boundary violation, and emits a
  `PARENT_INSIGHT_GENERATED` sensitive-read audit event.
- `services/assessment-svc/test/parent-insight.test.ts` — 16 unit tests.

**Edited**
- `services/assessment-svc/src/lib/audit.ts` — added the `PARENT_INSIGHT_GENERATED` event
  type.
- `services/assessment-svc/src/index.ts` — registered the new route.

**The engine produces** (`ParentAssessmentInsightProfile`): evidence-backed strengths &
interests; `DomainInsight`s for communication, social interaction, sensory processing,
executive function, emotional regulation, adaptive skills, motor access, attention &
endurance; `AcademicDomainPrior`s for reading/writing/math/language (reported comfort →
**hypothesis to test**, never a placement); modality hypotheses; access requirements;
accommodation evidence; assessment-planning constraints; documented conditions;
contradictions; missing evidence; referral indicators; and confidence-by-domain.

**Verification**
- `node --test` on the engine: **16/16 passing** (insight validity, missing-evidence →
  lower confidence, contradiction surfacing, diagnosis-does-not-set-ability, concerns
  treated as hypotheses, AAC/hand-over-hand do not lower ability, referral uncertainty
  language, the safety guard catching a planted diagnostic claim, determinism).
- `tsc --strict` (ES2022 + bundler + the service's settings): engine clean; route clean
  against the real engine types (external workspace deps stubbed for the isolated check).
- Tests are runtime-verified via Node's native type-stripping since the workspace has no
  installed `node_modules`; the committed test uses the repo's standard `tsx --test`
  convention and runs under CI unchanged.

---

## 9. Definition-of-done status

| Brief DoD item | Status |
|---|---|
| Complete parent assessment ported & verified (web+mobile) | ❌ open (P0 capture + Phase 1) |
| One canonical, versioned parent-assessment source of truth | ◑ contracts landed; persistence open |
| Parent responses → evidence-backed, domain-specific insights | ✅ **implemented + tested** |
| Live baseline uses server-authoritative adaptive session | ❌ open (P0, Phase 3) |
| Next activity selected on accumulated evidence | ❌ open (engine exists, unwired) |
| Academic item banks calibrated & versioned | ◑ table exists; loop open |
| Coverage across academic/communication/EF/sensory/motor/SEL/adaptive | ◑ insight side covered; baseline side open |
| Nonverbal/AAC/switch/eye-gaze/pre-symbolic valid paths | ◑ flagged from intake; runner open |
| Rich activities rendered, not reduced to MCQ | ◑ normalizer exists; render/score open |
| Completion gated by evidence sufficiency | ❌ open (P1, Phase 4) |
| Result includes confidence, contradictions, missing evidence, provenance | ✅ on the insight profile |
| Results produce concrete lesson/support changes | ❌ open (P0, Phase 6) |
| AIVO never presents output as a diagnosis | ✅ **guarded in code + tested** |
| Professional referral recommended w/o diagnostic certainty | ✅ **implemented + tested** |
| All P0/P1 gaps implemented | ❌ one P0 slice done; rest backlogged |
| Unit/integration/sim/security/a11y/E2E pass | ◑ engine unit tests added; broader suites open |

✅ done · ◑ partial · ❌ open

---

## 10. Recommended next step

Land Phase 1 capture+persistence so the engine runs on real, complete data, then Phase 3
(route the baseline through the server-authoritative adaptive session). Those two unlock the
majority of the remaining DoD items and make the insight profile fed by — and feeding —
genuinely adaptive evidence.
