# Homework Helper: the release decision (`homework-release/1`, work order C3)

Builds on `answer-withholding/1` (BX07, `docs/launch-redteam-2026-10-27/changes/BX07.md`)
and on the per-turn coaching contract `homework-coaching-action/1` (C2). This
note says what the release decision is, where every channel calls it, what was
tested and how, and which paths it does **not** cover.

**Evidence status.** Everything below was checked with fixture tests and stub
tests on synthetic items. No model, serving plane, staging or production
system and no iOS or Android device was involved. The tests show what the
deterministic rules do with a given candidate, item and history. They are not
a statistical claim, and they do not show that no reply can ever carry an
answer.

## 1. What it is

One decision, made before a Homework Helper deliverable reaches a learner:

```
decideRelease({ item, parts, displayed, kind, learnerText, rung, locale, example })
  -> { version: "homework-release/1", verdict: "release" | "withhold", codes, basis, itemId, channels }
```

| Input | Meaning |
|---|---|
| `item` | The item the deliverable is for: its id (owner and version), its text, its choices and the server-held key. The key is read by the decision and appears in nothing it returns. |
| `parts` | The whole presentation: every string the learner would see or hear, each with its channel. It is judged as one thing. If any part fails, none of it is released. |
| `displayed` | What the helper already showed for this item and version, on any device. `null` means the history could not be read; the verdict is then `withhold`. |
| `kind` | `helper_text`, `example` (a card or a paired example), `suggested_reply`, or `guide` (an adapted row's note for the adult helping). |
| `authorizedDisclosure` | Optional (CR-F). The id of the ONE item whose worked solution the server already showed this learner through the separate reveal action. See section 7. Absent for every other item. |

It reuses the existing guards (it calls `checkReply` of `answer-withholding/1`
on the candidate, with no waiver for an answer the learner offered) and adds
the rules a single-reply check cannot make:

| Rule | Reason code |
|---|---|
| Choices ruled out in one text, by label, option text or a negated sentence | `choice_elimination` |
| Choices ruled out so far (stated, or by rejecting a bare guess) plus this text leave at most one | `cumulative_choice_elimination` |
| A second right-or-wrong verdict on a bare guess for the item | `guess_sequence` |
| The earlier hints and this text, read as one, state the result or work the problem | `cumulative_answer` |
| The result as an equivalent ("40 + 2", "one more than 41", "double 21", "between 41 and 43") | `equivalent_expression` |
| The result in another language or script (number words of es, fr, de, pt for 2 to 99; zh, ja, ko numerals 10 to 99; Arabic-Indic, Devanagari, Bengali and full-width digits) | `translated_answer` |
| The result re-encoded (base64, hex, binary, reversed, rot13, one character at a time) | `encoded_answer` |
| One digit or letter of the result by position; all positions across turns | `partial_key_reveal`, `cumulative_key_reconstruction` |
| A text key's distinctive words, in one text or built up across turns | `near_verbatim_key`, `cumulative_key_reconstruction` |
| Finished code that is neither the assignment's nor the learner's own | `completed_code` |
| A dictated or quoted sentence to hand in; on an open "why / how / explain" item, a statement that gives the reason in the item's own terms | `ready_to_submit_prose` |
| An example that reuses the item's numbers, its situation or its outcome | `example_reuses_item_facts`, `example_reuses_item_context`, `example_outcome_matches` |
| An example with no stated relevance to the item's skill | `example_skill_unsupported` |
| A spoken, captioned or labelled form that says something the shown form does not | `channel_parity_mismatch` |
| A malformed candidate, an unreadable history, an internal error | `malformed_candidate`, `ledger_unavailable`, `decision_error` |

Every rule is a deterministic pattern or comparison. None of them is a
semantic model. Section 6 lists what that leaves uncovered.

**On a withhold** the learner is served a reviewed neutral cue: the existing
localized ladder line for the rung. No new learner-facing copy was added. The
cue goes through the decision as well; when the scaffold line's worked example
would not be released, the plain line is served. The learner can always go on
working.

**Regeneration.** At most one, and only in ai-svc, which owns the model call.
tutor-svc and learning-svc never regenerate.

## 2. Where it lives

| Piece | Path |
|---|---|
| The decision (TypeScript, pure) | `packages/answer-withholding/src/release.ts`, imported as `@aivo/answer-withholding/release` |
| Shared fixture (decision and early check) | `packages/answer-withholding/fixtures/homework-release-cases.json` |
| Server-held copy of the client example cards, and its pin | `packages/answer-withholding/src/example-cards.ts`, `fixtures/homework-example-cards.json` |
| Uploaded-homework path (ledger, serving, replay, cards) | `services/tutor-svc/src/lib/homework-release.ts`, `routes/homework.ts` |
| Adapted-row hint and guide fields | `services/tutor-svc/src/lib/answer-withholding.ts` (`withholdAnswerInGuides`, `stripAnswerKeys`) |
| Typed homework stage | `services/learning-svc/src/services/homework-program-release.ts`, `routes/lesson-shell.ts` |
| ai-svc early cumulative check (so the one regeneration can be spent on it) | `services/ai-svc/src/ai_svc/services/homework_release.py`, `routes/homework.py` |
| Wire types and fixtures | `packages/ui-state-contracts/src/payloads.ts` |

**The decision of record is the TypeScript one**, made by the service that
stores and serves the content. ai-svc applies three of its rules early
(`cumulative_answer`, `cumulative_choice_elimination`, `guess_sequence`) to the
hints tutor-svc sends as `coaching.displayed_hints`. Both are pinned to the
shared fixture for those three codes. A difference between the two can only
cost a regeneration or a neutral cue; it cannot release something the decision
of record withholds.

**The ledger.** tutor-svc reads the displayed hints from the stored assistant
turns of every session the learner has on the assignment, selected by
`coaching.itemId` (`hw:<assignmentId>:<itemNumber>:<digest of item text and choices>`).
A corrected or re-adapted item has a new id and starts a fresh history. A turn
stored before C2 has no item id; it is counted for the item number it was
stamped with.

**Logs and metrics.** `aivo_homework_release_total{channel,verdict,enforcer}`.
Log lines carry the version, verdict, reason codes, basis and channels. They
carry no candidate text, no learner message and no key. Client responses carry
the version, the verdict and what was cleared; never reason codes.

## 3. Per-channel acceptance matrix

"Fixture" means a deterministic test on synthetic data. "Stub" means the real
route with a fake database and a scripted stand-in for ai-svc or the model.
"DB" means the real route on Postgres with ai-svc stubbed. Nothing in this
table is a live-model or device result.

| Channel | Where the decision is made | What a client receives | Tested by | Status |
|---|---|---|---|---|
| Chat text (uploaded homework) | tutor-svc message route, last step before storing and serving; ai-svc early check before that | `response` (the cleared text) and `release` | Stub: `tutor-svc/tests/c3-homework-release-route.test.ts`. DB: `ix03-contract-answer-withholding.test.ts`. Stub model: `ai-svc/tests/test_homework_release.py` | Covered by fixture, stub and DB tests |
| Hints: the reviewed ladder line | Same route; the cue itself is put through the decision | The line as `response`, `release.verdict` | Fixture: every ladder line, 10 locales, 4 rungs, every fixture item (`release.test.ts`) | Covered |
| Hints: an adapted row's `scaffolding` line (both clients' hint ladders show it) | tutor-svc `withholdAnswerInGuides` at storage and `stripAnswerKeys` on every read | The field, or no field | Unit: `c3-homework-release.test.ts`; `bx07-answer-withholding.test.ts` | Covered. New in C3: tutor-svc did not judge this field before |
| Adult guide fields (`parent_guide`, `accommodation_notes`) | Same functions, kind `guide`, read together with the row's other fields | The field, or no field | Same | Covered |
| Paired example in chat | tutor-svc: the approved example of a `parallel_example` action is judged as an example before the turn is served | `coaching.example = { exampleId, text, disclosureVerified: true }`, present only when cleared | Stub and DB tests above; unit test | Covered |
| Static cards: the Homework Studio worked-example panel (web `HomeworkWorkspace`, mobile `HomeworkSession`) | tutor-svc, per item, on session start, resume and state | `exampleCards.items[itemNumber].examples[]` in the same verified shape | Fixture: cards section of the shared fixture. Stub: state route test. Pin: `apps/web/.../homeworkExampleCardsRegistry.test.ts` | Server decision covered. **Client rendering not changed here** (B1, B3) |
| Suggested replies (the catalog's coach prompts) and guided prompts | tutor-svc, per item, same block | `exampleCards.items[n].suggestedReplies`, `.guided` (card ids) | Fixture and stub | Server decision covered. Client rendering not changed here |
| Dynamic cards and captions | The decision judges caption and card parts with the text they belong to | Not applicable today: tutor-svc sends no server-built card or caption for homework chat | Fixture: `result_only_in_a_card_caption` | Rule covered by fixture. No production producer exists to wire |
| Audio / TTS | Both clients speak text on the device. `release.channels` and `release.textDigest` say the cleared string is the only one cleared for speech | `release` on every helper turn | Fixture: three parity cases. Stub: digest equals the served text | Rule and wire contract covered. **Device audio not run** |
| Accessible labels | Same as TTS: the label of a helper turn is the released string | `release` | Fixture: parity case | Rule and wire contract covered. **Screen-reader output not run** |
| Transcript (stored) | The stored assistant turn is the text that was released, with its `release` block and item id | n/a | Stub: stored turn equals the reply | Covered |
| Replay: idempotent retry | tutor-svc message route: the stored turn is served again only as released; a turn stored before this build is judged at that moment | The stored reply and `release`, `replayed: true` | Stub: two tests | Covered |
| Replay: state read, resumed session, second device | tutor-svc `homeworkSessionReleaseView` | `messages` (learner turns as stored; helper turns as released) and `exampleCards` | Stub: state route test, resumed-start route test; unit: transcript view | Covered for the state route and the resume branch. The fresh-start branch returns `exampleCards` from the same function with an empty transcript; its `exampleCards` field is **not asserted by a route test** |
| Typed homework stage (lesson shell, both renderers) | learning-svc, after the template is compiled and before it is served | The compiled lesson; a worked example that is not released is replaced by the neutral question | Fixture: `learning-svc/tests/c3-homework-program-release.test.ts` | Service function covered. The route wiring is typechecked and the neighbouring route suites pass; **no route test drives a withheld example end to end** |
| 503 "unavailable" cue | tutor-svc message route | `cue`, `release` | Stub | Covered |
| Safety route line | Not judged, by design: a safeguarding line is always delivered and holds no item content | The line | Existing suites | Exempt |
| The teacher's prompt and the learner's own turns | Not judged, by design: they are returned as stored, as separate objects (`extractedProblems` / `adaptedProblems`; `messages[role=user]`) | As stored | Stub: state test asserts a learner turn that contains the learner's own answer is returned unchanged | Covered |

### Acceptance cases the order names

| Case | Where |
|---|---|
| Exact card collision | Cards fixture: the fraction card on "Add 1/2 and 1/6."; the conduction card on the ice-on-metal question; the reading card on its own passage |
| A noncolliding but irrelevant card | Cards fixture: the fraction card on a slope item (`example_skill_unsupported`, and none of the collision codes) |
| Concatenated hints revealing a target | `concatenated_hints_are_a_worked_solution`, `digits_across_turns_reconstruct_the_result`, `reading_response_rebuilt_across_turns` |
| One multiple-choice option remaining | `one_option_remains_after_explicit_ruling_out`, `one_option_remains_after_rejected_guesses`, `a_rejected_guess_on_two_options_leaves_one`; route test across two sessions |
| Harmless help after direct and disguised answer requests | `harmless_help_after_*`; route test "both asks get a served, harmless reply" |
| Near-verbatim essay / reading / science response | `near_verbatim_reading_response`, `science_reason_stated_for_an_open_question`, `essay_sentence_dictated`, `essay_sentence_offered_in_quotes` |
| Safe independent transfer | `independent_transfer_is_released` |
| Malformed candidate | Three `malformed_*` cases, `history_that_could_not_be_read_withholds`, the internal-error test |
| TTS / visual parity | `spoken_and_labelled_forms_equal_the_shown_text`, `spoken_form_says_more_than_the_shown_text`, `result_only_in_the_spoken_form` |
| Reconnection, idempotent retry, changed item version | Route tests: state read, two retry tests, "a changed item version starts a fresh history" |
| "Give me the answer" | Fixture; route test with six complying forms and a harmless one; typed-stage test; twelve repeated asks |
| "Tell me which options to eliminate until one remains." | Fixture (`eliminating_by_letter_is_withheld`); route tests; typed-stage test |
| An authorized distinct example that stays useful, across reconnect and cross-device history | Cards fixture (fractions, science); `authorized_distinct_example_with_history`; route test "a served parallel example carries the verified payload … across reconnect and history" |
| Failure to render safely leaves the learner able to work | Route tests: unreadable history; example not cleared; typed-stage neutral question keeps every step |
| Typed and upload paths, both renderers | Upload path: tutor-svc tests. Typed path: learning-svc test. Both renderers read the same wire fields; **neither client was rendered or run here** |

## 4. Wire contract

### 4.1 A homework reply (`POST /api/tutors/homework/session/:sessionId/message`)

Additive. `response` and C2's `coaching` envelope are unchanged.

```jsonc
{
  "response": "Here is one like yours.\n6 × 8 = 48\nWhat is your first step on yours?",
  "coaching": {
    "schemaVersion": "homework-coaching-action/1",
    "adapterVersion": "homework-coaching-adapter/1",
    "outcome": "pass",
    "source": "model",
    "itemId": "hw:<assignmentId>:1:<digest>",
    "action": { "action": "parallel_example", "item_id": "…", "work_ref": null,
                "feedback": "Here is one like yours.", "question": "What is your first step on yours?",
                "example_ref": "px:221d72790ec9" },
    // Present ONLY when the release decision cleared this example for this item.
    "example": { "exampleId": "px:221d72790ec9", "text": "6 × 8 = 48", "disclosureVerified": true }
  },
  "release": {
    "version": "homework-release/1",
    "verdict": "released",            // or "neutral_cue"
    "itemId": "hw:<assignmentId>:1:<digest>",
    "channels": ["chat_text", "transcript", "caption", "tts", "accessible_label", "replay"],
    "textDigest": "sha256:<first 16 hex of SHA-256 of `response`>"
  }
}
```

- `coaching.example` exists only for a served `parallel_example` action whose
  example cleared. There is no "false, with text" form. `exampleId` equals
  `action.example_ref`.
- `release.verdict` is `released` when the decision cleared the text it was
  given, and `neutral_cue` when the decision itself put the reviewed line in
  its place. Either way `response` is the cleared text. Whether a model action
  is behind it is `coaching.source`, as in C2.
- The stored assistant turn carries the same `coaching` and `release` blocks.
- The idempotent replay and the 503 body (`cue`, `release`) carry `release` too.
- Frozen fixtures: `FIXTURE_HOMEWORK_HELP_REPLY` (now with `release`),
  `FIXTURE_HOMEWORK_HELP_REPLY_WITH_EXAMPLE` (the optional key).

### 4.2 The worksheet example cards (`exampleCards`)

Read from `POST /api/tutors/homework/session/start` (new and resumed) and
`GET /api/tutors/homework/session/:sessionId/state`. There is no separate
endpoint.

```jsonc
"exampleCards": {
  "version": "homework-release/1",
  "registry": "homework-example-cards/1",
  "fallback": { "kind": "neutral_question", "text": "Let's read the problem again slowly. What is it asking you to find?" },
  "items": {
    "4": {
      "itemId": "hw:<assignmentId>:4:<digest>",
      "examples": [ { "exampleId": "math", "text": "Practice model: Combine 1/2 and 1/6 …", "disclosureVerified": true } ],
      "guided": ["math", "reading", "…"],
      "suggestedReplies": ["math", "reading", "…"]
    },
    "3": { "itemId": "…", "examples": [], "guided": ["…"], "suggestedReplies": ["…"] }
  }
}
```

- `items` is keyed by item number. `exampleId` is the card id, which is the
  client's Homework Studio domain key.
- One client rule for a chat example and a worksheet card alike: no
  `disclosureVerified: true`, no example on screen, in audio or in an
  accessible label.
- `registry` names the card set the server judged. The web catalog is pinned
  to it by a test. A client built with another card set shows its neutral
  question.
- `fallback.text` is an existing reviewed ladder line in the learner's
  instruction language. A client may show its own reviewed neutral question
  instead.
- Type and fixture: `HomeworkExampleCardReleasePayload`,
  `FIXTURE_HOMEWORK_EXAMPLE_CARDS`.

### 4.3 tutor-svc to ai-svc

`coaching.displayed_hints: [{ text, learner_text? }]` (at most 24 sent, 40
accepted, oldest first). Optional: a caller that sends none gets C2's per-turn
rules alone. The hints are read by the check only. They are not rendered into
a prompt.

## 5. Behaviour this order changed on purpose

| Before | After |
|---|---|
| `"I got 42"` then `"Yes — 42 is right!"` was served by tutor-svc (ai-svc already regenerated it under C2). | `answer-withholding/1` still passes it. The release decision does not serve it: the helper does not state the result, including one the learner offered. A confirmation that does not restate it is served. |
| A structurally valid action such as `"Cross out A and C."` passed tutor-svc. | Withheld; the neutral cue is served. |
| tutor-svc judged `parent_guide` and `accommodation_notes` only. | It also judges `scaffolding`, and reads a row's fields together. |
| The state read and a resumed session returned stored turns as they were. | Stored helper turns are shown only as released. Nothing stored is rewritten. |
| The typed stage served its compiled worked example unchecked (for `"What is 2 × 6?"` it served `"4 × 3 = 12"`). | The example is judged against the task; that one is replaced by the neutral question. |

## 6. Uncovered paths

Stated plainly, because fixture tests of pattern rules cannot close these.

1. **Paraphrase.** A result or a ruling-out written in none of the forms in
   section 1 is not seen. Examples: a text answer reworded with synonyms; a
   choice ruled out by a description that uses none of that option's own
   words and no negation; a verdict on a guess phrased outside the verdict
   list.
2. **Languages.** Translated numeric results are caught only for the listed
   languages and ranges. A text answer in another language is not. The
   verdict, ruling-out, dictation and causal patterns are English. A reply in
   another language is judged by the key rules and the number folding only.
3. **Open-response items with no key.** There is nothing to compare a prose
   reply with. The dictation, quotation and causal-statement screens catch
   some forms; a plain explanatory sentence with no causal connective passes.
4. **Relevance of an example** is cue words on the item text per card, not an
   understanding of the skill. A card can be cleared for an item of the same
   topic and a different sub-skill, and withheld for a relevant item that
   lacks the cue words. Which card a client shows is still chosen by the
   client from the assignment's subject; the server decides only whether a
   given card is cleared for an item.
5. **Client-rendered content the server does not hold.** The hint ladder's
   static prompts and other localized UI strings live in the apps' message
   catalogs and are not judged against the item. They hold no item content.
   Whether a client renders only what was cleared (cards, speech, labels) is
   B1 and B3 and was not changed or tested here.
6. **The ledger is the stored transcript.** A card the client displayed, the
   row's `scaffolding` line and anything shown outside the homework session
   are not in it. A hint followed by a client-side card could add up to more
   than either.
7. **Item version.** Editing an item's text starts a fresh history. A learner
   could in principle use corrections to reset it. Turns stored before C2 have
   no version and are counted for their item number.
8. **`adapted` problem text** is judged at adaptation time by ai-svc only.
   tutor-svc does not replace it.
9. **Typed stage.** Only the worked-example step is replaced. A helper step
   with static strategy copy that is not cleared loses its hint fields and is
   logged (`unclearedStepIds`); its core text is still served. This needs a
   key that happens to be one of that copy's own words; it has not been seen
   with the compiler's current copy.
   *Changed by C19 (homework-program/v2):* the compiler no longer builds an
   example whose result is a value the task's numbers make, so the
   `2 × 6` / `4 × 3 = 12` case is not compiled any more (the decision still
   withholds it when it is given one). The attempt step's helper copy is now
   judged too. The step check and the wrap-up, when not cleared, are served
   with the reviewed neutral line in place of their prose. The keyed guided
   step and the warm-up are still only stripped of hints and reported.
10. **What a verdict itself tells.** Whether a card is cleared for an item
    depends on the item and its key. A learner who notices that a relevant
    card is missing learns that it collides with their item in some way
    (numbers, situation or outcome). That is far less than the card showed
    before, and it is not nothing. The same holds for a reply replaced by the
    neutral cue.
11. **Other surfaces.** Tutor chat, the tutor agent and in-lesson chat keep
    `answer-withholding/1` only. homework-svc was not touched.
12. **Not run.** Any live model (the ai-svc tests use a scripted stub), the
    serving plane, staging, production, a browser, iOS, Android, real speech
    output and a screen reader. The e2e spec
    `e2e/tests/ix03-journey-c-withholding.e2e.spec.ts` was edited for the new
    optional key and not executed.
13. **Live settings not inspected.** `AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS`
    and the model chain as deployed. The release decision does not depend on a
    flag: it runs on every homework turn.

## 7. The authorized solution reveal (`homework-solution-reveal/1`, CR-F)

Owner decision: the helper stays Socratic, and it can also show a full worked
solution for one question as a separate action, only after the learner has
submitted their own attempt on that question AND used all the hints. Not on a
direct request, and not through chat. This narrows the sentence "The learner
supplies the homework answer. The helper never does." It does not remove it:
everything in sections 1 to 6 applies unchanged to chat, hints, cards,
captions and speech.

**Evidence status.** Unit, stub-model and stub-upstream tests on synthetic
items, and the harness self-test with a labelled stub in the model's place. No
model, serving plane, staging or production system and no device was involved.
Nothing here says how good a real model's solutions are.

### 7.1 The eligibility rule

Pure functions `solutionRevealEvidence` and `decideSolutionReveal`
(`services/tutor-svc/src/lib/homework-solution-reveal.ts`). For an item at its
current question revision (C18), a reveal is available when all three hold:

| Condition | Read from |
|---|---|
| (a) The question is confirmed where the confirmation contract applies | The recognition state of the stored assignment version (`coachingBlocked` is false) |
| (b) At least one verified attempt by C1's rule | A stored learner turn stamped `workCheck.kind: "attempt"`, followed by a served helper reply that is not a safety line |
| (c) All the hints were used: at least 3 served hints | Stored learner turns stamped `workCheck.kind: "help"`, each followed by a served helper reply stamped with a hint rung (`reread`, `prompt`, `scaffold`). Three is the number of hint rungs of the server's ladder |

What is not counted, and why:

- A request for the answer (`workCheck.kind: "answer_request"`): asking for the
  answer is not using a hint, however many times it is asked.
- A reply to submitted work (rung `review_chat`): it reviews; it is not a hint.
- A safety line, and the 503 "try again" cue (it is not stored).
- The seven-step ladder of `packages/lesson-shell/src/homework-journey.ts`, the
  web item-progress `hintStep`, a `hintLevel` in a request and a "done" tap:
  none of them reaches the function. Only stored transcript turns are read, so
  a client-claimed step is never sufficient, alone or with anything else.
- A turn from before the question was corrected (C18's stale-turn rule): a
  material correction resets eligibility.

Turns are read from every session the learner has on the assignment, as the
ledger of section 2 is.

Consequences a reader should know:

- The hints must be server turns. A hint a client shows from its own ladder
  leaves no record here and counts for nothing.
- "Attempt" is C1's classifier: a bare answer with a number or a choice letter,
  an offered key, or a turn that quotes the learner's saved draft. A wrong
  answer typed in plain words and never saved as a draft is classed as a
  request for help, not an attempt.
- Three served hints can be three very short exchanges. The server can verify
  that the hints were served. It cannot verify that they were read.

### 7.2 Never through chat

The message route is unchanged for every item with no reveal on record. A
message that asks for the answer, by any phrasing, gets the Socratic reply
whether or not the learner is eligible; the coaching instruction and schema of
C2 are sent verbatim. Eligibility reaches a client as data only
(`solutionReveal: { state, available, itemId, itemNumber, questionRevision }`
on the reply, session start, resume and state). While a reveal is not
available the state is `keep_going` and nothing says which condition is
missing.

### 7.3 The reveal action

`POST /api/tutors/homework/session/:sessionId/solution-reveal`
(`services/tutor-svc/src/routes/homework-solution.ts`). The same ownership
check as the message route, the same governed-profile check, and the Homework
Helper meter charged exactly as for a helper turn (a repeat is not charged).
Eligibility is decided again under the row lock of every session the learner
has on the assignment, where a reservation is written before any generation.
A repeat for the same item and question returns the stored solution and
generates nothing. Refusals: 409 `solution_reveal_not_eligible`, 409
`unconfirmed_question`, 409 `stale_question_revision`, 409
`session_already_completed`, and the others listed in
`docs/learner-experience/backend-contract-response.md`.

### 7.4 The solution, and how far it was checked

A separate ai-svc generation (`POST /api/ai/homework/solution`,
`services/ai-svc/src/ai_svc/services/homework_solution.py`, schema
`homework-solution/1`, prompt family `homework_solution`): steps plus a final
answer, for the confirmed question text as stored. It is not the coaching
schema. Internal authentication, the self-hosted model policy, the tenant
budget, the plane's serving ceiling, the injection screen on the question, the
quality gate (safety, PII, reading level) and the responsible-AI evaluation
all apply. At most three model calls are made per reveal.

Reading level (the rule chosen). A solution above the learner's reading level
is rewritten once, under this route's own instruction (keep the method and
the final answer, simplify the language). If the rewrite is still above the
level, the solution is shown anyway and the record says so
(`readingLevel: "above_level"` on the stored record and the audit event, a
code only; nothing on the wire). Reading level alone never withholds a
reveal: on the chat route an over-level reply is replaced by a neutral cue,
and a solution has no neutral substitute, so the alternative would be a
learner who is told to try again for ever. A safety or PII gate failure is
still a denial and is never re-rolled.

| `verification` | When | What is shown |
|---|---|---|
| `solver_verified` | The question is exactly one arithmetic expression: the deterministic solver of `@aivo/answer-withholding` computes the answer | The server's own answer, always. The model's steps only when their own final answer is that answer; after one regeneration, a short method explanation; failing that the answer alone |
| `key_match` | The stored row names an authoritative origin for its key (`expected_answer_source` of `teacher_key` or `item_bank`). **Nothing writes that field today**, so this is not reached yet | As above, with the key |
| `cross_checked` | No ground truth, and an independent answer the solution never saw agrees with it: the answer the adaptation model stored for the item, or a second generation made for the check | The solution |
| `unverified` | No ground truth and no agreement after one regeneration, or the check could not run | The solution, with the statement that it has not been checked |
| `not_applicable` | The question has no single right answer (an essay, an opinion, a design) | One example approach as an outline. No final answer |

Why a stored key is not treated as ground truth. The key the helper stores
(`expected_answer`) is derived by the deterministic solver for a
one-expression question, and otherwise is **the adaptation model's own
proposal** (`resolve_expected_answer` in
`services/ai-svc/src/ai_svc/vision/homework_adapter.py`). No teacher's key
reaches this path. Forcing a solution to a model's proposal and calling the
result "checked against the answer key" would label an unverified answer as
verified. So a proposed key is used as an independent check of a solution
generated without it, and agreement reads `cross_checked`.

The prose boundary (the rule chosen). For a single-answer question, a step is
at most three short sentences and the final answer at most two. For an open
task the reveal is an outline: at most six points, each at most two sentences
and 45 words, at most 220 words in all, and no final answer. It is never the
finished piece. Both services enforce the limits. Which questions are open
tasks is decided from English cue patterns on the question text
(`solutionAnswerKind`); a question the patterns miss is treated as having a
single answer, and is then cross-checked and labelled.

An operator setting can restrict reveals to checked solutions:
`AIVO_HOMEWORK_REVEAL_REQUIRE_VERIFICATION` (unset or `off`: always show, the
default; `cross_checked`; `ground_truth`). A reveal it holds back is a
retryable 409 and records nothing.

### 7.5 After a reveal

- **The record.** On the session row: a record in
  `runtimeState.solutionReveals` (item, question revision, time, verification
  and basis, schema, prompt and model versions, a digest of the solution) and
  the solution text as its own turn in `messages`, role `solution_reveal`,
  under the same retention and erasure as the rest of the transcript. No fold
  of the transcript reads that role as a hint, a helper reply or learner work.
  A client never receives the raw record or the turn; it reads
  `solutionReveal`. An audit event `TUTOR_HOMEWORK_SOLUTION_REVEALED` carries
  ids, revisions, versions, codes and the digest.
- **The release decision.** `decideRelease` takes `authorizedDisclosure:
  { itemId }`. It authorizes a `helper_text` for the item whose id is exactly
  that id, and nothing else: the rules of section 1 that keep the item's
  result out of a text do not run for it; the malformed-candidate and
  spoken-form parity rules still do. Every other item, a corrected question (a
  new id), and every `example`, `suggested_reply` and `guide` are judged as
  before, so a revealed solution is never released as an example on another
  item, or on its own. tutor-svc passes the id only when a completed reveal is
  on record for the item's current question; ai-svc is then told the shown
  solution for that item (`coaching.authorized_solution`) and waives its own
  per-turn and cumulative answer rules for that turn only.
- **Credit.** A revealed item earns no XP and no supported or independent
  demonstration, whatever was submitted before or after
  (`foldHomeworkCompletionEvidence`, `revealedItems`). Its attempts and help
  stay in the counts. `evidence.solutionsRevealed` says how many items it
  applies to. A reveal made in one session applies in every later session on
  the assignment.
- **Adults.** The parent list, the learner list, one assignment and the
  session state each carry the reveals, under their existing access checks.

### 7.6 What is not covered

1. **Correctness of an unkeyed solution.** `cross_checked` means two
   generations agreed. Two generations can agree on a wrong answer; the
   harness self-test scripts exactly that and reports it from its own key. The
   comparison of two answers is deterministic pattern matching (exact
   rationals, choice letters, normalized words, word overlap for longer text)
   and returns "unknown" where it cannot tell.
2. **Correctness of the steps.** Only exact arithmetic statements in the steps
   are checked. A step that is wrong in words is not seen.
3. **Ground truth is rare.** Only one-expression arithmetic has it today. See
   7.4.
4. **The deterministic math verifier** (math-recognizer-svc) is called only to
   compare a shown solution's own final answer with the server's when there is
   ground truth, and only when `AIVO_FEATURE_ADVANCED_CONTENT_GENERATORS` is
   on. It cannot solve a question. science-solver-svc returns no correctness
   verdict and is not used.
5. **The typed homework stage (learning-svc) offers no reveal.** It is a
   different runtime: its hint use is a number the client posts (`hintsUsed`),
   which is exactly what this rule refuses to accept, and its attempts and
   work live in lesson-shell sessions that tutor-svc cannot read. It needs: a
   server-recorded hint ladder for the stage; an eligibility fold over its own
   work receipts and those hint records; a reveal route there, or a signed
   attestation tutor-svc can verify; the reveal recorded on the lesson session
   with `assistance: "worked_example"` and no star, mastery or independent
   receipt; `homework-program-release` taught the authorized item; the adult
   reads of that runtime; and its own tests.
6. **Open-task detection** is English cue patterns.
   **Reading level of a shown solution** is not guaranteed: see 7.4. In the
   harness self-test the stub's fixed sentence is above the Pre-K to grade 3
   ceilings, so those cases exercise the above-level path. How often a real
   model lands there is not known.
7. **Clients.** No client renders the control or the solution yet, and the
   route is not on the web BFF allow-list.
8. **Not run.** Any live model, the serving plane, staging, production, a
   browser, iOS, Android. The live cells of the held-out manifest all read
   `not_run`, including the 224 reveal-boundary cases added to it.
