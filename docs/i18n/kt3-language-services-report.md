# K-T3: Language services for each locale, Gate B report

- **Branch:** `claude/kt3-language-services`, started from `origin/main` at
  `19996a54`. `origin/main` at `3bd31c1f` (FE-T1) was later merged in with a
  merge commit; see "Merge with FE-T1" below.
- **Design note:** `kt3-language-services-design.md`.
- **Draft PR:** opened by the coordinator.
- Nothing was merged, deployed, switched on, or run against a shared
  database or a real model or TTS provider.

## No change for English

- **Behind the language input:** every change is behind a language input.
  With English, or no language, each path runs the code it ran before.
- **Pin tests:** they prove this on each package's existing English cases.
- **Language today:** today the served lesson language is always English
  (`INSTRUCTIONAL_CONTENT_LOCALES = ["en"]`), so no learner sees a different
  result until K-T0 certifies a locale.

## Where the language comes from (integration point with K-T0)

- **Reads existing fields only:** K-T3 reads the fields the lesson already
  carries and adds no language source.
  - **Answer locale:** `lesson.languages.instructionLanguage`, then
    `lesson_sessions.quality_gate_result.languageContext.instructionLanguage`.
  - **Learner's response language:** the matching `responseLanguage` fields.
  - The reader is `services/learning-svc/src/services/answer-locale.ts`.
- **When K-T0 serves a certified locale:** it sets these same fields, and
  every grader below reads typed numbers in that locale with no further
  change.

## What was built, by brief item

### 1. Answer checking

**The shared normaliser**
- **Where:** `@aivo/i18n-contract/numerals` (new; pure; no dependencies).
- **Data:** `NUMERAL_CONVENTIONS` has one written-out row per supported
  locale:
  - decimal comma with `.` or space grouping for de, es and pt, and space
    grouping for fr;
  - `٫` and `٬` plus Latin marks, with Arabic-Indic and Eastern Arabic-Indic
    digits, for ar;
  - full-width digits and IME punctuation for ja and zh;
  - Devanagari digits with Indian or international grouping for hi.
- **Entry points:** `parseLocaleNumeral` returns `valid`, `empty`,
  `invalid` or `ambiguous`. `foldNumeralDigits` and `localeNumeralsEqual`
  are also exported.
- **The expected answer's locale decides** how separators are read: `"1,234"`
  is 1234 in en and 1.234 in de.
- **The learner's response language** can only add digit scripts.
- **A lone grouping mark** (`"1.5"` in de) is `ambiguous`, never another
  number.

**Comparison sites changed** (file:line in the design note)

| Site | Change |
|---|---|
| content-pack `interpretNumeric` and `evaluateSceneAnswer` (count, range, choice) | optional `locale`. An authored `numericGrammar` still wins. Ambiguous stays on the "could not read that number" path, never wrong. |
| lesson-shell `scoreAnswer` | `ScoreInput.numeralLocale` |
| lesson-shell `parseLocaleNumber` (web and mobile number inputs) | non-English locales use the shared parser. `en` keeps the original code verbatim. New `reason: "ambiguous"`. |
| lesson-shell task-support equations, word problems | the learner's equations are read in the answer locale; authored forms stay canonical |
| learning-svc answer route | passes the lesson's locale to scenes, task support and banked domain scorers. NOVA-RATIO reads typed cells. |
| `@aivo/scoring` `scoreSurfaceResponse` (exact) | optional `answerLocale` on the served spec |
| `@aivo/scratch-pad` typed `number` and `math_expression` | optional `answerLocale` and `inputLocale`; learning-svc forwards them |

**Sites left unchanged, with the reason** (also in the design note)
- **No language data:** teacher quizzes store no language (open decision 6).
- **Dead code:** `baselineScoring.ts` and the web `isCorrectResponse` have no
  callers.
- **Not typed numbers:** baseline-bank ids and SessionMachine beats compare
  choices.
- **Own grammar:** math-recognizer-svc uses its own expression grammar.
- **Model output, not answers:** answer-withholding scans model output; it
  is a follow-up.

**Fixes for non-English input that the old parse got wrong**
- `fr` `"1 234,5"` was invalid; it now reads as 1234.5.
- `de` `"1.5"` read as 15; it is now ambiguous.
- Full-width and Devanagari digits were invalid; they are now read.

### 2. voiceMatch
- **Signature:** `matchVoiceAnswer(transcript, expected, locale?)` and
  `normalizeAnswer(s, locale?)`. With no locale or `en`, the original
  English code and tables run.
- **Data:** `packages/stage-runtime/src/voiceMatch-locales.ts` holds small
  tables for es, fr, de, pt, zh, ja, ko, ar and hi:
  - number words, ordinals and fillers;
  - French elision and the Arabic article;
  - Korean particles;
  - Arabic letter normalisation.
- **Matching:** zh and ja match inside the utterance, with Han numerals read
  as digits.
- **Review status:** this is **machine-drafted data that needs native
  review**.
- **Existing tests:** `voiceMatch.test.ts` is unchanged and passes.

### 3. Tutor voices
- **Pure helpers:** `packages/stage-runtime/src/voice-selection.ts`:
  - `voiceLangFor`: the lesson's instruction language, then the legacy
    `locale` argument, then the tutor default;
  - `TUTOR_VOICE_PREFS`: unchanged pitch and rate;
  - `pickVoice`: unchanged order;
  - `ttsAvailability`: returns the certification record's
    `LanguageServiceState`.
- **Hook:** `useTTS(…, locale?, { instructionLanguage })` also returns
  `voiceLang` and `availability`, refreshed on `voiceschanged`.
- **Tests:** they use fake voice lists; no speech engine is touched.

### 4. Speech recognition
- **Supported languages:** `SPEECH_EVAL_SUPPORTED_LANGUAGES` is not changed.
  A test pins the default to exactly `["en-US"]`.
- **`/evaluate` refuses unevaluated languages:**
  - Before, it scored any language with the English heuristic.
  - Now a named language whose base language is not configured gets
    `state: "unsupported"`, null scores, and no transcription call.
  - Every English tag a caller sends today (`en`, `en-us`, `en-GB`; the tutor
    agent's tool passes a model-chosen tag) and an empty language behave as
    before.
- **`/capabilities`:** adds `scope: "speech_therapy_evaluation"` and
  `generalRecognition`.
- **General recogniser (no change needed):** spoken answers in other subjects
  already use it with the lesson's response language:
  - `useSpeechInput` sets Web Speech `rec.lang` to the capture policy's
    `responseLanguage` (`useSpeechInput.ts:205`).
  - The upload fallback sends it as `locale` to ai-svc `/api/ai/transcribe`
    (`:315`, `transcribe.py:207`).
  - ai-svc refuses any other language (`capture_upload_policy.py:65-72`).
  - The policy reads the lesson's response language
    (`family-svc speech-capture-policy.ts:124`).

### 5. Model calls and response language
- **ai-svc:** `response_language` is added to `ContentRequest`,
  `TutorChatRequest`, `HomeworkChatRequest` and `AgentTurnRequest`.
  - When it resolves, a validator makes it the explicit `locale`
    (`explicit_response_locale`). Prompt directive, routing, the withholding
    ladder and fallbacks all follow it.
  - `/generate` now passes it to `build_content_generation_prompt`, which
    already wrote "Written entirely in …".
  - Absent, every request is unchanged.
- **learning-svc:** lesson-script generation sends `responseLanguage` only
  for a non-English cell. The cell is still clamped to `en`, which K-T0
  owns.
- **tutor-svc:** tutor chat, homework chat and agent turns accept an optional
  `responseLanguage` (supported locales only).
  - It is forwarded as `response_language` only when it is not English.
  - Every reply is checked and the verdict logged (`model_response_language`).
  - A reply is never changed or blocked.
- **The check:** `@aivo/i18n-contract/response-language` provides
  `checkResponseLanguage`. It is deterministic and uses script shares plus
  Latin function words. Its limits are documented in the module and the
  design note:
  - short text is inconclusive;
  - es and pt can be a close call;
  - Lingua mixed text is flagged.
- **Model calls listed but not changed:** in the design note, each with a
  reason (homework adapt, speech buddy, placement presentation and
  generation, web brain, adult-facing text).
- **Evaluation scaffold:**
  - Data: `packages/i18n-contract/evals/model-language/<locale>.json`, ten
    files. Each has one case per category: child safety, reading level,
    correctness, staying in language. All are `machine_draft` with
    `reviewedBy: null`.
  - Runner: `pnpm --filter @aivo/i18n-contract eval:model-language`. It
    dry-runs by default. `--execute` needs an endpoint and an `--out` path
    outside the repository.
  - It was not run against any model, and no results were recorded.
  - `modelLanguageState` is untouched (`UNAVAILABLE`).

## Merge with FE-T1 (`origin/main` at `3bd31c1f`)

- **The merges:** `origin/main` (FE-T1 `0869b403`, `8e745f58` and the
  number-entry fix `3bd31c1f`) was merged with a merge commit (no rebase,
  no force-push). There was no textual conflict.
- **A second merge, for a fix on main:** main then moved to `56b88a03`, a
  test-only fix on main that seeds `date_of_birth` as a string. It was
  merged the same way, because at `3bd31c1f` main's own
  `whole-learner-policy-resolution.test.ts` failed 7 cases on that fixture.
  That failure is unrelated to K-T3: the branch does not touch
  `packages/db` or those tests.
- **Why the pin failed:** on the merged code, one test failed. It was the
  K-T3 English pin for `parseLocaleNumber`, on the input `"３"`. FE-T1
  deliberately extended `normalizeDigits` (now exported) to fold
  Devanagari, Bengali and full-width digits and `．，－` for every locale.
  The pin still held the table from before FE-T1.

**The English pin was re-derived from main, not from the branch.**
- **Method:** main's own `packages/lesson-shell/src/workbench/locale-number.ts`
  at `3bd31c1f` (`git show 3bd31c1f:…`) was run with tsx over the pin
  inputs, for `"en"`, `"en-US"`, an unknown tag and no locale. All four give
  the same table. That output is the new `ENGLISH_PIN` in
  `packages/lesson-shell/tests/kt3-numeral-locale.test.ts`.
- **Rows changed by FE-T1 (two):**
  - `"３"`: `{ ok: false, reason: "invalid" }` → `{ ok: true, value: 3 }`;
  - `"३"`: `{ ok: false, reason: "invalid" }` → `{ ok: true, value: 3 }`.
- **Rows added (eleven), from FE-T1's inputs, values from main:**
  `"१२३"`, `"৪৫"`, `"১২.৫"`, `"１２．５"`, `"１，２３４"`, `"－３"`,
  `"१.५"`, `"٢٫٥"`, `"١٬٢٣٤"`, and `"1 234"` with a narrow no-break space
  and with a no-break space.
- **Confirmed:** K-T3's English result equals main's for every one of the
  38 inputs, for `en`, `en-US`, an unknown tag and no locale. The branch's
  English path is main's function body, byte for byte: only its name
  changed, to `parseEnglishNumber`.

**Digit handling aligned with FE-T1**
- **The regression found:** main now folds those digit scripts in every
  locale, so the K-T3 non-English path would have refused a digit main
  accepts. For example, `parseLocaleNumber("१२", "de")` is 12 on main but
  was invalid on this branch.
- **The fix:** the shared normaliser now folds every digit script
  `normalizeDigits` folds, Bengali included, plus the full-width ASCII forms,
  in any non-English context. Separators still follow the answer locale.
- **Tests:** a new test checks all five digit scripts in all nine
  non-English locales.
- **Scope:** this changed `numerals.ts` (with its own tests) and the
  call-site fold in content-pack `scene-answer.ts`,
  `numeric-interpretation.ts`, lesson-shell `equation.ts` and scratch-pad.

**FE-T1 paths checked against K-T3**
- `CoordinatePlane` and `PixelProgram` call `parseLocaleNumber` with no
  locale, which is the English path and identical to main.
- `wordProblem.ts` `num()` uses main's `normalizeDigits`, which K-T3 leaves
  untouched, and keeps its lone-decimal-comma rule.
- `DomainTextField` number fields are web-only text inputs that keep the
  learner's draft while focused.
- Their tests (`domainKit.numberEntry.test.tsx`, `wordProblem` and the stage
  band tests) pass in the web run below.

**Escaped characters**
- Several files had invisible characters (no-break spaces, bidi marks)
  written literally where escapes were meant: `numerals.ts`, the English
  path of `locale-number.ts`, and two test files.
- They now use `\u` escapes, matching main's `locale-number.ts`.
  Behaviour is unchanged.

**Results on the merged code**

All runs below are on the merged code. Database suites ran on a recreated
private Postgres 16 cluster on port 55433, migrated and removed afterwards.

| Check | Result |
|---|---|
| `@aivo/i18n-contract`: tsc, vitest | clean; 7 files, 136/136 |
| eval runner script (tsc) | clean |
| `@aivo/content-pack` | clean; 23 files, 538/538 |
| `@aivo/lesson-shell` | clean; 55 files, 613/613. Includes main's `bidi.test.ts` and the re-derived pin. |
| `@aivo/scoring` | clean; 211/211 |
| `@aivo/scratch-pad` | clean; 87/87 |
| `@aivo/stage-runtime` | clean; 58/58 |
| learning-svc: tsc; full suite without a database | clean; 1115 tests: 685 pass, 430 skip by design, 0 fail |
| learning-svc on Postgres: answer-route suites (6), `kt3-language-services`, `task-support-runtime`, main's three whole-learner policy suites | 70/70 (after `56b88a03`; see above) |
| tutor-svc: tsc; full suite without a database | clean; 1272 tests: 1237 pass, 35 skip by design, 0 fail |
| tutor-svc on Postgres: `kt3-chat-response-language`, `kt3-response-language`, `ix03-contract-answer-withholding` | 12/12 |
| speech-eval-svc with `DATABASE_URL` | 51/51 |
| ai-svc (main changed nothing there): `test_kt3_response_language`, `test_prompt_builder`, `test_tutor_chat_multiturn`, `test_generate_request_schemas`, `test_homework_chat_context` | 139 passed |
| web vitest: `src/components/learner/lesson-shell`, `src/components/learner/stage`, `src/lib` | 308 files, 3566/3566. Includes `domainKit.numberEntry` (7), `DomainTaskMatrix` (22), `p7Activities` (79), `surfaces` (15) and `voiceAvailability` (3). |
| web `tsc --noEmit` | clean (0 errors) |
| Repo gates: locale single-registry, unbound-fetch, service workspace entrypoints, source hygiene, placeholder and not-wired exports | pass |
| Digit parity, fail before | The pre-alignment shared parser (`eb782274`) refused 40 of the 45 digit-and-locale pairs main accepts. The branch accepts all 45. |

## Changes to existing tests

None were weakened, skipped or deleted. No test file that exists on main was
edited; every K-T3 test is in its own file. After the merge, the English pin
in K-T3's own `kt3-numeral-locale.test.ts` was re-derived from main's
function, as described above.

## Tests and commands

All runs were in the worktree. Database suites ran against a private
Postgres 16 cluster on port 55433, created for this branch, migrated with
`pnpm --filter @aivo/db db:migrate`, and removed afterwards. Python suites
ran in a scratch virtualenv with `services/ai-svc` requirements.

| Check | Result |
|---|---|
| `@aivo/i18n-contract`: `tsc --noEmit`, `vitest run` | clean; 7 files, 135 tests passed (3 new files) |
| `@aivo/i18n-contract` eval runner: `tsc` on `scripts/model-language-eval.ts`; `pnpm eval:model-language` (dry run) | clean; 10 sets valid, no network |
| `@aivo/content-pack`: `tsc --noEmit`, `vitest run` | clean; 23 files, 538 passed (1 new file, 9 tests) |
| `@aivo/lesson-shell`: `tsc --noEmit`, `vitest run` | clean; 54 files, 604 passed (1 new file, 11 tests) |
| `@aivo/scoring`: `tsc -p tsconfig.test.json`, `vitest run` | clean; 8 files, 211 passed (1 new file, 4 tests) |
| `@aivo/scratch-pad`: `tsc`, `vitest run` | clean; 5 files, 87 passed (1 new file, 3 tests) |
| `@aivo/stage-runtime`: `tsc --noEmit`, `vitest run` | clean; 5 files, 58 passed (2 new files). `voiceMatch.test.ts` unchanged and passing. |
| learning-svc: `tsc --noEmit` | clean |
| learning-svc: `tests/kt3-language-services.test.ts` | 6/6 |
| learning-svc: answer-route suites on Postgres (`banked-domain-answer-route`, `d02-domain-response`, `lesson-shell-answer-keys`, `lesson-shell-answer-receipts`, `bx07-show-me-exposure`, `domain-item-scoring`, `kt3-language-services`) | 54/54 |
| learning-svc: full suite on Postgres (`tsx --test tests/*.test.ts src/routes/__tests__/*.test.ts evals/__tests__/*.test.ts`) | 1104 tests: 1101 passed. The 3 failures were import errors, not test failures: two integration files load family-svc and problem-session-svc source, whose `@aivo/aac-bridge` and `@aivo/audit-svc` builds this worktree had not made yet. After building them (`pnpm turbo run build --filter=@aivo/family-svc^... --filter=@aivo/problem-session-svc^...`), both files pass (6/6). |
| tutor-svc: `tsc --noEmit` | clean |
| tutor-svc: `tests/kt3-response-language.test.ts` | 5/5 |
| tutor-svc: `tests/kt3-chat-response-language.test.ts` (Postgres) | 2/2 |
| tutor-svc: full suite on Postgres (`tsx --test tests/*.test.ts`) | 1388/1388 |
| speech-eval-svc: `tsc --noEmit`, `pnpm test` with `DATABASE_URL` | clean; 51/51. Without a database, 46 pass and the 5 database cases in `b05-attempts` skip by design. |
| ai-svc: `pytest tests/test_kt3_response_language.py` | 10/10 |
| ai-svc: full `pytest` | 2164 passed, 15 skipped (the suite's own skip conditions) |
| `node scripts/check-locale-single-registry.mjs` | 0 findings |
| `node scripts/ci/check-unbound-fetch.mjs`, `check-service-workspace-entrypoints.mjs` | pass |
| `node scripts/check-source-hygiene.mjs`, `check-no-placeholder-exports.mjs`, `check-no-not-wired-exports.mjs`, `check-fabricated-reads.mjs`, `check-no-hosted-sdk-imports.mjs` | pass |
| `node scripts/ci/check-docker-build-context.mjs` | not runnable here (no Docker daemon) |

**Fail before, pass after.**
- **Method:** the modified TypeScript sources were stashed, which kept the
  new shared modules and every new test file. The packages were rebuilt and
  the new tests run against the old code. Then the change was restored,
  rebuilt and run again.

| New test file | Old code | This branch |
|---|---|---|
| content-pack `numeric-locale.test.ts` | 7 failed, 2 passed (the English pins) | 9/9 |
| lesson-shell `kt3-numeral-locale.test.ts` | 9 failed, 2 passed (the English pins) | 11/11 |
| scoring `surface-locale.test.ts` | 2 failed, 2 passed (the English pin and the never-ambiguous guard) | 4/4 |
| scratch-pad `local-recognition-locale.test.ts` | 2 failed, 1 passed (the English pin) | 3/3 |
| stage-runtime `voiceMatch-locales.test.ts` | 7 failed, 3 passed (the English pin, digit talking practice, the data-table check) | 10/10 |
| learning-svc `kt3-language-services.test.ts` | 3 failed, 3 passed (the new answer-locale module, the English pins) | 6/6 |
| tutor-svc `kt3-response-language.test.ts` | 1 failed, 4 passed (the new helper module, the English pin) | 5/5 |
| tutor-svc `kt3-chat-response-language.test.ts` | 2 failed | 2/2 |
| speech-eval `kt3-language-scope.test.ts` | cannot load: imports the new `isEvaluationLanguageConfigured` | 5/5 |
| ai-svc `test_kt3_response_language.py` | collection error: imports the new helper | 10/10 |

- **Exceptions:**
  - stage-runtime `voice-selection.test.ts` tests a new module only, so it
    passes either way.
  - The ai-svc route behaviour was also probed on the old code with the
    same request. The old code wrote a Spanish directive for
    `locale: "es", response_language: "de"`; this branch writes German.

**Order of the runs**
- The full learning-svc suite ran before two last small edits:
  - the full-width ASCII fold for ja/zh input in `numerals.ts`;
  - import order in two lesson-shell files and in scratch-pad.
- Every suite touching those files was rerun afterwards: i18n-contract,
  content-pack, lesson-shell, scratch-pad, stage-runtime, the K-T3 files of
  learning-svc, tutor-svc and speech-eval. The tutor-svc full suite ran on
  the final code.

**Not run here**
- **Repo-wide lint and typecheck:** a repo-wide `pnpm turbo typecheck` and
  `pnpm turbo lint` were not run. Each touched package and service was
  typechecked. None of them defines a `lint` script.
- **App builds:**
  - **Web:** the web typecheck and the web lesson-shell, stage and lib tests
    were run after the FE-T1 merge (see above). `next build` was not run.
  - **Mobile:** the mobile typecheck and build were not run.
  - Mobile imports of the changed packages use only additive optional
    parameters and fields.
  - No app references a changed type (`LocaleNumberResult`,
    `SurfaceScoringSpec`, `NumericInterpretation`, `UseTTSResult`,
    `LocalRecognitionInput`, `ScoreInput`, `DomainScorer`; checked with grep).
  - The new `reason: "ambiguous"` member is only reached through `.ok`.
- **i18n:** `pnpm i18n:all` was not run, because no messages were added.

## Workspace and build notes

- **New workspace dependencies:** `@aivo/i18n-contract` for content-pack,
  lesson-shell, scoring, scratch-pad and tutor-svc, and `@aivo/content-pack`
  (type-only) for stage-runtime. `pnpm-lock.yaml` changes only in those
  importers' `link:` entries.
- **Docker:** `docker/Dockerfile.service` copies all of `packages/` and
  builds dependencies topologically, so no Dockerfile change is needed.
  ai-svc needs no new files in its image.
- **Committed build output:** `packages/scratch-pad/dist/` is tracked in git
  (repository convention for this package only). The four rebuilt files for
  `local-recognition` are committed so the tracked build matches its source.

## Operator steps (not performed)

1. **Native review** (L-4) of the machine-drafted data:
   - voiceMatch tables;
   - function-word lists;
   - the ten evaluation sets;
   - the numeral conventions.
2. **Run the evaluation sets** with `--execute` against a staging ai-svc,
   then review the results. Only a person may then decide whether any
   locale's `modelLanguageState` changes.
3. **Widen speech-therapy evaluation** to a language only after it is
   evaluated, by setting `SPEECH_EVAL_SUPPORTED_LANGUAGES`. That is an ops
   change; K-T3 changed nothing.

## Open decisions

The default is implemented for each of these. The design note has the
detail.

1. **`AVAILABLE_LOCAL` and `AVAILABLE_OFFLINE`.** On-device voices are
   reported as `AVAILABLE_OFFLINE` and network voices as `AVAILABLE_LOCAL`.
   If the owner reads the states the other way round, two lines swap.
2. **Spanish decimal.** `es` uses the es-ES decimal comma. A Mexican-style
   `"3.5"` is ambiguous, never wrong. Accepting es-419 is a one-row change.
3. **Speaking with no voice.** With `UNAVAILABLE`, `speak` still asks the
   browser, as today. The FE-T1 notice decides whether to hide the button.
4. **Response-language verdicts.** A mismatch is logged, never enforced,
   until the evaluation sets have been run by a person.
5. **Native reviewers.** The data tables listed under operator step 1 need
   native reviewers (L-4).
6. **Teacher quizzes.** Locale-aware grading needs a stored answer locale,
   which is a schema change.

## Follow-ups for Devin (frontend)

- **FE-T1 (what remains after the merge; the voice-unavailable notice and
  the domain-surface `Number()` replacement are done on main):**
  - The workbench number inputs still pass `useLocale()` to
    `parseLocaleNumber`: `MathWorkbench`, `p7Shared`, `SciencePrimitives`,
    `NovaMathWorkbench` and the mobile equivalents. They should pass the
    lesson's `languages.instructionLanguage`.
  - Show `reason: "ambiguous"` as "check the number" rather than the
    generic invalid message.
  - If a client adopts `@aivo/stage-runtime` `matchVoiceAnswer` or `useTTS`
    (no web or mobile code uses them today), pass the response language
    (or `speechTarget.lang` for Lingua) and the instruction language.
  - FE-T1's own `useVoiceAvailability` already drives the notice; `useTTS`
    `availability` is there if the certification state is wanted.
- **FE-T2:** send `responseLanguage` (the lesson's
  `languages.responseLanguage`) on tutor chat, homework chat and
  agent-turn requests.
