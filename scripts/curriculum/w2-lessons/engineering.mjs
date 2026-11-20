/**
 * Wave 2 bespoke lesson source — STEM & Engineering (Grades 3–5, 30 skills).
 *
 * Tutor: Forge · Graphs: `k12w2-engineering-k-8`, `ngss-engineering-design-3-5`
 * Hands-on Grades 3–5 engineering lessons covering circuits, simple machines,
 * structures, and NGSS engineering design (criteria & constraints, solution
 * comparison, fair prototype testing, controlling variables, failure analysis,
 * trade-offs, and evidence-based redesign).
 */

export const lessons = {
  // ─────────────────────────────── GRADE 3 ───────────────────────────────

  "aivo.engineering.3.build-paperclip-switch": {
    materials:
      "a 1.5-volt battery in a holder, two insulated wires, a mini-bulb in a socket, a cardboard base, two brass fasteners, and one bare metal paperclip",
    teach:
      "A switch lets an engineer turn a circuit on or off safely without unhooking wires every time. Push two brass fasteners into a cardboard base about two centimeters apart and connect each fastener to a wire in a low-voltage battery-and-bulb loop. Slip a bare metal paperclip onto one fastener so it can swing like a tiny gate. When the paperclip swings across to touch the second fastener, the loop closes completely and the bulb glows; swinging it clear opens an air gap and the bulb goes dark.",
    guided: {
      prompt:
        "You mounted a bare metal paperclip on fastener A inside a working low-voltage bulb loop, and fastener B sits two centimeters away. What must you do with the paperclip so the lamp turns on?",
      choices: [
        "Swing the paperclip until it touches fastener B",
        "Fold the cardboard edge under the battery holder",
        "Lift the paperclip straight up away from fastener B",
      ],
      correct: 0,
      hint: "Electric current needs an unbroken conductive bridge connecting both brass fasteners.",
    },
    practice: {
      prompt:
        "A builder tests their cardboard switch twice. In position 1 the bare metal clip rests firmly on both brass fasteners, and in position 2 the clip points off to the side with an open air gap. Which observation matches both trials?",
      choices: [
        "The bulb stays dark in position 1 and glows in position 2",
        "The bulb glows in position 1 and turns off in position 2",
        "The bulb glows brightly in both positions without changing",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each cardboard switch setup to whether it creates a closed circuit or an open circuit.",
      pairs: [
        ["Bare clip touching both brass fasteners", "Closed loop (lamp on)"],
        ["Bare clip swung away with a 2 cm air gap", "Open loop (lamp off)"],
        ["Plastic-coated clip resting across both fasteners", "Open loop (lamp off)"],
        ["Metal paperclip pressed flat between both terminals", "Closed loop (lamp on)"],
      ],
    },
    check: {
      prompt:
        "During a bench test, a student swings their paperclip so it touches the second brass fastener, yet the bulb stays off even though the battery and bulb both work. Inspecting closely, they notice the paperclip is covered in smooth vinyl plastic. Why did the switch stay open?",
      choices: [
        "The brass fasteners were spaced closer than three centimeters",
        "The cardboard square needs to be glued to a wooden block",
        "The plastic coating blocks electric current between the fasteners",
      ],
      correct: 2,
    },
    reteach:
      "Think of a paperclip switch as a drawbridge over a river. Cars represent electric current moving around a closed road loop from the battery to the bulb and back. When the metal drawbridge lowers and touches the opposite bank—the second brass fastener—traffic crosses smoothly and the lamp lights. The moment the bridge swings open and leaves an air gap, the path breaks and the lamp turns off immediately.",
    transfer: {
      setting: "Hallway reading-nook lamp",
      prompt:
        "Your class builds a battery-powered reading-nook marker light that should glow only while a student flips a hinged metal tab down onto a copper contact pad. Why does lifting that metal tab shut the light off?",
      choices: [
        "Lifting the tab opens a gap in the electrical path",
        "Lifting the tab drains all energy out of the battery",
        "Lifting the tab reverses the metal inside the copper pad",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student records two switch trials in their notebook: Trial X (metal clip separated from second terminal) and Trial Y (metal clip pressed snugly against both terminals). Which log entry accurately matches the circuit behavior?",
      choices: [
        "Trial X: closed loop, lamp on; Trial Y: open loop, lamp off",
        "Trial X: open loop, lamp off; Trial Y: closed loop, lamp on",
        "Trial X: closed loop, lamp off; Trial Y: open loop, lamp on",
      ],
      correct: 1,
      rubric: {
        what: "Building or analyzing a hinged metal switch and matching closed/open positions to bulb states",
        notYet:
          "Marks the separated clip position as lighting the bulb or treats both switch positions as giving the same lamp result.",
        partly:
          "Matches the touching clip to the lit bulb after a prompt to trace the continuous metal path between the two fasteners.",
        yes:
          "Independently identifies or positions the bare metal clip across both terminals for the closed-on state and separated for the open-off state.",
      },
    },
  },

  "aivo.engineering.3.label-six-machines": {
    materials:
      "labeled tool diagrams of a pry bar, bicycle wheel, loading ramp, flagpole pulley, axe head, jar lid, and classroom scissors",
    teach:
      "Engineers group basic force-changing parts into six simple machines: lever, wheel and axle, inclined plane, pulley, wedge, and screw. Everyday tools often hide one or two of these machines inside their working ends. A pry bar pivots over a fulcrum as a lever, a bicycle wheel turns around its central axle, a loading ramp acts as an inclined plane, a flagpole wheel guides rope as a pulley, an axe head splits wood as a wedge, and jar-lid ridges twist tight as a screw.",
    guided: {
      prompt:
        "Look at a wooden doorstop pushed under the bottom edge of a classroom door to hold it open. Which simple machine describes the sloped splitting shape of the doorstop?",
      choices: [
        "A fixed pulley with a grooved rim",
        "A wedge formed by sloping faces meeting at a thin edge",
        "A screw wrapping threads around a central shaft",
      ],
      correct: 1,
      hint: "Notice how a doorstop pushes into a tight gap using a sharp tapered edge, just like an axe head.",
    },
    practice: {
      prompt:
        "An engineer inspects a metal jar lid with spiral ridges inside the rim that tighten smoothly onto a glass jar. Which simple machine does that threaded rim represent?",
      choices: [
        "An inclined plane lying flat on the table",
        "A wheel and axle spinning on a hub",
        "A screw using wrapped spiral ridges",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each everyday tool's main working part to the simple machine type it uses.",
      pairs: [
        ["Steel pry bar lifting a crate lid", "Lever"],
        ["Flagpole rope wheel at the top mast", "Pulley"],
        ["Slanted truck loading ramp", "Inclined plane"],
        ["Bicycle rim turning with its central hub", "Wheel and axle"],
      ],
    },
    check: {
      prompt:
        "Pair of classroom scissors are built from two metal handles joined by a center rivet and two sharpened cutting blades. Which combination of two simple machines works together inside scissors?",
      choices: [
        "Two levers joined at a pivot plus wedge-shaped cutting blades",
        "Two grooved pulleys plus a spiral screw around the handle rings",
        "Two flat inclined planes plus a rolling wheel and axle",
      ],
      correct: 0,
    },
    reteach:
      "Sort the six simple machines by the motion each one performs. Levers rock around a pivot point like a pry bar; wheels and axles spin together like a doorknob or bicycle hub; pulleys redirect a rope over a grooved wheel like a flagpole; inclined planes stay still while loads slide up their slope like a truck ramp; wedges move into material to split or hold like an axe or doorstop; and screws twist a spiral slope around a cylinder like a jar lid.",
    transfer: {
      setting: "School stage curtain rigging",
      prompt:
        "Backstage helpers pull down on a braided cord threaded over a grooved wheel bolted to the ceiling beam to lift a heavy cloth banner. Which simple machine is bolted to the ceiling beam?",
      choices: [
        "A wedge",
        "A pulley",
        "A screw",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You examine three workshop tools: a metal carpenter's crowbar, a sharp wood-splitting axe head, and a sloped wooden truck ramp. Which list names those three tools' simple machines in the same order?",
      choices: [
        "Pulley, screw, wheel and axle",
        "Wedge, lever, wheel and axle",
        "Lever, wedge, inclined plane",
      ],
      correct: 2,
      rubric: {
        what: "Identifying and labeling the six simple machines inside familiar everyday tools",
        notYet:
          "Confuses spinning wheels, pulleys, wedges, or screws when matching real tool parts to the six simple machine categories.",
        partly:
          "Correctly labels four or five tools and distinguishes wedges from inclined planes after reviewing the working motion of each tool.",
        yes:
          "Independently labels the working simple machine across pry bar, wheel, ramp, pulley, wedge, and screw examples using charts or AAC.",
      },
    },
  },

  "aivo.engineering.3.light-first-bulb": {
    materials:
      "one 1.5-volt D-cell in a holder, two insulated wires with bare ends, and one low-voltage miniature bulb",
    teach:
      "Lighting a miniature bulb takes more than just touching metal to glass—electric current must enter the bulb at one specific contact point, travel through the glowing filament, and exit at a second contact point. Look closely at the base of a miniature bulb: a dark insulating ring separates the shiny silver tip at the very bottom from the threaded metal side collar. To light the bulb safely with a 1.5-volt cell, one wire connects the positive battery terminal to one contact point, and the second wire connects the negative battery terminal to the other contact point.",
    guided: {
      prompt:
        "You clipped wire 1 from the battery's positive end to the shiny bottom tip of a mini-bulb. Where must wire 2 from the battery's negative end touch so the bulb lights?",
      choices: [
        "Against the rounded clear glass dome at the top",
        "On the exact same shiny bottom tip beside wire 1",
        "On the threaded metal side collar of the bulb base",
      ],
      correct: 2,
      hint: "Find the second metal surface on the bulb base that sits across the dark insulating ring from the bottom tip.",
    },
    practice: {
      prompt:
        "A student hooks both wires to the positive and negative ends of a fresh 1.5-volt battery, then touches both free wire ends to the threaded metal side of the mini-bulb. What happens and why?",
      choices: [
        "The bulb stays dark because current bypasses the inner filament",
        "The bulb shines twice as bright because both sides share metal",
        "The glass globe glows faintly only near the top rim",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each low-voltage battery-and-bulb wiring setup by whether the bulb will glow or remain dark.",
      pairs: [
        ["Cell + to base tip; cell − to threaded side collar", "Bulb glows"],
        ["Cell + to base tip; cell − to base tip", "Bulb stays dark"],
        ["Cell + to threaded side collar; cell − to base tip", "Bulb glows"],
        ["Cell + to glass globe; cell − to threaded side collar", "Bulb stays dark"],
      ],
    },
    check: {
      prompt:
        "Why does a manufacturer place a dark ceramic or glass ring between the bulb's bottom tip and its threaded metal collar?",
      choices: [
        "To make the metal threads heavier inside a flashlight",
        "To separate the two contacts so current crosses the filament",
        "To reflect brighter light downward toward the battery cell",
      ],
      correct: 1,
    },
    reteach:
      "Trace the invisible loop inside the bulb with your finger on a diagram. One tiny support wire runs from the bottom metal tip up into the coiled filament, and the other support wire runs back down from the filament to the metal threaded side. If both battery leads touch the same metal spot—or if one lead rests on insulating glass—current never climbs up through the filament. Always pair opposite battery terminals (+ and −) with opposite bulb contacts (bottom tip and threaded side).",
    transfer: {
      setting: "Inspecting a pocket flashlight",
      prompt:
        "When you unscrew a pocket flashlight, a brass spring presses against the negative flat bottom of the battery while the bulb's bottom metal tip touches the positive bump on top. What metal path completes the loop back to the bulb's threaded side?",
      choices: [
        "The clear plastic lens covering the front glass",
        "The cardboard paper label wrapped around the battery",
        "The conductive metal side strip running along the flashlight casing",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A partner wants to test a fresh mini-bulb using a 1.5-volt cell holder and two wires. Which connection plan completes the circuit through the filament safely?",
      choices: [
        "Connect + terminal to bulb base tip and − terminal to bulb threaded side",
        "Connect both wires to the + terminal and touch the bulb base tip",
        "Connect + terminal directly to − terminal while holding the glass bulb",
      ],
      correct: 0,
      rubric: {
        what: "Connecting opposite battery terminals to the bulb's two working contact points to light the bulb",
        notYet:
          "Touches wires to the glass globe, puts both wires on the same contact, or connects both leads to one battery terminal.",
        partly:
          "Connects one lead to the base tip and locates the threaded side contact after a visual diagram cue.",
        yes:
          "Independently connects opposite terminals of a low-voltage cell to the bulb's base tip and threaded side collar so the filament lights.",
      },
    },
  },

  "aivo.engineering.3.measure-ramp-force": {
    materials:
      "a calibrated spring scale reading in newtons, a smooth wooden ramp, a 25 cm shelf stack, and a hooked 600-gram wooden block",
    teach:
      "Engineers measure force in newtons (N) with a spring scale so they can prove—not just guess—how much a ramp helps. Before pulling, check that the unloaded scale pointer sits cleanly at 0 N. To run a fair comparison, move the exact same block to the exact same 25-centimeter shelf height twice: first lifting it straight up vertically, then pulling it steadily along the smooth ramp with the scale lined up parallel to the slope. Comparing the two steady readings shows how much less pulling force the ramp requires.",
    guided: {
      prompt:
        "You are about to record the steady pulling force needed to drag a weighted block up a smooth ramp. How should you hold the spring scale while pulling?",
      choices: [
        "Aligned straight along the slope of the ramp at a steady pace",
        "Pointed straight sideways off the edge of the ramp board",
        "Jerked upward sharply so the pointer bounces to the top",
      ],
      correct: 0,
      hint: "Keep the spring scale in line with the block's motion so you measure the actual uphill pull.",
    },
    practice: {
      prompt:
        "A team checks the force needed to raise one small brass weight onto a 20-centimeter wooden platform. Lifting straight up reads 6 N on the spring scale, while sliding steadily up a smooth ramp to that same 20-centimeter height reads 3 N. What do these measurements show?",
      choices: [
        "The vertical lift needed 3 N less pull than the ramp",
        "The ramp route cut the steady pulling force in half",
        "The brass weight lost half its mass on the wooden ramp",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each spring-scale habit into whether it gives an accurate force measurement or introduces measurement error.",
      pairs: [
        ["Zeroing the scale pointer before hooking the load", "Accurate measurement habit"],
        ["Jerking the load quickly so the pointer jumps", "Measurement error"],
        ["Holding the scale parallel to the ramp slope", "Accurate measurement habit"],
        ["Testing a heavier block on the ramp than on the lift", "Measurement error"],
      ],
    },
    check: {
      prompt:
        "Two partners compare a vertical lift and a ramp pull, but they raise the block 30 centimeters straight up and only 15 centimeters up the ramp. Why is their comparison unfair?",
      choices: [
        "They used newtons instead of measuring in liters",
        "They used a smooth board instead of sandpaper",
        "They did not raise the load to the same vertical height",
      ],
      correct: 2,
    },
    reteach:
      "Think of a spring scale as a ruler that measures stretch. When a block hangs straight down in midair, the spring holds 100% of its weight—say, 4 N. When that same block rests on a slanted ramp, the wooden board pushes up and shares part of the weight, so the spring only stretches to about 2 N as you glide it steadily to the same shelf height. Keeping the load identical, the shelf height identical, and the scale lined up with motion makes the numbers trustworthy.",
    transfer: {
      setting: "Equipment ramp at a community garden",
      prompt:
        "Garden volunteers test two ways to raise a 10 N bag of potting soil into a raised wagon bed: lifting it straight up reads 10 N, and pulling it steadily up a 1-meter plank reads 5 N. Why is the plank easier on volunteers' arms?",
      choices: [
        "It reduces the steady pull from 10 N to 5 N over a longer path",
        "It removes gravity while the soil bag slides on wood",
        "It shrinks the wagon bed height down to floor level",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student records steady spring-scale trials for the same wooden cart reaching a 25 cm shelf: Direct vertical lift = 8 N; Smooth ramp pull = 4 N. Which conclusion matches the evidence?",
      choices: [
        "Lifting vertically took 4 N less force than sliding along the ramp",
        "Moving the cart up the ramp took half as much steady pull as lifting vertically",
        "Both routes required the exact same 8 N pull to reach the shelf",
      ],
      correct: 1,
      rubric: {
        what: "Measuring and comparing steady spring-scale forces in newtons for vertical lift versus ramp pull to the same height",
        notYet:
          "Reads the spring scale while jerking the load, changes the load between trials, or selects the vertical lift as requiring less force.",
        partly:
          "Records both newton readings with alignment reminders and identifies the smaller ramp force when comparing the two numbers side by side.",
        yes:
          "Independently aligns the spring scale to motion, holds load and target height constant, and compares the vertical and ramp readings in newtons.",
      },
    },
  },

  "aivo.engineering.3.plan-then-build": {
    materials:
      "grid sketch paper, colored pencils, wooden building blocks of mixed lengths, and ruler cards",
    teach:
      "Structural engineers draw a labeled plan before stacking a single beam so builders know exactly where each piece belongs. A clear tower plan names three essential regions: a wide base that anchors the tower on the desk, an upright support column that carries the height, and a top cap that finishes the structure. Once the sketch is labeled, building directly from the drawing—and checking each stacked part against its matching label—prevents surprise collapses and helps teams spot missing pieces early.",
    guided: {
      prompt:
        "Before stacking wooden blocks, you sketch your tower on grid paper. Which three structural sections should you draw and label so a partner can build your exact design?",
      choices: [
        "The classroom window, the floor rug, and the supply basket",
        "The wide base, the upright column, and the top cap",
        "The pencil sharpener, the eraser shavings, and the ruler edge",
      ],
      correct: 1,
      hint: "Label the bottom foundation, the vertical middle section, and the finishing top piece.",
    },
    practice: {
      prompt:
        "Maya's labeled blueprint shows two wide blocks side by side for the base, three stacked vertical blocks for the column, and one flat square cap on top. When she checks her finished tower, she sees only one narrow block at the bottom. What should she do so the build matches the plan?",
      choices: [
        "Erase the base label from her blueprint after building",
        "Add two extra caps onto the very top of the narrow column",
        "Rebuild the bottom layer using two wide blocks side by side",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each labeled part of a tower blueprint to its structural job in the finished build.",
      pairs: [
        ["Wide base layer", "Spreads weight across a steady footprint"],
        ["Upright support column", "Carries the tower upward to target height"],
        ["Top cap block", "Closes and levels the upper deck"],
        ["Blueprint part labels", "Let builders verify each piece's exact spot"],
      ],
    },
    check: {
      prompt:
        "Why do engineers check each part of a finished tower against their labeled sketch instead of building first and sketching afterward?",
      choices: [
        "A pre-build plan catches weak bases and guides accurate assembly",
        "Drawing before building makes wooden blocks weigh fewer grams",
        "Blueprints only work when no ruler measurements are included",
      ],
      correct: 0,
    },
    reteach:
      "Imagine baking a layered cake or assembling a brick kit without looking at the diagram—you might put the skinny decorative piece at the bottom and watch the whole stack tip over. A labeled tower sketch acts as your visual checklist: Base at the bottom (wide and steady), Column in the middle (straight and centered), and Cap on top. Point to one label on your drawing, place those exact blocks, and check it off before moving up to the next section.",
    transfer: {
      setting: "Display stand for the science fair",
      prompt:
        "Your class needs to build a cardboard stand to display a model volcano at eye level. Before cutting cardboard, your teammate sketches a wide square base, four vertical corner tubes, and a flat top tray. How does that sketch help the build team?",
      choices: [
        "It chooses which paint color will dry first on cardboard",
        "It lets every teammate place each support piece in its planned spot",
        "It guarantees cardboard will never bend under any weight",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at Leo's blueprint: Base = 4 flat blocks in a square; Column = 2 tall upright prisms centered over the base; Cap = 1 flat triangle roof. Which finished tower accurately matches Leo's labeled plan?",
      choices: [
        "A tower with 1 tall prism on the table and 4 flat blocks balanced on top",
        "A tower with 4 flat blocks stacked vertically and no roof piece",
        "A 4-block square base supporting 2 centered upright prisms under a triangle cap",
      ],
      correct: 2,
      rubric: {
        what: "Creating a labeled tower plan with base, column, and top cap and verifying the build against it",
        notYet:
          "Stacks blocks freely without referencing the sketch or leaves base, upright support, and cap unlabeled.",
        partly:
          "Sketches the tower and labels two of the three parts, matching the build after a reminder to check each section.",
        yes:
          "Independently draws and labels base, upright column, and top cap before assembling, then verifies every built part against the plan.",
      },
    },
  },

  "aivo.engineering.3.record-lever-force": {
    materials:
      "a stiff 40-centimeter wooden lever bar, a taped triangular fulcrum block, a 6 N hooked load mass, a spring scale, and centimeter tape marks",
    teach:
      "With a lever, where you place the load dramatically changes how hard you must pull to lift it. Set a ruler bar over a fixed pivot and hook your spring scale at one fixed effort mark—say, 30 centimeters to the right of the pivot. Now place a 6-newton load at three marked spots on the left side: 10 cm, 20 cm, and 30 cm from the pivot, and record the scale reading right as the load barely rises. Plotting effort force against load distance reveals a clear rule: moving the load closer to the pivot cuts the lifting effort, while sliding it farther away demands a larger pull.",
    guided: {
      prompt:
        "Your group keeps the pivot fixed and keeps the spring scale hooked at the 30 cm mark on the right side. When you slide the 6 N load from 30 cm left of the pivot closer to 10 cm left of the pivot, what happens to the effort reading?",
      choices: [
        "The effort reading stays stuck at 6 N in every spot",
        "The effort reading grows larger than 6 N",
        "The effort reading becomes smaller than 6 N",
      ],
      correct: 2,
      hint: "A load sitting right next to the fulcrum has a short arm, making it much easier for your far-out effort arm to lift.",
    },
    practice: {
      prompt:
        "Look at a student's fair-test table with the effort scale fixed at 30 cm from the pivot and a 6 N load tested at three distances: 10 cm → 2 N; 20 cm → 4 N; 30 cm → 6 N. Which pattern describes how effort changes as load distance increases?",
      choices: [
        "Each 10 cm farther from the pivot adds 2 N to the effort pull",
        "Each 10 cm farther from the pivot cuts the effort pull by 2 N",
        "Load distance has no effect on the spring-scale force",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each lever setup (with the effort point fixed at 30 cm from the pivot and a 6 N load) to the expected effort reading.",
      pairs: [
        ["Load at 10 cm from pivot", "2 N effort pull"],
        ["Load at 20 cm from pivot", "4 N effort pull"],
        ["Load at 30 cm from pivot", "6 N effort pull"],
        ["Effort point moved while testing load spots", "Unfair test (two variables changed)"],
      ],
    },
    check: {
      prompt:
        "To plot an accurate graph of effort force against load distance from the pivot, which two parts of the lever setup must stay fixed across all three trials?",
      choices: [
        "Only the color of the masking tape and the desk height",
        "The pivot position and the effort spring-scale position",
        "The load position and the effort reading",
      ],
      correct: 1,
    },
    reteach:
      "Picture trying to pry up a heavy garden stone with a long wooden plank resting over a small brick pivot. If you jam the brick pivot close to the heavy stone, your hands sit far out on the long end of the plank and the stone pops up with a gentle push. If the stone sits far away from the brick pivot, you have to push much harder. On your desk lever, holding the pivot and spring scale still lets you measure that exact jump in effort step by step as the load moves outward.",
    transfer: {
      setting: "Opening a stuck paint-can lid",
      prompt:
        "A set designer uses a flat metal key to pry up a paint-can lid, resting the middle of the key on the metal rim as the pivot. To pry with the least hand force, where should the lid edge (the load) sit relative to the rim pivot?",
      choices: [
        "As far away from the pivot as the key tip can reach",
        "Exactly halfway past the designer's hand",
        "Right next to the rim pivot while the hand presses the far end",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student plots three fair-test trials on a graph with Load Distance from Pivot (cm) across the bottom and Effort Force (N) going up the side: (10 cm, 2 N), (20 cm, 4 N), (30 cm, 6 N). What does the upward-sloping line prove?",
      choices: [
        "Moving the load farther from the pivot requires steadily more effort force",
        "Moving the load closer to the pivot makes the load weigh more newtons",
        "Holding the pivot fixed prevents the lever from lifting at 10 cm",
      ],
      correct: 0,
      rubric: {
        what: "Recording and plotting how lever effort force changes as load distance from a fixed pivot varies",
        notYet:
          "Moves both the effort point and load between trials or predicts that moving the load farther from the pivot lowers effort.",
        partly:
          "Records scale forces across three load marks with reminders to hold the effort point fixed and spots the highest-force position.",
        yes:
          "Independently holds pivot and effort fixed, records scale forces at three marked load distances, and explains the direct increase on a chart or graph.",
      },
    },
  },

  "aivo.engineering.3.reinforce-weak-point": {
    materials:
      "plastic drinking straws, masking tape, paper gusset strips, 50-gram test washers, a clear plastic safety shield, and colored marker flags",
    teach:
      "Real structural engineers learn the most by watching a prototype at the exact moment it starts to bend. Place your straw tower behind a clear safety shield and add equal 50-gram washers one step at a time while watching every straw and taped joint closely. The instant one straw bows or a corner joint twists, stop loading and wrap a colored marker flag around that weak point. Adding a targeted local brace—like a triangular straw brace or doubled sleeve right at the flagged spot—lets you run a fair repeat test and measure how many extra washers the structure holds before bending.",
    guided: {
      prompt:
        "During an equal-step load test behind the clear shield, your straw frame holds 150 grams smoothly, then the upper-left corner joint begins to twist at 200 grams. What is the best next engineering step?",
      choices: [
        "Mark that upper-left joint and reinforce it with a local diagonal brace",
        "Cover the undamaged bottom base with four layers of extra tape",
        "Throw away the whole frame and skip recording the 200-gram result",
      ],
      correct: 0,
      hint: "Target your reinforcement directly on the first spot that showed visible bending or twisting.",
    },
    practice: {
      prompt:
        "Before reinforcing, Team A's straw arch starts to bow along its right vertical leg at 250 grams. After taping a double-straw splint onto that right leg, Team A runs a repeat test using the same 50-gram washer steps and sees first bending at 400 grams. What does this repeat trial demonstrate?",
      choices: [
        "The local brace reduced the frame's capacity by 150 grams",
        "The targeted reinforcement raised the deformation threshold by 150 grams",
        "The safety shield carried 400 grams instead of the straw arch",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each step in weak-point structural testing to its engineering purpose.",
      pairs: [
        ["Testing behind a clear plastic shield", "Protects observers if a straw snaps"],
        ["Adding equal 50-gram steps slowly", "Pinpoints the exact load where bending starts"],
        ["Flagging the first twisting joint", "Identifies the true weak point to fix"],
        ["Running a matched repeat trial", "Measures how much stronger the brace made it"],
      ],
    },
    check: {
      prompt:
        "After spotting a buckled middle straw at 300 grams, a builder adds a local splint AND switches from 50-gram metal washers to lightweight cotton balls for Trial 2. Why can they not compare Trial 1 and Trial 2 fairly?",
      choices: [
        "Cotton balls are too quiet when placed on a straw frame",
        "The clear shield was cleaned between the two tests",
        "The test load changed, so the repeat trial is no longer matched",
      ],
      correct: 2,
    },
    reteach:
      "Think of a chain made of ten links: if link number four stretches open first, wrapping heavy tape around link number nine will not make the chain hold more weight. Structures behave the exact same way—they start to give way at their single weakest straw or corner joint. By loading slowly in equal steps, flagging the first spot that moves, bracing that exact spot, and testing again with the same weights, you verify that your fix actually solved the real bottleneck.",
    transfer: {
      setting: "Classroom bookshelf rack",
      prompt:
        "A cardboard magazine rack tilts sideways toward the right whenever six thick binders are placed inside, while its cardboard floor stays completely flat. Where should the student repair team add a cardboard triangle gusset?",
      choices: [
        "Across the right-hand corner joint where the side wall meets the back",
        "Underneath the outside cover of the thickest magazine",
        "Along the flat desk surface three feet away from the rack",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Trial 1 log: Straw bridge began sagging at its center joint under 300 g. Trial 2 log (after adding a center triangle brace, same 50 g steps): Bridge stayed straight through 450 g and first bent at 500 g. Which summary uses the evidence accurately?",
      choices: [
        "The bridge lost strength because the triangle brace added extra tape",
        "Reinforcing the center joint raised the bridge's bending point from 300 g to 500 g",
        "No improvement occurred because the bridge still bent eventually at 500 g",
      ],
      correct: 1,
      rubric: {
        what: "Finding the first structural weak point under stepped loads, reinforcing it locally, and comparing a matched repeat trial",
        notYet:
          "Adds tape to random undamaged areas or skips recording the initial load step where deformation began.",
        partly:
          "Flags the first bending joint during stepped loading and suggests a local brace with adult prompting to run a matched retest.",
        yes:
          "Independently loads behind a safety screen in equal steps, marks and braces the first weak point, and compares deformation onset across both trials.",
      },
    },
  },

  "aivo.engineering.3.sort-conductors": {
    materials:
      "a 1.5-volt battery tester with mini-bulb and two open alligator leads, a known metal test link, plus dry test objects (copper coin, rubber eraser, aluminum foil, wooden stick, steel paperclip, plastic ruler)",
    teach:
      "An electrical conductor allows electric current to flow through it easily, while an insulator blocks current flow. You can build a low-voltage tester using one battery, one bulb, and two open test clips—just remember to check the tester first by bridging the two clips across a known metal link so you confirm the bulb lights! Once your tester is verified, clip one dry object at a time across the gap: bare metals like copper, steel, and aluminum light the bulb as conductors, while dry wood, plastic, and rubber keep the bulb dark as insulators.",
    guided: {
      prompt:
        "Before testing a tray of six mystery classroom items, you clip the two open tester leads onto a known bare brass key. Why is this first check necessary?",
      choices: [
        "To warm up the rubber sleeves covering the alligator clips",
        "To confirm the battery-and-bulb tester works before sorting",
        "To magnetize the brass key before testing plastic objects",
      ],
      correct: 1,
      hint: "If the battery were dead, every item would keep the bulb dark and look like an insulator.",
    },
    practice: {
      prompt:
        "After confirming their tester glows with a metal clip, a group tests four dry items across the gap: an aluminum foil strip, a pink rubber eraser, a wooden craft stick, and a plastic spoon. Which item will light the test bulb?",
      choices: [
        "The pink rubber eraser",
        "The wooden craft stick",
        "The aluminum foil strip",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each dry classroom object by the outcome it produces in a verified low-voltage bulb tester.",
      pairs: [
        ["Bare copper penny", "Conductor (bulb lights)"],
        ["Dry wooden craft stick", "Insulator (bulb stays off)"],
        ["Steel paperclip", "Conductor (bulb lights)"],
        ["Thick rubber eraser", "Insulator (bulb stays off)"],
      ],
    },
    check: {
      prompt:
        "A student forgets to check their tester first, tests a copper coin and a steel nail, and notices the bulb stays dark for both. What is the most reasonable conclusion?",
      choices: [
        "Check the tester's battery and bulb connections before classifying the metals",
        "Record that copper and steel suddenly changed into electrical insulators",
        "Soak the battery holder in water to boost the coin's conductivity",
      ],
      correct: 0,
    },
    reteach:
      "Think of your verified battery-and-bulb tester as a tiny bridge detector. Touching the two clips to a known metal link first proves the bridge lights are working. Then each dry object takes a turn spanning the open gap. Bare metals act like solid metal roads that let current cross and glow the lamp (conductors); dry plastic, wood, and rubber act like roadblocks that stop current in its tracks (insulators). That is why real electrical cords put copper metal inside and rubber insulation on the outside!",
    transfer: {
      setting: "Selecting safe tool handles",
      prompt:
        "An electrician's wire-stripper tool has steel cutting jaws at the tip and thick molded rubber grips covering the handles. Why are those two different materials chosen for the two parts of the tool?",
      choices: [
        "Rubber conducts better than steel while steel floats in water",
        "Rubber insulates the hand while strong steel shapes the cutting tip",
        "Both materials block all electricity equally well",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at a lab table recorded after a verified tester check: Brass washer → Lamp ON; Plastic comb → Lamp OFF; Dry cotton string → Lamp OFF; Aluminum foil → Lamp ON. Which grouping sorts every tested object accurately?",
      choices: [
        "Conductors: plastic comb, dry cotton string; Insulators: brass washer, aluminum foil",
        "Conductors: brass washer, plastic comb; Insulators: aluminum foil, dry cotton string",
        "Conductors: brass washer, aluminum foil; Insulators: plastic comb, dry cotton string",
      ],
      correct: 2,
      rubric: {
        what: "Verifying a low-voltage circuit tester first and sorting dry objects into conductors and insulators from bulb results",
        notYet:
          "Skips checking the tester with a known metal link or groups shiny plastic or wood with metal conductors.",
        partly:
          "Sorts most tested objects accurately by bulb outcome after a reminder to verify the tester first.",
        yes:
          "Independently checks the tester with a known conductor, tests dry objects one at a time, and accurately classifies conductors and insulators.",
      },
    },
  },

  "aivo.engineering.3.span-stick-bridge": {
    materials:
      "wooden craft sticks, masking tape, a metric ruler, two support blocks spaced 30 cm apart over a catch tray, and a 200-gram test mass",
    teach:
      "Spanning a real gap requires matching exact design measurements. Here, two support blocks stand 30 centimeters apart over a safety catch tray, and your craft-stick bridge must carry a 200-gram test weight placed right at the center mark. Because a 30-centimeter bridge would slip straight down between the blocks, engineers make the deck longer—about 36 to 40 centimeters—so both ends rest firmly on the supports. Adding doubled deck layers or side rails stops the middle sticks from bowing downward under the 200-gram load.",
    guided: {
      prompt:
        "Your two wooden bridge supports are taped exactly 30 centimeters apart. How long should you build your craft-stick deck so both ends sit safely on the supports?",
      choices: [
        "Exactly 28 centimeters so it fits loosely inside the gap",
        "Exactly 30 centimeters so the very tips barely touch the corners",
        "About 36 centimeters so 3 centimeters overlap onto each support",
      ],
      correct: 2,
      hint: "Give both ends of the deck solid landing space on top of the support blocks so the bridge cannot slip off.",
    },
    practice: {
      prompt:
        "During testing over the catch tray, a single flat row of taped craft sticks reaches across the 30-centimeter gap, yet dips down onto the tray as soon as the 200-gram weight sits at the center. Which structural redesign makes the deck stiffer across the span?",
      choices: [
        "Add upright craft-stick side rails braced in triangles along both edges",
        "Remove half the tape joints so the sticks can bend more freely",
        "Move the 200-gram weight off the bridge onto the wooden support block",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each requirement of the 30-centimeter bridge challenge to its engineering role.",
      pairs: [
        ["30-centimeter clear gap between supports", "Span requirement"],
        ["Carrying 200 grams at the center mark", "Load criterion"],
        ["Catch tray centered beneath the deck", "Testing safety guard"],
        ["3 cm stick overhang on both supports", "End-bearing stability"],
      ],
    },
    check: {
      prompt:
        "Two teams test their bridges over the 30-centimeter gap. Team 1 places the 200-gram weight at the marked midpoint; Team 2 places the 200-gram weight directly on top of the left wooden support block. Why did only Team 1 run a valid bridge test?",
      choices: [
        "Team 2 forgot to weigh their masking tape first",
        "Putting the mass over the support block lets the block carry it instead of the span",
        "The 200-gram weight only works when turned sideways on the right edge",
      ],
      correct: 1,
    },
    reteach:
      "Lay a single flat ruler across two books and press your finger gently on the center—it bends easily because a flat strip is thin up and down. Now stand a second ruler up on its narrow edge like a tiny wall and press again—it resists bending dramatically! Craft-stick bridges follow that exact same geometry: overlap both support blocks securely, place the catch tray underneath, and build upright side beams or stacked layers so the center holds 200 grams high above the tray.",
    transfer: {
      setting: "Park creek footbridge plank",
      prompt:
        "Park builders need a wooden footbridge across a 3-meter stream channel so hikers can cross safely. Why must the wooden stringer beams be cut longer than 3 meters before installation?",
      choices: [
        "Longer planks float higher whenever stream water rises",
        "Shorter beams weigh more per meter than longer beams",
        "Both ends need solid footing on the two stone banks",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Three prototypes are checked against the challenge (span 30 cm gap on marked supports, hold 200 g at center over catch tray). Bridge A is 29 cm long and drops into the gap; Bridge B is 38 cm long and sags onto the tray at 100 g; Bridge C is 38 cm long with side rails and holds 200 g cleanly above the tray. Which prototype meets every requirement?",
      choices: [
        "Bridge C",
        "Bridge A",
        "Bridge B",
      ],
      correct: 0,
      rubric: {
        what: "Building a craft-stick bridge that spans a 30 cm gap on marked supports and carries a 200 g center load",
        notYet:
          "Builds a deck shorter than 30 cm, rests the test mass over a support block, or leaves the deck collapsing onto the tray under 200 g.",
        partly:
          "Spans the 30 cm gap with support overlap and reinforces the deck after observing center sag during an initial trial.",
        yes:
          "Independently builds or selects a bridge with secure overhang across 30 cm that supports 200 g at the center mark above the catch tray.",
      },
    },
  },

  "ngss.eng.3-5.ets1-1": {
    materials:
      "community play-space user briefs, criteria-and-constraints sorting cards, and labeled design-problem graphic organizers",
    teach:
      "Every strong engineering project begins by writing a crisp design problem before anyone sketches a solution. A complete design brief names three pieces: the user's real obstacle, the success criteria (measurable features that prove the solution works), and the constraints (strict limits on materials, budget, space, or available class sessions). Confusing what a solution must do with the limits you must stay inside causes teams to build clever gadgets that still miss the user's real need.",
    guided: {
      prompt:
        "A school playground team reads this request: 'Wheelchair and walker users get stuck crossing the loose woodchips to reach the raised garden box. We need a smooth pathway that supports 120 kilograms using no more than $40 of recycled boards.' Which detail is a constraint?",
      choices: [
        "Spending no more than $40 on recycled boards",
        "Helping wheelchair and walker users reach the garden box",
        "Supporting 120 kilograms smoothly without wobbling",
      ],
      correct: 0,
      hint: "A constraint sets a hard cap on budget, materials, space, or sessions rather than describing how well the pathway works.",
    },
    practice: {
      prompt:
        "Students design a rain cover for the school's outdoor recess ball bin. Their brief says: (1) Keeps all six basketballs dry during a spray test; (2) Lid opens easily with one hand; (3) Built using only one cardboard sheet and two plastic garbage bags. Which statement names a success criterion?",
      choices: [
        "Built using only one cardboard sheet and two garbage bags",
        "Keeps all six basketballs dry during a spray test",
        "Finished during two Tuesday science sessions",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each line from a playground shade-shelter design brief into User Obstacle, Success Criterion, or Design Constraint.",
      pairs: [
        ["Bench sits in direct noon sun with no shade", "User obstacle"],
        ["Casts full shadow across the entire 2-meter bench", "Success criterion"],
        ["Total supply cost must stay under $25", "Design constraint"],
        ["Must be built solely from classroom PVC pipes and cloth", "Design constraint"],
      ],
    },
    check: {
      prompt:
        "An engineering partner writes this problem statement: 'Make a cool plastic box.' Why is this statement NOT ready for design testing?",
      choices: [
        "It uses fewer than twenty words on the planning page",
        "It leaves out what color paint to put on the box lid",
        "It omits a user need, success criteria, and constraints",
      ],
      correct: 2,
    },
    reteach:
      "Use three quick questions to unpack any engineering request. Question 1—What is the obstacle? (Who is stuck and why?) Question 2—How will we test success? Those measurable 'must-do' checks are your criteria. Question 3—What are the limits we cannot cross? Caps on money, materials, space, or class sessions are your constraints. Putting those three boxes side by side on a brief or AAC board keeps every builder focused on the exact problem.",
    transfer: {
      setting: "Library book-return cart",
      prompt:
        "The school librarian says returned picture books slide off the angled cart shelf and fall onto the hallway floor, and the repair must cost under $15 while still fitting through a 75-centimeter doorway. Which pair separates a success criterion from a constraint?",
      choices: [
        "Criterion: keeps books from sliding off; Constraint: cost under $15 and width under 75 cm",
        "Criterion: cost under $15; Constraint: keeps books from sliding off",
        "Criterion: hallway floor is tiled; Constraint: picture books have shiny covers",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A play-space brief states: 'Kids using seated scooters cannot roll over the 6-centimeter curb beside the sand table. Build a ramp that stays steady under a 45-kilogram load without tipping, using only school wood scraps and costing $0.' Which summary accurately labels all three parts?",
      choices: [
        "Obstacle: costing $0; Criterion: 6 cm curb; Constraint: staying steady under 45 kg",
        "Obstacle: 6 cm curb blocks seated scooters; Criterion: steady under 45 kg; Constraint: wood scraps and $0 cost",
        "Obstacle: using wood scraps; Criterion: $0 budget; Constraint: seated scooters near the sand table",
      ],
      correct: 1,
      rubric: {
        what: "Stating a design problem by separating the user obstacle, measurable success criteria, and constraints on materials or cost",
        notYet:
          "Mixes up budget or material limits with success criteria, or leaves out the specific user obstacle from the problem brief.",
        partly:
          "Identifies the user obstacle and names one criterion or constraint, separating the remaining item after a category cue.",
        yes:
          "Independently states the user obstacle and accurately distinguishes measurable success criteria from material, budget, or session constraints via brief or AAC.",
      },
    },
  },

  "ngss.eng.3-5.ets1-2": {
    materials:
      "two prototype sketches for a fragile transit package, a side-by-side comparison matrix chart, and material-limit counters",
    teach:
      "Great engineers rarely fall in love with their very first idea—they brainstorm at least two genuinely different solutions and compare them side by side against the exact same yardsticks. Suppose you must ship a fragile plaster fossil inside a small box that survives a 1-meter drop, opens cleanly without tearing, and uses no more than 10 foam peanuts and 30 cm of tape. Putting Design A and Design B into one comparison chart lets you see objectively which solution meets every criterion and stays inside every constraint before you build.",
    guided: {
      prompt:
        "Your team brainstorms two packages to protect a model clay egg in transit, with a limit of 40 cm of tape and two criteria: (1) egg stays uncracked after a 1-meter drop, (2) lid opens cleanly. Design A uses 35 cm of tape and padded walls; Design B uses 65 cm of tape and double bubble wrap. Why must you check both against the same chart?",
      choices: [
        "To prove that whichever sketch was drawn first automatically wins",
        "To compare how each design meets the exact same criteria and material limit",
        "To add up both tape lengths so the team can spend 100 cm of tape",
      ],
      correct: 1,
      hint: "A comparison matrix shows whether a design satisfies every success measure AND respects the material cap.",
    },
    practice: {
      prompt:
        "Examine the comparison chart for shipping a model glass marble (limit: 8 craft sticks max; criteria: stops rolling and stays unbroken in a drop): Plan X uses 6 sticks, cushions on all sides, and holds the marble snug; Plan Y uses 10 sticks and cushions on all sides; Plan Z uses 5 sticks with open sides where the marble rolls out. Which plan best satisfies both criteria and the constraint?",
      choices: [
        "Plan Y because 10 sticks provide thicker walls",
        "Plan Z because it saves 3 sticks under the limit",
        "Plan X because it cushions, stops rolling, and uses 6 sticks",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each engineering design habit by whether it strengthens solution comparison or weakens it.",
      pairs: [
        ["Scoring Design A and Design B on identical criteria", "Strengthens comparison"],
        ["Changing the drop height halfway through scoring Design B", "Weakens comparison"],
        ["Checking material counts against the limit before building", "Strengthens comparison"],
        ["Picking a favorite color sketch without checking constraints", "Weakens comparison"],
      ],
    },
    check: {
      prompt:
        "During brainstorming for a spill-proof seed-cup carrier, a student draws two versions of the exact same cardboard tray, changing only whether the handle is blue or green. How can the team generate a stronger pair of solutions to compare?",
      choices: [
        "Create a second design with a different holding structure, such as snug cup rings",
        "Add a third tray sketch that changes the handle color to yellow",
        "Skip comparing designs and test only the green-handled tray",
      ],
      correct: 0,
    },
    reteach:
      "Think of comparing two designs like choosing a backpack for a rainy hike. You would not judge Backpack 1 only by its pockets and Backpack 2 only by its straps—you check BOTH backpacks against the same checklist: waterproof fabric, padded straps, and under $30. An engineering comparison chart works the same way: list the same criteria and constraints down the left side, score Design A and Design B honestly across the columns, and pick (or combine!) the features that pass every check.",
    transfer: {
      setting: "Designing a school garden bird feeder",
      prompt:
        "Students compare two weatherproof bird feeders (constraint: uses 1 recycled carton max; criteria: keeps seeds dry and lets small sparrows perch). Feeder 1 uses 1 carton with an overhanging roof flap and dowel perch; Feeder 2 uses 2 cartons glued together with a deeper tray. Which feeder fits the full brief?",
      choices: [
        "Feeder 2 because two cartons hold twice the seed",
        "Feeder 1 because it meets both rules in one carton",
        "Neither feeder because both use recycled cartons",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Transit-box brief: Protect a clay seashell in a 1-meter drop, keep package weight under 150 g, and use at most 1 cardboard tube and 20 cm of tape. Option 1: 1 tube, 18 cm tape, crinkled paper nest inside, 110 g total. Option 2: 2 tubes, 20 cm tape, foam padding, 140 g total. Option 3: 1 tube, 15 cm tape, bare seashell rattling loose, 85 g total. Which option is the strongest candidate to build and test?",
      choices: [
        "Option 2 because soft foam protects the shell using 2 tubes",
        "Option 3 because 85 g stays well under the weight limit",
        "Option 1 because it cushions the shell within all limits",
      ],
      correct: 2,
      rubric: {
        what: "Comparing two or more candidate solutions against identical success criteria and a shared material constraint",
        notYet:
          "Chooses a design that breaks the material constraint or ignores one of the required success criteria.",
        partly:
          "Compares two designs on one criterion and spots the constraint violation after being prompted to inspect the full chart.",
        yes:
          "Independently evaluates multiple distinct designs against the same success criteria and material limits using an annotated chart or AAC response.",
      },
    },
  },

  "ngss.eng.3-5.ets1-3.iterate": {
    materials:
      "two prototype bridge test logs, variable-control checklist cards, and redesign sketch templates",
    teach:
      "A prototype's first test is data, not a final grade—engineers run fair tests specifically to uncover failure points they can fix. In a fair test, you change only ONE design feature at a time while holding the span, test weights, and placement method identical. When you review two bridge test logs side by side, match your revision directly to the recorded failure point: if the paper deck split along its center crease, reinforce the center deck rather than randomly repainting the end ramps.",
    guided: {
      prompt:
        "Look at two bridge test records for a 25-centimeter span: Prototype 1 buckled sideways at the middle deck under 300 g; Prototype 2 tore at its left tape anchor under 250 g while its middle deck stayed straight. To improve Prototype 1 in one fair test, what single change should you make?",
      choices: [
        "Shorten the span to 15 cm and switch to lighter 100 g test weights",
        "Add extra tape to the left anchor and paint the right ramp blue",
        "Brace the middle deck with triangles under the same span and load",
      ],
      correct: 2,
      hint: "Target Prototype 1's recorded failure point—its buckling middle deck—and change only that single design variable.",
    },
    practice: {
      prompt:
        "After Prototype A's cardboard canopy leaked water along its taped center seam, a team widens the canopy, swaps cardboard for plastic sheeting, AND tilts the roof steeper all before Trial 2. Why is it hard for the team to know which change stopped the leak?",
      choices: [
        "They changed three variables at once instead of isolating one change",
        "Plastic sheeting can never be tested in a school classroom",
        "Engineers are only allowed to run one trial per prototype",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each recorded prototype failure point to the most targeted engineering revision.",
      pairs: [
        ["Bridge deck splits open at the center tape seam", "Add an overlapping bottom splint across the center seam"],
        ["Tower tips over whenever a gentle fan blows", "Widen and anchor the tower's bottom base footprint"],
        ["Paper-cup wheels wobble sideways off the axle", "Add tight cardboard spacer washers against each wheel hub"],
        ["Parachute canopy tangles in midair during drop", "Cut all four suspension strings to equal measured lengths"],
      ],
    },
    check: {
      prompt:
        "Two bridge test records are handed to your engineering group: Record 1 shows a flat strip bridge collapsed in the center at 150 g; Record 2 shows an accordion-folded bridge held 400 g until its left support block slipped outward. Which redesign tackles Record 2's specific weak point?",
      choices: [
        "Unfold the accordion deck back into a flat strip",
        "Brace or tape down the left support stop so it cannot slide outward",
        "Test the bridge with a 50-gram sponge instead of metal weights",
      ],
      correct: 1,
    },
    reteach:
      "Think of improving a prototype like tuning a bicycle with a squeaky rear brake. If you change the tires, oil the chain, raise the seat, and tighten the handlebars all at once, you have no clue which adjustment stopped the squeak! Engineers read the test log like a detective: spot the exact place the model bent, slipped, or tore, change ONLY one feature aimed directly at that weak spot, and rerun the exact same test to prove whether the change worked.",
    transfer: {
      setting: "Testing a solar oven lid",
      prompt:
        "In Trial 1, a class solar oven reaches 45 °C, and students notice warm air escaping through a 2-centimeter gap along the front hinge of the clear plastic lid. What single fair-test iteration should they try for Trial 2?",
      choices: [
        "Move the oven into the shade while adding two more mirrors",
        "Replace the thermometer with a ruler and skip measuring temperature",
        "Seal the 2-centimeter front lid gap with foil tape and retest in the same sunny spot",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review two bridge logs (same 30 cm span, 50 g steps): Bridge Alpha held 250 g before its right end slipped off the support block; Bridge Beta held 300 g before its unbraced middle folded downward. Which revision plan directly uses the evidence to improve Bridge Beta in a fair retest?",
      choices: [
        "Add a folded-cardboard rib under Bridge Beta's middle and retest across the same 30 cm span",
        "Shorten Bridge Beta's gap to 20 cm and add extra stickers along the ends",
        "Rebuild Bridge Beta with thinner paper and move the weights onto the support blocks",
      ],
      correct: 0,
      rubric: {
        what: "Selecting a single evidence-based design iteration tied to a recorded failure point while controlling test variables",
        notYet:
          "Suggests changing test conditions (span or weights), alters multiple unrelated parts at once, or ignores the logged weak point.",
        partly:
          "Identifies the recorded failure point from the bridge test logs and selects a targeted fix after a variable-control reminder.",
        yes:
          "Independently chooses one targeted revision directly addressing the logged failure point while holding span and load steps constant.",
      },
    },
  },

  // ─────────────────────────────── GRADE 4 ───────────────────────────────

  "aivo.engineering.4.build-lever-classes": {
    materials:
      "a 30-centimeter wooden ruler bar, a triangular fulcrum prism, a 200-gram hooked mass, a spring scale, and real-tool diagram cards (pry bar, wheelbarrow, tweezers)",
    teach:
      "Every lever has the exact same three ingredients—the pivot (fulcrum), the load, and the effort—yet rearranging which one sits in the middle builds three completely different lever classes. In a Class 1 lever, the pivot sits in the middle, just like a seesaw or a carpenter's pry bar. In a Class 2 lever, the load sits in the middle between the pivot and your lifting hand, like a garden wheelbarrow or nutcracker. In a Class 3 lever, your effort push or squeeze sits in the middle between the pivot and the load, like tweezers or kitchen tongs.",
    guided: {
      prompt:
        "You set a ruler bar on your desk with the triangular pivot at the left end, a 200-gram weight sitting in the center, and your spring scale lifting upward at the right tip. Which lever class did you just build?",
      choices: [
        "A Class 2 lever because the load rests in the middle",
        "A Class 1 lever because the ruler is made of wood",
        "A Class 3 lever because the spring scale pulls upward",
      ],
      correct: 0,
      hint: "Check which of the three parts—pivot, load, or effort—sits directly between the other two.",
    },
    practice: {
      prompt:
        "Examine a diagram of a garden wheelbarrow: the front wheel axle acts as the pivot, the heavy mulch load fills the middle tray, and the gardener lifts upward on the back handles. Which tabletop layout matches the wheelbarrow's lever class?",
      choices: [
        "Pivot in the center, load on the left tip, effort pressing down on the right tip",
        "Pivot at one end, load resting in the middle, effort lifting at the far end",
        "Pivot at one end, effort pushing in the middle, load hanging at the far end",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each real-world tool diagram to the lever class identified by its middle part.",
      pairs: [
        ["Carpenter's pry bar (pivot in middle)", "Class 1 lever"],
        ["Garden wheelbarrow (load in middle)", "Class 2 lever"],
        ["Fine-tip lab tweezers (effort in middle)", "Class 3 lever"],
        ["Hinged walnut cracker (load in middle)", "Class 2 lever"],
      ],
    },
    check: {
      prompt:
        "When you pinch a small bead with steel tweezers, the back joined tip acts as the pivot, your fingers squeeze near the middle, and the bead sits at the open front tips. Why are tweezers classified as a Class 3 lever?",
      choices: [
        "The pivot sits halfway between the bead and your fingers",
        "The bead rests between the joined end and your fingers",
        "Your finger effort acts in the middle between the pivot and the bead",
      ],
      correct: 2,
    },
    reteach:
      "Remember the three lever classes with one quick code: P-L-E for 1-2-3! Class 1 puts the Pivot in the middle (like scissors or a pry bar); Class 2 puts the Load in the middle (like a wheelbarrow or bottle opener); Class 3 puts the Effort in the middle (like tongs, a broom, or tweezers). Whenever you inspect an unfamiliar tool, find where it hinges (pivot), where your hand acts (effort), and where the object resists (load)—then simply name whichever part stands between the other two.",
    transfer: {
      setting: "Serving salad with hinged tongs",
      prompt:
        "At the lunch table, you pick up a dinner roll using hinged salad tongs: the metal hinge is at the back, your hand squeezes halfway down the arms, and the roll is gripped at the front tips. Which lever class are you using?",
      choices: [
        "Class 3 lever",
        "Class 1 lever",
        "Class 2 lever",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student builds three desk levers: Layout A has the pivot in the middle; Layout B has the load in the middle; Layout C has the effort in the middle. Which row matches Layouts A, B, and C to three real tools in that exact order?",
      choices: [
        "Layout A: tweezers; Layout B: pry bar; Layout C: wheelbarrow",
        "Layout A: pry bar; Layout B: wheelbarrow; Layout C: tweezers",
        "Layout A: wheelbarrow; Layout B: tweezers; Layout C: pry bar",
      ],
      correct: 1,
      rubric: {
        what: "Building all three lever classes by rearranging pivot, load, and effort and matching each class to real tools",
        notYet:
          "Sorts lever tools by size or material rather than identifying whether the pivot, load, or effort sits in the middle.",
        partly:
          "Matches two of the three lever layouts to real tools and identifies the third after naming the middle part aloud or via AAC.",
        yes:
          "Independently arranges pivot, load, and effort in the middle for Classes 1, 2, and 3 and matches each layout to tools sharing the same middle part.",
      },
    },
  },

  "aivo.engineering.4.compare-load-positions": {
    materials:
      "a symmetric 40-centimeter wooden strip bridge, two equal end support blocks, a fixed vertical millimeter ruler stand, and one 500-gram test weight",
    teach:
      "A bridge deck does not bend equally no matter where a truck drives across it—load position controls how much the span sags. Set a symmetric 40-centimeter wooden strip across two end supports, clamp a vertical millimeter ruler upright beside the deck, and record the unloaded beam height first. Move the exact same 500-gram weight to three marked stations: 8 cm from the left support, the 20 cm midpoint, and 8 cm from the right support. Comparing the vertical sag at all three spots reveals that symmetric beams bend the most right at the center midpoint, farthest from both supports.",
    guided: {
      prompt:
        "On a symmetric 40-centimeter beam resting on supports at 0 cm and 40 cm, you set a 500-gram mass at three test spots: 8 cm (near left support), 20 cm (midpoint), and 32 cm (near right support). Which spot produces the largest vertical sag?",
      choices: [
        "8 cm near the left support block",
        "20 cm at the exact center midpoint",
        "32 cm near the right support block",
      ],
      correct: 1,
      hint: "The beam bends farthest downward where the load sits farthest away from both solid end supports.",
    },
    practice: {
      prompt:
        "A team records vertical deflection on a symmetric 30-centimeter wooden bridge under one 400-gram weight: at 5 cm from the left support, sag = 2 mm; at 15 cm midpoint, sag = 9 mm; at 5 cm from the right support, sag = 2 mm. Why are the two near-support readings equal and much smaller than the center reading?",
      choices: [
        "The wooden ruler shrank by 7 mm when moved to the center",
        "The 400-gram weight loses mass whenever it sits near the ends",
        "Both ends sit equally close to a solid support that shares the downward load",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each symmetric bridge test position (on a 40 cm span) to the deflection result observed under the same test mass.",
      pairs: [
        ["Center midpoint (20 cm from both supports)", "Largest measured sag"],
        ["Near left support (6 cm from left block)", "Small sag matching right offset"],
        ["Near right support (6 cm from right block)", "Small sag matching left offset"],
        ["Directly over the solid support block (0 cm)", "Virtually zero beam sag"],
      ],
    },
    check: {
      prompt:
        "Why must the vertical measuring ruler stay clamped in a fixed stand while you measure beam sag at each load position?",
      choices: [
        "A fixed reference ruler lets you measure true downward drop without hand shift",
        "Clamping the ruler makes the wooden beam stiff enough not to bend",
        "A fixed ruler automatically converts grams directly into centimeters",
      ],
      correct: 0,
    },
    reteach:
      "Try pressing gently down on a plastic ruler bridged between two thick textbooks. Press right beside the left book—the ruler barely dips because the sturdy book underneath carries almost the entire push right away. Now press right beside the right book—again, barely a dip. Slide your finger straight to the exact center halfway between the books and press with the same gentle force—the whole strip curves noticeably downward! That center midpoint is always the spot of greatest deflection on a symmetric beam.",
    transfer: {
      setting: "Placing a heavy aquarium on a bench",
      prompt:
        "A wooden science bench is supported only by legs at its far left and far right ends. To cause the least downward sagging in the wooden top, where should the teacher place a heavy rock-collection crate?",
      choices: [
        "Centered right in the open middle of the bench span",
        "Positioned close to one of the outer end legs",
        "Balanced on a tall narrow block in the exact middle",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at three matched trials using a 500 g mass on a symmetric 36 cm beam (unloaded height = 100 mm): Position L (6 cm from left end) = 98 mm height; Position M (18 cm midpoint) = 91 mm height; Position R (6 cm from right end) = 98 mm height. Which position caused the largest sag and by how much?",
      choices: [
        "Position L caused the largest sag at 98 mm",
        "Positions L and R caused the largest sag at 2 mm each",
        "Position M caused the largest sag at 9 mm",
      ],
      correct: 2,
      rubric: {
        what: "Measuring symmetric beam deflection at midpoint and near-support offsets with a fixed ruler to find the largest sag",
        notYet:
          "Changes the mass between positions, holds the ruler loosely while measuring, or identifies a near-support offset as bending more than the midpoint.",
        partly:
          "Records beam heights at all three positions and identifies the midpoint as having the largest sag after computing the drop from unloaded height.",
        yes:
          "Independently measures vertical deflection from a fixed ruler at the midpoint and equal end offsets under the same mass and identifies maximum center sag.",
      },
    },
  },

  "aivo.engineering.4.compare-series-parallel": {
    materials:
      "one 1.5-volt battery holder, two matched low-voltage mini-bulbs in sockets, insulated alligator leads, and a power disconnect switch",
    teach:
      "Two bulbs can be wired to one battery in two very different architectures: series or parallel. In a series circuit, all parts sit in one single continuous loop, so the exact same electric current passes through Bulb 1 and then Bulb 2. In a parallel circuit, each bulb sits on its own separate branch connected across the battery terminals. Always disconnect power before unscrewing a bulb; when you remove one bulb and reconnect power, the single-loop series circuit goes completely dark, whereas the remaining branch in the parallel circuit stays lit!",
    guided: {
      prompt:
        "You wired Bulb 1 and Bulb 2 in a single continuous series loop with one battery, and both glow dimly. After disconnecting the battery, you unscrew Bulb 1 and then reconnect the battery. What happens to Bulb 2?",
      choices: [
        "Bulb 2 flashes bright blue and doubles in size",
        "Bulb 2 stays glowing at the exact same brightness",
        "Bulb 2 stays completely dark because the single loop is open",
      ],
      correct: 2,
      hint: "Trace the wire from the battery through Bulb 2—can current complete a full loop back to the battery across the empty Bulb 1 socket?",
    },
    practice: {
      prompt:
        "A partner builds a parallel circuit with two matched bulbs on separate branches wired across a 1.5-volt cell. With power disconnected, they remove Bulb 1 from Branch 1 and reconnect the cell. What happens to Bulb 2 on Branch 2?",
      choices: [
        "Bulb 2 continues glowing because Branch 2 still forms a closed loop",
        "Bulb 2 turns off immediately because one socket is empty",
        "Bulb 2 flickers off and on every time the empty socket is touched",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each circuit feature or test observation by whether it describes a series circuit or a parallel circuit.",
      pairs: [
        ["Removing Bulb 1 turns Bulb 2 off", "Series circuit"],
        ["Removing Bulb 1 leaves Bulb 2 glowing", "Parallel circuit"],
        ["One single path carries current through both lamps", "Series circuit"],
        ["Each lamp connects along its own independent branch", "Parallel circuit"],
      ],
    },
    check: {
      prompt:
        "Before unscrewing a miniature bulb to test how a series or parallel layout responds, what safety habit should every student follow first?",
      choices: [
        "Add a second battery so the open socket glows brighter",
        "Disconnect power from the battery holder before removing the bulb",
        "Wrap bare copper wire directly across both battery ends",
      ],
      correct: 1,
    },
    reteach:
      "Picture two ways roads can link a town to two parks. A series circuit is one single-lane highway running past Park A and then Park B—if a bridge washes out at Park A, traffic stops everywhere and nobody reaches Park B either. A parallel circuit gives Park A its own lane and Park B its own separate lane from town—closing Park A's lane leaves Park B's road wide open! That is why home lights are wired in parallel: one burned-out kitchen bulb never shuts off your bedroom lamp.",
    transfer: {
      setting: "Wiring classroom overhead lamps",
      prompt:
        "When one ceiling bulb burns out in the school library, all eleven other ceiling lights stay bright so students can keep reading. How are those library ceiling lights wired?",
      choices: [
        "In a single series loop where every bulb depends on the next",
        "Without any return wire going back to the power panel",
        "In parallel branches so one open socket does not break the other paths",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An engineer tests two unlabeled low-voltage boards, each holding two matched lamps. With power off, she removes Lamp A on both boards, then reconnects power: on Board 1, Lamp B stays dark; on Board 2, Lamp B glows brightly. Which identification matches her test evidence?",
      choices: [
        "Board 1 is a series circuit; Board 2 is a parallel circuit",
        "Board 1 is a parallel circuit; Board 2 is a series circuit",
        "Both boards are series circuits with one faulty battery",
      ],
      correct: 0,
      rubric: {
        what: "Building and comparing two-bulb series and parallel circuits by testing what happens when one bulb is safely removed",
        notYet:
          "Predicts both series and parallel circuits behave identically when one bulb is removed, or omits disconnecting power first.",
        partly:
          "Correctly predicts the bulb outcome for either series or parallel layouts and distinguishes both after tracing the closed loops on a diagram.",
        yes:
          "Independently builds or identifies single-path series and branch-path parallel layouts and explains why only parallel keeps the remaining bulb lit.",
      },
    },
  },

  "aivo.engineering.4.draw-then-build": {
    materials:
      "standard circuit symbol reference cards (cell, wire, lamp, open/closed switch), schematic graph paper, a 1.5-volt cell holder, mini-bulb, knife switch, and insulated leads",
    teach:
      "Engineers around the world share circuit designs without confusion by drawing schematics made of standard symbols instead of messy picture sketches. A straight line stands for a conducting wire; a long thin line beside a short thick line shows a battery cell's positive and negative terminals; a circle with an X inside marks a lamp; and a hinged bar between two dots represents a switch. Drawing one closed schematic loop first, wiring every physical lead to match each drawn connection, and testing both open and closed switch states proves your real build obeys the blueprint.",
    guided: {
      prompt:
        "You inspect a teammate's schematic diagram for a desk lamp circuit. It shows a long thin line next to a short thick line, connected by straight lines to a circle containing an X, and a hinged line lifting away from one of two dots. What do those three symbols represent?",
      choices: [
        "A battery cell, a lamp, and an open switch",
        "Two wooden levers, a wheel, and a closed door",
        "A rubber insulator, a spring scale, and a parallel branch",
      ],
      correct: 0,
      hint: "Match the two uneven parallel bars to the power cell, the circle with an X to the light, and the lifted bar to the switch.",
    },
    practice: {
      prompt:
        "Your schematic shows one loop connecting Cell (+) → Switch → Lamp → Cell (−). While inspecting a partner's physical wiring, you notice they clipped both lamp terminals directly to the cell and left the switch disconnected off to the side. What happens when they flip the switch open?",
      choices: [
        "The lamp turns off cleanly because the paper diagram included a switch",
        "The lamp stays lit because the physical wiring skipped the drawn switch path",
        "The battery switches off automatically whenever a switch sits nearby",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each standard circuit schematic symbol to the physical component it represents.",
      pairs: [
        ["Long thin bar paired with short thick bar", "Battery cell (+ and − terminals)"],
        ["Circle containing a crossed X", "Miniature lamp (bulb)"],
        ["Straight lines linking symbol ends", "Conducting wires"],
        ["Hinged line pivoting across two dots", "On/off switch"],
      ],
    },
    check: {
      prompt:
        "After wiring a low-voltage circuit from your schematic of a cell, lamp, and switch, how do you verify that your physical build matches the drawing completely?",
      choices: [
        "Check only whether the red wires match the length of your pencil marks",
        "Tape the knife switch lever closed so the miniature lamp stays glowing",
        "Check every wire against the drawing and test open and closed switch states",
      ],
      correct: 2,
    },
    reteach:
      "Think of a circuit schematic like a clean subway map: it does not worry about whether a wire curls across your desk—it shows the exact order of stations connected around the loop! Before grabbing alligator clips, trace your finger around the symbols: leave the long positive cell line, walk along the wire line into the switch, step out of the switch into the lamp circle, and ride the return line home to the short negative cell line. Build each wire in that exact order, then test open (off) and closed (on) to confirm the match.",
    transfer: {
      setting: "Assembling a model lighthouse beacon",
      prompt:
        "A museum kit includes a schematic showing a battery symbol linked in one loop to a switch symbol and a lamp symbol inside a cardboard lighthouse. Why did the kit designer include a symbol schematic instead of a blurry photo of tangled wires?",
      choices: [
        "Standard symbols show every exact electrical connection clearly without visual clutter",
        "Standard symbols make the real cardboard lighthouse shine twice as far",
        "Photos of wires cannot show the color of cardboard walls",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A schematic loop reads in order: Cell (+) → Switch (closed) → Lamp → Cell (−). Which wiring check confirms that a built low-voltage circuit faithfully matches this schematic?",
      choices: [
        "The lamp stays lit both when the switch lever is open and when closed",
        "One loop links cell, switch, and lamp so closing the switch lights it",
        "The cell leads bypass the lamp completely while the switch feels warm",
      ],
      correct: 1,
      rubric: {
        what: "Drawing a single-loop schematic with standard cell, wire, lamp, and switch symbols and verifying a matching low-voltage build",
        notYet:
          "Uses unlabeled picture scribbles instead of standard symbols, or wires components out of order so the switch does not control the lamp.",
        partly:
          "Draws standard cell, lamp, and switch symbols and aligns the physical wiring after checking one mismatched connection.",
        yes:
          "Independently draws a clean standard-symbol schematic, wires a matching low-voltage loop, and verifies both open and closed switch positions.",
      },
    },
  },

  "aivo.engineering.4.find-circuit-fault": {
    materials:
      "a non-working low-voltage lamp loop with one planted fault, verified known-good spare parts (cell, bulb, switch, two wires), and a single-swap troubleshooting log",
    teach:
      "When a real circuit refuses to light, skilled engineers never yank out every piece at once—they isolate the single faulty part systematically. Start with a set of verified known-good spares: one working cell, one working bulb, one working switch, and one working wire. Swap ONLY ONE suspected part in the broken circuit at a time, test the lamp, record the outcome in your troubleshooting log, and restore the original part if nothing changed. The exact single swap that turns the lamp back on proves which component held the break.",
    guided: {
      prompt:
        "Your simple battery-switch-bulb loop will not light even with the switch closed. You have a tray of known-good spare parts. What should you swap first to begin isolating the fault?",
      choices: [
        "Replace the battery, the bulb, and both wires together in one step",
        "Replace only one suspected part—such as the battery—test, and log the result",
        "Twist the plastic coating around the glass dome of the bulb",
      ],
      correct: 1,
      hint: "Changing just one component per trial tells you cleanly whether that exact component caused the open circuit.",
    },
    practice: {
      prompt:
        "Read Eli's single-swap troubleshooting log for a dark lamp circuit: Trial 1 — swapped battery with known-good battery (lamp stayed OFF, put original battery back); Trial 2 — swapped bulb with known-good bulb (lamp stayed OFF, put original bulb back); Trial 3 — swapped Wire B with known-good wire (lamp turned ON!). Which part had the hidden break?",
      choices: [
        "The original battery",
        "The original bulb",
        "The original Wire B",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each troubleshooting move by whether it follows single-variable fault isolation or hides the true fault.",
      pairs: [
        ["Swapping one part at a time with a verified spare", "Isolates the single fault"],
        ["Replacing battery, bulb, and switch all at once", "Hides which part failed"],
        ["Logging ON or OFF after each single-part swap", "Isolates the single fault"],
        ["Swapping in an untested spare taken from a scrap bin", "Hides which part failed"],
      ],
    },
    check: {
      prompt:
        "Suppose a student grabs an untested spare bulb from a random drawer, swaps it into a broken circuit, and the lamp stays dark. Why could the original bulb still be the broken part?",
      choices: [
        "The untested spare might be dead too, so only known-good spares give proof",
        "Swapping bulbs inside a plastic socket always drains fresh 1.5-volt cells",
        "A circuit with a broken wire can never be diagnosed using any spare bulb",
      ],
      correct: 0,
    },
    reteach:
      "Troubleshooting a dark circuit works just like checking why a garden hose stopped spraying. You test one suspect at a time: first check the faucet (battery), next check the nozzle (bulb), then check the hose sections (wires) and shutoff valve (switch). Keep a tiny three-column notebook—Part Swapped, Result (ON/OFF), Conclusion—and replace ONLY ONE suspect per row with a spare you already know works. The row where the lamp suddenly glows catches the hidden fault red-handed.",
    transfer: {
      setting: "Diagnosing a silent tabletop doorbell",
      prompt:
        "A classroom model doorbell (battery, push button, buzzer, two leads) stops buzzing. You swap in a verified battery (still silent), return the original battery, swap in a verified push button (buzzer rings clearly!). Which component needs replacement?",
      choices: [
        "The buzzer unit",
        "The original push button",
        "Both connecting wire leads",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Inspect this troubleshooting table for a four-part lamp circuit (one planted fault): Step 1, swap Cell → OFF; Step 2, swap Switch → OFF; Step 3, swap Lamp → ON; Step 4, not needed. Which statement summarizes the fault diagnosis accurately?",
      choices: [
        "Both the cell and the switch were broken, while the lamp was fine",
        "Wire A must be broken because the lamp stayed off during Steps 1 and 2",
        "The original lamp held the fault because replacing only the lamp restored the circuit",
      ],
      correct: 2,
      rubric: {
        what: "Isolating a single circuit fault by replacing one suspected component at a time with a known-good part and logging outcomes",
        notYet:
          "Replaces multiple components simultaneously or guesses the faulty part without checking recorded single-swap trials.",
        partly:
          "Follows single-part swaps with a checklist cue and identifies the faulty part once prompted to read the row where the lamp lit.",
        yes:
          "Independently logs single-component swaps using known-good spares and identifies the exact faulty part whose replacement restores the lamp.",
      },
    },
  },

  "aivo.engineering.4.halve-pull-pulley": {
    materials:
      "a sturdy overhead support bar with fixed anchor hook, one single movable pulley wheel, smooth braided cord, an 8 N hooked basket load, and a calibrated spring scale",
    teach:
      "A single fixed pulley only changes the direction you pull, so lifting an 8-newton basket still takes about 8 newtons of force. Rigging a single movable pulley changes the game: tie one end of the rope to a fixed overhead anchor, loop the rope underneath a movable pulley clipped directly to the basket, and pull upward on the free end with a spring scale. Because TWO vertical rope sections now hold up the basket together, each section shares half the weight—cutting the ideal lifting pull to one-half (4.0 N), while real readings sit slightly higher (like 4.3 N) due to pulley weight and axle friction.",
    guided: {
      prompt:
        "A weighted basket reads 8.0 N when lifted straight upward on a spring scale. You rig it on a single movable pulley supported by two vertical rope sections—one tied to the fixed overhead hook and one held by your spring scale. What is the ideal pulling force on the spring scale?",
      choices: [
        "16.0 N because two vertical rope sections double the load",
        "8.0 N because a moving pulley leaves the pull unchanged",
        "4.0 N because two vertical rope sections share the 8.0 N load",
      ],
      correct: 2,
      hint: "Count the two vertical strands holding up the movable pulley and divide the 8.0 N weight evenly between them.",
    },
    practice: {
      prompt:
        "Your lab team lifts a 6.0 N basket directly (reading 6.0 N) and then with a single movable pulley supported by two rope sections (reading 3.2 N). Why is the measured reading 3.2 N slightly higher than the ideal half of 3.0 N?",
      choices: [
        "Small axle friction and the pulley wheel's own weight add a tiny extra pull",
        "The fixed overhead anchor stopped sharing any of the basket's weight",
        "The spring scale always adds exactly 3.0 N to every pulley lift",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each pulley rigging detail to its mechanical effect on lifting a 10 N load.",
      pairs: [
        ["Direct vertical lift without pulleys", "Pull equals full 10 N load"],
        ["Single fixed overhead pulley (1 rope supporting load)", "Changes pull direction; pull stays near 10 N"],
        ["Single movable pulley (2 vertical rope sections)", "Ideally halves pull to 5 N"],
        ["Observed movable-pulley reading of 5.3 N", "Slightly above ideal half due to friction and wheel weight"],
      ],
    },
    check: {
      prompt:
        "A student ties the movable pulley rope to a fixed hook, passes it under the pulley carrying a 12 N crate, and measures a steady upward pull of 6.4 N. How does the observed ratio compare with the ideal one-half (0.50)?",
      choices: [
        "6.4 N is double the direct lift, so the pulley increased force needed",
        "6.4 N out of 12 N is about 0.53, closely matching the ideal 0.50 with slight friction",
        "6.4 N proves the fixed anchor hook carried zero newtons of load",
      ],
      correct: 1,
    },
    reteach:
      "Imagine carrying a heavy picnic cooler with a partner: if you lift the cooler alone, your arm holds all 10 newtons. When you and a friend each grab one handle, you only hold 5 newtons and your friend holds the other 5 newtons! A single movable pulley works the exact same way—the fixed overhead hook acts like your strong friend holding up half the basket on the left rope section, leaving your spring scale to pull only the other half on the right rope section.",
    transfer: {
      setting: "Hoisting a theater backdrop sandbag",
      prompt:
        "Stagehands need to raise a 20 N counterweight bag gently up to a storage hook using a single movable pulley anchored at one end to a sturdy beam. Roughly how much steady upward force will the stagehand pull on the free rope end?",
      choices: [
        "Close to 40 N because the beam pulls downward against the bag",
        "Close to 20 N because the beam carries none of the bag's weight",
        "Slightly more than 10 N because two vertical rope sections share the 20 N load",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare two fair trials for the same mass: Direct vertical lift = 10.0 N; Single movable pulley with two supporting rope sections = 5.2 N. Which engineering conclusion accurately interprets this ratio?",
      choices: [
        "The movable pulley cut the steady pull nearly in half (0.52 vs. ideal 0.50), with 0.2 N from wheel weight and friction",
        "The movable pulley worked improperly because any reading above 5.0 N breaks the law of pulleys",
        "The direct lift needed less force because it used fewer centimeters of braided cord",
      ],
      correct: 0,
      rubric: {
        what: "Rigging a single movable pulley with two supporting rope sections and comparing observed steady force ratio against the ideal one-half",
        notYet:
          "Predicts the movable pulley keeps force equal to a direct lift or doubles the pull required.",
        partly:
          "Records both spring-scale readings and identifies that the movable pulley lowers force, explaining the slight gap from ideal one-half with a cue.",
        yes:
          "Independently rigs or analyzes a two-strand movable pulley, compares steady pull to direct lift, and relates the measured ratio to the ideal one-half.",
      },
    },
  },

  "aivo.engineering.4.measure-bracing-gain": {
    materials:
      "two matched square craft-stick frames (one unbraced, one with a diagonal strut), corner brass fasteners, a desktop anchor clamp, a horizontal spring scale, and a deflection ruler",
    teach:
      "A four-sided square frame with pinned corners can rack sideways into a flat diamond under a surprisingly tiny push because its four corner angles can change without changing any stick length. Adding a single diagonal brace locks the square into two rigid triangles—and a triangle's shape cannot change unless a stick actually stretches or buckles! To measure that bracing gain fairly, clamp the bottom bar of two otherwise identical frames to the desk, pull sideways on the top corner with a spring scale, and compare how many newtons it takes to bend each frame to the exact same 2-centimeter sideways deflection.",
    guided: {
      prompt:
        "You anchor two matched square frames along their bottom edges—Frame A open and Frame B split into two triangles by one diagonal craft stick—and pull sideways at the top corner until each shifts 2 cm horizontally. Which frame requires the greater horizontal force?",
      choices: [
        "Frame B because the diagonal brace forms rigid triangles that resist sideways racking",
        "Frame A because open air inside a square pushes outward against sideways loads",
        "Both frames require identical force because their four outer sticks match",
      ],
      correct: 0,
      hint: "A diagonal strut locks corner angles into triangles that resist turning the square into a slanted parallelogram.",
    },
    practice: {
      prompt:
        "In a matched sideways deflection test, an unbraced square frame shifts 2 cm sideways under a 2.5 N pull, while an identical square frame with one diagonal brace takes 11.5 N to reach that exact same 2 cm deflection. How much extra horizontal load did the diagonal brace add?",
      choices: [
        "2.5 N extra horizontal load",
        "9.0 N extra horizontal load",
        "14.0 N extra horizontal load",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each structural frame test detail to whether it belongs to the controlled fair-test setup or the measured bracing outcome.",
      pairs: [
        ["Using identical stick lengths and corner pins on both frames", "Controlled fair-test setup"],
        ["Stopping both trials at the exact same 2 cm sideways shift", "Controlled fair-test setup"],
        ["Diagonal frame holding 9 N more horizontal pull than open frame", "Measured bracing outcome"],
        ["Open square tilting into a diamond under a gentle 2 N push", "Measured bracing outcome"],
      ],
    },
    check: {
      prompt:
        "Why does dividing a pinned square frame with a single diagonal strut stop it from leaning sideways easily?",
      choices: [
        "The diagonal stick doubles the mass of the desk clamp underneath",
        "Triangles automatically absorb horizontal pulls by turning into circles",
        "A triangle's corner angles are locked by its three fixed side lengths",
      ],
      correct: 2,
    },
    reteach:
      "Hold four straws linked with loose pins in a square and nudge the top corner gently—it folds right down into a flat pancake because nothing stops opposite corners from moving closer together or farther apart. Now pin just one fifth straw diagonally from the bottom-left corner to the top-right corner. That single diagonal straw turns your wobbly square into two locked triangles: to lean right, that diagonal would have to stretch longer; to lean left, it would have to crush shorter! That geometric lock is why bridges, tall radio towers, and wooden fence gates all use diagonal braces.",
    transfer: {
      setting: "Stabilizing a sagging wooden backyard gate",
      prompt:
        "A rectangular wooden garden gate keeps drooping down at its outer latch corner until it scrapes the gravel path. What single wooden board should the homeowner screw across the back of the rectangular frame to stop the sag?",
      choices: [
        "A diagonal wooden brace running corner to corner across the rectangle",
        "A short loose picket hanging vertically from the middle of the bottom rail",
        "A decorative square wooden block glued onto the latch handle",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Review this matched horizontal load log (target sideways deflection = 1.5 cm for both identical 20 cm frames): Unbraced Square = 3 N; Diagonal-Braced Square = 12 N. Which engineering report states the bracing gain accurately?",
      choices: [
        "Adding a diagonal brace cut the frame's stiffness by 9 N across the test",
        "Adding a diagonal brace increased horizontal resistance by 9 N (four times the unbraced load)",
        "Both frames performed identically because both eventually moved 1.5 cm sideways",
      ],
      correct: 1,
      rubric: {
        what: "Comparing matched open and diagonally braced square frames under incremental horizontal loads to measure bracing gain",
        notYet:
          "Tests unmatched frames, changes the target deflection between trials, or concludes that the diagonal brace adds no sideways resistance.",
        partly:
          "Measures horizontal force on both frames at the same deflection and states the braced frame held more, calculating the gain with a cue.",
        yes:
          "Independently tests matched unbraced and diagonally braced frames to equal sideways deflection and reports the measured force gain.",
      },
    },
  },

  "aivo.engineering.4.tallest-straw-tower": {
    materials:
      "20 drinking straws, 100 centimeters of measured masking tape, scissors, and a vertical meter stick on a flat desk",
    teach:
      "Engineering optimization means getting the highest performance while obeying strict material limits. In the freestanding straw-tower challenge, your design must stand on its own on the desk without touching any walls, using NO MORE than 20 straws and 100 centimeters of tape. Every straw is a trade-off: pouring 15 straws into a giant flat base leaves almost nothing to climb upward, while putting all 20 straws end to end creates a skinny pole that topples immediately. Checking both material limits first and then measuring upright height under the same desk setup identifies the true winning layout.",
    guided: {
      prompt:
        "Your team compares two freestanding tower layouts built under the strict 20-straw and 100-centimeter tape limit. Layout A stands 78 cm tall using 19 straws and 95 cm of tape. Layout B stands 92 cm tall using 22 straws and 98 cm of tape. Which layout wins the engineering challenge?",
      choices: [
        "Layout B because 92 cm stands 14 cm taller than Layout A",
        "Layout A because it stands freestanding within both limits",
        "Neither layout because Layout A left one unused straw behind",
      ],
      correct: 1,
      hint: "Always audit constraints before comparing heights—a build that breaks the straw cap cannot qualify.",
    },
    practice: {
      prompt:
        "During Prototype 1, a team uses 14 of their 20 straws in a heavy bottom box and reaches only 45 cm tall. For Prototype 2, how can they trade straws between the base and upper levels to gain standing height without tipping over?",
      choices: [
        "Remove the entire base and balance one single vertical straw on its tip",
        "Use all 100 cm of tape to fasten the top straw directly to the classroom ceiling",
        "Build a compact braced 3-straw triangular base so more straws build slender upper tiers",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each straw-tower entry by whether it passes all challenge constraints or violates a constraint.",
      pairs: [
        ["18 straws, 90 cm tape, stands upright on desk alone", "Passes all constraints"],
        ["20 straws, 115 cm tape, stands upright on desk alone", "Violates tape limit"],
        ["21 straws, 80 cm tape, stands upright on desk alone", "Violates straw limit"],
        ["19 straws, 95 cm tape, taped upright to a desktop textbook", "Violates freestanding rule"],
      ],
    },
    check: {
      prompt:
        "When comparing the standing height of Layout 1 and Layout 2 fairly, why must you measure both towers vertically from the flat desk to the highest unsupported point after stepping hands back?",
      choices: [
        "Measuring free upright height on the same flat desk checks true stability and fair height",
        "Holding the top straw upright during measurement proves how strong your fingers are",
        "Measuring along a tilted diagonal straw always gives a smaller height reading",
      ],
      correct: 0,
    },
    reteach:
      "Think of your 20 straws and 100 cm of tape like a strict building budget. Step 1 is always a quick audit: count every straw (<= 20), check total tape used (<= 100 cm), and confirm the tower stands freely with hands off. Step 2 is balancing the height-versus-stability trade-off: a compact triangular tripod base uses fewer straws than a chunky square base, freeing extra straws to taper upward cleanly like the Eiffel Tower.",
    transfer: {
      setting: "Evaluating radio-mast tower models",
      prompt:
        "A design contest requires freestanding cardboard antenna masts built from at most 12 strips and 60 cm of glue tape. Model X is 68 cm tall (12 strips, 55 cm tape, stands steadily); Model Y is 75 cm tall (12 strips, 58 cm tape, leans over unless propped by a ruler); Model Z is 64 cm tall (11 strips, 50 cm tape, stands steadily). Which model wins?",
      choices: [
        "Model Y because its total strip length reaches 75 cm",
        "Model X because it is the tallest stable mast within both material caps",
        "Model Z because it used the smallest number of cardboard strips",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Inspect three tower audits (limits: <= 20 straws, <= 100 cm tape, freestanding on desk): Tower 1 = 20 straws, 96 cm tape, 84 cm upright and steady; Tower 2 = 20 straws, 108 cm tape, 91 cm upright and steady; Tower 3 = 17 straws, 85 cm tape, 71 cm upright and steady. Which tower should the team select as the best compliant layout?",
      choices: [
        "Tower 2 because 91 cm is the tallest measurement on the ruler",
        "Tower 3 because saving 3 straws beats reaching extra upright height",
        "Tower 1 because it achieves the greatest stable height while obeying both material caps",
      ],
      correct: 2,
      rubric: {
        what: "Auditing straw-tower layouts against 20-straw, 100 cm tape, and freestanding limits to pick the tallest stable design",
        notYet:
          "Selects a tower that exceeds 20 straws, exceeds 100 cm of tape, or relies on external support to stay upright.",
        partly:
          "Measures upright height accurately and checks one material limit, verifying the second limit after a checklist cue.",
        yes:
          "Independently verifies <= 20 straws, <= 100 cm tape, and freestanding stability before selecting the tallest compliant tower layout.",
      },
    },
  },

  "aivo.engineering.4.wrap-ramp-screw": {
    materials:
      "paper right-triangle cutouts (steep and gentle slopes), bold felt markers, wooden pencils or dowels, masking tape, and metal screw-thread diagrams",
    teach:
      "At first glance, a twisting metal screw looks nothing like a straight wooden ramp—yet a simple paper model proves they are the exact same geometry! Cut a paper right triangle, trace its long slanted edge (the ramp slope) with a bold colored marker, tape the triangle's vertical edge tightly along a wooden dowel, and wind the paper smoothly around the dowel. That straight colored ramp edge winds upward into a continuous spiral helix that matches the raised ridges—called threads—wrapped around every bolt, wood screw, and jar lid.",
    guided: {
      prompt:
        "You color the slanted hypotenuse edge of a paper right triangle bright red, tape its vertical side along a round pencil, and roll the paper snugly around the pencil. What shape does the red sloped line form on the outside of the pencil?",
      choices: [
        "A single flat ring circling only the pencil eraser",
        "Straight vertical stripes running up and down the pencil",
        "A continuous rising spiral helix just like screw threads",
      ],
      correct: 2,
      hint: "Follow the red colored edge with your fingertip as you turn the wrapped pencil slowly around.",
    },
    practice: {
      prompt:
        "A student builds two paper-wrapped dowel models reaching the exact same vertical height (6 cm): Triangle A has a short, steep ramp (10 cm base), while Triangle B has a long, gentle ramp (20 cm base). When wrapped around matching dowels, how do Triangle B's spiral threads compare to Triangle A's?",
      choices: [
        "Triangle B forms more turns of closely spaced threads with a gentler climb",
        "Triangle B forms fewer turns with much steeper, wider-spaced threads",
        "Both triangles produce the exact same number of spiral turns around the dowel",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each feature of the wrapped paper-triangle model to the corresponding part on a real metal screw.",
      pairs: [
        ["Wooden dowel or pencil core", "Central cylindrical screw shaft"],
        ["Bold marked hypotenuse edge", "Raised spiral screw thread"],
        ["Vertical height of the paper triangle", "Total axial length of threaded section"],
        ["Gentle, longer paper triangle slope", "Closely spaced fine threads"],
      ],
    },
    check: {
      prompt:
        "Why does turning a fine-threaded wood screw (wrapped from a longer, gentler ramp) take less twisting effort per turn than turning a steep, coarse-threaded screw?",
      choices: [
        "Fine threads eliminate friction completely between metal and wood",
        "A gentler wrapped ramp spreads the climb over more turns and longer travel distance",
        "Fine threads weigh less than coarse threads, so wood pulls them inward automatically",
      ],
      correct: 1,
    },
    reteach:
      "Picture a winding mountain road spiraling smoothly around a tall cone-shaped hill so cars do not have to climb straight up a cliff. If you could unpeel that spiral road off the mountain and lay it flat on a table, it would simply be a long, straight inclined plane! Winding your marked paper right triangle around a pencil runs that movie in reverse: you start with a flat inclined plane and curl its colored slope into the continuous rising helix of a screw.",
    transfer: {
      setting: "Tightening a woodworking C-clamp",
      prompt:
        "A carpenter twists the handle of a metal C-clamp to press two glued oak boards tightly together, watching the threaded shaft advance slowly with every full turn. How does the screw thread multiply the carpenter's grip?",
      choices: [
        "By locking two diagonal triangles inside the steel handle bar",
        "By doubling the distance the oak boards move each half turn",
        "By wrapping a gentle inclined plane into strong clamping turns",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two paper triangles have the exact same 5 cm vertical height, and their sloped edges are highlighted in blue before wrapping around matching pencils: Model 1 wraps 3 full turns up the 5 cm height; Model 2 wraps 6 full turns up the 5 cm height. Which conclusion links the paper model to real screw geometry?",
      choices: [
        "Model 2 came from a longer, gentler paper ramp and models finer, closer-spaced screw threads",
        "Model 1 came from a longer, gentler paper ramp because fewer turns always mean gentler slopes",
        "Neither model represents a screw because paper ramps cannot spiral evenly around a cylinder",
      ],
      correct: 0,
      rubric: {
        what: "Demonstrating with a wrapped paper right triangle that a screw is an inclined plane wound into a spiral helix",
        notYet:
          "Wraps the flat bottom edge sideways without revealing a rising spiral, or describes a screw as unrelated to an inclined plane.",
        partly:
          "Wraps the marked paper triangle around a dowel to show the spiral helix and matches it to screw threads with a prompt about slope steepness.",
        yes:
          "Independently marks the sloped edge of a paper triangle, wraps its vertical edge along a dowel, and connects the resulting helix and thread spacing to real screw diagrams.",
      },
    },
  },

  // ─────────────────────────────── GRADE 5 ───────────────────────────────

  "aivo.engineering.5.build-compound-machine": {
    materials:
      "a wooden ramp board, a hinged Class 1 lever platform, a tabletop pulley stand with small basket, a 15-centimeter foam barrier wall, and a 100-gram wooden load block",
    teach:
      "A compound machine combines two or more simple machines into one coordinated system where the output of Stage 1 delivers the load directly into Stage 2's working zone. To lift a 100-gram wooden block cleanly over a 15-centimeter foam barrier, you might slide the block down a guided inclined plane onto the waiting platform of a Class 1 lever, then press the lever's far arm to raise the block above the wall—or roll it into a pulley basket and hoist it over. Tracing the load's exact handoff point between both stages lets engineers spot alignment gaps and tune each transition reliably.",
    guided: {
      prompt:
        "Your compound lifter uses an inclined plane (Stage 1) to slide a weighted puck into a hanging pulley basket (Stage 2) that hoists the puck over a 15-centimeter barrier. During Test 1, the puck slides off the ramp three centimeters to the left of the basket. What is the best targeted fix?",
      choices: [
        "Align the bottom ramp lip and add side guide rails aimed straight into the basket",
        "Remove the pulley basket and make the foam barrier twice as tall",
        "Switch the wooden puck for a sheet of paper and skip testing Stage 2",
      ],
      correct: 0,
      hint: "A compound machine works only when Stage 1 hands the load accurately into Stage 2's working position.",
    },
    practice: {
      prompt:
        "Inspect a two-stage tabletop lifter: Stage 1 is a wheel-and-axle cart rolling along a low ramp up onto a 6-centimeter ledge; Stage 2 is a Class 1 lever waiting on that ledge that lifts the cart 12 centimeters higher to clear a marked wall. Which sequence accurately traces the compound lift?",
      choices: [
        "Both stages roll sideways across the desk without changing height",
        "The ramp rolls the cart onto the lever, which lifts it over the wall",
        "The lever launches the ramp away before the wheeled cart begins moving",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each part of a ramp-and-pulley compound lifter to its role in moving a load over a barrier.",
      pairs: [
        ["Sloped guide ramp with side walls", "Stage 1: moves load into the pickup zone"],
        ["Hanging braided-cord pulley basket", "Stage 2: hoists load vertically over the barrier"],
        ["Aligned stop block at the ramp bottom", "Handoff interface linking Stage 1 to Stage 2"],
        ["15-centimeter marked foam barrier", "Target obstacle the load must clear cleanly"],
      ],
    },
    check: {
      prompt:
        "A student lays a ramp on the left side of the desk and sets up an unconnected pulley on the right side of the desk, then picks up the load by hand to carry it between them. Why is this setup NOT a true compound machine?",
      choices: [
        "Compound machines must contain at least four electric motors",
        "A ramp and a pulley can never sit on the same tabletop",
        "Stage 1 does not hand the load directly into Stage 2's working position",
      ],
      correct: 2,
    },
    reteach:
      "Think of a compound machine like a relay team passing a baton cleanly inside the handoff zone. Stage 1 might be a gentle inclined plane that brings your small load right onto a waiting lever pad or into a pulley cradle; Stage 2 takes over at that exact spot and hoists the load up and over the marked barrier. Before testing the full run, trace your finger along Stage 1's exit and Stage 2's entrance—smooth handoffs turn two ordinary simple machines into one capable multi-stage system.",
    transfer: {
      setting: "Loading grain onto a barn loft",
      prompt:
        "A small farm uses a motorized inclined conveyor belt to carry grain sacks from a wagon bed directly onto a rope-and-pulley lift platform that raises them over the upper loft railing. Why is this two-stage layout classified as a compound machine?",
      choices: [
        "An inclined belt hands sacks into a pulley lift to clear the railing",
        "Both machines are painted the same color and powered inside one barn",
        "Each grain sack is lifted by hand halfway up the conveyor belt",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Trace three tabletop prototypes built to move a 100 g block over a 15 cm barrier: Device A uses one tall vertical pulley alone; Device B uses a ramp that dumps the block cleanly onto a lever platform whose press clears the 15 cm wall; Device C uses a ramp that drops the block onto the desk beside an empty lever. Which prototype demonstrates a working compound machine?",
      choices: [
        "Device A because a single pulley counts as two machines",
        "Device B because Stage 1 hands the block directly to Stage 2 to clear the barrier",
        "Device C because two machines sit near each other even without a handoff",
      ],
      correct: 1,
      rubric: {
        what: "Combining two or more simple machines with a working handoff to lift a load over a marked barrier",
        notYet:
          "Uses only one simple machine or places two machines separately without transferring the load between stages.",
        partly:
          "Links two simple machines across a barrier and aligns the handoff zone after observing where the load misses Stage 2.",
        yes:
          "Independently designs or identifies a working two-stage compound device and traces how Stage 1 hands the load into Stage 2 to clear the barrier.",
      },
    },
  },

  "aivo.engineering.5.build-to-budget": {
    materials:
      "craft sticks, measured masking tape strips, a unit price list, a budget worksheet, a 25 cm bridge gap, and a 300-gram test mass",
    teach:
      "Real civil engineers never have unlimited money—every extra beam and fastener adds cost that must stay inside the project budget. Start from the listed unit prices—for example, $2 per craft stick and $1 per 10 centimeters of tape—and calculate the exact material total for each candidate bridge plan before buying supplies. If a strong plan comes out over budget, you must redesign intelligently: trim decorative or lightly loaded sticks while keeping core structural braces so your affordable build still carries the full test load.",
    guided: {
      prompt:
        "Your bridge budget is $30, with craft sticks priced at $2 each and tape priced at $1 per 10 cm strip. Plan A uses 12 sticks and 50 cm of tape; Plan B uses 14 sticks and 50 cm of tape. Which plan stays within the $30 budget?",
      choices: [
        "Plan B at $28 total",
        "Plan A at $29 total",
        "Both plans because tape is never counted in a bridge budget",
      ],
      correct: 1,
      hint: "Multiply stick count by $2, add $1 for every 10 cm of tape, and compare each total against $30.",
    },
    practice: {
      prompt:
        "Using a price list of $3 per craft stick and $2 per 10 cm strip of tape on a $40 budget, compare two bridge plans: Plan 1 needs 11 sticks and 40 cm of tape; Plan 2 needs 10 sticks and 40 cm of tape. What are their exact totals, and which plan is affordable?",
      choices: [
        "Plan 1 costs $35 and Plan 2 costs $42, so Plan 1 is affordable",
        "Both plans cost exactly $40, so both stay within budget",
        "Plan 1 costs $41 and Plan 2 costs $38, so only Plan 2 is affordable",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Using $2 per stick and $1 per 10 cm of tape on a $30 budget, sort each bridge bill of materials as Within Budget or Over Budget.",
      pairs: [
        ["12 sticks + 60 cm tape ($24 + $6 = $30)", "Within budget"],
        ["14 sticks + 40 cm tape ($28 + $4 = $32)", "Over budget"],
        ["11 sticks + 50 cm tape ($22 + $5 = $27)", "Within budget"],
        ["15 sticks + 30 cm tape ($30 + $3 = $33)", "Over budget"],
      ],
    },
    check: {
      prompt:
        "A team's truss bridge carries 400 g easily, yet its bill comes to $46 against a $40 cap (sticks cost $2 each, 10 cm tape costs $1). How should they revise the plan to save $6 without weakening the main load path?",
      choices: [
        "Remove 3 non-structural decorative railing sticks while preserving the main load-bearing triangles",
        "Cut 60 cm of tape off the critical center deck joints so the sticks sit loose",
        "Keep all $46 of supplies and hide 3 craft sticks underneath the catch tray",
      ],
      correct: 0,
    },
    reteach:
      "Treat a bridge budget like shopping for groceries with a fixed cash envelope. Write two lines for every plan: Line 1 = (Number of sticks) × (Price per stick); Line 2 = (Number of 10 cm tape strips) × (Price per strip); then add Line 1 + Line 2! Compare that total directly against your budget ceiling BEFORE building. If a strong plan runs $4 over budget, look for excess sticks carrying very little force—trimming waste keeps strength high and cost inside the cap.",
    transfer: {
      setting: "Budgeting a park boardwalk section",
      prompt:
        "A town trail crew has a $50 supply cap per footbridge panel, paying $5 per cedar plank and $2 per steel bolt. Design X uses 8 planks and 5 bolts; Design Y uses 9 planks and 4 bolts. Which panel design stays within the $50 limit?",
      choices: [
        "Design Y at $49 total",
        "Design X at $50 total",
        "Design Y at $53 total because extra wood always saves money",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Challenge rules: $2 per stick, $1 per 10 cm tape, $32 max budget, must carry 300 g across a 25 cm span. Bridge Alpha: 15 sticks + 40 cm tape, holds 350 g. Bridge Beta: 13 sticks + 50 cm tape, holds 300 g. Bridge Gamma: 10 sticks + 30 cm tape, collapses onto tray at 150 g. Which bridge satisfies both the budget and load criteria?",
      choices: [
        "Bridge Alpha ($34 total, holds 350 g)",
        "Bridge Gamma ($23 total, collapses at 150 g)",
        "Bridge Beta ($31 total, holds 300 g)",
      ],
      correct: 2,
      rubric: {
        what: "Calculating bridge material costs from a unit price list, selecting an affordable plan, and verifying it carries the target load",
        notYet:
          "Miscomputes stick or tape totals, chooses an over-budget plan, or selects a cheap plan that cannot carry the required test mass.",
        partly:
          "Totals costs accurately for two plans and picks the affordable design, checking the load criterion after a prompt.",
        yes:
          "Independently totals sticks and tape from the price list, chooses or revises a plan within budget, and confirms whether it supports the specified test mass.",
      },
    },
  },

  "aivo.engineering.5.compute-ramp-advantage": {
    materials:
      "a wooden ramp with metric ruler, a vertical shelf block, a 12 N hooked test load, a calibrated spring scale, and a two-column calculation table",
    teach:
      "Engineers predict a ramp's force reduction BEFORE touching the load by computing its Ideal Mechanical Advantage (IMA): divide the ramp's sloped length by its vertical rise (IMA = Length ÷ Rise). A 120-centimeter ramp climbing a 30-centimeter rise has an IMA of 120 ÷ 30 = 4, predicting that a 12-newton block would ideally need only 12 ÷ 4 = 3 newtons of uphill pull. Next, you check reality with a spring scale by computing Actual Mechanical Advantage (AMA = Load Weight ÷ Measured Steady Uphill Pull): if friction raises the measured pull to 4 newtons, AMA = 12 ÷ 4 = 3—slightly lower than the ideal 4 because sliding friction opposes motion.",
    guided: {
      prompt:
        "Before testing a wooden block, you measure a smooth ramp that is 100 centimeters long and climbs to a shelf 25 centimeters high. What is the ramp's Ideal Mechanical Advantage (Length ÷ Rise)?",
      choices: [
        "0.25",
        "75.0",
        "4.0",
      ],
      correct: 2,
      hint: "Divide the total sloped ramp length (100 cm) by the vertical height gained (25 cm).",
    },
    practice: {
      prompt:
        "A ramp is 90 centimeters long and rises 30 centimeters vertically (ideal advantage = 3.0). When your group pulls a 12 N wooden crate steadily up the ramp, the spring scale reads 5 N, giving a measured advantage of 12 ÷ 5 = 2.4. Why is the measured ratio (2.4) smaller than the ideal ratio (3.0)?",
      choices: [
        "Sliding friction between the crate and ramp board adds extra pulling resistance",
        "Dividing length by rise always ignores the crate's weight in newtons",
        "The wooden shelf shrank vertically while the crate moved upward",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each ramp measurement formula or number to what it represents in a mechanical-advantage check.",
      pairs: [
        ["Ramp length ÷ Vertical rise", "Ideal Mechanical Advantage (IMA)"],
        ["Load weight ÷ Measured uphill pull", "Actual Mechanical Advantage (AMA)"],
        ["120 cm length ÷ 30 cm rise = 4", "Predicted ideal force-reduction ratio"],
        ["Difference between IMA 4.0 and AMA 3.2", "Effect of real sliding friction"],
      ],
    },
    check: {
      prompt:
        "A student computes an ideal ramp advantage of 4 for an 80 cm ramp rising 20 cm, then measures an uphill pull of 6 N on a 12 N wooden sled. What is the ramp's measured (actual) mechanical advantage?",
      choices: [
        "0.5 (computed as 6 ÷ 12)",
        "2.0 (computed as 12 ÷ 6)",
        "6.0 (computed as 12 − 6)",
      ],
      correct: 1,
    },
    reteach:
      "Keep two crisp division ratios side by side on your lab card. Geometry prediction first: Ideal Advantage = Ramp Length ÷ Vertical Height (how many times longer the ramp is than the straight climb). Spring-scale test second: Actual Advantage = Load Weight ÷ Steady Uphill Pull (how many times smaller your real pull was than lifting straight up). Because real wood and plastic always create a bit of rubbing friction, your actual spring-scale ratio will sit cleanly below—never above—your ideal geometry prediction!",
    transfer: {
      setting: "Loading a heavy sound speaker into a van",
      prompt:
        "A school audio crew sets a 240-centimeter ramp up to a van floor 60 centimeters off the ground (IMA = 4) to roll up a 200 N wheeled speaker cabinet. What is the ideal uphill push, and what should they expect on a real spring-scale check?",
      choices: [
        "Ideal push is 800 N; real push drops to 750 N from wheel drag",
        "Ideal push is 60 N; real push drops to 20 N on smooth ramps",
        "Ideal push is 50 N; real push sits near 55 N from rolling drag",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A ramp measures 80 cm long with a 20 cm vertical rise. A 16 N weighted sled takes a steady 5 N pull up the ramp on a spring scale. Which pair gives the exact ideal advantage and measured advantage?",
      choices: [
        "Ideal advantage = 4.0; Measured advantage = 3.2",
        "Ideal advantage = 3.2; Measured advantage = 4.0",
        "Ideal advantage = 60; Measured advantage = 11",
      ],
      correct: 0,
      rubric: {
        what: "Computing ideal ramp mechanical advantage (length ÷ rise), actual advantage (weight ÷ pull), and comparing both ratios",
        notYet:
          "Subtracts ramp dimensions instead of dividing, inverts the division ratios, or predicts actual advantage higher than ideal advantage.",
        partly:
          "Computes ideal mechanical advantage accurately from length and rise and compares it with measured advantage after a cue about friction.",
        yes:
          "Independently computes both IMA = length ÷ rise and AMA = weight ÷ measured pull and explains why friction keeps AMA slightly below IMA.",
      },
    },
  },

  "aivo.engineering.5.graph-beam-sag": {
    materials:
      "a wooden test beam across fixed end supports, a clamped vertical millimeter ruler at the center mark, four equal 2 N slotted weights, and millimeter-vs.-newton coordinate graph paper",
    teach:
      "A single sag reading tells you only one snapshot, whereas graphing deflection across four increasing load steps reveals how a beam responds as forces grow. Start by reading the unloaded center height from a clamped vertical millimeter ruler—say, 100 mm above the desk. Hang four safe equal load steps at that fixed center mark (2 N, 4 N, 6 N, and 8 N), recording the loaded height each time, and subtract (Unloaded Height − Loaded Height) to get true deflection in millimeters. Plotting load in newtons along the horizontal x-axis and deflection in millimeters along the vertical y-axis turns raw numbers into a clear structural response curve.",
    guided: {
      prompt:
        "Your wooden beam's unloaded center sits at 120 mm on the clamped vertical ruler. After hanging a 6 N slotted weight at the center mark, the beam drops to 108 mm. What deflection value (in millimeters) should you plot for the 6 N load?",
      choices: [
        "12 mm",
        "108 mm",
        "114 mm",
      ],
      correct: 0,
      hint: "Deflection measures how far the beam sagged downward from its unloaded starting height: 120 mm minus 108 mm.",
    },
    practice: {
      prompt:
        "Look at four points plotted on a beam-response graph with Load (N) on the horizontal axis and Deflection (mm) on the vertical axis: (2 N, 4 mm), (4 N, 8 mm), (6 N, 12 mm), (8 N, 16 mm). What trend does this straight rising line show?",
      choices: [
        "The beam stopped sagging completely after 4 N",
        "Each 2 N increase in load adds a steady 4 mm of center deflection",
        "Adding heavier weights pushed the center of the beam 4 mm higher each step",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each step in graphing a beam's load-deflection curve to its correct graphing action.",
      pairs: [
        ["Horizontal x-axis label", "Applied load in newtons (N)"],
        ["Vertical y-axis label", "Center deflection in millimeters (mm)"],
        ["Unloaded height minus loaded height", "Formula for true beam sag"],
        ["Measuring at the exact same center mark every step", "Controlled fixed measurement point"],
      ],
    },
    check: {
      prompt:
        "Instead of subtracting from the 100 mm unloaded beam height, a student plots the raw ruler heights directly—(2 N, 97 mm), (4 N, 94 mm), (6 N, 91 mm), (8 N, 88 mm)—and labels the y-axis 'Deflection (mm).' What is inaccurate about that graph?",
      choices: [
        "Millimeters cannot be plotted alongside newtons on standard grid paper",
        "Four data points are too many to place onto one coordinate grid",
        "Raw heights show distance above the desk instead of sag (3, 6, 9, 12 mm)",
      ],
      correct: 2,
    },
    reteach:
      "Think of measuring how deep a trampoline dips when friends step onto the center. If the empty trampoline mat sits 100 cm off the grass and dips to 95 cm with one person, it did NOT dip 95 cm—it dipped 100 − 95 = 5 cm! Always build a three-column table before graphing: Column 1 = Load (N), Column 2 = Loaded Ruler Height (mm), Column 3 = Deflection = Unloaded − Loaded (mm). Then plot (Load, Deflection) starting from (0 N, 0 mm) so your graph cleanly rises as load increases.",
    transfer: {
      setting: "Testing a library shelf bracket",
      prompt:
        "Engineers test a shelf bracket across four safe load steps and plot (5 N, 3 mm), (10 N, 6 mm), (15 N, 9 mm), and (20 N, 12 mm). If the bracket continues bending steadily at this exact rate, what deflection should they predict at 25 N?",
      choices: [
        "15 mm",
        "12 mm",
        "25 mm",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A beam's unloaded center height is 90 mm. Loaded center heights at four safe steps are: 1 N → 88 mm; 2 N → 86 mm; 3 N → 84 mm; 4 N → 82 mm. Which list of (Load, Deflection) ordered pairs should be plotted on the graph?",
      choices: [
        "(1 N, 88 mm), (2 N, 86 mm), (3 N, 84 mm), (4 N, 82 mm)",
        "(1 N, 2 mm), (2 N, 4 mm), (3 N, 6 mm), (4 N, 8 mm)",
        "(2 N, 1 mm), (4 N, 2 mm), (6 N, 3 mm), (8 N, 4 mm)",
      ],
      correct: 1,
      rubric: {
        what: "Computing center beam deflection across four safe load steps and graphing deflection in millimeters against load in newtons",
        notYet:
          "Plots raw desk heights as deflection, swaps the load and deflection axes, or shifts the measuring point between trials.",
        partly:
          "Computes deflection by subtracting from unloaded height for most steps and plots the rising line with an axis-labeling cue.",
        yes:
          "Independently records unloaded and loaded heights across four equal safe load steps, computes deflection in mm, and graphs deflection against load in N.",
      },
    },
  },

  "aivo.engineering.5.rank-bridge-types": {
    materials:
      "beam, arch, and truss model bridges spanning an identical 30 cm gap, a digital gram scale, a guarded clear test box, equal 50-gram test weights, and a 1,000-gram safe test cap sign",
    teach:
      "A giant bulky bridge that holds 600 grams is not necessarily engineered better than a sleek lightweight bridge that holds 500 grams—structural engineers rank efficiency by strength per gram! Build beam, arch, and truss models across the exact same 30-centimeter span, weigh each bridge's own mass on a digital gram scale, and load each in guarded equal 50-gram steps behind a clear safety shield. Divide each model's greatest supported load by its own mass (g ÷ g); and whenever a sturdy bridge hits the 1,000-gram safe test cap without breaking, stop safely and label its score as a lower bound (at least 1,000 ÷ mass).",
    guided: {
      prompt:
        "Three bridges built for the same 30 cm span are weighed and tested behind the safety screen: Beam (20 g mass) held 240 g; Arch (30 g mass) held 750 g; Truss (25 g mass) held 900 g. Which ranking orders them from highest to lowest strength per gram?",
      choices: [
        "Beam (20 g), Truss (25 g), Arch (30 g)",
        "Truss (36 g/g), Arch (25 g/g), Beam (12 g/g)",
        "Arch (25 g/g), Beam (12 g/g), Truss (36 g/g)",
      ],
      correct: 1,
      hint: "Divide each bridge's maximum supported load by its own mass in grams before ranking them.",
    },
    practice: {
      prompt:
        "Two bridges cross the exact same 30 cm span: Heavy Beam weighs 40 g and supports 800 g before snapping; Light Arch weighs 20 g and supports 700 g before snapping. Which bridge achieved the higher strength-to-weight efficiency, and why?",
      choices: [
        "Heavy Beam because 800 g is 100 g more raw weight regardless of bridge mass",
        "Both tied because subtracting mass from load leaves roughly 700 g for each",
        "Light Arch because 700 ÷ 20 = 35 g per gram beats Heavy Beam's 800 ÷ 40 = 20 g per gram",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each bridge-comparison measurement or testing rule to its engineering meaning.",
      pairs: [
        ["Max supported load (g) ÷ Bridge mass (g)", "Strength-to-weight efficiency ratio"],
        ["Bridge holds 1,000 g safe cap without breaking", "Report ratio as a lower bound (≥ cap ÷ mass)"],
        ["Building beam, arch, and truss across identical 30 cm gaps", "Controlled span for fair comparison"],
        ["Loading equal 50 g steps inside a clear guarded box", "Safe, repeatable strength testing"],
      ],
    },
    check: {
      prompt:
        "During guarded equal-step loading with a 1,000-gram safe test cap, a 25-gram truss bridge holds the entire 1,000 grams cleanly with zero cracking or bending. How should the engineer report its strength per gram?",
      choices: [
        "As a lower bound of at least 40 g per gram (≥ 40 g/g) because testing stopped safely at the cap",
        "As an exact failure limit of 40 g per gram even though the bridge never broke",
        "As 0 g per gram because the bridge did not collapse during the session",
      ],
      correct: 0,
    },
    reteach:
      "Imagine two hikers carrying backpacks up a mountain: Hiker A weighs 40 kg and carries 20 kg (half their body weight), while Hiker B weighs 20 kg and carries 18 kg (nearly their full body weight!). Dividing load carried by bridge mass reveals who works hardest per gram of material. Always check three rules for a fair ranking: identical span length, weigh every bridge dry BEFORE testing, and whenever a bridge reaches the classroom's safe weight cap unbroken, write 'at least' (≥) so you report an honest lower bound instead of pretending you saw it break!",
    transfer: {
      setting: "Selecting model airplane wing ribs",
      prompt:
        "Model aircraft designers test two identical-span wing ribs up to a 1,200 g safe test cap: Solid Rib (mass 60 g) breaks at 900 g (15 g/g); Hollow Truss Rib (mass 30 g) carries the full 1,200 g cap unbroken. How should designers compare them?",
      choices: [
        "Solid Rib wins because 60 g of solid wood is twice as heavy",
        "Hollow Truss Rib wins with a lower bound of at least 40 g/g",
        "Both ribs tie because neither went past 1,200 g during testing",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Inspect guarded 30 cm span test data (safe test cap = 1,000 g): Beam = 25 g mass, broke at 300 g; Arch = 40 g mass, broke at 800 g; Truss = 20 g mass, held 1,000 g cap unbroken. Which summary calculates and ranks every bridge accurately?",
      choices: [
        "Arch (800 g) beats Beam (300 g), while Truss cannot be ranked until it breaks",
        "Beam = 275 g/g, Arch = 760 g/g, Truss = 980 g/g by subtracting bridge mass",
        "Truss (≥ 50 g/g lower bound) ranks first, Arch (20 g/g) second, and Beam (12 g/g) third",
      ],
      correct: 2,
      rubric: {
        what: "Comparing beam, arch, and truss bridges across an equal span by strength per gram and labeling cap-reaching results as lower bounds",
        notYet:
          "Ranks bridges purely by raw total load without dividing by bridge mass, or reports a safe-cap result as an exact breaking limit.",
        partly:
          "Computes load-per-gram ratios accurately for broken bridges and labels the cap-reaching model as a lower bound after a reminder.",
        yes:
          "Independently weighs equal-span beam, arch, and truss models, computes greatest supported load per gram, and honestly labels safe-cap results as lower bounds.",
      },
    },
  },

  "aivo.engineering.5.show-force-distance-trade": {
    materials:
      "a movable pulley rig with two supporting rope sections, a 12 N basket load, clip-on colored rope travel markers, two vertical meter sticks, and a spring scale",
    teach:
      "In engineering physics, simple machines never give you energy for free—they trade smaller pulling force for longer pulling distance! When you lift a 12-newton basket 20 centimeters straight up by hand, you pull with 12 newtons across 20 centimeters of rope. When you switch to a movable pulley supported by two vertical rope sections, cutting your steady pull nearly in half (about 6 newtons) requires pulling TWICE as much rope—40 centimeters—to raise the basket that exact same 20 centimeters! Marking both the basket's starting height and a tape flag on the pulled rope lets you measure that exact 2-to-1 trade directly.",
    guided: {
      prompt:
        "You clip a bright marker onto the free end of a two-strand movable pulley rope and lift the hanging basket steadily from 10 cm to 25 cm above the desk (a 15 cm vertical rise). How many centimeters of rope must pass upward through your hand?",
      choices: [
        "7.5 cm (half the basket's rise)",
        "15 cm (identical to the basket's rise)",
        "30 cm (twice the basket's rise)",
      ],
      correct: 2,
      hint: "Both vertical rope sections supporting the basket must shorten by 15 cm, so add both lengths together.",
    },
    practice: {
      prompt:
        "Compare raising an 8 N basket by 25 cm two ways: Direct vertical lift uses 8 N of force over 25 cm of rope travel; Two-strand movable pulley uses about 4.2 N of force. How much rope travels through your hand during the movable-pulley lift?",
      choices: [
        "50 cm of rope travel—trading twice the distance for roughly half the pull",
        "12.5 cm of rope travel—cutting both force and distance in half",
        "25 cm of rope travel—cutting force without changing distance at all",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each pulley lift comparison (raising a 10 N load by 20 cm) to the correct force or distance measurement.",
      pairs: [
        ["Direct vertical lift: rope pulled", "20 cm (1× basket height gained)"],
        ["Two-strand movable pulley: rope pulled", "40 cm (2× basket height gained)"],
        ["Direct vertical lift: steady force", "10 N (full load weight)"],
        ["Two-strand movable pulley: steady ideal force", "5 N (half load weight)"],
      ],
    },
    check: {
      prompt:
        "Why does raising a movable-pulley basket by 10 centimeters ALWAYS require pulling 20 centimeters of cord at the free end?",
      choices: [
        "Braided nylon rope stretches to twice its length whenever weighted",
        "Both supporting rope strands shorten by 10 cm each, totaling 20 cm",
        "The spring scale hooks take up 10 extra centimeters of desk space",
      ],
      correct: 1,
    },
    reteach:
      "Picture a U-shaped jump rope hanging under a heavy bucket: one side is tied to a ceiling hook, and you hold the other side. To raise the bottom of that U-shape—the bucket—up by 10 centimeters, BOTH the left leg and the right leg of the U have to get 10 centimeters shorter! Since the left leg is tied still, all 10 + 10 = 20 centimeters of extra slack come straight into your pulling hand. Smaller force, double the rope distance: that is the golden force-distance trade of every mechanical-advantage machine.",
    transfer: {
      setting: "Operating a garage engine hoist",
      prompt:
        "A small-engine mechanic pulls 120 centimeters of chain through a two-supporting-strand movable pulley hoist to lift a heavy mower motor comfortably out of its frame. How many centimeters higher did the motor actually rise?",
      choices: [
        "240 cm higher",
        "120 cm higher",
        "60 cm higher",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review two recorded lifts raising a 12 N basket 20 cm upward: Direct lift = 12.0 N steady pull, 20 cm rope travel; Two-strand movable pulley = 6.2 N steady pull, 40 cm rope travel. Which explanation accurately captures the force-distance trade?",
      choices: [
        "The movable pulley cut steady force nearly in half in exchange for pulling double the rope distance",
        "The movable pulley saved both pulling force and total rope distance compared with a direct lift",
        "The direct lift proved more efficient because pulling 40 cm of rope doubled the basket's weight",
      ],
      correct: 0,
      rubric: {
        what: "Measuring rope travel versus height gained in a two-strand pulley system and comparing with a direct lift to demonstrate the force-distance trade",
        notYet:
          "Predicts that a movable pulley reduces both pulling force and rope distance, or ignores basket rise when measuring rope travel.",
        partly:
          "Measures both rope travel and basket height accurately and notes the longer rope pull, linking it to the halved force with a cue.",
        yes:
          "Independently tracks rope travel and height gained across direct and two-strand pulley lifts and explains the 2-to-1 force-distance trade.",
      },
    },
  },

  "aivo.engineering.5.test-polarity": {
    materials:
      "a teacher-approved current-limited battery holder, a small DC hobby motor with paper direction flag, a polarized piezo buzzer, a miniature filament bulb, reversible clip leads, and a polarity trial chart",
    teach:
      "Not every electrical component behaves the same when you flip the battery around—some parts care deeply about polarity (which way current flows)! Before swapping positive (+) and negative (−) leads on any circuit, ALWAYS disconnect the current-limited power supply first, and simulate reverse polarity instead of wiring it physically if a component's label warns against reverse voltage. Testing teacher-approved parts one at a time reveals three distinct behaviors: an incandescent filament bulb glows identically both ways, a small DC motor reverses its spin direction, and a polarized buzzer sounds in only one orientation and stays silent when reversed.",
    guided: {
      prompt:
        "You test a small teacher-approved DC motor with a paper arrow taped to its shaft in a current-limited loop, and it spins clockwise. After disconnecting the power supply, you swap the positive and negative battery leads and reconnect power. What happens to the paper arrow?",
      choices: [
        "The motor shaft spins counterclockwise in the opposite direction",
        "The motor melts its paper arrow and stops spinning permanently",
        "The motor keeps spinning clockwise at the exact same speed",
      ],
      correct: 0,
      hint: "A DC motor's magnetic push flips whenever current enters through the opposite terminal.",
    },
    practice: {
      prompt:
        "A student tests three teacher-approved parts in separate current-limited loops, disconnecting power before reversing battery leads each time: Part 1 glows the same either way; Part 2 chirps loudly forward and stays silent reversed; Part 3 spins right forward and spins left reversed. Which parts care about polarity?",
      choices: [
        "Only Part 1 (the filament lamp)",
        "Part 2 (polarized buzzer) and Part 3 (DC motor)",
        "None of the three parts because batteries push equally in all directions",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each low-voltage circuit component to how it responds when battery polarity is safely reversed.",
      pairs: [
        ["Miniature incandescent filament bulb", "Glows identically in both lead directions"],
        ["Small DC hobby motor with flag", "Reverses shaft spin direction"],
        ["Polarized piezoelectric buzzer", "Sounds in one orientation; silent when reversed"],
        ["Part rated 'no reverse voltage' on label", "Simulate reversal safely instead of wiring backward"],
      ],
    },
    check: {
      prompt:
        "Why must you disconnect the power supply BEFORE swapping leads—and simulate reversal if a component cannot safely accept reverse polarity?",
      choices: [
        "Disconnecting power turns red and black copper leads into insulators",
        "Leaving power on causes filament bulbs to spin backward like DC motors",
        "Power-off prevents shorts, and simulation protects polarity-sensitive parts",
      ],
      correct: 2,
    },
    reteach:
      "Think of electrical components like three kinds of doors. A plain miniature filament bulb is a swinging café door—pushing through from either side heats the wire and makes it glow the same. A DC motor is a revolving paddlewheel—pushing water from the opposite side turns the wheel cleanly in reverse! A polarized buzzer or LED is a one-way turnstile—it works smoothly in the forward direction marked (+) to (−), and blocks action in reverse. Always switch power OFF before swapping leads, and log every safe trial with arrows or AAC symbols.",
    transfer: {
      setting: "Designing a reversible model drawbridge",
      prompt:
        "Your fifth-grade engineering team wires a small DC motor to raise and lower a cardboard drawbridge using a low-voltage battery pack. How can the operator make the exact same motor raise the bridge up and later lower it back down?",
      choices: [
        "Use a reversing switch (after stopping power) to flip battery polarity to the motor leads",
        "Replace the DC motor with an incandescent mini-bulb between lifts",
        "Keep battery polarity identical and add a buzzer onto the drawbridge deck",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Inspect this polarity test table (power disconnected before every lead swap): Component X → Forward: ON (chirps), Reversed: OFF (silent); Component Y → Forward: Clockwise arrow, Reversed: Counterclockwise arrow; Component Z → Forward: Glows steady, Reversed: Glows steady. Which row identifies X, Y, and Z accurately?",
      choices: [
        "X = Filament bulb; Y = Polarized buzzer; Z = DC motor",
        "X = Polarized buzzer; Y = DC motor; Z = Filament bulb",
        "X = DC motor; Y = Filament bulb; Z = Polarized buzzer",
      ],
      correct: 1,
      rubric: {
        what: "Safely testing and comparing how motors, buzzers, and filament bulbs respond when current-limited battery polarity is reversed",
        notYet:
          "Swaps leads while power stays connected or predicts that motors, buzzers, and bulbs all behave identically under reverse polarity.",
        partly:
          "Disconnects power safely before lead swaps and identifies one polarity-sensitive part, classifying the full table after a diagram cue.",
        yes:
          "Independently follows power-off and simulation safety rules and accurately compares non-polarized, reversible-direction, and one-way components via diagrams or AAC.",
      },
    },
  },

  "aivo.engineering.5.wind-electromagnet": {
    materials:
      "adult supervision, two matching iron nails, insulated copper magnet wire, a safe current-limited battery holder with momentary switch, matching steel paperclips, and a pickup tally sheet",
    teach:
      "Wrapping insulated copper wire around an iron nail and sending a safe, brief electric current through the coil turns the nail into an electromagnet—a magnet you can switch on and off! With adult guidance, wind two coils with different turn counts on matching iron nails—for example, 20 neat turns on Nail A and 40 neat turns on Nail B—while keeping the exact same safe current, core material, and matching steel paperclips. Testing each coil briefly (and disconnecting between trials so the cell stays cool) proves that increasing coil turns strengthens the magnetic field and lifts noticeably more paperclips.",
    guided: {
      prompt:
        "With adult guidance, you wind 20 neat turns of insulated wire on Iron Nail A and 40 neat turns on an identical Iron Nail B, then test both briefly with the exact same safe battery current over a pile of matching steel paperclips. Which coil should lift more paperclips?",
      choices: [
        "Nail A (20 turns) because shorter wire always builds stronger magnetism",
        "Nail B (40 turns) because more current-carrying loops around the core strengthen the magnetic field",
        "Both nails lift zero clips unless the wire insulation is scraped bare along the entire coil",
      ],
      correct: 1,
      hint: "Each extra insulated wrap around the iron core adds another loop boosting the magnetic field.",
    },
    practice: {
      prompt:
        "A team wants a fair test of how coil turn count affects electromagnet pickup strength. They wind 15 turns around a small iron nail using one battery and 30 turns around a thick wooden pencil using two batteries. Why is their test NOT fair?",
      choices: [
        "Steel paperclips cannot be tallied on a written data sheet",
        "Only 100-turn coils can produce any magnetism around iron",
        "They changed core material and battery power at the same time as coil turns",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each electromagnet lab procedure by whether it protects safety and fair testing or causes an unsafe or unfair trial.",
      pairs: [
        ["Using insulated wire and brief disconnected trials under adult guidance", "Safe and fair practice"],
        ["Holding iron core, battery current, and paperclip size constant", "Safe and fair practice"],
        ["Leaving the coil connected continuously until the wire gets hot", "Unsafe or unfair practice"],
        ["Testing 20 turns with one battery and 40 turns with three batteries", "Unsafe or unfair practice"],
      ],
    },
    check: {
      prompt:
        "Why must electromagnet coils be wound with insulated (coated) copper wire rather than bare uninsulated copper wire wrapped directly against an iron nail?",
      choices: [
        "Insulation keeps current spiraling around each loop instead of shorting through the nail",
        "Plastic or enamel wire coating is magnetic and attracts paperclips all by itself",
        "Bare copper wire cannot conduct electricity inside any low-voltage battery loop",
      ],
      correct: 0,
    },
    reteach:
      "Think of each insulated loop around the iron nail like one teammate helping push a heavy sled. With 20 loops pushing together under the same safe battery current, the magnetic field is strong enough to pick up maybe 5 matching paperclips. Doubling to 40 neat loops on an identical nail with the exact same safe current puts twice as many loops boosting that iron core, so the pickup tally climbs noticeably—and the instant you release the momentary switch, the current stops and the paperclips drop cleanly back into the tray!",
    transfer: {
      setting: "Sorting steel cans at a recycling center",
      prompt:
        "A recycling yard crane hangs a large electromagnet over a conveyor belt to lift steel food cans off the belt and drop them neatly into a steel-only hopper. How does the crane operator release the lifted steel cans once the crane swings over the hopper?",
      choices: [
        "By adding more steel cans onto the electromagnet coil",
        "By opening the switch to shut off electric current to the coil",
        "By painting the electromagnet core with thicker insulation",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review this controlled electromagnet tally (matching iron cores, same safe current, brief trials, matching steel clips): Coil 1 (15 turns) lifted 4, 5, and 4 clips; Coil 2 (30 turns) lifted 9, 10, and 9 clips; Coil 3 (45 turns) lifted 14, 15, and 14 clips. Which engineering conclusion matches the data?",
      choices: [
        "Coil turns had no measurable effect because every coil picked up steel clips",
        "Decreasing coil turns from 45 to 15 tripled the electromagnet's pickup strength",
        "Adding coil turns at constant safe current steadily raised pickup strength",
      ],
      correct: 2,
      rubric: {
        what: "Testing how coil turn count affects electromagnet pickup strength while keeping iron core, safe current, and paperclips constant",
        notYet:
          "Varies core type or current between coils, leaves the coil connected continuously, or predicts fewer turns lift more clips.",
        partly:
          "Tallies paperclips lifted across two turn counts with adult safety supervision and identifies the stronger coil after reviewing controlled variables.",
        yes:
          "Independently controls core, current, and clip type during brief supervised trials and connects higher coil turn count to greater pickup tally.",
      },
    },
  },

  "aivo.engineering.5.wire-quiz-board": {
    materials:
      "a stiff cardboard quiz panel, brass contact fasteners, insulated hookup wires, masking tape for back-side insulation, and a 1.5-volt battery-and-bulb probe tester",
    teach:
      "A battery-powered quiz board—or a tabletop door alarm—uses a hidden contact pair as a smart electrical signal! Start by drawing a clean low-voltage schematic showing two left-side question contacts (Q1, Q2) and two right-side answer contacts (A1, A2), with hidden insulated back-side wires connecting ONLY each true matching pair (such as Q1 wired to A2, and Q2 wired to A1). When a player touches the two open probes of a battery-and-bulb tester to a true matching pair, the hidden wire completes the circuit loop and the lamp glows; touching any distractor pair leaves the loop open so the lamp stays off.",
    guided: {
      prompt:
        "Behind your cardboard quiz board, hidden Wire 1 connects Question 1 (Q1) to Answer 2 (A2), and hidden Wire 2 connects Question 2 (Q2) to Answer 1 (A1). When a partner touches the tester probes to Q1 and A1, what should the signal lamp do?",
      choices: [
        "Glow twice as bright because both contacts sit in the top row",
        "Flicker on and off until both hidden wires touch each other",
        "Stay completely off because no hidden wire closes a loop between Q1 and A1",
      ],
      correct: 2,
      hint: "Trace from Probe 1 at Q1 along its hidden wire—does that wire lead to A1 where Probe 2 is touching?",
    },
    practice: {
      prompt:
        "During checkout of a two-question quiz board (intended pairs: Q1–A2 and Q2–A1), the student notices the signal lamp lights up for Q1–A2, Q2–A1, AND the distractor pair Q1–A1! Inspecting the cardboard back, what wiring mistake most likely caused the distractor pair to glow?",
      choices: [
        "Bare metal parts of the two hidden wires are accidentally touching each other in the back",
        "The cardboard front panel was labeled with blue ink instead of black ink",
        "The 1.5-volt battery holder was placed on the right side of the desk",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "On a quiz board wired so Q1 connects to A2 and Q2 connects to A1 (with no crossed bare wires), sort each probe test pair by its lamp result.",
      pairs: [
        ["Probes touching Q1 and A2", "Lamp lights (intended match)"],
        ["Probes touching Q1 and A1", "Lamp stays off (distractor pair)"],
        ["Probes touching Q2 and A1", "Lamp lights (intended match)"],
        ["Probes touching Q2 and A2", "Lamp stays off (distractor pair)"],
      ],
    },
    check: {
      prompt:
        "Why do engineers cover the brass fastener prongs on the back of a cardboard quiz board with masking tape after hooking up each hidden insulated wire?",
      choices: [
        "Masking tape conducts extra electricity between nearby questions",
        "Tape insulates each prong so separate paths cannot short together",
        "Tape makes the miniature bulb shine green for correct matches",
      ],
      correct: 1,
    },
    reteach:
      "Imagine your two handheld tester probes as two ends of a jump rope that needs a hidden bridge behind the cardboard to complete the circle. Every correct match (like Q1 ↔ A2) has its own private, taped-off insulated wire bridging those two brass brads behind the board. When the probes land on that matching pair, current walks right across the hidden bridge and switches the signal light ON. When the probes land on a distractor pair (like Q1 ↔ A1), the two probes sit on separate islands with no bridge between them, so the light stays honestly OFF!",
    transfer: {
      setting: "Building a classroom cabinet door alarm",
      prompt:
        "Using the same contact-signal design, students tape one aluminum-foil pad to a supply-cabinet door edge and a second foil pad to the cabinet frame, wired into a low-voltage battery-and-lamp loop. When the cabinet door closes tightly so both foil pads press together, what happens?",
      choices: [
        "The foil pads insulate the frame so the battery turns itself off",
        "The signal lamp lights only when the two foil pads sit five centimeters apart",
        "The touching foil pads close the contact loop and light the signal lamp",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student sketches a low-voltage schematic for a two-path quiz board with intended matches Q1–A2 and Q2–A1, then builds and tests all four combinations. Which test table verifies that the finished quiz board works cleanly?",
      choices: [
        "Q1–A2: ON; Q2–A1: ON; Q1–A1: OFF; Q2–A2: OFF",
        "Q1–A2: ON; Q2–A1: ON; Q1–A1: ON; Q2–A2: ON",
        "Q1–A2: OFF; Q2–A1: OFF; Q1–A1: ON; Q2–A2: ON",
      ],
      correct: 0,
      rubric: {
        what: "Designing and wiring a low-voltage contact signal board from a schematic so intended pairs light the lamp and distractor pairs stay off",
        notYet:
          "Leaves hidden paths touching so distractor pairs also light the lamp, or wires contacts so intended matching pairs remain dark.",
        partly:
          "Wires one intended pair cleanly and isolates a cross-connection on the distractor pair after testing all combinations.",
        yes:
          "Independently follows a learner-made schematic to wire isolated contact paths whose signal lamp lights for every intended match and stays off for every distractor pair.",
      },
    },
  },
};
