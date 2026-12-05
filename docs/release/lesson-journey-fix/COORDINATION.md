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
| D8 | Studio session score: credit supported steps or independent work only (raised in the CC4 handoff) | Accepted by the owner, 2026-12-05, as recommended: `mastery_after` and the evidence row's `correct` count independent work only; supported steps count as attempts and stay visible as supported. XP unchanged. Past rows are restated by migration 0473 (owner follow-up, 2026-12-05). |
| D9 | Hold the curriculum email templates for human copy review before they send | Decided by the owner, 2026-12-05: no hold. All six kinds, `needs_review` included, send once family-svc enables them. |

## Migrations

| Number | Holder | Purpose | Status |
| --- | --- | --- | --- |
| 0473 | Copilot | D8 follow-up: restate pre-D8 Studio `mastery_after` / evidence `correct` as independent work only, from each session's own `studio_completion` event | done (`packages/db/drizzle/0473_restate_studio_mastery_independent.sql`) |
| 0474 | Claude Code (lead) | `learners.country` drops its `'US'` default (R4, DV7 request) | done |
| 0475 | next free | | |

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
| CX1 | M3 | Codex | 1 | done | `c658b843` |
| CX2 | M2 | Codex | 3 | done | `54731ba4` |
| CX3 | U1, U2 | Codex | 2 | done | `b79b79e9` |
| CX4 | U3 | Codex | 3 | done | `a8a35963` |
| CX5 | L2 | Codex | 3 | done | `fb8c6e9f` |
| CX6 | R2, R3 | Codex | 2 | done | `b2c06a57` |
| CX7 | R6, R5 labels, U7 | Codex | 2 | done | `17ff21b9` |
| CX8 | R4 (lookup) | Codex | 3 | blocked (DV7) | |
| CX9 | V4 | Codex | 1 | done | `aec3905c` |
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
| AG2 | I2 (screen) | Antigravity | 3 | blocked (DV10) | |
| AG3 | U3, U5 (teacher UI) | Antigravity | 2 | blocked (DV2) | |
| AG4 | U4 (parent upload UI) | Antigravity | 3 | blocked (DV3) | |
| AG5 | R4 (onboarding) | Antigravity | 2 | blocked (DV7) | |
| AG6 | R5, R6 (hub UI) | Antigravity | 2 | blocked (DV8) | |
| AG7 | I1 (Studio in adult views) | Antigravity | 1 | todo (CC4 done) | |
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
- Open question for the owner, since decided (D8): Studio's `mastery_after` counted supported steps as credit, while the new fold, signal and observations count them as attempts.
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

### Claude Code, 2026-12-05, D8

- The owner accepted D8. Commit `b2859f5d`: a Studio session's `mastery_after` and its `adaptive_mastery_evidence.correct` now count independent work only (counted minus supported, over scored). A supported step stays visible in `supports`, in the observation (`supported: true`) and in the summary's `independent.supported`. XP unchanged. Past rows are not rewritten; the latest-score rule replaces an inflated score at the next lesson on that skill. How many existing Studio rows are affected needs a read-only count in production, which the lead does not run.
- For Devin (DV10): Studio evidence rows written from now on have `correct` without supported steps, the same meaning as Shell rows.
- Commands, in `services/learning-svc`, against a local migrated Postgres 16: `tsc --noEmit` pass. CC4 suite 7 of 7 (1 new). ls3 journey 5, ls3 work 11, s5 adult review 4, c17 work evidence 17, ls3 discovery-release 3, ls3 today-source 3, b16 5, reconciler 2, s8 8: all pass.

### Copilot (owner's agent), 2026-12-05, D8 follow-up: migration 0473 and the production count

- Migration `0473_restate_studio_mastery_independent` (with its down) restates pre-D8 Studio rows from each session's own `studio_completion` event: `supported` = counted steps whose receipt status was `supported`; `mastery_after` becomes round(100 × (counted − supported) / scored) and the `lesson_studio` evidence row's `correct` becomes counted − supported, with `outcome` reclassified (`mastered_with_support` at ≥ 0.8, else `emerging`). Guards make it exact and idempotent: only rows still carrying the old-formula value are touched, and only when the event's `counts`-marked steps equal `countedSteps`; a mismatched, multi-skill, unscored or non-completed row is left alone. XP untouched. Both directions recompute from the immutable event payload, so nothing is destroyed.
- Validated against a scratch Postgres 16: 24 checks covering restatement (100→50, 100→0, 100→80), every guard (post-D8 row, no-support, counts mismatch, multi-key, abandoned, non-studio surface), double-apply idempotency, the down's reversal, and re-apply.
- The read-only count the D8 entry asked for, run 2026-12-05 against production and staging (inside the learning-svc pod, aggregates only): **0 `studio_completion` events in both**, so 0 inflated sessions, 0 learners affected, 0 still-latest scores. No Studio lesson has been completed in either environment yet; the migration protects any database that did (and every future restore of one).
### Claude Code, 2026-12-05, lead items requested by Devin

- Done on `ccr-586d77dd-r9ib4p` (one commit, see `git log`):
  - `PublicationAuthorityLevel` now includes `"parent"` (`packages/db/src/curriculum-publication.ts`). Devin: the narrow cast in the parent publish route can go when you next touch it.
  - Migration 0474 drops the `'US'` default on `learners.country` (0473 was taken by the owner's D8 follow-up); the drizzle schema matches. Existing rows are not rewritten, because a default-written `'US'` cannot be told apart from a confirmed one. Applied to the local test DB; `db:check:down` and `check:schema-drift` pass.
  - `ci/components.json`: family-svc builds with `EXTRA_APK_PACKAGES="tesseract-ocr tesseract-ocr-data-eng poppler-utils"`.
  - `infra/k8s/base/clamav.yaml`: the family-svc comment now describes the DV6 parse hold (rescan before parse when `NODE_ENV=production` or `CURRICULUM_AV_REQUIRED=true`; infected fails; unavailable stays `scan_pending` with an alert, no attempt used).
  - `packages/db/src/schema/syllabus-uploads.ts`: the comment says the POST is retired. Migration 0144 is left as written: applied migrations are history.
- Not done here: the read-time `"US"` fallbacks that still turn an unknown country into US after 0474. On Devin's branch: `services/identity-svc/src/services/curriculum-lookup.ts:1119` (reviewer label) and `:1408` (no ZIP and no country returns CCSS labelled US), and `services/identity-svc/src/routes/affiliation.ts:755`. Devin owns these. `services/assessment-svc/src/routes/learner-baseline.ts:209` has no owner on this board; the lead will take it with the integration.
- RLS runtime checks: CI's `db-certification-family` leg provisions the `app_runtime` login with `node scripts/ci/db-certification.mjs provision-runtime-role --service family-svc --github-env`. Locally, `--env-out <file>` writes the variable instead. Until then, record the two checks as not run, not passed.

### Claude Code, 2026-12-05, curriculum email templates (owner request)

- comms-svc has no owner on this board; the owner asked the lead to write these templates. Done in `services/comms-svc/src/lib/templates.ts` (`curriculum_update`) and the internal route `POST /api/comms/internal/curriculum-update`.
- Kinds the route accepts: `published`, `declined`, `expired`, `needs_review`, `parse_failed`, `pacing_failed`. Anything else is a 400 `unsupported_kind`; it used to render the `published` copy. An old outbox row with an unknown kind renders a neutral "Update on your curriculum" notice. No hold for human copy review (D9).
- Copy:
  - `needs_review` (teacher): "Your {subject} curriculum draft is ready for review"; from `reminderNumber` 2, "Reminder: your {subject} curriculum draft still needs review". Lessons don't follow a draft; students keep their current lessons until the teacher publishes.
  - `parse_failed`, uploader: "We couldn't read your curriculum file". Nothing from the file is used in lessons; retry from the curriculum page or upload a clearer copy.
  - `parse_failed`, requester (parent): "A delay with {learner}'s {subject} curriculum request". The learner keeps the current source; the parent is told they will hear again when the request is published, declined or expires.
  - `pacing_failed`: "{subject} curriculum: some units have no dates", with the dated count when known. Without dates lessons can't tell which unit the class is on; a weekly plan also tells lessons what the class is working on.
- Payload contract for Devin (`services/family-svc/src/lib/curriculum-notify.ts`), in both the outbox `templateModel` and the direct dispatch, because the comms outbox worker renders `templateModel`:
  - `subject`: the subject name only (`"Math"`), never a sentence. Omit it for `parse_failed` to the uploader: documents carry no subject.
  - `learnerName`: the learner's first name, only on parent-facing notices (`published`, `declined`, `expired`, `parse_failed` to the requester). Do not put the teacher's name there; teacher copy has no greeting.
  - `audience`: required for `parse_failed`, `"uploader"` or `"requester"`. A parent who uploaded a home curriculum (DV3) is an uploader; link them to `/parent/learners/:learnerId/curriculum`, not the teacher documents page.
  - `needs_review`: `reminderNumber` as an integer (1 for the first reminder). Keep the reminder sweep.
  - `pacing_failed`: `datedUnits` and `totalUnits` as integers.
  - Add `needs_review`, `parse_failed` and `pacing_failed` to `COMMS_TEMPLATE_KINDS`.
  - Leave the rows already held as `template_required:*` unsent. They carry the old model and describe states that may have changed since.
  - Treat a 400 from the route as permanent, not as a retry.
- Commands, in `services/comms-svc`: `tsc --noEmit` pass; `tests/curriculum-update-templates.test.ts` (new, 9 tests, `needs_review` included) and `tests/template-cta.test.ts` pass; `scripts/check-comms-audit.mjs` 0 findings. Full suite against local Postgres: 528 tests, 522 passed, 5 skipped, 1 failed. The failure was `marketing-audience-delivery.integration.test.ts` failing to load an unbuilt `@aivo/grade-placement` (it fails the same without this change); after building that package the file loads and its suite skips.
- Correction, same day: the first version of this entry (commit `cb9edbc0`) dropped `needs_review` and recorded D9 as "no email". The owner meant no hold for human copy review. `needs_review` is back and the entry above is corrected; if you read the earlier version, keep the reminder sweep.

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
