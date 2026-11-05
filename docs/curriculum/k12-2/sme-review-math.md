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
