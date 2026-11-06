# K-T0: a per-language, per-subject switch, wired into serving (Gate B report)

- **Branch:** `claude/kt0-locale-certification`, from `origin/main` at
  `19996a54`.
- **Design note:** `kt0-locale-certification-design.md` (Gate A).
- Nothing was merged or deployed. No flag, secret, environment variable or
  console setting was changed. No translation is marked reviewed, and no
  record other than the English source-language baseline is CERTIFIED.
- Learners see no change: every non-English request still serves English
  with `fallbackApplied: true`. The decision is now made per subject by
  `gateInstructionalLocale`.

## Decisions recorded

- English is the source-language baseline: CERTIFIED for all 16 subjects,
  with `certificationRef: "source-language-baseline:en:<subject>"`, the
  convention the owner confirmed on 2026-11-06 (open decision 1) and model language CERTIFIED (open decision 2).
- The other 9 locales are UNAVAILABLE for every subject: no localized
  instructional unit exists in any schema, and the rule in the design note
  keeps REVIEW_REQUIRED for subjects where localized content exists and waits
  for a person.
- L-2 is `reviewed_only` for every locale. Placement is always reviewed only.
- The registry is repository data, read server-side only.

## What was built, by prompt item

**1. Registry of LocaleCertification records (data)**
- `packages/content-pack/data/locale-certification/<locale>.json`: 10 files
  (en, es, fr, de, pt, zh, ja, ko, ar, hi), 16 records each (the canonical
  subjects), 160 records. Each file carries its L-2 setting
  (`translationServing`) and a note stating the state rule.
- Values: `interfaceTranslated: true` for all 10; direction `rtl` for `ar`
  only; English tts `AVAILABLE_LOCAL`, asr `CONSENT_REQUIRED`; other
  locales tts and asr `UNAVAILABLE` (provisional until K-T3).
- Pure, client-safe code in `packages/content-pack/src/locale-certification.ts`
  (existing exports unchanged), new subpath `@aivo/content-pack/locale-certification`:
  zod schemas for the file and the record, `buildLocaleCertificationRegistry`
  (validation), `certificationFor`, `translationServingFor`,
  `servableLocales`, `decideContentLocale` and
  `unavailableLocaleCertificationRegistry`.
- Server-only loader `packages/content-pack/src/server/locale-certification-registry.ts`,
  new subpath `@aivo/content-pack/server/locale-certification`. The package
  root index is not edited and does not export the loader or the data (a
  test checks this). `files` gains `data/locale-certification` only; a
  `pnpm pack` of the package contains those 10 files and no other data.
- The hard-coded `INSTRUCTIONAL_CONTENT_LOCALES = ["en"]` is gone. The
  export remains for its existing importers, now derived from the registry
  (locales with at least one servable subject; `["en"]` today) and
  documented as a summary that decides nothing.

**2. The gate on every lesson-serving path**

learning-svc (`services/learning-svc/src/services/instructional-locale.ts`):
`decideServingLocale` is the service's only caller of
`decideContentLocale`; the registry loads once (an unreadable or invalid
registry logs one error and serves English everywhere with
`fallbackReason: "REGISTRY_UNAVAILABLE"`). `lessonSubjectsFor(tutorSlug)`
maps a tutor to its canonical subjects; Sage and Compass need both of
theirs certified.

| Path | Where it calls the gate |
|---|---|
| Lesson prepare | `lesson-shell.ts` passes `subjects: lessonSubjectsFor(tutorSlug)` to `resolveInstructionalLanguageState` → `languageStateFor` → gate. After composition, `reconcileServedContentLocale` makes the state describe the composed lesson (authored content is English until K-T1); the plan row's `contentLocale`, the readiness event, the conformance check and the explainer call use that reconciled locale. |
| Generated-script cache key | `generatedScriptLocaleFor(requested, tutorSlug)` → gate; applied in `resolveLeveledTemplate` (active cache) and now also in `resolveCertifiedTemplate` (promoted cache), which had no clamp before. |
| Certified-variant key | `certifiedVariantLocaleFor(locale, tutorSlug)` → gate; applied in `selectCertifiedVariant` and `queueContentVariantRequest`. |
| Explainer profile | `explainerLocaleFor(requested, tutorSlug)` → gate, then the composer's own `SUPPORTED_EXPLAINER_LOCALES` clamp; `safeExplainerProfile` passes its tutor, so both explainer callers go through it. |
| Baseline | assessment-svc `src/services/placement-locale.ts`: `placementLanguageFor` → gate with purpose `placement` and `translation: { variant: null }` (no reviewed placement-item variant exists until K-T4). The legacy, discovery-v1 and dev-seed snapshots take `contentLanguage` from it, over their subjects (`ela` spans reading and writing). `BuildFromDbParams` / `BuildSnapshotParams` gain an optional `instructionalLocale`, which no caller passes yet (K-T4). |

`InstructionalLanguageState` gains `fallbackReason`, `machineTranslated`
and `direction` (additive). `requestedLocale`, `servedLocale`,
`fallbackApplied`, `source` and `clientLocale` are unchanged.

**3. L-2 per locale**
- `translationServing` in each locale file: `reviewed_only` (default) or
  `reviewed_and_machine_labelled`. A machine draft serves only for a lesson,
  only under the second setting, and only for a certified subject; the
  decision and the language state then carry `machineTranslated: true`.
  `translationServingFor(…, "placement")` is always `reviewed_only`.

**4. Coverage report translation section**
- `scripts/curriculum/k12-translation-coverage.mjs` holds the logic; the
  generator change is one import, one report field and one markdown line.
- Per target locale (9) x subject (16) x layer (skill text, items, lessons):
  units, missing, machine draft, stale (recorded stale, or source hash
  changed), reviewed, plus the record's `contentState` and whether it agrees
  with the counts. Today: 2,326 English units per locale (1,946 skill texts,
  321 placement items, 59 lessons; 2 homework frames unattributed), all
  missing, no record mismatches.
- `docs/curriculum/k12-coverage-report.{json,md}` regenerated: the diff only
  adds the section (3,738 JSON lines, 227 markdown lines, nothing removed).
- New CI step after "K-12 coverage report fresh and ratchet holds" runs the
  module's tests.
- `curriculum/k12-3-grade-4-items` changes the same generator and its
  outputs. A merge simulation (`git merge-tree`) of this branch with it
  merges the generator, `ci.yml` and the reports without conflict (its only
  conflict, `skill-id-crosswalk.json`, exists between it and `main`
  already). The report must be regenerated after that branch merges.

**5. Tests**
- The prompt's four cases are pinned in content-pack (decision level), in
  learning-svc (serving level) and, for placement, in assessment-svc. Every
  serving path has a test that it asks the gate (a test observer records
  the path) and one that it obeys a fixture registry certifying Spanish math.

## Changes to existing tests (none weakened, skipped or deleted)

None. `services/learning-svc/tests/instructional-locale.test.ts` (including
its `INSTRUCTIONAL_CONTENT_LOCALES === ["en"]` and one-argument clamp cases)
passes unchanged. No existing test file was edited.

## Tests and commands

Run in this worktree. The suites that need Postgres ran against a local
Postgres 16, in private databases created for this run and dropped after it
(the CI legs' setup: complete migration journal, v1 and v2 banks imported).

| Check | Result |
|---|---|
| content-pack `npx vitest run` (full) | 23 files, 544/544. The new `locale-certification-registry.test.ts` holds 15 of them. |
| content-pack `tsc` (build) | clean |
| learning-svc `tsc --noEmit` | clean |
| learning-svc full suite without a database (`tsx --test tests/*.test.ts src/routes/__tests__/*.test.ts evals/__tests__/*.test.ts`) | 1109 tests: 687 pass, 0 fail, 422 skipped (the DB-gated suites) |
| learning-svc `tests/kt0-locale-certification.test.ts` (new) | 8/8 |
| learning-svc `tests/instructional-locale.test.ts` (existing, unchanged) | 7/7 |
| learning-svc real-Postgres suites (`node scripts/ci/db-certification.mjs run --service learning-svc`) | 488 executed: 486 passed, 2 failed, 0 skipped. Both failures were `lx-a01-connected-journey`, which could not load `@aivo/rate-limit/dist` (not built in this worktree). The tool's 25-minute limit then stopped the run before `whole-learner-share-delivery` and `ws5-mobile-read-states`. After building family-svc's dependencies, those three files rerun serially: 11/11. The tool's own verdict also flags uncommitted tracked files, because it ran before the commit. |
| learning-svc `coverage:matrix --check` (prepare across the 14 x K-12 cells, real Postgres) | OK: servedRole=target 45 (baseline 45), S cells 55 |
| learning-svc DB test `every prepare response states the language it served` (Spanish learner through the real prepare route) | pass: `requestedLocale es`, `servedLocale en`, `fallbackApplied true` |
| assessment-svc `tsc --noEmit` | clean |
| assessment-svc full suite without a database (`tsx --test test/*.test.ts`) | 730 tests: 483 pass, 1 fail, 246 skipped. The failure, `problem-session-ledger-service-auth`, could not load `@aivo/audit-svc/dist` (not built); after the build it passes 3/3. |
| assessment-svc `test/kt0-placement-locale.test.ts` (new) | 6/6 |
| assessment-svc real-Postgres suites (`db-certification.mjs run --service assessment-svc`) | 299/299, 0 skipped (attestation flags the uncommitted tree only) |
| `node --test scripts/curriculum/__tests__/k12-translation-coverage.test.mjs` (new) | 6/6 |
| `node scripts/curriculum/k12-coverage-report.mjs --check --ratchet` | fresh, ratchet holds (0/4445 complete, unchanged) |
| `node scripts/release/lesson-coverage-report.mjs --check` | in sync |
| `node scripts/ci/db-certification.mjs check-manifest` | manifest matches discovery (learning-svc 96, assessment-svc 42 required suites; no new DB suite) |
| `node --test` on the CI-script tests that read `ci.yml` (db-certification, production-mutation-graph, reusable-workflow-permissions, verify-candidate-evidence) | 317/317 |
| `tsc` over the three new TypeScript test files (scratch tsconfig; the packages' own configs exclude tests) | clean |
| `pnpm install --frozen-lockfile --ignore-scripts` | passes with the updated lockfile |
| `pnpm pack` of `@aivo/content-pack` | contains `data/locale-certification/*.json` (10 files) and no other `data/` file |
| `git merge-tree` with `origin/curriculum/k12-3-grade-4-items` | generator, `ci.yml` and reports merge cleanly; the only conflict (`skill-id-crosswalk.json`) also occurs merging `main` alone |

**Fail-before.** The new test files import modules and exports that did not
exist before, so they cannot run on the old code. Instead, the "each path
asks the gate" test was rerun with each call site reverted, one at a time.
It failed each time: the promoted-script clamp (`generated_script_key must
be decided by the gate`), the certified-variant clamp and the explainer
profile. With the code restored it passes 8/8.

**Not run here:** repo-wide `pnpm typecheck` and `pnpm lint` (the touched
packages have no lint script; their typechecks are above), the web and
mobile suites (no client code changed; their language-state readers ignore
the added fields), and `next build`.

## Operator steps (not performed)

1. None is needed to ship this: it is data and code only, with no migration
   and no setting.
2. After `curriculum/k12-3-grade-4-items` merges, regenerate the coverage
   report (`node scripts/curriculum/k12-coverage-report.mjs`) on the merged
   tree.
3. To certify a subject in a language later, a person edits that record
   (contentState, modelLanguageState, certificationRef) and updates the
   guard test in `locale-certification-registry.test.ts` in the same change.

## Open decisions

1. English certificationRef convention: decided. The owner confirmed
   `source-language-baseline:en:<subject>` on 2026-11-06.
2. English modelLanguageState CERTIFIED as part of the baseline, with no
   English language evaluation recorded in the registry.
3. Generated scripts before K-T3: the lesson generator sends no language
   instruction, so no non-English model language may be certified before
   K-T3 passes `responseLanguage`. A second, code-level clamp was not added.
4. Umbrella tutors require both subjects certified.
5. tts and asr values are provisional until K-T3.

## Follow-ups

- `language-context.ts` (Workstream 9 matrix and
  `GET /api/learning/language-capability`) should read the registry before
  the first non-English subject is certified.
- Sessions should persist their served content locale, and resume or replay
  should report it, before the first non-English serve.
- K-T1: the variant store, its loader for the coverage section, and the
  localized-template lookup on the authored path. K-T4: pass the learner's
  instruction language to the baseline and report the fallback in the
  result.
