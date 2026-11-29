# Language variants in the content schemas (K-T1, Gate A design note)

Base: `main` at `19996a54`. Branch `claude/kt1-content-variants`. Nothing is
merged or deployed. This note defines the variant format that K-T2 (the
translation pipeline) and K-T4 (placement in other languages) build on, so it
states every rule they rely on: how a unit and a field are addressed, how the
English source is hashed, the status machine, the never-translate markers,
the option A literacy rule, the per-locale files, the validator and the
resolver. Nothing in this prompt changes what a learner is served: no caller
is wired to the resolver, and every lesson still serves English.

## What the code does today (checked)

- **No content schema holds another language.**
  - Skills: `packages/skill-graphs/src/types.ts:87-93` has `title` and the
    learner-facing `description` ("I can …") only. There is no adult-language
    description yet; BK-F2 says "once seeded".
  - Placement items: `packages/item-bank/data/assessment-bank-v1.json` and
    `-v2.json` (bank `baseline-core`, versions 1.0.0 and 2.0.0) carry
    `prompt`, `choices[{id,label}]` and `hints[]` in English. The 12 v1 item
    keys all reappear in v2 with identical text (checked by script). The
    authoring schema has `accessibility.altText` / `captions`
    (`packages/item-bank/src/schema.ts:100-104`) and a single `locale`
    (`:130`), not per-language text.
  - v3 records exist only on `curriculum/k12-3-grade-4-items`.
    `scripts/curriculum/k12-3-validate-bank.mjs` there allows exactly
    `itemKey, skillId, evidenceStatement, difficulty, gradeBand, subject,
    provenance, reviewer, prompt, choices, answerKey, response` and rejects
    any other field ("unexpected field"). So variants cannot be added inline
    to v3 records.
  - Lesson templates: `packages/lesson-shell/src/types.ts` `stepSchema`
    (`:220` prompt, `:222` simplePrompt, `:287` hints, `:289` anotherWay,
    `:320` feedbackRight, `:325` isCheck). `getAllTemplates()`
    (`templates/index.ts:98`) returns 61 served templates; their 25 embedded
    scenes are all exact copies of seed scenes apart from the learner topic
    label (`withLearnerSceneSkills`, `:54`).
  - Content packs: `packages/content-pack/src/types.ts:144-146`
    `LevelVariant.prompt` is the functioning-level variant text; 36 packs in
    `SEEDED_PACKS` (`seeds/index.ts:61`).
  - Scenes: `packages/content-pack/src/scene-spec.ts:1048` `sceneSpecSchema`
    (210 seeds, `scenes/index.ts:57`). Target-language content is already
    marked per element: `sources[].lang` (`:145`), literacy activities' `lang`
    (`:352-353`, 30 seeds: `en` for Sage/Echo, `es-ES`/`fr-FR`/`ja`/`ar` for
    Lingua), and the scene's `targetVoice` (`:1071`).
- **The serving switch:** `INSTRUCTIONAL_CONTENT_LOCALES = ["en"]`
  (`services/learning-svc/src/services/instructional-locale.ts:62`).
  `gateInstructionalLocale` (`packages/content-pack/src/locale-certification.ts:44`)
  is exported (`src/index.ts:112`) and called by no serving path. K-T0 is
  wiring it in parallel.
- **Hashing precedent:** packs sign a SHA-256 content digest
  (`packages/content-pack/src/digest.ts:36`); the bank importer freezes a
  bank version under a content hash of its items
  (`packages/db/scripts/import-assessment-bank.ts:72`). Writing variants
  inline into bank items would change that hash and force a new bank version
  for every translation.
- **Locale registry:** `SUPPORTED_LOCALES` in
  `packages/i18n-contract/src/index.ts:27` is the only allowed list;
  `scripts/check-locale-single-registry.mjs` fails CI on a re-declared list.
- **Glossary:** `docs/i18n/translation-glossary.json:6-10`:
  `doNotTranslate.terms`, `tutorNames.terms` and `tutorNames.brandCharacters`.
- **Bundles (BK-F1):** the `@aivo/content-pack` root re-exports the seed
  registries; BK-F1 is splitting client and server entry points in parallel.

## 1. Where variants live

A new workspace package, `@aivo/content-variants` (`packages/content-variants`),
owns the format, the per-locale data and the server-side code. Variants are
sidecar files keyed by a stable unit id and field path; the English schemas
stay as they are (one additive optional field, `Skill.adultDescription`, see
section 9). Sidecars, not inline fields, because:

- an inline field would ship every language to every client (BK-F1);
- v3 records reject unknown fields, and inline text would change frozen bank
  content hashes;
- one file per locale lets K-T2 write and review one language at a time.

Entry points:

| Entry | Contents | Who may import |
|---|---|---|
| `@aivo/content-variants` | types, constants, field-path parse/format. No data, no `node:` imports. | anyone (the review console, BFFs) |
| `@aivo/content-variants/server` | hashing, unit extractors, never-translate detection, validator, resolver, file loader | servers and scripts only |

The `./server` export maps the `browser` and `react-native` conditions to a
module that throws on import, so a web client or Metro bundle that reaches it
fails at build time. No package root re-exports any data. The package depends
only on `@aivo/i18n-contract` (locales) and `@aivo/aivo-intelligence-contracts`
(canonical subjects); it never imports the content packages, so content
packages can depend on it later without a cycle. A repository script,
`scripts/i18n/content-variants-check.mjs`, connects the built content
packages to the validator.

### Data layout

```
packages/content-variants/data/
  policy.json                               L-1 literacy option and marking scopes
  source-markers/<domain>.json              never-translate markers on the English (5 files, empty)
  locales/<locale>/manifest.json            one per target locale (9 files: the scaffold)
  locales/<locale>/<domain>/<shard>.json    variant files (none yet; K-T2 writes them)
```

Domains: `skills`, `items`, `lessons` (lesson-shell templates), `packs`
(content packs) and `scenes`. Recommended shards (not enforced): skills by
canonical subject, items by bank id and subject, lessons and scenes by
tutor, packs by subject. A unit may appear in only one shard of its locale.

## 2. Units and field paths

| Domain | Unit id | English source |
|---|---|---|
| skills | catalogue id (`normalizeCurriculumSkillId(seed id)`, as in `catalogue.generated.json` and v3 `skillId`) | `SEED_GRAPHS` |
| items | `<bankId>/<itemKey>` (`baseline-core/math-k-add-ducks-04`, `assessment-bank-v3/k12.v3.<skill>.e0.easier`) | the newest bank version of that id in the repo |
| lessons | template id (`lingua.greetings-in-spanish.v1`) | `getAllTemplates()` (served copies) |
| packs | pack id | `SEEDED_PACKS` |
| scenes | `sceneId` | `SEED_SCENES` |

A lesson's embedded `steps[].scene` belongs to the scene unit (all 25 are seed
copies), so the lesson unit records `sceneRefs` and skips that subtree. A
caller resolves a lesson and its scenes together (section 7).

**Field path grammar** (`parseFieldPath` / `formatFieldPath`, round-trip
tested):

```
path      = name *( "." name / "[" index "]" / "[#" id "]" / "[" quoted "]" )
name      = (ALPHA / "_" / "$") *(ALPHA / DIGIT / "_" / "$")
index     = 1*DIGIT
id        = 1*( any character except "]" and "\" / "\" any )   ; "\]" and "\\" escape
quoted    = JSON string                                        ; for keys that are not names
```

An array is addressed by `[#id]` when every element is an object with a
unique, non-empty string `id`; otherwise by `[index]`. Examples:
`lesson.steps[#l3].choices[0].t`, `choices[#b].label`, `hints[1]`,
`activities[#math-k-inst-01].adaptations.variants.LOW_VERBAL.prompt`,
`bandActivity.nodes[#rabbit].label`, `answer.accepted["link:0"][0]`.
Reordering id-bearing arrays keeps paths; reordering index-addressed arrays
changes the English at a path, which the source hash then reports as stale.

## 3. Field roles (what may be translated)

The extractor classifies every string in a unit:

| Role | Meaning | Variants allowed |
|---|---|---|
| `translatable` | support-layer copy: instructions, prompts, hints, feedback, glosses, labels, captions, alt text, spoken support lines | yes |
| `learning_text` | the learning itself, in a target language (`targetLanguage` set): option A passages, spelling and phonics words, articulation targets; Lingua target-language text | no |
| `answer_bound` | text an answer is checked against (`micSeed`, pack `expectedAnswer`, scene `answer.options`/`correct`, and any scene string equal to a string under `answer`) | no (see open decision 4) |
| `fixed` | ids, enums, codes, emoji-only or number-only strings, citations, proper names | no |
| `out_of_scope` | adult metadata K-T1 does not cover (rubrics, level-adaptation statements, evidence notes, review blocks, v3 scoring exemplars) | no |
| `unclassified` | a string no rule recognises | no; the repository check fails while any exists |

Each field also carries `audience` (`learner` or `adult`) and context for
K-T2: for lessons the step id, kind and stage, for packs the functioning
level. The unit carries the subject, grade band and title.

Per domain, the translatable fields are:

- **skills:** `title` (learner narration and adult label), `description`
  (learner language), `adultDescription` (adult language, when present).
- **items (v1, v2, v3):** `prompt`, `choices[#id].label`, `hints[i]`,
  `feedback`, `accessibility.altText`, `accessibility.captions`,
  `assets[#id].caption`. v3 `response.exemplar` and `response.criteria` are
  scorer-facing (`out_of_scope`). v3 records are read with exactly the
  fields its validator allows, so the extractor applies to v3 when that
  branch merges and no v3 file changes on main.
- **lessons:** lesson `title`, `objective`, `why`, `already[]`, `byEnd`,
  `nextUp`, `homeworkTie`; per step `prompt`, `simplePrompt`, `title`,
  `chunks[]`, `vocab[]`, `choices[].t`, `subjects[].t`, `items[].t`,
  `hints[]` (the scaffold rungs), `anotherWay`, `feedbackRight`, `brainWhy`,
  `readAloud`, `micLabel`, `runLine`, `mouthCue.tip`, visual captions, bar
  and number-line labels, passage glosses. Check-for-understanding steps
  (`isCheck`) are ordinary steps and carry the same fields.
- **packs:** activity `title`, `prompt`, `choices[#id].label`, asset `alt`
  and caption `label`, and the functioning-level variants
  `adaptations.variants.<LEVEL>.prompt`.
- **scenes:** the copy block (`prompt`, `greet`, `nudge`, `oops`, `win`,
  `another`), labels (zones, sources, cards, pads, activity labels),
  captions, hints, questions, spoken lines (`speech.hint`,
  `bandActivity.say` outside literacy, partner `turns[].line` outside
  literacy) and alt-like descriptions (`describe`).

## 4. Never-translate markers

Every translatable field carries `protected`: a list of
`{ kind, text, start, end, lang?, origin }` spans in the English. A variant
must contain each span's `text` verbatim, at least as many times as the
English does. Kinds:

| Kind | Detected automatically | Example |
|---|---|---|
| `math` | fractions; expressions of numbers, single-letter variables and operators `+ − - × ÷ * / = < > ≤ ≥ ≠ ^` with at least one operator; tokens with sub/superscript digits; a lone comparison sign | `1/2`, `x + 3 − 3 = 7 − 3`, `H₂O`, `m²`, `>` |
| `variable` | lowercase `x y z n m k` standing alone in math, science, engineering and coding units | `Solve for x.` |
| `code` | backtick spans, `snake_case` and `camelCase` identifiers everywhere; `name(…)` calls and `a.bc` member access in coding units | `` `print()` ``, `moveRight`, `pH` |
| `glossary` | the glossary's do-not-translate terms, tutor names and brand characters, case-sensitive, whole words | `AIVO`, `IEP`, `Lingua` |
| `target_language` | in literacy and world-language units: text in double quotes (`"…"`, `“…”`) or in single quotes that open after a non-letter and close before one (so `don't` is not a quote), Spanish `¡…!` and `¿…?` spans, and the head of a `term — gloss` vocabulary entry | `"sun"`, `'cat'`, `¡Hola!`, `hola — hello` |
| `placeholder` | `{name}` and `<tag>` | `{count}` |

Numbers alone are not protected: K-T2 checks them with locale formatting.
A string with no letters at all (`"3"`, `"1/2"`, an emoji) is `fixed`: there
is nothing to translate. In a world-language unit whose language the content
does not state, quoted spans carry `lang: "und"` until a marker sets
`targetLanguage`.

Automatic rules cannot find every target-language word (Echo: `star ⭐ or
soup 🍜`; Lingua: `OH-la`). So explicit markers live in
`data/source-markers/<domain>.json`:

```json
{
  "schema": "aivo.content-variants.source-markers/1",
  "domain": "lessons",
  "units": {
    "echo.the-s-sound.v1": {
      "fields": {
        "lesson.steps[#e5].prompt": {
          "sourceHash": "sha256:…",
          "protect": [
            { "kind": "target_language", "lang": "en", "text": "star" },
            { "kind": "target_language", "lang": "en", "text": "soup" }
          ]
        },
        "lesson.steps[#e2].choices[0].t": { "sourceHash": "sha256:…", "role": "translatable" }
      },
      "markingComplete": { "unitSourceHash": "sha256:…", "by": "<author>", "at": "<ISO time>" }
    }
  }
}
```

- A field marker can add spans (`protect`), drop an automatic glossary span
  that is a common word here (`release: ["Compass"]`), or change the role
  between `translatable` and `learning_text`.
- Every marker is pinned to the source hash it was written for; a changed
  English field ignores its marker.
- **Marking scopes:** units in literacy subjects (option A), world languages
  and coding are `markingRequired`. Such a unit is draftable only when
  `markingComplete.unitSourceHash` equals its current unit hash: a person has
  confirmed every target-language word, code token and variable name is
  marked. The validator rejects a machine draft or reviewed variant in a
  unit that is not draftable, and the resolver serves English for it.
- The marker files ship empty. Marking is content work for authors; I do
  not add markers for real content in this prompt.

## 5. Option A literacy (decision L-1)

`data/policy.json` records `{ "literacy": { "decision": "L-1", "option": "A",
"subjects": ["reading", "writing", "speech"], "targetLanguage": "en" } }`.
Only option A is implemented; another value fails validation with "not
implemented". Under option A, in units whose canonical subject is reading,
writing or speech:

- `learning_text` with `targetLanguage: "en"`:
  - lessons: passage `sentences[]`, sentence-builder `words[]`, passage
    `terms[].term`, `micSeed`, `mouthCue.sound`, and `choices[].t` and
    `items[].t` on scored steps (`mcq`, `guided`, `order`, `speak`,
    `manipulate`, `exit`). `exit` is included to be safe: some exit steps are
    feelings checks, and a marker can set those back to `translatable`;
  - scenes: `speech.word`, `speech.sound`, `speech.chips[]`, word and letter
    chips (`sources[].label`), the evidence highlighter's claim and
    sentences, and the text of every literacy activity marked `lang`
    (tokens, drafts, passages, lines, tiles, spelling words, models,
    partner lines, answer options);
  - items: `choices[#id].label`;
- `translatable` (support layer): instructions, hints, feedback, `brainWhy`,
  glosses (`terms[].gloss`), `mouthCue.tip`, check-in choices, `homeworkTie`
  (the parent note), zone, slot and tag labels;
- quoted spans in support text are protected `target_language` spans with
  `lang: "en"`, and the unit needs `markingComplete` before drafting.

What the apps tell people (finding E2E-13). The rule is also exported as a
dependency-free constant, `LITERACY_POLICY` (`src/literacy.ts`, on the root
entry and on the `@aivo/content-variants/literacy` subpath). `DEFAULT_POLICY`
is built from it, and a test checks it against `data/policy.json`.
`apps/web/src/lib/literacy/literacy-language.ts` derives from it which tutors
teach literacy and which message keys say so. Web Settings > Language & region
and mobile Settings > Language show "Reading, writing and speech lessons are
taught in English" to anyone whose interface, notification or content
language is not English. A Sage or Echo lesson (web `LessonShellClient`,
mobile `TutorStage`) shows the same sentence to such a learner, in place of
the temporary "in English right now" fallback line. The copy does not claim
that lesson instructions are translated: whether the support layer is served
in a locale depends on that locale's variants. No literacy language beyond
English is added until decision D6 is made.

The same mechanism covers Lingua: the target language comes from the
element's `lang`, a step's `speechTarget.lang`, the scene's `targetVoice`, or
the unit marker's `targetLanguage`.

## 6. Variant files

```json
{
  "schema": "aivo.content-variants/1",
  "locale": "es",
  "domain": "lessons",
  "shard": "lingua",
  "units": {
    "lingua.greetings-in-spanish.v1": {
      "fields": {
        "lesson.title": {
          "text": "…",
          "sourceHash": "sha256:9f2c…",
          "status": "machine_draft",
          "origin": "machine",
          "provider": "<gateway provider id>",
          "model": "<model id>",
          "draftedAt": "2026-11-20T10:00:00.000Z",
          "reviewer": null,
          "reviewedAt": null
        }
      }
    }
  }
}
```

**Rules** (every key is required; unknown keys are rejected so K-T4 extends
the schema deliberately):

- `locale`: one of the nine non-English entries of `SUPPORTED_LOCALES`; the
  English source has no variant files.
- `status`: `machine_draft | reviewed | stale`.
- `origin`: `machine` (the text is the provider's draft) or `human` (a person
  wrote or edited it). `provider` and `model` are non-empty for `machine`
  and may stay set for `human` as provenance; `draftedAt` is an ISO time.
- `machine_draft`: `origin` is `machine`; `reviewer` and `reviewedAt` are
  null.
- `reviewed`: `reviewer` is non-empty and `reviewedAt` is an ISO time. Only
  the review console (FE-T3) writes these two fields. No code in this
  package or its scripts sets them: `markStale` only lowers a status, and
  `reviewWrites(before, after)` lists any variant that became `reviewed` or
  was given a reviewer or review time it did not have, so K-T2 can prove a
  run wrote none. Replacing a stale reviewed text with a new machine draft
  clears its reviewer, which is allowed.
- `stale`: the English changed after the text was made. The reviewer of the
  old text may stay recorded; a stale variant is never served.
- The unit-level object holds only `fields` now. K-T4 adds placement keys
  (review state, per-locale calibration) next to it.

**Source hash.** `sourceHash = "sha256:" + hex(SHA-256(UTF-8(canon(text))))`
of the one English field the variant localizes, where `canon`:

1. Unicode NFC (not NFKC, which would fold `x²` into `x2`);
2. CRLF and CR become LF;
3. runs of spaces and tabs become one space; spaces at line ends are
   removed;
4. leading and trailing whitespace is trimmed.

A whitespace-only edit keeps translations current; any other edit marks
them stale. `unitSourceHash` is the SHA-256 of the sorted lines
`<path>\t<fieldHash>\n` over the unit's translatable, learning-text and
answer-bound fields; markers pin to it.

## 7. Validator and resolver

**Validator** (`validateLocaleVariants`), run in CI by
`scripts/i18n/content-variants-check.mjs` over every locale:

| Check | Severity |
|---|---|
| file shape, `schema`, `domain`, shard name matches file name | error |
| `locale` not one of the nine target locales, or `en` | error |
| unknown status; `reviewed` without reviewer or time; `machine_draft` with a reviewer; `machine` origin without provider or model | error |
| a unit in two shards | error |
| a variant on a field that is not `translatable` | error |
| a `machine_draft` or `reviewed` variant in a unit that is not draftable (marking incomplete) | error |
| a protected span missing from a current (hash-matching) variant | error |
| a target locale without a manifest | error |
| `sourceHash` differs from the current English and status is not `stale` | warning `stale_unmarked` (error with `--strict`); `--write-stale` sets those to `stale` |
| unit or field path no longer in the English | warning `orphan` |
| any `unclassified` string in current English content | error |

A warning does not fail CI, so editing English never waits on translation
bookkeeping; the resolver re-checks the hash at serve time anyway.

**Resolver.** The interface K-T0 calls:

```ts
interface ServingGate {
  locale: SupportedLocale;          // the learner's instruction locale
  contentCertified: boolean;        // K-T0: gateInstructionalLocale(record).status === "AVAILABLE"
  translationPolicy: "reviewed_only" | "machine_draft_labelled";  // K-T0 L-2 setting, default reviewed_only
}
resolveUnit(unit: ContentUnit, variants: UnitVariants | undefined, gate: ServingGate): UnitResolution
resolveUnitGroup(parts: Array<{ unit, variants }>, gate): GroupResolution   // a lesson and its scenes
servingGateFromDecision(decision: { status; locale }, policy?): ServingGate
```

Per translatable field the resolver returns the localized text only when the
locale is certified, the unit is draftable, a variant exists, its hash equals
the hash of the English being served now, and its status is `reviewed` (or
`machine_draft` under `machine_draft_labelled`, never for `items`: placement
is reviewed-only whatever the setting). Otherwise it returns English with a
reason: `locale_not_certified`, `marking_incomplete`, `missing`, `stale`,
`machine_draft_not_allowed` or `invalid_variant`.

A unit is all or nothing: if any translatable field falls back, every field
serves English and the unit reports `fallbackApplied: true` with the first
reason in field order. Each field keeps its own reason; a field that had a
servable variant but was reverted reports `unit_incomplete`. A unit with no
translatable strings serves as is once the locale is certified and its
marking confirmed. Learning-text, answer-bound
and fixed fields are always English and never count as a fallback. A unit
served with any machine draft reports `machineTranslated: true` so the screen
can label it. `resolveUnitGroup` applies the same rule across a lesson and
its scenes. Requesting English returns English with `fallbackApplied: false`.

## 8. Compatibility and error handling

- No served payload, route or response changes; nothing imports the new
  package outside its own tests and the repository script.
- English files are untouched apart from the optional `adultDescription`
  type field; v1, v2 and v3 bank files and their validators are unchanged.
- The loader never throws on bad data: a file that fails to parse or
  validate is reported and its variants are ignored, so the resolver serves
  English. The store loads one locale and domain at a time, on demand.

## 9. Schema addition

`Skill.adultDescription?: string` (`packages/skill-graphs/src/types.ts`): the
adult-language description BK-F2 mentions. Optional, no data authored, no
export change. Its variants use the field path `adultDescription`.

## 10. Tests (each fails before the change: the modules do not exist yet)

- **Package (vitest):**
  - hash canonicalisation against `node:crypto` and the whitespace rules;
  - field-path grammar round trip and escaping;
  - extraction of synthetic skills, v1/v2/v3 items, lessons, packs and
    scenes, including option A roles, Lingua `lang` and answer binding;
  - never-translate detection per kind;
  - markers: pins, release, role override, marking completeness;
  - every validator rule above, including the reviewer rules;
  - `markStale` only lowers status and never writes a reviewer;
    `reviewWrites` catches an added review;
  - resolver: every fallback reason, reviewed served, machine draft only
    under the labelled policy and never for items, a changed English is
    stale at serve time, a unit is atomic, a lesson group is atomic;
  - loader: the shipped scaffold loads and validates empty for all nine
    locales; a corrupt file is reported and ignored.
- **Repository check (`node --test`):** over the real built content, no
  string is unclassified, unit ids are unique, the scaffold is valid, and a
  synthetic v3 record shaped like the curriculum validator's field list
  extracts without changes.
- **Gates:** package typecheck and tests, `pnpm i18n:single-registry`, the
  new check, and the typecheck of `@aivo/skill-graphs`.

## Decisions recorded (defaults from the prompt)

1. Variants live in per-locale sidecar files in `@aivo/content-variants`,
   loaded server-side only; the English schemas stay as they are.
2. L-1 is option A for all literacy subjects (reading, writing, speech),
   configurable in `data/policy.json`.
3. Placement items never serve a machine draft; lessons serve one only
   under K-T0's `machine_draft_labelled` setting (default reviewed only).
4. A unit is served all in one language or all in English.
5. Units in literacy, world languages and coding need a person's
   `markingComplete` confirmation before K-T2 may draft them.
6. Stale-but-unmarked variants are a CI warning, not an error.

## Open decisions

1. **Where review-console writes land.** FE-T3 sets `reviewer`; whether it
   writes these files through a backend that commits them, or a database
   table with the same record shape, is not decided. The validator checks
   the shape either way.
2. **Marking scope.** Requiring a person's confirmation for every literacy,
   world-language and coding unit blocks drafting them until the marking is
   done: on today's content that is 756 of 1,946 skills, 126 of 321 v2
   items, 15 of 61 lessons, 14 of 36 packs and 55 of 210 scenes. The owner
   may narrow it (for example, skills by the automatic rules only); the
   scopes are listed in `policy.json`.
3. **Digits in protected math.** Protected expressions keep their digits,
   so Arabic and Hindi lessons show `2 + 1 = 3` with Western digits.
   Locale digit shaping inside expressions would need a K-T3 rule.
4. **Answer-bound text.** Spoken-answer seeds, voice expected answers and
   scene answer options stay English in K-T1. Translating them needs the
   answer key translated with them and K-T3's response-language matching.
5. **Adult-facing lesson metadata** (rubrics, level-adaptation statements,
   pack titles) and v3 scoring exemplars are `out_of_scope` here.
6. **The scene topic label.** The Stage shows a scrubbed form of
   `scene.skill` (`learnerSceneSkill`). The skill code stays `fixed`; the
   localized topic label should come from the skill's `title` variant when
   serving is wired.
7. **TypeScript production item seeds** (`seed-*.ts`, the baseline fallback
   bank) are not placement-bank records and are not covered; they serve
   only when the AI baseline fails.
