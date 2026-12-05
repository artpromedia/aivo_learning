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
| DV1 | U1 (material route) | Devin | 2 | done | `b85029df1` |
| DV2 | U3, U5, U7 (teacher side) | Devin | 2 | done | `b47653579` |
| DV3 | U4 | Devin | 3 | blocked (D2) | |
| DV4 | U6 | Devin | 2 | done | `bb8236fd1` |
| DV5 | U8 | Devin | 1 | done | `bb83228d7` |
| DV6 | U9 | Devin | 3 | blocked (D7) | |
| DV7 | R4 (identity) | Devin | 2 | done | `727888767` |
| DV8 | R6 (hub) | Devin | 2 | blocked (CX7) | |
| DV9 | S2 | Devin | 2 | done | `632d91541` |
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
