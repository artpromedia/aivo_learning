# SME review sheet — engineering, grades 9-12 (K12-2 Wave 2)

**Everything on this sheet is DRAFT.** Provenance: `ai_drafted`. Reviewer:
`null`. Separate independent adversarial AI review is recorded below; human SME approval remains pending.
No attestation is added.

Source: `packages/skill-graphs/data/k12-universe/engineering.json`. Work order:
`docs/curriculum/k12-2/manifest-engineering-9-12.json`. I followed
`docs/curriculum/k12-2/CONVENTIONS.md`. Existing semantic fields and graph
metadata remain unchanged from the supplied `b8dede46` base.

## Scope and accounting

The slice contains **28 universe entries**. I authored **24 Aivo-native
draft skills** plus **3 narrow ETS scope remainders** in `k12w2-engineering-9-12`.
Aivo-native rows have no framework codes. No in-scope entry is marked uncoverable.
This work covers skill definitions; it does not claim assessment items or lessons
are complete. PreK entries are outside this slice and were not authored.

Four existing `.stem` skills receive annotation-only completions in
`ngss-engineering-design-6-12.ts`; the integrator separately completed the three
existing plain science HS ETS skills. Thus the sheet has 27 new rows and 7 existing
rows for 28 distinct engineering entries. The three paired entries are complete
only across their preserved narrow existing scope and explicit new remainder.

## Shared ETS decisions

The universe uses `NGSS`; the legacy high-school engineering and science ETS
skills use `NGSS-Engineering`. I verified the literal ETS code family manually.
This linkage does not change the manifest alias rules or any legacy framework
reference. Candidate suggestions alone never establish coverage.

Every shared ETS row explicitly links the matching engineering and science entry
IDs in sorted order. A scalar `subDomain` cannot express both subjects' different
canonical names. The owning graph's subject determines that scalar: existing
science rows retain `engineering-in-science`; engineering-owned rows use the
engineering entry's canonical tag. `cross_subject_coverage` and
`subdomain_namespace_conflict` disclose this exception for human overrule;
`legacy_framework_namespace` marks the high-school spelling mismatch.

Universe band pins are retained on new rows. Existing grades remain unchanged,
including grades 10–12 for some HS ETS skills even though their universe band is
pinned at grade 9. `existing_grade_placement` and `band_scope_sequence_pending`
make that sequencing decision explicit. The table grade column is
**universe grade / skill grade**. No grade-band pin is a pedagogical placement
approval.

| entry | preserved scope | new remainder |
|---|---|---|
| `HS-ETS1-1` | Defining qualitative and quantitative requirements for a global challenge. | None; the `.stem` completion stays within this scope. |
| `HS-ETS1-2` | Decomposing the challenge into engineering subproblems. | `ngss.HS-ETS1-2.integration` develops and recombines solutions with checked interfaces. |
| `HS-ETS1-3` | Evaluating stated criteria and impact. | `ngss.HS-ETS1-3.priorities` ranks criteria and examines cost, safety, reliability, appearance, social, cultural, and environmental tradeoffs. |
| `HS-ETS1-4` | Modeling design changes in a complex system. | `ngss.HS-ETS1-4.system-interactions` simulates effects within and between systems under several criteria and constraints. |

All three additions carry `scope_conflict`. Their grade-9 pin does not override
the external legacy learning sequence. This is one set of additions shared by
both subjects, not another full-copy ETS family. The integrator will independently
review this manual shared-code decision.

## Progression and access

New prerequisites are graph-local. Empty prerequisite lists are deliberate starts;
their comments retain the relevant external learning. No timing requirement tests
learner speed. Charge-curve elapsed time, waveform periods, and structural test
motion describe physical systems.

| skill | entry-point reason |
|---|---|
| `aivo.engineering.9.breadboard-from-schematic` | Graph-local high-school circuit start: safe meter connections and resistor-network reasoning are taught by aivo.engineering.6.use-multimeter and aivo.engineering.8.compute-equivalent-resistance in the separate K-8 expansion graph. |
| `aivo.engineering.9.rank-tensile-strength` | Graph-local high-school material-testing start: controlled load tests and model strength ratios are taught by aivo.engineering.5.graph-beam-sag and aivo.engineering.7.raise-strength-ratio in the K-8 expansion graph. |
| `aivo.engineering.9.resolve-member-forces` | Graph-local truss-analysis start: force diagrams are taught by aivo.engineering.8.sketch-beam-forces; right-triangle trigonometry and signed coordinates come from separate mathematics graphs. |
| `ngss.HS-ETS1-2.integration` | Graph-local design-integration start: prior problem definition and decomposition are taught in ngss.HS-ETS1-1.stem and ngss.HS-ETS1-2.stem in a separate legacy graph. Their grade placements are preserved; the universe band pin does not establish teaching order. |

K–2 work accepts pointing, matching, physical direction, signs, or AAC as
appropriate. Later communication tasks accept annotated diagrams, tables, text,
demonstrations, or AAC. Physical assistance can carry out a learner's indicated
placement or measurement without supplying the engineering decision. Classroom
circuits are teacher-checked low-voltage/current-limited systems; structure tests
use small models and explicit loading/stop conditions. These constraints belong
to the assessment setup and do not impose a speed or speaking test.

## Existing coordinated skills

| skill | universe entry | code | grade | sub-domain | prerequisites | evidence statements | flags |
|---|---|---|---|---|---|---|---|
| `ngss.HS-ETS1-2` | `u.engineering.ngss.hs-ets1-2`; `u.science.ngss.hs-ets1-2` | `HS-ETS1-2` | 9 / 10 | engineering-in-science | (none; existing deliberate start) | 1. For a supplied global design challenge, divides the challenge into smaller engineering questions and identifies what each part would need to accomplish, using an annotated diagram, text or AAC.; 2. Checks whether the listed subproblems together address the stated challenge and identifies a missing or overlapping part. | cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending, legacy_framework_namespace, existing_grade_placement, scope_conflict |
| `ngss.HS-ETS1-3` | `u.engineering.ngss.hs-ets1-3`; `u.science.ngss.hs-ets1-3` | `HS-ETS1-3` | 9 / 11 | engineering-in-science | `ngss.HS-ETS1-2` | 1. Using supplied results for a proposed solution, evaluates its cost, safety, reliability and environmental impact against the stated requirements, marking evidence for each judgment.; 2. Identifies a limit in the evaluation when a required measurement or impact estimate is unavailable, using text, an annotated table, sign or AAC. | cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending, legacy_framework_namespace, existing_grade_placement, scope_conflict |
| `ngss.HS-ETS1-4` | `u.engineering.ngss.hs-ets1-4`; `u.science.ngss.hs-ets1-4` | `HS-ETS1-4` | 9 / 12 | engineering-in-science | `ngss.HS-ETS1-3` | 1. Sets up or interprets a computer simulation of a stated complex system, changes a design feature and records the modeled outcome under controlled input conditions.; 2. Compares the modeled result with the intended design goal and identifies one limitation or assumption of the simulation through an annotated display, text or AAC. | cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending, legacy_framework_namespace, existing_grade_placement, scope_conflict |
| `ngss.HS-ETS1-1.stem` | `u.engineering.ngss.hs-ets1-1`; `u.science.ngss.hs-ets1-1` | `HS-ETS1-1` | 9 / 9 | defining-problems | `ngss.MS-ETS1-1` | 1. Uses supplied evidence about a major global challenge and affected people's needs to distinguish the desired outcomes from resource, scientific, or operational limits.; 2. Records qualitative and numerical success conditions and constraints with a source or stated rationale for each, using a design brief, annotated table, or AAC-supported representation. | cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending, legacy_framework_namespace |
| `ngss.HS-ETS1-2.stem` | `u.engineering.ngss.hs-ets1-2`; `u.science.ngss.hs-ets1-2` | `HS-ETS1-2` | 9 / 10 | developing-solutions | `ngss.HS-ETS1-1.stem` | 1. Represents a major global challenge as a set of smaller engineering tasks with a defined purpose for each part.; 2. Checks the decomposition against the original challenge, marks dependencies or overlaps between the parts, and refines a boundary where needed to ensure all necessary work is assigned. | cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending, legacy_framework_namespace, existing_grade_placement, scope_conflict |
| `ngss.HS-ETS1-3.stem` | `u.engineering.ngss.hs-ets1-3`; `u.science.ngss.hs-ets1-3` | `HS-ETS1-3` | 9 / 11 | testing-optimizing | `ngss.HS-ETS1-2.stem` | 1. Uses supplied measurements and contextual evidence to judge a proposed solution against stated cost, safety, reliability, appearance, and impact criteria.; 2. Records a supported judgment for each criterion and distinguishes an unresolved question from a demonstrated strength or weakness through an annotated table, text, signs, or AAC. | cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending, legacy_framework_namespace, existing_grade_placement, scope_conflict |
| `ngss.HS-ETS1-4.stem` | `u.engineering.ngss.hs-ets1-4`; `u.science.ngss.hs-ets1-4` | `HS-ETS1-4` | 9 / 12 | developing-solutions | `ngss.HS-ETS1-3.stem`, `ngss.MS-ETS1-4` | 1. Sets up or adapts a computer model of a complex system, states its relevant assumptions, and records a baseline response.; 2. Changes a design feature while holding the other chosen inputs consistent, compares the simulated response with the baseline, and identifies a limit on what the model can establish. | cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending, legacy_framework_namespace, existing_grade_placement, scope_conflict |

## New draft skills

| skill | universe entry | code | grade | sub-domain | prerequisites | evidence statements | flags |
|---|---|---|---|---|---|---|---|
| `aivo.engineering.9.breadboard-from-schematic` | `u.engineering.aivo.circuits.9.breadboard-from-schematic` | `Aivo scope; no code` | 9 / 9 | circuits | (none; deliberate entry point) | 1. Maps the schematic's labeled nodes to a multi-component breadboard layout, including supply rails, polarity-sensitive parts, and any split rail connections.; 2. With power disconnected, checks every intended node and likely unintended bridge using the diagram and an appropriate continuity method, then records a verified connection checklist before supervised power-up. | graph_local_entry_point, sme_accuracy |
| `aivo.engineering.9.check-power-ratings` | `u.engineering.aivo.circuits.9.check-power-ratings` | `Aivo scope; no code` | 9 / 9 | circuits | `aivo.engineering.9.breadboard-from-schematic` | 1. Labels the expected voltage and current at each component for the stated operating case and computes its electrical power using a formula appropriate to that component and signal.; 2. Compares the calculated demands with supplied data-sheet limits and the stated derating or thermal assumptions, changing an unsuitable part or operating condition before the checked circuit is energized. | sme_accuracy |
| `aivo.engineering.9.graph-capacitor-charge` | `u.engineering.aivo.circuits.9.graph-capacitor-charge` | `Aivo scope; no code` | 9 / 9 | circuits | `aivo.engineering.9.breadboard-from-schematic`, `aivo.engineering.9.check-power-ratings` | 1. Connects a correctly oriented, rated capacitor through a known resistor in a teacher-checked low-voltage circuit and collects capacitor-voltage readings against elapsed device time.; 2. Plots the readings with units, identifies the early and later charging behavior and approached supply level, then returns the capacitor to a verified discharged state by the approved procedure. | sme_accuracy |
| `aivo.engineering.9.rank-tensile-strength` | `u.engineering.aivo.structures.9.rank-tensile-strength` | `Aivo scope; no code` | 9 / 9 | structures | (none; deliberate entry point) | 1. Prepares paper, plastic and cloth specimens with verified dimensions, orientation and a stated nominal cross-sectional-area convention, then uses a guarded classroom grip and force-scale arrangement to record each specimen’s failure force.; 2. Calculates nominal engineering tensile stress at failure from force and the verified area for every specimen and ranks the tested samples on that basis; separately records breaking force and explains how grip damage, weave, thickness uncertainty or direction limits generalizing the ranking. | graph_local_entry_point, sme_accuracy |
| `aivo.engineering.9.resolve-member-forces` | `u.engineering.aivo.structures.9.resolve-member-forces` | `Aivo scope; no code` | 9 / 9 | structures | (none; deliberate entry point) | 1. Labels a truss-force vector, its reference angle, axes, magnitude, and units, then uses trigonometric ratios with a consistent sign convention to calculate both components.; 2. Recombines the components to check the original magnitude and direction and uses the component arrows to account for the force's effect at the chosen joint. | graph_local_entry_point |
| `aivo.engineering.9.size-roof-truss` | `u.engineering.aivo.structures.9.size-roof-truss` | `Aivo scope; no code` | 9 / 9 | structures | `aivo.engineering.9.resolve-member-forces`, `aivo.engineering.9.rank-tensile-strength` | 1. Uses the supplied span, load case, material table, and stated connection assumptions to select a truss arrangement and estimate suitable member dimensions with a documented calculation or lookup.; 2. Builds the classroom model to those dimensions, checks its span and connections, and tests the specified small load while recording departures from the prediction. | sme_accuracy |
| `ngss.HS-ETS1-2.integration` | `u.engineering.ngss.hs-ets1-2`; `u.science.ngss.hs-ets1-2` | `HS-ETS1-2` | 9 / 9 | developing-solutions | (none; deliberate entry point) | 1. Uses an existing decomposition of a complex real-world challenge, relevant scientific principles and learner-generated test evidence to develop a proposal for each necessary subproblem, identifying shared inputs, outputs and constraints.; 2. Combines the proposals into a coherent design, checks the interfaces against the overall challenge, and revises any conflicting connection using a diagram, model, structured text, or AAC-supported design record. | scope_conflict, cross_subject_coverage, subdomain_namespace_conflict, graph_local_entry_point, band_scope_sequence_pending |
| `ngss.HS-ETS1-3.priorities` | `u.engineering.ngss.hs-ets1-3`; `u.science.ngss.hs-ets1-3` | `HS-ETS1-3` | 9 / 9 | testing-optimizing | `ngss.HS-ETS1-2.integration` | 1. Uses scientific knowledge and learner-generated test evidence to compare a complex real-world solution’s cost, safety, reliability, appearance and social, cultural and environmental consequences, marking uncertain or missing evidence.; 2. Ranks the criteria for identified stakeholder needs, evaluates the supported tradeoffs, and tests how a plausible change in priorities would affect the decision through a decision table, annotated analysis, or AAC-supported explanation. | scope_conflict, cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending |
| `ngss.HS-ETS1-4.system-interactions` | `u.engineering.ngss.hs-ets1-4`; `u.science.ngss.hs-ets1-4` | `HS-ETS1-4` | 9 / 9 | developing-solutions | `ngss.HS-ETS1-2.integration`, `ngss.HS-ETS1-3.priorities` | 1. Constructs or adapts a computer simulation for a complex real-world problem, represents at least two interacting systems and their internal relationships, and specifies several criteria and constraints with measurable outputs.; 2. Runs contrasting solution scenarios, uses the results to account for effects within and between the systems, and judges the proposal against the stated requirements while identifying a model assumption that limits the conclusion. | scope_conflict, cross_subject_coverage, subdomain_namespace_conflict, band_scope_sequence_pending |
| `aivo.engineering.10.apply-kirchhoff-laws` | `u.engineering.aivo.circuits.10.apply-kirchhoff-laws` | `Aivo scope; no code` | 10 / 10 | circuits | `aivo.engineering.9.breadboard-from-schematic`, `aivo.engineering.9.check-power-ratings` | 1. Assigns branch-current directions and loop traversal signs in a supplied two-loop circuit, writes independent junction and loop equations, and solves for the requested electrical quantities.; 2. Measures the relevant branch currents and voltage differences in an approved low-voltage build, compares the results with the equations, and accounts for tolerances or sign errors without altering recorded readings. | sme_accuracy |
| `aivo.engineering.10.solve-resistor-networks` | `u.engineering.aivo.circuits.10.solve-resistor-networks` | `Aivo scope; no code` | 10 / 10 | circuits | `aivo.engineering.10.apply-kirchhoff-laws` | 1. Marks valid series and parallel groups, calculates the equivalent resistance, and expands the solution to a complete table of resistor currents and voltage drops for the stated supply.; 2. Verifies the table through correctly connected measurements on the approved circuit and checks shared-node voltage and current-sum relationships to locate any discrepancy. | — |
| `aivo.engineering.10.transistor-as-switch` | `u.engineering.aivo.circuits.10.transistor-as-switch` | `Aivo scope; no code` | 10 / 10 | circuits | `aivo.engineering.9.check-power-ratings`, `aivo.engineering.10.solve-resistor-networks` | 1. Uses supplied data sheets to select or verify a transistor, its control components, and a low-voltage load circuit with adequate current and power limits, including a suitable flyback path for an inductive load.; 2. Builds the teacher-checked circuit, applies both control states, and records the load response and relevant control/load readings to verify switching without exceeding the documented limits. | sme_accuracy |
| `aivo.engineering.10.apply-safety-factor` | `u.engineering.aivo.structures.10.apply-safety-factor` | `Aivo scope; no code` | 10 / 10 | structures | `aivo.engineering.9.size-roof-truss`, `aivo.engineering.9.rank-tensile-strength` | 1. Lists the classroom footbridge model's dead and imposed load assumptions, defines the governing load and failure criterion, and uses a capacity-to-design-demand ratio of at least two in sizing the model.; 2. Documents the dimensions, joints, and supporting evidence for the chosen capacity, then performs the approved model test and explains any limit on the claimed factor through calculations, diagrams, text, or AAC. | sme_accuracy |
| `aivo.engineering.10.compute-column-stress` | `u.engineering.aivo.structures.10.compute-column-stress` | `Aivo scope; no code` | 10 / 10 | structures | `aivo.engineering.9.rank-tensile-strength`, `aivo.engineering.9.size-roof-truss` | 1. Measures a model column's cross-sectional area, records a centered axial load, and calculates average compressive stress with consistent force and area units.; 2. During a controlled loading test, records the failure load and observed mode, computes the corresponding average stress, and distinguishes material crushing from buckling or connection failure. | sme_accuracy |
| `aivo.engineering.10.method-of-joints` | `u.engineering.aivo.structures.10.method-of-joints` | `Aivo scope; no code` | 10 / 10 | structures | `aivo.engineering.9.resolve-member-forces`, `aivo.engineering.9.size-roof-truss` | 1. For a supplied stable, statically determinate pin-jointed truss with loads applied at joints, calculates support reactions and writes horizontal and vertical balance equations at a solvable sequence of joints.; 2. Finds every member force, interprets its sign as tension or compression under the chosen convention, and checks both global equilibrium and the expected behavior of the matching low-load model. | sme_accuracy |
| `aivo.engineering.11.read-scope-waveform` | `u.engineering.aivo.circuits.11.read-scope-waveform` | `Aivo scope; no code` | 11 / 11 | circuits | `aivo.engineering.10.apply-kirchhoff-laws` | 1. On a teacher-approved low-voltage signal source, selects a suitable probe, attenuation, reference connection, and display scales, then obtains a stable oscilloscope trace.; 2. Reads a clearly defined amplitude and period from the calibrated axes or cursors, calculates frequency as the reciprocal period, and records units and the measurement convention. | sme_accuracy |
| `aivo.engineering.11.simulate-then-build` | `u.engineering.aivo.circuits.11.simulate-then-build` | `Aivo scope; no code` | 11 / 11 | circuits | `aivo.engineering.10.solve-resistor-networks`, `aivo.engineering.11.read-scope-waveform` | 1. Records a circuit simulation and predicted node voltages before building the corresponding approved circuit, declaring the comparison tolerance from component and instrument information.; 2. Collects the same quantities from the build, investigates differences through documented component, source, loading, or model assumptions, and presents a reconciled comparison within the justified tolerance without changing the original observations. | sme_accuracy |
| `aivo.engineering.11.verify-gate-truth-tables` | `u.engineering.aivo.circuits.11.verify-gate-truth-tables` | `Aivo scope; no code` | 11 / 11 | circuits | `aivo.engineering.10.transistor-as-switch` | 1. Assembles teacher-checked AND, OR, and NOT circuits from suitable ICs or transistor stages, using documented supply levels, defined inputs, and compatible output loads.; 2. Applies every binary input combination, measures or reliably indicates each output, and records complete truth tables that are compared with the intended logical operations. | sme_accuracy |
| `aivo.engineering.11.draw-moment-diagrams` | `u.engineering.aivo.structures.11.draw-moment-diagrams` | `Aivo scope; no code` | 11 / 11 | structures | `aivo.engineering.10.method-of-joints`, `aivo.engineering.10.compute-column-stress` | 1. Finds the support reactions for a specified simply supported beam and constructs consistent shear-force and bending-moment diagrams with load locations, signs, values, and units.; 2. Uses the moment diagram and a stated section-capacity assumption to predict a likely bending-failure location, then checks the model or supplied test data and identifies any competing shear, buckling, or connection limit. | sme_accuracy |
| `aivo.engineering.11.estimate-environment-loads` | `u.engineering.aivo.structures.11.estimate-environment-loads` | `Aivo scope; no code` | 11 / 11 | structures | `aivo.engineering.10.apply-safety-factor`, `aivo.engineering.11.draw-moment-diagrams` | 1. Uses instructor-verified, code-style classroom tables to select wind and snow loading for a clearly stated scenario, recording units, exposed or tributary areas, and the provided combination rule.; 2. Converts those loads into member demands, selects model member sizes from the supplied capacity method, and shows how a changed weather or geometry assumption affects the choice. | sme_accuracy |
| `aivo.engineering.11.simulate-bridge-designs` | `u.engineering.aivo.structures.11.simulate-bridge-designs` | `Aivo scope; no code` | 11 / 11 | structures | `aivo.engineering.10.method-of-joints`, `aivo.engineering.11.draw-moment-diagrams` | 1. Builds two verified structural-software or spreadsheet models with the same loading, support conditions, material assumptions, and declared comparison measures.; 2. Checks reactions or a simple hand-computable case for model plausibility, then compares member demand or deflection outputs and attributes supported differences to the design change while retaining the model limits. | sme_accuracy |
| `aivo.engineering.12.capstone-electronic-device` | `u.engineering.aivo.circuits.12.capstone-electronic-device` | `Aivo scope; no code` | 12 / 12 | circuits | `aivo.engineering.11.simulate-then-build`, `aivo.engineering.11.verify-gate-truth-tables` | 1. Defines an accessible use case and testable requirements, selects a sensing stage, decision rule, and output driver, and documents the complete schematic, component limits, and expected behavior.; 2. Builds the approved prototype and tests contrasting inputs, records the resulting decisions and output actions, and supplies a reproducible account of the construction, tests, and any remaining limitation. | sme_accuracy |
| `aivo.engineering.12.debug-systematically` | `u.engineering.aivo.circuits.12.debug-systematically` | `Aivo scope; no code` | 12 / 12 | circuits | `aivo.engineering.11.read-scope-waveform`, `aivo.engineering.11.simulate-then-build` | 1. For a teacher-prepared faulty circuit, records plausible causes and selects discriminating meter and oscilloscope checks, using approved reference nodes, ranges, and power-off rewiring steps.; 2. Logs each predicted and observed result, uses the sequence to identify the fault, makes an authorized correction, and repeats the relevant functional checks to verify that the intended behavior is restored. | sme_accuracy |
| `aivo.engineering.12.program-microcontroller-io` | `u.engineering.aivo.circuits.12.program-microcontroller-io` | `Aivo scope; no code` | 12 / 12 | circuits | `aivo.engineering.11.verify-gate-truth-tables`, `aivo.engineering.10.transistor-as-switch` | 1. Writes and documents a program that reads a specified sensor, applies a stated decision or control rule, and drives a compatible output through an appropriate interface.; 2. Provides a pin-labeled wiring diagram, component and I/O limits, and commented code, then tests several input conditions and verifies that the measured output behavior follows the documented rule. | sme_accuracy |
| `aivo.engineering.12.capstone-structure-build` | `u.engineering.aivo.structures.12.capstone-structure-build` | `Aivo scope; no code` | 12 / 12 | structures | `aivo.engineering.11.simulate-bridge-designs`, `aivo.engineering.11.estimate-environment-loads` | 1. Turns a written brief into measurable targets and constraints, develops drawings and material choices, and completes an appropriate load and member analysis before building the classroom structure.; 2. Documents construction details and changes, performs a controlled load test against the original targets, and relates the observed behavior to the analysis in a complete design record. | sme_accuracy |
| `aivo.engineering.12.defend-design-review` | `u.engineering.aivo.structures.12.defend-design-review` | `Aivo scope; no code` | 12 / 12 | structures | `aivo.engineering.12.capstone-structure-build` | 1. Organizes calculations, drawings, assumptions, and test data into an accessible design-review record and answers targeted questions through text, annotated visuals, demonstration, signs, or AAC.; 2. Selects a substantive critique supported by the evidence, revises the affected design or analysis, and shows with an updated calculation or test how the revision addresses that concern. | — |
| `aivo.engineering.12.optimize-weight-strength` | `u.engineering.aivo.structures.12.optimize-weight-strength` | `Aivo scope; no code` | 12 / 12 | structures | `aivo.engineering.12.capstone-structure-build`, `aivo.engineering.12.defend-design-review` | 1. Defines a fixed required strength and common test criterion, records the baseline model weight and qualifying load performance, and proposes changes expected to remove unnecessary material.; 2. Compares successive tested iterations using the same requirements, records each weight-capacity tradeoff, and presents the lightest qualifying design found with a documented improvement over the baseline. | sme_accuracy |

## Accuracy and scope notes

| skill | review note |
|---|---|
| `aivo.engineering.9.breadboard-from-schematic` | The approved low-voltage kit, current limit, component ratings, and meter method remain part of the classroom setup; continuity checks must account for component behavior. |
| `aivo.engineering.9.check-power-ratings` | Use component-specific ratings and operating assumptions. Electrical input power, dissipated heat, and a device's useful output are not automatically interchangeable. |
| `aivo.engineering.9.graph-capacitor-charge` | Elapsed time measures circuit response, never learner speed. Choose a time constant compatible with the instrument sampling rate and use an approved discharge resistor, not a direct short. |
| `aivo.engineering.9.rank-tensile-strength` | Breaking force alone is not tensile strength. The source shorthand requires this explicit distinction; irregular cloth sections and grip failures may support only a specimen comparison. |
| `aivo.engineering.9.size-roof-truss` | This is a classroom structural model. Tables, connection capacity, load assumptions, and any scale limitations require SME verification and do not authorize an occupied roof design. |
| `ngss.HS-ETS1-2.integration` | Existing ngss.HS-ETS1-2.stem and the plain science counterpart decompose a challenge; they do not by themselves teach designing and recombining the solutions. This grade-9-pinned remainder covers only that missing scope. Both subject entry IDs are deliberate; the scalar subDomain follows the owning engineering graph. |
| `ngss.HS-ETS1-3.priorities` | Existing HS-ETS1-3 descriptions evaluate familiar criteria and impact but do not explicitly teach ranking criteria or the full social, cultural, and environmental tradeoff scope. This addition supplies that decision process while preserving legacy wording, grade placement, and evidence scope; both subject entry IDs are intentional. |
| `ngss.HS-ETS1-4.system-interactions` | Existing HS-ETS1-4.stem models a complex system responding to changes; the missing scope is interactions within and between systems under multiple criteria and constraints. This addition is limited to that scope and explicitly references both subject entries; a simulation result is not proof of real-world success. |
| `aivo.engineering.10.apply-kirchhoff-laws` | Use a circuit and instruments suited to a lumped, steady-state model; distinguish an assumed negative current from a failed physical measurement. |
| `aivo.engineering.10.transistor-as-switch` | A motor cannot be connected directly to an arbitrary logic output. The chosen transistor technology determines the drive arrangement; inductive energy needs an appropriate protective path. |
| `aivo.engineering.10.apply-safety-factor` | State what capacity and demand mean and whether failure, proof load, or a material model establishes capacity. This simplified factor is not a construction-code compliance claim. |
| `aivo.engineering.10.compute-column-stress` | Force divided by area gives average axial stress under the stated assumptions. A slender column can buckle below material compressive strength; the failure load must not be mislabeled as a material constant. |
| `aivo.engineering.10.method-of-joints` | The method assumes idealized joints and two-force members. Loads between joints, bending connections, or an indeterminate structure need a different or extended model. |
| `aivo.engineering.11.read-scope-waveform` | Ordinary ground-referenced scope clips must only connect to the approved reference node; protective earth is never defeated. Amplitude must be labeled as peak, peak-to-peak, or another explicitly defined measure. |
| `aivo.engineering.11.simulate-then-build` | Reconciliation may require correcting wiring or model assumptions and repeating measurements. A tolerance cannot be enlarged after the fact solely to erase disagreement. |
| `aivo.engineering.11.verify-gate-truth-tables` | Use device-specific logic thresholds and avoid floating inputs. A measured analog voltage is classified using the documented logic range rather than an invented universal threshold. |
| `aivo.engineering.11.draw-moment-diagrams` | The maximum bending moment does not alone prove the actual failure site. The source's failure prediction is qualified by material, section, and competing failure modes. |
| `aivo.engineering.11.estimate-environment-loads` | Tables and combinations must be supplied and identified, not invented or presented as current law. This is a classroom model exercise, not engineering approval for a real shelter. |
| `aivo.engineering.11.simulate-bridge-designs` | Software output is evidence only after the load path, units, restraints, and modeling assumptions have been checked. Identical external loads do not make every other design feature comparable automatically. |
| `aivo.engineering.12.capstone-electronic-device` | The capstone remains within a teacher-approved low-voltage operating envelope. A successful demonstration does not establish suitability for a safety-critical deployment. |
| `aivo.engineering.12.debug-systematically` | Faults are intentionally prepared within equipment and component limits; neither a live household circuit nor an unknown high-energy device is an appropriate assessment fixture. |
| `aivo.engineering.12.program-microcontroller-io` | GPIO voltage and current limits, sensor ranges, and output-driver needs are device-specific; motors and other larger loads require suitable external stages. |
| `aivo.engineering.12.capstone-structure-build` | Model scale, joint behavior, loading procedure, and stopping criteria require classroom specification; evidence does not certify a full-size occupied structure. |
| `aivo.engineering.12.optimize-weight-strength` | The result is the best qualifying design among the tested alternatives, not a proof of a global optimum. |

`sme_accuracy` marks tasks whose component choices, physical assumptions,
instrument setup, load model, or failure interpretation need subject-specialist
verification. It is not a claim of an already completed human review. Source
shortcuts such as “tensile strength” from a strip-breaking force or a predicted
beam-failure point are qualified explicitly in the corresponding rows.

Primary-source checks used for those qualifications:

- [OpenStax, Simple Machines](https://openstax.org/books/college-physics-2e/pages/9-5-simple-machines): force ratios and the stated ideal lever/pulley assumptions support the distinction between geometric and measured advantage.
- [OpenStax, Stress, Strain, and Elastic Modulus](https://openstax.org/books/university-physics-volume-1/pages/12-3-stress-strain-and-elastic-modulus): stress depends on force and cross-sectional area; specimen breaking force alone cannot establish a material tensile-strength ranking.
- [MIT OpenCourseWare, Mechanics and Materials II, column-buckling lab](https://ocw.mit.edu/courses/2-002-mechanics-and-materials-ii-spring-2004/9aebe9fc6669d928aa716a5033cc9c9f_lab_1_s04.pdf): buckling depends on stiffness, geometry, effective length, and restraint, which limits an area-only strength inference.
- [Analog Devices, LED Circuit Designs](https://www.analog.com/en/resources/technical-articles/guide-to-led-circuit-designs-and-led-basics-operation.html): the series-resistor calculation uses supply voltage, LED forward voltage, and chosen current; the draft requires component-specific limits and verification.
- [Tektronix, ABCs of Probes](https://download.tek.com/document/02_ABCs-of-Probes-Primer.pdf): probe-reference and instrument-grounding constraints qualify the oscilloscope tasks.
- [Texas Instruments, De-energizing Inductive Loads](https://www.ti.com/document-viewer/lit/html/snvaa45): switched inductive energy needs a suitable protective path; the draft requires the selected circuit and component limits to be checked.

These references check narrow scientific or instrument assumptions; they do not
attest the grade placements, whole curriculum, or classroom equipment selection.

## Verification status

Author verification completed against the written source:

- `corepack pnpm --filter @aivo/skill-graphs build`: passed.
- `corepack pnpm --filter @aivo/skill-graphs test`: all 14 tests passed.
- `validateGraph` reports no issues for either new graph or the annotated legacy
  engineering graph. New prerequisites remain local, with no forward-grade edges.
- The source recount covers 79/79 K–8 and 28/28 HS engineering entry IDs. It checks
  every linked skill for the required label, summary, evidence, sub-domain, and
  prerequisite or entry-point fields. This is a source recount; the integrator's
  refreshed exported-catalogue coverage has not yet been reported for engineering.
- The 96 new rows have 192 evidence statements, two per row. A source comparison
  found no normalized-ID collision with the supplied base catalogue and confirmed
  source grades, exact tags, sorted refs, and empty refs for all 93 Aivo-native rows.
- Only four `.stem` skills changed in the legacy engineering file. All graph
  metadata and protected skill fields compare equal to the supplied base after
  the permitted annotation fields are excluded.
- Every existing and new SME evidence cell matches its source field. The new
  descriptions and evidence were checked for source-shaped wording; the longest
  contiguous descriptor match is the seven-token fixed material allowance
  “twenty straws and one meter of tape,” retained as a task requirement, not a
  copied skill sentence. That lexical screen is supporting evidence, not an
  independent originality judgment.

Separate independent adversarial AI review is recorded below; human SME approval remains pending.
No human sign-off, reviewer identity, attestation, or run URL is fabricated.

## Independent adversarial review and post-review fixes

Reviewer: integration agent `/root`, independent of authoring agent `/root/manifest_wave2`. This is AI review, not human SME clearance; human reviewer metadata remains `null` and both new graphs remain `draft`. The reviewer read all 96 new descriptions and 192 evidence statements against every linked source entry, plus the ten shared K–8 and seven existing HS ETS records. The checks addressed scope, originality, graph-local prerequisites, controlled comparisons, mathematical quantities, circuit assumptions, accessible response paths and the coordinated code/sub-domain exceptions.

| Finding | Severity | Resolution |
|---|---|---|
| E-HS-1 | block | The new ETS1-2/3 remainders did not explicitly require scientific principles and learner-generated evidence. Both now name that basis while retaining their distinct solution-integration and prioritized-tradeoff purposes. |
| E-HS-2 | block | Tensile ranking could stop at breaking force when cross-sectional area was unavailable. The task now supplies a verified nominal-area convention and requires nominal engineering stress for every specimen, separately reporting force and limits on generalization. |

All findings listed here are fixed in source and in the affected row-level evidence cells. The shared science sheet also receives the changed ETS remainder evidence, and the Wave 1 science sheet records the two narrow existing-evidence improvements. No unresolved independent-review block remains. The manual dual-subject mapping preserves both universe IDs, exact legacy framework references, scalar tags of the owning graph and protected metadata; the disclosed namespace, grade and partial-scope decisions still require human overrule.

The reviewer checked the official NGSS [HS-ETS1-2](https://www.nextgenscience.org/pe/hs-ets1-2-engineering-design), [HS-ETS1-3](https://www.nextgenscience.org/pe/hs-ets1-3-engineering-design) and [HS-ETS1-4](https://www.nextgenscience.org/pe/hs-ets1-4-engineering-design) pages for the scientific-evidence and interacting-systems requirements. The LED sizing revision follows the voltage/current relation and variability discussed in [Analog Devices’ component guidance](https://www.analog.com/en/resources/technical-articles/guide-to-led-circuit-designs-and-led-basics-operation.html); current chosen-part data sheets remain mandatory for item materials.


### Independent full-file lexical check

All 27 new descriptions and their evidence statements were screened against
all 4,445 universe descriptors after the independent fixes. No description shares
a contiguous seven-token sequence with any descriptor. The maximum linked-source
alphanumeric-token sequence ratio is 0.364. No evidence statement shares a contiguous seven-token sequence with any universe descriptor.
This lexical check supplements the full scope and accuracy review above; human
SME approval remains pending and reviewer stays `null`.

## Integrated skill-layer result

The final regenerated catalogue and coverage report show **complete 28 of 28 universe entries** at the skill layer for this slice. The coordinated consumer rebuild, checks, and remaining CI-only verification are recorded in [the Wave 2 closeout](wave2-closeout.md). This result does not establish item or lesson completeness, human SME approval, or production readiness.
