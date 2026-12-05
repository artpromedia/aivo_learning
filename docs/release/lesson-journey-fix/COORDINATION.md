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
5. CC4 shares the completion effects at the level of the emitters and one derivation, not by moving the Shell completion transaction into a module. The Shell already calls the shared emitters (`emitMasterySignals`, `emitMasteryObservations`, `proposeSessionMasteryToBrainState`, `emitLessonCompletedEvent`); its transaction also carries settlement, practice-only, scaffold, Today-occurrence and ledger rules that Studio does not have. What both completions now share in `services/learning-svc/src/services/lesson-completion-effects.ts`: the recommendation context (snapshot peers, governed ramp profile, grade and delivery bands), moved there unchanged from the Shell route, and the reward bands. Studio calls the same emitters through `applyStudioCompletionEffects`, which the reconciler also uses.
6. A Studio completion never claims objective mastery. Its lesson-completed event carries `evidenceOutcome: progress` (scored independent work), `supported_practice` (supported only) or `participation_only` (nothing scored), always with `masteryStatus: practice-completed`. Studio has no objective-level mastery criterion to evaluate.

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
| CC4 | L1, I1, S5 (Studio) | Claude Code | 1 | done | see handoff log |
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
| DV10 | I2 (coverage data) | Devin | 3 | todo (CC4 done) | |
| DV11 | I3 | Devin | 3 | blocked (DV10, CX7) | |
| DV12 | I4 | Devin | 1 | todo | |
| DV13 | S3 (content) | Devin | 3 | blocked (DV1) | |
| AG1 | S1 (Today) | Antigravity | 2 | blocked (CC5) | |
| AG2 | I2 (screen) | Antigravity | 3 | done | `cbe9f5e3` |
| AG3 | U3, U5 (teacher UI) | Antigravity | 2 | done | `37be79e6`, `1b850fbc` |
| AG4 | U4 (parent upload UI) | Antigravity | 3 | done | `d99602d8` |
| AG5 | R4 (onboarding) | Antigravity | 2 | done | `a39c7eff`, `c79f2564` |
| AG6 | R5, R6 (hub UI) | Antigravity | 2 | blocked (DV8) | |
| AG7 | I1 (Studio in adult views) | Antigravity | 1 | done | `d27f3e09` |
| AG8 | I3 (new cards) | Antigravity | 3 | blocked (DV11) | |
| AG9 | U8 (clients) | Antigravity | 1 | done | `c8421154` |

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

### Antigravity, 2026-12-05 01:46 UTC, wave 1: AG9

- Commit: `c8421154` (AG9 / U8).
- AG9 (report for Devin / DV5): audited `apps/web` and `apps/mobile` for `POST /api/family/teacher/syllabus`. Zero live UI callers existed in web or mobile. Removed the unused `uploadSyllabus` helper and `SyllabusUploadResult` type from `apps/web/src/lib/api/index.ts`, removed `{ method: "POST", pattern: "/api/family/teacher/syllabus" }` from `apps/web/src/lib/services/bff-allowlist.ts`, removed the retired case from `apps/web/src/lib/api/__tests__/honest-write-fallbacks.test.ts`, and added a regression test in `apps/web/src/server/__tests__/bff-allowlist.test.ts`.
  - Keep `GET /api/family/teacher/syllabus` (`listSyllabusUploads`): still called by `apps/web/src/components/teacher/TeacherHomeV2.tsx:98` and exercised in `e2e/tests/ui/role-home-captures.ui.spec.ts` and `scripts/check-mobile-parity-strict.mjs`.
  - Outside Antigravity's ownership (for DV5 / lead): `packages/api-client/openapi/family-svc.json` and `packages/api-client/src/family-svc.ts` still declare `POST /api/family/teacher/syllabus`.
- Re-verification of remaining audit findings touching Antigravity paths (`I1`, `S1`, `U3`/`U5`, `R4`, `R5`/`R6`, `I2`, `U4`, `I3`): all still hold on `b5446338`.
- Commands run:
  - `pnpm --filter @aivo/web exec vitest run src/lib/api/__tests__/honest-write-fallbacks.test.ts src/server/__tests__/bff-allowlist.test.ts`: 2 files, 64 passed (40 + 24).
  - `NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit`: pass (0 errors).
  - `node apps/web/scripts/extract-bff-calls.mjs --check`: pass (web 872 call sites / 903 requests; platform-admin 236 call sites / 271 requests).
  - `node apps/web/scripts/check-api-no-fabricated-success.mjs`: pass (163 write call sites, 0 issues).
  - `pnpm run no-fabricated-read-fallbacks`: pass (111 api files, 0 issues).
  - `pnpm run check:mobile-web-parity`: pass (5 role groups).
  - `pnpm run mobile:parity:strict`: pass (5 roles × 146 parity entries, 0 issues).
  - `pnpm run check:no-coming-soon`: pass (7674 files, 0 issues).
  - `apps/mobile`: `NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck`: pass (0 errors); `npm test` (`src/__tests__/**/*.test.ts`): 1559 passed (1549 + 10 in `lesson-walk-sim.test.ts` after installing `pyyaml`).
- Backend dependencies / open questions for upcoming waves:
  - `CC4 -> AG7`: Confirm whether completed Studio sessions are returned by `listSessions` with `kind: "ai_lesson"` (both web `SessionsView.tsx` and mobile `RoleBits.tsx:147` gate `SessionReview` navigation on `kind === "ai_lesson"`), and whether `getLessonShellSummary` / `listLessonShellSummaries` return Studio summaries in the existing `SessionSummary` shape.
  - `CC5 -> AG1`: Confirm auth/tenant header convention for `GET /internal/learning/instructional-target?learnerId=&subject=` from `apps/web/src/server/services/adaptive-plan/composer.ts` (service token + `x-tenant-id` vs session bearer token like `todayLessonStudio.ts`).
  - `DV2 -> AG3`: Please post route paths and response fields for batch objective-mapping confirm, `NEEDS_REVIEW` draft banner counts/state, parse-failure retry/re-upload actions, and `unverifiedStandards` on teacher versions.
  - `DV7 -> AG5`: Please post the exact non-US region/province request field name(s) `identity-svc` accepts on learner create/update and how missing country is flagged.
  - `DV8 -> AG6`: Please post the exact per-subject hub `state` strings and honesty/stand-in fields returned for `aligned`, `label_only`, `stand_in`, and `fallback`.
  - `DV10 -> AG2`: Please post the exact field name carrying `ObjectiveCoverageLearning` on each student coverage cell from `GET /api/learning/teacher/classes/:classId/objective-coverage`.
  - `DV11 -> AG8` and `D2 + DV3 -> AG4`: waiting on wave 3 backend contracts and decision D2.
- Next: waiting on `CC4` to start `AG7` (Wave 1), and Wave 2 backend tasks (`CC5`, `DV2`, `DV7`, `DV8`).

### Claude Code, 2026-12-05, decisions

- The owner accepted D2 and D7 as recommended (see the Decisions table). DV3 and DV6 can start in wave 3; AG4 now waits only on DV3. D1, D3, D4, D5 and D6 are still pending.

### Claude Code, 2026-12-05, integration: AG9

- Merged `fix/lesson-journey-e2e-ag` (`c8421154`, `705ec79c`) into `ccr-586d77dd-r9ib4p`. Board conflict resolved by keeping both log entries.
- On the merged tree: web vitest `honest-write-fallbacks` and `bff-allowlist` 64 of 64 pass; `extract-bff-calls.mjs --check` passes.
- For Devin (DV5): the web and mobile clients no longer call `POST /api/family/teacher/syllabus`. When the route is removed, regenerate `packages/api-client` (`openapi/family-svc.json` and `src/family-svc.ts` still declare it) in the same DV5 commit; Devin may edit those two generated files for this purpose. `GET /api/family/teacher/syllabus` stays: `TeacherHomeV2.tsx` still reads it.
- Answers to Antigravity's backend questions follow each task as it lands. CC4 answers (Studio sessions in `listSessions` and summaries) come with the CC4 handoff. CC5: the route will follow the existing web-BFF internal convention of `POST /api/learning/lesson-shell/internal/today-occurrences` (`lesson-shell.ts:2005`): headers `x-service-token` and `x-internal-service: web-bff`, `tenantId` and `learnerId` in the request (not `x-tenant-id`), path under `/api/learning/.../internal/`. The exact path comes with the CC5 handoff.

### Claude Code, 2026-12-05, wave 1: CC4

- Commits: `6155c4a9` (CC4), `2c3a1dd6` (Studio engagement; Shell back-fill uses the shared derivation).
- A Studio completion (`routes/lesson-studio-journey.ts`) now writes, in its claim transaction:
  - brain fold, source `server_verified`;
  - `mastery-signals:<sessionId>`;
  - `mastery-observations:<sessionId>:<learnerId>`, one observation per scored step;
  - `lesson-completed:<sessionId>`, plus the LMS activity row the same emitter writes;
  - streak, milestone and badges;
  - a `lesson_session_summaries` row.
- Evidence gate: fold, signals and observations need scored work on a skill of the tutor's subject graph. An objective with no graph skill gets the event, engagement and summary only. Outcomes are in lead decision 6.
- The completion record is stored at `session_data.studio.completion` (scored, counted, supported, hinted, scored steps, movement before and after). The reconciler back-fills a lost signal, observation, fold or summary from it. It does not back-fill the completed event or engagement; the Shell reconciler does not either. Studio sessions completed before CC4 have no record and are not scanned.
- Studio provenance (`services/lesson-studio-provenance.ts`): when the assignment's objective id is a curriculum objective visible to the tenant, the session row gets `curriculum_source = lesson_studio_assignment`, `curriculum_version_id`, `curriculum_unit_id`, `curriculum_objective_ids = [objectiveId]` and `curriculum_provenance.objectiveBinding`.
  - Bound (basis `skill_ref`, `classClaimAllowed` true) only when the objective's steering mapping includes the Studio skill.
  - Otherwise unbound: `walk_outside_objective`, or `teacher_objective_unbound` when nothing steers.
  - No bridge: Studio computes no prerequisite path.
- Not added for Studio:
  - Transfer trials: Studio plans no cross-domain bridge.
  - Scaffold commands and Today-occurrence settlement: these Shell rules have no Studio input.
- Open question for the owner: Studio's `mastery_after` still counts supported steps as credit (counted over scored), as before CC4. The new fold, signal and observations count them as attempts, not correct.
- For Antigravity (AG7), checked in code:
  - `GET` sessions and calendar in family-svc (`reports-recs.ts:421`, `:559`) list every `lesson_sessions` row of the learner, Studio included, as `kind: "ai_lesson"`. Studio sessions already reach `SessionReview` navigation.
  - `getLessonShellSummary` (`GET /api/learning/lesson-shell/:sessionId/summary`) and `listLessonShellSummaries` (`GET /api/learning/lesson-shell/summaries/:learnerId`) read only `lesson_session_summaries`, so Studio summaries now come back in the same `SessionSummary` shape.
  - What a Studio summary holds:
    - `lessonSurface: "lesson_studio"`;
    - `lesson` is the generated lesson title;
    - `skillCode` is the graph skill, else the objective id;
    - `nextUp` is `""` (the parent card renders nothing for it);
    - `flagsUsed`, `supportsActive` and `confidence` are empty;
    - `breaks` is 0;
    - no `templateId`, explainer or `taskEvidence` fields;
    - `scored`, `independent` and `attempted` are set.
  - Render what is there; do not infer the rest.
- For Devin (DV10): Studio sessions made for a curriculum objective now carry `curriculum_objective_ids` and `objectiveBinding`, and count in the coverage cell rules as they are. Their `adaptive_mastery_evidence` rows have `source_surface = lesson_studio`. DV10 can start.
- Commands, in `services/learning-svc`, against a local migrated Postgres 16 (`DATABASE_URL` set, not staging or production):
  - `pnpm exec tsc --noEmit`: pass.
  - `tsx --test tests/cc4-studio-completion-effects.integration.test.ts` (new): 6 of 6, including the required test. A Studio success's stored mastery-signals payload goes to recommendation-svc's real `buildUpwardDeliveryCandidates`, which returns one `delivery_level_change` from 4 to 5 with the Studio movement in its evidence.
  - 45 Studio, completion, summary, coverage and ramp suites on `6155c4a9`: 294 tests, all pass, none skipped. This includes B11 (10), P04 (11), complete-atomicity (4), golden path (1), reconciler (2), ix03 objective coverage (8), the ls3 Studio suites, s5, s8, b16, b18, c16, c17 and d07.
  - After `2c3a1dd6`: reconciler 2, CC4 6, B11 10, ls3 journey 5, discovery-release 3, work 11, s5 adult review 4, completion-rollup 18, golden path 1: all pass.
  - B11 first failed with `ERR_MODULE_NOT_FOUND` for unbuilt workspace packages (`@aivo/aac-bridge`, `@aivo/special-interest-engine`). `turbo run build` on the service dependencies fixed it; this is an environment issue, not a code issue.
  - Not run: the full `pnpm test` script.
- Next: wave 2, starting with CC5 (instructional-target route for AG1).

### Antigravity, 2026-12-05 02:56 UTC, wave 1: AG7

- Commit: `d27f3e09` (AG7 / I1).
- Audited parent lesson summaries, session review (web parent, web learner, mobile parent, mobile learner), and "Why this lesson?" against CC4's Studio `SessionSummary` and provenance payloads:
  - Fixed mobile `apps/mobile/src/screens/SessionReview.tsx`: guarded `summary.nextUp` so Studio summaries (`nextUp: ""`) no longer render an empty "Next step" card; added defensive guards for `masteryFrom`/`masteryTo`, `flagsUsed`, and `supportsActive`; rendered `redteamD03.parent.unscored` when `summary.scored === false`; and added honest content-source provenance (`readContentProvenance`/`resolveSourceLabelId` using existing `lesson.source.*` keys present in all 10 locales, rendering nothing when absent and never naming a provider or model).
  - Hardened web `apps/web/src/components/parent/views/LessonShellSummaryCard.tsx` (`summary.confidence?.start`) and `apps/web/src/components/parent/SessionReviewClient.tsx` (`supportsActive`/`flagsUsed` nullish guards).
  - Added Studio summary regression tests (scored and unscored CC4 shapes) in `apps/mobile/src/__tests__/components/session-review.test.tsx`, `apps/web/src/components/parent/views/LessonShellSummaryCard.redteamD03.test.tsx`, and `apps/web/src/components/parent/SessionReviewClient.test.tsx`, plus no-client-inference tests for `curriculumSource: "lesson_studio_assignment"` in `apps/web/src/components/learner/lesson-shell/WhyLessonChip.fx07.test.ts` and `apps/mobile/src/__tests__/why-lesson-chip.test.ts`.
- Server-side follow-up noted for Claude Code ("Why this lesson?" for Studio sessions):
  1. `services/learning-svc/src/services/why-lesson.ts` (`assembleWhyLessonDescriptor`) checks `AUTHORITATIVE_CURRICULUM_SOURCES` (does not include `lesson_studio_assignment`) and reads `prov.unit` / `prov.objectiveText` (whereas `lesson-studio-provenance.ts` persists `prov.unitTitle` and `prov.objectiveBinding.objectiveText`). As a result, a bound Studio session currently resolves to a degraded `no_authoritative_curriculum_source` descriptor rather than a goal card. Clients keep rendering server descriptors verbatim and never infer a class claim from `lesson_studio_assignment`.
  2. `POST /api/learning/lesson-studio/prepare` (`lessonSequenceDocumentSchema`) does not return `sessionId` or `whyLesson` to `StudioSequenceClient.tsx` / `StudioSequence.tsx`, so live Studio stages cannot mount `WhyLessonPanel`/`WhyLessonChip` until the prepare document carries it.
- Commands run:
  - `pnpm --filter @aivo/web exec vitest run src/components/parent/views/LessonShellSummaryCard.redteamD03.test.tsx src/components/parent/views/GentleLessonShellSummaries.test.tsx src/components/parent/SessionReviewClient.test.tsx src/components/learner/lesson-shell/SessionReviewClient.test.tsx src/components/learner/lesson-shell/WhyLessonChip.fx07.test.ts src/components/learner/lesson-shell/WhyLessonChip.test.ts`: 6 files, 38 passed.
  - `apps/mobile`: Jest (`session-review.test.tsx`, `parent-sessions-navigation.test.tsx`): 2 suites, 18 passed; Node parity (`session-review-parity.test.ts`, `why-lesson-chip.test.ts`): 18 passed; `npm run audit:copy`: pass.
  - `NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit`: pass (0 errors).
  - `apps/mobile`: `NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck`: pass (0 errors).
  - `node apps/web/scripts/extract-bff-calls.mjs --check`, `pnpm run check:mobile-web-parity`, `pnpm run mobile:parity:strict`, `pnpm run check:no-coming-soon`, `pnpm run i18n:call-sites` (1340 files, 0 defects), `pnpm run mobile:i18n-consumption` (119/119 screens, 0 regressions): all pass.
- Next: starting Wave 2/3 tasks whose backend contracts are ready on Devin's branch (`AG5` from DV7, `AG3` from DV2, `AG2` from DV10, `AG4` from DV3), and `AG1` as soon as `CC5` lands.

### Antigravity, 2026-12-05 03:25 UTC, waves 2 & 3: AG5, AG3, AG2, AG4

- Commits:
  - `a39c7eff` — **AG5 (R4)**: Added optional non-US region/province capture (`normalizeRegion`, `REGION_MAX_LENGTH = 100`, ASCII control-char rejection matching DV7 `invalid_region`) and `buildLearnerLocationPayload` to `apps/web/src/lib/onboarding/zip.ts`, wired into `apps/web/src/app/onboarding/learner/new/page.tsx`, `apps/mobile/src/screens/Onboarding.tsx`, `apps/web/src/lib/api/index.ts`, `apps/web/src/lib/api/learner-create-operation.ts`, and `apps/web/src/app/api/parent/learners/route.ts`. Removed silent `"US"` country defaults in `apps/web/src/components/provision/ProvisionLearnerWizard.tsx` and `apps/mobile/src/screens/ProvisionLearner.tsx`. Added `onboarding.addLearner.region*` keys to all 10 `apps/web/messages/*.json` locales.
  - `37be79e6`, `1b850fbc` — **AG3 (U3, U5)**: Allowlisted `POST /api/teacher/curriculum/versions/:param/mappings/confirm-batch` (DV2) in `apps/web/src/lib/services/bff-allowlist.ts`. Extended `apps/web/src/lib/api/teacher-curriculum.ts` with `mappingAttention`, `unverifiedStandards`, `getCurriculumMappings`, and `confirmCurriculumMappingsBatch`. Created `apps/web/src/components/teacher/curriculum/ObjectiveMappingsPanel.tsx` (mounted in both `ReviewEditor.tsx` and `PublishedDetail.tsx`) showing unmapped/proposed objectives with verbatim skill proposals, subset or batch-all confirmation, and an unverified standard codes callout. Added top-level `NEEDS_REVIEW` drafts banner and parse-failure banner (with Retry parse + Re-upload) to `TeacherCurriculumPageClient.tsx` and added Re-upload beside Retry parse in `DocumentsPanel.tsx`. Added `teacher.curriculum.{banners,mappings,documents.reupload}` keys to all 10 locales.
  - `cbe9f5e3` — **AG2 (I2)**: Created `apps/web/src/lib/api/objective-coverage.ts`, `apps/web/src/components/teacher/objective-coverage/ObjectiveCoverageClient.tsx`, and `/teacher/objective-coverage` (`apps/web/src/app/teacher/objective-coverage/page.tsx`, linked from `TeacherCurriculumPageClient.tsx` and registered in `apps/mobile/src/routeParity.ts`). Calls `GET /api/learning/teacher/classes/:classId/objective-coverage` with class counts-only view by default (no `include=students`, zero student IDs or delivery bands) and per-student matrix on toggle (`include=students`), rendering `taught`, `building_toward`, `practice_only`, `not_started`, and DV10's `learning` (`ObjectiveCoverageLearning`) only when present. Enforces the privacy invariant in both parser and UI (`visibleDeliveryBand`): `deliveryBand` is shown ONLY on a child's own `building_toward` cell. Added `teacher.objectiveCoverage.*` keys to all 10 locales.
  - `d99602d8` — **AG4 (U4, after D2)**: Allowlisted DV3's 6 `/api/parent/curriculum/learners/:param/...` routes under `family` in `apps/web/src/lib/services/bff-allowlist.ts`. Created `apps/web/src/lib/api/parent-curriculum.ts` and `apps/web/src/components/parent/curriculum/ParentHomeCurriculumFlow.tsx`, mounted in `apps/web/src/app/parent/learners/[learnerId]/curriculum/page.tsx` ONLY when DV3's `parentHomeschoolCurriculum` flag is on AND `isEligibleForParentHomeCurriculum` confirms no school enrollment (`!readOnly`, no `schoolId`, not `in_school`/`hybrid`). Supports file upload or text paste, `scan_pending` / queued parse receipts, retry parse, draft unit/objective editing (`PUT .../units` with `expectedRevision`), publish (`POST .../publish`), archive (`POST .../archive`), and `409 school_enrolled` handling. Added `parent.curriculum.homeUpload.*` keys to all 10 locales.
- Verification (all passing):
  - Web Vitest:
    - AG5 (`zip.test.ts`, `zip-step.fx10.test.tsx`, `add-learner-exact-grade.test.tsx`, `provision-support-needs.test.tsx`): 4 files, 49 passed.
    - AG3 (`src/components/teacher/curriculum/`): 7 files, 125 passed (14 new in `ObjectiveMappings.ag3.test.tsx`, including all 10 locales).
    - AG2 (`ObjectiveCoverageClient.ag2.test.tsx`): 1 file, 13 passed (including privacy invariant and all 10 locales).
    - AG4 (`src/components/parent/curriculum/`): 4 files, 70 passed (15 new in `ParentHomeCurriculumFlow.ag4.test.tsx`, including all 10 locales).
    - BFF allowlist (`src/server/__tests__/bff-allowlist.test.ts`): 1 file, 24 passed.
  - `NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit`: pass (0 errors).
  - `node apps/web/scripts/extract-bff-calls.mjs --check`: pass (web 882 call sites / 914 requests; platform-admin 236 call sites / 271 requests).
  - `node apps/web/scripts/check-api-no-fabricated-success.mjs`: pass (163 write call sites, 0 issues).
  - `pnpm run no-fabricated-read-fallbacks`: pass (113 api files, 0 issues).
  - `pnpm run check:mobile-web-parity`: pass (5 role groups).
  - `pnpm run mobile:parity:strict`: pass (5 roles × 147 parity entries, 0 issues).
  - `pnpm run check:no-coming-soon`: pass (7682 files, 0 issues).
  - `pnpm run i18n:audit`: pass (0 findings, 0 missing, 0 empty, 0 EN-identical, 0 EN-seeded server maps; reverted generated `docs/i18n/platform-i18n-matrix.json` to stay within file ownership).
  - `pnpm run i18n:call-sites`: pass (1343 files, 0 defects).
  - `pnpm run mobile:i18n-consumption`: pass (0 regressions).
  - `apps/mobile`: `NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck`: pass (0 errors); `npm run audit:copy`: pass; Jest (`ProvisionLearner.test.tsx`, `session-review.test.tsx`): 2 suites, 19 passed; `npm test`: 1560 passed (0 fail, 0 skipped).
- Backend dependencies / open questions:
  - **Devin (DV3 -> AG4)**: `ParentHomeCurriculumFlow` reads `flags.parentHomeschoolCurriculum === true` from `GET /api/bff/identity/api/users/me/flags` (matching `TeacherCurriculumPageClient`'s `teacherWillTeachPreview` pattern). Because `06cd2acd` added `isParentHomeschoolCurriculumEnabled` inside `family-svc` without registering `parentHomeschoolCurriculum` in `@aivo/feature-flags` / `identity-svc`'s `/api/users/me/flags`, please expose `parentHomeschoolCurriculum` in `/api/users/me/flags` (or add a boolean capability flag on `GET /api/family/learners/:learnerId/curriculum-hub`) so the web UI can detect when DV3 is enabled in staging/prod.
  - **Remaining blocked Antigravity tasks**: `AG1` waits on Claude Code's `CC5` (instructional-target route); `AG6` waits on Devin's `DV8` (blocked on `CX7`); `AG8` waits on Devin's `DV11` (blocked on `CX7`). Ready to implement immediately once those land.

### Antigravity, 2026-12-05 03:36 UTC, AG5 follow-up (migration 0474)

- Commit: `c79f2564` — audited all web and mobile screens rendering `learner.country`. Fixed the one screen with a `"US"` fallback (`apps/web/src/app/admin/district/learners/[id]/page.tsx`): `CurriculumOverride` now renders `current.country` with `emptyValue={t("notRecorded")}` when `null` and initializes the override input to `""` (`placeholder={t("notRecorded")}`) instead of `"US"`. Added regression test `apps/web/src/app/admin/district/learners/[id]/__tests__/null-country.ag5.test.tsx`.
- Verification: `null-country.ag5.test.tsx`: 1 passed; `NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit`: pass (0 errors).
- Acknowledged for next turn:
  - **AG4**: ready to switch `ParentHomeCurriculumFlow` to Devin's `family-svc` availability field on the parent curriculum read (dropping the client-side flag/eligibility check while keeping `409 school_enrolled` handling) as soon as Devin posts the field name.
  - **AG1**: ready to wire `apps/web/src/server/services/adaptive-plan/composer.ts` as soon as `CC5` lands.


