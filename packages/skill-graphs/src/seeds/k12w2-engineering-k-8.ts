import type { SkillGraph } from "../types.js";

/**
 * K12-2 Wave 2, Engineering, K-8.
 * Provenance: ai_drafted. Reviewer: null. Human SME review is pending.
 * Original descriptions and evidence; Aivo-native entries carry no framework code.
 * Prerequisites are graph-local; documented starts retain external prior learning.
 */
export const k12w2EngineeringK8: SkillGraph = {
  id: "k12w2-engineering-k-8",
  title: "Engineering: K12-2 Wave 2, K-8",
  version: "0.1.0",
  status: "draft",
  source: "K12-2 Wave 2 — authored against data/k12-universe/engineering.json; ai_drafted, reviewer null",
  framework: "NGSS-Engineering",
  subject: "stem_engineering",
  gradeBand: "K",
  skills: [
    // ---- Universe grade K ----
    {
      id: "aivo.engineering.K.copy-structure-model",
      title: "Rebuild the relationships between blocks",
      description: "I can rebuild a small block scene by checking what sits beside or above each piece.",
      subject: "stem_engineering",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.k.copy-structure-model"],
      evidenceStatements: [
        "Uses the same available pieces as a reference model and places or directs each piece to reproduce its support, above-below, and side-by-side relationships.",
        "Compares the completed arrangement with the reference from an accessible view and points, signs, or uses AAC to indicate a match or direct a needed correction.",
      ],
      // Foundational K spatial-construction start; selecting and positioning objects may be
      // supported without supplying the learner's spatial decisions.
      entryPoint: true,
    },
    {
      id: "aivo.engineering.K.enclose-toy-animal",
      title: "Give a toy a closed yard",
      description: "I can give a toy animal a closed yard with walls that reach a chosen height marker.",
      subject: "stem_engineering",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.K.copy-structure-model"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.k.enclose-toy-animal"],
      evidenceStatements: [
        "Builds or directs a continuous block boundary around a selected toy, checking the entire perimeter with a pointer or toy-sized gap gauge.",
        "Compares the walls with an agreed height marker, fills an open gap or raises a low section when needed, and indicates whether the yard meets both requirements.",
      ],
    },
    // Pilot matched base pieces so shape, size, and load placement are controlled. The result
    // belongs to the tested models, not every possible flat-versus-rounded object.
    {
      id: "aivo.engineering.K.pick-steady-base",
      title: "Find a steadier tower footing",
      description: "I can help a block tower stay up by trying different pieces at the ground.",
      subject: "stem_engineering",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.K.copy-structure-model"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.k.pick-steady-base"],
      evidenceStatements: [
        "Places matching small tower tops on preselected flat and rounded base pieces, changing the base while keeping the other pieces and test surface the same.",
        "Observes which tower remains upright through the same gentle test and chooses a base using the observed result through pointing, matching, signs, or AAC.",
      ],
    },
    // ---- Universe grade 1 ----
    {
      id: "aivo.engineering.1.lever-lift-books",
      title: "Turn a downward push into a lift",
      description: "I can trade a downward push for an upward lift by giving a ruler a turning point.",
      subject: "stem_engineering",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.1.lever-lift-books"],
      evidenceStatements: [
        "With a teacher-selected small book stack, a ruler, and a secured pencil pivot, positions the support so pressing one end lifts the load at the other end.",
        "Uses arrows, gestures, or AAC to mark the push, turning point, and rising load, with physical support provided without choosing the arrangement.",
      ],
      // Graph-local simple-machines entry: noticing a job and proposing a tool are taught in
      // ngss.K-2-ETS1-1 and ngss.K-2-ETS1-2 in the separate science graph.
      entryPoint: true,
    },
    // Use a matched height and a suitable shallow surface; friction and steepness can prevent the
    // intended force reduction. Grade-1 evidence is an observed comparison, not a universal claim.
    {
      id: "aivo.engineering.1.ramp-beats-lifting",
      title: "Compare two routes to the same shelf",
      description: "I can try a sloping route and a straight lift to find how a book can reach the same height.",
      subject: "stem_engineering",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.1.lever-lift-books"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.1.ramp-beats-lifting"],
      evidenceStatements: [
        "Moves the same manageable book to a low target platform by direct lifting and by sliding it along a teacher-prepared shallow ramp, with assistance as needed.",
        "Selects a lower-effort or similar-effort response card from the actual comparison and points to the longer travel path, without treating every rough or steep ramp as easier.",
      ],
    },
    {
      id: "aivo.engineering.1.roll-on-rollers",
      title: "Help a load travel on rolling supports",
      description: "I can change how a box meets the floor and notice what happens to the push it needs.",
      subject: "stem_engineering",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.1.ramp-beats-lifting"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.1.roll-on-rollers"],
      evidenceStatements: [
        "Moves a small loaded box over the same short path once by sliding and once on stable, unsharpened round pencils, directing an adult helper when needed.",
        "Points to the turning supports and uses a choice card or AAC to compare the pushes actually experienced while keeping the box and surface unchanged.",
      ],
    },
    {
      id: "aivo.engineering.1.fold-standing-paper",
      title: "Make a flat sheet support a toy",
      description: "I can turn a floppy sheet into a stand for a small toy.",
      subject: "stem_engineering",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.K.pick-steady-base"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.1.fold-standing-paper"],
      evidenceStatements: [
        "Folds or directs folds in one sheet to create a self-supporting form and selects a position for an agreed light toy.",
        "Releases hand support, checks whether the toy remains carried without tipping, and adjusts the folds or base when the form fails the check.",
      ],
    },
    // Motion is a repeatable test of a toy model, never a prediction of earthquake safety for a
    // real structure.
    {
      id: "aivo.engineering.1.pass-shake-test",
      title: "Keep a tall model upright during a gentle test",
      description: "I can strengthen a tall block build by watching how it responds when its base moves.",
      subject: "stem_engineering",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.K.pick-steady-base"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.1.pass-shake-test"],
      evidenceStatements: [
        "Builds a small tower higher than the learner's indicated hand span or an equivalent access marker, then observes a teacher-controlled gentle tabletop movement.",
        "Retains or revises the base and block arrangement until the model stays upright during the same stated test, marking the helpful change through pointing or AAC.",
      ],
    },
    // The geometry comparison assumes fixed-length members and joints that can rotate; stiff
    // adhesive joints would change what this trial tests.
    {
      id: "aivo.engineering.1.triangle-vs-square",
      title: "Compare frames with movable corners",
      description: "I can use a sideways nudge to find which stick frame changes shape more.",
      subject: "stem_engineering",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.K.copy-structure-model"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.1.triangle-vs-square"],
      evidenceStatements: [
        "Assembles triangular and square craft-stick frames with similarly flexible taped joints, or directs their assembly from accessible picture plans.",
        "Applies the same gentle sideways test and matches each before-and-after outline, identifying the frame that retained its shape through pointing, tracing, or AAC.",
      ],
    },
    // ---- Universe grade 2 ----
    // Band extension is a qualitative force indicator in this task, not a calibrated linear force
    // measurement.
    {
      id: "aivo.engineering.2.compare-ramp-steepness",
      title: "Use stretch as a clue to pulling effort",
      description: "I can compare two slopes by watching how far the same elastic puller stretches.",
      subject: "stem_engineering",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.1.ramp-beats-lifting"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.2.compare-ramp-steepness"],
      evidenceStatements: [
        "Pulls the same toy steadily up two ramps that reach the same height, using the same teacher-checked elastic band and a marked safe stretch range.",
        "Places markers for the two observed extensions and uses pointing or AAC to compare them, keeping the toy, starting band length, and surface treatment alike.",
      ],
    },
    {
      id: "aivo.engineering.2.find-best-pivot",
      title: "Find a helpful turning-point position",
      description: "I can move a ruler's turning point and choose a position that makes my small load easier to raise.",
      subject: "stem_engineering",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.1.lever-lift-books"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.2.find-best-pivot"],
      evidenceStatements: [
        "Keeps the same load and push location while trying at least three secured pivot positions beneath a ruler lever.",
        "Raises the load through the same small height and records an effort comparison with symbols or AAC, then marks the tested position requiring the least effort.",
      ],
    },
    // A fixed pulley changes the direction of the pull; this skill does not claim that it halves
    // the required force.
    {
      id: "aivo.engineering.2.raise-with-pulley",
      title: "Lift a basket by pulling the other way",
      description: "I can make a small basket rise while my hand pulls a cord downward.",
      subject: "stem_engineering",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.1.lever-lift-books"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.2.raise-with-pulley"],
      evidenceStatements: [
        "Routes a cord over a fixed, securely supported spool and attaches a light basket so the cord can move freely with fingers outside its path.",
        "Demonstrates or directs a controlled lift and descent, then marks the basket's upward motion and the hand's downward motion with arrows or AAC.",
      ],
    },
    // The small safe support spacing must be specified; the phrase between two desks does not
    // authorize an arbitrary full-width classroom gap.
    {
      id: "aivo.engineering.2.fold-paper-bridge",
      title: "Give paper a load-carrying shape",
      description: "I can reshape one sheet so a bridge carries a small collection of coins.",
      subject: "stem_engineering",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.1.fold-standing-paper"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.2.fold-paper-bridge"],
      evidenceStatements: [
        "Forms a bridge from one sheet over two stable, closely spaced supports, with the span and coin type set by the classroom brief.",
        "Adds coins at the stated load position until at least ten are supported without collapse, using a catching tray and learner-directed placement if needed; revises the fold when the target is not met.",
      ],
    },
    // A wider base is evaluated under controlled mass placement and push conditions; conclusions
    // are limited to the tested configurations.
    {
      id: "aivo.engineering.2.test-base-width",
      title: "Compare the tipping of two footprints",
      description: "I can test whether giving a tower more room at its feet changes how it tips.",
      subject: "stem_engineering",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.1.pass-shake-test"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.2.test-base-width"],
      evidenceStatements: [
        "Builds or directs equal-height model towers with matched upper parts and different base widths, keeping their load placement consistent.",
        "Uses the same marked push point and gradual test to record the first tipping response for each, then supports a comparison with pictures, symbols, or AAC.",
      ],
    },
    {
      id: "aivo.engineering.2.tube-column-book",
      title: "Turn paper into a clustered support",
      description: "I can give a book a support made from three joined paper tubes.",
      subject: "stem_engineering",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.1.fold-standing-paper"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.2.tube-column-book"],
      evidenceStatements: [
        "Rolls or directs the rolling of three comparable paper tubes, tapes them into a vertical cluster, and sets both ends on level contact surfaces.",
        "Adds a teacher-selected hardcover book to the low model and checks that it remains supported without a hand holding the tubes, identifying a crushed or tilted section if a remake is needed.",
      ],
    },
    // ---- Universe grade 3 ----
    {
      id: "aivo.engineering.3.light-first-bulb",
      title: "Find a complete path through a lamp",
      description: "I can make a tiny lamp glow by tracing a path from one battery terminal through it to the other.",
      subject: "stem_engineering",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.3.light-first-bulb"],
      evidenceStatements: [
        "Using a matched classroom battery and lamp kit, connects each battery terminal to a different lamp contact so the filament lies in a complete path.",
        "Marks the conducting route on a photograph or diagram and demonstrates that opening one connection stops the lamp, with power disconnected while rearranging leads.",
      ],
      // Graph-local circuit entry: basic component handling is provided with the classroom kit; no
      // earlier circuit node exists in this graph.
      entryPoint: true,
    },
    {
      id: "aivo.engineering.3.build-paperclip-switch",
      title: "Open and close one place in a circuit",
      description: "I can give a small lamp an on-off control without moving its battery connections.",
      subject: "stem_engineering",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.3.light-first-bulb"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.3.build-paperclip-switch"],
      evidenceStatements: [
        "Adds a pivoting paperclip contact in the intended break of a teacher-checked low-voltage lamp circuit without creating a direct battery short.",
        "Demonstrates the open and closed positions and relates each lamp state to the contact gap using an annotated path, a pointer, or AAC.",
      ],
    },
    // A dark bulb can reflect contact or sensitivity limits; the classification is operational
    // under the supplied tester, not proof of perfect insulation.
    {
      id: "aivo.engineering.3.sort-conductors",
      title: "Let a circuit test a material path",
      description: "I can use a lamp tester to find which classroom objects let this circuit work.",
      subject: "stem_engineering",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.3.light-first-bulb"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.3.sort-conductors"],
      evidenceStatements: [
        "Checks a low-voltage tester with a known conducting link, then inserts each teacher-selected object into the same contact gap and records the lamp response.",
        "Groups the objects by whether the tester detects conduction and notes a poor-contact or weak-response case for retesting rather than labeling it from appearance.",
      ],
    },
    {
      id: "aivo.engineering.3.label-six-machines",
      title: "Find mechanical jobs inside familiar tools",
      description: "I can uncover the lifting, turning, or separating parts hidden inside everyday tools.",
      subject: "stem_engineering",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.2.find-best-pivot", "aivo.engineering.2.raise-with-pulley"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.3.label-six-machines"],
      evidenceStatements: [
        "Uses safe objects or cutaway pictures to locate a lever, pulley, wheel-and-axle, inclined plane, wedge, and screw, attaching each name to the part doing that job.",
        "For two compound tools, marks more than one machine element and shows the force or movement each contributes using arrows, AAC, or a short demonstration.",
      ],
    },
    // Compare steady readings; ramp friction and acceleration affect the measured pull. The force-
    // distance trade is developed explicitly in later grades.
    {
      id: "aivo.engineering.3.measure-ramp-force",
      title: "Put numbers on two lifting routes",
      description: "I can use a force scale to compare a direct lift with a sloping route to the same height.",
      subject: "stem_engineering",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.2.compare-ramp-steepness"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.3.measure-ramp-force"],
      evidenceStatements: [
        "Records the load's weight with a suitable spring scale and the steady pull needed to move that load along a specified ramp, using the same target rise and consistent units.",
        "Displays both readings and the two travel distances in a labeled table, supporting the measured force comparison without claiming that the lower force means less ideal work.",
      ],
    },
    {
      id: "aivo.engineering.3.record-lever-force",
      title: "Measure how load position changes effort",
      description: "I can use a lever diagram and force readings to show why the load's position matters.",
      subject: "stem_engineering",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.2.find-best-pivot"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.3.record-lever-force"],
      evidenceStatements: [
        "Keeps the fulcrum and effort application point fixed while placing the same small load at marked distances along the opposite lever arm.",
        "Records the perpendicular input force needed for each near-balanced lift and pairs each reading with its load position in a table or annotated diagram.",
      ],
    },
    {
      id: "aivo.engineering.3.plan-then-build",
      title: "Make a construction match its plan",
      description: "I can give another builder a map of the parts my tower needs and check the tower against it.",
      subject: "stem_engineering",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.K.copy-structure-model", "aivo.engineering.2.tube-column-book"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.3.plan-then-build"],
      evidenceStatements: [
        "Produces a labeled tower plan locating the base, vertical support, and top, including enough relative size or position information to guide construction.",
        "Builds the planned model and uses paired labels or AAC-directed markers to verify the three planned components and record any intentional change.",
      ],
    },
    {
      id: "aivo.engineering.3.reinforce-weak-point",
      title: "Use a small failure to guide a repair",
      description: "I can let a model's first weak spot show me where a reinforcement is needed.",
      subject: "stem_engineering",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.1.triangle-vs-square", "aivo.engineering.3.plan-then-build"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.3.reinforce-weak-point"],
      evidenceStatements: [
        "Applies small controlled load increments to a low straw or stick model over a catching tray and marks where deformation or joint separation first appears.",
        "Reinforces that location, repeats the same load sequence, and documents whether the identified failure mode is reduced or a different limit now appears.",
      ],
    },
    {
      id: "aivo.engineering.3.span-stick-bridge",
      title: "Meet a bridge span and load brief",
      description: "I can build a model crossing that carries its assigned load across a measured gap.",
      subject: "stem_engineering",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.2.fold-paper-bridge", "aivo.engineering.3.plan-then-build"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.3.span-stick-bridge"],
      evidenceStatements: [
        "Makes a craft-stick bridge for a 30-centimeter clear span, marking where it rests on stable supports and where the test load will act.",
        "Demonstrates support of a 200-gram classroom test mass at the brief's specified location, with a catch area, and records a revision and retest if the model does not meet the target.",
      ],
    },
    // ---- Universe grade 4 ----
    {
      id: "aivo.engineering.4.compare-series-parallel",
      title: "Follow what remains connected after a lamp is removed",
      description: "I can trace why removing one lamp affects two circuit layouts differently.",
      subject: "stem_engineering",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.3.build-paperclip-switch"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.4.compare-series-parallel"],
      evidenceStatements: [
        "Assembles matched two-lamp series and parallel layouts from a supplied low-voltage plan, marking each available path from one source terminal to the other.",
        "With power isolated for changes, removes one lamp from each layout and records the remaining lamp's response, linking it to the path that is open or still complete.",
      ],
    },
    {
      id: "aivo.engineering.4.draw-then-build",
      title: "Translate between symbols and real connections",
      description: "I can turn a symbol plan into a lamp circuit and prove that the connections match.",
      subject: "stem_engineering",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.3.build-paperclip-switch"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.4.draw-then-build"],
      evidenceStatements: [
        "Makes a schematic using an agreed standard-symbol key for the source, conductors, lamp, and switch, keeping electrical junctions distinct from unconnected crossings.",
        "Constructs the low-voltage circuit and traces every connection back to the drawing before demonstrating the intended switch response.",
      ],
    },
    {
      id: "aivo.engineering.4.find-circuit-fault",
      title: "Find an open path by a controlled substitution",
      description: "I can narrow a lamp failure by changing one suspected connection or part and watching the result.",
      subject: "stem_engineering",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.3.sort-conductors", "aivo.engineering.4.draw-then-build"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.4.find-circuit-fault"],
      evidenceStatements: [
        "Uses a known-working reference and a diagram to list plausible causes of a teacher-prepared open-path fault in a lamp circuit.",
        "Isolates power between one-at-a-time substitutions, records the result of each change, and identifies the confirmed break before demonstrating the restored path.",
      ],
    },
    {
      id: "aivo.engineering.4.build-lever-classes",
      title: "Arrange three different lever relationships",
      description: "I can change which part lies between the other two to make three kinds of lever.",
      subject: "stem_engineering",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.3.record-lever-force"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.4.build-lever-classes"],
      evidenceStatements: [
        "Constructs three low-load lever arrangements in which the pivot, load, or effort point respectively occupies the middle position, labeling all three roles.",
        "Pairs each arrangement with an accurately diagrammed everyday tool and traces where the effort acts and the load moves, without claiming every class reduces input force.",
      ],
    },
    // The one-half relation assumes two supporting segments and an ideal light, frictionless
    // pulley. Actual readings are not forced to equal that prediction.
    {
      id: "aivo.engineering.4.halve-pull-pulley",
      title: "Share a load between two rope sections",
      description: "I can use two supporting rope sections to share a small load and compare the pull with a direct lift.",
      subject: "stem_engineering",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.2.raise-with-pulley", "aivo.engineering.3.measure-ramp-force"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.4.halve-pull-pulley"],
      evidenceStatements: [
        "Builds a supported classroom rig with one movable pulley attached to a light load and two near-vertical rope segments bearing it, then sketches the supporting forces.",
        "Compares the measured steady pull with the load's weight and the ideal one-half prediction, recording any difference attributable to the rig's friction, pulley weight, or measurement limits.",
      ],
    },
    {
      id: "aivo.engineering.4.wrap-ramp-screw",
      title: "Follow a sloping path around a cylinder",
      description: "I can reveal the rising path of a screw thread by turning a flat paper shape around a pencil.",
      subject: "stem_engineering",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.3.label-six-machines"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.4.wrap-ramp-screw"],
      evidenceStatements: [
        "Marks the sloping edge of a paper triangle, wraps it around an unsharpened pencil or equivalent cylinder, and traces the resulting helical path.",
        "Matches one complete turn to its upward rise on the model and locates a corresponding thread path on a safe screw model using arrows, a pointer, or AAC.",
      ],
    },
    {
      id: "aivo.engineering.4.compare-load-positions",
      title: "Move a load and watch the same beam",
      description: "I can use a bridge's sag to compare different places for the same load.",
      subject: "stem_engineering",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.3.span-stick-bridge"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.4.compare-load-positions"],
      evidenceStatements: [
        "Keeps a model beam, span, supports, and test mass fixed while applying the mass at marked center and near-end positions.",
        "Records deflection at the same reference location for each trial and identifies which placement produces the greatest measured change under those conditions.",
      ],
    },
    // Specify the load direction and joint design; a diagonal's measured benefit depends on the
    // tested failure mode.
    {
      id: "aivo.engineering.4.measure-bracing-gain",
      title: "Put a diagonal to a measured test",
      description: "I can find out how much a diagonal changes the load a frame can carry.",
      subject: "stem_engineering",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.1.triangle-vs-square", "aivo.engineering.3.reinforce-weak-point"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.4.measure-bracing-gain"],
      evidenceStatements: [
        "Prepares two initially undamaged square frames with matched member material, size and joint conditions, then tests the unbraced frame against a stated deformation threshold using controlled load increments.",
        "Adds the planned diagonal to the matched second frame, repeats the same loading conditions and deformation threshold, and calculates or displays the change in supported load without hiding little or no gain.",
      ],
    },
    // Best tested is an evidence-based comparison, not a proof that the mathematically tallest
    // possible tower has been found. No speed competition is used.
    {
      id: "aivo.engineering.4.tallest-straw-tower",
      title: "Use a fixed material supply to gain height",
      description: "I can trade material between a tower's parts to gain height without losing its footing.",
      subject: "stem_engineering",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.3.plan-then-build", "aivo.engineering.4.measure-bracing-gain"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.4.tallest-straw-tower"],
      evidenceStatements: [
        "Inventories twenty straws and one meter of tape as the total material allowance, designs a freestanding tower, and records its unsupported height.",
        "Tests a revised allocation of the same allowance, compares stable heights, and identifies the best tested design while checking both material limits.",
      ],
    },
    // ---- Universe grade 5 ----
    // Use a documented reversible motor; do not reverse an unspecified polarized buzzer, LED, or
    // electronic module. The alternative motor branch satisfies the entry.
    {
      id: "aivo.engineering.5.test-polarity",
      title: "Compare directional responses in a circuit",
      description: "I can show how battery orientation affects a reversible motor differently from a simple lamp.",
      subject: "stem_engineering",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.4.draw-then-build", "aivo.engineering.4.compare-series-parallel"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.5.test-polarity"],
      evidenceStatements: [
        "Checks the supplied ratings of a reversible classroom motor and an incandescent lamp, then predicts the effect of reversing their matched low-voltage source.",
        "Isolates power before reversing connections, records rotation direction and lamp behavior in both orientations, and links each result to the tested component rather than to all electrical devices.",
      ],
    },
    // Turn-count comparisons must account for changing resistance/current. Teacher-controlled
    // power and thermal limits are part of the setup; results are not generalized from
    // uncontrolled coils.
    {
      id: "aivo.engineering.5.wind-electromagnet",
      title: "Investigate how coil turns affect a magnetic pickup",
      description: "I can use a controlled coil experiment to find what changes the objects an electromagnet can lift.",
      subject: "stem_engineering",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.4.find-circuit-fault"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.5.wind-electromagnet"],
      evidenceStatements: [
        "Winds insulated wire around a suitable iron core in an instructor-checked, current-limited kit and demonstrates a switchable pickup with the prescribed short trials.",
        "Compares two turn counts while holding the core, test objects, and current setting constant, records pickup results, and identifies heating or current drift that would weaken the comparison.",
      ],
    },
    {
      id: "aivo.engineering.5.wire-quiz-board",
      title: "Let a matching contact complete a signal path",
      description: "I can make a correct match on my question board complete the path to a signal.",
      subject: "stem_engineering",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.4.draw-then-build", "aivo.engineering.4.find-circuit-fault"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.5.wire-quiz-board"],
      evidenceStatements: [
        "Draws a contact map for a small question-and-answer board, routing each intended pair to a matched battery-powered visual or sound indicator.",
        "Builds the protected low-voltage circuit and checks intended and unintended pairings, recording that only the designated matches complete the signal path.",
      ],
    },
    {
      id: "aivo.engineering.5.build-compound-machine",
      title: "Pass a load through cooperating machine parts",
      description: "I can make two mechanical actions work together to carry a small load past an obstacle.",
      subject: "stem_engineering",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.3.label-six-machines", "aivo.engineering.4.build-lever-classes", "aivo.engineering.4.halve-pull-pulley"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.5.build-compound-machine"],
      evidenceStatements: [
        "Proposes a low-energy device with at least two identifiable simple-machine elements and diagrams how force or motion passes between them.",
        "Builds or directs the device and demonstrates that the assigned load clears a specified small barrier, identifying the contribution of each machine element.",
      ],
    },
    // Length divided by vertical height is ideal mechanical advantage; measured output/input force
    // generally differs because of losses and measurement conditions.
    {
      id: "aivo.engineering.5.compute-ramp-advantage",
      title: "Compare a ramp geometry prediction with a force test",
      description: "I can use a ramp's shape to predict a force ratio and check that prediction with readings.",
      subject: "stem_engineering",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.3.measure-ramp-force"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.5.compute-ramp-advantage"],
      evidenceStatements: [
        "Measures the ramp length and vertical rise in consistent units and calculates their ratio as the ideal mechanical advantage for that geometry.",
        "Uses the measured load weight and steady input pull to calculate actual mechanical advantage, then compares it with the geometric prediction and records the effect of non-ideal conditions.",
      ],
    },
    // The task evaluates motion and work in the device; it does not time or score how fast the
    // learner pulls.
    {
      id: "aivo.engineering.5.show-force-distance-trade",
      title: "Track where the extra rope travel goes",
      description: "I can connect a reduced pulling force with the extra cord travel needed to raise a load.",
      subject: "stem_engineering",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.4.halve-pull-pulley", "aivo.engineering.3.measure-ramp-force"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.5.show-force-distance-trade"],
      evidenceStatements: [
        "Marks a pulley rig's free rope and load position, then records the input travel, vertical load rise, and steady input and output forces for the same lift.",
        "Uses a diagram or ratio table to connect supporting rope segments to the force-distance trade and distinguishes the ideal work balance from losses in the classroom rig.",
      ],
    },
    {
      id: "aivo.engineering.5.build-to-budget",
      title: "Keep a construction plan inside its material budget",
      description: "I can decide where to spend a model bridge's material allowance and check the final cost.",
      subject: "stem_engineering",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.3.span-stick-bridge", "aivo.engineering.4.tallest-straw-tower"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.5.build-to-budget"],
      evidenceStatements: [
        "Uses a supplied classroom price list to make a bill of materials for sticks and measured tape lengths, with a total at or below the stated budget.",
        "Constructs and load-tests the bridge against the same span and load brief, updating the material ledger when a revision changes cost and checking that both performance and budget limits still hold.",
      ],
    },
    {
      id: "aivo.engineering.5.graph-beam-sag",
      title: "Turn a sequence of load trials into a graph",
      description: "I can make a graph that shows how a model beam bends as the added load grows.",
      subject: "stem_engineering",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.4.compare-load-positions"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.5.graph-beam-sag"],
      evidenceStatements: [
        "Keeps the span, supports, and load position fixed while applying small known load increments below the classroom stop limit, recording vertical deflection from a consistent reference.",
        "Plots the recorded load and deflection with correct units and scale, describes the measured trend, and marks any point where damage makes further comparison unreliable.",
      ],
    },
    // Arch abutments and other support conditions must be explicit. The ratio describes tested
    // structural models, not an intrinsic material strength.
    {
      id: "aivo.engineering.5.rank-bridge-types",
      title: "Compare models fairly after allowing for their mass",
      description: "I can compare what different bridge forms carry for each gram used to build them.",
      subject: "stem_engineering",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.3.span-stick-bridge", "aivo.engineering.5.graph-beam-sag"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.5.rank-bridge-types"],
      evidenceStatements: [
        "Constructs beam, arch, and truss models for a common span and documented support conditions, measuring each model's mass before controlled loading over a catch area.",
        "Records the failure load and failure mode, calculates supported force per gram of model mass, and ranks these tested models without declaring one bridge type universally strongest.",
      ],
    },
    // ---- Universe grade 6 ----
    // Lamp characteristics and supply droop matter; do not assert an unconditional brightness rule
    // for every lamp or battery.
    {
      id: "aivo.engineering.6.predict-bulb-brightness",
      title: "Test a brightness prediction for two wiring patterns",
      description: "I can check a circuit prediction by measuring light output under the same viewing conditions.",
      subject: "stem_engineering",
      gradeBand: "6",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.4.compare-series-parallel"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.6.predict-bulb-brightness"],
      evidenceStatements: [
        "Predicts the effect of adding matched lamps to series and parallel arrangements under a stated source model, diagramming the relevant paths.",
        "Records light-sensor readings or an accessible validated comparison at fixed distance and ambient light, measures or checks source voltage, and explains a disagreement using the actual setup.",
      ],
    },
    {
      id: "aivo.engineering.6.spot-electrical-hazards",
      title: "Choose a response to an unsafe electrical situation",
      description: "I can recognize when an electrical situation needs distance and qualified help.",
      subject: "stem_engineering",
      gradeBand: "6",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.4.find-circuit-fault"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.6.spot-electrical-hazards"],
      evidenceStatements: [
        "In photographs or simulations, locates a damaged cord, water near electrical equipment, and an overloaded connection and identifies the relevant exposure in each.",
        "Selects the supplied safe response such as keeping clear, preventing use, and notifying the responsible adult; does not handle live household wiring or create the hazard for a demonstration.",
      ],
    },
    // Instrument-specific lead sockets, fuses, and ranges require teacher verification. Current
    // mode is never placed directly across the source.
    {
      id: "aivo.engineering.6.use-multimeter",
      title: "Choose the meter connection for the quantity",
      description: "I can measure a small circuit without confusing a voltage check with a current check.",
      subject: "stem_engineering",
      gradeBand: "6",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.4.draw-then-build", "aivo.engineering.6.spot-electrical-hazards"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.6.use-multimeter"],
      evidenceStatements: [
        "With a teacher-checked, current-limited circuit, selects the appropriate meter mode, rated range, and lead sockets before connecting voltage probes across two nodes.",
        "Disconnects power to place the current meter in the intended series path, restores power for the reading, and records both quantities with units before returning the leads to the agreed safe configuration.",
      ],
    },
    // Force directions and perpendicular moment arms matter for levers. Pulley advantage depends
    // on the actual support geometry, not simply the number of wheels.
    {
      id: "aivo.engineering.6.compare-ideal-actual",
      title: "Separate geometric advantage from measured advantage",
      description: "I can show why a lever or pulley's measured force ratio may differ from its ideal prediction.",
      subject: "stem_engineering",
      gradeBand: "6",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.4.build-lever-classes", "aivo.engineering.5.show-force-distance-trade"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.6.compare-ideal-actual"],
      evidenceStatements: [
        "Computes an ideal force ratio for a lever from perpendicular arm lengths and for a pulley arrangement from its supporting rope geometry, stating the ideal assumptions.",
        "Determines actual output/input force ratios from controlled measurements and compares each with its prediction, attributing only supported differences to friction, component weight, or measurement uncertainty.",
      ],
    },
    // The calculation assumes the measured pull represents the path; variable-force trials need
    // appropriate averaging or a supplied work integral. Not every discrepancy proves friction
    // alone.
    {
      id: "aivo.engineering.6.compute-ramp-efficiency",
      title: "Account for the work in a real ramp trial",
      description: "I can compare the work supplied to a ramp with the useful height gained by its load.",
      subject: "stem_engineering",
      gradeBand: "6",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.5.compute-ramp-advantage", "aivo.engineering.5.show-force-distance-trade"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.6.compute-ramp-efficiency"],
      evidenceStatements: [
        "For a steady ramp trial, calculates input work from measured pull and travel distance and useful output work from the load weight and vertical rise, with consistent units.",
        "Calculates output/input work as a percentage, links a plausible loss to the documented frictional contact, and investigates an implausible result instead of forcing the efficiency to a preferred number.",
      ],
    },
    {
      id: "aivo.engineering.6.predict-gear-train",
      title: "Predict rotations through meshing gears",
      description: "I can trace a rotation through meshing gears and work out the output motion.",
      subject: "stem_engineering",
      gradeBand: "6",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.3.label-six-machines"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.6.predict-gear-train"],
      evidenceStatements: [
        "Builds a simple external-spur-gear train, labels tooth counts, and predicts adjacent rotation directions and output turns for a specified input rotation.",
        "Marks gear positions and verifies the predicted turn ratios without a stopwatch, distinguishing a changed direction from a changed rotational ratio.",
      ],
    },
    {
      id: "aivo.engineering.6.build-cantilever",
      title: "Support a load beyond the table edge",
      description: "I can hold a small load beyond a table edge by planning how the overhanging model is restrained.",
      subject: "stem_engineering",
      gradeBand: "6",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.4.measure-bracing-gain", "aivo.engineering.5.build-to-budget"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.6.build-cantilever"],
      evidenceStatements: [
        "Plans and builds a low classroom cantilever with a 20-centimeter free reach beyond the support edge and a documented clamp, anchorage, or counterbalance arrangement.",
        "Applies the brief's small tip load without hidden support under the free end, checks stability and deflection against the stated target, and records any necessary revision.",
      ],
    },
    // Member force signs depend on load and support conditions; the selected truss and observable
    // indicators require SME verification.
    {
      id: "aivo.engineering.6.label-tension-compression",
      title: "Use model members to distinguish pull from push",
      description: "I can use the behavior of a loaded framework to show which members are pulled and which are squeezed.",
      subject: "stem_engineering",
      gradeBand: "6",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.5.rank-bridge-types", "aivo.engineering.4.measure-bracing-gain"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.6.label-tension-compression"],
      evidenceStatements: [
        "Loads a teacher-verified simple truss configuration and uses taut-string and straw-member behavior, together with joint-force arrows, to identify selected tensile and compressive members.",
        "Labels the force sense under the specified load case and distinguishes a slack or unloaded member from evidence of compression, using a diagram or AAC-supported explanation.",
      ],
    },
    // The rigid-body, no-sliding model and support geometry must be stated. Tipping depends on the
    // center-of-mass projection, not height alone.
    {
      id: "aivo.engineering.6.predict-tipping-point",
      title: "Connect a balance point with a tipping limit",
      description: "I can use a model's balance point to predict when its weight will move beyond its support.",
      subject: "stem_engineering",
      gradeBand: "6",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.2.test-base-width"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.6.predict-tipping-point"],
      evidenceStatements: [
        "Locates or verifies the balance point of a lightweight rigid model using a supervised balance or suspension procedure and marks its vertical projection relative to the base.",
        "Uses a diagram to predict the tilt at which that projection reaches the support edge, tests gradually on a non-slip setup, and compares the predicted and observed tipping thresholds.",
      ],
    },
    // ---- Universe grade 7 ----
    // The simple divider expression assumes negligible output loading; meter resistance and supply
    // limits belong in the setup specification.
    {
      id: "aivo.engineering.7.build-voltage-divider",
      title: "Predict the voltage at a shared resistor node",
      description: "I can choose two resistors so a circuit junction reaches a predicted share of the supply voltage.",
      subject: "stem_engineering",
      gradeBand: "7",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.6.use-multimeter"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.7.build-voltage-divider"],
      evidenceStatements: [
        "For a teacher-approved unloaded two-resistor circuit, labels the reference node and calculates the junction voltage from the supply and resistor values before connecting the kit.",
        "Measures the junction voltage with a suitable high-input-resistance meter, compares it with the recorded prediction, and considers resistor tolerance or loading when the values differ.",
      ],
    },
    // The fixed resistor must protect the LED even when adjustable resistance reaches zero. A
    // pencil track is not required when its contact or power behavior is unreliable.
    {
      id: "aivo.engineering.7.dim-with-resistance",
      title: "Control an LED through adjustable resistance",
      description: "I can use an adjustable resistive path to change an LED's light level and account for the change.",
      subject: "stem_engineering",
      gradeBand: "7",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.6.use-multimeter", "aivo.engineering.7.build-voltage-divider"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.7.dim-with-resistance"],
      evidenceStatements: [
        "Uses a teacher-checked potentiometer circuit with an independent fixed current-limiting resistor, records the selected path resistance with power disconnected, and marks several slider positions.",
        "Reconnects the low-voltage source, compares LED current and light level at those positions, and links the measured resistance changes to the observed response with a table or annotated diagram.",
      ],
    },
    // Ohmic behavior is tested over a stated operating range; the same straight-line assumption
    // must not be transferred to LEDs or a warming lamp filament.
    {
      id: "aivo.engineering.7.verify-ohms-law",
      title: "Test whether current follows applied voltage",
      description: "I can decide whether a resistor behaves consistently by comparing its current across several supply settings.",
      subject: "stem_engineering",
      gradeBand: "7",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.6.use-multimeter"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.7.verify-ohms-law"],
      evidenceStatements: [
        "Chooses a rated ohmic resistor in a teacher-checked low-power range and records paired voltage and current measurements at several settings without appreciable heating.",
        "Plots current against voltage with units, fits an appropriate straight trend, and compares the inferred resistance with the component value while reporting measurement departures.",
      ],
    },
    // State the chainring/cog ratio convention and direct-drive assumption; internal hub gearing
    // changes the relation to wheel rotation.
    {
      id: "aivo.engineering.7.analyze-bicycle-gears",
      title: "Follow motion through a bicycle drivetrain",
      description: "I can connect a bicycle's working parts to simple-machine ideas and predict its rear cog's turns for one pedal turn.",
      subject: "stem_engineering",
      gradeBand: "7",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.6.predict-gear-train", "aivo.engineering.3.label-six-machines"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.7.analyze-bicycle-gears"],
      evidenceStatements: [
        "On a stationary bicycle model or verified diagram, identifies examples such as brake levers and wheel-and-axle assemblies and traces the chain between the selected chainring and rear cog.",
        "Uses their tooth counts to calculate the driven-cog revolutions per chainring revolution for a direct chain drive, then checks the result with marked rotations or a suitable model.",
      ],
    },
    {
      id: "aivo.engineering.7.chain-three-machines",
      title: "Connect three mechanical stages to one goal",
      description: "I can pass motion through a sequence of mechanical stages until a marble reaches a chosen place.",
      subject: "stem_engineering",
      gradeBand: "7",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.5.build-compound-machine", "aivo.engineering.6.predict-gear-train"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.7.chain-three-machines"],
      evidenceStatements: [
        "Draws and builds a low-energy arrangement using at least three linked simple-machine stages, labeling how each stage acts on the next and where the marble should finish.",
        "Runs the same starting action in repeated trials, records the transfers, and retains effective connections or adjusts a failed transfer until the marble reaches the defined target reliably under the stated test.",
      ],
    },
    // A stuck lid may change resistance after release. Use a controlled reset procedure or a
    // matched fixture and distinguish perpendicular moment arm from handle length.
    {
      id: "aivo.engineering.7.measure-torque-arm",
      title: "Test the effect of a longer turning arm",
      description: "I can use a force reading to predict how a longer handle will help turn the same resistant lid.",
      subject: "stem_engineering",
      gradeBand: "7",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.6.compare-ideal-actual"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.7.measure-torque-arm"],
      evidenceStatements: [
        "Uses a teacher-prepared lid or resettable rotary fixture with a spring scale pulling perpendicular to a marked arm, comparing two arm lengths in a two-to-one ratio under matched resistance.",
        "Predicts the force relation from equal turning moments, measures repeated release forces, and compares the results while recording any change in friction or pull angle.",
      ],
    },
    // Buckling depends on section geometry, material stiffness, length, imperfections, and end
    // restraints; cross-sectional area alone does not determine the result.
    {
      id: "aivo.engineering.7.compare-column-sections",
      title: "Investigate how section shape changes buckling",
      description: "I can compare how differently shaped columns lose stability under a growing load.",
      subject: "stem_engineering",
      gradeBand: "7",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.6.label-tension-compression", "aivo.engineering.5.graph-beam-sag"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.7.compare-column-sections"],
      evidenceStatements: [
        "Prepares equal-height columns with documented cross-sections and comparable material, mass, and end restraints, then applies the same centered incremental loading procedure.",
        "Records the first observable sideways buckling load for each sample, compares the results with its section shape, and identifies an uncontrolled difference that limits the comparison.",
      ],
    },
    // The ratio uses a common force basis for supported load and model self-weight. A final
    // mastery item requires a demonstrated improvement, with unsuccessful iterations retained as
    // process evidence.
    {
      id: "aivo.engineering.7.raise-strength-ratio",
      title: "Get more load capacity from each unit of model weight",
      description: "I can revise a bridge so its measured load capacity improves relative to the material it carries.",
      subject: "stem_engineering",
      gradeBand: "7",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.5.rank-bridge-types", "aivo.engineering.5.graph-beam-sag"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.7.raise-strength-ratio"],
      evidenceStatements: [
        "Measures a bridge model's self-weight and limiting supported load using consistent force units and a stated failure or deflection criterion, then calculates their ratio.",
        "Changes a documented feature, repeats the same span and loading test, retains the unsuccessful trials, and presents a tested redesign with a higher supported-load-to-self-weight ratio.",
      ],
    },
    // Shake-table models simplify earthquake motion, material scaling, and foundations. The
    // required outcome is limited to the classroom test configuration.
    {
      id: "aivo.engineering.7.survive-shake-table",
      title: "Retain a working model through a repeatable shake",
      description: "I can choose structural features by comparing how model buildings behave when their base moves.",
      subject: "stem_engineering",
      gradeBand: "7",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.6.build-cantilever", "aivo.engineering.6.label-tension-compression"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.7.survive-shake-table"],
      evidenceStatements: [
        "Plans and builds a low model with a stated stability target, then tests it on a teacher-controlled shake table using a documented motion setting and comparable load placement.",
        "Logs which connections or bracing features stayed effective, revises weak points, and demonstrates that the final model meets the same stated test without treating the result as certification of a real building.",
      ],
    },
    // ---- Universe grade 8 ----
    // A resistive sensor alone is not a switching decision stage. Component ratings, output
    // drivers, and any hysteresis are specified in the approved circuit.
    {
      id: "aivo.engineering.8.build-sensor-circuit",
      title: "Turn a sensed change into an output decision",
      description: "I can make an output change state when a measured environmental input crosses a chosen threshold.",
      subject: "stem_engineering",
      gradeBand: "8",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.7.build-voltage-divider", "aivo.engineering.7.dim-with-resistance"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.8.build-sensor-circuit"],
      evidenceStatements: [
        "Builds a teacher-verified low-voltage light- or temperature-sensing circuit using an LDR or thermistor and a suitable comparator or switching stage, labeling the sensor, threshold, and output paths.",
        "Varies the input safely on both sides of the selected threshold, records the output states and relevant sensor readings, and adjusts or accounts for the switching point.",
      ],
    },
    // Resistance measurements require an unpowered network isolated from unintended parallel
    // paths; charged capacitors must be discharged by the approved procedure.
    {
      id: "aivo.engineering.8.compute-equivalent-resistance",
      title: "Replace two resistors with one equivalent value",
      description: "I can predict what a resistance meter will read across two resistors connected in different ways.",
      subject: "stem_engineering",
      gradeBand: "8",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.7.verify-ohms-law"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.8.compute-equivalent-resistance"],
      evidenceStatements: [
        "Uses the component values to calculate one equivalent resistance for a series pair and another for a parallel pair, labeling the measured end nodes on both diagrams.",
        "Disconnects all sources and isolates each resistor network before measuring across those nodes, then compares the predictions with readings and the stated component tolerances.",
      ],
    },
    // Document the forward-voltage/current range and resistor tolerance; a conservative minimum
    // forward voltage avoids underestimating current. No universal LED voltage or current is
    // assumed.
    {
      id: "aivo.engineering.8.size-led-resistor",
      title: "Set a protective current limit for an LED",
      description: "I can select a resistor that lets an LED operate within its documented limits and check the resulting current.",
      subject: "stem_engineering",
      gradeBand: "8",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.7.dim-with-resistance", "aivo.engineering.7.verify-ohms-law"],
      subDomain: "circuits",
      universeRefs: ["u.engineering.aivo.circuits.8.size-led-resistor"],
      evidenceStatements: [
        "Uses the maximum intended supply voltage and a verified minimum LED forward voltage for the stated operating range to calculate the required minimum series resistance; selects a standard resistor whose tolerance-low value meets that limit and whose power rating is adequate.",
        "Assembles the approved current-limited circuit, measures the LED current with the correct meter connection, and verifies it stays within the selected operating and component limits.",
      ],
    },
    {
      id: "aivo.engineering.8.judge-machine-designs",
      title: "Support a machine choice with measured tradeoffs",
      description: "I can recommend a mechanical design by weighing what its performance gains cost and what risks remain.",
      subject: "stem_engineering",
      gradeBand: "8",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.6.compute-ramp-efficiency", "aivo.engineering.7.raise-strength-ratio"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.8.judge-machine-designs"],
      evidenceStatements: [
        "Compares candidate machines under the same useful-work target, collecting or interpreting efficiency data, a documented material-cost estimate, and a task-specific safety assessment.",
        "Uses an annotated decision table or accessible explanation to justify a choice across all three considerations and identifies the criterion or evidence change that could alter that choice.",
      ],
    },
    // Simple multiplication requires compatible definitions and the stated series coupling; it is
    // not a blanket rule for branching mechanisms or arbitrary torque/speed ratios.
    {
      id: "aivo.engineering.8.multiply-stage-advantage",
      title: "Track force gain through connected machine stages",
      description: "I can predict the final force from connected machine stages and show where each factor enters the calculation.",
      subject: "stem_engineering",
      gradeBand: "8",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.6.compare-ideal-actual", "aivo.engineering.7.chain-three-machines"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.8.multiply-stage-advantage"],
      evidenceStatements: [
        "For a specified ideal compound machine, labels stage input and output forces, identifies the coupling that transfers one stage's output to the next, and calculates each stage's force ratio.",
        "Multiplies the compatible ratios to predict overall advantage, traces a sample input force through the stages, and distinguishes this ideal prediction from a measured result affected by losses.",
      ],
    },
    {
      id: "aivo.engineering.8.spec-predict-verify",
      title: "Check a lifting design against its own prediction",
      description: "I can turn a lifting brief into a tested machine and account for the difference between predicted and measured performance.",
      subject: "stem_engineering",
      gradeBand: "8",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.8.multiply-stage-advantage", "aivo.engineering.8.judge-machine-designs"],
      subDomain: "simple-machines",
      universeRefs: ["u.engineering.aivo.simple-machines.8.spec-predict-verify"],
      evidenceStatements: [
        "Translates a written brief into a load target and design constraints, selects a mechanism, and records the expected mechanical advantage with its geometric assumptions before construction.",
        "Builds the low-load model, measures input and output forces under the specified lift, and compares both the achieved task and actual advantage with the brief and prediction.",
      ],
    },
    {
      id: "aivo.engineering.8.meet-three-constraints",
      title: "Balance a tower's height, load capacity, and budget",
      description: "I can revise a tower until its size, supported load, and material allowance all satisfy one brief.",
      subject: "stem_engineering",
      gradeBand: "8",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.7.raise-strength-ratio", "aivo.engineering.5.build-to-budget"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.8.meet-three-constraints"],
      evidenceStatements: [
        "Records the brief's minimum height, required test load, and maximum material cost, then sketches and builds an initial model with an itemized material tally.",
        "Logs each revision with its measured height, load-test result, and updated cost, presenting a final iteration that passes all three conditions in the same configuration.",
      ],
    },
    // State which loads and restraints the model includes. Force balance alone is insufficient;
    // the support choice must also account for turning balance and stability.
    {
      id: "aivo.engineering.8.sketch-beam-forces",
      title: "Use a load sketch to plan beam supports",
      description: "I can decide where to support a model beam by showing how its loads and reactions must balance.",
      subject: "stem_engineering",
      gradeBand: "8",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.6.label-tension-compression", "aivo.engineering.4.compare-load-positions"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.8.sketch-beam-forces"],
      evidenceStatements: [
        "Draws a free-body sketch for a simple loaded beam, marking applied forces, their locations, and candidate support reactions with clear directions.",
        "Uses the sketch and a teacher-provided balance model to compare support placements, chooses a stable arrangement for the stated loading, and checks the prediction with a small classroom model.",
      ],
    },
    // A photograph may omit critical connections or foundations; supplied verified information
    // must support any asserted complete load path.
    {
      id: "aivo.engineering.8.trace-load-path",
      title: "Follow structural support from the load to the ground",
      description: "I can connect the visible parts of a structure into a supported route for its loads.",
      subject: "stem_engineering",
      gradeBand: "8",
      frameworkRefs: [],
      prerequisites: ["aivo.engineering.6.label-tension-compression", "aivo.engineering.8.sketch-beam-forces"],
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.8.trace-load-path"],
      evidenceStatements: [
        "Uses a bridge or tower photograph with a verified structural diagram to trace a chosen deck or platform load through the relevant members, connections, supports, and foundation to the ground.",
        "Annotates how each visible member participates and marks hidden connections or competing routes that cannot be established from the photograph alone, using labels, arrows, or AAC-supported explanation.",
      ],
    },
  ],
};
