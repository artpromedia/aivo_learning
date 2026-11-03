# P5 patterns — Spark science 9–12

P5 scenes use the optional `SceneSpec.scienceActivity` field. The browser and
native client receive bounded stimulus data only; correctness, tolerances,
choice keys, and expected values remain server-held. Every submit is a raw
learner interaction snapshot evaluated by the existing `values`, `range`, or
`choice` scorer.

## Shared state and delivery contract

| Field | Contract |
| --- | --- |
| Purpose | Guided, deterministic science inquiry with authored evidence and learner-controlled models. |
| Domain / band / standards | Spark science; content band `9-12`; scene skills use the listed NGSS HS identifiers and catalogue gaps are in `skill-gaps.md`. |
| Lesson phases | Orient to the question → inspect evidence/model → manipulate or enter a prediction → submit → revise with server-authorized support. |
| States | Empty, in-progress, submitted-pending, correct, incorrect-with-hint-ladder, offline/unverified, unavailable, reduced-motion, and low-stimulation are preserved by the host rail and pattern. |
| Functioning variants | `STANDARD`: authored controls. `SUPPORTED`: one unlocked control at a time plus a worked example. `LOW_VERBAL`: concise labels and choice controls before free-entry controls where the pattern supports that order. `NON_VERBAL`: scan-next/select controls and a partner note; web focuses/highlights and activates DOM controls, native scans and activates registered native buttons. `PRE_SYMBOLIC`: localized fallback; routing to P-CHOICE/P-SORT is an authoring responsibility. |
| Response modes | Existing scene-answer kinds only: `values`, `range`, and `choice`. No client-side verdict or new answer kind. |
| Scoring mode | Deterministic server-side scoring against `SceneSpec.answer`; no response is accepted based on an animation or display model. |
| Deterministic answer contract | The client submits typed/selected/placed values as entered. `correctSceneResponse(scene)` is the contract oracle; the stored answer remains authoritative. |
| Screen-reader description | A polite live region describes current learner selections or quantities and their units. Scilab `describe()` reports every model output and unit; structured formulas have a plain spoken fallback. |
| Register differences | Both g68 and g912 preserve all data and answer shapes. g68 uses larger targets, spacing, and explanatory labels; g912 uses denser layout and discipline-specific wording. |

The support rail owns pending, server verdict, hints, offline/unverified,
unavailable, and retry states. A wrong attempt never clears work. Reduced-motion
simulations have no transition classes and advance only on an explicit learner
action. Low-stimulation layouts use token colors, restrained borders, no
decorative motion, and no color-only status.

## Pattern cards

### ScilabActivity — simulation lab

1. **Purpose:** adjust model inputs, inspect state, and compare recorded trials.
2. **Domain / band / skills:** Chemistry, biology, physics, and Earth/space;
   `9-12`; the scene's authored NGSS HS skill ID.
3. **Lesson phases:** choose model → adjust one or more inputs → step/run trial
   → compare notebook/chart → predict/measure.
4. **States:** shared states; trial notebook is bounded by `trialsMax`, reset
   clears only local trial history, and locked inputs are announced held constant.
5. **Functioning variants:** shared variants; PRE_SYMBOLIC fallback is explicit.
   SUPPORTED unlocks one input at a time.
6. **Response modes:** `values` submits chosen input settings; `range` submits
   the learner-entered measured quantity and unit-normalized value.
7. **Scoring mode:** server-side stored `values`/`range`; model display is not a
   grader.
8. **Deterministic answer contract:** model `evaluate`, `step`, and `describe`
   are deterministic; answer values are copied from learner state, never from
   authored forces or the rendered output.
9. **Screen-reader description:** localized `model.describe(state, lexicon)`
   output and trial rows are announced politely.
10. **Register differences:** shared register rules; g68 shows fewer controls
    per row, g912 retains full model input density.

### AtomBuilder — isotope and ion construction

1. **Purpose:** build proton, neutron, and electron counts; inspect shells,
   isotope notation, mass, and charge.
2. **Domain / band / skills:** chemistry; `9-12`; scene skill ID.
3. **Lesson phases:** inspect nucleus → adjust p/n/e → compare shell pattern →
   submit counts.
4. **States:** shared states; shells fill 2-8-8-18 and the live description
   changes with each count.
5. **Functioning variants:** shared variants; PRE_SYMBOLIC uses cause-and-effect
   P-CHOICE/P-SORT instead.
6. **Response modes:** `values` `{p,n,e}`.
7. **Scoring mode:** server-side exact integer counts.
8. **Deterministic answer contract:** submit the current learner-edited counts;
   element, isotope, and charge are descriptive derivations only.
9. **Screen-reader description:** localized element name, proton/neutron/
   electron totals, mass number, charge, and shell occupancy.
10. **Register differences:** shared register rules; formula and isotope
    notation stay LTR.

### PeriodicTable — trends and element selection

1. **Purpose:** navigate the full Z=1–36 table and compare radius,
   electronegativity, or ionization energy.
2. **Domain / band / skills:** chemistry; `9-12`; scene skill ID.
3. **Lesson phases:** choose trend → navigate period/group → inspect element
   detail/table → select.
4. **States:** shared states; the web grid supports 2-D arrow navigation and
   Home/End. Native presents period rows with left/right/up/down/Home/End
   accessibility actions. Both show selected detail and a table alternative.
5. **Functioning variants:** shared variants; no truncated one-element
   PRE_SYMBOLIC table.
6. **Response modes:** `choice` containing atomic number.
7. **Scoring mode:** server-side stored choice.
8. **Deterministic answer contract:** selected Z is submitted; trend values
   only describe the evidence.
9. **Screen-reader description:** localized name, symbol, Z, period, group,
   trend, value, and unit.
10. **Register differences:** shared register rules; all 36 cells remain
    reachable at both registers.

### BondingBuilder — Lewis structure and molecular shape

1. **Purpose:** vary central-atom bonding/lone-pair domains and inspect Lewis
   and VSEPR projections.
2. **Domain / band / skills:** chemistry; `9-12`; scene skill ID.
3. **Lesson phases:** inspect formula → adjust domains → inspect structure,
   shape, angle, and valence tally → submit.
4. **States:** shared states; web and native draw central/ligand connections
   and lone-pair dots; native alternates solid and dashed connections. Shape
   and angle are also given as text.
5. **Functioning variants:** shared variants; SUPPORTED exposes one unlocked
   domain at a time.
6. **Response modes:** `values` `{bonding,lone}`.
7. **Scoring mode:** server-side integer values.
8. **Deterministic answer contract:** submit learner-selected domain counts;
   derived geometry is descriptive.
9. **Screen-reader description:** central atom, ligand identities, bond/lone
   pair counts, shape name, and ideal angle.
10. **Register differences:** shared register rules; notation stays LTR.

### EquationBalancer — equation and mass conservation

1. **Purpose:** set coefficients and compare atom totals across both sides.
2. **Domain / band / skills:** chemistry; `9-12`; scene skill ID.
3. **Lesson phases:** inspect formulae → set coefficients → compare per-element
   and mass bars → submit.
4. **States:** shared states; equation is LTR and per-element atom-count bars
   include numeric totals and a text balanced/not-balanced state.
5. **Functioning variants:** shared variants; LOW_VERBAL presents coefficient
   steppers before explanatory copy.
6. **Response modes:** `values` `{c0…cN}` in authored term order.
7. **Scoring mode:** server-side stored coefficients.
8. **Deterministic answer contract:** submit the coefficient controls as set;
   atom/mass summaries do not change the response.
9. **Screen-reader description:** equation, coefficient values, atom counts,
   and conservation status.
10. **Register differences:** shared register rules; chemical formulae remain
    LTR in RTL.

### ConversionChain — stoichiometry

1. **Purpose:** construct a factor-label chain and convert the final quantity.
2. **Domain / band / skills:** chemistry; `9-12`; scene skill ID.
3. **Lesson phases:** inspect starting quantity → append/flip factors → remove
   last factor if needed → inspect cancellations → enter final value and unit.
4. **States:** shared states; chain is visible and editable; no calculated
   answer is revealed before entry.
5. **Functioning variants:** shared variants; choices are tap-tap and keyboard
   operable.
6. **Response modes:** `range` containing the entered target-unit quantity.
7. **Scoring mode:** server-side tolerance after canonical unit conversion.
8. **Deterministic answer contract:** submit final learner-entered quantity,
   never the starting quantity.
9. **Screen-reader description:** starting and target units, factor order, and
   which units cancel.
10. **Register differences:** shared register rules; unit symbols and formulae
    remain LTR.

### GeneticsActivity — Punnett, pedigree, and codon chain

1. **Purpose:** model inheritance, read a pedigree, or transcribe DNA to mRNA
   and amino acids.
2. **Domain / band / skills:** biology; `9-12`; scene skill ID.
3. **Lesson phases:** inspect parents/family/template → fill cells, select mode,
   or build mRNA → inspect chart/tallies → submit.
4. **States:** shared states; Punnett cells are individually accessible and
   fillable; pedigree has an SVG chart and text relationship list; codon
   choices are shown for each learner-built mRNA codon.
5. **Functioning variants:** shared variants; PRE_SYMBOLIC uses cause-and-effect
   cards outside this pattern.
6. **Response modes:** Punnett `values` counts; pedigree `choice`; codon
   `values` `aa0…aaN` from the canonical 20 amino acids plus stop.
7. **Scoring mode:** server-side stored values or choice.
8. **Deterministic answer contract:** Punnett counts derive from learner-filled
   cells; codon response follows learner-built mRNA and selected amino acids.
9. **Screen-reader description:** full parent cross, affected/carrier states
   and relationships, or DNA/mRNA/codon/amino-acid sequence.
10. **Register differences:** shared register rules; codon and formula strings
    stay LTR.

### FreeBodyDiagram — vectors and force components

1. **Purpose:** edit a force diagram and state net force components or
   acceleration.
2. **Domain / band / skills:** physics; `9-12`; scene skill ID.
3. **Lesson phases:** inspect/add/remove force vectors → enter net components →
   submit.
4. **States:** shared states; vectors use direction/magnitude labels and
   pattern-based arrows.
5. **Functioning variants:** shared variants; no drag-only interaction.
6. **Response modes:** `values` `{netX,netY}` or authored acceleration fields.
7. **Scoring mode:** server-side values.
8. **Deterministic answer contract:** net values are entered by the learner.
   The client must never compute a submitted answer from authored forces.
9. **Screen-reader description:** every force label, magnitude, direction,
   mass, and learner-entered net components.
10. **Register differences:** shared register rules; numerical components
    remain LTR.

### DataClaim — data and CER

1. **Purpose:** read authored observations, choose a claim, and identify
   supporting evidence.
2. **Domain / band / skills:** Biology, chemistry, physics, Earth/space, and
   environmental science; `9-12`; scene skill ID.
3. **Lesson phases:** inspect table/chart → select evidence → select claim →
   optionally explain reasoning → submit.
4. **States:** shared states; table, linked chart, selected row, and polite
   summary remain available.
5. **Functioning variants:** shared variants; claim/evidence choices do not
   require drag.
6. **Response modes:** `values` `{claim,evidence}`; reasoning is unscored.
7. **Scoring mode:** server-side indexes.
8. **Deterministic answer contract:** submit the learner-selected claim and row.
9. **Screen-reader description:** column names/units, all rows, claim text, and
   selected evidence.
10. **Register differences:** shared register rules; complete data remains
    available in both registers.

## Scilab model-family cards

Every model uses the ten fields above; the family-specific intent and output
description are listed here. The model switch exposes every id in this table.

### Chemistry models

1. **Purpose:** gas laws, reaction rates, equilibrium, titration, and solution
   concentration.
2. **Domain / band / skills:** chemistry; `9-12`; scenes use their NGSS HS
   skill IDs.
3. **Lesson phases:** adjust variables → run a trial → compare outputs.
4. **States:** shared states; input units and held-constant values are visible.
5. **Functioning variants:** shared variants.
6. **Response modes:** `values` settings or `range` measurement.
7. **Scoring mode:** deterministic server scorer.
8. **Deterministic answer contract:** model outputs are descriptive; only the
   stored answer determines correctness.
9. **Screen-reader description:** localized inputs/units and all output values.
10. **Register differences:** shared register rules.
   Models: `ideal-gas`, `reaction-rate`, `equilibrium-shift`, `titration`,
   `solution-concentration`.

### Biology models

1. **Purpose:** diffusion, population, selection, photosynthesis/respiration,
   homeostasis, and trophic energy.
2. **Domain / band / skills:** biology; `9-12`; scenes use NGSS HS skill IDs.
3. **Lesson phases:** adjust → step → compare trial history.
4. **States:** shared states; history is bounded and resettable.
5. **Functioning variants:** shared variants.
6. **Response modes:** `values` or `range`.
7. **Scoring mode:** deterministic server scorer.
8. **Deterministic answer contract:** learner settings/measurements are
   submitted as entered.
9. **Screen-reader description:** localized state/output values, including
   units.
10. **Register differences:** shared register rules.
   Models: `diffusion`, `logistic-population`, `selection`,
   `photosynthesis-respiration`, `homeostasis`, `energy-pyramid`.

### Physics models

1. **Purpose:** motion, projectile paths, energy, collisions, circuits, waves,
   fields, and nuclear change.
2. **Domain / band / skills:** physics; `9-12`; scenes use NGSS HS skill IDs.
3. **Lesson phases:** change model inputs → step/run → inspect graph or
   schematic → compare.
4. **States:** shared states; trajectory/circuit/wave visuals have text
   equivalents and no required animation.
5. **Functioning variants:** shared variants.
6. **Response modes:** `values` or `range`.
7. **Scoring mode:** deterministic server scorer.
8. **Deterministic answer contract:** no client-side output is submitted as a
   verdict.
9. **Screen-reader description:** model `describe` output plus units.
10. **Register differences:** shared register rules.
   Models: `motion`, `projectile`, `energy-conservation`, `collision-1d`,
   `circuit`, `wave`, `coulomb-field`, `nuclear-decay`.

### Earth and space models

1. **Purpose:** climate balance, carbon reservoirs, orbital period, stellar
   evolution, and plate spreading.
2. **Domain / band / skills:** Earth/space and environmental science; `9-12`;
   scenes use NGSS HS skill IDs.
3. **Lesson phases:** adjust → run trial → inspect graph/state description.
4. **States:** shared states; notebook is bounded by each scene's limit.
5. **Functioning variants:** shared variants.
6. **Response modes:** `values` or `range`.
7. **Scoring mode:** deterministic server scorer.
8. **Deterministic answer contract:** submit learner-entered inputs or
   measurements only.
9. **Screen-reader description:** every output key is localized and announced.
10. **Register differences:** shared register rules.
   Models: `climate-energy-balance`, `carbon-cycle`, `orbit`,
   `stellar-lifecycle`, `plate-spreading`.

## PRE_SYMBOLIC routing

PRE_SYMBOLIC learners are not shown a truncated periodic table or simulation.
The localized fallback explains that these learners are served by P-CHOICE and
P-SORT cause-and-effect activities. The host renders that fallback for an
explicit PRE_SYMBOLIC presentation level; authors remain responsible for
selecting the developmentally appropriate pattern.
