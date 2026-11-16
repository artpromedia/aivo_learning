# `social-studies-2-fall-2026` · review notes (K12-7)

Pack source: `packages/content-pack/src/seeds/social-studies-2-fall-2026.ts` (export `socialStudies2Fall2026`).
Tutor: `chrono`. Graph: `social-studies-k12-depth` (reviewed). Band label: grade 2. Version 1.0.0.

**Status.** Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read.

Nobody other than the authoring agent has read this content. The agent re-derived every key, read every variant at each level, rendered every picture to an image and looked at it, and walked every planned session through the real kindergarten-stage projection and scorer. That is self-checking, not review. Section 12 lists what a person must still judge.

## 1. What this pack is for

Two C3 K–2 band objectives had skill mappings and assessment items but no lesson. Their covering skills in this graph are grade-2 skills, so this is a grade-2 pack. It is the first grade-2 social-studies pack; it relabels nothing and puts nothing in a kindergarten pack.

| Skill | Graph label | C3 indicator | Prerequisite | Universe objective |
| --- | --- | --- | --- | --- |
| `c3.depth.2.Civ.1` | Describe what leaders and people in authority do | D2.Civ.1.K-2 | none (entry point) | `u.social-studies.c3.d2-civ-1-k-2` |
| `c3.depth.2.His.2` | Compare life in the past with life today | D2.His.2.K-2 | `c3.depth.1.His.1` | `u.social-studies.c3.d2-his-2-k-2` |
| `c3.depth.1.His.1` | Put familiar events in time order | D2.His.1.K-2 | — | probed here only; taught in `social-studies-1-fall-2026` |

## 2. Unit through-line: Willow Street School

One fictional school and its town.

- **Civ.1 — who is in charge of what.** A person in charge is a helper with a job. The teacher is responsible for one class (Room 12), the principal for the whole school, the crossing guard for the street crossing, the mayor for the town. To know who to go to, ask where the problem belongs. No person in authority is shown as someone to fear, and no activity asks a child to judge a leader.
- **His.2 — long ago and today.** The school's old album. The timeline from grade 1 is stretched: long ago at the start, today at the end. Cards about school, travel and sharing news are sorted to the two ends, and each comparison looks for one thing that is different and one thing that has stayed the same.

Transfer leaves the school: people in charge around town (lifeguard, librarian, bus driver) for Civ, and how children play for His.

## 3. Activities by skill and phase (26)

| Skill | instruction | guided | independent | formative check | reteach | transfer | summative |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `c3.depth.2.Civ.1` (12) | `ss2-civ-instruction-01`<br>`ss2-civ-instruction-02` | `ss2-civ-guided-01`<br>`ss2-civ-guided-02` | `ss2-civ-independent-01`<br>`ss2-civ-independent-02` | `ss2-civ-check-01`<br>`ss2-civ-check-02` | `ss2-civ-reteach-01` | `ss2-civ-transfer-01` | `ss2-civ-summative-01`<br>`ss2-civ-summative-02` |
| `c3.depth.2.His.2` (12) | `ss2-his2-instruction-01`<br>`ss2-his2-instruction-02` | `ss2-his2-guided-01`<br>`ss2-his2-guided-02` | `ss2-his2-independent-01`<br>`ss2-his2-independent-02` | `ss2-his2-check-01`<br>`ss2-his2-check-02` | `ss2-his2-reteach-01` | `ss2-his2-transfer-01` | `ss2-his2-summative-01`<br>`ss2-his2-summative-02` |
| `c3.depth.1.His.1` (2, probe only) | — | — | — | `ss2-his1-probe-01`<br>`ss2-his1-probe-02` | — | — | — |

Types: narration 4, multiple choice 16, match 4, two-box sort (`drag_drop`) 2. Eighteen activities carry one of 14 inline SVG pictures.

Each taught skill has two evidence statements, and each has its own summative:

| Skill | Evidence statement 1 | Evidence statement 2 |
| --- | --- | --- |
| Civ.1 | "Matches people in authority … to the job each is responsible for" → `ss2-civ-summative-01` (six job cards, four people) | "Tells or shows which person to go to for a named problem at school, and why that person" → `ss2-civ-summative-02` |
| His.2 | "Sorts then-and-now picture pairs for school, travel, and communication and names one difference" → `ss2-his2-summative-01` (sort) and the difference half of `ss2-his2-summative-02` | "Tells or shows one thing from daily life that has stayed the same" → the same half of `ss2-his2-summative-02` |

### The two prerequisite probes

`c3.depth.2.His.2` has the graph prerequisite `c3.depth.1.His.1`, which is taught in the grade-1 pack. The planner probes a prerequisite only when the same pack carries a formative check for it, so this pack carries two:

| Probe | What it asks | Key | Distractors |
| --- | --- | --- | --- |
| `ss2-his1-probe-01` (the rainy walk) | Three events told out of order with "before that" and "after"; which happened first? | c: she pulled on her rain boots | a → `first-told-taken-as-first-happened`; b → `last-event-taken-as-first` |
| `ss2-his1-probe-02` (the kite) | Three events told out of order; which answer puts them in the order they happened? | b: tied on the string, flew the kite, carried it home | a → `order-told-not-order-happened`; c → `order-reversed` |

They keep the true grade-1 skill id (nothing is relabeled) and are the only `c3.depth.1.His.1` activities in this pack. They are new forms: the grade-1 pack's time-order stories are a class mural, a child's day, a wiggly tooth, a letter to a friend, a puppet play, a block tower, socks and shoes, a town footbridge, a train visit and a library book; the v3 bank's are a seed growing, a farm trip, a new dog, a person growing up, a cake and planting a tree. The probes use a rainy walk and a kite, as text only with an empty three-box timeline for reference (the grade-1 forms use picture strips).

### What the planner serves

Checked with the production-mode planner (`composeLearningPlan`, scaffold off) for each taught skill at STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL. The sequence is the same at all four levels:

- **Civ.1**: `prerequisite_check` on its own two checks (`ss2-civ-check-01`, `-02`; no prerequisite) → concept `instruction-01` → context `instruction-02` → worked example `guided-01` → guided practice `guided-02` → independent practice `independent-01` and `independent-02` → application `summative-01` → transfer → reflection `summative-02`.
- **His.2**: `prerequisite_check` on `c3.depth.1.His.1` with `ss2-his1-probe-01` and `ss2-his1-probe-02`, and a `prerequisiteProbes` entry citing `ss2-his1-probe-01` → concept `instruction-01` → context `instruction-02` → worked example `guided-01` → guided practice `guided-02` → independent practice `independent-01` and `independent-02` → application `summative-01` → transfer → reflection `summative-02`.

Three things follow from how the planner works:

1. The verifier's line for `c3.depth.2.His.2` begins `prerequisite_check[c3.depth.1.His.1]`: the opening segment carries the prerequisite's skill id and cites both probes. The agent also printed the plan's segments to confirm it.
2. Because the probe takes the readiness slot, `ss2-his2-check-01` and `ss2-his2-check-02` are not in the default His.2 sequence. They remain available as other forms and for retrieval.
3. The planner groups a segment by one response method. So that both independent forms of each skill can be served together, the independent card sorts (`ss2-civ-independent-01`, `ss2-his2-independent-01`) are typed `match`, which the planner treats as a selection response like a multiple-choice item (the learner taps a card, then a box). The guided and summative His.2 sorts are typed `drag_drop`; each sits alone in its segment. All of them are the same tap-a-card, tap-a-box interaction in the kindergarten stage.

Reteach steps are not in the main sequence; the kindergarten step route sends a learner to one once, after a miss on a check, guided practice or independent practice. Transfer context tags (`town-places`, `toys-and-play`) differ from every taught context, so the planner labels each transfer as novel.

## 4. What differs by level

Every activity declares STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL (the four levels Chrono declares). The skill, the answer key, the cards and the choices are identical at all four.

| | STANDARD | SUPPORTED | LOW_VERBAL | NON_VERBAL |
| --- | --- | --- | --- | --- |
| Prompt | Base prompt, read aloud | Authored variant on every activity: the same content in short steps, the long-ago part and the today part told separately, the key facts said again before the question | Authored variant on every activity: short phrases and concrete nouns that still ask the whole question | Authored variant on every activity: plain full sentences that ask the whole question and name the ways to answer |
| Demand | Choose, match or sort | Same | Same; no keyed item becomes a free one-word turn | Same |
| Response | Tap a choice; tap a card then a box | Tap or point; one card at a time | Tap or point; drag, or point to the person or box | Point, look, reach or tap; the adult places a card exactly where the learner pointed or looked |
| Support | Read-aloud, picture beside the words | One step at a time, unlimited repeats, boxes named before each card | The adult reads each choice or card while touching it | Choices, people and boxes stay in fixed places; eye gaze counts as pointing |
| Vocabulary | Full sentences | Full sentences | Key words ("Teacher: one class. Principal: the whole school.") | Full but plain sentences |

Independent, transfer and summative steps carry no added cue at any level. Guided steps keep their single cue at STANDARD and SUPPORTED; the LOW_VERBAL and NON_VERBAL guided variants shorten or drop it.

### PRE_SYMBOLIC

Chrono does not declare PRE_SYMBOLIC, so the planner never binds this pack at that level. The publish floor still requires at least three activities to author it, so four carry a facilitator routine:

| Activity | Routine | Recorded as |
| --- | --- | --- |
| `ss2-civ-instruction-01` | Two familiar adults each use the real object of their job (story book, lunch tray) | looking or reaching toward the adult who goes with an object |
| `ss2-civ-guided-01` | The learner is handed one of those objects and may give it to the adult who uses it | giving an object to the familiar person who uses it |
| `ss2-civ-guided-02` | A real everyday need (a snack box that will not open) with two familiar adults nearby | taking a need to a familiar helper |
| `ss2-his2-instruction-01` | A hand bell and a push-button chime, sounded softly, to hold and try | exploring an older and a newer way of making a signal |

Each script says it records participation, not the grade-level skill. No then-and-now sorting is claimed at PRE_SYMBOLIC, and no independent, transfer or summative evidence is offered at that level.

## 5. Formative checks: what each distractor signals

| Check | Key | Distractor → misconception | Recommended next step |
| --- | --- | --- | --- |
| `ss2-civ-check-01` (a ball rolls into the road by the crossing) | b: the crossing guard, whose job is the crossing | a → `one-boss-is-in-charge-of-everything`: the principal handles everything, everywhere | Reteach `ss2-civ-reteach-01` (find the place, find the person) |
| | | c → `no-need-for-the-person-in-charge`: act alone | Reteach, and treat as a road-safety teaching point with the adult |
| `ss2-civ-check-02` (Room 12 moves story time) | c: the teacher, who is in charge of Room 12's day | a → `a-bigger-leader-decides-everything`: the mayor decides because the mayor leads the town | Reteach, then `ss2-civ-guided-02` |
| | | b → `a-vest-or-uniform-makes-someone-in-charge-of-it`: picks by what a person wears | Re-read `ss2-civ-instruction-01` (each person is responsible for one thing) |
| `ss2-his1-probe-01`, `-02` | see section 3 | told order kept; order reversed; last taken as first | A miss means time order is not secure: teach `c3.depth.1.His.1` from the grade-1 pack before the then-and-now lesson |
| `ss2-his2-check-01` (a drink of water at school) | c: pump outside long ago, fountain inside today | a → `long-ago-people-went-without-everyday-things` | Reteach `ss2-his2-reteach-01` (two small questions) |
| | | b → `names-a-same-when-asked-for-a-difference` | Reteach; re-read `ss2-his2-instruction-02` |
| `ss2-his2-check-02` (getting from place to place) | a: people walk to places that are near | b → `todays-things-were-there-long-ago` (anachronism) | `ss2-his2-guided-01` again (sort to the two ends of the timeline) |
| | | c → `everything-has-changed` | Reteach `ss2-his2-reteach-01` |

The His.2 misconceptions correspond to Chrono's taxonomy entry `chrono.anachronism`; the probe misconceptions to `chrono.chronology_reversal`. Neither entry's `skillAreas` lists the `c3.depth.` prefix, so the planner does not attach them automatically (see section 11).

## 6. Why each transfer task measures the same construct

| Transfer | Same construct | What is new |
| --- | --- | --- |
| `ss2-civ-transfer-01` | Go to the person whose job covers the problem, and give the reason from that job | Three people in charge who were not taught (lifeguard, librarian, bus driver), town places instead of school, and a problem on a bus. The prompt states each new person's job once, because they were not taught; the learner still has to decide which job covers the problem and reject a helper who is merely familiar or merely "about safety". |
| `ss2-his2-transfer-01` | Name one difference and one thing that has stayed the same between long ago and today | A topic outside school, travel and communication (how children play), and both halves asked in one answer for the first time. The wrong answers swap then and now or deny that children long ago played. |

No transfer prompt names the routine or carries a cue.

## 7. Where a support could change what is measured

- **Naming the place for the learner (Civ).** The construct is working out where a problem belongs. If the adult says "that's a whole-school problem" before an independent or summative step, only the last link is left. The SUPPORTED variants there repeat facts already in the base prompt and do not classify the problem.
- **Telling a card's box (His).** Reading a card with a tone or a gesture toward a box, or sorting the first card as a model on an independent or summative sort, removes the demand. One-card-at-a-time presentation is the authored support; modeling is for the guided sort only.
- **Adult placement for NON_VERBAL.** The adult must place a card exactly where the learner looked or pointed, including when that is not the keyed box or person.
- **The first card of a sort.** In the kindergarten stage, boxes appear in the order their first card appears in the list. Every His.2 sort therefore begins with a long-ago card so that the "Long ago" box is on the left, matching the timeline. That first card can be guessed from its position; the remaining cards cannot. The agent checked that no positional strategy (card n to box n, or every card to the first box) scores any sort or match correct.

## 8. Facts and figures a person should verify

All history is generic, with no dates and no named real people. Each statement below is what the pack says; "many" is used where a practice was common rather than universal.

| Statement | Where |
| --- | --- |
| Long ago the teacher rang a bell by hand to start the school day; today an electric bell rings by itself. | `ss2-his2-instruction-01`, `-02` |
| Long ago people crossed the sea on ships pushed by the wind; children wrote with a pen dipped in ink. | `ss2-his2-guided-01` |
| Long ago a rider on a horse carried a letter and it took many days; today a phone message arrives in seconds. | `ss2-his2-guided-02` |
| Long ago: a lamp with a flame lit the classroom; a horse pulled a cart into town; a town crier rang a bell and called out the news in the street. | `ss2-his2-independent-01` |
| Long ago a steam train puffed smoke as it pulled people from one town to the next; today an electric train does. | `ss2-his2-independent-02` |
| Long ago, at many schools, children pumped water from a well in the yard. | `ss2-his2-check-01` |
| Long ago people walked, rode horses and sailed on ships; today people walk, drive cars and fly in airplanes. | `ss2-his2-check-02` |
| Long ago many children carried lunch in a tin pail; teachers read stories aloud long ago and today. | `ss2-his2-reteach-01` |
| Long ago children flew kites, jumped rope and rolled hoops. | `ss2-his2-transfer-01` |
| Long ago a letter crossed the sea on a ship and took many weeks; children carried their books tied with a strap; a person rode a horse to the next town. | `ss2-his2-summative-01` |
| Long ago farmers brought food to the town market in carts pulled by animals; today trucks bring food from farms to shops and markets. | `ss2-his2-summative-02` |

Civics statements to verify against local practice:

- "The principal is in charge of the whole school." Some schools say head teacher or director.
- "The mayor is the leader of a town or city and works with other people to look after things everyone shares, like parks and streets." Not every place has a mayor, and what a mayor decides varies. The pack never says how a mayor is chosen.
- "The crossing guard is in charge of the street crossing and tells walkers when it is safe to cross."
- "If you are not sure who to ask, tell your teacher first." (`ss2-civ-instruction-02`) This was added so that no child is told to bypass their teacher.

**Then-and-now cards are generalizations.** In some communities today people still use horse-drawn carts, flame lamps, hand pumps or steam trains. `ss2-his2-instruction-02` ends with "Some people still do things the older way today, too", and the keys follow the usual long-ago/today reading. A reviewer who knows the learners should replace any card that is everyday life for them.

## 9. Overlap with the assessment bank

The v3 bank items for both skills were read before writing. No prompt or scenario is reused (the verifier's prompt check passes). The evidence statement for Civ.1 names teacher, principal and crossing guard, and the bank's items match those same people to jobs, so the people necessarily recur; the job cards here are written as concrete Willow Street situations ("Chooses today's story for Room 12", "Chooses the day for the whole-school fire drill") instead of general job descriptions, and the school problems are different ones (a line-leader disagreement, a reading garden, a ball in the road, moving story time, a rainy-day line-up plan). For His.2 the bank's cards (slate and tablet, horse and wagon and car, quill letter and phone, one-room school, telegraph and video call, steam train and jet, newspaper, bicycle) were avoided as pairs; single objects that any then-and-now lesson uses (a steam train, a video call, a car) do recur in different pairings and questions.

## 10. Renderer behaviour a reviewer should know about

Found while checking the content against the serving code; none of it was changed.

- In the kindergarten stage (`services/tutor-svc/src/lib/k-lesson-steps.ts`), sorts and matches show cards and boxes in authored order with no shuffling, and a one-to-one drag (each card to its own box) lines up card n with box n. This pack therefore has no one-to-one drag: every sort and match puts several cards in at least one box and is ordered so that no positional pattern is right.
- In the general tutor surface (`services/tutor-svc/src/lib/tutorSurfaceResponseNormalizer.ts`), a `drag_drop` zone is labeled with the text of the first card that belongs in it, and a `match` is scored against its first choice only. Neither suits a sort. If grade-2 learners are served through that surface rather than the kindergarten stage, `ss2-civ-guided-01`, `ss2-civ-independent-01`, `ss2-civ-summative-01`, `ss2-his2-guided-01`, `ss2-his2-independent-01` and `ss2-his2-summative-01` will not render or score as intended. This affects every pack that uses those types, not only this one.

## 11. Things in the graph that looked wrong or worth a decision

1. **Chrono's misconception taxonomy does not list the `c3.depth.` prefix.** Plans for `c3.depth.2.His.2` and `c3.depth.2.Civ.1` carry no misconception hypotheses. Adding `c3.depth.1.His` and `c3.depth.2.His` to `chrono.chronology_reversal` and `chrono.anachronism` would attach them. There is no civics entry in the taxonomy at all. The pedagogy file was not edited.
2. **`c3.depth.2.Civ.1` evidence statements name school roles only**, while the description names mayors. The mayor is taught and appears on match cards and as a distractor, but the "who do I go to" items stay with school problems, as evidence statement 2 says ("a named problem at school").
3. **`c3.depth.2.His.2` evidence statement 1 has two parts** (sorts pairs; names one difference). They are practiced separately and assessed by two summatives; the second summative also carries evidence statement 2.
4. **The prerequisite `c3.depth.1.His.1` → `c3.depth.2.His.2` is sound** and is used: the first His.2 instruction step opens by recalling first, next, last and stretches the same timeline.

## 12. What a human reviewer must check

1. **Every history statement in section 8**, and whether any long-ago card is ordinary life today for your learners.
2. **Civics neutrality and local fit**: principal or head teacher; whether a mayor exists where your learners live; that people in authority read as helpers. The check item about a ball in the road teaches "tell the crossing guard" and treats "run and get it" as the answer not to choose; confirm that matches your road-safety teaching.
3. **"Tell your teacher first."** Confirm the safeguarding message is the one you want.
4. **The town crier card.** It is historically sound for many towns but may be unfamiliar; the card explains itself ("rings a bell and calls out the news in the street").
5. **Listening load of the two-part answers** in `ss2-his2-transfer-01` and `ss2-his2-summative-02` (each choice names a difference and a same). The SUPPORTED variant separates the long-ago and today facts; the choices themselves are not shortened.
6. **The renderer findings in section 10** before these sorts are served outside the kindergarten stage.
7. **The PRE_SYMBOLIC routines** (section 4): they involve real adults and a real need; the bell must be sounded softly and stopped at any sign of discomfort.
8. **Spot-teach** three activities per phase group as a learner at each level would meet them.

## 13. Verification run (2026-11-16)

```
pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs \
  packages/content-pack/src/seeds/social-studies-2-fall-2026.ts socialStudies2Fall2026 chrono
```

Exit 0. `c3.depth.2.Civ.1`: 7/7 phases; all four levels `bound (prerequisite_check > concept > context > worked_example > guided_practice > independent_practice > application > transfer > reflection)`. `c3.depth.2.His.2`: 7/7 phases; all four levels `bound (prerequisite_check[c3.depth.1.His.1] > concept > context > worked_example > guided_practice > independent_practice > application > transfer > reflection)`. `c3.depth.1.His.1: prerequisite probe (formative check only) for c3.depth.2.His.2`. "✓ structural + publish floor clean; every checked skill binds a full loop at every declared level; no bank-prompt reuse."

Also run by the agent, with scripts kept outside the repository: `tsc --noEmit -p packages/content-pack` (exit 0); a print of every plan's segments (confirming the His.2 plan opens with `prerequisite_check` on `c3.depth.1.His.1` citing both probes); a walk of every planned session (2 skills × 4 levels, 96 served steps) through `projectKSteps` and `scoreKAnswer`, confirming that each authored key scores correct, each distractor does not, no positional strategy scores a sort or match correct, no picture is dropped for a checksum, and each skill has a routed reteach step.

Not run: any test that needs the pack registered in `packages/content-pack/src/seeds/index.ts` or listed in Chrono's `defaultContentPackRefs` (the coordinator owns both files), and no learner or adult has used the lessons.
