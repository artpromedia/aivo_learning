---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# K-T0: a per-language, per-subject switch, wired into serving (Gate A design note)

Base: `origin/main` at `19996a54`. Branch `claude/kt0-locale-certification`.
This note covers the certification registry (data), the server-only loader,
the serve decision every lesson-serving path calls, the L-2 setting, the
translation section of the K-12 coverage report, and the tests. It uses the
prompt's defaults. Nothing a learner sees changes: every non-English request
still serves English with `fallbackApplied: true`, but the decision is now
made per subject by `gateInstructionalLocale`.

## What the code does today (checked)

The single switch and the unused gate:

- `services/learning-svc/src/services/instructional-locale.ts:62`:
  `INSTRUCTIONAL_CONTENT_LOCALES: readonly SupportedLocale[] = ["en"]`.
  `serveLocaleFor` (`:87-92`) clamps a requested locale to that list;
  `languageStateFor` (`:99-113`) derives `servedLocale` and
  `fallbackApplied = servedLocale !== requestedLocale`;
  `resolveInstructionalLanguageState` (`:250-271`) resolves the learner's
  instructional locale through `EffectiveLanguageResolver` and calls
  `languageStateFor`. No subject is involved anywhere.
- `packages/content-pack/src/locale-certification.ts:11-21`: the
  `LocaleCertification` record (locale, subject, interfaceTranslated,
  contentState `CERTIFIED | REVIEW_REQUIRED | UNAVAILABLE`,
  modelLanguageState `CERTIFIED | UNAVAILABLE`, direction, tts, asr,
  certificationRef). `gateInstructionalLocale` (`:44-77`) returns
  `UNAVAILABLE / CONTENT_UNCERTIFIED` unless the content is CERTIFIED with a
  non-blank certificationRef (`:51`), then `UNAVAILABLE /
  MODEL_LANGUAGE_UNAVAILABLE` unless the model language is CERTIFIED
  (`:60`). It is exported from the package root
  (`packages/content-pack/src/index.ts:110-116`) and called only by its unit
  test (`src/__tests__/locale-certification.test.ts`). No records exist.
- `packages/content-pack/src/domain-capabilities.ts:9-26`: the 16
  `CANONICAL_SUBJECTS`, identical to `SUBJECT_IDS` in
  `packages/aivo-intelligence-contracts/src/vocabulary.ts:36-53`.
  `TUTOR_SUBJECTS` (`vocabulary.ts:57-72`) maps each tutor to its subjects;
  Sage (reading, writing) and Compass (executive-function, life) span two.
- learning-svc does not depend on `@aivo/content-pack`
  (`services/learning-svc/package.json`); neither does assessment-svc.
  `@aivo/content-pack` publishes `dist` and `package.json` only
  (`packages/content-pack/package.json` `files`), and the service image is a
  `pnpm deploy --prod` bundle (`docker/Dockerfile.service`), so a data file
  must be listed in `files` to reach a running pod.

The lesson-serving paths the prompt lists:

1. **Lesson prepare.** `services/learning-svc/src/routes/lesson-shell.ts:1529-1554`
   resolves `languageState` once, before any gate can return, and takes
   `servedLocale` from it. The `state()` closure (`:1561-1606`) puts
   `languageState` on every prepare outcome. After composition
   (`:3416-3430`) the served locale is written to the plan row
   (`contentLocale: servedLocale`, `:3972`), the readiness event (`:3897`),
   the conformance check (`:3511`) and the explainer call (`:4098`). The
   subject of the lesson is the tutor's: `identity.subject` is a display
   label ("Reading & Writing"); the canonical ids come from
   `TUTOR_SUBJECTS[tutorSlug]` (used at `:3704`).
2. **Generated-script cache key.** The prepare route builds the cell with
   `locale: servedLocale` for the main generation cell (`:3142`), the
   open-topic cell (`:2788`) and the empty-cell path (`:2972`), then calls
   `resolveCertifiedTemplate` (`:2804`, `:2988`, `:3173`) and
   `resolveLeveledTemplate` (`:2807`, `:2991`, `:3177`).
   `services/learning-svc/src/services/lesson-script-generator.ts:283-288`
   `generatedScriptLocaleFor` clamps against `INSTRUCTIONAL_CONTENT_LOCALES`,
   applied inside `resolveLeveledTemplate` (`:605-619`) before the cache read
   and write (`generated_lesson_scripts.locale`, `:886`, `:928`, `:958`) and
   the grounding key (`:339`). `resolveCertifiedTemplate` (`:1042-1047`)
   reads the promoted-script cache with the caller's cell as given, with no
   clamp. The generator sends no language instruction to the model
   (`content-generator.ts` mentions no locale or language except a tutor
   name at `:180`).
3. **Certified-variant key.** `lesson-shell.ts:3292-3302` builds the
   `CertifiedVariantKey` with `locale: servedLocale`;
   `services/learning-svc/src/services/content-variant-gate.ts:90-127`
   `selectCertifiedVariant` matches `authored_variant_certifications.locale`
   (`:103`) and `queueContentVariantRequest` (`:136-200`) writes the key's
   locale on the request row. Neither clamps.
4. **Explainer profile.** `services/learning-svc/src/services/lesson-explainer.ts:252-257`
   `explainerLocaleFor` clamps to `SUPPORTED_EXPLAINER_LOCALES = ["en"]`
   (`packages/lesson-media/src/types.ts:458`, the storyboard composer's own
   capability); `safeExplainerProfile` (`:266-299`, locale at `:292`) is the
   one place every explainer profile is derived, called by
   `ensureExplainerForSession` (`:384`) and by the expanded-explanation path
   (`services/learning-svc/src/services/lesson-explanations.ts:226-232`,
   which passes `locale: "en"`).
5. **Baseline.** assessment-svc builds every baseline snapshot in English:
   `services/assessment-svc/src/services/assessment-bank-db.ts:289-309`
   (`SERVED_CONTENT_LANGUAGE = "en"`; items in another recorded language are
   excluded), `makeSnapshot({ contentLanguage: "en" })` for legacy selection
   (`:526-533`) and discovery-v1 (`:695-701`), and the dev seed
   (`services/assessment-svc/src/services/baseline-bank-provider.ts:87-92`).
   The presenter forwards `snapshot.contentLanguage` to ai-svc
   (`baseline-item-presenter.ts:580`). The baseline does not resolve the
   learner's instruction language at all; `contentLanguage` is not part of
   the snapshot hash (`baseline-bank.ts:215-224`).

Related, not in the prompt's list:

- `services/learning-svc/src/services/language-context.ts:129-156` is a
  second, per-locale matrix ("en" certified, the other platform locales
  interface-only) feeding the plan's `language` block (`lesson-shell.ts:2700-2706`)
  and `GET /api/learning/language-capability`. It agrees with the gate today
  (English only). It is left unchanged and listed as a follow-up.
- Resume and replay paths (`lesson-shell.ts:1498-1508`, `:1635-1645`,
  `:2064-2090`) return a stored lesson under a freshly resolved
  `languageState`; sessions do not record their content locale. Every
  stored session is English today, so this is a follow-up for the first
  non-English serve, not a K-T0 change.

## 1. The registry (data)

`packages/content-pack/data/locale-certification/<locale>.json`, one file per
locale (en, es, fr, de, pt, zh, ja, ko, ar, hi), each holding exactly one
`LocaleCertification` record per canonical subject (16), so 160 records:

```json
{
  "kind": "aivo.locale-certification/1",
  "locale": "es",
  "translationServing": "reviewed_only",
  "note": "…state rule, see docs/i18n/kt0-locale-certification-design.md…",
  "records": [
    { "locale": "es", "subject": "math", "interfaceTranslated": true,
      "contentState": "UNAVAILABLE", "modelLanguageState": "UNAVAILABLE",
      "direction": "ltr", "tts": "UNAVAILABLE", "asr": "UNAVAILABLE" }
  ]
}
```

Values, and where each comes from:

| Field | English | Other 9 locales | Basis |
|---|---|---|---|
| contentState | CERTIFIED | UNAVAILABLE | prompt (English baseline); state rule below |
| certificationRef | `source-language-baseline:en:<subject>` | absent | confirmed by the owner, 2026-11-06 (open decision 1) |
| modelLanguageState | CERTIFIED | UNAVAILABLE | English: source-language baseline (open decision 2); others: K-T3, no evaluation has run |
| interfaceTranslated | true | true | `docs/i18n/i18n-release-certification.md` (all 10 UI catalogues ship) |
| direction | ltr | ltr, except ar = rtl | `docs/i18n/rtl-audit.md` |
| tts | AVAILABLE_LOCAL | UNAVAILABLE | tutor voices are device speech synthesis fixed to `en-US` (`packages/stage-runtime/src/useTTS.ts:13-27`) |
| asr | CONSENT_REQUIRED | UNAVAILABLE | speech evaluation accepts `en-US` only (`services/speech-eval-svc/src/routes/capabilities.ts:28-42`) and capture needs the voice-capture consent |
| translationServing | reviewed_only | reviewed_only | L-2 default |

tts and asr are provisional summaries; K-T3 replaces them with the measured
per-device state. The gate passes them through and never decides on them.

**State rule (REVIEW_REQUIRED vs UNAVAILABLE).** The record states follow the
same meaning as `CONTENT_REVIEW_REQUIRED` in
`domain-capabilities.ts:63-78`: "review required" means content exists and
waits for a person.

- `UNAVAILABLE`: no localized instructional unit (skill text, placement
  item, lesson) exists for this locale and subject.
- `REVIEW_REQUIRED`: at least one localized unit exists (machine draft or
  reviewed) and no person has certified the subject.
- `CERTIFIED`: set only by a person, with a certificationRef.

Nothing in any schema holds another language today (K-T1 adds variants), so
all 144 non-English records are `UNAVAILABLE`. Marking them
`REVIEW_REQUIRED` would claim work is waiting for review when none exists.
The coverage report's translation section prints each record's state next to
its counts and flags a record whose state disagrees with the counts, so the
record moves to `REVIEW_REQUIRED` in the same change that adds the first
draft.

## 2. Code (content-pack)

**Pure module, client-safe** (`packages/content-pack/src/locale-certification.ts`,
existing file, existing exports unchanged; new subpath export
`@aivo/content-pack/locale-certification`; the package root index is not
edited):

- `SOURCE_CONTENT_LOCALE = "en"`, `TRANSLATION_SERVING_POLICIES =
  ["reviewed_only", "reviewed_and_machine_labelled"]`,
  `DEFAULT_TRANSLATION_SERVING = "reviewed_only"`,
  `TRANSLATION_VARIANT_STATUSES = ["machine_draft", "reviewed", "stale"]`,
  `CONTENT_SERVE_PURPOSES = ["lesson", "placement"]`.
- `buildLocaleCertificationRegistry(files)`: zod-validates each file and
  returns `{ registry, issues }`. Rules: known kind; one file per locale;
  every record's locale equals its file's; exactly one record per canonical
  subject; one direction per locale; `CERTIFIED` needs a non-blank
  certificationRef; the source-locale file is present. It does **not** forbid
  non-English `CERTIFIED`: the record is the switch a person flips. A guard
  test on the committed data does (section 6).
- `certificationFor(registry, locale, subject)`,
  `translationServingFor(registry, locale, purpose)` (placement always
  `reviewed_only`), `servableLocales(registry)`.
- `decideContentLocale(registry, input)`, the one serve decision:

  ```ts
  input: {
    requestedLocale: string;          // base code, e.g. "es"
    subjects: readonly string[];      // canonical subjects of the content
    purpose: "lesson" | "placement";
    // Present only on a path that stores per-locale variants of an English
    // unit. Absent = the path keys content by locale (cache key, variant
    // matrix), so the gate alone decides.
    translation?: { variant: null }
      | { variant: { locale; sourceHash; status }; currentSourceHash: string };
  }
  → {
    requestedLocale, servedLocale, fallbackApplied, fallbackReason,
    machineTranslated, translationServing, direction,
    gates: [{ subject, decision: LocaleGateDecision | null }],
  }
  ```

  1. The source locale always serves (it is what every fallback serves);
     its records are still gated and reported.
  2. Any other locale serves only if every subject has a record and
     `gateInstructionalLocale` returns `AVAILABLE` for each. Otherwise
     English, with `fallbackReason` `SUBJECT_UNRESOLVED` (no subjects),
     `NO_CERTIFICATION_RECORD`, `CONTENT_UNCERTIFIED` or
     `MODEL_LANGUAGE_UNAVAILABLE` (the gate's own reasons).
  3. With `translation`: no variant (or one for another locale) =
     `TRANSLATION_MISSING`; status `stale` or a source hash that differs from
     the current English hash = `TRANSLATION_STALE`; `machine_draft` serves
     only when the locale's setting is `reviewed_and_machine_labelled` and
     the purpose is a lesson (then `machineTranslated: true`, the label),
     else `MACHINE_TRANSLATION_NOT_ALLOWED`; `reviewed` serves.
  4. `fallbackApplied` is always present and always equals
     `servedLocale !== requestedLocale`.

  An unloadable registry is represented as a source-only registry with
  `status: "unavailable"`; every non-English decision then falls back with
  `REGISTRY_UNAVAILABLE`.

**Server-only loader** (`packages/content-pack/src/server/locale-certification-registry.ts`,
new subpath export `@aivo/content-pack/server/locale-certification`; not
re-exported from the root, so a client bundle never pulls `node:fs` or the
data): `LOCALE_CERTIFICATION_DATA_DIR`, `readLocaleCertificationFiles(dir)`,
`loadLocaleCertificationRegistry(dir?)` (throws
`LocaleCertificationRegistryError` with the issues). `files` gains
`data/locale-certification` only (not the other data directories), so the
records ship in every service bundle that depends on the package. This keeps
out of BK-F1's way: the root index is untouched and the loader lives in its
own server module.

## 3. Wiring into serving

learning-svc and assessment-svc gain a `@aivo/content-pack` workspace
dependency (lockfile `link:` entries only).

learning-svc, `instructional-locale.ts`:

- The registry is loaded once, lazily, through the server loader. A load
  failure is logged once and becomes the unavailable registry above:
  English for everyone, said honestly.
- `lessonSubjectsFor(tutorSlug)` = `TUTOR_SUBJECTS[tutorSlug] ?? []`. An
  umbrella tutor serves in a locale only when **all** its subjects are
  certified (open decision 4).
- `decideServingLocale({ path, requestedLocale, subjects, purpose,
  translation })` wraps `decideContentLocale` and is the only caller of it
  in the service; `path` names the serving path for logs and for the
  test observer.
- `serveLocaleFor(requested, subjects?)` and `languageStateFor({ …,
  subjects? })` keep their signatures (a missing `subjects` means every
  canonical subject must be certified, the strictest reading).
  `InstructionalLanguageState` gains `fallbackReason`, `machineTranslated`
  and `direction` (additive; web and mobile read only the three existing
  fields, `apps/web/src/lib/lesson-shell/useLessonSession.ts:197-214`).
- `INSTRUCTIONAL_CONTENT_LOCALES` stays exported, now **derived** from the
  registry (locales with at least one servable subject; `["en"]` today) and
  marked as a summary that never decides a serve.
- `reconcileServedContentLocale(state, contentLocale)` and
  `contentLocaleOfSource(contentSource, servedLocale)`: authored and
  authored_fallback content is English (no localized template variants exist
  until K-T1); generated and authored_variant content is in the locale it was
  keyed by. If the composed lesson's language differs from the decision, the
  state is corrected (`TRANSLATION_MISSING`). This is a no-op today.

Per path:

1. **Lesson prepare** (`lesson-shell.ts`): pass
   `subjects: lessonSubjectsFor(tutorSlug)` to
   `resolveInstructionalLanguageState`; after composition reconcile
   `languageState` with the served content source and use its
   `servedLocale` for the plan row, readiness event, conformance check and
   explainer call.
2. **Generated-script cache key**: `generatedScriptLocaleFor(requested,
   tutorSlug?)` calls the gate; `resolveLeveledTemplate` passes the cell's
   tutor, and `resolveCertifiedTemplate` now applies the same clamp before
   its cache read.
3. **Certified-variant key**: `certifiedVariantLocaleFor(locale, tutorSlug)`
   in `content-variant-gate.ts`, applied in `selectCertifiedVariant` and
   `queueContentVariantRequest`. A certified locale matches that locale's
   certified variant rows (the localized variant); an uncertified one is
   matched against English rows, as today.
4. **Explainer profile**: `explainerLocaleFor(requested, tutorSlug?)` calls
   the gate first, then keeps the composer clamp (`SUPPORTED_EXPLAINER_LOCALES`
   is a fact about the composer, not a certification).
   `safeExplainerProfile` passes its `tutorSlug`.
5. **Baseline** (assessment-svc, new `src/services/placement-locale.ts`):
   `placementLanguageFor({ requestedLocale, subjects })` calls the gate with
   purpose `placement` (reviewed only, whatever the L-2 setting) and
   `translation: { variant: null }`, because no reviewed placement-item
   variant exists until K-T4. The three `makeSnapshot` call sites take
   `contentLanguage` from it, over the snapshot's subjects (`ela` spans
   reading and writing). `BuildFromDbParams` / `BuildSnapshotParams` gain an
   optional `instructionalLocale`; no caller passes it yet (K-T4 resolves
   the learner's language and reports the fallback in the result), so the
   gate is asked for English and the snapshot stays `"en"`, byte-identical.

## 4. L-2 setting

`translationServing` per locale file, `reviewed_only` everywhere (default).
`reviewed_and_machine_labelled` lets a certified subject serve a lesson unit
whose variant is a machine draft, with `machineTranslated: true` on the
decision and the language state. Placement ignores the setting
(`translationServingFor` returns `reviewed_only` for purpose `placement`).
It is repository data, not a feature flag or environment variable.

## 5. Coverage report translation section

New module `scripts/curriculum/k12-translation-coverage.mjs` holds all the
logic and its tests (`scripts/curriculum/__tests__/k12-translation-coverage.test.mjs`).
The generator change is one import line, one field on the report object
(`translation: await translationCoverageSection({ repoRoot, skills, templates })`)
and one line in `renderMarkdown`; the curriculum branch's edits to the same
file sit elsewhere in it.

Per target locale (9) x subject (16) x layer:

- `skill_text`: catalogue skills (`packages/skill-graphs/data/catalogue.generated.json`);
- `items`: assessment bank items (`packages/item-bank/data/assessment-bank-v*.json`,
  legacy subjects canonicalized through `canonicalizeSubject`, `ela` to reading);
- `lessons`: authored templates (`getAllTemplates()`), attributed to a subject
  through their graph skills, else the tutor's first subject; homework frames
  are counted as unattributed.

Each cell: `units`, `missing`, `machineDraft`, `stale`, `reviewed`, plus the
record's `contentState` and `recordMatchesCounts`. A unit's English source
hash is SHA-256 over its learner-visible English text. Variants come from a
loader that returns none today (K-T1 adds the store), so every unit counts as
missing and the report says so. The report is regenerated on this branch and
must be regenerated again after `curriculum/k12-3-grade-4-items` merges.

## 6. Error handling and compatibility

- Registry unreadable or invalid: logged once, English served everywhere with
  `fallbackApplied: true` and `fallbackReason: "REGISTRY_UNAVAILABLE"`; never
  a blocked lesson. CI catches it first (content-pack data test).
- Every existing export keeps working: `INSTRUCTIONAL_CONTENT_LOCALES`,
  `serveLocaleFor(requested)`, `languageStateFor(args)`,
  `generatedScriptLocaleFor(requested)`, `explainerLocaleFor(requested)`,
  `gateInstructionalLocale`, and the root index exports.
- Response: `languageState` keeps `requestedLocale`, `servedLocale`,
  `fallbackApplied`, `source`, `clientLocale`; three fields are added.
- No migration, no database change, no flag, no environment variable.
- Baseline snapshots: `contentLanguage` stays `"en"` and is outside the hash,
  so pinned sessions verify unchanged.

## 7. Tests (each fails before and passes after)

content-pack (vitest):

1. The committed registry loads: 10 locales x 16 subjects, no issues.
2. Only English is CERTIFIED, each English record carries the
   `source-language-baseline:en:<subject>` ref, every non-English record is
   UNAVAILABLE with model language UNAVAILABLE, and every locale defaults to
   `reviewed_only`.
3. Validation rejects a duplicate subject, a missing subject, a CERTIFIED
   record without a ref, mixed directions and a missing source file.
4. **Non-certified locale never serves non-English content**: for every
   committed non-English locale and subject, and for each uncertified
   fixture shape (REVIEW_REQUIRED, CERTIFIED without ref, CERTIFIED with
   model UNAVAILABLE, no record), the decision serves English.
5. **fallbackApplied is always present** and equals `served !== requested`
   across every decision above.
6. **Certified locale serves the localized variant**: a fixture registry
   certifying es/math serves `es` (keyed path) and serves a reviewed `es`
   variant whose hash matches.
7. **Stale translation falls back to English**: status `stale`, or a
   variant whose source hash differs from the current English hash.
8. L-2: a machine draft falls back under `reviewed_only`, serves labelled
   under `reviewed_and_machine_labelled`, and never serves for placement.
9. An umbrella subject set serves only when every subject is certified.
10. The server loader reads the data directory; the root index does not
    export the loader.

learning-svc (node:test, no database):

11. Existing `instructional-locale.test.ts` cases pass unchanged.
12. With the committed registry every non-English locale, for every tutor,
    serves English with `fallbackApplied: true` and a `fallbackReason`.
13. Each serving path calls the gate (test observer records the path):
    prepare state, generated-script key (`generatedScriptLocaleFor`,
    `resolveLeveledTemplate` store read, `resolveCertifiedTemplate`),
    certified-variant key, explainer profile.
14. With a fixture registry certifying es/math: the prepare state, the
    generated-script key (store sees `es`) and the certified-variant key
    serve `es` for Nova and English for Sage; the explainer stays English
    (composer clamp); reconciliation corrects an authored English serve to
    `en` with `TRANSLATION_MISSING`.

assessment-svc (node:test, no database):

15. `placementLanguageFor` serves English for every non-English locale, and
    for a fixture where es is certified for every subject (no reviewed item
    variant exists), and records the `baseline` path; the dev-seed snapshot
    still carries `contentLanguage: "en"` and the same pool hash.

Coverage module (node:test):

16. Counts missing, machine draft, stale (status or hash drift) and reviewed
    per locale x subject x layer from synthetic units and variants; flags a
    record whose state disagrees with its counts; output is deterministic.

## Decisions recorded

- English is the source-language baseline and the only CERTIFIED locale
  (prompt). No other record is CERTIFIED, and no translation is marked
  reviewed.
- Non-English records are UNAVAILABLE under the state rule in section 1.
- L-2 defaults to `reviewed_only` for every locale; placement is always
  reviewed only.
- The registry is data under `packages/content-pack/data/locale-certification/`,
  loaded server-side only.
- Serving behaviour is unchanged today.
- The English `certificationRef` convention is
  `source-language-baseline:en:<subject>`. The owner confirmed it on
  2026-11-06 (open decision 1).

## Open decisions (the defaults above are implemented)

1. **English certificationRef convention.** Decided: the owner confirmed
   `source-language-baseline:en:<subject>` on 2026-11-06. It names the basis (English is
   the language every lesson is authored in) rather than a review. The owner
   may prefer a reference to an English content-review record per subject
   (for example a row of `docs/release/lesson-coverage-register.json`) once
   English review completes; the subject catalogue itself is still
   `CONTENT_REVIEW_REQUIRED` (`domain-capabilities.ts:179`).
2. **English modelLanguageState.** Set CERTIFIED as part of the same
   baseline, because the gate requires it and English is the language every
   model call already runs in. No English language evaluation is recorded
   in this registry; the owner may want the ref to point at one.
3. **Generated scripts before K-T3.** The lesson generator sends no
   language instruction (`content-generator.ts`). The gate's
   modelLanguageState check covers this only if nobody sets a non-English
   model language to CERTIFIED before K-T3 passes `responseLanguage`. The
   alternative is a second, code-level clamp on the generator (like the
   explainer composer's); not added, to keep one switch.
4. **Umbrella tutors.** Sage and Compass serve in a locale only when both
   of their subjects are certified. The alternative is to gate on the
   composed lesson's own subject, which the prepare route does not know when
   it resolves the language.
5. **tts / asr values** in the records are provisional until K-T3 measures
   them per device.

## Follow-ups (not in K-T0)

- `language-context.ts` (Workstream 9 matrix) should read the registry once
  a non-English subject is certified, so the plan's `language` block and
  `GET /api/learning/language-capability` agree with the gate.
- Sessions should persist their served content locale, and resume/replay
  should report it, before the first non-English serve.
- K-T1 supplies localized variants and the variant loader the coverage
  section reads; K-T4 passes the learner's instruction language to the
  baseline and reports the fallback in the result.
