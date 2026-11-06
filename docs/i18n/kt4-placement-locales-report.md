# Placement in other languages (K-T4), Gate B report

- **Branch:** `claude/kt4-placement-locales`, stacked on
  `claude/kt1-content-variants` at `5a6c5367` (which starts from `main` at
  `19996a54`). The draft PR targets the K-T1 branch.
- **Design note:** `kt4-placement-locales-design.md`.
- **Draft PR:** opened by the coordinator.
- Nothing was merged, deployed or flagged. No translation, provider or AI
  call was made; the presenter test uses a fake `fetch`. No variant, placement
  block or calibration is marked reviewed or calibrated anywhere in data;
  every "reviewed" record is a synthetic test fixture. No locale is
  certified.
- **What a learner sees today:** nothing changes. Every baseline is
  English, as before. A learner whose instruction language is not English is
  now told, per subject, that the subject was measured in English and why
  (`locale_not_certified`).

## Decisions recorded (prompt defaults)

1. A translated placement item is a K-T1 variant record of the English item
   with a required `placement` block. It starts `reviewState: "draft"` and
   calibration `uncalibrated for <locale>`.
2. A subject is measured in the learner's instruction language only when it
   is certified for placement in that language and every item drawn for it
   has a reviewed placement variant. Otherwise it is measured in English,
   and the result says so per subject.
3. Placement never serves a machine draft, whatever the L-2 setting.
4. Difficulty statistics are keyed by language. A locale's own parameters
   can live only in that locale's record.
5. Results carry `measuredInLanguage`. Every old field is unchanged.

## What was built, by brief item

**1. Translated placement items: separate item variants, same skill, same evidence statement**

- **Storage choice:** K-T1 variant records with an added placement block,
  not separate bank rows. The design note, section 1, gives the
  justification against the importer's frozen content hash, the per-version
  review state, the NOT NULL IRT columns, v3's closed record shape, and the
  single K-T2/FE-T3 write path.
- **Placement block** (`packages/content-variants`):
  - shape: `reviewState` (`draft | reviewed`), `reviewer`, `reviewedAt`,
    `reviewedUnitHash`, and `calibration` (`uncalibrated` or `calibrated`,
    always in the file's own locale, with the label `<status> for <locale>`);
  - every key is required and unknown keys are rejected;
  - required on item units, refused on any other domain.
- **Validator** (`placementStateProblems`, and the cross-checks in
  `validateLocaleVariants`):
  - error: a missing or malformed block, or a draft that carries a reviewer;
  - error: a reviewed block without its reviewer, time and unit hash;
  - error: another language's calibration;
  - error: a reviewed item with a field that is not reviewed
    (`placement_review_incomplete`);
  - warning: a review made against older English (`placement_review_stale`;
    an error with `--strict`).
- **Resolver** (`resolvePlacementItem`):
  - serves a localized item only when every translatable field resolves
    under `reviewed_only`, the placement block is reviewed, and the review
    was made against the current English unit;
  - otherwise serves English with the K-T1 reason, or `placement_missing`,
    `placement_not_reviewed` or `placement_review_stale`.
- **Helpers:**
  - `initialPlacementState(locale)` is the block K-T2 writes with an item's
    first draft;
  - `reviewWrites` now also reports a placement review or a calibration a
    run wrote.
- **The served item** (`services/assessment-svc/src/services/placement-language.ts`):
  - a separate item, `<itemKey>@<locale>`;
  - the English item's skill, subject, answer key, choice ids, modalities
    and section;
  - the variant's prompt, choice labels and hints;
  - `contentLanguage` and `variantOf` as metadata outside the snapshot hash.
  - The skill and evidence statement cannot differ: a variant can only
    replace translatable text.

**2. Baseline uses the learner's instruction language only when the subject's items are reviewed in it**

- **Path** (the design note cites file:line):
  - `/api/baseline/:learnerId/start` (`routes/baseline-run.ts`);
  - `resolveBaselineSnapshot` (`baseline-bank-provider.ts`);
  - the session rebuild and the finalizer.
- **Requested language:** `resolveLearnerInstructionLanguage`
  (`learner-instruction-language.ts`), the same three stores learning-svc
  reads, through `EffectiveLanguageResolver.forLearnerInstruction()`. Every
  read is best-effort, and device signals are never used.
- **Decision** (`decidePlacementLanguage`), per canonical subject:
  - the language is used only when the placement gate certifies
    locale × subject and every item the selection drew has a servable
    reviewed variant;
  - otherwise the subject is English with `locale_not_certified` or
    `items_not_reviewed`, plus counts and the first item reason;
  - a subject is never mixed.
- **Selection is unchanged:** the same English items in the same rotation,
  so an English start is byte-identical.
- **Pin:** the decision is pinned in `bankParams.placementLanguage` and
  re-applied on every rebuild. A pinned variant that is no longer servable
  throws `PlacementLanguageDriftError`, which the existing
  `bank_integrity_error` and resume-abandon paths handle like bank drift.
- **The result says so:** `placementLanguage` block on the start, resume and
  finalize responses (fresh and replay):
  `{ requestedLocale, source, fallbackApplied, subjects: { <key>: { measuredInLanguage, fallbackApplied, reason } } }`.
- **The placement gate** is injected (`PlacementGate`). On this branch it
  defaults to `SOURCE_ONLY_PLACEMENT_GATE`. That is the answer K-T0's
  committed registry gives, because every non-English record is
  UNAVAILABLE. See "K-T0 merge" below.
- **Presenter:** it now sends each item's own language to ai-svc
  (`itemContentLanguage`).

**3. Never pool difficulty statistics across languages**

- **Where statistics live** (design note, "What the code does today"):
  - `calibrateDifficulties` (item-bank) and its one caller,
    `calibrationReportForSnapshot` (assessment-svc);
  - scale artifacts (`@aivo/scoring`).
  - mastery-svc's `calibration.py` is model-probability calibration, and
    ML knowledge tracing only reads a difficulty label; neither computes an
    item statistic.
- **`calibrateDifficulties`:** keys work by language and item id together
  (an unstated language is `"en"`), and reports `language` on each update.
- **`calibrationReportForSnapshot(..., { language })`:**
  - each response takes its item's language;
  - only that language is calibrated;
  - `responsesOtherLanguage` counts what was left out;
  - the English report is unchanged.
- **Scale artifacts:** `contentLanguages: null` now covers the source
  language only. A measurement's context uses its subject's measured
  language.
- **Where a locale's own parameters live:** only in that locale's variant
  record (`placement.calibration`, locale-checked). Nothing writes one.

**4. Results carry the language they were measured in; parent reports show it**

- **`SubjectMeasurement.lineage.measuredInLanguage`** (contracts; optional,
  so older records still parse). The finalizer sets it per subject.
- **Finalize:** `subjectPlacements[k].measuredInLanguage` and the
  `placementLanguage` block.
- **`GET /api/baseline/:learnerId/placements`:** each row gains
  `measuredInLanguage`. It is `null` for a subject never measured and for
  SEL/Speech. The IX01 fixture in `@aivo/ui-state-contracts` is updated.
- **Parent report (family view):**
  - `familyAcademicPlacementV2Schema.measuredInLanguage` (optional,
    nullable), always set by the projector;
  - the closed `PLACEMENT_RESPONSE_SCHEMA` (the field allowlist) keeps it;
  - the JSON schema artifacts and the shared golden are regenerated;
  - the web server-wire test checks the field survives the contracts parse.
- **The BFF route allowlist needs no change:** no route was added, and the
  BFF passes bodies through.
- **Records written before K-T4** read as `"en"`. Every snapshot builder on
  this base hard-codes English (open decision 3).

## Changes to existing tests

None was weakened, skipped or deleted.

- `packages/ui-state-contracts/src/__tests__/payloads.test.ts`: the pinned
  row key set gains `measuredInLanguage`, plus a check of its values. The
  fixture gains the field (math `"es"`, synthetic).
- `services/assessment-svc/test/family-view-projection.test.ts`: the rich
  golden revision's math record names `"es"`. One new test covers an
  unmeasured placement, and the existing 2.0 shape test gains four
  assertions.
- The golden `family-learning-profile-2.0.wire.json` and two JSON schema
  artifacts are regenerated by their own scripts
  (`AIVO_UPDATE_FAMILY_VIEW_GOLDEN=1`, `pnpm schemas:generate`).

## Tests and commands

| Check | Result |
|---|---|
| `pnpm --filter @aivo/content-variants test` (vitest) | 10 files, 110/110 (95 K-T1 + 15 new in `placement.test.ts`) |
| `@aivo/content-variants` `tsc --noEmit` | clean |
| `@aivo/item-bank` vitest; `tsc --noEmit` | 9 files, 95/95 (3 new); clean |
| `@aivo/scoring` vitest; `tsc -p tsconfig.test.json` | 7 files, 210/210 (3 new); clean |
| `@aivo/aivo-intelligence-contracts` vitest; `tsc --noEmit`; `pnpm schemas:check` | 30 files, 989/989 (2 new); clean; in sync after `schemas:generate` (stale before: proves the check) |
| `@aivo/ui-state-contracts` `pnpm test`; `tsc --noEmit` | 53/53; clean |
| `services/assessment-svc` `tsc --noEmit` | clean |
| assessment-svc `test/kt4-placement-language.test.ts` (new) | 14/14 |
| assessment-svc `test/family-view-projection.test.ts` | 18/18. Before regenerating the golden: 17/18, the golden drift test failed as it should. |
| assessment-svc full suite, no database (`tsx --test test/*.test.ts`) | 739 tests: 492 pass, 246 skipped (DB suites), 1 fail (pre-existing and environmental, see below) |
| assessment-svc real Postgres (`node scripts/ci/db-certification.mjs run --service assessment-svc`, private local Postgres 16, complete journal migrated, v2 bank imported) | PASS at `7416050e`: 42 required suites, 299 executed, 299 passed, 0 failed, 0 skipped |
| `pnpm i18n:content-variants` (real content; also `--strict`) | 0 errors, 0 warnings |
| `pnpm i18n:content-variants:test` (`node --test`) | 10/10 (8 K-T1 + 2 new placement cases) |
| The CI step's build (`pnpm turbo build --filter=@aivo/content-variants... --filter=@aivo/lesson-shell...`) | 12/12 tasks |
| apps/web: vitest on the family-profile server-wire, client and model tests | 3 files, 88/88 (1 new) |
| apps/web: `eslint` on the edited test file | clean |
| apps/web: `tsc --noEmit` on the edited test file in the web project's settings (ad hoc config, not committed) | clean. The repository-wide web typecheck was not run: it needs unrelated unbuilt packages. |
| `pnpm i18n:single-registry`; `pnpm source:hygiene`; `check-no-placeholder-exports`; `check-no-hosted-sdk-imports`; `check-no-mock-inference`; `check-service-workspace-entrypoints`; `check-curriculum-state-claims` | all pass |
| `pnpm install` after the dependency change | lockfile gains only the two `link:` importer entries |
| Trial merge with K-T0 (`origin/claude/kt0-locale-certification` at `5d34124d`, scratch worktree, discarded) | 3 conflicts, adjacent additions only; resolved by keeping both sides. Then: install, build, assessment-svc `tsc` clean, and K-T4 + K-T0 + family-view tests 38/38 |

**Fail-before.**
- Every new assessment-svc, content-variants and repository-gate test
  imports a module or export this branch adds, so none can run on the base.
- The changed behaviours are each shown failing first:
  - on the old code, the item-bank pooling scenario returns one pooled
    update over both languages (`n = 800`, checked by running it against
    `calibration.ts` at `5a6c5367`). The test expects two updates of 400;
  - the scoring test applies a null-language artifact to `es` on the old
    code;
  - the contracts lineage and family-placement schemas are `.strict()` and
    reject the new key on the old code;
  - the golden test failed before regeneration;
  - `schemas:check` reported two stale artifacts before regeneration.

**Pre-existing, environmental failure.**
`test/problem-session-ledger-service-auth.test.ts` fails in the no-database
run with `ERR_MODULE_NOT_FOUND` for `services/problem-session-svc/node_modules/@aivo/audit-svc/dist/index.js`.
That dist is outside assessment-svc's build closure. The same file fails in
K-T0's run on its `main`-based branch. After
`pnpm turbo build --filter=@aivo/problem-session-svc^...` it passes 3/3 on
this branch. My change does not touch it.

**Not run here:**
- repository-wide `pnpm turbo typecheck`, `lint` and `test`;
- the mobile app (not touched);
- the Docker build-context probe (no Docker daemon in this sandbox; this
  change adds no files to any image context beyond workspace dependencies).

## K-T0 merge (order and the one wiring step)

- **Recommended order:** K-T1, then K-T0, then K-T4 (rebased onto `main`).
- **The trial merge** of K-T0 into this branch conflicts only where both
  add a line at the same spot:
  - an import line in `baseline-bank-provider.ts`;
  - the dependency list in `services/assessment-svc/package.json`;
  - `pnpm-lock.yaml`.

  Keep both sides and regenerate the lockfile. `BuildSnapshotParams` merges
  cleanly, with both fields present.
- **Rebase step** (one function): replace the default gate in
  `placement-language.ts` (`placementGate()`, today
  `SOURCE_ONLY_PLACEMENT_GATE`) with K-T0's registry decision. Without a
  `translation` key, the gate decides alone:

  ```ts
  certified: (locale, subject) =>
    decideContentLocale(registry, {
      requestedLocale: locale,
      subjects: placementSubjectsOf([subject]),
      purpose: "placement",
    }).servedLocale === locale
  ```

  `registry` is K-T0's module-private `placementRegistry()`. Export it, or
  add a `placementCertified(locale, subject)` beside `placementLanguageFor`.
  `placementSubjectsOf` maps the `@aivo/scoring` keys this gate receives to
  K-T0's contract subject ids. They differ for `life-skills` (contracts
  `life`) and `physical-education`.
- **K-T0's snapshot language** (`snapshotContentLanguage`, with
  `translation: { variant: null }`) keeps deciding the English snapshot's
  default language. K-T4's per-item check supersedes it for localized
  subjects. Nothing in K-T4 passes `instructionalLocale`.

## Operator steps (not performed)

None are needed to merge. Before any subject is measured in another
language:

1. K-T2 drafts item variants with `initialPlacementState(locale)`.
2. Native reviewers review each field and then the item as a whole
   (FE-T3).
3. A person certifies locale × subject for placement (K-T0's record).
4. A per-locale calibration study is a later, reviewed step (open
   decision 1).

## Open decisions

The design note lists them in full:

1. Starting difficulty of a translated item: the English parameters as a
   labelled prior (implemented), or excluded from θ until calibrated in its
   locale.
2. `forLearnerInstruction()` (implemented, per the prompt), or
   `forAssessment()`, which reads the learner's `assessmentLocale` axis
   first.
3. Records written before K-T4 read as `"en"`; the alternative is `null`.
4. Subject readiness: every item drawn for this learner (implemented), or
   every item of the subject in the bank.
5. One fallback-reason vocabulary for K-T0 and K-T4 once both merge.
6. The duplicated language reads in assessment-svc should move into one
   shared helper with learning-svc's after K-T0 merges.

## Follow-ups for Devin's FE-T2 (honest language state)

- **Before the first item:** show `placementLanguage` from the start (and
  resume) response. When `fallbackApplied` is true, say per subject that it
  is measured in English and why:
  - `locale_not_certified`: not yet available in this language;
  - `items_not_reviewed`: its questions are not yet reviewed in this
    language.
- **Finalize:** show `subjectPlacements[k].measuredInLanguage` and the same
  block. On a replay of a session started before K-T4, `requestedLocale` is
  `null`.
- **"Where you start":** `GET /api/baseline/:learnerId/placements` rows carry
  `measuredInLanguage` (`null` = not measured). The frozen fixture is
  `FIXTURE_BASELINE_PLACEMENTS`.
- **Parent report:** family view placements carry `measuredInLanguage`. The
  web model (`apps/web/src/lib/api/family-learning-profile.ts`) does not
  read it yet, so FE-T2 maps it. The golden shows math in `es`.
- **Labels:** language names come from the client's i18n catalogs. The
  server sends only base codes.
