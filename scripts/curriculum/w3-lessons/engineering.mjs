/**
 * K12-9 Wave 3 authored skill-lesson source: STEM & Engineering Grades 6–8
 * (`engineering`, 30 skills: 11 Grade 6 + 10 Grade 7 + 9 Grade 8).
 *
 * Middle-school NGSS MS-ETS1 & STEM engineering lessons for Forge covering
 * structures (cantilevers, truss tension/compression, tipping stability,
 * column buckling, strength-to-weight optimization, shake-table seismic
 * bracing, multi-constraint towers, beam force sketches, load paths),
 * simple & compound machines (ideal vs. actual mechanical advantage, ramp
 * efficiency, gear trains, bicycle drivetrains, linked marble machines,
 * torque arms, compound stage advantage, trade-off evaluation, spec-to-lift
 * verification), circuits (series/parallel brightness, electrical safety,
 * multimeter placement, voltage dividers, variable-resistance dimming,
 * Ohm's law graphing, LDR/thermistor sensor triggers, equivalent resistance,
 * protective LED resistors), and NGSS engineering design (constraint
 * screening, data-generating models, multi-prototype data synthesis).
 */

export const lessons = {
  // =========================================================================
  // GRADE 6 STEM & ENGINEERING (11 skills)
  // =========================================================================

  "aivo.engineering.6.build-cantilever": {
    materials:
      "cardstock strips, wooden craft sticks, two C-clamps, a metric ruler, a 200 g slotted mass, and a cantilever bench-test log",
    stimulus:
      "Cantilever Bench Test Spec & Trial Table\nTarget: Reach 20 cm past desk edge, support 200 g (2.0 N) at tip, zero under-support past desk edge, max backspan 15 cm.\nPrototype A: Flat single cardstock strip, 5 cm backspan, 1 clamp -> bends 9.0 cm, slips out at 100 g.\nPrototype B: Folded 2.5 cm tall U-channel, 12 cm backspan, 2 spaced clamps -> bends 1.2 cm, holds 200 g at 20 cm.\nPrototype C: Flat strip propped by a wooden block 10 cm past desk edge -> holds 200 g, breaks no-under-support rule.\nPrototype D: Tapered truss 4 cm deep at desk edge and 1 cm deep at tip, 12 cm backspan, 2 clamps -> bends 0.6 cm, holds 250 g at 20 cm.",
    teach:
      "A cantilever is a structural beam anchored at only one end so its free tip extends past an edge with no support underneath. Hanging a 2.0 N weight 20 cm past the desk edge creates a turning effort, or bending moment, of 0.40 N·m right at the desk edge—the highest-stress zone along the entire beam. Under that downward tip load, the top surface of the beam stretches in tension while the bottom surface squeezes in compression, and the anchored backspan tries to pry upward off the table. Folding the material into a taller vertical channel or deep tapered truss near the clamp increases bending stiffness, while using a longer backspan held by two spaced clamps keeps the anchor from peeling loose.",
    guided: {
      prompt:
        "Review the Cantilever Bench Test Spec & Trial Table. Why did Prototype B carry 200 g with only 1.2 cm of bend while Prototype A slipped at 100 g?",
      choices: [
        "Its folded U-channel added vertical stiffness and two spaced clamps anchored a 12 cm backspan",
        "Its cardstock weighed twice as much at the free tip to balance the desk edge",
        "Its overhang reached only 10 cm past the desk instead of the required 20 cm",
      ],
      correct: 0,
      hint: "Compare both the cross-section shape and the clamping anchor length between Prototype A and Prototype B.",
    },
    practice: {
      prompt:
        "Using the Cantilever Bench Test Spec & Trial Table, why must an engineer reject Prototype C even though it held the full 200 g load?",
      choices: [
        "Its backspan measured 12 cm, which exceeded the 15 cm anchor limit",
        "Placing a prop block 10 cm past the edge breaks the rule against under-support",
        "Holding 200 g proves the flat strip carried too much mass for the desk clamps",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each cantilever design adjustment to the structural effect it produces during a 20 cm tip-load test.",
      pairs: [
        ["Increasing beam depth right at the desk edge", "Resists peak bending moment at the root"],
        ["Adding a second clamp farther back on the table", "Stops the anchored tail from prying upward"],
        ["Taping extra clay directly onto the free tip", "Increases downward bending moment at the edge"],
        ["Folding flat cardstock into an upright U-channel", "Raises stiffness without adding much material"],
      ],
    },
    check: {
      prompt:
        "A team mounts a stiff wooden boom 20 cm past the desk edge, and a 2.0 N tip load causes the boom to pivot upward at its rear end rather than snap in the middle. Which revision fixes that exact mode of failure?",
      choices: [
        "Trim 4 cm off the anchored backspan so less wood touches the desk",
        "Sand the top surface of the overhang thinner near the free tip",
        "Extend the anchored backspan and clamp both near the edge and near the rear tail",
      ],
      correct: 2,
    },
    reteach:
      "Picture a diving board bolted to a concrete deck. When a diver stands on the far tip, the board does not break near the diver's toes—it bends hardest right over the front edge of the concrete, and the rear bolts pull upward against the deck. Therefore, a strong cantilever puts its deepest reinforcement over the desk edge and locks its tail down with a wide anchor spacing. Any prop placed beneath the projecting overhang turns a cantilever into an ordinary bridge and no longer meets a cantilever brief.",
    transfer: {
      setting: "Bus-stop shelter canopy",
      prompt:
        "Transit engineers design a glass-and-steel bus shelter roof that projects 2.0 m outward from rear support posts with no front columns blocking wheelchairs. Where should the roof ribs be deepest?",
      choices: [
        "Right where the ribs bolt to the rear posts, tapering thinner toward the outer front edge",
        "Right along the outer front drip edge, tapering paper-thin near the rear posts",
        "Uniformly thin from front to back with heavy decorative stone hung from the outer lip",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student has one spare wooden splint to strengthen a 20 cm cantilever beam that currently sags sharply right at the desk edge under 200 g. Where should the student glue the splint for the greatest gain in tip-load capacity?",
      choices: [
        "Across the last 5 cm of the overhanging tip right beside the hanging weight",
        "Vertically along the beam across the desk edge from clamp into overhang",
        "Flat underneath the desk drawer completely separate from the clamped beam",
      ],
      correct: 1,
      rubric: {
        what: "Reinforcing a 20 cm cantilever at peak bending stress and anchoring its backspan without under-support",
        notYet:
          "Places reinforcement only at the free tip, leaves the anchor loose, or props the overhang from underneath.",
        partly:
          "Identifies the desk edge as the bending zone or improves clamping, needing one cue to address both root depth and tail anchorage.",
        yes:
          "Positions vertical stiffness across the desk-edge root and secures a sufficient clamped backspan to hold the tip load cleanly with zero under-support.",
      },
    },
  },

  "aivo.engineering.6.compare-ideal-actual": {
    materials:
      "a meterstick lever, triangular fulcrum, 10 N spring scale, dual-sheave pulley rig, hooked masses, and a mechanical-advantage lab sheet",
    stimulus:
      "Lever & Pulley Mechanical Advantage Lab Sheet\nClass-1 Lever: Effort arm = 36 cm, Load arm = 9 cm | Ideal MA = 36 / 9 = 4.0 | Measured: 24 N load lifted with 8 N effort -> Actual MA = 24 / 8 = 3.0.\nMovable Pulley Rig: 3 rope segments pull upward on the load block | Ideal MA = 3.0 | Measured: 24 N load lifted with 10 N effort -> Actual MA = 24 / 10 = 2.4.",
    teach:
      "Engineers separate ideal mechanical advantage (IMA) from actual mechanical advantage (AMA) to see how much force a machine loses to real-world friction. Ideal mechanical advantage comes strictly from geometry—for a lever, divide effort-arm length by load-arm length; for a pulley, count the rope strands lifting the movable load block. Actual mechanical advantage comes from force readings—divide the output load weight by the measured input effort force. Because pivot friction, pulley-axle drag, and the pulley block's own weight always absorb some of your pull, AMA is lower than IMA in every real machine.",
    guided: {
      prompt:
        "Use the Lever & Pulley Mechanical Advantage Lab Sheet to compare the class-1 lever's predicted geometry with its bench test. What are its IMA and AMA?",
      choices: [
        "IMA is 3.0 from the measured forces, and AMA is 4.0 from the lever arms",
        "IMA is 4.0 from the lever arms, and AMA is 4.0 because force readings match ideal geometry",
        "IMA is 4.0 from 36 cm divided by 9 cm, and AMA is 3.0 from 24 N divided by 8 N",
      ],
      correct: 2,
      hint: "Compute IMA using arm lengths (effort arm / load arm) and AMA using force readings (load force / effort force).",
    },
    practice: {
      prompt:
        "On the Lever & Pulley Mechanical Advantage Lab Sheet, the movable pulley rig predicts an IMA of 3.0 yet delivers an AMA of 2.4. What accounts for that 0.6 gap?",
      choices: [
        "Axle friction, rope bending, and lifting the pulley wheel housing require extra input pull",
        "One of the three supporting rope strands vanished once the 24 N weight left the table",
        "Gravity pulled sideways on the meterstick while the spring scale was calibrated",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each lab quantity into whether it belongs to Ideal Mechanical Advantage (geometry) or Actual Mechanical Advantage (measured forces).",
      pairs: [
        ["Effort arm 40 cm divided by load arm 10 cm", "Ideal Mechanical Advantage (IMA)"],
        ["Measured 35 N crate divided by 10 N spring-scale pull", "Actual Mechanical Advantage (AMA)"],
        ["Counting 4 supporting rope strands on a movable pulley", "Ideal Mechanical Advantage (IMA)"],
        ["Measured 18 N lifted block divided by 6 N input force", "Actual Mechanical Advantage (AMA)"],
      ],
    },
    check: {
      prompt:
        "A second lever has a 40 cm effort arm and a 10 cm load arm. During testing, it lifts a 28 N weight using an 8 N spring-scale pull. Which statement reports its IMA and AMA accurately?",
      choices: [
        "IMA is 3.5 and AMA is 4.0 because real levers gain extra force from pivot friction",
        "IMA is 4.0 and AMA is 3.5, showing a 0.5 reduction from friction and slight beam flex",
        "IMA is 5.0 and AMA is 3.5 because 40 cm plus 10 cm equals 50 cm total length",
      ],
      correct: 1,
    },
    reteach:
      "Keep two simple formulas side by side on your lab card: IMA = distances or rope strands (what the blueprint promises without friction), and AMA = load force divided by pull force (what the spring scale actually shows). Notice that if a lever has IMA = 4, a frictionless 28 N load would need only 7 N of pull (28 / 4 = 7). Measuring 8 N instead of 7 N immediately tells you 1 N went into overcoming friction, lowering AMA from 4.0 down to 3.5.",
    transfer: {
      setting: "School theater stage fly-rig",
      prompt:
        "A stagehand uses a 4-supporting-strand pulley rig (IMA = 4.0) to raise a 160 N painted backdrop and measures a steady 50 N pull on the rope. What is the rig's actual mechanical advantage?",
      choices: [
        "4.0, because four rope strands always keep actual advantage identical to ideal",
        "2.5, found by dividing the 50 N rope pull by 20",
        "3.2, found by dividing the 160 N load by the 50 N effort pull",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two student rigs are tested: Rig X (lever: 30 cm effort arm, 6 cm load arm; lifts 45 N with 10 N) and Rig Y (4-strand pulley; lifts 40 N with 12.5 N). Which comparison matches the data?",
      choices: [
        "Rig X achieves AMA 4.5 vs. IMA 5.0 (90% of ideal), closer to ideal than Rig Y's AMA 3.2 vs. IMA 4.0 (80%)",
        "Rig Y achieves AMA 4.0 vs. IMA 3.2, outperforming Rig X because pulleys have zero sliding friction",
        "Both rigs achieve identical AMA values of 4.0 because both lift loads near 40 N",
      ],
      correct: 0,
      rubric: {
        what: "Computing IMA from geometry and AMA from force readings, then attributing their difference to real friction losses",
        notYet:
          "Swaps IMA and AMA formulas, adds arm lengths instead of dividing, or predicts AMA larger than IMA.",
        partly:
          "Computes either IMA or AMA correctly for one machine, needing one cue to divide load by effort or explain friction loss.",
        yes:
          "Calculates both IMA and AMA accurately for levers and pulleys and explains the gap using concrete friction and hardware losses.",
      },
    },
  },

  "aivo.engineering.6.compute-ramp-efficiency": {
    materials:
      "an inclined plane board, 30 N test block, wheeled dolly, coarse friction mat, 20 N spring scale, and meterstick",
    stimulus:
      "Inclined Plane Dynamometer Log\nLoad weight = 30 N | Vertical lift height = 0.6 m | Ramp length = 2.0 m | Useful work output = 30 N × 0.6 m = 18 J.\nTrial 1 (Dry plywood): Steady pull = 12 N -> Work input = 12 N × 2.0 m = 24 J | Efficiency = 75% | Friction loss = 6 J.\nTrial 2 (Wheeled dolly on plywood): Steady pull = 10 N -> Work input = 10 N × 2.0 m = 20 J | Efficiency = 90% | Friction loss = 2 J.\nTrial 3 (Coarse grit mat): Steady pull = 15 N -> Work input = 15 N × 2.0 m = 30 J | Efficiency = 60% | Friction loss = 12 J.",
    teach:
      "An inclined plane lets you lift a heavy crate with less force, yet friction between the load and the ramp steals part of your work as heat. Useful work output equals the crate's weight multiplied by the vertical height lifted: W_out = F_load × h. Total work input equals your steady pull force multiplied by the full distance traveled along the ramp: W_in = F_pull × d. Dividing W_out by W_in and multiplying by 100% yields ramp efficiency. In Trial 1, lifting 30 N up 0.6 m takes 18 J of useful lift while pulling 12 N along 2.0 m costs 24 J of work input, giving 18 / 24 = 75% efficiency with 6 J dissipated by sliding friction.",
    guided: {
      prompt:
        "According to the Inclined Plane Dynamometer Log, how much work went into useful lift versus friction during Trial 1 on dry plywood?",
      choices: [
        "24 J went into lifting the block vertically and 18 J turned into heat along the board",
        "18 J raised the block 0.6 m vertically and 6 J was lost to sliding friction",
        "12 J raised the block 0.6 m vertically and 12 J was lost inside the spring scale",
      ],
      correct: 1,
      hint: "Subtract useful work output (18 J) from total work input (24 J) to find the energy lost to friction.",
    },
    practice: {
      prompt:
        "Compare Trial 2 (wheeled dolly) and Trial 3 (coarse grit mat) on the Inclined Plane Dynamometer Log. Why did efficiency jump from 60% to 90%?",
      choices: [
        "Adding wheels cut the ramp length in half while doubling the crate weight",
        "Rolling wheels increased the useful vertical lift from 18 J to 30 J",
        "Switching from rough sliding to rolling cut friction losses from 12 J down to 2 J",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each inclined-plane measurement or calculation to its role in a ramp efficiency analysis.",
      pairs: [
        ["Crate weight multiplied by vertical shelf height", "Useful work output (W_out)"],
        ["Steady pull force multiplied by full ramp length", "Total work input (W_in)"],
        ["Work input minus useful work output", "Energy lost to friction"],
        ["(W_out divided by W_in) × 100%", "Ramp mechanical efficiency"],
      ],
    },
    check: {
      prompt:
        "A student pulls a 40 N box steadily up a 2.0 m ramp to reach a 0.5 m platform using a 12.5 N pull along the surface. What are the ramp's efficiency and friction loss?",
      choices: [
        "Efficiency is 80% (20 J output divided by 25 J input), with 5 J lost to friction",
        "Efficiency is 62.5% (12.5 J output divided by 20 J input), with 7.5 J lost to friction",
        "Efficiency is 125% (25 J output divided by 20 J input), with 5 J gained from gravity",
      ],
      correct: 0,
    },
    reteach:
      "Check your ramp calculations with a two-step sanity guard. Step 1: multiply Weight × Vertical Height for W_out, and Pull Force × Ramp Length for W_in—never mix ramp length with weight. Step 2: verify that W_out is smaller than W_in. Because friction always resists motion and turns some input work into warmth at the contact surface, a passive ramp's efficiency must always fall strictly below 100%.",
    transfer: {
      setting: "Gymnasium equipment loading ramp",
      prompt:
        "Custodians roll a 100 N mat cart up a 4.0 m loading ramp onto a 0.8 m stage using a steady 25 N push along the incline. What share of their pushing work actually raised the cart?",
      choices: [
        "64%, because 25 N divided by 4.0 m equals 6.25 N per meter",
        "80%, because 80 J of useful vertical lift came from 100 J of pushing work",
        "100%, because rubber wheels eliminate all friction losses on metal ramps",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A lab group records 32.4 J of useful lift from 30.0 J of pull work and reports 108% ramp efficiency. Which diagnosis best explains that impossible result?",
      choices: [
        "The smooth plywood surface generated 2.4 J of extra lifting energy while the block moved",
        "Efficiency naturally rises above 100% whenever a ramp stretches longer than one full meter",
        "A measurement error occurred—such as misread height or scale angle—since friction keeps efficiency below 100%",
      ],
      correct: 2,
      rubric: {
        what: "Computing ramp work input, work output, percentage efficiency, and attributing losses to friction",
        notYet:
          "Multiplies weight by ramp length, divides W_in by W_out, or accepts efficiencies above 100% as physically normal.",
        partly:
          "Computes W_in and W_out accurately but needs one cue to form the percentage ratio or connect the energy gap to friction.",
        yes:
          "Calculates W_out, W_in, efficiency, and friction loss cleanly and flags readings above 100% as measurement errors.",
      },
    },
  },

  "aivo.engineering.6.label-tension-compression": {
    materials:
      "drinking straws, braided kite string, paperclip pin joints, binder clips, a 500 g test mass, and a truss test log",
    stimulus:
      "Warren Bridge Truss Diagnostic Log (30 cm span, end supports at L and R, downward 500 g load at bottom midpoint M)\nTop horizontal bar (A-B): Drinking straw stays rigid under load; replacing with string causes instant folding collapse.\nBottom horizontal chords (L-M and M-R): Braided string pulls drum-tight and supports full 500 g mass without slack.\nOuter end diagonals (L-A and B-R): Drinking straws hold firm; replacing L-A with string causes the frame to slump flat.\nInner V-diagonals (A-M and M-B): Braided string pulls straight and taut as the load hangs from M.",
    teach:
      "Every bar in a loaded truss experiences either tension (being pulled longer) or compression (being squeezed shorter). You can prove which force acts in each member by swapping stiff straws with flexible string. String resists tension effortlessly by pulling taut, yet goes slack the instant anything pushes its ends inward. A rigid straw carries compression until it bends. In the loaded Warren bridge truss supported at both ends with a downward weight at bottom center M, the top bar A-B and outer end diagonals L-A and B-R are squeezed in compression, whereas the bottom chord L-M-R and inner V-diagonals A-M and M-B stretch in tension.",
    guided: {
      prompt:
        "Based on the Warren Bridge Truss Diagnostic Log, what does the taut braided string along bottom chords L-M and M-R prove about the force inside those members?",
      choices: [
        "Bottom chords L-M and M-R are in tension, being pulled outward as the bridge spans the load",
        "Bottom chords L-M and M-R are in compression, being pushed inward from both ends",
        "Bottom chords L-M and M-R carry zero force because all weight stays inside the top bar",
      ],
      correct: 0,
      hint: "Recall that a flexible string can resist pulling forces tightly but collapses whenever squeezed.",
    },
    practice: {
      prompt:
        "In the Warren Bridge Truss Diagnostic Log, replacing top horizontal bar A-B with string makes the entire truss fold immediately. Which conclusion does that trial support?",
      choices: [
        "Top bar A-B carries no structural force when the load sits at the bottom center",
        "Top bar A-B is stretched in tension too hard for braided string to endure",
        "Top bar A-B is squeezed in compression, which a limp string cannot resist",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each member of the loaded Warren bridge truss by whether it carries tension or compression.",
      pairs: [
        ["Top horizontal bar A-B", "Compression (squeezed)"],
        ["Bottom horizontal chord L-M", "Tension (stretched)"],
        ["Outer sloped end strut L-A", "Compression (squeezed)"],
        ["Inner sloped hanger A-M lifting midpoint M", "Tension (stretched)"],
      ],
    },
    check: {
      prompt:
        "A student constructs a wall-mounted triangular sign bracket: a horizontal wooden bar extends straight out from the wall at the bottom, and an angled cable runs from the wall above down to the outer tip holding a heavy sign. Which force labels match both members?",
      choices: [
        "Both the upper angled cable and lower horizontal bar are in compression",
        "The upper angled cable is in tension while the lower horizontal bar is in compression",
        "The upper angled cable is in compression while the lower horizontal bar is in tension",
      ],
      correct: 1,
    },
    reteach:
      "Use the string test mentally whenever you inspect a truss diagram. Ask yourself: if I replace this single bar with a shoelace and hang the load, will the shoelace snap tight like a tug-of-war rope, or will its two ends push toward each other and crumple? Tug-of-war taut means tension; crumpling slack means compression. In a standard bridge truss supported underneath at its ends, the top bends inward (compression) while the bottom stretches outward (tension).",
    transfer: {
      setting: "Pedestrian park footbridge",
      prompt:
        "Park engineers inspect a steel Warren truss footbridge crossing a creek. Why can they safely use slender high-strength steel rods for the bottom tension chord while building the top compression chord from thicker hollow box beams?",
      choices: [
        "Box beams resist compression buckling, whereas slender steel rods hold pulling tension cleanly",
        "Box beams act strictly as guardrails while slender steel rods absorb downward compression from pedestrians",
        "Bottom truss chords carry almost zero pulling force once hikers walk past the bridge center span",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During a model test of a 3-triangle truss loaded at its bottom center joint M, a team replaces inner diagonal M-B with string and outer diagonal B-R with string. What will they observe when adding the 500 g mass?",
      choices: [
        "Both strings stay completely taut because every diagonal bar inside a bridge truss carries tension",
        "Inner diagonal M-B goes slack under load while outer diagonal B-R pulls straight and drum-tight",
        "Inner diagonal M-B pulls taut in tension while outer diagonal B-R goes slack under compression",
      ],
      correct: 2,
      rubric: {
        what: "Labeling truss members in tension vs. compression using taut-string and rigid-straw evidence",
        notYet:
          "Labels every truss bar as carrying the same force type or treats limp string as capable of supporting compression.",
        partly:
          "Identifies top-chord compression and bottom-chord tension correctly, needing one cue to evaluate diagonal members.",
        yes:
          "Accurately classifies top chords, bottom chords, and diagonals as tension or compression and backs each label with string/straw behavior.",
      },
    },
  },

  "aivo.engineering.6.predict-bulb-brightness": {
    materials:
      "a 6.0 V battery pack, three identical 24 Ω mini-lamps in sockets, insulated leads, an ammeter, and a digital light sensor (lux meter)",
    stimulus:
      "Photometer Circuit Bench Log (6.0 V constant supply, identical 24 Ω lamps, light sensor fixed 10 cm from Bulb 1)\nLayout 1 (Single bulb): 6.0 V across bulb | Current = 0.25 A | Bulb 1 = 120 lux.\nLayout 2 (Two bulbs in series): 3.0 V across each bulb | Loop current = 0.125 A | Bulb 1 = 30 lux, Bulb 2 = 30 lux.\nLayout 3 (Two bulbs in parallel): 6.0 V across each branch | Branch currents = 0.25 A each (0.50 A total supply) | Bulb 1 = 119 lux, Bulb 2 = 120 lux.",
    teach:
      "Adding a second identical lamp changes brightness dramatically depending on whether you wire it in series or in parallel. In a series loop, both lamps share one single path, so total resistance doubles, current drops by half, and the 6.0 V battery splits into just 3.0 V per lamp—making both bulbs noticeably dimmer (30 lux instead of 120 lux). In a parallel circuit, each lamp gets its own independent branch directly across the 6.0 V rails, so both lamps glow at full single-bulb brightness (~120 lux) while the battery supplies double the total current (0.50 A).",
    guided: {
      prompt:
        "Examine the Photometer Circuit Bench Log. What happens to Bulb 1's brightness when a second identical bulb is added in series (Layout 2) versus in parallel (Layout 3)?",
      choices: [
        "Bulb 1 stays at 120 lux in series and drops to 30 lux in parallel",
        "Bulb 1 drops sharply to 30 lux in series but remains near 120 lux in parallel",
        "Bulb 1 jumps to 240 lux in both layouts because two lamps double the voltage",
      ],
      correct: 1,
      hint: "Compare the Bulb 1 lux column across Layout 1, Layout 2, and Layout 3.",
    },
    practice: {
      prompt:
        "In Layout 3 of the Photometer Circuit Bench Log, both parallel bulbs shine near 120 lux. What trade-off appears in the battery's supply current?",
      choices: [
        "Total supply current doubles to 0.50 A, so the battery pack drains twice as early",
        "Total supply current drops to 0.125 A because branches share one fixed flow",
        "Total supply current stays locked at 0.25 A regardless of how many branches connect",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each observed circuit outcome into whether it matches a Series Lamp Layout or a Parallel Lamp Layout.",
      pairs: [
        ["Adding a third identical lamp dims every lamp in the string", "Series lamp layout"],
        ["Unscrewing Bulb 2 leaves Bulb 1 glowing at full brightness", "Parallel lamp layout"],
        ["Supply voltage divides equally across each identical lamp", "Series lamp layout"],
        ["Each branch receives full 6.0 V and draws its own 0.25 A", "Parallel lamp layout"],
      ],
    },
    check: {
      prompt:
        "A student wires three identical 24 Ω bulbs in parallel across a 6.0 V battery pack, then unscrews the middle bulb from its socket. What will the light sensor aimed at Bulb 1 read?",
      choices: [
        "0 lux, because unscrewing any single lamp opens the whole battery circuit path",
        "30 lux, because the 6.0 V supply now divides unevenly across the remaining bulbs",
        "Near 120 lux, because Bulb 1's own branch still spans the full 6.0 V supply",
      ],
      correct: 2,
    },
    reteach:
      "Think of a parallel circuit like lanes leaving a highway toll plaza that all start at the same 6-meter hilltop and drop to the same ground level. Adding another lane lets a second stream of cars roll down at full energy without slowing the first lane—though twice as many cars leave the hilltop each minute. A series circuit puts two tollgates back to back on one single road, forcing every car to spend half its height drop at each gate so both lights run dim.",
    transfer: {
      setting: "Classroom hallway display case",
      prompt:
        "Students wire four identical accent lamps inside a trophy cabinet so all four shine at full brightness and the other three stay lit if one bulb burns out. Which layout meets both goals?",
      choices: [
        "Wire all four lamps in a single series loop from one switch",
        "Wire all four lamps in parallel branches across the power rails",
        "Wire two lamps in series and leave two lamps unconnected as spares",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Before closing a switch on a 6.0 V pack with two identical bulbs, a student predicts: 'Both lamps will measure ~30 lux and unscrewing either one will shut both off.' Which wiring layout matches that prediction?",
      choices: [
        "A single-loop series circuit where current passes through Bulb 1 and then Bulb 2",
        "A two-branch parallel circuit where each bulb connects directly across the battery",
        "A short-circuited battery with both bulbs taped to the outside of the case",
      ],
      correct: 0,
      rubric: {
        what: "Predicting and confirming bulb brightness, branch independence, and supply current in series vs. parallel circuits",
        notYet:
          "Predicts that series bulbs keep full brightness or that unscrewing one parallel bulb shuts off the remaining branch.",
        partly:
          "Matches dimmer output to series wiring, needing one cue to connect parallel brightness to full branch voltage and higher total current.",
        yes:
          "Predicts brightness, single-bulb removal effects, and supply current accurately for both series and parallel layouts using sensor data.",
      },
    },
  },

  "aivo.engineering.6.predict-gear-train": {
    materials:
      "plastic spur gears (10T, 12T, 16T, 20T, 24T, 30T, 36T, 40T), pegboard axles, dry-erase marker flags, and a gear-train log",
    stimulus:
      "Bench Gear-Train Spec Sheet (Simple Meshed Spur Gears)\nTrain A (2 gears): Driver Gear 1 (12 teeth, CW) -> Driven Gear 2 (36 teeth).\n  Ratio = 12 / 36 = 1/3 turn of Gear 2 per 1 turn of Gear 1 | Gear 2 turns CCW.\nTrain B (3 gears): Driver Gear 1 (24 teeth, CW) -> Idler Gear 2 (16 teeth) -> Output Gear 3 (12 teeth).\n  Directions: Gear 1 CW -> Gear 2 CCW -> Gear 3 CW.\n  Rate: Gear 2 makes 24 / 16 = 1.5 turns; Gear 3 makes 24 / 12 = 2.0 turns per 1 turn of Gear 1.",
    teach:
      "Every time two spur gears mesh tooth to tooth, the driven gear turns in the opposite direction from its driver. To predict the relative rotation rate of a driven gear, divide the driver's tooth count by the driven gear's tooth count: Turns_driven = Turns_driver × (Teeth_driver / Teeth_driven). A small gear driving a large gear lowers rotation rate while raising turning force; a large gear driving a small gear raises rotation rate. In a simple chain like Train B, the middle idler gear reverses direction once more so the output turns the same way as the driver, while its tooth count cancels out of the overall ratio (24/16 × 16/12 = 24/12 = 2.0).",
    guided: {
      prompt:
        "Using Train A on the Bench Gear-Train Spec Sheet, you turn the 12-tooth driver gear 6 full revolutions clockwise (CW). How many turns and in which direction does the 36-tooth driven gear complete?",
      choices: [
        "18 turns clockwise (CW), because 36 teeth multiply every turn of the driver by 3",
        "2 turns clockwise (CW), because meshed gears share one common turning direction",
        "2 turns counterclockwise (CCW), because 6 × (12 / 36) = 2 and one mesh reverses",
      ],
      correct: 2,
      hint: "Multiply 6 driver turns by (12 / 36), and remember that directly meshed gears turn in opposite directions.",
    },
    practice: {
      prompt:
        "Look at Train B on the Bench Gear-Train Spec Sheet. If the 24-tooth driver completes 4 clockwise turns, what is the motion of the 12-tooth output gear?",
      choices: [
        "2 turns counterclockwise (CCW)",
        "8 turns clockwise (CW)",
        "6 turns counterclockwise (CCW)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each simple meshed gear pairing (Driver turning CW) to the output gear's direction and turns per 1 driver turn.",
      pairs: [
        ["12T driver -> 24T output (2 gears)", "0.5 turn CCW"],
        ["30T driver -> 10T output (2 gears)", "3.0 turns CCW"],
        ["24T driver -> 16T idler -> 12T output (3 gears)", "2.0 turns CW"],
        ["10T driver -> 20T idler -> 20T output (3 gears)", "0.5 turn CW"],
      ],
    },
    check: {
      prompt:
        "A student swaps the 16-tooth middle idler gear in Train B for a much larger 40-tooth idler gear while keeping the 24-tooth driver and 12-tooth output unchanged. How does the 12-tooth output gear behave per 1 clockwise turn of the driver?",
      choices: [
        "It still makes 2.0 turns clockwise because the idler's tooth count cancels out of the overall ratio",
        "It slows to 0.6 turns clockwise because the larger 40-tooth idler reduces output rotation",
        "It reverses to 2.0 turns counterclockwise because adding teeth flips gear direction",
      ],
      correct: 0,
    },
    reteach:
      "Count gear teeth like moving chain links: one tooth on the driver can push only one tooth on the next gear past the contact point. When a 24-tooth gear turns once, 24 teeth pass through the mesh, forcing a 12-tooth gear to spin twice (24 / 12 = 2) so 24 of its teeth pass too! Even if a middle idler sits between them, those exact 24 teeth still move through the idler into the final gear. Track direction by alternating CW, CCW, CW along each mesh.",
    transfer: {
      setting: "Hand-cranked kitchen mixer",
      prompt:
        "A manual egg beater uses a 45-tooth hand-crank gear meshed directly with a 15-tooth beater gear. When a cook turns the crank 1 revolution clockwise, what does the beater gear do?",
      choices: [
        "Makes one-third of a revolution counterclockwise",
        "Makes 3 full revolutions clockwise",
        "Makes 3 full revolutions counterclockwise",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A four-gear simple train connects in order: 10T driver (CCW) -> 20T -> 30T -> 40T output. If the 10-tooth driver turns 8 full revolutions counterclockwise, predict the motion of the 40-tooth output gear.",
      choices: [
        "32 revolutions clockwise (CW)",
        "2 revolutions clockwise (CW)",
        "2 revolutions counterclockwise (CCW)",
      ],
      correct: 1,
      rubric: {
        what: "Predicting gear direction across meshes and calculating relative turns from tooth counts",
        notYet:
          "Assumes meshed gears turn the same way or divides driven teeth by driver teeth instead of driver by driven.",
        partly:
          "Finds either the right turn count or the right direction across a train, needing one cue to track alternating meshes or idler cancellation.",
        yes:
          "Computes output turns accurately using tooth ratios and tracks alternating clockwise/counterclockwise directions across multi-gear trains.",
      },
    },
  },

  "aivo.engineering.6.predict-tipping-point": {
    materials:
      "foam-core model towers, steel ballast washers, plumb-line string with paperclip bob, hinged tilt board with protractor, and stability log",
    stimulus:
      "Tilt-Board Stability Log (Non-slip grip ramp; tipping occurs when vertical plumb line from center of mass crosses base edge)\nTower 1 (Uniform block): Base width = 10 cm (half-base 5 cm), CoM height = 10 cm -> Tips at ~27°.\nTower 2 (Bottom ballast): Base width = 10 cm (half-base 5 cm), CoM height = 5 cm -> Tips at 45°.\nTower 3 (Top battery mast): Base width = 10 cm (half-base 5 cm), CoM height = 15 cm -> Tips at ~18°.\nTower 4 (Wide outrigger base): Base width = 20 cm (half-base 10 cm), CoM height = 10 cm -> Tips at 45°.",
    teach:
      "A rigid tower stays upright on a slope as long as a vertical plumb line dropped straight down from its center of mass (balance point) falls inside its base footprint. The exact tipping point arrives the instant tilt moves that plumb line past the downhill edge of the base. Two geometric factors control how far a tower can lean before tipping: base width and center-of-mass height. As the Tilt-Board Stability Log shows, lowering the center of mass from 10 cm to 5 cm (Tower 2) or widening the base from 10 cm to 20 cm (Tower 4) raises the tipping angle from 27° up to 45°.",
    guided: {
      prompt:
        "According to the Tilt-Board Stability Log, why did Tower 3 tip at 18° while Tower 1 with the exact same 10 cm base stayed upright until 27°?",
      choices: [
        "Top battery mass raised CoM to 15 cm, sending its plumb line past the base edge earlier",
        "Adding battery mass at the top narrowed the contact base from 10 cm down to 5 cm during tilt",
        "Non-slip grip tape lost holding traction beneath Tower 3 because heavier towers slide sooner",
      ],
      correct: 0,
      hint: "Compare the CoM height column for Tower 1 (10 cm) and Tower 3 (15 cm) when both share a 10 cm base.",
    },
    practice: {
      prompt:
        "Compare Tower 2 and Tower 4 on the Tilt-Board Stability Log. Both reach an identical 45° tipping limit through two different design changes. What geometric ratio do both towers share?",
      choices: [
        "Both towers were built with identical overall heights of 20 cm above the tilted board",
        "In both towers, half-base width matches center-of-mass height (5 cm to 5 cm; 10 cm to 10 cm)",
        "Both towers concentrate all structural weight directly at their upper roof decks",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each structural change on a 10 cm model tower to how it shifts the tipping angle on a non-slip tilt ramp.",
      pairs: [
        ["Taping heavy steel washers inside the bottom floor", "Increases tipping angle (lowers CoM)"],
        ["Bolting wide stabilizing feet onto the base", "Increases tipping angle (widens base)"],
        ["Mounting a heavy camera sensor on the roof", "Decreases tipping angle (raises CoM)"],
        ["Narrowing the bottom footprint while keeping CoM fixed", "Decreases tipping angle (narrows base)"],
      ],
    },
    check: {
      prompt:
        "A student marks a cardboard tower's balance point at height 8 cm above a 16 cm wide base (half-base = 8 cm) and hangs a plumb string from that mark. At what tilt angle will the plumb line reach the downhill edge and tip the tower?",
      choices: [
        "At 15°, because 8 cm is half of 16 cm",
        "At 90°, because a symmetrical box balances until completely horizontal",
        "At 45°, because the half-base (8 cm) equals the center-of-mass height (8 cm)",
      ],
      correct: 2,
    },
    reteach:
      "Hold a plumb string right against the tower's marked balance point as you slowly raise the tilt board. Gravity always pulls that string straight down toward the floor, even as the tower leans sideways. As long as the string points inside the bottom edge of the tower, gravity pulls the tower back flat onto the ramp. The moment the string crosses outside the downhill corner, gravity pulls the tower over onto its side.",
    transfer: {
      setting: "Hillside trail utility cart",
      prompt:
        "Park crews load a narrow utility cart with heavy concrete bags and lightweight plastic cones before crossing a sloped gravel path. How should they pack the cargo to maximize sideways tilt stability?",
      choices: [
        "Stack the heavy concrete bags onto the upper shelf so the lower axles roll more easily",
        "Place heavy concrete bags flat on the lowest deck between the wheels with cones above",
        "Load all concrete bags along one outside railing so the cart leans toward the hillside",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two antenna masts have identical 12 cm bases. Mast P places its heavy battery near the base (CoM height = 6 cm); Mast Q mounts its battery halfway up (CoM height = 18 cm). Which prediction matches a tilt-board test?",
      choices: [
        "Mast P stays upright until 45°, whereas Mast Q tips near 18° from its higher CoM",
        "Mast Q resists tipping farther than Mast P because extra upper weight presses the base harder",
        "Both masts tip at the exact same tilt angle because their 12 cm bases are equally wide",
      ],
      correct: 0,
      rubric: {
        what: "Using center-of-mass height and base width to predict a tower's tipping limit via plumb-line geometry",
        notYet:
          "Predicts that base width alone controls tipping or that adding mass at the top improves tilt stability.",
        partly:
          "Recognizes that a wider base or lower mass helps stability, needing one cue to link the plumb line crossing the base edge to the tipping angle.",
        yes:
          "Uses balance-point height relative to half-base width to predict tipping limits accurately and explain why lowering CoM or widening the base increases tilt margin.",
      },
    },
  },

  "aivo.engineering.6.spot-electrical-hazards": {
    materials:
      "makerspace safety inspection checklist, electrical hazard scenario cards, lockout/tagout warning tags, and room emergency contact sheet",
    stimulus:
      "Makerspace Room 204 Electrical Inspection Sheet\nStation 1: 120 V soldering-iron cord has a cracked outer jacket exposing bare copper wires near the plug.\nStation 2: Two 6-outlet power strips plugged into each other ('daisy-chained') powering a heat gun, glue gun, 3D printer, and two lamps from one wall outlet; strip feels warm.\nStation 3: Open water bottle spilled across the benchtop 8 cm from a live extension-cord plug junction.\nStation 4: Low-voltage 3.0 V AA battery holder with intact insulated alligator leads wired to a miniature DC fan.",
    teach:
      "Engineering workshops separate harmless low-voltage battery circuits (1.5 V to 9 V DC) from wall-outlet mains power (120 V AC), which carries enough voltage and current to cause lethal electric shock or start a fire. Three classic lab hazards require immediate action: frayed insulation exposing live metal, water near energized connectors (since mineral-rich tap water conducts current), and daisy-chained or overloaded power strips whose internal conductors overheat and melt insulation. If you spot any mains electrical hazard, never touch the damaged cord or wet area with bare hands—keep clear, warn teammates, and notify the teacher or lab supervisor immediately so power can be shut off safely and the tool tagged out.",
    guided: {
      prompt:
        "Inspect the Makerspace Room 204 Electrical Inspection Sheet. Which station shows a safe low-voltage setup, and what makes Station 1 hazardous?",
      choices: [
        "Station 2 is safe because two power strips double the surge protection, and Station 1 only needs masking tape",
        "Station 3 is safe as long as you wipe the puddle with a damp sponge before unplugging the extension cord",
        "Station 4 is a safe 3.0 V setup, whereas Station 1 exposes bare live copper conductors on a 120 V wall cord",
      ],
      correct: 2,
      hint: "Distinguish the intact 3.0 V battery kit from the three stations connected to 120 V wall outlets.",
    },
    practice: {
      prompt:
        "At Station 2 on the Makerspace Room 204 Electrical Inspection Sheet, the daisy-chained power strip feels noticeably warm. Why is that setup an electrical fire hazard, and what is the safe response?",
      choices: [
        "High-wattage loads on one outlet overheat wiring; stop work and alert the teacher to separate circuits",
        "Warm plastic shows the surge strip is operating at peak efficiency; run a desk fan across the plugs",
        "Daisy-chaining reduces electrical resistance; unplug the printer by yanking its cord from across the room",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each workshop electrical hazard to the specific danger it creates and the right safe response.",
      pairs: [
        ["Split cord jacket with bare copper visible", "Shock/short-circuit risk -> do not touch; report and tag out"],
        ["Spilled water spreading toward a live plug", "Conductive path shock risk -> stand back; alert teacher to cut power"],
        ["Two power strips daisy-chained with heaters", "Overload overheating/fire risk -> stop use; alert teacher to separate loads"],
        ["Pulling a wall plug out by tugging the flexible cord", "Internal wire strain/fraying -> always grip the molded plug body"],
      ],
    },
    check: {
      prompt:
        "You arrive at Station 3 and see water creeping toward a plugged-in extension cord on the metal bench. Which step should you take first?",
      choices: [
        "Grab the wet plastic connector quickly with bare hands and lift it up above the puddle",
        "Keep everyone clear of the wet bench and alert the teacher to shut off power safely",
        "Lay thick dry paper towels directly across the live prongs while the outlet stays energized",
      ],
      correct: 1,
    },
    reteach:
      "Memorize a three-step electrical safety protocol: Pause, Keep Clear, Report. First, pause work and treat any 120 V wall outlet, extension cord, or power strip with respect—never fix a frayed mains cord with classroom tape or grab a wet plug. Second, keep yourself and classmates clear of spilled liquids or warm overloaded strips. Third, report the hazard to the teacher or custodian, who can de-energize the circuit safely and remove damaged gear from service.",
    transfer: {
      setting: "Home homework desk setup",
      prompt:
        "While setting up a desk lamp and laptop charger at home, you notice the lamp's plug prongs are bent loose and the cord insulation near the base is split open showing copper strands. What is the safest decision?",
      choices: [
        "Wrap clear office tape tightly around the exposed copper strands and run the lamp on low",
        "Bend the loose metal prongs straight using steel scissors while plugged halfway into the wall",
        "Keep the lamp unplugged, set it out of use, and notify a guardian for proper repair or replacement",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a pre-lab safety walk, a student spots a space heater plugged into a crowded power strip alongside a hot glue gun, plus a cracked cord on a drill charger. Which action log reflects sound electrical safety?",
      choices: [
        "Leave the drill charger running until full, and cover the warm power strip with a dry shop towel",
        "Avoid touching either hazard, warn classmates, and alert the teacher to cut power, tag out the charger, and isolate the heater",
        "Yank the power strip plug by its cord from across the bench and trim away the cracked drill-charger jacket",
      ],
      correct: 1,
      rubric: {
        what: "Identifying frayed cords, water proximity, and overloaded outlets and selecting the safe escalation response",
        notYet:
          "Suggests touching wet energized cords, wrapping bare 120 V wire with tape, or ignoring warm overloaded power strips.",
        partly:
          "Spots the hazard accurately but needs one cue to avoid direct contact and notify a responsible adult to de-energize safely.",
        yes:
          "Identifies each electrical hazard and selects a safe non-contact response that keeps people clear and alerts a teacher or qualified adult.",
      },
    },
  },

  "aivo.engineering.6.use-multimeter": {
    materials:
      "a digital multimeter with red and black test leads, a 4.5 V battery pack, a toggle switch, a 150 Ω resistor, and a circuit wiring board",
    stimulus:
      "Digital Multimeter Bench Guide (Circuit: 4.5 V battery pack -> closed switch -> 150 Ω resistor between nodes A and B -> battery negative)\nCheck 1 (Voltage across resistor): Dial set to V DC | Red lead in VΩmA jack, Black in COM | Probes touch nodes A and B in PARALLEL -> reads 4.5 V.\nCheck 2 (Current in loop): Dial set to mA DC | Loop opened between switch and node A | Red lead clipped to switch, Black lead clipped to node A in SERIES -> reads 30 mA.\nCheck 3 (Resistance): Battery disconnected | Dial set to Ω | Probes touch nodes A and B -> reads 150 Ω.",
    teach:
      "A digital multimeter measures voltage, current, or resistance, yet each setting requires a distinct way of connecting to the circuit. To measure voltage (V DC), touch the probes across two points in parallel—without breaking any wire—because a voltmeter has very high internal resistance and draws almost zero current. To measure current (mA or A DC), open the circuit path and insert the meter in series so the branch current flows right through the meter. Never touch an ammeter across a battery or load in parallel: its near-zero internal resistance creates a direct short circuit that blows the meter's fuse.",
    guided: {
      prompt:
        "According to the Digital Multimeter Bench Guide, how must you wire the multimeter in Check 2 to measure the 30 mA flowing through the 150 Ω resistor?",
      choices: [
        "Keep the loop closed and touch the probes across nodes A and B in parallel while set to mA DC",
        "Open the circuit path and connect the meter probes in series so all loop current passes through the meter",
        "Disconnect the battery completely and switch the dial to the Ω resistance setting",
      ],
      correct: 1,
      hint: "Compare how Check 1 (voltage) and Check 2 (current) change whether the wire loop stays closed or opens.",
    },
    practice: {
      prompt:
        "A student leaves their multimeter dial on 200 mA DC and presses the two probes directly onto the positive and negative terminals of the 4.5 V battery pack. What happens inside the circuit?",
      choices: [
        "The screen displays 4.5 V cleanly without altering the normal battery current flow",
        "The meter's high internal resistance blocks current and shields the battery cells",
        "The low-resistance ammeter shorts across the battery, risking a blown meter fuse",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each multimeter measurement goal to the proper meter dial mode and circuit connection.",
      pairs: [
        ["Voltage drop across a glowing lamp", "V DC mode — parallel across lamp terminals"],
        ["Current flowing out of a battery pack", "mA/A DC mode — series inside an opened wire"],
        ["Resistance value of an unmarked resistor", "Ω mode — component disconnected from power"],
        ["Battery pack open-circuit voltage", "V DC mode — parallel across battery posts"],
      ],
    },
    check: {
      prompt:
        "You want to verify that an unlabeled resistor from a storage tray really equals 150 Ω before wiring it into a powered circuit. Which procedure gives a valid resistance reading?",
      choices: [
        "Leave the resistor completely disconnected from any battery, set the dial to Ω, and touch one probe to each lead",
        "Wire the resistor to a live 4.5 V battery, set the dial to Ω, and hold the probes across the live terminals",
        "Set the dial to mA DC and clip both probes to the same end of the resistor",
      ],
      correct: 0,
    },
    reteach:
      "Remember the simple memory rule: 'Voltmeter straddles, Ammeter splices.' Voltage is a difference between two locations—like measuring the height difference across a waterfall—so the probes straddle the part in parallel without disconnecting anything. Current is flow passing through a pipe—like a waterwheel counting gallons—so you must open the pipe and splice the ammeter in series so every drop goes through the wheel. Always switch back to V DC or OFF when finished so nobody accidentally shorts a circuit on the next test.",
    transfer: {
      setting: "Solar-car pit bench check",
      prompt:
        "Before a solar-car test run, a student wants to check how much voltage the solar panel supplies to the motor terminals while the wheels are spinning. How should they connect the multimeter?",
      choices: [
        "Keep the loop closed, select V DC, and touch both probes in parallel across the motor",
        "Unplug one motor wire, insert the meter in series on mA DC, and record the reading",
        "Leave the motor spinning, turn the dial to Ω resistance, and clip across the solar panel",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look at two lab notes for the 4.5 V / 150 Ω bench circuit. Note P: 'Dial on V DC, probes on A and B -> 4.5 V.' Note Q: 'Dial on mA DC, loop opened before node A, probes bridged across gap -> 30 mA.' Which evaluation is right?",
      choices: [
        "Note P is safe and accurate, whereas Note Q wired the ammeter backward and caused a short circuit",
        "Note Q is accurate, whereas Note P should have opened the wire loop before checking voltage",
        "Both Note P and Note Q placed the meter properly for each reading with no unintended short path",
      ],
      correct: 2,
      rubric: {
        what: "Connecting a multimeter in parallel for voltage, in series for current, and unpowered for resistance",
        notYet:
          "Places an ammeter in parallel across a battery or resistor, or attempts resistance checks on an energized circuit.",
        partly:
          "Wires either voltage or current checks accurately, needing one cue to avoid short-circuit placement on the mA setting.",
        yes:
          "Selects the proper dial mode and circuit connection (parallel for V, series for mA/A, unpowered for Ω) while preventing unintended short paths.",
      },
    },
  },

  "ngss.ms-ets1-2.constraint-screen": {
    materials:
      "engineering design brief cards, pass/fail constraint checklists, weighted criteria rubrics, and prototype spec tables",
    stimulus:
      "Insulated Lunch-Box Redesign Brief & Evaluation Table\nHard Constraints (Pass/Fail): (1) Materials cost <= $12.00; (2) Empty mass <= 400 g; (3) Food-safe non-toxic liner only.\nScored Criteria (max 15 pts): Cold retention (0–10 pts) + Drop durability (0–5 pts).\nDesign Alpha: $11.50 | 380 g | Food-safe liner | Cold 9/10, Drop 4/5 (13/15).\nDesign Beta: $14.25 | 350 g | Food-safe liner | Cold 10/10, Drop 5/5 (15/15).\nDesign Gamma: $9.00 | 310 g | Food-safe liner | Cold 7/10, Drop 5/5 (12/15).\nDesign Delta: $10.00 | 460 g | Food-safe liner | Cold 9/10, Drop 5/5 (14/15).",
    teach:
      "When evaluating rival engineering designs under NGSS MS-ETS1-2, systematic teams always run a constraint screen BEFORE scoring criteria. Constraints are strict pass-or-fail boundaries—such as budget caps, maximum mass, or safety regulations—that every acceptable solution must satisfy. Criteria are desirable performance goals—such as cold retention or durability—used to rank the surviving designs. In the lunch-box table, Designs Beta ($14.25 > $12.00) and Delta (460 g > 400 g) fail hard constraints, so they are screened out first; comparing only feasible Designs Alpha (13/15) and Gamma (12/15) then selects Alpha cleanly.",
    guided: {
      prompt:
        "Apply the Hard Constraints from the Insulated Lunch-Box Redesign Brief first. Which two designs pass the constraint screen and move on to criteria scoring?",
      choices: [
        "Design Alpha and Design Gamma, because both stay at or below $12.00 and 400 g with a food-safe liner",
        "Design Beta and Design Delta, because they earned the two highest criteria totals (15/15 and 14/15)",
        "Design Alpha and Design Beta, because both kept empty mass below 400 g",
      ],
      correct: 0,
      hint: "Check every row against BOTH the $12.00 cost ceiling and the 400 g mass ceiling before looking at the criteria points.",
    },
    practice: {
      prompt:
        "Why would a scoring rubric that skipped the constraint screen pick the wrong winner from the Insulated Lunch-Box Redesign Brief?",
      choices: [
        "It would pick Design Gamma even though Gamma scored lowest on cold retention",
        "It would pick Design Beta at 15/15 even though Beta breaks the $12.00 cost cap",
        "It would drop Design Alpha simply because $11.50 sits close to the $12.00 cap",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each requirement from a school locker-organizer design brief as either a Hard Constraint (pass/fail screen) or a Scored Criterion (ranked trade-off).",
      pairs: [
        ["Must fit inside a 28 cm wide locker door opening", "Hard constraint (pass/fail)"],
        ["Holds as many notebooks neatly as possible", "Scored criterion (ranked)"],
        ["Total build cost must not exceed $8.00", "Hard constraint (pass/fail)"],
        ["Quickest assembly without tools", "Scored criterion (ranked)"],
      ],
    },
    check: {
      prompt:
        "Suppose the lunch-box client approves a revised design of Delta that trims 70 g of shell plastic, cutting its mass from 460 g to 390 g while keeping cost at $10.00 and criteria at 14/15. How does that revision change the final ranking?",
      choices: [
        "Revised Delta remains disqualified because its original draft broke the 400 g mass rule",
        "Revised Delta still loses to Design Beta because Beta earned 15/15 on criteria",
        "Revised Delta now passes every constraint and takes first place among feasible designs at 14/15",
      ],
      correct: 2,
    },
    reteach:
      "Think of constraint screening as a height-and-ticket gate at an amusement ride, and criteria scoring as picking your favorite seat once you are inside. A rider without a valid ticket cannot claim the front seat no matter how eagerly they want it. In engineering, checking pass/fail constraints first saves scoring effort and prevents a team from choosing an over-budget, unsafe, or oversized proposal just because its raw performance numbers look impressive.",
    transfer: {
      setting: "Community park bike-rack bid",
      prompt:
        "A town council evaluates three bike-rack proposals with hard limits of <= $600 cost and rust-proof steel. Bid 1 ($540, rust-proof, 8 bikes), Bid 2 ($720, rust-proof, 14 bikes), and Bid 3 ($490, untreated iron, 10 bikes). Which bid survives the constraint screen?",
      choices: [
        "Bid 2, because 14 bike spaces delivers the highest parking capacity",
        "Bid 1 only, because Bid 2 breaks the budget cap and Bid 3 breaks the rust-proof rule",
        "Bid 3 only, because $490 is the lowest price among all three bids",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student team evaluates four portable phone stands under limits of <= $5.00 cost and <= 150 g mass. Stand W ($4.50, 120 g, stability 8/10), Stand X ($6.00, 110 g, stability 10/10), Stand Y ($4.00, 175 g, stability 9/10), Stand Z ($3.80, 130 g, stability 7/10). Which choice follows a systematic constraint-first process?",
      choices: [
        "Screen out Stands X and Y on cost and mass, then pick Stand W over Stand Z (8/10 vs. 7/10)",
        "Average cost, mass, and stability across all four stands so Stand X takes first place overall",
        "Select Stand Y directly because its 9/10 stability beats Stand W while staying below $5.00",
      ],
      correct: 0,
      rubric: {
        what: "Screening out designs that violate hard constraints before scoring remaining feasible candidates on criteria",
        notYet:
          "Selects a design that breaks a budget, mass, or safety constraint because it has a high performance score.",
        partly:
          "Flags one constraint violation correctly, needing one cue to check all hard limits before comparing criteria totals.",
        yes:
          "Eliminates every design breaking a hard constraint first and defends the top feasible winner using the scored criteria.",
      },
    },
  },

  "ngss.ms-ets1-4.data-model": {
    materials:
      "an adjustable-hub mini wind turbine, protractor pitch gauge, desktop fan, 200 Ω test resistor, digital voltmeter, and multi-trial data sheet",
    stimulus:
      "Mini Wind-Turbine Blade-Pitch Test Rig & Trial Log\nControlled Constants: 3-blade hub, fan 40 cm away on medium, 200 Ω load resistor.\nAdjustable Variable: Blade pitch angle (measured from plane of rotation).\n10° pitch: 1.15 V, 1.18 V, 1.12 V -> Mean = 1.15 V\n20° pitch: 1.82 V, 1.86 V, 1.84 V -> Mean = 1.84 V\n30° pitch: 2.38 V, 2.42 V, 2.40 V -> Mean = 2.40 V\n40° pitch: 1.95 V, 1.91 V, 1.96 V -> Mean = 1.94 V",
    teach:
      "Under NGSS MS-ETS1-4, an engineering model is built to generate reliable quantitative data that guides iterative optimization—not just to look neat on display. A strong test model holds non-test factors constant (same fan distance, same 3-blade hub, same 200 Ω load), lets you adjust ONE setting smoothly (blade pitch angle), and measures a repeatable numerical output (voltage across three trials per setting). In the turbine log, mean output climbs from 1.15 V at 10° to a peak of 2.40 V at 30°, then drops to 1.94 V at 40°, telling the designer exactly where to run finer follow-up tests.",
    guided: {
      prompt:
        "Inspect the Mini Wind-Turbine Blade-Pitch Test Rig & Trial Log. Why did the team keep fan distance at 40 cm and run three trials at every pitch angle?",
      choices: [
        "To finish building all four hubs permanently with glue before reading the voltmeter",
        "To make the fan spin differently at each angle so voltage rises automatically",
        "To isolate pitch angle as the sole changing variable and average out small measurement fluctuations",
      ],
      correct: 2,
      hint: "Think about what holding constants steady and averaging repeated measurements allow you to prove.",
    },
    practice: {
      prompt:
        "Based on the trend in the Mini Wind-Turbine Blade-Pitch Test Rig & Trial Log (1.15 V at 10°, 1.84 V at 20°, 2.40 V at 30°, 1.94 V at 40°), what is the smartest next iterative test to find the true peak?",
      choices: [
        "Stop testing immediately and test 80° and 90° angles where blades face edge-on to the wind",
        "Test finer angles around the peak—such as 25° and 35°—while keeping fan distance and load constant",
        "Move the fan to 20 cm and switch to 5 blades at 30° so voltage jumps higher",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each feature of a student's parachute drop-test model into whether it improves data quality or undermines reliable optimization.",
      pairs: [
        ["Detachable canopy cords allowing three canopy diameters on the same payload", "Improves data quality"],
        ["Changing canopy shape and payload weight at the same time", "Undermines reliable optimization"],
        ["Dropping from a marked 2.5 m balcony line across 4 repeated trials", "Improves data quality"],
        ["Gluing one fixed canopy permanently and recording only 'looks smooth'", "Undermines reliable optimization"],
      ],
    },
    check: {
      prompt:
        "Two teams build solar-water-heater models to test whether black foil or matte black paper warms water more. Team 1 builds twin identical boxes differing only in liner material and logs thermometer readings; Team 2 uses a larger glass box for foil and a smaller plastic box for paper. Which team built a valid data-generating model?",
      choices: [
        "Team 1, because holding box size and glazing constant isolates the liner effect cleanly",
        "Team 2, because comparing two distinct box materials at once collects twice as much useful data",
        "Neither team, because middle-school engineering models should avoid quantitative thermometer logs",
      ],
      correct: 0,
    },
    reteach:
      "Before building a prototype for testing, write down the exact test question you want it to answer: 'How does changing X affect measurable outcome Y?' Then build your model with a quick-change joint for X, lock down every other factor so nothing else drifts, and log at least three trials per setting. When your table shows a clear peak or minimum, narrow your next test around that winning zone instead of guessing blindly.",
    transfer: {
      setting: "Acoustic classroom wall panel",
      prompt:
        "Students design an adjustable sound-baffle test box with a steady speaker inside and a decibel meter outside so they can slide in 1 cm, 2 cm, and 3 cm foam sheets without moving the speaker or meter. Why is that slide-in slot valuable?",
      choices: [
        "It lets the team swap box sizes every trial so the sound meter measures varied rooms",
        "It conceals foam thickness so teammates cannot log numerical decibel reductions",
        "It holds speaker and seal geometry constant while varying foam thickness cleanly",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A team wants to optimize ramp launch height for a gravity-powered model car to hit a 3.0 m target line. Which model setup generates the clearest data for iterative tweaking?",
      choices: [
        "Glue one permanent ramp at an estimated height and push the car lightly whenever it stops short",
        "Use a notched ramp (10–25 cm), release one car from rest three times per notch, and log mean distance",
        "Test four completely different cars simultaneously down four separate ramps across carpet and tile",
      ],
      correct: 1,
      rubric: {
        what: "Designing an adjustable, controlled prototype model that yields quantitative multi-trial data for optimization",
        notYet:
          "Builds a fixed unadjustable model, changes multiple variables simultaneously, or relies on qualitative guesses instead of measurements.",
        partly:
          "Includes one adjustable setting and numerical measurements, needing one cue to hold other variables constant or repeat trials.",
        yes:
          "Constructs a controlled, adjustable model, collects repeated quantitative trials, and uses data trends to guide targeted refinement.",
      },
    },
  },

  // =========================================================================
  // GRADE 7 STEM & ENGINEERING (10 skills)
  // =========================================================================

  "aivo.engineering.7.analyze-bicycle-gears": {
    materials:
      "a bicycle drivetrain diagram, front chainring and rear cassette tooth-count charts, masking-tape rotation markers, and a wheel-travel worksheet",
    stimulus:
      "Commuter Bicycle Drivetrain Spec Table (Rear tire circumference = 2.1 m per wheel revolution)\nLow Climbing Gear: 28T front chainring -> 28T rear cog | Ratio = 28 / 28 = 1.0 wheel turn per pedal turn (2.1 m per crank turn).\nCruise Gear: 42T front chainring -> 21T rear cog | Ratio = 42 / 21 = 2.0 wheel turns per pedal turn (4.2 m per crank turn).\nHigh Flat-Road Gear: 48T front chainring -> 16T rear cog | Ratio = 48 / 16 = 3.0 wheel turns per pedal turn (6.3 m per crank turn).",
    teach:
      "A bicycle integrates multiple simple machines into one human-powered system: crank arms and pedals form a wheel and axle, hand brakes operate as levers, mounting bolts act as screws, and a roller chain links the front chainring to the rear cog so both sprockets spin in the exact same direction. To predict rear-wheel turns per single pedal revolution, divide front chainring teeth by rear cog teeth: Gear Ratio = Front Teeth / Rear Teeth. A high ratio like 48T / 16T = 3.0 rolls the bike 6.3 m per crank turn on level roads but demands firm pedal force, whereas a low ratio like 28T / 28T = 1.0 trades road distance per turn for greater climbing force on steep hills.",
    guided: {
      prompt:
        "Using the Commuter Bicycle Drivetrain Spec Table, a rider shifts into Cruise Gear (42T front, 21T rear) and turns the pedals 5 complete forward revolutions. How does the rear wheel move?",
      choices: [
        "It completes 10 revolutions in the same forward direction, traveling 21.0 m",
        "It completes 2.5 revolutions backward because linked sprockets reverse rotation",
        "It completes 5 revolutions forward because both chainring and cog always stay 1:1",
      ],
      correct: 0,
      hint: "Multiply 5 pedal turns by the 42 / 21 ratio, and remember that a roller chain drives both sprockets in the same direction.",
    },
    practice: {
      prompt:
        "A cyclist rides in High Flat-Road Gear (48T front, 16T rear) from the Commuter Bicycle Drivetrain Spec Table and makes 4 full pedal cranks. How many rear-wheel revolutions and how much travel distance result?",
      choices: [
        "8 wheel revolutions covering 16.8 m",
        "12 wheel revolutions covering 25.2 m",
        "16 wheel revolutions covering 33.6 m",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each bicycle component or gear pairing to its simple-machine role or drivetrain behavior.",
      pairs: [
        ["Hand brake handle pivoting on a bar pin", "Lever multiplying finger squeeze"],
        ["Pedal crank arm turning the bottom spindle", "Wheel and axle generating torque"],
        ["24T front chainring linked to 32T rear cog (0.75 ratio)", "High climbing force, shorter travel per turn"],
        ["48T front chainring linked to 16T rear cog (3.0 ratio)", "Longer flat-road travel per turn, higher pedal force"],
      ],
    },
    check: {
      prompt:
        "Approaching a steep uphill grade, a rider shifts from 48T front / 16T rear down to 24T front / 32T rear. What is the new wheel-turn ratio, and why does pedaling feel easier?",
      choices: [
        "Ratio becomes 1.33 wheel turns per pedal turn, doubling road distance per crank stroke",
        "Ratio becomes 0.75 wheel turns per pedal turn, removing all roller-chain friction uphill",
        "Ratio drops to 0.75 wheel turns per pedal turn, trading distance for higher wheel torque",
      ],
      correct: 2,
    },
    reteach:
      "Track the roller chain one link at a time. Each link pulled forward by a front tooth pulls exactly one tooth on the rear cog in the same direction. If the front chainring has 48 teeth and the rear cog has 16 teeth, one full pedal turn pulls 48 chain links—spinning the smaller 16-tooth rear cog 48 / 16 = 3 full times. Larger rear cogs need more chain links to finish one wheel revolution, giving you mechanical advantage when climbing.",
    transfer: {
      setting: "School-supply cargo trike",
      prompt:
        "A campus cargo trike currently uses a 36T front sprocket and an 18T rear sprocket (2.0 ratio), making ramp climbs hard with heavy boxes. Mechanics swap only the rear sprocket to 27T. What new ratio results?",
      choices: [
        "1.33 wheel turns per pedal turn (36 / 27), lowering required pedal force on the ramp",
        "2.50 wheel turns per pedal turn (45 / 18), increasing ramp travel per crank",
        "0.50 wheel turns per pedal turn (18 / 36), locking the rear axle in reverse",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare Drivetrain X (45T front / 15T rear) and Drivetrain Y (30T front / 20T rear) over 6 complete pedal revolutions. Which quantitative comparison is accurate?",
      choices: [
        "Drivetrain X turns the rear wheel 9 times while Drivetrain Y turns it 18 times over 6 cranks",
        "Drivetrain X gives 18 wheel turns (3.0) while Y gives 9 turns (1.5) with double the torque",
        "Both drivetrains turn the rear wheel 12 times because each gear pairing averages a 2.0 ratio",
      ],
      correct: 1,
      rubric: {
        what: "Identifying simple machines on a bicycle and calculating chainring-to-cog wheel rotation and force trade-offs",
        notYet:
          "Divides rear teeth by front teeth, reverses chain-drive rotation direction, or ignores the distance-versus-force trade-off.",
        partly:
          "Computes the tooth ratio accurately for one gear pairing, needing one cue to relate lower ratios to higher climbing torque.",
        yes:
          "Calculates front-to-rear gear ratios accurately, tracks same-direction chain rotation, and explains force-versus-distance trade-offs.",
      },
    },
  },

  "aivo.engineering.7.build-voltage-divider": {
    materials:
      "a solderless breadboard, 12.0 V DC bench supply, assorted fixed resistors (1 kΩ, 2 kΩ, 3 kΩ, 4 kΩ, 10 kΩ, 20 kΩ), jumper wires, and a digital voltmeter",
    stimulus:
      "Voltage-Divider Reference Bench Log (V_in = 12.0 V; R1 from +12 V to junction J; R2 from junction J to 0 V ground; V_J = V_in × [R2 / (R1 + R2)])\nPair A: R1 = 1 kΩ, R2 = 1 kΩ -> V_J = 6.0 V | Loop current = 6.0 mA.\nPair B: R1 = 3 kΩ, R2 = 1 kΩ -> V_J = 3.0 V | Loop current = 3.0 mA.\nPair C: R1 = 1 kΩ, R2 = 3 kΩ -> V_J = 9.0 V | Loop current = 3.0 mA.\nPair D: R1 = 2 kΩ, R2 = 4 kΩ -> V_J = 8.0 V | Loop current = 2.0 mA.",
    teach:
      "A two-resistor voltage divider taps a predictable fraction of a power supply's voltage at the middle junction between two series resistors. Because the same current flows through both R1 (top resistor to +V_in) and R2 (bottom resistor to 0 V ground), the supply voltage splits in exact proportion to their resistances: V_out = V_in × [R2 / (R1 + R2)]. When R1 and R2 match (Pair A), the junction reads exactly half the supply (6.0 V). Making bottom resistor R2 a larger share of the total resistance raises junction voltage toward V_in (Pair C, 9.0 V), while making R2 a smaller share pulls junction voltage closer to 0 V (Pair B, 3.0 V).",
    guided: {
      prompt:
        "Look at Pair B and Pair C on the Voltage-Divider Reference Bench Log. Both use a 1 kΩ resistor and a 3 kΩ resistor on a 12.0 V supply, yet Pair B outputs 3.0 V and Pair C outputs 9.0 V. Why?",
      choices: [
        "Loop current doubled in Pair C because swapping series resistor order cuts total resistance",
        "The voltmeter leads were accidentally shifted to ammeter mode while testing Pair B's circuit",
        "Junction voltage tracks bottom resistor R2's share of total R: 1/4 of 12 V vs. 3/4 of 12 V",
      ],
      correct: 2,
      hint: "Compare which resistor connects to 0 V ground (R2) in Pair B versus Pair C.",
    },
    practice: {
      prompt:
        "You need a 3.0 V signal from a 9.0 V battery using a two-resistor voltage divider (R1 on top to +9 V, R2 on bottom to ground). Which resistor pair achieves 3.0 V at the middle junction?",
      choices: [
        "R1 = 2 kΩ and R2 = 1 kΩ, because 9.0 V × [1 / (2 + 1)] = 3.0 V",
        "R1 = 1 kΩ and R2 = 2 kΩ, because 9.0 V × [2 / (1 + 2)] = 3.0 V",
        "R1 = 3 kΩ and R2 = 3 kΩ, because equal resistors always divide any supply by three",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each voltage-divider resistor pair (powered by a 12.0 V supply, R1 on top, R2 to ground) to its predicted junction voltage.",
      pairs: [
        ["R1 = 10 kΩ, R2 = 10 kΩ", "6.0 V (half of supply)"],
        ["R1 = 9 kΩ, R2 = 3 kΩ", "3.0 V (one-quarter of supply)"],
        ["R1 = 2 kΩ, R2 = 6 kΩ", "9.0 V (three-quarters of supply)"],
        ["R1 = 4 kΩ, R2 = 2 kΩ", "4.0 V (one-third of supply)"],
      ],
    },
    check: {
      prompt:
        "A student replaces Pair A (R1 = 1 kΩ, R2 = 1 kΩ on 12.0 V) with R1 = 10 kΩ and R2 = 10 kΩ. How do the junction voltage and wasted supply current change?",
      choices: [
        "Junction voltage drops tenfold to 0.6 V while supply current stays at 6.0 mA",
        "Junction voltage stays exactly 6.0 V while supply current drops tenfold from 6.0 mA to 0.6 mA",
        "Junction voltage rises to 12.0 V while supply current increases to 60 mA",
      ],
      correct: 1,
    },
    reteach:
      "Read a voltage divider as a simple fraction bar made of resistance units. Add R1 + R2 to find the total number of equal pieces across the supply voltage. Each piece holds V_in / (R1 + R2) volts. Because your voltmeter measures from the middle junction down to 0 V ground—across R2—multiply the volts-per-piece by R2. For example, on a 12 V supply with R1 = 2 kΩ and R2 = 4 kΩ, there are 6 pieces of 2 V each, and R2 holds 4 pieces = 8.0 V.",
    transfer: {
      setting: "Microcontroller battery monitor",
      prompt:
        "A 10.0 V robotics battery must be scaled down to exactly 2.0 V so a sensitive microcontroller pin can read it safely. Which top (R1) and bottom (R2) resistor combination creates a 2.0 V junction?",
      choices: [
        "R1 = 1 kΩ and R2 = 4 kΩ",
        "R1 = 2 kΩ and R2 = 2 kΩ",
        "R1 = 4 kΩ and R2 = 1 kΩ",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Before touching probes to a breadboard powered by 6.0 V with top resistor R1 = 10 kΩ and bottom resistor R2 = 20 kΩ, predict the middle junction voltage relative to ground.",
      choices: [
        "4.0 V, because R2 carries two-thirds of the 30 kΩ total resistance (6.0 × 20 / 30)",
        "2.0 V, because R1 carries one-third of the total resistance and sits on top",
        "3.0 V, because any pair of kilohm resistors splits a 6.0 V supply evenly",
      ],
      correct: 0,
      rubric: {
        what: "Predicting and selecting series resistor pairs to achieve a target junction voltage in a voltage divider",
        notYet:
          "Uses top resistor R1 in the numerator instead of bottom resistor R2, or assumes any two resistors halve supply voltage.",
        partly:
          "Finds the voltage split when R1 equals R2, needing one cue to compute R2 / (R1 + R2) for unequal resistors.",
        yes:
          "Calculates V_in × [R2 / (R1 + R2)] accurately and chooses resistor ratios that match target junction voltages while managing current draw.",
      },
    },
  },

  "aivo.engineering.7.chain-three-machines": {
    materials:
      "grooved marble ramps, wooden craft-stick levers, movable pulleys, string, latch pins, 12 g steel marbles, 30 g counterweights, and a reliability log",
    stimulus:
      "Three-Stage Marble Transfer Blueprint & 5-Run Reliability Log (Target: guide marble to cup 60 cm away)\nStage 1 (Inclined Plane, 35 cm, 12° slope): Rolls 12 g marble into Stage 2 catch scoop -> 5/5 runs reached scoop cleanly.\nStage 2 (Class-1 Lever, current pivot: 8 cm scoop arm, 16 cm latch-pin arm): Latch pin needs 10 g-force and 1.0 cm upward lift to release Stage 3. Marble delivers only 12 × (8 / 16) = 6 g-force at pin -> 0/5 runs pulled pin free.\nStage 3 (Pulley & 30 g Counterweight): When tested manually by pulling pin, counterweight drops 15 cm and tilts final track into cup -> 5/5 runs hit target.",
    teach:
      "A reliable multi-stage machine works like a relay race where each simple machine's output—its force, travel distance, and alignment—must satisfy the input threshold of the next stage. Instead of rebuilding an entire contraption when a marble stalls, engineers test each stage independently and log pass rates across repeated runs. In the blueprint log, Stages 1 and 3 already succeed 5 out of 5 times, isolating the bottleneck strictly to the Stage 2 lever interface: its 8 cm scoop arm versus 16 cm pin arm gives an MA of 0.5, delivering only 6 g-force to a pin that needs 10 g-force.",
    guided: {
      prompt:
        "Inspect the Three-Stage Marble Transfer Blueprint & 5-Run Reliability Log. Why did Stage 2 stall on all five runs even though Stage 1 delivered the marble accurately every time?",
      choices: [
        "The 12° incline in Stage 1 was too smooth, preventing the marble from reaching the catch scoop",
        "The 8 cm scoop arm and 16 cm pin arm delivered only 6 g-force to a latch needing 10 g-force",
        "Stage 3's 30 g counterweight was too light to tilt the final track even when pulled manually",
      ],
      correct: 1,
      hint: "Compare the upward force produced at the latch pin (6 g-force) with the pin's 10 g-force release requirement.",
    },
    practice: {
      prompt:
        "To fix Stage 2 in the Three-Stage Marble Transfer Blueprint without disturbing Stages 1 or 3, a team slides the fulcrum so the scoop arm is 16 cm and the latch-pin arm is 8 cm (scoop drops 3.0 cm). What force and lift now reach the latch pin?",
      choices: [
        "6 g-force and 6.0 cm lift, still leaving the latch pin jammed tightly",
        "12 g-force and 3.0 cm lift, leaving zero friction margin at the pin",
        "24 g-force and 1.5 cm lift, clearing both the 10 g-force and 1.0 cm thresholds",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each stage-to-stage failure observed during a multi-machine marble test to the targeted engineering fix.",
      pairs: [
        ["Marble rolls off the ramp 2 cm wide of the lever scoop", "Add guide rails to align Stage 1 output with Stage 2 input"],
        ["Lever lifts the release cord but lacks enough force to free the pin", "Shift the fulcrum closer to the pin to raise lever MA"],
        ["Pulley counterweight hits the table before tilting the final chute", "Raise pulley mount or shorten drop slack so full stroke transfers"],
        ["Marble rebounds out of the lever scoop instead of staying to weigh it down", "Line scoop back wall with soft foam to absorb bounce energy"],
      ],
    },
    check: {
      prompt:
        "A student chains an inclined plane (Stage 1), a wheel-and-axle windlass (Stage 2), and a wedge gate (Stage 3). During testing, Stage 1 triggers Stage 2 cleanly 4/5 times, and Stage 3 triggers cleanly whenever tested alone, yet Stage 2's spinning drum stops halfway before sliding the Stage 3 wedge. Which troubleshooting plan is most systematic?",
      choices: [
        "Isolate Stage 2's torque and cord drag, adjust that handoff, and run five full tests",
        "Tear down Stages 1, 2, and 3 completely and replace the entire machine with one long ramp",
        "Glue the Stage 3 wedge permanently open so Stage 2 never has to pull against any resistance",
      ],
      correct: 0,
    },
    reteach:
      "Draw a simple arrow diagram of your three-stage machine showing Output -> Input at every handoff: Stage 1 (rolling kinetic energy & mass) -> Stage 2 (downward scoop push converted to upward pin pull) -> Stage 3 (falling counterweight tilting chute). Check two numbers at every handoff arrow: Is there enough FORCE to trigger the next part, and is there enough TRAVEL DISTANCE to finish the trigger? Fixing one weak handoff raises reliability faster than random tinkering.",
    transfer: {
      setting: "Automated greenhouse watering latch",
      prompt:
        "Students build a three-stage rain-bucket plant waterer: funnel ramp fills a tipping lever bucket (Stage 1 -> 2), which pulls a pulley cord lifting a rubber stopper (Stage 2 -> 3). If the stopper needs 15 N to unseat and the bucket pulls with 12 N, which single change creates reliable margin?",
      choices: [
        "Coat the funnel ramp with slick waterproof paint without altering the lever or pulley",
        "Lengthen the bucket arm 50% (18 N pull) while confirming stopper lift clears the drain",
        "Shorten the bucket lever arm by half so the pulley cord exerts 6 N upward on the stopper",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After adjusting the fulcrum in the Three-Stage Marble Transfer Blueprint, a student wants to confirm that the chain genuinely meets the reliability goal. Which test protocol provides solid engineering evidence?",
      choices: [
        "Nudge the latch pin lightly with a pencil on one successful run and log a pass",
        "Drop a heavier 50 g lead ball once instead of using the specified 12 g marble",
        "Release the 12 g marble hands-free across five straight runs and log every handoff",
      ],
      correct: 2,
      rubric: {
        what: "Tracing mechanical handoffs across three linked simple machines and isolating interface fixes with multi-run logs",
        notYet:
          "Rebuilds working stages randomly, relies on hand nudges during runs, or cannot link one stage's output to the next stage's trigger.",
        partly:
          "Identifies which stage stalled in the log, needing one cue to calculate force/distance margin at the handoff.",
        yes:
          "Traces energy, force, and travel across all three stages, fixes the exact bottleneck interface, and confirms hands-free multi-run reliability.",
      },
    },
  },

  "aivo.engineering.7.compare-column-sections": {
    materials:
      "identical 21.6 cm × 28 cm sheets of 110 gsm cardstock, masking tape measured to 1 cm seams, flat loading plate, 100 g brass weights, and buckling test log",
    stimulus:
      "Paper-Column Buckling Lab Data (Every column built from ONE identical 21.6 cm × 28 cm sheet of 110 gsm cardstock, height = 21.6 cm, 1 cm seam overlap, centered 100 g brass weights)\nProfile A (Flat 3 cm folded strip): Buckled sideways at 200 g.\nProfile B (Hollow triangle, 9.0 cm sides): Flat wall creased inward and buckled at 1,100 g.\nProfile C (Hollow square, 6.75 cm sides): Flat wall creased and buckled at 1,500 g.\nProfile D (Hollow cylinder, 8.6 cm diameter): Carried load evenly until buckling at 2,400 g.",
    teach:
      "Tall, slender columns compressed from above rarely crush like chalk—instead they fail by buckling, suddenly bowing or creasing sideways. Because buckling depends heavily on cross-sectional geometry, reshaping the exact same sheet of cardstock dramatically multiplies its load capacity without adding a single gram of extra paper! A fair structural comparison holds material grade, sheet mass, height, and centered loading constant while changing ONLY cross-section shape. In the buckling log, the hollow circular cylinder carries 2,400 g—twelve times the flat strip and over double the triangle—because its continuous curved wall distributes material evenly in every direction with no wide flat faces to crease early.",
    guided: {
      prompt:
        "Examine the Paper-Column Buckling Lab Data. Why did the hollow circular cylinder (2,400 g) outlast the hollow triangular prism (1,100 g) even though both used identical 21.6 cm × 28 cm sheets?",
      choices: [
        "Its curved wall distributes paper evenly with no wide flat faces to crease early",
        "Rolling cardstock into a hollow cylinder automatically doubled the mass of the paper sheet",
        "The triangular prism was trimmed 5 cm taller than the circular cylinder before loading",
      ],
      correct: 0,
      hint: "Look at how each cross-section places paper relative to the column center and notice where the triangle failed.",
    },
    practice: {
      prompt:
        "A student wants to compare a hollow square column against a hollow cylinder, so they build the square from one sheet of copy paper and the cylinder from two taped sheets of thick poster board. What is the main flaw in that test?",
      choices: [
        "Standard copy paper cannot hold crisp 90° folds cleanly along vertical corners",
        "Hollow cylinders should always be tested horizontally as beams rather than upright",
        "Changing paper grade and sheet count along with shape prevents isolating geometry",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each column cross-section or testing choice to its structural or experimental outcome.",
      pairs: [
        ["Hollow circular cylinder (equal sheet & height)", "Highest buckling load — uniform stiffness in all directions"],
        ["Flat thin cardstock strip (equal sheet & height)", "Lowest buckling load — bends immediately across its thin axis"],
        ["Hollow triangle with wide 9.0 cm flat faces", "Intermediate buckling load — wide flat walls crease inward first"],
        ["Stacking weights off-center on one edge of the top plate", "Invalidates fair comparison by adding sideways bending"],
      ],
    },
    check: {
      prompt:
        "Suppose a team builds a second hollow circular cylinder from the exact same 110 gsm cardstock, rolled to the same 8.6 cm diameter, except they trim its height in half from 21.6 cm down to 10.8 cm. How will its buckling load compare to the 21.6 cm cylinder?",
      choices: [
        "It will buckle at half the load (1,200 g) because shorter walls contain less vertical paper",
        "It will hold a much higher load because shorter columns resist sideways bowing far better",
        "It will buckle at the exact same 2,400 g because height has zero effect on column buckling",
      ],
      correct: 1,
    },
    reteach:
      "Think of standing on an empty aluminum soda can versus a crumpled flat strip of the same aluminum. The cylinder carries an impressive vertical load because every square millimeter of metal curves smoothly around the hollow core, pushing outward against bending in all 360 degrees. Once even one tiny dent flattens part of that wall—just like the wide flat panels on a thin-walled triangular tube—the wall creases inward and collapses right away.",
    transfer: {
      setting: "Highway overpass pier design",
      prompt:
        "Bridge engineers choose hollow cylindrical concrete-and-steel piers instead of thin flat slabs for a tall valley viaduct using the same volume of concrete per meter of height. What structural advantage drives that choice?",
      choices: [
        "Hollow cylinders place concrete evenly around the outer rim, resisting buckling in all directions",
        "Hollow cylinders cut the vertical weight of the highway roadway deck above the piers in half",
        "Flat concrete slabs cannot harden safely once pier height rises past two meters above ground",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student tests three 20 cm columns made from identical single sheets: Shape 1 buckles at 950 g, Shape 2 buckles at 1,450 g, and Shape 3 buckles at 2,250 g. Which label sequence best matches Shapes 1, 2, and 3?",
      choices: [
        "Shape 1 = Hollow Cylinder, Shape 2 = Hollow Square, Shape 3 = Hollow Triangle",
        "Shape 1 = Hollow Square, Shape 2 = Hollow Cylinder, Shape 3 = Flat Folded Strip",
        "Shape 1 = Hollow Triangle, Shape 2 = Hollow Square, Shape 3 = Hollow Cylinder",
      ],
      correct: 2,
      rubric: {
        what: "Controlling material and height to test column cross-sections and ranking buckling resistance from data",
        notYet:
          "Ranks flat strips above hollow cylinders or alters paper thickness/height across shapes during the same comparison.",
        partly:
          "Identifies the cylinder as strongest, needing one cue to explain flat-wall creasing or controlled-variable requirements.",
        yes:
          "Keeps material, mass, height, and loading centered, ranks cross-sections accurately, and links buckling resistance to geometric distribution.",
      },
    },
  },

  "aivo.engineering.7.dim-with-resistance": {
    materials:
      "a 5.0 V power supply, 150 Ω fixed protective resistor, red LED (2.0 V forward drop), thick 6B graphite track on index card, sliding metal probe, and milliammeter",
    stimulus:
      "Graphite Dimmer Track Bench Log (5.0 V supply -> 150 Ω safety resistor -> 12 cm graphite track at 25 Ω/cm -> red LED [V_f = 2.0 V])\nSlider at 0 cm (0 Ω track): R_total = 150 Ω -> Current = (5.0 − 2.0) / 150 = 20.0 mA (Bright).\nSlider at 4 cm (100 Ω track): R_total = 250 Ω -> Current = 3.0 / 250 = 12.0 mA (Medium-bright).\nSlider at 8 cm (200 Ω track): R_total = 350 Ω -> Current = 3.0 / 350 = 8.6 mA (Medium-dim).\nSlider at 12 cm (300 Ω track): R_total = 450 Ω -> Current = 3.0 / 450 = 6.7 mA (Dim).",
    teach:
      "A potentiometer or graphite pencil-lead track dims an LED by varying the length of resistive material placed in series with the circuit. Pushing the sliding probe farther from the entry clip forces electric current through a longer stretch of graphite, increasing total circuit resistance. Because the voltage left across the resistors stays steady at 3.0 V (5.0 V supply minus the red LED's 2.0 V drop), Ohm's law (I = V / R) lowers current steadily from 20.0 mA at 0 cm down to 6.7 mA at 12 cm, dimming the LED smoothly. The fixed 150 Ω safety resistor ensures current never climbs above the LED's 20 mA safe limit even when the slider touches 0 cm.",
    guided: {
      prompt:
        "Check the Graphite Dimmer Track Bench Log. As you slide the probe from the 4 cm mark out to the 12 cm mark, how do track resistance, circuit current, and LED brightness change?",
      choices: [
        "Track resistance drops from 100 Ω to 0 Ω, current jumps to 20.0 mA, and the LED brightens",
        "Track resistance rises from 100 Ω to 300 Ω, current falls from 12.0 mA to 6.7 mA, and the LED dims",
        "Track resistance rises to 300 Ω, yet current stays locked at 12.0 mA because the battery is still 5.0 V",
      ],
      correct: 1,
      hint: "Follow the table downward from 4 cm to 12 cm and compare R_total and Current.",
    },
    practice: {
      prompt:
        "Why did the engineer include a fixed 150 Ω resistor in series with the graphite track in the Graphite Dimmer Track Bench Log?",
      choices: [
        "Sliding to 0 cm keeps current capped safely at 20.0 mA instead of ruining the LED",
        "It raises supply voltage from 5.0 V up to 8.0 V whenever the slider reaches 12 cm",
        "It stops the graphite pencil track from conducting until the probe passes the 4 cm mark",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each adjustment on a graphite track or rotary potentiometer dimmer to its electrical result.",
      pairs: [
        ["Sliding the probe closer to the entry clip (shorter path)", "Lower resistance -> higher current -> brighter LED"],
        ["Sliding the probe farther down the strip (longer path)", "Higher resistance -> lower current -> dimmer LED"],
        ["Shading a much thicker, wider layer of 6B graphite", "Lower resistance per centimeter -> brighter at same mark"],
        ["Removing the fixed 150 Ω resistor and touching 0 cm", "Near-zero resistance -> excessive current damages LED"],
      ],
    },
    check: {
      prompt:
        "Using the same 25 Ω/cm graphite track and 150 Ω safety resistor on the 5.0 V red-LED setup (3.0 V across total resistance), what current will the milliammeter show if you place the slider halfway at 6 cm?",
      choices: [
        "20.0 mA, because halfway at 6 cm splits the total circuit resistance cleanly in half",
        "15.0 mA, because 3.0 V divided across 200 Ω of series resistance yields 15.0 mA",
        "10.0 mA, because 6 cm adds 150 Ω to the fixed 150 Ω for 300 Ω total (3.0 / 300)",
      ],
      correct: 2,
    },
    reteach:
      "Think of electric current moving through a pencil-lead strip like water flowing through a long, narrow sponge tube. Making the sponge path twice as long doubles the resistance to flow, so less water comes out the far end each second. In the exact same way, sliding your probe away from the input clip inserts more resistive graphite into the circuit, reducing milliamps and softening the LED glow without ever needing to swap batteries.",
    transfer: {
      setting: "Stage-lighting control console",
      prompt:
        "A school auditorium technician glides a linear dimmer fader from the 'Low' end toward the 'Bright' end on a low-voltage LED rehearsal board. Inside a simple series rheostat dimmer, what is the fader doing to the resistive element?",
      choices: [
        "Lengthening the active resistive path so fewer milliamps reach the stage LEDs",
        "Shortening the active resistive path so resistance drops and more current flows",
        "Disconnecting the stage LEDs from the low-voltage rail completely to boost glow",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student builds a dimmer using a 10 cm graphite strip (40 Ω/cm) in series with a 100 Ω safety resistor and a red LED (3.0 V across total resistance). Compare slider positions at 0 cm and 5 cm.",
      choices: [
        "At 0 cm total R is 100 Ω (30 mA, brighter); at 5 cm total R is 300 Ω (10 mA, dimmer)",
        "At 0 cm total R is 300 Ω (10 mA, dimmer); at 5 cm total R is 100 Ω (30 mA, brighter)",
        "Both 0 cm and 5 cm yield 15 mA because the fixed 100 Ω resistor sets current permanently",
      ],
      correct: 0,
      rubric: {
        what: "Relating slider/potentiometer path length to series resistance, current magnitude, and LED brightness",
        notYet:
          "Predicts that a longer resistive track increases current or ignores the protective role of a minimum series resistance.",
        partly:
          "Links longer path length to dimmer light qualitatively, needing one cue to compute R_total and current using Ohm's law.",
        yes:
          "Calculates how slider distance alters series resistance and current accurately and explains why a fixed series resistor protects the LED at zero track length.",
      },
    },
  },

  "aivo.engineering.7.measure-torque-arm": {
    materials:
      "a tight jar lid fitted with a notched wooden strap wrench, a 50 N spring scale, metric tape, protractor, and torque-arm data table",
    stimulus:
      "Jar-Lid Torque Wrench Bench Log (Stuck container lid requires constant loosening torque τ = 3.6 N·m; spring scale pulled perpendicular at 90° to handle)\nHandle arm r = 10 cm (0.10 m): Required pull = 36 N (36 × 0.10 = 3.6 N·m).\nHandle arm r = 20 cm (0.20 m): Required pull = 18 N (18 × 0.20 = 3.6 N·m).\nHandle arm r = 30 cm (0.30 m): Required pull = 12 N (12 × 0.30 = 3.6 N·m).\nHandle arm r = 40 cm (0.40 m): Required pull = 9 N (9 × 0.40 = 3.6 N·m).",
    teach:
      "Turning a stuck lid, wrench bolt, or hinged door depends on torque—not force alone. Torque equals the perpendicular force applied multiplied by the lever-arm distance from the center of rotation: τ = F × r. Because loosening a stuck lid requires a fixed threshold torque (3.6 N·m in our log), pull force and lever arm follow an exact inverse relationship: F = τ / r. Doubling the handle from 10 cm to 20 cm cuts the needed spring-scale pull in half from 36 N to 18 N, and quadrupling it to 40 cm lowers the needed pull to just 9 N—provided you keep your pull perpendicular (90°) to the handle.",
    guided: {
      prompt:
        "Check the Jar-Lid Torque Wrench Bench Log. What happens to the required perpendicular pull force when you double the lever arm from 20 cm to 40 cm?",
      choices: [
        "Required pull doubles from 18 N to 36 N because the longer handle weighs twice as much",
        "Required pull stays steady at 18 N because lid friction has not changed during testing",
        "Required pull halves from 18 N to 9 N since both arms deliver the same 3.6 N·m torque",
      ],
      correct: 2,
      hint: "Compare the 20 cm and 40 cm rows and multiply each pull force by its handle length in meters.",
    },
    practice: {
      prompt:
        "During the 20 cm trial in the Jar-Lid Torque Wrench Bench Log, a student accidentally pulls the spring scale at a shallow 45° angle along the handle instead of at 90°. How will the scale reading change when the lid finally turns?",
      choices: [
        "The reading drops below 18 N because an angled pull helps slide the lid rim smoothly",
        "The reading climbs above 18 N because part of the pull runs along the handle, not at 90°",
        "The reading stays exactly 18 N because pull direction never changes rotational torque",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each handle adjustment (for a stuck bolt requiring a constant 12 N·m torque) to the perpendicular force needed.",
      pairs: [
        ["Wrench grip at 0.20 m from bolt center", "60 N perpendicular pull"],
        ["Wrench grip at 0.40 m from bolt center", "30 N perpendicular pull"],
        ["Wrench grip at 0.60 m from bolt center", "20 N perpendicular pull"],
        ["Wrench grip at 0.15 m from bolt center", "80 N perpendicular pull"],
      ],
    },
    check: {
      prompt:
        "A stuck irrigation valve opens when a mechanic pulls 24 N perpendicularly at a distance of 15 cm from the axle. If they attach an extension pipe and pull perpendicularly 45 cm from the axle, what force is needed?",
      choices: [
        "8 N, because tripling the lever arm from 15 cm to 45 cm divides required force by three",
        "12 N, because adding 30 cm always cuts turning force strictly in half",
        "72 N, because a longer extension pipe triples the force required at the grip",
      ],
      correct: 0,
    },
    reteach:
      "Test torque on any classroom door right now in your mind. Push gently near the door handle (far from the hinges) and the heavy door swings open effortlessly. Now push at the exact same spot right next to the hinges (short lever arm) and you must shove far harder to get the same swing! Whenever the turning job stays fixed, Force × Distance stays constant—so multiplying distance by 2 divides force by 2, and multiplying distance by 3 divides force by 3.",
    transfer: {
      setting: "Bicycle wheel-axle maintenance",
      prompt:
        "A tight bicycle hub nut requires 48 N·m of torque to loosen. A student owns a short 0.20 m wrench and a long 0.40 m breaker wrench. How much perpendicular force does each wrench require?",
      choices: [
        "96 N on the 0.20 m wrench and 192 N on the 0.40 m wrench",
        "120 N on the 0.20 m wrench and 240 N on the 0.40 m wrench",
        "240 N on the 0.20 m wrench and 120 N on the 0.40 m wrench",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student records 30 N at 12 cm (0.12 m) to twist a stuck cap loose and predicts 15 N at 24 cm (0.24 m), then tests and reads 15.2 N on the spring scale. Which conclusion best fits their lab evidence?",
      choices: [
        "The test refutes the torque formula because 15.2 N does not match 15.0 N to the tenth",
        "Doubling the arm nearly halved force (torque ~3.6 N·m), confirming F = τ / r within noise",
        "The stuck cap loosened by half on the second run because the wooden handle stretched 12 cm",
      ],
      correct: 1,
      rubric: {
        what: "Applying τ = F × r to predict how doubling or scaling a lever arm inversely changes required perpendicular force",
        notYet:
          "Predicts that a longer lever arm needs more force or forgets to divide required torque by distance from the axle.",
        partly:
          "Recognizes qualitatively that a longer handle lowers effort force, needing one cue to compute the exact inverse ratio.",
        yes:
          "Computes perpendicular force accurately across lever-arm lengths using τ = F × r and explains why non-perpendicular pulls waste effort.",
      },
    },
  },

  "aivo.engineering.7.raise-strength-ratio": {
    materials:
      "balsa wood strips, white glue, digital gram scale, bridge load bucket with sand/weights, cardstock gussets, and structural efficiency log",
    stimulus:
      "Balsa Bridge Iteration Log (35 cm clear span; Strength-to-Weight Ratio = Max Load Supported / Bridge Mass)\nVersion 1 (Baseline rectangular frame): Mass = 40 g | Max load = 1,200 g -> Ratio = 30. Failure: top chord buckled sideways.\nVersion 2 (Doubled every stick everywhere): Mass = 80 g | Max load = 2,000 g -> Ratio = 25. Failure: end joint sheared.\nVersion 3 (Triangulated web + thin lateral top bracing): Mass = 45 g | Max load = 2,700 g -> Ratio = 60.\nVersion 4 (Trimmed excess overhang + light corner gussets): Mass = 40 g | Max load = 2,800 g -> Ratio = 70.",
    teach:
      "Structural engineers rarely chase raw strength at any weight—extra dead mass drives up material cost and adds weight the bridge itself must hold. Instead, they track the strength-to-weight ratio: Max Load Supported divided by Bridge Mass. Look closely at Version 2 in our Balsa Bridge Iteration Log: doubling every stick raised total load from 1,200 g to 2,000 g, yet doubling bridge mass to 80 g actually DROPPED the ratio from 30 down to 25! In Versions 3 and 4, diagnosing the exact failure zone—triangulating the web, bracing only the buckling top chord, and trimming dead overhang—pushed the ratio from 30 all the way up to 70.",
    guided: {
      prompt:
        "Compare Version 1 and Version 2 in the Balsa Bridge Iteration Log. Why did Version 2's strength-to-weight ratio drop from 30 to 25 even though it held 800 g more load?",
      choices: [
        "Doubling sticks raised mass +100% while load rose only +67%, lowering load per gram",
        "Version 2's 2,000 g capacity was divided by its 35 cm span instead of its 80 g mass",
        "Wood glue stopped hardening inside Version 2 once total bridge mass climbed past 50 g",
      ],
      correct: 0,
      hint: "Compute Load / Mass for both versions (1,200 / 40 vs. 2,000 / 80) and compare the percentage growth in mass versus load.",
    },
    practice: {
      prompt:
        "In Version 4 of the Balsa Bridge Iteration Log, the team trimmed unstressed overhang sticks while adding small cardstock joint gussets, keeping mass at 40 g and raising max load to 2,800 g. Why is that redesign smarter than Version 2?",
      choices: [
        "It doubled total bridge mass up to 80 g so heavier loads could rest safely on the deck",
        "It cut idle wood and reinforced only stressed joints, pushing efficiency ratio up to 70",
        "It removed all diagonal triangles so every horizontal beam could flex smoothly under load",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each balsa-bridge redesign move by whether it typically raises or lowers the strength-to-weight ratio.",
      pairs: [
        ["Adding diagonal bracing to convert flexible squares into triangles", "Raises strength-to-weight ratio"],
        ["Gluing heavy double beams onto unstressed decorative railings", "Lowers strength-to-weight ratio"],
        ["Trimming excess stick overhang beyond the support abutments", "Raises strength-to-weight ratio"],
        ["Coating the entire bridge in thick heavy glue blobs everywhere", "Lowers strength-to-weight ratio"],
      ],
    },
    check: {
      prompt:
        "Two teams compete for the highest strength-to-weight ratio: Bridge X weighs 50 g and carries 2,250 g; Bridge Y weighs 30 g and carries 1,650 g. Which bridge wins the efficiency metric, and by how much?",
      choices: [
        "Bridge X wins by 600 g because 2,250 g of raw load beats 1,650 g of raw load",
        "Both bridges tie because each frame holds nearly 50 g per centimeter of span",
        "Bridge Y wins with ratio 55 (1,650 / 30), beating Bridge X's ratio 45 by 10",
      ],
      correct: 2,
    },
    reteach:
      "Treat every gram of your bridge like an employee on a project payroll. Ask two questions after each load test: (1) Which sticks were sitting idle carrying almost zero force? Trim them away! (2) Exactly which single stick or joint broke first? Add just 2–3 grams of gusset or diagonal bracing strictly at that failure point. Cutting idle grams while reinforcing the weakest link pushes Load / Mass sharply upward.",
    transfer: {
      setting: "Delivery drone frame redesign",
      prompt:
        "Aerospace students redesign a 120 g delivery-drone frame that carries a 1,800 g payload (ratio 15:1) by milling triangular cutouts out of unstressed strut cores, cutting frame mass to 90 g while keeping payload capacity at 1,800 g. What is the new strength-to-weight ratio?",
      choices: [
        "12:1, because removing plastic always lowers the efficiency ratio",
        "20:1, because 1,800 g divided by 90 g equals 20 g carried per gram of frame",
        "15:1, because the payload stayed fixed at 1,800 g",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A team's Version A truss weighs 60 g and holds 2,400 g (ratio 40). After inspecting the broken top chord, they trim 12 g of dead end wood and add 2 g of lateral top-chord bracing (Version B: 50 g, holds 2,600 g). Which summary matches the data?",
      choices: [
        "Cutting 10 g net mass and adding 200 g capacity raised the ratio from 40 to 52 (+30%)",
        "Targeted redesign dropped the ratio from 40 down to 26 because bridge mass fell to 50 g",
        "Version A and Version B achieved identical efficiency because load rose by only 200 g",
      ],
      correct: 0,
      rubric: {
        what: "Calculating strength-to-weight ratios and making targeted mass-saving or failure-zone redesigns to improve efficiency",
        notYet:
          "Judges structural efficiency solely by raw max load without dividing by bridge mass, or adds bulk uniformly across unstressed zones.",
        partly:
          "Computes Load / Mass accurately for one prototype, needing one cue to propose targeted failure-zone changes that raise the ratio.",
        yes:
          "Computes and compares Load / Mass accurately across iterations and links specific targeted refinements to efficiency gains.",
      },
    },
  },

  "aivo.engineering.7.survive-shake-table": {
    materials:
      "a manual or motorized horizontal shake table, wooden dowels, hot-glue/cardstock gussets, rubber base-isolation pads, 150 g roof mass, and seismic test log",
    stimulus:
      "Shake-Table Seismic Test Log (3-story, 36 cm wood-dowel model tower; constant 2.5 Hz horizontal shake profile across 20 cycles; 150 g roof mass)\nTest 1 (Unbraced square frame, loose base): Collapsed at cycle 3 via first-story sideways racking.\nTest 2 (Diagonal X-bracing on all stories, loose base): Zero racking, but whole tower slid off platform at cycle 6.\nTest 3 (Diagonal X-bracing + bolted foundation base): Survived all 20 cycles with 4.0 mm peak roof sway.\nTest 4 (Diagonal X-bracing + rubber base-isolation pads): Survived all 20 cycles with 1.5 mm peak roof sway.",
    teach:
      "Earthquake ground waves accelerate building foundations sideways, subjecting frames to horizontal shear forces that fold unbraced rectangles into flat parallelograms (racking) or whip top-heavy roofs off their base. Engineers counter seismic shaking with four proven strategies: diagonal cross-bracing (turning flexible rectangles into rigid triangles), anchored wide foundations, keeping heavy masses low rather than on upper floors, and base-isolation pads that absorb ground motion before it enters the frame. Crucially, changing ONE feature at a time under an identical shake profile—as in Tests 1 through 4—lets you log exactly which feature prevented each failure mode.",
    guided: {
      prompt:
        "Study Tests 1 and 2 on the Shake-Table Seismic Test Log. What specific problem did diagonal X-bracing solve, and what new failure mode appeared in Test 2?",
      choices: [
        "X-bracing stopped base sliding off the table, while Test 2 collapsed from roof crushing",
        "X-bracing worsened sideways racking, snapping the foundation bolts cleanly at cycle 6",
        "X-bracing stopped first-story racking, exposing that the loose base slid off at cycle 6",
      ],
      correct: 2,
      hint: "Compare the failure notes recorded in Test 1 versus Test 2.",
    },
    practice: {
      prompt:
        "Compare Test 3 (bolted foundation, 4.0 mm roof sway) and Test 4 (rubber base-isolation pads, 1.5 mm roof sway) on the Shake-Table Seismic Test Log. How did the rubber base pads cut roof sway by more than half?",
      choices: [
        "Flexible pads absorbed horizontal table motion before it entered the upper columns",
        "Rubber pads locked the tower roof rigidly to the frame so the table stopped moving",
        "Rubber pads offset the 150 g roof load completely across all 20 shaking cycles",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each seismic design feature to the earthquake failure mode it directly prevents.",
      pairs: [
        ["Diagonal X-bracing across wall bays", "Prevents rectangular frame sideways racking"],
        ["Foundation bolts or deep anchor piers", "Prevents whole-building sliding and overturning"],
        ["Flexible rubber or roller base-isolation bearings", "Reduces horizontal ground acceleration entering upper floors"],
        ["Relocating heavy water tanks from roof to basement", "Lowers top-heavy whipping and overturning inertia"],
      ],
    },
    check: {
      prompt:
        "A student tests an unbraced 3-story tower that collapses at cycle 4, then simultaneously adds X-bracing, widens the base, moves the roof weight to floor 1, AND softens the shake-table setting. The tower survives 20 cycles. Why can't the student log which single feature fixed the problem?",
      choices: [
        "Because 20 horizontal cycles is too short to evaluate any wood-dowel model tower",
        "Because changing three build features and shake strength at once confounds variables",
        "Because X-bracing helps only when heavy roof weights stay bolted onto the top floor",
      ],
      correct: 1,
    },
    reteach:
      "Hold an empty cardboard box open at both ends and push sideways on its top edge—it folds sideways like a flat diamond! Now tape two diagonal strips across the open square to form triangles and push again: it locks solid! In an earthquake, ground jolts shove a building's feet sideways while its roof tries to stay put. First lock rectangles with diagonal triangles, next secure or isolate the base, and always keep the shake-table test setting identical between revisions.",
    transfer: {
      setting: "Hospital seismic retrofit",
      prompt:
        "Civil engineers retrofit an older brick-and-frame school gym in an earthquake zone that has open unbraced walls and heavy HVAC units mounted on the roof. Which combination of upgrades addresses both seismic risks directly?",
      choices: [
        "Add decorative plaster trim along the roof cornice and remove ground-floor support posts",
        "Mount extra water storage tanks onto the roof to press the unbraced walls downward firmly",
        "Install anchored diagonal braces or shear walls and move heavy HVAC units to ground pads",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look at two seismic redesign logs tested at identical 2.5 Hz shaking. Team K changed one variable per test (baseline -> X-bracing -> anchored wide base) and recorded sway at each step. Team L rebuilt the entire tower differently once and wrote 'seems stronger.' Which log provides defensible engineering evidence?",
      choices: [
        "Team L, because rebuilding completely from scratch once avoids filling out long tables",
        "Team K, because controlled single-change trials with sway data isolate what helped",
        "Neither team, because desktop shake tables cannot model real structural wall failures",
      ],
      correct: 1,
      rubric: {
        what: "Designing seismic-resistant structural features and isolating their effectiveness through controlled shake-table test logs",
        notYet:
          "Changes multiple features and shake settings simultaneously or places heavy masses higher up without bracing.",
        partly:
          "Adds diagonal bracing or base anchoring effectively, needing one cue to keep the shake profile constant and log feature-by-feature results.",
        yes:
          "Applies seismic principles (X-bracing, low CoM, base anchoring/isolation) and attributes survival improvements cleanly using controlled shake-table logs.",
      },
    },
  },

  "aivo.engineering.7.verify-ohms-law": {
    materials:
      "a variable 0–9 V DC power supply, carbon-film test resistor, miniature filament bulb, voltmeter, ammeter, and V-vs-I graphing grid",
    stimulus:
      "Voltage-Current Bench Data Table (V plotted on vertical axis, I on horizontal axis)\nComponent X (Carbon-film resistor):\n  1.5 V -> 0.03 A (V/I = 50 Ω) | 3.0 V -> 0.06 A (V/I = 50 Ω) | 4.5 V -> 0.09 A (V/I = 50 Ω) | 6.0 V -> 0.12 A (V/I = 50 Ω).\nComponent Y (Miniature filament bulb):\n  1.5 V -> 0.10 A (V/I = 15 Ω) | 3.0 V -> 0.15 A (V/I = 20 Ω) | 4.5 V -> 0.18 A (V/I = 25 Ω) | 6.0 V -> 0.20 A (V/I = 30 Ω).",
    teach:
      "Ohm's law states that for an ohmic conductor at constant temperature, voltage is directly proportional to current: V = I × R, meaning the ratio R = V / I stays constant across every voltage setting. When you graph Voltage V on the y-axis against Current I on the x-axis, an ohmic resistor produces a straight line passing through the origin (0, 0) whose constant slope ΔV / ΔI equals its resistance in ohms. In our bench table, Component X holds a constant slope of 50 Ω from 1.5 V to 6.0 V, verifying Ohm's law, whereas Component Y curves upward from 15 Ω to 30 Ω as its glowing metal filament heats up.",
    guided: {
      prompt:
        "Inspect the Voltage-Current Bench Data Table. How does the V-versus-I graph of Component X prove that it obeys Ohm's law with a constant resistance of 50 Ω?",
      choices: [
        "Its graph curves sharply downward because resistance drops every time voltage doubles",
        "Its points fall on a straight line through (0, 0) with a constant slope ΔV / ΔI = 1.5 V / 0.03 A = 50 Ω",
        "Its current stays locked at 0.03 A regardless of whether the supply is set to 1.5 V or 6.0 V",
      ],
      correct: 1,
      hint: "Compute ΔV / ΔI between consecutive pairs for Component X and notice whether the ratio ever shifts.",
    },
    practice: {
      prompt:
        "Compare Component Y's readings in the Voltage-Current Bench Data Table from 1.5 V to 6.0 V. Why does Component Y NOT yield a single straight line on a V-versus-I graph?",
      choices: [
        "Its tungsten filament carries zero resistance until voltage climbs past 4.5 V",
        "The ammeter was accidentally wired in parallel during the 4.5 V and 6.0 V runs",
        "Higher current heats the filament, raising resistance from 15 Ω to 30 Ω (steeper slope)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each V-versus-I graph pattern (Voltage on y-axis, Current on x-axis) to what it reveals about the tested component.",
      pairs: [
        ["Straight line through (0, 0) with steep slope", "Ohmic resistor with high constant resistance"],
        ["Straight line through (0, 0) with gentle slope", "Ohmic resistor with low constant resistance"],
        ["Line curving steeper upward at higher currents", "Non-ohmic filament whose resistance rises as it heats"],
        ["Flat horizontal zero current until 2.0 V, then sharp current rise", "Non-ohmic diode/LED conducting only above threshold voltage"],
      ],
    },
    check: {
      prompt:
        "An ohmic resistor obeys Ohm's law with a constant V-versus-I slope of 25 Ω. If you raise the supply voltage from 5.0 V to 7.5 V, what currents will the ammeter record at those two settings?",
      choices: [
        "0.20 A (200 mA) at 5.0 V and 0.30 A (300 mA) at 7.5 V",
        "0.50 A (500 mA) at 5.0 V and 0.75 A (750 mA) at 7.5 V",
        "0.20 A (200 mA) at 5.0 V and 0.20 A (200 mA) at 7.5 V",
      ],
      correct: 0,
    },
    reteach:
      "Always check which variable sits on which axis before reading resistance from a graph! When Voltage (V) is on the vertical y-axis and Current (I in amperes, not milliamps) is on the horizontal x-axis, slope = rise / run = V / I = R. Double-check units: if your meter reads 60 mA, convert to 0.060 A before dividing 3.0 V / 0.060 A = 50 Ω. If every tested point gives the same V / I ratio, the line is straight and the resistor is ohmic.",
    transfer: {
      setting: "3D-printer heater-cartridge check",
      prompt:
        "A technician plots Voltage (y-axis) vs. Current (x-axis) for a replacement 3D-printer cartridge. Between 0 V and 2 V the slope is 40 Ω, yet by 8 V the glowing coil's slope reaches 65 Ω. What does that upward bend tell the technician?",
      choices: [
        "Coil heating makes it non-ohmic at 8 V, raising resistance from 40 Ω to 65 Ω",
        "The heater cartridge stays strictly ohmic at 40 Ω across every operating temperature",
        "The bench power supply shut down to 0 V as soon as coil voltage crossed 8 V",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student plots a component's V (y-axis) vs. I (x-axis) points: (0 A, 0 V), (0.04 A, 3.2 V), (0.08 A, 6.4 V), and (0.12 A, 9.6 V). Which statement accurately interprets this graph?",
      choices: [
        "The component is non-ohmic because voltage rises proportionally with current",
        "The component is ohmic with constant resistance 25 Ω (computed as 0.08 / 3.2)",
        "The component verifies Ohm's law with a constant linear slope of 80 Ω (3.2 / 0.04)",
      ],
      correct: 2,
      rubric: {
        what: "Graphing Voltage vs. Current across multiple readings to verify Ohm's law and calculate constant resistance from slope",
        notYet:
          "Divides current by voltage to report resistance, ignores unit conversion from mA to A, or classifies curved graphs as constant-R ohmic.",
        partly:
          "Identifies a straight line as ohmic, needing one cue to compute ΔV / ΔI accurately in amperes.",
        yes:
          "Plots and interprets V-vs-I slopes accurately, distinguishes ohmic linear behavior from non-ohmic heating curves, and computes R = V / I cleanly.",
      },
    },
  },

  "ngss.ms-ets1-3": {
    materials:
      "multi-prototype test data matrices, subsystem feature cards, solar-oven performance logs, and hybrid redesign planning sheets",
    stimulus:
      "Solar-Oven Prototype Comparison Data (Success Targets: Peak temp >= 75 °C, Cost <= $15, High wind stability, Heat loss <= 6 °C in 10 min cloud cover)\nPrototype 1 (Foil-lined pizza box + single film window): Peak 62 °C | Cost $6 | Wind stability: High (wide heavy base) | Cloud heat loss: -18 °C.\nPrototype 2 (Cardboard parabola reflector + glass jar chamber): Peak 84 °C | Cost $11 | Wind stability: Low (tipped in 15 km/h breeze) | Cloud heat loss: -5 °C.\nPrototype 3 (Foam-insulated cube + double-pane film + flat lid): Peak 71 °C | Cost $10 | Wind stability: High | Cloud heat loss: -4 °C.",
    teach:
      "Under NGSS MS-ETS1-3, engineers rarely declare a single first prototype 'finished' when each candidate shines on different metrics. Instead, they analyze side-by-side test data to trace WHICH specific physical feature produced each strong result, then synthesize a new hybrid design combining those winning subsystems. In our Solar-Oven Comparison Data, NO single prototype meets every target: Prototype 2 hits 84 °C thanks to its angled reflector, while Prototype 3 achieves top wind stability and minimal heat loss (-4 °C) thanks to its wide foam-insulated cube and double-pane window. Combining Prototype 2's reflector panels with Prototype 3's insulated wide base targets all four criteria at once.",
    guided: {
      prompt:
        "Review the Solar-Oven Prototype Comparison Data. Why does none of the three initial prototypes satisfy every success target on its own?",
      choices: [
        "Prototypes 1 and 3 stay below 75 °C, while Prototype 2 tips in a 15 km/h breeze",
        "All three prototypes break the $15 budget ceiling before outdoor tests even begin",
        "Prototype 1 reaches 84 °C at noon yet drops by 18 °C during short cloud cover",
      ],
      correct: 0,
      hint: "Check each prototype row against ALL four targets: >= 75 °C, <= $15, high wind stability, and <= 6 °C cloud loss.",
    },
    practice: {
      prompt:
        "Using the Solar-Oven Prototype Comparison Data, which hybrid redesign combines the data-backed best features of Prototypes 2 and 3 to meet all four targets?",
      choices: [
        "Mount Prototype 1's single plastic wrap onto Prototype 2's narrow stand to lower cost",
        "Add Prototype 2's reflectors to Prototype 3's insulated double-pane box (~$13) and re-test",
        "Paint Prototype 3's lid matte white and strip out its foam insulation to match Prototype 1",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each winning test metric from the Solar-Oven Prototype Comparison Data to the specific design feature responsible for it.",
      pairs: [
        ["Peak temperature of 84 °C (Prototype 2)", "Angled reflective panels concentrating extra sunlight"],
        ["Cloud heat loss of only -4 °C (Prototype 3)", "Foam insulation walls plus double-pane dead-air window"],
        ["High wind stability in 15 km/h breeze (Prototypes 1 & 3)", "Wide, low-center-of-gravity box footprint"],
        ["Cloud heat loss of -18 °C (Prototype 1)", "Uninsulated thin cardboard with single-layer film"],
      ],
    },
    check: {
      prompt:
        "After building the Prototype 2 + Prototype 3 hybrid solar oven, why must the engineering team run the full temperature, wind, and cloud-cover test suite again?",
      choices: [
        "Because follow-up testing is only necessary when a combined model costs over $15",
        "Because merging two strong subsystems automatically removes every physical trade-off",
        "Because mounted reflectors may catch extra wind, so tests must confirm all criteria pass",
      ],
      correct: 2,
    },
    reteach:
      "Build a two-column 'Keep vs. Replace' map from your test table. Circle the highest-performing number in every column (best temperature, best wind stability, best insulation) and trace an arrow from each circled number back to the physical part that caused it. Keep those winning parts, drop the weak parts, check that their combined cost stays inside budget, and test the hybrid prototype to verify no new trade-off popped up.",
    transfer: {
      setting: "Stormwater sidewalk filter test",
      prompt:
        "Students test three storm-drain filters: Filter A (fine cloth: traps 95% grit, clogs fast, $8), Filter B (gravel basket: traps 55% grit, drains freely, $6), Filter C (steel rim frame: rigid in floods, traps 20% grit, $9). How should they synthesize a superior Filter D?",
      choices: [
        "Keep Filter C's bare steel rim unchanged because it holds shape through heavy runoff without clogging",
        "Pair Filter C's steel rim with Filter B's gravel pre-screen upstream of Filter A's fine cloth",
        "Stack three layers of Filter A's fine cloth without a frame to boost grit capture past 99%",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Three water-bottle carriers are tested (Targets: hold 1 kg, strap comfort >= 4/5, waterproof, <= $7): Carrier 1 ($4, holds 1.2 kg, comfort 2/5, waterproof), Carrier 2 ($6, holds 0.6 kg, comfort 5/5, absorbs water), Carrier 3 ($5, holds 1.1 kg, comfort 3/5, absorbs water). Which synthesis plan best uses the test evidence?",
      choices: [
        "Pair Carrier 1's waterproof pouch with Carrier 2's padded strap within $7 and re-test load",
        "Select Carrier 3 unchanged because its $5 price and 1.1 kg load sit comfortably in the middle",
        "Combine Carrier 2's 0.6 kg fabric pouch with Carrier 1's thin strap to simplify seam assembly",
      ],
      correct: 0,
      rubric: {
        what: "Analyzing multi-prototype test tables to identify causal strengths and synthesize an evidence-backed hybrid redesign",
        notYet:
          "Picks one flawed initial prototype unchanged or merges arbitrary parts without linking them to strong test metrics.",
        partly:
          "Identifies winning metrics across different rows, needing one cue to name the physical features behind them and verify combined constraints.",
        yes:
          "Links each top metric to its causal design feature, combines complementary strengths within constraints, and plans follow-up verification testing.",
      },
    },
  },

  // =========================================================================
  // GRADE 8 STEM & ENGINEERING (9 skills)
  // =========================================================================

  "aivo.engineering.8.build-sensor-circuit": {
    materials:
      "a 6.0 V breadboard supply, LDR photoresistor, NTC thermistor, 5 kΩ and 10 kΩ fixed resistors, 20 kΩ trim potentiometer, comparator/transistor LED switch module, and digital voltmeter",
    stimulus:
      "Automated Greenhouse Sensor-Divider Bench Data (V_in = 6.0 V; switch turns indicator ON when V_sense >= 3.0 V; V_sense = 6.0 × [R_bot / (R_top + R_bot)])\nLDR (Light-Dependent Resistor): Bright sun = 1 kΩ | Dusk (target) = 10 kΩ | Dark night = 50 kΩ.\nNTC Thermistor (Negative Temperature Coefficient): 15 °C = 15 kΩ | 25 °C = 10 kΩ | 35 °C (target) = 5 kΩ.\nThreshold rule: V_sense reaches exactly 3.0 V whenever R_bot = R_top.",
    teach:
      "An LDR (photoresistor) lowers its resistance as light brightens, and an NTC thermistor lowers its resistance as temperature rises. By wiring either sensor into a voltage divider with a reference resistor, you convert changing light or heat into a voltage V_sense that crosses a switching module's 3.0 V turn-on threshold at your exact chosen trigger point. Sensor placement decides the switching logic: placing the LDR on the bottom (R_bot to ground) makes V_sense climb HIGH in darkness to turn on a night-light, whereas placing an NTC thermistor on the top (R_top to +6 V) makes V_sense climb HIGH in heat to turn on a cooling fan. Matching the reference resistor to the sensor's resistance at the target condition sets the exact trigger threshold.",
    guided: {
      prompt:
        "Using the Automated Greenhouse Sensor-Divider Bench Data, you want a garden pathway lamp to turn ON at dusk (when LDR = 10 kΩ) and stay ON through dark night (50 kΩ), while staying OFF in bright sun (1 kΩ). How should you wire the divider?",
      choices: [
        "Place the LDR on the bottom (R_bot to ground) and a 10 kΩ reference resistor on top (R_top to +6 V)",
        "Place the LDR on the top (R_top to +6 V) and a 10 kΩ reference resistor on the bottom (R_bot to ground)",
        "Place the LDR on the bottom (R_bot to ground) and a 1 kΩ reference resistor on top (R_top to +6 V)",
      ],
      correct: 0,
      hint: "Compute V_sense = 6.0 × [R_bot / (R_top + R_bot)] at 1 kΩ (sun) and 10 kΩ (dusk) to ensure V_sense crosses 3.0 V as light fades.",
    },
    practice: {
      prompt:
        "Now build a greenhouse vent-fan trigger from the Automated Greenhouse Sensor-Divider Bench Data so the fan switches ON whenever temperature reaches or exceeds 35 °C (NTC = 5 kΩ) and stays OFF at 15 °C (15 kΩ) and 25 °C (10 kΩ). Which configuration works?",
      choices: [
        "NTC thermistor on bottom (R_bot) with 5 kΩ fixed resistor on top (R_top): gives 4.5 V at 15 °C and 3.0 V at 35 °C",
        "NTC thermistor on top (R_top) with 5 kΩ fixed resistor on bottom (R_bot): gives 1.5 V at 15 °C, 2.0 V at 25 °C, and 3.0 V at 35 °C",
        "NTC thermistor on top (R_top) with 15 kΩ fixed resistor on bottom (R_bot): gives 3.0 V at 15 °C and 4.5 V at 35 °C",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each sensor-divider configuration (switch turns ON when V_sense >= 3.0 V on a 6.0 V supply) to the condition that activates its output.",
      pairs: [
        ["LDR on bottom (R_bot), 10 kΩ fixed on top (R_top)", "Turns output ON as light drops to dusk or dark"],
        ["LDR on top (R_top), 1 kΩ fixed on bottom (R_bot)", "Turns output ON in bright daylight"],
        ["NTC thermistor on top (R_top), 5 kΩ fixed on bottom (R_bot)", "Turns output ON when temperature rises to 35 °C or warmer"],
        ["NTC thermistor on bottom (R_bot), 15 kΩ fixed on top (R_top)", "Turns output ON when temperature cools to 15 °C or colder"],
      ],
    },
    check: {
      prompt:
        "A student builds the dusk night-light (LDR on bottom, fixed R_top = 10 kΩ on a 6.0 V supply) and notices the lamp already turns on in late afternoon while the yard is still fairly bright (when LDR reads 10 kΩ). If they want the lamp to wait until deeper twilight (when LDR rises to 20 kΩ), how should they adjust R_top?",
      choices: [
        "Lower R_top from 10 kΩ down to 5 kΩ so V_sense crosses 3.0 V earlier in sunlight",
        "Remove R_top completely so node S floats unconnected above the bottom LDR leg",
        "Raise R_top to 20 kΩ (trim pot) so V_sense crosses 3.0 V only at LDR = 20 kΩ",
      ],
      correct: 2,
    },
    reteach:
      "Always check two things on a sensor divider: direction and match point. Direction: remember that a larger bottom resistor pulls V_sense UP toward +6 V, whereas a smaller top resistor ALSO pulls V_sense UP toward +6 V. So if you want the output ON when your sensor's resistance gets BIG (dark LDR or cold NTC), put the sensor on the bottom; if you want it ON when the sensor's resistance gets SMALL (bright LDR or hot NTC), put the sensor on the top. Match point: for a half-supply 3.0 V threshold, set the reference resistor equal to the sensor's exact resistance at your desired trigger level.",
    transfer: {
      setting: "Laptop battery overheat alarm",
      prompt:
        "Electronics designers want a warning buzzer to sound whenever a battery pack warms to 50 °C, where an NTC thermistor's resistance falls to 2 kΩ (from 10 kΩ at room temp). With a 6.0 V supply and a 3.0 V trigger module, how should they arrange the divider?",
      choices: [
        "Wire the NTC thermistor on top (R_top) and a 2 kΩ reference resistor on bottom (R_bot) so V_sense climbs from 1.0 V at room temp up to 3.0 V at 50 °C",
        "Wire the NTC thermistor on bottom (R_bot) and a 2 kΩ reference resistor on top (R_top) so V_sense falls from 5.0 V down to 3.0 V at 50 °C",
        "Wire two 10 kΩ fixed resistors in series without the thermistor so V_sense stays steady at 3.0 V",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student tests an outdoor solar-garden light divider (V_in = 6.0 V, ON when V_sense >= 3.0 V) with an LDR on the bottom and a 10 kΩ top resistor. In bright noon sunlight (LDR = 1 kΩ), what junction voltage V_sense should the voltmeter read, and is the lamp ON or OFF?",
      choices: [
        "V_sense = 5.45 V, keeping the lamp ON brightly at noon",
        "V_sense = 0.55 V (6.0 × 1 / 11), keeping the lamp OFF in bright sunlight",
        "V_sense = 3.00 V, keeping the lamp flickering halfway at noon",
      ],
      correct: 1,
      rubric: {
        what: "Configuring an LDR or NTC thermistor voltage divider to trigger an output at a chosen light or heat threshold",
        notYet:
          "Places the sensor in the opposite divider leg from the desired trigger direction or picks a reference resistor mismatched to the threshold.",
        partly:
          "Chooses the proper leg for light/dark or hot/cold switching, needing one cue to match R_ref to the sensor resistance at the trigger point.",
        yes:
          "Selects both sensor placement and reference resistance accurately, computing V_sense below and above the switching threshold.",
      },
    },
  },

  "aivo.engineering.8.compute-equivalent-resistance": {
    materials:
      "solderless breadboard, fixed resistors (30 Ω, 40 Ω, 60 Ω, 80 Ω, 100 Ω, 120 Ω, 180 Ω, 200 Ω, 240 Ω, 300 Ω), jumper leads, and a digital ohmmeter",
    stimulus:
      "Equivalent Resistance Verification Sheet (All measurements taken with digital ohmmeter in Ω mode and power disconnected)\nNetwork 1 (Series): 120 Ω + 180 Ω -> Predicted R_eq = 300 Ω | Measured = 302 Ω.\nNetwork 2 (Equal Parallel): 200 Ω || 200 Ω -> Predicted R_eq = 200 / 2 = 100 Ω | Measured = 99 Ω.\nNetwork 3 (Unequal Parallel): 60 Ω || 30 Ω -> Predicted R_eq = (60 × 30) / (60 + 30) = 20 Ω | Measured = 20.1 Ω.\nNetwork 4 (Unequal Parallel): 120 Ω || 40 Ω -> Predicted R_eq = (120 × 40) / (120 + 40) = 30 Ω | Measured = 29.8 Ω.",
    teach:
      "When two resistors connect end to end in series, electric current must pass through both, so their equivalent resistance adds directly: R_eq = R1 + R2—always larger than the bigger resistor. When two resistors connect side by side in parallel across the same two nodes, current splits across two paths, reducing total opposition: 1 / R_eq = 1 / R1 + 1 / R2, which simplifies for any two resistors to the product-over-sum rule R_eq = (R1 × R2) / (R1 + R2). A parallel pair's equivalent resistance is ALWAYS smaller than the smallest resistor in the pair (for instance, 60 Ω || 30 Ω equals 20 Ω, smaller than 30 Ω). Always disconnect power before confirming R_eq with an ohmmeter.",
    guided: {
      prompt:
        "Inspect Networks 1 through 4 on the Equivalent Resistance Verification Sheet. What built-in sanity check separates every series pair from every parallel pair?",
      choices: [
        "Parallel pairs always equal the arithmetic average of R1 and R2, whereas series pairs equal their difference",
        "Series pairs always measure smaller than R1, whereas parallel pairs always exceed R1 + R2",
        "Series R_eq is always larger than either resistor, whereas parallel R_eq is always smaller than the smallest resistor",
      ],
      correct: 2,
      hint: "Compare each Network's predicted R_eq against the individual resistor values used to build it.",
    },
    practice: {
      prompt:
        "Compute the equivalent resistance of a 120 Ω resistor wired in parallel with a 60 Ω resistor, then compare it to wiring the same pair in series.",
      choices: [
        "40 Ω in parallel and 180 Ω in series",
        "90 Ω in parallel and 180 Ω in series",
        "180 Ω in parallel and 40 Ω in series",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each two-resistor network to its exact calculated equivalent resistance.",
      pairs: [
        ["100 Ω in series with 150 Ω", "250 Ω"],
        ["100 Ω in parallel with 100 Ω", "50 Ω"],
        ["60 Ω in parallel with 20 Ω", "15 Ω"],
        ["90 Ω in parallel with 45 Ω", "30 Ω"],
      ],
    },
    check: {
      prompt:
        "A circuit designer connects a 100 Ω resistor and a 300 Ω resistor in parallel across a breadboard bus. What resistance should a disconnected ohmmeter read across the bus?",
      choices: [
        "200 Ω, because the average of 100 Ω and 300 Ω equals 200 Ω",
        "75 Ω, because (100 × 300) / (100 + 300) = 30,000 / 400 = 75 Ω",
        "400 Ω, because adding a second parallel resistor adds 300 Ω to the original 100 Ω",
      ],
      correct: 1,
    },
    reteach:
      "Picture parallel resistors as checkout lanes opening at a busy grocery store. If Lane 1 handles shoppers with resistance 60 Ω and you open a second Lane 2 right beside it with resistance 30 Ω, total resistance to shopper flow MUST drop below 30 Ω—never rise to 90 Ω or sit halfway at 45 Ω! Use Product / Sum = (R1 × R2) / (R1 + R2) for any two parallel resistors, and verify immediately that your answer is strictly smaller than the smaller resistor.",
    transfer: {
      setting: "Robotics lab emergency parts swap",
      prompt:
        "Your robotics sensor module requires a single 50 Ω shunt resistor, yet the lab drawer contains only 100 Ω resistors. How can you wire two 100 Ω resistors to produce an equivalent 50 Ω value?",
      choices: [
        "Wire two 100 Ω resistors in series end to end so their resistances halve to 50 Ω",
        "Wire one 100 Ω resistor while leaving the second resistor unconnected on the desk",
        "Wire two 100 Ω resistors in parallel side by side so R_eq = (100 × 100) / (100 + 100) = 50 Ω",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Before touching unpowered ohmmeter probes to a 240 Ω and an 80 Ω resistor pair, predict R_eq for BOTH series wiring and parallel wiring.",
      choices: [
        "Series R_eq = 320 Ω; Parallel R_eq = 60 Ω, because (240 × 80) / (240 + 80) = 19,200 / 320 = 60 Ω",
        "Series R_eq = 160 Ω; Parallel R_eq = 320 Ω, because parallel adds branches together",
        "Series R_eq = 320 Ω; Parallel R_eq = 160 Ω, because parallel averages both resistor values",
      ],
      correct: 0,
      rubric: {
        what: "Calculating series (R1 + R2) and parallel (R1×R2 / (R1+R2)) equivalent resistance and verifying with an unpowered ohmmeter",
        notYet:
          "Averages or sums parallel resistor values, producing a parallel R_eq larger than the smallest branch resistor.",
        partly:
          "Computes series and equal-parallel pairs accurately, needing one cue to apply product-over-sum for unequal parallel pairs.",
        yes:
          "Calculates series and both equal and unequal parallel equivalent resistances accurately, applies the smaller-than-smallest check, and verifies unpowered.",
      },
    },
  },

  "aivo.engineering.8.judge-machine-designs": {
    materials:
      "competing hoist test dossiers, weighted trade-off decision matrix templates, safety-standard checklists, and evidence-defense briefs",
    stimulus:
      "Stage-Prop Hoist Decision Matrix (Task: lift 200 N stage props 3.0 m; Mandatory Safety Gate: auto-locking brake + enclosed pinch guard; Hard Budget Cap: <= $150)\nDesign M1 (Open Crank Winch): Efficiency 86% | Cost $75 | Safety: No auto-lock brake (crank spins back if released) -> Does NOT pass safety gate.\nDesign M2 (Worm-Gear Enclosed Hoist): Efficiency 68% | Cost $115 | Safety: Self-locking gear + guard (Pass) | Effort 22 N.\nDesign M3 (Dual-Pulley Ratchet Lift): Efficiency 84% | Cost $140 | Safety: Pawl brake + guard (Pass) | Effort 18 N.\nWeighted Scores (1–5 scale among safe designs; Efficiency 40%, Low Cost 30%, Low Effort 30%):\n  M2: Eff 3 (1.2) + Cost 4 (1.2) + Effort 4 (1.2) = 3.6\n  M3: Eff 5 (2.0) + Cost 3 (0.9) + Effort 5 (1.5) = 4.4",
    teach:
      "Real-world engineering rarely hands you one machine that is simultaneously the cheapest, the most efficient, and the safest. Defensible design evaluation uses a two-stage decision process: first enforce non-negotiable safety and hard budget gates, then compare surviving machines with an explicit weighted decision matrix tied to real test data. In the Stage-Prop Hoist Matrix, Design M1 looks tempting at $75 and 86% efficiency, yet its unbraked handle can strike an operator if released—eliminating it immediately at the safety gate. Between the two safe machines under $150, Design M3 outperforms M2 (4.4 vs. 3.6) on efficiency and operator effort while explicitly accepting a $25 higher cost trade-off.",
    guided: {
      prompt:
        "Review the Stage-Prop Hoist Decision Matrix. Why must the engineering panel eliminate Design M1 before calculating weighted scores even though M1 has the lowest cost ($75) and highest efficiency (86%)?",
      choices: [
        "Because $75 sits too close to half of the $150 budget cap to ensure heavy-duty gears",
        "Because M1 lacks the mandatory auto-locking brake and pinch guard safety gate",
        "Because open hand-crank winches cannot hoist stage props vertically past 1.5 m",
      ],
      correct: 1,
      hint: "Check the Mandatory Safety Gate listed in the header before comparing prices or efficiency percentages.",
    },
    practice: {
      prompt:
        "Compare the two safe hoists (M2 and M3) in the Stage-Prop Hoist Decision Matrix. Which evidence-backed defense justifies selecting Design M3 under the $150 budget?",
      choices: [
        "M3 costs $25 less than M2 while delivering the exact same 68% measured efficiency",
        "M3 omits the locking safety brake, making it lighter for stage crews to carry upstairs",
        "M3 passes safety under $150 ($140) and leads weighted score (4.4 vs. 3.6) on 84% eff",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each engineering evaluation scenario to the soundest evidence-based decision rule.",
      pairs: [
        ["Cheapest prototype exposes spinning gears with no guard", "Disqualify at mandatory safety gate regardless of cost"],
        ["Two safe builds tie on budget, one delivers 84% vs. 68% efficiency", "Select higher-efficiency build and cite bench test numbers"],
        ["Budget tightens from $150 down to $120 mid-project", "Re-screen against $120 cap; select M2 ($115) and note efficiency trade-off"],
        ["Two safe builds score differently across cost, effort, and efficiency", "Apply weighted decision matrix reflecting stakeholder priorities"],
      ],
    },
    check: {
      prompt:
        "Suppose the school auditorium committee cuts the hoist budget ceiling from $150 down to $120 while keeping the mandatory safety gate unchanged. Which hoist should the engineers now recommend, and what trade-off must they state openly?",
      choices: [
        "Pick M2 ($115), noting its lower 68% efficiency and 22 N effort trade-off under $120",
        "Pick M1 ($75) because reducing project budget waives the mandatory auto-locking brake rule",
        "Pick M3 ($140) anyway because its leading 4.4 weighted score overrides hard budget caps",
      ],
      correct: 0,
    },
    reteach:
      "A strong engineering defense has three clear sentences: (1) Gate check—name which option was eliminated for breaking safety or hard caps; (2) Winning evidence—cite the exact efficiency, cost, and weighted score numbers favoring your choice; and (3) Honest trade-off—acknowledge the one metric where a runner-up scored higher and explain why your priority weights still favor your selection.",
    transfer: {
      setting: "Community garden compost sifter",
      prompt:
        "Volunteers evaluate three sifters (Max cost $90, enclosed screen guard mandatory): Sifter A ($55, 82% eff, open pinch rollers), Sifter B ($85, 78% eff, guarded, 15 N crank), Sifter C ($70, 62% eff, guarded, 24 N crank). When ease of cranking for older volunteers carries top weight, which choice is best defended?",
      choices: [
        "Sifter A, because its $55 price and 82% efficiency outperform both guarded designs",
        "Sifter B, because it passes safety under $90 and cuts effort to 15 N, trading $15 over C",
        "Sifter C, because 24 N cranking effort gives volunteers steadier control than 15 N",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two safe, on-budget lifting machines are rated (Weights: Efficiency 50%, Cost 25%, Compact Size 25% on a 1–5 scale). Machine P scores Eff 4, Cost 2, Size 4; Machine Q scores Eff 3, Cost 5, Size 4. Compute both weighted totals and identify the justified pick.",
      choices: [
        "Machine P totals 3.25 and Machine Q totals 4.00, giving Machine Q a 0.75-point victory",
        "Both machines sum to 10 raw points equally, so either build satisfies the weighted table",
        "Machine P totals 3.50 while Q totals 3.75, so Q wins on cost despite lower efficiency",
      ],
      correct: 2,
      rubric: {
        what: "Evaluating competing machine builds across safety, efficiency, and cost using gates, weighted matrices, and explicit trade-off reasoning",
        notYet:
          "Chooses an unsafe machine due to low price, ignores weights when tallying scores, or omits the trade-off accepted by the chosen design.",
        partly:
          "Applies the safety gate and picks a feasible machine, needing one cue to calculate weighted totals accurately or name the remaining trade-off.",
        yes:
          "Enforces hard safety/budget gates first, calculates weighted decision-matrix totals accurately, and defends one machine while naming its trade-off honestly.",
      },
    },
  },

  "aivo.engineering.8.meet-three-constraints": {
    materials:
      "wooden dowels ($1.00 each), cardstock corner gussets ($0.50 each), braided string ($0.25/m), ruler, gram load bucket, and three-constraint iteration ledger",
    stimulus:
      "Three-Constraint Communications Tower Log\nSimultaneous Targets: (1) Height >= 60 cm | (2) Top Load >= 1,200 g | (3) Material Cost <= $18.00.\nUnit Prices: Dowel = $1.00 | Corner Gusset = $0.50 | String = $0.25 per meter.\nRev 1: Height 62 cm (Pass) | Load 850 g (Short 350 g) | Cost $14.00 (Pass, $4.00 left) | Failure: mid-height bay twisted sideways.\nRev 2: Added 6 extra dowels (+$6.00) to Rev 1 -> Height 62 cm (Pass) | Load 1,300 g (Pass) | Cost $20.00 (Over by $2.00).\nRev 3: Removed those 6 extra dowels; added 4 m cross-tensioned string ($1.00) + 4 gussets ($2.00) to Rev 1 -> Height 62 cm (Pass) | Load 1,350 g (Pass) | Cost $17.00 (Pass).",
    teach:
      "Engineering constraints rarely stand alone—they pull against one another like corners of a triangle. Making a tower taller lowers its buckling strength and uses more paid materials; piling on extra dowels raises load capacity yet blows past the budget cap. In the Three-Constraint Communications Tower Log, Rev 1 passed height and cost but twisted at 850 g; Rev 2 fixed load capacity with six pricey dowels ($6.00) yet broke the $18.00 budget at $20.00. Only by matching the exact failure mode (sideways twisting) with high-value low-cost bracing—4 m of diagonal tension string ($1.00) plus 4 joint gussets ($2.00)—did Rev 3 satisfy height (62 cm), load (1,350 g), and cost ($17.00) simultaneously.",
    guided: {
      prompt:
        "Trace Rev 1 -> Rev 2 -> Rev 3 on the Three-Constraint Communications Tower Log. Why did Rev 3 succeed where Rev 2 fell short?",
      choices: [
        "Rev 3 stopped twisting with $3.00 of string and gussets, hitting 1,350 g under $18.00",
        "Rev 3 trimmed tower height below 60 cm so fewer wooden dowels were needed for 1,350 g",
        "Rev 3 raised the project's cost cap from $18.00 up to $20.00 to cover the extra gussets",
      ],
      correct: 0,
      hint: "Compare the added cost ($6.00 vs. $3.00) and all three target columns for Rev 2 and Rev 3.",
    },
    practice: {
      prompt:
        "Suppose a student starts from Rev 1 ($14.00, 62 cm tall, 850 g load) and trims height to 54 cm so the shorter frame carries 1,400 g at $12.50. Why does that edit NOT solve the multi-constraint brief?",
      choices: [
        "Because $12.50 spends too little of the allowed $18.00 material budget cap",
        "Because 1,400 g exceeds the 1,200 g minimum top-load target by too much",
        "Because trimming height to 54 cm breaks the mandatory >= 60 cm height limit",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each multi-constraint tower revision problem to the sharpest engineering trade-off strategy.",
      pairs: [
        ["Meets height & cost, but mid-bay twists sideways under load", "Add low-cost diagonal string X-bracing & corner gussets"],
        ["Meets height & load, but $2.00 over budget due to extra dowels", "Swap costly redundant compression sticks for cheap tension string"],
        ["Meets load & cost ($3.00 left), but stands 5 cm too short", "Use remaining $3.00 budget to add a lightweight triangulated top extension"],
        ["Fails load & cost at once with wide floppy square bays", "Triangulate existing dowels cleanly before buying any extra stock"],
      ],
    },
    check: {
      prompt:
        "A team's tower prototype stands 64 cm tall, holds 1,250 g, and costs $19.00 (over the $18.00 cap by $1.00). Reviewing their bill of materials, they spot two $1.00 dowels serving purely as horizontal guardrails at the unloaded roof lip. What happens if they remove those two unstressed dowels?",
      choices: [
        "Height drops immediately below 60 cm because roof guardrails define vertical tower height",
        "Cost drops to $17.00 (<= $18.00) while keeping both 64 cm height and ~1,250 g load",
        "Load capacity plunges by half because every wooden dowel carries identical compression",
      ],
      correct: 1,
    },
    reteach:
      "Never fix one constraint blindly without checking the scoreboard for the other two! Before cutting a dowel or gluing a gusset, write all three numbers side by side—Height (goal >= 60 cm), Load (goal >= 1,200 g), Cost (goal <= $18.00)—and look at your remaining margin on each. Ask: 'How can I spend part of my leftover margin (like $4.00 of unused budget) in the highest-value way (like $0.25/m tension diagonals) to lift the one metric that is currently short?'",
    transfer: {
      setting: "Portable weather-station mast",
      prompt:
        "Field technicians need an aluminum mast >= 3.0 m tall, holding a 4 kg sensor in wind, costing <= $80. Draft 1 meets height (3.1 m) and cost ($68) but bends under 3 kg; Draft 2 doubles pipe wall thickness, holding 6 kg at $96. Which Draft 3 revision balances all three limits?",
      choices: [
        "Keep Draft 1 ($68, 3.1 m) and add three $3 steel guy wires ($77) to hold >= 4 kg",
        "Saw Draft 1 down to 2.2 m so the thin pole holds 4 kg safely at $60 total cost",
        "Keep Draft 2 at $96 and strip out the sensor battery so wind loads drop by half",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Using the unit prices from the Three-Constraint Communications Tower Log (Dowel $1.00, Gusset $0.50, String $0.25/m), a team builds a 61 cm tower from 12 dowels, 8 gussets, and 6 m of string that holds 1,280 g. Check all three constraints.",
      choices: [
        "Passes height (61 cm) and load (1,280 g), but breaks cost at $20.50 ($12 + $4 + $4.50)",
        "Breaks top-load limit (1,280 g) while passing height and cost at $16.50 ($12 + $3 + $1.50)",
        "Passes ALL three limits: 61 cm (>= 60), 1,280 g (>= 1,200), and $17.50 ($12 + $4 + $1.50)",
      ],
      correct: 2,
      rubric: {
        what: "Iterating a structural tower systematically to satisfy height, load capacity, and material-cost constraints simultaneously",
        notYet:
          "Fixes one failing metric in a way that breaks a previously passing limit or miscalculates total material cost.",
        partly:
          "Tracks all three metrics across a revision, needing one cue to pick a lower-cost structural fix that stays inside budget.",
        yes:
          "Calculates material costs accurately, diagnoses structural failure modes, and selects targeted high-value revisions that meet height, strength, and cost limits at once.",
      },
    },
  },

  "aivo.engineering.8.multiply-stage-advantage": {
    materials:
      "a two-stage lever-plus-wheel-and-axle bench press, spring scales, hooked masses, ruler, and compound force-trace worksheet",
    stimulus:
      "Compound Lift Force-Trace Table (Stage 1 Lever feeds directly into Stage 2 Wheel-and-Axle Winch)\nStage 1 (Lever): Effort arm = 45 cm, Load arm = 15 cm -> IMA_1 = 45 / 15 = 3.0.\nStage 2 (Wheel & Axle): Wheel radius = 20 cm, Axle radius = 5 cm -> IMA_2 = 20 / 5 = 4.0.\nCombined Ideal MA: IMA_total = IMA_1 × IMA_2 = 3.0 × 4.0 = 12.0.\nBench Test Trace (20 N hand input):\n  Stage 1 output = 54 N (AMA_1 = 54 / 20 = 2.7; efficiency 90%)\n  Stage 2 receives 54 N and lifts 189 N (AMA_2 = 189 / 54 = 3.5; efficiency 87.5%)\n  Overall AMA_total = 189 / 20 = 9.45 (notice 2.7 × 3.5 = 9.45!).",
    teach:
      "When two or more simple machines are coupled in series so the output force of Stage 1 becomes the input force of Stage 2, their mechanical advantages MULTIPLY—they do NOT add! Trace the force step by step to see why: on our Compound Lift Force-Trace Table, a 20 N hand push into Stage 1 (ideal MA = 3.0) produces an ideal intermediate force of 60 N; Stage 2 (ideal MA = 4.0) multiplies that entire 60 N fourfold to 240 N—an overall ideal advantage of 3.0 × 4.0 = 12.0, NOT 3.0 + 4.0 = 7.0! Real measured stage advantages multiply the exact same way: AMA_1 (2.7) × AMA_2 (3.5) = 9.45, matching 189 N / 20 N = 9.45.",
    guided: {
      prompt:
        "Trace the force through the Compound Lift Force-Trace Table under ideal frictionless conditions with a 20 N hand input. Why is overall IMA equal to 12.0 instead of 7.0?",
      choices: [
        "Because 45 cm minus 15 cm divided by 5 cm equals 6, which doubles when turning an axle",
        "Because Stage 1 triples 20 N to 60 N, and Stage 2 quadruples 60 N to 240 N (3.0 × 4.0)",
        "Because Stage 1 adds 3 N and Stage 2 adds 4 N before multiplying by two shaft bearings",
      ],
      correct: 1,
      hint: "Follow the intermediate force leaving Stage 1 (20 N × 3.0) as it becomes the input force entering Stage 2.",
    },
    practice: {
      prompt:
        "An engineer links a movable pulley system (IMA = 3.0) so its rope pulls a crate up an inclined plane (IMA = 5.0). What is the compound system's ideal mechanical advantage, and what ideal output force results from a 12 N input pull?",
      choices: [
        "IMA_total = 15.0 (3.0 × 5.0), yielding an ideal output force of 180 N",
        "IMA_total = 8.0 (3.0 + 5.0), yielding an ideal output force of 96 N",
        "IMA_total = 5.0 (capped by the larger stage), yielding 60 N output",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each series-linked compound machine pairing (ideal stage MAs given) to its overall ideal mechanical advantage and output from a 10 N input.",
      pairs: [
        ["Lever (MA = 2) -> Pulley (MA = 3)", "MA_total = 6 (60 N ideal output)"],
        ["Wheel & Axle (MA = 4) -> Gear Train (MA = 2.5)", "MA_total = 10 (100 N ideal output)"],
        ["Lever (MA = 3) -> Ramp (MA = 4)", "MA_total = 12 (120 N ideal output)"],
        ["Lever (MA = 2) -> Gear Train (MA = 3) -> Pulley (MA = 3)", "MA_total = 18 (180 N ideal output)"],
      ],
    },
    check: {
      prompt:
        "In a two-stage compound hoist, Stage 1 has an efficiency of 80% (0.80) and Stage 2 also has an efficiency of 80% (0.80), with IMA_total = 10.0. What are the overall compound efficiency and actual mechanical advantage?",
      choices: [
        "Overall efficiency is 80% and AMA_total is 8.0 because both stages share an 80% rating",
        "Overall efficiency is 160% and AMA_total is 16.0 because two stages add efficiencies",
        "Overall efficiency is 64% (0.80 × 0.80) and AMA_total is 6.4 (10.0 × 0.64)",
      ],
      correct: 2,
    },
    reteach:
      "Never memorize 'multiply' blindly—prove it with a 10-newton test arrow every single time! Draw Box 1 labeled '×3' and Box 2 labeled '×4' connected by an arrow. Send 10 N into Box 1: out pops 30 N. Send that exact 30 N arrow straight into Box 2: out pops 120 N! Divide final output by initial input (120 N / 10 N = 12) and you immediately see why linked stages multiply (3 × 4 = 12) instead of adding.",
    transfer: {
      setting: "Heavy-duty bolt-cutter jaws",
      prompt:
        "A steel bolt cutter links long handle levers (IMA_1 = 6.0) to a second jaw-toggle stage (IMA_2 = 2.5). If a mechanic squeezes the handles with 40 N, trace the ideal force through both stages to the cutting blades.",
      choices: [
        "40 N enters Stage 1 -> 46 N exits Stage 1 -> 340 N reaches the cutting blades",
        "40 N enters Stage 1 -> 240 N exits Stage 1 into Stage 2 -> 600 N reaches the cutting blades (MA_total = 15.0)",
        "40 N enters Stage 1 -> 100 N exits Stage 1 -> 340 N reaches the cutting blades (MA_total = 8.5)",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A three-stage theater lift couples a crank lever (MA = 2.0), a gear reducer (MA = 3.0), and a movable pulley block (MA = 2.0). Trace an ideal 15 N hand input stage by stage and state the overall MA.",
      choices: [
        "15 N -> 30 N -> 90 N -> 180 N; overall MA = 2 × 3 × 2 = 12.0",
        "15 N -> 30 N -> 45 N -> 105 N; overall MA = 2 + 3 + 2 = 7.0",
        "15 N -> 45 N -> 90 N -> 135 N; overall MA = 9.0",
      ],
      correct: 0,
      rubric: {
        what: "Computing compound mechanical advantage as the product of series stages and tracing intermediate forces accurately",
        notYet:
          "Adds individual stage mechanical advantages instead of multiplying or drops an intermediate stage when tracing forces.",
        partly:
          "Multiplies two ideal stages correctly, needing one cue to trace measured AMA or compounded efficiency across stages.",
        yes:
          "Traces output-to-input forces across every linked stage accurately, multiplies both ideal and actual stage advantages, and explains efficiency compounding.",
      },
    },
  },

  "aivo.engineering.8.size-led-resistor": {
    materials:
      "a 5.0 V / 9.0 V DC supply, red LED (V_f = 2.0 V, max 20 mA), blue LED (V_f = 3.0 V, max 20 mA), resistor bin (100, 150, 220, 330, 470, 560 Ω), breadboard, and milliammeter",
    stimulus:
      "LED Current-Limiting Spec Sheet & Standard Parts Bin\nAvailable Resistors: 100 Ω, 150 Ω, 220 Ω, 330 Ω, 470 Ω, 560 Ω.\nRed / Amber LED: Forward voltage V_f = 2.0 V | Rated max current I_max = 20 mA (0.020 A).\nBlue / White LED: Forward voltage V_f = 3.0 V | Rated max current I_max = 20 mA (0.020 A).\nSizing Rule: R_min = (V_supply − V_f) / I_max. Always round UP to the next higher standard bin resistor so actual current stays <= I_max.\nWorked Example (9.0 V + Red LED): V_R = 9.0 − 2.0 = 7.0 V -> R_min = 7.0 / 0.020 = 350 Ω -> pick 470 Ω -> I_actual = 7.0 / 470 = 14.9 mA (Safe!).",
    teach:
      "Unlike an incandescent bulb, an LED drops a nearly fixed forward voltage (about 2.0 V for red/amber or 3.0 V for blue/white) and offers almost zero internal resistance once lit—meaning direct connection to a battery causes a surge of current that instantly ruins the diode. To size a protective series resistor, first subtract the LED's forward voltage from the supply to find the voltage across the resistor: V_R = V_supply − V_f. Next divide by the rated maximum current in amperes: R_min = V_R / I_max. Whenever R_min falls between two standard bin resistors (such as 350 Ω between 330 Ω and 470 Ω), always round UP to the larger resistance (470 Ω) so actual current stays safely below 20 mA.",
    guided: {
      prompt:
        "Check the worked example on the LED Current-Limiting Spec Sheet (9.0 V battery + Red LED, R_min = 350 Ω). Why did the engineer pick 470 Ω instead of the numerically closer 330 Ω resistor?",
      choices: [
        "Because 330 Ω carbon resistors cannot tolerate any battery supply voltage above 5.0 V",
        "Because picking 470 Ω pushes LED current above 20 mA to maximize diode brightness",
        "Because 330 Ω gives 21.2 mA (> 20 mA max), whereas 470 Ω holds current safe at 14.9 mA",
      ],
      correct: 2,
      hint: "Calculate I = 7.0 V / R for both 330 Ω and 470 Ω and compare each result to the 20 mA maximum rating.",
    },
    practice: {
      prompt:
        "You power a Red LED (V_f = 2.0 V) from a 5.0 V USB supply and want a gentle target current of no more than 15 mA (0.015 A). Compute R_min and choose the safest standard resistor from the bin.",
      choices: [
        "R_min = 333 Ω -> choose 330 Ω (gives 15.2 mA across the loop)",
        "R_min = 200 Ω -> round UP to 220 Ω (actual current = 13.6 mA)",
        "R_min = 333 Ω -> round DOWN to 220 Ω (gives 22.7 mA total)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each LED supply setup (rated max 20 mA) to its exact minimum resistance R_min and safe standard bin choice.",
      pairs: [
        ["9.0 V supply + Blue LED (V_f = 3.0 V)", "R_min = 300 Ω -> pick 330 Ω (18.2 mA)"],
        ["6.0 V supply + Blue LED (V_f = 3.0 V)", "R_min = 150 Ω -> pick 150 Ω (20.0 mA)"],
        ["5.0 V supply + Blue LED (V_f = 3.0 V)", "R_min = 100 Ω -> pick 100 Ω (20.0 mA)"],
        ["9.0 V supply + Red LED (V_f = 2.0 V)", "R_min = 350 Ω -> pick 470 Ω (14.9 mA)"],
      ],
    },
    check: {
      prompt:
        "A student wires a Blue LED (V_f = 3.0 V, max 20 mA) to a 9.0 V battery using a 220 Ω resistor from the bin. Before closing the switch, calculate the predicted current and decide whether it is safe.",
      choices: [
        "Unsafe: 6.0 V / 220 Ω = 27.3 mA (> 20 mA); swap to 330 Ω (18.2 mA)",
        "Safe: 3.0 V / 220 Ω = 13.6 mA (under 20 mA); keep the 220 Ω part",
        "Safe: 220 Ω keeps any 9.0 V LED branch safely capped below 15 mA",
      ],
      correct: 0,
    },
    reteach:
      "Follow a four-line pocket recipe every time you wire an LED: (1) Subtract LED drop: V_R = V_supply − V_f (never divide full V_supply directly!). (2) Convert milliamps to amps: 20 mA = 0.020 A. (3) Divide: R_min = V_R / I_max. (4) Round UP to the next available resistor in your tray—more ohms means less current, which protects the LED! Then confirm your live circuit with a series milliammeter.",
    transfer: {
      setting: "Robotics 12 V power indicator",
      prompt:
        "Your robotics team adds an Amber power-on LED (V_f = 2.0 V, max 20 mA) across the robot's 12.0 V main battery pack. What R_min is required, and which standard resistor keeps current within rating?",
      choices: [
        "R_min = 600 Ω -> round DOWN to 470 Ω (current = 21.3 mA)",
        "R_min = 100 Ω -> round UP to 150 Ω (current = 66.7 mA)",
        "R_min = 500 Ω -> round UP to 560 Ω (current = 17.9 mA)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "On a bench check, a student puts a 100 Ω resistor in series with a Blue LED (V_f = 3.0 V, max 20 mA) on a 6.0 V battery pack and measures 30 mA on the series milliammeter. Which corrective calculation brings current into the rated safe limit?",
      choices: [
        "Swap to a smaller 50 Ω resistor so current drops from 30 mA down to 15 mA safely",
        "Compute R_min = 3.0 / 0.020 = 150 Ω and replace 100 Ω with 150 Ω or 220 Ω",
        "Keep 100 Ω and wire a second 6.0 V battery in series so supply voltage hits 12.0 V",
      ],
      correct: 1,
      rubric: {
        what: "Sizing a protective series LED resistor using (V_supply - V_f) / I_max, rounding up to standard values, and verifying safe current",
        notYet:
          "Omits subtracting V_f, confuses mA with A, or rounds down to a lower resistance that pushes current above the LED rating.",
        partly:
          "Calculates R_min accurately, needing one cue to round up to the next standard resistor value or verify actual current.",
        yes:
          "Computes (V_supply - V_f) / I_max accurately in amperes, rounds up to a safe standard value, and confirms actual current stays at or below rated max.",
      },
    },
  },

  "aivo.engineering.8.sketch-beam-forces": {
    materials:
      "a 120 cm slotted meterstick beam, two digital platform scales serving as movable supports, 60 N / 100 N calibration loads, and free-body sketch cards",
    stimulus:
      "Shelf-Beam Force Sketch Data (120 cm uniform shelf beam, negligible self-weight, holding a single 60 N microscope placed 30 cm from the left end)\nLayout 1 (End supports at 0 cm and 120 cm): Left support carries 60 × (90 / 120) = 45 N | Right support carries 60 × (30 / 120) = 15 N (45 + 15 = 60 N).\nLayout 2 (Supports moved to 30 cm and 90 cm): Left support sits directly under the microscope -> Left = 60 N, Right = 0 N (zero midspan bend).\nLayout 3 (Supports shifted right to 60 cm and 120 cm): Microscope at 30 cm sits 30 cm outside the left support -> beam tips counterclockwise unless bolted down at 120 cm.",
    teach:
      "Before deciding where to bolt brackets under a shelf or piers under a bridge deck, engineers draw a free-body force sketch showing every downward load and upward support reaction. Two static equilibrium laws govern every resting beam: total upward support reactions equal total downward loads (R_L + R_R = W), and turning moments balance around any pivot—meaning the support closer to an off-center load carries a proportionally larger share of the weight! In Layout 1, placing the 60 N microscope one-quarter of the way from the left end (30 cm of 120 cm) puts three-quarters of the weight (45 N) on the left support and one-quarter (15 N) on the right. Shifting both supports to one side of a heavy load (Layout 3) leaves an unsupported overhang that tips the beam.",
    guided: {
      prompt:
        "Examine Layout 1 on the Shelf-Beam Force Sketch Data. Why does the left support at 0 cm carry 45 N while the right support at 120 cm carries only 15 N?",
      choices: [
        "The microscope sits 3× closer to 0 cm (30 cm vs. 90 cm), putting 75% on the left support",
        "Gravity pulls three times harder downward on the left half of any 120 cm wooden shelf",
        "The left support reads 45 N only because subtracting 15 N from 60 N leaves 45 N",
      ],
      correct: 0,
      hint: "Compare the microscope's distance to each support (30 cm vs. 90 cm) and check that 45 N + 15 N = 60 N.",
    },
    practice: {
      prompt:
        "In Layout 3 of the Shelf-Beam Force Sketch Data, both supports are placed at 60 cm and 120 cm while the 60 N microscope rests at 30 cm. What does the force sketch predict if the shelf simply rests unbolted on those supports?",
      choices: [
        "The right support pushes upward with 45 N and holds the entire shelf flat",
        "The overhanging 60 N load tips the beam counterclockwise off the 120 cm support",
        "Both supports split 30 N evenly because the 60 cm support stands at midspan",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each beam loading-and-support sketch (100 cm beam, 80 N downward load) to the resulting support reactions or stability outcome.",
      pairs: [
        ["Supports at 0 cm & 100 cm; 80 N centered at 50 cm", "Balanced reactions: Left = 40 N, Right = 40 N"],
        ["Supports at 0 cm & 100 cm; 80 N placed at 25 cm from left", "Uneven reactions: Left = 60 N, Right = 20 N"],
        ["Supports at 25 cm & 75 cm; 80 N placed directly at 25 cm", "Direct transfer: Left = 80 N, Right = 0 N"],
        ["Unbolted supports at 50 cm & 100 cm; 80 N placed at 10 cm", "Unbalanced overhang: beam tips counterclockwise off right support"],
      ],
    },
    check: {
      prompt:
        "A 100 cm uniform workbench beam is supported at 0 cm (left) and 100 cm (right). A mechanic sets an 80 N tool chest 25 cm from the left end. What upward reaction forces must the left and right legs supply?",
      choices: [
        "Left leg = 20 N, Right leg = 60 N (more load on the farther leg)",
        "Left leg = 40 N, Right leg = 40 N (equal split across both ends)",
        "Left leg = 60 N, Right leg = 20 N (75% on the closer left leg)",
      ],
      correct: 2,
    },
    reteach:
      "Picture carrying a heavy cooler on a wooden pole with a friend—one person at each end. If the cooler slides right next to your hands, you feel almost all of its weight while your friend's end feels light; if it sits dead center, you split the weight 50/50! On a force sketch, always draw the downward load arrow at its exact centimeter mark, verify upward arrows sum to the downward total, and assign the bigger upward arrow to whichever support sits closer to the load.",
    transfer: {
      setting: "Classroom audio-speaker shelf",
      prompt:
        "A 200 cm wall shelf must hold two heavy 40 N speakers placed at 50 cm and 150 cm from the left end. Moving two wall brackets inward from the ends (0 cm & 200 cm) to 50 cm & 150 cm produces what structural benefit?",
      choices: [
        "Each wall bracket now carries 80 N instead of 40 N, doubling shear stress on screws",
        "Each bracket sits directly under a 40 N speaker, cutting center-span bending sag",
        "The shelf tips straight off the wall because both brackets lie inside the 200 cm span",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "An 80 cm shop beam supported at its ends (0 cm and 80 cm) holds a 100 N steel vise placed 20 cm from the RIGHT end (60 cm from the left end). Which free-body support reactions satisfy equilibrium?",
      choices: [
        "Left support = 25 N and Right support = 75 N (25 + 75 = 100 N, with 60/80 = 75% borne by the closer right support)",
        "Left support = 75 N and Right support = 25 N (because left supports always carry the majority of beam loads)",
        "Left support = 50 N and Right support = 50 N (because end supports always split loads evenly)",
      ],
      correct: 0,
      rubric: {
        what: "Sketching downward loads and upward support reactions in equilibrium and choosing support placements to balance loads and prevent tipping",
        notYet:
          "Splits off-center loads equally between supports, assigns more force to the farther support, or places unbolted supports on one side of a heavy load.",
        partly:
          "Identifies which support carries more weight qualitatively, needing one cue to compute exact lever-proportion shares summing to total load.",
        yes:
          "Draws balanced force sketches, computes exact support reaction shares using distance proportions, and selects support positions that minimize sag and prevent overhang tipping.",
      },
    },
  },

  "aivo.engineering.8.spec-predict-verify": {
    materials:
      "pulley sheaves, nylon cord, lever arms, 90 N test crate, 50 N spring scale, tape measure, and spec-verification test sheet",
    stimulus:
      "Theater Backdrop Lift Specification & Verification Sheet\nWritten Spec: Lift 90 N crate vertically by 0.5 m | Operator effort pull <= 25 N | Max rope pull length <= 3.0 m | Expected pulley efficiency ~80% (0.80).\nRequired minimum AMA = 90 N / 25 N = 3.6.\nCandidate A (3-strand pulley): IMA = 3.0 -> Ideal pull = 30.0 N (exceeds 25 N even without friction!).\nCandidate B (4-strand pulley): IMA = 4.0 -> Ideal pull = 22.5 N | At 80% eff: 22.5 / 0.80 = 28.1 N (risks breaking 25 N spec!) | Rope pulled = 2.0 m.\nCandidate C (5-strand pulley): IMA = 5.0 -> Ideal pull = 18.0 N | At 80% eff: 18.0 / 0.80 = 22.5 N (Pass <= 25 N!) | Rope pulled = 2.5 m (Pass <= 3.0 m!).\nCandidate D (7-strand pulley): IMA = 7.0 -> At 80% eff: 16.1 N | Rope pulled = 3.5 m (exceeds 3.0 m rope-space cap!).",
    teach:
      "Engineering to a written specification means predicting real-world performance—including friction losses—BEFORE cutting parts, then verifying the finished build with objective measurements. Start by dividing required load by maximum allowed effort to get minimum Actual Mechanical Advantage: AMA_req = 90 N / 25 N = 3.6. Never pick an IMA barely above 3.6 like Candidate B (IMA = 4.0): once 20% pulley friction enters, predicted effort climbs to 28.1 N and breaks the 25 N limit! Sizing Candidate C (IMA = 5.0) builds in safety margin so predicted real effort lands at 22.5 N while total rope travel (5 × 0.5 m = 2.5 m) still fits inside the 3.0 m cap.",
    guided: {
      prompt:
        "Inspect Candidates B, C, and D on the Theater Backdrop Lift Specification & Verification Sheet. Why is Candidate C the only design that satisfies every clause of the written brief under realistic 80% efficiency?",
      choices: [
        "Candidate B passes at 22.5 N with friction, while Candidate C breaks the 3.0 m rope cap",
        "Candidate D pulls just 2.5 m of rope, while Candidate C demands 30.0 N of operator pull",
        "Candidate B hits 28.1 N and D pulls 3.5 m, while C stays at 22.5 N and 2.5 m rope",
      ],
      correct: 2,
      hint: "Check BOTH the 80%-efficiency effort force (<= 25 N) AND the rope pull length (<= 3.0 m) for Candidates B, C, and D.",
    },
    practice: {
      prompt:
        "A team builds Candidate C (5-strand pulley, IMA = 5.0) and runs a verification lift on the 90 N crate, measuring 27.0 N on the spring scale (breaking the 25 N spec). What is the measured efficiency, and what is the smartest engineering fix?",
      choices: [
        "AMA = 3.33 (66.7% eff); lubricate and align sheaves to recover ~80% eff under 3.0 m",
        "AMA = 5.0 (100% eff); add two extra rope strands even though rope travel hits 3.5 m",
        "AMA = 0.30 (30% eff); reduce crate weight from 90 N to 50 N so the bench log passes",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each step in the spec-predict-verify workflow to the specific calculation or action it requires.",
      pairs: [
        ["Step 1: Translate written brief into target AMA", "Divide 90 N load by 25 N max effort -> AMA_req = 3.6"],
        ["Step 2: Size IMA with friction margin & space check", "Divide AMA_req by 0.80 -> IMA >= 4.5, verify rope <= 3.0 m"],
        ["Step 3: Verify built prototype with spring scale", "Measure steady pull lifting 90 N and compare directly to 25 N cap"],
        ["Step 4: Diagnose shortfall when measured pull is 27 N", "Compare measured AMA (3.33) to IMA (5.0) to isolate axle friction"],
      ],
    },
    check: {
      prompt:
        "A new written brief calls for lifting a 120 N motor by 0.4 m vertically using no more than 30 N of pull force, assuming 75% (0.75) machine efficiency. What is the minimum IMA the engineer must design into the mechanism?",
      choices: [
        "IMA >= 4.0, because 120 N divided by 30 N equals 4.0 even with friction",
        "IMA >= 5.33 (6-strand pulley), since AMA_req = 4.0 and 4.0 / 0.75 = 5.33",
        "IMA >= 3.0, because multiplying 4.0 by 0.75 efficiency gives 3.0 minimum",
      ],
      correct: 1,
    },
    reteach:
      "Always divide by efficiency—never multiply by it—when sizing an ideal machine to beat a real-world force limit! Think about it: friction makes your job HARDER, so your blueprint needs MORE ideal mechanical advantage than the frictionless minimum. Compute AMA_needed = Load / Max_Effort first, divide by expected efficiency (like 0.80) to find IMA_needed, check secondary constraints like rope length or footprint, and finish with a real spring-scale check.",
    transfer: {
      setting: "Wheelchair-accessible stage ramp",
      prompt:
        "Accessibility specs state a student pushing a 600 N wheelchair + rider up a 0.6 m stage must apply <= 60 N along the ramp, assuming 80% rolling efficiency. Which ramp length meets the brief?",
      choices: [
        "A 4.8 m ramp (IMA = 8.0), predicting 75 N ideal and 93.8 N actual push",
        "A 6.0 m ramp (IMA = 10.0), predicting 60 N ideal and 75 N actual push",
        "A 7.5 m ramp (IMA = 12.5), predicting 48 N ideal and 60 N actual push",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A team's written spec requires lifting a 100 N sandbag 0.6 m with <= 25 N effort (max rope pull 3.5 m). They build a 5-strand pulley (IMA = 5.0, rope pull 3.0 m) and measure a steady 24.0 N pull during testing. Which verification entry is complete and accurate?",
      choices: [
        "Fails spec: IMA = 5.0 is overly high because 100 N divided by 25 N equals 4.0",
        "Passes spec: 24.0 N <= 25 N (AMA 4.17, 83.3% eff) and 3.0 m rope <= 3.5 m cap",
        "Fails spec: 24.0 N divided by 100 N yields 24% efficiency, far below 80% target",
      ],
      correct: 1,
      rubric: {
        what: "Designing a lifting mechanism from a quantitative spec with friction allowance and verifying measured effort against limits",
        notYet:
          "Ignores friction margin when sizing IMA, multiplies by efficiency instead of dividing, or skips secondary constraints like rope travel.",
        partly:
          "Computes AMA_req accurately, needing one cue to divide by expected efficiency or diagnose friction gaps during bench verification.",
        yes:
          "Computes AMA_req and friction-adjusted IMA cleanly, checks all secondary constraints, and verifies final builds quantitatively with measured pull data.",
      },
    },
  },

  "aivo.engineering.8.trace-load-path": {
    materials:
      "high-resolution bridge and water-tower engineering photos, colored load-path tracing overlays, force-arrow decals, and structural inspection sheets",
    stimulus:
      "Structural Load-Path Field Dossier (Tracing static weight continuously from applied load down into supporting earth)\nBridge 1 (Suspension Bridge): Vehicle tires -> Roadway Deck -> Vertical Suspender Ropes (tension) -> Main Parabolic Cables (tension) -> Tall Towers (compression) AND Concrete End Anchorages (tension pull) -> Bedrock.\nBridge 2 (Steel Deck-Arch Bridge): Vehicle tires -> Roadway Deck -> Vertical Spandrel Columns (compression) -> Curved Steel Arch Rib (compression, downward & outward thrust) -> Reinforced Concrete Abutments -> Canyon Rock Walls.\nBridge 3 (Elevated Water Tower): Filled Tank -> Circular Ring Girder -> Four Cross-Braced Steel Legs (compression) -> Concrete Footings -> Compacted Soil.",
    teach:
      "Every newton of weight resting on a bridge deck, roof, or water tank must follow an unbroken physical chain of connected structural parts—called a load path—until the ground pushes back with an equal supporting reaction. Tracing load paths on real engineering photographs clarifies which members carry vertical compression, which carry tension pull, and where outward horizontal thrusts must be resisted. On a suspension bridge, truck weight travels UPWARD from the deck through vertical suspender ropes into the main curved cables, then splits to push DOWN through the massive towers and pull INWARD against heavy rock anchorages. On a deck-arch bridge, weight steps DOWN through spandrel columns into the curved arch rib, which pushes both downward and outward into canyon abutments.",
    guided: {
      prompt:
        "Trace the weight of a delivery truck crossing the middle of Bridge 1 (Suspension Bridge) in the Structural Load-Path Field Dossier. Which ordered sequence tracks the load path accurately from deck to bedrock?",
      choices: [
        "Roadway deck -> Concrete end anchorages -> Vertical suspender ropes -> Tall towers -> Bedrock",
        "Roadway deck -> Vertical suspender ropes -> Main parabolic cables -> Tall towers & end anchorages -> Bedrock",
        "Roadway deck -> Tall towers directly -> Vertical suspender ropes -> Main parabolic cables -> Bedrock",
      ],
      correct: 1,
      hint: "Follow which parts physically touch the deck first, then hold those vertical ropes up, and finally anchor into earth.",
    },
    practice: {
      prompt:
        "Inspect Bridge 2 (Steel Deck-Arch Bridge) in the Structural Load-Path Field Dossier. Why must engineers anchor the ends of the curved arch rib into heavy concrete abutments braced against solid canyon rock?",
      choices: [
        "Because the curved arch rib steers deck weight strictly sideways into light railings",
        "Because steel arch ribs pull inward on the canyon walls in tension like suspension ropes",
        "Because a loaded arch pushes downward and outward, requiring abutments to resist thrust",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each real civil-structure component to its role along the continuous load path to the ground.",
      pairs: [
        ["Vertical suspender ropes on a suspension bridge", "Carry deck weight upward in tension to main cables"],
        ["Tall steel/concrete towers on a suspension bridge", "Carry main-cable weight downward in compression to bedrock"],
        ["Reinforced concrete abutments on an arch bridge", "Resist downward and outward compressive thrust of the arch"],
        ["Concrete footings beneath a four-legged water tower", "Spread concentrated leg compression safely into soil"],
      ],
    },
    check: {
      prompt:
        "An inspector examining Bridge 3 (Elevated Water Tower) sees that the circular ring girder carries the tank's 800 kN load evenly onto four vertical steel legs (200 kN each). What would happen if a construction vehicle severed the footing connection beneath one leg without any redundant backup frame?",
      choices: [
        "Severing that load path shifts eccentric overload onto nearby legs, risking collapse",
        "The 200 kN on that leg would vanish cleanly so the other three legs stay at 200 kN",
        "The concrete footing below the cut leg would keep carrying 200 kN across the air gap",
      ],
      correct: 0,
    },
    reteach:
      "Play 'follow the gravity baton' on any bridge or building photo. Start your finger on the heavy object—a truck tire or full water tank—and ask: 'What solid part is directly holding this up right now?' Move your finger onto that part, label whether it is being pulled (tension) or squashed (compression), and repeat until your finger touches dirt or bedrock! Weight can never teleport across an air gap; every bridge design simply chooses a different clever path down to the ground.",
    transfer: {
      setting: "Cable-stayed pedestrian bridge",
      prompt:
        "A new park footbridge has a single tall central pylon with fanned diagonal steel cables bolting straight from the pylon top down to the wooden walkway deck. Trace the load path of pedestrians walking along the deck to the ground.",
      choices: [
        "Deck -> Fanned cables (tension) -> Central pylon (compression) -> Pier -> Bedrock",
        "Deck -> Concrete foundation pier -> Fanned cables (compression) -> Pylon -> Air",
        "Deck -> Side guardrails -> Fanned cables (compression) -> River water directly",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look at two student traces of a steel deck-arch bridge crossing a gorge. Trace X: 'Truck -> Deck -> Spandrel columns (compression) -> Arch rib (compression) -> Concrete abutments -> Gorge rock.' Trace Y: 'Truck -> Deck -> Arch rib (tension) -> Spandrel columns -> River.' Which critique is accurate?",
      choices: [
        "Trace Y is right because arch ribs hang in tension below the roadway deck above water",
        "Both traces are valid because loads travel upward through columns before reaching the river",
        "Trace X follows real connections and arch compression to bedrock; Y swaps order and force",
      ],
      correct: 2,
      rubric: {
        what: "Tracing continuous load paths from applied loads through connected tension/compression members down to ground foundations",
        notYet:
          "Skips intermediate connected members, stops the load path before reaching ground, or swaps tension and compression on primary bridge elements.",
        partly:
          "Orders the main structural components accurately from deck to ground, needing one cue to label tension vs. compression or outward arch thrust.",
        yes:
          "Traces unbroken member-by-member load paths from deck/tank to bedrock across bridge and tower types while accurately naming member forces and foundation reactions.",
      },
    },
  },
};
