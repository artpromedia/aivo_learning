# `writing-2-fall-2026` — review notes (K12-7)

Pack: `packages/content-pack/src/seeds/writing-2-fall-2026.ts`, export `writing2Fall2026`, version 1.0.0, grade band 2, graph `k12w1-writing-k-8`, tutor `sage`. 26 activities, 5 inline-SVG assets.

**Status.** Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read.

No writing specialist, teacher or child has seen this content. What was run is listed under [Verification](#verification); nothing else was.

A second AI agent then red-teamed the pack and changed it. Its findings and changes are in [Independent red-team pass](#independent-red-team-pass) at the end, and the sections below were corrected where that pass made them out of date. The largest change: **the opinion skill is no longer claimed at NON_VERBAL.**

## Unit through-line

**Pen-Pal Mailbag.** The class has pen pals, a second-grade class that lives far away. Each letter in the mailbag asks what the class thinks, and the class writes back:

1. An answer backs its opinion with at least two reasons and lands the ending with a concluding sentence (`ccss-writing.2.W.1.reasons-closure`).
2. Letters are full of holidays, favorite things and places, so the class learns the capitals those special names need (`ccss-writing.2.L.2a`).

This continues the grade-1 pack `writing-1-fall-2026`, which teaches the two prerequisites: an opinion with one reason and a closing, and capitals for names of people, days and months.

## What each skill is taught against

| Skill | Evidence statements in the graph | Where each is evidenced |
| --- | --- | --- |
| `ccss-writing.2.W.1.reasons-closure` Back your opinion and land the ending | (1) Adds at least two of their own reasons that tell why they hold the stated opinion, by writing, typing or dictating. (2) Writes or dictates a concluding sentence that closes the piece instead of stopping after the last reason. | Both: `rc-ind-01`, `rc-trans-01`, `rc-summ-01` (composed, rubric-scored). Recognition only: both guided tasks, `rc-ind-02`, both checks. |
| `ccss-writing.2.L.2a` Capitalize holidays, products, and places | (1) Corrects sentences so holiday names, product names and geographic names start with capitals. (2) Sorts words into needs-a-capital and no-capital groups and shows why. | (1) `caps-guided-01`, `caps-ind-01`, `caps-form-01`, `caps-trans-01`, `caps-summ-01`. (2) `caps-guided-02`, `caps-ind-02`, `caps-form-02`, `caps-summ-02`. |

## Activities by skill and phase

All ids start with `w2-`.

| Skill | instruction | guided | independent | formative check | reteach | transfer | summative |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2.W.1 reasons and closure | `rc-inst-01`, `rc-inst-02` | `rc-guided-01`, `rc-guided-02` | `rc-ind-01`, `rc-ind-02` | `rc-form-01`, `rc-form-02` | `rc-reteach-01` | `rc-trans-01` | `rc-summ-01` |
| 2.L.2a | `caps-inst-01` | `caps-guided-01`, `caps-guided-02` | `caps-ind-01`, `caps-ind-02` | `caps-form-01`, `caps-form-02` | `caps-reteach-01` | `caps-trans-01` | `caps-summ-01`, `caps-summ-02` |
| 1.W.1 (probe only) | — | — | — | `probe-opin-form-01`, `probe-opin-form-02` | — | — | — |
| 1.L.2a (probe only) | — | — | — | `probe-caps-form-01`, `probe-caps-form-02` | — | — | — |

Counts (instruction / guided / independent / formative / reteach / transfer / summative): 2.W.1 reasons and closure 2/2/2/2/1/1/1; 2.L.2a 1/2/2/2/1/1/2; each probe skill 0/0/0/2/0/0/0.

## Prerequisite probes

Both edges were read from the seed graph, not assumed:

- `ccss-writing.2.W.1.reasons-closure` has `prerequisites: ["ccss-writing.1.W.1"]`.
- `ccss-writing.2.L.2a` has `prerequisites: ["ccss-writing.1.L.2a"]`.

The planner opens a plan with a probe of a graph prerequisite only when the same pack carries a `formative_check` for it. This pack therefore carries two checks for each grade-1 skill, under the grade-1 skill's true id. They are new forms: no prompt, choice sentence or first name is shared with `writing-1-fall-2026` (checked by script), and no v3 bank prompt is reused (checked by the verifier). This pack does not teach those two skills and has no other phase for them. `ccss-writing.1.W.1` has no prerequisite in this graph, and the prerequisite of `ccss-writing.1.L.2a` is a kindergarten skill; neither is probed here.

File position: the publish floor requires a pack to open with an instruction activity, so the `1.W.1` probe block sits after the two instruction activities of the first skill. The planner selects probes by skill id, and the plan puts them first.

## Functioning levels: what each skill claims

| Skill | STANDARD | SUPPORTED | LOW_VERBAL | NON_VERBAL | PRE_SYMBOLIC |
| --- | --- | --- | --- | --- | --- |
| 2.W.1 reasons and closure | claimed | claimed | claimed (dictated word by word) | **not claimed** (red-team decision) | **not claimed** |
| 2.L.2a | claimed | claimed | claimed | claimed | **not claimed** |

Every activity, probes included, declares STANDARD, SUPPORTED and LOW_VERBAL with an authored LOW_VERBAL variant. Every activity except the three composing tasks of the opinion skill (`rc-ind-01`, `rc-trans-01`, `rc-summ-01`) also declares NON_VERBAL with an authored speech-free variant. The planner binds a full loop for 2.L.2a at four levels and for the opinion skill at three.

**Intentionally unbound: three (skill, level) pairs.** Run without `--expect-unbound`, the verifier reports these as problems, and that is the intended result:

- `ccss-writing.2.W.1.reasons-closure` @ NON_VERBAL — see the decision below.
- `ccss-writing.2.W.1.reasons-closure` @ PRE_SYMBOLIC — the evidence statements require written, typed or dictated reasons and a concluding sentence. Choosing an object and finishing a routine are not that.
- `ccss-writing.2.L.2a` @ PRE_SYMBOLIC — capitalizing the names of holidays, products and places is a convention of print. No routine is authored.

The publish floor requires at least three activities at every one of the five levels. To meet it without claiming the skills, three activities carry a facilitator-led real-object routine at PRE_SYMBOLIC: `rc-inst-01` (choosing between two objects while the adult names two things the learner does with the chosen one), `rc-inst-02` (a shared "finished" routine) and `rc-reteach-01` (stacking, then "finished"). Each script says that nothing is scored, that it is not evidence of the grade-2 skill, and that only taking part is noted. They do not form a loop. **Reviewer decision needed:** whether these three routines are acceptable as floor coverage.

**Decision on NON_VERBAL for the opinion skill (red-team pass, 2026-11-16): withdrawn.** The author bound this skill at NON_VERBAL by treating a letter built from starter strips and a reason-card bank, or with the learner's own AAC system, as the learner's dictation, and flagged that reading as a risk. The red-team pass rejected it and removed NON_VERBAL from `rc-ind-01`, `rc-trans-01` and `rc-summ-01`. The reasons:

1. **The reasons would not be the learner's own.** Evidence statement 1 asks for "at least two of their own reasons". The NON_VERBAL variants had the learner pick reason cards an adult wrote from a bank mixed with cards that do not tell why. That is the same act `rc-ind-02` asks for, and the pack itself labels that task recognition.
2. **The ending would be supplied.** Evidence statement 2 asks the learner to write or dictate a concluding sentence. The variants offered a "That is why" starter strip. The author's own note says the same strips given to a STANDARD learner should be scored as helped, so the strip cannot be unhelped evidence at another level.
3. **The graph names its modes with care.** This graph says "assembles" where it allows assembling (the grade-1 opinion skill, `2.L.2b`, `2.W.8`) and "by sign, or through a speech device" where it allows those (`1.L.2e`). For this skill it says "writing, typing, or dictating" and nothing else. A pack should not widen a reviewed evidence statement on its own.
4. **The kit does not exist and the tutor cannot take AAC input.** The card sets were described, not authored. `sage` declares no AAC input capability (`services/tutor-svc/src/modes/elaTutor.ts`), so at NON_VERBAL the planner gives the learner selection, pointing, gesture, manipulation and drawing, and neither text nor AAC symbols. A learner composing on their own AAC system could not be served or recorded as such.

What a human can do to restore the level: decide whether composing with a learner's own AAC system (the learner's own words, written down exactly by an adult) counts as "dictating" for this skill. If yes, the graph's evidence statements should say so, and a NON_VERBAL variant should then be authored around the learner's own vocabulary, with no ready-made reason or ending cards. The red-team agent thinks that reading is reasonable for AAC users but did not make it, because it changes what the reviewed graph says.

The opinion skill's other activities (instruction, guided practice, `rc-ind-02`, both checks, the reteach) still declare NON_VERBAL with speech-free variants. They let a learner who does not speak take part and show recognition; they do not form a loop and the planner does not bind the skill.

## What differs by level

| | STANDARD | SUPPORTED | LOW_VERBAL | NON_VERBAL |
| --- | --- | --- | --- | --- |
| Prompt | Base prompt, read aloud | Same base prompt, one step at a time | Re-authored in short phrases; still asks the whole question | Re-authored, speech-free |
| Keyed tasks | Choose, tap, sort, tag | Same | Touch or point; same choices and key | Touch, point, look or place; same choices and key |
| Composing tasks (`rc-ind-01`, `rc-trans-01`, `rc-summ-01`) | Write, type, or dictate to an adult scribe | Same, with the letter plan kept in view | Dictate one word or phrase at a time; an adult writes each on a blank card and the learner places it on a plan strip | Not offered (level not declared) |
| Demand of the composing tasks | Independent generation | Independent generation | Cued formulation (declared on each variant) | — |
| Instruction and reteach | Listen and watch | Same | Point along; unscored | Touch or look along; unscored |

For the composing tasks at LOW_VERBAL (changed by the red-team pass), the plan strips supply the starters "I think", "One reason is" and "Another reason is" and a strip labeled "Ending" with no words. No reason card and no ending starter is offered: every reason and the ending are words the learner says, written down exactly. The LOW_VERBAL variants keep the `manipulation` response mode because the learner places their own word cards, but they need spoken words. A LOW_VERBAL learner who does not use spoken words cannot do them honestly and should be treated as NON_VERBAL for this skill.

## What the planner serves

From the real production-mode planner, identical in shape at STANDARD, SUPPORTED and LOW_VERBAL for the opinion skill, and at those three levels plus NON_VERBAL for 2.L.2a:

| Plan phase | 2.W.1 reasons and closure | 2.L.2a |
| --- | --- | --- |
| prerequisite check | `probe-opin-form-01`, `-02` (skill `1.W.1`) | `probe-caps-form-01`, `-02` (skill `1.L.2a`) |
| concept | `rc-inst-01` | `caps-inst-01` |
| context | `rc-inst-02` | `caps-inst-01` |
| worked example | `rc-guided-01` | `caps-guided-01` |
| guided practice | `rc-guided-02` | `caps-guided-02` |
| independent practice | `rc-ind-01` | `caps-ind-01`, `caps-ind-02` |
| application | `rc-summ-01` | `caps-summ-01` |
| transfer | `rc-trans-01` | `caps-trans-01` |
| reflection | `rc-summ-01` | `caps-summ-02` |

For the opinion skill the planner serves the composing task `rc-ind-01` as independent practice and leaves the keyed sort `rc-ind-02` for another pass (the two share no response method). It cites the one summative for both application and reflection; that is planner behaviour.

## Formative checks: distractor → misconception → next step

| Check | Distractor | Misconception it signals | Recommended next step |
| --- | --- | --- | --- |
| `rc-form-01` (key: "You can dip bread in it.") | `same-again` "Soup makes you warm inside." | The first reason in new words counts as a second reason | `rc-reteach-01` (two different fillings), then `rc-ind-02` |
| | `fact` "Soup is a kind of lunch." | A fact about the topic is a reason | `rc-reteach-01` ("Does it tell WHY?"), then `rc-ind-02` |
| `rc-form-02` (key: "So Saturday is the day I like best.") | `new-reason` "I can also stay up late." | One more reason is an ending | `rc-inst-02` again, then `rc-guided-02` |
| | `the-end` "The end." | The words "The end" are a concluding sentence | `rc-reteach-01` (the bottom slice says what I think one more time) |
| `caps-form-01` (key: "On Flag Day we flew kites at Lake Erie.") | `first-word-only` "On Flag day we flew kites at Lake erie." | Only the first word of a special name gets a capital | `caps-reteach-01` ("lake erie: both of its words get capitals"), then `caps-guided-01` |
| | `all-small` "On flag day we flew kites at lake erie." | Special names in the middle of a sentence stay small | `caps-inst-01` again, then `caps-ind-01` |
| `caps-form-02` (key: "juneteenth") | `holiday` | The plain word for a kind of day is itself a special name | `caps-reteach-01` (one or many), then `caps-ind-02` |
| | `winter` | Seasons get capitals like months | `caps-reteach-01`; `caps-ind-02` and `caps-summ-02` both carry a season as a plain word |
| `probe-opin-form-01` (key: "I can swing all the way across.") | `fact` "They are made of metal." | Any fact about the topic is a reason | Grade-1 gap: route to `writing-1-fall-2026`, skill `1.W.1` |
| | `opinion-again` "The monkey bars are the best." | Saying the opinion again is a reason | Same |
| `probe-opin-form-02` (key: "Now you know why I pick grapes.") | `fact` "Grapes grow on vines." | A new fact about the topic is a closing | Same |
| | `new-topic` "I also like fast trucks." | Any last sentence is a closing, even on a new topic | Same |
| `probe-caps-form-01` (key: "Tara and Jamal play chess every Tuesday.") | `first-only` | Only the first word gets a capital | Grade-1 gap: route to `writing-1-fall-2026`, skill `1.L.2a` |
| | `every-word` | Every word gets a capital | Same |
| `probe-caps-form-02` (key: "Wednesday, August 19") | `small-month`, `small-day` | The name of a month, or of a day, does not need a capital | Same |

The "next step" column is this author's recommendation. The plan records a missed probe against the concept segment (`onGapSegmentId`); what the runtime then does was not exercised.

## Transfer tasks

| Task | Same construct because | Differs from practice because |
| --- | --- | --- |
| `rc-trans-01` — speech card for the field-day vote | The learner states an opinion, composes at least two reasons of their own and a concluding sentence; same rubric | New audience (classmates, not pen pals), new purpose (to win a vote), new form (a speech card, not a letter), new topic |
| `caps-trans-01` — caption in a trip scrapbook | The learner marks every part of a sentence that needs capitals: a holiday and two geographic names | New text type (a photo caption, not a letter line); two of the three names are two-word names (Independence Day, Rocky Mountains), and one is a landform, a kind of place not practised before |

Each carries a `context:` tag no instruction, guided or independent task of the same skill carries.

## Composing tasks and their rubrics

`rc-ind-01`, `rc-trans-01` and `rc-summ-01` share one rubric: two reasons; ending; independence.

- **Two reasons.** Secure needs two or more different reasons that each tell why. Two reasons that say the same thing, or a fact that does not tell why, score Developing.
- **Ending.** Secure needs a concluding sentence that points back to the opinion. One more reason, a new subject, or only "The end" scores Developing. The grade-1 pack accepts a bare closing word; grade 2 does not, because the evidence statement asks for a concluding sentence.
- **Independence.** The ideas are the construct. An adult writing the learner's exact words (whole sentences, or one word or phrase at a time) and the learner typing both count as on their own. An adult suggesting a reason or the ending, rewording what the learner said, or offering a ready-made reason card or ending starter is help.
- The opinion itself is never graded. The rubric does not score the opinion statement separately, because stating an opinion is the grade-1 skill; a piece with no opinion scores Not yet on the reasons criterion.

`caps-summ-01` and `caps-summ-02` are keyed and also rubric-scored, with a conventions independence criterion: reading words aloud is not help; pointing to, naming or placing a card is help.

## Supports that would change the construct

- **Capital-letter cards read aloud** sound identical (`caps-form-01`, `probe-caps-form-01`, `probe-caps-form-02`). The learner must look at the print. A tactile or braille form is not authored.
- **Product names need a gloss.** A made-up word such as "flipzo" cannot be known to be a product name, so the task says it is the name printed on a box. That gloss is part of the task, not help. Saying "so it needs a capital" would be help.
- **Starter strips** ("I think", "One reason is", "Another reason is") give the frame of the opinion and the reasons at LOW_VERBAL and are declared as cued formulation. Given to a STANDARD or SUPPORTED learner, they should be scored as helped. A "That is why" strip supplies the concluding sentence and is help at every level; the red-team pass removed it from the LOW_VERBAL kit.
- **Reason cards.** Choosing a reason an adult wrote is recognition, however large the bank. The red-team pass removed the reason-card bank from the composing tasks; ready-made reasons now appear only in the keyed recognition tasks. The plan strips and blank cards are **not authored as assets**.
- **Scribing.** An adult who tidies a dictated reason into a better sentence has supplied the sentence. The independence criterion now says so.

## Facts and figures a human must verify

- **Product names are invented:** Zibbo (building set), Trundlo (game; added by the red-team pass), Flipzo (puzzle), Twirlo (toy), Snazzle (markers). No real brand is used. A trademark search was **not** done; a human should confirm none is a live product name. The red-team agent ran one plain web search per name on 2026-11-16 and found no product with any of the five exact names. It did find near names: Zippo (lighters) sounds like Zibbo, and Flipz (a snack), Flipzon and Flipzie are close to Flipzo. A web search is not a trademark search.
- **Holidays used:** Earth Day, Thanksgiving, Memorial Day, Arbor Day, Flag Day, Juneteenth, Independence Day, Groundhog Day, Veterans Day. All are civic or seasonal United States observances, chosen so that none assumes a religion or a family structure. Earth Day, Arbor Day, Flag Day and Groundhog Day are observances, not public holidays; confirm they count as "holidays" for this standard. "Veterans Day" is written without an apostrophe.
- **Places used:** Ohio, Lake Erie, Maple Street, Japan, Canada, Texas, Mexico, Denver, Rocky Mountains, Florida. Only their capitalization is taught. The one sentence that implies geography ("rode a bus to denver and saw the rocky mountains") is consistent with the Rocky Mountains being visible from Denver.
- **Plain words used as non-examples:** lake, park, country, game, puzzle, river, birthday, summer, winter, spring, ocean, party, holiday, city, state, toy. Seasons are lower-case in American English.
- **Multi-word names.** The pack teaches that both words of Earth Day, Lake Erie and Rocky Mountains take capitals. Small words inside names ("Fourth of July") are avoided and not taught.
- The date in `probe-caps-form-02`, Wednesday, August 19, matches the 2026 calendar.
- All first names are fictional.
- The pack was checked against the v3 assessment items for these skills: no prompt is reused, and scenarios were kept apart (no shade tree, quiet game on a wet day, wall painting or plant bed, New Year's Day, Labor Day or bank product name).

## Graph observations

- `ccss-writing.2.L.2a`: the skill description gives a real brand as its product example. Authoring rules forbid brand names, so this pack uses invented ones; a learner will meet real brands in real writing, and a teacher may want to add local examples.
- `ccss-writing.2.W.1.reasons-closure`: the evidence statements omit "assembles", which the grade-1 skill includes (see the NON_VERBAL decision above). If that omission is deliberate, the grade-2 skill excludes learners the grade-1 skill includes. The same wording, "writes, types, or dictates", is on `ccss-writing.2.W.2`, so the question is wider than this pack.
- `ccss-writing.2.W.1.reasons-closure` is a scope remainder: it covers reasons and closure only. Linking words (because, and, also) belong to the attested `ccss-writing.2.W.1` skill in another graph and are not taught or scored here.
- `ccss-writing.2.L.2a` evidence statement 2 says "shows why". This pack reads that as sorting into a group named for the reason (holiday name, product name, place name, plain word).
- No prerequisite edge was invented.

## Verification

Run on 2026-11-16 from the repository root:

```
pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs packages/content-pack/src/seeds/writing-2-fall-2026.ts writing2Fall2026 sage
```

Result as the author ran it, before the red-team pass: exit code 1, **2 problems, both intentional** — the two taught skills at PRE_SYMBOLIC (`no_usable_content`). No structural-validator problem, no publish-floor problem, no graph or band problem, no missing phase, no bank-prompt reuse. Each taught skill reported 7/7 phases and bound at STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL (8 of 8), opening with a prerequisite check on the grade-1 skill. The verifier reports `ccss-writing.1.W.1` and `ccss-writing.1.L.2a` as prerequisite probes.

That result is out of date. The pack now leaves three pairs unbound, and the current command and result are under [Independent red-team pass](#independent-red-team-pass).

Also done by the author, as scripts kept outside the repository:

- every keyed answer re-derived by hand from a full dump of prompts, choices and variants;
- every activity checked usable at every level it declares;
- every formative distractor checked to carry exactly one misconception tag;
- prompts and choice labels checked for reuse against `writing-1-fall-2026`;
- all 5 SVGs parsed as XML, rendered to images and looked at;
- `tsc --noEmit -p packages/content-pack` reports no error.

Not done: the pack is not added to `packages/content-pack/src/seeds/index.ts` (the integrating session owns that file), no package test was run against it, no lesson was rendered in the app, and no learner or teacher has used it. (When the red-team pass ran, the integrating session had since registered the pack in that file.)

## Runtime paths: what was and was not checked

- **Checked:** the objective-bound planner (`composeLearningPlan`), which the verifier runs and which serves the authored LOW_VERBAL and NON_VERBAL variants.
- **Not checked, and known to be lossy:** the older `planSession` path (`packages/tutor-runtime`) applies the generic `@aivo/level-transforms` pipeline and ignores authored variants. Measured on this pack by script: at LOW_VERBAL it shortens every choice label longer than 18 characters (13 activities here), and at NON_VERBAL it recasts every sort and tag task as a yes/no tap (5 here). No two labels of one item become identical after shortening (checked), but a shortened sentence card cannot be read and a yes/no recast does not measure the skill. Whether that path can serve this pack to learners below SUPPORTED is a decision outside this pack. These counts are the author's and were not measured again after the red-team changes.

## What a writing specialist should check first

1. **The NON_VERBAL decision** for the opinion skill. The red-team pass withdrew the level (see "Decision on NON_VERBAL" above). Confirm that, or decide that composing with a learner's own AAC system is dictating and have the graph say so.
2. **"Ending sentence" as the term.** The graph says "land the ending" and "concluding sentence". The pack avoids "closing" at grade 2 because, in a letter, the closing is the sign-off. Greeting and sign-off commas belong to `ccss-writing.2.L.2b` and are not shown.
3. **"The end" scored Developing** at grade 2 and Secure at grade 1. Confirm the step between the grades.
4. **Invented product names** and the gloss that marks them as product names.
5. **The choice of holidays** and whether the set is wide enough for the learners who will use it.
6. **The PRE_SYMBOLIC decision** described above.
7. **Reading load.** `rc-inst-01`, `rc-inst-02` and `caps-inst-01` are long read-alouds; judge whether they should be split.

## Independent red-team pass

Done on 2026-11-16 by a second AI agent that did not write this pack. **This is not a human subject-specialist review.** No teacher, writing specialist or child has seen the content.

### What was checked

All 26 activities and every LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC variant were read in full; none was skipped.

- **Keys.** Every answer was worked out independently and compared with the marked key: 11 single-answer choices, 2 tap-every tasks, and 5 sort and tag tasks. All agree with the keys.
- **Dates.** The one date shown with a weekday, Wednesday, August 19, matches the 2026 calendar.
- **Pictures.** All 5 SVGs were rendered in headless Chrome and compared with their prompt and `alt` text. None contradicts its prompt, and no `alt` gives away an answer.
- **Assessment bank.** The v3 bank items for the two taught skills and the two probed skills (24 items), and for the sibling skill `ccss-writing.2.W.1` (6 items), were read. No prompt or scenario is reused.
- **Prerequisite probes.** The four probes measure the grade-1 skills themselves, as recognition, on forms that share no prompt, sentence or first name with `writing-1-fall-2026`.
- **Everything else in the red-team brief:** skill fidelity against the graph's evidence statements, phase honesty, misconception tags against choice ids, variants, rubrics, leakage across the pack, names, facts, speed words, and requests for personal detail. No composed piece asks for a real name, address, school or other personal detail.

### Findings and fixes

| # | Severity | Activity | Finding | Fix made |
| --- | --- | --- | --- | --- |
| 1 | High | `rc-ind-01`, `rc-trans-01`, `rc-summ-01` (NON_VERBAL) | The skill was claimed at NON_VERBAL on card assembly: reasons picked from cards an adult wrote, plus a "That is why" ending starter. That cannot evidence "their own reasons" or a concluding sentence the learner writes or dictates. | NON_VERBAL removed from the three composing tasks and their NON_VERBAL variants deleted. `ccss-writing.2.W.1.reasons-closure` @ NON_VERBAL is now intentionally unbound. Reasoning: "Decision on NON_VERBAL" above. |
| 2 | Medium | `rc-ind-01`, `rc-trans-01`, `rc-summ-01` (LOW_VERBAL) | The same reason-card bank and "That is why" starter were offered at LOW_VERBAL, and the rubric scored "building with cards" as on their own. | The learner now dictates one word or phrase at a time; an adult writes each exactly on a blank card and the learner places it. The strips keep the starters for the opinion and the reasons only; the fourth strip is labeled "Ending" and supplies no words. No reason card is offered. |
| 3 | Medium | `caps-summ-01` and `caps-guided-02` | Three of the six summative cards (canada, flipzo, puzzle) had appeared in the guided sort with the same answers, so half the summative could be recalled. | The guided sort now uses japan, trundlo (the name on a game box) and game. The summative is unchanged. |
| 4 | Medium | `rc-form-02`, `probe-opin-form-02` | Every keyed ending in the pack began "That is why", as did the models in the instruction and the reteach. The ending checks could be passed by matching those three words. | Keys reworded: "So Saturday is the day I like best." and "Now you know why I pick grapes." The guided item keeps the modeled wording. |
| 5 | Low | Opinion rubric (independence) | It said an adult may write the learner's "exact words" but not that rewording them is help, and it counted "building with cards" as on their own. | Rewording, a ready-made reason card and an ending starter are now named as help. |
| 6 | Low | `caps-trans-01` | "The caption is cut into five cards", but the caption has more words than the five cards hold. | "Five parts of the caption are on cards." |
| 7 | Low | `probe-opin-form-01`, `probe-caps-form-01` | "A quick warm-up" is a speed word in a pack that promises no speed pressure. The title "names and a day" named the kinds of word the check is about. | "A short warm-up". Title: "Warm-up check: the chess line". |
| 8 | Low | Three PRE_SYMBOLIC routines and the pack-level PRE_SYMBOLIC entry | "Not scored as the grade-2 skill" could be read as scored in some other way. | "Nothing is scored and it is not evidence of the grade-2 skill; note only that the learner took part." |

The three PRE_SYMBOLIC routines were otherwise found safe and respectful: large soft objects, pause-and-wait, and nothing that corrects the learner.

### Left for a human

1. **The NON_VERBAL decision (finding 1).** It is the conservative reading. A human may decide that composing with a learner's own AAC system is dictating; the graph should then say so before the level is claimed again.
2. **LOW_VERBAL composing.** A learner who dictates one word at a time may give a telegraphic ending such as "morning recess best". The rubric does not say whether that is a concluding sentence. The variants need spoken words; a learner who has none should be treated as NON_VERBAL for this skill. The plan strips and blank cards are not authored as assets.
3. **The holiday set.** Earth Day, Thanksgiving, Memorial Day, Arbor Day, Flag Day, Juneteenth, Independence Day, Groundhog Day and Veterans Day are all civic or seasonal United States observances. None is religious. A seven-year-old, or a learner new to the country, may not know Arbor Day, Flag Day, Juneteenth, Veterans Day or Memorial Day. In `caps-ind-02`, `caps-form-02` and `caps-summ-02` the learner has to recognise the holiday name with no gloss, while product names carry one. They were not replaced: the bank already uses New Year's Day, Labor Day and May Day, and the other widely known holidays are religious or assume a family structure.
4. **Invented product names.** See "Facts and figures". Zibbo sounds like Zippo, and Flipzo is close to Flipz. None was replaced, because no exact match with a real product was found.
5. **The one-or-many test in `caps-reteach-01`** is a loose fit for products and holidays: there are many Zibbo boxes and a Thanksgiving every year. The narration tests only lake and holiday pairs with it.
6. **The prerequisite probes are recognition only**, for a prerequisite whose construct is composing. A learner can pass both opinion probes and still not be able to write a grade-1 opinion piece.
7. **`rc-guided-02`** treats "What is your favorite lunch?" as changing the subject. In a real pen-pal letter, closing with a question is natural.
8. Everything the author listed under "What a writing specialist should check first" still stands.

### Verification after the changes

Run on 2026-11-16 from the repository root:

```
pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs packages/content-pack/src/seeds/writing-2-fall-2026.ts writing2Fall2026 sage --expect-unbound "ccss-writing.2.W.1.reasons-closure@NON_VERBAL,ccss-writing.2.W.1.reasons-closure@PRE_SYMBOLIC,ccss-writing.2.L.2a@PRE_SYMBOLIC"
```

Result: exit code 0, with the line "✓ structural + publish floor clean; every checked skill binds a full loop at every declared level except the 3 intentionally unbound pair(s); no bank-prompt reuse." The opinion skill binds at STANDARD, SUPPORTED and LOW_VERBAL; `2.L.2a` binds at those three and NON_VERBAL. `pnpm --dir packages/content-pack exec tsc --noEmit -p .` exited 0.

Run with the earlier two-pair list (PRE_SYMBOLIC only), the same command exits 1 with one problem: `ccss-writing.2.W.1.reasons-closure @ NON_VERBAL: no_usable_content`. That is the intended refusal.

### Follow-up outside this pack

The red-team agent owned only the two pack files and the two review notes. State of the files around them when the pass ended, read but not changed:

- `services/tutor-svc/tests/k12-7-pack-loops.test.ts`: the integrating session had already set the `WRITING_UNITS` entry for `ccss-writing.2.W.1.reasons-closure` to `intentionallyUnbound: ["NON_VERBAL", "PRE_SYMBOLIC"]` (commit `1ab332ad0`). The red-team agent did not run that test.
- `docs/release/adaptive-learning-scope.source.json`: the grades 1-2 writing sequence still listed `functioning:non-verbal` for all six objectives, and its note said only PRE_SYMBOLIC is unbound. `u.writing.ccss.w-2-1` is no longer served at NON_VERBAL, so that entry needs correcting.
- Generated ledgers and fixtures that record the pack's content digest from before this pass (`82af7a22…`; the digest of the pack as it stands is `375322b6…`), or NON_VERBAL for the opinion skill, are out of date until the package is rebuilt and they are regenerated. That regeneration had started when this pass ended; the red-team agent did not check its result. `docs/curriculum/k12-7/fixtures/g1-2-writing-first-units.json` and `docs/release/adaptive-learning-scope-matrix.json` still held the earlier digest at the last look.

Not done: no package or service test was run against the changed pack, no ledger or fixture was regenerated, and the author's measurements of the older `planSession` path were not repeated.

## Round 2

Authoring updates completed for §4.7 (version remains `1.0.0`, unpublished; existing activity IDs preserved):

- **A11 (`unclaimedLevels`)**: declared `PRE_SYMBOLIC` unclaimed at pack level with construct reason requiring symbolic text for opinion composition and capitalization of holidays, product names, and geographic names.
- **Section F writing card kit authored as inline-SVG assets** (starter strips, single picture-word cards, and blank `your word` cards only):
  - **`img-letter-kit-recess`** attached to `w2-rc-ind-01`.
  - **`img-letter-kit-fieldday`** attached to `w2-rc-trans-01`.
  - **`img-letter-kit-mailbag`** attached to `w2-rc-summ-01`.
- **LOW_VERBAL composing responseMode alignment**: updated `LOW_VERBAL.responseMode` to `"single_word"` on `w2-rc-ind-01`, `w2-rc-trans-01`, and `w2-rc-summ-01` to match what the learner actually produces with starter strips and single-word/blank cards.
- **Section D / Composing probe (`W.1.1`)**: added `w2-probe-opin-form-03` (`type: "draw"`, rubric criteria `topic-and-opinion`, `reason`, `closing`, `PROBE_OPIN_INDEPENDENCE`, `assetRefs: ["img-opinion-strips-blank", "img-opinion-kit-specials"]`) as a third `ccss-writing.1.W.1` probe eliciting genuine composition alongside the two recognition probes.
- **Invented product names**: replaced `Zibbo`/`zibbo` with `Plembo`/`plembo` in `w2-caps-inst-01` (`img-one-or-many`) and `w2-caps-reteach-01`, and replaced `Flipzo`/`flipzo` with `Krenzo`/`krenzo` (including choice `id: "krenzo"`) in `w2-caps-summ-01`, resolving the near-brand collisions noted in Round 1. (No formal trademark search was run.)
- **`releaseNotes`**: updated activity count (27), `W.1.1` probe count (3), and SVG asset count (`ten inline-SVG assets`) while preserving the `owner-attested:2026-11-16` wording.

### Proposed graph wording edit for owner decision (A13 — graph not edited, NON_VERBAL not restored)

- **File**: `packages/skill-graphs/src/seeds/k12w1-writing-k-8.ts` (lines 1262–1265, skill `ccss-writing.2.W.1.reasons-closure`, field `evidenceStatements`; see also `ccss-writing.2.W.2` at lines 1176–1180):
  - Current `ccss-writing.2.W.1.reasons-closure`:
    - `"Adds at least two of their own reasons that tell why they hold the stated opinion, by writing, typing, or dictating"`
    - `"Writes or dictates a concluding sentence that closes the piece instead of stopping after the last reason"`
  - Proposed owner choice (if AAC/card assembly is intended to count as composition, matching `ccss-writing.1.W.1` at line 772):
    - `"Adds at least two of their own reasons that tell why they hold the stated opinion, by writing, typing, dictating, or assembling via an AAC speech device or word/phrase kit"`
    - `"Writes, types, dictates, or assembles via AAC or word cards a concluding sentence that closes the piece instead of stopping after the last reason"`
  - Note: if the owner declines that widening, keep `ccss-writing.2.W.1.reasons-closure@NON_VERBAL` excluded in `docs/release/adaptive-learning-scope.source.json` and `services/tutor-svc/tests/k12-7-pack-loops.test.ts`.

### Round 2 verification

- `pnpm --filter @aivo/content-pack build` exited 0.
- `pnpm -s k12:verify-pack packages/content-pack/src/seeds/writing-2-fall-2026.ts writing2Fall2026 sage --expect-unbound "ccss-writing.2.W.1.reasons-closure@NON_VERBAL"` exited 0 (with `PRE_SYMBOLIC` derived from `unclaimedLevels`).
- Not done: no human specialist read, no trademark search on `Plembo`/`Krenzo`, no live learner or device execution.

## Independent red-team pass (Round 2)

Performed on 2026-11-16 by a second AI agent reviewing the Round 2 additions and edits. **This pass was also performed by an AI agent. It is not a human subject-specialist review** and does not replace human specialist verification.

### Findings and fixes applied

1. **`w2-probe-opin-form-03` rubric & asset completeness (medium):** The Round 2 `W.1.1` composing probe `w2-probe-opin-form-03` initially reused `IDEAS_INDEPENDENCE` (written for `2.W.1`, which forbids single picture-word cards and AAC) and omitted `assetRefs` for the starter strips and single picture-word cards promised in `LOW_VERBAL`/`NON_VERBAL` supports. Added `PROBE_OPIN_INDEPENDENCE`, `img-opinion-strips-blank`, and `img-opinion-kit-specials` (starter strips + `music`, `gym`, `sing`, `run` picture-word cards + two blank `your word` cards) and attached them to `w2-probe-opin-form-03`, updating `levelAdaptations.LOW_VERBAL` and `releaseNotes` asset count (`ten inline-SVG assets`).
2. **Verification:** rebuilt `@aivo/content-pack` and re-ran `k12:verify-pack` after fixes (recorded in pack verification run).

