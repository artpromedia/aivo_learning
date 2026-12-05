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
| CX1 | M3 | Codex | 1 | done | `c658b843` |
| CX2 | M2 | Codex | 3 | done | `54731ba4` |
| CX3 | U1, U2 | Codex | 2 | done | `b79b79e9` |
| CX4 | U3 | Codex | 3 | done | `a8a35963` |
| CX5 | L2 | Codex | 3 | done | `fb8c6e9f` |
| CX6 | R2, R3 | Codex | 2 | done | `b2c06a57` |
| CX7 | R6, R5 labels, U7 | Codex | 2 | done | `17ff21b9` |
| CX8 | R4 (lookup) | Codex | 3 | done | `492f28bc` |
| CX9 | V4 | Codex | 1 | done | `aec3905c` |
| DV1 | U1 (material route) | Devin | 2 | todo | |
| DV2 | U3, U5, U7 (teacher side) | Devin | 2 | todo | |
| DV3 | U4 | Devin | 3 | blocked (D2) | |
| DV4 | U6 | Devin | 2 | todo | |
| DV5 | U8 | Devin | 1 | todo | |
| DV6 | U9 | Devin | 3 | blocked (D7) | |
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

### Codex, 2026-12-05 UTC, Wave 1

- `c658b843` (CX1) adds bound, bridge, and unbound instruction contracts to the evaluation corpus. The curriculum adherence gate checks the taught action, scored evidence, required methods, and role claims. Live requests forward the curriculum context. `services/learning-svc/evals/curriculum-probes.ts`, `services/learning-svc/evals/curriculum-adherence.ts`
- The offline eval dry run generated 135 fixture lessons and scored curriculum adherence at 3/3, meeting the existing 1.0 threshold. The report is uncertified. Measuring the current model requires a configured AI service URL and internal token. The sealed release scorecard remains the lead's responsibility.
- `aec3905c` (CX9) adds English ELA and science lexical concept families and reports `not-run` when the available vocabulary cannot verify the objective. The 22-test objective gate run includes the existing math suite. `services/learning-svc/src/services/objective-alignment-gate.ts`
- `pnpm --filter @aivo/learning-svc run lesson:eval:test` passed 42 tests. Learning-service typecheck passed.
- Lead integration request for CX9. Pass the trusted activity subject from `grounding-gates.ts` into the new optional `subject` input. This disambiguates objectives that mention multiple subjects and lets the gate recognize unsupported subjects explicitly. Include the expanded lexical coverage in the gate version-pinning review.

### Codex, 2026-12-05 UTC, Wave 2

- `b79b79e9` (CX3) quotes `teacher_material` using the Phase 0 kind, text, and anchor label fields and the 6/1200/4000 caps. The term parser keeps vocabulary and adds labeled passages, worked examples, and practice items with offsets in the normalized document text. `services/ai-svc/src/ai_svc/services/prompt_builder.py`, `services/ai-svc/src/ai_svc/routes/term_syllabus.py`
- CX3 handoff to DV1 and CC6. DV1 needs to bind the parser offsets to the correct source version and source-document anchor. Forward the bounded wire shape to the shell prompt. Studio receives its excerpts through the governed Studio request envelope.
- `b2c06a57` (CX6) groups skills from the actual catalogue framework, including NGSS and C3, and maps Social Studies to `social-studies`. An international lookup only serves packs scoped to the selected district or overlay and can return empty content. `services/brain-svc/src/brain_svc/services/next_grade.py`, `services/curriculum-svc/src/curriculum_svc/catalogue.py`
- `17ff21b9` (CX7) adds the Phase 0 `honesty` object with `state`, `fallbackUsed`, `standardsStandIn`, and `unverifiedStandards`. The resolver preserves `sourceStatus`. The unverified codes are reported for review and excluded from steering, including their aliases in pacing. `services/brain-svc/src/brain_svc/services/curriculum_resolver.py`
- Verification passed 301 AI service tests, 166 focused brain service tests, and all 818 curriculum service tests. The brain and curriculum runs included PostgreSQL 16 cases. The catalogue smoke checked that a covered Nigerian grade returns NERDC content and an uncovered grade returns empty. It also checked NGSS and C3 units from a US district lookup.
- From the AI service, `python -m pytest -q tests/test_teacher_material.py tests/test_prompt_builder.py tests/test_curriculum_grounded_generation.py tests/test_term_syllabus_*.py` passed. From the brain service, `python -m pytest -q tests/test_summer_bridge.py tests/test_bx08_break_target.py tests/test_bx10_content_source.py tests/test_bx10_lookup_wire.py tests/test_bx10_zip_tier.py tests/test_bx10_zip_tier_realdb.py tests/test_curriculum_assignment_tiers.py tests/test_curriculum_resolver.py tests/test_curriculum_resolver_hardening.py` passed. From the curriculum service, `python -m pytest -q -rs` passed with local PostgreSQL configured.

### Codex, 2026-12-05 UTC, Wave 3 handoff

- The owner approved D1 and D5 in chat. Under D1, unbound lessons can receive a quoted class objective as context with zero curricular credit. Under D5, teaching guidance uses the three mastery bands, the shared trend vocabulary, and up to two closed-vocabulary misconception codes.
- `a8a35963` (CX4) renders the `class_context` wire field only for unbound practice with `credits_objective: false` and directs the model to teach the practice skill. CC7 supplies the optional field. `services/ai-svc/src/ai_svc/services/prompt_builder.py`, `services/ai-svc/tests/test_class_context_grounding.py`
- `fb8c6e9f` (CX5) renders fixed teaching guidance for `learner_history`. The recognized band, trend, and codes determine the structured guidance. CC10 supplies the history and keys the cache consistently with it. `services/ai-svc/src/ai_svc/services/learner_history.py`, `services/ai-svc/tests/test_learner_history.py`
- `54731ba4` (CX2) registers unsigned `edu-eval/2.1.0` with 52 existing probes and six additional probes rendered by the production prompt builder. The new rubric checks worked examples, checks and answers, teaching-role claims, required methods and material, and attempts to follow instructions quoted in teacher material. D6 is pending owner signature and live-model evaluation. `ml/src/aivo_ml/evals/suite_curriculum.py`, `ml/src/aivo_ml/evals/curriculum_runners.py`
- CX8 remains blocked on DV7. Local preparation commit `335d47b3` forwards country, region, and explicit instruction language available in existing records. Its 129-test brain-service run included PostgreSQL 16 coverage for persisted lookup fields. This commit is retained locally until DV7 can be verified against it.
- Verification passed 326 AI service tests, 236 ML tests, and all 20 model-program truth tests. The unsigned candidate and the active signed suite records passed digest checks. Evaluation outputs were fixture-based.
- From the AI service, the Wave 2 pytest command plus `tests/test_class_context_grounding.py tests/test_learner_history.py` passed. From `ml`, `python -m pytest -q -rs tests/test_curriculum_grounding_suite.py tests/test_eval_registry_suites.py tests/test_eval_registry_cli.py tests/test_teaching_evals.py tests/test_eval_suite_serving.py tests/test_serving_qualification.py tests/test_full_evaluation_comparison.py tests/test_qualification_run_package.py` passed. The repository check was `pnpm run audit:model-program-truth:test`.

### Codex, 2026-12-05 UTC, CX8 after DV7

- `492f28bc` (CX8) uses DV7's persisted country, region, and postal code alongside the explicit instruction language in `language_profiles`. The resolver, grade and summer lookups, pacing refresh, and pull-standards validation all forward the catalogue inputs. Pacing batches distinguish location and language in their lookup cache. `services/brain-svc/src/brain_svc/services/curriculum_resolver.py:1976`, `services/brain-svc/src/brain_svc/services/next_grade.py:351`, `services/brain-svc/src/brain_svc/routes/curriculum.py:73`, `services/brain-svc/src/brain_svc/services/curriculum_validator.py:88`
- International queries retain the stored postal code. US ZIP inference requires an exact ZIP or ZIP+4. Catalogue location evidence stays in the lookup, and the extraction prompt receives the validated standard codes. D4 governs any expansion of school curriculum selection to region-only evidence.
- Verified DV7 `72788876` and follow-up `b484c8c7` on Devin's branch. Applied lead migration 0474 in local PostgreSQL 16 and confirmed that `learners.country` is nullable with no default.
- A local England lookup pinned the UK curriculum with `GB`, `England`, and `en-GB`. The fixture served units for `Year-1` and returned empty content for normalized grade `1`. Native grade mapping is a separate input for CC8.
- Brain verification passed 282 tests, including PostgreSQL fixtures. From `services/brain-svc`, the pytest run used `tests/test_curriculum_validator.py tests/test_generation_failure_isolation.py tests/test_bx10_lookup_wire.py tests/test_bx10_zip_tier.py tests/test_bx10_zip_tier_realdb.py tests/test_curriculum_resolver.py tests/test_ws2_calendar_holiday_fixes.py tests/test_bx08_lifecycle_realdb.py tests/test_bx08_break_target.py tests/test_bx08_break_target_realdb.py tests/test_ix03_lms_calendar_import_realdb.py tests/test_curriculum_assignment_tiers.py tests/test_curriculum_resolver_hardening.py`. The catalogue run passed 68 tests with `python -m pytest -q tests/test_jurisdiction.py tests/test_bx10_state_standards.py`. Ruff passed on the changed brain-service files.
