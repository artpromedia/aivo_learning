# `writing-1-fall-2026` — review notes (K12-7)

Pack: `packages/content-pack/src/seeds/writing-1-fall-2026.ts`, export `writing1Fall2026`, version 1.0.0, grade band 1, graph `k12w1-writing-k-8`, tutor `sage`. 39 activities, 12 inline-SVG assets.

**Status.** Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read.

No writing specialist, teacher or child has seen this content. What was run is listed under [Verification](#verification); nothing else was.

A second AI agent then red-teamed the pack and changed it. Its findings and changes are in [Independent red-team pass](#independent-red-team-pass) at the end, and the sections below were corrected where that pass made them out of date.

## Unit through-line

**Our Class News.** The class makes a newspaper, and each skill is a job on it:

1. The front page needs reporters' names and a date line — capitalize names of people, days and months (`ccss-writing.1.L.2a`).
2. Every line needs its stop mark — period, question mark, exclamation point (`ccss-writing.1.L.2b`).
3. The "What We Think" column carries opinion pieces: topic, opinion, reason, closing (`ccss-writing.1.W.1`).
4. The editor checks that each story stays about one topic (`ccss-writing.1.W.5.topic-focus`).

The skill ids are spelled as the seed graph spells them (`ccss-writing.1.L.2a`, not the lower-cased catalogue form).

## What each skill is taught against

| Skill | Evidence statements in the graph | Where each is evidenced |
| --- | --- | --- |
| `ccss-writing.1.L.2a` Capitalize names and dates | (1) Corrects a sentence so names of people, days and months start with capitals. (2) Writes or assembles a date with its capital. | (1) `ind-01`, `form-01`, `trans-01`, `summ-01`. (2) `ind-02`, `form-02`, `summ-02`. |
| `ccss-writing.1.L.2b` Choose the right stop mark | (1) Ends their own telling, asking and exclaiming sentences with the matching mark. (2) Selects the end mark for sentences read aloud in telling, asking or excited voices. | (1) `ind-01`, `summ-02` (the learner's own sentences). (2) `guided-01`, `ind-02`, both checks, `trans-01`, `summ-01`. |
| `ccss-writing.1.W.1` Give your opinion with a reason | (1) Writes, dictates or assembles an opinion piece that names the topic and states what they think. (2) Gives a reason and adds a closing word or sentence. | Both: `ind-01`, `trans-01`, `summ-01` (composed, rubric-scored). Recognition only: both guided tasks, `ind-02`, both checks. |
| `ccss-writing.1.W.5.topic-focus` Keep your piece about one topic | (1) While revising with support, tells, signs or shows for each part whether it is about the topic. (2) Removes or redirects a part that wanders off, with adult or peer support. | (1) `ind-01`, `form-01`, `trans-01`, `summ-01`. (2) `ind-02`, `form-02`, `summ-01`. |

## Activities by skill and phase

All ids start with `w1-`.

| Skill | instruction | guided | independent | formative check | reteach | transfer | summative |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1.L.2a | `caps-inst-01` | `caps-guided-01` | `caps-ind-01`, `caps-ind-02` | `caps-form-01`, `caps-form-02` | `caps-reteach-01` | `caps-trans-01` | `caps-summ-01`, `caps-summ-02` |
| 1.L.2b | `marks-inst-01` | `marks-guided-01` | `marks-ind-01`, `marks-ind-02` | `marks-form-01`, `marks-form-02` | `marks-reteach-01` | `marks-trans-01` | `marks-summ-01`, `marks-summ-02` |
| 1.W.1 | `opin-inst-01` | `opin-guided-01`, `opin-guided-02` | `opin-ind-01`, `opin-ind-02` | `opin-form-01`, `opin-form-02` | `opin-reteach-01` | `opin-trans-01` | `opin-summ-01` |
| 1.W.5 topic focus | `topic-inst-01` | `topic-guided-01` | `topic-ind-01`, `topic-ind-02` | `topic-form-01`, `topic-form-02` | `topic-reteach-01` | `topic-trans-01` | `topic-summ-01` |

Counts (instruction / guided / independent / formative / reteach / transfer / summative): 1.L.2a 1/1/2/2/1/1/2; 1.L.2b 1/1/2/2/1/1/2; 1.W.1 1/2/2/2/1/1/1; 1.W.5 topic focus 1/1/2/2/1/1/1.

## Functioning levels: what each skill claims

| Skill | STANDARD | SUPPORTED | LOW_VERBAL | NON_VERBAL | PRE_SYMBOLIC |
| --- | --- | --- | --- | --- | --- |
| 1.L.2a | claimed | claimed | claimed | claimed | **not claimed** |
| 1.L.2b | claimed | claimed | claimed | claimed | **not claimed** |
| 1.W.1 | claimed | claimed | claimed | claimed | **not claimed** |
| 1.W.5 topic focus | claimed | claimed | claimed | claimed | **not claimed** |

Every activity declares STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL, with an authored LOW_VERBAL and NON_VERBAL variant. The planner binds a full loop for all four skills at those four levels.

**Intentionally unbound: all four skills at PRE_SYMBOLIC.** The verifier reports these four (skill, level) pairs as problems, and that is the intended result:

- `ccss-writing.1.L.2a` @ PRE_SYMBOLIC and `ccss-writing.1.L.2b` @ PRE_SYMBOLIC — capital letters and end marks are conventions of print. There is no pre-symbolic performance of either, and no routine is authored.
- `ccss-writing.1.W.1` @ PRE_SYMBOLIC — the evidence statements require a piece that names a topic, states an opinion, gives a reason and closes. A reach toward a preferred object is a preference, not an opinion piece.
- `ccss-writing.1.W.5.topic-focus` @ PRE_SYMBOLIC — the evidence statements are about the parts of a piece (sentences or drawings). Taking an object out of a set is sorting, not revising a piece.

The publish floor requires at least three activities at every one of the five levels. To meet it without claiming the skills, four activities carry a facilitator-led real-object routine at PRE_SYMBOLIC: `opin-inst-01`, `opin-reteach-01` (choosing between two real objects), `topic-inst-01`, `topic-reteach-01` (taking out an object that does not belong). Each script says that nothing is scored, that it is not evidence of the grade-1 skill, and that only taking part is noted. They do not form a loop and the pack-level `levelAdaptations.PRE_SYMBOLIC` entry says so. **Reviewer decision needed:** whether these four routines are acceptable as floor coverage, or whether the floor should stop requiring a level a pack does not claim.

The kindergarten prerequisites (`ccss-writing.K.L.2a`, `K.L.2b`, `K.W.5`) live in the kindergarten packs and are not probed here. `ccss-writing.1.W.1` is a graph entry point. With no prerequisite check in the pack, the planner opens each plan with this skill's own two formative checks.

## What differs by level

| | STANDARD | SUPPORTED | LOW_VERBAL | NON_VERBAL |
| --- | --- | --- | --- | --- |
| Prompt | Base prompt, read aloud | Same base prompt, one step at a time | Re-authored in short phrases; still asks the whole question | Re-authored, speech-free |
| Keyed tasks | Choose, tap, sort, place | Same | Touch or point; same choices and key | Touch, point, look or place; same choices and key |
| Composing tasks (`opin-ind-01`, `opin-trans-01`, `opin-summ-01`, `marks-ind-01`, `marks-summ-02`) | Write, type, or dictate to an adult scribe | Same, with the four strips kept in view | Build with starter strips, single picture-word cards and blank cards for the learner's own spoken words | Build with strips and single picture-word cards, or the learner's own AAC system |
| Demand of the composing tasks | Independent generation | Independent generation | Cued formulation: the starter strips are a partial cue (declared on each variant) | Cued formulation (declared on each variant) |
| Stop marks on own sentences | Learner writes the mark | Same | Learner places a stop-mark card | Learner places a stop-mark card |
| Instruction and reteach | Listen and watch | Same | Point along; unscored | Touch or look along; unscored |

The construct does not change across levels for the keyed tasks. For the composing tasks the LOW_VERBAL and NON_VERBAL variants narrow the demand from unprompted generation to building from starter strips and single-word cards. That narrowing is recorded as `evidenceClaim: cued_formulation` on each variant, and the same rubric is used. The cards are single words (things, actions, describing words, feeling words). The red-team pass removed the ready-made "reason cards for each" option: picking a reason an adult wrote is recognition, and the independence criterion now scores it as helped. `sage` does not declare an AAC input capability, so those variants use the `manipulation` response mode; a learner's own AAC system is named as a support.

## What the planner serves

From the real production-mode planner, identical in shape at STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL:

| Plan phase | 1.L.2a | 1.L.2b | 1.W.1 | 1.W.5 topic focus |
| --- | --- | --- | --- | --- |
| prerequisite check | `caps-form-01`, `-02` | `marks-form-01`, `-02` | `opin-form-01`, `-02` | `topic-form-01`, `-02` |
| concept, context | `caps-inst-01` | `marks-inst-01` | `opin-inst-01` | `topic-inst-01` |
| worked example | `caps-guided-01` | `marks-guided-01` | `opin-guided-01` | `topic-guided-01` |
| guided practice | `caps-guided-01` | `marks-guided-01` | `opin-guided-02` | `topic-guided-01` |
| independent practice | `caps-ind-01`, `-02` | `marks-ind-01` | `opin-ind-01` | `topic-ind-01`, `-02` |
| application | `caps-summ-01` | `marks-summ-01` | `opin-summ-01` | `topic-summ-01` |
| transfer | `caps-trans-01` | `marks-trans-01` | `opin-trans-01` | `topic-trans-01` |
| reflection | `caps-summ-02` | `marks-summ-02` | `opin-summ-01` | `topic-summ-01` |

Two things a reviewer should know:

- The planner groups two independent tasks only when they share a response method. For 1.L.2b and 1.W.1 it serves the composing task (`marks-ind-01`, `opin-ind-01`) and leaves the keyed second form (`marks-ind-02`, `opin-ind-02`) for another pass. The composing task was put first on purpose so composition is what the plan practises.
- Where a skill has one summative (1.W.1, topic focus) the planner cites it for both the application phase and the reflection phase. This is planner behaviour, the same as in the sibling K12-7 packs.

## Formative checks: distractor → misconception → next step

| Check | Distractor | Misconception it signals | Recommended next step |
| --- | --- | --- | --- |
| `caps-form-01` (key: "Hana and Omar made soup in January.") | `every-word` "Hana And Omar Made Soup In January." | Every word gets a capital | `caps-reteach-01` (two checks: name tag, calendar), then `caps-form-02` |
| | `first-only` "Hana and omar made soup in january." | Only the first word of a sentence gets a capital | `caps-reteach-01`; then re-probe with `caps-ind-01` |
| `caps-form-02` (key: "Thursday, March 12") | `small-day` "thursday, March 12" | The name of a day does not need a capital | `caps-reteach-01`, calendar columns; then `caps-ind-02` |
| | `small-month` "Thursday, march 12" | The name of a month does not need a capital | `caps-reteach-01`, calendar header; then `caps-ind-02` |
| `marks-form-01` (key: exclamation point, "What a huge pumpkin" said amazed) | `period` | A period ends every sentence | `marks-reteach-01` (voice and hand signs), then `marks-form-02` |
| | `question` | A sentence that starts with a question word is always asking | `marks-reteach-01`; contrast "What a…" said amazed with "What is…" said asking |
| `marks-form-02` (key: "Do you like pizza?") | `exclaim-card` "Do you like pizza!" | An exclamation point fits any eager sentence | `marks-reteach-01`; then `marks-ind-02` |
| | `period-card` "Do you like pizza." | A period is used even when asking | `marks-reteach-01`; then `marks-ind-02` |
| `opin-form-01` (key: "It is fast and fun to zoom down.") | `fact` "The slide is next to the swings." | Any fact about the topic is a reason | `opin-reteach-01` (finger three: "Why do I think that?"), then `opin-guided-01` |
| | `opinion-again` "The slide is the best." | Saying the opinion again is a reason | `opin-reteach-01`; then `opin-guided-01` |
| `opin-form-02` (key: "Ladybugs are the prettiest bugs.") | `fact` "A ladybug has six legs." | A fact about the topic is an opinion | `opin-inst-01` again (an opinion is what YOU think), then `opin-reteach-01` |
| | `topic-only` "This is about bugs." | Naming the topic is the same as giving an opinion | `opin-reteach-01` (finger one versus finger two) |
| `topic-form-01` (key: "Whales live in the sea.") | `bench` "I looked under the bench." | A part must say the topic word to be on topic | `topic-reteach-01` (picnic basket), then `topic-ind-01` |
| | `friend` "A friend found it by the gate." | A new person or place means a new topic | `topic-reteach-01`; then `topic-ind-01` |
| `topic-form-02` (key: "Take the shark sentence out.") | `more-sharks` "Add two more sentences about sharks." | Adding more about the wandering part fixes it | `topic-inst-01` again (take out, or change to the topic), then `topic-ind-02` |
| | `recopy` "Copy the whole story again in neater writing." | Revising means copying it again neatly | `topic-inst-01` again; this is the tutor's `sage.revision_as_recopying` pattern |

The "next step" column is this author's recommendation. The runtime's own reteach routing was not exercised.

## Transfer tasks

| Task | Same construct because | Differs from practice because |
| --- | --- | --- |
| `caps-trans-01` — library story-time poster | The learner marks every word in a line that needs a capital: people's names, a day, a month | New text type and place (a public poster, not a newspaper line); one sentence now carries two names and a full date, where practice had names in one task and a date in another |
| `marks-trans-01` — comic-strip speech bubbles | The learner gives each of three sentences its matching end mark | The sentence purpose is read from a picture, not from a described or heard voice; speech bubbles, not newspaper lines |
| `opin-trans-01` — card for the library suggestion box | The learner composes topic, opinion, reason and closing; same rubric | New reader (the librarian) and purpose (a suggestion); new topic (which books to get) |
| `topic-trans-01` — hallway poster of reading-corner rules | The learner shows for each part whether it is about the topic | A list of rules, not a recount; includes two drawings as parts (the evidence statement names drawings); larger set |

Each transfer task carries a `context:` tag that no instruction, guided or independent task of the same skill carries, so the planner describes it as a novel context.

## Composing tasks and their rubrics

- `opin-ind-01`, `opin-trans-01`, `opin-summ-01` share one rubric: topic and opinion; reason; closing; independence. The opinion itself is never graded; the first criterion says so.
- `marks-ind-01`, `marks-summ-02` score the learner's own sentences (the kinds asked for), whether each ends with its matching mark, and independence.
- Every summative has an independence criterion with three observable levels (with help / after one hint / on their own).

Independence means different things in different skills, and the rubrics say which:

- **Opinion skill — the ideas are the construct.** An adult writing down the learner's exact words, the learner typing, or building from single-word cards or the learner's own AAC words all count as on their own. An adult suggesting the opinion, the reason or the closing, rewording what the learner said, or offering a ready-made reason or closing card is help.
- **Convention skills — the learner's own choice is the construct.** Reading the words aloud is not help. Pointing to, naming or fixing a word, tile or mark is help. In `marks-ind-01` and `marks-summ-02` an adult may write the words, but the stop marks must be the learner's own.
- **Topic focus — the skill is defined "with support".** Reading the piece aloud one part at a time and asking "Is this about the topic?" is the allowed support and still scores as on their own. Pointing to or naming the part that wandered is help.

## Supports that would change the construct

- **Capital-letter items read aloud.** Three cards that say the same words sound identical. In `caps-form-01`, `caps-form-02` the learner must look at the print. A reader who describes the cards ("this one has a capital on Omar") gives the answer. A learner who cannot see print needs a tactile or braille form of the cards; that form is not authored.
- **Stop-mark items read aloud.** In `marks-form-02` the three cards differ only in the mark; reading each card with a different voice gives the answer. In `marks-ind-02` and `marks-summ-01` the opposite holds: the voice is the stimulus (evidence statement 2), so each line should be read in its telling, asking or excited voice.
- **Reading back a learner's own sentence** in an asking voice before the learner chooses the mark cues the mark. The LOW_VERBAL support says to read back in a flat voice.
- **Starter strips** ("I am writing about", "I think", "because", "That is why") supply the frame of the opinion piece. They are declared as cued formulation at LOW_VERBAL and NON_VERBAL. If they are also given to a STANDARD or SUPPORTED learner, the result should be scored as helped.
- **Word cards.** At LOW_VERBAL and NON_VERBAL the learner builds the opinion and the reason from single picture-word cards, blank cards or their own AAC words. A card that holds a whole ready-made reason or closing turns composing into recognition; the variants now say no such card is offered, and the rubric scores one as helped. The card sets are described in each variant's supports but are **not authored as assets**.

## Facts and figures a human must verify

- Capitalization conventions taught: names of people, days of the week, months. Not taught here: the first word of a sentence and the pronoun I (kindergarten), commas in dates (`ccss-writing.1.L.2c`; the date frame prints the comma), titles.
- Date and weekday pairs match the 2026 calendar: Tuesday, November 10; Thursday, March 12; Saturday, February 7; Friday, December 18; April 5–7 as Sunday–Tuesday. Checked by script.
- End marks taught: period for telling, question mark for asking, exclamation point for a big feeling. Commands are not taught. "Exclamation point" is used, not "exclamation mark".
- `marks-form-01` keys an exclamation point for "What a huge pumpkin" said in an amazed voice. A specialist should confirm this is a fair check at grade 1; it is the harder of the two forms.
- Incidental facts in distractors and examples: a ladybug has six legs; elephants spray water with their trunks; whales live in the sea; a giraffe has a long neck; sharks have many teeth; frogs can jump far.
- All first names are fictional. No real person, brand, book title or song is used.
- The pack was checked against the 24 v3 assessment items for these four skills: the verifier finds no reused prompt, and scenarios were kept apart by hand (no kite, pup, plant-or-fish, pond, cat-and-cake or paper-hat content).

## Graph observations

- `ccss-writing.1.W.1` has `prerequisites: []` and is marked an entry point; the seed comments say its true prerequisites (W.K.1) live in other graphs. The plan therefore cannot open with a real prerequisite probe for this skill.
- `ccss-writing.1.W.5.topic-focus` is a scope remainder of W.1.5. Both of its evidence statements are "with support", so no unsupported performance of it exists to score. The independence criterion was written around that.
- `ccss-writing.1.L.2b` evidence statement 1 asks for the learner's own telling, asking and exclaiming sentences, which is sentence composition. The title ("Choose the right stop mark") reads as selection only.
- `ccss-writing.1.L.2a` evidence statement 2 gives "Monday, May 4" as its illustration and the v3 bank uses the same date; this pack avoids it.
- No prerequisite edge was invented. The four skills are not prerequisites of one another in the graph; the teaching order (conventions, then opinion, then topic focus) is this pack's.

## Verification

Run on 2026-11-16 from the repository root:

```
pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs packages/content-pack/src/seeds/writing-1-fall-2026.ts writing1Fall2026 sage
```

Result as the author ran it, before the red-team pass: exit code 1, **4 problems, all intentional** — the four skills at PRE_SYMBOLIC (`no_usable_content`). No structural-validator problem, no publish-floor problem, no graph or band problem, no missing phase, no bank-prompt reuse. Each skill reports 7/7 phases and binds at STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL (16 of 16).

The command run after the red-team changes, with the four pairs passed as `--expect-unbound`, and its result are under [Independent red-team pass](#independent-red-team-pass).

Also done by the author, as scripts kept outside the repository:

- every keyed answer re-derived by hand from a full dump of prompts, choices and variants;
- every activity checked usable at every level it declares, with the planner's own response-method rule;
- every formative distractor checked to carry exactly one misconception tag;
- all 12 SVGs parsed as XML, rendered to images and looked at;
- `tsc --noEmit -p packages/content-pack` reports no error.

Not done: the pack is not added to `packages/content-pack/src/seeds/index.ts` (the integrating session owns that file), no package test was run against it, no lesson was rendered in the app, and no learner or teacher has used it. (When the red-team pass ran, the integrating session had since registered the pack in that file.)

## Runtime paths: what was and was not checked

- **Checked:** the objective-bound planner (`composeLearningPlan`), which the verifier runs and which serves the authored LOW_VERBAL and NON_VERBAL variants.
- **Not checked, and known to be lossy:** the older `planSession` path (`packages/tutor-runtime`) applies the generic `@aivo/level-transforms` pipeline and ignores authored variants. Measured on this pack by script: at LOW_VERBAL it shortens every choice label longer than 18 characters (18 activities here), and at NON_VERBAL it recasts every sort and tag task as a yes/no tap (9 here). No two labels of one item become identical after shortening (checked), but a shortened sentence card cannot be read and a yes/no recast does not measure the skill. Whether that path can serve this pack to learners below SUPPORTED is a decision outside this pack. These counts are the author's and were not measured again after the red-team changes.

## What a writing specialist should check first

1. **The four-part frame for a grade-1 opinion piece** ("I am writing about… I think… because… That is why…"). W.1.1 asks for a topic, an opinion, a reason and "some sense of closure". Is a separate topic sentence the right model, or too formulaic? The evidence statement accepts "a closing word or sentence", so the rubric scores a bare "The end" as Secure for the closing criterion at grade 1 (the grade-2 pack scores it Developing, because grade 2 asks for a concluding sentence). Confirm that line.
2. **Composing from cards at LOW_VERBAL and NON_VERBAL.** Does building from starter strips and single-word cards still show the learner's own opinion and reason? Does placing a "That is why" strip count as the learner's closing? The physical card sets do not exist yet.
3. **The independence rules**, above all scribing: an adult's paraphrase of a child's dictation is the adult's sentence, not the child's.
4. **`marks-ind-01` and `marks-summ-02`**: asking a first grader for an asking sentence and a big-feeling sentence on demand, and the rule that the learner places the mark even when an adult writes the words.
5. **The PRE_SYMBOLIC decision** described above.
6. **Reading load.** Every prompt is meant to be read aloud. `opin-inst-01`, `caps-inst-01` and the two reteach narrations are long; a specialist should judge whether they need to be split.

## Independent red-team pass

Done on 2026-11-16 by a second AI agent that did not write this pack. **This is not a human subject-specialist review.** No teacher, writing specialist or child has seen the content.

### What was checked

All 39 activities and every LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC variant were read in full; none was skipped.

- **Keys.** Every answer was worked out independently and compared with the marked key: 15 single-answer choices, 2 tap-every tasks, and 9 sort, tag and tile tasks. After the fixes below, all agree with the keys.
- **Dates.** Every date shown with a weekday was recomputed against the 2026 calendar: Tuesday, November 10; Thursday, March 12; Saturday, February 7; Friday, December 18; and Sunday to Tuesday, April 5 to 7, in the calendar picture. All match.
- **Pictures.** All 12 SVGs were rendered in headless Chrome and compared with their prompt and `alt` text. None contradicts its prompt, and no `alt` gives away an answer.
- **Assessment bank.** The 24 v3 bank items for the four skills were read. No prompt or scenario is reused.
- **Everything else in the red-team brief:** skill fidelity against the graph's evidence statements, phase honesty, misconception tags against choice ids, variants, rubrics, leakage across the pack and against `writing-2-fall-2026`, names, facts, speed words, and requests for personal detail.

### Findings and fixes

No high-severity finding.

| # | Severity | Activity | Finding | Fix made |
| --- | --- | --- | --- | --- |
| 1 | Medium | `opin-ind-01`, `opin-trans-01`, `opin-summ-01` (LOW_VERBAL and NON_VERBAL) | The kit offered "reason cards for each" choice. The learner would pick a reason an adult wrote, and the rubric scored "building with cards" as on their own. | The kit is now single picture-word cards (things, actions, describing words, feeling words), blank cards for the learner's own words or drawing, or the learner's own AAC system. Prompts ask for a reason "in your own words". The independence criterion scores a ready-made reason or closing card as With help. The pack-level LOW_VERBAL and NON_VERBAL descriptions say the same. |
| 2 | Medium | `caps-ind-01` | "priya fed the class hamster with tunde": "with tunde" can be read as what the hamster was fed. A child who does not know the name cannot tell that it is a person. | "Yesterday priya and tunde fed the class hamster." Keys unchanged. |
| 3 | Medium | `marks-form-02` | The prompt said twice that the sentence was asking, and the title said "Tunde asks". The check measured only which mark is the asking mark. | The prompt gives the spoken line and asks which card is written the right way. The title is "Check: Tunde's pizza line". Both variants match. |
| 4 | Medium | `topic-summ-01` | "We gave a copy to every class." was keyed KEEP under "How We Made Our Newspaper". Giving copies out is not making the paper, so TAKE OUT was defensible. | "We printed a copy for every class." |
| 5 | Low | `caps-trans-01` | "Story time" starts the line and "time" was keyed small. On a poster, "Story Time" as the name of an event is commonly capitalized. | New line: "Come and hear kenji and sofia read stories on saturday, february 7, in the library." The plain-word card is now "stories". |
| 6 | Low | `marks-guided-01` (NON_VERBAL) | The variant settled the hint for the learner ("The writer is trying to find something out"). | It now gives the same hint as the base prompt, as a question. |
| 7 | Low | `marks-ind-01` rubric | Secure required a period on the telling sentence. A telling sentence said with a big feeling can correctly end with an exclamation point. | The descriptor accepts that. |
| 8 | Low | Opinion rubric (independence) | It said an adult may write the learner's "exact words" but not that rewording them is help. | Rewording what the learner said is now named as help. |
| 9 | Low | `topic-trans-01` | "Check each part of the poster with a reading buddy or a grown-up" set no limit on the help in a keyed task. | The prompt now names the allowed support: the buddy reads each part and asks the topic question, and the learner decides. |
| 10 | Low | Four PRE_SYMBOLIC routines and the pack-level PRE_SYMBOLIC entry | "Not scored as the grade-1 skill" could be read as scored in some other way. | "Nothing is scored and it is not evidence of the grade-1 skill; note only that the learner took part." |

The four PRE_SYMBOLIC routines were otherwise found safe and respectful: large clean objects, no food, pause-and-wait, hand-under-hand only "if that is welcome", and a changed choice is never corrected.

### Left for a human

1. **The "That is why" starter strip at LOW_VERBAL and NON_VERBAL.** It supplies the first words of the closing. It was left in because the grade-1 evidence statement allows assembling and accepts a closing word. A learner who only places that strip scores Secure on the closing criterion. Decide whether that is acceptable.
2. **The rocket drawing in `topic-trans-01`** is keyed "wandered off". A child could argue that rockets are in books, and `opin-trans-01` asks about space books. The open-book drawing is about the reading corner but is not a rule. Not changed.
3. **Stop marks that depend on voice.** `marks-ind-02` and `marks-summ-01` say "listen to how each line is said". With flat device speech, "Our class made a newspaper" could fairly take an exclamation point. In `marks-trans-01` bubble 3 ("Thank you, I found it") is keyed as an exclamation; a period is also a correct end mark, and only the picture and the words "jumps for joy" settle it.
4. **The LOW_VERBAL and NON_VERBAL composing kit does not exist.** The word cards, strips and stop-mark cards are described in the variants and are not authored as assets.
5. **NON_VERBAL for the opinion skill stays claimed here.** The grade-1 evidence statement names assembling, and finding 1 makes the reason the learner's own. The grade-2 pack reached the opposite decision for its opinion skill, whose evidence statements do not name assembling; see that pack's notes.
6. Everything the author listed under "What a writing specialist should check first" still stands.

### Verification after the changes

Run on 2026-11-16 from the repository root:

```
pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs packages/content-pack/src/seeds/writing-1-fall-2026.ts writing1Fall2026 sage --expect-unbound "ccss-writing.1.L.2a@PRE_SYMBOLIC,ccss-writing.1.L.2b@PRE_SYMBOLIC,ccss-writing.1.W.1@PRE_SYMBOLIC,ccss-writing.1.W.5.topic-focus@PRE_SYMBOLIC"
```

Result: exit code 0, with the line "✓ structural + publish floor clean; every checked skill binds a full loop at every declared level except the 4 intentionally unbound pair(s); no bank-prompt reuse." `pnpm --dir packages/content-pack exec tsc --noEmit -p .` exited 0.

Not done: no package or service test was run against the changed pack, no ledger or fixture was regenerated, and the author's measurements of the older `planSession` path were not repeated. The content digest changed with these edits (it was `638d164c…`; the pack as it stands is `ed81fb6d…`). Generated ledgers and fixtures that record the earlier digest are out of date until the integrating session rebuilds the package and regenerates them. That regeneration had started when this pass ended; the red-team agent did not check its result.

## Round 2

Authoring updates completed for §4.7 (version remains `1.0.0`, unpublished; existing activity IDs preserved):

- **A11 (`unclaimedLevels`)**: declared `PRE_SYMBOLIC` unclaimed at pack level with construct reason requiring symbolic text for capitalization, stop marks, opinion composition, and topic focus.
- **Section F writing card kit authored as inline-SVG assets** (single picture-word cards and blank cards only; no ready-made reason or closing sentences):
  - **`img-opinion-kit-choice`** attached to `w1-opin-ind-01` (starter strips, four single picture-word cards `blocks`, `drawing`, `build`, `fun` with mini-icons, and two blank `your word` cards).
  - **`img-opinion-kit-library`** attached to `w1-opin-trans-01` (starter strips, four single picture-word cards `animals`, `space`, `books`, `read` with mini-icons, and two blank `your word` cards).
  - **`img-opinion-kit-day`** attached to `w1-opin-summ-01` (starter strips, four single picture-word cards `recess`, `story`, `lunch`, `art` with mini-icons, and two blank `your word` cards).
- **`releaseNotes`**: updated SVG asset count (`fifteen inline-SVG assets`) while preserving the `owner-attested:2026-11-16` wording.

### Round 2 verification

- `pnpm --filter @aivo/content-pack build` exited 0.
- `pnpm -s k12:verify-pack packages/content-pack/src/seeds/writing-1-fall-2026.ts writing1Fall2026 sage` exited 0 (with `PRE_SYMBOLIC` derived from `unclaimedLevels`: `✓ structural + publish floor clean; every checked skill binds a full loop at every declared level except the 4 intentionally unbound pair(s); no bank-prompt reuse.`).
- Not done: no human specialist read, no live learner or device execution.

## Independent red-team pass (Round 2)

Performed on 2026-11-16 by a second AI agent reviewing the Round 2 additions and edits. **This pass was also performed by an AI agent. It is not a human subject-specialist review** and does not replace human specialist verification.

### Findings and fixes applied

1. **Writing kit assets lacked pictures and mismatched `alt`/supports (medium):** `opinionKitSvg` in Round 2 originally rendered five text-only cards and one blank card while `LOW_VERBAL`/`NON_VERBAL` supports promised `"single picture-word cards"`. Updated `opinionKitSvg` to render four single picture-word cards with mini icons plus two blank `your word` cards, updated `img-opinion-kit-{choice,library,day}` `alt` text, and aligned `w1-opin-ind-01`, `w1-opin-trans-01`, and `w1-opin-summ-01` `supports` to match the rendered cards cleanly.
2. **Verification:** rebuilt `@aivo/content-pack` and re-ran `k12:verify-pack` after fixes (recorded in pack verification run).

