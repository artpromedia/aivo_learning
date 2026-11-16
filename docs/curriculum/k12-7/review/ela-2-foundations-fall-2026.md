# `ela-2-foundations-fall-2026` · review notes (K12-7)

Pack source: `packages/content-pack/src/seeds/ela-2-foundations-fall-2026.ts` (export `ela2FoundationsFall2026`).
Tutor: `sage`. Graph: `k12w1-reading-k-8` (reviewed). Band label: grade 2. Version 1.0.0.

**Status.** Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read.

No person has read this content, and nothing has been tried with a learner. The authoring agent re-derived every key, checked every word against its spelling pattern and its vowel sound, read every variant, and rendered every picture and card to an image and looked at it. That is self-checking, not review. Section 11 lists what a reading specialist must judge, in the order that matters most.

## 1. What this pack is for

This is the second half of the connected reading-foundations path that starts in `ela-1-foundations-fall-2026`.

| Skill | Title | CCSS | Prerequisites in the graph | In this pack |
| --- | --- | --- | --- | --- |
| `ccss-ela.2.RF.3a` | Spot the vowel sound while reading | RF.2.3a | `ccss-ela.1.RF.2a`, `ccss-ela.1.RF.3c` | taught; opens with the RF.1.3c probes |
| `ccss-ela.2.RF.3b` | More vowel teams to read | RF.2.3b | `ccss-ela.1.RF.3c` | taught; opens with the RF.1.3c probes |
| `ccss-ela.1.RF.3c` | Silent e and vowel teams | RF.1.3c | (`ccss-ela.1.RF.3b`) | **probe only**: two formative checks, nothing else |

Every edge above was read from the seed graph and matches the brief. No edge was invented.

**The probes.** The planner opens a lesson with a check on a graph prerequisite only when the same pack carries a `formative_check` for it. So this pack carries two formative checks with the true grade-1 skill id `ccss-ela.1.RF.3c`. They are new forms: their words (globe, glob, gold; paint) are not used in the grade-1 pack and are not in the v3 bank. No other phase is authored for that skill here; its lesson is in the grade-1 pack. `ccss-ela.1.RF.2a` (hearing long and short vowels), the other prerequisite of RF.2.3a, has **no probe here** and no lesson in either pack; see section 12.

## 2. Unit through-line: "Vowel Detectives"

The learner is a detective who looks for clues in a word's spelling.

- **Warm-up (the probes).** Two quick cards on what grade 1 taught: a silent e, and two vowels together.
- **Case 1, RF.2.3a: short or long?** Three spelling clues. One vowel letter closed in by a consonant is usually short (kit). A silent e at the end makes the vowel long (kite). A vowel team such as ai, ea or oa is long (mail). The learner sorts printed words by vowel sound and picks the spelling that fits a picture.
- **Case 2, RF.2.3b: teams that make new sounds.** oo (zoo, or hook), ow (town, or grow), oy (joy), aw (paw). When a team has two sounds: try one, check for a real word, try the other.

## 3. The construct rule, and how the pack keeps it

These are reading skills. Reading the target for the learner removes the skill. So in every scored step the target words are print inside an SVG card, and the answer never requires a printed target to be spoken.

| Format | Where the target is | What the learner chooses | Labels |
| --- | --- | --- | --- |
| Word card → pictures | One printed word inside the card | One of three numbered pictures | A number and a **meaning clue**, never the picture's name |
| Picture → word cards | Two or three printed words, tagged | One card | "Card A" … or "Card 1" … |
| Question about cards ("Which card has a short vowel sound?") | Three printed words, tagged | One card | "Card A" … or "Card 1" … |
| Sort | Four or five printed words, tagged A to E | A bin for each card tag | Items are "Card A" … "Card E"; only the two **bins** are named ("short vowel sound", "oo as in zoo") |
| Read aloud to an adult | Words on a card | Nothing: the adult scores a rubric | none |

What was done so the target is never spoken or printed outside its card:

- No scored prompt, variant prompt, title, choice label or bin name contains a word the learner must read. A script checked this for all 20 scored activities.
- The key words that name a sound (zoo, hook, town, grow) do appear in prompts and bins. They are taught sound labels, not targets, and no card to be sorted is one of them.
- Alt text of a scored card spells its letters ("the letters s, t, e, m") and never says the word, so a screen reader does not read a target aloud.
- Every scored activity carries the tag `construct:decoding` (the kindergarten step route holds device read-aloud for it) and the tags `support-changes-construct:reading-a-word-card-aloud` and `…:sounding-out-or-blending-for-the-learner`. The same is said in the prompt ("No one will read the cards for you") and in the LOW_VERBAL and NON_VERBAL supports. Reading a card aloud is welcome in practice; it turns the step into a shared model, and both kinds of exit rubric record it as "With help".

## 4. Activities by skill and phase (25)

| Skill | instruction | guided | independent | formative check | reteach | transfer | summative |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ccss-ela.2.RF.3a` | `e2f-rf3a-inst-01` | `e2f-rf3a-guided-01`<br>`e2f-rf3a-guided-02` | `e2f-rf3a-ind-01`<br>`e2f-rf3a-ind-02` | `e2f-rf3a-form-01`<br>`e2f-rf3a-form-02` | `e2f-rf3a-reteach-01` | `e2f-rf3a-trans-01` | `e2f-rf3a-summ-01`<br>`e2f-rf3a-summ-02` (read aloud) |
| `ccss-ela.2.RF.3b` | `e2f-rf3b-inst-01`<br>`e2f-rf3b-inst-02` | `e2f-rf3b-guided-01`<br>`e2f-rf3b-guided-02` | `e2f-rf3b-ind-01`<br>`e2f-rf3b-ind-02` | `e2f-rf3b-form-01`<br>`e2f-rf3b-form-02` | `e2f-rf3b-reteach-01` | `e2f-rf3b-trans-01` | `e2f-rf3b-summ-01`<br>`e2f-rf3b-summ-02` (read aloud) |
| `ccss-ela.1.RF.3c` (probe) | — | — | — | `e2f-probe-rf3c-form-01`<br>`e2f-probe-rf3c-form-02` | — | — | — |

RF.2.3a 11, RF.2.3b 12, probes 2. Types: narration 5, multiple choice 12, match (sort) 6, voice (free-form, rubric-scored) 2. 25 inline SVG assets; every activity carries at least one. Among the 11 three-choice items the key is in position 1, 2 and 3 three, four and four times.

### What the planner serves

Checked with the production-mode planner (`composeLearningPlan`, scaffold off) for both skills at STANDARD and NON_VERBAL:

1. **Readiness.** Both lessons open with the two RF.1.3c probes (`e2f-probe-rf3c-form-01`, `-02`) as the prerequisite check. A learner who takes both lessons meets the same two probes twice; the planner decides that.
2. Concept (`inst-01`), context (`inst-02` for RF.2.3b; `inst-01` again, served once, for RF.2.3a), worked example (`guided-01`), guided practice (`guided-02`), independent practice (`ind-01`, `ind-02`), application (`summ-01`), transfer (`trans-01`), reflection.
3. **Reflection** is the read-aloud task (`summ-02`) at STANDARD, SUPPORTED and LOW_VERBAL. At NON_VERBAL it is `summ-01` again (served once) and no oral reading is asked for.
4. `reteach-01` is routed to after a miss; it is not in the main sequence.
5. Each skill's own two formative checks are not cited by its default plan (the opening check is on RF.1.3c). They remain as another form after a reteach.
6. Asked to teach `ccss-ela.1.RF.3c` from this pack, the planner refuses with `no_usable_content`, as it should: the skill is probed here, not taught.

## 5. Word lists and their patterns

All words are one syllable and regularly spelled for the pattern claimed. Words whose vowel differs between common accents (room, roof, root, broom, hoop) were kept out.

### RF.2.3a — short or long?

| Activity | Cards (tag: word, vowel sound, the spelling clue) |
| --- | --- |
| inst-01 (model) | kit (short, one closed-in vowel); kite (long, silent e); mail (long, team ai) |
| guided-01, "which is long?" | A: rod (short) · B: red (short) · **C: rode (long, silent e)** |
| guided-02, picture of a hat | A: hate (long) · **B: hat (short)** |
| ind-01, sort | A: stem (short; an e that is not silent) · B: gate (long, silent e) · C: soap (long, team oa, no final e) · D: drip (short) |
| ind-02, picture of a pan | A: pain (long, team ai) · **B: pan (short)** · C: pane (long, silent e) |
| form-01, "which is short?" | **A: nest (short)** · B: neat (long, team ea) · C: nine (long, silent e) |
| form-02, sort two pairs | A: mat (short) · B: cute (long) · C: cut (short) · D: mate (long) |
| reteach-01 (model; try) | rob, robe; bite |
| trans-01, sort a lunch list | A: jam (short) · B: lime (long, silent e) · C: toast (long, team oa) · D: peas (long, team ea) |
| summ-01, sort | A: pond (short) · B: seat (long, team ea) · C: sled (short; an e that is not silent) · D: vine (long, silent e) · E: road (long, team oa) |
| summ-02, read aloud | 1 drop (short) · 2 spoke (long) · 3 trail (long) · 4 best (short) |

Two shortcuts are deliberately made to fail: "any word with an e is long" (stem, sled, nest, red, best) and "only a final e makes a vowel long" (soap, toast, peas, seat, road, neat, pain, trail). Twice the answer is the short word of a pair, so "pick the longer card" also fails.

### RF.2.3b — oo, ow, oy, aw

| Activity | Target and choices |
| --- | --- |
| inst-01, inst-02 (models) | key words zoo, hook, town, grow, joy, paw; worked words scoop (zoo sound), stood (hook sound) |
| guided-01, word card | **spoon** → pictures: sun, **spoon**, moon |
| guided-02, "same oo as zoo?" | 1: wood (hook sound) · **2: stool (zoo sound)** · 3: shook (hook sound) |
| ind-01, word card | **crown** → pictures: clown, crow, **crown** |
| ind-02, sort oo | A: tooth (zoo) · B: hood (hook) · C: loop (zoo) · D: wool (hook) · E: noon (zoo) |
| form-01, word card | **straw** → pictures: star, **straw**, saw |
| form-02, sort ow | A: frown (town) · B: howl (town) · C: bowl (grow) · D: glow (grow) |
| reteach-01 (model; try) | blow; tool |
| trans-01, word card | **cook** → pictures: **cook**, coat, cake |
| summ-01, word card | **town** → pictures: tooth, toys, **town** |
| summ-02, read aloud | 1 soon (oo, zoo) · 2 took (oo, hook) · 3 down (ow, town) · 4 slow (ow, grow) · 5 boy (oy) · 6 draw (aw) |

`form-02` puts "howl" and "bowl" side by side: they end alike and sound different, so the cards cannot be sorted by how they look.

### RF.1.3c probes

| Probe | Target and choices |
| --- | --- |
| `e2f-probe-rf3c-form-01`, picture of a globe | 1: glob · 2: gold · **3: globe** (silent e) |
| `e2f-probe-rf3c-form-02`, word card | **paint** (team ai) → pictures: **paint**, pants, pin |

## 6. Which levels each skill claims, and what differs

| Skill | STANDARD | SUPPORTED | LOW_VERBAL | NON_VERBAL | PRE_SYMBOLIC |
| --- | --- | --- | --- | --- | --- |
| `ccss-ela.2.RF.3a` | full loop | full loop | full loop | full loop | **not claimed** |
| `ccss-ela.2.RF.3b` | full loop | full loop | full loop | full loop | **not claimed** |
| `ccss-ela.1.RF.3c` (probes) | both | both | both | both | not declared |

**Why NON_VERBAL is claimed.** The graph's evidence statements accept it: "says, signs, or sorts whether each vowel sound is long or short" and "reads or matches word pairs" (RF.2.3a); "by matching to pictures" and "sorts printed words by the sound their shared vowel team spells" (RF.2.3b). Every keyed activity is a selection or a sort. The two read-aloud tasks are not declared for NON_VERBAL and no oral-reading claim is made there.

**Why PRE_SYMBOLIC is not claimed.** Reading print depends on treating letters as symbols for sounds. A learner who communicates before symbols cannot honestly be scored on it, so no loop is authored. The publish floor requires at least three activities at each of the five levels, so each skill's first instruction and its reteach (4 activities) carry a facilitator-led shared routine (a soft scarf pulled for a long sound; a dot stamper under a large vowel letter; two soft toys with their sounds; two big paper keys). Each script says it is not scored as the grade-2 skill, and they sit only on unscored phases. **The verifier therefore reports two unbound pairs, on purpose** (section 13).

| | STANDARD | SUPPORTED | LOW_VERBAL | NON_VERBAL |
| --- | --- | --- | --- | --- |
| Prompt | Base prompt | Base prompt (no separate variant) | Re-authored on every activity: short phrases that still ask the whole question | Re-authored on every activity it is declared for: no speech asked for |
| Demand | Same keyed task | Same | Same; no keyed item becomes a free one-word turn | Same |
| Representation | Tagged word cards; numbered pictures | Same | Same | Same |
| Support | Instructions and bin names read aloud; nothing timed | One step at a time; extra thinking time; an adult may point to one card at a time without reading it | Bin names read aloud on request; touch or point | Touch a card tag, then its bin |
| Vocabulary | short, long, vowel, silent e, vowel team, key word | Same | Same content words, shorter sentences | Same |
| Action | Select or sort; read aloud to an adult on two tasks | Same | Select, sort or point; on the two read-aloud tasks each response is one word | Select or sort only |
| Not offered | — | — | — | `e2f-rf3a-summ-02`, `e2f-rf3b-summ-02` |

On the read-aloud tasks the learner's usual way of saying sounds is accepted. The rubrics score the reading, not articulation.

## 7. Formative checks: what each wrong choice signals

| Check | Wrong choice (choice id) | Misconception | Suggested next step |
| --- | --- | --- | --- |
| `e2f-probe-rf3c-form-01` (globe) | Card 1, "glob" (`glob`) | Does not use the final e | The grade-1 RF.3c lesson in `ela-1-foundations-fall-2026` before Case 1; within this pack, `e2f-rf3a-reteach-01` shows the silent e clue |
| | Card 2, "gold" (`gold`) | Mixes up the order of the letters | Check left-to-right reading with the grade-1 RF.3b lesson |
| `e2f-probe-rf3c-form-02` (paint) | pants (`pants`) | Says a short a and skips the second vowel letter | The grade-1 RF.3c lesson (vowel teams) |
| | a pin (`pin`) | Reads only the second vowel letter | The grade-1 RF.3c lesson (vowel teams) |
| `e2f-rf3a-form-01` (which is short?) | Card B, "neat" (`neat`) | Treats a vowel team as a short vowel | `e2f-rf3a-reteach-01` (two dots side by side are a team), then `e2f-rf3a-ind-01` |
| | Card C, "nine" (`nine`) | Does not use the final e | `e2f-rf3a-reteach-01` (a dot under an e at the very end), then `e2f-rf3a-guided-01` |
| `e2f-rf3a-form-02` (sort two pairs) | "cute" or "mate" in the short bin (`cute`, `mate`) | Does not use the final e | `e2f-rf3a-reteach-01`, then `e2f-rf3a-guided-02` |
| | "cut" or "mat" in the long bin (`cut`, `mat`) | Mixes up the names short and long | Re-show the notebook of `e2f-rf3a-inst-01` with the two bin names; then `e2f-rf3a-ind-01` |
| `e2f-rf3b-form-01` (straw) | a star (`star`) | Does not keep the team together and mixes the letter order | `e2f-rf3b-inst-01` key card (aw is one sound), then `e2f-rf3b-ind-01` |
| | a saw (`saw`) | Skips the consonants in the middle of the word | Grade-1 blending of a starting blend; then `e2f-rf3b-guided-01` |
| `e2f-rf3b-form-02` (sort ow) | "bowl" with "howl", either way (`bowl`, `howl`) | Sorts by look-alike endings instead of reading the word | `e2f-rf3b-reteach-01` (try the first key, check for a real word, flip to the second) |
| | "glow" or "frown" in the other bin (`glow`, `frown`) | Uses one sound for every ow | `e2f-rf3b-reteach-01`, then `e2f-rf3b-ind-02` for the same idea with oo |

Tags are `misconception:<choiceId>:<slug>` on each check; in a sort the choice id is the card whose wrong bin signals the misconception. The suggested next steps are the author's; the step route itself sends any miss to the skill's reteach once. A miss on a probe has no reteach in this pack: the lesson it points to is in the grade-1 pack.

## 8. Transfer tasks

| Task | Same construct because | Differs from practice by |
| --- | --- | --- |
| `e2f-rf3a-trans-01` (a packing list at the lunch table) | The learner still reads printed one-syllable words and sorts each by short or long vowel | New place and word set, off the detective's desk; an uneven sort (one short, three long), so "two in each bin" does not work; two of the three long words are teams with no final e |
| `e2f-rf3b-trans-01` (a page of a picture dictionary) | The learner still decodes a word with one of the new teams and matches it to a picture | New setting chosen to hint at none of the pictures; the short oo sound, which is the less common one; the wrong pictures are the same frame with a grade-1 team (coat) and a silent e (cake), so the new team has to be told apart from the old patterns |

Contexts are tagged `context:lunch-list` and `context:picture-dictionary`; everything else is `context:vowel-detectives`.

## 9. Summative tasks and rubrics

Every rubric scores only what the prompt asks, in three observable levels (Not yet / Developing / Secure), and ends with an independence criterion (With help / After one hint / On their own).

- `e2f-rf3a-summ-01` (sort five cards): **sorts by vowel sound** (two or fewer right / three or four / all five); **reads the whole spelling** on the three cards a shortcut gets wrong, card C (sled) and cards B and E (seat, road) (none or one / two / all three); independence. "With help" if anyone read a card aloud or said its vowel sound. Hearing the two bin names is not help.
- `e2f-rf3a-summ-02` (read four words aloud, say short or long): words read; names the vowel sound; independence.
- `e2f-rf3b-summ-01` (town): Secure = the right picture as the first and only answer; Developing = starts on another picture and changes without prompting; Not yet = a wrong picture or none. Independence: "With help" if anyone read the word aloud, said its sounds or blended any of it. Naming the pictures aloud is not help.
- `e2f-rf3b-summ-02` (read six words aloud): words read (a first try with the team's other sound that the learner then fixes counts as correct); picks the right team sound on the four two-sound words; independence.

Rubric descriptors name cards by tag and pictures by description, not by the printed word.

## 10. Where a support would change what is measured

| Support | Fine in practice? | Effect on a scored step |
| --- | --- | --- |
| Reading a word card aloud, or saying its vowel sound | Yes: it is the instruction model | The step no longer shows the learner's reading. Recorded "With help" |
| Reading the bin names aloud | Yes, at every level | None: the bins are the answer categories, not targets |
| Saying the key words zoo, hook, town, grow | Yes | None: they are taught sound labels |
| Naming the pictures aloud | Yes | None: pictures are meanings; wrong pictures are near-misses, so the learner still has to decode |
| Pointing to one card at a time without reading it | Yes | None |
| Device read-aloud of the prompt | Yes | None, because no scored prompt contains a target word |
| A screen reader | — | Reads alt text, which spells each card letter by letter |
| Sorting by a visual rule without reading | — | Possible for RF.2.3a: a learner who knows "final e or two vowels means long" can sort without blending the word. The graph accepts this ("showing which spelling signals which vowel sound"). The read-aloud task is the only place decoding itself is observed, and it is not offered at NON_VERBAL |
| Fewer choices on screen | — | If a surface drops a choice, a formative check loses one of its misconception choices |

## 11. What a reading specialist must check, in this order

1. **Check every word against its pattern and its vowel sound** (section 5), in the accents of your learners. The author kept out words known to vary (room, roof, broom, hoop). Still to judge: "wool", "hood", "wood", "shook", "cook", "took", "stood" for the hook sound; "tooth", "loop", "noon", "stool", "spoon", "soon", "scoop", "tool" for the zoo sound; "bowl", "glow", "slow", "blow" for the long o. "gold" is a foil card on a probe and has a long o although no clue signals it; that does not affect the key.
2. **Is sorting enough evidence for RF.2.3a at NON_VERBAL?** A learner can sort by the look of the spelling without reading the word (section 10). The pack follows the graph's evidence statements; a specialist should say whether that is acceptable exit evidence.
3. **oy has almost no scored print.** Few oy words can be pictured. The team is taught (joy), appears as a wrong picture (toys), and is read once in the read-aloud list (boy). The evidence statement also names ou and au; they are not taught here.
4. **Do children name each picture with the intended word?** Lower-agreement pictures: the cook (a face in a tall white hat), the town (three buildings on a street), the toys (a teddy bear, a block and a ball), the crow (a black bird), the straw (a striped straw in a glass), the pants. The picture-to-card items rely on high-agreement pictures only: a hat, a pan, a globe. Adults may name pictures aloud; say so to teachers.
5. **Does the serving surface keep the rule?** Confirm on the surface that serves grades 1–2: (a) nothing speaks the SVG cards; (b) the two bin names can be heard; (c) tagged cards are large enough to read (30-unit type; a five-card row is 548 units wide and shrinks on a phone); (d) the learner understands that the "Card A" tag stands for the card lettered A in the picture.
6. **First card, first bin.** The kindergarten step route builds the bins from the cards in authored order, so in every sort card A belongs in the first bin. The sorts are authored so the bins read short then long, zoo then hook, town then grow, and their placement patterns differ (bins 1-2-2-1, 1-2-1-2, 1-2-2-2, 1-2-1-2-2, 1-2-1-2-1, 1-1-2-2). A shuffle in the renderer would remove the first-card cue.
7. **Probes as an opening check.** Both lessons open with the same two grade-1 probes. A miss sends the learner on into the grade-2 lesson: this pack has no reteach for the grade-1 skill. Someone must decide what a missed probe should do (most likely: assign the grade-1 pack).
8. **The independence criterion depends on the adult.** Nothing in the software knows whether a word was read for the child.
9. **Blind and low-vision learners.** Cards are spelled in alt text. There is no braille or large-print path in this pack.
10. **PRE_SYMBOLIC scripts.** Check materials and safety: a soft scarf held at one end by the adult throughout, a large vowel-letter card with a chunky dot stamper or large stickers, two soft toys, two big paper keys held in the adult's hands.
11. **Length.** Instruction and reteach narrations run 94–133 words. Listen to them at the pace of a seven-year-old.
12. **Assessment items.** The author read the 12 v3 bank items for the two grade-2 skills and the 6 for RF.1.3c, and avoided their words and scenarios. None of the bank's target words (pet, Pete, cub, cube, hop, hope, rat, ran, rake, pin, pine, cap, cape, tub, tube, dim, dime; boot, boat, shout, toy, brown, owl, mouse, moon, book, food, foot, pool, good, cool, look, low, cow, snow, plow; tap, tape, rid, ride, got, goat, seal, rain, rail) is a scored target here. "moon" and a saw appear as wrong pictures and "toys" as a wrong picture; a pin is a wrong picture on a probe. A person should confirm nothing here pre-teaches a bank item.

No statistics, dates or outside facts appear in the content.

## 12. Observations about the graph

- **`ccss-ela.1.RF.2a` is a prerequisite of RF.2.3a and has no probe and no lesson.** It is an oral skill (hear whether a vowel is long or short). The brief asked for probes of RF.1.3c only. The plan for RF.2.3a therefore lists a prerequisite probe for RF.1.2a with no activity behind it. A learner who cannot hear the difference between a short and a long vowel will fail Case 1 for a reason this pack cannot show. Two oral formative checks for RF.1.2a could be added here in the same way.
- **RF.2.3b's description and evidence differ in scope.** The description names oo, ow, oy and aw; evidence statement 1 lists "oo, ou, ow, oy, au, aw". The pack teaches the four in the description.
- **RF.2.3a evidence statement 2** uses "hop and hope" as its example, and the v3 bank uses that pair too. The pack uses other pairs.
- **Sub-domain names drive read-aloud.** Both skills are in "phonics-word-recognition", so the kindergarten step route holds device read-aloud for every step, including instruction. On that surface an adult reads the instructions and the bin names.
- **The probe skill's grade.** `ccss-ela.1.RF.3c` is a grade-1 skill inside a grade-2 pack. It is in the same K–2 band group, the verifier accepts it as a prerequisite probe, and nothing is relabeled: the two activities carry the grade-1 skill id.

## 13. Verification run by the author

```
pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs \
  packages/content-pack/src/seeds/ela-2-foundations-fall-2026.ts ela2FoundationsFall2026 sage
```

Exit 1, with exactly two problems, both intended:

```
ccss-ela.2.RF.3a @ PRE_SYMBOLIC: no_usable_content
ccss-ela.2.RF.3b @ PRE_SYMBOLIC: no_usable_content
```

Everything else is clean: structural validator and publish floor report nothing; both skills show 7/7 phases; both bind at STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL (8 of 8), each opening with `prerequisite_check[ccss-ela.1.RF.3c]`; the verifier reports `ccss-ela.1.RF.3c: prerequisite probe (formative check only) for ccss-ela.2.RF.3a, ccss-ela.2.RF.3b`; no bank-prompt reuse.

Also run: `tsc --noEmit -p packages/content-pack` (no errors); `vitest run src/__tests__/entry-points.test.ts` in `packages/content-pack` (9 passed; it parses every source module, including this one); an author's audit script that re-checks, for every scored activity, that the choice order equals the picture or card order in the asset, that the key equals the printed word or the pictured word, that no prompt, variant, title, label or bin contains a word the learner must read, that every wrong choice of a formative check has a misconception tag, and that the banned words are absent. The long and short key of every sort card was re-derived by hand.

Not done: no person has read the content; nothing was tried with a learner; no surface that serves grades 1–2 was exercised (the kindergarten step route serves band K only); the pack is not yet in `packages/content-pack/src/seeds/index.ts` or in `sage`'s `defaultContentPackRefs`, so the package test suite does not cover it as a registered seed.
