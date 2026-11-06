import type { SkillGraph } from "../types.js";

/**
 * K12-2 Wave 2, Engineering, grades 9-12.
 * Provenance: ai_drafted. Reviewer: null. Human SME review is pending.
 * Original descriptions and evidence; Aivo-native entries carry no framework code.
 * Prerequisites are graph-local; documented starts retain external prior learning.
 */
export const k12w2Engineering9To12: SkillGraph = {
  id: "k12w2-engineering-9-12",
  title: "Engineering: K12-2 Wave 2, grades 9-12",
  version: "0.1.0",
  status: "draft",
  source: "K12-2 Wave 2 — authored against data/k12-universe/engineering.json; ai_drafted, reviewer null",
  framework: "NGSS-Engineering",
  subject: "stem_engineering",
  gradeBand: "9",
  skills: [
    // ---- Universe grade 9 ----
    // The approved low-voltage kit, current limit, component ratings, and meter method remain part
    // of the classroom setup; continuity checks must account for component behavior.
    {
      id: "aivo.engineering.9.breadboard-from-schematic",
      title: "Turn a connection diagram into a checked circuit",
      description: "I can translate an electronic diagram into a physical layout whose connections I can account for.",
      subject: "stem_engineering",
      gradeBand: "9",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.9.breadboard-from-schematic"],
      evidenceStatements: [
        "Maps the schematic's labeled nodes to a multi-component breadboard layout, including supply rails, polarity-sensitive parts, and any split rail connections.",
        "With power disconnected, checks every intended node and likely unintended bridge using the diagram and an appropriate continuity method, then records a verified connection checklist before supervised power-up.",
      ],
      // Graph-local high-school circuit start: safe meter connections and resistor-network
      // reasoning are taught by aivo.engineering.6.use-multimeter and aivo.engineering.8.compute-
      // equivalent-resistance in the separate K-8 expansion graph.
      entryPoint: true,
    },
    // Use component-specific ratings and operating assumptions. Electrical input power, dissipated
    // heat, and a device's useful output are not automatically interchangeable.
    {
      id: "aivo.engineering.9.check-power-ratings",
      title: "Verify the operating demands of each component",
      description: "I can use predicted electrical loads and component data to decide whether a proposed circuit is ready for power.",
      subject: "stem_engineering",
      gradeBand: "9",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.9.breadboard-from-schematic"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.9.check-power-ratings"],
      evidenceStatements: [
        "Labels the expected voltage and current at each component for the stated operating case and computes its electrical power using a formula appropriate to that component and signal.",
        "Compares the calculated demands with supplied data-sheet limits and the stated derating or thermal assumptions, changing an unsuitable part or operating condition before the checked circuit is energized.",
      ],
    },
    // Elapsed time measures circuit response, never learner speed. Choose a time constant
    // compatible with the instrument sampling rate and use an approved discharge resistor, not a
    // direct short.
    {
      id: "aivo.engineering.9.graph-capacitor-charge",
      title: "Capture the voltage history of a charging capacitor",
      description: "I can use a record of voltage readings to describe how stored charge builds in a simple circuit.",
      subject: "stem_engineering",
      gradeBand: "9",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.9.breadboard-from-schematic", "aivo.engineering.9.check-power-ratings"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.9.graph-capacitor-charge"],
      evidenceStatements: [
        "Connects a correctly oriented, rated capacitor through a known resistor in a teacher-checked low-voltage circuit and collects capacitor-voltage readings against elapsed device time.",
        "Plots the readings with units, identifies the early and later charging behavior and approached supply level, then returns the capacitor to a verified discharged state by the approved procedure.",
      ],
    },
    // Breaking force alone is not tensile strength. The source shorthand requires this explicit
    // distinction; irregular cloth sections and grip failures may support only a specimen
    // comparison.
    {
      id: "aivo.engineering.9.rank-tensile-strength",
      title: "Distinguish a strip's breaking force from material strength",
      description: "I can compare pulled material samples while accounting for the dimensions that affect their breaking load.",
      subject: "stem_engineering",
      gradeBand: "9",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.9.rank-tensile-strength"],
      evidenceStatements: [
        "Prepares paper, plastic and cloth specimens with verified dimensions, orientation and a stated nominal cross-sectional-area convention, then uses a guarded classroom grip and force-scale arrangement to record each specimen’s failure force.",
        "Calculates nominal engineering tensile stress at failure from force and the verified area for every specimen and ranks the tested samples on that basis; separately records breaking force and explains how grip damage, weave, thickness uncertainty or direction limits generalizing the ranking.",
      ],
      // Graph-local high-school material-testing start: controlled load tests and model strength
      // ratios are taught by aivo.engineering.5.graph-beam-sag and aivo.engineering.7.raise-
      // strength-ratio in the K-8 expansion graph.
      entryPoint: true,
    },
    {
      id: "aivo.engineering.9.resolve-member-forces",
      title: "Resolve a sloping force into coordinate directions",
      description: "I can represent one angled structural force with horizontal and vertical contributions that reconstruct it.",
      subject: "stem_engineering",
      gradeBand: "9",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.9.resolve-member-forces"],
      evidenceStatements: [
        "Labels a truss-force vector, its reference angle, axes, magnitude, and units, then uses trigonometric ratios with a consistent sign convention to calculate both components.",
        "Recombines the components to check the original magnitude and direction and uses the component arrows to account for the force's effect at the chosen joint.",
      ],
      // Graph-local truss-analysis start: force diagrams are taught by aivo.engineering.8.sketch-
      // beam-forces; right-triangle trigonometry and signed coordinates come from separate
      // mathematics graphs.
      entryPoint: true,
    },
    // This is a classroom structural model. Tables, connection capacity, load assumptions, and any
    // scale limitations require SME verification and do not authorize an occupied roof design.
    {
      id: "aivo.engineering.9.size-roof-truss",
      title: "Choose member sizes for a model roof frame",
      description: "I can turn a span and load brief into a model roof frame with a justified choice of member sizes.",
      subject: "stem_engineering",
      gradeBand: "9",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.9.resolve-member-forces", "aivo.engineering.9.rank-tensile-strength"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.9.size-roof-truss"],
      evidenceStatements: [
        "Uses the supplied span, load case, material table, and stated connection assumptions to select a truss arrangement and estimate suitable member dimensions with a documented calculation or lookup.",
        "Builds the classroom model to those dimensions, checks its span and connections, and tests the specified small load while recording departures from the prediction.",
      ],
    },
    // Existing ngss.HS-ETS1-2.stem and the plain science counterpart decompose a challenge; they
    // do not by themselves teach designing and recombining the solutions. This grade-9-pinned
    // remainder covers only that missing scope. Both subject entry IDs are deliberate; the scalar
    // subDomain follows the owning engineering graph.
    {
      id: "ngss.HS-ETS1-2.integration",
      title: "Connect subproblem solutions into a coherent design",
      description: "I can turn the parts of a difficult engineering challenge into a working proposal with compatible connections.",
      subject: "stem_engineering",
      gradeBand: "9",
      frameworkRefs: [{ framework: "NGSS", code: "HS-ETS1-2" }],
      prerequisites: [],
      subDomain: "developing-solutions",
      universeRefs: ["u.engineering.ngss.hs-ets1-2", "u.science.ngss.hs-ets1-2"],
      evidenceStatements: [
        "Uses an existing decomposition of a complex real-world challenge, relevant scientific principles and learner-generated test evidence to develop a proposal for each necessary subproblem, identifying shared inputs, outputs and constraints.",
        "Combines the proposals into a coherent design, checks the interfaces against the overall challenge, and revises any conflicting connection using a diagram, model, structured text, or AAC-supported design record.",
      ],
      // Graph-local design-integration start: prior problem definition and decomposition are
      // taught in ngss.HS-ETS1-1.stem and ngss.HS-ETS1-2.stem in a separate legacy graph. Their
      // grade placements are preserved; the universe band pin does not establish teaching order.
      entryPoint: true,
    },
    // Existing HS-ETS1-3 descriptions evaluate familiar criteria and impact but do not explicitly
    // teach ranking criteria or the full social, cultural, and environmental tradeoff scope. This
    // addition supplies that decision process while preserving legacy wording, grade placement,
    // and evidence scope; both subject entry IDs are intentional.
    {
      id: "ngss.HS-ETS1-3.priorities",
      title: "Weigh competing priorities in a design decision",
      description: "I can justify a design decision by showing how different priorities change which tradeoffs are acceptable.",
      subject: "stem_engineering",
      gradeBand: "9",
      frameworkRefs: [{ framework: "NGSS", code: "HS-ETS1-3" }],
      prerequisites: ["ngss.HS-ETS1-2.integration"],
      subDomain: "testing-optimizing",
      universeRefs: ["u.engineering.ngss.hs-ets1-3", "u.science.ngss.hs-ets1-3"],
      evidenceStatements: [
        "Uses scientific knowledge and learner-generated test evidence to compare a complex real-world solution’s cost, safety, reliability, appearance and social, cultural and environmental consequences, marking uncertain or missing evidence.",
        "Ranks the criteria for identified stakeholder needs, evaluates the supported tradeoffs, and tests how a plausible change in priorities would affect the decision through a decision table, annotated analysis, or AAC-supported explanation.",
      ],
    },
    // Existing HS-ETS1-4.stem models a complex system responding to changes; the missing scope is
    // interactions within and between systems under multiple criteria and constraints. This
    // addition is limited to that scope and explicitly references both subject entries; a
    // simulation result is not proof of real-world success.
    {
      id: "ngss.HS-ETS1-4.system-interactions",
      title: "Test a proposal across connected systems",
      description: "I can test a proposed fix in a computational model that links interacting systems and tracks competing requirements.",
      subject: "stem_engineering",
      gradeBand: "9",
      frameworkRefs: [{ framework: "NGSS", code: "HS-ETS1-4" }],
      prerequisites: ["ngss.HS-ETS1-2.integration", "ngss.HS-ETS1-3.priorities"],
      subDomain: "developing-solutions",
      universeRefs: ["u.engineering.ngss.hs-ets1-4", "u.science.ngss.hs-ets1-4"],
      evidenceStatements: [
        "Constructs or adapts a computer simulation for a complex real-world problem, represents at least two interacting systems and their internal relationships, and specifies several criteria and constraints with measurable outputs.",
        "Runs contrasting solution scenarios, uses the results to account for effects within and between the systems, and judges the proposal against the stated requirements while identifying a model assumption that limits the conclusion.",
      ],
    },
    // ---- Universe grade 10 ----
    // Use a circuit and instruments suited to a lumped, steady-state model; distinguish an assumed
    // negative current from a failed physical measurement.
    {
      id: "aivo.engineering.10.apply-kirchhoff-laws",
      title: "Check a two-loop circuit through balance equations",
      description: "I can account for charge flow and voltage changes in a circuit with two loops.",
      subject: "stem_engineering",
      gradeBand: "10",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.9.breadboard-from-schematic", "aivo.engineering.9.check-power-ratings"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.10.apply-kirchhoff-laws"],
      evidenceStatements: [
        "Assigns branch-current directions and loop traversal signs in a supplied two-loop circuit, writes independent junction and loop equations, and solves for the requested electrical quantities.",
        "Measures the relevant branch currents and voltage differences in an approved low-voltage build, compares the results with the equations, and accounts for tolerances or sign errors without altering recorded readings.",
      ],
    },
    {
      id: "aivo.engineering.10.solve-resistor-networks",
      title: "Recover each branch value from a resistor network",
      description: "I can reduce a resistor network and then work backward to predict every branch's electrical behavior.",
      subject: "stem_engineering",
      gradeBand: "10",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.10.apply-kirchhoff-laws"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.10.solve-resistor-networks"],
      evidenceStatements: [
        "Marks valid series and parallel groups, calculates the equivalent resistance, and expands the solution to a complete table of resistor currents and voltage drops for the stated supply.",
        "Verifies the table through correctly connected measurements on the approved circuit and checks shared-node voltage and current-sum relationships to locate any discrepancy.",
      ],
    },
    // A motor cannot be connected directly to an arbitrary logic output. The chosen transistor
    // technology determines the drive arrangement; inductive energy needs an appropriate
    // protective path.
    {
      id: "aivo.engineering.10.transistor-as-switch",
      title: "Separate a control signal from a load current",
      description: "I can make a low-power signal operate a larger load through a suitable switching stage.",
      subject: "stem_engineering",
      gradeBand: "10",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.9.check-power-ratings", "aivo.engineering.10.solve-resistor-networks"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.10.transistor-as-switch"],
      evidenceStatements: [
        "Uses supplied data sheets to select or verify a transistor, its control components, and a low-voltage load circuit with adequate current and power limits, including a suitable flyback path for an inductive load.",
        "Builds the teacher-checked circuit, applies both control states, and records the load response and relevant control/load readings to verify switching without exceeding the documented limits.",
      ],
    },
    // State what capacity and demand mean and whether failure, proof load, or a material model
    // establishes capacity. This simplified factor is not a construction-code compliance claim.
    {
      id: "aivo.engineering.10.apply-safety-factor",
      title: "Provide a stated margin in a footbridge model",
      description: "I can design a model bridge with a documented reserve above the load it is intended to carry.",
      subject: "stem_engineering",
      gradeBand: "10",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.9.size-roof-truss", "aivo.engineering.9.rank-tensile-strength"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.10.apply-safety-factor"],
      evidenceStatements: [
        "Lists the classroom footbridge model's dead and imposed load assumptions, defines the governing load and failure criterion, and uses a capacity-to-design-demand ratio of at least two in sizing the model.",
        "Documents the dimensions, joints, and supporting evidence for the chosen capacity, then performs the approved model test and explains any limit on the claimed factor through calculations, diagrams, text, or AAC.",
      ],
    },
    // Force divided by area gives average axial stress under the stated assumptions. A slender
    // column can buckle below material compressive strength; the failure load must not be
    // mislabeled as a material constant.
    {
      id: "aivo.engineering.10.compute-column-stress",
      title: "Relate axial loading to stress and failure mode",
      description: "I can compare a column's calculated average stress with what actually limits its load.",
      subject: "stem_engineering",
      gradeBand: "10",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.9.rank-tensile-strength", "aivo.engineering.9.size-roof-truss"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.10.compute-column-stress"],
      evidenceStatements: [
        "Measures a model column's cross-sectional area, records a centered axial load, and calculates average compressive stress with consistent force and area units.",
        "During a controlled loading test, records the failure load and observed mode, computes the corresponding average stress, and distinguishes material crushing from buckling or connection failure.",
      ],
    },
    // The method assumes idealized joints and two-force members. Loads between joints, bending
    // connections, or an indeterminate structure need a different or extended model.
    {
      id: "aivo.engineering.10.method-of-joints",
      title: "Balance a truss one connection at a time",
      description: "I can solve the forces in a small truss by keeping each connection in equilibrium.",
      subject: "stem_engineering",
      gradeBand: "10",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.9.resolve-member-forces", "aivo.engineering.9.size-roof-truss"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.10.method-of-joints"],
      evidenceStatements: [
        "For a supplied stable, statically determinate pin-jointed truss with loads applied at joints, calculates support reactions and writes horizontal and vertical balance equations at a solvable sequence of joints.",
        "Finds every member force, interprets its sign as tension or compression under the chosen convention, and checks both global equilibrium and the expected behavior of the matching low-load model.",
      ],
    },
    // ---- Universe grade 11 ----
    // Ordinary ground-referenced scope clips must only connect to the approved reference node;
    // protective earth is never defeated. Amplitude must be labeled as peak, peak-to-peak, or
    // another explicitly defined measure.
    {
      id: "aivo.engineering.11.read-scope-waveform",
      title: "Interpret a measured repeating electrical signal",
      description: "I can recover a signal's size and repetition rate from its displayed trace.",
      subject: "stem_engineering",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.10.apply-kirchhoff-laws"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.11.read-scope-waveform"],
      evidenceStatements: [
        "On a teacher-approved low-voltage signal source, selects a suitable probe, attenuation, reference connection, and display scales, then obtains a stable oscilloscope trace.",
        "Reads a clearly defined amplitude and period from the calibrated axes or cursors, calculates frequency as the reciprocal period, and records units and the measurement convention.",
      ],
    },
    // Reconciliation may require correcting wiring or model assumptions and repeating
    // measurements. A tolerance cannot be enlarged after the fact solely to erase disagreement.
    {
      id: "aivo.engineering.11.simulate-then-build",
      title: "Reconcile a circuit model with instrument readings",
      description: "I can use disagreements between a circuit prediction and a physical trial to improve my account of the circuit.",
      subject: "stem_engineering",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.10.solve-resistor-networks", "aivo.engineering.11.read-scope-waveform"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.11.simulate-then-build"],
      evidenceStatements: [
        "Records a circuit simulation and predicted node voltages before building the corresponding approved circuit, declaring the comparison tolerance from component and instrument information.",
        "Collects the same quantities from the build, investigates differences through documented component, source, loading, or model assumptions, and presents a reconciled comparison within the justified tolerance without changing the original observations.",
      ],
    },
    // Use device-specific logic thresholds and avoid floating inputs. A measured analog voltage is
    // classified using the documented logic range rather than an invented universal threshold.
    {
      id: "aivo.engineering.11.verify-gate-truth-tables",
      title: "Test logic behavior across all input combinations",
      description: "I can determine whether physical logic circuits produce the required outputs for every allowed input.",
      subject: "stem_engineering",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.10.transistor-as-switch"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.11.verify-gate-truth-tables"],
      evidenceStatements: [
        "Assembles teacher-checked AND, OR, and NOT circuits from suitable ICs or transistor stages, using documented supply levels, defined inputs, and compatible output loads.",
        "Applies every binary input combination, measures or reliably indicates each output, and records complete truth tables that are compared with the intended logical operations.",
      ],
    },
    // The maximum bending moment does not alone prove the actual failure site. The source's
    // failure prediction is qualified by material, section, and competing failure modes.
    {
      id: "aivo.engineering.11.draw-moment-diagrams",
      title: "Locate bending demand along a loaded beam",
      description: "I can turn a beam's loading into diagrams that identify where its bending demand is greatest.",
      subject: "stem_engineering",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.10.method-of-joints", "aivo.engineering.10.compute-column-stress"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.11.draw-moment-diagrams"],
      evidenceStatements: [
        "Finds the support reactions for a specified simply supported beam and constructs consistent shear-force and bending-moment diagrams with load locations, signs, values, and units.",
        "Uses the moment diagram and a stated section-capacity assumption to predict a likely bending-failure location, then checks the model or supplied test data and identifies any competing shear, buckling, or connection limit.",
      ],
    },
    // Tables and combinations must be supplied and identified, not invented or presented as
    // current law. This is a classroom model exercise, not engineering approval for a real
    // shelter.
    {
      id: "aivo.engineering.11.estimate-environment-loads",
      title: "Use supplied environmental loads in a shelter model",
      description: "I can size a classroom shelter model from documented assumptions about weather loads.",
      subject: "stem_engineering",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.10.apply-safety-factor", "aivo.engineering.11.draw-moment-diagrams"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.11.estimate-environment-loads"],
      evidenceStatements: [
        "Uses instructor-verified, code-style classroom tables to select wind and snow loading for a clearly stated scenario, recording units, exposed or tributary areas, and the provided combination rule.",
        "Converts those loads into member demands, selects model member sizes from the supplied capacity method, and shows how a changed weather or geometry assumption affects the choice.",
      ],
    },
    // Software output is evidence only after the load path, units, restraints, and modeling
    // assumptions have been checked. Identical external loads do not make every other design
    // feature comparable automatically.
    {
      id: "aivo.engineering.11.simulate-bridge-designs",
      title: "Compare bridge models under the same conditions",
      description: "I can use a structural model to judge what changes when a bridge's arrangement changes.",
      subject: "stem_engineering",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.10.method-of-joints", "aivo.engineering.11.draw-moment-diagrams"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.11.simulate-bridge-designs"],
      evidenceStatements: [
        "Builds two verified structural-software or spreadsheet models with the same loading, support conditions, material assumptions, and declared comparison measures.",
        "Checks reactions or a simple hand-computable case for model plausibility, then compares member demand or deflection outputs and attributes supported differences to the design change while retaining the model limits.",
      ],
    },
    // ---- Universe grade 12 ----
    // The capstone remains within a teacher-approved low-voltage operating envelope. A successful
    // demonstration does not establish suitability for a safety-critical deployment.
    {
      id: "aivo.engineering.12.capstone-electronic-device",
      title: "Integrate sensing, a decision, and an output",
      description: "I can carry an electronic device from a useful input-to-action idea to a documented working prototype.",
      subject: "stem_engineering",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.11.simulate-then-build", "aivo.engineering.11.verify-gate-truth-tables"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.12.capstone-electronic-device"],
      evidenceStatements: [
        "Defines an accessible use case and testable requirements, selects a sensing stage, decision rule, and output driver, and documents the complete schematic, component limits, and expected behavior.",
        "Builds the approved prototype and tests contrasting inputs, records the resulting decisions and output actions, and supplies a reproducible account of the construction, tests, and any remaining limitation.",
      ],
    },
    // Faults are intentionally prepared within equipment and component limits; neither a live
    // household circuit nor an unknown high-energy device is an appropriate assessment fixture.
    {
      id: "aivo.engineering.12.debug-systematically",
      title: "Use measurements to narrow an electronic fault",
      description: "I can trace a circuit fault through recorded predictions, measurements, and a verified repair.",
      subject: "stem_engineering",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.11.read-scope-waveform", "aivo.engineering.11.simulate-then-build"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.12.debug-systematically"],
      evidenceStatements: [
        "For a teacher-prepared faulty circuit, records plausible causes and selects discriminating meter and oscilloscope checks, using approved reference nodes, ranges, and power-off rewiring steps.",
        "Logs each predicted and observed result, uses the sequence to identify the fault, makes an authorized correction, and repeats the relevant functional checks to verify that the intended behavior is restored.",
      ],
    },
    // GPIO voltage and current limits, sensor ranges, and output-driver needs are device-specific;
    // motors and other larger loads require suitable external stages.
    {
      id: "aivo.engineering.12.program-microcontroller-io",
      title: "Connect programmed behavior to physical inputs and outputs",
      description: "I can make a controller respond to a sensor and leave a clear record of how the code and wiring work together.",
      subject: "stem_engineering",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.11.verify-gate-truth-tables", "aivo.engineering.10.transistor-as-switch"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.12.program-microcontroller-io"],
      evidenceStatements: [
        "Writes and documents a program that reads a specified sensor, applies a stated decision or control rule, and drives a compatible output through an appropriate interface.",
        "Provides a pin-labeled wiring diagram, component and I/O limits, and commented code, then tests several input conditions and verifies that the measured output behavior follows the documented rule.",
      ],
    },
    // Model scale, joint behavior, loading procedure, and stopping criteria require classroom
    // specification; evidence does not certify a full-size occupied structure.
    {
      id: "aivo.engineering.12.capstone-structure-build",
      title: "Carry a structural brief through prediction and test",
      description: "I can produce a structural model whose design choices and test results can be traced back to a brief.",
      subject: "stem_engineering",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.11.simulate-bridge-designs", "aivo.engineering.11.estimate-environment-loads"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.12.capstone-structure-build"],
      evidenceStatements: [
        "Turns a written brief into measurable targets and constraints, develops drawings and material choices, and completes an appropriate load and member analysis before building the classroom structure.",
        "Documents construction details and changes, performs a controlled load test against the original targets, and relates the observed behavior to the analysis in a complete design record.",
      ],
    },
    {
      id: "aivo.engineering.12.defend-design-review",
      title: "Use critique to strengthen a structural decision",
      description: "I can make my structural choices open to scrutiny and improve a design in response to a supported concern.",
      subject: "stem_engineering",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.12.capstone-structure-build"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.12.defend-design-review"],
      evidenceStatements: [
        "Organizes calculations, drawings, assumptions, and test data into an accessible design-review record and answers targeted questions through text, annotated visuals, demonstration, signs, or AAC.",
        "Selects a substantive critique supported by the evidence, revises the affected design or analysis, and shows with an updated calculation or test how the revision addresses that concern.",
      ],
    },
    // The result is the best qualifying design among the tested alternatives, not a proof of a
    // global optimum.
    {
      id: "aivo.engineering.12.optimize-weight-strength",
      title: "Reduce material while retaining required capacity",
      description: "I can lower a structure's weight through documented revisions that keep its required load capacity.",
      subject: "stem_engineering",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.12.capstone-structure-build", "aivo.engineering.12.defend-design-review"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.12.optimize-weight-strength"],
      evidenceStatements: [
        "Defines a fixed required strength and common test criterion, records the baseline model weight and qualifying load performance, and proposes changes expected to remove unnecessary material.",
        "Compares successive tested iterations using the same requirements, records each weight-capacity tradeoff, and presents the lightest qualifying design found with a documented improvement over the baseline.",
      ],
    },
  ],
};
