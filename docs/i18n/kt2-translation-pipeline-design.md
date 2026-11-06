# The translation pipeline (K-T2, Gate A design note)

Base: `claude/kt1-content-variants` at `5a6c5367` (K-T1 on top of `main` at
`19996a54`). Branch `claude/kt2-translation-pipeline`; the PR is stacked on
K-T1. Nothing is merged or deployed.

This note designs `scripts/i18n/content-translate.mjs`: it extracts every
translatable unit with its context, drafts it through the platform's AI
gateway, checks each draft, saves passing drafts as `machine_draft`, re-runs
only on changed English, orders the work by English review, and writes a
per-run cost and volume file. In this prompt no real provider is called: the
default is a dry run with a deterministic fake provider. No variant is
`reviewed`, no reviewer is set, and learners are served exactly what they
were before (nothing serves variants yet; K-T0 owns serving).

**Amended 2026-11-06 after the owner decided open decision 1:** admit the
pipeline as a gateway caller ("let it call the ai-gateway"). ai-svc now
admits the `content-pipeline` surface as a content surface (section 3a,
decision 8). "What the code does today" below describes the base, before
that change.

## What the code does today (checked)

**K-T1, the format this builds on** (`packages/content-variants`):
- Units, roles and context: `extract.ts` (`extractSkillUnit`,
  `extractItemUnit`, `extractLessonUnit`, `extractPackUnit`,
  `extractSceneUnit`). Each `UnitField` carries `role`, `audience`,
  `protected` spans and `context` (`stepId`, `stepKind`, `stage`,
  `functioningLevel`) (`types.ts:140-168`); each unit carries `subject`,
  `gradeBand`, `title`, `scope`, `draftable` (`types.ts:171-190`).
- Hashing: `sourceHash` and `unitSourceHash` (`server/hash.ts`).
- Never-translate spans: `detectProtectedSpans` and `missingProtectedSpans`
  (`server/protect.ts`). Bare numbers are deliberately not protected ("K-T2
  checks them with locale formatting").
- Marking: a literacy, world-language or coding unit is not `draftable`
  until `markingComplete` pins its current `unitSourceHash`
  (`extract.ts`, `buildUnit`).
- Records: `fieldVariantProblems` and `validateLocaleVariants`
  (`server/validate.ts`); `markStale` and `reviewWrites`
  (`server/maintain.ts`); `readLocaleDirectory` (`server/store.ts`).
- Repository glue: `scripts/i18n/content-variants-lib.mjs`
  (`collectEnglishUnits`, `loadItemBanks`, `importBuilt`).

**How server code reaches the AI gateway.** The platform gateway is
ai-svc: `services/ai-svc/src/ai_svc/services/llm_gateway.py`
(`generate_completion`) routes self-hosted first through model-serving-svc,
with the hosted cascade as a central fallback, and enforces budgets and
routing receipts. TypeScript code reaches it only over internal HTTP:
- `services/learning-svc/src/services/content-generator.ts:98`
  (`POST /api/ai/generate`, `X-Internal-Auth: INTERNAL_AI_TOKEN`). That
  route builds its own lesson prompt (`routes/generate.py:233`), so it
  cannot carry a translation prompt.
- The one learner-less, general-purpose governed door is
  `POST /api/ai/brain/generate`, schema `aivo.brain-generate.v1`
  (`routes/brain_generate.py:109`, prefix `:138`). It takes `system` and
  `prompt`, returns `text`, a central routing receipt and
  `usage { prompt_tokens, completion_tokens, cost_cents }` (`:224`).
- It has two clients today. The web BFF
  (`apps/web/src/server/brain/aiSvcClient.ts`: `resolveAiSvcConfig :259`,
  `buildBrainGenerateBody :283`, `parseAttribution :313`) and brain-svc
  (`services/brain-svc/src/brain_svc/services/ai_svc_client.py`). Brain-svc
  sends the wire purpose `brain_generic` (`:78`), carries its own purpose in
  `prompt_version`, and charges operator calls to an isolated budget tenant
  (`OperatorGrant.budget_tenant_id`, `:218-225`).
- Purposes and surfaces are closed vocabularies: `PURPOSES` (`:114`),
  `SURFACES = ("web-brain", "brain-svc")` (`:118`). "A new purpose/surface
  is a contract change reviewed here." Brain-svc's own surface was added
  that way (`services/brain-svc/tests/test_llm_gateway_parity.py`).
- `brain_generic` has no learner, so the hosted fallback is allowed
  (`:518`). The routing context for it is not marked synthetic
  (`routing/signals.py:440`, `for_brain`).
- Size caps: `MAX_PROMPT_CHARS = 32_000`, `MAX_SYSTEM_CHARS = 16_000`,
  `MAX_TOKENS_CEILING = 4_096` (`:126-129`).
- Known limitation (`:66`): the self-hosted branch forwards only the user
  prompt, so a system prompt reaches a hosted provider but not a
  self-hosted model.
- Authoring precedent: `services/assessment-svc/scripts/generate-bank-candidates.ts:73`
  refuses to run unless the operator asserts a self-hosted-only gateway.
- The UI catalogue pipeline (`apps/web/scripts/i18n/translate.ts:1`) calls
  a hosted SDK directly (allowlisted for build time,
  `scripts/check-no-hosted-sdk-imports.mjs:329`). The owner's prompt
  requires the gateway, so content translation does not reuse it.

**Where English review is recorded** (step 6):

| Layer | Record | Today |
|---|---|---|
| skills | per graph: `isGraphProductionReady` (non-draft version and a recorded attestation, `packages/skill-graphs/src/attestations.ts:202`, `GRAPH_ATTESTATIONS :70`) | 49 of 71 graphs (480 skills) |
| items | per item: `review.status: "approved"`, `review.reviewedAt` (`assessment-bank-v2.json`); the importer derives review state from it (`contentReview.policy`) | 321 of 321 |
| packs | per pack: `review` with `contentDigest === computeContentDigest(pack)` and `packVersion === version` (`packages/content-pack/src/types.ts:283-310`, checked by `validate-floor.ts:249`) | 36 of 36 |
| lessons | not recorded: `LessonTemplate` has no review field (`packages/lesson-shell/src/types.ts:1576`) | none |
| scenes | not recorded: `sceneSpecSchema` has no review field (`packages/content-pack/src/scene-spec.ts:1048`) | none |

**Renderer length limits.** No renderer defines a character limit for any
translatable field. `stepSchema` caps arrays (`hints` at 3,
`lesson-shell/src/types.ts:287`), not characters. The string caps in
`scene-spec.ts` (`:796`, `:885`, `:896`) are on identifiers and science
notation, which K-T1 classifies `fixed`. The item-bank schema has none.

**Reading level precedent.** `scripts/curriculum/k12-quality-check.mjs:223`
computes a Flesch-Kincaid grade with vowel-cluster syllables and fails
English that is above the grade + 2 (`:235`).

**Glossary.** `docs/i18n/translation-glossary.json`: `doNotTranslate`,
`tutorNames` (K-T1 protects both) and 31 `domainTerms` whose per-locale
`translations` slots are all empty.

**Number formats.** `LOCALES[locale].numberLocale` and `dateLocale`
(`packages/i18n-contract/src/index.ts:91`). Node's ICU 78 formats `ar` with
Western digits by default; `hi` uses Indian grouping (`12,34,567.5`).

**Content facts** (measured over the built content): 13,972 translatable
strings; 1,136 contain digits; none contains `{…}` or `<tag>` markup.

**K-T0** is on a separate branch that is not pushed yet. Its PR text names
`scripts/curriculum/k12-translation-coverage.mjs` and the report's
`translation` section.

## 1. Where the code lives

- **`@aivo/content-variants/server`**, new folder `src/server/translate/`:
  the checks, the provider interface, the fake and gateway providers, the
  planner, the run, and the run-summary reader. The review console can
  reuse the checks on a person's edit. Exported from the server entry only.
- **`scripts/i18n/content-translate-lib.mjs`**: loads English content and
  its review state from the built packages (reusing K-T1's
  `collectEnglishUnits`), reads and writes the data directory, and writes
  the reports.
- **`scripts/i18n/content-translate.mjs`**: the CLI.
- **`services/ai-svc`** (decision 8): `routes/brain_generate.py` admits the
  `content-pipeline` surface as a content surface, and
  `routing/signals.py` `for_brain` takes `is_synthetic`. See section 3a.

**Why a script and not a service job:** the gateway is reached over
internal HTTP, as the bank-candidate authoring script and the lesson eval
already do. A deployed job would add a runtime surface the prompt does not
need. The script writes files that an operator commits for review.

## 2. Flow

1. **Extract** (step 1): every K-T1 unit, all five domains. Each field sent
   carries:
   - its English and path;
   - its protected spans (math, code, variable names, glossary terms,
     target-language text, placeholders);
   - its audience and context (step id, kind and stage; functioning
     level);
   - its English reading-level estimate.

   The unit carries its subject, grade band, title and target language.
   Other translatable fields of the same lesson step or pack activity go
   along as read-only context. Approved glossary renderings for the locale
   go along too (none exist today).
2. **Plan** (steps 5 and 6). A unit is skipped, with a reason, when:
   - `english_review_unrecorded`: lessons and scenes, which record no
     English review;
   - `english_not_reviewed`: the record exists and is not a pass;
   - `marking_incomplete`: K-T1 `draftable` is false;
   - `no_translatable_fields`;
   - `current`: every translatable field has a hash-matching variant in all
     nine locales.

   Work per locale is the translatable fields with no variant, a stale
   variant, or a variant whose `sourceHash` no longer matches. The queue
   is sorted by **wave**, the day of the English review record
   (`reviewedAt` of the item review, the graph attestation or the pack
   review), oldest first. Within a wave, units go by domain order and id.
3. **Draft** (step 2), unit by unit. For each unit, all nine target
   locales are drafted before the next unit starts (step 6). Requests are
   chunked per unit and locale (at most 20 fields or 3,000 English
   characters), so the prompt and the answer stay inside the gateway's caps
   (32,000 prompt characters, 4,096 completion tokens).
4. **Check** (step 3) every draft (section 4). The back-translation call is
   made only for drafts that passed the other checks.
5. **Save** (steps 4 and 5):
   - `markStale` runs first over every variant file of every locale;
   - passing drafts become `machine_draft` records: `origin: "machine"`,
     `sourceHash`, `provider`, `model`, `draftedAt`,
     `reviewer: null`, `reviewedAt: null`;
   - a draft replaces a stale record at the same path; a failing draft
     leaves the stale record in place, so it is never served;
   - the new files are checked with K-T1's `fieldVariantProblems` and
     `validateLocaleVariants`;
   - `reviewWrites(before, after)` must be empty, and every record the run
     wrote must have no reviewer. Either failure aborts the run before
     anything is written.
6. **Report** (step 7):
   - the run summary (cost and volume) goes to
     `data/translation-runs/<runId>.json` on a live run;
   - the failure report and the per-draft detail go to the output
     directory (default `.sweep/content-translate/<runId>/`, which is
     gitignored).

A unit whose locale fails a check is still moved past. The failure is
recorded, and the next run retries it, because its variant is still
missing or stale.

## 3. The provider interface

```ts
interface TranslationProvider {
  readonly id: string;          // "fake" | "ai-svc-gateway"
  readonly live: boolean;
  draft(request: DraftRequest): Promise<ProviderResult>;
  backTranslate(request: BackTranslateRequest): Promise<ProviderResult>;
}
interface ProviderResult {
  texts: Record<string, string>;     // field path -> text
  provider: string; model: string;   // recorded on the variant
  usage: { promptTokens: number; completionTokens: number; costCents: number };
  receiptId: string | null;          // the gateway's routing receipt
  route: "self-hosted" | "hosted-fallback" | "fake";
}
```

**Only content goes out.** `DraftRequest` and `BackTranslateRequest` have
closed key sets. `assertContentOnlyRequest(request, unit)` checks every key,
and checks that every string is either:
- the unit's own English at that path;
- an English string of the same unit, sent as context;
- unit metadata (domain, id, subject, grade band, title, target language);
- a glossary term.

A back-translation request may carry only the draft text just produced for
that unit and path. The run calls the assertion before every provider
call, whichever provider it is. The gateway provider also checks its wire
body (`assertGatewayBody`): it always sends `learner_id: null`,
`governed_context: null` and `third_party_ai_consent: false`. Tests assert
all of this on the wire body.

**(a) Gateway provider** (`gateway-provider.ts`), implementing the
`aivo.brain-generate.v1` wire contract with the field rules of the two
existing clients:
- `purpose: "brain_generic"`;
- `surface: "content-pipeline"`;
- `prompt_version: "content-translate/v1"` or
  `"content-back-translate/v1"`;
- `tenant_id` and `X-Tenant-Id`: the operator's isolated budget tenant;
- `model_family: null`, so the central router decides;
- `max_tokens` sized to the chunk, at most 4,096.

The full instructions go in `prompt`, because a self-hosted model never
sees `system` (the known limitation above). Its answer is parsed as a JSON
object keyed by field path. The variant records:
- `provider`: `ai-svc:<route>`;
- `model`: the attribution's `model_family`, an AIVO family id or the
  opaque `hosted`. The gateway never reveals a vendor model id.

The receipt id is kept in the per-draft detail. The provider never retries.
Anything other than a served answer becomes a `provider_unavailable`
failure for those fields.

**Refusing the real gateway.** A live run starts only when all of these
hold:
1. the `--live` flag is given;
2. `AI_SVC_URL` is set (no default);
3. `INTERNAL_AI_TOKEN` or `AI_SVC_TOKEN` is set (the dev default is never
   used);
4. `AIVO_CONTENT_TRANSLATE_BUDGET_TENANT` is set;
5. `--limit` bounds the run;
6. ai-svc's contract in this checkout admits the surface as a content
   surface. The schema version, `PURPOSES`, `SURFACES`,
   `BrainGenerateRequest.surface` and `CONTENT_SURFACES` are read from
   `services/ai-svc/src/ai_svc/routes/brain_generate.py`, the same
   twin-literal check brain-svc's parity test makes.

Item 6 passes on this branch (decision 8). The other five still apply.
The preflight reads the checkout, not the deployed service: an ai-svc
deployment older than this change answers 422 on the first call, and a 4xx
stops the run. `--self-hosted-only` turns any hosted-fallback answer into a
`route_not_allowed` failure.

### 3a. The ai-svc side (decision 8)

`routes/brain_generate.py`, schema `aivo.brain-generate.v1` unchanged:
- **Vocabulary.** `SURFACES` and `BrainGenerateRequest.surface` gain
  `content-pipeline`. A new `CONTENT_SURFACES = ("content-pipeline",)`
  names the surfaces that carry program-authored content, never a learner.
- **Closed to learner data.** On a content surface the route refuses with
  `422 validation-failed`, naming the fields, before any learner lookup,
  budget check or gateway call, when any of these is present:
  - a learner-bound purpose (anything but `brain_generic`);
  - a `learner_id` (even an empty one);
  - a non-blank `governed_context`;
  - `third_party_ai_consent: true`;
  - a pinned `model_family`.

  A pinned family is refused because the routing context, which carries
  the synthetic class, is built only when the central router decides.
- **Synthetic traffic.** `for_brain(..., is_synthetic=True)` builds the
  routing context for a content surface. The gateway then declares
  `trafficDataClass: synthetic` to the serving plane
  (`llm_gateway._traffic_data_class`), the same class the lesson eval and
  the pre-generation job use. Every other surface stays `real_learner`. As
  for any synthetic request, the router's rollout stages treat it as
  program-authored traffic (`routing/flags.py`, `resolve_mode`).
- **Audit.** `AI_BRAIN_GENERATED` records `trafficDataClass` for every
  surface (an added key; nothing else in the record changes).
- **Unchanged:** the web BFF and brain-svc surfaces, their purposes and
  learner checks, the tenant consistency check, budgets, receipts and the
  hosted-fallback rules. A content request has no learner, so its tenant
  stays `caller-asserted` and the hosted fallback follows operator policy
  (open decision 2).

The pipeline's body already sends none of the refused fields
(`assertGatewayBody`), so the client and the route enforce the same rule.

**(b) Fake provider** (`fake-provider.ts`), used by tests and by the
default `--dry-run`. It needs no network or environment and is
deterministic. It pseudo-localizes and can be reversed:
- outside protected spans, letters map to accented look-alikes for es, fr,
  de and pt, and letter by letter into the target script for zh, ja
  (hiragana), ko, ar and hi;
- numbers are re-formatted with the locale's `Intl.NumberFormat`;
- protected spans are kept verbatim.

`backTranslate` inverts the mapping, so similarity is 1 for an untouched
draft. Tests inject faults (a dropped span, an English echo, a changed
meaning, a number formatted the English way) to drive each check to fail.
It records `provider: "fake"` and `model: "aivo-fake-pseudolocale-1"`, and
its usage is zero.

**The prompt** (step 2) asks for:
- child-appropriate, plain language at the same reading level (the
  English estimate and the grade band are given);
- glossary terms kept or rendered as approved;
- protected spans kept verbatim;
- the locale's number and date formats, with examples from `Intl`;
- culturally neutral examples: illustrative names and foods may be
  adapted, but real people, places and events are never changed;
- the locale's currency, except where the unit teaches US money. A math
  unit that mentions dollars, cents, quarters, dimes, nickels or pennies is
  marked as teaching US money, and its money is left as is. Social studies
  stays US-based (L-5).

It is plain text with the request JSON, and the answer must be a JSON
object keyed by field path. Functioning-level variants are named as such.

## 4. Automated checks (step 3)

Each check returns `{ id, passed, detail }`. A draft is saved only if all
pass.

| Check | Rule |
|---|---|
| `placeholders` | ICU arguments (`{name}`, `{n, plural, …}`, `{x, select, …}`) and markup tags are the same as in the English: same names, types, select keys and tags; plural blocks keep `other`. The ICU must parse. Placeholder spans K-T1 found must appear verbatim. |
| `math_code` | every `math`, `variable` and `code` span appears verbatim, as often as in the English (`missingProtectedSpans`). |
| `target_language_text` | every `target_language` span (option A English words, Lingua words) appears verbatim. |
| `numbers` | every number in the English outside protected spans appears, as often, in one of the locale's renderings from `Intl.NumberFormat(numberLocale)`, with grouping `auto`, `always` or none. `ar` also accepts Arabic-Indic digits and `hi` Devanagari digits. fr space variants (U+202F, U+00A0, U+0020) are equal. A number left in English style where the locale differs (`3.5` in de) fails. |
| `glossary` | glossary spans (do-not-translate terms, tutor and brand names) appear verbatim. A domain term whose locale slot is `{ text, status: "approved" \| "published" }` must be used where the English uses the term. No slot is filled today, so the second half has nothing to enforce yet. |
| `length` | display width (East Asian wide and fullwidth characters and emoji count 2, combining marks 0) is at most `max(factor × English width, English width + slack)`. Short fields (labels, choices, titles, chips, or English of 3 words or fewer) use 1.6 and 12; prose uses 2.0 and 24. |
| `reading_level` | estimated for the target language; see below. |
| `language` | the draft is in the target language, measured on the letters outside protected spans, not counting Greek letters (maths notation; no target locale is Greek) or, for zh, ja, ko, ar and hi, Latin tokens of 3 letters or fewer that the English has verbatim (cm, kg, DNA). For zh, ja, ko, ar and hi, at least half the counted letters are in the locale's script, when the English has 4 or more counted letters. For es, fr, de and pt, a draft identical to English fails unless it is in `IDENTICAL_ALLOWED` or has fewer than two words outside protected spans. |
| `back_translation` | the draft translated back to English through the same provider is compared with the English: F1 over content-word stems, numbers included, must be at least 0.4 when the English has 3 or more content words. |

`language` is not in the prompt's list. It is needed because a draft that
echoes the English passes the back-translation check with similarity 1.
It does not catch an echo made only of short words ("Tap the dog") in a
non-Latin locale.

**Reading level, per locale.** Fields under 8 English words are
`not_applicable`, because these formulas are meaningless on short strings.

| Locale | Method | Grade |
|---|---|---|
| en | Flesch-Kincaid, vowel-cluster syllables (as `k12-quality-check.mjs`) | yes |
| es | Crawford (1984), sentences and syllables per 100 words; built for grades 1–6 | yes |
| de | 1st Wiener Sachtextformel | yes |
| fr | Kandel–Moles reading ease, mapped to a grade on Flesch's scale | yes, rough |
| pt | Flesch adapted by Martins et al. (1996), mapped on their grade bands | yes, rough |
| zh | sentence length in characters | no |
| ja | sentence length in characters and the share of kanji | no |
| ko | words per sentence and Hangul syllables per word | no |
| ar | words per sentence and letters per word | no |
| hi | words per sentence and aksharas per word | no |

The rule:
- Where a grade exists, the draft fails if its grade exceeds
  `max(English grade, grade band + 2) + 2`. The grade band is its lower
  bound, at least 1, as in `k12-quality-check.mjs`.
- For every locale, the draft fails if it has fewer sentences than an
  English text of two or more sentences (sentences merged).
- For ja, the draft fails if its kanji share (kanji over kanji and kana)
  is above the limit for the unit's lowest grade: 0.30 for grades 1–2,
  0.40 for 3–4, 0.50 for 5–6 and 0.60 above. Children learn kanji grade by
  grade, so early-grade text is mostly kana.

**Limits, stated plainly.** Syllables come from vowel-cluster heuristics.
French silent e, Spanish hiatus and German compounds are approximate.

The zh, ja, ko, ar and hi estimates measure only sentence structure, not
vocabulary:
- zh and ja need character-frequency lists by grade, which the repo does
  not have;
- ar is written without short vowels, so syllables cannot be counted;
- Devanagari conjuncts make akshara counts approximate.

These estimates catch merged sentences and kanji-heavy drafts, not hard
words. Every tolerance is provisional until a calibration run on reviewed
translations. A failing draft only goes to the failure report.

**Back-translation, stated plainly.** Lexical overlap penalises paraphrase
and cannot see synonyms. The threshold is set to catch gross drift; strings
under 3 content words are not checked. It is a second gateway call behind
the same interface, so the fake makes it testable.

**Defense in depth.** After the checks, each new record goes through K-T1's
`fieldVariantProblems`, and each locale's files through
`validateLocaleVariants`.

## 5. Files and shapes

- **Variant files** follow K-T1. The default shard is the unit's subject
  (`<bankId>.<subject>` for items). A unit already present in a shard of
  that locale stays in it. Units and paths are written in sorted order.
- **Run summary**, `packages/content-variants/data/translation-runs/<runId>.json`,
  schema `aivo.content-variants.translation-run/1`:

  ```json
  {
    "schema": "aivo.content-variants.translation-run/1",
    "runId": "20261106T100000Z-live",
    "mode": "live",
    "provider": "ai-svc-gateway",
    "startedAt": "…", "finishedAt": "…",
    "limits": { "units": 20, "maxCostCents": null, "selfHostedOnly": false },
    "stoppedBy": "limit",
    "totals": {
      "units": 0, "unitsQueued": 0, "skipped": { "english_review_unrecorded": 0 },
      "fieldDrafts": 0, "passed": 0, "failed": 0, "failedByCheck": {}, "markedStale": 0,
      "draftCalls": 0, "backTranslationCalls": 0, "sourceCharacters": 0,
      "promptTokens": 0, "completionTokens": 0, "costCents": 0, "reviewWrites": 0
    },
    "cells": [
      { "locale": "es", "subject": "math", "layer": "items", "domain": "items",
        "units": 0, "fieldDrafts": 0, "passed": 0, "failed": 0, "markedStale": 0,
        "draftCalls": 0, "backTranslationCalls": 0, "sourceCharacters": 0,
        "promptTokens": 0, "completionTokens": 0, "costCents": 0 }
    ]
  }
  ```

  Tokens and cost come only from the gateway's `usage`; the fake reports
  zero. A dry run writes its summary only to the output directory, so the
  data directory holds live runs only. `stoppedBy` is `limit`, `max_cost`,
  `provider_refused` (a 4xx from the gateway, which every later call would
  meet) or null.
- **Integration point for K-T0** (step 7): `@aivo/content-variants/server`
  exports:
  - `readTranslationRuns(dataDir?)`: every valid summary, plus issues for
    files that are not;
  - `summarizeTranslationRuns(runs)`: totals and per locale × subject ×
    layer cost and volume, live runs only by default.

  K-T0's `k12-translation-coverage.mjs` calls these two and renders them
  next to its missing, machine-draft, stale and reviewed counts. I do not
  edit the coverage generator.
- **Failure report**, `<out>/failures.json`, schema
  `aivo.content-variants.translation-failures/1`: per failing draft the
  domain, unit, locale and path; the English, the draft and the
  back-translation; every check result; provider, model and receipt.
  `<out>/drafts.json` lists the passing drafts with their receipts.

## 6. CLI

```
node scripts/i18n/content-translate.mjs                 # dry run, fake provider, writes reports only
  --plan                      print the queue and skip counts, draft nothing
  --limit <n>                 units per run (required with --live)
  --domains skills,items      restrict domains
  --out <dir>                 report directory (default .sweep/content-translate/<runId>)
  --data-dir <dir> --write    dry run: write fake drafts into a COPY of the data (refused for the package's own data)
  --live                      the real gateway (preflight above); writes variants and the run summary
  --max-cost-cents <n>        live: stop before the next unit once spent
  --self-hosted-only          live: reject hosted-fallback answers
```

Exit codes:
- 0: the run finished; failing drafts are in the report;
- 1: a refusal (preflight, data errors, a review write) or an I/O error;
- 2: usage error.

## 7. Error handling and compatibility

- **Additive only.**
  - ai-svc admits one more surface; requests on the two existing surfaces
    are handled exactly as before, apart from the added audit key.
  - New exports and modules in `@aivo/content-variants/server`.
  - New scripts, plus two root `package.json` scripts.
  - One line added to K-T1's CI step.
  - No existing file's behaviour changes. No serving path, route or
    response changes.
- **Fails closed:**
  - unreadable or invalid variant data in any locale refuses the run;
  - a provider error fails only its fields;
  - a malformed provider answer (not JSON, missing paths) fails those
    fields with `no_output`;
  - a validator error on a new record, or any review write, aborts the
    run before writing.
- **Never set by the pipeline:** `reviewed`, `reviewer`, `reviewedAt`,
  `certificationRef` and markers. Replacing a stale reviewed record with a
  new draft clears its reviewer, which K-T1 allows.

## 8. Tests (each fails before: the modules do not exist)

- **Package (vitest), checks.** Each check has a passing case and at least
  one failing case:
  - placeholders, ICU and tags: dropped, renamed, extra, unparseable;
  - math, code and variable spans;
  - target-language spans;
  - numbers: the de decimal comma, fr narrow space, `ar` Arabic-Indic
    digits, `hi` Devanagari and Indian grouping, a dropped number, an
    English-style decimal;
  - glossary, with a synthetic approved rendering;
  - length, with a CJK width case;
  - reading level: es, de, fr and pt grades, merged sentences, ja kanji
    share, short-field not applicable;
  - language: an echoed English draft, wrong script;
  - back-translation drift, using the fake with an injected fault.
- **Package (vitest), requests and providers.**
  - `assertContentOnlyRequest` accepts a built request; it rejects an
    extra key, a learner-shaped key and a string not from the unit.
  - The gateway wire body has `learner_id: null`,
    `governed_context: null`, the surface and purpose, and no extra
    fields.
  - The gateway provider is tested against a fake `fetch`: a served answer
    with a receipt; a 429, a 422, a missing receipt, a non-JSON answer and
    a hosted-fallback answer under `--self-hosted-only`.
  - The preflight refuses without each of its six conditions. It passes
    on this checkout's ai-svc, and refuses an ai-svc that does not admit
    the surface, or admits it but not as a content surface.
  - Twin literals (caps, path) equal ai-svc's.
  - The fake is deterministic and its back-translation inverts the draft.
- **Package (vitest), plan and run.**
  - Every skip reason; wave ordering; all nine locales per unit before the
    next.
  - A failing draft goes to failures and never to a file.
  - Passing drafts are `machine_draft` with hash, provider and model, and
    no reviewer.
  - `reviewWrites` is empty.
  - A re-run with unchanged English drafts nothing. A re-run after an
    English edit drafts only that field, after `markStale`, and keeps a
    reviewed sibling.
  - `maxCostCents` stops between units.
  - Run-summary parse, read and `summarizeTranslationRuns`.
- **Script (node --test), over the real built content.**
  - `--plan` shows lessons and scenes skipped as
    `english_review_unrecorded` and marking-required units skipped.
  - A dry run with `--limit` into a temp copy of the data writes valid
    files that pass `content-variants-check`, with no reviewer set.
  - A second run redrafts nothing the first run saved.
  - `--write` against the package's own data is refused.
  - `--live` is refused without its flag, configuration or limit, and never
    calls the gateway then.
  - `--live` with its configuration passes the preflight and drafts
    through a stub of the gateway contract (a fake `fetch`, no network)
    into a temp copy of the data. Every call names the content surface
    with no learner fields, the drafts validate, the run summary lands in
    the copy's `translation-runs/`, and the package's own data is
    untouched.
- **ai-svc (pytest), `tests/test_brain_generate_route.py`** (decision 8):
  - `SURFACES` and the request literal agree, and the existing surfaces
    are not content surfaces;
  - a `content-pipeline` request is admitted: its routing context is
    synthetic and has no learner, `_traffic_data_class` is `synthetic`, no
    learner lookup runs, no learner context reaches the gateway, and the
    audit records the surface and `trafficDataClass: synthetic`;
  - each learner-shaped field (a learner id, even empty; learner context;
    a consent assertion; a pinned family; a learner-bound purpose) is
    refused with 422 before any lookup, gateway call or audit;
  - a vendor family on the content surface is refused as on any surface;
  - the web BFF and brain-svc surfaces stay `real_learner`.

## Decisions recorded (defaults, and the owner's decision 8)

1. A repository script, not a service job, calling the existing governed
   door `POST /api/ai/brain/generate` (`brain_generic`) as brain-svc does,
   with its own purpose in `prompt_version`.
2. The default run is a dry run with the fake provider. A live run needs
   `--live`, gateway configuration, an isolated budget tenant, `--limit`
   and a contract that admits the caller.
3. English with no review record (lessons, scenes) is skipped. Waves are
   the review record's day, oldest first.
4. Units whose marking K-T1 requires are skipped until a person confirms
   it.
5. Renderer limits are K-T2's relative display-width budgets (no renderer
   defines one).
6. A draft passes only if every check passes. Failures go to the report,
   never to a variant file.
7. The gateway's central routing decides self-hosted or hosted. The route
   is recorded in `provider`, and `--self-hosted-only` is available.
8. **Decided by the owner (2026-11-06), formerly open decision 1:** the
   pipeline may call the AI gateway. ai-svc admits `content-pipeline` on
   `POST /api/ai/brain/generate` as a content surface: routed as synthetic
   traffic, and refused if any learner-shaped field is present
   (section 3a). No other ai-svc behaviour changes.

## Open decisions

1. **Admitting the caller in ai-svc. Decided by the owner on 2026-11-06:**
   admit the pipeline as a gateway caller (decision 8). The numbering of the
   remaining open decisions is kept, because the code cites them.
2. **Hosted drafts.** Content strings are not learner data, and the UI
   pipeline already uses a hosted model. But the bank-candidate authoring
   script refuses a hosted gateway. Choose between the central router's
   decision (the default) and `--self-hosted-only` for every run.
3. **English review for lessons and scenes.** Nothing records it, so no
   lesson or scene is drafted. A review record is needed, for example a
   pack-style digest attestation per template and scene.
4. **Skill review scope.** Skills use the strict predicate
   (`isGraphProductionReady`, 480 skills). The looser serving predicate,
   `isServableGraph`, would admit 496.
5. **Check tolerances.** The length factors, reading-level tolerances, the
   ja kanji shares and the back-translation threshold are provisional.
   Calibrate them on the first reviewed translations; FE-T1 may replace the
   length budgets with measured renderer limits.
6. **Glossary renderings.** The per-locale slot shape
   `{ text, status }` is K-T2's reading of the empty slots; the review
   console or the localization team fills them.
7. **Where run summaries are committed.** They go in the variants
   package's data next to the variants a run writes, so one directory holds
   a live run's whole change.
