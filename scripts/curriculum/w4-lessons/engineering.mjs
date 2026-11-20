/**
 * K12-9 Wave 4 authored skill-lesson source: STEM & Engineering Grades 9–12
 * (`engineering`, 25 skills: 7 Grade 9 + 6 Grade 10 + 6 Grade 11 + 6 Grade 12).
 *
 * High-school NGSS HS-ETS1 & STEM engineering lessons for Forge covering:
 * - Grade 9 (7): breadboarding from schematics, component power/thermal ratings,
 *   RC capacitor charging graphs, tensile-strength ranking, trigonometric force
 *   resolution, roof-truss sizing, and NGSS HS-ETS1-2 integrated system design.
 * - Grade 10 (6): two-loop Kirchhoff circuit laws, bridge safety factors and
 *   load assumptions, column compressive stress vs. Euler buckling, truss method
 *   of joints, series-parallel resistor networks, and transistor switching.
 * - Grade 11 (6): shear and bending-moment diagrams, code-style wind and snow
 *   environmental loads, oscilloscope waveform measurement, controlled bridge
 *   simulation comparisons, circuit simulation-to-bench reconciliation, and
 *   digital logic-gate truth-table verification.
 * - Grade 12 (6): capstone sensing electronic device, capstone structural build
 *   and staged load test, systematic half-split circuit debugging, structural
 *   design review and revision, strength-to-weight optimization iterations, and
 *   microcontroller sensor-to-actuator I/O programming.
 */

export const lessons = {
  // =========================================================================
  // GRADE 9 STEM & ENGINEERING (7 skills — key balance: 0:12, 1:12, 2:11)
  // =========================================================================

  "aivo.engineering.9.breadboard-from-schematic": {
    materials:
      "solderless breadboard with split power rails, 330 ohm and 1.0 kohm resistors, pushbutton switch, two LEDs, jumper wires, and a digital multimeter set to continuity",
    stimulus:
      "Breadboard Node-Mapping & Pre-Power Continuity Log (5.0 V Bench Supply Disconnected)\nSchematic Netlist:\n- Node N1 (+5 V rail) -> R1 (330 ohm) -> Node N2\n- Node N2 -> Switch S1 -> Node N3 -> Green LED D1 (anode at N3, cathode at N4) -> Node N4 (GND rail)\n- Node N2 -> R2 (1.0 kohm) -> Node N5 -> Amber LED D2 (anode at N5, cathode at N4)\nBoard Bus Geometry: Terminal rows a–e share one internal strip; rows f–j share a separate strip across the center trench; outer power rails have a physical split between rows 30 and 31.\nPre-Power Continuity Readings:\n- Pair A: Row 12a (R1 lead 2) to Row 12e (S1 pin 1 and R2 lead 1) -> 0.2 ohm (continuous, Node N2)\n- Pair B: Row 18c (D1 anode) to Row 18h (D1 cathode across trench) -> OL (isolated as required)\n- Pair C: +5 V upper rail (row 5) to +5 V lower rail (row 40) -> OL (split rail, unbridged)\n- Pair D: +5 V upper rail to GND upper rail -> 0.3 ohm (direct rail-to-rail short)",
    teach:
      "Building a reliable circuit starts by translating every electrical node on a schematic into matching tie-strips on a solderless breadboard. Each numbered half-row (a–e or f–j) joins five holes underneath, while the center trench isolates left and right halves so two-lead parts and chips can bridge cleanly without shorting. Outer power rails run lengthwise, yet many full-size boards split each rail at row 30, requiring an explicit jumper wire if lower rows need supply voltage. Before connecting power, engineers run an unpowered continuity audit to confirm intended node links, check LED polarity, and verify an open reading between supply and ground rails.",
    guided: {
      prompt:
        "Inspect the Pre-Power Continuity Log while the 5.0 V supply is still disconnected. Why must the team resolve Pair D (0.3 ohm across the +5 V and GND rails) before turning the supply on?",
      choices: [
        "A 0.3 ohm rail-to-rail path forms a direct short circuit that bypasses every resistor and draws dangerous current",
        "A 0.3 ohm rail-to-rail path proves the green LED anode is reversed and will block all current through R1",
        "A 0.3 ohm rail-to-rail path indicates the split power rail at row 30 needs an extra jumper across the center trench",
      ],
      correct: 0,
      hint: "Think about what happens when positive supply and ground connect through nearly zero ohms without a load.",
    },
    practice: {
      prompt:
        "While wiring Node N1 to Node N2, a builder plugs both leads of resistor R1 into holes 10b and 10d on the same side of the center trench. What electrical issue does that placement create?",
      choices: [
        "The center trench opens the circuit so zero current can reach Node N2 from the supply",
        "The shared horizontal tie-strip shorts both resistor leads together and bypasses the 330 ohm part",
        "The vertical power bus reverses supply polarity across R1 and doubles its resistance to 660 ohms",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each breadboard construction feature to the electrical connection rule that governs it.",
      pairs: [
        ["Holes 14a through 14e on one half-row", "Linked internally as a single common electrical node"],
        ["Holes 14e and 14f across the center trench", "Electrically isolated unless bridged by a part or wire"],
        ["Power rail break between rows 30 and 31", "Needs a bridge jumper to supply voltage to lower rows"],
        ["Anode and cathode leads of LED D1", "Must occupy separate nodes with cathode wired toward GND"],
      ],
    },
    check: {
      prompt:
        "In the Continuity Log, Pair C reads OL between row 5 and row 40 on the +5 V rail while a jumper for LED D2 pulls power from row 40. Which single breadboard fix corrects Pair C safely?",
      choices: [
        "Move LED D2's cathode from GND directly onto row 40 so current returns through the lower rail",
        "Install a jumper between row 5 on the +5 V rail and row 40 on the GND rail to close the gap",
        "Bridge the +5 V rail gap between row 30 and row 31 with a jumper, then retest Pair C and rail isolation",
      ],
      correct: 2,
    },
    reteach:
      "Treat a schematic as a map of electrical junctions rather than a picture of physical wire bends. Whenever two component leads touch the same named node on paper, they belong in the same five-hole row or rail segment on the board; whenever a component connects two different nodes, its leads must span separate rows or cross the center trench. Always verify connections with the power off using a multimeter's continuity mode. Confirming zero ohms along every planned node and open-loop resistance between +5 V and GND catches shorts before heat or sparks occur.",
    transfer: {
      setting: "Prototype sensor harness",
      prompt:
        "A robotics team moves an 8-pin dual-inline-package (DIP) comparator onto a breadboard to monitor an optical line sensor. How must the chip be seated so opposing pins remain electrically separate?",
      choices: [
        "Straddle the center trench so pins 1–4 sit in rows a–e and pins 5–8 sit in rows f–j",
        "Place all eight pins inside column c along a single row strip on the left half of the board",
        "Insert pins 1–4 directly into the red +5 V rail and pins 5–8 directly into the blue GND rail",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which pre-power verification sequence confirms that a multi-component breadboard matches its schematic before energizing the bench supply?",
      choices: [
        "Turn the supply to 5.0 V first, touch each resistor for warmth, and swap jumpers if the LED stays dark",
        "Keep power off, check continuity on every netlist node and LED polarity, and verify open-circuit rails",
        "Measure resistance across both LEDs together while connected to the live supply and compare with 330 ohms",
      ],
      correct: 1,
      rubric: {
        what: "Mapping schematic nodes accurately to breadboard tie-strips and completing an unpowered continuity audit",
        notYet:
          "Places both leads of a component in one tied strip, overlooks split power rails, or powers the circuit before checking rail isolation.",
        partly:
          "Maps most schematic nodes cleanly onto separate rows, needing one cue to bridge split power rails or verify rail-to-rail isolation unpowered.",
        yes: "Translates every netlist node accurately across breadboard buses, verifies diode polarity, and confirms continuity plus open supply rails before power-up.",
      },
    },
  },

  "aivo.engineering.9.check-power-ratings": {
    materials:
      "12 V DC power supply audit sheet, standard resistor wattage chart (0.25 W, 0.5 W, 1.0 W, 2.0 W, 5.0 W), scientific calculator, and infrared thermometer log",
    stimulus:
      "Power Dissipation Pre-Power Audit — 12.0 V DC Control Panel\nThermal Derating Policy: For continuous duty, operating power must stay at or below 75% of a component's rated wattage (0.25 W max = 0.188 W; 0.50 W max = 0.375 W; 1.0 W max = 0.750 W; 2.0 W max = 1.50 W; 5.0 W max = 3.75 W).\nBench Design Table:\n- R1 (120 ohm): V = 6.0 V, I = 0.050 A -> P = 0.300 W | Installed part: 0.25 W\n- R2 (240 ohm): V = 9.6 V, I = 0.040 A -> P = 0.384 W | Installed part: 0.50 W\n- R3 (600 ohm): V = 6.0 V, I = 0.010 A -> P = 0.060 W | Installed part: 0.25 W\n- R4 (50 ohm shunt): V = 10.0 V, I = 0.200 A -> P = 2.00 W | Installed part: 5.0 W",
    teach:
      "Every resistor converts electrical energy into thermal energy at a rate given by P = V * I, which Ohm's law also expresses as P = I^2 * R or P = V^2 / R. A component's wattage rating tells you the maximum steady heat rate it can shed to surrounding air without scorching, drifting out of tolerance, or cracking open. In professional enclosures where airflow is limited, engineers apply thermal derating—keeping steady operating power below 75% (or even 50%) of the package rating. Auditing every element's dissipation before energizing the board prevents component burnout and hidden fire hazards.",
    guided: {
      prompt:
        "Review the Power Dissipation Pre-Power Audit table under the 75% continuous-duty derating policy. Which installed resistors must be upgraded before power-up?",
      choices: [
        "Only R4, because 2.00 W is the highest wattage value listed in the entire panel",
        "Only R1, because R2 operates at 0.384 W which sits below its 0.50 W absolute rating",
        "Both R1 and R2, because R1 exceeds 0.25 W outright and R2 exceeds the 0.375 W derated limit for 0.50 W",
      ],
      correct: 2,
      hint: "Compare each part's operating power against 75% of its installed wattage rating from the policy line.",
    },
    practice: {
      prompt:
        "A circuit design passes 0.15 A steadily through a 40 ohm current-limiting resistor. Under the 75% continuous-duty derating policy, what is the smallest standard wattage rating (0.5 W, 1.0 W, or 2.0 W) that complies?",
      choices: [
        "2.0 W, because P = (0.15)^2 * 40 = 0.90 W exceeds the 0.75 W derated limit of a 1.0 W part",
        "1.0 W, because P = 0.15 * 40 = 6.0 W divided by ten falls cleanly under a 1.0 W limit",
        "0.5 W, because P = (0.15)^2 * 40 = 0.45 W remains below the 0.50 W package ceiling",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each power calculation or thermal practice to the engineering outcome it produces.",
      pairs: [
        ["Applying P = I^2 * R to a known current", "Finds resistor heat rate directly without measuring voltage"],
        ["Applying P = V^2 / R across a fixed rail", "Shows halving resistance doubles heat dissipation at constant V"],
        ["Keeping load power below 75% of rating", "Preserves thermal safety margin in warm enclosed housings"],
        ["Running a 0.25 W resistor at 0.30 W", "Risks scorching the body, value drift, or open-circuit burnout"],
      ],
    },
    check: {
      prompt:
        "In the Pre-Power Audit table, what is the minimum standard wattage replacement needed for R1 (120 ohm, 0.300 W) and R2 (240 ohm, 0.384 W) to satisfy the 75% policy?",
      choices: [
        "Upgrade R1 to 0.25 W metal-film and upgrade R2 to 0.50 W carbon-film with the same ohm values",
        "Upgrade R1 to 0.50 W (limit 0.375 W) and upgrade R2 to 1.0 W (limit 0.750 W) keeping ohm values fixed",
        "Double both resistance values to 240 ohm and 480 ohm while retaining the original 0.25 W packages",
      ],
      correct: 1,
    },
    reteach:
      "Think of a resistor's wattage rating like a radiator's cooling capacity: electrical power P = V * I tells you how much heat pours into the part every second, and the wattage stamp tells you how much heat it can safely dump into the air. Remember that current squares in P = I^2 * R, so doubling the current through a resistor quadruples its heat output. Always calculate P in watts first, then divide by the derating factor (such as 0.75) to find the minimum required rating. Never swap to a different resistance just to cut heat unless the rest of the circuit permits a new current.",
    transfer: {
      setting: "Enclosed automotive dashboard dimmer",
      prompt:
        "An enclosed instrument-panel dimmer passes 0.30 A through an 18 ohm ballast resistor, where hot cabin air requires 50% derating (operating power <= 50% of rated watts). Which standard rating (1 W, 2 W, or 5 W) is required?",
      choices: [
        "1 W, because 0.30 A * 18 ohm equals 0.54 W, staying within a 1 W automotive resistor",
        "2 W, because 1.62 W of operating heat stays safely below a 2 W absolute ceiling",
        "5 W, because P = (0.30)^2 * 18 = 1.62 W requires at least a 3.24 W rating at 50% derating",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A board needs an effective 100 ohm load carrying 0.080 A (V = 8.0 V, total power = 0.64 W), but the lab stocks only 0.50 W resistors rated to 0.375 W continuous. How can two identical 0.50 W resistors meet both resistance and thermal specs?",
      choices: [
        "Wire two 200 ohm, 0.50 W resistors in parallel so net resistance is 100 ohm and each dissipates 0.32 W",
        "Wire two 50 ohm, 0.50 W resistors in parallel so net resistance is 100 ohm and each dissipates 0.16 W",
        "Wire two 100 ohm, 0.50 W resistors in series so net resistance stays 100 ohm and each dissipates 0.32 W",
      ],
      correct: 0,
      rubric: {
        what: "Computing element power dissipation and selecting derated wattage packages or parallel sharing before power-up",
        notYet:
          "Compares voltage or current alone against wattage ratings, or leaves a component loaded above its thermal rating.",
        partly:
          "Computes operating power accurately with P = VI or I^2R, needing one cue to apply continuous-duty derating or split load across parallel resistors.",
        yes: "Calculates power dissipation accurately, enforces thermal derating margins, and selects compliant ratings or balanced parallel combinations before energizing.",
      },
    },
  },

  "aivo.engineering.9.graph-capacitor-charge": {
    materials:
      "10.0 V DC supply, 4.0 kohm resistor, 500 uF electrolytic capacitor, SPDT discharge/charge switch, voltmeter, stopwatch log, and linear graph paper",
    stimulus:
      "RC Capacitor Charging Bench Dataset\nCircuit Parameters: Supply V_S = 10.0 V | Series R = 4.0 kohm (4,000 ohm) | Capacitance C = 500 uF (0.00050 F) | Initial Charge V_C(0) = 0.00 V\nComputed Time Constant: tau = R * C = 4,000 * 0.00050 = 2.0 s\nTheoretical Relation: V_C(t) = V_S * (1 - e^(-t / tau))\nLogged Voltage vs. Time Points:\n- t = 0.0 s: V_C = 0.00 V | Charging current I = 2.50 mA\n- t = 1.0 s: V_C = 3.93 V | Charging current I = 1.52 mA\n- t = 2.0 s (1 tau): V_C = 6.32 V (63.2% of V_S) | I = 0.92 mA\n- t = 4.0 s (2 tau): V_C = 8.65 V (86.5% of V_S) | I = 0.34 mA\n- t = 6.0 s (3 tau): V_C = 9.50 V (95.0% of V_S) | I = 0.12 mA\n- t = 10.0 s (5 tau): V_C = 9.93 V (99.3% of V_S) | I = 0.02 mA",
    teach:
      "When a discharged capacitor charges through a series resistor from a steady DC supply, its voltage climbs along an exponential curve rather than a straight line. At t = 0 s, the empty capacitor sits at 0 V, placing the entire supply voltage across the resistor so initial charging current is maximum (I_0 = V_S / R). As charge builds on the capacitor plates, V_C rises and shrinks the remaining voltage (V_S - V_C) across the resistor, causing the charging current and curve slope to taper steadily toward zero. The RC product tau = R * C sets the characteristic time constant: after one tau, capacitor voltage reaches 63.2% of V_S, and after five tau it reaches 99.3%.",
    guided: {
      prompt:
        "Examine the RC Capacitor Charging Bench Dataset. How does the measured graph confirm that the circuit's time constant tau equals 2.0 s?",
      choices: [
        "Capacitor voltage rises linearly by 5.0 V every 1.0 s until it hits 10.0 V right at t = 2.0 s",
        "Capacitor voltage climbs from 0.00 V to 6.32 V (63.2% of the 10.0 V supply) precisely at t = 2.0 s",
        "Charging current climbs from 0.00 mA up to 2.50 mA right when elapsed time reaches t = 2.0 s",
      ],
      correct: 1,
      hint: "Look at the percentage of final supply voltage reached at t = 1 tau in the dataset.",
    },
    practice: {
      prompt:
        "An engineer replaces the parts with R = 10.0 kohm, C = 400 uF, and V_S = 12.0 V, starting from 0.0 V. What are the new time constant tau and the expected capacitor voltage at t = tau?",
      choices: [
        "tau = 2.5 s and V_C(tau) = 6.00 V, because one time constant always marks half of the supply voltage",
        "tau = 40.0 s and V_C(tau) = 12.00 V, because the capacitor finishes charging at t = 1 tau",
        "tau = 4.0 s and V_C(tau) = 7.59 V, because 10,000 * 0.00040 = 4.0 s and 12.0 * 0.6321 = 7.59 V",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each milestone on a discharged RC charging curve to the voltage or current behavior observed there.",
      pairs: [
        ["At t = 0 s just as switch closes", "V_C is 0 V and charging current starts at its maximum V_S / R"],
        ["At t = 1 tau (t = RC)", "V_C reaches 63.2% of V_S while current falls to 36.8% of initial"],
        ["At t = 3 tau", "V_C climbs to 95.0% of V_S and curve slope becomes quite shallow"],
        ["At t = 5 tau", "V_C reaches 99.3% of V_S, treated as steady state in bench specs"],
      ],
    },
    check: {
      prompt:
        "Why does the slope of the capacitor voltage-versus-time graph grow flatter during every successive 2.0 s interval in the dataset?",
      choices: [
        "Rising capacitor voltage reduces the difference (V_S - V_C) across the resistor, lowering charging current",
        "The resistor heats up continuously and increases its ohm rating tenfold during the 10 s measurement",
        "Electrons leak out of the power supply faster than the plates can store electric charge after 2.0 s",
      ],
      correct: 0,
    },
    reteach:
      "Compare an RC charging circuit to filling a pressurized air tank through a narrow valve. When the tank starts empty, the full supply pressure pushes air in strongly and tank pressure rises steeply. Once the tank pressure nears the supply line pressure, very little pressure difference remains across the valve, so flow slows to a trickle and the curve flattens smoothly toward the ceiling. The product R * C controls the timescale: multiplying ohms by farads gives seconds directly, and crossing 63.2% of V_S from a true 0 V start always marks one time constant.",
    transfer: {
      setting: "Porch-light delay timer",
      prompt:
        "A motion-activated porch light uses an RC timing stage with R = 50.0 kohm and C = 200 uF (tau = 10.0 s). To double the delay time constant to 20.0 s without replacing the capacitor, what resistor value should be installed?",
      choices: [
        "25.0 kohm, because cutting series resistance in half makes the capacitor take twice as long to charge",
        "100.0 kohm, because tau = R * C scales directly with resistance when capacitance stays fixed",
        "200.0 kohm, because the RC time constant depends on the square root of the series resistance",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Before logging a 10.0 V RC charge graph, a lab group forgets to discharge the capacitor, so V_C starts at 2.00 V instead of 0.00 V. If they still read tau as the timestamp where V_C crosses 6.32 V, how is their estimate biased?",
      choices: [
        "It matches the exact 2.0 s time constant because starting voltage never shifts a voltage crossing timestamp",
        "It overestimates tau because the residual 2.00 V charge repels incoming current and doubles total charging time",
        "It underestimates tau because starting 2.00 V above zero lets V_C cross 6.32 V earlier than from 0.00 V",
      ],
      correct: 2,
      rubric: {
        what: "Plotting an RC charging curve from 0 V, identifying exponential flattening, and validating tau = RC at 63.2% of supply",
        notYet:
          "Draws a straight-line charging graph, omits initial capacitor discharge, or confuses 50% voltage with one time constant.",
        partly:
          "Computes tau = RC accurately or sketches the curved rise, needing one cue to connect shrinking resistor voltage drop to flattening slope.",
        yes: "Plots exponential charging from a verified 0 V start, confirms tau = RC at 63.2% of V_S, and explains how initial charge offsets distort graphical timing.",
      },
    },
  },

  "aivo.engineering.9.rank-tensile-strength": {
    materials:
      "calibrated 100 N spring dynamometer, padded tensile grips, digital micrometer, metric ruler, kraft paper, HDPE film, cotton canvas, and nylon ripstop test strips",
    stimulus:
      "Strip Tensile-Test Bench Table (Gauge Length = 100 mm, Uniform Strip Width = 10.0 mm)\nNominal Tensile Stress Formula: sigma_UTS = F_max / A_0 (where A_0 = width * thickness; 1 N/mm^2 = 1 MPa)\nSpecimen Log:\n- Kraft Paper: thickness = 0.20 mm -> A_0 = 2.0 mm^2 | Peak Load F_max = 44 N | sigma_UTS = 22.0 MPa | Clean mid-span tear\n- HDPE Film: thickness = 0.15 mm -> A_0 = 1.5 mm^2 | Peak Load F_max = 42 N | sigma_UTS = 28.0 MPa | Necked at mid-span\n- Cotton Canvas: thickness = 0.60 mm -> A_0 = 6.0 mm^2 | Peak Load F_max = 90 N | sigma_UTS = 15.0 MPa | Clean mid-span break\n- Nylon Ripstop (Trial 1): thickness = 0.25 mm -> A_0 = 2.5 mm^2 | Peak Reading = 55 N | Slipped from top jaw without tearing",
    teach:
      "Comparing materials fairly under tension requires converting raw breaking force into ultimate tensile stress (sigma_UTS = F_max / A_0), where A_0 is the original cross-sectional area (width times thickness). A thick strip can carry a large spring-scale load simply because it contains more material, even when its underlying material strength per square millimeter is lower than a thin film's. Expressing force in newtons over area in square millimeters yields megapascals (MPa) directly, allowing engineers to rank intrinsic material strength independent of specimen size. Valid rankings also inspect where and how each strip broke, flagging grip slippage or clamp-edge tears as invalid trials.",
    guided: {
      prompt:
        "Use the Strip Tensile-Test Bench Table to compare HDPE film and cotton canvas. Why does HDPE film rank higher in tensile strength even though cotton canvas held 90 N while HDPE held 42 N?",
      choices: [
        "Dividing peak force by cross-sectional area gives HDPE 28.0 MPa versus 15.0 MPa for the four-times-thicker canvas",
        "HDPE film stretched longer before breaking, and tensile strength depends solely on stretch rather than force",
        "Cotton canvas is woven from organic fibers, so engineers automatically divide its force reading by four",
      ],
      correct: 0,
      hint: "Compare both the peak breaking force and the starting cross-sectional area A_0 for HDPE and canvas.",
    },
    practice: {
      prompt:
        "A polymer packaging strap measuring 12.0 mm wide and 0.50 mm thick ruptures cleanly at mid-span under a 156 N pull. What is its nominal ultimate tensile strength?",
      choices: [
        "13.0 MPa, obtained by dividing 156 N by the 12.0 mm strip width alone",
        "26.0 MPa, obtained by dividing 156 N by the 6.0 mm^2 cross-sectional area",
        "78.0 MPa, obtained by multiplying 156 N by the 0.50 mm strip thickness",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each tensile-test bench observation to the engineering conclusion it supports.",
      pairs: [
        ["Dividing breaking load (N) by width * thickness (mm^2)", "Normalizes force into intrinsic material strength in MPa"],
        ["Strip tears right against metal clamp serrations", "Signals grip stress concentration rather than true material limit"],
        ["Nylon strip slides out of jaw at 55 N intact", "Establishes only a lower bound until retested with tighter grips"],
        ["Doubling strip width while holding thickness constant", "Doubles breaking force while leaving tensile strength unchanged"],
      ],
    },
    check: {
      prompt:
        "Why must the lab team withhold Nylon Ripstop (Trial 1: 55 N over 2.5 mm^2) from the final material ranking until they retest it with higher-friction jaws?",
      choices: [
        "Because 55 N divided by 2.5 mm^2 equals 22.0 MPa, proving nylon is strictly weaker than HDPE film",
        "Because any fabric wider than 8.0 mm cannot be measured accurately with a 100 N spring dynamometer",
        "Because jaw slippage capped the test at 55 N before rupture, so true strength exceeds 22.0 MPa by an unknown margin",
      ],
      correct: 2,
    },
    reteach:
      "Raw breaking force tells you how strong one specific cut strip is; tensile stress tells you how strong the material itself is. Imagine comparing a single fishing line against a thick cotton rope: the rope holds more weight, yet square millimeter for square millimeter the nylon line resists much higher stress. Measure both width and thickness with a micrometer before pulling, divide peak newtons by cross-sectional square millimeters to get MPa, and always verify that the break occurred cleanly in the middle rather than slipping or tearing inside the jaws.",
    transfer: {
      setting: "Parachute suspension-cord selection",
      prompt:
        "An aerospace club tests two shroud cords to clean mid-span rupture: Cord X has area 4.0 mm^2 and breaks at 280 N, while Cord Y has area 2.5 mm^2 and breaks at 200 N. How do the two cords compare?",
      choices: [
        "Cord X has both higher material tensile strength and higher breaking load because 280 N exceeds 200 N",
        "Cord Y has higher material strength (80 MPa vs. 70 MPa), while Cord X has higher total load capacity (280 N)",
        "Both cords share identical material strength because each breaking force is seventy times its width",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student laminates two identical kraft-paper strips together (doubling thickness from 0.20 mm to 0.40 mm) and observes breaking load climb from 44 N to 88 N, claiming the material became twice as strong. How should the engineering report respond?",
      choices: [
        "Load capacity doubled with area, yet intrinsic tensile strength remained 22.0 MPa because force and area both doubled",
        "The student is correct because doubling peak breaking force directly doubles ultimate tensile strength to 44.0 MPa",
        "Tensile strength actually dropped by half to 11.0 MPa because thicker layers carry less load per millimeter",
      ],
      correct: 0,
      rubric: {
        what: "Computing area-normalized nominal tensile stress (MPa), ranking materials validly, and screening grip anomalies",
        notYet:
          "Ranks materials solely by raw breaking force in newtons without dividing by cross-sectional area, or includes slipped trials as valid maxima.",
        partly:
          "Computes stress as force over area for clean breaks, needing one cue to interpret grip slippage or distinguish load capacity from intrinsic material strength.",
        yes: "Calculates nominal tensile stress accurately in MPa, ranks materials independently of strip size, and flags jaw-slip or grip-tear trials for retesting.",
      },
    },
  },

  "aivo.engineering.9.resolve-member-forces": {
    materials:
      "truss-joint vector board, protractor, 3-4-5 and 5-12-13 slope templates, scientific calculator, and Cartesian force-resolution log",
    stimulus:
      "Angled Truss-Member Force Resolution Sheet (Sign Convention: Right = +x, Up = +y)\nComponent Equations: F_x = +/- F * cos(theta), F_y = +/- F * sin(theta) (angle theta measured from horizontal axis)\nMagnitude Verification: F = sqrt(F_x^2 + F_y^2)\nLogged Member Vectors Acting on Reference Joint:\n- Member AB: 60.0 N pulling up and right at 30 deg above +x (cos 30 = 0.8660, sin 30 = 0.5000)\n- Member CD: 50.0 N pushing down and left along a 4-horizontal to 3-vertical slope (3-4-5 triangle)\n- Member EF: 80.0 N pulling up and left at 60 deg above -x (cos 60 = 0.5000, sin 60 = 0.8660)",
    teach:
      "Forces in angled truss bars pull or push simultaneously horizontally and vertically, so engineers resolve every slanted vector into orthogonal x and y components before checking joint equilibrium. When an angle theta is measured from the horizontal axis, the adjacent horizontal magnitude is F * cos(theta) and the opposite vertical magnitude is F * sin(theta); when geometry is given as a right-triangle slope, multiply F by run/hypotenuse and rise/hypotenuse. Crucially, the arrow's direction in the coordinate plane—not just the trig ratio—sets the algebraic signs of F_x and F_y. A fast Pythagorean check sqrt(F_x^2 + F_y^2) immediately confirms that the resolved components reconstruct the original force magnitude.",
    guided: {
      prompt:
        "Using the Angled Truss-Member Force Resolution Sheet, determine the signed components (F_x, F_y) for Member AB (60.0 N up and right at 30 degrees above +x).",
      choices: [
        "F_x = +30.0 N and F_y = +52.0 N, because vertical components always use cosine for angles under 45 degrees",
        "F_x = -52.0 N and F_y = +30.0 N, because upward truss pulls point into the second quadrant",
        "F_x = +52.0 N and F_y = +30.0 N, because 60.0 * cos(30 deg) = 52.0 N right and 60.0 * sin(30 deg) = 30.0 N up",
      ],
      correct: 2,
      hint: "For a shallow 30 degree angle from horizontal, check which component is larger and confirm signs for up-right.",
    },
    practice: {
      prompt:
        "Resolve Member CD (50.0 N pointing down and left along a 4-horizontal to 3-vertical right triangle) into signed Cartesian components.",
      choices: [
        "F_x = -40.0 N and F_y = -30.0 N",
        "F_x = -30.0 N and F_y = -40.0 N",
        "F_x = +40.0 N and F_y = -30.0 N",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each member-force direction acting on a joint to its required Cartesian sign pair (F_x, F_y).",
      pairs: [
        ["Pulling up and right at 40 degrees", "Positive F_x and positive F_y"],
        ["Pulling up and left at 55 degrees", "Negative F_x and positive F_y"],
        ["Pushing down and right at 35 degrees", "Positive F_x and negative F_y"],
        ["Pushing horizontally straight left", "Negative F_x and zero F_y"],
      ],
    },
    check: {
      prompt:
        "A diagonal brace applies 100.0 N up and right at 60 degrees above the +x axis, and a student writes F_x = +86.6 N and F_y = +50.0 N. What error did the student make?",
      choices: [
        "They forgot to make F_x negative for a force pointing into the first quadrant",
        "They swapped cosine and sine; a steep 60 degree member puts 86.6 N vertically and 50.0 N horizontally",
        "They added components linearly instead of ensuring F_x + F_y equals exactly 100.0 N",
      ],
      correct: 1,
    },
    reteach:
      "Before touching a calculator, sketch the force arrow on small x and y axes to lock in two sanity checks: quadrant signs and relative length. If a member sits steeper than 45 degrees from horizontal, its vertical component must be larger than its horizontal component; if it sits flatter than 45 degrees, its horizontal component must be larger. Assign '+' or '-' strictly from whether the arrowhead points right/left and up/down. Finally, square both components, add them, and take the square root—if the result differs from the original force magnitude, recheck your trigonometry.",
    transfer: {
      setting: "Guy-wire antenna tower anchor",
      prompt:
        "A steel guy wire anchored to a concrete block pulls down and left on a tower bracket with 170 N along a slope of 8.0 m horizontal run and 15.0 m vertical drop (17.0 m wire length). What horizontal and vertical forces act on the bracket?",
      choices: [
        "F_x = -150 N leftward and F_y = -80 N downward",
        "F_x = +80 N rightward and F_y = -150 N downward",
        "F_x = -80 N leftward and F_y = -150 N downward",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "After resolving a 65.0 N diagonal strut pointing up and left along a 12-horizontal to 5-vertical triangle (hypotenuse 13), a student records F_x = -60.0 N and F_y = +25.0 N. How does a complete verification check confirm this answer?",
      choices: [
        "Adding |-60.0| + |+25.0| gives 85.0 N, proving the components exceed the 65.0 N strut safely",
        "Computing sqrt((-60.0)^2 + 25.0^2) gives 65.0 N exactly, and (-, +) matches up-left on a flatter-than-45-degree slope",
        "Dividing 60.0 by 25.0 gives 2.4, which equals the cosine of the horizontal slope angle directly",
      ],
      correct: 1,
      rubric: {
        what: "Resolving angled truss forces into signed orthogonal components via trigonometry/slope ratios and checking vector magnitude",
        notYet:
          "Drops directional negative signs, reverses horizontal and vertical legs, or treats F_x + F_y as equal to the hypotenuse force.",
        partly:
          "Computes correct component magnitudes with sine and cosine, needing one cue to assign quadrant signs or run a Pythagorean check.",
        yes: "Resolves angled member forces accurately with proper coordinate signs and verifies both steepness intuition and Pythagorean magnitude reconstruction.",
      },
    },
  },

  "aivo.engineering.9.size-roof-truss": {
    materials:
      "balsa wood strips, cardstock gusset templates, truss span selection table, metric scale ruler, miter box, and build-inspection jig",
    stimulus:
      "Model Roof Truss Sizing Brief & Standard Layout Table\nProject Brief: Symmetric king-post roof truss spanning S = 48.0 cm between support centerlines, with peak ridge rise h = 10.0 cm centered directly above midpoint (half-span b = 24.0 cm).\nFabrication Tolerances: Member cut length +/- 0.2 cm; ridge horizontal alignment within +/- 0.3 cm of S / 2.\nModel Truss Layout Reference Table:\n- King-Post (2 top rafters, 1 bottom chord, 1 center vertical): Spans 30–50 cm | Max unbraced rafter length 28.0 cm\n- Fink Truss (adds diagonal web struts bracing rafter midpoints): Spans 50–90 cm | Cuts rafter unbraced length in half\n- Scissor Truss (angled bottom chords for vaulted ceiling): Spans 35–60 cm | Generates higher outward thrust at eaves",
    teach:
      "Sizing a symmetric roof truss begins by splitting its triangular profile down the center vertical into two identical right triangles, each having base equal to the half-span (b = S / 2) and vertical height equal to the ridge rise (h). Applying the Pythagorean theorem L = sqrt(b^2 + h^2) gives the exact centerline length of each sloped top-chord rafter before cutting a single strip of wood. Engineers also consult span-layout tables to keep unbraced compression members short enough to resist buckling—for longer spans, switching from a simple king-post to a Fink truss inserts diagonal web struts that brace each rafter halfway along its length. After assembly, verifying support spacing and ridge centering against tolerances ensures uniform load transfer.",
    guided: {
      prompt:
        "According to the Model Roof Truss Sizing Brief (48.0 cm full span, 10.0 cm centered ridge rise), what centerline length must each sloped top-chord rafter be cut?",
      choices: [
        "49.0 cm, calculated from sqrt(48.0^2 + 10.0^2) using the full span instead of the half-span",
        "26.0 cm, calculated from sqrt(24.0^2 + 10.0^2) using the 24.0 cm half-span and 10.0 cm rise",
        "34.0 cm, calculated by adding the 24.0 cm half-span and 10.0 cm ridge rise directly",
      ],
      correct: 1,
      hint: "Each rafter spans only from one support to the center ridge, forming a right triangle with base S / 2.",
    },
    practice: {
      prompt:
        "A steeper model shed specifies a symmetric 36.0 cm span and a 24.0 cm ridge rise. What are each top-chord rafter's length and the roof's rise-to-run pitch ratio?",
      choices: [
        "43.3 cm rafter length and 2:3 pitch ratio, using full 36.0 cm span as the horizontal run",
        "28.0 cm rafter length and 3:4 pitch ratio, swapping half-span and ridge height",
        "30.0 cm rafter length and 4:3 pitch ratio, because half-span is 18.0 cm and sqrt(18^2 + 24^2) = 30.0 cm",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each structural element of a model roof truss to its primary load-carrying or geometric role.",
      pairs: [
        ["Bottom horizontal chord", "Ties both eaves together in tension to stop walls spreading outward"],
        ["Sloped top-chord rafters", "Carry roof-deck load in compression down toward the end supports"],
        ["Central vertical king post", "Suspends the bottom-chord midpoint from the peak to limit sag"],
        ["Cardstock gusset plates", "Distribute axial forces across pinned joints without splitting wood"],
      ],
    },
    check: {
      prompt:
        "For the 48.0 cm span, 10.0 cm rise truss, a builder mistakenly cuts the left rafter to 25.0 cm and the right rafter to 27.0 cm before pinning their feet 48.0 cm apart. What geometric error appears at the peak?",
      choices: [
        "The ridge shifts off-center toward the shorter 25.0 cm rafter rather than aligning above the 24.0 cm midpoint",
        "The ridge stays centered at 24.0 cm while its height rises automatically to 11.0 cm above the bottom chord",
        "Both rafters bow symmetrically downward so the total clear span shrinks to 46.0 cm between supports",
      ],
      correct: 0,
    },
    reteach:
      "Always draw the truss's centerline triangle before cutting lumber or balsa. Remember the most common sizing mistake: using the full span S instead of the half-span S / 2 in the Pythagorean formula. With S = 48 cm, each rafter travels only 24 cm horizontally to meet at the ridge, forming a neat 10–24–26 right triangle. Once member lengths are right, check the layout table for maximum unbraced length: long slender rafters buckle under roof loads unless intermediate web struts break them into shorter triangles.",
    transfer: {
      setting: "Community garden tool-shed roof",
      prompt:
        "A carpentry class frames a full-scale symmetric shed spanning 6.0 m across its walls with a 1.6 m center ridge rise. What exact centerline rafter length spans from each wall plate to the peak?",
      choices: [
        "3.4 m, because half-span is 3.0 m and sqrt(3.0^2 + 1.6^2) = sqrt(11.56) = 3.4 m",
        "4.6 m, because adding the 3.0 m half-span and 1.6 m peak rise yields total slope length",
        "6.2 m, because sqrt(6.0^2 + 1.6^2) spans the entire 6.0 m building width",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "If the model truss span scales up from 48.0 cm to 72.0 cm at the same 5:12 pitch (half-span 36.0 cm, rise 15.0 cm, rafter length 39.0 cm), why does the Layout Reference Table call for changing from a King-Post to a Fink truss?",
      choices: [
        "A 72.0 cm bottom chord exceeds the 50.0 cm maximum length of standard model balsa stock",
        "A King-Post layout only supports flat horizontal roofs once clear spans surpass 50.0 cm",
        "Each 39.0 cm rafter exceeds the 28.0 cm unbraced limit, so Fink web struts prevent buckling",
      ],
      correct: 2,
      rubric: {
        what: "Sizing symmetric roof-truss rafters from span and rise geometry and selecting appropriate braced layouts from tables",
        notYet:
          "Substitutes full span for half-span in rafter calculations, ignores asymmetry from unequal cuts, or overlooks unbraced length limits.",
        partly:
          "Calculates symmetric rafter lengths accurately using half-span, needing one cue to interpret table bracing limits or ridge-alignment tolerances.",
        yes: "Computes exact rafter geometry from half-span and rise, checks build tolerances, and justifies switching truss layouts when unbraced limits are exceeded.",
      },
    },
  },

  "ngss.hs-ets1-2.integrated-design": {
    materials:
      "municipal transit kiosk design brief, subsystem interface specification catalog, energy-budget worksheet, and ADA reach-zone diagram",
    stimulus:
      "Municipal Solar Bus-Stop Kiosk — Systems Brief & Subsystem Catalog\nSystem Requirements:\n1. Total hardware cost <= $420.\n2. Continuous 12-hour overnight operation: battery usable Wh >= 12-hour load Wh, and winter daily solar harvest >= load Wh.\n3. ADA accessibility: tactile + audio arrival button mounted 105 cm above sidewalk inside wheelchair reach zone.\n4. Interface & sealing: all connected power buses must match voltage directly (12 V DC bus) with IP65 weatherproof connectors.\nSubsystem Options:\n- Harvesting: Solar-A ($130, 12 V regulated, 240 Wh/day winter min, IP65) | Solar-B ($95, 24 V output only, 240 Wh/day winter min, IP65)\n- Storage: Batt-1 ($110, 12 V, 180 Wh usable) | Batt-2 ($195, 12 V, 260 Wh usable)\n- Lighting + ADA Audio Module: Unit-X ($125, 12 V, 12 W total -> 144 Wh per 12 h) | Unit-Y ($105, 12 V, 18 W total -> 216 Wh per 12 h)",
    teach:
      "Complex real-world engineering challenges rarely yield to one monolithic part; instead, engineers decompose a system into manageable subsystems—such as energy harvesting, energy storage, user-interface hardware, and weatherproof housing—and verify every boundary where they meet. Solving each subproblem cheaply in isolation often causes system failure if voltage levels, mechanical mounts, energy budgets, or human-accessibility rules conflict at the interfaces. A complete integrated design checks both local subsystem specs and global constraints like total budget, 12-hour energy balance, and universal access simultaneously. When requirements change mid-project, clear subsystem boundaries let engineers pinpoint which exact module becomes the bottleneck.",
    guided: {
      prompt:
        "Evaluate the Subsystem Catalog against all four system requirements. Why does Solar-A + Batt-1 + Unit-X form a viable integrated system whereas Solar-A + Batt-1 + Unit-Y falls short?",
      choices: [
        "Unit-X fits $365 and 144 Wh inside Batt-1's 180 Wh limit on 12 V, while Unit-Y needs 216 Wh and runs dry at 10 hours",
        "Unit-X stays within the $420 cap on 24 V wiring, while pairing Unit-Y with Batt-1 drives total hardware cost to $435",
        "Unit-Y produces 216 Wh of heat per night on its own, overloading Solar-A's 240 Wh winter daily harvest controller",
      ],
      correct: 0,
      hint: "Sum both total dollar cost and 12-hour energy demand (Wh) for each combination and check every requirement.",
    },
    practice: {
      prompt:
        "Why can a team NOT simply substitute Solar-B ($95) into the Solar-A + Batt-1 + Unit-X design to save $35 without adding another engineered subsystem?",
      choices: [
        "Solar-B delivers less winter solar harvest per day than the 144 Wh demanded by Unit-X overnight",
        "Solar-B outputs 24 V onto a 12 V battery bus, causing a voltage mismatch that needs a converter",
        "Solar-B lacks IP65 weatherproof connectors and cannot mount above a 105 cm ADA kiosk reach zone",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each decomposed bus-stop kiosk subsystem to the boundary specification that guarantees clean integration.",
      pairs: [
        ["Solar harvesting subsystem", "Delivers 12 V regulated power with >= 144 Wh winter daily harvest"],
        ["Battery storage subsystem", "Stores >= 144 Wh usable energy at 12 V across 12 dark hours"],
        ["Lighting and ADA audio module", "Draws 12 W on 12 V with tactile button placed at 105 cm height"],
        ["Weatherproof mechanical enclosure", "Maintains IP65 sealing around splices without blocking wheelchair access"],
      ],
    },
    check: {
      prompt:
        "Suppose transit planners add a 4 W cellular arrival-sign modem running all 12 overnight hours (+48 Wh, raising total overnight demand to 192 Wh) to the Solar-A + Batt-1 + Unit-X system. Which subsystem becomes the bottleneck?",
      choices: [
        "Solar-A, because 192 Wh overnight load exceeds its 240 Wh winter daily solar harvest",
        "Unit-X, because adding a parallel 4 W modem cuts its canopy light voltage from 12 V down to 6 V",
        "Batt-1, because 192 Wh total overnight demand exceeds its 180 Wh usable capacity despite sufficient solar harvest",
      ],
      correct: 2,
    },
    reteach:
      "When tackling a multi-constraint project, draw a block diagram first and label every arrow between blocks with numbers: volts, watts, watt-hours, physical clearances, and dollars. Check each block locally—does the button meet ADA height, does the battery hold 12 hours of load—and then sum across blocks for global budgets. Picking the lowest-price option inside one box (like a 24 V panel or a higher-wattage lamp) often breaks a neighboring box or blows the total budget when compensating adapters or bigger batteries are forced in.",
    transfer: {
      setting: "Autonomous farm irrigation station",
      prompt:
        "Four student subteams split a smart irrigation station into soil sensing, solar power, valve actuation, and radio telemetry. When the valve team swaps a 5 V solenoid for a 12 V solenoid late in the build, which systems practice prevents integration breakdown?",
      choices: [
        "Maintaining a shared interface control document specifying voltage, current, and connectors before fabrication",
        "Allowing each subteam to optimize hardware privately and delaying electrical checks until field installation",
        "Requiring every subsystem to carry its own separate disposable battery pack so voltage buses stay unconnected",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "The city asks to add a $40, 2 W heated braille pad running all 12 overnight hours (+24 Wh) to the Solar-A + Batt-1 + Unit-X kiosk ($365, 144 Wh overnight load). Verify whether the integrated system absorbs this addition without replacing existing modules.",
      choices: [
        "No—total energy hits 192 Wh exceeding Batt-1, forcing an upgrade to Batt-2 that breaks the $420 cap",
        "Yes—total demand becomes 168 Wh (within 180 Wh battery and 240 Wh solar) and total cost reaches $405 (within $420)",
        "No—adding a 2 W load pushes total cost to $430 and drops the 12 V bus below operating voltage",
      ],
      correct: 1,
      rubric: {
        what: "Decomposing a complex engineering problem into compatible subsystems and verifying interface, energy, accessibility, and cost constraints",
        notYet:
          "Selects lowest-cost parts individually while ignoring voltage mismatches, overnight energy shortfalls, or total budget caps.",
        partly:
          "Decomposes the problem into clear subsystems and checks cost, needing one cue to reconcile energy budgets or voltage interfaces across modules.",
        yes: "Decomposes complex requirements into compatible subsystems, verifies every interface and global budget quantitatively, and identifies bottlenecks when specs change.",
      },
    },
  },

  // =========================================================================
  // GRADE 10 STEM & ENGINEERING (6 skills — key balance: 0:10, 1:10, 2:10)
  // =========================================================================

  "aivo.engineering.10.apply-kirchhoff-laws": {
    materials:
      "dual-channel DC bench power supply, three 400 ohm 0.5 W resistors, digital multimeter (ammeter and voltmeter modes), breadboard, and two-loop Kirchhoff analysis sheet",
    stimulus:
      "Two-Loop Shared-Branch Circuit & Bench Verification Table\nTopology: Left supply V1 = 18.0 V through R1 = 400 ohm into top Junction A; Right supply V2 = 12.0 V through R2 = 400 ohm into top Junction A; Shared center branch R3 = 400 ohm from Junction A down to reference Junction B (0.0 V).\nAssumed Directions: I1 enters A from left; I2 enters A from right; I3 leaves A downward through R3.\nKirchhoff Equations:\n- KCL at Junction A: I1 + I2 = I3\n- KVL Left Loop: +18.0 V - I1*(400) - I3*(400) = 0\n- KVL Right Loop: +12.0 V - I2*(400) - I3*(400) = 0\nSolved & Meter-Verified Values: Node V_A = 10.0 V | I1 = 20.0 mA (V_R1 = 8.0 V) | I2 = 5.0 mA (V_R2 = 2.0 V) | I3 = 25.0 mA (V_R3 = 10.0 V)",
    teach:
      "When a circuit contains two independent power sources sharing a common branch, simple series-parallel rules no longer reduce the network, so engineers apply Kirchhoff's Current Law (KCL) and Kirchhoff's Voltage Law (KVL). KCL states that charge never piles up at a junction: the sum of currents entering any node equals the sum of currents leaving it. KVL states that energy is conserved around every closed path: adding every voltage rise and subtracting every voltage drop around any loop totals exactly zero volts. Choosing arbitrary reference arrows first is always safe—if algebra yields a negative current, the magnitude is right and real current simply flows opposite to the drawn arrow.",
    guided: {
      prompt:
        "Inspect the Two-Loop Shared-Branch Circuit table. How do the meter-verified voltage drops confirm KVL around the left loop (V1, R1, and R3)?",
      choices: [
        "Starting at Junction B, +18.0 V rise minus 8.0 V across R1 minus 10.0 V across R3 sums to exactly 0.0 V",
        "Starting at Junction B, +18.0 V rise plus 12.0 V from V2 minus 10.0 V across R3 sums to 20.0 V",
        "Starting at Junction A, 20.0 mA plus 5.0 mA minus 25.0 mA confirms zero voltage across every resistor",
      ],
      correct: 0,
      hint: "Trace clockwise from Junction B up through V1, right through R1, and down through R3 back to B.",
    },
    practice: {
      prompt:
        "Now test a second shared-branch circuit: V1 = 15.0 V through R1 = 500 ohm, V2 = 3.0 V through R2 = 500 ohm, and shared R3 = 500 ohm, yielding Junction A at V_A = 6.0 V. With arrows pointing into A from V1 and V2, what is I2 and what does its sign indicate?",
      choices: [
        "I2 = +6.0 mA, indicating 6.0 mA leaves the 3.0 V supply and enters Junction A",
        "I2 = -6.0 mA, indicating 6.0 mA actually flows out of Junction A back into the 3.0 V branch",
        "I2 = +18.0 mA, indicating the 3.0 V source supplies the same current as the 15.0 V source",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Kirchhoff circuit concept or verification reading to its physical meaning.",
      pairs: [
        ["KCL: sum of currents into Junction A equals sum out", "Enforces conservation of electric charge at every node"],
        ["KVL: sum of signed voltages around any closed loop is 0 V", "Enforces conservation of electrical energy per unit charge"],
        ["Negative solved value for an assumed branch current", "Shows actual current flows opposite to the initial arrow"],
        ["Measured V_R1 + V_R3 within 1% of V1 on the bench", "Confirms algebraic loop predictions against physical meters"],
      ],
    },
    check: {
      prompt:
        "In the original 18.0 V / 12.0 V circuit (V_R1 = 8.0 V, V_R2 = 2.0 V, V_R3 = 10.0 V), trace the outer perimeter loop clockwise from B -> V1 -> R1 -> R2 -> V2 -> B. What signed sum confirms KVL on this outer path?",
      choices: [
        "+18.0 V - 8.0 V - 2.0 V - 12.0 V = -4.0 V because outer loops ignore shared branches",
        "+18.0 V + 8.0 V - 2.0 V - 12.0 V = +12.0 V because current reverses inside R2",
        "+18.0 V - 8.0 V + 2.0 V - 12.0 V = 0.0 V because moving left-to-right across R2 goes against I2",
      ],
      correct: 2,
    },
    reteach:
      "Think of KCL like traffic at a three-way intersection: every car entering the junction must exit down one of the outgoing roads, so I1 + I2 = I3. Think of KVL like walking a mountain loop trail back to your car: total elevation gained climbing batteries must equal total elevation lost descending resistors, returning to zero net change. When walking against a branch's current arrow across a resistor, you climb uphill in voltage (+IR) instead of dropping (-IR). Confirming both KCL currents and KVL drops with a real multimeter validates that no hidden short or misread resistor exists.",
    transfer: {
      setting: "Dual-battery solar backup bus",
      prompt:
        "On a backup power panel, a 14.0 V solar charger and a 12.0 V battery feed a common inverter node sitting at 13.0 V. Which way does current flow in the battery branch?",
      choices: [
        "From the 13.0 V common node into the 12.0 V battery, charging the battery while the solar panel powers both load and battery",
        "From the 12.0 V battery up into the 13.0 V node, because every battery in a circuit must always discharge",
        "Zero current flows in either direction because two unequal DC sources cancel completely at a shared node",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During bench verification of the 18.0 V / 12.0 V circuit, a student measures I1 = 20.1 mA entering Junction A, I2 = 4.9 mA entering Junction A, and I3 = 15.0 mA leaving down R3. What does KCL immediately reveal about that measurement log?",
      choices: [
        "The circuit lost 10.0 mA as heat inside Junction A, which is normal for 400 ohm resistors",
        "A measurement or wiring error exists because KCL requires I3 to equal 20.1 + 4.9 = 25.0 mA leaving A",
        "The ammeter probes were fine because current always drops by 10 mA whenever two branches merge",
      ],
      correct: 1,
      rubric: {
        what: "Writing and solving two-loop KCL/KVL equations, interpreting current signs, and confirming results with bench meters",
        notYet:
          "Drops voltage signs around a loop, treats negative current as an impossible error, or accepts junction readings that violate charge conservation.",
        partly:
          "Writes KCL accurately at a junction, needing one cue to track voltage rises/drops when traversing a branch opposite its current arrow.",
        yes: "Sets up and solves coupled KCL/KVL equations cleanly, interprets negative branch currents physically, and spots bench discrepancies via conservation checks.",
      },
    },
  },

  "aivo.engineering.10.apply-safety-factor": {
    materials:
      "model footbridge design brief, load-assumptions ledger, 100 N digital hanging scale, slotted loading masses, and prototype failure-test log",
    stimulus:
      "Model Footbridge Safety-Factor Brief & Load Assumptions Log\nDesign Requirement: Factor of Safety (FoS) = Ultimate Failure Capacity / Total Working Design Load >= 2.0\nWritten Working-Load Assumptions:\n- Dead Load (truss self-weight + timber deck): 4.0 N\n- Live Load (two rolling test carts crossing together): 18.0 N\n- Dynamic Impact Allowance (cart braking & entry bump): 2.0 N\n- Total Documented Working Load: 4.0 + 18.0 + 2.0 = 24.0 N -> Required Ultimate Capacity >= 2.0 * 24.0 = 48.0 N\nPrototype Destructive Test Log:\n- Bridge Alpha: Ultimate failure at 42.0 N -> True FoS = 42.0 / 24.0 = 1.75\n- Bridge Beta: Ultimate failure at 54.0 N -> True FoS = 54.0 / 24.0 = 2.25\n- Bridge Gamma: Ultimate failure at 36.0 N -> Team divided 36.0 / 18.0 = 2.00 (omitted dead load & dynamic allowance)",
    teach:
      "Engineers never design a structure to break right at its expected everyday load because real materials vary in strength, craft joints contain slight flaws, and real crowds bounce or crowd unexpectedly. Instead, they enforce a Factor of Safety (FoS): the ratio of a structure's ultimate load capacity to its total expected working load. Computing that working load demands writing down every load assumption explicitly—dead load from the structure's own weight, maximum live load from users or cargo, and dynamic impact allowances for moving weights. Leaving out even a modest dead or impact load inflates the apparent safety factor on paper while leaving the real bridge under-designed.",
    guided: {
      prompt:
        "Review the Model Footbridge Safety-Factor Brief & Load Assumptions Log. Why does Bridge Beta pass the FoS >= 2.0 target while Bridge Alpha does not?",
      choices: [
        "Bridge Beta weighed 54.0 N in dead load alone, whereas Bridge Alpha weighed only 42.0 N before live testing",
        "Bridge Alpha broke above 24.0 N so it meets FoS = 2.0, while Bridge Beta is over-designed and disqualified",
        "Bridge Beta held 54.0 N giving FoS = 2.25 on 24.0 N working load, while Alpha broke at 42.0 N (FoS = 1.75)",
      ],
      correct: 2,
      hint: "Divide each bridge's ultimate failure load by the full 24.0 N total documented working load.",
    },
    practice: {
      prompt:
        "A campus footbridge carries an estimated 14.0 kN dead load plus a 26.0 kN peak pedestrian live load. To meet a mandated safety factor of 2.5, what minimum ultimate capacity must the bridge achieve?",
      choices: [
        "100.0 kN, because total working load is 40.0 kN and 2.5 * 40.0 kN = 100.0 kN",
        "65.0 kN, because safety factor multiplies only the 26.0 kN pedestrian live load",
        "42.5 kN, because safety factor adds 2.5 kN directly onto the 40.0 kN working load",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each load-assumption or safety-factor term to its role in structural bridge design.",
      pairs: [
        ["Dead load assumption", "Accounts for permanent self-weight of trusses, deck, and fasteners"],
        ["Live load assumption", "Accounts for movable pedestrians, carts, or cargo crossing the span"],
        ["Dynamic impact allowance", "Captures extra peak force from rolling, braking, or footsteps"],
        ["Factor of safety (FoS = Ultimate / Working)", "Quantifies reserve capacity buffering material and usage uncertainty"],
      ],
    },
    check: {
      prompt:
        "Why is an engineering team required to document every load assumption in writing alongside its computed safety factor?",
      choices: [
        "So builders can skip physical load testing once the written spreadsheet shows FoS >= 2.0",
        "So reviewers can audit whether dead, live, and impact forces were all included rather than hidden",
        "Because written load logs automatically increase wood glue strength by twenty percent",
      ],
      correct: 1,
    },
    reteach:
      "Think of Factor of Safety as your structural margin of error: Ultimate Capacity = FoS * Total Working Load. Before multiplying by 2.0, stack every single force the bridge carries—its own dead weight, the heaviest crowd or carts it might hold, and extra dynamic jolt from movement. If a team forgets to count its own deck weight or moving-load impact, their spreadsheet might advertise FoS = 2.0 even though the built bridge really sits at FoS = 1.5 and risks collapse under ordinary surprises.",
    transfer: {
      setting: "Theatrical stage rigging hoist",
      prompt:
        "A school auditorium hoist uses steel cable rated for 9,000 N ultimate breaking tension to suspend a 1,200 N aluminum truss carrying 300 N of spotlights. What actual safety factor does the cable provide?",
      choices: [
        "7.5, computed by dividing 9,000 N solely by the 1,200 N aluminum truss weight",
        "30.0, computed by dividing 9,000 N solely by the 300 N spotlight load",
        "6.0, computed by dividing 9,000 N capacity by the 1,500 N combined truss-and-lamp load",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In the Prototype Destructive Test Log, Bridge Gamma broke at 36.0 N and its team reported FoS = 2.0 using only the 18.0 N live load. What is Gamma's actual safety factor against the documented brief, and what must the team revise?",
      choices: [
        "True FoS is 36.0 / 24.0 = 1.50 (below 2.0); they must include dead and impact loads and strengthen capacity past 48.0 N",
        "True FoS is 36.0 / 18.0 = 2.00; dead load acts only on the supports and never counts inside working load",
        "True FoS is 24.0 / 36.0 = 0.67; they must trim working load down to 12.0 N without modifying the bridge",
      ],
      correct: 0,
      rubric: {
        what: "Calculating factor of safety from full documented working loads and diagnosing omitted load assumptions",
        notYet:
          "Computes FoS using live load alone, adds FoS to load instead of multiplying, or omits written load assumptions.",
        partly:
          "Applies FoS = Ultimate / Working correctly, needing one cue to include dead load and dynamic impact in total working load.",
        yes: "Documents dead, live, and dynamic load assumptions transparently, computes true FoS accurately, and verifies whether prototypes meet required safety margins.",
      },
    },
  },

  "aivo.engineering.10.compute-column-stress": {
    materials:
      "square 6 mm x 6 mm basswood columns of lengths 25 mm, 150 mm, and 300 mm, digital compression load cell, calipers, and Euler buckling reference sheet",
    stimulus:
      "Basswood Compression-Column Test Log\nMaterial & Section Specs: Basswood crushing strength sigma_c = 30.0 MPa (30.0 N/mm^2) | Square cross-section 6.0 mm x 6.0 mm -> Area A = 36.0 mm^2 | Predicted Pure Crushing Load F_crush = sigma_c * A = 30.0 * 36.0 = 1,080 N\nCompression Bench Results:\n- Column S1 (Length L = 25 mm, stocky): Measured failure = 1,044 N -> Stress sigma = 1,044 / 36.0 = 29.0 MPa | Mode: End fibers crushed\n- Column S2 (Length L = 150 mm, medium): Measured failure = 432 N -> Stress sigma = 432 / 36.0 = 12.0 MPa | Mode: Bowed sideways\n- Column S3 (Length L = 300 mm, slender): Measured failure = 108 N -> Stress sigma = 108 / 36.0 = 3.0 MPa | Mode: Snapped sideways (Euler buckling)",
    teach:
      "An engineer begins checking a compression column by computing average axial stress, sigma = F / A, and comparing it with the material's compressive crushing strength. For a short, stocky block, measured failure matches F_crush = sigma_c * A closely because the fibers squash before the post can bend. For a tall, slender column, however, elastic lateral buckling takes over long before average stress approaches crushing strength—governed by Euler's relation F_cr = (pi^2 * E * I) / L^2. Because unbraced length L sits squared in the denominator, doubling a slender column's length cuts its buckling capacity to one-fourth, even though its cross-sectional area and wood species stay identical.",
    guided: {
      prompt:
        "Inspect the Basswood Compression-Column Test Log. Why did slender Column S3 (300 mm) collapse at just 3.0 MPa average stress—one-tenth of basswood's 30.0 MPa crushing strength?",
      choices: [
        "Cutting a longer stick weakened the wood grain chemically so basswood lost 90% of its crushing strength",
        "Its high slenderness triggered sideways Euler buckling at 108 N long before axial stress neared material crushing",
        "Its cross-sectional area shrank from 36.0 mm^2 to 3.6 mm^2 when compressed inside the load cell",
      ],
      correct: 1,
      hint: "Compare the observed failure mode and length of S1 (25 mm) against S2 (150 mm) and S3 (300 mm).",
    },
    practice: {
      prompt:
        "A solid aluminum strut with cross-sectional area 50.0 mm^2 bows sideways and collapses under a 1,250 N axial load. What average compressive stress did it reach, and what failure mode does that prove against aluminum's 240 MPa yield strength?",
      choices: [
        "62.5 MPa, proving pure material crushing governed the strut because stress neared yield",
        "250.0 MPa, proving the aluminum yielded plastically before any sideways bending began",
        "25.0 MPa, proving elastic buckling governed failure far below the 240 MPa yield stress",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each compression-column parameter change to its mechanical effect on failure load.",
      pairs: [
        ["Stocky column (L = 25 mm, A = 36 mm^2)", "Fails near 30 MPa by direct material fiber crushing"],
        ["Doubling slender column length (150 mm -> 300 mm)", "Drops critical Euler buckling load to one-fourth (432 N -> 108 N)"],
        ["Adding a horizontal lateral brace at mid-height", "Halves unbraced length L and raises buckling capacity fourfold"],
        ["Reshaping the same area into a wider hollow tube", "Increases bending stiffness (moment of inertia I) against buckling"],
      ],
    },
    check: {
      prompt:
        "In the test log, doubling column length from S2 (150 mm, 432 N) to S3 (300 mm, 108 N) divided the measured failure load exactly by four. Which term in Euler's buckling formula explains that 4-to-1 drop?",
      choices: [
        "Unbraced length squared (L^2) in the denominator of F_cr = (pi^2 * E * I) / L^2",
        "Cross-sectional area A in the denominator of axial stress sigma = F / A",
        "Compressive crushing strength sigma_c in the numerator of F_crush = sigma_c * A",
      ],
      correct: 0,
    },
    reteach:
      "Picture pressing vertically down on a short wooden cube versus a tall wooden ruler of the exact same thickness. You would need a hydraulic press to crush the short cube, yet two fingers easily bow the tall ruler sideways—even though both pieces are the same wood. Always calculate sigma = F / A first to see how close the column came to material crushing; whenever measured failure stress sits well below crushing strength, buckling is the culprit. To strengthen a buckling-limited column, shorten its unbraced length with mid-height cross-braces or spread its material farther from the centerline (like a hollow tube or I-beam).",
    transfer: {
      setting: "Warehouse pallet-rack upright",
      prompt:
        "An unbraced 3.0 m steel rack upright with area 400 mm^2 buckles at 24 kN (average stress 60 MPa vs. 250 MPa steel yield). If warehouse engineers bolt a rigid horizontal tie bar at mid-height (1.5 m), how does the upright's theoretical buckling capacity change?",
      choices: [
        "It doubles to 48 kN because halving unbraced height cuts bending demand linearly by two",
        "It quadruples to 96 kN because halving unbraced length L multiplies Euler buckling capacity by 2^2 = 4",
        "It stays fixed at 24 kN because adding a tie bar does not change the 400 mm^2 steel area",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A tower leg using the 300 mm basswood stick (buckling load 108 N) needs to carry 320 N safely. Why will swapping to an equally stiff hardwood with double the crushing strength (60 MPa) still buckle near 108 N, and what revision solves it?",
      choices: [
        "Crushing strength directly sets buckling capacity, so triple-strength wood fixes the leg without bracing",
        "Axial stress surpasses 60 MPa at 320 N, so doubling solid area at 300 mm length is the sole viable repair",
        "Euler buckling depends on stiffness E, shape I, and L^2, so mid-height bracing or a hollow tube fixes it",
      ],
      correct: 2,
      rubric: {
        what: "Computing average column stress sigma = F/A and distinguishing material crushing from length-controlled Euler buckling",
        notYet:
          "Assumes every column carries sigma_c * A regardless of height, or tries to fix slender buckling solely by citing higher crushing strength.",
        partly:
          "Computes sigma = F / A accurately and notices slender columns break early, needing one cue to apply the inverse-L^2 buckling rule or bracing fixes.",
        yes: "Computes compressive stress accurately, diagnoses crushing versus Euler buckling from measured loads, and selects effective bracing or cross-section geometry.",
      },
    },
  },

  "aivo.engineering.10.method-of-joints": {
    materials:
      "pinned wooden 3-4-5 model truss with removable string bottom chord, spring tension gauges, free-body diagram cards, and joint-equilibrium worksheet",
    stimulus:
      "Symmetric Triangular Truss — Method of Joints Analysis Sheet\nGeometry: Pin support at A (x = 0 m, y = 0 m); Roller support at B (x = 8.0 m, y = 0 m); Top apex C at (x = 4.0 m, y = 3.0 m). Both sloped members AC and BC measure 5.0 m (3-4-5 right triangles: sin theta = 0.60, cos theta = 0.80).\nApplied Load: Vertical downward load P = 120.0 N at apex C.\nGlobal Support Reactions: R_Ax = 0.0 N | R_Ay = +60.0 N upward | R_By = +60.0 N upward.\nSign Convention: Draw every unknown member pulling away from the joint (Tension = +, Compression = -).\nJoint A Equilibrium:\n- Sum F_y = +60.0 + F_AC * (0.60) = 0 -> F_AC = -100.0 N (100.0 N Compression)\n- Sum F_x = F_AB + F_AC * (0.80) = 0 -> F_AB + (-100.0)(0.80) = 0 -> F_AB = +80.0 N (80.0 N Tension)",
    teach:
      "The method of joints determines the exact axial force in every bar of a statically determinate truss by isolating one pin joint at a time and applying Sum F_x = 0 and Sum F_y = 0. First, solve the global support reactions from external loads, then start at a pin joint with no more than two unknown member forces so the two equations yield unique numbers. By drawing every unknown bar pulling outward from the joint, positive results automatically identify Tension (pulling) and negative results identify Compression (pushing). Finally, verify your answers physically on the model—a tension member can be swapped for a taut string without collapse, whereas a compression member pushes inward and requires a rigid strut.",
    guided: {
      prompt:
        "Follow Joint A in the Method of Joints Analysis Sheet (P = 120.0 N at C, R_Ay = 60.0 N). Why does solving Sum F_y = 0 at Joint A yield F_AC = -100.0 N and what does the minus sign signify?",
      choices: [
        "F_AC * 0.60 must cancel +60.0 N upward, giving -100.0 N and proving sloped chord AC is in 100.0 N compression",
        "F_AC * 0.80 cancels +60.0 N upward, giving -100.0 N and proving sloped chord AC pulls outward in tension",
        "The minus sign indicates Joint A failed equilibrium and the horizontal roller at B must lock horizontally",
      ],
      correct: 0,
      hint: "Remember the sign convention: unknowns are drawn pulling away (tension), so a negative result reverses the arrow.",
    },
    practice: {
      prompt:
        "If the downward apex load on the exact same 3-4-5 triangular truss increases from 120.0 N to 180.0 N (making R_Ay = 90.0 N), what are the member forces in AC and bottom chord AB?",
      choices: [
        "F_AC = +150.0 N (Tension) and F_AB = -120.0 N (Compression)",
        "F_AC = -112.5 N (Compression) and F_AB = +90.0 N (Tension)",
        "F_AC = -150.0 N (Compression) and F_AB = +120.0 N (Tension)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each step or check in the method of joints to its purpose in solving a truss.",
      pairs: [
        ["Starting at a joint with at most two unknowns", "Matches the two equations Sum F_x = 0 and Sum F_y = 0"],
        ["Negative force when drawn pulling away from pin", "Confirms the member pushes on the joint in compression"],
        ["Replacing bottom chord AB with a slack string", "Physical sign check proving tension members hold when pulled"],
        ["Checking Sum F_x and Sum F_y at final Joint C", "Independent closure audit verifying all earlier joint arithmetic"],
      ],
    },
    check: {
      prompt:
        "After solving Joint A (F_AC = -100.0 N) and Joint B (F_BC = -100.0 N) for the 120.0 N load, which vertical equilibrium check at top apex Joint C independently verifies both values?",
      choices: [
        "-120.0 N + (-100.0)(0.60) + (-100.0)(0.60) = -240.0 N, proving the apex doubles external load",
        "-120.0 N - (-100.0)(0.60) - (-100.0)(0.60) = -120.0 + 60.0 + 60.0 = 0.0 N upward balance",
        "+120.0 N - (100.0)(0.80) - (100.0)(0.80) = -40.0 N residual carried by the bottom chord",
      ],
      correct: 1,
    },
    reteach:
      "Think of each truss pin as a tiny ring tugged or shoved by the bars bolted to it: because the ring sits motionless, pulls right must match pulls left, and pushes up must match pushes down. Always calculate external support reactions first so your starting joint has only two unknowns. Solve whichever axis contains a single unknown first—at Joint A, horizontal AB has zero vertical component, so Sum F_y = 0 isolates angled bar AC immediately, and then Sum F_x = 0 reveals AB cleanly. Testing tension bars with a string on a physical model makes the algebraic signs unmistakable.",
    transfer: {
      setting: "Wall-mounted crane jib bracket",
      prompt:
        "A wall jib has horizontal top tie DE (4.0 m) pinned at wall D, diagonal strut FE (5.0 m, 3-4-5 slope) pinned at wall F 3.0 m below D, and a 60.0 N downward hoist load at tip E. Solving Joint E gives which forces?",
      choices: [
        "Diagonal strut FE = -100.0 N (Compression pushing up-right) and top tie DE = +80.0 N (Tension pulling left)",
        "Diagonal strut FE = +100.0 N (Tension pulling down-left) and top tie DE = -80.0 N (Compression pushing right)",
        "Diagonal strut FE = -75.0 N (Compression) and top tie DE = +60.0 N (Tension)",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student swaps the wooden bottom chord AB of the 3-4-5 truss for a thin nylon cord and observes the truss still holds 120.0 N cleanly, then swaps sloped bar AC for a nylon cord and the truss folds flat immediately. What does that physical test confirm?",
      choices: [
        "Both AB and AC carry compression, but horizontal wood is easier to replace than angled wood",
        "Member AB carries zero force under symmetric loading while AC carries all 120.0 N in tension",
        "Member AB is truly in tension (cords resist pulling) while AC is in compression (cords collapse when pushed)",
      ],
      correct: 2,
      rubric: {
        what: "Solving truss member forces via method of joints, tracking tension/compression signs, and verifying against physical behavior",
        notYet:
          "Begins at a joint with three unknowns, reverses tension and compression signs, or leaves vertical and horizontal equilibrium unbalanced.",
        partly:
          "Finds correct member magnitudes at one joint, needing one cue to interpret compression signs or verify closure at the remaining joint.",
        yes: "Computes reactions and joint-by-joint forces accurately, distinguishes tension from compression by sign, and validates solutions both algebraically and physically.",
      },
    },
  },

  "aivo.engineering.10.solve-resistor-networks": {
    materials:
      "12.0 V DC bench supply, 200 ohm, 300 ohm, and 600 ohm precision resistors, breadboard, digital multimeter, and series-parallel reduction worksheet",
    stimulus:
      "Series-Parallel Resistor Network — Reduction & Bench Log\nCircuit Topology: V_S = 12.0 V feeds series resistor R1 = 200 ohm into Node X; from Node X, two parallel branches R2 = 600 ohm and R3 = 300 ohm return to GND.\nStep-by-Step Reduction:\n- Parallel Block R23 = (600 * 300) / (600 + 300) = 180,000 / 900 = 200 ohm\n- Total Equivalent Resistance R_eq = R1 + R23 = 200 + 200 = 400 ohm\n- Total Source Current I_total = 12.0 V / 400 ohm = 30.0 mA\nWork-Back Voltage & Branch Readings:\n- Voltage across R1: V1 = 30.0 mA * 200 ohm = 6.0 V\n- Voltage across parallel block (R2 and R3): V23 = 12.0 V - 6.0 V = 6.0 V\n- Branch Currents: I2 = 6.0 V / 600 ohm = 10.0 mA | I3 = 6.0 V / 300 ohm = 20.0 mA (Check: 10.0 + 20.0 = 30.0 mA)",
    teach:
      "Solving a mixed series-parallel resistor network follows a disciplined two-pass workflow: collapse inward to find total current, then expand outward to find every individual voltage and branch current. First, combine parallel blocks using the reciprocal rule (or product-over-sum for two resistors) and add series resistors until one equivalent resistance R_eq remains, yielding I_total = V_S / R_eq. Next, work back across the original diagram: components in series share the same current (giving V = I * R drops), while branches in parallel share the exact same voltage (giving I = V / R branch currents). Checking that parallel branch currents sum back to I_total and confirming each reading with a multimeter proves the network is error-free.",
    guided: {
      prompt:
        "Inspect the Series-Parallel Resistor Network log. Why does R3 (300 ohm) carry 20.0 mA while parallel branch R2 (600 ohm) carries 10.0 mA?",
      choices: [
        "R3 sits closer to the 12.0 V supply than R2, so it absorbs twice the voltage drop before current divides",
        "Both branches share the exact same 6.0 V across Node X to GND, so the half-resistance branch (300 ohm) draws twice the current",
        "Series resistor R1 sends 20.0 mA directly into R3 first and passes only the leftover 10.0 mA into R2",
      ],
      correct: 1,
      hint: "Apply Ohm's law I = V / R to R2 and R3 using the shared voltage V23 across the parallel pair.",
    },
    practice: {
      prompt:
        "What is the total equivalent resistance R_eq and total supply current if R3 in the 12.0 V network is swapped from 300 ohm to 200 ohm (keeping R1 = 200 ohm and R2 = 600 ohm)?",
      choices: [
        "R_eq = 350 ohm and I_total = 34.3 mA, because 600 || 200 = 150 ohm plus series 200 ohm equals 350 ohm",
        "R_eq = 1,000 ohm and I_total = 12.0 mA, because adding 200 + 600 + 200 gives total series resistance",
        "R_eq = 600 ohm and I_total = 20.0 mA, because parallel average (600 + 200) / 2 = 400 ohm plus 200 ohm",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each electrical property of a series-parallel resistor network to its governing circuit rule.",
      pairs: [
        ["Two resistors wired in parallel (R2 || R3)", "Combined resistance is always smaller than the smallest branch"],
        ["Series element R1 feeding a parallel block", "Carries the entire source current I_total before the split"],
        ["Branches connected between Node X and GND", "Experience identical voltage V23 regardless of ohm values"],
        ["Sum of parallel currents I2 + I3", "Must reconstruct total current I_total leaving series R1"],
      ],
    },
    check: {
      prompt:
        "While verifying branch currents on the live breadboard, how must a student connect a digital multimeter to measure I2 through R2 safely without shorting the parallel block?",
      choices: [
        "Touch the ammeter probes directly across both ends of R2 in parallel while R2 stays plugged in",
        "Measure resistance across R2 with the 12.0 V supply switched on and multiply by 12.0 V",
        "Open one lead of R2 from the breadboard and insert the ammeter in series with that single branch",
      ],
      correct: 2,
    },
    reteach:
      "Never add parallel resistors directly—opening a second parallel path gives current an extra lane, which always lowers equivalent resistance below the smallest branch value. Think of the calculation as an accordion: fold the parallel pair into one equivalent resistor R23, add R1 to get R_eq, find total current I_total = V_S / R_eq, and then unfold one step at a time. Subtracting V1 from V_S reveals the shared voltage across the parallel pair, and dividing that shared voltage by each branch's ohms yields every branch current cleanly.",
    transfer: {
      setting: "Automotive sensor-bias board",
      prompt:
        "A 24.0 V vehicle module routes power through a 100 ohm series resistor R_A into two identical 400 ohm parallel bias branches R_B and R_C. What are V_A across the series resistor and the current in branch R_B?",
      choices: [
        "V_A = 12.0 V and I_B = 30.0 mA, because the supply divides equally between series and parallel parts",
        "V_A = 8.0 V and I_B = 40.0 mA, because R_BC = 200 ohm, R_eq = 300 ohm, I_total = 80.0 mA, and branches split evenly",
        "V_A = 4.0 V and I_B = 50.0 mA, because 100 + 400 + 400 = 900 ohm total limits current",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "On the original 12.0 V bench network (R1 = 200 ohm, R2 = 600 ohm || R3 = 300 ohm), a student measures I_total = 15.0 mA, V1 = 3.0 V, and V23 = 9.0 V instead of the predicted 30.0 mA and 6.0 V. Which single open-circuit fault reproduces all three readings exactly?",
      choices: [
        "Branch R3 (300 ohm) is open-circuited, leaving only R1 (200 ohm) and R2 (600 ohm) in series for 800 ohm total",
        "Branch R2 (600 ohm) is open-circuited, leaving only R1 (200 ohm) and R3 (300 ohm) in series for 500 ohm total",
        "Series resistor R1 (200 ohm) is open-circuited, cutting supply voltage in half across the parallel branches",
      ],
      correct: 0,
      rubric: {
        what: "Reducing series-parallel resistor networks, working back to every branch current and voltage, and verifying with meter readings",
        notYet:
          "Adds parallel resistances directly, assigns full supply voltage to every element, or leaves branch currents inconsistent with total current.",
        partly:
          "Computes R_eq and total current accurately, needing one cue to work back to parallel node voltage or diagnose an open-branch reading.",
        yes: "Reduces series-parallel circuits cleanly, computes every voltage drop and branch current accurately, and reconciles bench meter readings against predictions.",
      },
    },
  },

  "aivo.engineering.10.transistor-as-switch": {
    materials:
      "5.0 V logic control source (20 mA pin max), 12.0 V DC supply, 2N2222A NPN BJT, 430 ohm base resistor, 1N4001 flyback diode, 12 V / 200 mA DC motor, and multimeter",
    stimulus:
      "NPN Low-Side Transistor Motor-Switch Spec Sheet\nControl Stage: 5.0 V GPIO pin (absolute max current = 20.0 mA) -> Base resistor R_B -> NPN Base (emitter tied to common GND).\nLoad Stage: +12.0 V rail -> 12 V DC motor (draws I_C = 200.0 mA) -> NPN Collector -> Emitter to common GND.\nProtection: 1N4001 flyback diode wired across motor terminals (cathode to +12.0 V, anode to collector).\nTransistor Saturation Parameters: V_BE(sat) = 0.7 V | V_CE(sat) = 0.2 V | Forced saturation gain beta_forced = 20 (minimum h_FE = 100).\nSizing Calculation:\n- Target Base Current: I_B = I_C / beta_forced = 200.0 mA / 20 = 10.0 mA (safely under 20.0 mA GPIO limit)\n- Base Resistor: R_B = (V_GPIO - V_BE) / I_B = (5.0 - 0.7) / 0.010 = 430 ohm\n- Saturated Switch Heat: P_Q = V_CE(sat) * I_C = 0.2 V * 0.200 A = 0.040 W (40 mW)",
    teach:
      "Microcontroller output pins deliver low voltage (3.3 V or 5.0 V) and tiny currents (around 20 mA), so wiring a 12 V, 200 mA DC motor directly to a control pin will damage the chip immediately. Using an NPN bipolar transistor as a low-side switch solves both limits: a small base current I_B (10 mA here, sized via R_B = (V_GPIO - 0.7 V) / I_B) drives the transistor deep into saturation so its collector-emitter path acts like a closed switch with only 0.2 V drop. Because the spinning motor coil is inductive, shutting current off abruptly tries to create a huge reverse voltage spike unless a reverse-biased flyback diode across the motor provides a safe circulating loop. Finally, both the 5 V logic ground and 12 V motor ground must tie together at the emitter so base control current can return to its source.",
    guided: {
      prompt:
        "Examine the NPN Low-Side Transistor Motor-Switch Spec Sheet. How does the 430 ohm base resistor protect the 5.0 V control pin while ensuring the motor receives nearly the full 12.0 V supply?",
      choices: [
        "It blocks all base current so the 12.0 V rail powers the GPIO pin directly through the collector",
        "It drops the entire 12.0 V motor rail down to 5.0 V before current enters the DC motor windings",
        "It limits GPIO current to 10.0 mA (half the 20 mA ceiling) while saturating the transistor so V_CE stays at 0.2 V",
      ],
      correct: 2,
      hint: "Trace the base loop (5.0 V -> R_B -> 0.7 V base-emitter junction -> GND) and check V_CE(sat).",
    },
    practice: {
      prompt:
        "A 3.3 V microcontroller drives an NPN switch (V_BE = 0.7 V, forced saturation gain 20) controlling a 12.0 V, 130 mA solenoid valve. What base current I_B and base resistor R_B are required?",
      choices: [
        "I_B = 13.0 mA and R_B = 200 ohm, using a forced gain of 10 instead of 20",
        "I_B = 6.5 mA and R_B = 400 ohm, because 130 mA / 20 = 6.5 mA and (3.3 - 0.7) / 0.0065 = 400 ohm",
        "I_B = 6.5 mA and R_B = 508 ohm, omitting the 0.7 V base-emitter voltage drop",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each component in the NPN motor-switch circuit to its essential electrical protection or switching role.",
      pairs: [
        ["Base resistor R_B = 430 ohm", "Sets safe 10 mA base drive without overloading the GPIO pin"],
        ["Reverse-biased flyback diode across motor", "Clamps inductive turn-off voltage spikes safely around the coil"],
        ["Shared GND link between 5 V and 12 V rails", "Completes the return loop for both base and collector currents"],
        ["Driving transistor deep into saturation", "Keeps V_CE near 0.2 V so transistor heat stays minimal"],
      ],
    },
    check: {
      prompt:
        "Why must the 1N4001 flyback diode be oriented in reverse-bias (cathode toward +12 V, anode toward collector) across the motor rather than forward-bias?",
      choices: [
        "Reverse bias blocks supply current while running, yet opens a safe circulating path for inductive energy when switching off",
        "Forward bias would reduce motor current by half, whereas reverse bias doubles the magnetic torque of the armature",
        "Reverse bias forces the 12 V supply to charge the microcontroller pin whenever the motor stops spinning",
      ],
      correct: 0,
    },
    reteach:
      "Think of a switching transistor like a hydraulic relay valve: a light fingertip press on the base lever (10 mA from a 5 V pin) opens a wide main gate carrying 200 mA from a separate 12 V supply. Always size R_B using the voltage actually across the resistor—V_GPIO minus the 0.7 V diode drop at the base-emitter junction—and force a conservative gain like 20 so the transistor snaps fully ON instead of lingering halfway. Never skip two silent safeguards: a shared ground wire linking the control and motor supplies, and a reverse-wired flyback diode across any motor or solenoid coil.",
    transfer: {
      setting: "Automated greenhouse vent fan",
      prompt:
        "A 5.0 V temperature module controls a 12.0 V, 300 mA vent fan through an NPN low-side switch, yet the fan stays motionless even when the module outputs 5.0 V. Inspection shows the 5.0 V sensor GND and 12.0 V supply GND are completely separate. What single fix restores switching?",
      choices: [
        "Reverse the flyback diode across the fan so current flows directly from +12 V into the collector",
        "Remove the base resistor completely so the full 5.0 V connects straight to the transistor base",
        "Tie the 5.0 V sensor ground and 12.0 V supply ground together at the emitter to complete the base loop",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare transistor heat dissipation when saturated (V_CE = 0.2 V, I_C = 200 mA) versus under-driven in the active region (V_CE = 6.0 V, I_C = 120 mA). Why must switching circuits avoid the active region?",
      choices: [
        "Active operation drops heat loss from 0.72 W down to 0.04 W, keeping the package cooler than saturation",
        "Active operation wastes 0.72 W in the switch (18x saturation's 0.04 W), overheating it and starving the load",
        "Saturation blocks collector current completely while active mode delivers the entire 12.0 V across the motor",
      ],
      correct: 1,
      rubric: {
        what: "Sizing base resistors for transistor saturation, integrating flyback protection and common ground, and verifying low switch dissipation",
        notYet:
          "Connects a high-current motor directly to a logic pin, omits the base resistor or flyback diode, or leaves control and load grounds isolated.",
        partly:
          "Computes base resistor value from V_GPIO - 0.7 V, needing one cue to ensure saturation margin, common ground, or reverse-biased flyback polarity.",
        yes: "Sizes base drive accurately for low-heat saturation within pin current limits, integrates reverse flyback protection and common ground, and verifies thermal safety.",
      },
    },
  },

  // =========================================================================
  // GRADE 11 STEM & ENGINEERING (6 skills — key balance: 0:10, 1:10, 2:10)
  // =========================================================================

  "aivo.engineering.11.draw-moment-diagrams": {
    materials:
      "simply supported beam test rig, 300 N loading frame, shear-and-moment coordinate templates, graph paper, and strain-gauge demo beam",
    stimulus:
      "Simply Supported Beam — Shear V(x) & Bending-Moment M(x) Worksheet\nBeam Layout: Pin support at A (x = 0.0 m); Roller support at B (x = 6.0 m); Span L = 6.0 m.\nApplied Load: Single downward point load P = 300 N located at x = 2.0 m from A (a = 2.0 m, b = 4.0 m).\nSupport Reactions:\n- Sum M_A = 0 -> R_B * 6.0 - 300 * 2.0 = 0 -> R_B = +100 N upward\n- Sum F_y = 0 -> R_A = 300 - 100 = +200 N upward\nInternal Shear V(x) Diagram:\n- For 0 < x < 2.0 m: V(x) = +200 N (constant)\n- At x = 2.0 m: V(x) drops abruptly by 300 N, crossing zero from +200 N to -100 N\n- For 2.0 < x < 6.0 m: V(x) = -100 N (constant)\nInternal Bending Moment M(x) Diagram (Area under Shear):\n- M(0) = 0 N*m | M(2.0 m) = (+200 N)(2.0 m) = +400 N*m (Peak!) | M(6.0 m) = 400 + (-100)(4.0) = 0 N*m",
    teach:
      "Engineers draw shear V(x) and bending-moment M(x) diagrams to map internal slicing and bending demands across every meter of a beam before choosing its cross-section. First, solve support reactions using rotational equilibrium (Sum M = 0) and vertical equilibrium (Sum F_y = 0). Moving left to right, the shear diagram steps upward at support reactions, stays horizontal across unloaded spans, drops linearly under distributed loads, and jumps down at concentrated loads. Because the change in bending moment between two points equals the area under the shear diagram, peak bending moment always occurs exactly where the shear diagram crosses zero—pinpointing the exact cross-section where a uniform beam will fracture first.",
    guided: {
      prompt:
        "Inspect the Simply Supported Beam worksheet (P = 300 N at x = 2.0 m on a 6.0 m span). Why does the bending-moment diagram peak at x = 2.0 m rather than at the geometric midspan x = 3.0 m?",
      choices: [
        "Support reaction R_B equals 200 N, pulling the moment curve leftward toward the pin at A",
        "Shear V(x) crosses zero right at x = 2.0 m, where cumulative positive shear area reaches its maximum of +400 N*m",
        "Bending moment always peaks one-third of the way from a pin support regardless of where loads sit",
      ],
      correct: 1,
      hint: "Check where V(x) switches from positive to negative and compute the shear rectangle area up to that point.",
    },
    practice: {
      prompt:
        "A simply supported 4.0 m beam carries a uniform distributed load w = 50 N/m across its entire length (total load 200 N, R_A = R_B = 100 N). Where does shear cross zero, and what is the maximum bending moment?",
      choices: [
        "Shear crosses zero at midspan x = 2.0 m, where M_max = (1/2)(2.0 m)(100 N) = 100 N*m (matching wL^2 / 8)",
        "Shear crosses zero at both supports x = 0 m and x = 4.0 m, giving M_max = 200 N*m at the ends",
        "Shear stays constant at +100 N across the full span, giving M_max = 400 N*m at x = 4.0 m",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each feature of a beam's shear and bending-moment diagrams to the physical rule behind it.",
      pairs: [
        ["Point where V(x) crosses zero", "Marks the exact location of maximum internal bending moment"],
        ["Area under shear curve from 0 to x", "Equals the change in bending moment M(x) - M(0)"],
        ["Pin and roller end supports", "Have zero bending moment M = 0 because hinges allow free rotation"],
        ["Downward concentrated point load P", "Produces a sudden vertical drop of P on the shear diagram"],
      ],
    },
    check: {
      prompt:
        "On the 6.0 m asymmetric beam worksheet, what is the internal bending moment at x = 4.0 m (two meters from roller support B)?",
      choices: [
        "+400 N*m, because bending moment stays flat from x = 2.0 m until the beam ends at B",
        "+300 N*m, computed by subtracting 100 N directly from the +400 N*m peak",
        "+200 N*m, computed by adding the negative shear area (-100 N)(2.0 m) = -200 N*m to the +400 N*m peak",
      ],
      correct: 2,
    },
    reteach:
      "Think of drawing V(x) and M(x) as two linked bookkeeping charts running left to right. The shear chart tracks net vertical force pushing upward on the left segment: jump up by R_A at x = 0, step down by P at the load, and jump back up by R_B to land on zero at the far end. Then the moment chart simply adds up the signed area under the shear chart: positive shear area climbs uphill, negative shear area slopes downhill back to zero at the roller. Anywhere shear crosses zero marks the summit of bending stress—and in a downward-sagging beam, the top face squeezes while the bottom face stretches to cracking.",
    transfer: {
      setting: "Temporary pedestrian timber plank",
      prompt:
        "A construction crew parks an 800 N wheeled generator at the midspan (x = 2.0 m) of a simply supported 4.0 m plank (M_max = P*L / 4 = 800 N*m). If they roll the generator to x = 1.0 m from one support, how does peak bending moment change?",
      choices: [
        "It increases to 1,200 N*m because moving near a support concentrates shear onto one side",
        "It drops by 25% to 600 N*m, because R_A = 600 N over 1.0 m gives M(1.0) = 600 N*m (matching P*a*b / L)",
        "It stays unchanged at 800 N*m because the generator's weight and plank span did not change",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "If the 6.0 m beam from the worksheet (P = 300 N at x = 2.0 m) is made of uniform brittle wood loaded to fracture, where will the crack initiate and why?",
      choices: [
        "At x = 2.0 m along the bottom outer fiber, where positive bending moment peaks at +400 N*m and tensile stress is highest",
        "At x = 0.0 m right over pin support A along the top fiber, where bending moment reaches +400 N*m",
        "At x = 3.0 m along the center neutral axis, where shear and bending stresses both hit zero",
      ],
      correct: 0,
      rubric: {
        what: "Constructing shear and bending-moment diagrams from reactions and predicting peak bending failure location",
        notYet:
          "Skips equilibrium reaction steps, assumes maximum bending always sits at midspan, or locates peak moment at a pin end.",
        partly:
          "Computes support reactions and shear jumps accurately, needing one cue to integrate shear area for M(x) or locate tension failure fibers.",
        yes: "Constructs closed V(x) and M(x) diagrams accurately from reactions, links zero-shear crossings to peak moment, and predicts exact fracture location.",
      },
    },
  },

  "aivo.engineering.11.estimate-environment-loads": {
    materials:
      "classroom structural load-code tables (dead, snow, wind uplift, wind lateral), LRFD load-combination card, post-capacity selection chart, and trailhead shelter blueprint",
    stimulus:
      "Trailhead Shelter Environmental Load & Post-Sizing Code Tables\nGeometry: Flat roof plan area A_roof = 3.0 m * 4.0 m = 12.0 m^2 | Windward wall area A_wall = 4.0 m * 2.5 m = 10.0 m^2 | Supported equally by 4 corner posts (height 2.5 m).\nClassroom Code Pressure Tables:\n- Roof Dead Load (D): 0.50 kN/m^2 -> Total D = 6.0 kN (1.50 kN/post)\n- Zone-B Design Snow Load (S): 1.50 kN/m^2 -> Total S = 18.0 kN (4.50 kN/post)\n- Wind Uplift Pressure on Roof (W_u): 0.80 kN/m^2 upward -> Total W_u = 9.6 kN (2.40 kN/post upward)\n- Wind Lateral Wall Pressure (W_L): 0.90 kN/m^2 horizontal -> Total Lateral Shear = 9.0 kN\nCode Load Combinations:\n- Gravity Governing Case: 1.2*D + 1.6*S = 1.2(6.0) + 1.6(18.0) = 7.2 + 28.8 = 36.0 kN -> 9.0 kN compression/post\n- Wind Uplift Anchor Case: 0.9*D - 1.0*W_u = 0.9(6.0) - 9.6 = -4.2 kN -> 1.05 kN net upward tension/post\n2.5 m Timber Post Capacity Table (Factored Axial Compression):\n- Section P1 (60 mm): 6.5 kN | Section P2 (90 mm): 10.5 kN | Section P3 (120 mm): 18.0 kN",
    teach:
      "Outdoor structures must survive changing weather, so building codes publish regional pressures (kN/m^2) for dead weight, snow accumulation, wind uplift, and lateral wind gusts. Engineers multiply each code pressure by the exact tributary surface area—roof plan area for snow and uplift, wall elevation area for horizontal wind—to obtain total forces in kilonewtons. Because environmental loads carry greater statistical uncertainty than permanent self-weight, LRFD load combinations weight snow heavily (1.2D + 1.6S) for downward crushing checks and conservatively discount dead load (0.9D - 1.0W_u) when checking whether wind can yank a lightweight shelter off its footings. Selecting the lightest member whose factored capacity clears the governing combination ensures both code safety and material economy.",
    guided: {
      prompt:
        "Using the Trailhead Shelter Code Tables, verify the Gravity Governing Case (1.2D + 1.6S). What factored compressive force must each of the four equal corner posts resist?",
      choices: [
        "6.0 kN per post, obtained by adding unfactored dead (6.0 kN) and snow (18.0 kN) across four posts",
        "4.5 kN per post, obtained by dividing the 18.0 kN snow load alone among four posts",
        "9.0 kN per post, obtained from [1.2(6.0) + 1.6(18.0)] / 4 = 36.0 kN / 4",
      ],
      correct: 2,
      hint: "Multiply total roof dead load by 1.2 and total snow load by 1.6, sum them, then divide by 4 posts.",
    },
    practice: {
      prompt:
        "Based on the 2.5 m Timber Post Capacity Table and the 9.0 kN per-post gravity demand, which post section is the most economical code-compliant selection?",
      choices: [
        "Section P1 (60 mm, 6.5 kN), because it exceeds the unfactored 6.0 kN service load per post",
        "Section P2 (90 mm, 10.5 kN), because it clears the 9.0 kN factored demand with less material than P3",
        "Section P3 (120 mm, 18.0 kN), because code sizing requires capacity at least double the factored load",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each environmental load case on the shelter to the structural component designed to resist it.",
      pairs: [
        ["Factored gravity case (1.2D + 1.6S)", "Sizes vertical corner posts against compression and buckling"],
        ["Wind uplift case (0.9D - 1.0W_u)", "Sizes hurricane straps and concrete footing hold-down anchors"],
        ["Horizontal wall wind pressure (W_L * A_wall)", "Sizes diagonal cross-bracing or shear panels against racking"],
        ["Tributary roof area per corner post (3.0 m^2)", "Converts area pressure (kN/m^2) into single-column force (kN)"],
      ],
    },
    check: {
      prompt:
        "In the Wind Uplift Anchor Case (0.9D - 1.0W_u = -4.2 kN), why does the building code multiply roof dead load D by 0.9 instead of 1.2?",
      choices: [
        "Roof self-weight helps hold the shelter down against wind uplift, so discounting D by 10% guards against an overestimated weight",
        "Wind gusts remove ten percent of the roof shingles before peak uplift pressure develops across the structure",
        "Wood loses ten percent of its mass when dry summer winds blow without snow cover on the roof",
      ],
      correct: 0,
    },
    reteach:
      "Always track units carefully when converting code tables into member sizes: pressure (kN/m^2) multiplied by tributary area (m^2) equals force (kN). Never judge a shelter on one single load case—heavy winter snow tries to crush the posts downward (1.2D + 1.6S), while a windstorm tries both to peel the roof upward (0.9D - 1.0W_u) and push the walls sideways (W_L * A_wall). Testing every required combination reveals which direction governs posts, footings, and bracing.",
    transfer: {
      setting: "Coastal bike-locker pavilion",
      prompt:
        "A coastal bike pavilion faces zero snow (S = 0) but high lateral wind pressure of 1.4 kN/m^2 on a 5.0 m wide by 2.4 m tall side wall (12.0 m^2), putting 16.8 kN total horizontal shear across two identical end frames (8.4 kN each). What element transfers that 8.4 kN racking force into the foundation?",
      choices: [
        "Extra gravel ballast poured lightly along the flat roof shingles to increase snow pressure",
        "Thicker horizontal roof decking boards nailed loosely atop unbraced vertical pin-jointed posts",
        "Diagonal steel cross-bracing or structural shear walls built into both end frames down to base anchors",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student team divides unfactored snow load (18.0 kN) by 4 posts to get 4.5 kN per post, selects Section P1 (6.5 kN), and signs off the shelter design. Which two code errors invalidate their sizing?",
      choices: [
        "They used metric kilonewtons instead of pounds and forgot to double the windward wall surface area",
        "They skipped dead load and LRFD factors (true demand is 9.0 kN/post) and omitted wind uplift checks",
        "They selected Section P1 when Section P3 is mandatory for every outdoor shelter taller than 2.0 m",
      ],
      correct: 1,
      rubric: {
        what: "Converting code-style environmental pressures into factored gravity, uplift, and lateral forces to size shelter members",
        notYet:
          "Uses pressure values directly as forces, omits load combinations or dead weight, or checks only gravity while ignoring wind uplift.",
        partly:
          "Computes total roof snow and wind forces from area, needing one cue to apply LRFD factors or evaluate net uplift anchoring.",
        yes: "Applies area-to-force conversions and factored gravity, uplift, and lateral combinations accurately to pick compliant, economical members and anchors.",
      },
    },
  },

  "aivo.engineering.11.read-scope-waveform": {
    materials:
      "digital storage oscilloscope (DSO), 10x compensated voltage probe, function generator, PWM controller module, and graticule measurement log",
    stimulus:
      "Digital Storage Oscilloscope (DSO) Trace Log — 8-Vertical x 10-Horizontal Graticule\nTrace A (AC Analog Sensor Sine Wave, Channel 1 Probe Menu = 10x Matching 10x Probe):\n- Vertical Scale: 2.0 V/div (center reference = 0.0 V) | Horizontal Timebase: 0.50 ms/div\n- Observed Span: Trough sits at -3.0 div, Peak sits at +3.0 div (6.0 div peak-to-peak); one complete cycle spans 4.0 horizontal divisions.\nTrace B (Digital PWM Motor Control Signal, Channel 1):\n- Vertical Scale: 1.0 V/div | Horizontal Timebase: 200 us/div\n- Observed Pulse: HIGH at +5.0 div (+5.0 V) for 1.5 horizontal divisions, LOW at 0.0 div (0.0 V) for 3.5 horizontal divisions (5.0 div total cycle).",
    teach:
      "An oscilloscope plots voltage on the vertical axis against time on the horizontal axis, turning invisible electrical signals into measurable waveforms. To extract voltage amplitude, count grid divisions vertically and multiply by the volts-per-division scale—distinguishing peak-to-peak span (V_pp, trough to crest) from single-sided peak amplitude (V_p = V_pp / 2 for a centered sine wave). To extract period T, count horizontal divisions for one repeating cycle and multiply by the time-per-division setting, then invert (f = 1 / T in seconds) to obtain frequency in hertz. Always verify that the oscilloscope's channel probe-attenuation setting matches the physical probe switch (1x vs. 10x), or every voltage readout will be off by a factor of ten.",
    guided: {
      prompt:
        "Read Trace A from the DSO Trace Log (2.0 V/div vertical scale, trough at -3.0 div, peak at +3.0 div). What are its peak amplitude V_p and peak-to-peak voltage V_pp?",
      choices: [
        "V_p = 6.0 V and V_pp = 12.0 V, because 3.0 div * 2.0 V/div = 6.0 V and 6.0 div * 2.0 V/div = 12.0 V",
        "V_p = 12.0 V and V_pp = 6.0 V, because peak voltage always spans twice the peak-to-peak distance",
        "V_p = 3.0 V and V_pp = 6.0 V, because graticule divisions equal volts directly before scaling",
      ],
      correct: 0,
      hint: "Multiply vertical divisions from centerline to peak for V_p, and trough to peak for V_pp, by 2.0 V/div.",
    },
    practice: {
      prompt:
        "Using Trace A's horizontal timebase (0.50 ms/div) and 4.0 horizontal divisions per complete cycle, calculate its period T and frequency f.",
      choices: [
        "T = 8.0 ms and f = 125 Hz, dividing 4.0 divisions by 0.50 ms/div",
        "T = 2.0 ms and f = 0.50 Hz, inverting milliseconds directly without converting to seconds",
        "T = 2.0 ms and f = 500 Hz, because 4.0 * 0.50 ms = 0.0020 s and 1 / 0.0020 s = 500 Hz",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each oscilloscope reading or knob adjustment to its exact waveform measurement effect.",
      pairs: [
        ["Counting trough-to-crest vertical squares * V/div", "Yields peak-to-peak signal voltage V_pp"],
        ["Counting one full cycle horizontally * s/div", "Yields signal period T in seconds before taking f = 1 / T"],
        ["High pulse width divided by full PWM period", "Yields digital duty cycle percentage controlling average power"],
        ["Matching 10x scope menu to a 10x voltage probe", "Prevents a tenfold vertical voltage-scale readout error"],
      ],
    },
    check: {
      prompt:
        "Calculate the frequency and duty cycle of digital PWM Trace B (200 us/div, HIGH for 1.5 div, LOW for 3.5 div).",
      choices: [
        "500 Hz frequency and 43% duty cycle, dividing 1.5 div HIGH by 3.5 div LOW",
        "1.0 kHz frequency and 30% duty cycle, because total period is 5.0 * 200 us = 1.0 ms and 1.5 / 5.0 = 30%",
        "2.0 kHz frequency and 70% duty cycle, using the 3.5 div LOW duration as the active pulse",
      ],
      correct: 1,
    },
    reteach:
      "Treat the oscilloscope grid like a calibrated ruler with adjustable units on each axis. Vertical squares times V/div always give volts; horizontal squares times time/div always give time—just convert milliseconds (10^-3 s) or microseconds (10^-6 s) into plain seconds before computing f = 1 / T so your frequency lands in hertz rather than kilohertz by accident. Changing the timebase knob only zooms your camera in or out on the screen; the real circuit waveform's period and frequency never change when you turn a display knob.",
    transfer: {
      setting: "Audio-amplifier bench verification",
      prompt:
        "An audio technician views a test sine wave occupying 5.0 horizontal divisions at 0.10 ms/div (T = 0.50 ms, f = 2.0 kHz). If the technician turns the timebase knob to 0.20 ms/div without touching the signal generator, how many horizontal divisions does one full cycle now span?",
      choices: [
        "2.5 horizontal divisions, because doubling time per division packs the unchanged 0.50 ms cycle into half as many squares",
        "10.0 horizontal divisions, because doubling the timebase doubles the physical period of the audio generator",
        "5.0 horizontal divisions, because horizontal display width stays locked to five squares on digital scopes",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student probes a sensor circuit with a 10x attenuating probe while the oscilloscope's Channel 1 menu is accidentally left set to 1x, reading 0.40 V peak on screen. What is the true signal peak voltage, and why?",
      choices: [
        "0.04 V peak, because a 10x probe amplifies weak circuit signals tenfold before reaching the scope input",
        "0.40 V peak, because the physical probe switch alters only horizontal timebase scaling on digital scopes",
        "4.0 V peak, because a 10x probe divides circuit voltage by 10, so the 1x menu under-reports by tenfold",
      ],
      correct: 2,
      rubric: {
        what: "Reading amplitude, period, frequency, and duty cycle from oscilloscope graticules while verifying probe scaling",
        notYet:
          "Confuses peak with peak-to-peak voltage, omits millisecond-to-second conversion when finding frequency, or assumes knob zoom alters circuit frequency.",
        partly:
          "Reads vertical voltage and horizontal period accurately, needing one cue to compute PWM duty cycle or reconcile 10x probe attenuation.",
        yes: "Extracts V_p, V_pp, T, f, and duty cycle accurately from oscilloscope traces, handles unit prefixes cleanly, and audits probe scaling.",
      },
    },
  },

  "aivo.engineering.11.simulate-bridge-designs": {
    materials:
      "structural truss spreadsheet simulator, identical-load test brief, weighted decision-matrix worksheet, and steel-section property card",
    stimulus:
      "Structural Spreadsheet Model — Controlled Bridge Comparison\nFixed Test Controls: Span L = 12.0 m | Pin-and-roller supports | Midspan Point Load P = 40.0 kN (M_max = P*L / 4 = 120.0 kN*m) | Steel Area A = 400 mm^2 | Yield Strength sigma_y = 250 MPa | Max Allowable Deflection = L / 360 = 33.3 mm.\nSimulated Performance Table:\n- Design W (Warren Truss, depth d = 2.0 m): Mass = 260 kg | Peak Chord Force = 60.0 kN (stress 150 MPa, FoS = 1.67) | Peak Diagonal = 23.1 kN | Midspan Deflection = 18.0 mm\n- Design P (Pratt Truss, depth d = 2.5 m): Mass = 310 kg | Peak Chord Force = 48.0 kN (stress 120 MPa, FoS = 2.08) | Peak Diagonal = 28.3 kN | Midspan Deflection = 12.5 mm\nWeighted Decision Matrix (1–5 Rating Scale):\n- Safety Margin (weight 0.40): Design W = 3 | Design P = 5\n- Deflection Stiffness (weight 0.30): Design W = 4 | Design P = 5\n- Material Mass / Cost (weight 0.30): Design W = 5 | Design P = 3",
    teach:
      "Structural simulation software and spreadsheets let engineers test competing bridge layouts before cutting steel, provided every comparison holds external conditions strictly constant. Fixing the span, support types, load magnitude, load location, and steel cross-section ensures that differences in chord force, safety factor, and midspan deflection come strictly from bridge geometry. Notice the fundamental structural trade-off: increasing truss depth enlarges the internal lever arm between top and bottom chords, cutting axial chord force (F = M / d) and deflection while adding diagonal length and steel mass. A weighted decision matrix turns multi-criteria comparisons into transparent quantitative scores—though hard pass/fail constraints like minimum FoS or maximum deflection must always be screened first.",
    guided: {
      prompt:
        "Examine the Controlled Bridge Comparison model (M_max = 120.0 kN*m for both bridges). Why does the 2.5 m-deep Pratt truss develop a lower peak chord force (48.0 kN) than the 2.0 m-deep Warren truss (60.0 kN)?",
      choices: [
        "Pratt diagonals absorb 100% of midspan bending moment so the horizontal chords carry only wind loads",
        "Greater truss depth enlarges the lever arm between chords, reducing chord force via F = M / d (120 / 2.5 = 48.0 kN)",
        "Adding 50 kg of extra steel mass reduces the 40.0 kN midspan point load acting on the bridge deck",
      ],
      correct: 1,
      hint: "Divide the identical 120.0 kN*m peak bending moment by each bridge's vertical depth d.",
    },
    practice: {
      prompt:
        "Compute the total weighted decision-matrix scores for Design W and Design P using the listed weights (0.40 Safety, 0.30 Stiffness, 0.30 Mass). Which design scores higher?",
      choices: [
        "Design W wins with 4.10 versus 4.00 for Design P because lightweight mass outweighs safety",
        "Both designs tie at 4.00 because each earns twelve raw rating points across the three criteria",
        "Design P wins with 4.40 versus 3.90 for Design W (Pratt: 2.00 + 1.50 + 0.90; Warren: 1.20 + 1.20 + 1.50)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each simulation modeling element to its function in a controlled structural comparison.",
      pairs: [
        ["Holding span, supports, and load position identical", "Isolates geometry effects so comparisons stay scientifically valid"],
        ["Allowable deflection cap L / 360 = 33.3 mm", "Serviceability threshold keeping the bridge deck comfortable and rigid"],
        ["Weighted decision-matrix sensitivity test", "Shows whether design ranking flips when project priorities shift"],
        ["Comparing peak chord stress to 250 MPa yield", "Quantifies safety factor FoS across competing truss depths"],
      ],
    },
    check: {
      prompt:
        "A student simulates Design W under a single 40 kN load at midspan and simulates Design P under two 20 kN loads placed at quarter-spans, then claims Design P has 50% lower bending stress. Why is that conclusion invalid?",
      choices: [
        "Splitting and moving the load lowers peak bending moment, breaking the identical-load control needed for fair comparison",
        "A spreadsheet model can only analyze concentrated midspan loads and breaks down with two simultaneous loads",
        "Two 20 kN loads actually exert twice as much total weight as one 40 kN load on roller supports",
      ],
      correct: 0,
    },
    reteach:
      "Treat a bridge spreadsheet like a laboratory experiment: change only the layout variable you are evaluating (Warren vs. Pratt depth and webbing) while locking span, supports, load location, and material properties. Check hard pass/fail thresholds first—any design violating a required safety factor or deflection ceiling must be revised before competing on mass. Then multiply each rating by its decimal weight and sum to document the trade-off transparently, knowing that changing weights for a different mission (like helicopter airlift) can legitimately shift the winner.",
    transfer: {
      setting: "Remote park helicopter-lifted footbridge",
      prompt:
        "A mountain park requires helicopter delivery and shifts weights to 0.25 Safety, 0.15 Stiffness, and 0.60 Mass while keeping the same 1–5 ratings (Warren: 3, 4, 5; Pratt: 5, 5, 3). Recompute both scores to identify the new leader.",
      choices: [
        "Design P still leads at 4.15 versus 3.95 for Design W despite the higher mass weight",
        "Design W now leads at 4.35 versus 3.80 for Design P (Warren: 0.75 + 0.60 + 3.00; Pratt: 1.25 + 0.75 + 1.80)",
        "Both layouts tie at 4.00 because shifting weights never changes an unweighted twelve-point tie",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Both simulated bridges meet the 33.3 mm deflection limit, yet Design W achieves FoS = 1.67 while Design P achieves FoS = 2.08. If a municipal bridge contract requires FoS >= 2.0 strictly, what action must the engineer take before advocating Design W for its lower mass?",
      choices: [
        "Approve Design W immediately because its 18.0 mm deflection leaves ample margin beneath 33.3 mm",
        "Raise the mass weight to 0.80 in the decision matrix so Design W's weighted score beats Design P",
        "Reject Design W as non-compliant in its current form, or increase its depth or chord area and re-simulate until FoS >= 2.0",
      ],
      correct: 2,
      rubric: {
        what: "Running controlled identical-load structural simulations, computing weighted trade-off scores, and enforcing hard compliance screens",
        notYet:
          "Varies load placement between compared bridges, sums unweighted ratings without multiplying weights, or selects a design below required FoS.",
        partly:
          "Computes weighted matrix scores accurately, needing one cue to screen hard safety-factor constraints or explain depth-versus-force trade-offs.",
        yes: "Holds boundary and load conditions constant, verifies chord force physics and weighted decision scores, and screens hard safety limits before recommending a revision.",
      },
    },
  },

  "aivo.engineering.11.simulate-then-build": {
    materials:
      "SPICE circuit simulator, 10.0 V bench supply, 10.0 kohm (+/-5%) resistors, 10.0 kohm external load module, digital multimeter, and sim-vs-bench reconciliation sheet",
    stimulus:
      "SPICE Simulation vs. Bench Reconciliation Log — Voltage-Reference Divider\nNominal Schematic: V_in = 10.00 V -> R1 = 10.0 kohm (+/-5%) -> Node V_out -> R2 = 10.0 kohm (+/-5%) -> GND.\nIdeal Simulation Prediction (Unloaded): V_out = 10.00 * [10.0 / (10.0 + 10.0)] = 5.00 V.\nCalculated +/-5% Resistor Tolerance Band (at 10.00 V): Min = 10.00 * (9.5 / 20.0) = 4.75 V | Max = 10.00 * (10.5 / 20.0) = 5.25 V.\nBench Measurements:\n- Run 1 (Unloaded divider; actual supply measured at 9.96 V): V_out = 4.88 V (2.4% below 5.00 V ideal)\n- Run 2 (Same divider feeding an external 10.0 kohm load module wired across R2): V_out drops to 3.32 V\n- Run 3 (Group B unloaded build): V_out = 0.91 V (81.8% below ideal)",
    teach:
      "Simulating a circuit before building establishes an expected baseline, yet real hardware rarely reproduces an ideal simulation to the last hundredth of a volt. Physical resistors carry manufacturing tolerances (commonly +/-5% or +/-1%), power supplies drift slightly from nominal setpoints, and downstream instruments or load modules draw current that pulls node voltages down. Disciplined bench reconciliation separates three completely different outcomes: normal deviation sitting inside the calculated tolerance band, an unmodeled physical effect (like load resistance or battery internal resistance) that belongs inside the simulator, and an outright wiring or part-value mistake that requires hardware repair.",
    guided: {
      prompt:
        "Inspect Run 1 in the SPICE Simulation vs. Bench Reconciliation Log (measured V_out = 4.88 V vs. 5.00 V simulated). Why should the engineer accept Run 1 as reconciled rather than tearing down the breadboard?",
      choices: [
        "Digital multimeters cannot resolve DC voltages below 10.0 V closer than +/-15% on breadboards",
        "Any physical bench reading within 2.0 V of a SPICE node prediction counts as a verified match",
        "Its 2.4% offset sits cleanly inside the 4.75 V–5.25 V band from +/-5% parts and a 9.96 V rail",
      ],
      correct: 2,
      hint: "Compare Run 1's 4.88 V measurement against the calculated 4.75 V–5.25 V worst-case tolerance band.",
    },
    practice: {
      prompt:
        "In Run 2, wiring a 10.0 kohm external load module across R2 drops V_out from 4.88 V down to 3.32 V. Which physical model adjustment reconciles simulation and bench data?",
      choices: [
        "Model the 10.0 kohm load in parallel with R2 (R_lower = 5.0 kohm), shifting expected V_out to 10.0 * (5 / 15) = 3.33 V",
        "Increase simulated V_in from 10.00 V to 15.00 V so the unloaded divider shifts back up to 5.00 V",
        "Replace both simulated resistors with 50% tolerance parts so 3.32 V fits inside the unloaded band",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each bench-versus-simulation discrepancy to the root cause it represents.",
      pairs: [
        ["Unloaded V_out = 4.88 V against 4.75–5.25 V band", "Normal component tolerance and minor supply offset"],
        ["Connecting a 10 kohm module drops V_out to 3.32 V", "Unmodeled parallel loading effect missing from ideal schematic"],
        ["Unloaded Group B build measures 0.91 V", "Hardware assembly error from wrong resistor color-code value"],
        ["9 V battery sags to 8.10 V under 90 mA load", "Unmodeled source internal resistance omitted from ideal battery"],
      ],
    },
    check: {
      prompt:
        "Group B measures 0.91 V on their unloaded build in Run 3. Before unsoldering parts, which quantitative fault hypothesis matches 0.91 V exactly?",
      choices: [
        "They installed a 1.0 kohm resistor at R1 by mistake, yielding 10.0 * (10 / 11) = 9.09 V",
        "They installed a 100 kohm resistor at R1 instead of 10.0 kohm, yielding 10.0 * (10 / 110) = 0.91 V",
        "They reversed the polarity of the 10.0 kohm carbon resistor R2 inside the breadboard",
      ],
      correct: 1,
    },
    reteach:
      "When a multimeter disagrees with your simulator, resist two bad habits: blindly ignoring big errors as 'close enough,' or randomly swapping parts without calculating tolerance limits. Compute the worst-case tolerance window first—if your measurement lands inside it (like 4.88 V inside 4.75–5.25 V), your build is verified. If it lands outside, ask whether reality added a hidden resistor (a load, a meter, or battery internal resistance) or whether a color band was misread by a factor of ten (like 100 kohm instead of 10 kohm).",
    transfer: {
      setting: "Battery-powered thermistor interface",
      prompt:
        "A student simulates an ideal 9.0 V battery powering a 90 ohm load and predicts 9.00 V at 100 mA, yet the real alkaline battery measures 8.10 V at 90 mA. How should the student update the simulation so it predicts bench behavior accurately?",
      choices: [
        "Change the simulated load resistor from 90 ohm to 100 ohm even though the physical part measures 90 ohm",
        "Lower the simulated open-circuit battery voltage permanently to 8.10 V for every future load value",
        "Add a 10 ohm internal series resistance to the ideal 9.0 V battery model, predicting 9.0 * (90 / 100) = 8.10 V",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "When an assembled circuit's measured node voltage falls outside its calculated tolerance band, what sequence best reconciles simulation and bench hardware?",
      choices: [
        "Measure real supply and part values, check unmodeled load or source resistance, then revise hardware or model",
        "Edit the simulator's voltage source arbitrarily until on-screen values match the meter without hardware checks",
        "Discard the SPICE simulation completely because physical bench circuits obey different laws than circuit models",
      ],
      correct: 0,
      rubric: {
        what: "Computing component tolerance windows and reconciling simulated circuit predictions against physical bench measurements",
        notYet:
          "Rejects valid within-tolerance readings as broken, ignores huge loading errors, or fudges simulation inputs without diagnosing the cause.",
        partly:
          "Computes percentage error against simulation, needing one cue to compute worst-case tolerance limits or model parallel loading.",
        yes: "Calculates tolerance bands accurately, distinguishes normal tolerance from unmodeled loading or build mistakes, and updates hardware or models systematically.",
      },
    },
  },

  "aivo.engineering.11.verify-gate-truth-tables": {
    materials:
      "5.0 V regulated supply, 74HC08 quad AND IC, 74HC32 quad OR IC, 74HC04 hex NOT IC, two SPST switches with 10 kohm pull-down resistors, LEDs, and digital voltmeter",
    stimulus:
      "5.0 V CMOS Logic-Gate Verification Bench Table\nVoltage Threshold Spec (V_CC = 5.0 V): Valid Logic LOW (0) = 0.0 V to 0.8 V | Forbidden Indeterminate Band = 0.8 V to 3.5 V | Valid Logic HIGH (1) = 3.5 V to 5.0 V.\nMeasured Gate U1 (Labeled 74HC08 AND in Breadboard):\n- A = 0.02 V (0), B = 0.03 V (0) -> Y = 0.04 V (0)\n- A = 0.02 V (0), B = 4.95 V (1) -> Y = 4.91 V (1)\n- A = 4.96 V (1), B = 0.03 V (0) -> Y = 4.92 V (1)\n- A = 4.95 V (1), B = 4.96 V (1) -> Y = 4.93 V (1)\nMeasured Gate U2 (74HC04 NOT):\n- A = 0.02 V (0) -> Y = 4.94 V (1) | A = 4.95 V (1) -> Y = 0.05 V (0)\nFloating Input Test on Gate U3 (Input A left disconnected from both 0 V and 5 V):\n- Measured Input A = 2.15 V -> Output Y flickers erratically between 0.1 V and 4.8 V",
    teach:
      "Digital logic gates represent binary 0 and 1 using defined voltage bands rather than exact single numbers: on a 5.0 V CMOS chip, voltages below 0.8 V read cleanly as Logic LOW (0) and voltages above 3.5 V read cleanly as Logic HIGH (1). Verifying a physical AND, OR, or NOT gate requires testing every single row of its truth table—all 2^n input combinations—with a voltmeter while power and ground pins are cleanly connected. Crucially, an open pushbutton does NOT equal Logic LOW on a CMOS gate; an unconnected 'floating' input drifts into the forbidden 0.8 V–3.5 V zone and picks up stray noise, so a pull-down (or pull-up) resistor is essential to hold a stable default state.",
    guided: {
      prompt:
        "Inspect Gate U1's four measured rows in the Verification Bench Table. Although the socket is labeled 74HC08 (AND), which logic gate is actually installed?",
      choices: [
        "An OR gate (such as 74HC32), because output Y reads HIGH (~4.9 V) whenever at least one input is HIGH",
        "An AND gate (74HC08), because output Y reads LOW at (0, 0) and HIGH at (1, 1)",
        "A NOT gate (74HC04), because output Y switches opposite to input A on the middle rows",
      ],
      correct: 0,
      hint: "Look closely at rows (0, 1) and (1, 0): what should a true AND gate output when only one input is HIGH?",
    },
    practice: {
      prompt:
        "To verify a newly wired two-input AND gate on a 5.0 V supply completely, how many input combinations must be logged and which case should measure near 4.9 V at the output?",
      choices: [
        "Two combinations—(0, 0) and (1, 1)—with output measuring 4.9 V on both cases",
        "All four combinations—(0, 0), (0, 1), (1, 0), and (1, 1)—with output near 4.9 V only at (1, 1)",
        "Three combinations—skipping (0, 0)—with output near 4.9 V whenever either A or B is 5.0 V",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each bench voltage observation or input wiring practice to its digital-logic interpretation.",
      pairs: [
        ["Output reads 4.92 V on a 5.0 V CMOS chip", "Confirmed Logic HIGH (1) well above the 3.5 V threshold"],
        ["Output reads 0.05 V on a 5.0 V CMOS chip", "Confirmed Logic LOW (0) well below the 0.8 V threshold"],
        ["Unwired input pin floats at 2.15 V", "Sits inside the forbidden zone causing erratic output flickering"],
        ["10 kohm resistor from switch pin to GND", "Pull-down resistor locking input cleanly at 0 V when switch opens"],
      ],
    },
    check: {
      prompt:
        "In the Floating Input Test on Gate U3, why did moving a hand near the disconnected wire cause output Y to jump erratically between 0.1 V and 4.8 V?",
      choices: [
        "The regulated 5.0 V bench supply sagged below 2.15 V whenever the input button was left open",
        "Ambient room humidity shorted the IC's internal ground pin directly into the 5.0 V power rail",
        "A floating CMOS pin picks up stray electric noise inside the 0.8 V–3.5 V indeterminate band",
      ],
      correct: 2,
    },
    reteach:
      "Digital hardware is really analog voltage interpreted through threshold rules: below 0.8 V means 0, above 3.5 V means 1, and anything in between is undefined trouble. Always wire a pull-down resistor (like 10 kohm to GND) on pushbutton inputs so opening the switch guarantees 0.0 V instead of a floating antenna. And never shortcut a truth-table test: checking only all-zeros and all-ones cannot tell an AND gate apart from an OR gate, so test every single combination and record actual measured volts beside each 0 or 1.",
    transfer: {
      setting: "Machine-shop safety interlock",
      prompt:
        "A bench saw's motor enable line (Motor = 1) must turn ON only when the blade guard is closed (Guard = 1) AND the emergency stop button is NOT pressed (EStop = 0). Which gate architecture enforces this across all four input cases?",
      choices: [
        "Invert EStop through a NOT gate, then feed Guard and inverted EStop into an AND gate driving Motor",
        "Feed Guard and EStop directly into an OR gate so closing the guard overrides the emergency stop",
        "Feed Guard into a NOT gate and combine with EStop in an AND gate so pressing EStop starts the blade",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A technician verifies a two-input gate labeled AND by checking only (0, 0) -> 0.04 V and (1, 1) -> 4.93 V, then approves the board for assembly. Why is that verification test insufficient?",
      choices: [
        "0.04 V and 4.93 V are not exact 0.00 V and 5.00 V values, which proves the chip is damaged",
        "Both AND and OR gates match on (0, 0) and (1, 1), so testing (0, 1) and (1, 0) is required",
        "Every two-input CMOS chip contains six internal gates that must be tested together in series",
      ],
      correct: 1,
      rubric: {
        what: "Testing every input state of AND, OR, and NOT gates with voltage thresholds and preventing floating CMOS inputs",
        notYet:
          "Tests only a subset of truth-table rows, leaves pushbutton inputs floating without pull resistors, or misclassifies voltages inside the forbidden band.",
        partly:
          "Logs all truth-table rows with valid thresholds, needing one cue to diagnose a mislabeled chip or explain pull-down stabilization.",
        yes: "Verifies all 2^n input states against CMOS voltage bands, uses pull-down/pull-up resistors properly, and diagnoses gate mismatches or interlock logic cleanly.",
      },
    },
  },

  // =========================================================================
  // GRADE 12 STEM & ENGINEERING (6 skills — key balance: 0:10, 1:10, 2:10)
  // =========================================================================

  "aivo.engineering.12.capstone-electronic-device": {
    materials:
      "NTC thermistor divider module, comparator/microcontroller control board, logic-level N-channel MOSFET, 1N4001 flyback diode, 12 V / 450 mA exhaust fan, dual visual-audio alert module, and capstone verification matrix",
    stimulus:
      "Capstone Electronic Device Spec & Verification Matrix — Lab Cabinet Ventilation Controller\nSense -> Decide -> Drive Architecture:\n- Sense: NTC thermistor divider outputting V_sens rising at 0.10 V/deg C (2.50 V at 25.0 deg C; 2.80 V at 28.0 deg C; 3.00 V at 30.0 deg C).\n- Decide: Hysteresis control rule -> Turn Fan + Amber/Audio Alert ON when T >= 30.0 deg C (V_sens >= 3.00 V); Turn OFF only when T <= 28.0 deg C (V_sens <= 2.80 V).\n- Drive: Logic-level N-channel MOSFET (rated 30 V, 2.0 A) switching 12.0 V, 450 mA exhaust fan with reverse flyback diode; 5.0 V control stage draws 40 mA.\nAcceptance Bench Trace:\n- Step 1 (24.0 deg C, 2.40 V): Fan OFF (0 mA), Green LED ON\n- Step 2 (29.0 deg C, 2.90 V, warming): Fan OFF (0 mA), Green LED ON\n- Step 3 (30.2 deg C, 3.02 V, warming): Fan ON (448 mA), Amber LED + chime ON\n- Step 4 (29.0 deg C, 2.90 V, cooling): Fan STAYS ON (446 mA), Amber LED ON (hysteresis verified)\n- Step 5 (27.8 deg C, 2.78 V, cooling): Fan OFF (0 mA), Green LED ON",
    teach:
      "A complete capstone electronic device integrates three cleanly separated stages—Sense, Decide, and Drive—backed by quantitative documentation so another engineer can build, verify, and maintain it. The Sense stage translates a physical variable like temperature into a calibrated voltage; the Decide stage compares that voltage against thresholds using hysteresis (separate turn-on and turn-off points) so sensor noise never makes actuators chatter; and the Drive stage uses a power transistor or MOSFET plus flyback protection so fragile logic pins safely switch high-current loads. Professional capstone sign-off pairs the working prototype with an annotated schematic, a rated bill of materials, a power budget with headroom, and a bench verification matrix proving every requirement.",
    guided: {
      prompt:
        "Compare Step 2 (29.0 deg C warming -> Fan OFF) and Step 4 (29.0 deg C cooling -> Fan ON) in the Acceptance Bench Trace. Why is having two different outputs at the same temperature intentional engineering?",
      choices: [
        "The 2.0 deg C hysteresis deadband (ON at 30.0 deg C, OFF at 28.0 deg C) stops the fan from chattering rapidly around one noisy threshold",
        "The NTC thermistor drifted downward by 2.0 deg C during Step 3 because fan airflow cooled only the power supply",
        "The MOSFET latched permanently shut and could only turn off after disconnecting the 12.0 V cabinet rail",
      ],
      correct: 0,
      hint: "Look at the separate turn-on (30.0 deg C) and turn-off (28.0 deg C) thresholds in the Decide stage specification.",
    },
    practice: {
      prompt:
        "Calculate the peak combined electrical power of the 5.0 V control stage (40 mA) and the 12.0 V exhaust fan (450 mA). Should the capstone use a 12 V, 0.50 A (6.0 W) adapter or a 12 V, 1.0 A (12.0 W) supply?",
      choices: [
        "Peak load is 2.45 W, so the 6.0 W adapter provides over double the required continuous capacity",
        "Peak load is 5.60 W, so the 6.0 W adapter runs cleanly at 93% with ample room for motor surges",
        "Peak load is 5.60 W (0.20 W + 5.40 W), leaving almost no surge margin on 6.0 W; pick 12.0 W",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each electronic capstone documentation artifact to the engineering review question it answers.",
      pairs: [
        ["Annotated schematic with pin numbers and values", "Enables another engineer to wire and verify the exact circuit"],
        ["Sense-Decide-Drive block diagram", "Maps signal flow, voltage domains, and subsystem boundaries"],
        ["Requirement-to-test verification matrix", "Links every brief criterion to measured pass/fail bench data"],
        ["Rated bill of materials and power budget", "Verifies component current margins, supply sizing, and cost"],
      ],
    },
    check: {
      prompt:
        "Why does the Drive stage place a logic-level MOSFET rated at 30 V / 2.0 A between the control board and the 12.0 V / 450 mA fan instead of connecting the fan straight to a 5.0 V logic output?",
      choices: [
        "A 5.0 V logic pin supplies over 2.0 A continuously and would overspeed the 450 mA exhaust fan",
        "A 5.0 V logic pin handles only ~20 mA, whereas the MOSFET switches the 12 V / 450 mA fan safely",
        "A MOSFET boosts 5.0 V upward into 12.0 V internally so the board needs no 12.0 V power supply",
      ],
      correct: 1,
    },
    reteach:
      "When architecting any sensing device, separate low-power brains from high-power muscle cleanly: Sensor -> Conditioned Voltage -> Hysteresis Decision -> Protected Power Switch -> Load. Adding a deliberate gap between turn-on and turn-off (hysteresis) keeps motors, fans, and relays from buzzing rapidly when readings sit right on the boundary. Remember that a working gadget without documentation is only half a capstone—schematics, power budgets with start-up headroom, accessible status alerts, and boundary test tables prove your design is reliable and repeatable.",
    transfer: {
      setting: "Accessible rainwater-cistern pump monitor",
      prompt:
        "A community-garden capstone senses cistern level to run a 12 V transfer pump and sounds an accessible audio-visual low-water alert. During rain testing, surface ripples cause the single-threshold sensor to click the pump on and off every few seconds. What decision-stage change fixes that behavior?",
      choices: [
        "Add hysteresis (distinct on/off thresholds) or a debounce delay so brief ripples cannot chatter",
        "Remove the flyback diode across the pump coil so inductive spikes slow the switching relay down",
        "Wire the 12 V pump straight to the sensor's 5 V pin so supply sag smooths out ripple readings",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A capstone team demonstrates a working cabinet fan prototype with attractive enclosure photos, yet their submission omits the wiring schematic, boundary temperature trace, and behavior if the thermistor wire unplugs. Why cannot reviewers grant acceptance sign-off?",
      choices: [
        "Every electronic capstone requires a custom CNC-milled aluminum case before schematic audits begin",
        "Demonstrating the fan once at room temperature already proves all three sensing stages completely",
        "Acceptance requires reproducible schematics, hysteresis boundary test data, and fault-safe specs",
      ],
      correct: 2,
      rubric: {
        what: "Integrating Sense-Decide-Drive electronics with hysteresis, power margins, and full verification documentation",
        notYet:
          "Wires high-current outputs directly to logic pins, omits hysteresis around noisy thresholds, or turns in a prototype without schematic and test proof.",
        partly:
          "Builds a functional Sense-Decide-Drive circuit with proper power switching, needing one cue to size power-supply headroom or document boundary tests.",
        yes: "Designs, verifies, and documents a complete Sense-Decide-Drive device with hysteresis, power-rating margin, accessible indicators, and full acceptance evidence.",
      },
    },
  },

  "aivo.engineering.12.capstone-structure-build": {
    materials:
      "capstone model bridge brief, pre-build truss calculations, basswood and gusset stock, digital mass scale, safety glasses, catch block, hanging loading bucket, and dial deflection gauge",
    stimulus:
      "Capstone Model Pedestrian-Bridge Brief & Stage-Gate Log\nWritten Brief Requirements:\n- Clear Span = 60.0 cm | Roadway Clearance Width >= 10.0 cm | Max Structure Mass <= 180.0 g\n- Working Midspan Load W = 40.0 N | Required FoS >= 2.0 (Ultimate Capacity >= 80.0 N) | Max Deflection at 40.0 N <= 5.0 mm\nPre-Build Analysis: Truss depth d = 12.0 cm -> Predicted chord demand at 80.0 N ultimate = (P*L)/(4*d) = (80*60)/(4*12) = 100.0 N; basswood chord capacity = 125.0 N.\nFabrication QA Inspection: As-built span = 60.2 cm | Clearance = 10.4 cm | Mass = 164.0 g.\nStaged Load-Test Log (PPE glasses + catch block under bucket, 10 N increments):\n- 20.0 N -> deflection 1.6 mm | 40.0 N -> deflection 3.4 mm | 60.0 N -> deflection 5.3 mm (creak at joint J3)\n- 76.0 N -> abrupt adhesive shear release at gusset joint J3 while wooden chords remain unbroken -> Actual FoS = 76.0 / 40.0 = 1.90",
    teach:
      "Taking a structure from written brief to verified load test follows four disciplined stage gates: brief audit, pre-build analysis, fabrication quality inspection, and safe staged load testing with post-mortem diagnosis. Pre-build calculations predict member forces and expected failure modes before cutting wood; fabrication inspection checks real dimensions, squareness, and mass against every tolerance before loading. During testing, loading incrementally while wearing eye protection and placing a catch block beneath the hanging bucket captures clean elastic deflection curves while containing sudden elastic snap-back energy. When actual fracture happens below calculated chord capacity, inspecting the broken artifact pinpoints whether connections, alignment, or member buckling formed the true weakest link.",
    guided: {
      prompt:
        "Compare the Stage-Gate Log against the Written Brief Requirements. Which criteria did the 164.0 g prototype meet, and which specific criterion fell short?",
      choices: [
        "It satisfied FoS >= 2.0 and span clearance, yet violated both the 180.0 g mass ceiling and 5.0 mm deflection limit",
        "It satisfied span, clearance width, 180.0 g mass cap, and 5.0 mm deflection at 40.0 N (3.4 mm), yet missed FoS >= 2.0 at 1.90",
        "It met every requirement in the brief because 76.0 N sits within five percent of the 80.0 N target load",
      ],
      correct: 1,
      hint: "Check deflection specifically at the 40.0 N working load (not 60.0 N), and compare 76.0 / 40.0 against 2.0.",
    },
    practice: {
      prompt:
        "In the post-mortem inspection, all basswood chords survived unbroken while adhesive gusset joint J3 sheared free at 76.0 N (well below the 100.0 N predicted chord limit). What targeted revision does that evidence direct?",
      choices: [
        "Enlarge gusset overlap area and joint clamping quality at J3 rather than adding heavy replacement chords",
        "Double the cross-sectional thickness of every horizontal basswood chord while keeping the exact same J3 glue area",
        "Reduce the bridge span from 60.0 cm to 45.0 cm so bending moment drops below the J3 adhesive limit",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each structural capstone stage gate to the documented deliverable required before moving forward.",
      pairs: [
        ["Design brief decomposition", "Checklist of span, clearance, mass, deflection, and FoS targets"],
        ["Pre-build structural analysis", "Reactions, peak member forces, and predicted governing failure mode"],
        ["Fabrication QA inspection", "As-built measurements verifying geometry and mass prior to loading"],
        ["Staged load test & post-mortem", "Incremental force-deflection log, safety setup, and fracture autopsy"],
      ],
    },
    check: {
      prompt:
        "Why does the test protocol mandate adding load in measured 10 N increments with eye protection and a catch block positioned just beneath the hanging bucket?",
      choices: [
        "Adding mass in 10 N steps hardens wood adhesive during loading while the catch block doubles peak capacity",
        "Dropping the full 80 N mass at once gives cleaner elastic deflection data than gradual staged loading",
        "Staged steps record deflection cleanly while glasses and the catch block contain sudden fracture snap-back",
      ],
      correct: 2,
    },
    reteach:
      "A chain breaks at its weakest link—and on model and full-scale trusses alike, connections often govern before the main bars ever reach their calculated material limit. Document every stage in order: prove your numbers on paper first, verify your built geometry and weight before testing, measure deflection at the stated working load (40 N here, not near rupture), and photograph the fracture zone immediately after testing. That closed evidence loop lets you spend a few grams right at the weak joint instead of guessing blindly.",
    transfer: {
      setting: "Modular wheelchair-ramp stage prototype",
      prompt:
        "A civil-engineering team designs a portable aluminum accessibility ramp (300 kg working load, required FoS = 2.5 -> 750 kg ultimate). Before fabrication, analysis rates the main deck beams at 880 kg but the welded end tabs at only 620 kg in shear. What is the right stage-gate action?",
      choices: [
        "Proceed to fabrication anyway because the average of 880 kg and 620 kg equals the 750 kg target",
        "Redesign the welded end tabs above 750 kg before cutting metal because the 620 kg connection governs total capacity",
        "Reduce deck-beam size to 620 kg so beams and weld tabs reach identical strength simultaneously",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Reinforcing gusset joints J2–J4 adds 8.0 g (new mass = 172.0 g) and raises ultimate test capacity to 92.0 N with 3.2 mm deflection at 40.0 N. Verify full brief compliance for this revised capstone structure.",
      choices: [
        "Compliant on every metric: mass 172.0 g <= 180.0 g, deflection 3.2 mm <= 5.0 mm, and FoS = 92.0 / 40.0 = 2.30 >= 2.0",
        "Non-compliant: adding 8.0 g raises total mass above 180.0 g even though FoS improves to 2.30",
        "Non-compliant: 3.2 mm deflection is too rigid and prevents the truss from reaching 80.0 N ultimate capacity",
      ],
      correct: 0,
      rubric: {
        what: "Executing brief review, pre-build analysis, fabrication QA, safe staged load testing, and evidence-based post-mortem revision",
        notYet:
          "Skips pre-build calculations, tests without staged increments or safety controls, or changes unrelated members after observing joint separation.",
        partly:
          "Documents dimensions and load readings accurately, needing one cue to interpret governing joint failure or verify all brief constraints simultaneously.",
        yes: "Integrates brief audit, structural calculation, as-built QA, safe staged load testing, and targeted fracture-driven revision across the full capstone lifecycle.",
      },
    },
  },

  "aivo.engineering.12.debug-systematically": {
    materials:
      "three-stage 9.0 V audio-alert board (oscillator, buffer, speaker driver), digital multimeter, oscilloscope, schematic with test points TP1–TP3, and hypothesis-test troubleshooting log",
    stimulus:
      "Fault-Isolation Diagnostic Log — Three-Stage Audio-Alert Amplifier (Symptom: Silent Speaker)\nSignal Chain: 9.0 V Supply -> Stage 1 (1 kHz Oscillator) -> TP1 -> Coupling Cap C2 -> Stage 2 (Unity Op-Amp Buffer) -> TP2 -> Stage 3 (Speaker Driver) -> TP3 -> 8.0 ohm Speaker.\nExpected Nominal Values: Supply pins = +9.0 V DC | TP1, TP2, TP3 = 1.0 kHz, 2.0 V_pp sine wave | Speaker coil = 8.0 ohm.\nLogged Single-Variable Diagnostic Tests:\n- Test 1 (Power-Rail Audit, DMM): Supply rail at Stages 1, 2, and 3 = +8.98 V DC -> Rules out dead supply or broken power bus.\n- Test 2 (Half-Split Check at Midpoint TP2, Scope): TP2 = 0.00 V flat line -> Isolates fault to Stage 1, C2, or Stage 2.\n- Test 3 (Upstream Check at TP1, Scope): TP1 = 1.0 kHz, 2.02 V_pp clean sine -> Confirms Stage 1 works; narrows fault between TP1 and TP2.\n- Test 4 (Input Continuity across C2, Scope): TP1 side of C2 = 2.02 V_pp; op-amp pin 3 side = 0.00 V -> Visual check finds cracked cold solder joint on C2 lead!",
    teach:
      "Systematic circuit debugging treats a broken board like a scientific investigation rather than a guessing game. Always start with the highest-leverage global check—verifying DC supply rails and ground continuity—because a dead rail disables every downstream stage at once. Next, apply binary half-splitting along the signal chain with an oscilloscope: probing midpoint TP2 instantly eliminates half of the circuit in one reading, telling you whether to march upstream toward the source or downstream toward the output. Logging each hypothesis, predicted reading, and single-variable measurement prevents the costly trap of replacing three components simultaneously and never learning what caused the defect.",
    guided: {
      prompt:
        "Inspect Tests 1 and 2 in the Fault-Isolation Diagnostic Log. Why is checking power rails first and then probing midpoint TP2 more effective than replacing the speaker and driver right away?",
      choices: [
        "Speakers rarely break on audio circuits, whereas 9.0 V batteries always sag below 5.0 V under load",
        "An oscilloscope cannot measure audio waveforms at TP3 until midpoint TP2 has been probed first",
        "Power checks rule out global rail loss first, and half-splitting at TP2 cuts the search path in half",
      ],
      correct: 2,
      hint: "Consider how many stages Test 1 and Test 2 each rule in or out with a single measurement.",
    },
    practice: {
      prompt:
        "After Test 2 shows a flat 0.00 V line at TP2 and Test 3 confirms a clean 2.02 V_pp, 1.0 kHz sine wave at TP1, which exact section of the circuit must contain the fault?",
      choices: [
        "Stage 1 (1 kHz oscillator) or the 9.0 V battery clip upstream of test point TP1",
        "The link between TP1 and TP2, covering coupling capacitor C2 and the Stage 2 buffer",
        "Stage 3 (speaker driver) and the 8.0 ohm speaker downstream of test point TP2",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each troubleshooting measurement or habit to the logical diagnostic conclusion it supports.",
      pairs: [
        ["Supply rail reads 0.0 V at all IC power pins", "Points to upstream power-source, switch, or ground-return fault"],
        ["Clean 2.0 V_pp wave at TP1, flat 0 V at TP2", "Confirms Stage 1 works and isolates fault inside Stage 2 link"],
        ["Clean 2.0 V_pp wave at TP3, silent speaker", "Points to open speaker coil or broken jack downstream of TP3"],
        ["Swapping three ICs simultaneously before testing", "Confounds root cause so the real wiring defect stays hidden"],
      ],
    },
    check: {
      prompt:
        "A technician encounters the silent board, immediately swaps the speaker, the op-amp, and the oscillator IC together without taking readings, and the board remains silent. What diagnostic flaw kept the cold solder joint on C2 hidden?",
      choices: [
        "Shotgun part-swapping skipped single-variable signal probing, leaving the open C2 lead undetected",
        "Replacing the op-amp required raising supply voltage from 9.0 V to 18.0 V before restarting",
        "Soldering new ICs routinely creates cold solder joints on coupling capacitors elsewhere on the board",
      ],
      correct: 0,
    },
    reteach:
      "Think of debugging a multi-stage circuit like finding a blocked garden hose along a 100-meter line: check that the spigot is turned on first (power rails), then crack the hose right at the 50-meter midpoint (half-split). If water shoots out at 50 meters, the clog lies downstream; if it is dry at 50 meters, the clog lies upstream. Keep a clean two-column log—'Hypothesis & Expected Reading' beside 'Measured Result'—and change only one variable at a time so every test shrinks your search zone definitively.",
    transfer: {
      setting: "Robotic telemetry link board",
      prompt:
        "A 4-stage robot link (Sensor -> Pre-amp -> ADC -> Radio) transmits all zeros. Power rails measure 3.30 V, a scope trace at the Pre-amp output (midpoint) shows a clean analog sensor signal, and the Radio's data input from the ADC reads flat 0 V. Where should the engineer measure next?",
      choices: [
        "Replace the upstream Sensor immediately because zero output always begins at the sensing probe",
        "Swap the Radio antenna and transmitter module because the ground station logs all-zero packets",
        "Probe the ADC clock, reference, and output pins because signal enters cleanly and vanishes there",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "After reflowing the cracked solder joint on C2, which pair of bench confirmation checks properly closes out the fault-isolation log?",
      choices: [
        "Confirm DC supply still reads +8.98 V on the meter and close the enclosure without testing audio",
        "Verify the 2.0 V_pp wave returns at TP2 and TP3 on the scope and confirm clean speaker tone",
        "Measure resistance across C2 with the 9.0 V battery switched on and confirm zero ohms on DMM",
      ],
      correct: 1,
      rubric: {
        what: "Applying power-first and half-split signal isolation with meters and oscilloscopes while logging single-variable hypotheses",
        notYet:
          "Swaps multiple components randomly without measurements, skips power-rail verification, or skips confirming restored signal after repair.",
        partly:
          "Uses a multimeter or oscilloscope to take readings at test points, needing one cue to half-split systematically or log single-variable hypotheses.",
        yes: "Verifies supply rails first, isolates faults efficiently via half-split probing with logged hypotheses, and confirms end-to-end restoration after repair.",
      },
    },
  },

  "aivo.engineering.12.defend-design-review": {
    materials:
      "structural design review slide deck, CAD elevation and base-plate drawings, 1:10 lateral wind-drift test data, and peer-critique action register",
    stimulus:
      "Campus Solar-Shade Canopy — Design Review Package & Peer-Critique Register\nBaseline Proposal (Rev A): 4.0 m x 4.0 m steel frame (3.0 m column height) holding 160 kg solar array; pinned base plates; ZERO diagonal bracing.\nBaseline Metrics: Vertical gravity stress = 18 MPa vs. 250 MPa yield (FoS_gravity = 13.9) | Scaled lateral wind-drift test = 220 mm full-scale equivalent (exceeds L / 200 = 15.0 mm drift limit!).\nPanel Critiques:\n- C1 (Structural): Pinned unbraced frame racks sideways at 220 mm under wind, violating the 15.0 mm drift cap.\n- C2 (Accessibility): Full floor-to-roof X-bracing on all four sides would obstruct the 120 cm wheelchair pass-through aisle.\n- C3 (Fabrication): Base-plate CAD sheet omits bolt hole diameters and edge-distance tolerances.\nCandidate Revisions:\n- Rev B1: Full floor-to-roof X-bracing on all 4 sides -> drift = 3.0 mm, blocks wheelchair entry (violates C2).\n- Rev B2: Rigid overhead diagonal knee braces (top 60 cm of columns, leaving 240 cm clear headroom and open 400 cm sides) + complete bolt-tolerance CAD callouts -> drift = 9.5 mm (<= 15.0 mm PASS!), unobstructed wheelchair access.\n- Rev B3: Double column steel wall thickness with pinned bases and no bracing -> cost +65%, mass +90%, drift = 110 mm (violates C1).",
    teach:
      "A formal structural design review tests whether a team's calculations, drawings, and prototype measurements hold up under rigorous multidisciplinary scrutiny before money is spent on fabrication. Presenting effectively means separating what your evidence proves from what remains vulnerable—for instance, showing a huge vertical gravity safety factor cannot excuse excessive horizontal wind sway on an unbraced frame. Strong engineers treat peer critique as free early risk reduction: they log every structural, accessibility, and manufacturing comment into an action register, evaluate candidate revisions against ALL stakeholders' constraints simultaneously, and close each item with updated numbers, drawings, and re-test data.",
    guided: {
      prompt:
        "During the Rev A review, the presenter cites FoS_gravity = 13.9 to argue the canopy is already safe. Why did Structural Critique C1 still block approval?",
      choices: [
        "Vertical reserve cannot stop lateral wind racking on unbraced pinned posts, leaving 220 mm drift",
        "A vertical safety factor above 10.0 violates steel codes by making the four columns overly brittle",
        "The 160 kg solar array exceeds the 250 MPa compressive yield stress of structural steel columns",
      ],
      correct: 0,
      hint: "Compare vertical gravity loading against horizontal lateral wind drift in the Baseline Metrics.",
    },
    practice: {
      prompt:
        "Evaluate Rev B1, Rev B2, and Rev B3 against all three review-panel critiques (C1, C2, and C3). Why does Rev B2 achieve full review sign-off?",
      choices: [
        "Rev B2 achieves the lowest absolute drift (3.0 mm) by enclosing all four perimeter bays with full X-braces",
        "Rev B2 cuts drift to 9.5 mm via overhead knee braces, keeps wheelchair access open, and adds bolt specs",
        "Rev B2 doubles column steel thickness to stiffen pinned base joints without needing updated CAD drawings",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each design-review critique to the concrete engineering deliverable required to close that action item.",
      pairs: [
        ["Wind drift exceeds the L / 200 (15.0 mm) limit", "Updated lateral stiffness calculation plus re-tested model sway under 15.0 mm"],
        ["Bracing blocks wheelchair pass-through aisle", "Clearance elevation drawing showing open walkways and 240 cm headroom"],
        ["Base-plate bolt details are missing from prints", "Revised CAD detail sheet adding hole sizes, edge distances, and tolerances"],
        ["Overturning anchor safety is undocumented", "Free-body uplift calculation proving anchor bolts exceed wind pull-out"],
      ],
    },
    check: {
      prompt:
        "Why did Rev B3 (doubling column wall thickness while keeping pinned bases and zero bracing) remain non-compliant despite raising steel mass by 90% and cost by 65%?",
      choices: [
        "Heavier steel columns attracted double the lateral wind pressure across the 160 kg solar canopy roof",
        "Doubling column wall thickness cut structural steel yield strength from 250 MPa down to 125 MPa",
        "An unbraced pin-jointed frame still racks 110 mm sideways, adding mass without solving geometry",
      ],
      correct: 2,
    },
    reteach:
      "Defending a design review does not mean arguing that your first draft is flawless—it means defending every sound engineering choice with transparent numbers and revising swiftly whenever critique uncovers an unmet limit or stakeholder conflict. When two critiques pull against each other—like needing lateral wind stiffness while preserving unobstructed wheelchair aisles—look for geometric solutions (such as high overhead knee braces) that satisfy both simultaneously, then bring back updated drawings and test data to close the action register.",
    transfer: {
      setting: "Municipal timber bike-bridge CDR",
      prompt:
        "At a critical design review for a timber footbridge, maintenance reviewers warn that horizontal steel pocket joints will trap rainwater and rot the wood within five years even though dry load tests passed. What is the professional engineering response?",
      choices: [
        "Log the durability item, add joint drainage slots and flashing, update docs, and re-present",
        "Dismiss the durability warning because dry load tests already proved FoS >= 2.0 on day one",
        "Swap the whole bridge to unbraced plastic planks without recalculating deflection or budget",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "What distinguishes a rigorous structural design defense from defensive pushback during a peer review?",
      choices: [
        "Insisting that original calculations never need revision once CAD drawings have been printed",
        "Using calculations and test data to justify valid choices while revising wherever critique finds gaps",
        "Accepting every suggestion blindly even when a proposed change breaks accessibility or safety rules",
      ],
      correct: 1,
      rubric: {
        what: "Defending structural choices with calculations, drawings, and test data while reconciling multidisciplinary critiques through targeted revisions",
        notYet:
          "Dismisses valid drift or accessibility critiques, lacks quantitative backup for claims, or chooses a revision that breaks another constraint.",
        partly:
          "Addresses the primary structural critique quantitatively, needing one cue to reconcile accessibility clearances or CAD fabrication tolerances.",
        yes: "Defends validated choices with calculations and test data, logs every multidisciplinary critique, and closes all action items with verified revisions.",
      },
    },
  },

  "aivo.engineering.12.optimize-weight-strength": {
    materials:
      "structural iteration logbook, digital gram balance, balsa/basswood beam prototypes, 50 cm test span jig, digital force gauge, and bending-stress diagram",
    stimulus:
      "Structural Weight-Optimization Iteration Log\nHard Requirement: Simply supported 50.0 cm span must sustain Ultimate Midspan Load >= 120.0 N while minimizing total mass.\nOptimization Metric: Load-to-Mass Ratio = Ultimate Failure Load (N) / Prototype Mass (g).\nRecorded Trade-Off Iterations:\n- Iteration 1 (Baseline solid-web box beam): Mass = 80.0 g | Failure = 160.0 N | Ratio = 2.00 N/g | Note: Heavy neutral-axis web carried minimal bending stress.\n- Iteration 2 (Circular web cutouts along neutral axis): Mass = 56.0 g (-30.0%) | Failure = 154.0 N | Ratio = 2.75 N/g | Note: Compliant (+34 N margin); top flange buckled.\n- Iteration 3 (Thinned top & bottom flanges by 40% too): Mass = 40.0 g | Failure = 96.0 N | Ratio = 2.40 N/g | Note: Non-compliant (< 120 N); early top-flange buckling.\n- Iteration 4 (Restored thicker top compression flange + triangulated open web + tapered ends): Mass = 45.0 g (-43.8%) | Failure = 135.0 N | Ratio = 3.00 N/g | Note: Compliant (+15 N margin); lowest valid mass!",
    teach:
      "Structural optimization seeks the lightest possible build that still clears a hard minimum strength constraint—never sacrificing required capacity just to chase lower grams. Understanding internal stress distribution tells engineers exactly where material earns its keep: in a bending beam, axial stress peaks along the outer top and bottom flanges and drops to zero along the mid-height neutral axis, while bending moment itself peaks at midspan and drops to zero at simply supported ends. Carving away lightly stressed core material (as in open triangulated trusses or circular web cutouts) and tapering depth toward the supports slashes mass dramatically while preserving outer flange stiffness. Logging mass, failure load, failure mode, and load-to-mass ratio on every iteration prevents overshooting the minimum strength floor.",
    guided: {
      prompt:
        "Inspect Iterations 1 and 2 in the Weight-Optimization Iteration Log. Why did cutting circular holes along the mid-height web remove 30% of beam mass while reducing failure load by less than 4% (160 N to 154 N)?",
      choices: [
        "Circular holes increase wood density along the neutral axis so the remaining core carries double the bending stress",
        "Bending stress is near zero along the mid-height neutral axis and peaks at the outer flanges, so core cutouts shed lightly stressed mass",
        "Removing 24.0 g of wood eliminated self-weight that previously used up 96% of the beam's strength",
      ],
      correct: 1,
      hint: "Recall how bending tension and compression stress vary from the middle of a beam's height out to its top and bottom edges.",
    },
    practice: {
      prompt:
        "Evaluating all four logged iterations against the >= 120.0 N ultimate strength requirement, which prototype represents the optimal design and what is its load-to-mass ratio?",
      choices: [
        "Iteration 3 (40.0 g, 96.0 N, 2.40 N/g) because it achieved the lowest absolute prototype mass",
        "Iteration 1 (80.0 g, 160.0 N, 2.00 N/g) because it carried the highest raw ultimate test load",
        "Iteration 4 (45.0 g, 135.0 N, 3.00 N/g) because it minimizes mass while clearing the 120.0 N floor",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each weight-reduction strategy to the structural mechanics principle that makes it work or fail.",
      pairs: [
        ["Carving cutouts along the mid-height web", "Removes low-stress neutral-axis material without weakening flanges"],
        ["Thinning the top compression flange by 40%", "Triggers premature buckling and drops capacity below the 120 N floor"],
        ["Tapering beam depth toward pinned end supports", "Matches reduced material to bending moment dropping toward zero"],
        ["Reshaping a solid rod into a wider hollow tube", "Places material far from the centerline to raise stiffness per gram"],
      ],
    },
    check: {
      prompt:
        "Why must Iteration 3 (40.0 g, 96.0 N) be disqualified during constrained optimization even though its 2.40 N/g ratio beats Baseline Iteration 1 (2.00 N/g)?",
      choices: [
        "Constrained optimization requires clearing the 120.0 N floor, and 96.0 N falls 24.0 N short",
        "Any strength-to-mass ratio below 2.50 N/g disqualifies a prototype regardless of peak load",
        "Cutting structural mass exactly in half violates bending efficiency limits on a 50 cm span",
      ],
      correct: 0,
    },
    reteach:
      "Optimization is disciplined subtraction, not blind shaving: keep material where stress is high (top compression flange, bottom tension flange, midspan depth) and trim where stress is low (mid-height neutral axis and outer supports where moment nears zero). Record every build in a numbered iteration table—mass, failure load, load-to-mass ratio, and exact failure mode. When one cut goes too far (like thinning the top flange in Iteration 3), your log tells you immediately to restore only that overloaded zone while keeping every successful weight cut intact.",
    transfer: {
      setting: "Aerospace drone motor-arm redesign",
      prompt:
        "A quadcopter carbon-fiber motor boom weighs 64.0 g and breaks at 192.0 N (spec >= 150.0 N). Redesigning it as a wider-diameter hollow tube reduces mass to 48.0 g with a 168.0 N failure load. How did its load-to-mass ratio and compliance change?",
      choices: [
        "Ratio fell from 3.50 N/g to 3.00 N/g because peak breaking load dropped by 24.0 N overall",
        "Ratio rose from 3.00 to 3.50 N/g while cutting mass 25% and staying 18.0 N above spec",
        "Ratio stayed flat at 3.00 N/g because hollow tubes lose proportional stiffness per gram",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In Iteration 4, the team tapered the beam thinner near both simply supported ends while keeping full depth at midspan. What structural principle justifies tapering the ends?",
      choices: [
        "End supports carry zero vertical shear force, so end zones experience neither shear nor bending",
        "Tapering the ends shifts the maximum bending moment away from midspan onto the end support pins",
        "Bending moment peaks at midspan and drops to zero at both supports, so ends need less flange depth",
      ],
      correct: 2,
      rubric: {
        what: "Minimizing structural mass subject to a minimum strength floor by removing low-stress material and tracking iterative trade-offs",
        notYet:
          "Chooses an under-strength lightweight build, removes high-stress flange material indiscriminately, or skips logging iteration metrics.",
        partly:
          "Computes load-to-mass ratios accurately across iterations, needing one cue to explain neutral-axis or end-taper stress distribution.",
        yes: "Optimizes load-to-mass efficiency strictly above the strength floor, targets low-stress regions systematically, and documents every iteration's failure mode.",
      },
    },
  },

  "aivo.engineering.12.program-microcontroller-io": {
    materials:
      "5.0 V microcontroller board with 10-bit ADC (0–1023), analog humidity sensor, 470 ohm and 330 ohm resistors, NPN driver transistor, 12 V misting valve with flyback diode, wiring map, and boundary-trace log",
    stimulus:
      "Microcontroller I/O Pinout, Code Listing & Boundary Trace — Terrarium Mist Controller\nHardware Wiring Map:\n- Humidity Sensor analog out -> Pin A0 (10-bit ADC: 0 = 0% RH, 1000 = 100% RH -> 10 ADC counts per 1% RH)\n- Pin D6 (digital out) -> 470 ohm resistor -> NPN Base -> switches 12.0 V misting valve (flyback diode + shared GND)\n- Pin D7 (digital out) -> 330 ohm resistor -> Blue LED -> GND\nDesign Brief Rule: Turn misting valve and LED ON strictly below 55% RH (adc < 550); keep OFF at 55% RH or higher (adc >= 550).\nDraft Firmware Snippet:\n  // setup(): pinMode(6, OUTPUT); pinMode(7, OUTPUT);\n  // loop(): int reading = analogRead(A0);\n  //         if (reading <= 550) { digitalWrite(6, HIGH); digitalWrite(7, HIGH); }\n  //         else                { digitalWrite(6, LOW);  digitalWrite(7, LOW);  }\nBoundary Verification Trace:\n- adc = 549 (54.9% RH): Brief = ON  | Draft = ON  (Match)\n- adc = 550 (55.0% RH): Brief = OFF | Draft = ON  (Mismatch!)\n- adc = 551 (55.1% RH): Brief = OFF | Draft = OFF (Match)",
    teach:
      "Programming a microcontroller to bridge physical sensors and actuators requires tight alignment between three artifacts: the hardware wiring map, the firmware pin/threshold logic, and a boundary-value test trace. Analog inputs pass through an analog-to-digital converter (on a 10-bit 5.0 V board, mapping 0.0–5.0 V into integers 0–1023), while digital outputs must be configured explicitly via pinMode(..., OUTPUT) before driving base resistors or LEDs. Subtle off-by-one comparison bugs (writing <= instead of <) stay completely invisible if you test only distant values like 200 and 800, so rigorous engineers verify three consecutive counts straddling the exact switchover edge (threshold - 1, threshold, threshold + 1).",
    guided: {
      prompt:
        "Inspect the Draft Firmware Snippet and Boundary Verification Trace against the brief rule (ON strictly below 55% RH, meaning adc < 550). Which single edit resolves the mismatch at adc = 550?",
      choices: [
        "Change analogRead(A0) to digitalRead(A0) so the controller ignores decimal humidity increments",
        "Swap HIGH and LOW inside the else branch so both 549 and 551 hold the misting valve ON",
        "Change `if (reading <= 550)` to `if (reading < 550)` so 550 turns OFF while 549 stays ON",
      ],
      correct: 2,
      hint: "Look closely at what operator includes 550 as ON versus excluding 550 from the ON condition.",
    },
    practice: {
      prompt:
        "Suppose a student omits `pinMode(6, OUTPUT);` from `setup()`, leaving pin D6 in its default `INPUT` mode. What electrical behavior occurs when `digitalWrite(6, HIGH)` executes?",
      choices: [
        "It enables only a weak internal pull-up rather than an active driver, starving the NPN base current",
        "It shorts the 12.0 V misting valve straight into the 5.0 V logic core and damages analog pin A0",
        "The compiler automatically forces pin D6 to OUTPUT mode whenever `digitalWrite` appears in `loop()`",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each hardware or firmware element of the terrarium controller to its verified engineering role.",
      pairs: [
        ["analogRead(A0) scaling 0–5 V into 0–1023", "Converts continuous sensor voltage into integers for threshold code"],
        ["pinMode(6, OUTPUT) inside setup()", "Configures D6 as a low-impedance output capable of sourcing base current"],
        ["470 ohm resistor between D6 and NPN base", "Protects pin D6 while driving the valve transistor into saturation"],
        ["Trace log at adc = 549, 550, and 551", "Verifies the exact transition edge and catches off-by-one bugs"],
      ],
    },
    check: {
      prompt:
        "On a 5.00 V, 10-bit ADC (scale 0 to 1023, ADC ≈ (V / 5.00) * 1023), the humidity sensor outputs 2.75 V. What integer reading does `analogRead(A0)` return, and what state should the corrected controller command?",
      choices: [
        "ADC ≈ 275, commanding the misting valve ON because 275 sits below 550",
        "ADC ≈ 563, commanding the misting valve OFF because 563 >= 550",
        "ADC ≈ 550, toggling the misting valve ON because 2.75 V is half of 5.50 V",
      ],
      correct: 1,
    },
    reteach:
      "Treat embedded code and breadboard wires as one coupled blueprint: a flawless sketch drives nothing if the physical jumper sits on the wrong pin or if `pinMode(..., OUTPUT)` is forgotten. Convert real-world units carefully—on a 10-bit 5.0 V ADC, multiply voltage fraction (V / 5.0) by 1023 to predict the exact integer your `if` statement sees. Then prove your code works by logging the exact three-step boundary (just below, right on, and just above the threshold) alongside the real LED and actuator states.",
    transfer: {
      setting: "Smart crosswalk pedestrian counter",
      prompt:
        "A student writes bug-free firmware reading an infrared pedestrian detector on `D2` (`INPUT_PULLUP`, LOW when beam breaks) to flash a caution LED on `D9`, yet the wiring diagram and breadboard actually connect the detector to `D4`. Why does the crosswalk prototype stay unresponsive?",
      choices: [
        "Because infrared sensors can only connect to analog pins A0–A5 rather than digital inputs",
        "Because `INPUT_PULLUP` disables pin D9 whenever pin D2 detects an open circuit",
        "Because the code reads unattached pin D2 instead of wired pin D4, breaking software-to-hardware pin mapping",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Why does documenting three consecutive boundary readings (549, 550, and 551) verify a programmed threshold better than recording two distant readings like 200 and 800?",
      choices: [
        "Distant points still pass with an off-by-one `<=` bug, whereas boundary points prove the exact edge",
        "Analog sensors turn non-linear below 300 and above 700, so distant readings lose voltage calibration",
        "Microcontrollers evaluate `if` checks differently at 550 than 200 because 550 exceeds an 8-bit byte",
      ],
      correct: 0,
      rubric: {
        what: "Aligning microcontroller wiring maps, pinMode setup, ADC conversion, and boundary-value firmware traces to a brief",
        notYet:
          "Omits output pin configuration, leaves code pins mismatched from wiring diagrams, or tests only far-away inputs that miss boundary bugs.",
        partly:
          "Fixes the threshold operator or wiring map accurately, needing one cue to compute 10-bit ADC counts or explain boundary-trace coverage.",
        yes: "Documents synchronized wiring and firmware cleanly, converts sensor volts to 10-bit ADC values accurately, and verifies exact switchover edges with boundary traces.",
      },
    },
  },
};
