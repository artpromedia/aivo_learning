# `writing-2-fall-2026` — review notes (K12-7)

Pack: `packages/content-pack/src/seeds/writing-2-fall-2026.ts`, export `writing2Fall2026`, version 1.0.0, grade band 2, graph `k12w1-writing-k-8`, tutor `sage`. 26 activities, 5 inline-SVG assets.

**Status.** Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read.

No writing specialist, teacher or child has seen this content. What was run is listed under [Verification](#verification); nothing else was.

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
| 2.W.1 reasons and closure | claimed | claimed | claimed | claimed, with a caveat | **not claimed** |
| 2.L.2a | claimed | claimed | claimed | claimed | **not claimed** |

Every activity, probes included, declares STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL with authored LOW_VERBAL and NON_VERBAL variants. The planner binds a full loop for both skills at those four levels.

**Intentionally unbound: both skills at PRE_SYMBOLIC.** The verifier reports these two (skill, level) pairs as problems, and that is the intended result:

- `ccss-writing.2.W.1.reasons-closure` @ PRE_SYMBOLIC — the evidence statements require written, typed or dictated reasons and a concluding sentence. Choosing an object and finishing a routine are not that.
- `ccss-writing.2.L.2a` @ PRE_SYMBOLIC — capitalizing the names of holidays, products and places is a convention of print. No routine is authored.

The publish floor requires at least three activities at every one of the five levels. To meet it without claiming the skills, three activities carry a facilitator-led real-object routine at PRE_SYMBOLIC: `rc-inst-01` (choosing between two objects while the adult names two things the learner does with the chosen one), `rc-inst-02` (a shared "finished" routine) and `rc-reteach-01` (stacking, then "finished"). Each script says it is not scored as the grade-2 skill. They do not form a loop. **Reviewer decision needed:** whether these three routines are acceptable as floor coverage.

**Caveat on NON_VERBAL for the opinion skill.** The grade-1 evidence statement says "writes, dictates, or assembles". The grade-2 statements say "writing, typing, or dictating" and do not name assembling. This pack treats a letter built with the learner's own AAC system, or with sentence strips and reason cards the learner chooses or adds, as the learner's dictation, and binds the skill at NON_VERBAL on that reading. If a reviewer rejects that reading, `ccss-writing.2.W.1.reasons-closure` @ NON_VERBAL should be withdrawn by removing NON_VERBAL from `rc-ind-01`, `rc-trans-01` and `rc-summ-01`.

## What differs by level

| | STANDARD | SUPPORTED | LOW_VERBAL | NON_VERBAL |
| --- | --- | --- | --- | --- |
| Prompt | Base prompt, read aloud | Same base prompt, one step at a time | Re-authored in short phrases; still asks the whole question | Re-authored, speech-free |
| Keyed tasks | Choose, tap, sort, tag | Same | Touch or point; same choices and key | Touch, point, look or place; same choices and key |
| Composing tasks (`rc-ind-01`, `rc-trans-01`, `rc-summ-01`) | Write, type, or dictate to an adult scribe | Same, with the letter plan kept in view | Build with starter strips, picture-word reason cards and blank cards | Build with strips and cards or the learner's own AAC system |
| Demand of the composing tasks | Independent generation | Independent generation | Cued formulation (declared on each variant) | Cued formulation (declared on each variant) |
| Instruction and reteach | Listen and watch | Same | Point along; unscored | Touch or look along; unscored |

For the composing tasks at LOW_VERBAL and NON_VERBAL, the reason-card bank mixes reasons for both choices with cards that do not tell why, so that choosing still shows the construct ("reasons that tell why they hold the stated opinion"). Blank cards let the learner add a reason of their own. `sage` does not declare an AAC input capability, so those variants use the `manipulation` response mode.

## What the planner serves

From the real production-mode planner, identical in shape at STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL:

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
| `rc-form-02` (key: "That is why Saturday is the day I like best.") | `new-reason` "I can also stay up late." | One more reason is an ending | `rc-inst-02` again, then `rc-guided-02` |
| | `the-end` "The end." | The words "The end" are a concluding sentence | `rc-reteach-01` (the bottom slice says what I think one more time) |
| `caps-form-01` (key: "On Flag Day we flew kites at Lake Erie.") | `first-word-only` "On Flag day we flew kites at Lake erie." | Only the first word of a special name gets a capital | `caps-reteach-01` ("lake erie: both of its words get capitals"), then `caps-guided-01` |
| | `all-small` "On flag day we flew kites at lake erie." | Special names in the middle of a sentence stay small | `caps-inst-01` again, then `caps-ind-01` |
| `caps-form-02` (key: "juneteenth") | `holiday` | The plain word for a kind of day is itself a special name | `caps-reteach-01` (one or many), then `caps-ind-02` |
| | `winter` | Seasons get capitals like months | `caps-reteach-01`; `caps-ind-02` and `caps-summ-02` both carry a season as a plain word |
| `probe-opin-form-01` (key: "I can swing all the way across.") | `fact` "They are made of metal." | Any fact about the topic is a reason | Grade-1 gap: route to `writing-1-fall-2026`, skill `1.W.1` |
| | `opinion-again` "The monkey bars are the best." | Saying the opinion again is a reason | Same |
| `probe-opin-form-02` (key: "That is why I pick grapes.") | `fact` "Grapes grow on vines." | A new fact about the topic is a closing | Same |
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
- **Independence.** The ideas are the construct. An adult writing the learner's exact words, typing, or building with cards all count as on their own. An adult suggesting a reason or the ending is help.
- The opinion itself is never graded. The rubric does not score the opinion statement separately, because stating an opinion is the grade-1 skill; a piece with no opinion scores Not yet on the reasons criterion.

`caps-summ-01` and `caps-summ-02` are keyed and also rubric-scored, with a conventions independence criterion: reading words aloud is not help; pointing to, naming or placing a card is help.

## Supports that would change the construct

- **Capital-letter cards read aloud** sound identical (`caps-form-01`, `probe-caps-form-01`, `probe-caps-form-02`). The learner must look at the print. A tactile or braille form is not authored.
- **Product names need a gloss.** A made-up word such as "flipzo" cannot be known to be a product name, so the task says it is the name printed on a box. That gloss is part of the task, not help. Saying "so it needs a capital" would be help.
- **Starter strips** ("I think", "One reason is", "Another reason is", "That is why") give the frame of the letter and are declared as cued formulation. Given to a STANDARD or SUPPORTED learner, they should be scored as helped.
- **Reason cards.** If the bank holds only two fitting reasons, choosing them is recognition. The bank must hold more fitting reasons than are needed, reasons for the other choice, cards that do not tell why, and blank cards. The card sets are **not authored as assets**.
- **Scribing.** An adult who tidies a dictated reason into a better sentence has supplied the sentence.

## Facts and figures a human must verify

- **Product names are invented:** Zibbo (building set), Flipzo (puzzle), Twirlo (toy), Snazzle (markers). No real brand is used. A trademark search was **not** done; a human should confirm none is a live product name.
- **Holidays used:** Earth Day, Thanksgiving, Memorial Day, Arbor Day, Flag Day, Juneteenth, Independence Day, Groundhog Day, Veterans Day. All are civic or seasonal United States observances, chosen so that none assumes a religion or a family structure. Earth Day, Arbor Day, Flag Day and Groundhog Day are observances, not public holidays; confirm they count as "holidays" for this standard. "Veterans Day" is written without an apostrophe.
- **Places used:** Ohio, Lake Erie, Maple Street, Canada, Texas, Mexico, Denver, Rocky Mountains, Florida. Only their capitalization is taught. The one sentence that implies geography ("rode a bus to denver and saw the rocky mountains") is consistent with the Rocky Mountains being visible from Denver.
- **Plain words used as non-examples:** lake, park, country, puzzle, river, birthday, summer, winter, spring, ocean, party, holiday, city, state, toy. Seasons are lower-case in American English.
- **Multi-word names.** The pack teaches that both words of Earth Day, Lake Erie and Rocky Mountains take capitals. Small words inside names ("Fourth of July") are avoided and not taught.
- The date in `probe-caps-form-02`, Wednesday, August 19, matches the 2026 calendar.
- All first names are fictional.
- The pack was checked against the v3 assessment items for these skills: no prompt is reused, and scenarios were kept apart (no shade tree, quiet game on a wet day, wall painting or plant bed, New Year's Day, Labor Day or bank product name).

## Graph observations

- `ccss-writing.2.L.2a`: the skill description gives a real brand as its product example. Authoring rules forbid brand names, so this pack uses invented ones; a learner will meet real brands in real writing, and a teacher may want to add local examples.
- `ccss-writing.2.W.1.reasons-closure`: the evidence statements omit "assembles", which the grade-1 skill includes (see the NON_VERBAL caveat above). If that omission is deliberate, the grade-2 skill excludes learners the grade-1 skill includes.
- `ccss-writing.2.W.1.reasons-closure` is a scope remainder: it covers reasons and closure only. Linking words (because, and, also) belong to the attested `ccss-writing.2.W.1` skill in another graph and are not taught or scored here.
- `ccss-writing.2.L.2a` evidence statement 2 says "shows why". This pack reads that as sorting into a group named for the reason (holiday name, product name, place name, plain word).
- No prerequisite edge was invented.

## Verification

Run on 2026-11-16 from the repository root:

```
pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs packages/content-pack/src/seeds/writing-2-fall-2026.ts writing2Fall2026 sage
```

Result: exit code 1, **2 problems, both intentional** — the two taught skills at PRE_SYMBOLIC (`no_usable_content`). No structural-validator problem, no publish-floor problem, no graph or band problem, no missing phase, no bank-prompt reuse. Each taught skill reports 7/7 phases and binds at STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL (8 of 8), opening with a prerequisite check on the grade-1 skill. The verifier reports `ccss-writing.1.W.1` and `ccss-writing.1.L.2a` as prerequisite probes.

Also done by the author, as scripts kept outside the repository:

- every keyed answer re-derived by hand from a full dump of prompts, choices and variants;
- every activity checked usable at every level it declares;
- every formative distractor checked to carry exactly one misconception tag;
- prompts and choice labels checked for reuse against `writing-1-fall-2026`;
- all 5 SVGs parsed as XML, rendered to images and looked at;
- `tsc --noEmit -p packages/content-pack` reports no error.

Not done: the pack is not added to `packages/content-pack/src/seeds/index.ts` (the integrating session owns that file), no package test was run against it, no lesson was rendered in the app, and no learner or teacher has used it.

## Runtime paths: what was and was not checked

- **Checked:** the objective-bound planner (`composeLearningPlan`), which the verifier runs and which serves the authored LOW_VERBAL and NON_VERBAL variants.
- **Not checked, and known to be lossy:** the older `planSession` path (`packages/tutor-runtime`) applies the generic `@aivo/level-transforms` pipeline and ignores authored variants. Measured on this pack by script: at LOW_VERBAL it shortens every choice label longer than 18 characters (13 activities here), and at NON_VERBAL it recasts every sort and tag task as a yes/no tap (5 here). No two labels of one item become identical after shortening (checked), but a shortened sentence card cannot be read and a yes/no recast does not measure the skill. Whether that path can serve this pack to learners below SUPPORTED is a decision outside this pack.

## What a writing specialist should check first

1. **The NON_VERBAL reading of "dictating"** for the opinion skill, and whether a reason chosen from a card bank is the learner's "own reason".
2. **"Ending sentence" as the term.** The graph says "land the ending" and "concluding sentence". The pack avoids "closing" at grade 2 because, in a letter, the closing is the sign-off. Greeting and sign-off commas belong to `ccss-writing.2.L.2b` and are not shown.
3. **"The end" scored Developing** at grade 2 and Secure at grade 1. Confirm the step between the grades.
4. **Invented product names** and the gloss that marks them as product names.
5. **The choice of holidays** and whether the set is wide enough for the learners who will use it.
6. **The PRE_SYMBOLIC decision** described above.
7. **Reading load.** `rc-inst-01`, `rc-inst-02` and `caps-inst-01` are long read-alouds; judge whether they should be split.
