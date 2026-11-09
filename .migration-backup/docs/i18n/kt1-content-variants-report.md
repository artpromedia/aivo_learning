# Language variants in the content schemas (K-T1), Gate B report

- **Branch:** `claude/kt1-content-variants`, started from `main` at
  `19996a54`.
- **Design note:** `kt1-content-variants-design.md` (the variant format K-T2
  and K-T4 build on).
- **Draft PR:** opened by the coordinator.
- Nothing was merged, deployed or flagged. No translation, provider or AI
  call was made; no variant is `reviewed` and no reviewer is set anywhere.
  Learners are served exactly what they were before: nothing calls the
  resolver yet.

## Decisions recorded (prompt defaults)

1. Variants are per-locale sidecar files in a new package,
   `@aivo/content-variants`, read only by server-side code. The English
   schemas are unchanged apart from one optional field
   (`Skill.adultDescription`).
2. L-1 is option A: reading, writing and speech learning text stays English;
   only the support layer is translated. The choice is recorded in
   `data/policy.json`; only option A is implemented.
3. Placement items never serve a machine draft. Lessons, packs and scenes
   serve one only under K-T0's `machine_draft_labelled` setting; the default
   is reviewed only.
4. A unit (and a lesson with its scenes) is served in one language or wholly
   in English.
5. Literacy, world-language and coding units need a person's marking
   confirmation before K-T2 may draft them.
6. A variant whose English changed but which is not yet marked stale is a CI
   warning; the resolver treats it as stale at serve time either way.

## What was built, by brief item

**1. Variants for skills, placement items, lesson templates and scenes**
- **Units:**
  - skills: catalogue id, 1,946 units;
  - items: `<bankId>/<itemKey>`, 321 v2 units (v1's 12 keys are the same
    text in v2, so the newest version is the source);
  - lessons: template id, 61 served templates;
  - packs: pack id, 36 packs, which hold the functioning-level variants;
  - scenes: `sceneId`, 210 seeds; a lesson's embedded scenes are resolved
    through their scene units.
- **Field paths:** a documented grammar (`lesson.steps[#l3].choices[0].t`,
  `choices[#b].label`) with id selectors wherever array elements carry ids.
  `parseFieldPath` and `formatFieldPath` round-trip.
- **Every string is classified:** `translatable`, `learning_text`,
  `answer_bound`, `fixed`, `out_of_scope` or `unclassified`. Classification
  is default-deny, and the repository check fails on any `unclassified`
  string. Today's content has none.
- **Translatable strings found today:**

  | Domain | Translatable | Learning text | Answer-bound |
  |---|---:|---:|---:|
  | skills | 3,892 | 0 | 0 |
  | items (v2) | 1,519 | 500 | 0 |
  | lessons | 3,369 | 147 | 5 |
  | packs | 3,742 | 321 | 36 |
  | scenes | 1,450 | 125 | 16 |

- **Lesson strings covered:** step text, scaffold rungs (`hints[]`,
  `anotherWay`), check-for-understanding steps, feedback (`feedbackRight`)
  and the functioning-level variants (`adaptations.variants.<LEVEL>.prompt`).
- **Scene strings covered:** labels, captions, alt-like descriptions and
  spoken support lines.
- **v3:** the item extractor reads exactly the fields the curriculum
  branch's validator allows. A test feeds it a v3 record of that shape and a
  v3 bank file, which the check picks up. No v3 file was added to main.
- **Adult-language skill descriptions:** `Skill.adultDescription?` is added
  (no data). It is extracted as an adult-audience translatable field when
  present.

**2. The variant record**
- **Fields:** `text`, `sourceHash`, `status` (`machine_draft | reviewed |
  stale`), `origin` (`machine | human`), `provider`, `model`, `draftedAt`,
  `reviewer`, `reviewedAt`. Every key is required and unknown keys are
  rejected.
- **Status rules:** `reviewed` needs a reviewer and review time;
  `machine_draft` has no reviewer, has origin `machine`, and records its
  provider and model; `stale` may keep the reviewer of the text it
  replaced.
- **Hash:** SHA-256 of the canonical English of the one field: NFC, LF line
  ends, collapsed spaces and tabs, trimmed. Whitespace-only edits keep
  translations current.
- **No code sets a reviewer.** `markStale` only lowers a status.
  `reviewWrites(before, after)` lists any variant a run marked reviewed or
  gave a reviewer, so K-T2 can prove it wrote none. Tests cover both.

**3. Storage, server-side only**
- **Data:** `packages/content-variants/data/locales/<locale>/` holds one
  manifest per target locale (the nine scaffold files) and, later,
  `<domain>/<shard>.json` variant files. There are none yet; no translations
  were authored.
- **Entry points:**
  - `@aivo/content-variants` exports types and constants only. A test
    checks it imports no Node built-ins.
  - `@aivo/content-variants/server` holds the hashing, extraction,
    validation, resolution and loading code. Its `browser` and
    `react-native` export conditions map to a module that throws, so a
    client bundle fails at build time.
  - No package root re-exports data.
- **Loader:** `createVariantStore` loads one locale and domain on demand and
  never throws on bad data. An unreadable or invalid file is reported, and
  its variants are left out.

**4. Never-translate rules**
- **Spans:** each translatable field lists the spans a variant must keep
  verbatim. The kinds are `math`, `variable`, `code`, `glossary`,
  `target_language` and `placeholder`, all detected by documented
  deterministic rules.
- **Glossary:** the do-not-translate terms, tutor names and brand characters
  in `docs/i18n/translation-glossary.json`.
- **Found in today's content:**

  | Kind | Spans |
  |---|---:|
  | math | 441 |
  | variable | 151 |
  | target language | 483 |
  | glossary | 56 |
  | code | 5 |

- **Markers:** `data/source-markers/<domain>.json` adds spans the rules
  cannot see, releases a false positive, or moves a field between
  translatable and learning text. Each marker is pinned to the English hash
  it was written for. The files ship empty.
- **Validation:** a current variant that drops a span fails validation.

**5. Option A literacy**
- **Learning text** in reading, writing and speech units is `learning_text`
  with `targetLanguage: "en"`: passages, sentence-builder words, spelling and
  phonics word chips, answer options of scored steps, modelled words
  (`micSeed`) and articulation targets (`mouthCue.sound`, `speech.*`).
  Scenes already mark literacy activities with `lang`, and the extractor
  reads it.
- **Support layer** stays translatable: instructions, hints, glosses,
  check-in choices and the parent note (`homeworkTie`). Quoted words in
  support text are protected English spans.
- **Lingua:** the same mechanism uses the lesson's `speechTarget.lang`, the
  scene's `targetVoice` or a source's `lang`.
- **Enforcement:**
  - the validator rejects a variant on learning text;
  - the resolver always serves learning text in English.

**Validator** (`validateLocaleVariants`) and the CI gate
(`scripts/i18n/content-variants-check.mjs`):
- **Checks:** shape; a locale in the nine target locales (`en` is
  rejected); the status machine and reviewer rule; the source hash (a
  mismatch is a stale warning, an error with `--strict`; `--write-stale`
  fixes it); never-translate spans; field roles; the marking requirement;
  units in two shards; orphans; locale manifests; unclassified English.
- **CI:** added as one step in the static job of `ci.yml`.

**Resolver** (`resolveUnit`, `resolveUnitGroup`, `servingGateFromDecision`):
- **Input:** a unit, its variants, and K-T0's gate
  `{ locale, contentCertified, translationPolicy }`.
- **Output:** the localized text, or English with a reason:
  `locale_not_certified`, `marking_incomplete`, `missing`, `stale`,
  `machine_draft_not_allowed`, `invalid_variant`, or `unit_incomplete` when
  another field fell back.
- **Labelling:** `machineTranslated` says when a served unit holds a machine
  draft.
- **Not wired** into serving (K-T0 owns that).

## Changes to existing tests

None. No existing test was edited, skipped or deleted.

## Tests and commands

| Check | Result |
|---|---|
| `pnpm --filter @aivo/content-variants test` (vitest) | 9 files, 95/95 |
| `pnpm --filter @aivo/content-variants typecheck`, and `pnpm turbo typecheck --filter=@aivo/content-variants` | clean |
| `tsc --noEmit` over the package's test files too (ad hoc config, not committed) | clean |
| `pnpm i18n:content-variants` (the new gate, real content) | 0 errors, 0 warnings; also with `--strict` |
| `pnpm i18n:content-variants:test` (`node --test`, real content, v3 pickup, `--write-stale`, reviewer rule) | 8/8 |
| The new CI step's commands as written (`pnpm turbo build --filter=@aivo/content-variants... --filter=@aivo/lesson-shell...`, then both scripts) | 12/12 build tasks, check passes, 8/8 |
| `@aivo/skill-graphs`: build (`tsc`), tests, `export:check` | clean, 13/13, catalogue in sync |
| `node --test` on the CI-script tests that read `ci.yml` (verify-candidate-evidence, production-mutation-graph, db-certification, reusable-workflow-permissions, check-branch-protection) | 329/329 |
| `node scripts/ci/check-reusable-workflow-permissions.mjs` | passes |
| `pnpm i18n:single-registry` | 0 findings |
| `pnpm source:hygiene`; `check-no-placeholder-exports`; `check-no-hosted-sdk-imports`; `check-no-mock-inference`; `check-no-large-weights`; `check-service-workspace-entrypoints`; `check-curriculum-state-claims` | all pass |
| `pnpm install --frozen-lockfile` after the lockfile update | the only lockfile change is the new package's importer |

**Fail-before.** Every new test imports a module this branch adds, so none
can run on `main`. Where a test proves a check works, it does so with a
negative case:
- an unknown scene string is `unclassified`;
- a reviewed variant without a reviewer fails the gate;
- a variant made from older English is reported, then marked stale;
- a dropped math span fails validation.

**Not run here:**
- repository-wide `pnpm turbo typecheck`, `lint` and `test`: only the
  touched packages were run;
- the `apps/web` and mobile bundles: nothing imports the new package yet;
- `pnpm i18n:all`: no messages were added.

## Operator steps (not performed)

None are needed to merge. Before any language is switched on:
1. Authors mark target-language words, code tokens and variable names in
   literacy, world-language and coding units, then confirm `markingComplete`
   per unit (`data/source-markers`). Until then K-T2 cannot draft those units
   and the resolver serves them in English.
2. The review console (FE-T3) records reviews; see open decision 1 for
   where those writes land.

## Open decisions

The design note lists them in full:
1. Where review-console writes land: committed files or a table with the
   same record shape.
2. Marking scope. 756 of 1,946 skills, 126 items, 15 lessons, 14 packs and
   55 scenes need a person's confirmation before drafting. The scopes are
   listed in `policy.json`.
3. Western digits inside protected math in `ar` and `hi`.
4. Answer-bound text (spoken-answer seeds, voice expected answers, scene
   answer options) stays English until it can be translated with its key
   and K-T3's response-language matching.
5. Adult-facing lesson metadata and v3 scoring exemplars are out of scope.
6. The Stage's topic label is derived from the scene's skill code; it should
   come from the skill's `title` variant when serving is wired.
7. The TypeScript production item seeds (baseline fallback bank) are not
   covered.

## Follow-ups for the prompts built on this branch

- **K-T0:**
  - Call `servingGateFromDecision(gateInstructionalLocale(record), l2Setting)`.
  - Then call `resolveUnit` (or `resolveUnitGroup` for a lesson and its
    scenes) and report `fallbackApplied` and `reason`.
  - For the coverage report, `unit.subject`, `DOMAIN_LAYER` and the
    validator's per-domain status counts give the locale × subject × layer
    numbers.
- **K-T2:**
  - Draft only `translatable` fields of `draftable` units.
  - Send each field's `protected` spans and context.
  - Write `machine_draft` records with `sourceHash`, `provider` and `model`.
  - Run `markStale` before re-drafting.
  - Assert `reviewWrites(before, after)` is empty.
- **K-T4:** add the placement keys (review state, calibration "uncalibrated
  for <locale>") next to `fields` in the item unit entry; the schema
  rejects unknown keys today, so this is a deliberate schema change.
- **BK-F1:** `scripts/i18n/content-variants-lib.mjs` imports the built
  `getAllTemplates` from `packages/lesson-shell/dist/index.js` and the seed
  registries from the content-pack and skill-graphs roots. Whichever of
  these two branches merges second should point those paths at the new
  server entry points.
- **Devin (FE-T1 to FE-T4):**
  - The client only receives a prepared lesson. It never imports
    `@aivo/content-variants/server`.
  - The review console may import the root entry for the record types.
  - `machineTranslated` and the fallback reasons drive the language notices.
