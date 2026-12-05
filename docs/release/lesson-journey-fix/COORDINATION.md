# Lesson journey fix: coordination board

Shared channel for the four-agent fix of `docs/release/2026-12-05-lesson-journey-e2e-audit.md`, following `docs/release/2026-12-05-lesson-journey-fix-agent-prompts.md`.

- Integration branch: `ccr-586d77dd-r9ib4p` (the lead's session branch; it already contains `fix/lesson-shell-objective-coverage` at `aed8a6b8`). Teammate branches: `fix/lesson-journey-e2e-codex`, `fix/lesson-journey-e2e-devin`, `fix/lesson-journey-e2e-ag`, each created from the integration branch.
- Lead: Claude Code. Teammates: Codex, Devin, Antigravity.
- Each agent edits only its own task rows and appends to the handoff log. The lead owns the structure of this file.

## Contracts

TypeScript source of truth: `packages/aivo-intelligence-contracts/src/lesson-journey.ts`, exported from the package index. Zod validators are in `src/schema.ts`; JSON Schema artifacts for Python readers are in `packages/aivo-intelligence-contracts/schemas/`:

| Contract | JSON Schema | Producer | Readers |
| --- | --- | --- | --- |
| `TeacherMaterialResponse` (and `TeacherMaterialExcerpt`) | `TeacherMaterialResponse.schema.json` | family-svc (DV1) | learning-svc (CC6) |
| `InstructionalTargetResponse` | `InstructionalTargetResponse.schema.json` | learning-svc (CC5) | web Today composer (AG1) |
| `LearnerHistoryForGeneration` | `LearnerHistoryForGeneration.schema.json` | learning-svc (CC10) | ai-svc (CX5) |
| `CurriculumSourceHonesty` | `CurriculumSourceHonesty.schema.json` | brain-svc resolver (CX7) | learning-svc (CC8), family-svc hub (DV8), recommendation-svc (DV11) |
| `ObjectiveCoverageLearning` | `ObjectiveCoverageLearning.schema.json` | learning-svc coverage route (DV10) | web (AG2), recommendation producer (DV11) |
| `ClassObjectiveStatusSignalMetadata` | `ClassObjectiveStatusSignalMetadata.schema.json` | recommendation producer (DV11) | recommendation-svc rules (DV11) |
| `CurriculumSourceFallbackSignalMetadata` | `CurriculumSourceFallbackSignalMetadata.schema.json` | recommendation producer (DV11) | recommendation-svc rules (DV11) |

Caps and vocabularies (constants in the same module):

- Teacher material: kinds `passage | worked_example | practice_item | vocabulary | method`; at most 6 excerpts, 1200 characters each, 4000 in total. `capTeacherMaterial` applies the caps and recomputes `contentHash` (sha256 hex of the sent text). `teacherMaterialKeyPart` is the cache-key part (null without material, so existing keys do not change).
- Degraded reasons for material: `no_published_version | no_extracted_text | no_anchors | scan_pending | unavailable`.
- Instructional target bindings: `bound | bridge | unbound | none`.
- Mastery bands: `low` (< 0.4), `mid` (< 0.7), `high`. Trends reuse the existing `learner-state` vocabulary `rising | stable | declining`; `normalizeMasteryTrend` maps mastery-svc's `volatile` and `unknown` to `stable`.
- Misconception codes: closed-vocabulary identifiers matching `^[a-z][a-z0-9_.-]{1,95}$`, at most 2, never learner text.
- Coverage learning: `insufficient_evidence` below 2 graded attempts, `secure` at 70% independent correct or more, else `developing` (mirrors `PROGRESSION_POLICY`).
- Insight: recommendation types `class_objective_update` and `curriculum_setup_needed` (informational, no apply effect); signal metrics `class_objective_status` and `curriculum_source_fallback`.
- Gate reason code for V1: `objective_drift`.

Wire shapes ai-svc receives, inside `curriculum_context` (all optional; absent means "not sent"):

```json
{
  "teacher_material": [{ "kind": "worked_example", "text": "...", "anchor_label": "p. 4, Worked example 2" }],
  "class_context": { "objective_text": "...", "credits_objective": false },
  "learner_history": { "mastery_band": "low", "mastery_trend": "declining", "recent_misconceptions": ["misc.math.frac.add-denominators"] }
}
```

Lead decisions on the contracts (recorded so nobody reopens them):

1. Resolver honesty is a separate `CurriculumSourceHonesty` object beside the resolved target, not a new `sourceStatus` enum value. Adding a value to the frozen `CURRICULUM_SOURCE_STATUSES` would break strict readers of `ResolvedInstructionalTarget`. A label-only result keeps `sourceStatus: "standards_catalogue"` and carries `honesty.state: "label_only"`, `fallbackUsed: true`. This replaces the prompts file's wording "sourceStatus adds label_only".
2. Mastery trend uses the existing `rising | stable | declining`, not a new `improving` value.
3. The WS9 reviewer receives the class context (lesson role, class objective, teacher method lines) only for generated content. The verdict cache holds one row per tenant and content digest, and the context is part of the review basis, so an authored template served to classes with different teacher lines would replace its verdict on every other serve. Authored content is judged against the contract objective alone (CC1).
4. The `objective_drift` check is lexical and narrow: it uses the strong concept markers of `objective-alignment-gate.ts` (Codex's file, imported read-only) and fires only when both objectives name a recognised concept family and share none. Codex: if CX work changes `conceptFamiliesIn`, tell the lead, because the served gate now depends on it.

## Ownership

| Owner | Paths |
| --- | --- |
| Claude Code (lead) | `services/learning-svc/**` except `evals/**`, `src/services/objective-alignment-gate.ts`, `src/services/objective-coverage.ts`, `src/routes/teacher-objective-coverage.ts`; `packages/aivo-intelligence-contracts/src/lesson-journey.ts` and its schema entries; `packages/pedagogy/**`; `packages/lesson-shell/**`; `packages/db/**` (every migration, for every agent); `packages/events/**`; `infra/**` except family-svc values; `.github/workflows/**`; the structure of this file |
| Codex | `services/ai-svc/**`, `services/brain-svc/**`, `services/curriculum-svc/**`, `ml/**`, `services/learning-svc/evals/**`, `services/learning-svc/src/services/objective-alignment-gate.ts` |
| Devin | `services/family-svc/**`, `services/identity-svc/**`, `services/recommendation-svc/**`, `services/integration-svc/**`, `docker/**` (family-svc OCR only), `infra/helm/aivo-service/values-*-family-svc.yaml`, `services/learning-svc/src/services/objective-coverage.ts`, `services/learning-svc/src/routes/teacher-objective-coverage.ts` |
| Antigravity | `apps/web/**` (including `apps/web/src/server/**`), `apps/mobile/**`, web and mobile message files |

Requests for changes in another owner's paths go in the handoff log.

## Decisions

| ID | Question | Answer |
| --- | --- | --- |
| D1 | Unmapped teacher objective in the prompt as non-credited class context | pending |
| D2 | Parent upload as curriculum for learners with no school enrollment | Accepted by the owner, 2026-12-05, as recommended: only for a learner with no school enrollment, behind a flag that defaults off; a teacher's plan still wins for school-enrolled learners. |
| D3 | Reviewer in production (measure-only first) | pending |
| D4 | Jurisdiction standards steer in-school learners with no published plan | pending |
| D5 | Cache keyed on mastery band, trend and up to two misconception codes | pending |
| D6 | Owner signs the new eval suite version | pending |
| D7 | Hold parses in `scan_pending` when the scanner is unavailable in production | Accepted by the owner, 2026-12-05, as recommended: in production, hold the parse in `scan_pending` and alert; `CLAMAV_HOST` comes from the existing secret mechanism, no value in git. |

## Migrations

| Number | Holder | Purpose | Status |
| --- | --- | --- | --- |
| 0473 | next free | | |

Ask the lead for a number before writing a migration.

## Task board

| Task | Findings | Owner | Wave | Status | Commit |
| --- | --- | --- | --- | --- | --- |
| CC0 | contracts, board | Claude Code | 0 | done | see handoff log |
| CC1 | V1 | Claude Code | 1 | done | 0f7ac411 |
| CC2 | V2 | Claude Code | 1 | done | 32a78fa3 |
| CC3 | V3 (code) | Claude Code | 1 | done | 66e20132 |
| CC4 | L1, I1, S5 (Studio) | Claude Code | 1 | in progress | |
| CC5 | S1 (target route) | Claude Code | 2 | todo | |
| CC6 | U1, U2, S6 | Claude Code | 2 | todo | |
| CC7 | U3 | Claude Code | 3 | blocked (D1, CX4) | |
| CC8 | R1 | Claude Code | 3 | blocked (D4, CX6, CX7) | |
| CC9 | S4 | Claude Code | 2 | todo | |
| CC10 | L2, L3 | Claude Code | 3 | blocked (D5, CX5) | |
| CC11 | S5 (classwork) | Claude Code | 2 | todo | |
| CC12 | V3 (production values) | Claude Code | 3 | blocked (D3) | |
| CX1 | M3 | Codex | 1 | todo | |
| CX2 | M2 | Codex | 3 | todo | |
| CX3 | U1, U2 | Codex | 2 | todo | |
| CX4 | U3 | Codex | 3 | blocked (D1) | |
| CX5 | L2 | Codex | 3 | blocked (D5) | |
| CX6 | R2, R3 | Codex | 2 | todo | |
| CX7 | R6, R5 labels, U7 | Codex | 2 | todo | |
| CX8 | R4 (lookup) | Codex | 3 | blocked (DV7) | |
| CX9 | V4 | Codex | 1 | todo | |
| DV1 | U1 (material route) | Devin | 2 | todo | |
| DV2 | U3, U5, U7 (teacher side) | Devin | 2 | todo | |
| DV3 | U4 | Devin | 3 | todo (D2 accepted) | |
| DV4 | U6 | Devin | 2 | todo | |
| DV5 | U8 | Devin | 1 | todo | |
| DV6 | U9 | Devin | 3 | todo (D7 accepted) | |
| DV7 | R4 (identity) | Devin | 2 | todo | |
| DV8 | R6 (hub) | Devin | 2 | blocked (CX7) | |
| DV9 | S2 | Devin | 2 | todo | |
| DV10 | I2 (coverage data) | Devin | 3 | blocked (CC4) | |
| DV11 | I3 | Devin | 3 | blocked (DV10, CX7) | |
| DV12 | I4 | Devin | 1 | todo | |
| DV13 | S3 (content) | Devin | 3 | blocked (DV1) | |
| AG1 | S1 (Today) | Antigravity | 2 | blocked (CC5) | |
| AG2 | I2 (screen) | Antigravity | 3 | blocked (DV10) | |
| AG3 | U3, U5 (teacher UI) | Antigravity | 2 | blocked (DV2) | |
| AG4 | U4 (parent upload UI) | Antigravity | 3 | blocked (DV3) | |
| AG5 | R4 (onboarding) | Antigravity | 2 | blocked (DV7) | |
| AG6 | R5, R6 (hub UI) | Antigravity | 2 | blocked (DV8) | |
| AG7 | I1 (Studio in adult views) | Antigravity | 1 | blocked (CC4) | |
| AG8 | I3 (new cards) | Antigravity | 3 | blocked (DV11) | |
| AG9 | U8 (clients) | Antigravity | 1 | todo | |

## Handoff log

Append-only, newest last. Each entry: author, time (UTC), commits, commands run with pass counts, open questions.

### Claude Code, 2026-12-05, Phase 0

- Contracts added in `packages/aivo-intelligence-contracts/src/lesson-journey.ts` with Zod schemas, golden fixtures and seven JSON Schema artifacts.
- `pnpm --filter @aivo/aivo-intelligence-contracts run build`: pass. `pnpm --filter @aivo/aivo-intelligence-contracts exec vitest run`: 34 files, 1073 tests passed. `schemas:check`: in sync.
- Open question for the owner: D1 to D7 are all pending. Wave 1 and wave 2 tasks that do not depend on a decision can start.

### Claude Code, 2026-12-05, wave 1: CC1, CC2, CC3

- Commits: `32a78fa3` (CC2), `0f7ac411` (CC1), `66e20132` (CC3).
- CC1: Lesson Shell prepare passes `servedObjectiveContextOf(instructionContract, served skill)` to the gate; the reviewer's `targetObjective` is the contract objective; a generated lesson whose objective names another concept fails `objective_drift`, which counts as content rejected (script retired). `ServedLessonGateTelemetry.objectiveDrift` added.
- CC2: `ReviewerCurriculumContext` (role, class objective, up to 8 teacher lines of 300 characters, quoted as data) in the reviewer payload; its digest joins the review basis only when present, so existing cached verdicts stay valid.
- CC3: `AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE` is read; the gate runs in the background after the serve decision, capped by `AIVO_ENVELOPE_GATE_MEASURE_MAX_IN_FLIGHT` (default 2). Studio reserve fills under `AIVO_STUDIO_ENVELOPE_GATE_MEASURE` store `measured_passed` or `measured_failed` receipts; `safety_gate_result.passed` stays false for measured rows. Counter `aivo_lesson_envelope_gate_measured_total{path,outcome,gate}`. Runbook `docs/runbooks/envelope-gate-measure-mode.md` updated. Production values unchanged (CC12 waits on D3). Measure mode calls the reviewer when no cached verdict exists; the AI services budget has to be confirmed before D3 is applied.
- Commands, all in `services/learning-svc`:
  - `pnpm exec tsc --noEmit`: pass (also at each intermediate commit).
  - `tsx --test tests/lesson-journey-gate.test.ts` (new): 14 of 14 pass.
  - `tsx --test` on `served-lesson-gate`, `served-lesson-gate-authored-band`, `served-lesson-gate-ws9-fit`, `lesson-gate-refusal`, `stu04-studio-envelope-gate-measure`, `ws9-redteam-review-agent`, `lesson-metrics`: all pass (74 before the metrics change; 37 rerun after it, including the new suite).
  - Against a local migrated Postgres 16 (`DATABASE_URL` set, not staging or production): `s8-studio-reserve-verified` 8 of 8 (3 new), `gate-fallback-to-authored` 7 of 7 (2 new), `d07-d08-studio-prepare-gates` 2 of 2, `lesson-reserve-studio` 3 of 3, `lesson-shell-prepare-recovery` 6 of 6, `redteam-verdict-cache` 1 of 1, `ws6-reserve-rls-offline` 11 of 11.
  - Not run: the full `pnpm test` script, and the red-team calibration script (`scripts/evals/review-agent-calibration.ts`), which needs a live reviewer. The rubric, thresholds and probes are unchanged.
- Next: CC4 (shared completion effects for Studio). DV10 and AG7 wait on it.

### Claude Code, 2026-12-05, decisions

- The owner accepted D2 and D7 as recommended (see the Decisions table). DV3 and DV6 can start in wave 3; AG4 now waits only on DV3. D1, D3, D4, D5 and D6 are still pending.
