# `coding-1-depth-fall-2026` · review notes (K12-7)

Pack source: `packages/content-pack/src/seeds/coding-1-depth-fall-2026.ts` (export `coding1DepthFall2026`).
Tutor: `pixel`. Graph: `coding-k12-depth` (reviewed). Band label: grade 1. Version 1.0.0.

**Status.** Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read.

No person has read this content. The authoring agent re-derived every key, read every variant, and rendered every picture to an image and looked at it; that is self-checking, not review. A second AI agent then red-teamed the pack and changed it (see "Independent red-team pass" at the end); that is also not a human review. Section 9 and the red-team section list what a person must still judge.

## 1. What this pack is for

Three grade-1 skills had assessment items and skill mappings but no lesson:

| Skill | Title | CSTA | Prerequisite |
| --- | --- | --- | --- |
| `csta.depth.1.AP.11` | Break a task into precise steps | 1A-AP-11 | none (graph entry point) |
| `csta.depth.1.AP.12` | Plan a program before building it | 1A-AP-12 | `csta.depth.1.AP.11` |
| `csta.depth.1.DA.05` | Save and find information as data | 1A-DA-05 | none (graph entry point) |

CSTA Level 1A is a K–2 band; this sequence teaches these at grade 1. The pack is labeled grade 1 and teaches grade-1 skills only. It is not a kindergarten pack and relabels nothing. `csta.depth.1.DA.05` is included because it is the declared prerequisite of the grade-2 password skill and had no lesson.

## 2. Unit through-line: "Step-Bot and the class garden"

Step-Bot is the class's unplugged robot game: a person, or a toy figure, who does only what a step card says. The class grows a windowsill garden.

- **AP.11.** A big job (plant a bean seed) is broken into small cards. Each card is one move and says what to use and where it goes. A fuzzy card ("Do the seed") is swapped for a clear one.
- **AP.12.** Before building, the class fills a plan board with three parts: GOAL (the job), STEPS (the clear cards, in order) and CHECK (what we will see at the end if it worked). The instruction opens with "Remember step cards?" so the plan's STEPS are the AP.11 cards.
- **DA.05.** The class keeps a garden journal in a practice drawing app. A drawing is kept only when it is saved; it gets a name or picture label; it is found again by that label among look-alikes; a change is not stored until it is saved again. What the tablet keeps is called data.

Everything is unplugged first. No device, account or app is needed to run the lessons; the "class tablet" is described and pictured.

## 3. Activities by skill and phase (30)

| Skill | instruction | guided | independent | formative check | reteach | transfer | summative |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `csta.depth.1.AP.11` | `c1d-ap11-inst-01`<br>`c1d-ap11-inst-02` | `c1d-ap11-guided-01` | `c1d-ap11-ind-01`<br>`c1d-ap11-ind-02` | `c1d-ap11-form-01`<br>`c1d-ap11-form-02` | `c1d-ap11-reteach-01` | `c1d-ap11-trans-01` | `c1d-ap11-summ-01` |
| `csta.depth.1.AP.12` | `c1d-ap12-inst-01`<br>`c1d-ap12-inst-02` | `c1d-ap12-guided-01` | `c1d-ap12-ind-01`<br>`c1d-ap12-ind-02` | `c1d-ap12-form-01`<br>`c1d-ap12-form-02` | `c1d-ap12-reteach-01` | `c1d-ap12-trans-01` | `c1d-ap12-summ-01` |
| `csta.depth.1.DA.05` | `c1d-da05-inst-01`<br>`c1d-da05-inst-02` | `c1d-da05-guided-01` | `c1d-da05-ind-01`<br>`c1d-da05-ind-02` | `c1d-da05-form-01`<br>`c1d-da05-form-02` | `c1d-da05-reteach-01` | `c1d-da05-trans-01` | `c1d-da05-summ-01` |

Ten per skill. Types: narration 9, multiple choice 14, match 5, drag-and-drop 2. Fourteen activities carry one of nine inline SVG pictures.

Instruction is two short narrations per skill (about 100 words each) instead of one long one: `inst-01` gives the idea, `inst-02` is the worked example with the reasoning. Neither asks a scored question.

### What the planner serves

Checked with the production-mode planner (`composeLearningPlan`, scaffold off), per skill at STANDARD, SUPPORTED and LOW_VERBAL:

1. **Readiness.** For AP.12 the planner opens with the AP.11 formative checks (`c1d-ap11-form-01`, `-02`) as the prerequisite probe. AP.11 and DA.05 have no prerequisite in the pack, so the planner opens with their own two formative checks. Those four checks are therefore written to stand alone: each says what Step-Bot is, or describes the app, without relying on the lesson.
2. Concept (`inst-01`), context (`inst-02`), worked example and guided practice (`guided-01`), independent practice (`ind-01` and `ind-02` together), application (`summ-01`), transfer (`trans-01`), reflection (`summ-01`, served once).
3. `reteach-01` is not in the main sequence; the kindergarten step route sends a learner to it after a miss on guided practice, independent practice or a check.
4. `c1d-ap12-form-01` and `-02` are not cited by the default AP.12 plan (its opening probe is on AP.11). They remain available as another form after a reteach and for retrieval.

## 4. What differs by level

Every activity declares STANDARD, SUPPORTED and LOW_VERBAL. The skill, the keyed answer and the choices are the same at all three.

| | STANDARD | SUPPORTED | LOW_VERBAL |
| --- | --- | --- | --- |
| Prompt | Base prompt, read aloud | Base prompt (no separate variant) | Re-authored variant on every activity: short phrases that restate the situation and ask the whole question |
| Demand | Choose, sort or tag | Same | Same; no item becomes a free one-word turn |
| Representation | Picture where the task names one | Same, with the worked example shown again before practice | Same pictures |
| Support | Replay of the prompt | One idea at a time, choices read one by one, extra thinking time | Choices and cards read one at a time before answering; the one hint is kept on guided items only |
| Vocabulary | step card, clear, fuzzy, GOAL, STEPS, CHECK, save, label, data | Same | Same content words; linking language removed |
| Action | Select, or select-then-place | Select or point | Touch or point. Instruction and reteach ask the learner to point along (not scored); the AP.11 reteach asks for acting with the body or a toy figure |

**NON_VERBAL and PRE_SYMBOLIC.** `pixel` does not serve these levels, and this pack claims no lesson loop for them. The publish floor requires every pack to carry at least three activities at each of the five levels, so:

- NON_VERBAL variants (touch, point or look; no speech) are authored on each skill's first instruction, guided practice, first formative check and summative: 12 activities. They are the same keyed tasks with speech removed.
- PRE_SYMBOLIC variants are authored on each skill's first instruction and reteach only: 6 activities. They are facilitator-led real-object routines (one action at a time; choosing a finished-model photo before building; putting a picture away under the learner's own label and finding it again; a keep box). Each script says it is not scored as the grade-1 skill. They sit only on unscored phases, so no PRE_SYMBOLIC evidence can be recorded against these skills.

## 5. Formative checks: what each distractor signals

| Check | Distractor (choice id) | Misconception | Suggested next step |
| --- | --- | --- | --- |
| `c1d-ap11-form-01` | "One card: Hang up the sign" (`one-card`) | A whole job is one step | `c1d-ap11-reteach-01` (do it slowly, stop after each little move), then `c1d-ap11-form-02` |
| | String over the hook first (`mixed`) | Step order does not matter | Act out the learner's chosen set with a toy figure so the result is seen, then `c1d-ap11-guided-01` |
| `c1d-ap11-form-02` | "Please water the plant nicely" (`polite`) | Kind words make a step clear | `c1d-ap11-reteach-01` (a clear card says what to move and where) |
| | "Fill the can, walk over, and water all the plants" (`many`) | Several jobs fit on one card | `c1d-ap11-reteach-01`, then `c1d-ap11-ind-02` |
| `c1d-ap12-form-01` | "Start building, and plan only if it breaks" (`build-first`) | Planning is only for when it breaks | `c1d-ap12-reteach-01` (touch every finger before picking up a block) |
| | "Write the steps and skip the goal" (`steps-only`) | A plan is just the steps | `c1d-ap12-inst-01`, then `c1d-ap12-ind-02` |
| `c1d-ap12-form-02` | "It worked, because Step-Bot moved" (`ran`) | It ran, so it worked | `c1d-ap12-reteach-01` (stand the bottle by the tower and compare) |
| | "Change the check picture to two pots" (`redraw`) | Change the goal to fit the result | `c1d-ap12-inst-02` ("Still dry? Then I go back and fix my steps") |
| `c1d-da05-form-01` | "The pumpkin with the smile" (`smile`) | A change is kept without saving | `c1d-da05-reteach-01` (whiteboard and folder) |
| | "An empty page" (`empty`) | Not saving erases the saved drawing | `c1d-da05-reteach-01` ("Is everything gone? No.") |
| `c1d-da05-form-02` | "The tablet's glass screen" (`screen`) | Data is the device itself | `c1d-da05-inst-01` |
| | "The Save button in the app" (`button`) | Data is a tool in the app | `c1d-da05-inst-01`, then `c1d-da05-reteach-01` (the paper in the folder is my data) |

The tags are `misconception:<choiceId>:<slug>` on each check. "It ran, so it worked" matches `pixel.ran_equals_correct` in the tutor's pedagogy pack; "step order does not matter" matches `pixel.sequence_order`.

## 6. Transfer tasks

| Task | Same construct because | Differs from practice by |
| --- | --- | --- |
| `c1d-ap11-trans-01` (art room: wash a paintbrush) | The learner still judges whether a set of cards is small, exact steps a literal robot can follow | New place, new objects, no Step-Bot. The flaw mix is new: a set with fuzzy cards in the middle and a one-card set, where the check used a one-card set and a set in the wrong order |
| `c1d-ap12-trans-01` (a cartoon frog on the class tablet) | The learner still assigns cards to goal, ordered actions and expected result before anything is built | The program is an on-screen animation, not the unplugged robot game. The goal ("The frog crosses the pond") and the expected result ("The frog sits on the far bank") are closer together than in practice |
| `c1d-da05-trans-01` (a saved tune in the music corner) | The learner still separates stored data from an unsaved change | Sound instead of a drawing; four judgments instead of one, including the saved name and something never recorded at all |

Contexts are tagged `context:art-room`, `context:tablet-animation`, `context:music-recorder`; the taught contexts are `context:class-garden` and `context:garden-journal-drawings`.

## 7. Summative tasks and rubrics

Every rubric scores only what the prompt asks, in three observable levels, and ends with the same independence criterion (with help / after one hint / on their own).

- `c1d-ap11-summ-01` (drag-and-drop, five cards): three clear steps get tags 1, 2, 3 in order (open the flap, tip the seeds in, press the flap shut: the order is forced); two fuzzy cards get FIX ME. Criteria: steps in order; spots the fuzzy cards; independence.
- `c1d-ap12-summ-01` (drag-and-drop, five cards): the job gets GOAL, two actions get STEPS, the shut jar gets CHECK, and the open jar from the start gets LEAVE OUT. Criteria: goal and steps; expected result; independence. Step order is not scored here; ordering is AP.11's construct and is scored in `c1d-ap11-summ-01`.
- `c1d-da05-summ-01` (multiple choice): one plan finds the drawing by its label and saves the change; one saves but opens a look-alike; one finds by label but does not save. Criteria: finds and keeps (secure / one of the two ideas / does not settle); independence.

## 8. Where a support would change what is measured

- **Acting out an answer choice.** On the AP.11 checks, transfer and summative, acting out a card set for the learner shows which one works. The SUPPORTED description says this is help and is recorded as support. The worked example may be shown again; the answer choices may not be acted out.
- **Plan-tag captions.** `img-plan-tags` shows GOAL ("the job"), STEPS ("in order") and CHECK ("what I will see"). It is used on `c1d-ap12-inst-01`, `-ind-02`, `-trans-01` and `-summ-01`. The captions gloss the tag names. The tag names are treated as task language here, not as the construct. A reviewer who wants tag meaning to be recalled should remove the picture from the summative.
- **No picture on `c1d-da05-form-01`.** A saved-versus-unsaved picture would show the answer, so none is attached.
- **Fewer choices at LOW_VERBAL.** The planner records a `reduced_choices` adaptation for LOW_VERBAL. If a surface drops one of the three choices, a formative check loses one of its two misconception distractors, and which one is not authored. The checks are diagnostic only with all three choices shown.
- **Authored order.** The kindergarten step renderer (`KLessonStep.tsx`, `k-lesson-steps.ts`) shows choices, cards and bins in authored order and does not shuffle. The pack is authored for that: after the red-team pass the key is in the first, second and third position 3, 5 and 6 times; cards in sorts are out of solution order; every sort or tag task has a tag shared by two or more cards, so placing card 1 in bin 1, card 2 in bin 2 never solves a task. The renderer builds the bins from the cards in authored order, so the first card always belongs in the first bin; that cannot be authored away (see the red-team section).

## 9. What a person must check

1. **Read-aloud of choices.** Choice and card labels are text. The step renderer's "hear again" control speaks the prompt only. The LOW_VERBAL supports assume an adult or the device reads each choice aloud. Confirm the serving surface does that for grades 1–2; several choices are two or three short sentences.
2. **The save model (DA.05).** The lesson's app keeps a drawing only when Save is tapped, as the evidence statements require. Many real apps save by themselves. Confirm the practice app a class uses behaves this way, or tell teachers to say so.
3. **Formative checks used as an opening probe.** For AP.11 and DA.05 the planner serves the skill's own checks before instruction. A learner who has not been taught may miss them, and the step route then sends them to the reteach before the instruction. Confirm that is acceptable.
4. **Length.** Narrations run about 85–130 words. The three reteach narrations are the longest (about 130). Listen to them at the pace of a six-year-old.
5. **Pictures.** Nine SVGs: `img-seed-step-cards`, `img-watering-cards`, `img-fuzzy-clear`, `img-plan-board-watering`, `img-plan-tags`, `img-hand-plan`, `img-saved-shelf`, `img-sunflower-shelf`, `img-folder-board`. Look at each on a real device at the size the lesson shows. Label stickers differ by shape as well as color.
6. **PRE_SYMBOLIC scripts.** Check materials and safety: soil or dry rice with a scoop (the script says to supervise so nothing goes in the mouth), large blocks, folders, a lidded keep box. The keep-box routine removes a plain block from the table; the script stops at once if the learner protests.
7. **Invented names.** Step-Bot, Sprout, Sunny, Splash, Wiggle and Rain Song are made up. Check they do not clash with a product or program your schools use. Learner names: Amara, Diego, Kofi, Lena, Mei, Yusuf.
8. **Standards text.** The CSTA codes are taken from the graph's `frameworkRefs`. The author did not compare the graph's wording with the published standard.
9. **Assessment items.** The author read the 18 v3 bank items for these skills and avoided their scenarios. The verifier checks only for a reused prompt. A person should confirm no lesson scenario is close enough to a bank item to pre-teach it. The nearest in structure are any "added a change but did not save" tasks, which the construct requires.

No statistics, dates or outside facts appear in the content.

## 10. Observations about the graph

- **DA.05 scope.** The CSTA statement lists store, copy, search, retrieve, modify and delete. The skill's evidence statements cover save, find by label, reopen, change, naming stored content as data, and saved versus unsaved. This pack teaches to the evidence statements. Copy and delete are not taught.
- **AP.12 wording.** Evidence statement 1 says "ordered actions". The pack teaches order (the plan's STEPS are "in order" in both instruction activities and in the key of `c1d-ap12-form-01`) but the AP.12 sorts place step cards in STEPS without scoring their order.
- **Entry points.** AP.11 and DA.05 are marked graph-local entry points whose real prerequisites sit in other graphs (`csta.1A.AP.8`, `csta.1A-CS-01.software`). The planner cannot probe those from this pack.
- **Kindergarten anchoring.** The universe objectives (`u.coding.csta.1a-ap-11`, `-ap-12`, `-da-05`) are met here by grade-1 skills. A kindergarten learner assigned one of them is served this grade-1 labeled pack through the K–2 band group. The reading load and vocabulary are written for grade 1.
- **Misconception taxonomy.** The tutor's pedagogy pack keys its misconception entries by skill-id prefix (`csta.1A.AP`, …). No prefix matches `csta.depth.`, so plans for these skills carry no misconception hypotheses. This is outside the pack.

## 11. Verification run by the author

```
pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs \
  packages/content-pack/src/seeds/coding-1-depth-fall-2026.ts coding1DepthFall2026 pixel
```

Exit 0. All three skills: 7/7 phases, bound at STANDARD, SUPPORTED and LOW_VERBAL; structural validator and publish floor clean; no bank-prompt reuse. For AP.12 the verifier's line starts at `concept` because it lists only segments on the objective skill; the plan itself opens with a `prerequisite_check` segment on `csta.depth.1.AP.11`.

Also run: `tsc --noEmit -p packages/content-pack` (no errors), and the source validators (`validate.ts`, `validate-floor.ts`) at the real clock (no issues).

Not done: no person has read the content; nothing was tried with a learner; the pack is not yet in `packages/content-pack/src/seeds/index.ts` or in `pixel`'s `defaultContentPackRefs`, so the package test suite does not cover it yet.

## Independent red-team pass

Performed on 2026-11-16 by a second AI agent (`redteam-coding`) that did not write this pack. **This is not a human subject-specialist review** and does not replace one; it is one more automated read. Everything below was done by that agent.

### What was checked

All 30 activities and every authored variant were read (no sampling). For each keyed task the answer was worked out before the marked key was looked at; for each sort and tag task the whole target arrangement was re-derived, including the bin order the step renderer produces (`binsOf` in `services/tutor-svc/src/lib/k-lesson-steps.ts` builds bins from the cards' `value`s in first-appearance order). The skill's evidence statements were read from `coding-k12-depth`. The 18 v3 bank items for the three skills were read and compared by scenario, not only by prompt text. All nine SVGs were rendered with Chromium and compared with the prompt and `alt` of every activity that uses them. The production-mode planner was run for each skill at STANDARD and LOW_VERBAL to see the served order (the two formative checks open the lesson, the summative is served before the transfer), and at NON_VERBAL and PRE_SYMBOLIC to confirm no loop binds there (the planner refuses both with `no_usable_content` for all three skills). A script checked key counts, key positions, `misconception:` tags against choice ids, duplicate prompts and distractor sets, declared levels against authored variants, and the banned words.

No wrong answer key, no number mismatch and no speech demand at NON_VERBAL was found. PRE_SYMBOLIC variants sit only on unscored narration.

### Findings and changes

| # | Severity | Activity | Finding | Change made |
| --- | --- | --- | --- | --- |
| 1 | medium | `c1d-da05-reteach-01`, `img-folder-board` | The reteach example was a saved leaf with an unsaved added part. Bank item `k12.v3.csta.depth.1.da.05.e1.on_level` is a saved leaf with an unsaved added dot: same object, same structure, so the reteach pre-taught an assessment scenario. Also, the leaf in the picture was drawn with a stalk while the narration says the saved leaf has "no stem". | Example changed to a cloud with raindrops added and not saved (base prompt and LOW_VERBAL variant). The whiteboard in the SVG now shows a plain cloud; `alt` updated. Rendered and checked. |
| 2 | medium | `c1d-da05-form-01`, `c1d-da05-trans-01` | The check is the first thing a learner meets (it opens the lesson, before instruction), and its key is true only for an app that keeps nothing until Save is tapped. The item never said so; in an auto-saving app "the pumpkin with the smile" is the true answer. The transfer assumed the same of a different app. | The rule is now stated in the item: "Lena's drawing app keeps only what she saves." (base, LOW_VERBAL, NON_VERBAL) and "This app keeps only what is saved." (transfer base and LOW_VERBAL). The learner still has to apply it. |
| 3 | medium | `c1d-ap11-ind-02`, `c1d-da05-ind-02` | Answer-by-position patterns under the no-shuffle renderer. Every two-bin sort in both coding packs placed its cards bin 1, bin 2, bin 2, bin 1. `c1d-da05-ind-02` had the same five-card placement pattern as `c1d-ap11-summ-01`. | `c1d-ap11-ind-02` reordered to bin 1, 2, 1, 2. `c1d-da05-ind-02` reordered to 3, NOT NEEDED, 1, 2, NOT NEEDED. No arrangement lists the cards in bin order. |
| 4 | low | `c1d-da05-form-02`, `c1d-ap12-ind-01` | Key positions: in all three lessons the second opening check was keyed in the first position, and so was the first "Your turn" item in two of three. | `c1d-da05-form-02` key moved to position 2; `c1d-ap12-ind-01` key moved to position 3. Positions are now 3 / 5 / 6. |
| 5 | low | `c1d-ap11-ind-02` | The card "Get everything ready" repeated the reteach's worked example ("Get ready" is too fuzzy), so a learner routed through the reteach could place it from memory. | Replaced with "Put things where they go" (choice id `things`). |
| 6 | low | `c1d-ap12-inst-02` | The narration said "I draw Step-Bot watering the pot"; the plan-board picture shows a watering can pouring onto a pot and no robot. | Narration now says "I draw the job, water pouring onto the pot." |
| 7 | low | `c1d-da05-summ-01` | "the name Wiggle and an orange circle label" treated the name and the label as two things; the lesson defines the label as a name and a picture sticker. | Now "an orange circle sticker". |

The review-note sentences that these changes made stale (key-position counts, the status paragraph) were corrected in place.

### Left for a person

1. **Bin order and first card (renderer, outside this pack).** Because bins are built from the cards in authored order, (a) the first card of every sort always belongs in the first bin, and (b) number tags appear out of order whenever the cards are out of solution order: `c1d-ap11-summ-01` shows the tags as `2 | FIX ME | 1 | 3`, `c1d-da05-ind-02` as `3 | NOT NEEDED | 1 | 2`. Authoring cannot remove either. A stable sort or a seeded shuffle of bins and choices in the renderer would.
2. **Choices are not read aloud by the step surface.** "Hear again" speaks the prompt only. Several choices are two or three sentences (`c1d-ap11-form-01`, `c1d-ap11-trans-01`). Until choices and bins can be heard, these items partly measure reading at grade 1.
3. **Opening checks.** For AP.11 and DA.05 the lesson opens with the skill's own two checks before any teaching, and the AP.12 lesson opens with the same two AP.11 checks, so a learner who has just finished AP.11 sees identical items again. The planner decides this, not the pack.
4. **AP.11: generating steps is never scored.** The evidence statement says the learner "breaks a familiar task into action cards". Every keyed task has the learner choose, sort or order cards that are given; only the unscored reteach asks for a step of the learner's own.
5. **AP.12: order of the planned steps is never scored** (the author's section 10 says so). The evidence statement says "ordered actions". Scoring order inside the STEPS bin is not possible with this interaction.
6. **`c1d-ap12-summ-01` says what each tag means** in the prompt ("GOAL for the job, …"); the two practice sorts do not, though their picture captions do. A reviewer who wants tag meaning recalled should cut the glosses and the picture.
7. **`c1d-ap12-trans-01`.** "The frog crosses the pond" (GOAL) and "The frog sits on the far bank" (CHECK) are close. The key is defensible (a job against an end state) but an adult could argue the other way; watch for it in use.
8. **`img-plan-board-watering`** shows the check box already ticked. That matches the end of the narration ("I mark the box") but not a board made before building. Not changed.
9. **`img-hand-plan`.** The GOAL label sits above and to the left of the thumb rather than on it.
10. **The narrator's label** is a green triangle in `c1d-da05-inst-02` and a blue square in `c1d-da05-reteach-01`, where a green-triangle folder is also in the picture. Each prompt names its label, so nothing is wrong, but one label throughout would be simpler for a learner who is already struggling.
11. **`c1d-da05-form-01`** uses a pumpkin that gets a drawn smile. Some families avoid Halloween imagery. Not changed; a reviewer may prefer another object.
12. **`c1d-ap12-reteach-01` LOW_VERBAL** ends by asking the learner to point to the finger that means CHECK, which is easier than the base prompt's "show me or tell me what you will see". The step is unscored.
13. **The PRE_SYMBOLIC keep-box routine** (`c1d-da05-reteach-01`) moves a block out of sight; the script stops on protest. A specialist should confirm that is acceptable.

### Verification after the changes

```
pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs \
  packages/content-pack/src/seeds/coding-1-depth-fall-2026.ts coding1DepthFall2026 pixel
```

Exit 0: `✓ structural + publish floor clean; every checked skill binds a full loop at every declared level; no bank-prompt reuse.` `tsc --noEmit -p packages/content-pack` reports no errors. The pack's content digest changed with the edits; any ledger that records it must be regenerated by the coordinator. Nothing was tried with a learner.

## Round 2

Authoring updates completed for §4.7 (version remains `1.0.0`, unpublished; existing activity IDs preserved):

- **`c1d-ap11-ind-03`** (added, `type: "draw"`, `phase: "independent_practice"`, `csta.depth.1.AP.11`): closes the Section D evidence gap for generating the steps of a plan by asking the learner to create three single-move step cards for washing hands after planting seeds, scored against `clear-step-cards` and `INDEPENDENCE` (`STANDARD`, `SUPPORTED`, `LOW_VERBAL`).
- **`c1d-ap12-summ-01`** (`csta.depth.1.AP.12`): removed explanatory glosses for `GOAL`, `STEPS`, and `CHECK` from the prompt and dropped `assetRefs: ["img-plan-tags"]` so the summative measures recalling the tags directly.
- **`c1d-ap12-summ-02`** (added, `type: "drag_drop"`, `phase: "summative"`, `csta.depth.1.AP.12`): closes the Section D evidence gap for scored step ordering (`1 GOAL`, `2 STEP 1`, `3 STEP 2`, `4 STEP 3`, `5 CHECK`), scored against `ordered-steps`, `goal-and-check`, and `INDEPENDENCE` (`STANDARD`, `SUPPORTED`, `LOW_VERBAL`).
- **`c1d-ap12-trans-01`**: changed `job` card wording from `"The frog crosses the pond"` to `"Help the frog cross the pond"` to distinguish `GOAL` from `CHECK`.
- **`c1d-da05-reteach-01`**: aligned prompt and `LOW_VERBAL` variant from `"blue square"` to `"green triangle"` to match `img-folder-board`.
- **`img-hand-plan`** (`HAND_PLAN_SVG`): shifted `GOAL` badge placement for visual alignment.
- **`releaseNotes`**: updated activity count (32) and Round 2 summary while preserving the `owner-attested:2026-11-16` wording.

### Pedagogical misconception note (C4)

`services/tutor-svc/src/agent/pedagogy/` was updated in Round 2 so `csta.depth.1.AP.11` and `csta.depth.1.AP.12` match existing sequence/decomposition misconception entries whose text fits; `csta.depth.1.DA.05` (data storage/saving) remains uncovered in pedagogy because no existing entry matches it and no new entries were synthesized.

### Round 2 verification

- `pnpm --filter @aivo/content-pack build` exited 0.
- `pnpm -s k12:verify-pack packages/content-pack/src/seeds/coding-1-depth-fall-2026.ts coding1DepthFall2026 pixel` exited 0 (`✓ structural + publish floor clean; every checked skill binds a full loop at every declared level; no bank-prompt reuse.`).
- Not done: no human specialist read, no live learner or device execution.

## Independent red-team pass (Round 2)

Performed on 2026-11-16 by an independent AI review pass (separate from the Round 2 authoring agent; **AI pass only, not a human subject-specialist review**).

### What was checked

- All 32 activities and authored variants in `coding-1-depth-fall-2026.ts` were re-read against `coding-k12-depth` evidence statements, `planner.ts` segment selection, and `adaptive-state.ts` `deriveResponseMethods`.
- Re-derived answer keys, bin sorts, and rubric levels before inspecting marked keys; checked `HAND_PLAN_SVG` label coordinates (`GOAL`, `STEPS`, `CHECK`).

### Findings and fixes

- **High — `c1d-ap11-ind-03` planner reachability (`planner.ts` L626)**: `c1d-ap11-ind-03` (`type: "draw"`, the step-card generation activity for `1A-AP-11`) was authored third in `independent_practice`, so `independentOrdered.slice(0, 2)` omitted it from every planned session. Reordered `c1d-ap11-ind-03` ahead of `c1d-ap11-ind-01` and `c1d-ap11-ind-02` so `independent_practice` serves `c1d-ap11-ind-03` with `responseMethodOptions: ["drawing"]` (verified in `deriveResponseMethods` via `pixel` capability `"draw"`), and updated `c1d-ap11-ind-03` prompt wording (`"Draw 3 small, clear step cards"`).
- **Medium — `levelAdaptations` `responseModes` consistency**: `STANDARD`, `SUPPORTED`, and `LOW_VERBAL` declared `["selection", "manipulation"]` / `["selection", "pointing", "manipulation"]` without `"drawing"`. Added `"drawing"` to all three levels and updated `STANDARD` and `LOW_VERBAL` descriptions to include drawing 3 step cards.
- **Low — stale header comment**: Updated the file header note to reflect natural bin sorting and seeded choice shuffling in the step renderer (`k-lesson-steps.ts` and `tutorSurfaceResponseNormalizer.ts`).
