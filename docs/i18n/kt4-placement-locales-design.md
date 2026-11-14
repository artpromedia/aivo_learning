# Placement in other languages (K-T4, Gate A design note)

Base: `claude/kt1-content-variants` at `5a6c5367` (K-T1 on top of `main` at
`19996a54`). Branch `claude/kt4-placement-locales`, stacked on K-T1. Nothing is
merged or deployed. This note covers translated placement items, the baseline
language decision, language-keyed difficulty statistics and the language a
result was measured in. It uses the prompt's defaults. Today nothing changes
for a learner: no placement item has a reviewed variant in any language and
no locale is certified, so every baseline is still English, and now says so.

## What the code does today (checked)

**Item records and the import path**

- Bank files: `packages/item-bank/data/assessment-bank-v1.json` (12 items) and
  `-v2.json` (321 items), both `bankId: "baseline-core"`. Items carry `itemKey`,
  `subject`, `skillId`, `prompt`, `choices[{id,label}]`, `answerKey`, `hints`
  and authored `irt {a,b,c}`. v1/v2 items have no evidence statement field.
- The importer freezes a bank version under a content hash of its items
  (`packages/db/scripts/import-assessment-bank.ts:72-88`). The review state is
  computed for the whole version from its items (`:126-132`) and stored on the
  version row (`packages/db/src/schema/assessment-bank.ts:44`), not per item.
- `assessment_bank_items` rows need IRT (`irt_a`/`irt_b` NOT NULL,
  `assessment-bank.ts:80-81`; refused without them by
  `packages/db/scripts/lib/assessment-bank-import-guard.mjs:126-129`). Each row
  has one `content_language` (`assessment-bank.ts:102`, migration 0297).
- v3 exists only on `origin/curriculum/k12-3-grade-4-items`
  (`assessment-bank-v3.json`: `bankId "assessment-bank-v3"`, `status "draft"`,
  18,810 `ai_drafted` items, 16 subjects). Its items have
  `evidenceStatement` (an index into the skill's statements) and a
  `difficulty` label (`easier`/`harder`), no IRT, so the import guard refuses
  them. Its validator rejects unknown fields (K-T1 design note, "What the code
  does today"). (Since this note: the bank is on main as
  `packages/item-bank/data/assessment-bank-v3/`, provenance `ai_drafted`,
  `status "reviewed"` with reviewer `owner-attested:2026-11-06`, confirmed by
  the owner on 2026-11-14; see `docs/curriculum/k12-3/README.md`. Its items
  still have no IRT, so the import guard still refuses them.)

**assessment-svc's item model**

- `ScoredBankItem` (`services/assessment-svc/src/services/baseline-bank.ts:42-81`)
  holds the psychometrics (`baseline`), the copy (`prompt`, `choices`, `hints`)
  and the key. `computeSnapshotHash` (`:173-204`) covers ids, skill, subject,
  difficulty, discrimination, modalities, answer key and choice ids, not the
  copy. `BankSnapshot.contentLanguage` (`:98`) is one language for the whole
  snapshot; `makeSnapshot` defaults it to `"en"` (`:215-224`).
- Every snapshot builder hard-codes English: the legacy DB selection
  (`assessment-bank-db.ts:526-532`, `contentLanguage: "en"` at `:529`), the
  discovery-v1 selection (`:695-701`, `:698`) and the dev seed
  (`baseline-bank-provider.ts:87-92`, `:90`). Items recorded in another
  language are excluded (`SERVED_CONTENT_LANGUAGE`, `assessment-bank-db.ts:289-309`).
  The LLM pool copies the bank snapshot's language (`baseline-personalizer.ts:332`).
- `resolveBaselineSnapshot` (`baseline-bank-provider.ts:101-120`) is the one
  builder; the start route (`routes/baseline-run.ts:635`), the session rebuild
  (`:341-350`) and the finalizer (`baseline-finalizer.ts:391-394`) call it with
  `{ learnerId, ...bankParams }`. `bankParams` (`baseline-run.ts:180-193`) pins
  what a rebuild needs; it is set at `:593-597`.
- The presenter sends `snapshot.contentLanguage` to ai-svc as the item locale
  (`baseline-item-presenter.ts:580`).

**The baseline language**

- The baseline never resolves the learner's language. Only learning-svc does,
  for lessons (`services/learning-svc/src/services/instructional-locale.ts:250-271`,
  `EffectiveLanguageResolver.forLearnerInstruction()`,
  `packages/i18n-contract/src/resolver.ts:189`). The resolver also has
  `forAssessment()` (`resolver.ts:207-228`), which reads the learner's
  `assessmentLocale` axis first; nothing calls it for the baseline.
- K-T0 (branch `claude/kt0-locale-certification`, not pushed; read from its
  worktree) adds `services/assessment-svc/src/services/placement-locale.ts`:
  `placementLanguageFor` asks K-T0's gate with `purpose: "placement"` and
  `translation: { variant: null }`, so it always serves English. It changes the
  three `contentLanguage: "en"` lines above to
  `snapshotContentLanguage(items, params.instructionalLocale)` and adds an
  optional `instructionalLocale` to `BuildFromDbParams` and
  `BuildSnapshotParams`. Its design leaves "K-T4 resolves the learner's
  language and reports the fallback in the result" to this prompt.

**Difficulty and calibration statistics**

- `calibrateDifficulties` (`packages/item-bank/src/calibration.ts:70-108`) is
  the only item-difficulty statistic. It keys its work by item id only (`:78`).
- Its only caller, `calibrationReportForSnapshot`
  (`services/assessment-svc/src/services/bank-calibration.ts:48-87`), replays
  every session pinned to a snapshot hash and passes every response in. It has
  no language.
- Scale artifacts (`packages/scoring/src/scale-artifact.ts`) are θ-to-scale
  calibration studies. `applicability.contentLanguages: null` means "not
  language-specific" (`:93-94`), so a null artifact applies to a measurement in
  any language (`:472-475`). The measurement passes the snapshot's language
  (`services/assessment-svc/src/services/subject-measurement.ts:160-166`).
- No other item-difficulty statistic exists. `services/mastery-svc/.../calibration.py`
  is model-probability calibration (Brier, ECE), not item difficulty.
  `ml/src/aivo_ml/kt/features.py:285` reads a difficulty label as a model
  feature; it computes no item statistic.

**Results and the parent-report path**

- Finalize answers `FinalizePlacementResponse`
  (`baseline-finalizer.ts:273-287`; built at `:1116-1158`; replay at `:335-366`).
  The per-subject records come from `finalizeServerSession`
  (`baseline-session.ts:393-519`), which hands the snapshot's language to
  `buildSubjectMeasurements` (`:467-480`).
- The persisted record is the contracts `SubjectMeasurement`; its `lineage`
  (`packages/aivo-intelligence-contracts/src/subject-measurement.ts:168-177`,
  zod `schema.ts:2712-2723`, `.strict()`) names the bank but not the language.
  It is stored in `learner_profiles.subject_estimates` and on each revision
  placement (`academicPlacements[k].measurement`).
- `GET /api/baseline/:learnerId/placements` (`baseline-run.ts:1944-2045`) is
  the "where you start" screen and the parent brain-review read; its shape is
  frozen by `FIXTURE_BASELINE_PLACEMENTS`
  (`packages/ui-state-contracts/src/payloads.ts:56-70`) and pinned by
  `services/assessment-svc/test/ix01-contract-placements.test.ts`.
- The parent report is the family view: `projectFamilyPlacement`
  (`services/assessment-svc/src/services/family-profile-projection.ts:818-895`),
  validated by `familyAcademicPlacementV2Schema` (`schema.ts:2895-2925`,
  `.strict()`), serialized through the closed
  `PLACEMENT_RESPONSE_SCHEMA` (`routes/family-learning-profile.ts:162-199`) and
  pinned by the golden `packages/aivo-intelligence-contracts/schemas/golden/family-learning-profile-2.0.wire.json`
  (written by `test/family-view-projection.test.ts:434-438`, read by
  `apps/web/src/lib/api/family-learning-profile.server-wire.test.ts`).
- The web BFF (`apps/web/src/lib/services/bff-allowlist.ts:99`, `:107-113`)
  already forwards every route involved. It is a route allowlist and passes
  bodies through; the field allowlist is the closed response schema above.

## 1. Item variants: K-T1 records with a placement block

A translated placement item is the K-T1 variant record of the English item
unit (`<bankId>/<itemKey>`) plus a required `placement` block next to
`fields`. It is not a second bank row.

```json
"baseline-core/math-k-add-ducks-04": {
  "fields": { "prompt": { "text": "…", "status": "machine_draft", "…": "…" } },
  "placement": {
    "reviewState": "draft",
    "reviewer": null,
    "reviewedAt": null,
    "reviewedUnitHash": null,
    "calibration": { "status": "uncalibrated", "locale": "es", "label": "uncalibrated for es" }
  }
}
```

Why this and not separate item records keyed to the English item:

- **Frozen banks.** A separate row would need a new frozen bank version for
  every translation batch, because the content hash covers every item. Variants
  in sidecar files leave v1, v2 (and v3, when merged) unchanged.
- **Review granularity.** Review state is stored per bank version and derived
  from all its items. Translation review is per item and per locale.
- **Honest calibration.** A bank row must state IRT parameters. A translated
  row would have to copy the English ones as if they were its own. The
  variant states `uncalibrated for <locale>` instead.
- **v3.** v3 records reject unknown fields, so a back-reference to the
  English item cannot be added to them.
- **One write path.** K-T2 writes and FE-T3 reviews these records already,
  with source hashes, never-translate spans and staleness.
- **Same skill, same evidence statement, by construction.** A variant can
  only replace `translatable` fields (K-T1 roles). The skill, evidence
  statement, answer key, choice ids and grade come from the English item and
  cannot differ.

**Placement block rules** (`parseVariantFile`; every key required, unknown
keys rejected):

| Rule | Severity |
|---|---|
| an item unit entry without `placement`, or a non-item unit with one | error |
| `reviewState`: `draft` or `reviewed` | error |
| `draft`: `reviewer`, `reviewedAt` and `reviewedUnitHash` are null | error |
| `reviewed`: all three set (`sha256:` hash, ISO time); only the review console writes them | error |
| `calibration.locale` is not the file's locale (a statistic from another language) | error |
| `calibration.label` is not `<status> for <locale>` | error |
| `calibration.status`: `uncalibrated` (no other keys), or `calibrated` with `difficulty` (finite), `sampleSize` (integer ≥ 1), `runId`, `calibratedAt` | error |

Cross-checks in `validateLocaleVariants` against the current English unit:

| Rule | Severity |
|---|---|
| `reviewed` while a translatable field has no current reviewed variant | error `placement_review_incomplete` |
| `reviewedUnitHash` is not the unit's current `unitSourceHash` | warning `placement_review_stale` (error with `--strict`) |

New exports:

- `initialPlacementState(locale)`: the block K-T2 writes with a new item draft:
  `draft`, `uncalibrated for <locale>`.
- `calibrationLabel(status, locale)`.
- `resolvePlacementItem(unit, variants, gate)`: serves the localized item only
  when all of these hold:
  - the unit resolves in the locale under `reviewed_only`, whatever the gate's
    L-2 setting (no machine draft, ever);
  - `placement.reviewState` is `reviewed`;
  - `reviewedUnitHash` equals the current English unit hash.

  Otherwise it returns English with a reason. The reasons are K-T1's
  `locale_not_certified`, `marking_incomplete`, `missing`, `stale`,
  `machine_draft_not_allowed` and `invalid_variant`, plus
  `placement_missing`, `placement_not_reviewed` and `placement_review_stale`.
- `reviewWrites` also lists a placement block that became `reviewed`, gained a
  reviewer, or became `calibrated`, so a K-T2 run proves it wrote none.

## 2. The served item in assessment-svc

`applyPlacementLanguage(snapshot, pin, variants)` (new
`src/services/placement-language.ts`) replaces each item of a localized
subject with its variant:

- **id:** `<itemKey>@<locale>` (`localizedItemId`). The localized item is a
  separate item for the engine, the snapshot hash and the calibration feed.
- **copy:** prompt, choice labels and hints from the variant. Option A
  literacy answer choices are `learning_text` and stay English (K-T1).
- **unchanged from the English item:** skill, subject, answer key, choice ids,
  modalities, grade, section and role.
- **difficulty:**
  - `uncalibrated` variant: the English item's parameters, as a labelled
    provisional prior, with `calibrationVersion: "uncalibrated-for-<locale>"`;
  - `calibrated` variant: its own `difficulty`.
- **new metadata, outside the snapshot hash:** `contentLanguage: <locale>` and
  `variantOf: <itemKey>`. The id change already changes the hash.

The English snapshot is not touched when no subject is localized, so its hash
is byte-identical. `itemContentLanguage(snapshot, item)` =
`item.contentLanguage ?? snapshot.contentLanguage`; the presenter sends it to
ai-svc (`baseline-item-presenter.ts:580`). `snapshot.contentLanguage` becomes
the locale only when every item is localized; otherwise it stays `"en"` and
the localized items state their own.

## 3. The baseline language decision

At `/start`, after the snapshot is resolved (and after the dev-only LLM pool,
if it ran):

1. **Requested language:** the learner's instruction language, from the same
   stores learning-svc reads (language profile axes, family default,
   organization policy), through `EffectiveLanguageResolver.forLearnerInstruction()`.
   New `src/services/learner-instruction-language.ts`. Every read is
   best-effort; a failure falls to the next tier and finally English. It never
   blocks a start.
2. **Per canonical subject** (`canonicalSubjectKey` of the items' subjects),
   the subject is measured in the requested locale L only when all of these
   hold:
   - L is not English;
   - the placement gate certifies L × subject (K-T0's record, purpose
     `placement`; see section 6);
   - every item the selection drew for that subject has a servable placement
     variant (`resolvePlacementItem`).

   Otherwise the subject is measured in English. Its reason is
   `locale_not_certified`, or `items_not_reviewed` with the counts and the
   first item reason. A subject is never mixed: within a subject, every item
   is in L or every item is English.
3. **Selection is unchanged.** The same English items are drawn by the same
   rotation, so the localized snapshot measures the same blueprint, and an
   English start is byte-identical to today.
4. **Pin.** The decision is stored in `bankParams.placementLanguage`:
   `{ requestedLocale, source, subjects: { <key>: { language, reason, itemsTotal,
   itemsReviewed } } }`. `resolveBaselineSnapshot` re-applies it on every
   rebuild (respond, pause, finalize, reconciliation), so the session keeps
   its language. If a pinned variant is no longer servable (English edited,
   review withdrawn), the rebuild throws. The existing
   `bank_integrity_error` and resume-abandon paths handle that exactly like
   bank drift. A session without a pin (every session today) rebuilds as
   before.

The variants come from `createVariantStore()` over
`@aivo/content-variants/data`, with the policy and source markers from the
same directory. The data ships in the package (`files: ["dist", "data"]`).
Tests inject an in-memory store and a gate.

## 4. Never pool difficulty statistics across languages

- **`calibrateDifficulties`:** responses and items gain an optional
  `language` (absent = `"en"`; every response recorded so far was measured in
  English). Work is keyed by `language` and item id together, so a response
  only moves the item of its own language. `CalibrationUpdate` reports
  `language`.
- **`calibrationReportForSnapshot(snapshot, states, options, { language })`:**
  - each response takes the language of the snapshot item it answered
    (`itemContentLanguage`);
  - only items and responses in the report's language are calibrated;
  - responses in other languages are counted (`responsesOtherLanguage`) and
    never used;
  - the report states its `language`. Default `"en"`, so the English report
    is unchanged.
- **Storage:**
  - an English item's parameters stay in `assessment_bank_items`;
  - a locale's own parameters can only live in that locale's variant record
    (`placement.calibration`, locale-checked by the validator);
  - writing them is the same deliberate, reviewed second step as for English.
    Nothing here writes one.
- **Scale artifacts:**
  - `contentLanguages: null` now covers the source language only, so an
    artifact studied without a language never applies to a measurement in
    another language;
  - a measurement whose language is unknown (null) keeps today's rule;
  - the measurement context uses the subject's measured language;
  - no production artifact ships and no non-English measurement exists, so
    nothing applicable today changes.

## 5. Results carry the language they were measured in

Name: `measuredInLanguage` (results); `contentLanguage` stays the name for
content (items, snapshots, scale-artifact rules).

- **Persisted record:** `SubjectMeasurement.lineage.measuredInLanguage`
  (optional in the contracts schema, so records written before K-T4 still
  parse). The finalizer sets it per subject from the snapshot's items.
- **Finalize response:**
  - `subjectPlacements[k].measuredInLanguage`;
  - a new `placementLanguage` block:
    `{ requestedLocale, source, fallbackApplied, subjects: { <key>: { measuredInLanguage, fallbackApplied, reason } } }`.
  - The replay answers the same block from the session's pin.
  - A session started before K-T4 answers `requestedLocale: null` (never
    resolved) and `measuredInLanguage: "en"` for every subject.
- **Start response:** the same `placementLanguage` block, so the screen can say
  up front which subjects run in English.
- **`GET /placements`:** each row gains `measuredInLanguage`:
  - a subject with a measurement record: its language;
  - a record written before K-T4: `"en"`;
  - a subject that was never measured, and SEL/Speech: `null`.
- **Family view (parent report):** `familyAcademicPlacementV2Schema` gains an
  optional nullable `measuredInLanguage`. The projector always sets it, by
  the same rule as `/placements`.
- **Wires and contract tests updated:**
  - `PLACEMENT_RESPONSE_SCHEMA` (the closed field allowlist);
  - the JSON schema artifacts;
  - the golden;
  - the IX01 fixture;
  - the web server-wire test.
- **Unchanged:** every old field keeps its name and meaning. No new route, so
  the BFF route allowlist is unchanged.

Records and placements written before K-T4 read as `"en"` because every
snapshot builder hard-codes `contentLanguage: "en"` on this base (section
"What the code does today"). This is a recorded fact, not a guess; open
decision 3 offers `null` instead.

## 6. K-T0 alignment and merge order

- **K-T0 owns** the certification gate and the snapshot's `contentLanguage`
  lines. **K-T4 owns** item selection by language (which items are
  localized), the learner's requested language, the pin, and the result
  language. K-T4 does not edit the three `contentLanguage: "en"` lines, the
  `instructionalLocale` parameter, or `placement-locale.ts`.
- **The placement gate is injected.** It is a `PlacementGate`
  `{ certified(locale, subject): boolean }`. On this branch the default is
  `SOURCE_ONLY_PLACEMENT_GATE` (nothing but English certified), because K-T0's
  registry is not on this base. That is the same answer K-T0's committed data
  gives: every non-English record is UNAVAILABLE.
- **Merge order:** K-T1, then K-T0, then K-T4 (rebased onto `main`). The
  rebase:
  1. Replace the default gate with K-T0's registry:
     `certified = (l, s) => decideContentLocale(registry, { requestedLocale: l, subjects: [s], purpose: "placement" }).servedLocale === l`,
     with no `translation` key (gate only).
  2. Let K-T0's `snapshotContentLanguage` keep deciding the English
     snapshot's default language. Its `translation: { variant: null }`
     placeholder is superseded by K-T4's per-item check, so pass nothing to
     `instructionalLocale` from K-T4.
  3. Expect conflicts only in `services/assessment-svc/package.json` and
     `pnpm-lock.yaml`. Both add workspace dependencies on the same lines;
     keep both. `BuildSnapshotParams` gains one field on each side, on
     separate lines. Before pushing I check this by applying K-T0's staged
     diff to a scratch copy of this branch.
- **If K-T4 merges first:** K-T0's rebase does steps 1 to 3 the other way
  round; the seam is the same single function.

## 7. v1/v2 on main, v3 on the curriculum branch

- **Unit ids:** `<bankId>/<itemKey>` from the snapshot's `bankId`
  (`baseline-core` for v1/v2, `assessment-bank-v3` for v3). The extractor
  already reads v3 records, and the validator and check pick a v3 bank up
  with no change.
- **No v3 file is added to main.** Tests use a synthetic v3-shaped record.
- **Serving v3:** v3 cannot be served by assessment-svc until it has IRT and
  an import path. Its language decision then works unchanged, because it
  keys on bank id, item key and subject.
- **Calibration** keys on language and item id, whatever the bank.
- **Not covered:** the dev seed (`baseline-fallback`) and the LLM pool have no
  variant units, so they always measure in English (`items_not_reviewed` /
  `missing`).

## 8. Error handling and compatibility

- **English stays byte-identical.** An English start, a non-English start
  with nothing certified, and every in-flight session build the same snapshot
  and hash as before. Old sessions carry no pin and rebuild unchanged.
- **No silent fallbacks.**
  - A variant file that fails validation is ignored (K-T1 loader), so the
    subject measures in English with a reason.
  - A language read that fails falls to the next resolver tier.
  - A pinned variant that becomes unservable mid-session is a typed
    `bank_integrity_error`, never a silent switch to English inside one
    subject.
- **Every old response field keeps its name and meaning.** New fields are
  additive and optional in the contracts schemas.
- **No migration, database change, flag or environment variable.**
  - New workspace dependencies: `@aivo/content-variants` and
    `@aivo/i18n-contract` in assessment-svc (lockfile `link:` entries only).
  - No variant data is added. Every placement block K-T2 writes starts
    `draft` and `uncalibrated`.

## 9. Tests (each fails before the change and passes after)

**content-variants (vitest)**

1. **Placement block shape:**
   - required on item units, refused on other domains;
   - unknown keys rejected;
   - draft rules and reviewed rules;
   - calibration locale must equal the file locale (a cross-language
     statistic is an error);
   - label must match;
   - calibrated needs its evidence fields;
   - `initialPlacementState("es")` is valid, draft and "uncalibrated for es".
2. **Cross-checks:** reviewed with an unreviewed field fails; reviewed against
   an old unit hash warns (error with `--strict`).
3. **`resolvePlacementItem`:**
   - serves only reviewed and current items;
   - never a machine draft, even under `machine_draft_labelled`;
   - every placement reason;
   - English requests serve English with no fallback.
4. **`reviewWrites`** catches a placement review and a calibration write.
5. **Store:** the loader keeps placement blocks.

**item-bank (vitest)**

6. **`calibrateDifficulties`:**
   - responses for the same item id in two languages never combine (separate
     updates, separate n);
   - with no language given, results are identical to today.

**assessment-svc (node:test, no database)**

7. **Decision:**
   - non-English request, source-only gate: every subject English with
     `locale_not_certified`;
   - certifying test gate with synthetic reviewed variants for the math
     items only: math in es, reading in English with `items_not_reviewed`;
   - one unreviewed or machine-draft math item keeps math English;
   - English request: no fallback.
8. **Applying the pin:**
   - localized items carry `@es` ids, the English key, choice ids and
     skill, the provisional difficulty and `uncalibrated-for-es`;
   - an unpinned snapshot keeps its hash;
   - a rebuild after a pinned variant goes stale throws.
9. **Calibration report:** es responses never move an English item and
   English responses never move an es item; a report counts other-language
   responses and uses none.
10. **Results:**
    - the lineage carries `measuredInLanguage` per subject;
    - the finalize `placementLanguage` block from a pin and for a legacy
      session;
    - the presenter forwards the item's language.
11. **Family view projection:** `measuredInLanguage` from the record; `"en"`
    for a legacy record; `null` when unmeasured. The golden is regenerated,
    and the closed schema keeps the field.

**assessment-svc (real Postgres, local)**

12. IX01 placements contract with the updated fixture, and the existing
    DB-backed baseline suites unchanged.

**contracts, scoring, ui-state-contracts, web**

13. Contracts: the lineage and family placement accept `measuredInLanguage`,
    and records without it still parse. `schemas:check` passes after
    regeneration.
14. Scoring: an artifact with `contentLanguages: null` applies to `en`, not
    to `es`; an artifact listing `es` applies to `es`.
15. ui-state-contracts: fixture test.
16. Web: the server-wire test sees `measuredInLanguage` survive the contracts
    parse.

## Decisions recorded (prompt defaults)

1. A translated placement item is a K-T1 variant record with a required
   placement block. Each starts `reviewState: "draft"` and calibration
   `uncalibrated for <locale>`.
2. A subject is measured in the learner's instruction language only when it
   is certified for placement in that language and every selected item has a
   reviewed variant. Otherwise it is measured in English, and the result says
   so per subject.
3. Placement never serves a machine draft, whatever the L-2 setting.
4. Difficulty statistics are keyed by language. No path combines responses
   from two languages, and a locale's own parameters live only in that
   locale's record.
5. Results carry `measuredInLanguage`. Old fields are kept.

## Open decisions

1. **Starting difficulty of a translated item.**
   - Default: the English parameters as a labelled provisional prior, so a
     reviewed translation can place learners and collect its own statistics.
   - Alternative: treat `uncalibrated for <locale>` items like WS4 generated
     items (excluded from θ). No learner could then be placed in that
     language until a separate calibration study runs.
2. **Which learner axis decides.** The prompt says "instruction language",
   which is implemented. The resolver's `forAssessment()` would use the
   learner's `assessmentLocale` axis first, and could replace it with one
   line.
3. **Records written before K-T4** read as `"en"` (proven by the hard-coded
   builders). The owner may prefer `null` ("not recorded").
4. **Subject readiness.** "Every item drawn for this learner" is implemented.
   The stricter "every item of the subject in the bank" would make a
   subject's language the same for every learner, but needs the whole
   subject translated first. K-T0's per-subject certification already acts as
   the subject-level switch.
5. **Reason vocabularies.** K-T1's lowercase reasons are used here. K-T0's
   lesson state uses uppercase reasons. FE-T2 may want one vocabulary after
   both merge.
6. **Duplicated language reads.** The three reads are duplicated from
   learning-svc to avoid touching a file K-T0 edits. They should move into
   one shared helper after K-T0 merges.
