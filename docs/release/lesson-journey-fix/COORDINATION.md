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
| D2 | Parent upload as curriculum for learners with no school enrollment | pending |
| D3 | Reviewer in production (measure-only first) | pending |
| D4 | Jurisdiction standards steer in-school learners with no published plan | pending |
| D5 | Cache keyed on mastery band, trend and up to two misconception codes | pending |
| D6 | Owner signs the new eval suite version | pending |
| D7 | Hold parses in `scan_pending` when the scanner is unavailable in production | pending |

## Migrations

| Number | Holder | Purpose | Status |
| --- | --- | --- | --- |
| 0473 | next free | | |

Ask the lead for a number before writing a migration.

## Task board

| Task | Findings | Owner | Wave | Status | Commit |
| --- | --- | --- | --- | --- | --- |
| CC0 | contracts, board | Claude Code | 0 | done | see handoff log |
| CC1 | V1 | Claude Code | 1 | todo | |
| CC2 | V2 | Claude Code | 1 | todo | |
| CC3 | V3 (code) | Claude Code | 1 | todo | |
| CC4 | L1, I1, S5 (Studio) | Claude Code | 1 | todo | |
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
| DV3 | U4 | Devin | 3 | blocked (D2) | |
| DV4 | U6 | Devin | 2 | todo | |
| DV5 | U8 | Devin | 1 | done | `bb83228d7` |
| DV6 | U9 | Devin | 3 | blocked (D7) | |
| DV7 | R4 (identity) | Devin | 2 | todo | |
| DV8 | R6 (hub) | Devin | 2 | blocked (CX7) | |
| DV9 | S2 | Devin | 2 | todo | |
| DV10 | I2 (coverage data) | Devin | 3 | blocked (CC4) | |
| DV11 | I3 | Devin | 3 | blocked (DV10, CX7) | |
| DV12 | I4 | Devin | 1 | done | `242b54f8b` |
| DV13 | S3 (content) | Devin | 3 | blocked (DV1) | |
| AG1 | S1 (Today) | Antigravity | 2 | blocked (CC5) | |
| AG2 | I2 (screen) | Antigravity | 3 | blocked (DV10) | |
| AG3 | U3, U5 (teacher UI) | Antigravity | 2 | blocked (DV2) | |
| AG4 | U4 (parent upload UI) | Antigravity | 3 | blocked (D2, DV3) | |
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

### Devin, 2026-12-05 01:44 UTC, Wave 1

- Commits: `bb83228d7` (DV5, retire teacher syllabus POST); `242b54f8b` (DV12, remove rules without producers).
- DV5 removed the POST handler, schema and storage helper while retaining GET reads. The caller audit found no web/mobile upload caller; `TeacherHomeV2` reads through the GET list route. `api:check` requires generated outputs committed, so the family OpenAPI JSON and TypeScript artifacts are included. Request for AG9: remove the web `api.uploadSyllabus` definition and test plus the BFF POST allowlist entry.
- DV12 retains the producer-backed `scratchpad_success_rate` rule and removes the `no_scratchpad_success_rate` branch and geometry candidate. Repository search excluding docs and `node_modules` found the unsupported metric names only in the negative regression-test fixture.
- Verification: `pnpm --filter @aivo/recommendation-svc test` passed (34 files, 220 tests passed, 103 skipped across 13 files). `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/lj_devin ./node_modules/.bin/tsx --test test/teacher-syllabus.test.ts` from `services/family-svc` passed (2/2). `pnpm --filter @aivo/api-client run api:check` passed after DV5 was committed. `git diff --check` passed.
- `pnpm --filter @aivo/family-svc test` reported 1164 tests: 1156 passed, 4 skipped, 4 failed. The failures were the B16 fixed learner ID already present on the reused `lj_devin` database and RLS runtime-role checks requiring `AIVO_RLS_RUNTIME_DATABASE_URL` in `care-support-evidence.test.ts` and `role-task-http.test.ts`. The base versions of those test files contain the same required-variable assertions; no separate base execution was run. Neither service defines a `typecheck` script.
- Open item: provide the explicitly provisioned non-bypassing app_runtime database URL to run the two RLS runtime-role checks. No Devin-side design questions remain.
