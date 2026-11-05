# K12-3 draft item bank

The first tranche covers Grade 4 math. All v3 records have provenance
`ai_drafted` and reviewer `null`. The bank is an authoring input for human
review. Import, calibration and runtime delivery require separate decisions.

## Grade 4 math

| Slice | Skills | Evidence statements | Draft items |
|---|---:|---:|---:|
| Geometry and measurement | 10 | 21 | 63 |
| Place value and operations in base ten | 6 | 12 | 36 |
| Fractions and decimals | 12 | 23 | 69 |
| Operations and algebraic thinking | 6 | 14 | 42 |
| Total | 34 | 70 | 210 |

The item layer is complete for 37 Grade 4 math universe entries. Each
statement has an easier, on-level and harder item. The tranche contains 20
multiple-choice items and 190 constructed-response items with scoring
criteria. The latter elicit work such as drawing an angle, building a model,
or explaining a regrouping step. They require an import and scoring path that
supports those responses before delivery.

An independent check re-solved the items in all four slices. Revisions made
rectangle and angle stimuli executable, clarified number-line and area-model
directions, checked comparison referents and remainder contexts, and tightened
fraction equivalence, conversion and regrouping criteria. The full corpus
check compares the new stems with both legacy banks. Human review is pending.

## Work order

`item-work-order.json` lists the current catalogue evidence and all 18,663
v3 slots. The first tranche fills 210, leaving 18,453 open. The work order
also lists 27 K–12 universe entries blocked at the skill layer. PreK and
ADULT rows fall outside this K–12 work order.

An item key has the form `k12.v3.<skillId>.e<index>.<difficulty>`. The
evidence index is zero-based. The three allowed difficulty labels are
`easier`, `on_level` and `harder`. Use the exact canonical skill ID, subject
and grade from the catalogue. Difficulty changes the support, reasoning or
transfer demanded by the task. Provide four distinct choices with one key,
or an exemplar with observable criteria for a constructed response.

`legacy-triage.json` records the 229 unmapped legacy IDs at the Wave 2
baseline. Three Grade 4 aliases were mapped after checking code, grade and
content. The remaining 226 are open, including the Grade 4 decimal alias
whose only item includes thousandths. Legacy associations grant no v3 slot
credit. The legacy bank import path is governed separately by D-11.

From the repository root, regenerate after edits in this order.

```sh
node scripts/curriculum/build-skill-crosswalk.mjs
node scripts/curriculum/k12-quality-check.mjs
node scripts/curriculum/k12-coverage-report.mjs
node scripts/curriculum/k12-3-item-work-order.mjs
node scripts/curriculum/build-skill-crosswalk.mjs --check --ratchet
node scripts/curriculum/k12-coverage-report.mjs --check --ratchet
node scripts/curriculum/k12-3-item-work-order.mjs --check
```
