# `coding-2-depth-fall-2026` · review notes (K12-7)

Pack source: `packages/content-pack/src/seeds/coding-2-depth-fall-2026.ts` (export `coding2DepthFall2026`).
Tutor: `pixel`. Graph: `coding-k12-depth` (reviewed). Band label: grade 2. Version 1.0.0.

**Status.** Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read.

No person has read this content. The authoring agent re-derived every key, read every variant, and rendered every picture to an image and looked at it; that is self-checking, not review. A second AI agent then red-teamed the pack and changed it (see "Independent red-team pass" at the end); that is also not a human review. Section 10 and the red-team section list what a person must still judge.

## 1. What this pack is for

Three grade-2 skills had assessment items and skill mappings but no lesson:

| Skill | Title | CSTA | Prerequisite |
| --- | --- | --- | --- |
| `csta.depth.2.AP.13` | Give credit for ideas I borrow | 1A-AP-13 | none (graph entry point) |
| `csta.depth.2.AP.15` | Describe how I built and improved my program | 1A-AP-15 | `csta.depth.1.AP.12` |
| `csta.depth.2.NI.04` | Use passwords to protect information | 1A-NI-04 | `csta.depth.1.DA.05` |

CSTA Level 1A is a K–2 band; this sequence teaches these at grade 2. The pack is labeled grade 2. It is not a kindergarten pack and relabels nothing.

## 2. Unit through-line: "The Robot Dance Show"

Each child builds a short program that makes Zip, a cartoon robot, dance. The build is described with block cards and snapshots; no device is needed to run the lessons.

- **AP.13.** Some parts of a show are borrowed: a picture a classmate drew, an idea a classmate shared, a picture or sound from a shared shelf. Borrowing is presented as a good way to build. The fair part is a credits board that shows who made each part. The learner's own parts keep the learner's card.
- **AP.15.** The children tell how a show was built, in order: plan, build, test, fix. Three coding words are taught and used: sequence (steps in order), repeat (do it again) and error (the result did not match the goal). A telling says what was chosen, what was changed after a test, and why. The instruction opens with "Remember the plan board: a goal, steps and a check?", which is the grade-1 prerequisite.
- **NI.04.** Each show is saved in its maker's own pretend account, Show Locker. A password is a secret that works like a key. A strong one is long and hard to guess, and it is kept private. The instruction opens with "Remember: what a tablet saves for you is called data", which is the grade-1 prerequisite.

## 3. Password safety (NI.04)

- Every secret in the pack is a made-up practice secret (`jelly-rocket-snail-drum`, `window-pickle-tiger-boat`, `sock-thunder-melon-lamp`, `mango-scooter-cloud-fork`, `candle-otter-swing-plum`, `pepper-violin-harbor-nine`, and weak ones such as `zip`, `abc`, `showlocker`, `jun7`, `Qx7`, `book`, `dance`). Every account is pretend (Show Locker, Story Shelf).
- No activity asks for, hints at or accepts a real password. Every NI.04 response is a selection or a sort. There is no typed or spoken answer field in which a learner could give one.
- `c2d-ni04-inst-01` says: "Never type or tell a real password in a lesson."
- `c2d-ni04-inst-02` says, of the strong example: "this practice secret is only for our lesson. Everyone here has seen it, so it must never be anyone's real password." (added in the red-team pass).
- Private handling is taught as: not told to friends or classmates, not posted on a wall, board or tablet. A trusted adult may help. That appears in the instruction, the reteach and the transfer (asking the librarian to help remember it counts as keeping the account safe).
- The accounts are personal, not class accounts, so that "keep it private from classmates" is consistent throughout.

## 4. Activities by skill and phase (34)

| Skill | instruction | guided | independent | formative check | reteach | transfer | summative |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `csta.depth.2.AP.13` | `c2d-ap13-inst-01`<br>`c2d-ap13-inst-02` | `c2d-ap13-guided-01` | `c2d-ap13-ind-01`<br>`c2d-ap13-ind-02` | `c2d-ap13-form-01`<br>`c2d-ap13-form-02` | `c2d-ap13-reteach-01` | `c2d-ap13-trans-01` | `c2d-ap13-summ-01` |
| `csta.depth.2.AP.15` | `c2d-ap15-inst-01`<br>`c2d-ap15-inst-02` | `c2d-ap15-guided-01` | `c2d-ap15-ind-01`<br>`c2d-ap15-ind-02` | `c2d-ap15-form-01`<br>`c2d-ap15-form-02` | `c2d-ap15-reteach-01` | `c2d-ap15-trans-01` | `c2d-ap15-summ-01` |
| `csta.depth.2.NI.04` | `c2d-ni04-inst-01`<br>`c2d-ni04-inst-02` | `c2d-ni04-guided-01` | `c2d-ni04-ind-01`<br>`c2d-ni04-ind-02` | `c2d-ni04-form-01`<br>`c2d-ni04-form-02` | `c2d-ni04-reteach-01` | `c2d-ni04-trans-01` | `c2d-ni04-summ-01` |
| `csta.depth.1.AP.12` (probe only) | — | — | — | `c2d-ap12-form-01`<br>`c2d-ap12-form-02` | — | — | — |
| `csta.depth.1.DA.05` (probe only) | — | — | — | `c2d-da05-form-01`<br>`c2d-da05-form-02` | — | — | — |

Ten per taught skill plus four probe checks. Types: narration 9, multiple choice 18, match 5, drag-and-drop 2. Fourteen activities carry one of nine inline SVG pictures.

Instruction is two short narrations per skill: `inst-01` gives the idea, `inst-02` is the worked example with the reasoning. Neither asks a scored question.

## 5. Prerequisite probes

The planner probes a real prerequisite only when the same pack carries a formative check for that prerequisite skill. AP.15 and NI.04 depend on grade-1 skills taught in `coding-1-depth-fall-2026`, so this pack carries two short formative checks for each, under the prerequisite's true skill id. They are readiness checks. This pack does not teach those two skills and carries no other phase for them.

| Probe | Prerequisite skill | Probes for | Asks | How it differs from the grade-1 pack's own checks |
| --- | --- | --- | --- | --- |
| `c2d-ap12-form-01` | `csta.depth.1.AP.12` | AP.15 | Which plan board is ready to build from (a drawing only; goal, ordered steps and check picture; goal with steps in any order) | Grade 1 asks how Mei should start a window-blind program (`c1d-ap12-form-01`); this is a judgment about three finished boards for a wave program, with different misconceptions (a plan is a picture of the character; step order does not matter in a plan) |
| `c2d-ap12-form-02` | `csta.depth.1.AP.12` | AP.15 | What to do with the check picture once the program has run | Grade 1 gives a mismatch to interpret, three pots planned and two seen (`c1d-ap12-form-02`); this asks what the check picture is for, before any result is given (it ran so it worked; the check picture is decoration) |
| `c2d-da05-form-01` | `csta.depth.1.DA.05` | NI.04 | How Theo finds his own saved show among three that look the same | Grade 1's two formative checks are about an unsaved change and about what counts as data; finding by label is practiced there (guided and independent practice) and scored in the summative, but has no formative check. New context (dance shows), new misconceptions (position tells which is mine; saved work cannot be found again) |
| `c2d-da05-form-02` | `csta.depth.1.DA.05` | NI.04 | Which of three things is data the tablet is keeping | Grade 1 uses a watering-can drawing with a screen and a Save button as distractors (`c1d-da05-form-02`); this uses a dance show with an idea not yet added and the charger |

None reuses a prompt or scenario from the grade-1 pack or from the v3 bank. Each carries `role:prerequisite-probe` and `misconception:` tags, the three served levels and a LOW_VERBAL variant.

On a miss, the sensible next step is the grade-1 lesson for that skill in `coding-1-depth-fall-2026`. This pack cannot reteach it.

Checked with the production-mode planner: the AP.15 plan opens with a `prerequisite_check` segment on `csta.depth.1.AP.12` citing `c2d-ap12-form-01` and `-02`; the NI.04 plan opens with one on `csta.depth.1.DA.05` citing `c2d-da05-form-01` and `-02`. AP.13 has no prerequisite, so its plan opens with its own two formative checks, which are written to stand alone.

## 6. What differs by level

Every activity declares STANDARD, SUPPORTED and LOW_VERBAL. The skill, the keyed answer and the choices are the same at all three.

| | STANDARD | SUPPORTED | LOW_VERBAL |
| --- | --- | --- | --- |
| Prompt | Base prompt, read aloud | Base prompt (no separate variant) | Re-authored variant on every activity: short phrases that restate the situation and ask the whole question |
| Demand | Choose, sort or tag | Same | Same; no item becomes a free one-word turn |
| Representation | Picture where the task names one | Same, with the worked example shown again before practice | Same pictures |
| Support | Replay of the prompt | One idea at a time, choices read one by one, extra thinking time | Choices and cards read one at a time before answering; the one hint is kept on guided items only |
| Vocabulary | credit, credits board, sequence, repeat, error, plan, test, fix, password, practice secret, private | Same | Same content words; linking language removed |
| Action | Select, or select-then-place | Select or point | Touch or point. Instruction and reteach ask the learner to point along (not scored) |

**NON_VERBAL and PRE_SYMBOLIC.** `pixel` does not serve these levels, and this pack claims no lesson loop for them. The publish floor requires every pack to carry at least three activities at each of the five levels, so:

- NON_VERBAL variants (touch, point or look; no speech) are authored on each taught skill's first instruction, guided practice, first formative check and summative: 12 activities. They are the same keyed tasks with speech removed.
- PRE_SYMBOLIC variants are authored on each taught skill's first instruction and reteach only: 6 activities. They are facilitator-led real-object routines (linking a made thing to the person who made it; trying a build, seeing it fall and changing one thing; a lidded box that opens with the learner's own key card). Each script says it is not scored as the grade-2 skill, and the NI.04 scripts say no real password is involved. They sit only on unscored phases.

## 7. Formative checks: what each distractor signals

| Check | Distractor (choice id) | Misconception | Suggested next step |
| --- | --- | --- | --- |
| `c2d-ap13-form-01` | Zainab credited for everything (`all-me`) | Everything in my program is mine | `c2d-ap13-reteach-01` (name tags on a poster) |
| | Jun credited for everything (`all-jun`) | Borrowing one part means none of it is mine | `c2d-ap13-ind-02` (sort: made by Theo, or shared with him) |
| `c2d-ap13-form-02` | "Add nothing, because it was only an idea" (`only-idea`) | Ideas do not need credit | `c2d-ap13-inst-01` ("A classmate shares a great idea") |
| | "Take the move out, because borrowing is not allowed" (`remove`) | Borrowing is not allowed | `c2d-ap13-reteach-01` ("Is it a problem to use Jun's star? No, it makes the poster better") |
| `c2d-ap15-form-01` | "Test, plan, fix" (`test-first`) | Testing comes before planning | `c2d-ap15-reteach-01` (first, next, last story cards) |
| | "Plan, fix, test" (`fix-before-test`) | A fix comes before the test that shows the error | `c2d-ap15-reteach-01`, then `c2d-ap15-form-02` |
| `c2d-ap15-form-02` | "She picked a repeat card" (`picked`) | A first choice is the same as a change after testing | `c2d-ap15-inst-02` (what I chose, what I changed and why) |
| | "Zip would clap three times" (`wanted`) | The wanted result is the change | `c2d-ap15-inst-02`, then `c2d-ap15-ind-02` |
| `c2d-ni04-form-01` | `abcabcabcabcabcabcabcabcabc` (`pattern`) | Long is enough even when it is an easy pattern | `c2d-ni04-inst-02` (two checks: long, and hard to guess) |
| | `Qx7` (`short-odd`) | Odd letters make a short secret strong | `c2d-ni04-reteach-01` (one tap against a long knock) |
| `c2d-ni04-form-02` | "Swap secrets, because that is fair" (`swap`) | Sharing is fine when it is a fair trade | `c2d-ni04-reteach-01` ("anyone who saw it can open my box") |
| | "Whisper it so nobody else hears" (`whisper`) | Telling one friend quietly keeps it private | `c2d-ni04-ind-02` (sort: stays safe, or others could get in) |
| `c2d-ap12-form-01` (probe) | A drawing of Zip only (`picture-only`) | A plan is a picture of the character | Grade-1 lesson for `csta.depth.1.AP.12` |
| | Steps in any order (`any-order`) | The order of planned steps does not matter | Grade-1 lesson for `csta.depth.1.AP.12` |
| `c2d-ap12-form-02` (probe) | "Put it away, because the program already ran" (`put-away`) | It ran, so it worked | Grade-1 lesson for `csta.depth.1.AP.12` |
| | "Color it in to finish the plan" (`color`) | The check picture is decoration | Grade-1 lesson for `csta.depth.1.AP.12` |
| `c2d-da05-form-01` (probe) | "Open the one at the top" (`top`) | Position tells which one is mine | Grade-1 lesson for `csta.depth.1.DA.05` |
| | "Make the show again from the start" (`again`) | Saved work cannot be found again | Grade-1 lesson for `csta.depth.1.DA.05` |
| `c2d-da05-form-02` (probe) | "The new move he is thinking of" (`idea`) | Something not yet added is already stored | Grade-1 lesson for `csta.depth.1.DA.05` |
| | "The tablet's charger" (`charger`) | Data is a part of the device | Grade-1 lesson for `csta.depth.1.DA.05` |

In `c2d-ni04-form-01` the easy-pattern distractor is longer than the key on purpose, so that "pick the longest" does not find the answer.

## 8. Transfer tasks

| Task | Same construct because | Differs from practice by |
| --- | --- | --- |
| `c2d-ap13-trans-01` (a talking story for the kindergarten class) | The learner still attaches the right maker or source to each part and keeps their own parts as their own | A different kind of program; three credit cards instead of two, including a built-in source; the maker's own work is two different kinds of thing (words and code) |
| `c2d-ap15-trans-01` (a pen robot that draws a flower) | The learner still picks the telling that puts plan, test and fix in order, uses the coding word correctly and links the change to the plan | New project type. The two wrong tellings each break one thing: the order (fix told before the test) or the word (the mismatch called a sequence, and the plan told last) |
| `c2d-ni04-trans-01` (the Story Shelf reading account in the library corner) | The learner still judges both the strength of a practice secret and how it is handled | New place and account; five judgments in one sort; a trusted adult helping is one of the cards that keeps the account safe |

Contexts are tagged `context:talking-storybook`, `context:pen-robot-drawing`, `context:library-reading-account`; the taught context is `context:robot-dance-show`.

## 9. Summative tasks and rubrics

Every rubric scores only what the prompt asks, in three observable levels, and ends with the same independence criterion (with help / after one hint / on their own).

- `c2d-ap13-summ-01` (drag-and-drop, four parts): the learner is told who made what and tags each part Me, Priya or School sound shelf (parts changed in the red-team pass: own zigzag move and confetti picture, Priya's star jump, a cheer sound from the school sound shelf). Criteria: credits the two borrowed parts; keeps the Me tag on the two own parts; independence. The facts are given in the prompt, as in the evidence statement; what is scored is attaching them rather than claiming everything.
- `c2d-ap15-summ-01` (drag-and-drop, five snapshots): tags FIRST (the goal card), NEXT (the first sequence and the test that shows the error), LAST (the moved card and the second test). The prompt gives the counts (one, two, two) but not which snapshot goes where. Criteria: development order; independence.
- `c2d-ni04-summ-01` (multiple choice): one plan has a long practice secret kept private; one has the same secret written on the class board; one has a short, guessable secret kept private. Criteria: protects the account (secure / one of the two protections / does not settle); independence.

## 10. Where a support would change what is measured, and what a person must check

**Supports that would change the construct**

- **Coding-word meanings (AP.15).** `img-coding-words` shows each word with its meaning. It is attached to the instruction and to the guided item only. It is not attached to `c2d-ap15-ind-01`, and that item's LOW_VERBAL support says the three words are named aloud without their meanings. Reading the meanings aloud there would turn a terminology task into matching.
- **Pointing out length (NI.04).** Saying "this one is long" or counting a secret's words for the learner gives the answer. Reading the secrets aloud does not. `img-knock-patterns` carries no "easy" or "hard" captions for the same reason.
- **Fewer choices at LOW_VERBAL.** If a surface drops one of three choices, a formative check loses one of its two misconception distractors. The checks are diagnostic only with all three shown.
- **Authored order.** The kindergarten step renderer shows choices, cards and bins in authored order and does not shuffle. After the red-team pass the key is in the first, second and third position 4, 7 and 7 times. Every sort or tag task has a tag shared by two or more cards, so placing card 1 in bin 1, card 2 in bin 2 never solves a task. The renderer builds the bins from the cards in authored order, so the first card always belongs in the first bin; that cannot be authored away (see the red-team section).

**For a person to check**

1. **Password advice.** The pack teaches length and unpredictability over short "odd-looking" secrets, and passphrases of unrelated words. Confirm this matches current guidance and district policy, including what it says about adults helping with children's passwords. Confirm teachers will not reuse a practice secret from the pack for anything real.
2. **Credit and permission (AP.13).** Borrowed parts in the lessons are shared with permission ("she said I could use it") or come from a shelf put there for classes to use. The pack teaches credit; it does not teach when borrowing needs permission. Confirm that is enough for your programs.
3. **Read-aloud of choices.** Choice and card labels are text; the step renderer's "hear again" control speaks the prompt only. Confirm the serving surface reads choices aloud. Check how strings such as `abcabcabcabcabcabcabcabcabc`, `Qx7` and `jun7` sound when a device reads them.
4. **AP.15 summative grouping.** Two snapshots share NEXT and two share LAST. Confirm that reads naturally to a seven-year-old after the lesson's "first the plan, next the build, then the test, last the fix".
5. **Length.** Narrations run about 85–135 words; `c2d-ni04-reteach-01` is the longest.
6. **Pictures.** Nine SVGs: `img-credits-board`, `img-made-or-shared`, `img-poster-name-tags`, `img-project-snapshots`, `img-coding-words`, `img-bridge-story`, `img-practice-secrets`, `img-locked-open`, `img-knock-patterns`. Look at each on a real device.
7. **PRE_SYMBOLIC scripts.** Check materials and safety: large blocks, large stickers, a large toy car, a lidded box and a key card.
8. **Invented names.** Zip, Show Locker and Story Shelf are made up. Two earlier names were changed during authoring because they resembled product names. Check the remaining ones against products your schools use. Learner names: Aiyana, Jun, Mateo, Priya, Theo, Zainab.
9. **Standards text.** The CSTA codes are taken from the graph's `frameworkRefs`. The author did not compare the graph's wording with the published standard.
10. **Assessment items.** The author read the 18 v3 bank items for the three taught skills and the 12 for the two probed skills and avoided their scenarios. The verifier checks only for a reused prompt. The nearest in structure: `c2d-ap15-trans-01` (a repeat count that falls short, then is raised) and bank item `k12.v3.csta.depth.2.ap.15.e1.on_level` (hops that land short, then one more hop). The setting, numbers and task differ. A person should confirm that is far enough apart.

## 11. Observations about the graph

- **AP.15 vocabulary.** The evidence statements use sequence, repeat and error. Loops and debugging are taught by `csta.1A.AP.10` and `csta.1A.AP.14` in `csta-coding-k2`, which this graph does not list as prerequisites of AP.15. The instruction defines all three words, so the lesson stands alone, but a learner who has never used a repeat block meets the idea here for the first time.
- **NI.04 scope.** The description says "keep my device and information safe". The evidence statements cover a pretend account only. Device lock screens are not taught.
- **NI.04 prerequisite.** `csta.depth.1.DA.05` as the prerequisite is used literally: the password protects saved data.
- **AP.13.** Marked a graph-local entry point whose real prerequisite (`csta.1A.AP.10`, making a simple program) sits in another graph; the planner cannot probe it from this pack.
- **Kindergarten anchoring.** The universe objectives (`u.coding.csta.1a-ap-13`, `-ap-15`, `-ni-04`) are met here by grade-2 skills. A kindergarten or grade-1 learner assigned one of them is served this grade-2 labeled pack through the K–2 band group. For that reason the instruction says "Remember the plan board" and "Remember: what a tablet saves is called data" rather than "in grade 1 you learned".
- **Misconception taxonomy.** The tutor's pedagogy pack keys its misconception entries by skill-id prefix. No prefix matches `csta.depth.`, so plans for these skills carry no misconception hypotheses. This is outside the pack.

## 12. Verification run by the author

```
pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs \
  packages/content-pack/src/seeds/coding-2-depth-fall-2026.ts coding2DepthFall2026 pixel
```

Exit 0. The three taught skills: 7/7 phases, bound at STANDARD, SUPPORTED and LOW_VERBAL. `csta.depth.1.AP.12` and `csta.depth.1.DA.05` are reported as prerequisite probes (formative check only). Structural validator and publish floor clean; no bank-prompt reuse. For AP.15 and NI.04 the verifier's line starts at `concept` because it lists only segments on the objective skill; the plan itself opens with a `prerequisite_check` segment on the grade-1 prerequisite.

Also run: `tsc --noEmit -p packages/content-pack` (no errors), and the source validators (`validate.ts`, `validate-floor.ts`) at the real clock (no issues).

Not done: no person has read the content; nothing was tried with a learner; the pack is not yet in `packages/content-pack/src/seeds/index.ts` or in `pixel`'s `defaultContentPackRefs`, so the package test suite does not cover it yet.

## Independent red-team pass

Performed on 2026-11-16 by a second AI agent (`redteam-coding`) that did not write this pack. **This is not a human subject-specialist review** and does not replace one; it is one more automated read. Everything below was done by that agent.

### What was checked

All 34 activities and every authored variant were read (no sampling). For each keyed task the answer was worked out before the marked key was looked at; for each sort and tag task the whole target arrangement was re-derived, including the bin order the step renderer produces (`binsOf` in `services/tutor-svc/src/lib/k-lesson-steps.ts` builds bins from the cards' `value`s in first-appearance order). The evidence statements of the three taught skills and the two probed skills were read from `coding-k12-depth`. The 30 v3 bank items for those five skills were read and compared by scenario, not only by prompt text. All nine SVGs were rendered with Chromium and compared with the prompt and `alt` of every activity that uses them. The production-mode planner was run for each taught skill at STANDARD to see the served order (two checks open the lesson, the summative is served before the transfer), and at NON_VERBAL and PRE_SYMBOLIC to confirm no loop binds there (the planner refuses both with `no_usable_content`). A script checked key counts, key positions, `misconception:` tags against choice ids, duplicate prompts and distractor sets, declared levels against authored variants, and the banned words.

Password safety (NI.04) was read line by line: every secret is fictional, every account is pretend, no item has a typed or spoken answer, nothing asks for a personal detail, and the handling advice (long and hard to guess; private from classmates; a trusted adult may help) is the same in the instruction, practice, checks, reteach, transfer and summative. Credit (AP.13) is taught as fair and honest, borrowing is called a good way to build, and the "borrowing is not allowed" idea appears only as a tagged misconception.

No wrong answer key, no number mismatch, no picture that contradicts its prompt and no speech demand at NON_VERBAL was found. PRE_SYMBOLIC variants sit only on unscored narration.

### Findings and changes

| # | Severity | Activity | Finding | Change made |
| --- | --- | --- | --- | --- |
| 1 | high | `c2d-ap15-summ-01` | The five snapshots were authored FIRST, NEXT, NEXT, LAST, LAST, and the prompt says "One snapshot is FIRST. Two are NEXT. Two are LAST." The renderer shows cards in authored order, so tagging them in the order shown, without reading them, earned full credit on the exit task. | Cards reordered to FIRST, NEXT, LAST, LAST, NEXT (goal; first sequence; moved the bow card; ran it again; ran it and saw the error). The key and the bin order (FIRST, NEXT, LAST) are unchanged; the one valid development order was re-derived. |
| 2 | medium | `c2d-ap13-trans-01` | It had the same placement pattern as `c2d-ap13-summ-01` (bin 1, 2, 1, 3), and the summative is served immediately before it, so the transfer could be answered by repeating positions. | Transfer cards reordered (owl picture, story words, page-turn sound, page-turn code: bin 1, 2, 3, 2). |
| 3 | medium | `c2d-ap13-summ-01` | Not a fresh instance: "Jun painted the … curtain" repeated the guided item's key (curtain, Jun) and "order of the moves" repeated a card of `c2d-ap13-ind-02`. Both own parts were moves and both borrowed parts were media, so "moves are mine" found the key. The prompt asked "who made it" although one tag is a shelf. | New parts: own zigzag move and own confetti picture; Priya's star jump; a cheer sound from the school sound shelf (choice ids `star-jump`, `confetti`). The prompt now asks for "the tag that says whose it is". Rubric descriptors and both variants updated to match. |
| 4 | medium | `c2d-ni04-inst-02` | The lesson said practice secrets are "just for learning" but never said the strong examples must not be used for real. A child could take `jelly-rocket-snail-drum`, which is printed in a published pack, as a real password. | Added to the worked example (base and LOW_VERBAL): "this practice secret is only for our lesson. Everyone here has seen it, so it must never be anyone's real password." |
| 5 | medium | `c2d-ni04-ind-02`, `c2d-ni04-trans-01`, `c2d-ap15-ind-01` | Answer-by-position patterns. Every two-bin sort in both coding packs placed its cards bin 1, 2, 2, 1 (the NI.04 transfer repeated that for its first four cards), and `c2d-ap15-ind-01` listed its cards in bin order. | `c2d-ni04-ind-02` reordered to 1, 2, 1, 2; `c2d-ni04-trans-01` to 1, 2, 2, 2, 1; `c2d-ap15-ind-01` to repeat, sequence, error, repeat (its LOW_VERBAL prompt names the words in the new bin order). `c2d-ap13-ind-02` keeps 1, 2, 2, 1 and is now the only sort in this pack with that pattern. "Safe" stays the first bin so the bins still match the closed and open lock in the picture. No arrangement lists the cards in bin order. |
| 6 | low | `c2d-ap12-form-02`, `c2d-ap13-ind-01`, `c2d-ni04-guided-01`, `c2d-ni04-ind-01` | Key positions: the second opening check was keyed first in two of three lessons, and the first independent choice item was keyed first in all three. | `c2d-ap12-form-02` key moved to position 3, `c2d-ap13-ind-01` to 3, `c2d-ni04-guided-01` to 1, `c2d-ni04-ind-01` to 2. Positions are now 4 / 7 / 7. |
| 7 | low | `c2d-ap15-form-02` | The telling said "After my test, I swapped two cards" and the question asked for "a CHANGE she made after a test": answerable by matching the phrase. | Telling rewritten: "Then I ran my program, and Zip waved at the end where I wanted a spin. So I swapped the wave card for a spin card." Key label: "She swapped one card for another". Choice ids and misconception tags unchanged. |
| 8 | low | `c2d-ap15-form-01`, `c2d-ap15-form-02` | Both checks used the summative's story (Zip bows too early; the bow card is moved), so a learner who met them first knew which summative snapshot was the fix. | `c2d-ap15-form-01` is now an extra kick card that is taken out; `c2d-ap15-form-02` a wrong card that is swapped (see 7). |
| 9 | low | `c2d-ni04-ind-01` | In every NI.04 item the key was the only hyphenated choice, so the format found the answer. `showlockershowlockershowlocker` is also unreadable aloud. | Distractor changed to `show-locker-show-locker`: hyphenated and as long as the key, but only the account's own name twice. |
| 10 | low | `c2d-ap13-form-01` | This check opens the AP.13 lesson before any teaching and used "credits board" without saying what one is. | One sentence added (base, LOW_VERBAL, NON_VERBAL): "A credits board shows who made each part." |
| 11 | low | `c2d-ap15-inst-01` (PRE_SYMBOLIC) | The routine topples a block tower on purpose with no word about the blocks or the learner's reaction. | Script now asks for large, light blocks (foam or cardboard), tips the tower away from the learner, and stops to comfort a learner the fall upsets. |

The review-note sentences that these changes made stale (the AP.13 summative description, key-position counts, the status paragraph, the password-safety list) were corrected in place.

### Left for a person

1. **Bin order and first card (renderer, outside this pack).** Bins are built from the cards in authored order, so the first card of every sort always belongs in the first bin. Authoring cannot remove that. A stable sort or a seeded shuffle of bins and choices in the renderer would.
2. **Choices are not read aloud by the step surface.** "Hear again" speaks the prompt only. The tellings in `c2d-ap15-trans-01` are two sentences each. Check how `abcabcabcabcabcabcabcabcabc`, `Qx7` and `jun7` sound when a device or an adult reads them.
3. **AP.15 summative scores order only.** Pairing a coding word with an action and naming a choice and a change (the rest of the evidence statements) are in practice, the checks and the transfer, not in the exit task.
4. **NI.04: the learner never uses a secret in a practice sign-in.** Evidence statement 2 says "uses the fictional secret in a practice sign-in". The pack has no typed input on purpose, so that part is described, not performed.
5. **NI.04 instruction against the bank.** `c2d-ni04-inst-02` rejects `zip` because it is the robot's name. Bank item `k12.v3.csta.depth.2.ni.04.e0.harder` offers a pretend dog's name, `Pip`, against four hyphenated words. The idea is the construct, but the two are close; a person should decide whether the worked example should use a different kind of weak secret.
6. **`c2d-ap15-trans-01`.** The keyed telling follows the sentence pattern of the worked example's telling, and the author's note already compares it with a bank item. A person should confirm it is far enough from both.
7. **Password advice and policy.** Passphrases of unrelated words, and a librarian or teacher as the trusted adult who may help, should be checked against district guidance. Teachers should be told not to reuse any secret printed in the pack.
8. **Credit and permission.** The pack teaches credit, not when borrowing needs permission (the author's section 10 says so).
9. **`img-knock-patterns`.** The word "stomp" fills its pill edge to edge; it is readable at the rendered size but should be looked at on a small screen.
10. **`c2d-ni04-ind-01`** now needs the learner to see that the account's own name is easy to guess even when it is long and hyphenated. That is the intended construct ("hard to guess"), but it is harder than before; watch the miss rate.

### Verification after the changes

```
pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs \
  packages/content-pack/src/seeds/coding-2-depth-fall-2026.ts coding2DepthFall2026 pixel
```

Exit 0: `✓ structural + publish floor clean; every checked skill binds a full loop at every declared level; no bank-prompt reuse.` `tsc --noEmit -p packages/content-pack` reports no errors. The pack's content digest changed with the edits; any ledger that records it must be regenerated by the coordinator. Nothing was tried with a learner.

## Round 2

Authoring updates completed for §4.7 (version remains `1.0.0`, unpublished; existing activity IDs preserved):

- **`c2d-ap15-summ-02`** (added, `type: "multiple_choice"`, `phase: "summative"`, `csta.depth.2.AP.15`): closes the Section D evidence gap by requiring the learner to identify the test error (`walked instead of turning`), the card swap (`swapped walk for turn`), and the link to the goal (`names-error-and-change` + `INDEPENDENCE`).
- **`c2d-ni04-summ-02`** (added, `type: "drag_drop"`, `phase: "summative"`, `csta.depth.2.NI.04`) with new asset **`img-practice-signin`** (`PRACTICE_SIGNIN_SVG`): closes the Section D evidence gap for using a fictional practice secret (`cloud-pickle-robin-star`) in a pretend Show Locker sign-in while rejecting public read-aloud and weak secret choices (`mateo123`), scored on `selects-practice-secret`, `chooses-safe-signin-action`, and `INDEPENDENCE`.
- **`c2d-ni04-inst-02`** & **`img-practice-secrets`** (`PRACTICE_SECRETS_SVG`): replaced weak-secret example `'zip'` with `'fun'` so it does not overlap with the robot's name `Zip`.
- **`releaseNotes`**: updated activity count (36), asset count (10), and Round 2 summary while preserving the `owner-attested:2026-11-16` wording.

### Pedagogical misconception note (C4)

`csta.depth.2.AP.15` now matches an existing debugging misconception entry in `services/tutor-svc/src/agent/pedagogy/`; `csta.depth.2.AP.13` (attribution/credit) and `csta.depth.2.NI.04` (passwords/security) remain uncovered in pedagogy because no existing entry fits their text and no new entries were synthesized.

### Round 2 verification

- `pnpm --filter @aivo/content-pack build` exited 0.
- `pnpm -s k12:verify-pack packages/content-pack/src/seeds/coding-2-depth-fall-2026.ts coding2DepthFall2026 pixel` exited 0 (`✓ structural + publish floor clean; every checked skill binds a full loop at every declared level; no bank-prompt reuse.`).
- Not done: no human specialist read, no live learner or device execution, and practice-secret wording was not checked against any district policy.

## Independent red-team pass (Round 2)

Performed on 2026-11-16 by an independent AI review pass (separate from the Round 2 authoring agent; **AI pass only, not a human subject-specialist review**).

### What was checked

- All 36 activities and authored variants in `coding-2-depth-fall-2026.ts` were re-read against `coding-k12-depth` evidence statements, `c2d-ap15-summ-02` and `c2d-ni04-summ-02` additions, and SVG coordinates (`PRACTICE_SECRETS_SVG`, `PRACTICE_SIGNIN_SVG`).

### Findings and fixes

- **Medium — `PRACTICE_SIGNIN_SVG` text/box overlap**: `"Practice secret:"` at `x='34' font-size='11'` touched the left border of the dotted input box at `x='114'`. Shifted the label to `x='30' font-size='10'` and the dotted input box to `x='118' width='76'` (`x='156'` for `'?'`) so there is clear horizontal margin.
- **Low — `c2d-ap15-summ-02` distractor alignment**: Choice `only-change` read `"I added a turn card so Zip could try a new dance move."`, whereas the prompt states Nadia swapped the walk card for a turn card. Changed to `"I swapped in a turn card so Zip could try a new dance move."` so it aligns with the vignette while still omitting the error and goal link.
- **Low — stale header comment**: Updated the file header comment to reflect natural bin sorting and seeded choice shuffling in `k-lesson-steps.ts` and `tutorSurfaceResponseNormalizer.ts`.
