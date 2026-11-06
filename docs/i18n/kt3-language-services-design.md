# K-T3: Language services for each locale (Gate A design note)

Base: `origin/main` at `19996a54`. Branch: `claude/kt3-language-services`.
Later merged with `origin/main` at `3bd31c1f` (FE-T1); see "After the
FE-T1 merge" at the end.
Nothing is merged, deployed or switched on. Every change sits behind a
language input; with English (or no language input) every path below runs
exactly the code it runs today.

## Where the language comes from

This prompt reads the language from the fields a lesson already carries. It
adds no new language source.

- **Answer locale** (the language the stored answer key is written in): the
  served lesson's instruction language, read as
  `lesson.languages.instructionLanguage` (`LessonLanguages`,
  `packages/lesson-shell/src/types.ts:80`), else
  `lesson_sessions.quality_gate_result.languageContext.instructionLanguage`
  (written by prepare, `services/learning-svc/src/routes/lesson-shell.ts:3430`),
  else `en`.
- **Response language** (the language the learner answers in): the same two
  places, `responseLanguage`. This is the read family-svc already uses for
  speech capture (`services/family-svc/src/services/speech-capture-policy.ts:124`).
- Today both are always `en`: content is served in English
  (`services/learning-svc/src/services/instructional-locale.ts:62`), and
  `buildLanguageContext` sets the response language to the served locale
  (`services/learning-svc/src/services/language-context.ts:303`).
- **Integration point with K-T0:** when K-T0 serves a certified locale, it
  sets these same fields. Nothing in K-T3 needs to change then.

## What the code does today (checked)

### 1. Typed numeric answers: every comparison site

| # | Site | What it compares | Locale handling today | K-T3 |
|---|---|---|---|---|
| 1 | `packages/content-pack/src/numeric-interpretation.ts:31` `normalize`, `:44` `interpretNumeric` | scene `count` / `range` answers on the server (`scene-answer.ts:161`, `:178`) | The grammar is owned by the item (`scene-spec.ts:187`, "never infer grammar from UI locale"). The default is decimal `.` with no grouping, so `"1,234"` is `ambiguous`. Arabic-Indic, Eastern Arabic-Indic and full-width digits are always folded. Devanagari digits are rejected. | changed |
| 2 | `packages/content-pack/src/scene-answer.ts:155-160` | scene `choice` with numeric options ("may arrive as strings from a number pad") | `String(a) === String(b)`, so `"٣"` never equals `3` | changed |
| 3 | `scene-answer.ts:188`, `:200` | scene `values` | JS numbers parsed on the client (site 5) | unchanged |
| 4 | `packages/lesson-shell/src/score.ts:153`, `:186`, `:292`, `:473` | the server verdict and the stored `responseInterpretation`, through sites 1 and 2 | No locale passed | changed (threads the locale) |
| 5 | `packages/lesson-shell/src/workbench/locale-number.ts:14` `parseLocaleNumber`, `answer-rules.ts:3` `numericAnswerCorrect` | client-side parse of typed numbers before submit | Built from `Intl` parts. Folds Arabic-Indic and Eastern Arabic-Indic digits only. Checked by running it: in `fr`, `"1 234,5"` is invalid (the NBSP is folded before the group split); in `de`, `"1.5"` gives 15; full-width and Devanagari digits are invalid; in `en`, `"12,34"` gives 1234. Since FE-T1 (`3bd31c1f`), `normalizeDigits` also folds Devanagari, Bengali and full-width digits and `．，－` in every locale. | changed for non-English only |
| 5a | callers of 5 | web: `MathWorkbench.tsx:47`, `p7Shared.tsx:107`, `science/SciencePrimitives.tsx:74`, `kit/LocaleNumberInput.tsx:24`, `NovaMathWorkbench.tsx:92`, `LearningPatternsGallery.tsx:411`, `:472`. Mobile: `MathWorkbenchNative.tsx:37`, `p7NativeUi.tsx:398`, `LocaleNumberInputNative.tsx:22`, `NovaMathWorkbenchNative.tsx:58` | All pass the UI locale (`useLocale()`) | inherit the fix; passing the lesson's instruction language instead is Devin FE-T1 |
| 6 | `packages/lesson-shell/src/task-support/equation.ts:42` | typed word-problem equations (`word-problem.ts` `canonicalForm`, reached from `evidence.ts:153` and learning-svc `lesson-shell.ts:7202`) | ASCII `\d+(\.\d+)?` only. `"2,5 + 1"` is a syntax error and `"٣ + ٤ = ٧"` is rejected. | changed |
| 7 | `services/learning-svc/src/services/domain-scorers.ts:105` (NOVA-RATIO) | banked numeric cells | A cell must be a JS number; a string cell is `incorrect`. The web domain surface converts with `Number()` (`apps/web/.../domain/surfaces.tsx:407`), so `"0,5"` becomes NaN. | scorer changed; FE-T1 has since replaced the web `Number()` with text inputs and `num()` |
| 8 | `packages/scoring/src/index.ts:200` `scoreExact` | tutor-svc stage surfaces (`surfaceSubmit.ts:306`, `receiptConfirmation.ts:208`) | Lower-cased string equality | changed (the served spec can name its answer locale) |
| 9 | `packages/scratch-pad/src/local-recognition.ts:70` | typed text for `number` and `math_expression` (learning-svc `scratch-pad-recognizer.ts:98`, web `server/services/scratch-pad/service.ts:404`) | Lower-cased string equality | changed (optional locale input) |
| 10 | `services/math-recognizer-svc/src/services/rule-based-recognizer.ts:197`, `:205`, `:221` | ink / final answer against `expectedAnswer` | Expression verifier with its own grammar. learning-svc sends no typed final answer (`scratch-pad-recognizer.ts:58`). | unchanged; follow-up |
| 11 | `services/family-svc/src/routes/teacher-quizzes.ts:58`, `:60` | teacher quiz short answers | String equality. No locale is stored on a quiz. | unchanged; open decision 6 |
| 12 | `services/assessment-svc/src/services/baselineScoring.ts:79` | scratchpad final answer | String equality. No module imports this file (checked with grep). | unchanged (dead code) |
| 13 | `services/assessment-svc/src/services/baseline-bank.ts:452` | baseline answers | choice ids, not typed numbers | unchanged |
| 14 | `packages/stage-runtime/src/SessionMachine.ts:154` | tutor beats | choice id or authored string on choice beats | unchanged |
| 15 | `apps/web/src/lib/tutor-stage/beatAdapter.ts:298` `isCorrectResponse` | math / number-line beats | String equality. It has no callers (checked with grep). | unchanged (dead code) |
| 16 | `packages/answer-withholding/src/index.ts:296` | numbers in MODEL OUTPUT against the key (leak detection) | English number words only | not an answer check; follow-up under item 5 |

`packages/scoring` holds mastery and DAPE scoring plus site 8. It has no
other answer comparison. The item bank (`packages/item-bank`) only builds
choices (`seed-baseline-fallback.ts:172`).

### 2. Spoken answers (`packages/stage-runtime/src/voiceMatch.ts`)

- The tables are English only: number words (`:12-44`) and filler words
  (`:46-76`).
- Text is split into words on whitespace (`:82-93`). Combining marks are
  stripped only in the Latin range U+0300–036F.
- `matchVoiceAnswer` has no language parameter.
- Nothing imports it outside its own tests. The web keeps its own copies.

### 3. Tutor voices (`packages/stage-runtime/src/useTTS.ts`)

- Every tutor is `lang: "en-US"` (`:13-28`). A third argument, `locale`,
  overrides the voice language (`:118-121`). Its comment calls it the
  learner's *UI* locale.
- The voice is chosen inside `speak` (`:153-174`).
- Availability is not reported anywhere.
- Nothing imports the hook. The web has `apps/web/src/lib/useSpeech.ts` and
  `ReadAloudButton.tsx`, which are FE scope.

### 4. Speech recognition

- **Speech-therapy evaluation** (speech-eval-svc):
  - `configuredLanguages()` defaults to `["en-US"]`
    (`routes/capabilities.ts:35-42`).
  - `/attempts` refuses a language that is not configured
    (`routes/attempts.ts:276`).
  - `/evaluate` does not check the language (`routes/evaluate.ts:237`,
    `:257`, `:289`, `:305`). A `fr-FR` clip is transcribed and scored with
    the English token heuristic.
- **General recogniser** for spoken answers in other subjects:
  - `useSpeechInput` sets the browser recogniser to the capture policy's
    `responseLanguage` (`packages/stage-runtime/src/useSpeechInput.ts:205`).
    Its upload fallback sends that same value as `locale`
    (`useSpeechInput.ts:315`) to ai-svc `POST /api/ai/transcribe`
    (`services/ai-svc/src/ai_svc/routes/transcribe.py:207`).
  - ai-svc refuses a locale that differs from the policy's response
    language (`services/capture_upload_policy.py:65-72`).
  - The policy reads the lesson's response language
    (`family-svc speech-capture-policy.ts:124`).
  - So the general recogniser is already configured from the lesson's
    response language, and it lives in those three places.

### 5. Model calls that write learner-facing text

| Caller (file:line) | ai-svc endpoint | Language sent today | K-T3 |
|---|---|---|---|
| learning-svc `services/lesson-script-generator.ts:722` → `content-generator.ts:98` | `/api/ai/generate` (lesson scripts) | none. The prompt builder supports `locale` (`prompt_builder.py:794`, "Written entirely in …") but the route never passes it (`routes/generate.py:235`). | sends `response_language` (non-English only); ai-svc uses it |
| learning-svc `content-generator.ts:144` (`routes/sessions.ts`) | `/api/ai/tutor/chat` | none | sends `response_language` when the caller has one |
| tutor-svc `routes/chat.ts:662` | `/api/ai/tutor/chat` | `locale` from the client body (chrome) | adds `response_language` when the request names one; reply is checked |
| tutor-svc `routes/homework.ts:1749` | `/api/ai/homework/chat` | `locale` from the client body | same |
| tutor-svc `routes/homework.ts:782` | `/api/ai/homework/adapt` | none; ai-svc falls back to the brain profile (`vision/homework_adapter.py:848`) | listed; follow-up |
| tutor-svc `agent/orchestrator.ts:1415` (via `routes/agentSession.ts:385`) | `/api/ai/tutor-agent/turn` | `locale` from the brain language profile (`orchestrator.ts:1377`) | adds `response_language` when the turn names one; reply is checked |
| tutor-svc `lib/aiSvc.ts:36` | `/api/ai/speech-buddy/sessions` | `locale` (speech practice language) | listed; unchanged |
| tutor-svc `lib/tutorTools.ts:58` | `/api/ai/tools/audio-out` and others | tools, not text | listed; unchanged |
| assessment-svc `services/baseline-item-presenter.ts:346` | `/api/ai/baseline/present-item` | `learner.locale` = the snapshot's content language (`:580`) | listed; placement language is K-T4 |
| assessment-svc `services/baseline-personalizer.ts:264`, `routes/learner-baseline.ts:959`, `:1574`, `:1733` | `/api/ai/generate-baseline`, `/generate-discovery-chapter` | none (English bank) | listed; K-T4 |
| web `server/brain/aiSvcClient.ts:436` (`tutor_turn` purpose) | `/api/ai/brain/generate` | web-side prompt (`server/__tests__/brain-language.test.ts`) | listed; FE/web |
| tutor-svc `agentSession.ts:404`, assessment `iep-evaluations.ts:365`, iep-svc, family-svc planning, engagement-svc `lessonPlans.ts:148` | parent, teacher and IEP text | adult-facing | out of scope |

- **Existing language handling in ai-svc:** it already renders a "Response
  Language" block from an explicit `locale`, else the brain profile, else
  English (`services/prompt_builder.py:78`, `:110`).
- **No output check exists:** nothing checks that a reply is actually in the
  requested language.
- **`modelLanguageState`** is `UNAVAILABLE` for every non-English record. K-T3
  never writes it.

## Design

### 1. One shared numeral normaliser: `@aivo/i18n-contract/numerals` (new, pure)

- **Location:** `@aivo/i18n-contract`, the canonical locale contract. It
  has no dependencies, works in React Native and Node, and the locale
  registry gate allowlists it.
- **`NUMERAL_CONVENTIONS`:** a small, explicit table, one row per supported
  locale, written out rather than derived from `Intl`. ICU output differs by
  runtime: the `fr` group is U+202F, and `ar` digits vary.

| Locale | Decimal | Grouping | Own digits |
|---|---|---|---|
| en, ko | `.` | `,` | — |
| es, de | `,` | `.` or space | — |
| fr | `,` | space (any of U+0020, U+00A0, U+202F, U+2009) | — |
| pt | `,` | `.` | — |
| zh, ja | `.` | `,` | full-width U+FF10–FF19; full-width `．` `，` `－` folded |
| ar | `٫` or `.` | `٬` or `,` | Arabic-Indic U+0660–0669 and Eastern Arabic-Indic U+06F0–06F9 |
| hi | `.` | `,`, in 3-digit groups or Indian 2-2-3 | Devanagari U+0966–096F |

- **`parseLocaleNumeral(input, { answerLocale, inputLocale })`** returns
  `valid` (with value and canonical ASCII), `empty`, `invalid` or
  `ambiguous`:
  - The **answer locale decides the separators**: `"1,234"` is 1234 in `en`
    and 1.234 in `de`.
  - **Digits:** every digit script the platform reads (Arabic-Indic,
    Eastern Arabic-Indic, Devanagari, Bengali, full-width) and the
    full-width ASCII forms are folded in any non-English context. This is
    the same set FE-T1's `normalizeDigits` folds, so no digit main accepts
    is refused. A digit is never ambiguous; a separator can be.
  - **The learner's response language** never re-reads a separator. It
    only lets an Arabic speaker's own marks (٫ ٬) be read in any item. The
    "own digits" column above is used for spoken-answer matching.
  - **Grouping** must be well formed. A lone grouping separator that does
    not form a group is `ambiguous`: `"1.5"` in `de`, `"3.5"` in `es`. It is
    never silently read as a different number.
  - A separator outside the answer locale's set is `ambiguous`, for example
    `"1.5"` in `fr`.
- **Also exported:** `foldNumeralDigits(input, locales)`,
  `numeralConventionFor(locale)` and
  `localeNumeralsEqual(given, expected, locale)`.
- **Answer keys:** a key held as a JS number is locale-free. A key held as a
  string is read as canonical ASCII first, because K-T1 never translates
  math, so a localized item keeps `"3.5"`. Only if that fails is it read in
  the answer locale (a key a reviewer wrote as `"3,5"`). A canonical key is
  never re-read as German grouping.

### 2. Using it at each comparison site

None of these sites changes when the language input is English or absent.

- **content-pack:**
  - `interpretNumeric(raw, construct, grammar?, locale?)` and
    `evaluateSceneAnswer(scene, response, locale?)` take an optional
    `{ answerLocale, inputLocale }`.
  - With English or absent, today's path runs byte for byte. Its built-in
    digit fold is now the shared fold with the same three scripts.
  - With a non-English locale:
    - The locale's digits are folded.
    - An authored `numericGrammar` still governs separators, because it is
      an explicit item decision.
    - Without one, separators follow the answer locale. The canonical
      number then goes through the existing count, range and precision
      rules, and the interpretation records `locale`.
  - `choice`: on the non-English path, both sides are compared after the
    digit fold.
- **lesson-shell:**
  - `ScoreInput.numeralLocale` threads through `scoreAnswer` to sites 1 and 2.
  - `parseLocaleNumber(input, locale)` keeps its current code for `en` and
    for anything that does not normalise to a supported non-English locale.
    Other locales use the shared parser. A new `reason: "ambiguous"` is
    added alongside `empty` and `invalid`.
  - Task-support equations take an optional locale. It applies to the
    learner's equations only; the authored accepted forms stay canonical
    (K-T1). On the non-English path, each run of digits and separators is
    read with the shared parser. Anything that does not parse is a syntax
    error, which the rubric records as `uncertain`, never `wrong`.
- **learning-svc:**
  - The new `answerNumeralLocale(lesson, qualityGateResult)` reads the
    fields described under "Where the language comes from".
  - The answer route passes it to `scoreAnswer`, `scoreTaskSupportAttempt`
    and the domain scorers.
  - NOVA-RATIO reads a string cell with the shared parser, but only on the
    non-English path.
- **packages/scoring:** `SurfaceScoringSpec.answerLocale` (optional, set by
  whoever builds the served spec). When it is non-English and both sides
  parse as numbers, they are compared by value. Otherwise today's string
  equality applies.
- **scratch-pad:** `LocalRecognitionInput.answerLocale` and `inputLocale` are
  optional. A `number` match compares values on the non-English path. A
  `math_expression` match compares after the digit fold.
  - learning-svc forwards these.
  - Scratch-pad sessions store no language today, so the route passes none
    yet. See follow-ups.

### 3. `voiceMatch` per locale

- **Signature:** `matchVoiceAnswer(transcript, expected, locale?)` and
  `normalizeAnswer(s, locale?)`. With no locale or `en`, the current code
  and tables run unchanged.
- **Data:** a new data file, `voiceMatch-locales.ts`, holds one small
  profile per locale:
  - number words 0–20;
  - common ordinals;
  - about 15 fillers;
  - optional elision prefixes (`fr` `l'`/`d'`/`j'`/`qu'`/`c'`, `ar` `ال`);
  - Arabic letter normalisation (harakat, tatweel, alef, yaa and taa
    marbuta);
  - native digits through the shared digit fold;
  - a matching mode.
- **Matching modes:**
  - `token` mode for es, fr, de, pt, ko, ar and hi.
  - `substring` mode for zh and ja, which do not separate words with
    spaces. These also convert Han numerals (零–九, 十, 两, compounds up to
    99, the 第 ordinal prefix) to digits.
- **Review status:** every table is **machine-drafted data that needs native
  review** (see the review table at the end).

### 4. Tutor voices by instruction language (`useTTS`)

- **Pure helpers:** a new `voice-selection.ts` holds them, so they can be
  tested without React or a real voice engine.
  - `TUTOR_VOICE_PREFS`: moved out unchanged; it holds each tutor's pitch
    and rate.
  - `voiceLangFor({ instructionLanguage, locale, tutorDefault })`: the
    lesson's instruction language first, then the legacy `locale`
    argument, then the tutor default. It maps through `TTS_BCP47`.
  - `pickVoice(voices, lang)`: the current selection order, moved out
    unchanged.
  - `ttsAvailability(voices, lang)`: returns the certification record's own
    `LanguageServiceState` (`import type` from `@aivo/content-pack`):

| Device has… | State |
|---|---|
| a voice for the language with `localService: true` (on-device; keeps working offline) | `AVAILABLE_OFFLINE` |
| a voice for the language with `localService: false` (a browser/OS network voice; needs a connection) | `AVAILABLE_LOCAL` |
| no voice for the language (a voice in another language is never counted) | `UNAVAILABLE` |

- **Hook:** `useTTS(tutorKey, adaptations, locale?, { instructionLanguage })`
  adds `voiceLang` and `availability` to its result. It refreshes
  availability on `voiceschanged`.
- **Unchanged:** pitch, rate, volume, chunking and the keep-alive.
- **English:** `instructionLanguage: "en"` gives `en-US`, as today.
- **Tests:** they never touch `speechSynthesis`.

### 5. Speech recognition

- **speech-therapy evaluation:**
  - `SPEECH_EVAL_SUPPORTED_LANGUAGES` is not changed (still unset, so
    `["en-US"]`).
  - `/evaluate` now gives a named language whose base language is not
    configured the same honest answer `/attempts` gives:
    `state: "unsupported"`, null scores, and no call to the transcription
    provider.
  - It compares base languages because the tutor agent's
    `score_pronunciation` tool passes a model-chosen tag
    (`services/tutor-svc/src/agent/tools.ts:294`). Every English tag (`en`,
    `en-us`, `en-GB`) and an empty language behave exactly as today.
  - `/capabilities` adds two descriptive fields:
    - `scope: "speech_therapy_evaluation"`;
    - `generalRecognition`, which names the recogniser for other subjects
      and says its language is the lesson's response language.
- **General recogniser:** no change. It is already bound to the lesson's
  response language (section 4 above). The report records where.

### 6. Response language for model calls, and a deterministic check

- **ai-svc:** `response_language: str | None` is added to `ContentRequest`,
  `TutorChatRequest`, `HomeworkChatRequest` and `AgentTurnRequest`.
  - One helper resolves it: `response_language` (when it resolves) → the
    legacy `locale` → the brain profile → `en`. It is
    `explicit_response_locale` in `services/prompt_builder.py`.
  - A model validator on each request sets `locale` to that value, so
    everything that used `locale` follows it: prompt, routing, the
    withholding ladder and safe fallbacks.
  - `/generate` passes it to `build_content_generation_prompt(locale=…)`.
  - When the field is absent, every request is exactly as today.
- **TypeScript callers:**
  - learning-svc lesson generation sends `responseLanguage: cell.locale`
    only when it is not `en`, so English requests stay byte-identical.
  - tutor-svc chat, homework chat and agent turns accept an optional
    `responseLanguage`, validated with `normalizeToSupported`. It is forwarded
    as `response_language` only when it is not English, so an English
    request stays byte-identical. The reply check runs whenever a language
    is named, including English.
  - The FE gets this value from the lesson's `languages.responseLanguage`
    (FE-T2).
- **Deterministic check:** `checkResponseLanguage(text, expected)` in
  `@aivo/i18n-contract/response-language`. It returns `consistent`,
  `mismatch` or `inconclusive`, with evidence.
  - It removes code, math, URLs and digits.
  - It counts letters per script: Latin, Arabic, Devanagari, Han, Kana,
    Hangul.
  - For Latin-script languages it scores small stopword lists
    (`en`/`es`/`fr`/`de`/`pt`).
  - `ja` needs Kana; `zh` needs Han with no Kana.
  - Text under a minimum length is `inconclusive`.
- **Limits, documented:**
  - It cannot reliably tell `es` from `pt` in short replies.
  - Proper names and glossary terms count as letters.
  - Mixed Lingua replies (target-language examples) are expected to read
    `inconclusive` or `mismatch`.
  - It says nothing about quality.
- **Where it runs:** tutor-svc runs it on chat, homework-chat and agent
  replies whenever a response language was named, and logs
  `model_response_language` with the verdict. The verdict is recorded, never
  enforced (open decision 4).
- **Evaluation scaffold:**
  - `packages/i18n-contract/evals/model-language/<locale>.json`, ten files.
    Each case has a category: `child_safety`, `reading_level`, `correctness`
    or `staying_in_language`. Every file is
    `status: "machine_draft"` with `reviewedBy: null`.
  - The runner is `pnpm --filter @aivo/i18n-contract eval:model-language`.
    By default it does a dry run: it validates the sets and prints the
    planned calls.
  - `--execute --endpoint <url>` is for a human to run. It writes results to
    `--out` and refuses to write inside the repository. It never touches a
    certification record.
  - K-T3 does not run it against a model and records no results.
    `modelLanguageState` stays `UNAVAILABLE`.

## Error handling and compatibility

- **All additive:** every new parameter and field is optional. Old callers,
  stored verdicts and replays parse unchanged.
- **`parseLocaleNumber`:** gains the reason `"ambiguous"`. Callers only test
  `.ok`.
- **ai-svc:** ignores unknown fields today (pydantic default), so a TS caller
  that sends `response_language` before ai-svc is deployed is harmless.
- **Never wrong on ambiguity:** an `ambiguous` or `invalid` number on the
  server keeps today's "could not read that number" path. It is never marked
  wrong.
- **New workspace dependencies:** `@aivo/i18n-contract` for content-pack,
  lesson-shell, scoring, scratch-pad and tutor-svc, and `@aivo/content-pack`
  (types only) for stage-runtime. `pnpm-lock.yaml` changes only in the
  importers' `link:` entries.

## Tests (each fails before and passes after, unless marked as a pin)

- **i18n-contract:**
  - Per-locale numerals: decimal comma with thousands separators (de, fr,
    es, pt); Arabic-Indic, Eastern Arabic-Indic and Arabic separators (ar);
    full-width digits and punctuation (ja, zh); Devanagari and Indian
    grouping (hi).
  - Ambiguity: `"1,234"` in en vs de, `"1.5"` in de/fr/es, `"1.234,5"` in en.
  - The answer locale decides, not the learner's input locale.
  - `checkResponseLanguage` for every locale, including short-text and
    code/math stripping.
  - The eval sets validate; the runner dry-runs; the runner refuses an
    in-repo `--out`.
- **content-pack:**
  - Pins: all existing English `interpretNumeric` and `evaluateSceneAnswer`
    cases pass unchanged.
  - New: the same answers with a locale (de, fr, ar, hi, ja), an authored
    grammar still winning, numeric choice options with native digits, and
    `en` explicitly equal to no locale.
- **lesson-shell:**
  - The existing workbench tests unchanged.
  - New: `parseLocaleNumber` gives identical results for `en` on a fixed
    corpus (a pin, including `"12,34"` → 1234); the fr space-group fix; de
    `"1.5"` is ambiguous; ja, zh and hi digits.
  - `scoreAnswer` with `numeralLocale`; equations with `2,5` (de) and
    Arabic digits.
- **scoring, scratch-pad:** with `answerLocale`, values compare; without it,
  results are identical (pins).
- **learning-svc:** `answerNumeralLocale` field precedence; NOVA-RATIO
  string cells in de; lesson-script generation sends `responseLanguage` only
  for non-English.
- **stage-runtime:**
  - The existing voiceMatch tests unchanged.
  - New: per-locale number words and fillers, zh and ja substring matching
    and Han numerals, Arabic normalisation.
  - `voiceLangFor`, `pickVoice` and `ttsAvailability` with fake voice lists.
- **speech-eval-svc:**
  - `/evaluate` with `fr-FR` gives `unsupported` with no provider call.
  - `en-US` is unchanged (pin).
  - `/capabilities` reports the scope, and the default list is still exactly
    `["en-US"]` (pin).
- **tutor-svc:** `response_language` is forwarded only when named; the check
  is logged; with no language, the body is byte-identical (pin).
- **ai-svc (pytest):**
  - The resolver's precedence.
  - `/generate` passes the response language into the prompt.
  - The English prompt is unchanged when the field is absent (pin).

## Decisions recorded (defaults the prompt sets)

1. **The answer's locale decides.** The expected answer's locale (the
   served content language) decides how separators are read. The learner's
   response language only adds digit scripts.
2. **Ambiguous is not wrong.** An ambiguous number is never graded wrong; it
   asks the learner to check the number, as today.
3. **Speech therapy stays `en-US`.** Speech-therapy evaluation stays `en-US`.
   K-T3 never widens `SPEECH_EVAL_SUPPORTED_LANGUAGES`.
4. **`modelLanguageState` stays `UNAVAILABLE`.** No evaluation results are
   recorded, and no translation or record is marked reviewed or certified.

## Open decisions (the prompt's default is implemented)

1. **Meaning of `AVAILABLE_LOCAL` and `AVAILABLE_OFFLINE`.** The type does
   not define them. Implemented: an on-device voice is `AVAILABLE_OFFLINE`
   (it also works offline); a network voice the device offers is
   `AVAILABLE_LOCAL`. If the owner means the reverse, swap two lines in
   `ttsAvailability`.
2. **Spanish decimal point.** `es` uses the es-ES convention (decimal comma),
   so a Mexican-style `"3.5"` is `ambiguous`, not wrong. Accepting a decimal
   point for es-419 is a one-row change.
3. **Speaking without a matching voice.** When no voice exists for the
   language (`UNAVAILABLE`), `speak` still asks the browser, as today. The
   FE-T1 "voice unavailable" notice decides whether to hide the button.
4. **Mismatch is recorded, not enforced.** A `mismatch` verdict is logged,
   never enforced. Regenerating or replacing a reply is for after the
   evaluation sets have been run by a person.
5. **Native review of the data tables.** The voiceMatch tables, the stopword
   lists and the evaluation prompts need native reviewers (L-4).
6. **Teacher quizzes.** Teacher quizzes store no language. Numeral-aware
   grading there needs a stored `answerLocale` per quiz, which is a schema
   change.

## Machine-drafted data that needs native review

| Data | File | Locales |
|---|---|---|
| voiceMatch number words, ordinals, fillers, elisions | `packages/stage-runtime/src/voiceMatch-locales.ts` | es, fr, de, pt, zh, ja, ko, ar, hi |
| Stopword lists for the language check | `packages/i18n-contract/src/response-language.ts` | en, es, fr, de, pt |
| Evaluation prompts | `packages/i18n-contract/evals/model-language/*.json` | all ten |
| Numeral conventions (CLDR-based, reviewable) | `packages/i18n-contract/src/numerals.ts` | all ten |

## Follow-ups (not in K-T3)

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
- **Scratch pad:** sessions need the lesson's language (their `lesson_id`
  column) before the route can pass `answerLocale`.
- **Answer withholding:** it needs locale number formats and number words
  so leak detection works in non-English replies.
- **Math recognizer:** math-recognizer-svc `verifyEquivalence` needs a locale
  input once handwritten final answers are sent.

## After the FE-T1 merge (`origin/main` at `3bd31c1f`)

- **Merge:** `origin/main` was merged into the branch with a merge commit
  (no rebase). There was no textual conflict.
- **FE-T1 changed `normalizeDigits`:** it extended
  `packages/lesson-shell/src/workbench/locale-number.ts` `normalizeDigits`
  (now exported) to fold Devanagari, Bengali and full-width digits and
  `．，－` for every locale.
  - K-T3 keeps main's English parse byte for byte.
  - The English pin is re-derived from main's own function (see the Gate B
    report).
- **Digit folding aligned with FE-T1:** the shared normaliser now folds
  every one of those digit scripts in any non-English context, so a
  non-English lesson never refuses a digit main accepts. Before this,
  `"१२"` in a `de` lesson would have gone from 12 on main to invalid on
  this branch.
- **FE-T1 paths checked against K-T3:**
  - `CoordinatePlane` and `PixelProgram` call `parseLocaleNumber` with no
    locale, so they take the English path, identical to main.
  - `wordProblem.ts` `num()` uses main's `normalizeDigits`, which K-T3 does
    not change.
  - `DomainTextField` number fields are web-only text inputs.
  - Their tests pass on the merged branch.
