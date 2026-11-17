# `math-2-fall-2026@2.1.0` · review notes (K12-7)

Source: `packages/content-pack/src/seeds/math-2-fall-2026.ts` (export `math2Fall2026`), graph `ccss-math-1-8`, tutor `nova`.

**Who wrote this and what "reviewed" means here.** Every activity added in 2.1.0 is agent-authored (two of them were agent-drafted earlier and are promoted here). No subject specialist has read them. A second AI agent then re-checked and changed the additions; its findings are in the last section, "Independent red-team pass", and sections 1–11 below have been brought up to date with those changes. The review of record is the project owner's direction of 2026-11-16 that agent-authored content be marked reviewed; the pack's release notes record it as the owner attestation `owner-attested:2026-11-16` and say that it names no individual reviewer and is not an independent subject-specialist read. These notes are written so that a human reviewer can do that read.

## 1. What changed from 2.0.0

- 20 activities → 62: **40 new + 2 promoted from the nova draft supplement**. Four of the 40 are prerequisite probes (section 3). No 2.0.0 activity, variant, key, rubric or asset was edited, reordered or removed. `packages/content-pack/src/__tests__/superseded-seeds.test.ts` (retained 2.0.0 copy vs. current) passes against this source.
- 6 assets → 32 (26 new inline SVGs; two of them were added in the red-team pass).
- `version` 2.0.0 → 2.1.0, `reviewedAt` → 2026-11-16, release notes prepended; `publishedAt` and reviewer identity unchanged.
- `standards` gains `ccss-math.1.OA.A.1` and `ccss-math.1.NBT.B.2`. The publish floor requires every skill id an activity carries to be in the reviewed standards list, and the four probes carry those two grade-1 ids. The pack does not teach those skills.
- Additions sit at the end of each phase section of the file under an `added in 2.1.0` comment. New ids are `math-2-<skill>-<phase>-<nn>` with skill = `facts` (2.OA.B.2), `pv` (2.NBT.A.1), `addsub` (2.NBT.B.5), `meas` (2.MD.A.1), `geo` (2.G.A.1), plus `math-2-prereq-<oa|tens>-form-<nn>` for the probes. The 2.0.0 ids (`math-2-<phase>-<nn>`) are untouched.

### Added activity ids (42)

- instruction: `math-2-addsub-inst-01`, `math-2-addsub-inst-02`, `math-2-meas-inst-01`, `math-2-meas-inst-02`, `math-2-geo-inst-01` (promoted)
- guided_practice: `math-2-facts-guided-01`, `math-2-pv-guided-01`, `math-2-addsub-guided-01`, `math-2-addsub-guided-02`, `math-2-meas-guided-01`, `math-2-geo-guided-01` (promoted)
- independent_practice: `math-2-facts-ind-01`, `math-2-facts-ind-02`, `math-2-pv-ind-01`, `math-2-addsub-ind-01`, `math-2-addsub-ind-02`, `math-2-meas-ind-01`, `math-2-meas-ind-02`
- formative_check: `math-2-prereq-oa-form-01`, `math-2-prereq-oa-form-02`, `math-2-prereq-tens-form-01`, `math-2-prereq-tens-form-02` (probes); `math-2-facts-form-01`, `math-2-pv-form-01`, `math-2-addsub-form-01`, `math-2-addsub-form-02`, `math-2-meas-form-01`, `math-2-geo-form-01`
- reteach: `math-2-facts-reteach-01`, `math-2-pv-reteach-01`, `math-2-addsub-reteach-01`, `math-2-meas-reteach-01`, `math-2-geo-reteach-01`
- transfer: `math-2-facts-trans-01`, `math-2-pv-trans-01`, `math-2-addsub-trans-01`, `math-2-meas-trans-01`, `math-2-geo-trans-01`
- summative: `math-2-facts-summ-01`, `math-2-pv-summ-01`, `math-2-addsub-summ-01`, `math-2-meas-summ-01`

### Promoted drafts (supplement `math-2-fall-2026@2.0.0` in `services/tutor-svc/src/content-packs/drafts/nova.draft.ts`, now deleted)

| draft id | new id | changed on promotion |
|---|---|---|
| `draft-math-2-geo-inst-01` ("Shapes are named by sides and angles") | `math-2-geo-inst-01` | Base prompt and NON_VERBAL variant unchanged. On promotion the LOW_VERBAL variant, which said "Four sides: square." (teaching that four sides means a square), was corrected. **The red-team pass then gave the item its own picture**, `img-shapes-by-side-count` (a triangle, a four-sided shape, an orange pentagon and a hexagon, all lopsided, with 3, 4, 5, 6 printed under them): the draft showed `img-shape-set`, which is the picture the independent item `math-2-ind-03` asks about. The LOW_VERBAL variant now reads "Three sides: triangle. Four sides: quadrilateral. Five sides: pentagon. Six sides: hexagon." |
| `draft-math-2-geo-guided-01` ("Count the hexagon together") | `math-2-geo-guided-01` | Nothing on promotion (one cue — the side count —, one correct choice, LOW_VERBAL answers by pointing, NON_VERBAL by selection). **The red-team pass gave it its own picture**, `img-lopsided-hexagon` (one yellow hexagon with unequal sides), and changed "blue" to "yellow" in the prompt: the draft counted the six sides of the blue hexagon in `img-shape-set`, and the next item the planner binds, `math-2-ind-03`, asks the learner to find the six-sided shape in that same picture. |

Both drafts used the helper `levels(LEVELS_STD_TO_NV)`; the pack writes the same four levels out literally.

## 2. Unit through-line

- **Numeracy ladder (grade-2 rungs), continuing from `math-1-fall-2026`:** fluency within 20 with mental strategies (`2.OA.B.2`, built on grade-1 word problems `1.OA.A.1`) → hundreds, tens and ones (`2.NBT.A.1`, built on tens and ones `1.NBT.B.2`) → add and subtract within 100 with regrouping (`2.NBT.B.5`, built on `2.NBT.A.1`). New teaching names the earlier rung: `math-2-pv-reteach-01` opens "build on what you already know about tens and ones… ten tens snap into 1 hundred", and `math-2-addsub-inst-01` opens "You already know that numbers are built from tens and ones, and you know your facts to 20. Put those two ideas together". Each rung's plan opens with a short check of the rung below (section 3).
- **Measuring length (`2.MD.A.1`)** and **naming shapes by attributes (`2.G.A.1`)** each complete their own loop.
- `2.NBT.B.5` is taught as two operations. 2.0.0 had independent subtraction with regrouping (`math-2-ind-02`) but taught only addition, and only in a reteach. 2.1.0 adds an instruction, a guided item, an independent item, a formative check and a reteach for subtraction as well as for addition, so neither operation is practiced before it is taught.
- No added item times the learner or asks for speed. The fluency items say "take the time you need" / "at your own pace", following the skill's evidence statements.

## 3. Prerequisite probes

The planner opens a plan with a probe of the objective's graph prerequisite only when the same pack carries a `formative_check` for that prerequisite. Two grade-2 skills have a grade-1 prerequisite that is taught in math-1, so math-2 carried nothing to probe it with.

| objective (grade 2) | direct prerequisite in `ccss-math-1-8` | what 2.1.0 does |
|---|---|---|
| `ccss-math.2.OA.B.2` | `ccss-math.1.OA.A.1` (grade 1) | **Probes added:** `math-2-prereq-oa-form-01` (8 + 3, children on a bus), `math-2-prereq-oa-form-02` (12 − 4, muffins) |
| `ccss-math.2.NBT.A.1` | `ccss-math.1.NBT.B.2` (grade 1) | **Probes added:** `math-2-prereq-tens-form-01` (9 tens and 3 ones), `math-2-prereq-tens-form-02` (how many tens in 56) |
| `ccss-math.2.NBT.B.5` | `ccss-math.2.NBT.A.1` (grade 2, taught in this pack) | Nothing added: its formative checks (`math-2-form-02`, `math-2-pv-form-01`) already serve as the probe. |
| `ccss-math.2.MD.A.1` | none declared | Nothing added. The graph marks it an entry point; its comment says the true prerequisite (`1.MD.A.2`) lives in another graph that this one cannot reference. No edge was invented. |
| `ccss-math.2.G.A.1` | none declared | Nothing added, for the same reason (`1.G.A.1` lives in another graph). |

About the four probes:

- They carry the **true grade-1 skill ids** and are tagged `prerequisite-probe:<objective>`. They exist only as formative checks; this pack has no instruction, practice, reteach, transfer or summative for those two skills, and the planner refuses to bind them as objectives from this pack (checked: `no_usable_content` at all four levels, so a grade-2 learner who needs the grade-1 rung is planned from math-1).
- A probe is "supported" evidence in the plan. It is never counted toward mastery of the grade-2 objective.
- Number sets are new for the skill: math-1's `1.OA.A.1` items use 8 + 5, 14 − 6, 13 − 5, 9 + 6, 16 − 7, 7 + 4, 15 − 8 and 5 + 9 (as changed in the math-1 red-team pass), and the v3 bank uses 5 + 2, 13 − 4, 14 vs 8, 8 − 3, 6 + ? = 11 and 12 − 5; the probes use 8 + 3 and 12 − 4 (the first was 6 + 5 until the red-team pass; 6, 5 and 11 are the numbers of the bank item 6 + ? = 11). math-1's `1.NBT.B.2` items use 34, 62, 47, 58, 71, 75, 13, 42 and 64, and the bank uses 24, 63, 38/83, 46, 52 and 76; the probes use 93 and 56.
- What a miss means: the probe decides whether to bridge to the grade-1 skill first. The bridge content is in math-1 (its instruction and reteach items), not here.

## 4. Activities by skill and phase

Levels served: S standard, U supported, L low-verbal, N non-verbal. Activities without **(new)** / **(promoted)** are 2.0.0 content.

**ccss-math.2.OA.B.2** — fluency within 20

| phase | activities |
|---|---|
| instruction | `math-2-inst-01` [SULN] |
| guided_practice | `math-2-guided-01` [SUL]<br>`math-2-facts-guided-01` **(new)** [SULN] |
| independent_practice | `math-2-ind-05` [SUL]<br>`math-2-facts-ind-01` **(new)** [SULN]<br>`math-2-facts-ind-02` **(new)** [SULN] |
| formative_check | `math-2-form-01` [SUL]<br>`math-2-form-03` [SUL]<br>`math-2-facts-form-01` **(new)** [SULN] |
| reteach | `math-2-facts-reteach-01` **(new)** [SULN] |
| transfer | `math-2-facts-trans-01` **(new)** [SULN] |
| summative | `math-2-facts-summ-01` **(new)** [SULN] |

**ccss-math.2.NBT.A.1** — place value to 1000

| phase | activities |
|---|---|
| instruction | `math-2-inst-02` [SULN] |
| guided_practice | `math-2-guided-02` [SUN]<br>`math-2-pv-guided-01` **(new)** [SULN] |
| independent_practice | `math-2-ind-04` [SUN]<br>`math-2-pv-ind-01` **(new)** [SULN] |
| formative_check | `math-2-form-02` [SU]<br>`math-2-pv-form-01` **(new)** [SULN] |
| reteach | `math-2-pv-reteach-01` **(new)** [SULN] |
| transfer | `math-2-pv-trans-01` **(new)** [SULN] |
| summative | `math-2-pv-summ-01` **(new)** [SULN] |

**ccss-math.2.NBT.B.5** — add and subtract within 100

| phase | activities |
|---|---|
| instruction | `math-2-addsub-inst-01` **(new)** [SULN] (addition)<br>`math-2-addsub-inst-02` **(new)** [SULN] (subtraction) |
| guided_practice | `math-2-addsub-guided-01` **(new)** [SULN] (addition)<br>`math-2-addsub-guided-02` **(new)** [SULN] (subtraction) |
| independent_practice | `math-2-ind-01` [SU]<br>`math-2-ind-02` [SU]<br>`math-2-addsub-ind-01` **(new)** [SULN] (addition)<br>`math-2-addsub-ind-02` **(new)** [SULN] (subtraction) |
| formative_check | `math-2-addsub-form-01` **(new)** [SULN] (addition)<br>`math-2-addsub-form-02` **(new)** [SULN] (subtraction) |
| reteach | `math-2-reteach-01` [SULN] (addition)<br>`math-2-addsub-reteach-01` **(new)** [SULN] (subtraction) |
| transfer | `math-2-addsub-trans-01` **(new)** [SULN] (addition) |
| summative | `math-2-summ-01` [SU] (addition)<br>`math-2-addsub-summ-01` **(new)** [SULN] (subtraction) |

**ccss-math.2.MD.A.1** — measure lengths with tools

| phase | activities |
|---|---|
| instruction | `math-2-meas-inst-01` **(new)** [SULN]<br>`math-2-meas-inst-02` **(new)** [SULN] |
| guided_practice | `math-2-guided-03` [SUN]<br>`math-2-meas-guided-01` **(new)** [SULN] |
| independent_practice | `math-2-meas-ind-01` **(new)** [SULN]<br>`math-2-meas-ind-02` **(new)** [SULN] |
| formative_check | `math-2-meas-form-01` **(new)** [SULN] |
| reteach | `math-2-reteach-02` [SUN]<br>`math-2-meas-reteach-01` **(new)** [SULN] |
| transfer | `math-2-trans-01` [SUL]<br>`math-2-meas-trans-01` **(new)** [SULN] |
| summative | `math-2-meas-summ-01` **(new)** [SULN] |

**ccss-math.2.G.A.1** — shapes by attributes

| phase | activities |
|---|---|
| instruction | `math-2-geo-inst-01` **(promoted)** [SULN] |
| guided_practice | `math-2-geo-guided-01` **(promoted)** [SULN] |
| independent_practice | `math-2-ind-03` [SULN] |
| formative_check | `math-2-geo-form-01` **(new)** [SULN] |
| reteach | `math-2-geo-reteach-01` **(new)** [SULN] |
| transfer | `math-2-trans-02` [SULN]<br>`math-2-geo-trans-01` **(new)** [SULN] |
| summative | `math-2-summ-02` [SULN]<br>`math-2-summ-03` [SUN] |

**Probe-only (grade-1 skill ids):** `ccss-math.1.OA.A.1` — `math-2-prereq-oa-form-01`, `math-2-prereq-oa-form-02`; `ccss-math.1.NBT.B.2` — `math-2-prereq-tens-form-01`, `math-2-prereq-tens-form-02` (all **new**, [SULN]).

Every one of the five grade-2 skills now has at least one usable activity in each of the seven phases at each of the four levels (checked with the planner's own level and response-method rule).

## 5. What the production-mode planner binds

From `composeLearningPlan` (no scaffold, drafts off), ids shortened by dropping `math-2-`. The probe column names the probed skill when it is not the objective itself.

| skill | level | probe | concept / context | worked example → guided | independent | application | transfer | reflection |
|---|---|---|---|---|---|---|---|---|
| 2.OA.B.2 | S, U, L | (1.OA.A.1) prereq-oa-form-01, prereq-oa-form-02 | inst-01 | guided-01 → facts-guided-01 | ind-05 | facts-summ-01 | facts-trans-01 | facts-summ-01 |
| 2.OA.B.2 | N | (1.OA.A.1) prereq-oa-form-01, prereq-oa-form-02 | inst-01 | facts-guided-01 | facts-ind-01, facts-ind-02 | facts-summ-01 | facts-trans-01 | facts-summ-01 |
| 2.NBT.A.1 | S, U, N | (1.NBT.B.2) prereq-tens-form-01, prereq-tens-form-02 | inst-02 | guided-02 → pv-guided-01 | ind-04 | pv-summ-01 | pv-trans-01 | pv-summ-01 |
| 2.NBT.A.1 | L | (1.NBT.B.2) prereq-tens-form-01, prereq-tens-form-02 | inst-02 | pv-guided-01 | pv-ind-01 | pv-summ-01 | pv-trans-01 | pv-summ-01 |
| 2.NBT.B.5 | S, U | (2.NBT.A.1) form-02, pv-form-01 | addsub-inst-01 / addsub-inst-02 | addsub-guided-01 → addsub-guided-02 | ind-01, ind-02 | summ-01 | addsub-trans-01 | addsub-summ-01 |
| 2.NBT.B.5 | L, N | (2.NBT.A.1) pv-form-01 | addsub-inst-01 / addsub-inst-02 | addsub-guided-01 → addsub-guided-02 | addsub-ind-01, addsub-ind-02 | addsub-summ-01 | addsub-trans-01 | addsub-summ-01 |
| 2.MD.A.1 | S, U | meas-form-01 | meas-inst-01 / meas-inst-02 | guided-03 → meas-guided-01 | meas-ind-01, meas-ind-02 | meas-summ-01 | trans-01, meas-trans-01 | meas-summ-01 |
| 2.MD.A.1 | L | meas-form-01 | meas-inst-01 / meas-inst-02 | meas-guided-01 | meas-ind-01, meas-ind-02 | meas-summ-01 | trans-01, meas-trans-01 | meas-summ-01 |
| 2.MD.A.1 | N | meas-form-01 | meas-inst-01 / meas-inst-02 | guided-03 → meas-guided-01 | meas-ind-01, meas-ind-02 | meas-summ-01 | meas-trans-01 | meas-summ-01 |
| 2.G.A.1 | S, U, L, N | geo-form-01 | geo-inst-01 | geo-guided-01 | ind-03 | summ-02 | trans-02 | trans-02 |

Things a reviewer should know about how the planner uses the content:

- The planner takes items in file order, groups at most two per segment, and only groups items that share a response method (a voice item never joins a tap item; a drag item never joins a tap item). So at S/U/L the `2.OA.B.2` independent segment is the 2.0.0 voice item `math-2-ind-05` alone, and at S/U/N the `2.NBT.A.1` independent segment is the 2.0.0 drag item `math-2-ind-04` alone. The new independent items for those skills bind at the level the old ones do not serve (NON_VERBAL and LOW_VERBAL respectively) and are available for replans.
- For `2.NBT.B.5` the subtraction summative (`math-2-addsub-summ-01`) is the reflection item at S/U and both application and reflection at L/N; addition is evidenced there by `math-2-addsub-ind-01` and the transfer.

**Evidence the first plan can produce.** Binding a loop is not the same as being able to reach mastery from it. By my reading of `services/tutor-svc/src/agent/outcome-updater.ts` (not exercised end to end), mastery counts auto-scored items only and asks for two independent successes, in two representations, plus one transfer success in a context tagged `context:<family>` that no taught item carries. Checked against each first plan:

| skill | levels | what the first plan cannot yet show | why | what 2.1.0 does about it |
|---|---|---|---|---|
| 2.NBT.B.5 | S, U | a second representation | the three bound items (`math-2-ind-01`, `math-2-ind-02`, `math-2-summ-01`) are all number-only 2.0.0 items | Nothing possible by addition: the planner takes the 2.0.0 items first. Reaches two representations at L and N (`math-2-addsub-ind-02` has a block picture). |
| 2.G.A.1 | all four | an auto-scored transfer in a tagged context | the 2.0.0 transfer `math-2-trans-02` is free-form, has no context tag, comes first in file order, and shares no response method with a keyed item, so it is bound alone (the planner itself labels it "unverified context") | Adds the keyed, tagged transfer `math-2-geo-trans-01`. It is bound in place of `math-2-trans-02` once that item has been shown to the learner (checked by passing it as previously exposed), and is available to replans. |

Every other skill and level can produce all three kinds of evidence in its first plan. For `2.MD.A.1` that is by design: every ruler item is a picture item, so the summative is a drag-to-match task.

## 6. What differs by level

All 42 additions declare exactly STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL (the levels `nova` declares). STANDARD and SUPPORTED use the base prompt; the pack-level SUPPORTED statement (one step at a time, a worked example first, three choices at most, extra thinking time) applies. Every addition has three choices or three drag cards.

| | STANDARD / SUPPORTED | LOW_VERBAL | NON_VERBAL |
|---|---|---|---|
| demand | Same decision at every level: same numbers, same choices, same key. | Same. | Same. |
| wording | Full sentences, read aloud. | Short phrases that still ask the whole question ("64 take away 27. Tap the answer."). | One or two plain sentences built around the action ("Tap…", "Drag…"). |
| response | Tap / select; drag for the drag summative. | **Pointing** on every keyed item (never a spoken number); manipulation on the drag task. | Selection or manipulation; never speech or text. |
| representation and support | Picture beside the task where the task has one. | Read-aloud of choices, repeat button, silent touch-marking. | The fact or sum kept on screen in large print, movable counters or blocks, large targets. |
| narration (instruction) | Listen and watch. | Count-along phrases; pointing. | Tap-along as each part lights up; no scored response. |

The supports name runtime behaviors (tap-to-count marking, drag-to-trade board, read-aloud on touch). They are authored intent in the same vocabulary as the 2.0.0 variants; **no device run checked that the runtime provides each one**.

## 7. Formative checks: what each distractor signals

| check | correct | distractor → misconception (tag) | recommended next step |
|---|---|---|---|
| `math-2-prereq-oa-form-01` — 8 children, 3 more get on | 11 | **10** → count-on slip, one too few (`count-on-slip-one-too-few`). **5** → subtracts (`subtracts-instead-of-adding`). | Bridge to `1.OA.A.1` in math-1 (counting on) before fluency work. A single slip of one with a correct second probe is weak evidence of a gap. |
| `math-2-prereq-oa-form-02` — 12 muffins, 4 sold | 8 | **16** → adds (`adds-instead-of-subtracting`). **9** → counts back but says the starting number first (`counts-back-from-the-start-number`). | Bridge to `1.OA.A.1` in math-1 (cross out to subtract). |
| `math-2-prereq-tens-form-01` — 9 tens and 3 ones | 93 | **39** → reverses the places (`reverses-tens-and-ones`). **12** → adds as if all were ones (`adds-tens-and-ones-as-if-all-were-ones`). | Bridge to `1.NBT.B.2` in math-1 before hundreds. |
| `math-2-prereq-tens-form-02` — tens in 56 | 5 tens | **6 tens** → reads the ones digit as tens (`reads-the-ones-digit-as-the-tens`). **56 tens** → treats the whole number as tens (`treats-the-whole-number-as-tens`). | Bridge to `1.NBT.B.2` in math-1. |
| `math-2-facts-form-01` — 11 − 7 | 4 | **16** → takes the smaller digit from the larger, 7 − 1, and keeps the ten (`subtracts-the-smaller-digit-from-the-larger`). **18** → adds (`adds-instead-of-subtracting`). | Either → `math-2-facts-reteach-01` (hop through ten on a number line). |
| `math-2-pv-form-01` — 6 hundreds, 0 tens, 3 ones | 603 | **63** → leaves out the zero (`leaves-out-the-zero-that-holds-the-tens-place`). **630** → puts the zero in the ones place (`puts-the-zero-in-the-ones-place`). | Either → `math-2-pv-reteach-01` (place-value chart: every block has its box). Also the prerequisite probe for `2.NBT.B.5`. |
| `math-2-addsub-form-01` — 28 + 34 | 62 | **52** → drops the new ten (`drops-the-new-ten-made-from-the-ones`). **512** → writes 5 tens and 12 ones side by side (`writes-the-tens-total-and-the-ones-total-side-by-side`). | Either → `math-2-reteach-01` (trade ten ones for a rod). |
| `math-2-addsub-form-02` — 64 − 27 | 37 | **43** → smaller digit from larger in each place (`subtracts-the-smaller-digit-from-the-larger`). **47** → trades for ones but keeps all six tens (`trades-for-ones-but-keeps-all-the-tens`). | 43 → `math-2-addsub-inst-02` again (why a trade is needed), then `math-2-addsub-reteach-01`. 47 → `math-2-addsub-reteach-01` (count up, no trade to track). |
| `math-2-meas-form-01` — feather on a cm ruler | 7 centimetres | **8 centimetres** → counts the marks, not the spaces (`counts-the-marks-instead-of-the-spaces`). **7 inches** → right number, other unit (`names-inches-on-a-centimetre-ruler`). | 8 → `math-2-meas-reteach-01` (cubes show the spaces). 7 inches → `math-2-meas-inst-01` again (say the unit the ruler is marked in). |
| `math-2-geo-form-01` — house-shaped pentagon | A pentagon | **A triangle** → names the shape by its pointed top (`names-the-shape-by-its-pointed-top`). **A hexagon** → mixes up the five- and six-sided names, or miscounts (`mixes-up-the-five-sided-and-six-sided-names`). | Either → `math-2-geo-reteach-01` (walk around the shape from a start dot). |

The 2.0.0 checks (`math-2-form-01`, `-02`, `-03`) carry no misconception tags and were not changed.

## 8. Transfer tasks: same construct, new context

| task | why it is the same construct | how it differs from practice |
|---|---|---|
| `math-2-facts-trans-01` — beanbags land on 7 and 9 at the school fair | A sum within 20 found mentally (7 + 9 = 16). | Practice presents bare facts or ten frames; here the learner must see that a game score is a sum. Distractors: 15 (slip of one), 2 (difference instead of total). |
| `math-2-pv-trans-01` — 4 loose pencils, 6 boxes of 10, 2 crates of 100 | Composes a three-digit number from hundreds, tens and ones (264). | Units are real packaging and are **listed smallest first**, so writing the digits in story order gives 462; adding the counts gives 12. |
| `math-2-addsub-trans-01` — 27 cans Monday, 48 cans Tuesday | Two-digit addition with regrouping (75). | Practice is bare computation; this is a put-together story. Distractors: 65 (drops the new ten), 21 (subtracts). The transfer covers addition only; subtraction in context is not in this pack. |
| `math-2-meas-trans-01` — bean plant beside an inch tape | Reads a length from the zero mark of the provided tool and names the unit (8 inches). | New tool (measuring tape), new unit (inches), upright instead of flat, in a garden. Distractors: 8 centimetres (unit), 9 inches (counts marks). |

| `math-2-geo-trans-01` — the shape of a honeycomb cell | Names a shown shape by counting its sides (hexagon). | The shape sits inside a real-object picture where neighboring cells share sides, on a nature walk; practice shows shapes standing alone. Distractors: pentagon (one side missed where cells touch), quadrilateral. Bound on a later plan, after the free-form `math-2-trans-02` (section 5). |

2.0.0 transfers, left as found: `math-2-trans-01` (choose a tape, a short ruler or a measuring cup for a bedroom) is tool **selection**, which the graph assigns to the draft skill `ccss-math.2.MD.A.1.tools`, not to `2.MD.A.1`; it does not serve NON_VERBAL. `math-2-meas-trans-01` is the measuring transfer at all four levels. `math-2-trans-02` (shape hunt in the kitchen) is free-form, carries no `context:` tag, and also serves as the reflection item for `2.G.A.1`; it remains the first transfer the planner binds for that skill.

## 9. Where a support could change what is measured

- **Fluency with a model.** `math-2-facts-ind-02` shows two ten frames (8 and 5), and its NON_VERBAL support lets counters be dragged between frames. A correct answer there may come from counting or from moving counters, not from a mental strategy. It is pictorial practice of make-a-ten; the model-free evidence is `math-2-facts-ind-01`, `math-2-facts-form-01` and `math-2-facts-summ-01`.
- **Blocks on `math-2-addsub-ind-02`** (the picture shows 83; NON_VERBAL may drag blocks to a take-away tray and trade a rod): this is subtraction *with a model*. It is scored by the chosen number only, so it does not record the solution path the skill's second evidence statement asks the learner to show. Model-free subtraction is `math-2-addsub-form-02` and `math-2-addsub-summ-01`.
- **Guided items show the work** (`math-2-addsub-guided-02` shows 54 already traded; NON_VERBAL drags blocks to a tray and counts what is left). That is intended for guided practice and is never independent evidence.
- **`math-2-pv-summ-01` NON_VERBAL** puts 9 flats, 9 rods or 9 cubes on the answer cards beside the words. It keeps the decision (which place is the 9 in 905?) but removes the need to read "hundreds / tens / ones".
- **Drag summative `math-2-meas-summ-01`**: its only supports are read-aloud cards and snap-to-zone; the rubric separates "first try" from "after moving a card". The picture's dashed guide lines from each object's end to the ruler are part of the task at every level.
- **Ruler pictures are not life-size.** One "centimetre" is 25 SVG units and one "inch" on the tape is 20. A learner who holds a real ruler to the screen will not get the printed answer. Every added item asks the learner to read the pictured ruler or tape; none tells the learner to fetch or use a real one. The two independent items say so in words ("Use the ruler in the picture…", "Use the centimetre ruler in the picture.").
- Reading is never required: every prompt and choice is read aloud.

## 10. Facts, figures and pictures to verify

Arithmetic and keys (each re-derived by hand and by a script that recomputes the stated sums; all agree):

| item | fact | key (distractors) |
|---|---|---|
| `math-2-addsub-inst-01` | 26 + 17: 20 + 10 = 30, 6 + 7 = 13, 30 + 13 = 43 | narration |
| `math-2-addsub-inst-02` | 52 − 17: 4 tens 12 ones; 12 − 7 = 5; 4 − 1 = 3 tens; 35 | narration |
| `math-2-facts-guided-01` | 7 + 5 = 12 (3 fill the ten, 2 left) | 12 (11, 15) |
| `math-2-pv-guided-01` | 3 flats, 0 rods, 5 cubes = 305 | 305 (35, 350) |
| `math-2-addsub-guided-01` | 45 + 28 = 73 | 73 (63, 613) |
| `math-2-addsub-guided-02` | 54 − 26 = 28 (4 tens 14 ones) | 28 (32, 38) |
| `math-2-prereq-oa-form-01` / `-02` | 8 + 3 = 11; 12 − 4 = 8 | 11 (10, 5); 8 (16, 9) |
| `math-2-prereq-tens-form-01` / `-02` | 9 tens 3 ones = 93; 56 has 5 tens | 93 (39, 12); 5 tens (6 tens, 56 tens) |
| `math-2-facts-form-01` | 11 − 7 = 4 | 4 (16, 18) |
| `math-2-pv-form-01` | 6 hundreds 0 tens 3 ones = 603 | 603 (63, 630) |
| `math-2-addsub-form-01` / `-02` | 28 + 34 = 62; 64 − 27 = 37 | 62 (52, 512); 37 (43, 47) |
| `math-2-facts-reteach-01` | 8 + 6 = 14 via 8 + 2 + 4; 9 → 10 is 1 hop | 1 (4, 10) |
| `math-2-pv-reteach-01` | 134 = 1 flat, 3 rods, 4 cubes; in 215 the 1 is in the tens place | The tens box |
| `math-2-addsub-reteach-01` | 43 − 18 = 25 via 2 + 20 + 3; 27 → 30 is 3 | 3 (7, 30) |
| `math-2-facts-ind-01` / `-02` | 9 + 9 = 18; 8 + 5 = 13 | 18 (17, 19); 13 (15, 12) |
| `math-2-pv-ind-01` | 4 flats, 2 rods, 0 cubes = 420 | 420 (42, 402) |
| `math-2-addsub-ind-01` / `-02` | 48 + 26 = 74; 83 − 45 = 38 | 74 (64, 84); 38 (42, 48) |
| `math-2-facts-trans-01` | 7 + 9 = 16 | 16 (15, 2) |
| `math-2-pv-trans-01` | 2 × 100 + 6 × 10 + 4 = 264 | 264 pencils (462, 12) |
| `math-2-addsub-trans-01` | 27 + 48 = 75 | 75 cans (65, 21) |
| `math-2-facts-summ-01` | 12 − 9 = 3 | 3 (4, 21) |
| `math-2-pv-summ-01` | the 9 in 905 is 9 hundreds = 900 | 9 hundreds, which is 900 (9 tens — reads past the 0; 9 ones) |
| `math-2-addsub-summ-01` | 84 − 57 = 27 | 27 (33, 37) |

Rulers (drawn from one function: the 0 mark at x = 15, one centimetre = 25 units, then looked at in a rendered sheet): eraser 0 → 5; leaf 0 → 6.8 ("about 7"); marker 0 → 7.8 ("about 8"); comb 0 → 9.8 ("about 10"); feather 0 → 7; ribbon 0 → 9; paper clip with four numbered cubes 0 → 4; three things on one ruler: beads 4, straw 7, ribbon 10; inch tape 0 → 10 with the plant top at 8.

Shapes: `img-house-pentagon` has five sides; in `img-side-count-shapes` the L-shape has six sides numbered 1–6 and the green shape has four; `img-honeycomb-cells` is four six-sided cells that share sides; `img-shapes-by-side-count` shows a 3-, a 4-, a 5- and a 6-sided shape with those numbers printed under them; `img-lopsided-hexagon` has six sides.

Base-ten blocks: the hundred flats in the three added pictures (`img-blocks-305`, `img-blocks-420`, `img-place-value-chart-134`) are drawn as 10 × 10 grids (changed in the red-team pass; they were 5 × 5). The 2.0.0 picture `img-blocks-247` still shows 5 × 5 flats.

Please check by eye, on a device, at the size learners see:

1. All 26 new SVGs. They were rendered to PNG and compared with their alt text and prompt here, but not viewed in the product.
2. The "between two marks" pictures (leaf, marker, comb): confirm the tip is clearly nearer the intended mark at learner size.
3. `img-jotting-26-plus-17` is SVG text in a monospace font; confirm it renders legibly where fonts differ.
4. Units: the pack says "centimetres" (2.0.0 spelling) and the transfer uses inches. Confirm both unit systems are wanted for your learners.
5. Vocabulary: "quadrilateral", "pentagon", "hexagon", and the strategy name "jotting" (taken from the skill's evidence statement).

## 11. Things in the graph or the 2.0.0 content that looked off (not changed here)

Graph (`ccss-math-1-8`):

- `2.OA.B.2`'s description says "quickly… from memory", while its evidence statements say "at the learner's own pace". The additions follow the evidence statements and the no-timing rule.
- `2.NBT.B.5` is titled "Fluently add and subtract within 100"; its evidence statements again say "at the learner's own pace" and ask for one solution path shown with a model or jotting. No added item asks the learner to *produce* a jotting; choices cannot show a solution path. Evidence statement 2 is therefore modeled (instruction, reteach) but not elicited.
- `2.G.A.1` evidence statement 1 includes naming a **cube** by its faces, and the description mentions faces. No activity in the pack, old or new, shows a solid shape. Evidence statement 2 (pick out *every* shape with a stated attribute) is met only by single-answer items. Both are real gaps, not closed in 2.1.0.
- `2.MD.A.1` and `2.G.A.1` are entry points only because their real prerequisites sit in another graph (section 3).

2.0.0 activities a reviewer may want to revisit (all left byte-for-byte as they were):

- Speed wording, against the no-timing rule and the evidence statements: `math-2-form-03` ("Say the answer as quickly as you can"), `math-2-ind-05` ("One more speed round"), `math-2-form-01` ("no fingers if you can"). `math-2-ind-05` is the independent item the planner binds for `2.OA.B.2` at STANDARD, SUPPORTED and LOW_VERBAL.
- LOW_VERBAL variants that ask for a spoken number on keyed choice items (`math-2-guided-01`, `math-2-form-01`) — the pattern the K12-4 red-team flagged as unscorable.
- `math-2-summ-01` scores a "fluency" criterion (works efficiently, self-checks with an estimate) and `math-2-summ-02` a "follow-up voice turn"; neither is asked for by its prompt.
- `math-2-summ-03` asks the learner to **draw** a pentagon and a hexagon, which the graph assigns to the draft skill `ccss-math.2.G.A.1.draw`.
- `math-2-trans-01` measures tool selection (section 8).
- `math-2-reteach-01` is narration only (no step for the learner to try).
- The 2.0.0 release-note sentence contains the word "placeholder"; it is kept unchanged as instructed.

## 12. What was and was not verified

Run on 2026-11-16 against the pack source:

- `pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs packages/content-pack/src/seeds/math-2-fall-2026.ts math2Fall2026 nova --skills ccss-math.2.OA.B.2,ccss-math.2.NBT.A.1,ccss-math.2.NBT.B.5,ccss-math.2.MD.A.1,ccss-math.2.G.A.1` → exit 0: structural validator and publish floor clean, 7/7 phases for all five skills, bound at all four levels, the two grade-1 skills reported as "prerequisite probe (formative check only)", no bank-prompt reuse.
- `packages/content-pack` test suite (vitest, 30 files, 1193 tests) → all pass, including the superseded-version test that proves 2.1.0 only adds to 2.0.0.
- A scratch check compared every 2.0.0 activity and asset with the base commit (deep-equal, same order), recomputed every keyed sum, and checked each addition for four levels, non-speech LOW_VERBAL / NON_VERBAL modes, one correct choice, misconception tags on formative checks, a context tag on transfers and an independence criterion on summatives. A second scratch check confirmed that each of the ten grade-1 and grade-2 skills binds only in the pack of its own grade and that each plan opens with the probe listed in section 5.

Not done: no subject-specialist read; no trial with learners; no check in the running product that variants, supports and drag targets behave as described; no calibration of difficulty. Bank items were read for alignment only, and no bank prompt or scenario is reused.

## Independent red-team pass

**Who did this.** A second AI agent (`redteam-math`), on 2026-11-16, re-deriving every answer from the pack source rather than taking it from the author's notes. It is **not** a human subject-specialist review and does not replace one. The review of record is unchanged (the owner direction of 2026-11-16).

### What was checked

- All 62 activities were read, with every LOW_VERBAL / NON_VERBAL variant, rubric and tag. The 42 added ones were reviewed for change; the 20 from 2.0.0 were read only to check the additions against them (shared answers, shared pictures, order in the plan).
- Every fact, two-digit sum and difference, place-value split, ruler reading and side count was worked out first and then compared with the marked key, each distractor, each variant and the picture.
- All 24 pictures the author added were traced from their coordinates (counters, flats, rods, cubes, the position of every object end against the ruler ticks, polygon vertices) and rendered to PNG with Chromium, at full size and at phone width for the "between two marks" rulers.
- The production plan for each of the five skills at each of the four levels was composed with the real planner, to see which items a learner meets back to back. The bindings match the table in section 5.
- The 30 v3 bank items for the five grade-2 skills and the 15 for the two probed grade-1 skills were read; no added prompt, number set or story is taken from them.

Ruler readings re-derived from the drawings (0 mark at x = 15, 25 units to a centimetre): eraser 0 → 5; leaf 0 → 6.8; marker 0 → 7.8; comb 0 → 9.8; feather 0 → 7; ribbon 0 → 9; paper clip and four cubes 0 → 4; beads 4, straw 7, ribbon 10 on the shared ruler; bean plant 0 → 8 on the inch tape (20 units to an inch). All agree with the keys.

### Findings and what was changed

No wrong key was found in the added content.

| # | severity | activity / asset | finding | change made |
|---|---|---|---|---|
| 1 | high | `img-blocks-305`, `img-blocks-420`, `img-place-value-chart-134` | Each hundred flat was drawn as a 5 × 5 grid: 25 small squares standing for one hundred. `math-2-pv-reteach-01` says "ten tens snap into 1 hundred flat" beside such a picture. (Copied from the 2.0.0 picture `img-blocks-247`.) | The flats in the three added pictures are now 10 × 10 grids. `img-blocks-247` is 2.0.0 content and still shows 5 × 5 flats — see "reported, not changed". |
| 2 | medium | `math-2-geo-inst-01`, `math-2-geo-guided-01` | Both showed `img-shape-set`, the picture of `math-2-ind-03`, which is the only independent item for `2.G.A.1` at every level. The guided item counted the six sides of the blue hexagon; the very next item asks the learner to tap the shape with six sides in the same picture. The LOW_VERBAL instruction also named each shape in it. | Two new pictures: `img-shapes-by-side-count` for the instruction and `img-lopsided-hexagon` (yellow, unequal sides) for the guided item, with "blue" → "yellow" in its prompt. `img-shape-set` is now first seen in the independent item. |
| 3 | medium | `math-2-facts-summ-01` | 14 − 6 = 8 is the reverse of the worked example of the added reteach `math-2-facts-reteach-01` (8 + 6 = 14, with 8, 10 and 14 marked on its number line). | Now 12 − 9 = 3 (distractors 4 = counts back saying the starting number first, 21 = adds). Rubric and variants updated. |
| 4 | medium | `math-2-facts-ind-01` | 7 + 6 = 13 has the same answer as `math-2-facts-ind-02` (8 + 5 = 13); at NON_VERBAL the two are shown one after the other. It is also the fact family of the 2.0.0 check `math-2-form-01` (13 − 6). | Now 9 + 9 = 18 (distractors 17, 19). |
| 5 | medium | `math-2-facts-form-01` | 12 − 5 = 7 has the same answer as the 2.0.0 check for the same skill (`math-2-form-01`, 13 − 6 = 7), so it is a weak "other form" after a reteach, and it is the reverse of the guided item `math-2-facts-guided-01` (7 + 5 = 12). | Now 11 − 7 = 4 (distractors 16 = smaller digit from larger, 18 = adds); tags renamed to the new choice ids. |
| 6 | low | `math-2-pv-summ-01` | Same template and same answer place ("N tens, which is N0") as the 2.0.0 check `math-2-form-02` (the 3 in 536), which is the other form for this skill and the opening probe of the next one. | Now "In the number 905, what does the digit 9 stand for?" → 9 hundreds. The distractor "9 tens" now shows a learner who reads past the 0. |
| 7 | low | `math-2-pv-guided-01` | Three cues: the flats were counted, the zero was explained and the cubes were counted ("the five cubes"). | The cube count is left to the learner; the zero is the one cue. |
| 8 | low | `math-2-facts-reteach-01`, `math-2-addsub-reteach-01` | LOW_VERBAL / NON_VERBAL asked "how many hops to reach 30", but the answer is the size of one hop (3), not the number of hops (1). | Reworded: "Tap how many you hop to reach 30" / "Tap the number that shows how far it is from 27 up to 30" (and the same for 9 → 10). |
| 9 | low | `math-2-meas-inst-01` | LOW_VERBAL variant said "Say the unit" although its response mode is pointing. | Now "Then the unit: five centimetres." |
| 10 | low | `math-2-meas-ind-01` | "Measure it to the nearest centimetre" did not say with what. | Now "Use the ruler in the picture to measure it to the nearest centimetre." |
| 11 | low | the eight added ruler pictures | The label 12 sat on the right edge of the ruler. | Ruler body widened by 10 units, as on the 2.0.0 rulers. |
| 12 | low | `math-2-prereq-oa-form-01` | 6 children and 5 more (11) used the same three numbers as the v3 bank item for `1.OA.A.1` "had 6… now has 11… how many did she get" (6 + ? = 11). The story and the unknown differ, so the verifier's prompt check passes, but the fact would be shown before the assessment. | Now 8 children and 3 more (11; distractors 10 and 5). |

### The author's judgement calls

- **(d) Rulers and the tape are not life-size** — confirmed that no added prompt tells the learner to fetch, hold or use a real ruler; each one reads the pictured tool ("lined up with 0 on a centimetre ruler", "Read the tape at the top of the plant", "Use the centimetre ruler in the picture"). One prompt was tightened (finding 10). The limitation itself stands: these items show reading a scale, not handling a ruler.
- **(e) The four prerequisite probes** — confirmed. `math-2-prereq-oa-form-01` / `-02` are an add-to and a take-from story within 20 (the grade-1 skill `1.OA.A.1` itself, not a grade-2 fact); `math-2-prereq-tens-form-01` / `-02` ask for the number made of 9 tens and 3 ones and for the tens in 56 (`1.NBT.B.2` itself). Their numbers (8 + 3, 12 − 4, 93, 56) appear in no math-1 item — re-checked after the math-1 red-team changes — and, after finding 12, in no bank item for those skills. They use the same question shapes as math-1's checks with new numbers; they are new forms, not copies. That a probe is never counted toward grade-2 mastery is the author's statement and was not tested here.
- **Speed wording** — none in any added item. The fluency items say "take the time you need" or "at your own pace". The added content never calls fluency "fast".

### Evidence statements that are still open (no added activity claims them)

No added activity carries an evidence claim, and none says it covers the following:

- `2.G.A.1`, statement 1: **no item shows a cube or asks about faces.** Statement 2: **no item asks the learner to pick out every shape with a stated attribute**; all are single-answer.
- `2.NBT.B.5`, statement 2: **no item asks the learner to produce a jotting or show a solution path.** The jotting and the number line are modeled in instruction and reteach; the items score the chosen number.
- `2.NBT.A.1`, statement 1 ("builds a three-digit number with… materials"): every item shows blocks already built.
- `2.MD.A.1`, statement 1 ("measures the length of several everyday objects with the ruler or measuring tape provided"): every item reads a pictured ruler. No item has the learner place a ruler.
- `2.NBT.B.5` in context: the transfer is an addition story; no subtraction story appears.

### Defects seen in 2.0.0 content (reported, not changed)

- `img-blocks-247` (used by `math-2-inst-02` and `math-2-guided-02`) draws each hundred flat as a 5 × 5 grid. After finding 1 the added pictures show 10 × 10 flats, so the two styles now meet in one skill. The 2.0.0 picture should be redrawn the same way.
- Speed wording in `math-2-inst-01` ("Fast adders…"), `math-2-form-01` ("Quick check — no fingers if you can!"), `math-2-form-03` ("as quickly as you can"), `math-2-ind-05` ("speed round") and the `math-2-summ-01` rubric ("quickly"). `math-2-ind-05` is the independent item bound for `2.OA.B.2` at STANDARD, SUPPORTED and LOW_VERBAL.
- The items already listed in section 11.

### Left for a human reviewer

- Everything under "still open" above.
- `math-2-geo-trans-01`: "hexagon" is also the answer of the guided item and of the independent item. The transfer still needs a side count where cells share sides, but a learner who answers "hexagon" from habit is scored correct.
- `math-2-geo-reteach-01` calls an L-shape a hexagon. That is correct (six sides), and it is the point of the reteach, but confirm it is wanted at grade 2.
- Rods in this pack are plain bars and a cube is drawn larger than a tenth of a rod; the pictures are schematic. `math-2-addsub-inst-02` and `math-2-addsub-guided-02` rely on "one rod is ten cubes" being taken on trust.
- `math-2-facts-summ-01` has the distractor 21, which is above 20.
- Spelling: the additions keep the 2.0.0 "centimetres" but also write "color"; pick one convention.
- Whether the supports the variants name (drag-to-trade board, tap-to-count marking, read-aloud cards) exist in the product. None was run.
- All pictures at the size learners see, in particular the three "between two marks" rulers, where the object ends 0.2 cm short of the nearer mark.

### Verification after the changes (2026-11-16)

- `pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs packages/content-pack/src/seeds/math-2-fall-2026.ts math2Fall2026 nova --skills ccss-math.2.OA.B.2,ccss-math.2.NBT.A.1,ccss-math.2.NBT.B.5,ccss-math.2.MD.A.1,ccss-math.2.G.A.1` → exit 0, last line `✓ structural + publish floor clean; every checked skill binds a full loop at every declared level; no bank-prompt reuse.`
- `pnpm --dir packages/content-pack exec vitest run src/__tests__/superseded-seeds.test.ts` → 1 file, 4 tests, all pass (the 20 activities and 6 assets of 2.0.0 are unchanged). A separate deep-equal check against the retained 2.0.0 copy found no difference and the same order.
- `pnpm --dir packages/content-pack exec vitest run` → 30 files, 1223 tests, all pass at the last run (1193 at the first run of this pass; other agents were changing the shared tree in between, and which tests were added was not checked).

Not done in this pass: no run in the product, no trial with learners, no check of the planner beyond a first plan per skill and level, no human read.

## Round 2

Authoring updates completed for §4.7 (version remains `2.1.0`, unpublished; existing activity IDs preserved; `packages/content-pack/src/seeds/superseded/math-2-fall-2026.2.0.0.ts` remains frozen):

- **Fixed 2.0.0 defects (Section B)**:
  - `math-2-inst-01`, `math-2-form-01`, `math-2-form-03`, `math-2-ind-05`: removed speed wording (`"Quick check — no fingers"`, `"fast fact"`, `"as quickly as you can"`, `"Speed round"`) in favor of `"At your own pace"` / `"take your time"`.
  - `math-2-trans-01`: replaced off-construct tool-selection prompt with a `ccss-math.2.MD.A.1` ruler measurement task (`"Measure a bookmark by the book shelf"`, `img-ruler-bookmark-6`, 6 cm).
  - `math-2-guided-01` & `math-2-form-01`: changed `LOW_VERBAL` variants from spoken responses (`"Say..."`) to tapping responses (`"Tap..."`) matching `responseMode: "selection"`.
  - `math-2-summ-01` (`fluency` → `independence`) & `math-2-summ-02` (`justification` follow-up voice turn → `independence`): updated rubrics so they do not score an unasked follow-up voice turn or speed.
  - `img-blocks-247` (`BLOCKS_247_SVG`): replaced 5×5 grids on the hundred flats with 10×10 grids (`100` small squares per flat).
- **Closed Section D evidence gaps**:
  - `ccss-math.2.G.A.1`: added `math-2-geo-inst-02` (`"A cube is a solid shape with six square faces"`, `img-cube-faces`), `math-2-geo-guided-02` (`"Count the cube's faces together"`), `math-2-geo-ind-02` (`"On your own: find the cube"`, `img-cube-vs-flat`), and `math-2-geo-ind-03` (`"On your own: pick every shape with 5 angles"`, `img-pick-five-angles`).
  - `ccss-math.2.NBT.B.5`: added `math-2-addsub-ind-03` (`type: "draw"`, learner addition jotting for `39 + 25` scored on `solution-path-jotting`, `sum-accuracy`, `independence`) and `math-2-addsub-trans-02` (subtraction story `"Rolls at the neighborhood bakery"`, `94 − 36 = 58`).
  - `ccss-math.2.NBT.A.1`: added `math-2-pv-ind-02` (`"On your own: build 504 on the chart"`, `drag_drop` into `Hundreds` / `Ones` / `Leave in tray`).
  - `ccss-math.2.MD.A.1`: added `math-2-meas-ind-03` (`"On your own: place the ruler the right way"`, `drag_drop` distinguishing proper zero-edge ruler placement from common mistakes).
- **`releaseNotes`**: updated summary of 2.0.0 fixes and Section D additions while preserving the `owner-attested:2026-11-16` wording.

### Proposed graph wording edit for owner decision (A8 — graph not edited)

- **File**: `packages/skill-graphs/src/seeds/ccss-math-1-8.ts` (line 131, skill `ccss-math.2.OA.B.2`, field `description`):
  - Current: `"I can quickly add or subtract any two numbers up to 20 from memory."`
  - Proposed: `"I can add or subtract any two numbers up to 20 using mental strategies or known facts at my own pace."` (removes `"quickly"` so `description` agrees with both `evidenceStatements` at line 139–140: `"at the learner's own pace"`).

### Round 2 verification

- `pnpm --filter @aivo/content-pack build` exited 0.
- `pnpm -s k12:verify-pack packages/content-pack/src/seeds/math-2-fall-2026.ts math2Fall2026 nova --skills ccss-math.2.OA.B.2,ccss-math.2.NBT.A.1,ccss-math.2.NBT.B.5,ccss-math.2.MD.A.1,ccss-math.2.G.A.1` exited 0 (`✓ structural + publish floor clean; every checked skill binds a full loop at every declared level; no bank-prompt reuse.`).
- Not done: no human specialist read, no live learner or device execution.

## Independent red-team pass (Round 2)

**Who did this.** An independent AI red-team reviewer (separate from the Round 2 authoring agent), checking every Round 2 addition and modified 2.0.0 item against the skill graph's `evidenceStatements`, v3 bank overlap, answer leakage, and SVG/variant alignment. It is **not** a human subject-specialist read.

### Findings and fixes applied

- `img-cube-vs-flat` & `img-pick-five-angles`: rewrote `alt` text neutrally so neither reveals `"cube"`, `"square"`, side counts, or `"pentagon"` / `"hexagon"` before the learner answers (`math-2-geo-ind-02`, `math-2-geo-ind-03`).
- `math-2-geo-guided-02`: removed the `"3 faces ... and 3 more faces"` answer giveaway from both base and `LOW_VERBAL` prompts while retaining one guided cue (start with the center strip of four squares).
- `math-2-pv-ind-02`: removed `"Leave in tray (0 tens)"` hint leak in the zone name and added `{ id: "zero-rods", label: "0 ten-rods (0)", value: "Tens" }` so the `"Tens"` drop zone named in the prompt actually exists.
- `math-2-meas-ind-03`: added inline SVG asset `img-ruler-place-cards` depicting the four placement cards and attached it via `assetRefs` so `NON_VERBAL` ("Look at the picture on each card") matches a rendered visual.
- `releaseNotes`: replaced `"This content is agent-authored."` with `"Agent-authored (K12-7)."` to match `attestation-rule.mjs` verbatim.
- Left open for human review: `math-2-addsub-ind-03` (`type: "draw"`) sits at index 2 for `ccss-math.2.NBT.B.5` independent items where the planner takes at most 2 per segment, and rubric-scored draw items are not auto-scored toward mastery.

