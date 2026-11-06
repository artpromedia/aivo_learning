# The translation pipeline (K-T2), Gate B report

- **Branch:** `claude/kt2-translation-pipeline`, started from
  `claude/kt1-content-variants` at `5a6c5367`. The PR is stacked on K-T1.
- **Design note:** `kt2-translation-pipeline-design.md`.
- **Draft PR:** opened by the coordinator.
- **Amended 2026-11-06:** the owner decided open decision 1, "let it call
  the ai-gateway". ai-svc now admits the `content-pipeline` surface as a
  content surface (decision 8, design note section 3a), and the live
  preflight passes on it.
- **Nothing was merged, deployed, flagged or configured.**
  - No real provider or gateway call was made, and no live translation
    was run: every draft in this work came from the deterministic fake
    provider, or, in one test, from a stub of the gateway contract (a fake
    `fetch`, no network) writing into a temporary copy of the data.
  - ai-svc is changed in this branch but not deployed.
  - No variant file was added to the package's data. No variant is
    `reviewed`, no reviewer is set, and no certification record was
    touched.
  - Learners are served exactly what they were before: nothing serves
    variants yet.

## Decisions recorded (prompt defaults, and the owner's decision 8)

1. **A repository script, not a service job.** It reaches the platform's
   AI gateway, ai-svc, the way server code does today: over internal HTTP,
   through the governed `POST /api/ai/brain/generate` route
   (`brain_generic`, as brain-svc does), with no SDK and no vendor model
   choice.
2. **The default is a dry run with the fake provider.** A live run needs
   all of:
   - `--live`;
   - `AI_SVC_URL` and a token;
   - an isolated budget tenant;
   - `--limit`;
   - an ai-svc contract that admits the pipeline's surface.
3. **English with no review record is skipped.** That is lessons and
   scenes. Waves are the review record's day, oldest first.
4. **Units whose marking K-T1 requires are skipped** until a person
   confirms it.
5. **Renderer length limits are K-T2's** relative display-width budgets,
   because no renderer defines one.
6. **A draft is saved only if every check passes.** A failure goes to the
   failure report, never to a variant file.
7. **The gateway's central router decides self-hosted or hosted.** The
   route is recorded in `provider`, and `--self-hosted-only` is available.
8. **The owner's decision (formerly open decision 1): the pipeline may
   call the AI gateway.** ai-svc admits `content-pipeline` as a content
   surface: routed as synthetic traffic, and refused if any learner-shaped
   field is present.

## What was built, by brief item

**Where it lives**
- `@aivo/content-variants/server`, new folder `src/server/translate/`
  (exported from the server entry only; the root entry is unchanged):
  - the checks;
  - the provider interface, with the gateway and fake implementations;
  - the planner and the run;
  - the run-summary reader.
- `scripts/i18n/content-translate-lib.mjs` and the CLI
  `scripts/i18n/content-translate.mjs`: they load English content and its
  review state from the built packages through K-T1's
  `collectEnglishUnits`, read and write data, and write reports.
- Root scripts: `pnpm i18n:content-translate` and
  `pnpm i18n:content-translate:test`.

**1. Extract every translatable unit, with context**
- **Source:** K-T1's units and roles, unchanged. Only `translatable`
  fields of `draftable` units are sent.
- **Per field:**
  - the English and its path;
  - its never-translate spans (K-T1 `protected`);
  - audience, key, step id, kind and stage;
  - functioning level;
  - its English reading-level estimate.
- **Per unit:** subject, grade band, title, target language, and whether
  it teaches US money.
- **Context:** other English of the same lesson step or pack activity,
  read-only.
- **Glossary:** the unit's do-not-translate spans and approved
  domain-term renderings (none exist yet).
- **Chunks:** at most 20 fields or 3,000 English characters per request.

**2. Draft through the platform's AI gateway**
- **Interface:** `TranslationProvider` (`draft`, `backTranslate`).
- **Gateway provider:** implements the `aivo.brain-generate.v1` wire
  contract.
  - `learner_id: null`, `governed_context: null`,
    `third_party_ai_consent: false`, `model_family: null`;
  - surface `content-pipeline`;
  - `prompt_version` `content-translate/v1` or
    `content-back-translate/v1`;
  - the operator's budget tenant in `tenant_id` and `X-Tenant-Id`;
  - the whole instruction in `prompt`, because a self-hosted model never
    sees `system`.
- **What it records:**
  - `provider: ai-svc:<route>`;
  - `model`: the AIVO family, or the gateway's opaque `hosted`;
  - the routing receipt, in the per-draft report;
  - usage: tokens and cents.
- **Errors:** it never retries. A 4xx stops the run, because every later
  call would meet it. A 5xx or timeout fails only those fields.
- **Content only:** `assertContentOnlyRequest` checks every key and every
  string of every request against the unit it came from. The run calls it
  before every provider call. `assertGatewayBody` checks the wire body.
- **The prompt asks for:**
  - child-appropriate, plain language at the English reading level;
  - glossary terms;
  - the locale's number and date formats, with `Intl` examples;
  - culturally neutral examples, never changing real names, places or
    events, with social studies kept as is (L-5);
  - the locale's currency, except where a math unit teaches US money.
- **Admitted (decision 8):** the preflight reads `SURFACES`, the request
  literal and `CONTENT_SURFACES` from this checkout's ai-svc and passes.
  It refuses an older ai-svc that does not admit the surface, or one that
  admits it but not as a content surface. The other five conditions still
  apply.

**ai-svc: the `content-pipeline` surface (decision 8)**
- **Files:**
  - `services/ai-svc/src/ai_svc/routes/brain_generate.py`;
  - `services/ai-svc/src/ai_svc/routing/signals.py`;
  - tests in `services/ai-svc/tests/test_brain_generate_route.py`.

  The schema version `aivo.brain-generate.v1` is unchanged.
- **Vocabulary:** `SURFACES` and `BrainGenerateRequest.surface` gain
  `content-pipeline`. `CONTENT_SURFACES = ("content-pipeline",)` names the
  surfaces that carry content, never a learner.
- **No learner data:** on a content surface, any of these is refused with
  `422 validation-failed` (details name the fields), before any learner
  lookup, budget check, gateway call or audit:
  - a learner-bound purpose;
  - a `learner_id`, even empty;
  - non-blank `governed_context`;
  - `third_party_ai_consent: true`;
  - a pinned `model_family`.
- **Synthetic traffic:** the routing context is built with
  `for_brain(..., is_synthetic=True)`, so the gateway declares
  `trafficDataClass: synthetic` to the serving plane. Every other surface
  stays `real_learner`.
- **Audit:** `AI_BRAIN_GENERATED` gains `trafficDataClass`, for every
  surface.
- **Unchanged:** the web BFF and brain-svc surfaces, purposes, learner
  checks, budgets, receipts and hosted-fallback rules. A content request
  is `caller-asserted` (no learner to verify).
- **Kept in sync:**
  - brain-svc's parity test still parses this file and passes;
  - the pipeline's own vitest checks the twin literals (caps, path,
    surfaces) against it;
  - `docs/aivo-model-program/ARCHITECTURE_OWNERSHIP_MAP.md` gains section
    4b for this caller.

  The CC-06 evidence files are a point-in-time inventory and were not
  edited.

**3. Check every draft**

| Check | Rule (design note, section 4) |
|---|---|
| `placeholders` | ICU arguments, types, select keys and `other` plural cases, and markup tags, the same as the English; the ICU must parse |
| `math_code` | math, variable and code spans verbatim |
| `target_language_text` | option A English and Lingua words verbatim |
| `numbers` | every English number outside protected spans, in the locale's `Intl` format. `ar` may use Arabic-Indic digits, `hi` Devanagari digits and Indian grouping. An English-style `3.5` in de fails. |
| `glossary` | do-not-translate terms and tutor names verbatim; approved domain-term renderings used |
| `length` | display width within 1.6× (short) or 2× (prose) of the English, plus slack |
| `reading_level` | per-language estimate:<br>• Crawford (es), Wiener Sachtextformel (de), Kandel–Moles (fr), Martins (pt);<br>• structure only for zh, ja, ko, ar, hi;<br>• merged sentences fail;<br>• the ja kanji share is tiered by grade |
| `language` | the draft is in the target language (script share; English echo) |
| `back_translation` | a second call through the same provider; content-word F1 of at least 0.4 |

A draft that fails any check goes to `failures.json` with every check
result. A draft that passes is then checked by K-T1's `fieldVariantProblems`
and `validateLocaleVariants`.

**4. Save passing drafts as `machine_draft`, with the source hash**
- **The record:** `text`, `sourceHash` of the English field,
  `status: machine_draft`, `origin: machine`, `provider`, `model`,
  `draftedAt`, `reviewer: null`, `reviewedAt: null`.
- **Proof of no review:** `reviewWrites(before, after)` must be empty, and
  no written machine draft may carry a reviewer. Either failure aborts the
  run before any file is written. Each run summary records
  `reviewWrites: 0`.
- **Shards:** a unit stays in the shard that already holds it. Otherwise
  it goes to its subject shard (`<bankId>.<subject>` for items). Units and
  paths are written in sorted order.

**5. Re-run only on changed English, marking the old variant stale**
- **Planning:** a field is drafted only when it has no variant, a stale
  one, or one whose `sourceHash` differs from the current English.
- **Stale marks:** `markStale` runs over every variant file first.
- **Replacement:**
  - a passing re-draft replaces the stale record;
  - a failing one leaves it `stale`, so it is never served;
  - a reviewed sibling whose English did not change is untouched.
- **`--domains`** filters what is drafted. Stale marking still covers
  every file, as K-T1's `--write-stale` does.

**6. Reviewed English first, wave by wave, all nine locales per unit**
- **Where English review is recorded:**

  | Layer | Record | Reviewed today |
  |---|---|---:|
  | skills | `isGraphProductionReady` and the same English text | 480 of 1,946 |
  | items | per-item `review.status: "approved"` | 321 of 321 |
  | packs | digest-bound `review` block | 36 of 36 |
  | lessons | not recorded | skipped |
  | scenes | not recorded | skipped |

- **Plan over the real content:**
  - 553 units queued: items 195, packs 22, skills 336;
  - four waves: 2026-06-15 (8), 2026-07-01 (22), 2026-08-14 (187),
    2026-09-01 (336).
- **Skipped:**
  - skills `english_not_reviewed` 1,466;
  - `marking_incomplete`: skills 144, items 126, packs 14;
  - `english_review_unrecorded`: lessons 61, scenes 210.
- **Order:** the run drafts all nine target locales of a unit before the
  next unit. `--limit` and `--max-cost-cents` stop only between units.

**7. Per-run cost and volume**
- **The summary:** `data/translation-runs/<runId>.json`, schema
  `aivo.content-variants.translation-run/1`. A live run writes it.
- **What it holds:**
  - totals, and cells per locale × domain × subject with K-T0's layer;
  - units, field drafts, passed, failed, failed by check, marked stale;
  - draft and back-translation calls, English characters;
  - prompt and completion tokens, and cost in cents from the gateway's
    `usage`;
  - `stoppedBy` and `reviewWrites: 0`.
- **Dry runs** write their summary only to the report directory, so the
  data holds live runs only. None exists yet.
- **K-T0 integration:** `readTranslationRuns(dataDir?)` and
  `summarizeTranslationRuns(runs)` (live runs only by default). K-T0's
  `k12-translation-coverage.mjs` renders their result beside its counts.
  I did not edit the coverage generator.

**Literacy, world languages and coding.** Units K-T1 marks
`markingRequired` are skipped until `markingComplete` pins their current
hash. Learning text is never sent, because only translatable fields go
out.

## Measured on the real content (fake provider; not a quality measure)

- **A dry run over the whole queue, into a scratch copy of the data:**
  - 553 units, 38,448 field drafts, all saved;
  - 5,976 draft and 5,976 back-translation calls;
  - 2,728,737 English characters, 234 files, about 18–28 s.
- **The output:**
  - K-T1's gate with `--strict` passes on the copy: 0 errors, 0 warnings,
    38,448 machine drafts, 0 reviewed, 0 stale;
  - a second `--plan` queues 0 units, and a second run drafts nothing.
- **Before one fix,** that run failed 27 drafts: three strings × nine
  locales, all `language`, on "θ = π/3 and θ = 5π/3". Greek letters were
  counted as letters of the wrong script, which would have failed real
  translations too. The check now ignores Greek notation and short unit
  symbols the English has verbatim. Test cases were added.
- **Hand-written checks:** three English strings with plain human-style
  translations in all nine locales (27 drafts) pass every deterministic
  check, after the ja kanji tiers replaced a flat 0.35, which had failed a
  grade-6 science sentence.
- **What these numbers are not:** the fake round-trips by construction, so
  they show the pipeline and the checks' false-positive behaviour on its
  output. They are not translation-quality or model-language evaluation
  results; none were run or recorded.

## Changes to existing tests

None of the tests that existed before this branch was edited, skipped or
deleted. K-T1's 95 package tests and 8 node tests, ai-svc's 2,154 and
brain-svc's parity tests pass unchanged; the ai-svc route file only gained
tests at its end.

Within this branch, two K-T2 tests asserted the refusal before the owner's
decision. They now assert the decided behaviour:
- the vitest preflight test reads the real contract as admitting, and
  keeps the old contract as a refused case;
- the node `--live` test is refused only for missing configuration, and a
  new test drives the live path through the stub gateway.

## Tests and commands

| Check | Result |
|---|---|
| `pnpm --filter @aivo/content-variants test` (vitest) | 13 files, 178/178 (K-T1 95; K-T2 83: checks 35, providers 16, requests 13, plan and run 19) |
| `pnpm --filter @aivo/content-variants typecheck`; `pnpm turbo typecheck --filter=@aivo/content-variants...` | clean; 5/5 tasks |
| `tsc --noEmit` over the package sources and all tests (ad hoc config in the scratchpad, not committed) | clean |
| `pnpm --filter @aivo/content-variants build` | clean |
| The CI step as written: `pnpm turbo build --filter=@aivo/content-variants... --filter=@aivo/lesson-shell...`, `pnpm i18n:content-variants`, `pnpm i18n:content-variants:test`, `pnpm i18n:content-translate:test` | 12/12 build tasks; 0 errors, 0 warnings (also `--strict`); 8/8; 11/11 |
| `node scripts/i18n/content-translate.mjs --plan` | exit 0 (the plan above) |
| `node scripts/i18n/content-translate.mjs --live` (no configuration) | exit 1, four reasons (URL, token, budget tenant, limit); the contract is no longer one; no network call |
| ai-svc full suite, `cd services/ai-svc && python -m pytest -q` (Python 3.13 venv with `requirements.txt` and `requirements-dev.txt`) | 2,167 passed, 15 skipped, 0 failed. The baseline before the change was 2,154 passed, 15 skipped. |
| ai-svc `tests/test_brain_generate_route.py` | 59/59 (13 new). With only the ai-svc source change stashed, 12 of the 13 fail. The vendor-model refusal passes either way, because both versions answer 422. |
| ai-svc `ruff check services/ai-svc` (ruff 0.15.8) and `mypy` (2.3.0, as CI pins) | all checks passed; no issues in 125 files |
| brain-svc `tests/test_llm_gateway_parity.py` and `tests/test_ai_svc_client.py` (they parse ai-svc's brain-generate source) | 56/56 |
| `node --test` on the CI-script tests that read `ci.yml`: verify-candidate-evidence, production-mutation-graph, db-certification, reusable-workflow-permissions; and `scripts/__tests__/check-branch-protection.test.mjs` | 317/317 and 12/12 |
| `node scripts/ci/check-reusable-workflow-permissions.mjs` | passes |
| `pnpm i18n:single-registry` | 0 findings. My first draft had two literal locale lists; they now derive from one per-locale script table. |
| `pnpm source:hygiene`; `check-no-placeholder-exports`; `check-no-hosted-sdk-imports`; `scripts/ci/check-no-mock-inference`; `scripts/ci/check-no-large-weights`; `scripts/ci/check-service-workspace-entrypoints`; `check-curriculum-state-claims` | all pass |
| `pnpm install --frozen-lockfile` | no lockfile change; no dependency was added |

**Fail-before.** Every new test imports a module this branch adds, so none
can run on K-T1's head. Each check has a failing case beside its passing
one:
- a dropped ICU placeholder;
- a localized expression;
- a translated target word;
- an English-style decimal in de;
- a translated `IEP`;
- an over-long label;
- a dense draft in es, de, fr and pt;
- merged sentences and a kanji-heavy ja draft;
- an English echo;
- a back-translation that drifted.

Run-level negative cases:
- a failing draft never reaches a file;
- a re-draft that fails leaves the old variant stale;
- invalid data refuses the run;
- a 4xx stops it;
- a write into the package's own data from a dry run is refused;
- a live run is refused without each preflight condition, and by an
  ai-svc that does not admit the surface as a content surface;
- on ai-svc, each learner-shaped field on the content surface is refused
  before any lookup or gateway call.

**Not run here:**
- repository-wide `pnpm turbo typecheck`, `lint` and `test`. Only the
  touched package and its dependents were run. The package has no `lint`
  script, and `scripts/` is not in a turbo lint task.
- ai-svc's real-database suites in CI (they need a migrated Postgres); the
  route tests fake the gateway and the learner lookup.
- `apps/web` and mobile bundles: nothing they import changed.

## Operator steps (not performed)

1. Deploy ai-svc with this change before the first live run. The preflight
   reads the checkout, so against an older deployment the first call gets
   a 422 and the run stops (a 4xx stops it) without saving a draft.
2. Provision an isolated budget tenant id for translation. In the
   operator's shell only, set `AIVO_CONTENT_TRANSLATE_BUDGET_TENANT`,
   `AI_SVC_URL` and the internal token. Nothing is stored in the
   repository.
3. Make a first live run with a small `--limit` and `--max-cost-cents`:
   - read `failures.json`;
   - commit the changed variant files and the run summary in a PR for
     review;
   - review happens in the console (FE-T3), never in this pipeline.
4. Calibrate the check tolerances on the first reviewed translations
   (open decision 5).
5. Authors confirm marking for literacy, world-language and coding units
   (the K-T1 operator step).
6. Record English review for lessons and scenes (open decision 3), or they
   are never drafted.

## Open decisions

The design note lists them in full:
1. **Decided by the owner (2026-11-06):** admit the caller in ai-svc
   (decision 8). The numbering of the rest is kept.
2. Hosted drafts: the central router's decision (default), or
   `--self-hosted-only` for every run.
3. How English review is recorded for lesson templates and scenes.
4. Skill review scope: strict `isGraphProductionReady` (480 skills,
   default) or `isServableGraph` (496).
5. Check tolerances: length factors, reading-level tolerances, ja kanji
   tiers, back-translation threshold.
6. The glossary domain-term slot shape `{ text, status }`.
7. Run summaries are committed in the variants package's data.

## Follow-ups

- **K-T0:**
  - Read `cv.readTranslationRuns()` and pass the result to
    `cv.summarizeTranslationRuns()`.
  - Render `totals` and the per locale × subject × layer `cells` (cost
    and volume) in the translation section. The layers are K-T1's
    `DOMAIN_LAYER`.
  - Treat `issues` as report warnings.
- **K-T4:**
  - Placement variants get unit-level keys beside `fields`.
  - The run and `markStale` keep unit keys other than `fields` as they
    are. K-T1's parser must admit the new keys first.
  - Items never serve a machine draft (K-T1 resolver); K-T2 drafts them
    for review only.
- **BK-F1:** `content-translate-lib.mjs` imports the built
  `skill-graphs` and `content-pack` roots, as K-T1's lib does. Point both
  at the new server entries when the split lands.
- **Devin:**
  - **FE-T3 (review console):**
    - may run `runDraftChecks` on a reviewer's edit before saving;
    - sets `reviewer` and `reviewedAt` itself, since the pipeline never
      does;
    - can show `failures.json` entries as work items.
  - **FE-T4 (coverage dashboard):** per-run cost and volume arrive
    through K-T0's report section.
  - **FE-T1 (renderers):** may replace the length budgets with measured
    limits per field kind.
