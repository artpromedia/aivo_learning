# SME review sheet — math (K12-2 Wave 1)

**Everything on this sheet is DRAFT.** Provenance: `ai_drafted`. Reviewer:
`null` (no skill, evidence statement or universe mapping here has been
reviewed, approved or signed by anyone). Authored against
`data/k12-universe/math.json` per `docs/curriculum/k12-2/CONVENTIONS.md`;
the mechanical work order is `docs/curriculum/k12-2/manifest-math.json`.

Sections are appended per slice; later grade slices add their own sections
below.

## Grades K-1 (pilot)

Scope: the 49 math universe entries with grade K or 1. 21 existing skills
completed (annotation fields only), 6 parent-standard judgment calls
(2 parent extensions, 4 new lettered skills), 22 new skills for unjoined
entries, plus 1 scope-remainder skill from adversarial review — 27 new
draft skills in all, in the new expansion graph
`k12w1-math-k-8` (`packages/skill-graphs/src/seeds/k12w1-math-k-8.ts`).

### Parent-standard decisions (manifest `parentStandardSkillIds` rows)

| entry | parent skill | decision | reason |
|---|---|---|---|
| `u.math.ccss.k-cc-b-4a` | `ccss-math.K.CC.B.4` | extend parent universeRefs | Parent's title/description IS one-to-one pairing ("match each object to one number") — exactly 4a. |
| `u.math.ccss.k-cc-b-4b` | `ccss-math.K.CC.B.4` | new lettered skill | Cardinality (last count word answers "how many") is a distinct insight the parent's pairing description does not teach. |
| `u.math.ccss.k-cc-b-4c` | `ccss-math.K.CC.B.4` | new lettered skill | The one-larger/successor relation is not taught by pairing; it is its own instructional moment. |
| `u.math.ccss.1-nbt-b-2a` | `ccss-math.1.NBT.B.2` | extend parent universeRefs | "A two-digit number is a bundle of tens and some ones" cannot be taught without bundling ten ones into one ten (2a). |
| `u.math.ccss.1-nbt-b-2b` | `ccss-math.1.NBT.B.2` | new lettered skill | Teen numerals (digit "1" = one bundled ten) are a focal case with their own lesson; new at grade 1 vs. K.NBT.A.1 is reading the DIGITS, not just building with objects. |
| `u.math.ccss.1-nbt-b-2c` | `ccss-math.1.NBT.B.2` | new lettered skill | Decade numbers (n tens, zero ones) are a separate focal case not honestly taught in one lesson with the general tens-and-ones idea. |

### Skills completed in existing (attested) graphs — annotation fields only

No id, title, description, frameworkRefs or prerequisites were changed.
`EP` = `entryPoint: true`. Evidence statements abbreviated.

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-math.K.CC.A.1` | `u.math.ccss.k-cc-a-1` | K.CC.A.1 | K | counting-cardinality | (none, EP) | counts to 100 by ones (speech/sign/AAC); counts by tens landing on decades | strand opener |
| `ccss-math.K.CC.A.2` | `u.math.ccss.k-cc-a-2` | K.CC.A.2 | K | counting-cardinality | K.CC.A.1 | continues count from any start number, 5+ numbers, no restart | |
| `ccss-math.K.CC.A.3` | `u.math.ccss.k-cc-a-3` | K.CC.A.3 | K | counting-cardinality | K.CC.A.1 | writes/selects numeral 0-20 for shown group; builds group for numeral | |
| `ccss-math.K.CC.B.4` | `u.math.ccss.k-cc-b-4`, `k-cc-b-4a` | K.CC.B.4 | K | counting-cardinality | K.CC.A.1 | one object touched per number name, none skipped/repeated; names in standard order paired 1:1 | parent extension covers 4a |
| `ccss-math.K.CC.B.5` | `u.math.ccss.k-cc-b-5` | K.CC.B.5 | K | counting-cardinality | K.CC.B.4 | counts 20 in line/array/circle, 10 scattered; counts out an asked-for number | |
| `ccss-math.K.CC.C.6` | `u.math.ccss.k-cc-c-6` | K.CC.C.6 | K | counting-cardinality | K.CC.B.5 | points to group with more/fewer/equal; checks by matching or counting | |
| `ccss-math.K.CC.C.7` | `u.math.ccss.k-cc-c-7` | K.CC.C.7 | K | counting-cardinality | K.CC.A.3, K.CC.C.6 | picks greater/less of two written numerals 1-10 | |
| `ccss-math.K.OA.A.1` | `u.math.ccss.k-oa-a-1` | K.OA.A.1 | K | operations-algebraic-thinking | K.CC.B.5 | acts out/builds add-subtract within 10; matches expression to model | |
| `ccss-math.K.OA.A.2` | `u.math.ccss.k-oa-a-2` | K.OA.A.2 | K | operations-algebraic-thinking | K.OA.A.1 | solves add-to/take-from stories within 10 by building/drawing; matches equation | |
| `ccss-math.K.OA.A.5` | `u.math.ccss.k-oa-a-5` | K.OA.A.5 | K | operations-algebraic-thinking | K.OA.A.2 | facts within 5 from memory/known pairing, own pace | fluency stated without timed pressure |
| `ccss-math.K.NBT.A.1` | `u.math.ccss.k-nbt-a-1` | K.NBT.A.1 | K | place-value-base-ten | K.CC.B.5, K.OA.A.1 | builds teen as ten ones + extras; records 16 = 10 + 6; points to the ten vs. extras | |
| `ccss-math.K.MD.A.1` | `u.math.ccss.k-md-a-1` | K.MD.A.1 | K | measurement-data | (none, EP) | names a measurable attribute; names two attributes of one object | strand opener |
| `ccss-math.K.MD.B.3` | `u.math.ccss.k-md-b-3` | K.MD.B.3 | K | measurement-data | K.CC.B.5, K.MD.A.1 | sorts into categories and counts (<=10 each); picks most/fewest | |
| `ccss-math.K.G.A.1` | `u.math.ccss.k-g-a-1` | K.G.A.1 | K | geometry-k5 | (none, EP) | names 2D/3D shapes in surroundings; uses position words | strand opener |
| `ccss-math.K.G.B.4` | `u.math.ccss.k-g-b-4` | K.G.B.4 | K | geometry-k5 | K.G.A.1 | alike/different across size+orientation with informal part words; points to sides/corners | |
| `ccss-math.K.G.B.6` | `u.math.ccss.k-g-b-6` | K.G.B.6 | K | geometry-k5 | K.G.B.4 | fills larger outline with blocks, no gaps; combines two shapes into a named new one | |
| `ccss-math.1.OA.A.1` | `u.math.ccss.1-oa-a-1` | 1.OA.A.1 | 1 | operations-algebraic-thinking | (none, EP) | models all story types within 20; equation with unknown symbol in any position | graph_local_entry_point (true prereqs in `ccss-math-k`) |
| `ccss-math.1.NBT.B.2` | `u.math.ccss.1-nbt-b-2`, `1-nbt-b-2a` | 1.NBT.B.2 | 1 | place-value-base-ten | (none, EP) | builds two-digit number, states tens/ones; bundles ten ones into one ten; matches numeral to model | parent extension covers 2a; graph_local_entry_point |
| `ccss-math.1.NBT.C.4` | `u.math.ccss.1-nbt-c-4` | 1.NBT.C.4 | 1 | place-value-base-ten | 1.NBT.B.2 | builds 2-digit + multiple of ten with base-ten materials; tells which place changed and why | **scope_conflict**: attested description teaches only "two-digit + multiple of ten"; the entry's 2-digit + 1-digit regrouping remainder is the draft skill `ccss-math.1.NBT.C.4.regrouping` |
| `ccss-math.1.MD.B.3` | `u.math.ccss.1-md-b-3` | 1.MD.B.3 | 1 | measurement-data | (none, EP) | reads analog hour/half-hour; writes or sets a named time | graph_local_entry_point |
| `ccss-math.1.G.A.2` | `u.math.ccss.1-g-a-2` | 1.G.A.2 | 1 | geometry-k5 | (none, EP) | builds named composite shape; reuses composite in a larger shape | graph_local_entry_point |

### New draft skills — expansion graph `k12w1-math-k-8` (status draft, v0.1.0)

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-math.K.CC.B.4b` | `u.math.ccss.k-cc-b-4b` | K.CC.B.4b | K | counting-cardinality | (none, EP) | answers "how many?" with last count word, no recount; count unchanged after rearranging | graph_local_entry_point (true prereq `ccss-math.K.CC.B.4` in attested graph) |
| `ccss-math.K.CC.B.4c` | `u.math.ccss.k-cc-b-4c` | K.CC.B.4c | K | counting-cardinality | K.CC.B.4b | adds one object, names new total without recount; builds the number one larger | |
| `ccss-math.K.OA.A.3` | `u.math.ccss.k-oa-a-3` | K.OA.A.3 | K | operations-algebraic-thinking | K.CC.B.4b | splits <=10 objects two ways; records split as drawing/equation | |
| `ccss-math.K.OA.A.4` | `u.math.ccss.k-oa-a-4` | K.OA.A.4 | K | operations-algebraic-thinking | K.OA.A.3 | fills ten frame from 1-9 and names how many more; records make-ten pair | |
| `ccss-math.K.MD.A.2` | `u.math.ccss.k-md-a-2` | K.MD.A.2 | K | measurement-data | (none, EP) | aligns ends, points to longer/shorter; compares heavier/lighter with balance | graph_local_entry_point (true prereq `ccss-math.K.MD.A.1`) |
| `ccss-math.K.G.A.2` | `u.math.ccss.k-g-a-2` | K.G.A.2 | K | geometry-k5 | (none, EP) | names rotated/odd-size shapes; finds all examples in mixed set | graph_local_entry_point (true prereq `ccss-math.K.G.A.1`) |
| `ccss-math.K.G.A.3` | `u.math.ccss.k-g-a-3` | K.G.A.3 | K | geometry-k5 | K.G.A.2 | sorts flat vs. solid; points to each kind on request | |
| `ccss-math.K.G.B.5` | `u.math.ccss.k-g-b-5` | K.G.B.5 | K | geometry-k5 | K.G.A.2 | builds named shape from sticks/clay; draws recognizable named shape | |
| `ccss-math.1.OA.C.5` | `u.math.ccss.1-oa-c-5` | 1.OA.C.5 | 1 | operations-algebraic-thinking | K.CC.B.4c | counts on 1-3 from larger addend with supports; counts back to subtract | |
| `ccss-math.1.OA.B.3` | `u.math.ccss.1-oa-b-3` | 1.OA.B.3 | 1 | operations-algebraic-thinking | 1.OA.C.5 | shows order doesn't change total, uses easier order; groups three addends to make ten | |
| `ccss-math.1.OA.B.4` | `u.math.ccss.1-oa-b-4` | 1.OA.B.4 | 1 | operations-algebraic-thinking | K.OA.A.4 | restates 10 - 8 as 8 + ? = 10 and shows the answer | |
| `ccss-math.1.OA.C.6` | `u.math.ccss.1-oa-c-6` | 1.OA.C.6 | 1 | operations-algebraic-thinking | K.OA.A.4, 1.OA.C.5 | make-ten steps shown on frame; derives from known fact; within-10 facts own pace | fluency stated without timed pressure |
| `ccss-math.1.OA.A.2` | `u.math.ccss.1-oa-a-2` | 1.OA.A.2 | 1 | operations-algebraic-thinking | 1.OA.B.3, 1.OA.C.6 | models three-addend story with unknown-symbol equation; picks which pair to combine first | |
| `ccss-math.1.OA.D.7` | `u.math.ccss.1-oa-d-7` | 1.OA.D.7 | 1 | operations-algebraic-thinking | 1.OA.C.6 | sorts equations (6 = 6, 7 = 8 - 1, ...) into true/false and shows why | |
| `ccss-math.1.OA.D.8` | `u.math.ccss.1-oa-d-8` | 1.OA.D.8 | 1 | operations-algebraic-thinking | 1.OA.B.4, 1.OA.D.7 | finds missing whole number in any position (8 + ? = 11, ? - 3 = 6) | |
| `ccss-math.1.NBT.A.1` | `u.math.ccss.1-nbt-a-1` | 1.NBT.A.1 | 1 | place-value-base-ten | K.CC.B.4c | continues count 10+ numbers from any start under 120 (speech/sign/AAC); reads/writes numerals to 120 | |
| `ccss-math.1.NBT.B.2b` | `u.math.ccss.1-nbt-b-2b` | 1.NBT.B.2b | 1 | place-value-base-ten | 1.NBT.A.1 | matches teen digits to model (1 = bundled ten); builds 11-19 with one ten-rod + ones | new at gr.1 vs K.NBT.A.1: reading digit meaning |
| `ccss-math.1.NBT.B.2c` | `u.math.ccss.1-nbt-b-2c` | 1.NBT.B.2c | 1 | place-value-base-ten | 1.NBT.A.1 | builds decades from ten-bundles only, states tens count; 0 digit = zero loose ones | |
| `ccss-math.1.NBT.B.3` | `u.math.ccss.1-nbt-b-3` | 1.NBT.B.3 | 1 | place-value-base-ten | 1.NBT.B.2b, 1.NBT.B.2c | compares tens digits then ones; writes >, =, < and shows with model | |
| `ccss-math.1.NBT.C.5` | `u.math.ccss.1-nbt-c-5` | 1.NBT.C.5 | 1 | place-value-base-ten | 1.NBT.B.2c | names 10 more/10 less without counting by ones; shows only tens digit changed | |
| `ccss-math.1.NBT.C.6` | `u.math.ccss.1-nbt-c-6` | 1.NBT.C.6 | 1 | place-value-base-ten | 1.NBT.C.5 | subtracts tens with rods/chart, records difference; explains as tens take away tens | |
| `ccss-math.1.MD.A.1` | `u.math.ccss.1-md-a-1` | 1.MD.A.1 | 1 | measurement-data | K.MD.A.2 | orders three lengths; compares two via a third object | |
| `ccss-math.1.MD.A.2` | `u.math.ccss.1-md-a-2` | 1.MD.A.2 | 1 | measurement-data | 1.MD.A.1 | lays same-size units end to end, no gaps/overlaps, counts units; fixes a measuring mistake | |
| `ccss-math.1.MD.C.4` | `u.math.ccss.1-md-c-4` | 1.MD.C.4 | 1 | measurement-data | K.CC.B.4b | sorts/tallies into <=3 categories; answers total/each/more-fewer questions | |
| `ccss-math.1.G.A.1` | `u.math.ccss.1-g-a-1` | 1.G.A.1 | 1 | geometry-k5 | K.G.A.2, K.G.B.5 | sorts by defining (not non-defining) attributes; builds/draws shape with given attributes | |
| `ccss-math.1.G.A.3` | `u.math.ccss.1-g-a-3` | 1.G.A.3 | 1 | geometry-k5 | K.G.A.2 | folds/cuts/draws halves and fourths of circle/rectangle; shows fourths smaller than halves | |
| `ccss-math.1.NBT.C.4.regrouping` | `u.math.ccss.1-nbt-c-4` | 1.NBT.C.4 | 1 | place-value-base-ten | 1.NBT.B.2b | adds 2-digit + 1-digit with base-ten models, trading ten ones for one ten; explains why the tens digit changes | scope-remainder of the attested `ccss-math.1.NBT.C.4` (see its scope_conflict flag) |

### Open flags for the SME

- **graph_local_entry_point** (7 skills above): `validateGraph` rejects
  cross-graph prerequisites, so a skill whose true prerequisite lives in
  the attested `ccss-math-k` graph (or that opens its graph's strand)
  carries `entryPoint: true` as a graph-scoped marker, not a claim that a
  learner needs nothing before it. Cross-graph sequencing is noted here
  so a future graph-merge or cross-graph edge mechanism can restore it.
- Fluency standards (K.OA.A.5, 1.OA.C.6, and the "working quickly" phrase
  in the 1.OA.C.6 universe descriptor) are evidenced without timed
  pressure per the neurodiversity rules; an SME should confirm the
  "own pace" framing still satisfies district fluency expectations.
- All prerequisites are within-graph; the expansion graph's grade-1
  skills deliberately lean on its own K skills (e.g. 1.OA.C.5 on
  K.CC.B.4c) rather than the attested graphs' K skills they cannot
  reference.
- Post-review fixes (adversarial pass): `ccss-math.1.NBT.C.4` evidence
  trimmed to its attested scope with the remainder moved to the new
  draft skill `ccss-math.1.NBT.C.4.regrouping`; K.CC.B.4b description
  made modality-neutral and given the umbrella entry
  `u.math.ccss.k-cc-b-4` (its "counting tells how many" claim is
  evidenced there, not by the 1:1-pairing parent); 1.NBT.A.1 gained a
  write-or-build alternative; 1.MD.B.3 evidence now names digital as
  well as analog clocks; K.OA.A.3, K.OA.A.4 and 1.G.A.3 reworded away
  from their universe descriptors.

## Grades 2-8

Scope: the 268 math universe entries with grades 2-8 (manifest rows;
grades K-1 were the pilot above). Same program rules: everything DRAFT,
provenance `ai_drafted`, reviewer `null`. New skills live in the
expansion graph `k12w1-math-k-8`; completions touch annotation fields
only in the attested `ccss-math-1-8` graph.

### Grade 2 (28 entries)

5 existing skills completed (annotation fields only), 2 parent-standard
judgment calls (both new lettered skills), 21 new skills, plus 2
scope-remainder skills from adversarial review — 25 new draft skills in
all.

#### Parent-standard decisions

| entry | parent skill | decision | reason |
|---|---|---|---|
| `u.math.ccss.2-nbt-a-1a` | `ccss-math.2.NBT.A.1` | new lettered skill | Bundling ten tens into one hundred is its own instructional moment; the parent's read-and-write description does not teach it (mirrors the 1.NBT.B.2a-c pilot split). |
| `u.math.ccss.2-nbt-a-1b` | `ccss-math.2.NBT.A.1` | new lettered skill | Whole hundreds (n hundreds, zero tens, zero ones) are a focal case parallel to the grade-1 decades decision. |

#### Skills completed in `ccss-math-1-8` (annotation fields only)

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-math.2.OA.B.2` | `u.math.ccss.2-oa-b-2` | 2.OA.B.2 | 2 | operations-algebraic-thinking | 1.OA.A.1 | any sum/difference within 20 mentally, own pace; one-digit sums from memory or derived fact | fluency stated without timed pressure; attested description says "quickly" — SME to confirm own-pace evidence satisfies it |
| `ccss-math.2.NBT.A.1` | `u.math.ccss.2-nbt-a-1` | 2.NBT.A.1 | 2 | place-value-base-ten | 1.NBT.B.2 | builds 3-digit number, states digit meanings; 0 as placeholder (460) | lettered parts are draft skills 2.NBT.A.1a/1b |
| `ccss-math.2.NBT.B.5` | `u.math.ccss.2-nbt-b-5` | 2.NBT.B.5 | 2 | place-value-base-ten | 2.NBT.A.1 | adds/subtracts within 100 with tens and ones, regrouping when needed, own pace; shows one path | fluency stated without timed pressure; evidence trimmed to the attested place-value-and-regrouping framing (content range unchanged) |
| `ccss-math.2.G.A.1` | `u.math.ccss.2-g-a-1` | 2.G.A.1 | 2 | geometry-k5 | (none, EP) | names triangle/quadrilateral/pentagon/hexagon/cube by counting parts; picks all shapes matching a stated attribute | graph_local_entry_point (true prereq `ccss-math.1.G.A.1` in k12w1 graph); **scope_conflict**: attested description is recognise-only; the entry's draw-a-shape remainder is the draft skill `ccss-math.2.G.A.1.draw` (both list the entry) |
| `ccss-math.2.MD.A.1` | `u.math.ccss.2-md-a-1` | 2.MD.A.1 | 2 | measurement-data | (none, EP) | measures with the provided ruler/tape, naming the unit; measures from zero mark to nearest whole unit | graph_local_entry_point (true prereq `ccss-math.1.MD.A.2` in k12w1 graph); **scope_conflict**: attested description measures with a given tool; the entry's pick-a-fitting-tool remainder is the draft skill `ccss-math.2.MD.A.1.tools` (both list the entry) |

#### New draft skills — expansion graph `k12w1-math-k-8`

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-math.2.OA.A.1` | `u.math.ccss.2-oa-a-1` | 2.OA.A.1 | 2 | operations-algebraic-thinking | 1.OA.A.2, 1.OA.D.8 | models any one-step story within 100 with unknown-symbol equation; splits two-step story into steps | |
| `ccss-math.2.OA.C.3` | `u.math.ccss.2-oa-c-3` | 2.OA.C.3 | 2 | operations-algebraic-thinking | 1.OA.C.6 | pairs <=20 objects, odd when one left over; even number as two equal addends | |
| `ccss-math.2.OA.C.4` | `u.math.ccss.2-oa-c-4` | 2.OA.C.4 | 2 | operations-algebraic-thinking | 2.OA.C.3 | totals <=5x5 array by row/column addition; repeated-addition equation | |
| `ccss-math.2.NBT.A.1a` | `u.math.ccss.2-nbt-a-1a` | 2.NBT.A.1a | 2 | place-value-base-ten | 1.NBT.B.2c | bundles ten ten-rods into a hundred-flat, shows same amount; hundred holds ten tens | |
| `ccss-math.2.NBT.A.1b` | `u.math.ccss.2-nbt-a-1b` | 2.NBT.A.1b | 2 | place-value-base-ten | 2.NBT.A.1a | builds whole hundreds from flats only, states count; 0 digits mean no loose tens/ones | |
| `ccss-math.2.NBT.A.2` | `u.math.ccss.2-nbt-a-2` | 2.NBT.A.2 | 2 | place-value-base-ten | 1.NBT.A.1, 1.NBT.C.5 | continues count within 1000 (speech/sign/AAC); skip-counts by 5s/10s/100s | |
| `ccss-math.2.NBT.A.3` | `u.math.ccss.2-nbt-a-3` | 2.NBT.A.3 | 2 | place-value-base-ten | 2.NBT.A.1b | numeral, number name, expanded form for same number; converts between forms | |
| `ccss-math.2.NBT.A.4` | `u.math.ccss.2-nbt-a-4` | 2.NBT.A.4 | 2 | place-value-base-ten | 2.NBT.A.3, 1.NBT.B.3 | compares digit by digit from hundreds, records >, =, <; why more hundreds wins | |
| `ccss-math.2.NBT.B.6` | `u.math.ccss.2-nbt-b-6` | 2.NBT.B.6 | 2 | place-value-base-ten | 1.NBT.C.4.regrouping, 1.OA.B.3 | adds up to four 2-digit numbers grouping tens-makers first; same total two ways | |
| `ccss-math.2.NBT.B.7` | `u.math.ccss.2-nbt-b-7` | 2.NBT.B.7 | 2 | place-value-base-ten | 2.NBT.A.1a, 1.NBT.C.4.regrouping | adds/subtracts within 1000 with models, composing/decomposing tens and hundreds | |
| `ccss-math.2.NBT.B.8` | `u.math.ccss.2-nbt-b-8` | 2.NBT.B.8 | 2 | place-value-base-ten | 1.NBT.C.5, 2.NBT.A.1a | mental +/-10 and +/-100 on 100-900; tells which digit changed | |
| `ccss-math.2.NBT.B.9` | `u.math.ccss.2-nbt-b-9` | 2.NBT.B.9 | 2 | place-value-base-ten | 2.NBT.B.7 | explains why composing a ten keeps total; justifies steps via place value | |
| `ccss-math.2.MD.A.1.tools` | `u.math.ccss.2-md-a-1` | 2.MD.A.1 | 2 | measurement-data | 1.MD.A.2 | chooses among ruler/yardstick/meter stick/tape and justifies; rejects a mismatched tool and names a better one | scope-remainder of the attested `ccss-math.2.MD.A.1` (see its scope_conflict flag) |
| `ccss-math.2.MD.A.2` | `u.math.ccss.2-md-a-2` | 2.MD.A.2 | 2 | measurement-data | 1.MD.A.2 | measures one object in two units; smaller unit gives larger count | |
| `ccss-math.2.MD.A.3` | `u.math.ccss.2-md-a-3` | 2.MD.A.3 | 2 | measurement-data | 2.MD.A.2 | benchmark-based estimates in in/ft/cm/m; checks by measuring | |
| `ccss-math.2.MD.A.4` | `u.math.ccss.2-md-a-4` | 2.MD.A.4 | 2 | measurement-data | 1.MD.A.2 | measures two objects in same unit, finds difference; states full comparison | |
| `ccss-math.2.MD.B.5` | `u.math.ccss.2-md-b-5` | 2.MD.B.5 | 2 | measurement-data | 2.MD.A.4, 2.OA.A.1 | diagrams length story within 100; unknown-symbol equation solved | |
| `ccss-math.2.MD.B.6` | `u.math.ccss.2-md-b-6` | 2.MD.B.6 | 2 | measurement-data | 1.MD.A.2, 1.NBT.A.1 | marks whole numbers on equally spaced line; shows +/- as hops | |
| `ccss-math.2.MD.C.7` | `u.math.ccss.2-md-c-7` | 2.MD.C.7 | 2 | measurement-data | 2.NBT.A.2 | reads analog to 5 min by skip-counting fives; a.m./p.m. for daily activities | true time prereq `ccss-math.1.MD.B.3` in attested graph (in-graph prereq is skip-counting) |
| `ccss-math.2.MD.C.8` | `u.math.ccss.2-md-c-8` | 2.MD.C.8 | 2 | measurement-data | 2.NBT.A.2, 2.OA.A.1 | totals mixed bills/coins counting by 5s/10s; one-step money story with $/¢ | |
| `ccss-math.2.MD.D.9` | `u.math.ccss.2-md-d-9` | 2.MD.D.9 | 2 | measurement-data | 1.MD.A.2, 1.MD.C.4 | measures set to whole unit; line plot with one mark each, most-often length | |
| `ccss-math.2.MD.D.10` | `u.math.ccss.2-md-d-10` | 2.MD.D.10 | 2 | measurement-data | 1.MD.C.4 | builds picture/single-unit bar graph <=4 categories; compare questions from bars | |
| `ccss-math.2.G.A.2` | `u.math.ccss.2-g-a-2` | 2.G.A.2 | 2 | geometry-k5 | 1.G.A.3, 2.OA.C.4 | tiles rectangle into equal rows/columns of squares; totals by counting or row addition | |
| `ccss-math.2.G.A.1.draw` | `u.math.ccss.2-g-a-1` | 2.G.A.1 | 2 | geometry-k5 | 1.G.A.1 | draws/builds a closed shape with a stated number of sides or angles, checked against the request; fixes a shape missing one attribute | scope-remainder of the attested `ccss-math.2.G.A.1` (see its scope_conflict flag) |
| `ccss-math.2.G.A.3` | `u.math.ccss.2-g-a-3` | 2.G.A.3 | 2 | geometry-k5 | 1.G.A.3 | partitions into halves/thirds/fourths, names shares; equal fourths shaped differently, whole = four fourths | new at gr.2 vs 1.G.A.3: thirds + equal-shares-different-shapes |

### Grade 3 (37 entries)

3 existing skills completed (annotation fields only), 4 parent-standard
judgment calls (1 parent extension, 3 new lettered skills), 30 unjoined
entries covered by 26 new skills (two umbrella entries ride their
lettered skills; 3.MD.C.5/5a/5b share one lesson), plus 1
scope-remainder skill from adversarial review — 30 new draft skills
in all.

#### Parent-standard decisions

| entry | parent skill | decision | reason |
|---|---|---|---|
| `u.math.ccss.3-md-c-7a` | `ccss-math.3.MD.C.7` | new lettered skill | The tiling-equals-multiplying ARGUMENT is its own lesson; the attested parent states the multiply-the-sides result. |
| `u.math.ccss.3-md-c-7b` | `ccss-math.3.MD.C.7` | extend parent universeRefs (first clause only) | Multiplying side lengths to solve rectangle area problems IS the parent's attested description. 7b's second clause (represent products as rectangular areas) exceeds it; that remainder is the draft skill `ccss-math.3.MD.C.7b.represent` and both list the 7b entry (scope_conflict below). |
| `u.math.ccss.3-md-c-7c` | `ccss-math.3.MD.C.7` | new lettered skill | Distributive-property area models are a distinct instructional moment the formula skill does not teach. |
| `u.math.ccss.3-md-c-7d` | `ccss-math.3.MD.C.7` | new lettered skill | Decomposing rectilinear figures is new content beyond single-rectangle area. |

#### Skills completed in `ccss-math-1-8` (annotation fields only)

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-math.3.OA.A.1` | `u.math.ccss.3-oa-a-1` | 3.OA.A.1 | 3 | operations-algebraic-thinking | 2.OA.B.2 | builds equal-groups meaning of a product; matches expression to story/array, names factors' roles | |
| `ccss-math.3.NF.A.1` | `u.math.ccss.3-nf-a-1` | 3.NF.A.1 | 3 | fractions-decimals | (none, EP) | shades/names 1/b of a b-part whole; builds a/b from unit fractions | graph_local_entry_point (true prereq `ccss-math.2.G.A.3` in k12w1 graph) |
| `ccss-math.3.MD.C.7` | `u.math.ccss.3-md-c-7`, `3-md-c-7b` | 3.MD.C.7 | 3 | measurement-data | 3.OA.A.1 | multiplies side lengths incl. real-world; writes the area equation from labeled sides | parent extension covers 7b's first clause; **scope_conflict**: 7b's represent-products-as-areas clause is the draft skill `ccss-math.3.MD.C.7b.represent` (both list the 7b entry) |

#### New draft skills — expansion graph `k12w1-math-k-8`

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-math.3.OA.A.2` | `u.math.ccss.3-oa-a-2` | 3.OA.A.2 | 3 | operations-algebraic-thinking | 2.OA.C.4 | deals set into shares, quotient = share size; makes groups, quotient = group count | |
| `ccss-math.3.OA.A.3` | `u.math.ccss.3-oa-a-3` | 3.OA.A.3 | 3 | operations-algebraic-thinking | 3.OA.A.2, 2.OA.C.4 | models equal-group/array/measurement stories within 100; picks x or / and justifies | |
| `ccss-math.3.OA.A.4` | `u.math.ccss.3-oa-a-4` | 3.OA.A.4 | 3 | operations-algebraic-thinking | 3.OA.A.2, 1.OA.D.8 | finds unknown in any position (8 x ? = 48, ? / 6 = 7) | |
| `ccss-math.3.OA.B.5` | `u.math.ccss.3-oa-b-5` | 3.OA.B.5 | 3 | operations-algebraic-thinking | 3.OA.A.2 | order swap shown with array; splits a factor (7x6 from 7x5 + 7x1) | |
| `ccss-math.3.OA.B.6` | `u.math.ccss.3-oa-b-6` | 3.OA.B.6 | 3 | operations-algebraic-thinking | 3.OA.A.4 | restates 32/8 as 8 x ? = 32, shows with model or fact | |
| `ccss-math.3.OA.C.7` | `u.math.ccss.3-oa-c-7` | 3.OA.C.7 | 3 | operations-algebraic-thinking | 3.OA.B.5, 3.OA.B.6 | products/quotients within 100 via relationships, own pace; one-digit products from memory or derived fact | fluency stated without timed pressure |
| `ccss-math.3.OA.D.8` | `u.math.ccss.3-oa-d-8` | 3.OA.D.8 | 3 | operations-algebraic-thinking | 3.OA.A.3, 3.NBT.A.1 | two-step story, letter for unknown; rounding-based reasonableness check | |
| `ccss-math.3.OA.D.9` | `u.math.ccss.3-oa-d-9` | 3.OA.D.9 | 3 | operations-algebraic-thinking | 3.OA.B.5 | finds/continues table patterns; explains via operation properties | |
| `ccss-math.3.NBT.A.1` | `u.math.ccss.3-nbt-a-1` | 3.NBT.A.1 | 3 | place-value-base-ten | 2.NBT.A.4 | rounds to 10/100 with number line or halfway point; names the two candidates first | |
| `ccss-math.3.NBT.A.2` | `u.math.ccss.3-nbt-a-2` | 3.NBT.A.2 | 3 | place-value-base-ten | 2.NBT.B.7 | adds/subtracts within 1000 by strategy or algorithm, own pace; explains regrouping once | fluency stated without timed pressure |
| `ccss-math.3.NBT.A.3` | `u.math.ccss.3-nbt-a-3` | 3.NBT.A.3 | 3 | place-value-base-ten | 2.OA.C.4, 2.NBT.A.1a | 4 x 60 as 4 groups of 6 tens; matches model to written multiplication | |
| `ccss-math.3.NF.A.2a` | `u.math.ccss.3-nf-a-2a` | 3.NF.A.2a | 3 | fractions-decimals | 2.MD.B.6, 2.G.A.3 | partitions 0-1 into b equal lengths, marks 1/b; equal-length parts justified | |
| `ccss-math.3.NF.A.2b` | `u.math.ccss.3-nf-a-2`, `3-nf-a-2b` | 3.NF.A.2b | 3 | fractions-decimals | 3.NF.A.2a | steps off a lengths of 1/b incl. >1; names fraction at a marked point | carries umbrella 3.NF.A.2 |
| `ccss-math.3.NF.A.3a` | `u.math.ccss.3-nf-a-3`, `3-nf-a-3a` | 3.NF.A.3a | 3 | fractions-decimals | 3.NF.A.2b | same point / same amount shows equivalence; sorts pairs by size reasoning | carries umbrella 3.NF.A.3 |
| `ccss-math.3.NF.A.3b` | `u.math.ccss.3-nf-a-3b` | 3.NF.A.3b | 3 | fractions-decimals | 3.NF.A.3a | generates simple equivalents with model; justifies by matching amounts | |
| `ccss-math.3.NF.A.3c` | `u.math.ccss.3-nf-a-3c` | 3.NF.A.3c | 3 | fractions-decimals | 3.NF.A.2b | whole number as fraction over 1, same point; spots whole-number fractions | |
| `ccss-math.3.NF.A.3d` | `u.math.ccss.3-nf-a-3d` | 3.NF.A.3d | 3 | fractions-decimals | 3.NF.A.3a | same-denominator and same-numerator comparisons with >, =, <; rejects different-whole comparisons | |
| `ccss-math.3.MD.A.1` | `u.math.ccss.3-md-a-1` | 3.MD.A.1 | 3 | measurement-data | 2.MD.C.7 | reads/writes time to the minute; elapsed-minutes story on number line or clock | |
| `ccss-math.3.MD.A.2` | `u.math.ccss.3-md-a-2` | 3.MD.A.2 | 3 | measurement-data | 2.MD.A.2, 2.OA.A.1 | measures/estimates g, kg, L; one-step same-unit story with drawing | |
| `ccss-math.3.MD.B.3` | `u.math.ccss.3-md-b-3` | 3.MD.B.3 | 3 | measurement-data | 2.MD.D.10, 3.OA.A.3 | scaled picture/bar graph (symbol = 5); one- and two-step compare questions via scale | |
| `ccss-math.3.MD.B.4` | `u.math.ccss.3-md-b-4` | 3.MD.B.4 | 3 | measurement-data | 2.MD.D.9, 3.NF.A.2a | measures to half/quarter inch; line plot with fraction scale | |
| `ccss-math.3.MD.C.5` | `u.math.ccss.3-md-c-5`, `5a`, `5b` | 3.MD.C.5 | 3 | measurement-data | 2.G.A.2 | area = flat space, not border; unit square as unit, no gaps/overlaps; n squares = n square units | one lesson honestly teaches umbrella + 5a + 5b |
| `ccss-math.3.MD.C.6` | `u.math.ccss.3-md-c-6` | 3.MD.C.6 | 3 | measurement-data | 3.MD.C.5 | counts unit squares in named square units; tracks count row by row | |
| `ccss-math.3.MD.C.7a` | `u.math.ccss.3-md-c-7a` | 3.MD.C.7a | 3 | measurement-data | 3.MD.C.6, 2.OA.C.4 | tiles, counts, compares to product; rows-as-equal-groups argument | |
| `ccss-math.3.MD.C.7b.represent` | `u.math.ccss.3-md-c-7b` | 3.MD.C.7b | 3 | measurement-data | 3.MD.C.7a | draws/tiles a rectangle whose sides are a product's factors, product = unit-square count; backs a product claim with a grid sketch | scope-remainder of the attested `ccss-math.3.MD.C.7` (see its scope_conflict flag) |
| `ccss-math.3.MD.C.7c` | `u.math.ccss.3-md-c-7c` | 3.MD.C.7c | 3 | measurement-data | 3.MD.C.7a, 3.OA.B.5 | a x (b+c) area split shown; area model simplifies a product | |
| `ccss-math.3.MD.C.7d` | `u.math.ccss.3-md-c-7d` | 3.MD.C.7d | 3 | measurement-data | 3.MD.C.7a | decomposes rectilinear figure, adds areas; real-world L-shaped room | |
| `ccss-math.3.MD.D.8` | `u.math.ccss.3-md-d-8` | 3.MD.D.8 | 3 | measurement-data | 2.MD.B.5, 3.MD.C.6 | perimeter and unknown side; same perimeter, different areas built | |
| `ccss-math.3.G.A.1` | `u.math.ccss.3-g-a-1` | 3.G.A.1 | 3 | geometry-k5 | 1.G.A.1 | sorts rhombus/rectangle/square into quadrilaterals; draws a non-member quadrilateral | true prereq `ccss-math.2.G.A.1` in attested graph (in-graph prereq is gr.1 attributes) |
| `ccss-math.3.G.A.2` | `u.math.ccss.3-g-a-2` | 3.G.A.2 | 3 | geometry-k5 | 2.G.A.3, 3.MD.C.5 | partitions into equal-area parts; names one part as unit fraction of whole | |

### Grade 4 (37 entries)

3 existing skills completed (annotation fields only), 4 parent-standard
judgment calls (1 parent extension, 3 new lettered skills), 30 unjoined
entries covered by 27 new skills (4.NF.B.4 umbrella rides 4b;
4.MD.C.5/5a/5b share one lesson), plus 1 scope-remainder skill from
adversarial review — 31 new draft skills in all.

#### Parent-standard decisions

| entry | parent skill | decision | reason |
|---|---|---|---|
| `u.math.ccss.4-nf-b-3a` | `ccss-math.4.NF.B.3` | extend parent universeRefs | Joining/separating same-whole parts IS what the parent's like-denominator adding and subtracting means. |
| `u.math.ccss.4-nf-b-3b` | `ccss-math.4.NF.B.3` | new lettered skill | Multi-way decomposition with justification is its own lesson beyond computing sums; also carries the umbrella (see scope_conflict below). |
| `u.math.ccss.4-nf-b-3c` | `ccss-math.4.NF.B.3` | new lettered skill | Mixed numbers (regrouping wholes and parts) are a new case the parent's description does not teach. |
| `u.math.ccss.4-nf-b-3d` | `ccss-math.4.NF.B.3` | new lettered skill | Word problems with models and equations are a distinct application lesson. |

#### Skills completed in `ccss-math-1-8` (annotation fields only)

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-math.4.OA.A.3` | `u.math.ccss.4-oa-a-3` | 4.OA.A.3 | 4 | operations-algebraic-thinking | 3.OA.A.1 | works a 2+-step whole-number story, carrying step results forward; shows the step sequence with its calculations | **scope_conflict**: attested description is solve-multi-step-with-whole-number-answers only; the entry's letter-equation, remainder-interpretation and estimation-check remainder is the draft skill `ccss-math.4.OA.A.3.modeling` (both list the entry) |
| `ccss-math.4.NBT.B.4` | `u.math.ccss.4-nbt-b-4` | 4.NBT.B.4 | 4 | place-value-base-ten | 2.NBT.A.1 | standard algorithm add/subtract incl. across zeros, own pace; regrouping explained once | fluency stated without timed pressure |
| `ccss-math.4.NF.B.3` | `u.math.ccss.4-nf-b-3`, `4-nf-b-3a` | 4.NF.B.3 | 4 | fractions-decimals | 3.NF.A.1 | joins/separates like-denominator parts of same whole on one model | parent extension covers 3a; **scope_conflict**: umbrella's decompose-into-unit-fractions claim is the draft skill `ccss-math.4.NF.B.3b` (both list the umbrella) |

#### New draft skills — expansion graph `k12w1-math-k-8`

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-math.4.OA.A.1` | `u.math.ccss.4-oa-a-1` | 4.OA.A.1 | 4 | operations-algebraic-thinking | 3.OA.A.3 | reads 35 = 5 x 7 as times-as-many; writes matching equation | |
| `ccss-math.4.OA.A.2` | `u.math.ccss.4-oa-a-2` | 4.OA.A.2 | 4 | operations-algebraic-thinking | 4.OA.A.1 | solves times-as-many stories; sorts additive vs multiplicative comparisons | |
| `ccss-math.4.OA.A.3.modeling` | `u.math.ccss.4-oa-a-3` | 4.OA.A.3 | 4 | operations-algebraic-thinking | 3.OA.D.8, 4.NBT.B.6 | letter-for-unknown equations for a multistep story; interprets a leftover in context; rounding-based reasonableness check | scope-remainder of the attested `ccss-math.4.OA.A.3` (see its scope_conflict flag) |
| `ccss-math.4.OA.B.4` | `u.math.ccss.4-oa-b-4` | 4.OA.B.4 | 4 | operations-algebraic-thinking | 3.OA.C.7 | all factor pairs 1-100; multiple test; prime/composite justified | |
| `ccss-math.4.OA.C.5` | `u.math.ccss.4-oa-c-5` | 4.OA.C.5 | 4 | operations-algebraic-thinking | 3.OA.D.9 | generates pattern from rule; names unstated feature and checks it | |
| `ccss-math.4.NBT.A.1` | `u.math.ccss.4-nbt-a-1` | 4.NBT.A.1 | 4 | place-value-base-ten | 3.NBT.A.3 | hundred = ten tens, thousand = ten hundreds; same digit in two places compared | |
| `ccss-math.4.NBT.A.2` | `u.math.ccss.4-nbt-a-2` | 4.NBT.A.2 | 4 | place-value-base-ten | 4.NBT.A.1, 2.NBT.A.3 | numerals/words/expanded for multi-digit; compares from the left with >, =, < | |
| `ccss-math.4.NBT.A.3` | `u.math.ccss.4-nbt-a-3` | 4.NBT.A.3 | 4 | place-value-base-ten | 4.NBT.A.2, 3.NBT.A.1 | rounds to any named place, shows candidates; deciding digit explained | |
| `ccss-math.4.NBT.B.5` | `u.math.ccss.4-nbt-b-5` | 4.NBT.B.5 | 4 | place-value-base-ten | 3.NBT.A.3, 3.OA.C.7 | 4-digit x 1-digit by place value; 2x2 with area model/partial products | |
| `ccss-math.4.NBT.B.6` | `u.math.ccss.4-nbt-b-6` | 4.NBT.B.6 | 4 | place-value-base-ten | 4.NBT.B.5, 3.OA.B.6 | up-to-4-digit / 1-digit with quotient+remainder; remainder located on model | |
| `ccss-math.4.NF.A.1` | `u.math.ccss.4-nf-a-1` | 4.NF.A.1 | 4 | fractions-decimals | 3.NF.A.3b | (n x a)/(n x b) shown as same amount; generates/verifies equivalents | |
| `ccss-math.4.NF.A.2` | `u.math.ccss.4-nf-a-2` | 4.NF.A.2 | 4 | fractions-decimals | 4.NF.A.1, 3.NF.A.3d | unlike comparisons via common denominator or 1/2 benchmark; same-whole caveat | |
| `ccss-math.4.NF.B.3b` | `u.math.ccss.4-nf-b-3`, `4-nf-b-3b` | 4.NF.B.3b | 4 | fractions-decimals | 3.NF.A.2b | decomposes 5/8 two ways with equations; >1 as whole + unit fractions | scope-remainder of attested `ccss-math.4.NF.B.3` (carries umbrella) |
| `ccss-math.4.NF.B.3c` | `u.math.ccss.4-nf-b-3c` | 4.NF.B.3c | 4 | fractions-decimals | 4.NF.B.3b | mixed-number +/- with like denominators; trades a whole for parts | |
| `ccss-math.4.NF.B.3d` | `u.math.ccss.4-nf-b-3d` | 4.NF.B.3d | 4 | fractions-decimals | 4.NF.B.3b | same-whole fraction stories with model; equation and unit-labeled answer | |
| `ccss-math.4.NF.B.4a` | `u.math.ccss.4-nf-b-4a` | 4.NF.B.4a | 4 | fractions-decimals | 4.NF.B.3b | 5/4 as 5 copies of 1/4, recorded as multiplication | |
| `ccss-math.4.NF.B.4b` | `u.math.ccss.4-nf-b-4`, `4-nf-b-4b` | 4.NF.B.4b | 4 | fractions-decimals | 4.NF.B.4a | 3 x (2/5) as 6 copies of 1/5; whole x fraction = (n x a)/b | carries umbrella 4.NF.B.4 |
| `ccss-math.4.NF.B.4c` | `u.math.ccss.4-nf-b-4c` | 4.NF.B.4c | 4 | fractions-decimals | 4.NF.B.4b | fraction-multiple stories with model and equation; interprets total in context | |
| `ccss-math.4.NF.C.5` | `u.math.ccss.4-nf-c-5` | 4.NF.C.5 | 4 | fractions-decimals | 4.NF.A.1 | renames tenths as hundredths with grid/money; 3/10 + 4/100 | |
| `ccss-math.4.NF.C.6` | `u.math.ccss.4-nf-c-6` | 4.NF.C.6 | 4 | fractions-decimals | 4.NF.C.5 | decimal <-> fraction for 10ths/100ths; locates 0.62 on line | |
| `ccss-math.4.NF.C.7` | `u.math.ccss.4-nf-c-7` | 4.NF.C.7 | 4 | fractions-decimals | 4.NF.C.6 | compares decimals by place value with >, =, <; rejects different-whole comparisons | |
| `ccss-math.4.MD.A.1` | `u.math.ccss.4-md-a-1` | 4.MD.A.1 | 4 | measurement-data | 3.MD.A.2, 3.NBT.A.3 | orders units in a system, states equivalence; larger-to-smaller conversion table | |
| `ccss-math.4.MD.A.2` | `u.math.ccss.4-md-a-2` | 4.MD.A.2 | 4 | measurement-data | 4.MD.A.1, 3.OA.D.8 | measurement stories with simple fractions/decimals and conversions; scale diagram | |
| `ccss-math.4.MD.A.3` | `u.math.ccss.4-md-a-3` | 4.MD.A.3 | 4 | measurement-data | 3.MD.D.8, 3.MD.C.7a | picks and applies rectangle formula; unknown side from given area/perimeter | |
| `ccss-math.4.MD.B.4` | `u.math.ccss.4-md-b-4` | 4.MD.B.4 | 4 | measurement-data | 3.MD.B.4, 4.NF.B.3d | line plot in halves/fourths/eighths; +/- question answered from plot | |
| `ccss-math.4.MD.C.5` | `u.math.ccss.4-md-c-5`, `5a`, `5b` | 4.MD.C.5 | 4 | measurement-data | 4.G.A.1, 3.G.A.2 | angle = turn between rays; degree = 1/360 of circle; n one-degree turns = n degrees | one lesson honestly teaches umbrella + 5a + 5b |
| `ccss-math.4.MD.C.6` | `u.math.ccss.4-md-c-6` | 4.MD.C.6 | 4 | measurement-data | 4.MD.C.5 | protractor measure in whole degrees, correct scale; sketches given measure | |
| `ccss-math.4.MD.C.7` | `u.math.ccss.4-md-c-7` | 4.MD.C.7 | 4 | measurement-data | 4.MD.C.6 | parts of a split angle add to whole; unknown angle via equation | |
| `ccss-math.4.G.A.1` | `u.math.ccss.4-g-a-1` | 4.G.A.1 | 4 | geometry-k5 | 3.G.A.1 | draws named objects (segment, ray, angle kinds, parallel/perpendicular); finds them in figures | |
| `ccss-math.4.G.A.2` | `u.math.ccss.4-g-a-2` | 4.G.A.2 | 4 | geometry-k5 | 4.G.A.1, 3.G.A.1 | sorts figures by parallel/perpendicular sides and angle types; right triangles as own category | |
| `ccss-math.4.G.A.3` | `u.math.ccss.4-g-a-3` | 4.G.A.3 | 4 | geometry-k5 | 4.G.A.1 | finds/draws symmetry lines by folding or tracing; sorts by number of lines | |

### Grade 5 (40 entries)

3 existing skills completed (annotation fields only), no parent rows;
37 unjoined entries covered by 29 new skills (5.MD.C.3/3a/3b and
5.NF.B.5/5a/5b each share one lesson; the 5.NBT.A.3 and 5.NF.B.7
umbrellas ride both of their lettered skills; 5.NF.B.4 rides 4a;
5.MD.C.5 rides 5b).

#### Skills completed in `ccss-math-1-8` (annotation fields only)

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-math.5.NBT.B.5` | `u.math.ccss.5-nbt-b-5` | 5.NBT.B.5 | 5 | place-value-base-ten | 4.NBT.B.4 | standard-algorithm multiplication, own pace; partial-product placement explained | fluency stated without timed pressure |
| `ccss-math.5.NF.A.1` | `u.math.ccss.5-nf-a-1` | 5.NF.A.1 | 5 | fractions-decimals | 4.NF.B.3 | common-denominator rewrite for unlike +/-; mixed numbers with renaming | |
| `ccss-math.5.G.A.1` | `u.math.ccss.5-g-a-1` | 5.G.A.1 | 5 | geometry-k5 | (none, EP) | plots ordered pair along axes; reads coordinates as distances from origin | graph_local_entry_point (true prereq `ccss-math.2.MD.B.6` in k12w1 graph) |

#### New draft skills — expansion graph `k12w1-math-k-8`

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-math.5.OA.A.1` | `u.math.ccss.5-oa-a-1` | 5.OA.A.1 | 5 | operations-algebraic-thinking | 3.OA.D.8 | evaluates nested grouping symbols inside-out; moved parentheses change value | |
| `ccss-math.5.OA.A.2` | `u.math.ccss.5-oa-a-2` | 5.OA.A.2 | 5 | operations-algebraic-thinking | 5.OA.A.1 | writes expression from words; describes structure without evaluating | |
| `ccss-math.5.OA.B.3` | `u.math.ccss.5-oa-b-3` | 5.OA.B.3 | 5 | operations-algebraic-thinking | 4.OA.C.5, 5.G.A.2 | two sequences from rules, ordered pairs graphed; relationship between terms | |
| `ccss-math.5.NBT.A.1` | `u.math.ccss.5-nbt-a-1` | 5.NBT.A.1 | 5 | place-value-base-ten | 4.NBT.A.1, 4.NF.C.6 | ten-times/one-tenth digit relations incl. decimals; tenth = ten hundredths | |
| `ccss-math.5.NBT.A.2` | `u.math.ccss.5-nbt-a-2` | 5.NBT.A.2 | 5 | place-value-base-ten | 5.NBT.A.1 | zero/decimal-point patterns for powers of 10; exponent form used | |
| `ccss-math.5.NBT.A.3a` | `u.math.ccss.5-nbt-a-3`, `3a` | 5.NBT.A.3a | 5 | place-value-base-ten | 4.NF.C.6, 5.NBT.A.1 | thousandths in numerals/words/expanded with place fractions | carries umbrella jointly with 3b |
| `ccss-math.5.NBT.A.3b` | `u.math.ccss.5-nbt-a-3`, `3b` | 5.NBT.A.3b | 5 | place-value-base-ten | 5.NBT.A.3a, 4.NF.C.7 | compares thousandths with >, =, <; 0.4 vs 0.399 explained | carries umbrella jointly with 3a |
| `ccss-math.5.NBT.A.4` | `u.math.ccss.5-nbt-a-4` | 5.NBT.A.4 | 5 | place-value-base-ten | 5.NBT.A.3b, 4.NBT.A.3 | rounds decimal to named place with candidates shown | |
| `ccss-math.5.NBT.B.6` | `u.math.ccss.5-nbt-b-6` | 5.NBT.B.6 | 5 | place-value-base-ten | 4.NBT.B.6 | 4-digit / 2-digit with strategies; model-backed explanation | |
| `ccss-math.5.NBT.B.7` | `u.math.ccss.5-nbt-b-7` | 5.NBT.B.7 | 5 | place-value-base-ten | 5.NBT.A.3a, 4.NBT.B.5 | decimal +/- with models tied to written method; simple x and / with point placement explained | |
| `ccss-math.5.NF.A.2` | `u.math.ccss.5-nf-a-2` | 5.NF.A.2 | 5 | fractions-decimals | 4.NF.B.3d, 4.NF.A.2 | unlike-denominator stories; benchmark rejection of unreasonable sums | |
| `ccss-math.5.NF.B.3` | `u.math.ccss.5-nf-b-3` | 5.NF.B.3 | 5 | fractions-decimals | 4.NBT.B.6, 4.NF.B.3b | a/b as a / b with sharing model; story quotients between whole numbers | |
| `ccss-math.5.NF.B.4a` | `u.math.ccss.5-nf-b-4`, `4a` | 5.NF.B.4a | 5 | fractions-decimals | 4.NF.B.4b | (a/b) x q as a parts of q split into b; equals a x q / b | carries umbrella 5.NF.B.4 |
| `ccss-math.5.NF.B.4b` | `u.math.ccss.5-nf-b-4b` | 5.NF.B.4b | 5 | fractions-decimals | 5.NF.B.4a, 4.MD.A.3 | tiles fractional-side rectangle with unit-fraction squares; area = product | |
| `ccss-math.5.NF.B.5` | `u.math.ccss.5-nf-b-5`, `5a`, `5b` | 5.NF.B.5 | 5 | fractions-decimals | 5.NF.B.4a | predicts product size from other factor without computing; explains incl. n/n | one lesson honestly teaches umbrella + 5a + 5b |
| `ccss-math.5.NF.B.6` | `u.math.ccss.5-nf-b-6` | 5.NF.B.6 | 5 | fractions-decimals | 5.NF.B.4a, 4.NF.B.4c | real-world fraction/mixed products with model; checks against size prediction | |
| `ccss-math.5.NF.B.7a` | `u.math.ccss.5-nf-b-7`, `7a` | 5.NF.B.7a | 5 | fractions-decimals | 5.NF.B.3 | 1/3 / 4 = 1/12 with model; multiplication check | carries umbrella jointly with 7b |
| `ccss-math.5.NF.B.7b` | `u.math.ccss.5-nf-b-7`, `7b` | 5.NF.B.7b | 5 | fractions-decimals | 5.NF.B.7a | how many 1/4s in 3 with model; multiplication check | carries umbrella jointly with 7a |
| `ccss-math.5.NF.B.7c` | `u.math.ccss.5-nf-b-7c` | 5.NF.B.7c | 5 | fractions-decimals | 5.NF.B.7a, 5.NF.B.7b | real-world unit-fraction division with model and equation; answer in story units | |
| `ccss-math.5.MD.A.1` | `u.math.ccss.5-md-a-1` | 5.MD.A.1 | 5 | measurement-data | 4.MD.A.1, 5.NBT.A.2 | two-way conversions incl. decimals; conversion inside multi-step problem | |
| `ccss-math.5.MD.B.2` | `u.math.ccss.5-md-b-2` | 5.MD.B.2 | 5 | measurement-data | 4.MD.B.4, 5.NF.A.2 | fraction-unit line plot; fraction-operation questions incl. redistribution | |
| `ccss-math.5.MD.C.3` | `u.math.ccss.5-md-c-3`, `3a`, `3b` | 5.MD.C.3 | 5 | measurement-data | 3.MD.C.5 | volume = space inside; unit cube as unit; n cubes = n cubic units | one lesson honestly teaches umbrella + 3a + 3b |
| `ccss-math.5.MD.C.4` | `u.math.ccss.5-md-c-4` | 5.MD.C.4 | 5 | measurement-data | 5.MD.C.3 | counts cubes in named cubic units; layer-organized counting | |
| `ccss-math.5.MD.C.5a` | `u.math.ccss.5-md-c-5a` | 5.MD.C.5a | 5 | measurement-data | 5.MD.C.4, 4.NBT.B.5 | packing shows l x w x h counts every cube; base layer x layers | |
| `ccss-math.5.MD.C.5b` | `u.math.ccss.5-md-c-5`, `5b` | 5.MD.C.5b | 5 | measurement-data | 5.MD.C.5a | applies V = lwh / V = bh in real problems; unknown edge | carries umbrella 5.MD.C.5 |
| `ccss-math.5.MD.C.5c` | `u.math.ccss.5-md-c-5c` | 5.MD.C.5c | 5 | measurement-data | 5.MD.C.5b | decomposes composite prisms, adds volumes; real-world L-shaped space | |
| `ccss-math.5.G.A.2` | `u.math.ccss.5-g-a-2` | 5.G.A.2 | 5 | geometry-k5 | 2.MD.B.6 | plots first-quadrant points for a situation; interprets coordinates in context | true prereq `ccss-math.5.G.A.1` in attested graph (in-graph prereq is number-line placement) |
| `ccss-math.5.G.B.3` | `u.math.ccss.5-g-b-3` | 5.G.B.3 | 5 | geometry-k5 | 4.G.A.2 | category attributes inherited by subcategories; must-be-true decisions | |
| `ccss-math.5.G.B.4` | `u.math.ccss.5-g-b-4` | 5.G.B.4 | 5 | geometry-k5 | 5.G.B.3 | quadrilateral hierarchy with justified placement; classifies at every level | |

### Grade 6 (47 entries)

3 existing skills completed (annotation fields only), 8 parent-standard
judgment calls (1 parent extension, 6 new skills covering 7 lettered
entries — 5a+5b share one lesson), 36 unjoined entries covered by 33 new
skills (the 6.NS.C.6, 6.NS.C.7 and 6.EE.A.2 umbrellas ride their
lettered skills), plus 1 scope-remainder skill from adversarial review
— 40 new draft skills in all.

#### Parent-standard decisions

| entry | parent skill | decision | reason |
|---|---|---|---|
| `u.math.ccss.6-rp-a-3a` | `ccss-math.6.RP.A.3` | new lettered skill | Ratio tables and coordinate plots are their own representational lesson. |
| `u.math.ccss.6-rp-a-3b` | `ccss-math.6.RP.A.3` | extend parent universeRefs | Unit-rate price/speed problems ARE the parent's attested "recipes, prices, speeds" description. |
| `u.math.ccss.6-rp-a-3c` | `ccss-math.6.RP.A.3` | new lettered skill | Percent as rate per 100, incl. finding the whole, is new content beyond the parent's description. |
| `u.math.ccss.6-rp-a-3d` | `ccss-math.6.RP.A.3` | new lettered skill | Unit-tracking conversions are a distinct technique the parent does not teach. |
| `u.math.ccss.6-sp-b-5a` | `ccss-math.6.SP.B.5` | new skill (shared with 5b) | Reporting observation counts and measurement context is not in the parent's mean/median/mode/range description; 5a+5b are one honest lesson (`ccss-math.6.SP.B.5.context`, variant-suffix id per the regrouping precedent). |
| `u.math.ccss.6-sp-b-5b` | `ccss-math.6.SP.B.5` | new skill (shared with 5a) | See 5a. |
| `u.math.ccss.6-sp-b-5c` | `ccss-math.6.SP.B.5` | new lettered skill | IQR and MAD plus pattern/deviation description exceed the parent's mean/median/mode/range scope. |
| `u.math.ccss.6-sp-b-5d` | `ccss-math.6.SP.B.5` | new lettered skill | Choosing measures from distribution shape is its own judgment lesson. |

#### Skills completed in `ccss-math-1-8` (annotation fields only)

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-math.6.RP.A.3` | `u.math.ccss.6-rp-a-3`, `6-rp-a-3b` | 6.RP.A.3 | 6 | ratios-proportional-relationships | 5.NF.A.1 | solves ratio/rate problems with tables, tape diagrams, double number lines, equations; unit-rate price/speed problems | parent extension covers 3b |
| `ccss-math.6.EE.B.5` | `u.math.ccss.6-ee-b-5` | 6.EE.B.5 | 6 | expressions-equations | (none, EP) | substitution testing of equation candidate values; explains accept/reject by comparing the two sides | graph_local_entry_point (true prereq `ccss-math.6.EE.A.2c` in k12w1 graph); **scope_conflict**: attested description is equations-only; the entry's inequality remainder is the draft skill `ccss-math.6.EE.B.5.inequalities` (both list the entry) |
| `ccss-math.6.SP.B.5` | `u.math.ccss.6-sp-b-5` | 6.SP.B.5 | 6 | statistics-probability-6-8 | (none, EP) | mean/median/mode/range with context meaning; reports each summary with the data's units | graph_local_entry_point (true prereq `ccss-math.6.SP.B.4` in k12w1 graph); choose-best-summary evidence dropped — choosing fitting measures is the draft skill `ccss-math.6.SP.B.5d` |

#### New draft skills — expansion graph `k12w1-math-k-8`

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-math.6.RP.A.1` | `u.math.ccss.6-rp-a-1` | 6.RP.A.1 | 6 | ratios-proportional-relationships | 4.OA.A.2 | ratio language for real pairs; matches 3:2 notation to quantities | |
| `ccss-math.6.RP.A.2` | `u.math.ccss.6-rp-a-2` | 6.RP.A.2 | 6 | ratios-proportional-relationships | 6.RP.A.1, 5.NF.B.3 | computes a/b unit rate; describes with per language | |
| `ccss-math.6.RP.A.3a` | `u.math.ccss.6-rp-a-3a` | 6.RP.A.3a | 6 | ratios-proportional-relationships | 6.RP.A.1, 5.OA.B.3 | completes ratio tables, plots pairs; compares ratios via common column | |
| `ccss-math.6.RP.A.3c` | `u.math.ccss.6-rp-a-3c` | 6.RP.A.3c | 6 | ratios-proportional-relationships | 6.RP.A.2, 4.NF.C.6 | percent of quantity as rate/100; whole from part and percent | |
| `ccss-math.6.RP.A.3d` | `u.math.ccss.6-rp-a-3d` | 6.RP.A.3d | 6 | ratios-proportional-relationships | 6.RP.A.2, 5.MD.A.1 | ratio-based conversions with units shown; unit tracking through x and / | |
| `ccss-math.6.NS.A.1` | `u.math.ccss.6-ns-a-1` | 6.NS.A.1 | 6 | the-number-system | 5.NF.B.7a, 5.NF.B.7b | fraction / fraction with model and interpretation; multiplication check; story | |
| `ccss-math.6.NS.B.2` | `u.math.ccss.6-ns-b-2` | 6.NS.B.2 | 6 | the-number-system | 5.NBT.B.6 | standard-algorithm long division, own pace; step explained | fluency stated without timed pressure |
| `ccss-math.6.NS.B.3` | `u.math.ccss.6-ns-b-3` | 6.NS.B.3 | 6 | the-number-system | 5.NBT.B.7, 6.NS.B.2 | four decimal operations by algorithm, own pace; point placement explained | fluency stated without timed pressure |
| `ccss-math.6.NS.B.4` | `u.math.ccss.6-ns-b-4` | 6.NS.B.4 | 6 | the-number-system | 4.OA.B.4 | GCF <=100, LCM <=12; distributive rewrite 36 + 8 = 4(9 + 2) | |
| `ccss-math.6.NS.C.5` | `u.math.ccss.6-ns-c-5` | 6.NS.C.5 | 6 | the-number-system | 2.MD.B.6 | signed numbers for opposite-direction quantities; meaning of 0 in context | |
| `ccss-math.6.NS.C.6a` | `u.math.ccss.6-ns-c-6a` | 6.NS.C.6a | 6 | the-number-system | 6.NS.C.5 | opposites equidistant across 0; -(-3) = 3; 0 its own opposite | |
| `ccss-math.6.NS.C.6c` | `u.math.ccss.6-ns-c-6`, `6c` | 6.NS.C.6c | 6 | the-number-system | 6.NS.C.6a, 5.G.A.2 | plots rationals on horizontal/vertical lines and the plane | carries umbrella 6.NS.C.6 |
| `ccss-math.6.NS.C.6b` | `u.math.ccss.6-ns-c-6b` | 6.NS.C.6b | 6 | the-number-system | 6.NS.C.6c | quadrant from signs without plotting; sign flips as axis reflections | |
| `ccss-math.6.NS.C.7a` | `u.math.ccss.6-ns-c-7`, `7a` | 6.NS.C.7a | 6 | the-number-system | 6.NS.C.6c | inequality as number-line position; orders rationals incl. negatives | carries umbrella jointly with 7c |
| `ccss-math.6.NS.C.7b` | `u.math.ccss.6-ns-c-7b` | 6.NS.C.7b | 6 | the-number-system | 6.NS.C.7a | real-world signed inequalities interpreted (warmer at -3 than -7) | |
| `ccss-math.6.NS.C.7c` | `u.math.ccss.6-ns-c-7`, `7c` | 6.NS.C.7c | 6 | the-number-system | 6.NS.C.6a | absolute value as distance from 0; magnitude of debt/depth | carries umbrella jointly with 7a |
| `ccss-math.6.NS.C.7d` | `u.math.ccss.6-ns-c-7d` | 6.NS.C.7d | 6 | the-number-system | 6.NS.C.7b, 6.NS.C.7c | size vs order kept straight (-30 debt larger, -30 < -20); picks right comparison | |
| `ccss-math.6.NS.C.8` | `u.math.ccss.6-ns-c-8` | 6.NS.C.8 | 6 | the-number-system | 6.NS.C.6b, 6.NS.C.7c | four-quadrant problem graphing; aligned-point distances via absolute value | |
| `ccss-math.6.EE.A.1` | `u.math.ccss.6-ee-a-1` | 6.EE.A.1 | 6 | expressions-equations | 5.NBT.A.2 | exponent form <-> repeated product; evaluates with exponents first | |
| `ccss-math.6.EE.A.2a` | `u.math.ccss.6-ee-a-2`, `2a` | 6.EE.A.2a | 6 | expressions-equations | 5.OA.A.2 | words -> variable expression (y less than 5); reads expression back | carries umbrella jointly with 2c |
| `ccss-math.6.EE.A.2b` | `u.math.ccss.6-ee-a-2b` | 6.EE.A.2b | 6 | expressions-equations | 6.EE.A.2a | names terms/factors/coefficients; grouped part as one chunk | |
| `ccss-math.6.EE.A.2c` | `u.math.ccss.6-ee-a-2`, `2c` | 6.EE.A.2c | 6 | expressions-equations | 6.EE.A.2a, 6.EE.A.1 | substitutes and evaluates in order incl. exponents; real-world formulas | carries umbrella jointly with 2a |
| `ccss-math.6.EE.A.3` | `u.math.ccss.6-ee-a-3` | 6.EE.A.3 | 6 | expressions-equations | 6.EE.A.2b, 6.NS.B.4 | distributive expand/factor with variables; combines like terms | |
| `ccss-math.6.EE.A.4` | `u.math.ccss.6-ee-a-4` | 6.EE.A.4 | 6 | expressions-equations | 6.EE.A.3, 6.EE.A.2c | equivalence by rewriting or value-testing; counterexample for non-equivalent | |
| `ccss-math.6.EE.B.5.inequalities` | `u.math.ccss.6-ee-b-5` | 6.EE.B.5 | 6 | expressions-equations | 6.EE.A.2c, 6.NS.C.7a | substitutes set values into an inequality, names all satisfiers incl. none; explains one accepted and one rejected value | scope-remainder of the attested `ccss-math.6.EE.B.5` (see its scope_conflict flag) |
| `ccss-math.6.EE.B.6` | `u.math.ccss.6-ee-b-6` | 6.EE.B.6 | 6 | expressions-equations | 6.EE.A.2a | variable expression models situation; unknown vs any-number-in-set | |
| `ccss-math.6.EE.B.7` | `u.math.ccss.6-ee-b-7` | 6.EE.B.7 | 6 | expressions-equations | 6.EE.B.6 | writes/solves x + p = q and px = q; checks in story | |
| `ccss-math.6.EE.B.8` | `u.math.ccss.6-ee-b-8` | 6.EE.B.8 | 6 | expressions-equations | 6.EE.B.6, 6.NS.C.7a | x > c / x < c for constraints; number-line solutions, infinitely many | |
| `ccss-math.6.EE.C.9` | `u.math.ccss.6-ee-c-9` | 6.EE.C.9 | 6 | expressions-equations | 6.EE.B.7, 5.OA.B.3 | dependent/independent equation; table-point-equation connection | |
| `ccss-math.6.G.A.1` | `u.math.ccss.6-g-a-1` | 6.G.A.1 | 6 | geometry-6-8 | 4.MD.A.3, 3.MD.C.7d | triangle area by composing; polygon area by decomposing, real-world | |
| `ccss-math.6.G.A.2` | `u.math.ccss.6-g-a-2` | 6.G.A.2 | 6 | geometry-6-8 | 5.MD.C.5b, 5.NF.B.4b | unit-fraction-cube packing matches lwh; formulas with fractional edges | |
| `ccss-math.6.G.A.3` | `u.math.ccss.6-g-a-3` | 6.G.A.3 | 6 | geometry-6-8 | 6.NS.C.8 | draws polygon from vertices; aligned side lengths in real problems | |
| `ccss-math.6.G.A.4` | `u.math.ccss.6-g-a-4` | 6.G.A.4 | 6 | geometry-6-8 | 6.G.A.1 | nets matched/built; surface area from net, real-world | |
| `ccss-math.6.SP.A.1` | `u.math.ccss.6-sp-a-1` | 6.SP.A.1 | 6 | statistics-probability-6-8 | 5.MD.B.2 | statistical vs non-statistical by variability; rewrites a question | |
| `ccss-math.6.SP.B.4` | `u.math.ccss.6-sp-b-4` | 6.SP.B.4 | 6 | statistics-probability-6-8 | 6.SP.A.1, 5.MD.B.2 | builds dot plot/histogram/box plot; reads each display | |
| `ccss-math.6.SP.A.2` | `u.math.ccss.6-sp-a-2` | 6.SP.A.2 | 6 | statistics-probability-6-8 | 6.SP.A.1, 6.SP.B.4 | center/spread/shape in plain language; compares two distributions | |
| `ccss-math.6.SP.A.3` | `u.math.ccss.6-sp-a-3` | 6.SP.A.3 | 6 | statistics-probability-6-8 | 6.SP.A.2 | center summarizes, variation describes differences; same-center different-spread example | |
| `ccss-math.6.SP.B.5.context` | `u.math.ccss.6-sp-b-5a`, `5b` | 6.SP.B.5a + 5b | 6 | statistics-probability-6-8 | 6.SP.B.4 | reports observation count; attribute, method, units | variant-suffix id; one lesson honestly teaches 5a + 5b |
| `ccss-math.6.SP.B.5c` | `u.math.ccss.6-sp-b-5c` | 6.SP.B.5c | 6 | statistics-probability-6-8 | 6.SP.A.3, 6.SP.B.4 | median/mean + IQR/MAD computed; pattern and deviations in context | |
| `ccss-math.6.SP.B.5d` | `u.math.ccss.6-sp-b-5d` | 6.SP.B.5d | 6 | statistics-probability-6-8 | 6.SP.B.5c, 6.SP.A.2 | chooses median+IQR vs mean+MAD from shape, justified | |

### Grade 7 (43 entries)

3 existing skills completed (annotation fields only), 8 parent-standard
judgment calls (2 parent extensions on 7.RP.A.2, 6 new lettered
skills), 32 unjoined entries covered by 28 new skills (the 7.NS.A.2,
7.EE.B.4, 7.SP.C.7 and 7.SP.C.8 umbrellas ride their lettered skills) —
34 new draft skills in all.

#### Parent-standard decisions

| entry | parent skill | decision | reason |
|---|---|---|---|
| `u.math.ccss.7-ns-a-1a` | `ccss-math.7.NS.A.1` | new lettered skill | Zero pairs (opposites combine to 0) are a conceptual foundation the parent's procedural add/subtract description does not teach. |
| `u.math.ccss.7-ns-a-1b` | `ccss-math.7.NS.A.1` | new lettered skill | Addition as directed distance |q| from p is its own number-line lesson. |
| `u.math.ccss.7-ns-a-1c` | `ccss-math.7.NS.A.1` | new lettered skill | Subtraction as adding the opposite, and distance as |difference|, are distinct conceptual moves. |
| `u.math.ccss.7-ns-a-1d` | `ccss-math.7.NS.A.1` | new lettered skill | Property-based reorganization of signed sums is a strategy lesson beyond computing. |
| `u.math.ccss.7-rp-a-2a` | `ccss-math.7.RP.A.2` | extend parent universeRefs | Testing for proportionality IS the parent's "tell whether two quantities are proportional". |
| `u.math.ccss.7-rp-a-2b` | `ccss-math.7.RP.A.2` | extend parent universeRefs | Identifying the constant IS the parent's "find the constant". |
| `u.math.ccss.7-rp-a-2c` | `ccss-math.7.RP.A.2` | new lettered skill | Writing y = rx equations is a representational step beyond recognizing and finding the constant. |
| `u.math.ccss.7-rp-a-2d` | `ccss-math.7.RP.A.2` | new lettered skill | Interpreting (0,0) and (1,r) on the graph is its own meaning-making lesson. |

#### Skills completed in `ccss-math-1-8` (annotation fields only)

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-math.7.NS.A.1` | `u.math.ccss.7-ns-a-1` | 7.NS.A.1 | 7 | the-number-system | 5.NF.A.1 | adds/subtracts signed fractions and decimals; predicts the result's sign and confirms | lettered parts are draft skills 1a-1d; **scope_conflict**: the entry's represent-on-a-number-line claim exceeds the attested computation description — number-line evidence removed (it overlapped the 1b/1c draft skills, which now also list the umbrella entry) |
| `ccss-math.7.RP.A.2` | `u.math.ccss.7-rp-a-2`, `2a`, `2b` | 7.RP.A.2 | 7 | ratios-proportional-relationships | 6.RP.A.3 | tests proportionality via table or origin-line graph; identifies constant from any representation | parent extension covers 2a + 2b |
| `ccss-math.7.G.B.6` | `u.math.ccss.7-g-b-6` | 7.G.B.6 | 7 | geometry-6-8 | 3.MD.C.7 | composed-polygon area problems; prism volume/surface-area problems with decomposition | |

#### New draft skills — expansion graph `k12w1-math-k-8`

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-math.7.RP.A.1` | `u.math.ccss.7-rp-a-1` | 7.RP.A.1 | 7 | ratios-proportional-relationships | 6.RP.A.2, 6.NS.A.1 | unit rate from fraction ratio (1/2 mi per 1/4 h); fraction division shown with units | |
| `ccss-math.7.RP.A.2c` | `u.math.ccss.7-rp-a-2c` | 7.RP.A.2c | 7 | ratios-proportional-relationships | 6.RP.A.3a, 6.EE.C.9 | writes y = rx from table/graph/description; predicts new pair | |
| `ccss-math.7.RP.A.2d` | `u.math.ccss.7-rp-a-2d` | 7.RP.A.2d | 7 | ratios-proportional-relationships | 7.RP.A.2c | interprets (x, y) in context; (0,0) and (1,r) explained | |
| `ccss-math.7.RP.A.3` | `u.math.ccss.7-rp-a-3` | 7.RP.A.3 | 7 | ratios-proportional-relationships | 6.RP.A.3c, 7.RP.A.1 | interest/tax/markup/gratuity multistep; percent change and error | |
| `ccss-math.7.NS.A.1a` | `u.math.ccss.7-ns-a-1a` | 7.NS.A.1a | 7 | the-number-system | 6.NS.C.6a | describes zero-pair situations; writes 12 + (-12) = 0 | |
| `ccss-math.7.NS.A.1b` | `u.math.ccss.7-ns-a-1`, `1b` | 7.NS.A.1b | 7 | the-number-system | 7.NS.A.1a, 6.NS.C.7c | p + q as |q| from p in sign's direction; inverse sums to 0, real context | carries umbrella jointly with 1c (number-line remainder of the attested `ccss-math.7.NS.A.1`) |
| `ccss-math.7.NS.A.1c` | `u.math.ccss.7-ns-a-1`, `1c` | 7.NS.A.1c | 7 | the-number-system | 7.NS.A.1b | p - q = p + (-q) on one line; distance = |difference|, temperature swing | carries umbrella jointly with 1b (number-line remainder of the attested `ccss-math.7.NS.A.1`) |
| `ccss-math.7.NS.A.1d` | `u.math.ccss.7-ns-a-1d` | 7.NS.A.1d | 7 | the-number-system | 7.NS.A.1c | reorders/regroups signed sums, pairing opposites, property named | |
| `ccss-math.7.NS.A.2a` | `u.math.ccss.7-ns-a-2`, `2a` | 7.NS.A.2a | 7 | the-number-system | 7.NS.A.1c | signed products with sign stated; distributive argument for (-1)(-1) = 1 | carries umbrella jointly with 2b |
| `ccss-math.7.NS.A.2b` | `u.math.ccss.7-ns-a-2`, `2b` | 7.NS.A.2b | 7 | the-number-system | 7.NS.A.2a | integer quotients as rationals; -(p/q) = (-p)/q = p/(-q) shown | carries umbrella jointly with 2a |
| `ccss-math.7.NS.A.2c` | `u.math.ccss.7-ns-a-2c` | 7.NS.A.2c | 7 | the-number-system | 7.NS.A.2a, 7.NS.A.2b | reorders/regroups signed products, property named | |
| `ccss-math.7.NS.A.2d` | `u.math.ccss.7-ns-a-2d` | 7.NS.A.2d | 7 | the-number-system | 6.NS.B.2, 7.NS.A.2b | long-division decimal conversion; terminating vs repeating, cycling remainders | |
| `ccss-math.7.NS.A.3` | `u.math.ccss.7-ns-a-3` | 7.NS.A.3 | 7 | the-number-system | 7.NS.A.1d, 7.NS.A.2c | four-operation rational problems (account balance); sign interpreted | |
| `ccss-math.7.EE.A.1` | `u.math.ccss.7-ee-a-1` | 7.EE.A.1 | 7 | expressions-equations | 6.EE.A.3, 7.NS.A.1d | +/- linear expressions with rational coefficients; factor/expand with negatives | |
| `ccss-math.7.EE.A.2` | `u.math.ccss.7-ee-a-2` | 7.EE.A.2 | 7 | expressions-equations | 7.EE.A.1 | 1.05a read as 5% increase; picks more revealing form | |
| `ccss-math.7.EE.B.3` | `u.math.ccss.7-ee-b-3` | 7.EE.B.3 | 7 | expressions-equations | 7.NS.A.3, 6.EE.A.2c | multi-step with mixed forms, converts when convenient; estimate check | |
| `ccss-math.7.EE.B.4a` | `u.math.ccss.7-ee-b-4`, `4a` | 7.EE.B.4a | 7 | expressions-equations | 6.EE.B.7, 7.EE.A.1 | px + q = r and p(x + q) = r from stories; algebraic vs arithmetic paths | carries umbrella jointly with 4b |
| `ccss-math.7.EE.B.4b` | `u.math.ccss.7-ee-b-4`, `4b` | 7.EE.B.4b | 7 | expressions-equations | 7.EE.B.4a, 6.EE.B.8 | px + q > r stories solved; solution set graphed and interpreted | carries umbrella jointly with 4a |
| `ccss-math.7.G.A.1` | `u.math.ccss.7-g-a-1` | 7.G.A.1 | 7 | geometry-6-8 | 6.RP.A.2, 6.G.A.1 | actual lengths/areas from scale drawing (area scales squared); redraws at new scale | |
| `ccss-math.7.G.A.2` | `u.math.ccss.7-g-a-2` | 7.G.A.2 | 7 | geometry-6-8 | 4.MD.C.6, 4.G.A.2 | draws figures from conditions; one/many/no triangle classification | |
| `ccss-math.7.G.A.3` | `u.math.ccss.7-g-a-3` | 7.G.A.3 | 7 | geometry-6-8 | 6.G.A.4 | names/draws prism and pyramid cross-sections; compares two slices | |
| `ccss-math.7.G.B.4` | `u.math.ccss.7-g-b-4` | 7.G.B.4 | 7 | geometry-6-8 | 6.G.A.1 | circle formulas in problems; wedge-rearrangement area derivation | |
| `ccss-math.7.G.B.5` | `u.math.ccss.7-g-b-5` | 7.G.B.5 | 7 | geometry-6-8 | 4.MD.C.7, 6.EE.B.7 | identifies angle pairs; equation for unknown angle checked against figure | |
| `ccss-math.7.SP.A.1` | `u.math.ccss.7-sp-a-1` | 7.SP.A.1 | 7 | statistics-probability-6-8 | 6.SP.A.1 | representativeness and random selection explained; bias spotted and fixed | |
| `ccss-math.7.SP.A.2` | `u.math.ccss.7-sp-a-2` | 7.SP.A.2 | 7 | statistics-probability-6-8 | 7.SP.A.1, 6.SP.B.5c | inference from sample statistic; multiple samples gauge estimate variation | |
| `ccss-math.7.SP.B.3` | `u.math.ccss.7-sp-b-3` | 7.SP.B.3 | 7 | statistics-probability-6-8 | 6.SP.B.5c | visual overlap described; center gap as multiple of MAD | |
| `ccss-math.7.SP.B.4` | `u.math.ccss.7-sp-b-4` | 7.SP.B.4 | 7 | statistics-probability-6-8 | 7.SP.B.3, 7.SP.A.2 | informal two-population comparison from samples, cautious wording | |
| `ccss-math.7.SP.C.5` | `u.math.ccss.7-sp-c-5` | 7.SP.C.5 | 7 | statistics-probability-6-8 | 3.NF.A.2b | probability on 0-1 scale; near-0 / near-1/2 / near-1 interpreted | |
| `ccss-math.7.SP.C.6` | `u.math.ccss.7-sp-c-6` | 7.SP.C.6 | 7 | statistics-probability-6-8 | 7.SP.C.5, 6.RP.A.3c | relative-frequency estimates settling over trials; approximate count predicted | |
| `ccss-math.7.SP.C.7a` | `u.math.ccss.7-sp-c-7`, `7a` | 7.SP.C.7a | 7 | statistics-probability-6-8 | 7.SP.C.5 | uniform model built; event probability from equal outcomes | carries umbrella jointly with 7b |
| `ccss-math.7.SP.C.7b` | `u.math.ccss.7-sp-c-7`, `7b` | 7.SP.C.7b | 7 | statistics-probability-6-8 | 7.SP.C.6, 7.SP.C.7a | data-based (non-uniform) model; predicted vs observed gap explained | carries umbrella jointly with 7a |
| `ccss-math.7.SP.C.8a` | `u.math.ccss.7-sp-c-8`, `8a` | 7.SP.C.8a | 7 | statistics-probability-6-8 | 7.SP.C.7a | compound probability as fraction of sample space | carries umbrella jointly with 8b |
| `ccss-math.7.SP.C.8b` | `u.math.ccss.7-sp-c-8`, `8b` | 7.SP.C.8b | 7 | statistics-probability-6-8 | 7.SP.C.8a | sample space via list/table/tree; matching outcomes picked | carries umbrella jointly with 8a |
| `ccss-math.7.SP.C.8c` | `u.math.ccss.7-sp-c-8c` | 7.SP.C.8c | 7 | statistics-probability-6-8 | 7.SP.C.8b, 7.SP.C.6 | designs simulation matching probabilities; estimates from generated frequencies | |

### Grade 8 (36 entries)

3 existing skills completed (annotation fields only), no parent rows;
33 unjoined entries covered by 28 new skills (8.G.A.1/1a/1b/1c share
one rigid-motions experiment lesson; the 8.EE.C.7 and 8.EE.C.8
umbrellas ride 7b and 8b), plus 1 scope-remainder skill from
adversarial review — 29 new draft skills in all.

#### Skills completed in `ccss-math-1-8` (annotation fields only)

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-math.8.EE.B.5` | `u.math.ccss.8-ee-b-5` | 8.EE.B.5 | 8 | expressions-equations | 7.RP.A.2, 5.G.A.1 | graphs proportional relationship, slope = unit rate; compares two representations | |
| `ccss-math.8.F.A.1` | `u.math.ccss.8-f-a-1` | 8.F.A.1 | 8 | functions-8 | 6.EE.B.5 | one-output-per-input test on rules/tables; explains why a one-input-two-outputs relation fails | **scope_conflict**: attested description is the one-output-per-input test only; the entry's graph-as-pairs sentence is the draft skill `ccss-math.8.F.A.1.graph` (both list the entry) |
| `ccss-math.8.G.B.7` | `u.math.ccss.8-g-b-7` | 8.G.B.7 | 8 | geometry-6-8 | 7.G.B.6 | theorem applied in 2D; 3D box diagonal with the right triangle identified | |

#### New draft skills — expansion graph `k12w1-math-k-8`

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-math.8.NS.A.1` | `u.math.ccss.8-ns-a-1` | 8.NS.A.1 | 8 | the-number-system | 7.NS.A.2d | rational vs irrational classification; repeating decimal -> fraction | |
| `ccss-math.8.NS.A.2` | `u.math.ccss.8-ns-a-2` | 8.NS.A.2 | 8 | the-number-system | 8.NS.A.1 | rational squeeze of sqrt 2 refined; compares/plots/estimates pi squared | |
| `ccss-math.8.EE.A.1` | `u.math.ccss.8-ee-a-1` | 8.EE.A.1 | 8 | expressions-equations | 6.EE.A.1, 7.NS.A.2a | integer-exponent properties applied; negative exponent as reciprocal | |
| `ccss-math.8.EE.A.2` | `u.math.ccss.8-ee-a-2` | 8.EE.A.2 | 8 | expressions-equations | 8.EE.A.1, 8.NS.A.1 | solves x^2 = p, x^3 = p with roots; small perfect roots; sqrt 2 irrational | |
| `ccss-math.8.EE.A.3` | `u.math.ccss.8-ee-a-3` | 8.EE.A.3 | 8 | expressions-equations | 8.EE.A.1, 5.NBT.A.2 | digit x power-of-10 estimates; how-many-times-larger comparisons | |
| `ccss-math.8.EE.A.4` | `u.math.ccss.8-ee-a-4` | 8.EE.A.4 | 8 | expressions-equations | 8.EE.A.3 | scientific-notation operations incl. mixed forms and E-notation; unit choice | |
| `ccss-math.8.EE.B.6` | `u.math.ccss.8-ee-b-6` | 8.EE.B.6 | 8 | expressions-equations | 8.G.A.4, 7.RP.A.2c | similar-triangles slope argument; derives y = mx and y = mx + b | |
| `ccss-math.8.EE.C.7a` | `u.math.ccss.8-ee-c-7a` | 8.EE.C.7a | 8 | expressions-equations | 7.EE.B.4a | reduces to x = a / a = a / a = b and names solution count; example per case | |
| `ccss-math.8.EE.C.7b` | `u.math.ccss.8-ee-c-7`, `7b` | 8.EE.C.7b | 8 | expressions-equations | 8.EE.C.7a, 7.EE.A.1 | solves with distribution and like-term collection; substitution check | carries umbrella 8.EE.C.7 |
| `ccss-math.8.EE.C.8a` | `u.math.ccss.8-ee-c-8a` | 8.EE.C.8a | 8 | expressions-equations | 8.EE.C.7b, 8.EE.B.6 | solution = intersection satisfying both; substitution verification | |
| `ccss-math.8.EE.C.8b` | `u.math.ccss.8-ee-c-8`, `8b` | 8.EE.C.8b | 8 | expressions-equations | 8.EE.C.8a | substitution/elimination solving; graphing estimate; no-solution by inspection | carries umbrella 8.EE.C.8 |
| `ccss-math.8.EE.C.8c` | `u.math.ccss.8-ee-c-8c` | 8.EE.C.8c | 8 | expressions-equations | 8.EE.C.8b | writes system from two-condition story; interprets solution pair | |
| `ccss-math.8.F.A.1.graph` | `u.math.ccss.8-f-a-1` | 8.F.A.1 | 8 | functions-8 | 6.EE.C.9 | reads output for an input (and input for an output) off a function's graph; plots a pair and explains the graph as the collection of pairs | scope-remainder of the attested `ccss-math.8.F.A.1` (see its scope_conflict flag) |
| `ccss-math.8.F.A.3` | `u.math.ccss.8-f-a-3` | 8.F.A.3 | 8 | functions-8 | 8.EE.B.6 | y = mx + b as linear with straight-line graph; nonlinear counterexample plotted | |
| `ccss-math.8.F.A.2` | `u.math.ccss.8-f-a-2` | 8.F.A.2 | 8 | functions-8 | 8.F.A.3 | compares rate/start across table vs equation vs graph; faster-growth claim backed | |
| `ccss-math.8.F.B.4` | `u.math.ccss.8-f-b-4` | 8.F.B.4 | 8 | functions-8 | 8.F.A.3, 7.RP.A.2c | rate and initial value from description/pairs/table/graph; model interpreted | |
| `ccss-math.8.F.B.5` | `u.math.ccss.8-f-b-5` | 8.F.B.5 | 8 | functions-8 | 8.F.A.3 | qualitative increase/decrease/linear description; sketch from verbal story | |
| `ccss-math.8.G.A.1` | `u.math.ccss.8-g-a-1`, `1a`, `1b`, `1c` | 8.G.A.1 | 8 | geometry-6-8 | 4.G.A.3 | rigid-motion experiments: segments keep length, angles keep measure, parallels stay parallel | one lesson honestly teaches umbrella + 1a + 1b + 1c |
| `ccss-math.8.G.A.2` | `u.math.ccss.8-g-a-2` | 8.G.A.2 | 8 | geometry-6-8 | 8.G.A.1 | names rigid sequence showing congruence; justifies non-congruence | |
| `ccss-math.8.G.A.3` | `u.math.ccss.8-g-a-3` | 8.G.A.3 | 8 | geometry-6-8 | 8.G.A.2, 6.NS.C.6b | coordinate effects of dilations/translations/rotations/reflections; applies and writes images | |
| `ccss-math.8.G.A.4` | `u.math.ccss.8-g-a-4` | 8.G.A.4 | 8 | geometry-6-8 | 8.G.A.3, 7.G.A.1 | similarity sequence incl. dilation; scale factor stated | |
| `ccss-math.8.G.A.5` | `u.math.ccss.8-g-a-5` | 8.G.A.5 | 8 | geometry-6-8 | 7.G.B.5, 8.G.A.4 | informal angle-sum/exterior-angle arguments; transversal angles; AA similarity | |
| `ccss-math.8.G.B.6` | `u.math.ccss.8-g-b-6` | 8.G.B.6 | 8 | geometry-6-8 | 8.G.A.5, 6.G.A.1 | explains a Pythagorean proof; converse proof applied as a right-triangle test | |
| `ccss-math.8.G.B.8` | `u.math.ccss.8-g-b-8` | 8.G.B.8 | 8 | geometry-6-8 | 8.G.B.6, 6.NS.C.8 | coordinate distance via constructed right triangle; route comparison | |
| `ccss-math.8.G.C.9` | `u.math.ccss.8-g-c-9` | 8.G.C.9 | 8 | geometry-6-8 | 7.G.B.4, 6.G.A.2 | cone/cylinder/sphere volume formulas in problems; related-solid comparison | |
| `ccss-math.8.SP.A.1` | `u.math.ccss.8-sp-a-1` | 8.SP.A.1 | 8 | statistics-probability-6-8 | 6.SP.B.4, 5.G.A.2 | constructs labeled scatter plot; clusters/outliers/association described | |
| `ccss-math.8.SP.A.2` | `u.math.ccss.8-sp-a-2` | 8.SP.A.2 | 8 | statistics-probability-6-8 | 8.SP.A.1 | informal fit line balanced; fit judged by closeness | |
| `ccss-math.8.SP.A.3` | `u.math.ccss.8-sp-a-3` | 8.SP.A.3 | 8 | statistics-probability-6-8 | 8.SP.A.2, 8.F.B.4 | predictions from model equation; slope/intercept in data units | |
| `ccss-math.8.SP.A.4` | `u.math.ccss.8-sp-a-4` | 8.SP.A.4 | 8 | statistics-probability-6-8 | 6.SP.A.1, 6.RP.A.3c | two-way frequency table built; relative frequencies read for association | |

### Open flags for the SME — grades 2-8

- **graph_local_entry_point** (6 completed skills: 2.G.A.1, 2.MD.A.1,
  3.NF.A.1, 5.G.A.1, 6.EE.B.5, 6.SP.B.5): these attested skills open
  their graph's strand with `entryPoint: true` because their true
  prerequisites live in the `k12w1-math-k-8` expansion graph, which the
  attested `ccss-math-1-8` graph cannot reference. The reverse also
  happens (new skills whose true prerequisite is attested): 2.MD.C.7
  (1.MD.B.3), 3.G.A.1 (2.G.A.1), 5.G.A.2 (5.G.A.1) chain onto honest
  in-graph alternatives instead, noted per row. No grade 2-8 NEW skill
  needed `entryPoint: true` — every one chains in-graph, so cross-grade
  progression is unbroken inside the expansion graph.
- **Fluency standards** (2.OA.B.2, 2.NBT.B.5, 3.OA.C.7, 3.NBT.A.2,
  4.NBT.B.4, 5.NBT.B.5, 6.NS.B.2, 6.NS.B.3): evidenced "from memory or
  an efficient strategy, at the learner's own pace" — no timed
  pressure. The attested 2.OA.B.2 description itself says "quickly";
  its evidence uses own-pace framing — an SME should confirm this
  reading (the description was not touched).
- **scope_conflict** (8 attested skills; each remainder is a draft
  skill, and both skills list the shared universe entry):
  - `ccss-math.2.G.A.1` (recognise-only) → draw-a-shape remainder in
    `ccss-math.2.G.A.1.draw`;
  - `ccss-math.2.MD.A.1` (measure with a given tool) → tool-selection
    remainder in `ccss-math.2.MD.A.1.tools`;
  - `ccss-math.3.MD.C.7` (find area by multiplying) → 7b's
    represent-products-as-rectangular-areas clause in
    `ccss-math.3.MD.C.7b.represent`;
  - `ccss-math.4.NF.B.3` (like-denominator computation) → the umbrella
    entry's decompose-into-unit-fractions claim in
    `ccss-math.4.NF.B.3b`;
  - `ccss-math.4.OA.A.3` (solve multi-step, whole-number answers) →
    letter-equation, remainder-interpretation and estimation-check
    remainder in `ccss-math.4.OA.A.3.modeling`;
  - `ccss-math.6.EE.B.5` (equations only) → inequality remainder in
    `ccss-math.6.EE.B.5.inequalities`;
  - `ccss-math.7.NS.A.1` (computation only) → the umbrella entry's
    represent-on-a-number-line claim in the existing draft skills
    `ccss-math.7.NS.A.1b`/`1c`, which now also list the umbrella;
  - `ccss-math.8.F.A.1` (one-output-per-input test) → graph-as-pairs
    remainder in `ccss-math.8.F.A.1.graph`.
- **Split umbrellas listed on two skills** (5.NBT.A.3 on 3a+3b,
  5.NF.B.7 on 7a+7b, 6.NS.C.7 on 7a+7c, 6.EE.A.2 on 2a+2c, 7.NS.A.1 on
  1b+1c (with the attested parent; see scope_conflict), 7.NS.A.2 on
  2a+2b, 7.EE.B.4 on 4a+4b, 7.SP.C.7 on 7a+7b, 7.SP.C.8 on 8a+8b): the
  umbrella's claim is the union of two lettered halves, so both halves
  list it rather than either half overclaiming alone.
- **Combined-letters lessons** (3.MD.C.5+5a+5b, 4.MD.C.5+5a+5b,
  5.MD.C.3+3a+3b, 5.NF.B.5+5a+5b, 6.SP.B.5a+5b as
  `ccss-math.6.SP.B.5.context`, 8.G.A.1+1a+1b+1c): each is one honest
  lesson; an SME wanting finer grain can split them without id
  conflicts (the lettered codes are unused as ids).
- **Variant-suffix ids** `ccss-math.6.SP.B.5.context`,
  `ccss-math.2.G.A.1.draw`, `ccss-math.2.MD.A.1.tools`,
  `ccss-math.3.MD.C.7b.represent`, `ccss-math.4.OA.A.3.modeling`,
  `ccss-math.6.EE.B.5.inequalities` and `ccss-math.8.F.A.1.graph`
  follow the `1.NBT.C.4.regrouping` precedent (no invented
  sub-letter).
- No uncoverable entries: all 268 grade 2-8 manifest entries are
  skill-layer complete; no framework code was invented (every
  frameworkRef is the manifest row's pre-verified code).

### Post-review fixes (adversarial pass, grades 2-8)

Evidence on attested skills trimmed to each description's scope, with
remainders moved to new draft variant skills per the scope_conflict
pattern (both skills list the shared entry; see the scope_conflict
flag list above):

- `ccss-math.2.G.A.1`: draw-a-shape evidence → `ccss-math.2.G.A.1.draw`.
- `ccss-math.2.MD.A.1`: tool-selection-plus-justification evidence →
  `ccss-math.2.MD.A.1.tools`.
- `ccss-math.3.MD.C.7`: represent-products-as-areas evidence (7b's
  second clause) → `ccss-math.3.MD.C.7b.represent`; the parent
  extension now claims 7b's first clause only.
- `ccss-math.4.OA.A.3`: letter-equation, remainder-interpretation and
  rounding-check evidence → `ccss-math.4.OA.A.3.modeling`.
- `ccss-math.6.EE.B.5`: inequality-testing evidence →
  `ccss-math.6.EE.B.5.inequalities`.
- `ccss-math.8.F.A.1`: graph-as-pairs evidence →
  `ccss-math.8.F.A.1.graph`.

Evidence trims without a new skill:

- `ccss-math.2.NBT.B.5`: evidence restated in the attested
  place-value-and-regrouping framing instead of re-importing the
  standard's full strategy menu (content range unchanged: any pair
  within 100).
- `ccss-math.6.SP.B.5`: choose-best-summary evidence dropped — that
  judgment is the separate draft skill `ccss-math.6.SP.B.5d` per the
  parent-standard table above.
- `ccss-math.7.NS.A.1`: number-line evidence removed (it overlapped
  the slice's own `7.NS.A.1b`/`1c` draft skills); computation-scope
  evidence kept, and 1b/1c now carry the umbrella entry.

Descriptor near-copies reworded (structure and verbs, per the
self-police rule): descriptions of `ccss-math.2.NBT.B.8`,
`ccss-math.6.NS.C.6c`, `ccss-math.3.G.A.2`, `ccss-math.3.OA.D.9`,
`ccss-math.6.NS.B.2` and `ccss-math.5.NF.B.6`; evidence statements of
`ccss-math.8.G.C.9`, `ccss-math.4.NF.B.4c`, `ccss-math.5.NBT.A.3a`,
`ccss-math.5.NBT.A.3b`, `ccss-math.8.EE.C.7b`, `ccss-math.7.NS.A.1a`,
`ccss-math.6.NS.B.4` and `ccss-math.5.NF.B.6`.

Coverage addition: `ccss-math.8.EE.A.4` gained an evidence statement
for addition and subtraction in scientific notation (regrouping to a
common power of ten) — the standard requires operations, not only
multiplication and division.
