# K12-3 draft item bank

The draft bank covers math from Kindergarten through Grade 8. All v3 records
have provenance `ai_drafted` and reviewer `null`. Independent item checks
support authoring coverage. Import, calibration and runtime delivery require
separate decisions.

## K–8 math

| Grade | Universe entries | Skills | Evidence statements | Draft items |
|---|---:|---:|---:|---:|
| K | 25 | 24 | 46 | 138 |
| 1 | 24 | 24 | 47 | 141 |
| 2 | 28 | 30 | 60 | 180 |
| 3 | 37 | 33 | 66 | 198 |
| 4 | 37 | 34 | 70 | 210 |
| 5 | 40 | 32 | 64 | 192 |
| 6 | 47 | 43 | 85 | 255 |
| 7 | 43 | 37 | 72 | 216 |
| 8 | 36 | 32 | 66 | 198 |
| Total | 317 | 289 | 576 | 1,728 |

The draft item layer is complete for the 317 K–8 math universe entries.
Each statement has an easier, on-level and harder item. The bank contains
75 multiple-choice items and 1,653 constructed-response items. Constructed
responses elicit work such as drawing an angle, building a model, or explaining
a regrouping step. They require an import and scoring path that supports those
responses before delivery.

Independent checks re-solved the items and examined task scope and difficulty
in each grade. Revisions specified shape materials and graph scales, aligned
rounding and regrouping prompts with their rubrics, and made the assumptions
for compound probability explicit. The full corpus check compares stems
within v3 and against both legacy banks.

## Work order

`item-work-order.json` lists the current catalogue evidence and all 18,663
v3 slots. The K–8 math tranche fills 1,728, leaving 16,935 open. The work order
also lists 27 K–12 universe entries blocked at the skill layer. PreK and
ADULT rows fall outside this K–12 work order.

An item key has the form `k12.v3.<skillId>.e<index>.<difficulty>`. The
evidence index is zero-based. The three allowed difficulty labels are
`easier`, `on_level` and `harder`. Use the exact canonical skill ID, subject
and grade from the catalogue. Difficulty changes the support, reasoning or
transfer demanded by the task. Provide four distinct choices with one key,
or an exemplar with observable criteria for a constructed response.

`legacy-triage.json` records the 229 unmapped legacy IDs at the Wave 2
baseline. Twenty math aliases were mapped after checking code, grade and
content. The remaining 209 are open, including the Grade 4 decimal alias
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
