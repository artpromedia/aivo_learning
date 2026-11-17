# `ela-1-foundations-fall-2026` · review notes (K12-7)

Pack source: `packages/content-pack/src/seeds/ela-1-foundations-fall-2026.ts` (export `ela1FoundationsFall2026`).
Tutor: `sage`. Graph: `k12w1-reading-k-8` (reviewed). Band label: grade 1. Version 1.0.0.

**Status.** Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read.

No person has read this content, and nothing has been tried with a learner. The authoring agent re-derived every key, checked every word against its spelling pattern, read every variant, and rendered every picture and card to an image and looked at it. That is self-checking, not review. Section 11 lists what a reading specialist must judge, in the order that matters most.

## 1. What this pack is for

Grades 1–2 reading had two complete foundational lessons (phonics RF.1.3 in `ela-1-fall-2026`, fluency RF.2.4 in `ela-2-fall-2026`) with no taught path between them. This pack is the first half of a connected path from blending to reading a short text; `ela-2-foundations-fall-2026` is the second half.

| Order | Skill | Title | CCSS | Prerequisites in the graph | In this pack |
| --- | --- | --- | --- | --- | --- |
| 1 | `ccss-ela.1.RF.2b` | Blend sounds into a whole word | RF.1.2b | `ccss-ela.K.RF.2c` | taught; prerequisite not probed |
| 2 | `ccss-ela.1.RF.3b` | Sound out regular short words | RF.1.3b | `ccss-ela.K.RF.3b`, `ccss-ela.1.RF.2b` | taught; opens with the RF.2b checks |
| 3 | `ccss-ela.1.RF.3c` | Silent e and vowel teams | RF.1.3c | `ccss-ela.1.RF.3b` | taught; opens with the RF.3b checks |
| 4 | `ccss-ela.1.RF.4a` | Read a grade 1 book and get it | RF.1.4a | `ccss-ela.1.RF.3b`, `ccss-ela.1.RF.3g` | taught; opens with the RF.3b checks |

Every edge above was read from the seed graph. The brief listed RF.2b as the prerequisite of RF.3b; the graph also lists `ccss-ela.K.RF.3b`, and the pack follows the graph. No edge was invented.

## 2. Unit through-line: "The Sound Train"

Every train car carries one sound. Hooking the cars together makes a word.

- **RF.2b.** The cars carry sounds only. An adult or the device voice says the sounds one at a time; the learner hooks them together and the train stops at the picture of the word.
- **RF.3b.** The cars now carry letters and the learner is the driver who reads them: touch under each letter, say each sound, slide them together, check the word makes sense. The instruction re-uses "frog", which the learner blended by ear in the RF.2b instruction.
- **RF.3c.** Two new cars join: the silent e (a quiet car that makes the vowel say its name) and the vowel teams ai, ea and oa (two vowels riding in one car and making one sound).
- **RF.4a.** The train stops at short story cards. The learner picks what to find out, reads at their own speed, then checks by looking back at the lines.

## 3. The construct rule, and how the pack keeps it

These are blending and reading skills. Reading the target for the learner removes the skill. So in every scored step:

| Format | Where the target is | What the learner chooses | Choice labels |
| --- | --- | --- | --- |
| Oral blending (RF.2b) | Sounds in the prompt, written `/n/ … /e/ … /s/ … /t/`, said by an adult or the device voice | One of three numbered pictures | A number and the picture's name (pictures are named aloud first, as in any oral blending task) |
| Word card → pictures (RF.3b, RF.3c) | One printed word inside the SVG card | One of three numbered pictures | A number and a **meaning clue**, never the picture's name. A label that printed "sled" could be matched letter for letter with the card |
| Picture → word cards (RF.3c) | Two or three printed words inside the SVG card, tagged A, B, C | One card | "Card A", "Card B", "Card C" |
| Story card (RF.4a) | The story, as print on two SVG pages | An answer, or a sort of four sentences | The answers themselves; these are read aloud, the story card never is |
| Read aloud to an adult (RF.3b, RF.3c, RF.4a) | Words or a story on an SVG card | Nothing: the adult scores a rubric | none |

What was done so the target is never spoken or printed outside its card:

- No scored prompt, variant prompt, title, choice label or bin name contains the printed target word or any word on a card the learner must read. A script checked this for all 19 scored activities that show a word card or a word list, and checked that the eight oral blending items list their pictures in the order shown.
- The alt text of a scored word card spells the letters ("the letters s, l, e, d") and never says the word, so a screen reader does not read the target. The alt text of a story page the learner must read describes the page and says its words are deliberately not given (the WCAG 1.1.1 exception for tests). Section 11 lists what that costs a blind learner.
- The scored RF.3b and RF.3c activities carry the tag `construct:decoding`, which the kindergarten step route already honors by holding device read-aloud. The same route holds read-aloud for any skill whose graph sub-domain starts with "phonics", so on that surface an adult reads the instructions for RF.3b and RF.3c. RF.2b and RF.4a activities do not carry the tag: a device may speak their prompts, which hold the sounds (RF.2b) or the question (RF.4a) and never the story card, which is an image.
- Every scored activity names the practice supports that would change what it measures: in its prompt ("I will not read the word for you"), in tags (`support-changes-construct:reading-the-word-card-aloud`, `…:sounding-out-or-blending-for-the-learner`, `…:saying-the-whole-word`, `…:blending-the-sounds-for-the-learner`, `…:reading-the-story-card-aloud-to-the-learner`), and in its LOW_VERBAL and NON_VERBAL supports. These supports are welcome in practice. They turn the step into a shared model, and every exit rubric records them as "With help".

**Recorded audio is not part of this pack.** For RF.2b an adult, or the device voice, supplies the sounds. Sounds are written between slashes and are said as single speech sounds, never as letter names, with about a second between them and no added "uh" after a stop consonant (/b/, /d/, /g/, /k/, /p/, /t/). Vowels are short (/a/ as in at, /e/ as in egg, /i/ as in in, /o/ as in on, /u/ as in up) except `/ay/`, the long a, in one check. How a device voice reads "/s/ … /n/ …" was not tested.

## 4. Activities by skill and phase (46)

| Skill | instruction | guided | independent | formative check | reteach | transfer | summative |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ccss-ela.1.RF.2b` | `e1f-rf2b-inst-01` | `e1f-rf2b-guided-01`<br>`e1f-rf2b-guided-02` | `e1f-rf2b-ind-01`<br>`e1f-rf2b-ind-02` | `e1f-rf2b-form-01`<br>`e1f-rf2b-form-02` | `e1f-rf2b-reteach-01` | `e1f-rf2b-trans-01` | `e1f-rf2b-summ-01` |
| `ccss-ela.1.RF.3b` | `e1f-rf3b-inst-01` | `e1f-rf3b-guided-01`<br>`e1f-rf3b-guided-02` | `e1f-rf3b-ind-01`<br>`e1f-rf3b-ind-02` | `e1f-rf3b-form-01`<br>`e1f-rf3b-form-02` | `e1f-rf3b-reteach-01` | `e1f-rf3b-trans-01` | `e1f-rf3b-summ-01`<br>`e1f-rf3b-summ-02` (read aloud) |
| `ccss-ela.1.RF.3c` | `e1f-rf3c-inst-01`<br>`e1f-rf3c-inst-02` | `e1f-rf3c-guided-01`<br>`e1f-rf3c-guided-02` | `e1f-rf3c-ind-01`<br>`e1f-rf3c-ind-02` | `e1f-rf3c-form-01`<br>`e1f-rf3c-form-02` | `e1f-rf3c-reteach-01` | `e1f-rf3c-trans-01` | `e1f-rf3c-summ-01`<br>`e1f-rf3c-summ-02`<br>`e1f-rf3c-summ-03` (read aloud) |
| `ccss-ela.1.RF.4a` | `e1f-rf4a-inst-01`<br>`e1f-rf4a-inst-02` | `e1f-rf4a-guided-01`<br>`e1f-rf4a-guided-02` | `e1f-rf4a-ind-01`<br>`e1f-rf4a-ind-02` | `e1f-rf4a-form-01`<br>`e1f-rf4a-form-02` | `e1f-rf4a-reteach-01` | `e1f-rf4a-trans-01` | `e1f-rf4a-summ-01`<br>`e1f-rf4a-summ-02` (read aloud) |

Counts per skill: RF.2b 10, RF.3b 11, RF.3c 13, RF.4a 12. Types: narration 10, multiple choice 32, voice (free-form, rubric-scored) 3, match 1. RF.3c and RF.4a have two short instruction narrations instead of one long one: for RF.3c the silent e, then the vowel teams; for RF.4a the three steps, then the worked example. 55 inline SVG assets; every activity carries at least one. Among the 31 three-choice items the key is in position 1, 2 and 3 nine, eleven and eleven times.

### What the planner serves

Checked with the production-mode planner (`composeLearningPlan`, scaffold off) for every skill at STANDARD and NON_VERBAL:

1. **Readiness.** RF.3b opens with the two RF.2b formative checks. RF.3c and RF.4a open with the two RF.3b formative checks. RF.2b has no prerequisite check in the pack (its prerequisite is a kindergarten skill), so its lesson opens with its own two checks, before any teaching.
2. Concept (`inst-01`), context (`inst-02` where the skill has one, otherwise `inst-01`, served once), worked example (`guided-01`), guided practice (`guided-02`), independent practice (`ind-01` and `ind-02`), application (`summ-01`), transfer (`trans-01`), reflection.
3. **Reflection** is the read-aloud task (`e1f-rf3b-summ-02`, `e1f-rf3c-summ-03`, `e1f-rf4a-summ-02`) wherever it is declared. Where it is not (NON_VERBAL for all three; LOW_VERBAL as well for RF.4a), reflection is a keyed selection task, and no oral reading is asked for.
4. `reteach-01` is not in the main sequence. The kindergarten step route sends a learner to it after a miss on guided practice, independent practice or a check.
5. The formative checks of RF.3c and RF.4a are not cited by their own default plan (the opening probe is on RF.3b). They remain as another form after a reteach.

## 5. Word lists and their patterns

Scope of "regular" in this pack: one syllable; each consonant letter has its usual single sound; short vowels in closed syllables. **No digraphs** (sh, ch, th, wh, ck, ng) appear in any word the learner must read, because `ccss-ela.1.RF.3a` (digraphs) is not a prerequisite of these skills in the graph and is not taught here. No doubled consonants, no r-controlled vowels, no vowel teams before RF.3c.

### RF.2b — oral only (spelling does not matter; pictures are named)

| Activity | Sounds given | Word | Other pictures (what each one tests) |
| --- | --- | --- | --- |
| inst-01 (model) | /b/ /u/ /s/; /f/ /r/ /o/ /g/ | bus; frog | — |
| guided-01 | /k/ /a/ /t/ | cat | cup, can (same first sound) |
| guided-02 | /n/ /e/ /s/ /t/ | nest | net (drops /s/), vest (first sound) |
| ind-01 | /k/ /l/ /o/ /k/ | clock | sock (keeps only the ending), lock (drops the first sound) |
| ind-02 | /p/ /l/ /a/ /n/ /t/ | plant | pan, ant (keep only part of the word) |
| form-01 | /t/ /e/ /n/ /t/ | tent | ten, net |
| form-02 | /s/ /n/ /ay/ /l/ | snail | nail, sail |
| reteach-01 (model; try) | /s/ /w/ /i/ /m/; /d/ /r/ | swim; "dr" | — |
| trans-01 | /b/ /l/ /o/ /k/ /s/ | blocks | box (drops /l/), locks (drops /b/) |
| summ-01 | /t/ /r/ /u/ /k/ | truck | track (middle sound), duck (starting sounds) |

Starting blends: fr, cl, pl, sn, bl, tr, sw, dr. Ending blends: st, nt, ks. Three, four and five sounds. (The reteach model was "sled" until the independent red-team pass; "sled" is the print target of the RF.3b exit task.)

### RF.3b — regular short-vowel words in print

| Use | Words the learner reads | Pattern |
| --- | --- | --- |
| Instruction models | pig, frog | CVC; CCVC |
| Reteach model and try | step; hat | CCVC; CVC |
| Scored, CVC | bug, pen, net | short u, e, e |
| Scored, with a blend | belt (CVCC, lt), plum (CCVC, pl), clip (CCVC, cl), stamp (CCVCC, st + mp), sled (CCVC, sl) | each letter one sound |
| Read aloud (`summ-02`) | jet, hut, mask, twig | CVC, CVC, CVCC (sk), CCVC (tw) |

Pictures used as wrong choices (never printed): bag, bus, bed, bell, pig, pan, plant, plug, ten, nut, lip, cup, stump, lamp, slide. (A push pin stood beside the word "pen" until the independent red-team pass; it was replaced by a pig because many learners say "pin" and "pen" the same way.)

### RF.3c — silent e, and the teams ai, ea, oa

| Use | Words the learner reads | Pattern |
| --- | --- | --- |
| Instruction models | can → cane; train, seat, toast | a_e; ai, ea, oa |
| Reteach models and try | hid → hide; soap; rip → ripe | i_e; oa; i_e |
| Scored, silent e | plane (against "plan"), cake, cone (against "con" and "cane"), slide, bone | a_e, a_e, o_e, i_e, o_e |
| Scored, vowel team | nail, coat, leaf, road | ai, oa, ea, oa |
| Read aloud (`summ-03`) | lake, bike; tail, toad, team | a_e, i_e; ai, oa, ea |

Foil cards the learner also sees in print: plan, con, cane. Pictures used as wrong choices: net, sail, cat, cup, cone, loaf, leg, sled, smile, bun, bean, rod, rope.

The instruction says: "In the teams ai, ea and oa, you hear the name of the first letter." That holds for every word in this pack. It is not a general rule of English (ea in "bread"), and the pack does not claim it is.

### RF.4a — story cards (original; every word checked)

Each card is print on two SVG pages, in 24-unit type. Words are limited to the patterns above plus six everyday words that are not sounded out: **the, a, is, has, his, he** ("go" appears once, in the instruction card that is read aloud as the model). Verbs and nouns take a plain -s (gets, jumps, naps, eats, likes, stops). Names were chosen to be decodable: Raj, Lin, Dev, Tam, Min, Zak, Meg, Gus (Jade appears only in prompts).

| Card | Used in | Text | Words |
| --- | --- | --- | --- |
| The Stop | inst-01, inst-02 (read aloud as the model) | The train is at the stop. Raj gets on. He has a red bag. The train can go! | 18 |
| Lin and the Cat | guided-01 (title only), guided-02 | Lin has a tan cat. The cat jumps on the bed. Lin pats it. At last, the cat naps on a mat. | 22 |
| The Cap | ind-01 | Dev has a red cap and a tan bag. He drops the cap in the mud. Dev gets a rag. He rubs the mud. The cap is red at last. | 30 |
| Tam and the Dog | ind-02 | Tam has a big dog. The dog can run and jump. It sits on a rug in the sun. It is a fun pet. | 24 |
| The Tin Can | form-01 | Min has a tin can. Zak drops a nut in it. Min taps the can. Tap, tap! Zak grins. | 19 |
| The Snail | form-02 | A snail is wet and soft. It can hide in its home. A snail eats a leaf. It likes the rain. | 21 |
| The Kite | reteach-01 (first two lines modeled) | Gus has a kite. The kite dips. Gus tugs the rope. Up, up it lifts! | 15 |
| The Trip Bag (how-to) | trans-01 | 1. Get a big bag. 2. Drop in a mat. 3. Drop in a pan. 4. Drop in a net. 5. Zip the bag. | 19 |
| The Trip | summ-01 | Raj and Lin get on the train. Raj has a plum in his bag. Lin has a map. The train stops at a lake. Raj eats his plum on the sand. | 31 |
| The Flag | summ-02 (read aloud by the learner) | Meg has a flag. A gust lifts the flag. It lands in a pond. Meg gets a net. At last, Meg has the wet flag. | 25 |

Questions were written so that general knowledge does not answer them (what a child drops, who puts a nut in a can, what goes in a bag after a mat), and wrong answers are taken from the same card where possible so that matching a word in an answer to a word on the card does not find the key.

## 6. Which levels each skill claims, and what differs

| Skill | STANDARD | SUPPORTED | LOW_VERBAL | NON_VERBAL | PRE_SYMBOLIC |
| --- | --- | --- | --- | --- | --- |
| `ccss-ela.1.RF.2b` | full loop | full loop | full loop | full loop | **not claimed** |
| `ccss-ela.1.RF.3b` | full loop | full loop | full loop | full loop | **not claimed** |
| `ccss-ela.1.RF.3c` | full loop | full loop | full loop | full loop | **not claimed** |
| `ccss-ela.1.RF.4a` | full loop | full loop | full loop | full loop | **not claimed** |

**Why NON_VERBAL is claimed.** The graph's own evidence statements accept a non-speech response for each skill: "picks its picture" (RF.2b), "by matching print to pictures" (RF.3b), "by picture match" (RF.3c), and reading "aloud, silently, or with a device" and then answering (RF.4a). Every keyed activity is a selection. The three read-aloud tasks and their oral-reading rubrics are not declared for NON_VERBAL, and no oral-reading claim is made at that level.

**Why PRE_SYMBOLIC is not claimed, for any skill.** Blending separate speech sounds into a word, and reading print, both depend on treating sounds, letters and pictures as symbols. A learner who communicates before symbols cannot honestly be scored on them: a reach toward an object after hearing sounds does not show blending. So no loop is authored. The publish floor requires at least three activities at each of the five levels, so each skill's first instruction and its reteach (8 activities) carry a facilitator-led shared routine with real objects, toy train cars, large letter tiles or a story card. Each script says it is not scored as the grade-1 skill, and they sit only on unscored phases. **The verifier therefore reports four unbound pairs, on purpose** (section 13).

| | STANDARD | SUPPORTED | LOW_VERBAL | NON_VERBAL |
| --- | --- | --- | --- | --- |
| Prompt | Base prompt | Base prompt (no separate variant) | Re-authored on every activity: short phrases that still ask the whole question | Re-authored on every activity it is declared for: no speech asked for |
| Demand | Same keyed task | Same | Same; no keyed item becomes a free one-word turn | Same |
| Representation | Sounds or print plus numbered pictures or lettered cards | Same | Same | Same |
| Support | Instructions, questions and answers read aloud; nothing timed | One step at a time; extra thinking time; an adult may point under letters in order without saying a sound | Pictures named; touching or pointing accepted | Touch, point or look |
| Vocabulary | sound, blend, letter, silent e, vowel team, page, line | Same | Same content words, shorter sentences | Same |
| Action | Select; read aloud to an adult on three tasks | Same | Select or point; read one word at a time on the two word-list tasks | Select or point only |
| Not offered | — | — | `e1f-rf4a-summ-02` (reading a 25-word story aloud is more than a single-word turn) | `e1f-rf3b-summ-02`, `e1f-rf3c-summ-03`, `e1f-rf4a-summ-02` |

On the read-aloud tasks the learner's usual way of saying sounds is accepted. The rubrics score the reading, not articulation.

## 7. Formative checks: what each wrong choice signals

| Check | Wrong choice (choice id) | Misconception | Suggested next step |
| --- | --- | --- | --- |
| `e1f-rf2b-form-01` (tent) | the number ten (`ten`) | Drops the last sound of an ending blend | `e1f-rf2b-reteach-01` (build the word up one button at a time), then `e1f-rf2b-form-02` |
| | a net (`net`) | Mixes up the order of the sounds | Say the sounds again while the learner touches one counter per sound left to right, then `e1f-rf2b-guided-02` |
| `e1f-rf2b-form-02` (snail) | a nail (`nail`) | Drops the first sound of a starting blend | `e1f-rf2b-reteach-01`, stressing the first two buttons |
| | a sail (`sail`) | Drops the second sound of a starting blend | `e1f-rf2b-reteach-01`, then `e1f-rf2b-ind-01` |
| `e1f-rf3b-form-01` (net) | the number 10 (`ten`) | Reads the letters in the wrong order | Finger under the first letter on the left before every word; `e1f-rf3b-reteach-01` (uncover one letter at a time) |
| | a nut (`nut`) | Says the wrong vowel sound for the middle letter | Short e against short u with `e1f-rf3b-guided-01`, then `e1f-rf3b-ind-01` |
| `e1f-rf3b-form-02` (clip) | lips (`lip`) | Skips the first letter of a starting blend | `e1f-rf3b-reteach-01`, then `e1f-rf3b-ind-02` |
| | a cup (`cup`) | Looks only at the first and last letters | `e1f-rf3b-reteach-01`: every uncovered letter gets a sound |
| `e1f-rf3c-form-01` (picture: cone) | Card A, "con" (`con`) | Does not use the final e | `e1f-rf3c-reteach-01` (sticky-note e on and off), then `e1f-rf3c-guided-01` |
| | Card B, "cane" (`cane`) | Uses the final e but reads the wrong vowel letter | Point to the vowel letter before reading; then `e1f-rf3c-ind-01` |
| `e1f-rf3c-form-02` (leaf) | a loaf (`loaf`) | Mixes up the teams ea and oa | Re-show the vowel-team card of `e1f-rf3c-inst-01`; then `e1f-rf3c-ind-02` |
| | a leg (`leg`) | Says a short vowel and guesses the ending | `e1f-rf3c-reteach-01` (two vowels on one note make one sound) |
| `e1f-rf4a-form-01` (who put the nut in?) | Min (`min`) | Answers with the first name in the story | `e1f-rf4a-reteach-01` (one line at a time: who, and what happened?) |
| | Min and Zak together (`both`) | Does not track who does each action | `e1f-rf4a-reteach-01`, then `e1f-rf4a-ind-01` |
| `e1f-rf4a-form-02` (did the card tell what a snail eats?) | "No…" (`no`) | Stops reading before the line with the answer | Re-read with the strip, both pages; then `e1f-rf4a-ind-02` |
| | "Yes… grass" (`yes-grass`) | Answers from own ideas instead of the card | "Find the line that says it" with `e1f-rf4a-guided-02` |

Tags are `misconception:<choiceId>:<slug>` on each check. The suggested next steps are the author's; the step route itself sends any miss to the skill's reteach once.

## 8. Transfer tasks

| Task | Same construct because | Differs from practice by |
| --- | --- | --- |
| `e1f-rf2b-trans-01` (tidy-up at the toy shelf) | Sounds are still given one at a time and the learner still picks the picture of the blended word | New place and objects, off the train; five sounds with a blend at the start and two consonant sounds at the end; both wrong pictures are the target with one sound missing |
| `e1f-rf3b-trans-01` (a word card at the craft table) | The learner still decodes one regular printed word and matches it to a picture | New place; the longest word in the lesson (five letters, a blend at each end); the setting was kept neutral so it does not hint at the answer |
| `e1f-rf3c-trans-01` (a one-word book title) | The learner still reads a word whose vowel sound is signaled by its spelling | Print met as a title, not a card on the train; a silent e word that also starts with a blend; a setting that fits all three pictures |
| `e1f-rf4a-trans-01` (a how-to card) | The learner still reads a short text alone and answers from it | A new kind of text: numbered steps, not a story; the question is about order |

Contexts are tagged `context:toy-shelf`, `context:craft-table`, `context:book-cover` and `context:how-to-card`; everything else is `context:sound-train`.

## 9. Summative tasks and rubrics

Every rubric scores only what the prompt asks, in three observable levels (Not yet / Developing / Secure), and ends with an independence criterion (With help / After one hint / On their own).

- `e1f-rf2b-summ-01` (truck): Secure = the truck; Developing = the train track (both starting sounds kept, middle sound not); Not yet = the duck or no choice. Independence: "With help" if anyone said the whole word, stretched it, or pushed two or more sounds together. Hearing the separate sounds again, said the same way, is not help.
- `e1f-rf3b-summ-01` (sled), `e1f-rf3c-summ-01` (bone), `e1f-rf3c-summ-02` (road): the learner's final choice is scored. Secure = the right picture, and changing to it without prompting counts; Developing = the nearer wrong picture (the playground slide for "sled": the starting blend was read; the beans for "bone": a long vowel, but not the printed one; the rope for "road": the team was read, the last letter was not); Not yet = the other wrong picture or none. (Until the independent red-team pass, a self-correction was scored Developing.) Independence: "With help" if anyone read the word aloud, said its sounds or blended any of it. Naming the pictures aloud is not help.
- `e1f-rf3b-summ-02`, `e1f-rf3c-summ-03` (word lists read aloud): words read; blends kept (RF.3b) or silent e words and vowel-team words scored separately (RF.3c); independence.
- `e1f-rf4a-summ-01` (sort four sentences): Secure = all four in the right bin; Developing = three; Not yet = two or fewer. Independence: "With help" if anyone read any of the story card aloud or told the learner a word on it. Having the four sentences and the bin names read aloud is not help.
- `e1f-rf4a-summ-02` (read 25 words aloud, tell two details): word reading (to the end with no more than two words left wrong or told; speed is not scored; self-corrections count as correct); tells both details (hearing the question again does not lower the score); independence.

The rubric descriptors of the picture tasks name the picture by a description ("the snowy-hill picture"), not by the printed word.

## 10. Where a support would change what is measured

| Support | Fine in practice? | Effect on a scored step |
| --- | --- | --- |
| Reading a word card aloud, or saying its sounds | Yes: it is the instruction model | The step no longer shows the learner's decoding. Recorded "With help" |
| An adult blending the sounds, or saying the whole word (RF.2b) | Yes: it is the instruction model | The step no longer shows blending. Recorded "With help" |
| Reading a story card aloud to the learner (RF.4a) | Yes, as shared reading | The step becomes listening comprehension. Recorded "With help" |
| Naming the pictures aloud | Yes, at every level | None: pictures are meanings. With wrong pictures chosen to be near-misses, the learner still has to decode |
| Reading the question and the answers aloud (RF.4a) | Yes | None: only the story card is the target |
| Repeating the separate sounds the same way (RF.2b) | Yes | None |
| Pointing under letters in order without saying a sound | Yes | Small: it supplies left-to-right order, which `e1f-rf3b-form-01` is partly checking. Avoid on that check |
| Device read-aloud of the prompt | Yes | None, because no prompt contains target print. Not true of the instruction and reteach prompts, which model the words on purpose |
| A screen reader | — | Reads alt text. Scored word cards are spelled letter by letter; story pages are not given at all |
| Fewer choices on screen | — | The planner records `reduced_choices` for LOW_VERBAL. If a surface drops one of three choices, a formative check loses one of its two misconception choices |

## 11. What a reading specialist must check, in this order

1. **Do children name each picture with the intended word?** A word-card item is valid only if the child knows the word the picture stands for. The clue label helps an adult; it is not read by the step route. Lower-agreement pictures: the nut (drawn as a hazelnut), the leg, the bun (a burger bun), the beans, the loaf, the rod (a fishing rod), the sail (drawn as a boat with a red sail), the stamp (a rubber stamp, now shown printing a star on paper), the train track, the clip, the lips. Adults may name pictures aloud; say so to teachers.
2. **Are the sounds said correctly for RF.2b?** No recorded audio exists. Stop consonants must not get an added "uh"; "/k/ … /l/ …" must be two sounds; `/ay/` is the long a. A device voice reading the slashed sounds was not tested. If it reads them badly, RF.2b needs an adult.
3. **Check every word against its pattern** (section 5), and the three scope decisions: no digraphs anywhere (so no "ck", "sh", "th" beyond the word "the"); a plain -s ending on verbs although `ccss-ela.1.RF.3f` is not taught; six everyday words (the, a, is, has, his, he) in story cards although `ccss-ela.1.RF.3g` is not taught or probed here.
4. **Are the story cards "on-level" for RF.4a?** The skill is titled "Read a grade 1 book"; its evidence statement says "an on-level text". The scored cards are 19–31 decodable words, an early grade-1 level, because they are limited to what this pack teaches. A specialist should decide whether exit evidence on these cards is enough, or whether a longer, less controlled text must follow.
5. **Does the serving surface keep the rule?** Confirm on the surface that serves grades 1–2: (a) nothing speaks the SVG cards; (b) for RF.4a the question and answer choices can be heard, since they are not controlled for decodability and otherwise measure extra reading; (c) cards are shown large enough (word cards use 40-unit type, story pages 24-unit type; the kindergarten step screen caps images at 160 pixels high, which is why stories are split over two pages); (d) the two pages of a story appear in order.
6. **Blind and low-vision learners.** Scored word cards are spelled in alt text; story pages are deliberately not given. There is no braille or large-print path in this pack. That is a platform gap, not solved here.
7. **The independence criterion depends on the adult.** Nothing in the software knows whether a word was read for the child. The rubric only works if the adult records help honestly.
8. **Opening checks before teaching.** The RF.2b lesson opens with RF.2b's own two checks, because its prerequisite is a kindergarten skill with no check in this pack. A learner who has not been taught may miss them and be sent to the reteach before the instruction. The same two RF.3b checks open both the RF.3c and the RF.4a lessons, so a learner sees them twice. The planner decides this, not the pack.
9. **`e1f-rf4a-summ-01`, first card.** The step route builds the bins from the cards in authored order, so the first sentence always belongs in the first bin. Three of four sentences still have to be judged. A shuffle in the renderer would remove this.
10. **PRE_SYMBOLIC scripts.** Check materials and safety: toy train cars or large blocks, large letter tiles, a toy can or a small unopened can (never an opened one), a favorite toy too big to swallow, a light cloth or card flap on the table, a hook-and-loop e card too big to mouth, a card strip, a small cloth bag.
11. **Length.** Instruction and reteach narrations run 83–131 words. Listen to them at the pace of a six-year-old.
12. **Names and settings.** Raj, Lin, Dev, Tam, Min, Zak, Meg, Gus and Jade were chosen partly because they can be sounded out. Check they suit your schools. No family, home, faith or income is assumed anywhere.
13. **Assessment items.** The author read the 24 v3 bank items for these four skills and avoided their words and scenarios: none of the bank's target words (map, mat, mop, flag, stop, top, slip, mist, bat, band; jug, rug, mug, web, cot, fin, mud, clog, wet, tub, spot, skip, desk, deck, dens, clap, stomp; cub, cube, hop, hope, tap, tape, rid, ride, got, goat, seal, rain, boat, rail) is a scored target here. Ten of them appear as ordinary words inside story cards, where they are read in a sentence and not scored one by one: map, mat, flag, stop, rug, mud, can, wet, tap, rain. The nearest scenario is the bank's packed bag that tips ("Sam packs an apple and a cup"); this pack has a how-to card for packing a bag (a mat, a pan and a net; the cup was taken out by the independent red-team pass). A person should confirm nothing here pre-teaches a bank item.

No statistics, dates or outside facts appear in the content.

## 12. Observations about the graph

- **RF.3b has two prerequisites.** `ccss-ela.K.RF.3b` (long and short vowel sounds) as well as `ccss-ela.1.RF.2b`. Only the second can be probed from this pack.
- **RF.4a needs `ccss-ela.1.RF.3g` (tricky words), which no K12-7 pack teaches.** The story cards are held to six everyday words for that reason. A learner who cannot read "the" or "has" will be stopped by these cards, and the pack has no check that would show it.
- **`ccss-ela.1.RF.3a` (digraphs) is not a prerequisite of RF.3b, RF.3c or RF.4a.** The pack therefore avoids digraphs entirely. Real grade-1 text is full of them. If RF.3a should come before RF.4a, the graph needs that edge.
- **RF.4a's title and evidence do not quite agree.** The title says "a grade 1 book" and the description "a whole grade 1 text"; the evidence statements ask for "an on-level text" read "at the learner's own pace". The pack teaches to the evidence statements with short cards.
- **RF.4a evidence statement 2** asks the learner to state or select a purpose before reading. In the pack the learner selects a purpose once, from a title (`e1f-rf4a-guided-01`), and twice judges whether a card met a purpose that a named child chose. The learner's own purpose is never scored.
- **RF.2b evidence statement 1** allows "by voice or speech device". The pack scores picture choice only: a spoken answer cannot be scored by the step route, and a picture choice is the form every level can use.
- **Sub-domain names drive read-aloud.** The step route holds device read-aloud for skills whose sub-domain starts with "phonics" or "print-concepts". RF.2b ("phonological-awareness") and RF.4a ("fluency") are not held, so on that surface the device may speak their prompts. That is safe here because no scored prompt contains target print.

## 13. Verification run by the author

```
pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs \
  packages/content-pack/src/seeds/ela-1-foundations-fall-2026.ts ela1FoundationsFall2026 sage
```

Exit 1, with exactly four problems, all intended:

```
ccss-ela.1.RF.2b @ PRE_SYMBOLIC: no_usable_content
ccss-ela.1.RF.3b @ PRE_SYMBOLIC: no_usable_content
ccss-ela.1.RF.3c @ PRE_SYMBOLIC: no_usable_content
ccss-ela.1.RF.4a @ PRE_SYMBOLIC: no_usable_content
```

Everything else is clean: structural validator and publish floor report nothing; all four skills show 7/7 phases; all four bind at STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL (16 of 16); RF.3b, RF.3c and RF.4a open with a prerequisite check on the graph prerequisite; no bank-prompt reuse.

Also run: `tsc --noEmit -p packages/content-pack` (no errors); `vitest run src/__tests__/entry-points.test.ts` in `packages/content-pack` (9 passed; it parses every source module, including this one); an author's audit script that re-checks, for every scored word-card activity, that the choice order equals the picture or card order in the asset, that the key equals the printed word or the pictured word, that no prompt, variant, title, label or bin contains a word the learner must read, that every wrong choice of a formative check has a misconception tag, and that the banned words are absent.

Not done: no person has read the content; nothing was tried with a learner; no surface that serves grades 1–2 was exercised (the kindergarten step route serves band K only); the pack is not yet in `packages/content-pack/src/seeds/index.ts` or in `sage`'s `defaultContentPackRefs`, so the package test suite does not cover it as a registered seed.

## Independent red-team pass

Performed on 2026-11-16 by a second AI agent (`redteam-reading`) that did not write this pack. **This pass was also performed by an AI agent. It is not a human subject-specialist review**, and it does not change the review of record stated at the top of this note. Nothing was tried with a learner, no device voice was listened to, and no serving surface was exercised.

### What was checked

All 46 activities were read in full with every LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC variant (46 of 46; none was skipped), first in the source and again as the step projection serves them after the changes below.

- Every key was worked out before the marked answer was looked at. For every word the learner hears or reads, the sounds were written out and compared with the pattern the activity claims, in General American and against the accent differences that most often break early-reading items (pin and pen said alike, cot and caught, short a before n and m, dropped final consonant clusters, vowels before l).
- All 55 pictures and cards were rendered in headless Chromium and looked at: every sheet at about two and a half times size, and every one of the 57 small pictures alone at about three times size with no name beside it, judged as "what would a six-year-old call this?".
- Every scored step was walked through the real projection and scorer (`projectKStep`, `scoreKAnswer`) at each level it declares: the authored key scores correct, every other choice does not, no asset is dropped, no key reaches the served step, and the one sort is not solved by "all in one bin", "every other card" or "first half, second half".
- The production-mode planner was run for each skill at STANDARD, LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC to see the served order and to confirm PRE_SYMBOLIC is refused with `no_usable_content` for all four skills.
- A script compared, for every word-card activity, the order of the choices with the order of the pictures or cards in the asset, and the key with the printed word; it also checked key counts, key positions, `misconception:` tags against choice ids, duplicate prompts and distractor sets, declared levels against authored variants, speed wording and the banned words. It found that no scored prompt, title, label or bin of a decoding item contains a word printed on its card.
- The 24 v3 bank items for the four skills were read against every prompt, word list and story.
- Every word of the ten story cards was checked against the patterns this pack teaches and the six allowed everyday words. No word breaks the rule (the card texts are in section 5).

### Findings and what was changed

No wrong key was found, and no picture contradicts its prompt.

| # | Severity | Finding | Change made |
| --- | --- | --- | --- |
| 1 | high | `e1f-rf3b-ind-01`: the word "pen" stood beside a push pin, a pan and a pen. For the many learners who say "pin" and "pen" the same way, two pictures match the word they read. | The pin is now a pig (new drawing): all three pictures still start with p, and the learner still has to read the vowel and the last letter. |
| 2 | medium | `e1f-rf4a-summ-01`: "Raj has fruit in his bag" was keyed "the card says this", but the card says "plum". A learner who answers literally sorts it the other way and is right. "The train stops at a farm" put an untaught pattern (ar) in a sentence the learner may have to read. | The sentences are now "Raj has a plum." and "The train stops at a camp." All four sentences are decodable and none repeats a whole line of the card. |
| 3 | medium | RF.4a prompts said "Listen to the three answers", but the step surface speaks only the prompt: the answers were heard only if an adult read them, and several are not decodable. | In all eight keyed RF.4a activities, at every level, the answers (or the four sentences of the sort) are now part of the spoken prompt. |
| 4 | medium | `e1f-rf4a-form-02`: general knowledge points to the key ("a snail eats a leaf") and away from the lure ("a bug"), so the check could be passed without reading. | The lure is now "grass" (choice id and tag renamed `yes-grass`): both "yes" answers are equally likely from general knowledge. |
| 5 | medium | `e1f-rf3b-summ-01`, `e1f-rf3c-summ-01`, `e1f-rf3c-summ-02`: an unprompted change of mind was scored "Developing", while the read-aloud rubrics of the same pack count a self-correction as correct. | The learner's final choice is scored. "Developing" is now the nearer wrong picture, with what it shows (section 9). |
| 6 | medium | `e1f-rf3b-summ-02`, criterion `blends-kept`: a consonant left out of "mask" or "twig" was scored as not read, with no allowance for an accent or a speech pattern that drops it in everyday talk. | The criterion now scores such a sound as kept. |
| 7 | medium | `e1f-rf4a-summ-02`: "Secure" did not count a word told to the learner, and asking the question a second time lowered the comprehension score. | Told words count with wrong words; hearing the question again no longer lowers the score. |
| 8 | medium | PRE_SYMBOLIC routines: an opened tin can (a cut rim), a "small red bag" that could be plastic, a hook-and-loop dot that can come off and makes a ripping sound, a cloth with no word on where it goes, toy train cars with no size given. The hands-on reteach for all levels used "buttons". | Each script now names a safe form: a toy or unopened can, a cloth bag, a firmly fixed dot or a ledge, a cloth on the table and never over the face, parts too big to swallow, big buttons or blocks, a soft bump for a learner who dislikes sudden sounds. |
| 9 | medium | `e1f-rf2b-reteach-01` modelled "sled" by ear; "sled" is the print target of the RF.3b exit task. | The model word is now "swim" (/s/ /w/ /i/ /m/), used nowhere else. |
| 10 | medium | `e1f-rf3c-ind-01` said "no hint" and then gave one ("look at every letter, right to the end of the word"), which points at the silent e. | The reminder was removed at all levels. |
| 11 | low | The ant was drawn with three legs. | Six legs. |
| 12 | low | The belt read as a ring; the stamp stood over a loose star. | Holes added to the belt; the stamp now prints a star on a sheet of paper. |
| 13 | low | `e1f-rf3c-ind-01`: "you eat it at a birthday" assumes birthdays are celebrated. | "a sweet baked treat with candles on top". |
| 14 | low | `e1f-rf4a-trans-01` packed a cup into a bag; a v3 bank item for this skill is about a packed bag with a cup. | The cup is now a pan. |
| 15 | low | `e1f-rf3c-inst-02` stated "you hear the name of the first letter" with no limit. | "most often" added; the last sentence now says "a clue". |
| 16 | low | The blending independence criterion counted "someone said the whole word" as help, which is also true of naming the pictures. The read-aloud and story criteria did not name an adult finishing or sounding out a word. | All three reworded. |
| 17 | low | `e1f-rf2b-inst-01` LOW_VERBAL asked the learner to point to a car for each sound of a three-sound word under a picture of four cars. | Pointing is now asked for the four sounds of "frog" only. |

Unchanged on purpose: activity ids, levels, the 46 activities, the 55 assets, the review block.

### What I decided about the print-target rule

The author's claim holds. In no scored decoding step does the target word appear in a prompt, a variant, a title, a choice label, a bin name or a tag that is shown; the script and my reading agree. The `alt` text of a word card spells the letters and names all three pictures, the right one among them. I judged that acceptable: a screen-reader user still has to turn spelled letters into a word, which is the skill, and no `alt` says which picture is right. Story pages give no text in `alt`; a blind learner has no path through RF.4a in this pack.

### PRE_SYMBOLIC

The eight facilitator routines sit only on each skill's first instruction and its reteach. Each says it is not scored as the grade-1 skill and asks the adult to note looks, reaches and sounds. The planner refuses all four skills at this level. I did not find a routine that reads as evidence of the grade skill.

### Left for a human (not changed)

1. **The sounds of RF.2b.** "Hear again" sends the prompt text, slashes included, to the device voice. A synthetic voice will not say "/k/ … /a/ … /t/" as three speech sounds. Until recorded sounds exist, an adult must say them; the STANDARD supports now say so. This is the first thing to check.
2. **Read-aloud is held for every RF.3b and RF.3c step**, instruction included, because the surface holds it for any skill in a "phonics" sub-domain. The prompts never contain the target, so the hold only needs to cover the card. As it stands these lessons need an adult to read every instruction.
3. **RF.4a cards use RF.3c patterns** (The Snail: snail, hide, home, eats, leaf, likes, rain; The Kite: kite, rope; The Trip: train, lake, eats), but RF.3c is not a graph prerequisite of RF.4a and the RF.4a lesson opens with RF.3b checks only. The exit sort can still be answered without "lake" and "eats"; `e1f-rf4a-form-02` and the reteach cannot. Decide whether to add the graph edge or rewrite three cards.
4. **Pictures a child may not name with the intended word.** As wrong choices only: the nut, the loaf, the bun, the beans, the fishing rod, the sailboat, the leg, the smiling face. As right answers, judged readable but untried: the plum, the pen, the stamp, the belt, the paper clip, the nail.
5. **"Raj"** is usually said with the vowel of "father", not a short a. It is never scored aloud.
6. **"sled"** is the RF.3b exit word; a child who has never seen snow may not know it.
7. **Choice labels on word-card items** (the meaning clues) are text only: the surface does not speak them.
8. **The first sentence of the exit sort** always belongs in the first bin, because the surface builds bins from the cards in order.
9. **Near neighbours in the bank** that I left: "Dev has a red cap" (bank: "Mia has a red hat"), fruit in a bag (bank: an apple), a dog card (bank: a dog item). The events and questions differ.
10. **RF.4a evidence statement 2:** the learner's own purpose is never scored (the author says so in section 12).
11. **Narration steps score as correct in `scoreKAnswer`.** Someone should confirm that an instruction or reteach result, at PRE_SYMBOLIC or any level, is never counted as evidence of the skill.

### Verification after the changes

```
pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs \
  packages/content-pack/src/seeds/ela-1-foundations-fall-2026.ts ela1FoundationsFall2026 sage \
  --expect-unbound "ccss-ela.1.RF.2b@PRE_SYMBOLIC,ccss-ela.1.RF.3b@PRE_SYMBOLIC,ccss-ela.1.RF.3c@PRE_SYMBOLIC,ccss-ela.1.RF.4a@PRE_SYMBOLIC"
```

Exit 0: `✓ structural + publish floor clean; every checked skill binds a full loop at every declared level except the 4 intentionally unbound pair(s); no bank-prompt reuse.` All four skills show 7/7 phases and bind at STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL. `tsc --noEmit -p .` in `packages/content-pack` exits 0; `vitest run src/__tests__/entry-points.test.ts` passes (9 of 9).

Not done by this pass: nothing was registered, no ledger or fixture was regenerated, the package was not rebuilt, and no mobile or web surface was run. These changes alter the pack's content digest, so every generated file and the built package that carry the earlier digest must be regenerated at integration.

## Round 2

Authoring updates completed for §4.7 (version remains `1.0.0`, unpublished; existing activity IDs preserved):

- **A11 (`unclaimedLevels`)**: declared `PRE_SYMBOLIC` unclaimed at pack level with construct reason requiring phoneme/grapheme decoding and decodable connected-text comprehension (`e1f-rf4a-inst-01` `PRE_SYMBOLIC` variant updated to match the decodable `'The Stop'` lesson context).
- **Machine-readable oral blending metadata**: added `targetPhonemes` arrays to all 10 `ccss-ela.1.RF.2b` activities (`e1f-rf2b-inst-01`, `e1f-rf2b-guided-01`, `e1f-rf2b-guided-02`, `e1f-rf2b-form-01`, `e1f-rf2b-form-02`, `e1f-rf2b-reteach-01`, `e1f-rf2b-ind-01`, `e1f-rf2b-ind-02`, `e1f-rf2b-trans-01`, `e1f-rf2b-summ-01`).
- **A14 decodable `1.RF.4a` story cards** (eliminating unrequired final-e / vowel-team words):
  - `e1f-rf4a-inst-01` & `e1f-rf4a-inst-02`: `'The Stop'` (`tram`, `run`, `bag`, `hat`, `bus`).
  - `e1f-rf4a-form-02`: replaced `img-rf4a-story-snail-1/-2` with `img-rf4a-story-frog-1/-2` (choices `yes-ant`, `yes-bug`, `no`).
  - `e1f-rf4a-reteach-01`: replaced `img-rf4a-story-kite-1/-2` with `img-rf4a-story-drum-1/-2` (`"Gus has a drum."`, `"The drum sits on a mat."`, `Ned`).
  - `e1f-rf4a-summ-01`: replaced `img-rf4a-story-lake-1/-2` with `img-rf4a-story-trip-1/-2` (`pond`, `lin-plum`).
- **`e1f-rf4a-ind-03`** (added, `type: "draw"`, `phase: "independent_practice"`, `ccss-ela.1.RF.4a`): uses `img-rf4a-story-tent-1/-2` and closes the Section D gap for learner-selected reading purpose (`picks-reading-purpose`, `uses-card-evidence`, `INDEPENDENCE_TEXT`).
- **`releaseNotes`**: updated activity count (47), machine-readable `targetPhonemes`, decodable `1.RF.4a` scope, and `unclaimedLevels` note while preserving the `owner-attested:2026-11-16` wording.

### Round 2 verification

- `pnpm --filter @aivo/content-pack build` exited 0.
- `pnpm -s k12:verify-pack packages/content-pack/src/seeds/ela-1-foundations-fall-2026.ts ela1FoundationsFall2026 sage` exited 0 (with `PRE_SYMBOLIC` derived from `unclaimedLevels`: `✓ structural + publish floor clean; every checked skill binds a full loop at every declared level except the 4 intentionally unbound pair(s); no bank-prompt reuse.`).
- Not done: no human specialist read, no live audio recording or device/TTS listening check.

## Independent red-team pass (Round 2)

Performed on 2026-11-16 by a second AI agent reviewing the Round 2 additions and edits. **This pass was also performed by an AI agent. It is not a human subject-specialist review** and does not replace human specialist verification.

### Findings and fixes applied

1. **`e1f-rf4a-guided-01` decodability (A14, medium):** `'The Stop'` story replaced untaught final-e/vowel-team words in `1.RF.4a`, but `e1f-rf4a-guided-01` still referenced `"train"` (vowel team `ai`, not taught in `1.RF.3b` / `1.RF.3c`) instead of `"tram"`. Updated `e1f-rf4a-guided-01` base prompt, `train` choice label, `LOW_VERBAL`, and `NON_VERBAL` to `"on the tram"`.
2. **`e1f-rf4a-ind-03` `NON_VERBAL` support alignment (low):** Updated `e1f-rf4a-ind-03` `NON_VERBAL.prompt` from `"pick a goal card or point"` to `"point to the title or show with your talker"` to match the talker/goal-board support without introducing unspoken-only card phrasing.
3. **Verification:** rebuilt `@aivo/content-pack` and re-ran `k12:verify-pack` after fixes (recorded in pack verification run).

