# `math-1-fall-2026@2.1.0` · review notes (K12-7)

Source: `packages/content-pack/src/seeds/math-1-fall-2026.ts` (export `math1Fall2026`), graph `ccss-math-1-8`, tutor `nova`.

**Who wrote this and what "reviewed" means here.** Every activity added in 2.1.0 is agent-authored (two of them were agent-drafted earlier and are promoted here). No subject specialist has read them. A second AI agent then re-checked and changed the additions; its findings are in the last section, "Independent red-team pass", and sections 1–10 below have been brought up to date with those changes. The review of record is the project owner's direction of 2026-11-16 that agent-authored content be marked reviewed; the pack's release notes record it as the owner attestation `owner-attested:2026-11-16` and say that it names no individual reviewer and is not an independent subject-specialist read. These notes are written so that a human reviewer can do that read.

## 1. What changed from 2.0.0

- 20 activities → 50: **28 new + 2 promoted from the nova draft supplement**. No 2.0.0 activity, variant, key, rubric or asset was edited, reordered or removed. `packages/content-pack/src/__tests__/superseded-seeds.test.ts` (retained 2.0.0 copy vs. current) passes against this source.
- 7 assets → 29 (22 new inline SVGs).
- `version` 2.0.0 → 2.1.0, `reviewedAt` → 2026-11-16, release notes prepended; `publishedAt`, reviewer identity and `standards` unchanged (no new framework code is taught).
- Additions sit at the end of each phase section of the file under an `added in 2.1.0` comment. New ids are `math-1-<skill>-<phase>-<nn>` with skill = `oa` (1.OA.A.1), `tens` (1.NBT.B.2), `add` (1.NBT.C.4), `time` (1.MD.B.3), `geo` (1.G.A.2) and the pack's own phase tokens (`inst`, `guided`, `form`, `reteach`, `ind`, `trans`, `summ`). The 2.0.0 ids (`math-1-<phase>-<nn>`) are untouched, so nothing collides.

### Added activity ids (30)

- instruction: `math-1-add-inst-01`, `math-1-time-inst-01`, `math-1-geo-inst-01`
- guided_practice: `math-1-tens-guided-01`, `math-1-add-guided-01`, `math-1-geo-guided-01`
- independent_practice: `math-1-oa-ind-01` (promoted), `math-1-tens-ind-01`, `math-1-tens-ind-02`, `math-1-add-ind-01`, `math-1-time-ind-01`, `math-1-geo-ind-01`
- formative_check: `math-1-oa-form-01`, `math-1-tens-form-01`, `math-1-add-form-01`, `math-1-time-form-01`, `math-1-geo-form-01`
- reteach: `math-1-tens-reteach-01`, `math-1-add-reteach-01`, `math-1-time-reteach-01`, `math-1-geo-reteach-01`
- transfer: `math-1-oa-trans-01` (promoted), `math-1-tens-trans-01`, `math-1-add-trans-01`, `math-1-time-trans-01`, `math-1-geo-trans-01`
- summative: `math-1-tens-summ-01`, `math-1-add-summ-01`, `math-1-time-summ-01`, `math-1-geo-summ-01`

### Promoted drafts (supplement `math-1-fall-2026@2.0.0` in `services/tutor-svc/src/content-packs/drafts/nova.draft.ts`, now deleted)

| draft id | new id | changed on promotion |
|---|---|---|
| `draft-math-1-oa-ind-01` ("Ducks on the pond") | `math-1-oa-ind-01` ("Frogs on the log") | On promotion the numbers were kept (7 + 6 = 13; distractors 12 and 1). **The red-team pass then changed them to 7 + 4 = 11 (distractors 10 and 3)**, because 13 is also the answer to the worked example and the guided item (8 + 5) that come straight before it. Four fixes on promotion: (1) the story moved from ducks on a pond to frogs on a log, because v3 bank item `k12.v3.ccss.math.1.oa.a.1.e1.easier` is a ducks-on-a-pond story and the authoring brief forbids reusing a bank scenario; (2) the LOW_VERBAL variant asked for a spoken number on a keyed choice item ("Say how many"), which cannot be scored against the key, so it now asks for a tap; (3) the NON_VERBAL variant played a spoken count-on from seven to the answer, which reveals the sum in independent practice, so it now offers silent tap-to-count; (4) that variant told the learner to tap ducks that had no picture, so the item now carries a counters asset (now `img-frog-counters-7-plus-4`). |
| `draft-math-1-oa-trans-01` ("Board-game points: how many more?") | `math-1-oa-trans-01` ("Board-game points: nine more") | On promotion the draft's compare story was kept (15 vs 9, "how many more"), with its speech-only LOW_VERBAL variant and its pre-matched NON_VERBAL picture fixed. **The red-team pass then replaced the story**: nothing in the pack teaches a compare story, so the transfer is now an add-to story (the taught type) in the same board-game context — 5 + 9 = 14, distractors 13 and 4. Only the id and the `context:board-game` tag are left of the draft. |

Both drafts used the helper `levels(LEVELS_STD_TO_NV)`; the pack writes the same four levels out literally.

## 2. Unit through-line

The pack's five skills are two strands plus two stand-alone loops.

- **Numeracy ladder (grade-1 rungs):** word problems within 20 (`1.OA.A.1`) → a two-digit number is tens and ones (`1.NBT.B.2`) → add a multiple of ten to a two-digit number by changing only the tens (`1.NBT.C.4`). The new `1.NBT.C.4` instruction opens "You already know that 34 is 3 tens and 4 ones" and reuses the number 34 from the `1.NBT.B.2` instruction, so the later rung is taught as a use of the earlier one. The graph makes `1.NBT.B.2` the prerequisite of `1.NBT.C.4`, and the planner opens a `1.NBT.C.4` plan with the `1.NBT.B.2` formative checks (`math-1-form-02`, `math-1-tens-form-01`). The ladder continues in `math-2-fall-2026` (fluency within 20 → hundreds, tens and ones → add and subtract within 100); math-2 carries prerequisite probes for the two grade-1 rungs its skills depend on.
- **Time (`1.MD.B.3`)** and **composing shapes (`1.G.A.2`)** each complete their own loop.

Each loop is: instruction (one worked example with the check said aloud) → guided practice (one cue) → independent practice (no cue) → formative check (tagged misconceptions) → reteach (a different representation, ending in one step for the learner) → transfer (new context) → summative (rubric: accuracy + how much help).

## 3. Activities by skill and phase

Levels served: S standard, U supported, L low-verbal, N non-verbal. Activities without **(new)** / **(promoted)** are 2.0.0 content.

**ccss-math.1.OA.A.1** — add and subtract within 20 (word problems)

| phase | activities |
|---|---|
| instruction | `math-1-inst-01` [SULN] |
| guided_practice | `math-1-guided-01` [SULN] |
| independent_practice | `math-1-ind-01` [SUL]<br>`math-1-ind-05` [SUL]<br>`math-1-oa-ind-01` **(promoted)** [SULN] |
| formative_check | `math-1-form-01` [SUL]<br>`math-1-oa-form-01` **(new)** [SULN] |
| reteach | `math-1-reteach-01` [SULN] |
| transfer | `math-1-oa-trans-01` **(promoted)** [SULN] |
| summative | `math-1-summ-01` [SULN] |

**ccss-math.1.NBT.B.2** — tens and ones

| phase | activities |
|---|---|
| instruction | `math-1-inst-02` [SULN] |
| guided_practice | `math-1-guided-02` [SU]<br>`math-1-tens-guided-01` **(new)** [SULN] |
| independent_practice | `math-1-tens-ind-01` **(new)** [SULN]<br>`math-1-tens-ind-02` **(new)** [SULN] |
| formative_check | `math-1-form-02` [SU]<br>`math-1-tens-form-01` **(new)** [SULN] |
| reteach | `math-1-reteach-02` [SUN]<br>`math-1-tens-reteach-01` **(new)** [SULN] |
| transfer | `math-1-trans-02` [SULN]<br>`math-1-tens-trans-01` **(new)** [SULN] |
| summative | `math-1-tens-summ-01` **(new)** [SULN] |

**ccss-math.1.NBT.C.4** — add a two-digit number and a multiple of ten

| phase | activities |
|---|---|
| instruction | `math-1-add-inst-01` **(new)** [SULN] |
| guided_practice | `math-1-add-guided-01` **(new)** [SULN] |
| independent_practice | `math-1-ind-02` [SU]<br>`math-1-add-ind-01` **(new)** [SULN] |
| formative_check | `math-1-form-03` [SUL]<br>`math-1-add-form-01` **(new)** [SULN] |
| reteach | `math-1-add-reteach-01` **(new)** [SULN] |
| transfer | `math-1-add-trans-01` **(new)** [SULN] |
| summative | `math-1-summ-02` [SU]<br>`math-1-add-summ-01` **(new)** [SULN] |

**ccss-math.1.MD.B.3** — time to the hour and half-hour

| phase | activities |
|---|---|
| instruction | `math-1-time-inst-01` **(new)** [SULN] |
| guided_practice | `math-1-guided-03` [SULN] |
| independent_practice | `math-1-ind-03` [SUN]<br>`math-1-time-ind-01` **(new)** [SULN] |
| formative_check | `math-1-time-form-01` **(new)** [SULN] |
| reteach | `math-1-time-reteach-01` **(new)** [SULN] |
| transfer | `math-1-trans-01` [SU]<br>`math-1-time-trans-01` **(new)** [SULN] |
| summative | `math-1-time-summ-01` **(new)** [SULN] |

**ccss-math.1.G.A.2** — compose 2D shapes

| phase | activities |
|---|---|
| instruction | `math-1-geo-inst-01` **(new)** [SULN] |
| guided_practice | `math-1-geo-guided-01` **(new)** [SULN] |
| independent_practice | `math-1-ind-04` [SUN]<br>`math-1-geo-ind-01` **(new)** [SULN] |
| formative_check | `math-1-geo-form-01` **(new)** [SULN] |
| reteach | `math-1-geo-reteach-01` **(new)** [SULN] |
| transfer | `math-1-geo-trans-01` **(new)** [SULN] |
| summative | `math-1-summ-03` [SUN]<br>`math-1-geo-summ-01` **(new)** [SULN] |

Every skill now has at least one usable activity in each of the seven phases at each of the four levels (checked with the planner's own level and response-method rule, not only by reading the `functioningLevels` arrays).

## 4. What the production-mode planner binds

From `composeLearningPlan` (no scaffold, drafts off), ids shortened by dropping `math-1-`. "Probe" is the opening `prerequisite_check` segment: the graph prerequisite's formative checks where the graph declares one in this pack, otherwise the skill's own formative check.

| skill | level | probe | concept / context | worked example → guided | independent | application | transfer | reflection |
|---|---|---|---|---|---|---|---|---|
| 1.OA.A.1 | S | form-01, oa-form-01 | inst-01 | guided-01 | ind-01 | summ-01 | oa-trans-01 | summ-01 |
| 1.OA.A.1 | U | form-01, oa-form-01 | inst-01 | guided-01 | ind-01 | summ-01 | oa-trans-01 | summ-01 |
| 1.OA.A.1 | L | form-01 | inst-01 | guided-01 | ind-01, ind-05 | summ-01 | oa-trans-01 | summ-01 |
| 1.OA.A.1 | N | oa-form-01 | inst-01 | guided-01 | oa-ind-01 | summ-01 | oa-trans-01 | summ-01 |
| 1.NBT.B.2 | S | form-02, tens-form-01 | inst-02 | guided-02 → tens-guided-01 | tens-ind-01, tens-ind-02 | tens-summ-01 | trans-02 | trans-02 |
| 1.NBT.B.2 | U | form-02, tens-form-01 | inst-02 | guided-02 → tens-guided-01 | tens-ind-01, tens-ind-02 | tens-summ-01 | trans-02 | trans-02 |
| 1.NBT.B.2 | L | tens-form-01 | inst-02 | tens-guided-01 | tens-ind-01, tens-ind-02 | tens-summ-01 | trans-02 | trans-02 |
| 1.NBT.B.2 | N | tens-form-01 | inst-02 | tens-guided-01 | tens-ind-01, tens-ind-02 | tens-summ-01 | trans-02 | trans-02 |
| 1.NBT.C.4 | S | (1.NBT.B.2) form-02, tens-form-01 | add-inst-01 | add-guided-01 | ind-02, add-ind-01 | summ-02 | add-trans-01 | add-summ-01 |
| 1.NBT.C.4 | U | (1.NBT.B.2) form-02, tens-form-01 | add-inst-01 | add-guided-01 | ind-02, add-ind-01 | summ-02 | add-trans-01 | add-summ-01 |
| 1.NBT.C.4 | L | (1.NBT.B.2) tens-form-01 | add-inst-01 | add-guided-01 | add-ind-01 | add-summ-01 | add-trans-01 | add-summ-01 |
| 1.NBT.C.4 | N | (1.NBT.B.2) tens-form-01 | add-inst-01 | add-guided-01 | add-ind-01 | add-summ-01 | add-trans-01 | add-summ-01 |
| 1.MD.B.3 | S | time-form-01 | time-inst-01 | guided-03 | ind-03, time-ind-01 | time-summ-01 | trans-01, time-trans-01 | time-summ-01 |
| 1.MD.B.3 | U | time-form-01 | time-inst-01 | guided-03 | ind-03, time-ind-01 | time-summ-01 | trans-01, time-trans-01 | time-summ-01 |
| 1.MD.B.3 | L | time-form-01 | time-inst-01 | guided-03 | time-ind-01 | time-summ-01 | time-trans-01 | time-summ-01 |
| 1.MD.B.3 | N | time-form-01 | time-inst-01 | guided-03 | ind-03, time-ind-01 | time-summ-01 | time-trans-01 | time-summ-01 |
| 1.G.A.2 | S | geo-form-01 | geo-inst-01 | geo-guided-01 | ind-04, geo-ind-01 | summ-03 | geo-trans-01 | geo-summ-01 |
| 1.G.A.2 | U | geo-form-01 | geo-inst-01 | geo-guided-01 | ind-04, geo-ind-01 | summ-03 | geo-trans-01 | geo-summ-01 |
| 1.G.A.2 | L | geo-form-01 | geo-inst-01 | geo-guided-01 | geo-ind-01 | geo-summ-01 | geo-trans-01 | geo-summ-01 |
| 1.G.A.2 | N | geo-form-01 | geo-inst-01 | geo-guided-01 | ind-04, geo-ind-01 | summ-03 | geo-trans-01 | geo-summ-01 |

Things a reviewer should know about how the planner uses the content:

- The planner takes items in file order, groups at most two per segment, and only groups items that share a response method. A voice item never joins a tap item, and a drag item never joins a tap item. That is why `math-1-ind-05` (voice) is left out at S/U.
- Where only one guided item exists for a skill, the same item backs both the worked-example and the guided segment (as it already did for `1.OA.A.1`).
- For entry-point skills the "probe" is the skill's own formative check, shown before instruction. That is planner behavior, not an authoring choice.

**Evidence the first plan can produce.** Binding a loop is not the same as being able to reach mastery from it. By my reading of `services/tutor-svc/src/agent/outcome-updater.ts` (not exercised end to end), mastery counts auto-scored items only and asks for two independent successes, in two representations, plus one transfer success in a context tagged `context:<family>` that no taught item carries. Checked against each first plan:

| skill | levels | what the first plan cannot yet show | why | what 2.1.0 does about it |
|---|---|---|---|---|
| 1.OA.A.1 | S, U | a second representation | the two bound items (`math-1-ind-01`, `math-1-summ-01`) are both number-only 2.0.0 items | Nothing possible by addition: the planner takes the 2.0.0 items first. Reaches two representations at L and N. |
| 1.NBT.B.2 | all four | an auto-scored transfer in a tagged context | the 2.0.0 transfer `math-1-trans-02` is free-form, has no context tag, comes first in file order, and shares no response method with a keyed item, so it is bound alone (the planner itself labels it "unverified context") | Adds the keyed, tagged transfer `math-1-tens-trans-01`. It is bound in place of `math-1-trans-02` once that item has been shown to the learner (checked by passing it as previously exposed), and is available to replans. |
| 1.G.A.2 | S, U, N | a second representation | application binds the 2.0.0 drawing task `math-1-summ-03` (rubric-scored, not auto-scored), so the auto-scored evidence is the two drag tasks | Nothing possible by addition. `math-1-geo-summ-01` (a picture choice) is bound as the reflection item at these levels and as the application item at L. |

Every other skill and level can produce all three kinds of evidence in its first plan. For `1.MD.B.3` that is by design: clock items are all picture items, so the new summative is a drag-to-match task and the new independent item a tap item.

## 5. What differs by level

All 30 additions declare exactly STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL (the levels `nova` declares; none adds PRE_SYMBOLIC, which the tutor does not serve). STANDARD and SUPPORTED use the base prompt; the pack-level SUPPORTED statement (one sentence at a time, three choices at most, extra thinking time) applies. Every addition has three choices or three drag cards.

| | STANDARD / SUPPORTED | LOW_VERBAL | NON_VERBAL |
|---|---|---|---|
| demand | Same decision at every level: same numbers, same choices, same key. | Same. | Same. |
| wording | Full sentences, read aloud. | Short phrases that still ask the whole question ("15 balloons. 8 float away. Tap how many are left."). | One or two plain sentences built around the action ("Tap…", "Drag…"). |
| response | Tap / select; drag for the two drag tasks. | **Pointing** on every keyed item (never a spoken number); manipulation on drag tasks. | Selection or manipulation; never speech or text. |
| representation and support | Picture beside the task where the task has one. | Read-aloud of choices, repeat button, silent touch-marking of blocks. | Silent tap-to-count overlays, movable counters or pieces, large targets. |
| narration (instruction) | Listen and watch. | Count-along phrases; pointing. | Tap-along as each part lights up; no scored response. |

The supports name runtime behaviors (tap-to-count marking, snap assistance, read-aloud on touch). They are authored intent in the same vocabulary as the 2.0.0 variants; **no device run checked that the runtime provides each one**.

## 6. Formative checks: what each distractor signals

| check | correct | distractor → misconception (tag) | recommended next step |
|---|---|---|---|
| `math-1-oa-form-01` — 15 balloons, 8 float away | 7 | **23** → adds instead of subtracting (`adds-instead-of-subtracting`). **8** → counts back but says the starting number as the first count: 15, 14, …, 8 (`counts-back-from-the-start-number`). | Either miss → `math-1-reteach-01` (cross out to subtract). After 23, first re-read what happened to the balloons. |
| `math-1-tens-form-01` — 7 tens and 5 ones | 75 | **57** → reverses the places (`reverses-tens-and-ones`). **12** → adds 7 and 5 as if both were ones (`adds-tens-and-ones-as-if-all-were-ones`). | 12 → `math-1-tens-reteach-01` (ten cubes become one rod; all four levels). 57 → `math-1-reteach-02` (how many tens in 34; S/U/N), or `math-1-tens-reteach-01` at LOW_VERBAL. This check is also the prerequisite probe for `1.NBT.C.4`. |
| `math-1-add-form-01` — 32 + 40 | 72 | **36** → adds the 4 to the ones place (`adds-the-tens-to-the-ones-place`). **76** → adds 4 to both places (`changes-both-places`). | Either → `math-1-add-reteach-01` (hops of ten: the ones never change). |
| `math-1-time-form-01` — clock at 11:30 | Half past 11 | **Half past 12** → names the hour the short hand is heading to (`names-the-hour-the-short-hand-has-not-reached`). **6 o'clock** → reads the long hand as the hour (`reads-the-long-hand-as-the-hour`). | Half past 12 → `math-1-time-reteach-01` (the hour "space"). 6 o'clock → repeat `math-1-time-inst-01` (which hand tells the hour), then the reteach. |
| `math-1-geo-form-01` — square + triangle, three pictures | Picture C | **Picture A** → accepts a gap (`accepts-a-gap-between-the-pieces`). **Picture B** → accepts an overlap (`accepts-pieces-that-overlap`). | Either → `math-1-geo-reteach-01` (one piece at a time, sides lined up). |

The 2.0.0 checks (`math-1-form-01`, `-02`, `-03`) carry no misconception tags and were not changed.

## 7. Transfer tasks: same construct, new context

| task | why it is the same construct | how it differs from practice |
|---|---|---|
| `math-1-oa-trans-01` (promoted, then replaced in the red-team pass) — board game, 5 points and 9 more | An add-to story within 20 with the result unknown — the story type the instruction and the practice items teach (5 + 9 = 14). | New setting (game score), no picture at STANDARD / SUPPORTED, and the larger number comes second, so counting on from the bigger number has to be chosen, not copied. Distractors: 13 (count-on slip of one), 4 (subtracts). **Open:** compare stories ("how many more"), which 1.OA.A.1 names, are no longer touched by any item; they need their own instruction and practice before they are assessed. |
| `math-1-tens-trans-01` — ride tickets in strips of 10: 6 strips and 4 singles | A two-digit number is a count of tens and some ones (6 tens 4 ones = 64). | The tens are strips of tickets at a ticket booth, not rods, and there is no picture of blocks. Distractors: 46 (reverses the places), 10 (adds 6 and 4 as if a strip were one ticket). Bound on a later plan, after the free-form `math-1-trans-02` (section 4). |
| `math-1-add-trans-01` — 27 seeds, then 5 rows of 10 | Add a two-digit number and a multiple of ten; only the tens change (27 + 50 = 77). | The multiple of ten arrives as "5 rows of 10" in a garden, not as a numeral or as rods; the learner has to see 5 tens first. Distractors: 32 (adds 5 ones), 37 (adds one row). |
| `math-1-time-trans-01` — pool sign says 3:30, pick the wall clock | Reads a digital half-hour time and selects the analog clock that matches (evidence statement 1; it does not write a time or set a clock). | Practice goes clock → words; this goes digital time → the right analog clock, in a real place. Distractors: 3:00, and a clock with the hands swapped. |
| `math-1-geo-trans-01` — three two-triangle "diamond" quilt patches make a block | Composes a named shape and uses a composite (the two-triangle diamond from guided practice) as a piece of a larger shape — the second evidence statement. | Six triangles in two steps, in a sewing context, with the result chosen from outlines. |

2.0.0 transfers, left as found: `math-1-trans-01` (soccer one hour later) measures elapsed time, which is beyond the hour/half-hour *reading* the evidence statements describe, and serves S/U only; the new `math-1-time-trans-01` is the reading transfer at all four levels. `math-1-trans-02` (tens detective at home) is free-form, carries no `context:` tag, and also serves as the reflection item; it remains the first transfer the planner binds for `1.NBT.B.2`.

## 8. Where a support could change what is measured

- **Counters on word problems** (`math-1-oa-ind-01` picture; NON_VERBAL tap-to-count on `math-1-oa-form-01`): the learner can count all instead of counting on or recalling. 1.OA.A.1 allows objects and drawings, so the claim "solves the story" holds; the claim "uses counting on" does not follow from a correct answer.
- **`math-1-add-ind-01` shows the rods and cubes for 36 + 40**: it evidences adding tens *with a model* (evidence statement 1). Model-free addition is evidenced by `math-1-add-summ-01` and `math-1-add-form-01`, which have no picture.
- **Try-the-pieces supports** on `math-1-geo-reteach-01` and `math-1-geo-trans-01` (LOW_VERBAL / NON_VERBAL may drag pieces first): this is composing by doing rather than by predicting, which is the skill as the standard states it. The summative `math-1-geo-summ-01` no longer has this support (removed in the red-team pass): its rubric scores a first choice, and a variant that told the learner to try every set made the same task a trial at two levels and a prediction at the other two.
- **`math-1-oa-trans-01` point counters** (NON_VERBAL may tap counters to count; LOW_VERBAL may ask for them): as with the other word problems, a correct answer then shows "solves the story", not "counts on".
- **Feedback while dragging.** `math-1-geo-ind-01` keeps the 2.0.0 drag convention ("outline flashes when a piece fits", as `math-1-ind-04` does), and `math-1-geo-reteach-01` lets a piece that does not fit slide back. Both allow trial and error, so a correct final picture there is practice evidence, not first-try evidence. The drag summative `math-1-time-summ-01` has neither: its only supports are read-aloud cards and snap-to-clock, and its rubric separates "first try" from "after moving a card".
- Reading is never required: every prompt and choice is read aloud. Letter labels (A, B, C) on picture choices are spoken on touch.

## 9. Facts, figures and pictures to verify

Arithmetic and keys (each re-derived by hand and by a script that recomputes the stated sums; all agree):

| item | fact | key |
|---|---|---|
| `math-1-add-inst-01` | 34 + 20 = 54 (3 tens + 2 tens = 5 tens, 4 ones) | narration |
| `math-1-tens-guided-01` | 4 rods + 7 cubes = 47 | 47 (74, 11) |
| `math-1-add-guided-01` | 43 + 30 = 73 | 73 (46, 76) |
| `math-1-oa-form-01` | 15 − 8 = 7 | 7 (8, 23) |
| `math-1-tens-form-01` | 7 tens 5 ones = 75 | 75 (57, 12) |
| `math-1-add-form-01` | 32 + 40 = 72 | 72 (36, 76) |
| `math-1-tens-reteach-01` | 13 cubes = 1 rod + 3 ones | 3 ones (13 ones, 1 one) |
| `math-1-add-reteach-01` | 24 + 30 = 54; 54 + 10 = 64 | 64 (55, 65) |
| `math-1-oa-ind-01` | 7 + 4 = 11 | 11 (10, 3) |
| `math-1-tens-ind-01` | 5 rods + 8 cubes = 58 | 58 (85, 508) |
| `math-1-tens-ind-02` | 71 = 7 tens and 1 one | 7 tens and 1 one |
| `math-1-add-ind-01` | 36 + 40 = 76 | 76 (40, 66) |
| `math-1-oa-trans-01` | 5 + 9 = 14 | 14 points (4, 13) |
| `math-1-tens-trans-01` | 6 strips of 10 + 4 = 64 | 64 tickets (46, 10) |
| `math-1-add-trans-01` | 27 + 5 × 10 = 77 | 77 seeds (32, 37) |
| `math-1-add-summ-01` | 56 + 30 = 86 | 86 (59, 89) |
| `math-1-tens-summ-01` | tray B = 4 rods + 2 cubes = 42 | Tray B (A = 24, C = 6 cubes) |

Clocks (hands computed from the time, then looked at in a rendered sheet): `time-inst-01` 10:00 and 10:30; `time-form-01` 11:30; `time-reteach-01` 1:30 with the 1–2 space shaded; `time-ind-01` 5:00 (choices 5:00 / 12:00 / 5:30); `time-trans-01` A 3:00, **B 3:30**, C hands swapped; `time-summ-01` A 9:00, B 12:30, C 2:30 (cards "9 o'clock", "Half past 12", "Half past 2").

Shapes (pattern-block geometry, side 30, height 26): two trapezoids = hexagon; two triangles = rhombus (choice C in `geo-guided-01`); trapezoid + rhombus + triangle fill the hexagon in `geo-ind-01` (each piece is drawn in the orientation of its space); rhombus + triangle = trapezoid, two triangles leave a gap, two rhombuses stick out (`geo-summ-01`, set B); three rhombuses around a point = hexagon (`geo-trans-01`, outline C; outline B is a larger true rhombus, side 52).

Please check by eye, on a device, at the size learners see:

1. All 22 new SVGs. They were rendered to PNG and compared with their alt text and prompt here, but not viewed in the product.
2. The new clocks print all twelve numbers and use a shorter hour hand (18 units) than the 2.0.0 clocks (24 units, four numbers). The two styles now sit in one pack.
3. `img-clocks-abc` clock B (12:30): the short hand is just past 12. Confirm it reads clearly as "half past 12" and not "half past 1".
4. `math-1-time-ind-01` reads an analog clock into digital notation ("5:00"). Digital form is named once in the instruction; confirm that is enough.
5. Vocabulary: "trapezoid", "rhombus" (always glossed "the diamond shape"; the guided item introduces the pair as "the diamond — also called a rhombus") and "hexagon" at grade 1.

## 10. Things in the graph or the 2.0.0 content that looked off (not changed here)

Graph (`ccss-math-1-8`):

- `1.NBT.C.4` is titled "Add within 100 using place value", but its description and evidence statements cover only *two-digit + multiple of ten* (the one-digit and regrouping part is the draft skill `ccss-math.1.NBT.C.4.regrouping`). All content here stays inside the evidence statements. The title promises more than the skill.
- `1.OA.A.1` evidence statement 2 (select or write an equation with a symbol for the unknown) is **not covered by any activity in this pack**, old or new. Every item asks for the answer to the story. This is a real gap in the skill's evidence, not closed in 2.1.0. Of the story types evidence statement 1 names, only add-to and take-from (result unknown) appear; put-together / take-apart and compare stories do not.
- `1.OA.A.1` and `1.NBT.B.2` have no in-graph prerequisites (their kindergarten prerequisites live in another graph), so their plans open with a check on themselves.
- `1.MD.B.3` evidence statement 2 (write a shown time, or set a clock) is met only by matching (cards to clocks, digital to analog). Nothing asks the learner to set hands.

2.0.0 activities a reviewer may want to revisit (all left byte-for-byte as they were):

- LOW_VERBAL variants that ask for a spoken number on keyed choice items (`math-1-guided-01`, `math-1-form-01`, `math-1-ind-01`, `math-1-summ-01`) — the pattern the K12-4 red-team flagged as unscorable.
- `math-1-ind-02` and `math-1-ind-03` are labeled independent practice but print the working ("62, 72, 82"; "the long hand points down at the 6, so it is a half-past time").
- `math-1-summ-02` scores a "follow-up voice turn" the prompt never asks for.
- `math-1-reteach-01` is narration only (no step for the learner to try), and it reteaches subtraction only.
- `img-rods-52` draws each ten-rod with six segments, not ten.
- The 2.0.0 release-note sentence contains the word "placeholder"; it is kept unchanged as instructed.

## 11. What was and was not verified

Run on 2026-11-16 against the pack source:

- `pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs packages/content-pack/src/seeds/math-1-fall-2026.ts math1Fall2026 nova --skills ccss-math.1.OA.A.1,ccss-math.1.NBT.B.2,ccss-math.1.NBT.C.4,ccss-math.1.MD.B.3,ccss-math.1.G.A.2` → exit 0: structural validator and publish floor clean, 7/7 phases for all five skills, bound at all four levels, no bank-prompt reuse.
- `packages/content-pack` test suite (vitest, 30 files, 1193 tests) → all pass, including the superseded-version test that proves 2.1.0 only adds to 2.0.0.
- A scratch check compared every 2.0.0 activity and asset with the base commit (deep-equal, same order), recomputed every keyed sum, and checked each addition for four levels, non-speech LOW_VERBAL / NON_VERBAL modes, one correct choice, misconception tags on formative checks, a context tag on transfers and an independence criterion on summatives.

Not done: no subject-specialist read; no trial with learners; no check in the running product that variants, supports and drag targets behave as described; no calibration of difficulty. Bank items were read for alignment only, and no bank prompt or scenario is reused.

## Independent red-team pass

**Who did this.** A second AI agent (`redteam-math`), on 2026-11-16, re-deriving every answer from the pack source rather than taking it from the author's notes. It is **not** a human subject-specialist review and does not replace one. The review of record is unchanged (the owner direction of 2026-11-16).

### What was checked

- All 50 activities were read, with every LOW_VERBAL / NON_VERBAL variant, rubric and tag. The 30 added ones were reviewed for change; the 20 from 2.0.0 were read only to check the additions against them (shared answers, shared pictures, order in the plan).
- Every sum, difference, tens-and-ones split and clock time was worked out first and then compared with the marked key, each distractor, each variant and the picture.
- All 22 added pictures were traced from their coordinates (counts of rods, cubes and counters; hand angles; polygon vertices) and rendered to PNG with Chromium, at full size and at phone width for the clocks.
- The production plan for each of the five skills at each of the four levels was composed with the real planner, to see which items a learner meets back to back. The bindings match the table in section 4.
- The 33 v3 bank items for the five skills were read; no added prompt, number set or story is taken from them.

What each clock reads (hour hand angle computed from the drawing): `img-clocks-10-and-half-past-10` 10:00 and 10:30 (short hand halfway between 10 and 11); `img-clock-half-past-11` 11:30 (halfway between 11 and 12); `img-clock-half-past-1-zone` 1:30 (halfway between 1 and 2, inside the shaded space); `img-clock-5` 5:00; `img-clocks-abc` A 9:00, B 12:30 (halfway between 12 and 1), C 2:30; `img-pool-clocks-330` A 3:00, B 3:30 (halfway between 3 and 4), C short hand on 6 and long hand on 3 (the swapped-hands distractor, not a real hour or half-hour time).

### Findings and what was changed

No wrong key and no picture whose count or time differs from its prompt was found in the added content.

| # | severity | activity / asset | finding | change made |
|---|---|---|---|---|
| 1 | medium | `math-1-oa-trans-01` | The only transfer for `1.OA.A.1` was a "how many more" compare story. Nothing in the pack teaches a compare story, and a transfer success is part of the mastery evidence, so a child who can solve the taught stories in a new setting could be held back by an untaught story type. Its numbers (15 and 9) were also the fact family of the 2.0.0 independent item `math-1-ind-01` (9 + 6 = 15). | Replaced with an add-to story in the same board-game context: Zoe has 5 points and scores 9 more (14; distractors 13 = count-on slip, 4 = subtracts). Variants rewritten. Id and `context:board-game` kept. |
| 2 | medium | `math-1-oa-ind-01`, `img-frog-counters-7-plus-6` | 7 + 6 = 13 has the same answer as the worked example and the guided item (8 + 5 = 13). At NON_VERBAL the plan is instruction (13) → guided (13) → this item, the only independent one. | Now 7 + 4 = 11 (distractors 10, 3). Picture redrawn and renamed `img-frog-counters-7-plus-4` (seven on the log, four beside it). |
| 3 | medium | `math-1-oa-form-01` | 15 − 7 = 8 has the same answer as the 2.0.0 check `math-1-form-01` (14 − 6 = 8); at STANDARD and SUPPORTED the planner shows the two one after the other in the opening check. 8 is also the answer of the 2.0.0 reteach and summative (13 − 5). | Now 15 − 8 = 7. Distractors 23 (adds) and 8 (counts back saying the starting number first); tags renamed to the new choice ids. |
| 4 | medium | `math-1-geo-summ-01` | The LOW_VERBAL and NON_VERBAL variants told the learner to drag the sets onto the outline to try them, while the rubric scored "after first trying another set" as Developing. The variant instructed what the rubric marked down, and the same summative was a trial task at two levels and a prediction task at the other two. | Try-the-pieces support removed from this summative only (it stays on the reteach and the transfer). NON_VERBAL prompt now "Look at the dashed trapezoid. Tap the set of pieces that fills it…". Rubric level 2 now "after first choosing another set". |
| 5 | low | `math-1-add-guided-01` | Two cues instead of one: the prompt gave the tens total and said the ones did not change; the NON_VERBAL variant said "tap each of the seven rods, then the three cubes", which is the answer digit by digit. | One cue (the tens are counted together); the learner checks the ones. Both variants rewritten to match. |
| 6 | low | `math-1-tens-form-01` | Opened with "Quick check." | Now "Check:". No other added text uses speed or timing words. |
| 7 | low | `img-quilt-diamonds-choices` | Outline B is labeled "a bigger diamond" but was drawn as a 40 × 52 parallelogram, not a rhombus. | Redrawn as a rhombus of side 52. |
| 8 | low | `math-1-geo-guided-01` | The choice said "the diamond"; the next item says "the blue rhombus — the diamond shape" without the word having been introduced. | Label is now "Shape C, the diamond — also called a rhombus". |

### The author's judgement calls

- **(a) Compare story as the transfer** — replaced (finding 1). A compare story with the difference unknown is a fair grade-1 expectation, but it needs its own instruction and practice first; it is listed below as open.
- **(b) Clock B, 12:30** — kept. The short hand sits 15° past the 12, halfway to the 1, with the long hand on the 6; the taught rule ("which number has the short hand already passed?") gives 12. The three cards are "Half past 2", "9 o'clock" and "Half past 12", so no card competes with it. Rendered at 320 px wide the hand is clearly to the right of the 12. A human should still look at it on a device.
- **(c) "Rhombus" at grade 1** — kept, always paired with "diamond" (finding 8). It is the usual name of the blue pattern block; "diamond" alone is not a mathematical name. A reviewer who prefers to hold the word back can delete "also called a rhombus" and "the blue rhombus —" without touching a key.

### Evidence statements that are still open (no added activity claims them)

No added activity carries an evidence claim, and none says it covers the following. They are gaps to close in a later version:

- `1.OA.A.1`, statement 1: only add-to and take-from stories with the result unknown appear. **Compare, put-together and take-apart stories are not taught or measured.** No item asks the learner to build or draw a model; items with counters show a ready-made one.
- `1.OA.A.1`, statement 2: **no item asks for an equation with a symbol for the unknown.**
- `1.NBT.B.2`, statement 1 ("builds a two-digit number with base-ten materials") and `1.NBT.C.4`, statement 1 ("builds… joins the tens"): every item shows blocks already built; the learner reads them.
- `1.NBT.B.2`, statement 2 (ten loose ones and one ten are the same amount): modeled in `math-1-tens-reteach-01` only; never asked.
- `1.NBT.C.4`, statement 2 ("shows or tells which place changed and why"): taught in the instruction; the items ask for the sum only.
- `1.MD.B.3`, statement 2: **no item asks the learner to set a clock or write a time**; matching cards to clocks and a digital time to a clock is selection (statement 1).
- `1.G.A.2`, statement 2 (a composite used as a piece of a larger shape): chosen from outlines in `math-1-geo-trans-01`, not built.

### Defects seen in 2.0.0 content (reported, not changed)

- `math-1-summ-01` (13 − 5 = 8, stickers) uses the same numbers and answer as the worked example of `math-1-reteach-01` (13 − 5 = 8, squares). A learner who was retaught can answer the summative from memory. `math-1-form-01` (14 − 6) also has the answer 8.
- `math-1-inst-01` calls counting on "a fast adding trick".
- `math-1-ind-01` is about shells; a v3 bank item for the same skill is also about shells (different numbers and story, so the verifier's prompt check passes).
- The items already listed in section 10 (spoken answers on keyed items, working printed in two independent items, a rubric that scores an unasked follow-up, a six-segment ten-rod).

### Left for a human reviewer

- Everything under "still open" above, and whether a Fall grade-1 pack should carry a compare-story mini-loop.
- `math-1-geo-ind-01` shows a rhombus and a triangle side by side filling the lower half of the hexagon; the summative `math-1-geo-summ-01` then asks which set fills a trapezoid (answer: rhombus and triangle). The task and the picture differ, but the same fact is on show a few items earlier.
- `math-1-add-trans-01` and `math-1-tens-trans-01` give LOW_VERBAL and NON_VERBAL a picture of the rows / strips of ten that STANDARD and SUPPORTED do not get.
- Whether the supports the variants name (tap-to-count marking, snap, enlarge on touch, movable counters) exist in the product. None was run.
- The two clock styles in one pack, and all pictures at the size learners see.
- Difficulty: `math-1-oa-ind-01` (7 + 4) is easier than the 2.0.0 independent item (9 + 6).

### Verification after the changes (2026-11-16)

- `pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs packages/content-pack/src/seeds/math-1-fall-2026.ts math1Fall2026 nova --skills ccss-math.1.OA.A.1,ccss-math.1.NBT.B.2,ccss-math.1.NBT.C.4,ccss-math.1.MD.B.3,ccss-math.1.G.A.2` → exit 0, last line `✓ structural + publish floor clean; every checked skill binds a full loop at every declared level; no bank-prompt reuse.`
- `pnpm --dir packages/content-pack exec vitest run src/__tests__/superseded-seeds.test.ts` → 1 file, 4 tests, all pass (the 20 activities and 7 assets of 2.0.0 are unchanged). A separate deep-equal check against the retained 2.0.0 copy found no difference and the same order.
- `pnpm --dir packages/content-pack exec vitest run` → 30 files, 1223 tests, all pass at the last run (1193 at the first run of this pass; other agents were changing the shared tree in between, and which tests were added was not checked).

Not done in this pass: no run in the product, no trial with learners, no check of the planner beyond a first plan per skill and level, no human read.

## Round 2

Authoring updates completed for §4.7 (version remains `2.1.0`, unpublished; existing activity IDs preserved; `packages/content-pack/src/seeds/superseded/math-1-fall-2026.2.0.0.ts` remains frozen):

- **Fixed 2.0.0 defects (Section B)**:
  - `math-1-inst-01`: removed speed wording (`"fast adding trick"` → `"counting-on trick"`).
  - `math-1-summ-01` & `math-1-reteach-01`: changed `math-1-summ-01` problem from `13 − 5 = 8` to `17 − 8 = 9` so the summative uses a fresh `1.OA.A.1` fact family not repeating `math-1-reteach-01` or any other pack/bank item.
  - `math-1-trans-01`: replaced elapsed-time transfer task with a `ccss-math.1.MD.B.3` clock-reading task (`"Reading time at the library"`, `img-clock-library-230`, `2:30` vs. `12:30` / `6:10`).
  - `math-1-ind-01`: changed context from `"Shells at the beach"` (shared with v3 bank item) to `"Acorns on the trail"`.
  - `math-1-guided-01`, `math-1-form-01`, `math-1-ind-01`, `math-1-summ-01`: fixed `LOW_VERBAL` variants from spoken responses (`"Say..."`) to tapping/selection responses (`"Tap..."`) matching declared `responseMode`.
  - `math-1-ind-02` & `math-1-ind-03`: removed the worked-out answers printed in the independent-practice prompts (`"62, 72, 82"` and `"The long hand points down at the 6, so it is a half-past time. The short hand has moved past the 8."`).
  - `math-1-summ-02`: replaced `strategy-explanation` follow-up voice-turn rubric criterion with `independence`.
  - `img-rods-52` (`RODS_52_SVG`): fixed ten-rods from 6 segments each to 10 segments each (`9` horizontal dividers per rod).
- **Closed Section D evidence gaps**:
  - `ccss-math.1.OA.A.1`: added `math-1-oa-inst-02` (part-unknown box equation & comparison instruction with `img-oa-parts-compare-models`), `math-1-oa-guided-02` (compare story with `img-marbles-12-vs-7`), `math-1-oa-form-02` (box equation check), `math-1-oa-reteach-02` (vertical cube towers comparison with `img-oa-compare-stars-10-vs-4`), `math-1-oa-ind-02` (put-together unknown-part box equation), `math-1-oa-ind-03` (compare story), and `math-1-oa-trans-02` (take-apart / missing-part box equation).
  - `ccss-math.1.NBT.B.2`: added `math-1-tens-form-02` (10 loose cubes bundle into 1 ten-rod) and `math-1-tens-ind-03` (build 29 on Tens mat / Ones mat / Leave in tray).
  - `ccss-math.1.NBT.C.4`: added `math-1-add-form-02` (which place changed in `48 + 30 = 78` and why) and `math-1-add-ind-02` (build and join `25 + 40` on Tens mat / Ones mat / Leave in tray).
  - `ccss-math.1.MD.B.3`: added `math-1-time-ind-02` (`"Set the clock to 4:30"` with `img-clock-set-430-zones`).
- **`releaseNotes`**: removed `"additions only"` wording and updated summary of 2.0.0 fixes + Section D additions while preserving the `owner-attested:2026-11-16` wording.

### Proposed graph wording edit for owner decision (A8 — graph not edited)

- **File**: `packages/skill-graphs/src/seeds/ccss-math-1-8.ts` (line 75, skill `ccss-math.1.NBT.C.4`, field `title`):
  - Current: `"Add within 100 using place value"`
  - Proposed: `"Add a two-digit number and a multiple of ten"` (matches its attested `description` and both `evidenceStatements`; two-digit plus one-digit regrouping is already scoped to `ccss-math.1.NBT.C.4.regrouping`).

### Round 2 verification

- `pnpm --filter @aivo/content-pack build` exited 0.
- `pnpm -s k12:verify-pack packages/content-pack/src/seeds/math-1-fall-2026.ts math1Fall2026 nova --skills ccss-math.1.OA.A.1,ccss-math.1.NBT.B.2,ccss-math.1.NBT.C.4,ccss-math.1.MD.B.3,ccss-math.1.G.A.2` exited 0 (`✓ structural + publish floor clean; every checked skill binds a full loop at every declared level; no bank-prompt reuse.`).
- Not done: no human specialist read, no live learner or device execution.

## Independent red-team pass (Round 2)

**Who did this.** An independent AI red-team reviewer (separate from the Round 2 authoring agent), checking every Round 2 addition and modified 2.0.0 item against the skill graph's `evidenceStatements`, v3 bank overlap, answer leakage, drag-zone uniqueness, and SVG/variant alignment. It is **not** a human subject-specialist read.

### Findings and fixes applied

- `math-1-summ-01`: `14 − 9 = 5` overlapped the `(5, 9, 14)` fact family of `math-1-oa-trans-02` (`5 + □ = 14`); replaced with `17 − 8 = 9` (distractors `10`, `25`), an unused `1.OA.A.1` fact family across `math-1`, `math-2`, and the v3 bank.
- `math-1-oa-reteach-02` & `img-oa-compare-stars-10-vs-4`: redrew as two vertical connecting-cube towers (`Ava`: 10 yellow cubes, `Sam`: 4 blue cubes) with a dashed match line at 4 so `reteach` uses a distinct representation from `math-1-oa-inst-02` and `math-1-oa-guided-02`.
- `math-1-oa-guided-02`: added `img-marbles-12-vs-7` and attached it via `assetRefs` so `NON_VERBAL` ("12 marbles lined up above 7 marbles") has the depicted visual.
- `math-1-tens-ind-03`: gave every drag card distinct quantities (`"2 ten-rods (20)"`, `"4 ones cubes (4)"`, `"5 ones cubes (5)"`, `"1 ten-rod (10)"`, `"3 ones cubes (3)"`) instead of interchangeable `Ten-rod A/B` and `"Extra ten-rod"`, and removed `"extra rod"` from the prompts.
- `math-1-add-ind-02`: removed the `"4 yellow ten-rods for 40"` worked-step giveaway and `"extra ones cubes"` label/prompt leak (`"4 blue ones cubes (4)"` -> `"Leave in tray"`).
- `math-1-time-ind-02` & `img-clock-set-430-zones`: removed the shaded yellow wedge between 4 and 5 and dashed blue ring at 6 from the SVG and `alt` text, and renamed the unused zone from `"Not used for half past"` to `"Leave in tray"`.
- `releaseNotes`: replaced `"This content is agent-authored."` with `"Agent-authored (K12-7)."` to match `attestation-rule.mjs` verbatim.
- Left open for human review: `math-1-tens-ind-03`, `math-1-add-ind-02`, and `math-1-time-ind-02` sit at index 2 for their skills' `independent_practice` arrays (bound on replans after the first two items in file order).

