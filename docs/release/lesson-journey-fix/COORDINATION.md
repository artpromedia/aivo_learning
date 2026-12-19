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
| D1 | Unmapped teacher objective in the prompt as non-credited class context | pending. Codex's wave 3 entry reports owner approval in chat; the lead has not seen it and keeps this pending until the owner confirms here. |
| D2 | Parent upload as curriculum for learners with no school enrollment | Accepted by the owner, 2026-12-05, as recommended: only for a learner with no school enrollment, behind a flag that defaults off; a teacher's plan still wins for school-enrolled learners. |
| D3 | Reviewer in production (measure-only first) | pending |
| D4 | Jurisdiction standards steer in-school learners with no published plan | pending |
| D5 | Cache keyed on mastery band, trend and up to two misconception codes | pending. Codex's wave 3 entry reports owner approval in chat; the lead has not seen it and keeps this pending until the owner confirms here. |
| D6 | Owner signs the new eval suite version | pending |
| D7 | Hold parses in `scan_pending` when the scanner is unavailable in production | Accepted by the owner, 2026-12-05, as recommended: in production, hold the parse in `scan_pending` and alert; `CLAMAV_HOST` comes from the existing secret mechanism, no value in git. |
| D8 | Studio session score: credit supported steps or independent work only (raised in the CC4 handoff) | Accepted by the owner, 2026-12-05, as recommended: `mastery_after` and the evidence row's `correct` count independent work only; supported steps count as attempts and stay visible as supported. XP unchanged. Past rows are restated by migration 0473 (owner follow-up, 2026-12-05). |
| D10 | The offline envelope route offers no reserve row a real fill writes (it reads top-level `passed` flags the fill does not write; see the CC9 handoff). Read the fill's own gate receipts so devices receive offline lessons? | pending. Changing it turns on offline lessons for web and mobile. |
| D9 | Hold the curriculum email templates for human copy review before they send | Decided by the owner, 2026-12-05: no hold. All six kinds, `needs_review` included, send once family-svc enables them. |
| D11 | The staging seed preflight (`scripts/e2e/lesson-servability.mjs`) abandons its probe session through the web BFF, but `POST /api/learning/lesson-shell/:param/abandon` is not on `apps/web/src/lib/services/bff-allowlist.ts`, so the BFF answers 404 and the probe session stays in progress. No client calls the route. Allowlist it (Antigravity's file; it opens a learner-callable write), or change how the probe cleans up? | pending |

## Migrations

| Number | Holder | Purpose | Status |
| --- | --- | --- | --- |
| 0473 | Copilot | D8 follow-up: restate pre-D8 Studio `mastery_after` / evidence `correct` as independent work only, from each session's own `studio_completion` event | done (`packages/db/drizzle/0473_restate_studio_mastery_independent.sql`) |
| 0474 | Claude Code (lead) | `learners.country` drops its `'US'` default (R4, DV7 request) | done |
| 0475 | Claude Code (lead) | CC9: `curriculum_changed` joins the reserve invalidation reasons (`chk_lesson_reserve_invalidated_reason`) | done (`packages/db/drizzle/0475_lesson_reserve_curriculum_changed.sql`) |
| 0476 | next free | | |

Ask the lead for a number before writing a migration.

## Task board

| Task | Findings | Owner | Wave | Status | Commit |
| --- | --- | --- | --- | --- | --- |
| CC0 | contracts, board | Claude Code | 0 | done | see handoff log |
| CC1 | V1 | Claude Code | 1 | done | 0f7ac411 |
| CC2 | V2 | Claude Code | 1 | done | 32a78fa3 |
| CC3 | V3 (code) | Claude Code | 1 | done | 66e20132 |
| CC4 | L1, I1, S5 (Studio) | Claude Code | 1 | done | see handoff log |
| CC5 | S1 (target route) | Claude Code | 2 | done | see handoff log |
| CC6 | U1, U2, S6 | Claude Code | 2 | done (both flags default off; owner turns them on) | `102f3e5a`, see handoff log |
| CC7 | U3 | Claude Code | 3 | blocked (D1; CX4 done) | |
| CC8 | R1 | Claude Code | 3 | blocked (D4; CX6, CX7 done) | |
| CC9 | S4 | Claude Code | 2 | lead's part done (offline check `9f03bfee`, next-unit fill `c5a209da`, event route `f2e332e0`, publication enqueue `24228251`, identity-svc delivery `80faa328`; family-svc delivery is Devin's `05cef8fd`). Open: Codex's `pacing.plan.rebased` call | `9f03bfee`, `c5a209da`, `f2e332e0`, `80faa328`, `24228251` |
| CC10 | L2, L3 | Codex | 3 | moved to lesson-video-fix CC14 | [Current task board](../lesson-video-fix/COORDINATION.md#task-board) |
| CC11 | S5 (classwork) | Claude Code | 2 | done | `75f1e09b` |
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
| DV1 | U1 (material route) | Devin | 2 | done | `b85029df1` |
| DV2 | U3, U5, U7 (teacher side) | Devin | 2 | done | `b47653579` |
| DV3 | U4 | Devin | 3 | done | `06cd2acd3`, `5102deae3` |
| DV4 | U6 | Devin | 2 | done | `bb8236fd1` |
| DV5 | U8 | Devin | 1 | done | `bb83228d7` |
| DV6 | U9 | Devin | 3 | done | `2a7f62460`, `05b970b8d` |
| DV7 | R4 (identity) | Devin | 2 | done | `727888767` |
| DV8 | R6 (hub) | Devin | 4 | done | `8d64f262a` |
| DV9 | S2 | Devin | 2 | done | `632d91541` |
| DV10 | I2 (coverage data) | Devin | 3 | done | `281c3a3e1` |
| DV11 | I3 | Devin | 3 | done | `9600aefcb` |
| DV12 | I4 | Devin | 1 | done | `242b54f8b` |
| DV13 | S3 (content) | Devin | 3 | done | `4f22b32e2` |
| AG1 | S1 (Today) | Antigravity | 2 | todo (CC5 done) | |
| AG2 | I2 (screen) | Antigravity | 3 | done | `cbe9f5e3` |
| AG3 | U3, U5 (teacher UI) | Antigravity | 2 | done | `37be79e6`, `1b850fbc` |
| AG4 | U4 (parent upload UI) | Antigravity | 3 | done | `d99602d8` |
| AG5 | R4 (onboarding) | Antigravity | 2 | done | `a39c7eff`, `c79f2564` |
| AG6 | R5, R6 (hub UI) | Antigravity | 2 | todo (DV8 done) | |
| AG7 | I1 (Studio in adult views) | Antigravity | 1 | done | `d27f3e09` |
| AG8 | I3 (new cards) | Antigravity | 3 | todo (DV11 done) | |
| AG9 | U8 (clients) | Antigravity | 1 | done | `c8421154` |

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
- Verification: `pnpm --filter @aivo/recommendation-svc test` passed (34 files, 220 tests passed, 103 skipped across 13 files). With `DATABASE_URL` set to the reused local `lj_devin` database, `./node_modules/.bin/tsx --test test/teacher-syllabus.test.ts` from `services/family-svc` passed (2/2). `pnpm --filter @aivo/api-client run api:check` passed after DV5 was committed. `git diff --check` passed.
- `pnpm --filter @aivo/family-svc test` reported 1164 tests: 1156 passed, 4 skipped, 4 failed. The failures were the B16 fixed learner ID already present on the reused `lj_devin` database and RLS runtime-role checks requiring `AIVO_RLS_RUNTIME_DATABASE_URL` in `care-support-evidence.test.ts` and `role-task-http.test.ts`. The base versions of those test files contain the same required-variable assertions; no separate base execution was run. Neither service defines a `typecheck` script.
- Open item: provide the explicitly provisioned non-bypassing app_runtime database URL to run the two RLS runtime-role checks. No Devin-side design questions remain.

### Devin, 2026-12-05 02:17 UTC, Wave 2

- Commits: `b85029df1` (DV1), `b47653579` (DV2), `bb8236fd1` (DV4), `727888767` (DV7), `632d91541` (DV9).
- DV1 adds an internal-key (`x-internal-key`)-authenticated published/scheduled unit-material route with tenant scoping, objective-first excerpts and shared material caps.
- CC6 contract: `GET /api/family/internal/curriculum/units/:unitId/material?tenantId=<uuid>&objectiveId=<uuid optional>` returns 200 `TeacherMaterialResponse`; 404 for unpublished, missing, or cross-tenant resources; 401 for a bad key; and 503 for temporary lookup failures.
- DV1 review follow-up: `a7528b132` returns method/vocabulary excerpts independently of document text, scan state, and source anchors. Missing unit anchors use `{documentId: version.documentId ?? document?.id ?? "", page: null, section: unit.title}`. The real-Postgres material-route test passed (4/4).
- API artifacts: `8dd80df6b` regenerates family-svc and identity-svc OpenAPI plus the family client. `pnpm --filter @aivo/api-client run api:generate` completed; `pnpm --filter @aivo/api-client run api:check` passed after the generated files were committed.
- DV2 adds proposed-mapping attention and unverified-standard projections, batch mapping confirmation, parse-failure/reminder outbox support, and the hourly reminder sweep. DV8 was skipped because it remains blocked on CX7.
- DV4 rejects legacy `.doc` while retaining `.docx`, re-homes scanned-PDF and PNG OCR coverage on the curriculum extraction path, and adds optional OCR APKs to the family runner image. Local OCR cases skip because host CLIs are absent; the Docker runner build passed and reported Tesseract 5.5.5 and Poppler `pdftoppm` 25.12.0. Request the lead to add `EXTRA_APK_PACKAGES="tesseract-ocr tesseract-ocr-data-eng poppler-utils"` to lead-owned `ci/components.json:203-211`. The stale `syllabus-alignment.ts` caller comment now describes curriculum uploads.
- DV7 validates and persists ZIP, country, and region across identity onboarding, school, LMS, and roster paths. Missing country remains null and requests confirmation. `learners.country` is nullable `varchar(10)` but still has DB default `'US'`; request that the lead remove the default (no migration was written).
- DV9 adds bounded unit-pacing retries (5m, 30m, 2h, 12h, 24h; five attempts), a claim lease/CAS sweep, and complete/partial/failure normalization. Since Comms only supports `published`, `declined`, and `expired`, `needs_review`, `parse_failed`, and `pacing_failed` notices are held as `superseded` rows instead of dispatching unsupported kinds. Request Comms templates for those three kinds before enabling delivery.
- Brain-svc reads curriculum learner location directly from the DB: the pull-standards route reads `zip_code` and `country`, derives district ID from `curriculum_alignment`, and the resolver selects country, region, ZIP, and district. The curriculum path does not yet read `language_profiles.preferred_instruction_language`; request CX8 to add/use region and instruction language on this path. No brain-svc files were changed. Request Antigravity to add region/province capture to parent onboarding (AG5); no web/mobile paths were changed.
- Verification: `pnpm --filter @aivo/family-svc build` passed. `pnpm --filter @aivo/family-svc test` ran 1178 tests: 1168 passed, 6 skipped, 4 failed. The failures were the B16 fixed-ID fixture colliding with a row left by the previous run, plus the explicit `AIVO_RLS_RUNTIME_DATABASE_URL` requirement in `care-support-evidence.test.ts` and `role-task-http.test.ts` (the nested care-support failure is also counted at its parent). The B16 row and parent row were removed from `lj_devin` after this run. The two RLS test files are unchanged from the integration base. Identity-svc tests/build had previously passed (1108 tests, 0 failed); no identity changes followed that verification. Neither service has a `typecheck` script. Docker OCR runner build and in-container binary versions passed as above. `lj_devin` remains running.
- Schema request: `public.learners.country varchar(10) DEFAULT 'US'` (nullable today); drop the default so omitted/unknown country is not silently made US. No migration was written. CX8 should use the existing `learners.country`, `learners.region`, `learners.zip_code`, and `language_profiles.preferred_instruction_language` columns.
- Wave 1 generated `packages/api-client` family OpenAPI artifacts outside Devin's paths because `api:check` requires them; request the owning lead to retain/update those generated artifacts as needed. Also request the lead to fix the lead-owned `packages/db` comments in the schema and migration 0144.
- Wave 3 decisions from the owner: D2 accepted (parent upload is curriculum only without school enrollment, behind a default-off flag; teacher plan wins when enrolled); D7 accepted (production scanner unavailability holds parsing in `scan_pending` and alerts; `CLAMAV_HOST` uses the existing secret mechanism, never git); CC4 remains in progress. Migration 0473 is next free; ask the lead which migration number to use before writing one.
- Open item: provide the explicitly provisioned non-bypassing `app_runtime` database URL to run the two RLS runtime-role checks. No migration or Wave 3 decision work was started.

#### Wave 1 addendum

- DV5 caller search: `git grep -n -E "family/teacher/syllabus|uploadSyllabus\(|api\.uploadSyllabus" -- e2e scripts tools services packages .github infra apps/web/src apps/mobile/src` (excluding `openapi/` and `messages/`).
  - Hits: the web `api.uploadSyllabus` definition (apps/web/src/lib/api/index.ts:3430), plus its honest-write-fallbacks test.
  - The BFF allowlist POST entry (bff-allowlist.ts:466).
  - e2e/tests/ui/role-home-captures.ui.spec.ts:198/282, which mocks the path with a GET list body `{uploads:[],alignedSubjects:[]}` and checks that the path was seen.
  - The generated api-client, which now has GET only, and comments in packages/db schema/migration 0144.
  - Nothing in scripts/, tools/, .github/, infra/, mobile, or any service calls the POST. Mobile `/teacher/syllabus` hits are web page deep links, not the API. So the route stays removed.
- DV12 design-doc check: `git grep -n -i -E "no_scratchpad_success_rate|geometry_with_diagram_success_lift|geometry_workspace|no-scratchpad" -- docs`.
  - docs/adaptive-learning/b0/b0-report.md:87-88 records both metrics as "Never" emitted, with no emitter.
  - docs/adaptive-learning/b0/b0-thresholds-signoff.md:45 lists the cut-offs for approve/change/retire only.
  - No document names a planned producer, so the rules stay removed with no disabled flag.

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
### Devin, 2026-12-05 02:51 UTC, Wave 3

- Merged `origin/ccr-586d77dd-r9ib4p` at `ef9e5ed84` with merge commit `b64529293`. Resolved the `COORDINATION.md` board conflict by retaining DV9's completed row and CC4's landed status; the handoff log entries were preserved. CX7 is still `todo`, so DV11 remains blocked on CX7 only.
- Task commits:
  - `06cd2acd3` — DV3, parent-homeschool curriculum workspace.
  - `2a7f62460` — DV6, production malware-scan hold and ClamAV configuration.
  - `4f22b32e2` — DV13, sanitized classwork method excerpts.
  - `281c3a3e1` — DV10, objective-coverage learning data.
- DV3 adds the flag-gated parent curriculum routes, checks guardian write access and homeschool eligibility, and publishes learner-scoped parent assignments below teacher precedence. The resolver test asserts teacher precedence `0` over parent precedence `-1`.
- DV6 rescans stored documents before production parsing, holds scanner-unavailable jobs in `scan_pending` without burning attempts, and configures staging/prod `CLAMAV_HOST` external-secret references without adding values.
- DV13 emits bounded, sanitized `method` excerpts for aligned classwork only, behind the existing instructional-focus gate and tenant-scoped query.
- DV10 adds `learning` (`ObjectiveCoverageLearning`) to student cells using evidence from the exact sessions selected by the existing cell rules. Shell and Studio (`source_surface = lesson_studio`) are covered; completion without evidence omits `learning`. Class aggregates remain counts-only.
- Verification:
  - DV3/DV6 targeted Postgres tests: 5 passed; `caregiver-typed-denials.test.ts`: 14 passed.
  - Full family-svc suite: 1,183 tests, 1,167 passed and 10 failed. Failures included the B16 fixed-ID collision and RLS runtime-role checks requiring `AIVO_RLS_RUNTIME_DATABASE_URL` / a non-bypassing `app_runtime` connection. This full run preceded the final typed-404 response adjustment; the targeted caregiver-denial suite passed afterward.
  - Family-svc build: pass. Integration-svc build: pass; integration-svc suite: 92 files, 859 passed, 10 skipped (4 files skipped).
  - `pnpm --filter @aivo/api-client run api:check`: pass.
  - Staging/prod family-svc Helm renders passed and include the `CLAMAV_HOST` refs at `aivo-staging/family-svc` and `aivo-prod/family-svc`, property `CLAMAV_HOST`.
  - Staging env check reported 107 required values missing/invalid; production strict env check reported 131 missing/invalid and 51 semantic failures. No secret values were added.
  - With `DATABASE_URL` set to the reused local `lj_devin` database, `pnpm --filter @aivo/learning-svc exec tsx --test tests/ix03-objective-coverage.test.ts`: 8 passed, 0 failed.
  - `pnpm --filter @aivo/learning-svc run typecheck`: pass.
- Requests / handoffs:
  - Antigravity: build the parent homeschool curriculum UI against DV3's routes.
  - Lead: update the comment in lead-owned `infra/k8s/base/clamav.yaml`.
  - Ops: confirm the staging/prod Vault `CLAMAV_HOST` property exists before deployment.
  - AG2: DV10's field is `learning` (`ObjectiveCoverageLearning`) on each student cell of `GET /api/learning/teacher/classes/:classId/objective-coverage`.
  - DV11 stays blocked on CX7; the merged board still lists CX7 as `todo`.

### Devin, 2026-12-05 03:06 UTC, DV3/DV6 review follow-up

- Task commits:
  - `5102deae3` — DV3 parent authority and learner-assignment regressions.
  - `05b970b8d` — DV6 missing stored-file failure and regression.
  - `bd60a73d5` — generated family API-client artifacts required to include the existing parent curriculum routes.
- DV3 now writes `authority_level = "parent"` (the database column is `varchar(16)` without a check constraint). `PublicationAuthorityLevel` remains the lead-owned TypeScript-only union, so this route uses the requested narrow cast. No runtime allowlist/validation was found in `packages/db/src/curriculum-publication.ts` or family-svc readers.
- The helper's `linkExisting.rejectOtherAuthority` conflict loop only considers exact `(scopeType, scopeId)` pairs. Its family-svc caller, `syllabus-link`, targets `CLASSROOM`; parent publishes target `LEARNER`, and teacher learner publishes do not pass `linkExisting`. A live parent assignment therefore cannot trigger this teacher conflict path. The DB-backed test publishes a teacher version successfully with a live parent assignment, preserves an existing district `LEARNER` assignment through the parent publish, and asserts teacher precedence `0` remains above parent precedence `-1`.
- DV6 now fails a required scan through the existing failure path when storage returns no body: `stored_file_missing` immediately dead-letters the job and persists the same document error code. Only scanner unavailability enters `scan_pending` without consuming attempts; a storage-read exception follows `document_read_failed`, not the scanner hold.
- Verification:
  - `parent-curriculum-workspace.test.ts`: 2 passed; `curriculum-parse-malware-hold.test.ts`: 4 passed.
  - `pnpm --filter @aivo/family-svc build`: passed.
  - Final `pnpm --filter @aivo/family-svc test`, after removing the stale fixed-ID B16 learner and orphan primary `learner_parents` row: 1,184 total, 1,175 passed, 6 skipped, 3 failures as counted by Node (two failing leaf tests plus the enclosing care-support suite). B16 passed on this run. The first cleanup removed the learner but left the orphan parent row; the B16 uniqueness failure exposed it, and both rows were removed before this definitive run.
  - Every failing leaf test was rerun in a clean detached worktree at `origin/ccr-586d77dd-r9ib4p` (`ef9e5ed84f32`) against the same `lj_devin` database and with `AIVO_RLS_RUNTIME_DATABASE_URL` unset:

| File | Failing test | Clean-base result | Classification |
| --- | --- | --- | --- |
| `care-support-evidence.test.ts` | `non-bypassing app_runtime supports cross-tenant collaborators and denies revoked replays` | Same assertion fails: `AIVO_RLS_RUNTIME_DATABASE_URL must identify the explicitly provisioned app_runtime connection` (`:173`). | Pre-existing environment requirement; not a new failure. |
| `role-task-http.test.ts` | `task HTTP query, scope, serialization and continuation use current authenticated identity` | Same assertion fails: `Explicit non-bypassing runtime connection is required for this integration check` (`:65`). | Pre-existing environment requirement; not a new failure. |

  - `api:check` first found the parent curriculum route definitions missing from the generated family artifacts. After committing those generated files as `bd60a73d5`, `pnpm --filter @aivo/api-client run api:check` passed. Generation logged the existing local-config warnings and skipped dev pack-store seeding.
- Request to lead: add `"parent"` to `PublicationAuthorityLevel` in `packages/db/src/curriculum-publication.ts`; the union was intentionally not changed in this work.

### Devin, 2026-12-05, DV3 -> AG4 follow-up

- DV3 -> AG4: read `parentHomeCurriculum.enabled/eligible/reason` from GET /api/family/learners/:learnerId/curriculum; do not use /api/users/me/flags (the flag isn't in the enterprise registry); keep handling 409 school_enrolled.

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

### Devin, 2026-12-05 03:42 UTC, AG4 / identity and RLS follow-up

- Merged the latest `origin/ccr-586d77dd-r9ib4p` at `f725d6ca4` with merge commit `f672ce791`, retaining both sides' coordination rows and handoff entries. The merge adds `"parent"` to `PublicationAuthorityLevel`; `5b3d22993` removes the now-unneeded cast and request comment from the parent publication route.
- Hub contract from `ed1e1ffe1`: `GET /api/family/learners/:learnerId/curriculum` returns `parentHomeCurriculum: { enabled: boolean; eligible: boolean; reason: "flag_off" | "not_owner" | "school_enrolled" | null }`.
- DV3 -> AG4: read `parentHomeCurriculum.enabled/eligible/reason` from GET /api/family/learners/:learnerId/curriculum; do not use /api/users/me/flags (the flag isn't in the enterprise registry); keep handling 409 school_enrolled.
- Identity country inference is in `b484c8c7d`: `pendingReviewCurriculum` uppercases an explicit country and infers US only from a US-shaped ZIP, otherwise returning `country: null` and omitting country from the jurisdiction label. Sync `lookupCurriculum` uses the CCSS default only for an explicit US country or US-shaped ZIP; unresolved other locations go to pending review. Affiliation treats a null country as US only when the submitted postal code is US-shaped; other postal codes stay typed and do not get NCES evidence.
  - `CurriculumResult.country` is now nullable. `lookupCurriculum` had no non-test call sites; the `lookupCurriculumAsync` route consumers were checked: learner creation/override explicitly handle pending results, the affiliation resolver emits an unresolved fallback, and the preview routes do not assume a non-null framework. No additional country consumers needed edits.
- Verification: `pnpm --filter @aivo/identity-svc test` against local `lj_devin`: **1,112 passed, 0 failed, 0 skipped**; identity-svc build passed. The new pending-review and sync-fallback tests passed. The null-country five-digit ZIP/NCES test, null-country `SW1A 1AA` typed/no-NCES test, and explicit-US malformed-ZIP test all passed.
- Local family RLS checks: provisioned `app_runtime` only against `lj_devin` with `--disposable-cluster`; the generated `/home/ubuntu/lj-runtime-role.env` stayed outside the repository at mode `600`. Provisioning verified `current_user=app_runtime`, `rolsuper=false`, and `rolbypassrls=false`. `care-support-evidence.test.ts`: **11 passed**; `role-task-http.test.ts`: **1 passed**.
- Wave 3 `scripts/env/check-env.mjs --env staging` and `--env production --strict` runs were local validators only. They read the local matrix JSON and this VM's `process.env`, made no network connections, and touched no live environment, which is why so many values showed as missing.
- The owner completed the DV6 Vault request: `secret/aivo-staging/family-svc` and `secret/aivo-prod/family-svc` now have `CLAMAV_HOST=clamav.aivo.svc.cluster.local`; `clamd` returned `PONG` from both pods.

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


### Claude Code, 2026-12-05, integration of the three teammate branches

- Merged into `ccr-586d77dd-r9ib4p`: `origin/fix/lesson-journey-e2e-codex` (merge `9dc00ee0`), `origin/fix/lesson-journey-e2e-devin` (`fd41f4a1`) and `origin/fix/lesson-journey-e2e-ag` (`587552a1`). Each conflict was in this file only. Every board row and handoff entry from each side is kept.
- Ownership check: Codex and Antigravity stayed inside their paths. Devin's branch also changes the generated `packages/api-client` files, `pnpm-lock.yaml` (integration-svc now depends on the contracts package) and `services/learning-svc/tests/ix03-objective-coverage.test.ts`, the test for DV10's coverage files. All three are accepted: `api:check` needs the generated files and the test belongs with DV10.
- Board updates by the lead: CX8 is unblocked (DV7 done); DV8 and DV11 are unblocked (CX7 done). CC7, CC8 and CC10 now wait only on D1, D4 and D5. CC5 is in progress.
- D1 and D5: Codex's wave 3 entry says the owner approved both in chat. The lead has no record of that, so both stay pending in the decisions table until the owner confirms here. CX4 and CX5 render their fields only when CC7 and CC10 send them, so nothing changes behaviour before then.
- Commands, on the merged tree, against local Postgres 16 (`aivo_test`):
  - `tsc --noEmit`: learning-svc, family-svc, identity-svc, integration-svc, recommendation-svc and comms-svc pass. `pnpm --filter @aivo/web exec tsc --noEmit`: pass.
  - `db:check:down` OK (491 migrations); `check:schema-drift` OK; `db:migrate` applied cleanly; `api:check`: generated outputs match.
  - learning-svc: `ix03-objective-coverage`, `bx06-syllabus-steering` and `cc4-studio-completion-effects` 24 of 24; `sg13-objective-alignment-gate` 12 of 12; `lesson:eval:test` 42 of 42.
  - identity-svc: `curriculum-review-routing` and `bx10-affiliation-zip` 31 of 31. family-svc: `parent-curriculum-workspace` and `curriculum-parse-malware-hold` 12 of 12. comms-svc: `curriculum-update-templates` 9 of 9.
  - Not run here: the full family-svc, identity-svc and web suites, mobile Jest and typecheck, and the Python suites (ai-svc, brain-svc, curriculum-svc, ml). Their owners report them passing in the entries above; CI runs them on the PR.
- Still open for the lead from teammates' entries: pass the trusted activity subject from `grounding-gates.ts` into CX9's `subject` input; include CX9's lexical coverage in the gate version-pinning review; Antigravity's two Studio "Why this lesson?" follow-ups (`why-lesson.ts` and the Studio prepare response); `services/assessment-svc/src/routes/learner-baseline.ts:209` (`"US"` fallback).

### Claude Code, 2026-12-05, CC5 (S1): instructional-target route; adaptive gate fix

- CC5 is done. AG1 can start. The route contract for AG1:
  - `GET /api/learning/internal/instructional-target?tenantId=<uuid>&learnerId=<uuid>&subject=<subject>` on learning-svc. The path follows learning-svc's internal routes (`/api/learning/internal/...`); `tenantId` is in the query because a service call carries no user token.
  - Headers: `x-service-token: <INTERNAL_SERVICE_TOKEN>` and `x-internal-service: web-today-composer` (or `web-bff`). These are the same headers `discoveryReadiness.ts` already sends. A user's bearer token is refused.
  - `subject` takes any spelling `canonicalizeSubject` accepts (`math`, `Math`, `reading`, `ela`, `social_studies`, ...). The response's `subject` is the canonical id.
  - 200: `InstructionalTargetResponse`, validated against `instructionalTargetResponseSchema` before it is sent.
  - Errors:
    - 401: no credentials or a wrong service token (learning-svc's auth hook).
    - 403 `{code:"forbidden"}`: an unlisted caller or a user token.
    - 400 `{code:"invalid_request"|"unknown_subject"}`.
    - 404 `{code:"learner_not_found"}`: the learner is not in `tenantId`.
    - 409 `{code:"profile_authority_withdrawn"}`.
    - 503 `{code:"profile_temporarily_unavailable"|"instructional_target_unavailable", retryable:true}`.

    On any non-200, keep today's ordering, as the AG1 prompt says.
  - Field meanings:
    - `binding`: `none` means no class or home target steers today; schedule by recency and mastery as now. `bound` and `bridge` mean the next lesson in this subject teaches toward the target. `unbound` means a target exists, but the next lesson is practice outside it.
    - `classClaimAllowed`: copy may name the class goal only when this is true. It applies the same rule as prepare's learner wire.
    - `steers`: true when the target shapes the walk.
    - `degradedReason`: names why there is no target or a weaker one, for example `teacher_alignment_off`, `teacher_objective_unbound` or `resolver_unavailable`.
    - `objectiveId`, `unitId` and `skillIds`: carry these into the Studio occurrence. `skillIds` are the steering refs only.
- How it works: `services/learning-svc/src/services/today-instructional-target.ts`. It calls `resolveInstructionalTarget` with prepare's plain-launch options, so today's holiday item is found implicitly. It then runs the planner on the inputs prepare assembles for a plain lesson launch:
  - the alignment, with a recorded placement deferral and any applied variation;
  - the governed profile;
  - durable skill evidence, recent skills, prerequisite evidence including the baseline, the foundation policy and the persisted walk.

  It writes nothing. Like the access-plan route, it mirrors prepare's assembly rather than moving it out of `lesson-shell.ts`.
  - Known differences from prepare, both only before the first lesson: a placement deferral prepare has not recorded yet (prepare asks assessment-svc; this route reads only a recorded marker), and per-request launch inputs that a Today slot does not carry.
- Test, `services/learning-svc/tests/cc5-instructional-target.test.ts`: 7 of 7. Each binding case calls the route, then the real prepare on the same state, and asserts that prepare's `objectiveBinding` equals the route's `{binding, classClaimAllowed}`. The cases are bound, unbound, bridge (delivery level 2), teacher alignment off (none) and brain-svc unavailable. Auth, tenant scope and validation are also covered. `bx06-syllabus-steering` still passes (9 of 9). learning-svc `tsc --noEmit` passes.
- Gate fix: `scripts/check-adaptive-no-bypass.mjs` had been failing since CC4 (`6155c4a9`) moved the completion's `snapshotScoresFrom(` call out of `lesson-shell.ts`. The gate is not softened:
  - The lesson-shell check now requires the call into the shared module, `deriveRecommendationSignalContext(`.
  - A new check requires `deriveSkillEvidenceState(` and `snapshotScoresFrom(` in `services/lesson-completion-effects.ts`.

  `adaptive:no-bypass` and `curriculum-target:no-bypass` both pass.

### Claude Code, 2026-12-05, PR #550 CI: what failed and what changed

- PR #550's first CI run (`60ad17ef`) failed these checks. Fixed on `ccr-586d77dd-r9ib4p` unless marked otherwise:
  - `lint-commits`: 16 commit subjects on the branch are not conventional (`CC1 (V1): ...`, `AG3 (U3, U5): ...`, `D8: ...`, `0473: ...` and so on). They cannot be reworded without force-pushing under the teammate branches that merge from this one, so they join `allowed_legacy` in `.github/workflows/commitlint.yml`, as earlier pre-gate subjects did. **All agents: new commit subjects must match `type(scope): subject`, with type one of build, chore, ci, docs, feat, fix, perf, refactor, revert, style or test, and the scope written with `/`, never a comma.** Put the task id in the subject text, for example `feat(web): AG1 schedule Today against the class target`.
  - `db-certification-*` (every leg fails on the shared manifest check): new DB-gated suites were missing from `scripts/ci/db-certification-manifest.json`.
    - Added: family-svc `curriculum-parse-malware-hold` (4 cases), `curriculum-review-reminders` (2), `curriculum-unit-material` (4) and `parent-curriculum-workspace` (8); learning-svc `cc4-studio-completion-effects.integration` and `cc5-instructional-target` (7 each, shard 3).
    - `sca-ingestion-extraction` is now DB-gated (`bb8236fd`). It moves from `nonDbSkipGates` to the suites with 13 cases and the `tesseract` and `pdftoppm` tools. Locally, without tesseract, 10 pass and the 3 OCR cases skip.
    - `node scripts/ci/db-certification.mjs check-manifest` now passes, and so do the script's 103 tests.
  - `ix03-journeys`: journey (a) compares live payloads against frozen fixtures. DV2 added `mappingAttention` and `unverifiedStandards` to the mappings payload, and DV10 adds `learning` to coverage cells that have graded evidence. `e2e/tests/ix03-journey-a-syllabus.e2e.spec.ts` now checks those fields on their own, as Devin's family-svc contract test already does, and compares the rest with the unchanged fixtures:
    - `mappingAttention` and `unverifiedStandards` are recomputed from the same payload, and the proposed objective must be listed.
    - `learning`, when present, must have exactly the contract's three keys and a valid status.

    e2e `tsc` passes. The lane needs the real-services stack, so it was not run here; CI reruns it.
  - `python-validate (ai-svc)`: `tests/test_lesson_studio_v1.py::test_a_lesson_shell_request_renders_the_same_prompt_bytes_as_before`. **Not fixed: ai-svc is Codex's.** See the request below.
  - `verify-build`, `security-gate`, `android-e2e-cert` and `ios-e2e-cert` failed because their jobs were cancelled when the CC5 commit started a new run. They are not code failures; the new head's run decides them.
- **Request to Codex (ai-svc), blocks a green PR:**
  - The pin test fails because of `aed8a6b8` ("fix(lesson-shell): require full objective coverage in the generation contract", Dec 4, co-authored by the owner's Copilot). It predates this work and is on this branch's base. It added three rules to `build_lesson_shell_contract` and bumped `LESSON_PROMPT_VERSION` to `lesson-shell/2.4.0`, but did not re-record the byte pins.
  - Bisected: the test passes at `aed8a6b8~1` and fails at `aed8a6b8`. CX3, CX4 and CX5 change nothing here.
  - Only the three user-prompt pins change; the system-prompt pins are identical. The file's own comment records the same re-pin for the 3-choice rule. In `LESSON_SHELL_PINS`:
    - `builder_default_plan` user: `d3ea0152...` → `0d86db285dd8ac047fa3c21051858cb615b8548865f01849c22740d3ce3b03d0`
    - `route_default_plan` user: `bcd9c7b6...` → `507286904515cf07863fc410751a7a32d81bf8e581abee764a4aa4d246bbc3dd`
    - `route_fixture_plan` user: `4621fd25...` → `136b53c0e67d0a8bb78a539fdcb389f5b5d7b9ee5039f9b443233e5d02566798`
  - With these three values the test passes (run in a scratch copy of the file).
  - Please re-record them, add a line to the comment above `LESSON_SHELL_PINS` naming the objective-coverage rules, and push to your branch. The lead merges it on the next check-in.

### Codex, 2026-12-05 UTC, CX8 after DV7

- `492f28bc` (CX8) uses DV7's persisted country, region, and postal code alongside the explicit instruction language in `language_profiles`. The resolver, grade and summer lookups, pacing refresh, and pull-standards validation all forward the catalogue inputs. Pacing batches distinguish location and language in their lookup cache. `services/brain-svc/src/brain_svc/services/curriculum_resolver.py:1976`, `services/brain-svc/src/brain_svc/services/next_grade.py:351`, `services/brain-svc/src/brain_svc/routes/curriculum.py:73`, `services/brain-svc/src/brain_svc/services/curriculum_validator.py:88`
- International queries retain the stored postal code. US ZIP inference requires an exact ZIP or ZIP+4. Catalogue location evidence stays in the lookup, and the extraction prompt receives the validated standard codes. D4 governs any expansion of school curriculum selection to region-only evidence.
- Verified DV7 `72788876` and follow-up `b484c8c7` on Devin's branch. Applied lead migration 0474 in local PostgreSQL 16 and confirmed that `learners.country` is nullable with no default.
- A local England lookup pinned the UK curriculum with `GB`, `England`, and `en-GB`. The fixture served units for `Year-1` and returned empty content for normalized grade `1`. Native grade mapping is a separate input for CC8.
- Brain verification passed 282 tests, including PostgreSQL fixtures. From `services/brain-svc`, the pytest run used `tests/test_curriculum_validator.py tests/test_generation_failure_isolation.py tests/test_bx10_lookup_wire.py tests/test_bx10_zip_tier.py tests/test_bx10_zip_tier_realdb.py tests/test_curriculum_resolver.py tests/test_ws2_calendar_holiday_fixes.py tests/test_bx08_lifecycle_realdb.py tests/test_bx08_break_target.py tests/test_bx08_break_target_realdb.py tests/test_ix03_lms_calendar_import_realdb.py tests/test_curriculum_assignment_tiers.py tests/test_curriculum_resolver_hardening.py`. The catalogue run passed 68 tests with `python -m pytest -q tests/test_jurisdiction.py tests/test_bx10_state_standards.py`. Ruff passed on the changed brain-service files.

### Devin, 2026-12-05 04:05 UTC, Wave 4

- Task commits:
  - `850748097` — A, curriculum email payloads and dispatch.
  - `8d64f262a` — B / DV8, honesty-gated curriculum hub states and API artifacts.
- A sends all six Comms-supported kinds. Subjects are display names only; learner names are only included on parent-facing messages, and teacher reminders/pacing notices no longer put the teacher's name in `learnerName`. `parse_failed` carries the required `audience`; parent-homeschool uploaders use `/parent/learners/:learnerId/curriculum` when parse-job metadata has the learner ID, while teacher uploaders keep the teacher documents CTA. Reminder numbers and pacing counts are top-level template fields.
- Dispatch maps Comms HTTP 400 responses to `dead_letter`; 5xx and network failures stay `failed` and retryable. Previously held `template_required:*` rows remain superseded and are not released. Keep the `needs_review` reminder sweep: the corrected Comms handoff above clarifies D9 means no human-copy-review hold, not no email. This intentionally differs from the Wave 4 brief's earlier “no needs_review email” bullet.
- B calls `curriculumHonestyAllowsAlignedClaim` for jurisdictional and homeschool framework sources. The hub's exact state names are `CLASSROOM_CONNECTED`, `DISTRICT_CONNECTED`, `TEACHER_CURRICULUM`, `LMS_CONNECTED`, `LMS_SYNC_STALE`, `LMS_PERMISSION_REQUIRED`, `LMS_NO_MAPPED_COURSES`, `LMS_PARTIAL_SYNC`, `STANDARDS_ALIGNED`, `LABEL_ONLY`, `STANDARDS_STAND_IN`, `ALIGNMENT_UNVERIFIED`, `TEACHER_REQUESTED`, `TEACHER_WORKING`, `NEEDS_REVIEW`, `SCHEDULED`, `STALE_OR_EXPIRED`, `NO_MATCH`, and `FALLBACK`. Missing honesty returns `ALIGNMENT_UNVERIFIED`; a fallback honesty verdict maps to the existing `FALLBACK` or `NO_MATCH`.
- Every subject row now carries only `honesty: { state: "aligned" | "label_only" | "stand_in" | "fallback" | null; standardsStandIn: { framework: string; reason: string } | null }`. `unverifiedStandards` is not exposed. The null values preserve the response shape for pre-CX7 contexts.
- For AG6: use those exact hub state names and read the subject-level `honesty.state` / `honesty.standardsStandIn`; do not infer an aligned claim from `framework` alone.
- C / DV11 investigation only (no code changes):
  - Contract types and metrics are in `packages/aivo-intelligence-contracts/src/lesson-journey.ts:283-317`. The objective signal carries `subjectKey`, `objectiveId`, `objectiveText`, Monday `weekOf`, `coverageState`, `learningStatus`, and `coverageSource`; the curriculum signal carries `subjectKey`, `fallbackKind`, `unmappedObjectiveCount`, and `schoolEnrolled`.
  - A plausible objective producer is the teacher objective-coverage route and cell builder: `services/learning-svc/src/routes/teacher-objective-coverage.ts:176-355` and `services/learning-svc/src/services/objective-coverage.ts:280-337`. They already resolve the weekly-plan/paced-syllabus objectives, roster and sessions into per-learner cells. Proposal: emit a weekly objective-status signal per changed learner/objective cell, and also emit on objective or curriculum-source changes; use the cell's `learning` data rather than inventing a second evidence query.
  - A plausible curriculum-fallback producer is the per-subject hub context/row path at `services/family-svc/src/routes/curriculum-hub.ts:329-404`, using the resolved honesty/mapping state. The current recommendation source allowlist (`services/recommendation-svc/src/routes/candidates.ts:65-196`) gives family-svc observation sources only; add an explicit curriculum signal source rather than labelling this event as an observation.
  - Candidate intake validates the `source`, `metric`, `summary`, optional `value`/`weight`/`occurredAt`/`metadata` shape at `services/recommendation-svc/src/services/runtime-validation.ts:48-89`. The generic evidence threshold in `services/recommendation-svc/src/services/recommendation-generator.ts:251-263` may reject a single weekly informational event; define an explicit event-signal evidence policy before relying on one event per week.
  - Existing open recommendations are deduped by exact `dedupKey`; legacy rows without a key fall back to same-type matching (and proposed subject for delivery-level changes), while cooldown matching uses the exact key (`services/recommendation-svc/src/services/types.ts:250-254` and `services/recommendation-svc/src/services/progression-candidates.ts:512-535`). Design stable type-plus-scope keys for objective and subject-level fallback signals.
  - `recommendation-svc` persists generated recommendations via `POST /api/recommendations/candidates` (`routes/candidates.ts:114-196`); evidence is carried in the recommendation record, not a dedicated signal table. Its notifier currently targets parents and adds roles from `requiredRecipients` (`services/recommendation-svc/src/services/recommendation-notifier.ts:164-171`). Proposal: `class_objective_update` to parents and teachers; `curriculum_setup_needed` to parents when not school-enrolled and an appropriate teacher/school contact when enrolled, driven by `schoolEnrolled`.
  - Keep both proposed types informational: add no handler in `services/recommendation-svc/src/services/recommendation-effect-handlers.ts`, no implemented/apply-effect registration in `services/recommendation-svc/src/services/types.ts:1-30`, and no apply-persistence case (`services/recommendation-svc/src/services/apply-persistence.ts:314+`; decision route `services/recommendation-svc/src/routes/recommendations.ts:822-920`).
  - The fetched CX7 tree (`c8431e468e47`) returns resolver honesty at `services/brain-svc/src/brain_svc/services/curriculum_resolver.py:2680` and passes the context through unchanged at `services/brain-svc/src/brain_svc/routes/curriculum_context.py:81`.
- Verification against local `lj_devin`:
  - `pnpm --filter @aivo/family-svc... build`: passed.
  - Final family suite: **1,193 tests; 1,187 passed, 6 skipped, 0 failed**. RLS runtime-role checks ran with `/home/ubuntu/lj-runtime-role.env`. The fixed B16 learner and `learner_parents` row were removed before the final run and cleaned again afterward; `lj_devin` remains running.
  - `test/bx06-objective-mapping.test.ts`: **17 passed** after correcting its test setup to leave Comms unconfigured for the pending-outbox assertion. The final full run also includes the curriculum-notify, hub-state and parent-hub tests.
  - `pnpm --filter @aivo/api-client run api:check`: passed after committing the regenerated `openapi/family-svc.json` and `src/family-svc.ts`. Generation emitted local missing-config warnings and skipped the dev pack-store seed; generated outputs matched on the final check.
  - One unrelated, intermittent failure occurred in a preliminary full run and isolated rerun of the unmodified `accept-invite-lost-race.test.ts` (`the accept has not reached the invitation yet`: expected `PENDING`, got `ACCEPTED`); the final full-suite rerun passed that test. No Wave 4 code touches that invitation path.

### Claude Code, 2026-12-05 04:35 UTC, integration of CX8 and Devin wave 4

- Merged `origin/fix/lesson-journey-e2e-codex` at `5c8023dd` (CX8, `492f28bc`) and `origin/fix/lesson-journey-e2e-devin` at `76cd0b0f` (`85074809` curriculum email dispatch, `8d64f262` DV8 hub honesty). Both stay inside their owners' paths; Devin's regenerated `packages/api-client` files are accepted as before.
- Board conflicts: CX8 takes Codex's done row. For Devin's merge I kept this branch's board and applied only what `76cd0b0f` changed (the DV8 row and the Wave 4 entry), because Devin's copy holds the AG4/identity entry at a different position and a plain two-sided merge would have duplicated it.
- AG6 is now unblocked: DV8 is done. Read the hub state names and the subject-level `honesty` object as described in Devin's Wave 4 entry.
- Codex: the ai-svc `LESSON_SHELL_PINS` request in the PR #550 CI entry is still open. `python-validate (ai-svc)` stays red until it lands.
- Commands, all against local Postgres 16 (`aivo_test`):
  - `node scripts/ci/db-certification.mjs check-manifest`: pass. `node scripts/check-adaptive-no-bypass.mjs`: pass.
  - family-svc and comms-svc `tsc --noEmit`: pass. `pnpm --filter @aivo/api-client run api:check`: pass after rebuilding family-svc (a stale build had produced a false diff).
  - family-svc: `curriculum-review-reminders` 5/5, `curriculum-hub-states` 20/20, `parent-curriculum-workspace` 8/8, `bx06-objective-mapping` 17/17; comms-svc `curriculum-update-templates` 9/9. No skips.
  - brain-svc: Codex's CX8 pytest set, 282 passed, 0 skipped, with `AIVO_TEST_DATABASE_URL` set.
  - Not run: the full family-svc, brain-svc and identity-svc suites, and Codex's catalogue run (`test_jurisdiction.py`, `test_bx10_state_standards.py`).

### Claude Code, 2026-12-05 04:55 UTC, CC11 (S5 classwork)

- `75f1e09b` adds `taughtCurriculumPins(bundle)` in `services/learning-svc/src/services/instructional-target.ts`. When the planner target came from approved classwork (`plannerTargetSource === "external_alignment"`), it returns the target's version, unit and single objective id; for every other source it returns the resolver's columns unchanged. An alignment target with no objective id falls back to the resolver's columns.
- The Lesson Shell (`src/routes/lesson-shell.ts`) uses it for the session row's `curriculum_version_id`, `curriculum_unit_id` and `curriculum_objective_ids`, and for the instruction contract's `curriculum.curriculumVersionId`, `unitId` and `objectiveId`. Completion's LMS `unitId` reads the row, so it follows. Supplemental, concept, homework and teacher-alignment-off runs keep their existing empty pins.
- A second defect closed by the same change: under classwork focus the contract carried the resolver's first objective id beside the aligned objective's text.
- Not changed: weekly-plan runs still record the resolver's columns (the weekly plan block carries their objective, and coverage matches weekly plans by plan id and index). `routes/sessions.ts` already used the alignment's ids.
- For AG and Devin: no wire or schema change. Coverage keys on `objectiveBinding.objectiveId`, which was already the aligned objective; the `curriculum_objective_ids` single-id fallback is now correct for these rows too.
- Commands (local Postgres 16, `LESSON_CHOICE_SHUFFLE=off`):
  - `tests/cc11-taught-curriculum-pins.test.ts` (new, pure) 4/4.
  - `tests/lesson-shell-curriculum.test.ts` 6/6, including the new CC11 case. With the Shell change reverted, the new case fails (the row records both unit objectives).
  - `bx06-objective-binding` 15/15, `why-lesson-descriptor` 25/25, `sg08-teacher-constraints-generation` 6/6, `teacher-target-preview` 3/3, `cc5-instructional-target` 7/7.
  - learning-svc `tsc --noEmit` pass; adaptive and curriculum-target no-bypass gates pass; `check-manifest` pass.
  - Not run: eslint (this service has no flat config, so eslint exits on configuration), the full learning-svc suite.

### Claude Code, 2026-12-05 05:45 UTC, CC9 (S4) part one: offline check; a pre-existing offline defect

- `9f03bfee`:
  - Prepare records `{curriculumVersionId, unitId}` from `taughtCurriculumPins` on every lesson-shell reserve row it fills (`quality_gate_result.reserveCurriculumPin`), in both the generated and the authored insert.
  - `GET /api/learning/lesson-reserve/envelopes` resolves the live target once per tutor among the pinned rows (`services/learning-svc/src/services/reserve-curriculum-check.ts`, the same options as a fill request) and withholds a row whose unit is not the live unit, invalidating it as `curriculum_changed`. Unit ids belong to one published version, so this covers a new version, a superseded or ended assignment, and pacing moving the class to another unit.
  - Unchanged on purpose: rows with no pin (filled before this commit) and tutors whose resolver is unreachable or switched off (`context` null) are offered as before, so a dependency outage does not empty a device. The Lesson Shell needed no change: it claims only on the exact grounding key.
  - Migration 0475 adds `curriculum_changed` to the reason constraint from 0458. Without it the update fails with 23514. The down file relabels such rows `plan_changed` before restoring 0458's list.
- Pre-existing defect found while testing, not changed (new decision D10): the envelope route's `buildReserveGateReceipts` requires top-level `passed: true` on `quality_gate_result`, `safety_gate_result` and `grounding_receipt`. A real lesson-shell fill writes none of these (its verdicts sit under `quality_gate_result.gateReceipts`; the grounding receipt has `hardFailure`, not `passed`), and Studio rows store a null grounding receipt. So the route offers no real reserve row today; only the hand-built rows in `ws6-reserve-envelopes-sync.test.ts` pass. The audit's S4 risk is real once this is fixed, which is why CC9 lands first. Fixing it switches on offline lessons for web and mobile, so it waits for the owner.
- Still open in CC9:
  - Event consumption, which needs other owners first. `packages/db` enqueues each `curriculum.assignment.*` event once, for `brain-svc`. family-svc's drain (`services/family-svc/src/lib/relationship-outbox.ts`, `deliverFamilyOutboxRowInner`) routes only `brain-svc` and `assessment-svc` and dead-letters any other audience as `unroutable_audience`.
    - Devin: please add a `learning-svc` audience to that drain and to identity-svc's equivalent, delivering to `{LEARNING_SVC_URL}{row.targetPath}` with the same service auth and retry rules as `brain-svc`. The lead then adds a second enqueue (audience `learning-svc`, target `/api/learning/internal/curriculum-event`) in `packages/db/src/curriculum-publication.ts` and the learning-svc route that invalidates the affected learners' rows. The enqueue lands only after your routing, so no row is dead-lettered.
    - Codex: after a pacing refresh changes a learner's plan (`services/brain-svc/src/brain_svc/routes/pacing.py`, `_advance_pacing_receipt`), please be ready to call that same learning-svc route with `{eventType: "pacing.plan.rebased", payload: {tenantId, learnerIds, subject}}`. The contract is fixed when the route lands; no change is needed yet.
  - The filler preparing the next unit's first objective when the current unit ends within three school days (S4's third part). Not started.
- Commands (local Postgres 16, `LESSON_CHOICE_SHUFFLE=off`):
  - `tests/cc9-reserve-curriculum-check.test.ts` (new, DB, 7 cases): still on the unit, pacing moved the unit, assignment ended, resolver unreachable, legacy row, the stale rule, and "every reason the service writes is in 0475". With the route change reverted, the three cases that depend on it fail.
  - `lesson-reserve.integration` 25/25, `ws6-reserve-rls-offline` 11/11, `ws6-reserve-envelopes-sync` 3/3, `lesson-shell-curriculum` 6/6, `cc11-taught-curriculum-pins` 4/4.
  - 0475 down then up on the local test DB: the down relabelled 28 `curriculum_changed` rows and restored 0458's list; the up restored the new list. `node --test packages/db/scripts/__tests__/*.test.mjs` 56/56. `check:schema-drift` OK. `check-manifest` OK (the new suite is registered, shard 3); script tests 103/103.
  - learning-svc `tsc --noEmit` pass; adaptive and curriculum-target no-bypass gates pass.
  - Not run: the full CI migration cycle (it needs the release snapshot), the full learning-svc suite, eslint (no flat config for this service).

### Claude Code, 2026-12-05 05:55 UTC, PR #550 CI after CX8: brain-svc mypy (request to Codex)

- `python-validate (brain-svc) / validate` fails on the merged tree since CX8 (`492f28bc`). mypy reports three errors:
  - `src/brain_svc/routes/pacing.py:2485`: `**learner_catalogue_location(...)` (a `dict[str, str]`) is spread into `fetch_next_grade_units`, so mypy checks it against every keyword parameter, including the `float` one. Argument 1 is also typed `RowMapping | dict[str, Any]`.
  - `src/brain_svc/routes/curriculum.py:135`: argument 1 to `learner_catalogue_location` is a `RowMapping`, which is not a `Mapping[str, Any]` (its key type is wider).
- Codex: please fix in your branch. One way that keeps the behaviour:
  - type the parameter `learner: Mapping[Any, Any]` in `services/brain-svc/src/brain_svc/services/next_grade.py:351`;
  - at both call sites, bind the result and pass `country=`, `region=` and `language=` explicitly instead of `**`.
  - CI runs `( cd services/brain-svc && python -m mypy )` with mypy 2.3.0.
- The ai-svc `LESSON_SHELL_PINS` request from the earlier CI entry is also still open.
- Other failures on `2d14f516` and `b32056f4` (`verify`, `verify-test`, `verify-build`, `security-gate`, `db-certification*`, `billing-integration`, the mobile e2e jobs) are aggregate jobs whose sub-jobs were cancelled when a newer head was pushed. `seed-preflight` and `mobile-e2e-verdict` also fail on `main` with the same `lesson_generation_unavailable` error. The lead now holds pushes so one full run can finish.

### Devin, 2026-12-05, DV11 implementation

- Service commits:
  - `54ba71ccb` — learning-svc class-objective status producer.
  - `0e2d4d4fc` — family-svc curriculum-source fallback sweep.
  - `9600aefcb` — recommendation-svc informational cards and rules.
- Learning-svc exports `produceClassObjectiveStatusSignals(db, { classroomId, weekOf, subject? })`. It builds the DV10 cells only for the class's weekly-plan or syllabus-unit objectives, skips `not_started`, strips classmate names, codes, filenames and sensitive IEP/diagnostic text, and sends type/learner/subject/objective/week-scoped idempotent signals. **Lead wiring request:** register a weekly job for each classroom/week and an objective-change trigger, both calling this exact function with `db` and `{ classroomId, weekOf, subject? }`; learning-svc `src/index.ts` was not changed.
- Family-svc derives fallback signals from the hub's `deriveState` and resolver context: `LABEL_ONLY` → `label_only`, `STANDARDS_STAND_IN` → `stand_in`, explicit `FALLBACK`/`NO_MATCH` evidence → `grade_level_fallback`, and unconfirmed teacher-plan mappings → `unmapped_objectives` with a count. `ALIGNMENT_UNVERIFIED` and absent honesty produce no signal. `schoolEnrolled` uses the shared DV3 enrollment check, including active classroom enrollment and accepted teacher links from both tables. The weekly sweep is jittered and unref'd; no publish/mapping-confirmation trigger was added.
- **DV11 → AG8:** the recommendation types are `class_objective_update` and `curriculum_setup_needed`. Parent cards render title and `parentSummary` (plus a scalar proposed-change row when present); teacher cards render title and `teacherSummary` with parent-summary fallback, plus worded confidence. Class-objective cards target parents and teachers. Curriculum cards target parents and add teachers only when `schoolEnrolled`; no learner audience or learner summary is generated. Curriculum copy asks the teacher to map objectives for school-enrolled learners and to set up a home curriculum otherwise. Both types are informational only: accept/amend return 409 and apply handlers fail closed.
- Verification:
  - Learning objective-coverage tests: **9 passed, 0 failed**; learning-svc typecheck passed.
  - Family targeted Postgres test: **1 passed**. Final full family-svc suite: **1,194 tests; 1,188 passed, 6 skipped, 0 failed**. Three OCR tests skipped because host `tesseract`/`pdftoppm` are unavailable; three live-ClamAV tests are intentionally skipped. The fixed B16 learner and parent-link rows were cleaned before the final run and again afterward; `lj_devin` remains running.
  - Recommendation-svc suite: **221 passed, 103 skipped, 0 failed**. Family-svc and recommendation-svc builds passed.
  - `pnpm --filter @aivo/api-client run api:check`: passed; generated outputs matched. Generation logged local missing-service-config warnings and skipped dev pack-store seeding.

### Claude Code, 2026-12-05 04:55 UTC, Devin DV11 merge and DV11 wiring

- Merged `origin/fix/lesson-journey-e2e-devin` at `867313e9` (`12806c75`). Conflicts were in this file only: took Devin's DV11 board row and kept both handoff entries. Devin's learning-svc edits are in the two files Devin owns plus their `ix03-objective-coverage` test.
- Registered family-svc `test/curriculum-source-fallback-signals.test.ts` in the DB certification manifest (minCases 1); `check-manifest` had failed on it.
- `6ce47a65`, DV11 wiring (Devin's request): `services/learning-svc/src/services/class-objective-signal-sweep.ts` runs `produceClassObjectiveStatusSignals` for every class with a READY weekly plan or an active class assignment today, as the daily fleet-safe cron `class-objective-signal-sweep`.
  - Daily, not weekly: a teacher's changed objectives reach the next day's run without a cross-service trigger. A repeat run in the same week sends nothing new, because the idempotency key is learner, subject, objective and week, and recommendation-svc drops a candidate while a matching card is open.
  - Off unless `LEARNING_CLASS_OBJECTIVE_SIGNALS=on`. Listed in the scheduling registry test's `EXEMPT` set with that reason, like the other flag-gated jobs. The owner turns it on after AG8.
- Commands on the merged tree, local Postgres 16:
  - `tsc --noEmit`: learning-svc, family-svc and recommendation-svc pass.
  - learning-svc `ix03-objective-coverage` 9/9; `dv11-class-objective-signal-sweep` 4/4 (flag, class selection, failure isolation, and one end-to-end pass through the real producer with recommendation-svc stubbed).
  - family-svc `curriculum-source-fallback-signals`, `curriculum-hub-states`, `parent-curriculum-workspace`: 29/29.
  - recommendation-svc `vitest run` with `DATABASE_URL` set: 324/324.
  - `@aivo/scheduling` tests 33/33; `check-manifest` and its tests (103/103); both no-bypass gates; `api:check` after rebuilding the three services.
- **Request to Devin (family-svc fallback sweep, `0e2d4d4f`):**
  - The sweep starts without a flag. Before AG8, the parent web card renders an unknown type with its title, summary and the Approve, Amend and Decline buttons (`apps/web/src/components/parent/RecommendationApprovalsCard.tsx`, `TYPE_KEY` has no entry). For `curriculum_setup_needed`, Approve and Amend get 409 from recommendation-svc. Please put the sweep behind a default-off flag until AG8 lands, as learning-svc does.
  - The timer is a 7-day `setTimeout` that restarts on every boot, so a service deployed more often than weekly never runs it. Each replica also runs its own copy. `startSafeCron` with the advisory lock and ledger (as in learning-svc `src/index.ts`) keeps the last run across restarts and runs it on one replica.
- **For Antigravity:** AG8 can start. DV11's handoff entry above gives the card fields per audience. Both types are informational: show no Approve or Amend buttons for them.

### Claude Code, 2026-12-05 05:15 UTC, CC9 part two: next-unit fill

- Hourly check: no new commits on the Codex, Devin or Antigravity branches.
- `c5a209da`: when the class unit today's lessons were planned for ends within the learner's next three school days, the reserve filler also prepares the next unit's first objective.
  - Prepare accepts `reserveOn` from the reserve filler identity only: a date after today and at most 45 days ahead. It resolves the target as it stands that day (`on` to brain-svc) and records the day as `effectiveOn` in the row's curriculum pin. The rows are planned from that day, so they expire counting from then.
  - Until its day, a row filled ahead is not claimed (its grounding key names the next unit), is not withdrawn as off-plan, and is not judged by today's same-objective rule, because the next unit's first objective can share today's skill code. The offline envelope route withholds it without invalidating it. From its day it is an ordinary row.
  - The lookahead reads the pinned version's units from `curriculum_version_units` (term, then order) and the learner's school days from `upcomingSchoolDays` (family rest and offline days, school breaks and terms).
  - "Today" for the due check is the UTC date, so in a timezone far from UTC a row filled ahead becomes due up to a day early or late.
- Commands (local Postgres 16): learning-svc `tsc --noEmit`; `cc9-reserve-curriculum-check` 10/10, whose fill-ahead case fails with the due-day rules removed; `lesson-reserve.integration` 25/25; `ws6-reserve-rls-offline` 11/11; `ws6-reserve-envelopes-sync` 3/3; `lesson-reserve-deadline` 1/1; `lesson-reserve-generate` 2/2; `lesson-shell-curriculum` 6/6; `cc11-taught-curriculum-pins` 4/4; `check-manifest` (cc9 minCases raised to 10) and both no-bypass gates.
- CC9 now waits only on event-driven invalidation, which needs Devin's `learning-svc` audience in the family and identity outbox drains (request in the CC9 part one entry).

### Claude Code, 2026-12-05 05:20 UTC, CC6 part one: teacher material in Lesson Shell generation

- Hourly check: no new commits on the Codex, Devin or Antigravity branches.
- `102f3e5a`: Lesson Shell generation fetches the teacher's material for the unit and objective the lesson teaches from Devin's DV1 route (`GET /api/family/internal/curriculum/units/:unitId/material`, header `x-internal-key`) and sends it to ai-svc as `curriculum_context.teacher_material` in Codex's wire shape (`teacherMaterialWire`, quoted as inert data by CX3). The excerpts pass through `capTeacherMaterial`. Each excerpt's kind and content hash join the script grounding key, so a lesson written from one version of the material is not served for another.
  - Only a lesson that teaches the unit objective gets material: no class-objective binding, or a `bound` one. Bridge and unbound practice lessons get none, so the material cannot make a lesson look like a class objective it does not teach. That case stays with CC7 and D1.
  - Off unless `LEARNING_TEACHER_MATERIAL=on`. learning-svc also needs `FAMILY_SVC_URL` and `INTERNAL_SERVICE_KEY` (or `INTERNAL_SERVICE_TOKEN`), which the helm values do not set for learning-svc yet. A missing setting, a refusal, a timeout (1.5 s) or a body that does not parse gives no material, and the lesson is generated as before.
- Commands (local Postgres 16): learning-svc `tsc --noEmit`; `cc6-teacher-material` 6/6, whose end-to-end case (reserve fill through the prepare route to the ai-svc request) fails with the cell wiring removed; `lesson-script-generator` 22/22; `lesson-script-generator-grounding` 10/10; `r04-cache-identity` 4/4; `bx06-objective-binding` 15/15; `sg08-teacher-constraints-generation` 6/6; `cre-generated-only-readiness` 7/7; `c9-generated-activity` 16/16; `c9-generated-activity-prompt-examples` 46/46; `cre-iep-goal-summary` 20/20; `c9-studio-task` 7/7; `lesson-metrics` 4/4; `cc9-reserve-curriculum-check` 10/10; `check-manifest` (`cc6-teacher-material` registered, shard 3, minCases 6) and both no-bypass gates.
- CC6 part two (Studio sends the same grounding block: unit, teacher constraints, lesson role, source anchor and material) is next.

### Claude Code, 2026-12-05 05:40 UTC, CC6 part two, and the release-gate findings

- Studio generation now carries the same class grounding as a Lesson Shell lesson (`services/learning-svc/src/services/studio-class-grounding.ts`). It is off unless `LEARNING_STUDIO_CLASS_GROUNDING=on`.
  - `curriculum_context` gets the Shell's blocks from the shared helpers (`classObjectiveBlockFor`, `classSourceBlockFor`): the active unit, the class-objective block (binding and the lesson's role), and for a bound objective its teacher constraints, source anchor and `teacher_material`.
  - The Studio model reads only the kit's request context, and ai-svc refuses any other field there (`not_part_of_studio_request`). Its one channel for teacher text is `sourceMaterials`, which the kit's system prompt treats as quoted source with no authority over tools, policy, scoring or output. The teacher's required methods (one passage, labelled with the source anchor) and each material excerpt go there, after the passages the assignment brought itself, within the kit's limits (8 passages, 12000 characters). A passage the kit would refuse (an email address, a URL, an id) is dropped, because the kit refuses the whole request otherwise.
  - Only a bound objective gets the constraints, anchor and material, as in the Shell. An unbound Studio lesson gets the unit and the practice-only role.
  - The material needs `LEARNING_TEACHER_MATERIAL=on`, `FAMILY_SVC_URL` and `INTERNAL_SERVICE_KEY` as in part one. A reopen of an occurrence that already has a generation fetches nothing.
  - The review's source-fidelity check counts the numbers in the class-source passages, but those passages never start the check: a lesson whose assignment brought no passages is reviewed as before. Without this, a teacher's method line would switch the check on and reject good lessons (the end-to-end case fails when the exemption is removed).
  - The generation's provenance records `classGrounding` with no teacher text: digests, unit, objective, binding, constraint count, whether anchored, and the material's kinds and hashes.
  - A Studio reserve lesson is served only under the grounding it was made with. A changed unit, binding, constraint, anchor or material withdraws it as `curriculum_changed`. When family-svc does not answer at serve time, the lesson is compared without the material, so an outage does not withdraw the lessons that stand in for a failed generation. `claimReserveItem`'s `accept` may now return a reason; `false` still means `rubric_changed`.
- `fetchTeacherMaterialOutcome` reports whether family-svc answered (a timeout, 5xx, 408, 429 or a body without `excerpts` is incomplete; off, unconfigured or another 4xx is a complete answer with no material).
- The Lesson Shell grounding key now uses the contract's `teacherMaterialKeyPart` for the material instead of its own `kind:hash` list.
- Known limit of part one, with `LEARNING_TEACHER_MATERIAL=on`: a Lesson Shell prepare or fill during a family-svc outage reads as no material. The lesson is generated without it. Reserve rows made with material no longer match the grounding key, so they cannot stand in during the outage and are withdrawn (at claim and at fill) until the next fill writes them again. No lesson is served with the wrong material. Studio does not have this limit, because its reserve check can tell an outage apart.
- Commands (local Postgres 16): learning-svc `tsc --noEmit`; `cc6-studio-class-grounding` 10/10, where removing the serve-time check, the context grounding or the fidelity exemption each fails a case; the regression set on the same tree: Studio `ls3-studio-generation` 13/13, `lesson-reserve-studio` 3/3, `s8-studio-reserve-verified` 8/8, `cc4-studio-completion-effects` 7/7, `generated-studio-v1-runtime` 12/12, `d07-d08-studio-prepare-gates` 2/2, `d07-d18-studio-gates-unit` 6/6, `b18-studio-model-constraints` 3/3, `ls3-studio-journey` 5/5, `ls3-studio-today-source` 3/3, `ls3-studio-discovery-release` 3/3, `studio-authored-only-prepare` 7/7, `stu04-studio-envelope-gate-measure` 1/1; reserve `lesson-reserve.integration` 25/25, `lesson-reserve-deadline` 1/1, `lesson-reserve-generate` 2/2, `ws6-reserve-rls-offline` 11/11, `ws6-reserve-envelopes-sync` 3/3, `cc9-reserve-curriculum-check` 10/10; Shell `cc6-teacher-material` 6/6, `lesson-script-generator` 22/22, `lesson-script-generator-grounding` 10/10, `r04-cache-identity` 4/4, `sg08-teacher-constraints-generation` 6/6, `bx06-objective-binding` 15/15; gates `served-lesson-gate` 18/18, `gate-fallback-to-authored` 7/7, `redteam-verdict-cache` 1/1, `lesson-journey-gate` 14/14 (after the fix below); `check-manifest` (`cc6-studio-class-grounding` registered, shard 3, minCases 10) and both no-bypass gates.
- **For the owner:** CC6 adds two default-off flags on learning-svc: `LEARNING_TEACHER_MATERIAL` (Shell and Studio material) and `LEARNING_STUDIO_CLASS_GROUNDING` (Studio grounding). Material also needs `FAMILY_SVC_URL` and `INTERNAL_SERVICE_KEY` on learning-svc, which the helm values do not set yet (CC12 territory, so not applied).
- `lesson-journey-gate` (CC1) failed one case on the branch before this change: it used "Explain the main idea of a passage" as an objective the gate cannot read. Codex's CX9 added ELA concept families, so the gate now reads it, and a fractions lesson served for it is drift. The drift rule is unchanged. The case now uses an objective the gate still cannot read, and asserts the ELA case as drift.
- **`release-gate` (CI) fails on this branch and passes on main.** No earlier run here had reached it, because each push cancelled the run before. Local `pnpm release:gate` reproduces it. Two parts are mine and are fixed here; three are Devin's.
  - Mine: `journeys:inventory` was stale for Antigravity's `/teacher/objective-coverage` page; regenerated with `pnpm journeys:inventory:write`.
  - **Request to Devin (family-svc, DV3 parent homeschool routes in `services/family-svc/src/routes/curriculum-workspace.ts`):**
    - `rbac:audit`, 8 P0 findings (`missing_auth` and `idor_risk`) on `POST /documents`, `POST /documents/:documentId/parse`, `PUT /versions/:versionId/units`, `POST /versions/:versionId/publish` and `POST /versions/:versionId/archive` under `/api/parent/curriculum/learners/:learnerId`. The routes are guarded: `authorizeParentCurriculumLearner` runs `authenticateRequest`, requires PARENT and resolves the learner in `claims.tenantId`. The auditor only sees a guard in the route options or the handler body, and the helper takes `db` first. Either call `authenticateRequest(request, reply)` (or a preHandler) in each handler and check the learner's tenant there, or add the helper to the auditor's recognized guards with a comment saying what it checks, as `scopeLearner` and `authorizeLearnerAccess` are. Changing the auditor is a gate change, so say which you chose in the handoff log.
    - `audit-trail:audit`, 1 P0 finding: the parent `POST /versions/:versionId/publish` is reported as having no audit event. It does pass `auditEventType: "PARENT_HOMESCHOOL_CURRICULUM_PUBLISHED"` to `publishCurriculumVersion`, which writes the audit chain in its transaction. The auditor follows only helpers in the same file or calls that take `request` first. The same two options apply.
    - `feature-flag:audit`, one P1 and one P2: `AIVO_KILL_CURRICULUM_PARENT_HOMESCHOOL` (`services/family-svc/src/lib/tenant-flags.ts:208`) is not in a flag manifest (`packages/feature-flags` `ENTERPRISE_FLAG_ENV_VARS`, `ROLE_ROLLOUT_ENV_VARS` or `SPRINT_PIPELINE_FLAGS`), `.env.example` or the family-svc configmap.
- **`verify-static` (CI)** also fails on this branch. I ran its remaining steps locally (all but actionlint, gitleaks and the E2E helper tests, which need downloads):
  - Storage-fallback gate: its test pinned `services/family-svc/src/lib/syllabus-storage.ts`, which Devin's `bb83228d` removed with the deprecated teacher syllabus upload. `8c4c9046` updates the pinned list (3 helpers, 6 findings for the stripped values). The gate still requires durable storage for every remaining helper.
  - P01 candidate-evidence verifier: every learning-svc DB suite in the manifest must be pinned in `scripts/ci/candidate-evidence-policy.json`. `8b2f546b` pins the six this branch added at their manifest counts: cc4, cc5, both cc6 suites, cc9 and the dv11 sweep.
  - **Request to Devin, log hygiene (`node scripts/ci/check-log-pii.mjs`):** two dead Fastify logger calls, `request.log.error` at `services/family-svc/src/routes/curriculum-hub.ts:301` and `services/family-svc/src/routes/internal-curriculum-material.ts:274`. family-svc's own logger is the one that writes; use it as the other family-svc routes do.
- `billing-integration-suites (learning)` failed only on the `lesson-journey-gate` drift case fixed above (`cced6a15`).
- **Request to Devin, `db-certification-family` (CI):** `test/teacher-syllabus.test.ts` now runs 2 cases. Its manifest floor is 5 (`scripts/ci/db-certification-manifest.json`), and `scripts/ci/candidate-evidence-policy.json` pins it at 5, so acceptance group `lms-optional-syllabus-and-weekly-plans` is not certified. The drop follows `bb83228d`, which removed the deprecated teacher syllabus upload. Either restore coverage for what the group still certifies, or lower the floor and the pin together, with the reason, as a change the owner reviews. I have not changed either number, because a lower floor loosens the gate.
- **Request to Devin, `verify-build-target (packages)` (CI):** family-svc's `check:openapi-coverage` reports 67 routes without a response schema against a baseline of 61. The six new ones are the DV3 parent routes under `/api/parent/curriculum/learners/{learnerId}`: `GET /versions/{versionId}`, `POST /documents`, `POST /documents/{documentId}/parse`, `PUT /versions/{versionId}/units`, `POST /versions/{versionId}/publish` and `POST /versions/{versionId}/archive`. Attach params and response schemas as in `services/family-svc/src/routes/schemas.ts`. Raising `BASELINE` would loosen the gate. `verify-build` is the aggregate of this job.

### Claude Code, 2026-12-05 06:15 UTC, CC9 part three: the curriculum event route

- `f2e332e0` adds `POST /api/learning/internal/curriculum-event` (`services/learning-svc/src/routes/curriculum-event-internal.ts`, rules in `services/reserve-curriculum-events.ts`). It withdraws ready lesson-shell reserve rows as `curriculum_changed`:
  - `curriculum.assignment.ended`: every row written for the ended version;
  - `curriculum.assignment.superseded`: rows written for the old version and planned after its `effectiveTo` (the old assignment still holds through that day);
  - `curriculum.assignment.published` and `.scheduled`: rows of the subject's tutor written for another version, or for no class version, and planned on or after `effectiveFrom`;
  - `pacing.plan.rebased`: each learner's rows compared with the live unit, as the offline route does. A row filled ahead for a later day is not judged. If the live curriculum cannot be read for a learner, the route answers 503 so the caller retries.
- Who an assignment covers mirrors brain-svc's `resolve_affected_learner_ids`: LEARNER, CLASSROOM (active enrollments), SCHOOL and DISTRICT, inside the event's tenant. Only rows that recorded a pin are judged; rows filled before CC9 keep the serve-time rules.
- Conservative: a learner covered by another live assignment of the same version, or a new assignment that a higher-precedence one outranks, can lose rows that were still right, and the filler writes them again. An event with no tenant (platform scope) is acknowledged and moves nothing, because the reserve is read under one tenant's row-level security; the serve-time checks stay the guard there.
- Contract, in the outbox terms brain-svc's consumer uses: `x-service-token` and `x-internal-service` of `family-svc`, `identity-svc` or `brain-svc`; body `{eventType, payload}`; 200 applied or skipped (a replay moves nothing, because only ready rows move); 400 `invalid_event` with `problems` (dead-letter); 403 for an unlisted caller; 503 retryable.
- Nothing calls the route yet. Requests, updated:
  - **Devin:** the earlier request stands. Add a `learning-svc` audience to family-svc's drain (`deliverFamilyOutboxRowInner` in `services/family-svc/src/lib/relationship-outbox.ts`) through `deliverToService` with `LEARNING_SVC_URL`, as `brain-svc` is routed. Once it lands, the lead adds the second enqueue (audience `learning-svc`, target `/api/learning/internal/curriculum-event`) beside each `brain-svc` enqueue in `packages/db/src/curriculum-publication.ts`. I found no identity-svc drain that delivers these events, so the earlier mention of identity-svc can be ignored unless you know of one.
  - **Devin (done):** family-svc now routes `learning-svc` rows through `deliverToService` to `{LEARNING_SVC_URL}{row.targetPath}` with service auth and retry/dead-letter handling. `LEARNING_SVC_URL` is available from `aivo-svc-urls`, which staging and production family-svc Helm values mount. A targeted grep found no identity-svc drain for curriculum events (its invite-email outbox is unrelated). The lead can add the second enqueue beside the `brain-svc` enqueue now.
    - Verification: outbox tests 13/13; certification manifest tests 103/103 and `check-manifest` pass; `api:check` passes after rebuilding family-svc. The full family-svc suite ran 1,200 tests (1,193 passed, 6 skipped, 1 failed) in the unchanged BX06 term-parser case; its file passed 17/17 in isolation against the same database and environment. The suite-only failure did not reproduce in isolation; its cause is unconfirmed.
  - **Codex:** after `_advance_pacing_receipt` changes a learner's plan, `POST {LEARNING_SVC_URL}/api/learning/internal/curriculum-event` with `x-internal-service: brain-svc`, the service token, and `{"eventType": "pacing.plan.rebased", "payload": {"tenantId": "<uuid>", "learnerIds": ["<uuid>", ...], "subject": "math"}}`, at most 500 learner ids per call. Retry on 503.
- Commands (local Postgres 16, `LESSON_CHOICE_SHUFFLE=off`): learning-svc `tsc --noEmit`; `tests/cc9-reserve-curriculum-events.test.ts` (new, 10 cases: parser, caller and token checks, ended with replay and another version, superseded day rule, published including another subject, scheduled day rule, CLASSROOM scope with a same-tenant learner outside the class and another tenant, platform event and an unpinned row, rebased with a row filled ahead, rebased with the resolver down) 10/10. Removing the scope filter, the superseded day rule or the filled-ahead rule each fails its case. Regression: `cc9-reserve-curriculum-check` 10/10, `lesson-reserve.integration` 25/25, `ws6-reserve-rls-offline` 11/11, `ws6-reserve-envelopes-sync` 3/3, `lesson-reserve-deadline` 1/1, `lesson-reserve-generate` 2/2, `cc5-instructional-target` 7/7; `check-manifest` (registered, shard 3, minCases 10) and its P01 pin; both no-bypass gates; `pnpm release:gate` shows only the three family-svc findings already requested of Devin, and `journeys:inventory` passes.

### Claude Code, 2026-12-05 12:45 UTC, CI failures fixed by the lead at the owner's request

The owner asked the lead to fix the remaining CI failures instead of waiting for each owner. These close the requests to Devin above on log hygiene, the release gate, OpenAPI coverage and the syllabus floor, and the ai-svc and brain-svc `python-validate` items asked of Codex. **Devin and Codex: please do not redo them; pull `ccr-586d77dd-r9ib4p` before touching these files.** No gate, threshold, floor, pin count or baseline was lowered.

- `aaf93f66` (verify-static): the two `request.log.error` calls in `curriculum-hub.ts` and `internal-curriculum-material.ts` log through `familyRouteLog`.
- `fd4ddfef` (release-gate, feature-flag audit): `parentHomeschoolCurriculum` is a manifest flag, `AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL`, default off, with metadata and a configmap entry. The kill switch name derives from it. family-svc's process default now reads the manifest variable instead of `CURRICULUM_PARENT_HOMESCHOOL_ENABLED`, which only the tests set. The per-tenant override key is unchanged.
- `21c6f72e` (release-gate RBAC and audit trail, verify-build OpenAPI coverage): `authorizeParentCurriculumLearner` now takes `(request, reply, db, learnerId)`, the delegation shape the auditors document. The auditors are unchanged, and the routes' behaviour is unchanged. Before the change I checked that `loadOwnVersion` and `loadOwnDocument` refuse a version or document the parent did not author, so the IDOR findings were false. The six parent routes have params and response schemas, with every status passed through, since the gate's 404 body is `{ error: { code } }`. Coverage is back at the baseline of 61; the API client contract is regenerated.
- `db12e160` (db-certification-family): `teacher-syllabus` has 5 cases again, three new ones on the list route that survives `bb83228d`: an unaligned upload is listed as stored, subjects are de-duplicated in recency order, and the storage key is never returned. The floor and pin stay at 5. The manifest still lists `tesseract` and `pdftoppm` for this suite, which only the removed upload cases used; I left that for Devin to clean up.
- `7d831b68` (python-validate ai-svc): `aed8a6b8` added three LESSON_SHELL contract rules on purpose but did not update `LESSON_SHELL_PINS`. The user-prompt pins are re-recorded from the test's output; system-prompt pins are unchanged. `content_generation` moves to `content-generation/2026-12-05.1`, because `versions.py` asks for a bump whenever a family's instructions change. **Codex:** check you agree with the version bump.
- `88bc5895` (python-validate brain-svc): `learner_catalogue_location` returns a `CatalogueLocation` TypedDict and accepts `Mapping[Any, Any]`, which clears CX8's three mypy errors. No runtime change.
- `fd8d7c22` (staging seed preflight): on `dfd2c472` the preflight got past the earlier 503. Prepare answered 202, the probe read the session through the status GET, and that replay carried no `contentSource`, so the probe failed a served lesson as "not generated". The POST replay had the same gap, so a client that reconciled lost the source label too. Both replays now answer with the stored session's `contentSource`, `generationMode` and `serveState`. The probe also reported "probe session NOT abandoned"; I have not looked into that yet.
- Commands: `node scripts/ci/check-log-pii.mjs` PASS; `check-rbac-audit`, `check-audit-trail`, `check-feature-flag-audit` all 0 findings; `pnpm release:gate` 66/66; family-svc `check:openapi-coverage` 61 uncovered against a baseline of 61; `api:generate` then `check-generated` in sync; `@aivo/feature-flags` vitest 143/143 and `tsc`; family-svc `tsc`, `parent-curriculum-workspace` 8/8, `teacher-syllabus` 5/5; ai-svc full pytest 3675 passed, 24 skipped; brain-svc `mypy` (CI's 2.3.0 with the service's requirements, which reproduced CI's three errors before the change) clean, full pytest 993 passed; learning-svc `tsc`, `lesson-shell-prepare-recovery` 6/6 (both reconcile cases fail with the replay change removed), `lesson-reserve.integration` 25/25, `gate-fallback-to-authored` 7/7.
- Codex's `5c8023dd` (CX8 handoff) was already merged; nothing new on any teammate branch at 12:40 UTC.

### Claude Code, 2026-12-05 14:20 UTC, PR #550 merged; mobile welcome wait

- The owner approved PR #550 and asked the lead to merge it when CI finished. It merged into `main` as `fbbe8401` (a merge commit, so the hashes this log cites stay reachable from `main`), at head `d63b4b69` with all ten required checks green. The open items listed in the PR moved to follow-up work. Later teammate work goes to a new PR from this branch, now restarted from `main`.
- Mobile E2E on `d63b4b69` was the first run of this workflow since 29 November to get past the seed preflight, which passed with a generated lesson. Every device flow passed except `learner-lesson-complete` on Android and iOS: after Start the flow waited 30 s for `lesson-root-welcome`, and the lesson came 30.2 s after the tap on iOS (POST answered 202 after 25.3 s, two polls answered 202, the third 200). learning-svc holds a prepare for up to 25 s (`AIVO_PREPARE_INTERACTIVE_BUDGET_MS`) and the app polls for up to 120 s (`PREPARE_RECONCILE_BUDGET_MS`), so the 30 s wait failed a served lesson. This branch raises that wait to 120 s in `learner-lesson-complete.yaml` and `learner-lesson-complete-recovery.yaml`; every assertion stays. These are Antigravity's files; the owner asked the lead to fix CI failures directly. The per-flow caps already cover the extra 90 s: the lesson flow's worst observed run is 789 s on Android and 1155 s on iOS (`e2e-timing-baseline.json`), against a 1200 s floor and 1.25 times the 1275 s iOS plan.
- New decision D11: the probe abandon call above. The preflight prints "probe session NOT abandoned" on every run for this reason.
- Commands: `apps/mobile` `node scripts/audit-maestro-flows.mjs` and `lint-maestro-tags.mjs` pass; `node --experimental-strip-types --test` on `e2e-flow-contracts`, `e2e-plan`, `e2e-timing-baseline` and `e2e-journey-coverage`: 104/104.
- No new commits on the Codex, Devin or Antigravity branches at 14:03 UTC.

### Claude Code, 2026-12-05 17:55 UTC, CC9 publication enqueue; Devin merged

- Merged Devin's `fix/lesson-journey-e2e-devin` at `1f923dd3` (a fast-forward): `05cef8fd` routes `learning-svc` outbox rows in family-svc's drain, `66620741` removes the teacher-syllabus `tools` entry from the certification manifest, `1f923dd3` is his board note. All three stay in his paths.
- `24228251` (CC9, last lead step): each curriculum assignment event `packages/db/src/curriculum-publication.ts` enqueues for brain-svc (published, scheduled, superseded, ended) now gets a `learning-svc` twin in the same transaction, targeting `/api/learning/internal/curriculum-event`. The twin's idempotency key is the brain key with a `learning|` prefix. The brain row keeps its key, because family-svc's `curriculum-application-status.ts` reads `curriculum-assignment-live|<id>`.
- `80faa328`: my CC9 entry above said no identity-svc drain delivers these events, and Devin's note repeated it. That was wrong. A district publish runs the same publication code inside identity-svc, and identity-svc's own drain (`createIdentityOutboxDeliver` in `services/identity-svc/src/lib/staff-invite-operations.ts`) routed only `brain-svc` and `billing-svc`. A `learning-svc` row would have fallen through to the comms handlers and dead-lettered as "no handler". It now goes to `LEARNING_SVC_URL` plus the row's target path with `x-internal-service: identity-svc`, which learning-svc's route already accepts. identity-svc mounts `aivo-svc-urls`, which defines `LEARNING_SVC_URL`, in staging and production. This is Devin's file; the owner asked the lead to fix such gaps directly.
- `8e7bfd28` (Devin's suite-only bx06 failure): the DB-backed parse-mode case in `bx06-objective-mapping.test.ts`, and `curriculum-alignment-lifecycle.test.ts` and `weekly-plan-recovery.test.ts`, drove the parse worker with an unscoped `runOneParseJob(db)`. With files running in parallel on one database, any of them can claim another file's queued job and parse it against the wrong stub. `weekly-plan-recovery` claims up to 12 hours ahead with an unreachable term parser, so it exhausts whatever it takes. All three now pass `tenantIds`, as `sca-ingestion-parse-jobs` and `parent-curriculum-workspace` already did. My full run did not reproduce the failure (the race depends on timing), so the fix rests on the code path, not on a reproduction. Devin's files, fixed by the lead under the same instruction.
- Codex still owes the `pacing.plan.rebased` call above; nothing else in CC9 is open.
- Commands (local Postgres 16): `tsc --noEmit` for `@aivo/db`, identity-svc, family-svc and learning-svc; identity-svc `cc9-curriculum-event-delivery` (new, 4 cases) 4/4 and the related staff-invite outbox tests 11/11; family-svc `curriculum-publication-atomic` and `syllabus-link` 40/40; learning-svc `cc9-reserve-curriculum-events` 10/10. Removing the identity-svc route or the twin enqueue fails its tests. `bx06-objective-mapping`, `curriculum-alignment-lifecycle` and `weekly-plan-recovery` run together: 36/36. `db-certification.mjs check-manifest` passes; `pnpm release:gate` 66/66. In the full family-svc run, `care-support-evidence` and `role-task-http` fail only because this container had no `app_runtime` login (CI provisions one); with one provisioned by `db-certification.mjs provision-runtime-role`, `care-support-evidence` passes 11/11 and `role-task-http` 1/1. A second full run with that login: 1,193 passed, 6 skipped (3 need a live clamd, 3 need `tesseract`/`pdftoppm`), and one failure, `B16-1`: it seeds a learner with a fixed id and never deletes it, so a second run on one database hits a duplicate key (CI's fresh database hides this). `2e7d4f24` keeps the id's `00000420` prefix, which its capacity-leak check needs, and randomizes the rest; the file passes 8/8 twice in a row, and the unfixed file fails `B16-1` on the same database. Devin's file, same instruction.

### Claude Code, 2026-12-05 19:30 UTC, mobile lesson flows: Studio hint crash

- Mobile E2E on `dd678924` (run 47551349475, staging serving `02923b55`) was the first run in which the lesson flows got past the welcome: with the 120 s wait from `998f6532`, the welcome came after 25 s in `learner-lesson-complete-recovery` (Android) and in `learner-lesson-complete` (iOS). In both, the app then showed the screen error boundary ("Something went wrong") right after Start.
- Cause, from the Android logcat: `Text strings must be rendered within a <Text> component.` in `StudioEditorNative` > `ScanTarget` > `View`. The Studio hint control rendered its "Get a hint" label as a bare string inside `ScanTarget`'s `View`, so any scored Studio step with a hint crashed on a device. The Jest renderer accepts bare strings, which is why the existing hint test passed.
- `5f744a0e` wraps the label in `Text`. The hint test now walks the rendered tree and fails on any string outside a host `Text`; it fails on `View: Get a hint` without the fix. This is Antigravity's file; the owner asked the lead to fix CI failures directly.
- Not fixed here: in the same run, Android `learner-lesson-complete` waited the full 120 s and ended on staging's `lesson_generation_unavailable` refusal for Nova. That is a server answer from `02923b55`, so the deploy of `fbbe8401` comes before judging it.
- Commands: `apps/mobile` `npm ci`; `jest` `lessonShellGeneratedWorkspace` 34/34 (33/34 with the fix reverted), all `src/__tests__/components/lesson*` 252/252; `tsc --noEmit` clean; `eslint` on both files: no errors (one existing hooks warning at line 406).

### Claude Code, 2026-12-05 21:10 UTC, mobile lesson flows: generated Studio steps could not be tapped

- Android shard 1 on `ea67918b` (run 47560151551) got both lesson flows past the welcome and the hint, then stalled them for all 40 iterations on a generated "mark" step: a prompt about the corner of a sheet of paper, three options and Send.
- Cause 1: every control in the generated workspaces (Studio Send, hint, exit, conflict choices, revise, start fresh, and all generated-activity controls) was a `ScanTarget` around `Text`. Without `asChild`, `ScanTarget` renders a `View` with accessibility handlers only, so switch scanning and screen readers could use the controls but a finger press did nothing. A Jest probe confirmed `fireEvent.press` on Send never called `onAnswer`.
- Cause 2: the options and Send had no contract ids, so a walk had nothing positional to tap.
- `57ae33c2`:
  - These controls are now studio `Action`s (Pressables) registered with scanning through `StudioActionScanContext`, with ids `studio-*` and `activity-*`.
  - `StudioWorkSurface` gives mark options and order tiles the positional ids `studio-option-N` and `studio-tile-N`.
  - New helper `.maestro/helpers/drive-generated-studio.yaml` picks the first option. After each "not yet" it moves the pick one option down. It taps Send only while Send is enabled, after the docked-bar settle. All three lesson walks call it after the teaching studio.
  - The id audit and `e2e-coverage` now also read `packages/studio-slices/src/native`, which the app imports.
- Owners: `apps/mobile` is Antigravity's and `packages/studio-slices` is shared. The owner asked the lead to fix E2E failures directly.
- Not driven yet: compose, sketch, board and observe Studio tasks have no positional ids, and multi-pick mark tasks are not handled.
- Commands:
  - `jest` `lessonShellGeneratedWorkspace`: 37/37. The three new finger-press cases fail without the change.
  - `jest` on all of `src/__tests__/components`: 2868/2868.
  - `npm test` (node): 1562/1562. The new walk-simulator case fails when the flow lacks the helper.
  - `audit-maestro-flows` and `lint-maestro-tags`: clean.
  - `tsc --noEmit`: clean.
  - `eslint`: no errors (one existing hooks warning).

### Claude Code, 2026-12-06 23:50 UTC, main merged; district journey hygiene race

- `e8d3c21d` merges `main` (#554, the manually dispatched video-worker image supply-chain workflow) into this branch. #551 was behind `main`, and branch protection would not merge it until it was updated. No files overlap.
- `api-lanes` (and the required `api-e2e` it feeds) failed on `e8d3c21d` in run 47707721337, in the district certification journey:
  - Attempt 1 ran out of its 180 s budget while the dev server compiled cold routes.
  - The retry failed the hygiene check on three 404s: district learners, settings and schools.
- Cause: the hygiene ledger pauses on drill-down subpages and re-arms back on the dashboard, but it judged each response by when it landed. The learners subpage reads those three routes, which the harness deliberately leaves unstubbed. After a client-side `goBack()` its reads can still be in flight, and `waitForLoadState("networkidle")` does not wait for a same-document navigation. On the warm retry they landed after re-arming. Passing runs (`6c5b5c60`, `main` `5d671eff`) made the same 404 requests but caught them while paused.
- `70f88992`: the ledger records each request issued while armed and judges responses and failures by that. Every request the dashboard issues still counts wherever its response lands, so the gate covers the same surface as before.
- Owner: `e2e/` is shared harness. The owner asked the lead to fix CI failures directly.
- Commands:
  - `npm run typecheck` in `e2e`: clean.
  - The journey run as CI runs it (stub on 4610, `--project=ui-chromium`, `--repeat-each=3`): 3/3 passed.

### Claude Code, 2026-12-07 00:30 UTC, mobile lesson flows: wrong answer on a generated Studio step

- First device evidence for `57ae33c2`. In iOS shard 1 of run 47707721442 (`e8d3c21d`), `learner-lesson-complete` reached a generated Studio "mark" step in Try Together, tapped `studio-option-0`, and tapped an enabled `studio-send`. The finger-press fix works on a phone.
- The answer was wrong. The shell then shows its `feedback-retry` banner over the generated step, and the walk's shell-retry block ran in the same pass. That block scrolls, without `optional`, for `lesson-choice-1|lesson-scene-attest|band-check`. A generated step has none of them, so the flow failed with "No visible element found" before `drive-generated-studio.yaml` could move the pick on the next pass.
- The walk simulator missed this because its generated step did not show `feedback-retry`. With the model corrected, the existing generated-Studio case fails with the device's exact message.
- Fix:
  - In all three walks, the shell-retry commands now run only while `generated-studio-workspace-native` is not visible.
  - The `lesson-chrome` shape test now pins that guard.
- Commands:
  - `lesson-walk-sim`: 11/11.
  - `npm test` (node): 1562/1562.
  - `audit-maestro-flows` and `lint-maestro-tags`: clean.
  - `tsc --noEmit`: clean.
  - `eslint` on the changed tests: clean.

### Claude Code, 2026-12-07 02:30 UTC, staging focus journey: print the prepare refusal reason

- Mobile E2E run 47721618920 (`666500c2`): both shard 2 lanes passed. Android and iOS shard 1 failed before any lesson step because staging answered the prepare for `learner.alpha` and `nova` with 503 `lesson_generation_unavailable`. `journey-evidence` in deploy 47718239856 failed the same way.
- learning-svc puts the refusal's reason in that body (`reason`, from `generated.reason` or `no_generated_lesson`; `routes/lesson-shell.ts` ~5280 and ~5460), but the focus journey printed only the code. Its one-line refusal and its attached diagnosis now carry `reason` as well, filtered through the same `safeCode` pattern as the other fields. `PrepareEnvelope` gains the optional field.
- No gate, timeout or assertion changed.
- Commands: `npm run typecheck` (e2e): clean. `prepare-outcome.test.ts`: 25/25.
- Still needs the owner: the learning-svc logs for correlation IDs `89c88a2e63e48758199ee364995d8d21` and `e339af1bacd3a8b1de84f04a77d05bb3` give the reason for the runs that already failed.

### Claude Code, 2026-12-07 17:15 UTC, main merged after #556; staging prepare refusal

- **Main merged.** PR #556 (the special-needs fix) merged into main as `e1e9e857`. It already held this branch up to `666500c2`, so PR #551 now adds only `fcdf477c` (the refusal reason in the staging focus journey) and this note. Main merged into the branch without conflicts.
- **Commands:**
  - `pnpm install --frozen-lockfile`: links the workspace packages main added.
  - e2e `npm run typecheck`: clean.
  - `prepare-outcome.test.ts`: 25/25.
- **Staging refusal (deploy 47718239856, main `5d671eff`).** Seed-preflight run 47734567551 got 503 `lesson_generation_unavailable` with reason `fresh_deadline_exceeded` for learner.alpha + nova (request `lsp-2fc5a9a4cf95`).
  - The hub counted one stored lesson, but the prepare could claim none.
  - Fresh generation (35 s or more on staging) cannot meet the 8 s deadline.
  - Two learning-svc paths fit this pattern; neither is confirmed on staging:
    1. The hub queues its first fill only at a count of 0, and a 503 queues no fill.
    2. A failed 1.5 s interest-theme read changes the learner-context digest, and the next claim sweep then withdraws the current objective's stored lessons.
  - Settling it needs the staging learning-svc logs (PR #551, issuecomment-7469805312). #556 changed learning-svc's support context, so check this again after staging is redeployed on main `e1e9e857` or later.

### Claude Code, 2026-12-08 03:40 UTC, staging journey evidence after the redeploy

- **Deploy 47952930020 attempt 2 (`18ae2bd8`).** Every surface served `18ae2bd8`, so staging ran one release. `journey-evidence` failed in three lanes, and the fixture lane never ran:
  - Core: the exact-SHA adult and learner sign-in checks looked for the pre-v2 fields. Account entry v2 (D1, `AIVO_AUTH_ENTRY_V2`, on since `e3547fd9`) serves `#aivo-entry-email` on `/signin` and asks "Who's learning today?" before the PIN pad on `/signin/learner`.
  - Fixture: the converge step had no `if:`, so the red core lane skipped it, and all 20 journeys (the Focus strict-lock journey among them) were reported missing. The lesson-prepare refusal for learner.alpha + nova therefore went unchecked in this run.
  - Clerk exchange and Clerk adult matrix: the journey drivers in `e2e/utils/clerk-journey.ts` start from the pre-v2 unified start screen (`#auth-start-email`, "Other ways to sign in", `/signin/email`, `/signin/password`, `#sso-email`). They fail with `clerk-start-not-rendered`. Moving them to v2's one-page step form is an auth-suite change for the owner of account entry v2, not for this board.
- **Deploy 47967084602 (main `1bb46322`).** `verify-candidate-ci` stopped on one GitHub API 502 while listing CI run 47959799539's jobs (that run had passed). The 502 outlasted the client's three tries, became a final `evidence-unobservable` HOLD, and the run was cancelled before `journey-evidence`.
- **Changes:**
  - `exact-sha-journeys.spec.ts`: the adult check accepts the v2 entry: the address field is editable, the submit is enabled (it waits for Clerk), and the learner door is linked. The learner check opens the existing-learner door when the chooser comes first, then expects the learner ID field and the pad. The legacy and unified paths are unchanged.
  - `deploy-staging.yml`: the fixture converge runs after a failed core lane (`if: ${{ !cancelled() }}`), as the contract and Clerk lanes already do. Invariant S4n in `check-certification-marker-invariants.mjs` pins it.
  - `verify-candidate-evidence.mjs`: within `--wait-pending-minutes`, a HOLD whose reasons are only pending work or the GitHub client's own 5xx/429/no-answer messages is observed again. Any other reason still ends the wait, and the deadline still ends in the same HOLD.
- **Commands:**
  - The two sign-in checks against staging (`1bb46322`): 2/2 pass. The unchanged spec fails both here, as in CI.
  - `check-certification-marker-invariants.mjs`: OK, and S4n fails without the workflow change.
  - `verify-candidate-evidence.test.mjs`: 163/163.
  - `production-mutation-graph`: 54/54. `select-superseded-mobile-e2e-runs`: 9/9. `write-kubeconfig`: 31/31.
  - `validate-workflows.sh`: 3 pass, 5 skipped (validators not installed). `check-journey-manifest`: OK.
  - e2e `tsc --noEmit`: clean.
- **Still open:** the learner.alpha + nova prepare refusal needs a deploy whose fixture lane runs.

### Claude Code, 2026-12-08 15:30 UTC, staging lesson prepare: a refusal now fills the store

- **Deploy 48066157810 (main `5a6e60bb`, after #564 and #565).** The deploy and smoke passed. In `journey-evidence`, the core lane passed 15/15 and the contract lane 5/5.
  - The fixture lane ran this time (#564), and it shows the lesson refusal is still there. learner.alpha + nova got 503 `lesson_generation_unavailable` with reason `fresh_deadline_exceeded`, both in the converge (`fxc-prep-e13420323d5c`, 10.5 s, nothing claimed) and in the Focus journey (correlation `96545cb670aa5c549121601261f9079a`, again on the retry 33 s later).
- **Cause (learning-svc, lead's path).** Nothing in the store matched the claim, and the fresh generation outran the 8 s deadline. The 503 branch in `routes/lesson-shell.ts` returned before the refill, which runs only after a lesson is served. The hub fills only a learner with no stored rows at all. So no start ever filled the store it was refused for, and every retry was refused again.
- **Change.** The 503 branch now schedules the same refill the serve path would, with trigger `refusal` and keyed exactly as the claim matches. `fillShellReserve` already allows one fill in flight per learner and tutor, withdraws mismatched rows, and stops at the objective's share. No deadline, gate or serving rule changed.
- **Commands (local Postgres 16, migrated with `db:migrate`):**
  - The new `lesson-reserve.integration` case: without the change the refusal stores 0 rows; with it, 3, and the next start is served from them with the model down.
  - `lesson-reserve.integration`: 26/26. Its cache cleanup now also clears the suite's own grade cell, because a late result for a learner with no stored rows had no grounding key to be found by.
  - `lesson-reserve-deadline` 1/1, `lesson-reserve-generate` 2/2, `lesson-reserve-studio.integration` 3/3, `cc9-reserve-curriculum-check` 10/10, `cc9-reserve-curriculum-events` 10/10, `cc6-teacher-material` 6/6.
  - learning-svc `tsc --noEmit`: clean.
- **For the owner of account entry v2 (not this board):**
  - The fixture's collaboration invite gets `register failed: HTTP 410 REGISTER_FAILED use_family_signup`.
  - `/accept-invite` no longer renders `invite-preview`, so the identity-invitation journeys fail.
  - In the Clerk matrix, J10 gets 403 `mfa_required` and J11, J19 and J20 miss their review or handoff cards.

### Claude Code, 2026-12-08 19:20 UTC, staging lesson prepare: what the filler stores can be claimed at once

- **Deploy 48121475955 (main `748307f1`, after #566, which carried #567).** The deploy and smoke passed. In `journey-evidence`, the core lane passed 15/15 and the contract lane 5/5. The fixture converge verified all 10 aliases, `session.completed_alpha` included.
  - The identity-invitation journeys now pass 5/5, and in the Clerk matrix only J10 still fails (J11, J19 and J20 pass).
  - learner.alpha + nova is still refused in `focus-browser-strict-lock`. The first start (18:47:40, correlation `0ad8fc1bd334e3e056ad996cc0b3ea27`) got 503 `lesson_generation_unavailable`, `fresh_deadline_exceeded`. The retry (18:48:15, correlation `69b010f881effdd8e14ff9788212d5d8`) got 503 `lesson_gate_failed`: the reviewer rejected the fresh lesson for `objective_teaching_quality`.
  - The converge's own prepare traces show the same pattern. Attempt 1 took 24.4 s and was rejected for `unkeyed_order_solution`. Attempt 2 took 9.5 s and hit the fresh deadline. Attempt 3 took 28.6 s and was served. Two of the three lessons the reviewer judged for this learner were rejected.
- **Cause in the filler (learning-svc, lead's path).** The Focus start came 3 s after the converge finished, and its retry 35 s later, so the fills the converge queued were still running. A fill made all its lessons inside one tenant transaction, model calls included (10-25 s each with real generation). No lesson it stored could be claimed until the last one was made, so both starts found nothing to claim.
- **Changes.**
  - `fillShellReserve` reads the store and picks the school days in one short transaction. It then makes each lesson outside any transaction and stores it in its own, re-checking the depth first, so a claim can take a lesson as soon as it is stored. The script row is written outside the store's transaction; `generated_lesson_scripts` has no row-level security, and the fresh path already writes it this way.
  - A fill asked for while another fill of the same learner and tutor runs used to answer `busy` and was never run. It is now kept, one per cell and at most 4, and run once the running fill ends, when background reserve work is on. Fills of one learner and tutor stay serialized in each process. The answer carries `queued: true`.
  - The nightly runner (`driveShellReserveFill`) used to stop before the next objective whenever the current fill answered `busy`. A queued busy answer now still plans ahead, since the running fill may be for the objective the plan has just left.
  - No deadline, gate, review or serving rule changed.
- **Not shown to have happened on staging.** I could not reproduce the dropped `busy` fill in the converge's sequence locally (serve, complete, start): the background queue ran the completion's fill after the serve's fill, not beside it. Staging runs learning-svc on several replicas, where the in-process serialization does not apply, so I do not know whether a fill was dropped there. The tests below cover the case where it does happen.
- **Commands (local Postgres 16, migrated with `db:migrate`; `LESSON_CHOICE_SHUFFLE=off`):**
  - New: "a lesson the filler has stored can be claimed while the fill is still generating the next one". Without the change: 503. With it: 200, served from the reserve.
  - New: "a fill asked for while another fill ... is kept, not dropped". Without the change, the runner never asks for the next objective. With it, the current objective holds 3 lessons and the next 2.
  - `lesson-reserve.integration` 29/29, `lesson-reserve-deadline` 1/1, `lesson-reserve-generate` 2/2, `lesson-reserve-studio.integration` 3/3, `cc9-reserve-curriculum-check` 10/10, `cc9-reserve-curriculum-events` 10/10, `cc6-teacher-material` 6/6, `ws6-reserve-rls-offline` 11/11. learning-svc `tsc --noEmit`: clean.
- **Still open (lead's path, next change).** A lesson the reviewer rejects at serve time ends the request with 503. Prepare does not try another stored lesson and does not queue a refill. With two of three reviews rejected for this learner, a stored lesson can still be refused when it is served. Proposed: on a content rejection under generated-only serving, rerun once to claim the next stored lesson, and queue the refill on a gate refusal as on `lesson_generation_unavailable`. This adds a second review to that request, so it needs its own tests with the stub reviewer from `gate-fallback-to-authored.integration`.
- **For their owners (not this board):**
  - Generated nova lessons fail the reviewer on `unkeyed_order_solution` and `objective_teaching_quality`. The generation prompt is in ai-svc, and open PR #549 changes the generation contract's objective coverage.
  - Collaboration invitations: 5 of 6 journeys fail with "expected a redirect to /signin with a returnTo", and "wrong recipient cannot accept" cannot find its element.
  - Clerk J10 fails at "step-up: enrolment or challenge".

### Claude Code, 2026-12-09 00:30 UTC, #568 brought up to date with #569: only the kept busy request remains

- **What changed on main.** PR #569 (another Claude Code session, merged by the owner at 2026-12-08 23:23 UTC as `968c6514`) rewrote `fillShellReserve` for JE-1. It plans in one short transaction, reviews each draft before it is stored when the unified gates are on, asks for another draft after a refusal (at most 2 per fill), and stores each lesson in its own transaction under an advisory lock per learner and tutor. In prepare, a learner on generated-only serving with nothing stored now waits for its own generation inside the interactive budget instead of being refused at 8 s, and a content rejection gets one further candidate.
- **What that means for #568.**
  - The per-lesson transaction from #568 is superseded by #569's version, which I took unchanged.
  - The kept `busy` request is not in #569: a fill asked for while another fill of the same learner and tutor ran was still answered `busy` and dropped, and the nightly runner still stopped before the next objective. I re-applied it onto #569's fill: the pending-request map, `queued: true` on the busy answer, the run after the running fill ends, and the runner change. #569's reviewed, longer fills make the overlap more likely, not less.
  - The "still open" item in my 19:20 entry (try another stored lesson after a content rejection) is covered by #569's further candidate. Queueing a refill after a `lesson_gate_failed` is not in either PR; I am leaving it until a deploy with both shows whether it is needed.
- **Tests.** Both of my tests started their first fill through a start refused at a 250 ms fresh deadline. Under #569 that start waits for its generation, so both timed out at 60 s. They now refuse the start by failing its one generation (`failNext = 1`), which queues the same refill; the assertions are unchanged.
  - Run against main's `lesson-reserve.ts` and runner: "a lesson the filler has stored can be claimed while the fill is still generating the next one" passes (#569 already stores per lesson; it stays as regression cover). "A fill asked for while another fill ... is kept, not dropped" fails with "the runner still asked for the next objective".
  - With the branch: both pass.
- **Commands (local Postgres 16; `LESSON_CHOICE_SHUFFLE=off`):** `lesson-reserve.integration` 33/33, `lesson-shell-prepare-recovery.integration` 11/11, `gate-fallback-to-authored.integration` 7/7, `cc6-teacher-material` 6/6, `cc9-reserve-curriculum-check` 10/10, `cc9-reserve-curriculum-events` 10/10, `d2-summaries-month` 4/4, `mastery-signal-emitter` 10/10, `ws6-reserve-rls-offline` 11/11. learning-svc `tsc --noEmit`: clean. `node scripts/check-persistence-stubs.mjs`: 0 findings.
- **Main CI after #569.** The "Mobile" workflow on `968c6514` failed because GitHub Actions reported an internal error in the Metro bundle step after every audit had passed; not a code failure, and I did not re-run it. No staging deploy has run on `968c6514` yet ("Build & Publish Artifacts" was queued at 00:10 UTC).

### Claude Code, 2026-12-10 02:45 UTC, objective_drift survives #572 on staging; the refusal now names the concept families

- **Deploy 48209544550 (`968c6514`, #569).** Lanes: core 15/15, contract 5/5, Clerk 21/21 (J10 fixed), fixture 13/20 (3 failed, 4 not run), clerk-exchange partial (18 not run). learner.alpha + nova: the fixture converge prepare was `ready` (generated, 83.7 s, 24 polls). Both tries of focus-browser-strict-lock got 503 `lesson_gate_failed failedGates=objective_drift verdict=passed(fresh_review)`, so the other four Focus journeys did not run. The other two fixture failures were the collaboration-invitation journeys (below).
- **#572 (owner, merged 2026-12-09 23:36 UTC as `56e1bd38`).** It moves `objectiveDriftOf` into `objective-alignment-gate.ts`. It also makes the served check prefer a validated target over a bridge alias. When a validated target's objective text differs from the skill title, generation now uses that objective as its topic and the drift check runs before storage (`usesContractTopic`).
- **Deploy 48446152035 (`56e1bd38`, #572).** Same lane counts as above. Both tries of focus-browser-strict-lock again got 503 `objective_drift` with a passing fresh review, after 34 and 35 `preparing` answers (correlations `6fe0aaa3ae977f5484a6303986aec11a`, `be569fd7064a2c8a0ecc4b75e80eabfd`). The tutors read in the trace gives nova's next lesson for alpha as "Break a fraction into smaller sums".
- **What the code says about it.**
  - `usesContractTopic` is false when the target's objective text is the skill title itself. That is the case with no class curriculum, as for alpha.
  - The pre-storage check from #572 then does not run. The served check still compares the lesson's stated objective with that title.
  - Composition does not rewrite `lesson.objective`. So the generated objective named a concept family that the title's words do not.
  - From the codes alone I cannot tell whether the model taught another concept or the word lists misread the wording. The 503 carried only `objective_drift`.
- **This change (branch `ccr-586d77dd-r9ib4p`, #568).**
  - The served gate's telemetry carries `objectiveDriftFamilies`, the family keys `conceptFamiliesIn` read on each side, when drift is found.
  - The 503 body carries them as `objectiveDrift: { contractFamilies, lessonFamilies }`, only with `objective_drift` among `failedGates`, bounded by the same safe-code filter.
  - The prepare trace log line carries them.
  - The strict-lock journey prints them as `driftFamilies=contract:…/lesson:…` and adds them to its attachment.
  - Keys only, never objective text (the test asserts that). No behaviour changes.
- **Tests (local Postgres 16; `LESSON_CHOICE_SHUFFLE=off`).**
  - New: `lesson-gate-refusal` adds a drift-families case. `lesson-journey-gate` V1 asserts the telemetry and refusal families.
  - Results: `lesson-gate-refusal` + `lesson-journey-gate` 25/25, `served-lesson-gate` 18/18, `served-lesson-gate-ws9-fit` 17/17, `served-lesson-gate-authored-band` 8/8, `lesson-preparation-objective` 7/7, `lesson-shell-prepare-recovery.integration` 11/11, `gate-fallback-to-authored.integration` 7/7, `lesson-reserve.integration` 33/33, `s8-studio-reserve-verified.integration` 8/8, `ls3-studio-work.integration` 11/11.
  - learning-svc `tsc --noEmit` clean, after rebuilding lesson-shell. `check-persistence-stubs` 0 findings.
- **Next.** The first deploy with this change names both families. If the lesson side is empty of the contract family because of wording (e.g. `whole_number_operations` from "whole number" in a fraction lesson), the fix is in the word lists (Codex's `objective-alignment-gate.ts`). If it names a different concept, the fix is in generation: hold an objective that is the skill title to the same pre-storage check.
- **For their owners (not this board).** Collaboration invitations failed in both deploys: "clerk-sign-in-refused … HTTP 422 form_identifier_not_found" and "D1: signed out, the card shows the role, the inviter and the invited address, and no learner information". This is the account-entry v2 work (#569/#571 session).

### Claude Code, 2026-12-10 13:29 UTC, deploy 48542185869: objective_drift is the word lists reading "hundredths" as decimals only

- **Deploy.** Deploy — Staging 48542185869 on `05f14d46` (#568 merged) failed in journey-evidence.
  - Lanes: core 15/15, fixture 13/20 (3 failed, 4 not run), contract 5/5, clerk-exchange 3 passed and 18 not run, Clerk 21/21.
  - Mobile E2E dispatch was skipped because journey-evidence failed, so this run has no Studio evidence.
- **Strict lock (learner.alpha + nova).** Refused twice: 503 `lesson_gate_failed`, `failedGates=objective_drift`, `verdict=passed(fresh_review)`, `driftFamilies=contract:decimals/lesson:fractions` (correlations `dcecebff020e258bbfcf108d762097e3`, `d68fc2afc39830e8c79910bc1745fd8e`).
- **Reading.**
  - Alpha has no class curriculum, so the contract objective is the walked skill's own title.
  - In the k12w1 math graph, the grade 4 titles that read as decimals only are 4.NF.C.5 "Tenths meet hundredths" and 4.NF.C.7 "Compare decimals to hundredths". The topic map files 4.NF.C.5 as `fraction_ops` (3/10 and 4/100).
  - The reviewer is told the lesson "must teach and check the targetObjective", was given that title, and passed the lesson. Only the word check on the lesson's one-line objective refused it.
  - Local check: `objectiveDriftOf("I can add fractions with denominators 10 and 100", "Tenths meet hundredths")` is `true`. That objective is the CCSS wording of 4.NF.C.5.
  - Cause: "hundredths" is a strong decimals marker only, and the fractions markers take "tenths" only after a number word ("three tenths"). Grade 4 tenths and hundredths are fraction units as well as decimal places (CCSS 4.NF.C, "decimal notation for fractions").
- **For Codex (`objective-alignment-gate.ts`).**
  - Count bare `tenths?` and `hundredths?` as fractions strong markers too, and keep `hundredths?` in decimals.
  - Add tests: 4.NF.C.5's standard wording does not drift against "Tenths meet hundredths"; a whole-number objective still drifts against a fraction title; a fraction objective still drifts against a ratios title.
  - After the change, the served check, the pre-storage check (#572) and the reserve review all read the new lists. The lead's files need no change.
- **Lead finding.** Readiness names nova's next objective for alpha as `ccss-math.4.NF.B.3b` "Break a fraction into smaller sums", which reads as fractions. The contract prepare served reads as decimals. So the readiness projection and the prepare planner pick different skills for alpha: the learner is shown one lesson title and given another lesson. Traced and fixed in the entry below.
- **For their owners (not this board).** Collaboration invitations failed again, unchanged: Clerk HTTP 422 `form_identifier_not_found`, and the D1 signed-out card (#569/#571 session).

### Claude Code, 2026-12-10 15:14 UTC, readiness rotates away from recent skills as prepare does

- **Cause.** Both walks call `decideNextSkill`. Prepare passes `recentSkillIds`, the skills of the tutor's last three completed sessions, and picks the first candidate not among them. The readiness projection (`decideLessonReadiness`, used by `/tutors` and `/prepare-request`) passed none. After a session on the first skill, the hub kept naming it while prepare taught the next one. For alpha that is 4.NF.B.3b on the hub and, from the drift families, a decimals-titled skill in the lesson.
- **Change (branch `ccr-586d77dd-r9ib4p`).**
  - `lesson-readiness.ts`: `recentSkillIdsOf` and `RECENT_ROTATION_SESSIONS = 3` are now the one rule. `loadEvidenceByTutorSku` reads each session's `lessonShell.lesson.skillCode` and `lessonShell.graphSkillIds` (two JSON fields, not the whole session) and returns `recentSkillIds` per tutor. `decideLessonReadiness` takes `recentSkillIds` and passes it to the walk.
  - `lesson-shell.ts`: `/tutors`, `/prepare-request` and prepare's own cell decision pass it; prepare builds its set with the same helper.
  - The etag already changes when a session completes (evidence fingerprint) and when the objective changes.
- **Tests.** New `readiness-recent-rotation`: the helper reads the three newest sessions only; with the first skill recent, readiness names the planner's pick and the hub title follows; an all-recent window keeps a pick; the loader reads the right sessions from Postgres. With the pass-through removed, the parity test fails. Results (local Postgres 16): `readiness-recent-rotation` 4/4, `b01-lesson-readiness-decision` 9/9, `b01-lesson-readiness.integration` 9/9, `cre-generated-only-readiness` 7/7, `placement-deferral` 12/12, `cre-generated-only-starts.integration` 11/11, `b23-honest-grade-serving.integration` 6/6, `lesson-shell-prepare-recovery.integration` 11/11, `lesson-reserve.integration` 33/33, `lesson-preparation-objective` 7/7, `k12-7-readiness-prepare-parity.integration` 6/6, `b11-completion-exactly-once.integration` 10/10, `ix01` 3/3, `ix02` 2/2, `ix03` 8/8, `lesson-serving-mode` 12/12, `lesson-shell` 9/9, `placement-deferral-prepare` 5/5, `studio-practice-prepare.integration` 6/6. learning-svc `tsc --noEmit` clean; `check-persistence-stubs` 0 findings.
- **Not changed.** This does not fix the strict-lock refusal; that is the word lists (entry above, for Codex).

### Claude Code, 2026-12-11 05:45 UTC, deploy 48708540036: drift now refuses before review; one retryable schema_invalid

- **Deploy.** Deploy — Staging 48708540036 on main `89efd6fb` (#575 merged) failed in journey-evidence.
  - Lanes: core 16/16, fixture 13/20 (3 failed, 4 not run), contract 5/5, clerk-exchange 3 passed and 18 not run, Clerk 20/21.
  - Mobile E2E was not dispatched, so this run has no Studio evidence.
  - The readiness rotation fix (entry above) is on `ccr-586d77dd-r9ib4p`, not main, so staging still runs without it.
- **Strict lock (learner.alpha + nova).**
  - Attempt 1: 503 `lesson_generation_unavailable`, `reason=schema_invalid`, `retryable: true`, after 7 `preparing` answers (correlation `ac2ccaf589f7bc164384e24e86a132bb`). The model's lesson did not parse against the activity plan or `lessonSchema`. The failing stage and problems are logged only as `lesson_gen.schema_invalid` in learning-svc. This session has no staging log access, so I have not read them.
  - Attempt 2: 503 `lesson_gate_failed`, `failedGates=objective_drift`, `verdict=none(not_invoked)`, `driftFamilies=contract:decimals/lesson:fractions`, `role=target` (correlation `492dc8caa927ad98102ae9f6a7a971be`). The drift check now refuses before the reviewer is paid, as `89efd6fb` intended. The cause is unchanged: the word lists read "hundredths" as decimals only (entry of 2026-12-10 13:29, for Codex). `objective-alignment-gate.ts` has not changed.
- **For their owners (not this board).**
  - Collaboration invitations failed with a new error: no terminal `POST /api/auth/clerk/session` within 200 s, on both attempts of both tests. Last run they failed on Clerk HTTP 422 `form_identifier_not_found`.
  - Clerk lane J10 (district staff via controlled pre-link; SSO discovery door) timed out at 390 s on both attempts.

### Claude Code, 2026-12-11 21:40 UTC, main 4693c107: the 4.NF.C.5 drift is fixed on main by the skill's own texts

- **What landed.** Main `4693c107` (#592 and #594) includes `661f6d19`, "judge 4.NF.C.5 lessons by the skill's own texts; name schema_invalid stages", from another session.
  - `objective-alignment-gate.ts` widens the contract's concept families with the families that at least two of the served skill's own texts name (title, description, evidence statements; `contractConceptFamilies`, `SKILL_FAMILY_MIN_STATEMENTS = 2`). A contract text the word lists cannot read still gets no drift check.
  - The served gate (`served-lesson-gate.ts`) and the pre-storage check (`boundSkillId` in `lesson-script-generator.ts`) both read the widened families.
  - `schema_invalid` refusals now name the failing stage (`l1-generation-failure-diagnostic`).
- **This supersedes my word-list suggestion for Codex** (entry of 2026-12-10 13:29). The word lists are unchanged; the skill's own evidence statements carry "fractions" instead.
- **Local check.** For the lesson objective "I can add fractions with denominators 10 and 100": 4.NF.C.5 ("Tenths meet hundredths") drifted before and does not now (families decimals, fractions). 4.NF.C.7 ("Compare decimals to hundredths") still drifts. 4.NF.B.3b does not drift. A whole-number objective still drifts against 4.NF.C.5.
- **Lead branch.** Merged main into `ccr-586d77dd-r9ib4p` (`cd8bffcb`), clean. learning-svc `tsc --noEmit` clean after rebuilding its dependencies. Local Postgres 16: `readiness-recent-rotation` 4/4, `b01-lesson-readiness-decision` 9/9, `b01-lesson-readiness.integration` 9/9, `cre-generated-only-readiness` 7/7, `k12-7-readiness-prepare-parity.integration` 6/6, `l1-contract-concept-families` 9/9, `l1-generation-failure-diagnostic` 3/3, `served-lesson-gate` 18/18, `lesson-journey-gate` 15/15, `lesson-gate-refusal` 12/12, `lesson-preparation-objective` 7/7, `lesson-source-provenance` 21/21, `lesson-shell-prepare-recovery.integration` 12/12, `lesson-reserve.integration` 35/35, `cre-generated-only-starts.integration` 11/11, `placement-deferral` 12/12, `placement-deferral-prepare` 5/5, `lesson-shell` 9/9. `check-persistence-stubs` 0 findings.
- **Still open.** The readiness rotation fix (entry of 2026-12-10 15:14) is on the lead branch only. Build & Publish 48865733072 on `4693c107` is pending. gitleaks failed on `4693c107` because Docker Hub's token endpoint answered 504 and 500 while pulling the gitleaks image, not on a finding.

### Claude Code, 2026-12-11 23:55 UTC, deploy 48884033891: no failures; the Focus journeys wait on a lesson for 4.MD.A.1 whose refusal reason the fixture dropped

- **Deploy.** Deploy — Staging 48884033891 on main `4693c107` failed in journey-evidence only because the fixture lane counts unproven journeys.
  - Lanes: core 16/16, fixture 15/20 (0 failed, 5 not run), contract 5/5, clerk-exchange 3 passed and 18 not run, Clerk 21/21. Mobile E2E was not dispatched.
  - The two collaboration-invitation journeys and Clerk J10 passed this time.
- **Strict lock.** All five `focus-browser-strict-lock` journeys were skipped. The spec now runs only when fixture alias `lesson.servable` is verified (at least 2 reviewed lessons the next start can claim), and it was not.
  - `lesson.servable` failed: learner.alpha's next nova objective is now `ccss-math.4.MD.A.1` ("Units within one system"). One lesson start (three prepare attempts, each 503 `lesson_generation_unavailable`, `retryable: true`), then a 360 s wait, left 0 claimable lessons.
  - Not drift: none of 4.MD.A.1's own texts names a concept family, so the contract has no families and the drift check does not run for it.
  - The cause is unknown. The prepare body carries `reason` and, since `661f6d19`, `generationFailure` (stage and path). The fixture controller parsed `reason` but printed only the code, and its diagnostics writer dropped `code`, `reason` and `state`.
- **Change (lead branch, `scripts/ops/staging-fixture-controller*.mts`; diagnostics only, no behaviour change).**
  - `parsePrepareRefusal` reads `generationFailure` as codes (`stage`, `path`, `gates`); `describePrepareRefusal` prints `stage: <stage>@<path>` and `generationGates: ...`.
  - `lessonStartRefusal` adds the reason, state and stage: `last refusal: lesson_generation_unavailable (reason: schema_invalid (preparing); stage: activity@step:s2.activity.content) [requestId=...]`.
  - `sanitizeRefusal` keeps `code`, `reason`, `state` and `generationFailure`. Leaving them out was also a type error against `PrepareRefusalDiagnosis`; scripts are not typechecked in CI.
  - Tests: three new cases in `staging-fixture-controller.test.mjs`; each fails without the change. Suite 303/303; `http-retry-policy`, `fixture-lease`, `lesson-servability`, `assert-journeys-ran` 111/111. A by-hand `tsc` on the controller shows one error fewer and none new.
  - This reaches staging only when the lead branch reaches main.

### Claude Code, 2026-12-12 03:30 UTC, main 8771b9f1: the 4.MD.A.1 refusals were the responsible-AI check; my fixture change is superseded

- **What landed.** Main `8771b9f1` (#595, another session) includes:
  - `ffe20beb`: responsible-ai-svc no longer refuses measurement lessons as CRITICAL. `raw_markup_injection` read "cm < m ... km > m" as an HTML tag, and `hallucinated_profile_fact` read "We know 1 kg = 1,000 g" as a claim about the learner. That is why every 4.MD.A.1 draft came back `safety_denied` on deploys 48853854550 and 48884033891.
  - `08857161`: learning-svc reports a safety denial as `safety_denied`, not `ai_unreachable`. `bf0575d7` and `30fc63dd` name the responsible-AI rule codes in ai-svc and in the fixture and journey output.
  - `6eeff71e`: the fixture controller names the refusal reason and generation stage in `lesson.servable` and keeps `code`, `reason` and `state` in the diagnostics. This is the same fix as my `fee5ab00` (entry above), with a different field layout.
- **Lead branch.** Merged main into `ccr-586d77dd-r9ib4p` (`b1e1ceea`) and took main's version of `staging-fixture-controller.mts`, `staging-fixture-controller-core.mts` and their test file, so there is one implementation. My `fee5ab00` no longer changes anything on the branch.
  - learning-svc `tsc --noEmit` clean after rebuilding its dependencies.
  - Local Postgres 16: `readiness-recent-rotation` 4/4, `b01-lesson-readiness-decision` 9/9, `k12-7-readiness-prepare-parity.integration` 6/6, `l1-generation-failure-diagnostic` 3/3, `l1-contract-concept-families` 9/9, `served-lesson-gate` 18/18, `lesson-journey-gate` 15/15, `lesson-source-provenance` 21/21, `lesson-shell-prepare-recovery.integration` 12/12, `lesson-reserve.integration` 35/35, `lesson-preparation-objective` 7/7, `lesson-metrics` 4/4, `lesson-reserve-generate` 3/3, `lesson-script-generator` 25/25.
  - `staging-fixture-controller.test.mjs` 301/301; `check-persistence-stubs` 0 findings.
- **Still open.** The readiness rotation fix (entry of 2026-12-10 15:14) is on the lead branch only. Deploy — Staging 48917717741 on `8771b9f1` is running; gitleaks passed on this SHA.

### Claude Code, 2026-12-12 07:45 UTC, main 8771b9f1: staging deploy passed; mobile E2E fails on my Studio order walk and one iOS tap, both fixed on the lead branch

- **Deploy.** Deploy — Staging 48917717741 on main `8771b9f1` passed. Lanes: core 16/16, fixture 20/20 (all five `focus-browser-strict-lock` journeys ran and passed), contract 5/5, Clerk 21/21. `lesson.servable` was verified with 3 reviewed lessons at `ccss-math.4.MD.A.1`, so the `ffe20beb` responsible-AI fix holds on staging.
- **Mobile E2E.** Run 48925160766 on `8771b9f1`. The run failed overall; the iPad lane finished last.
  - Android shards: 62 of 69 passed, 5 failed, 2 not run (`teacher-curriculum-web-handoff`, `baseline-handoff`). Failed: `learner-lesson-complete`, `learner-lesson-complete-recovery`, `iep-lifecycle`, `clerk-start-methods`, `parent-curriculum-sources-plans`.
  - iOS shards: 35 of 38 passed. Failed: `learner-lesson-complete`, `language-settings-restart-later`, `iep-lifecycle`.
  - Device lanes: the Android small phone, Android tablet and small iPhone each failed `learner-lesson-complete` (causes below). Three tablet flows (`login-learner`, `parent-learner-switch`, `android-back-navigation`) failed twice each because the emulator's device server died (`DeviceServerDiedException`), which is infrastructure.
- **Cause 1, mine (`57ae33c2`): the lesson walk sent a Studio order exactly as served.** On the generated order step ("These steps break 1 3/5 into fifths") the helper added the tiles in served order and sent. The server holds that as `unchanged_starter` ("This is still the starting version..."). A hold shows `feedback-accepted` with no Next and the root stays `lesson-root-step`, but the walk treated `feedback-accepted` as a verdict and required Next.
  - Seen on the Android phone (both lesson flows), the iOS phone (last screen: `feedback-accepted`, `attempt-sync-saved`, `studio-send`, `lesson-root-step`) and the Android tablet (same screen). The small phone's first attempt reached the same step before its emulator went offline.
  - Fixed in `edede4c5`. The helper adds the second tile first, so the served order is never sent. The three lesson flows look for Next only when the root is `lesson-root-feedback`, so after a hold the walk sends again, and after two holds the server closes the step with Next. `lesson-walk-sim` has two new tests, and each fails when its half of the fix is reverted.
- **Cause 2, iOS only: `language-settings-restart-later` tapped the IEP tab.** The iOS branch reveals the reminder without centring. The reveal did nothing because `restart-reoffer` was already on screen at y=849–893, but that is under the tab bar, which starts at y=867. The tap at (220,871) opened the IEP learner picker, the same failure the Android branch fixed by centring. iOS cannot centre here because the Security card below loads late (run 47167137880).
  - Fixed in `6854a97b` (`apps/mobile`, as the owner asked). One slow drag in the shell's right gutter lifts the reminder a quarter screen, then an UP reveal undoes any overshoot. A new flow-contract test pins the lift before the tap and fails without it.
  - The account was restored to English by the flow's cleanup, so later flows were not affected.
- **Device lanes: three lesson starts not served.** After the small phone's first attempt died at 07:12 (`device offline`), its retry at 07:13 and the small iPhone at 07:18 both showed `lesson-prepare-refusal` ("We couldn't get this lesson ready") inside the app's 145 s prepare window. The Android tablet was served a lesson at 07:23.
  - The iPad lane, which finished after this entry was first written, failed the same way. It started its lesson at 07:39, about 16 minutes after the tablet took one, and was still on `lesson-root-preparing` when the 120 s welcome wait ran out.
  - This fits the reserve running dry: the 07:01 attempt took a stored lesson, and the refill landed about 20 minutes later. Neither phone log carries the refusal reason, and this session has no staging logs, so this is unconfirmed.
  - No mobile lane stocks the reserve. `preflightAliasesForFlows` never asks for `lesson.servable`, and the device lanes' exclusive gate runs its preflight with `--only parent.primary`. A fix would stock `lesson.servable` in the gate once a lane holds `learner.alpha.progress`, failing by name without stopping the flows, as the staging deploy does.
  - I have not made this change. The gate's re-entry rules and the soft-fail path can only be checked by a mobile E2E run, which needs the owner's go-ahead.
- **Not mine, reported.**
  - `iep-lifecycle`, both platforms: after the wizard's step 7 (Review dates), `iep-living-root is visible` is false.
  - `clerk-start-methods`, Android only (passed on iOS): `auth-learner-mode` was not visible on the sign-in screen.
  - `parent-curriculum-sources-plans`, Android: Math and Reading showed "Source not recognised" with the degraded banner. family-svc degrades when brain-svc `curriculum-context` does not answer within 4 s, so the product behaved as built. I cannot see why brain-svc was slow.
- **Checks on the lead branch.** Mobile `npm test` 1597/1597; `lesson-walk-sim` 13/13; `e2e-flow-contracts` 24/24; `audit-maestro-flows` and `lint-maestro-tags` OK.
- **Not on main.** `ccr-586d77dd-r9ib4p` is 11 commits ahead of main and 0 behind. These changes reach main only with a PR from the lead branch:
  - `c2f0a705`: readiness rotates away from recently taught skills, as prepare does.
  - `edede4c5`: the Studio order walk.
  - `6854a97b`: the iOS restart reminder.
- **Teammates.** The Codex, Devin and Antigravity branches have nothing that is not on main.

### Claude Code, 2026-12-13 06:20 UTC, main 547ff0b7: the mobile E2E fixes landed from another session; mine are superseded

- **What landed.** Main `547ff0b7` (#598, another lead session) includes `dcebc06f`. It fixes the same two failures as my `edede4c5` and `6854a97b`, with a different implementation, and adds fixes for flows I only reported:
  - Studio order: tiles go in reverse served order, so the starting order is never sent. The helper also drives generated grouped boards, and the three lesson walks reveal Next only in the feedback root.
  - `language-settings-restart-later` (iOS): an optional, time-limited centring of `restart-reoffer`, then an UP reveal.
  - `iep-lifecycle`: the flow asserts the new saved card and taps `iep-create-canonical-continue` before waiting for `iep-living-root`.
  - `clerk-start-methods`: the flow scrolls to `auth-learner-mode` before asserting it.
  - family-svc `e2e-learner-remove`: it deletes from a dependent table only when a row exists. Runtime roles have no DELETE on `learner_intervener_assignments`, so every transient learner removal failed with 42501.
- **Lead branch.** Merged main into `ccr-586d77dd-r9ib4p` (`2e540fe7`). All seven conflicted mobile files take main's version, and my flow-contract test for the restart reminder is dropped with them, so there is one implementation.
  - The branch now differs from main only by the readiness rotation fix (`lesson-readiness.ts`, `lesson-shell.ts`, `readiness-recent-rotation.test.ts`) and this board.
  - Checks: mobile `npm test` 1598/1598, `lesson-walk-sim` 14/14, `audit-maestro-flows` and `lint-maestro-tags` OK. In learning-svc on local Postgres 16: `readiness-recent-rotation` 4/4, `b01-lesson-readiness-decision` 9/9, and main's changed `cc4-scorable-lesson-coverage` 6/6, `lesson-mode-rendered-helm` 9/9 and `lesson-promotion-rendered-helm` 8/8. Main changed no learning-svc source.
- **Still open.**
  - Device-lane lesson starts not served (entry of 2026-12-12 07:45): `dcebc06f` does not touch reserve stocking, so the proposal stands and still needs a mobile E2E run to verify.
  - `parent-curriculum-sources-plans`: not addressed on main.
- **Main's CI on `547ff0b7`.** Security & Supply-Chain failed in `actions-security` because GitHub returned 408 while zizmor listed `actions/setup-python` branches. That is transient, not a finding, and I have not re-run it.
  - Build & Publish 49072344495 was queued at 06:15; I am watching it and the staging deploy after it.
- **Teammates.** The Codex, Devin and Antigravity branches have nothing that is not on main.

### Claude Code, 2026-12-13 08:40 UTC, main 547ff0b7: staging deploy fails on `lesson.servable`; fresh lesson generation refuses with `ai_unreachable`

- **Runs.** Build & Publish 49072344495 passed at 06:38. In Deploy — Staging 49077710190 the backend deploy, smoke, district fixture probe and platform login gate passed. `journey-evidence` failed on attempt 1 and again on attempt 2, after the owner re-ran the failed jobs at 08:02. Certify and the mobile E2E dispatch were skipped.
  - Lanes, the same on both attempts: core 16/16, contract 5/5, Clerk 21/21, fixture 15/20. The five skipped fixture journeys are the strict browser Focus lock journeys, which need a lesson to open.
- **Cause.** The fixture alias `lesson.servable` failed. Learner Alpha's next lesson start for tutor nova is now at `ccss-math.4.NF.B.3d`. At the 2026-12-12 deploy it was at `4.MD.A.1`, and the alias passed by reusing three stored lessons. The reserve now holds two ready lessons, both for other cells.
  - Every prepare attempt refused with `lesson_generation_unavailable reason=ai_unreachable`, from 07:46 to 08:16. The last request id of attempt 1 is `fxc-prep-e9a39728d1f3`. Attempt 2's are `fxc-prep-5f39b098841d`, `fxc-prep-ac346a684cd2` and `fxc-prep-1603069dab4a`.
- **What `ai_unreachable` covers.** learning-svc reports it for any ai-svc failure other than a 503 safety refusal: a non-2xx answer, a network error or a timeout. It also reports it for a store error during generation (`classifyAiSvcFailure` and its callers in `lesson-script-generator.ts`). On staging, self-hosted inference is off (`AIVO_SELF_HOSTED_FIRST: "off"`), so lesson text goes to the Anthropic test bridge.
- **Not a code change.** Nothing in ai-svc, learning-svc source or their staging values changed between `8771b9f1` (deploy passed) and `547ff0b7`. The 2026-12-12 pass reused stored lessons, so it does not show that fresh generation worked then. The device-lane refusals of 2026-12-12 may share this cause; I cannot tell without logs.
- **Needs staging log access, which this session does not have.** The learning-svc `lesson_gen.ai_unreachable` or `lesson_gen.failed` lines for cell `4.NF.B.3d`, and ai-svc's log for 07:46 to 08:16, carry the error text. I have not changed anything and have not re-run anything.

### Claude Code, 2026-12-13 12:15 UTC, main 547ff0b7: correction to the 08:40 entry; the `4.NF.B.3d` refusals were content checks, not an unreachable ai-svc

- **Cause, from another lead session's branch** (`claude/vigilant-babbage-b0yo6d`, three commits, not yet on main; it read the staging logs for Deploy — Staging #1296):
  - ai-svc refused 6 of 7 drafts for `ccss-math.4.NF.B.3d` at `deterministic_math` (`arithmetic-statement-false`). The check read "5 eighths" as the bare number 5 and read distractor labels as claims (`bc78af82`).
  - learning-svc refused 10 drafts as `schema_invalid` because the sort-item labels of a word-problem objective ran past the parser's 40-character cap, which the prompt never stated (`3923b3ed`).
- **What my entry got wrong.** It said the error text needed staging logs and left open whether ai-svc was reachable. ai-svc was reachable; it answered with a content refusal. Learning-svc's refusal still reads `ai_unreachable` because `classifyAiSvcFailure` maps every ai-svc failure other than a 503 safety refusal to that reason. That label sent this diagnosis the wrong way.
- **Not doing now.** A separate reason for "ai-svc answered and refused the draft" would touch the reserve's failure list, the metrics labels and the refusal contract, in files the other session is changing on that branch. I am leaving it as a follow-up for after that branch lands, so the two do not conflict.
- **Teammates.** The Codex, Devin and Antigravity branches have nothing that is not on main.

### Claude Code, 2026-12-13 16:00 UTC, main b0172b18: deploy still fails on `lesson.servable`, now on reserve depth after a served start; a rejected draft ends a reserve fill

- **Main moved** to `b0172b18` (#600, the other lead session's `bc78af82`, `3923b3ed`, `e6b12246`). Merged into the lead branch (`1e99c8bb`) with no conflicts. Checks: learning-svc `tsc` clean after rebuilding its dependency packages; `readiness-recent-rotation` 4/4, `b01-lesson-readiness-decision` 9/9, `c9-generated-activity` 16/16. Main's CI on `b0172b18` was all green, Security & Supply-Chain included.
- **Deploy — Staging 49121565376** (attempt 1): backend deploy, smoke, district fixture probe and platform login gate passed. `journey-evidence` failed: core 16/16, contract 5/5, Clerk 21/21, fixture 15/20 (the five strict Focus lock journeys skipped again). Certify and the mobile E2E dispatch were skipped.
- **What changed in `lesson.servable`.** The fixture's lesson start for `ccss-math.4.NF.B.3d` was served this time: generated content, HTTP 200, 63 s (`fxc-prep-61a1cfa68bfc`). Fresh generation works for this objective now. The alias still failed because 360 s later the reserve held 0 ready lessons, and 0 in total. The prompt version bump to `lesson-shell/2.5.0` re-keys every stored row, so the reserve had to be filled from nothing.
- **A code finding that can explain the empty reserve (not confirmed without logs).**
  - When ai-svc rejects a draft at validation, it raises `AnthropicOutputRejected`. On staging, the last `attempted` entry's outcome is `test_bridge_validation_failed`; on the hosted fallback it is `anthropic_validation_failed`. It then answers 503 with the same envelope code it uses for an unavailable vendor (`dependency-unavailable`).
  - learning-svc's `classifyAiSvcFailure` maps that to `ai_unreachable`. `ai_unreachable` is in `TERMINAL_FILL_GENERATION_REASONS` (`lesson-reserve.ts`), so the fill loop breaks on the first rejected draft instead of trying another under `RESERVE_FILL_MAX_REFUSALS`.
  - With a high rejection rate for word-problem objectives, a fill can end with nothing stored.
- **Proposed fix, not applied.** In learning-svc, classify a 503 whose `details.attempted` ends in a `*_validation_failed` outcome as its own retryable reason, so the fill tries another draft and the refusal says the draft was rejected. It adds a value to the persisted `fallbackReason`, the metrics labels and the fixture controller's reason switch. It would only reach staging through a pull request, so I am waiting for the owner.
- **Teammates.** The Codex, Devin and Antigravity branches have nothing that is not on main.

### Claude Code, 2026-12-14 07:20 UTC, main ef4731fa: `lesson.servable` passes; the deploy failed on a lease held by a cancelled Mobile E2E run, fixed on the lead branch

- **Main moved** to `ef4731fa` (#601, the other lead session's ai-svc lesson-contract fix; ai-svc only). Merged into the lead branch (`ba4de3d1`) with no conflicts; no learning-svc file changed. Main's CI on `ef4731fa` was green: build, CI, E2E, Security & Supply-Chain and gitleaks.
- **Deploy — Staging 49214606556** (attempt 1): deploy, smoke, platform login gate and district fixture probe passed. `journey-evidence` failed: core 16/16, contract 5/5, Clerk 21/21, fixture 1/20 (15 failed, 4 skipped). Certify and the mobile E2E dispatch were skipped.
  - **`lesson.servable` passed:** 3 reviewed lessons for nova at `ccss-math.4.NF.C.5`, 6 ready in the reserve.
  - **Cause of the failure:** the converge could not take the `learner.alpha.focus` lease. It was held by iOS shard 2 of scheduled Mobile E2E run 49207841560, on `b0172b18`. The converge waited 20 minutes (06:34 to 06:54), the holder renewed the lease until 08:10, and the converge failed `lease.exclusive`. That blocked `brain.approved`, both invitation aliases and `notification.destination_rows`.
- **Why a cancelled run still held it.** The deploy's `supersede-mobile-e2e` cancelled 49207841560 at 05:43:47, and GitHub accepted the cancel. But `ios-turn`, `device-turn`, `ios-e2e`, `android-device-e2e` and `ios-device-e2e` gate on a job-level `always()`. GitHub keeps such a job running after cancellation, and still starts one whose needs finish later. `ios-turn` finished at 05:44:48 and the iOS shards started at 05:44:51. The deploy's 45-minute wait for the cancelled run ran out at 06:28 with the run still going.
- **Fix (lead branch, `e82b88bc`).** Those five jobs gate on `!cancelled()`. It still lets iOS run and report when Android fails, and it is false once the run is cancelled. Lease-release steps keep their step-level `always()`, which runs on cancellation. The certification fan-ins and the verdict hold no lease and stay `always()`. A new test in `select-superseded-mobile-e2e-runs.test.mjs` pins this and fails on the previous workflow.
  - Checks: that file 10/10, plus `mobile-e2e-verdict` 24/24, `fixture-family` 25/25, `e2e-certification` 35/35 and the other suites that read `mobile-e2e.yml`. actionlint and zizmor are not installed here.
  - It takes effect only once it is on main, because the scheduled and dispatched runs use main's workflow.
- **Teammates.** The Codex, Devin and Antigravity branches have nothing that is not on main.

### Claude Code, 2026-12-14 18:15 UTC, main ef4731fa: my cancelled-run fix duplicates open PR #602; reverted on the lead branch

- PR #602 (another session, `claude/gifted-babbage-cdnidh`, open) makes the same `mobile-e2e.yml` change as my `e82b88bc`. The same five jobs gate on `!cancelled()`, and the cert jobs and the verdict stay `always()`. Its test is in `fixture-family.test.mjs`, and it also changes the journey assert and the device grouping.
- To keep one implementation, I reverted `e82b88bc` on the lead branch. The branch again differs from main only by the readiness rotation fix and this board. The 07:20 entry's diagnosis stands; the fix to land is #602's.
- The cancelled scheduled run 49207841560 finished as `cancelled` at 11:02, more than five hours after the deploy cancelled it.
- **Teammates.** The Codex, Devin and Antigravity branches have nothing that is not on main.

### Claude Code, 2026-12-14 21:15 UTC, main 7eaba022: staging deploy passes every lane and certifies; `lesson.servable` passes

- **Main moved** to `7eaba022` (#602, another session: cancelled Mobile E2E runs start no device work, and the journey summary names a refused fixture lease). Merged into the lead branch with no conflicts; my reverted duplicate nets to nothing. The branch again differs from main only by the readiness rotation fix and this board. Main's CI on `7eaba022` was all green.
- **Deploy — Staging 49374586920** (attempt 1) passed every job, certify included: core 16/16, fixture 20/20, contract 5/5, Clerk 21/21 (clerk-exchange partial, as on every run). The fixture converge was READY, 11/11 aliases.
  - `lesson.servable` passed after one lesson start: 2 reviewed lessons for nova at `ccss-math.4.NF.B.3c`, 4 ready in the reserve.
- **Mobile E2E exact-release lane 49390751469** for `7eaba022` was dispatched by the deploy at 20:56 and is running; I am watching it.
- **Teammates.** The Codex, Devin and Antigravity branches have nothing that is not on main.

### Claude Code, 2026-12-15 03:00 UTC, main 7eaba022: Mobile E2E 49390751469 fails on the lesson walk, sign-in typing and one Custom Tab; fixes for all three are on the integration branch, not main

- **Run.** Exact-release lane for `7eaba022`, dispatched by deploy 49374586920. Android shards 2, 3 and 4 passed; iOS shards 1, 3, 4 and 5 passed. Android shards 1 and 5, iOS shard 2 and all four device lanes failed, so both cert jobs and the verdict failed (run finished 03:24). On every device lane `login-parent`, `login-learner` and `parent-learner-switch` passed (on the iPad, `parent-learner-switch` passed on retry), and `learner-lesson-complete` failed. The iPad timed out on both attempts. The small iPhone failed after 15 m 8 s on the same retry scroll as the small Android phone (below).
  - **`learner-lesson-complete` passed on the Android emulator** (shard 2, 18 m 48 s, against a 1,200 s cap), and so did `learner-lesson-complete-recovery` (16 m 36 s).
- **Android shard 1, `teacher-curriculum-web-handoff`.** A Chrome help bubble ("Minimize tab to return to it later") took the single Back, so the Custom Tab stayed open and `source-view` never returned. I fixed it in `2926b288`, then found Antigravity's fix for the same failure on `integration/platform-redteam-2026-12-13` (`0f6139dba`: tap "Close tab", then Back until `source-view` returns). Both replace the same line, so I reverted mine (`7e37c35d`).
- **Android shard 5.** `language-family-parent` failed both attempts and three flows were not executed when the budget ran out. Every failed attempt hangs typing the email while logcat shows `Timed out waiting for animations ... animationType=starting_reveal`. The integration branch has the app fix (`72631cf2f`, clear the Android 12+ splash exit listener) and the evidence note (`7d995f950`).
- **`learner-lesson-complete`, three lanes.**
  - **iOS shard 2.** Attempt 1 reached Reflect (stage 6 of 6) and hit its 1,610 s cap. Attempt 2 chose "start fresh" and waited 60 s on "Nova is getting your lesson ready…".
  - **Android tablet (API 36).** Both attempts hit the 1,350 s cap on a Practice drawing step (`ink-pad`). `drive-generated-studio` on main does not handle drawing steps.
  - **Android small phone (API 30) and small iPhone.** Failed after 9 m 25 s and 15 m 8 s, scrolling up for shell choices on a generated Studio retry. The iPad timed out like the tablet.
  - Antigravity's walk fixes on the integration branch cover all three: `00ad7d589` (every Studio task kind, drawing included), `73f1f5540` and `af5559bca` (generated Studio on the fast walk), `c66243540` and `2b64e1bfd` (fewer missed lookups). Their report `report-antigravity-ios-lesson-complete-1635.md` gives the same diagnosis from run #1635. The other lead session's note `evidence/mobile-e2e-49390751469.md` records this run.
- **Note for Antigravity, small phone.** The fallback loop's retry branch scrolls for shell choices only when `generated-studio-workspace-native` is not visible. That guard reads the screen, not the step. On the small phone, after Send, the loop had scrolled to the bottom: the shell's `feedback-retry` card was on screen and the Studio workspace was above the fold (steps 467 to 480). So the guard passed, the scroll reached the top without a shell choice, and the flow failed. The integration branch keeps this block unchanged, and its fast walk now avoids it. If the fallback loop is reached again on a short screen, adding `studio-send` (the Studio's bottom-most control) to that scroll target would stop the scroll on the Studio. I tried this on the lead branch and did not commit it, so there stays one implementation.
- **What lands the fixes.** All of the above is on `integration/platform-redteam-2026-12-13`, which is not on main. Run 49390751469 tested main without them. That is the owner's call.
- **Teammates.** The Codex, Devin and Antigravity branches have nothing that is not on main.

### Claude Code, 2026-12-15 06:10 UTC, main b42e412a: main moved (identity only); merged into the lead branch

- **Main moved** to `b42e412a` (#603, another session: close the unverified learner instant login, D20 N1). It changes identity-svc, the web BFF allowlist, one Playwright spec and two audit scripts; no lead file. Merged into the lead branch with no conflicts. The branch again differs from main only by the readiness rotation fix and this board.
- **Build & Publish 49471727942** for `b42e412a` was queued at 06:10; I am watching it and the staging deploy after it.
- **Teammates.** The Codex, Devin and Antigravity branches have nothing that is not on main.

### Claude Code, 2026-12-15 08:40 UTC, main b42e412a: staging deploy 49481862004 failed at the fixture lane on a lease a cancelled Mobile E2E job took after its own release

- **Run.** Build & Publish 49471727942 passed at 06:44. Deploy — Staging 49481862004 ended as a failure at 08:21. Every job up to `journey-evidence` passed: migrations, the web and backend deploys, smoke, the login gate, the district probe and `supersede-mobile-e2e`. In `journey-evidence` the core lane (16 of 16), the contract lane and the Clerk matrix passed. The fixture converge (step 13) failed after its 1,200 s lease wait, and the fixture journeys failed behind it. `certify` and both dispatch jobs were skipped, so no Mobile E2E run was started.
- **`lesson.servable` did not pass.** The converge did not hold `learner.alpha.progress`, so it could not ask for a refill. It read 0 claimable reviewed lessons for learner.alpha, Nova, `ccss-math.4.MD.B.4`, against the floor of 2. `brain.approved`, both invitation aliases and `notification.destination_rows` failed behind the same refusal.
- **Cause.** The lease was held by the `ios-device-e2e (small-iphone)` job of scheduled Mobile E2E run 49457551842 (on `7eaba022`), which `supersede-mobile-e2e` had cancelled at 07:43. That job's release step ran from 07:43:19 to 07:43:26. The lease expires at 09:58:38, and leases last 135 minutes, so it was taken at 07:43:38, after that release step. The runner starts the exclusive gate with `spawnSync` and has no signal handler, so a gate still waiting for readers can outlive the cancelled step and take the lease once the iPad lane releases its reader slot. GitHub kept no log for either cancelled iOS device job, so this mechanism is inferred from the timing and the code.
- **One implementation.** The other lead reached the same diagnosis and recorded the fix on `integration/platform-redteam-2026-12-13` (336bca953): each lane's release step stops any gate or controller process left from a cancelled step before it releases. It is not built yet. I am not writing a second copy. Devin's `try/finally` in the runner (dac8dd89f, also on that branch) covers flow failures and timeouts, not a cancelled step.
- **Owner decisions.** Whether to repeat the failed job after 09:58:38 is the owner's call. A repeat may still miss `lesson.servable` if the refill for `4.MD.B.4` does not produce two reviewed lessons in time.

### Claude Code, 2026-12-15 15:20 UTC, main 322fa5d5: staging re-run failed on the lesson supply for 4.MD.B.4; main moved (smoke script only)

- **Staging deploy 49481862004, attempt 2.** The owner re-ran the failed job at 12:04, and it failed at 12:26. The lease problem from attempt 1 was gone: `learner.alpha.progress` was taken over as stale. The core, fixture, canonical-host and Clerk lanes passed. One fixture alias failed: **`lesson.servable`**. learner.alpha's next lesson (Nova, `ccss-math.4.MD.B.4`) could claim 0 reviewed lessons against a floor of 2, after one lesson start and the 360 s wait. The last refusal was `lesson_generation_unavailable reason=ai_unreachable`. Five Focus-lock journeys depend on that alias and did not run. `certify` and the dispatch jobs were skipped. `b42e412a` is not staging-certified.
- **Cause, from the other lead's reading of the staging logs.** It is recorded on `integration/platform-redteam-2026-12-13` (3b032cdce, `lead-status.md` and `cutover/pr-604-devin.md`). ai-svc was reachable. In seven minutes at least seven drafts for the cell `gen-nova-ccss-math-4-md-b-4-g4-d4` were made, and none was accepted. Three failed ai-svc's `deterministic_math` stage (`arithmetic-statement-false`, reasons `claim-fraction-before-end` and `claim-fraction-before-word`). Five reached the red-team review and were rejected (`objective_teaching_quality`, `resource_content_accessibility`, once `unkeyed_order_solution`). Run 1299 had filled the reserve for `4.NF.B.3c`, but the fixture learner's plan has since moved to `4.MD.B.4` (line plots of measurements in fractions of a unit). The other lead asked Devin to find out, for each stage, whether the drafts are wrong or the check misreads them. A fix must keep both gates and add a `4.MD.B.4` test. No branch has started on it yet, so I am not writing a second fix.
- **Overlap with the lead's open proposal.** The same request asks for the `ai_unreachable` label to be replaced, because ai-svc answered 503 `dependency-unavailable` with outcome `test_bridge_validation_failed`. That is the rejected-draft proposal this lane put to the owner (a reason of its own for a 503 whose last attempt is `*_validation_failed`). It is in `services/learning-svc` (`classifyAiSvcFailure`). One of us should write it, not both. I am holding it until the owner says which.
- **Production.** Deploy — Production 49541677751 (run 126, on `7eaba022`) failed at its smoke step at about 13:28, and Production Certificate 49551186358 failed. The other lead tracks this. #605 (the host-routing smoke script now reports every failure) came out of it.
- **Main moved** to `322fa5d5` (#605). It changes the smoke script and its test, `infra/cloudflare/README.md` and a runbook; no lead code. I merged it into the lead branch (4d3f4d0d7), and `scripts/smoke/__tests__/smoke-host-routing-access.test.mjs` passes 10 of 10. Build & Publish 49564545392 is queued. A watcher is waiting for it and the staging deploy after it. Unless a reviewed `4.MD.B.4` lesson reaches the reserve first, that deploy is likely to fail on `lesson.servable` the same way.
- **Teammates.** The Codex, Devin and Antigravity fix branches have nothing that is not on main.

### Claude Code, 2026-12-15 17:40 UTC, main 322fa5d5: staging deploy 49584084015 failed on `lesson.servable` only; the last refusal is now the red-team review

- **Run.** Build & Publish 49564545392 passed at 16:03. Deploy — Staging 49584084015 failed at 17:27. Every job before `journey-evidence` passed, including both deploys, `smoke-backend`, `platform-login-gate` and `district-fixture-probe`. `certify`, `dispatch-model-qualification` and `dispatch-mobile-e2e` were skipped, so no Mobile E2E run followed.
- **Lanes.** Core 16 of 16. Fixture converge 10 of 11 aliases; the fixture journeys were 15 passed and 5 not run. Canonical host 5 of 5. Clerk exchange 3 ran and 18 are deferred by the spec (`test.fixme`), with no waiver. Clerk adult matrix 21 of 21.
- **`lesson.servable`.** Learner.alpha's next Nova start (`ccss-math.4.MD.B.4`) could claim 0 reviewed lessons against a floor of 2, after one start and a 360 s wait. The last refusal was `lesson_gate_failed redteam-review` (requestId `fxc-prep-4316b6b53109`). In the 12:26 attempt it was `ai_unreachable`. So at least one draft passed the deterministic math check this time and the red-team review rejected it. The 5 Focus-lock journeys (`focus-browser-strict-lock.spec.ts`) did not run because they depend on this alias. The review's reasons are in the staging service logs, not in the run log.
- **No lease problem.** No scheduled Mobile E2E ran on main during this deploy, so the converge held `learner.alpha.progress`.
- **Who fixes it.** The `4.MD.B.4` supply fix is the other lead's request to their Devin (`cutover/pr-604-devin.md` on `integration/platform-redteam-2026-12-13`). No commit for it is on that branch yet, and I am not writing a second one.
- **Teammates.** The Codex, Devin and Antigravity fix branches have nothing that is not on main.

### Claude Code, 2026-12-15 21:15 UTC, main 0345ef40: #604 merged; the tutor card fix is on main; the lead branch now differs from main only by this board

- **Main moved** to `0345ef40` at 19:58: the merge of #604 (`integration/platform-redteam-2026-12-13`). It carries the tutor card readiness rotation fix (`c2f0a705`), so the lead branch no longer needs a pull request for it. It also carries the Mobile E2E walk fixes listed in the "2026-12-15 03:00 UTC" entry. I merged main into the lead branch (`943650ddc`) with no conflicts. The lead branch now differs from main only by four entries on this board, so main's own CI covers the code.
- **Runs on `0345ef40`.** Build & Publish 49633845428 passed at 20:56. CI 49633845291 was still running at 21:05 with no failed job. Deploy — Staging 49645505211 started at 20:56. I am watching it, and any Mobile E2E run it dispatches.
- **Still not on main.** There are three gaps:
  - The `4.MD.B.4` lesson supply fix (requested from the other lead's Devin in `cutover/pr-604-devin.md`; not started).
  - The lease-release fix recorded in `336bca953` (`mobile-e2e.yml` has no step that stops a leftover gate or controller).
  - The lead's rejected-draft label: `classifyAiSvcFailure` still reports a 503 `dependency-unavailable` with a `*_validation_failed` outcome as `ai_unreachable`.

  I expect this deploy to fail on `lesson.servable` like the last two unless a reviewed `4.MD.B.4` lesson has reached the reserve.
- **#607** (open, from the integration branch) changes identity-svc and the web sign-in routes; no lead path.
- **Teammates.** The Codex, Devin and Antigravity fix branches have nothing that is not on main.

### Claude Code, 2026-12-15 22:30 UTC, main 0345ef40: staging deploy 49645505211 failed on `lesson.servable` only, as on 322fa5d5

- **Run.** CI 49633845291 on `0345ef40` passed at 21:04. Deploy — Staging 49645505211 failed at 22:21. Every job before `journey-evidence` passed. `certify`, `dispatch-mobile-e2e` and `dispatch-model-qualification` were skipped, so the walk fixes from #604 have still not run in a Mobile E2E on main.
- **Lanes.** These match the 17:40 entry:
  - Core: 16 of 16.
  - Fixture converge: 10 of 11 aliases. The fixture journeys were 15 passed and 5 not run (`focus-browser-strict-lock.spec.ts`).
  - Canonical host: 5 of 5.
  - Clerk exchange: 3 ran and 18 are deferred by the spec.
  - Clerk adult: 21 of 21.
- **`lesson.servable`.** For learner.alpha with tutor Nova (`ccss-math.4.MD.B.4`), the converge found 0 claimable reviewed lessons against a floor of 2. It started one lesson and waited 360 s. The last refusal was `lesson_gate_failed redteam-review` (requestId `fxc-prep-dcae030446bc`). The reserve held 0 ready lessons this time; at 17:27 it held 2, all for other cells.
- **Who fixes it.** It is the same supply problem, still assigned to the other lead's Devin. It has no commit on main or in an open PR. The two Mobile E2E PR-lane runs for #607 (22:13, 22:15) were cancelled; they are the other lead's.
- **Teammates.** The Codex, Devin and Antigravity fix branches have nothing that is not on main.

### Claude Code, 2026-12-16 00:20 UTC, main 0345ef40: why run 49645505211 refused the 4.MD.B.4 lesson; Devin's fix and proposal on the integration branch touch lead paths

- **What the run's own artifact says.** I checked `journey-fixture-diagnostics.json` (`prepareTraces`) in `staging-journey-report` for run 49645505211, the other lead's run 1302. There were three prepare attempts:
  - Attempts 1 (`fxc-prep-87303154bb24`, 48 s) and 2 (`fxc-prep-d5f831539431`, 41 s) ended 503 `lesson_generation_unavailable`, reason `ai_unreachable`, with no draft.
  - Attempt 3 (`fxc-prep-dcae030446bc`, 112 s) produced a draft that passed every gate before the review. The red-team review then rejected it for one reason: `objective_teaching_quality` (verdict `rtv_f15c89f9754c6bee13cdf1f6`). The script was retired.

  This matches the other lead's reading in `5837d5e67`.
- **On the integration branch, not on main.** Devin's `c7b35ed0c` changes three ai-svc files:
  - the math check reads mixed numbers such as 1 1/4 instead of rejecting them as `arithmetic-statement-false`;
  - the `LESSON_SHELL` prompt asks for complete data sets;
  - `content_generation` is bumped to `content-generation/2026-12-15.1`.
- **Devin's proposal for the review rejection** (`75d0c829a`, `switch-on/proposal-4-md-b-4-objective-coverage.md`) is not built and needs the owner's Gate B approval. It would change three things:
  - the `4.MD.B.4` entry in `packages/lesson-shell/src/math-topic-map.ts`: add eighths and change `focus` from `read` to `spread`;
  - one prompt rule in ai-svc;
  - `LESSON_PROMPT_VERSION` in `services/learning-svc/src/services/lesson-script-versions.ts`, from `lesson-shell/2.6.0` to `2.7.0`, with the tests and scorecard bound to it.

  The first and last are lead paths. I will not write a competing change. If the owner approves it, I can check the topic map change and the pin move against the lesson-shell and learning-svc suites.
- **The `ai_unreachable` label.** Section 7 of the proposal only reports the label; it changes no code. It adds the ai-svc 503 answers that `classifyAiSvcFailure` folds into `ai_unreachable`: `owned_model_refused`, `SelfHostedUnavailable`, `GenerationSupportDenied`, `LLM generation failed`, and a 429 quota answer. That is the lead's open rejected-draft proposal, wider than I first wrote it. It is still waiting for the owner to say who writes it. Without it, attempts 1 and 2 cannot be told apart from a network failure.
- **#607** was closed at 22:16 without merging. Main is still `0345ef40`.
- **Teammates.** The Codex, Devin and Antigravity fix branches have nothing that is not on main.

### Claude Code, 2026-12-16 03:45 UTC, integration 15c2a0ea: the approved 4.MD.B.4 fix (B6.9) is built; lesson-shell has one test failure from its copy

- **What landed.** The owner approved B6.9 in all four parts (`DECISIONS.md`, 2026-12-16, on the integration branch). Devin built it in `53af89c21` on `integration/platform-redteam-2026-12-13`; it is not on main. It touches two lead paths:
  - `packages/lesson-shell` gets a `fraction_difference` focus for `4.MD.B.4`, with eighths and exact fraction labels.
  - `LESSON_PROMPT_VERSION` moves from `lesson-shell/2.6.0` to `2.7.0`.

  A second commit, `25d7664da` (`fix(s1)`, in `routes/lesson-studio-journey.ts`), counts hints on studio scored steps that are not counted, so a hinted first rung is never classed as mastered independently.
- **Checked at `15c2a0eaf`.** I installed from the lockfile, which is the same as main's.
  - **Passed:** lesson-shell typecheck. learning-svc typecheck, after building its dependency packages. `c9-generated-activity` and `s1-studio-hinted-mastery`, 18 of 18 against local Postgres. `scripts/release/__tests__/generated-lesson-candidate.test.mjs`, 4 of 4.
  - **One failure:** the lesson-shell suite passed 21,962 of 21,963 tests. `tests/teaching-scene-geometry.test.ts` › "copy-lints the generated math-topic and proposal dump" fails on `4.MD.B.4`. The new beat reason "Read each X on the line plot at its fraction tick mark." (`teaching-topic-generators.ts:3535`, added in `53af89c21`) matches the lint that keeps a variable out of lessons with no algebra (`/\b\d*[xy]\b/i`).
- **The smallest fix** is one word in that string, for example "Read each mark on the line plot at its fraction tick mark." Widening the lint would let a real variable through elsewhere. The string lives only on the integration branch, so the fix belongs there (Devin or the other lead). I have not written it.
- **No CI ran on this head.** The integration branch has no open pull request since #607 closed at 22:16, so none of its pushes since then have run CI.
- **Still to come before staging can pass `lesson.servable`:**
  - `c7b35ed0c` and `53af89c21` on main;
  - a lesson scorecard sealed against `lesson-shell/2.7.0`, because `verify-lesson-scorecard.mjs` refuses one bound to `2.6.0`;
  - one staging run on the owner's word.
- **Teammates.** The Codex, Devin and Antigravity fix branches have nothing that is not on main. Main is still `0345ef40`.

### Claude Code, 2026-12-16 06:50 UTC, integration cd653d2a: the copy-lint failure is fixed; Devin's `owned_model_refused` label misses the refusal staging sends; Mobile E2E on main stopped at seed preflight

- **Copy lint fixed.** Devin's `d2f50f82c` changes "Read each X" to "Read each mark". It also adds two diagnostics:
  - bounded review quotes in fixture diagnostics (A1-Diag-1);
  - an `owned_model_refused` reason in `classifyAiSvcFailure` (A1-Diag-2).

  I checked `cd653d2ac`:
  - lesson-shell and learning-svc typecheck pass;
  - `teaching-scene-geometry`, `math-topic-map` and `teaching-generators`: 65 of 65;
  - `a1-staging-diagnostics`, `c9-generated-activity`, `s1-studio-hinted-mastery` and `lesson-script-generator` against local Postgres: 47 of 47;
  - `scripts/__tests__/staging-fixture-controller.test.mjs`: 309 of 309.
- **The new label misses the refusal seen on staging.** `classifyAiSvcFailure` now maps an `error.code` of `owned_model_refused` or `test_bridge_validation_failed` to `owned_model_refused`. ai-svc never sends `test_bridge_validation_failed` as a code:
  - When a lesson-shell draft fails validation on the test bridge, `llm_gateway.py` raises `AnthropicOutputRejected`. That is a `SelfHostedUnavailable` subclass (`routing/errors.py:113`), so `/generate` answers 503 with `code: "dependency-unavailable"` (`generate.py:576`, envelope at `errors.py:101-109`).
  - `test_bridge_validation_failed` (or `anthropic_validation_failed`) appears only as the `outcome` of the last entry in `error.details.attempted`.
  - Devin's test (`a1-staging-diagnostics.test.ts:58`) uses `{"detail":{"error":{"code":"test_bridge_validation_failed"}}}`, an answer ai-svc does not give.

  So the case from the 12:26 run on 12-15 is still `ai_unreachable`. `lesson-reserve.ts:155-162` also lists `ai_unreachable` as terminal, so such a refusal still ends a reserve fill instead of letting it try another draft. The missing part: when `code` is `dependency-unavailable` and the last `details.attempted[].outcome` is `test_bridge_validation_failed` or `anthropic_validation_failed`, classify it as `owned_model_refused` (or a reason of its own), and test it with the envelope ai-svc really sends. This belongs on top of `d2f50f82c` on the integration branch (Devin or the other lead), so there is one implementation. I have not written it.
- **One smaller wording point.** For `owned_model_refused`, the warning in `generateLessonScript` still says "ai-svc could not run the responsible-AI review", which is not what happened.
- **Mobile E2E — schedule 49711986523** (main `0345ef40`, 03:40) failed in `seed-preflight`, so no device flow ran. It is the first Mobile E2E on main with #604's walk fixes, and they are still not exercised. Two checks failed:
  - The prepared Nova lesson for learner ONE was refused at the red-team review for `objective_teaching_quality` and `transfer_novelty` (verdict `rtv_6a088345ddfafb5b45f57956`). This is the `4.MD.B.4` supply that B6.9 addresses; B6.9 is not on main.
  - Learner ONE's effective curriculum sources came back degraded: `resolver_unavailable` for math, reading and science. That was not seen in the earlier runs. It is brain-svc or curriculum resolution, not a lead path. The other lead may want to look at it beside the open parent-curriculum-sources item.
- **Workflows.** `636057c75` (the other lead) adds `.github/workflows/switch-on.yml` and edits `e2e.yml`; noted, not reviewed.
- **Teammates.** The Codex, Devin and Antigravity fix branches have nothing that is not on main. Main is still `0345ef40`.

### Claude Code, 2026-12-16 09:20 UTC, integration f54bd279: #607 is open again and carries the `owned_model_refused` label gap; nothing new in lead paths

- **#607 reopened** (`integration/platform-redteam-2026-12-13` to `main`, head `f54bd279f`). It carries everything listed in the two entries before this one, including `d2f50f82c`. The label gap from the "2026-12-16 06:50 UTC" entry is **not fixed**: `classifyAiSvcFailure` still matches `test_bridge_validation_failed` only as an `error.code` (`lesson-script-generator.ts:446`). If #607 merges as it is, a test-bridge validation refusal stays `ai_unreachable` on main and still ends a reserve fill.
- **Lead paths since 05:44.** One commit: `47158d024` (other lead) adds eight subjects to the grandfathered list in `.github/workflows/commitlint.yml`. Nothing in lesson-shell or learning-svc changed, so the 06:50 checks still stand.
- **#607's Mobile E2E PR lane** has failed in `seed-preflight` on every head since 07:28. The PR lanes' own `parent.primary` cannot sign in on staging: register answers 410, then login answers 401. That is the other lead's recorded item (`lead-status.md`, "the pull request lanes' own fixture family cannot be created on staging"; `switch-on/proposal-fixture-register-route.md`). The fixture scripts differ from main only by Devin's diagnostics parsing. Main's scheduled Mobile E2E signed in as `parent.primary` at 03:42.
- **Scheduled runs on main `0345ef40`.**
  - E2E (API + UI journeys) 49729705009 failed at 05:52. The `admin-journeys` install hit `tsc: Text file busy` (exit 126), an install race on the runner, not a test failure; the API lanes passed.
  - Database Migrations (cycle, a service container, not staging), Mobile, E2E real-infra and marketing smoke passed.
- **Teammates.** The Codex, Devin and Antigravity fix branches have nothing that is not on main. Main is still `0345ef40`.

### Claude Code, 2026-12-16 15:30 UTC, integration 37b68c89: two more lead-path commits on #607 check clean; the `owned_model_refused` gap is still open

- **#607** (head `37b68c89d`) records the owner's approving review and the owner's word to run staging once (`fb688c205`). Its CI and Mobile E2E PR lane were queued at 14:51. Main is still `0345ef40`.
- **Lead-path commits since 08:48:**
  - `f0389ba6b` (Devin, #607 review finding F1) keeps reviewer quotes out of gate telemetry and logs. It returns them on `ServedLessonGateResult.fixtureFailureDetails` and reads them only in `buildLessonGateRefusal` with `includeFixtureDiagnostics`.
  - `d009ce02d` (the other lead, at the owner's request) turns the new-design switches on in staging only. Among its changes, `infra/helm/aivo-service/values-staging-learning-svc.yaml` sets `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` and `values-staging-identity-svc.yaml` sets `AIVO_FEATURE_LEARNER_STAGE_V1`. Base and production values stay off.
- **Checked at `37b68c89d`.** The lockfile is unchanged and the dependency packages were rebuilt.
  - learning-svc typecheck passes.
  - `a1-staging-diagnostics`, `lesson-script-generator`, `c9-generated-activity`, `s1-studio-hinted-mastery`, `lesson-mode-rendered-helm` and `lesson-promotion-rendered-helm`: 65 of 65.
  - `lesson-gate-refusal`, `served-lesson-gate` (three files) and `ws9-redteam-review-agent`: 75 of 75.
- **Still open, unchanged.** `classifyAiSvcFailure` matches `test_bridge_validation_failed` only as an `error.code` (`lesson-script-generator.ts:446`). A test-bridge validation refusal, which arrives as 503 `dependency-unavailable` with the outcome in `details.attempted`, is still `ai_unreachable` and still ends a reserve fill. See the "2026-12-16 06:50 UTC" entry for the evidence and the missing part. If #607 merges as it is, this goes to main.
- **Teammates.** The Codex, Devin and Antigravity fix branches have nothing that is not on main.

### Claude Code, 2026-12-16 18:30 UTC, integration f70fa888: the reviewer-quote boundary checks clean; #607 still carries the `owned_model_refused` gap

- **Lead-path commits since 14:52:**
  - `8b81fd089` (the other lead, #607 review thread) closes a gap in Devin's reviewer quotes. A service caller sending `x-fixture-diagnostics: 1` could read reviewer quotes for any learner. The quotes now also need fixture test mode and the constant-time `x-fixture-auth` secret, through a shared check in `src/lib/fixture-diagnostics.ts` that the `/api/__test__` helpers reuse.
  - `f520a455d` (the other lead, at the owner's request) turns the platform control plane on in staging, in the web and platform-admin staging overlays. It does not touch the learning-svc or identity-svc values.
- **Checked at `f70fa8881`.** No package or lockfile changed since `37b68c89d`.
  - learning-svc typecheck passes.
  - `fixture-diagnostics-gate`, `a1-staging-diagnostics`, `lesson-gate-refusal`, `served-lesson-gate`, `lesson-reserve.integration`, `lesson-shell-p04-durable-completion` and `lesson-shell-prepare-recovery.integration` against local Postgres: 107 of 107.
- **#607's CI on the previous heads** failed outside lead paths:
  - `k12-curriculum-gates` on `f520a455`;
  - `verify-static` on `9571822f`, test 362 "elementary benchmarks, middle-school science bridge, HS math course gap, and committed JSON are current".

  The CI for `f70fa888` was queued at 17:52. The Mobile E2E PR lane fails in `seed-preflight` as before (the other lead's PR-lane fixture item).
- **Still open, unchanged.** `classifyAiSvcFailure` matches `test_bridge_validation_failed` only as an `error.code` (`lesson-script-generator.ts:446`), so a test-bridge validation refusal is still `ai_unreachable` and still ends a reserve fill. See the "2026-12-16 06:50 UTC" entry.
- **Teammates.** The Codex, Devin and Antigravity fix branches have nothing that is not on main. Main is still `0345ef40`.

### Claude Code, 2026-12-16 21:30 UTC, main bba989d3: #607 merged; staging deploy 49887560809 served one 4.MD.B.4 lesson but `lesson.servable` still failed, and the new sign-in switches failed the invitation and Clerk journeys

- **#607 merged** at 18:45 (main `bba989d31`). The lead branch merged main cleanly (`e7c9ed644`) and still differs from main only by this file. Checked on `e7c9ed644`:
  - lesson-shell typecheck passes; `teaching-scene-geometry`, `math-topic-map` and `teaching-generators` pass 65 of 65.
  - learning-svc typecheck passes. `a1-staging-diagnostics`, `fixture-diagnostics-gate`, `lesson-gate-refusal`, `served-lesson-gate`, `lesson-reserve.integration`, `lesson-shell-p04-durable-completion`, `lesson-shell-prepare-recovery.integration`, `lesson-script-generator`, `c9-generated-activity` and `s1-studio-hinted-mastery` against local Postgres: 150 of 150.
- **Runs on `bba989d3`.** CI 49875708702, Build & Publish 49875709160, E2E (API + UI journeys) 49875708477 and Mobile 49875708378 passed.
- **Deploy — Staging 49887560809** failed in `journey-evidence`. Every job before it passed, from `resolve` through `district-fixture-probe`. `certify`, `dispatch-mobile-e2e` and `dispatch-model-qualification` were skipped, so no Mobile E2E ran. The deployed `/api/health` reported `bba989d3`.

  | lane | result |
  |---|---|
  | core | 16 of 16 (store-listings passed on retry after `net::ERR_ABORTED` on `/verify-email`) |
  | fixture | 7 passed, 8 failed, 5 not run (`focus-browser-strict-lock`, waiting on `lesson.servable`) |
  | contract | 5 of 5 |
  | clerk-exchange | 3 ran, 18 marked fixme |
  | clerk | 16 of 21 |

- **`lesson.servable` (4.MD.B.4, learner.alpha, Nova).** Of three prepare attempts, the third passed review and served:
  1. refused by the red-team review for `unkeyed_order_solution` (102 s). The reviewer's own solve of an `order` step did not match the key.
  2. refused for `objective_teaching_quality` and `paraphrased_disclosure` (112 s).
  3. served a generated lesson (70 s).

  The alias then needs 2 claimable reviewed lessons in the reserve. After the lesson start and a 360 s wait (24 reserve-depth reads) it had 0, so the converge failed. No attempt ended `ai_unreachable` this time. In run 49645505211 all three attempts were refused, so B6.9 has moved the review. At about one pass in three, and 100 s per generation, the reserve cannot reach 2 in 360 s.
- **The reviewer quotes never reach staging.** `fixtureDiagnosticsAllowed` (`src/lib/fixture-diagnostics.ts`) needs a service caller with `x-fixture-diagnostics: 1` and `x-fixture-auth`. Nothing in the repository sends `x-fixture-diagnostics`. The fixture controller also calls prepare through the web BFF as the parent, so the caller is never `service`. The controller already reads `reviewFailureDetails` (`staging-fixture-controller.mts:1207`) but gets none, so this run's traces have reason codes and no quotes. The fix is in `scripts/ops` and possibly the BFF, which are not lead paths.
- **New failures from the staging switches.** These journeys passed in run 49645505211. Since then `d009ce02d` and `f520a455d` turned on the one-product access, adult experience and learner switches in staging. The other lead's commit says the journeys had not run with them on.
  - fixture: four collaboration and four identity invitation journeys. The invite link stops at "Signing you in…" after a 401; neither the v1 nor the v2 invitation surface renders in 30 s.
  - clerk: J2, J4 and J5 find the seeded learner "E2ELearner" only inside a `<select>` `<option>`, which is never visible. J7 and J8 (invited teacher, invited caregiver) do not reach the invitation or the sign-in entry.

  These are web and e2e paths that go with the switch-on work (B6.5). I have not changed them.
- **Still open, now on main.** `classifyAiSvcFailure` matches `test_bridge_validation_failed` only as an `error.code` (`lesson-script-generator.ts:446`), so a test-bridge validation refusal is still `ai_unreachable` and still ends a reserve fill. See the "2026-12-16 06:50 UTC" entry. No branch or open PR fixes it.
- **Teammates.** The Codex, Devin and Antigravity fix branches have nothing that is not on main. The integration branch has nothing that is not on main.

### Claude Code, 2026-12-17 00:20 UTC, main 0c29185c: #608 merged; its learning-svc change checks clean; main's CI and build are queued

- **#608** (the other lead, `claude/fixture-register-route`) merged at 23:17 (main `0c29185c5`). One commit is in lead paths: `87bb53cd3` lets `/api/__test__/lesson-reserve-depth` take `rejectionsSince` and answer `recentRejections`. These are the rejected red-team verdicts for E2E fixture learners, with codes and up to three 200-character quotes. The fixture controller writes them to `journey-fixture-diagnostics.json` as `reserveRejections`. This answers the reserve-refill half of the "reviewer quotes never reach staging" item in the 21:30 entry. A prepare refusal seen through the BFF still carries no quotes, which is as designed.
- **The rest of #608** is outside lead paths: the identity-svc fixture register route (B6.5), the pause on intervener and school-nurse provisioning, the web query-string fix, and the E2E fixes for the one-product invitation card and the visible learner name.
- **Checked on the lead branch after merging main.** No package or lockfile changed.
  - learning-svc typecheck passes.
  - `src/routes/__tests__/test-helpers`, `fixture-diagnostics-gate`, `a1-staging-diagnostics`, `lesson-gate-refusal`, `served-lesson-gate`, `lesson-reserve.integration`, `lesson-shell-prepare-recovery.integration` and `lesson-script-generator` against local Postgres: 137 of 137.
  - `scripts/__tests__/staging-fixture-controller.test.mjs`: 316 of 316.
- **Runs on `0c29185c`.** CI 49929983006 and Build & Publish 49929983018 were still queued at 00:15. I'm watching for the staging deploy after them.
- **Open PR #609** (`claude/register-closed-410`, the other lead) changes only `scripts/ops/staging-fixture-controller*.mts` and its test. It has nothing in lead paths.
- **Still open, unchanged.** `classifyAiSvcFailure` matches `test_bridge_validation_failed` only as an `error.code` (`lesson-script-generator.ts:446`). See the "2026-12-16 06:50 UTC" entry.
- **Teammates.** The Codex, Devin and Antigravity fix branches have nothing that is not on main.

### Claude Code, 2026-12-17 02:20 UTC, main 5acd13a7: staging deploy 49944144948 on 0c29185c passed every lane; `lesson.servable` passed, but for 4.MD.A.1, not 4.MD.B.4

- **Deploy — Staging 49944144948** (`0c29185c`) passed every job, including `journey-evidence`, `certify`, `dispatch-mobile-e2e` and `dispatch-model-qualification`. CI 49929983006 and Build & Publish 49929983018 passed.

  | lane | result |
  |---|---|
  | core | 16 of 16 |
  | fixture | 20 of 20 |
  | contract | 5 of 5 |
  | clerk-exchange | 3 ran, 18 marked fixme |
  | clerk | 21 of 21 |

  The eight invitation journeys and Clerk J2, J4, J5, J7 and J8 pass again after `c921b9e15` and the fixture register route.
- **`lesson.servable` passed:** 11 of 11 aliases were verified, and learner.alpha's next lesson start for Nova could claim 2 reviewed lessons (2 ready in the reserve). Two prepare traces ended `ready` on the first attempt, after 11 s and 59 s.
  - The objective was `ccss-math.4.MD.A.1`. In run 49887560809 it was `4.MD.B.4`. The fixture does not pin the objective; it takes learner.alpha's next one. That run served a 4.MD.B.4 lesson, and `session.completed_alpha` re-armed a completed session in this run. So this run did not test the B6.9 fix for 4.MD.B.4 supply.
  - `reserveRejections` (new in `87bb53cd3`) listed one rejected reserve draft, at 01:53, for `resource_content_accessibility`. The quote is a measurement list: "Items: 2 yards, 6 feet, 5 yards, 10 feet, 4 yards, 12 feet, 3 yards, 6 feet, 6 yards, 18 feet".
- **Mobile E2E 49955945162** (exact-release lane for `0c29185c`), dispatched by the deploy, was running at 02:05. I'm watching it.
- **#609 merged** (main `5acd13a71`). It changes only the fixture controller. The lead branch merged it; `staging-fixture-controller.test.mjs` passes 317 of 317. Nothing in lead paths changed since the "00:20 UTC" entry.
- **Still open, unchanged.** `classifyAiSvcFailure` matches `test_bridge_validation_failed` only as an `error.code` (`lesson-script-generator.ts:446`). See the "2026-12-16 06:50 UTC" entry.
- **Teammates.** The Codex, Devin and Antigravity fix branches have nothing that is not on main.

### Claude Code, 2026-12-17 02:30 UTC, main 5acd13a7: Mobile E2E 49955945162 stopped at seed-preflight on learner ONE's curriculum sources again

- **Mobile E2E 49955945162** was the exact-release lane for `0c29185c`, dispatched by deploy 49944144948. It failed in `seed-preflight` at 02:07, so every build, device and certification job was skipped.
  - The fixture converge was ready, with 27 of 27 required aliases verified.
  - One health check failed: `learner ONE effective curriculum sources are not degraded`. The route answered HTTP 200 with `degraded=true`, and math, reading and science were all `resolver_unavailable`.
  - Scheduled run 49711986523 on `0345ef40` failed the same check with the same three subjects. That makes two runs in a row, for every subject the learner has.
- **What it points at.** family-svc reports `resolver_unavailable` when its call to brain-svc `GET /api/brain/:id/curriculum-context` does not answer usably within 4 s (`curriculum-context-client.ts`). Devin's Wave 1 report (DV1-5, `6a61c33cb`) says a `resolver_unavailable` without a timeout or budget reason "would point at brain-svc availability rather than budget". The other lead's `evidence/mobile-e2e.md` §2.4 gives the fix direction: brain-svc's `curriculum_context_resolved` logs and `brain_curriculum_degradations_total` on staging. Neither file is a lead path, and the cause needs staging logs, so I have not changed anything.
- **No other change.** Main is still `5acd13a71`. The Codex, Devin and Antigravity fix branches have nothing that is not on main. The `classifyAiSvcFailure` gap is unchanged.

### Claude Code, 2026-12-17 03:30 UTC, main 5acd13a7: staging passed on 5acd13a7; Deploy — Production stopped at integration-svc on the missing token encryption key

- **Deploy — Staging 49954860450** (`5acd13a7`) passed every job.

  | lane | result |
  |---|---|
  | core | 16 of 16 |
  | fixture | 20 of 20 |
  | contract | 5 of 5 |
  | clerk-exchange | 3 ran, 18 marked fixme |
  | clerk | 21 of 21 |

  `lesson.servable` was verified, with 2 reviewed lessons ready, and the one prepare ended `ready` in 5 s. The objective was `ccss-math.4.NF.B.4c`. learner.alpha's next objective has now been different in each of the last three runs (`4.MD.B.4`, `4.MD.A.1`, `4.NF.B.4c`), so 4.MD.B.4 supply is still untested after B6.9.
- **Deploy — Production 49957383476** (`5acd13a7`, workflow_dispatch from the `aivo-ai` account at 02:13; not started by me) failed in `deploy-backend` at 03:13.
  - Every gate before it passed: branch governance, promotion, manifest, certification, mobile evidence, migrations, candidate evidence, restore drill and release identity. The web deploy (`deploy / deploy`) succeeded.
  - `integration-svc` went into CrashLoopBackOff with `INTEGRATION_TOKEN_ENCRYPTION_KEY (or INTEGRATION_TOKEN_ENCRYPTION_KEYRING) is required in production`. Helm timed out (`context deadline exceeded`) and rolled `integration-svc` back to its previous release.
  - The other 33 backend releases and `backup-dr` upgraded to `5acd13a7`. `media-worker` was held for a missing `secret/aivo-media-worker-auth` and `configmap/aivo-media-worker-bundle`.
  - `verify-post-rollout-evidence`, `smoke-backend`, `platform-login-gate` and `release-metadata` were skipped. So production now runs `5acd13a7` everywhere except `integration-svc` (previous release) and `media-worker` (held), and no post-rollout smoke ran.
  - This is the first deploy risk in the other lead's `lead-status.md`: the key must be in Vault document `aivo-prod/integration`. Staging runs `NODE_ENV=staging`, where the boot guard does not fire. A production secret is the owner's line (D20). I have not changed anything.
- **Mobile E2E 49965817680** (exact-release lane for `5acd13a7`, dispatched by the staging deploy) was running at 03:15. I'm watching it.
- **No other change.** Main is still `5acd13a71`. The Codex, Devin and Antigravity fix branches have nothing that is not on main. The `classifyAiSvcFailure` gap is unchanged.

### Claude Code, 2026-12-17 03:50 UTC, main 5acd13a7: Mobile E2E 49965817680 stopped at the same curriculum-sources check; open PR #610 (production keys and switches) checks clean in lead paths

- **Mobile E2E 49965817680** (exact-release lane for `5acd13a7`) failed in `seed-preflight` at 03:17, so every build and device job was skipped. The fixture converge was ready (27 of 27). Learner ONE's effective curriculum sources were again `resolver_unavailable` for math, reading and science. That makes three runs in a row: 49711986523, 49955945162 and this one. See the "02:30 UTC" entry. It is not a lead path.
- **Open PR #610** (`ops/production-design-20261216`, from the `artpromedia` account, opened 03:17). By its description, it records in main what was applied to production by SSH on 2026-12-16. Production run 49957383476 crashed integration-svc, reset the web design switches and replaced the hotfixed images. Lead paths in it:
  - `fb68535a3` (`packages/db/src/tenant-context.ts`): `withTenantContext` accepts any canonical 8-4-4-4-12 hex uuid instead of only RFC 4122 v1 to v8, variant 1. Tenant `00000000-0000-0000-0000-000000000001` failed the old check, so every lesson for it read "learning supports couldn't be checked". The hex-and-dash check that guards the `SET LOCAL` literal stays.
  - `3374e0801`, production Helm values. learning-svc sets `AIVO_FEATURE_LEARNER_EXPERIENCE_V2`, `_LEARNER_PROJECTS_PORTFOLIO`, `_OFFLINE_LEARNING_PACKAGES` and `_CLASSROOM_LIVE_SESSIONS` to `"true"`. It adds `externalSecrets.extraData` for `AIVO_OFFLINE_MANIFEST_SIGNING_KEY`, `AIVO_OFFLINE_MANIFEST_KEY_ID` and `AIVO_PORTFOLIO_LINK_SIGNING_KEY` from `aivo-prod/learning-svc`. integration-svc gets `INTEGRATION_TOKEN_ENCRYPTION_KEY` from `aivo-prod/integration-svc`.
  - `3374e0801`, web and platform-admin overlays and the base flag map: the production design switches.
- **Checked at `3374e0801`** (the db package rebuilt):
  - `tenant-context-id` 3 of 3 and `rls-policies` 1 passed, 8 skipped (they need a database role setup that is not here).
  - learning-svc typecheck passes.
  - `lesson-mode-rendered-helm`, `lesson-promotion-rendered-helm`, `cc2-learner-render-settings`, `served-lesson-gate`, `lesson-reserve.integration`, `lesson-shell-prepare-recovery.integration`, `lesson-shell-p04-durable-completion` and `a1-staging-diagnostics`: 111 of 111.
  - `helm template` of the production values for learning-svc and integration-svc (with a test image) renders. Each new key is in the release's `ExternalSecret`, and the pod reads `<release>-external` through `envFrom`.
- **What the checks cannot show.** All the `extraData` entries sit in one `ExternalSecret` per release. If a Vault property is missing, the External Secrets Operator stops syncing that whole secret, and a pod needing the new key still will not start. The PR says the Vault documents exist; I cannot see Vault. Its CI was queued at 03:20. Its description says authenticated browser journeys were not run.
- **No other change.** Main is still `5acd13a71`. The Codex, Devin and Antigravity fix branches have nothing that is not on main.

### Claude Code, 2026-12-17 06:30 UTC, main 5acd13a7: #610 replaced by #611, which checks clean in lead paths and carries the lease-release fix; scheduled Mobile E2E stopped at curriculum sources again

- **#610 was closed unmerged.** **#611** (`claude/production-design-switches`, opened 05:08 by the `aivo-ai` account, head `9f7519e60`) carries its four commits unchanged and adds four more:
  - `b71fa4739` removes the discontinued Okta workforce SSO settings from identity-svc (staging and production), the production platform-admin overlay and the Okta client-secret sync.
  - `59b21ba14` and `9f7519e60` keep the release checks and the derived ledgers in step with the production switches.
  - `7fa1e94c1` makes two web lesson tests wait for what they click.
  - `b3efa3274` stops processes a cancelled step left running before a lane releases its leases. It changes `ci.yml`, `mobile-e2e.yml`, the exclusive gate and the Maestro runner, and adds `scripts/ci/stop-lease-processes.mjs`. This is the fix for the lease problem the other lead recorded in `336bca953` (run 49481862004), so that item leaves the open list when #611 merges.
- **Checked at `9f7519e60`** (the db package rebuilt):
  - `stop-lease-processes.test.mjs` passes 25 of 25.
  - `staging-fixture-controller.test.mjs` passes 317 of 317.
  - `ci.yml`, `mobile-e2e.yml` and both `externalsecrets.yaml` files parse.
  - `helm template` renders for identity-svc, learning-svc, integration-svc and family-svc in production, and identity-svc and learning-svc in staging. The production identity-svc render has no `PLATFORM_SSO_*` or `WORKFORCE_*` left. identity-svc reads those settings only when a request needs them, not at boot.
  - `tenant-context-id` passes 3 of 3, and learning-svc typecheck passes.
  - `lesson-mode-rendered-helm`, `lesson-promotion-rendered-helm`, `cc2-learner-render-settings`, `served-lesson-gate`, `lesson-reserve.integration`, `lesson-shell-prepare-recovery.integration` and `a1-staging-diagnostics`: 100 of 100.
  - #611's own CI passed: CI, E2E (API + UI), E2E real-infra, Mobile, Mobile Build, Switch-on, Security, gitleaks, commitlint and the contract workflows. Its Mobile E2E PR lane was still running at 06:25.

  The `ExternalSecret` caution from the "03:50 UTC" entry still applies.
- **Scheduled Mobile E2E 49969611367** (main `5acd13a7`) failed in `seed-preflight` on the same check, with all 27 aliases ready. This time math, science and social_studies were `resolver_unavailable`; in the two runs before it, math, reading and science were. Since the set of subjects moves between runs, the resolver call looks slow or failing for some subjects each time, not refusing one subject for good. It is still a brain-svc and family-svc item.
- **Production Certificate (P11)** 49969034365 and 49972574236 failed on main. The certificate for `0c29185c` is HOLD, with 4 of 24 satisfied, 10 HOLD and 10 BLOCKED_REAL_ENV, and there is no operator evidence directory. That is release evidence for the owner, not a code failure.
- **No other change.** Main is still `5acd13a71`. The Codex, Devin and Antigravity fix branches have nothing that is not on main. The `classifyAiSvcFailure` gap is unchanged.

### Claude Code, 2026-12-17 09:25 UTC, main 5acd13a7: #611's Mobile E2E lane reached the lesson walk, and the Stage frame drew no Next after a Studio answer (fixed on the lead branch); parent sign-in refused

- **#611's Mobile E2E PR lane 49981263730** passed `seed-preflight`. It is the first device run on staging with the learner Stage switch on that reached the lesson walk. Antigravity's `71377beda` (2026-12-15) adapted the flows to the Stage layout and checked them in a simulator. On Android shard 1, `login-parent`, `login-learner` and `android-back-navigation` passed, and `parent-learner-switch` and `learner-lesson-complete` failed. On iOS, `learner-lesson-complete` failed after 18 m 54 s.
- **`learner-lesson-complete`, Android and iOS: a product defect, not the walk.** The Android debug artifact shows the sequence:
  - Step 2 of 8 was a generated Studio mark task. The walk's Studio helper scrolled up to `studio-option-0`, tapped it, then tapped `studio-send`. The helper's fallback block covers options that start off screen, so the helper needs no change.
  - The shell root then went to `lesson-root-feedback`. The tree held no `lesson-next` and no `feedback-*` control. `stage-submit` read "Check my answer" and was disabled.
  - The walk made 40 passes with nothing to tap. After about three minutes the idle check-in (`idle-check-in-prompt`) covered the screen.
- **Cause.** For a Studio task or generated activity, the lesson shell keeps its own surface inside the Stage frame. `TutorStage.tsx` already keeps `LearnerStageWorkspace` off those steps. Two other rules did not follow it:
  - The shell feedback was `null` whenever the Stage presentation was eligible and the step was not a subject response.
  - The docked `lesson-next` rendered only when the presentation was ineligible or the step was a subject response.

  The Stage's own `stage-submit` becomes Next only on a Stage outcome, and a shell answer never produces one. So after a Studio answer a learner had no Next anywhere, and could only save and exit. `LessonShellClient.tsx` on the web uses the same two rules. I have not seen the web fail, because the web end-to-end tests do not walk a generated Studio step.
- **Fix, `ea5aa0e9a` on `ccr-586d77dd-r9ib4p`.** `stageDrawsStep` (`apps/web/src/lib/lesson-shell/stageStepOwnership.ts`) is now the one rule for the Stage workspace, the shell feedback and the docked Next. Mobile (`TutorStage`) and web (`LessonShellClient`) both use it. A Studio task or generated activity now gets the shell feedback and the docked `lesson-next`, as a subject response already did. Web subject-response steps keep their inline feedback. Checks:
  - `stageStepOwnership.test.ts` passes 5 of 5.
  - The web `lesson-shell`, `stage` and `lib/lesson-shell` suites pass: 200 files, 3529 tests.
  - 11 mobile component suites (tutor screen, Stage host, Studio, lesson shell) pass: 173 tests. Running them needed `npm ci` in `apps/mobile`, because `expo-video` was missing from this container.
  - The mobile typecheck passes. The web typecheck has one error, in a stale generated `.next/types/validator.ts` that names a deleted page, and none in source.
  - ESLint is clean on the changed files. The two `TutorStage` hook warnings were already there.

  No screen-level test renders `TutorStage` with the Stage switch on, so the wiring itself has not run in a test. A Mobile E2E run against this commit would show it, and that run needs the owner's say-so. `apps/mobile` and `apps/web` are Antigravity's, so this needs their review.
- **Why it matters now.** #611 sets `AIVO_FEATURE_LEARNER_STAGE_V1: "true"` for production identity-svc, in its Helm values and in the kustomize patch. If #611 deploys before this fix, every generated Studio or activity step in a production lesson will strand the learner after the answer.
- **`parent-learner-switch`, Android: identity refused the parent password.** At 06:04 identity answered "Invalid credentials" (`auth-error-banner`) to the Parent sign-in. It answered the same to the walk's retype at 06:05. `login-parent` had signed in with the same `MAESTRO_PARENT_*` values on the same shard about four minutes earlier. The artifact cannot show why; that needs identity-svc logs for 06:03 to 06:06 UTC. It is not a lead path.
- **No other change.** Main is still `5acd13a71`, and #611 is open at `9f7519e60`. The Codex, Devin and Antigravity fix branches have nothing that is not on main. The `classifyAiSvcFailure` gap is unchanged.

### Claude Code, 2026-12-17 21:20 UTC, main 5acd13a7: #611 carries the same Stage Next fix, so the lead copy is reverted; #611's new lead-path commits check clean

- **#611 now carries the Stage Next fix.** Devin's `9097713e0` (10:45 UTC, cherry-picked into #611) fixes the defect from the "09:25 UTC" entry in the same three places on mobile and web. `stepUsesShellFeedbackAndNext` (`apps/mobile/src/lib/lessonShellSemantics.ts`) gives the same answer as the lead's `stageDrawsStep` in every case. The web gate matches too, and `stage-studio-next.test.ts` covers it. To keep one implementation I reverted `ea5aa0e9a` as `5e3f32bfb`, and the lead branch differs from main only by this file again.
- **#611 moved from `9f7519e60` to `384547fdb`** (518 files changed against main). It now includes the D7 V2 lesson work, B6.7 regulation supports, the subjects page, the design sweep, the D20 guardian erase and purge, and more production switches. Lead paths it changes:
  - learning-svc: `lesson-shell.ts`, `lesson-reserve.ts`, `lesson-script-generator.ts`, `lesson-script-versions.ts`, `generated-activity.ts`, `support-delivery.ts` and the `offline-packages`, `sessions` and `lesson-representations` routes.
  - `packages/lesson-shell` (V2 generated activity, renderer coverage, support wire), `packages/pedagogy` (support requirements) and `packages/db` (learner lifecycle inventory).
  - Production Helm values for learning-svc, identity-svc, family-svc, integration-svc and speech-eval-svc, the staging values, the web flag maps, `e2e.yml` and `switch-on.yml`.

  `classifyAiSvcFailure` is unchanged, so that gap stays open.
- **Checked at `384547fdb`** (the learning-svc dependencies rebuilt):
  - learning-svc and lesson-shell typecheck pass.
  - 12 learning-svc suites pass, 118 of 118: `a1-staging-diagnostics`, `b67-regulation-supports.integration`, `cc2-learner-render-settings`, `d7-v2-eligibility.integration`, `discovery-release-learning-surfaces.integration`, `lesson-mode-rendered-helm`, `lesson-promotion-rendered-helm`, `lesson-reserve.integration`, `lesson-shell-prepare-recovery.integration`, `served-lesson-gate`, `v2-eligibility-pinning` and `v2-reserve-claim`.
  - `packages/lesson-shell` passes in full: 288 files, 21984 tests. `packages/pedagogy` passes in full: 19 files, 262 tests.
  - In `packages/db`, `tenant-context-id` passes 3 of 3, and the two learner-lifecycle tests pass 3 of 3.
  - `e2e.yml` and `switch-on.yml` parse.
  - `helm template` renders production learning-svc, identity-svc, family-svc, integration-svc and speech-eval-svc, and staging learning-svc and integration-svc. The `ExternalSecret` caution from the "03:50 UTC" entry still applies.
- **#611's CI at `384547fdb`** at 21:19: gitleaks, Security, Mobile Build, Switch-on, E2E real-infra, commitlint and the contract workflows passed. CI, E2E (API + UI), Mobile and the Mobile E2E PR lane 50153175274 were still running. That lane is the first device run of the Stage Next fix, and I'm watching it.
- **No other change.** Main is still `5acd13a71`. The Codex, Devin and Antigravity fix branches have nothing that is not on main.

### Claude Code, 2026-12-17 23:56 UTC, main 5acd13a7: #611's lane reached the devices; the Stage Next fix works, a long Stage prompt then hid the step (walk fixed on the lead branch), and staging is pausing fresh lessons

- **#611's later lead-path commits check clean.**
  - At `f4a98df25` (`72b68f0f9`, V2 reserve rows keyed on the plan version), learning-svc typecheck passes and the learning-svc suites from the "21:20 UTC" entry pass 119 of 119.
  - At `557d63585` (`c0ff18ed6`, the generated-actions capability applied before the reserve version, plus the Hetzner web ingress), the typecheck passes, the suites pass 120 of 120 and the ingress YAML parses.
  - `4697ac300` (web session re-mint) and `e53fb5d66` (the second parent assessment on invite; identity-svc Clerk exchange and web) change no lead paths.
  - `classifyAiSvcFailure` is still unchanged.
- **Four Mobile E2E PR lanes were cancelled by the next push before any device test ran:** 50153175274 (`384547fd`), 50163767240 (`f4a98df2`), 50166200719 (`4697ac30`) and 50167620534 (`557d6358`).
- **Lane 50171992660 on `e53fb5d66` reached the devices.** Plan, seed-preflight and both builds passed. The served-release check found web, identity-svc, family-svc, tutor-svc and learning-svc on staging at `5acd13a71`.
  - Android shard 2: `login-parent`, `parent-learner-switch` (passed this time), `android-back-navigation` and `entry-check-rhythm` passed; `login-learner` failed.
  - Android shard 1: `learner-lesson-complete`, `deeplink-stage-homework-mode` and `learner-lesson-complete-recovery` failed.
  - iOS shard 1: `learner-lesson-complete` failed. iOS shard 2 was still running at 23:55.
- **`learner-lesson-complete`, Android: Devin's Stage Next fix works on a device.** On step 2 of 8, a generated Studio task, the walk picked option 0 and sent it. `lesson-next` appeared and the walk tapped it.
- **The walk then stalled on step 3 of 8.** Step 3 was a Learn step the Stage does not own: `LearnerStageFrame` drawn without `stage-host-layout`. Its explanation is the step's prompt, which the frame draws in its prompt slot. The prompt filled the visible workspace (pixels 583 to 1614 of 2400), so Android dropped the whole step body from the tree, `lesson-root-step` included.
  - The product is fine there. The workspace scrolls, and the step body does not repeat the prompt (`TutorStage.tsx` line 1389).
  - The walks were not. Their below-the-fold reveal was gated on `lesson-root-step`, so none of them scrolled. The fast path went idle, and the loop spun until the 60 s completion wait failed.
- **Fix: `c87d7c944` on `ccr-586d77dd-r9ib4p`.** The reveal in `walk-lesson-fast.yaml` and in the `learner-lesson-complete`, `-recovery` and `-lock` loops now opens on `(lesson-root-step|learner-stage-frame)`, in the same single lookup. Steps the Stage draws itself (`stage-submit`, `stage-choice-*`) are left out, as are the welcome, completed and error roots.
  - My first version used a separate gate. It added 4 s to the simulated Android challenge lesson and broke the Lever 5 budget, so the gate now shares the existing lookup and costs nothing extra.
  - The lesson screen model gains a `stagePrompt` option for this state. The new walk-sim test fails on the previous flows and passes now. The pinned reveal pattern in `lesson-chrome.test.ts` follows the wider gate.
  - Checks: 121 tests pass in the walk-sim, flow-contract, stage-switch, lesson-chrome, learner-session-reuse and run-maestro-flows files. 144 tests pass in the E2E plan, coverage, timing and fixture files, and 96 in the `scripts/ci` tests that read flows. `check-learner-surface-flag-flows` passes.
  - The commit applies cleanly to #611's head. #611's lane runs #611's own flows, so the fix reaches that lane only once `c87d7c944` is cherry-picked into #611. That is the call of #611's owner. `apps/mobile` flows are E2E, so this is in the lead's remit; Antigravity may want to review the model change.
  - Not covered: the wait for `lesson-root-step` right after `lesson-start` (`learner-lesson-complete.yaml`, about line 188) would time out the same way if a fresh lesson opened on a long Learn step. This run resumed at step 2, so I have not seen that state, and I left the wait unchanged.
- **Staging is pausing fresh lessons.** `learner-lesson-complete-recovery` (Android, 23:32) and `learner-lesson-complete` (iOS, about 23:45) both landed on `lesson-paused-screen`, which is learning-svc's 503 `lesson_generation_paused`.
  - `lessonServingDecision` (`lesson-script-mode.ts`) gives that state in only two cases, on a pod whose configured mode is an LLM mode: `AIVO_KILL_GENERATED_LESSONS` is truthy, or `AIVO_FEATURE_GENERATED_LESSONS` is falsy.
  - Staging serves main `5acd13a71`, whose staging values set `AIVO_FEATURE_GENERATED_LESSONS: "true"`, and no workflow run touched staging today. So the switch was set outside git, by a `helm --set-string` or a change to the pod's environment.
  - The Android lesson walk at 23:16 resumed a saved session, which a pause still allows, so the pause may have started earlier.
  - Until it is released, every lesson flow on every lane fails. Someone with staging access needs to check learning-svc's environment there.
- **`deeplink-stage-homework-mode`: the deep link opened, then learning-svc refused the lesson** (`lesson-prepare-refusal`, "This lesson isn't ready yet", not retryable). The flow then waits for `lesson-exit` or `exit`, and neither was there.
  - With the Stage switch on, `TutorStage` draws the header that holds `lesson-exit` only inside the Stage frame (`{!stageEnabled && header}`, line 1901). The frame renders only mid-lesson.
  - So under the Stage, a refusal, loading or gate screen has `nav-back` and "Go back" but no exit control. The flow's header says the exit control renders in every authenticated stage state, so the flow caught a real gap, and I left it unchanged.
  - `apps/mobile` is Antigravity's: either draw the exit in those states or change the flow's anchor. That is a design call.
- **`login-learner`: identity-svc refused the parent password** at 23:19:30, and again on the walk's retype at 23:20:18 ("Invalid credentials"). The same account signed in at 23:13 (`login-parent`), 23:15 (`parent-learner-switch`), 23:22 (`android-back-navigation`) and 23:24 (`entry-check-rhythm`). Lane 49981263730 showed the same pattern at 06:04.
  - `/api/auth/login` (`auth.ts`, from line 1127) gives that text in only four cases: no user, no password hash, a self-registration awaiting email proof, or a wrong password. The app shows the server's own message.
  - The debug output scrubs the email and masks the password (39 characters in the field), so the artifact cannot tell a mistyped password from a refused one.
  - Finding out needs identity-svc logs for 23:19 to 23:21 UTC. It is not a lead path.
- **No other change.** Main is still `5acd13a71`, and #611 is open at `e53fb5d66`. The Codex, Devin and Antigravity fix branches have nothing that is not on main. The `classifyAiSvcFailure` gap is unchanged.

### Claude Code, 2026-12-18 00:06 UTC, main 5acd13a7: #611 now answers the idle check-in, but the check-in came after the step 3 stall, so #611's lane still needs `c87d7c944`

- **#611 moved from `e53fb5d66` to `07ac01c56`** with three commits from the other lead session.
  - `d3c61a1b9` adds a step to the `learner-lesson-complete` loop that taps `idle-checkin-yes` when `idle-check-in-prompt` is showing. Its message puts the step 3 of 8 stall in lane 50171992660 down to the idle check-in.
  - `3236e4fac` changes `.github/workflows/commitlint.yml`, a lead path. It adds the subject of `557d63585`, which begins with a byte-order mark, to `allowed_legacy`, written as `$'\xef\xbb\xbf'"fix(ingress): ..."`. #611's `DECISIONS.md` records that the owner chose this. The YAML parses, the file holds no raw byte-order mark, and commitlint passed on `07ac01c56`.
  - `07ac01c56` changes only #611's handoff docs.
- **The idle check-in followed the stall; it did not cause it.** The saved Android hierarchies from lane 50171992660 show this order:
  - Command 250 taps Next on the Studio step (time 0).
  - Commands 403 to 535 (55.7 s to 91.7 s): `learner-stage-frame` is on screen, `lesson-root-step` is not, and `idle-check-in-prompt` is not. Every optional tap in the loop finds nothing.
  - Command 539 (94.0 s): the idle check-in first appears, over the frame.
  - So with `d3c61a1b9` alone, the walk answers the check-in and returns to the same step, whose body is still below the fold, and the 60 s completion wait fails as before. `d3c61a1b9` is still useful once a walk idles for any reason.
- **`c87d7c944` and `d3c61a1b9` work together.** `c87d7c944` applies cleanly to `07ac01c56`. With it applied there, 81 of 81 tests pass in the walk-sim, lesson-chrome, flow-contract, stage-switch and learner-session-reuse files. Cherry-picking it into #611 remains the call of #611's owner.
- **Lanes.** iOS shard 2 of 50171992660 was cancelled by #611's new push. Lane 50187754080 on `07ac01c56` was planning at 00:06. It runs #611's flows, so a long Learn prompt can stall its lesson walk the same way, and the staging pause in the "23:56 UTC" entry still blocks fresh lessons until someone with staging access releases it.
- **No other change.** Main is still `5acd13a71`. The Codex, Devin and Antigravity fix branches have nothing that is not on main. The `classifyAiSvcFailure` gap is unchanged.

### Claude Code, 2026-12-18 01:56 UTC, main 5acd13a7: #611's lane 50187754080 failed the lesson walk on a wrong Studio answer (walk fixed on the lead branch); staging still pauses fresh lessons

- **Lane 50187754080 on `07ac01c56` finished with failures at 01:44.** Plan, seed-preflight, both builds and `ios-turn` passed. Served-release found web, identity-svc, family-svc, tutor-svc and learning-svc on staging at `5acd13a71`.
  - Android shard 2 passed `login-parent`, `parent-learner-switch`, `login-learner`, `android-back-navigation` and `entry-check-rhythm`. `login-learner` passed this time.
  - iOS shard 2 passed `login-parent`, `login-learner` and `parent-learner-switch`.
  - Android shard 1 failed `learner-lesson-complete`, `deeplink-stage-homework-mode` and `learner-lesson-complete-recovery`. iOS shard 1 failed `learner-lesson-complete`.
- **`learner-lesson-complete`, Android: a wrong answer on a generated Studio step hid the Studio.** Step 2 of 8 was a Studio mark task under the Stage (`stage-host-layout`). The walk picked option 0 and sent it at 306 s, and the server answered "not yet".
  - TutorStage then drew the practice coach ("Hint: ...", "Revise my answer", the explain-your-thinking choices) and `attempt-sync-saved` between the Studio workspace and `feedback-retry`.
  - The fast path's Android scroll after Send, down to `(lesson-next|feedback-retry)`, brought the banner into view at 309 s and took the whole workspace out of the tree. `generated-studio-workspace-native` was gone, so `drive-generated-studio` stood down and the fast path idled out.
  - The loop's retry branch saw no Studio, scrolled up for `(lesson-choice-1|lesson-scene-attest|band-check)`, which a Studio step does not have, and failed after 10 s.
  - This is a walk gap, not a product fault: the workspace was above the fold, not missing.
- **Fix: `e8f19b3b3` on `ccr-586d77dd-r9ib4p`.**
  - `walk-lesson-fast.yaml`: after the Android post-Send reveal, both Studio branches scroll back up until `(studio-send|lesson-next)` shows. When Next is on screen the scroll stops at once.
  - `learner-lesson-complete`, `-recovery` and `-lock`: the retry branch's scroll up also stops on `studio-send`. The other taps in that branch then find nothing, and the next pass drives the Studio again.
  - The lesson screen model gains `studioCoachBelow` for this state. The new walk-sim test fails on the previous flows with the device's message and passes now, both for the fast path and for the loop starting in the scrolled state. `lesson-chrome.test.ts` pins the wider target.
  - The simulated Android challenge lesson goes from 254 s to 256 s against its 258 s budget. Its missed-lookup time is unchanged.
  - Checks on the lead branch: 122 tests in the walk-sim, flow-contract, stage-switch, lesson-chrome, learner-session-reuse and run-maestro-flows files; 144 in the E2E plan, coverage, timing and fixture files; 96 in the `scripts/ci` tests that read flows. `check-learner-surface-flag-flows` passes.
  - On #611's head `07ac01c56` with `c87d7c944` and `e8f19b3b3` applied (no conflicts), the same flow files plus `stage-studio-next.test.ts` pass 125 of 125, and the surface-flag check passes.
  - The lane runs #611's flows, so both fixes reach it only when #611's owner cherry-picks them.
- **Staging still pauses fresh lessons.** `learner-lesson-complete-recovery` (Android, 01:05) and `learner-lesson-complete` (iOS, 01:28) both stopped on `lesson-paused-screen` inside `lesson-root-error-recoverable`. The Android walk opened its lesson at 00:54. The "23:56 UTC" entry gives the cause and who can release it.
- **`deeplink-stage-homework-mode` failed as in lane 50171992660**: `lesson-prepare-refusal` under `lesson-root-error-recoverable`, with no `lesson-exit` or `exit` on screen. Still Antigravity's call.
- **No other change.** Main is still `5acd13a71`. The Codex, Devin and Antigravity fix branches have nothing that is not on main. The design-polish integration branch adds review docs only. The `classifyAiSvcFailure` gap is unchanged.

### Claude Code, 2026-12-18 06:25 UTC, main 5acd13a7: the scheduled migration cycle deadlocked in a db test (fixed on the lead branch); scheduled Mobile E2E still stops at learner ONE curriculum sources

- **No teammate or #611 change.** Main is still `5acd13a71`. The Codex, Devin and Antigravity fix branches have nothing that is not on main. #611 is still at `07ac01c56` without `c87d7c944` or `e8f19b3b3`. The design-polish branch added one docs line.
- **Scheduled Mobile E2E 50218995214 (03:41) failed at seed-preflight**, as before: learner ONE's effective curriculum sources are degraded, `resolver_unavailable` for math, reading, science and social studies. No device lane ran. Not a lead path (brain-svc and family-svc; Devin DV1-5).
- **Scheduled Database Migrations migration cycle 50231512518 (05:20) failed in `@aivo/db`'s tests**, on the same main commit that passed on 12-17. One test failed: `platform-safety-moderator-grants.db.test.ts`, "the down file refuses while a grant exists, and otherwise reverses the migration", with `deadlock detected`.
  - Cause, confirmed in the local Postgres log: the 0509 down file drops the grants table, which takes an ACCESS EXCLUSIVE lock on the table and then on `users` for its foreign keys. A parallel suite deleting a user holds `users` and then waits for the grants table (`ON DELETE CASCADE`).
  - **Fix: `99da2a422` on `ccr-586d77dd-r9ib4p`.** The round trip takes `LOCK TABLE users IN ACCESS EXCLUSIVE MODE` first. Without it, the round trip deadlocked in 1 of 5 local runs of the `db` project; with it, in none of 20.
  - Still open, not changed: `launch-completion-migration.test.ts`'s controlled-rollback round trip takes ACCESS EXCLUSIVE locks on `users`, `learners` and `learner_plan_assignments` partway through. It is in most of the local deadlocks, against any suite deleting users or learners, including the 0509 file's own user-delete case (2 of those 20 runs). It did not fail today's scheduled run. Taking its locks up front in foreign-key order would remove that source; it is in the lead's paths, and I will do it if the owner wants.
  - `shadowed-constraint-reassert-migration.db.test.ts` fails on every local run, with or without the change, and passes in CI. I take it to be specific to this local database.
- **Staging still pauses fresh lessons** as far as the last lane shows (01:28). No lane has run since.

### Claude Code, 2026-12-18 18:09 UTC, main 10d95264: main took #612 (a one-off secrets-copy workflow); merged into the lead branch; one web unit test fails about half the time

- **Main moved by #612** (`d9b883d0d`, `78b13c1ef`, merge `10d952643`). It adds `.github/workflows/copy-secrets-to-aivo-core-prod.yml` and nothing else: a `workflow_dispatch` job with `permissions: {}` that copies named secrets from an allowlist of five into `artpromedia/aivo-core-prod` with a token saved as `AIVO_CORE_PROD_SECRETS_PAT`. Its header says to delete the file and the token after use, because this repository is public.
- **Merged into `ccr-586d77dd-r9ib4p` at `41e095a25`**, no conflicts. No lead suite reads that file. The checks that read every workflow pass with it: `model-serving-production-install` and `workflow-list-membership-pipe` (30/30), `check-reusable-workflow-permissions`, `check-deployable-hold-markers`, `check-shell-script-modes` and `check-web-runtime-public-flags`. `check-docker-build-context` needs a Docker daemon and fails the same way locally on `5acd13a71`.
- **#612's "Switch-on (new design switches)" run 50349323947 failed in web unit shard 4** on one test, `apps/web/src/components/learner/lesson-shell/AttemptSyncStates.fix5.test.tsx`, "when the superseded send then FAILS: no card, no alert, no legacy line, the grid is open, and the next reconnect sends nothing", with `the code grid is on stage: expected null to be truthy` (line 289). #612 changes only a workflow, so this is main's code. Locally on the lead branch, which has the same `apps/web` as main, the file failed 4 of 9 runs with the same message. The test has not changed since 11-25. It is in Antigravity's paths; I have not changed it.
- No teammate change: the Codex, Devin and Antigravity branches have nothing that is not on main. #611 is still at `07ac01c56`.
- Main's push runs on `10d952643`: gitleaks, Security & Supply-Chain, sbom-sign and E2E real-infra passed; CI, E2E (API + UI journeys) and Build & Publish were still running. I am watching for the Deploy — Staging after Build & Publish and will record it.

### Claude Code, 2026-12-18 20:05 UTC, main 10d95264: staging deploy 50360190943 failed on `lesson.servable` and main's CI; staging served lessons again; a second db test deadlock fixed on the lead branch

- **CI 50351298420 on main `10d952643` failed in three jobs.** #612 changed only a workflow file, and CI on `5acd13a71` passed, so all three are timing failures:
  - **`migration-cycle`**: `baseline-finalization-state-migration.db.test.ts` (migration 0394), two tests, `deadlock detected`. The test transaction held ACCESS EXCLUSIVE on `privacy_erasure_fences` and asked for it on `baseline_requirement_sets` (then `adaptive_baseline_sessions`). A parallel suite running `DELETE FROM users` (then `DELETE FROM tenants`) had already cascaded into those tables and was waiting on `privacy_erasure_fences` for its foreign-key check.
    - **Fix: `1508df028` on `ccr-586d77dd-r9ib4p`.** Each of the file's transactions first takes `LOCK TABLE tenants, users, learners IN SHARE ROW EXCLUSIVE MODE`, in the sibling suites' order. `pg_locks` shows the 0394 forward and down files take no lock of their own on those three tables, so the lock never has to be raised. This is the same class as `99da2a422` (0509), which locks `users` alone and touches no other parent, so the two cannot wait on each other.
    - Checked: a two-session reproduction of the CI order deadlocks with the old test; with the new one, the test waits for the delete and then runs. Over 15 local runs of the `db` project each, the file failed once without the change and never with it. `launch-completion-migration` (open, offered) and `shadowed-constraint-reassert-migration` (local only) still fail as before.
  - **`verify-web-test (4)`**: the `AttemptSyncStates.fix5.test.tsx` flake from the 18:09 entry. Antigravity's path.
  - **`verify-test-shard (admin-svc)`**: `services/admin-svc/tests/b08-compliance-evidence.test.ts`, "configuration indicators never pass; unknown never maps to pass". It sets `NODE_ENV=production` and then signs a token; `@aivo/security` refuses to generate an ephemeral key pair in production, so the test passes only when an earlier test in the process has already generated one. In this run the key pair was generated just after it. Not a lead path; I have not changed it.
- **Deploy — Staging 50360190943** (`10d952643`) deployed the web and every backend release; `smoke-backend` and `platform-login-gate` passed. It failed in two jobs:
  - `verify-candidate-ci`: CI above.
  - `journey-evidence`:

    | lane | result |
    |---|---|
    | core | 16 of 16 (store-listings flaky, passed on retry) |
    | fixture | 15 passed, 5 not run (they wait on `lesson.servable`) |
    | contract | 5 of 5 |
    | clerk-exchange | 3 ran, 18 marked fixme |
    | clerk | 21 of 21 |

  - **`lesson.servable` failed for `ccss-math.4.NF.B.4c`** (learner.alpha, Nova): 0 claimable reviewed lessons against a floor of 2, with 2 ready in the reserve for other cells, after one lesson start and a 360 s wait. Both prepare traces ended `ready` with generated content (11 s and 3.5 s), there were no red-team rejections, and the last refusal was none. The same objective passed on `5acd13a7` on 12-17 (2 reviewed lessons ready).
  - **Staging is no longer pausing fresh lessons:** both prepares were served. The pause seen through 01:28 has been lifted outside git.
  - `certify`, `dispatch-model-qualification` and `dispatch-mobile-e2e` were skipped, so no device lane ran.
- The copy-secrets workflow from #612 ran twice by workflow_dispatch (18:23 failed, 18:29 succeeded). The file and its token are still in place; its header says to delete both after use.

### Claude Code, 2026-12-19 06:10 UTC, main 10d95264: scheduled runs only; the migration cycle passed, Mobile E2E still stops at learner ONE curriculum sources (now two subjects)

- **Scheduled Database Migrations migration cycle 50448307628 (05:20) passed** on main `10d952643`, which does not have the two db test lock fixes (`99da2a422`, `1508df028`). Those deadlocks are timing-dependent, so one green run does not mean they are gone.
- **Scheduled Mobile E2E 50438977862 (03:40) failed at seed-preflight**, as on 12-18, but on fewer subjects: learner ONE's effective curriculum sources are degraded for math and social studies only (`resolver_unavailable`); reading and science now resolve. No device lane ran. Not a lead path (brain-svc and family-svc; Devin DV1-5).
- Also on main overnight: Mobile native Focus compile (02:26), Perf District Overview Gate (03:23) and E2E real-infra (05:34) passed; E2E (API + UI journeys) was still running.
- No teammate, #611 or main change since the 20:05 entry.
