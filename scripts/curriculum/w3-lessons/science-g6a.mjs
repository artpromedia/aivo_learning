/**
 * K12-9 Wave 3 authored skill-lesson source: Science Grade 6 (Part A)
 * (`science-g6a`, 29 Grade 6 skills).
 *
 * Middle-school NGSS MS inquiry lessons for Spark covering Grade 6 science
 * practices (data computation, system modeling, measurable questions),
 * Earth and space science (gravity in solar system & galaxies, planetary
 * scale properties, geologic strata, rock/material cycling, geoscience
 * scales, plate motion evidence, water cycle, air masses & weather fronts,
 * global circulation & climate, uneven resource distribution, natural hazard
 * forecasting, human impact mitigation, population & consumption pressure,
 * and questioning warming evidence), engineering design (MS-ETS1-1 through
 * MS-ETS1-4), and life science foundations (cells, organelles, body systems,
 * reproductive structures/behaviors, genetic & environmental growth factors,
 * photosynthesis, food-molecule rearrangement, and sensory pathways).
 */

export const lessons = {
  // =========================================================================
  // GRADE 6 SCIENCE — SCIENCE PRACTICES (3 skills)
  // =========================================================================

  "aivo.science.6.compute-from-data": {
    materials: "spreadsheet data tables, metric graduated cylinders, and rate-calculation reference cards",
    stimulus:
      "School Rain-Garden Soil Infiltration Table (600 mL water poured onto each plot)\nSandy Loam Plot: Trial 1 = 3.8 min | Trial 2 = 4.2 min | Trial 3 = 4.0 min (Mean time: 4.0 min)\nCompost Mix Plot: Trial 1 = 5.5 min | Trial 2 = 6.5 min | Trial 3 = 6.0 min (Mean time: 6.0 min)\nCompacted Clay Plot: Trial 1 = 14.5 min | Trial 2 = 15.5 min | Trial 3 = 15.0 min (Mean time: 15.0 min)",
    teach:
      "Raw measurements scribbled during a lab rarely answer an investigation question until you organize them into labeled rows and columns and calculate the exact summary value your question demands. A total adds measurements across time or categories, a difference subtracts two groups to measure how much bigger or smaller one result is, and a rate divides one quantity by another, such as milliliters per minute. In the School Rain-Garden table, each soil plot absorbed 600 mL across three repeated trials. Averaging the three trial times for Sandy Loam gives 4.0 minutes, and dividing 600 mL by 4.0 minutes produces a drainage rate of 150 mL/min, which lets you compare soil plots cleanly.",
    guided: {
      prompt:
        "Using the School Rain-Garden Soil Infiltration Table, what is the mean water drainage rate for the Compost Mix Plot after 600 mL of water is poured?",
      choices: [
        "100 mL/min, found by dividing 600 mL by the 6.0-minute mean drainage time",
        "33.3 mL/min, found by dividing 600 mL by the 18.0-minute sum of all three trials",
        "18.0 mL/min, found by adding the three recorded drainage times together",
      ],
      correct: 0,
      hint: "Use the plot's mean drainage time (6.0 min) and divide the volume poured (600 mL) by that time.",
    },
    practice: {
      prompt:
        "Sandy Loam drains at 150 mL/min while Compacted Clay drains at 40 mL/min (600 mL divided by 15.0 min). What difference in drainage rate answers how much more rapidly Sandy Loam absorbs runoff than Compacted Clay?",
      choices: [
        "190 mL/min, calculated by summing both plots' rates together",
        "110 mL/min, calculated by subtracting 40 mL/min from 150 mL/min",
        "11.0 mL/min, calculated by subtracting 4.0 min from 15.0 min",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each middle-school science question to the spreadsheet calculation that directly answers it.",
      pairs: [
        ["How many combined millimeters of precipitation fell across all seven days of the storm?", "Total (sum)"],
        ["How many more grams of potassium chloride dissolved at 60°C than at 20°C?", "Difference"],
        ["How many centimeters per day did the sunflower stem lengthen over twelve days?", "Rate"],
        ["What typical mass did one oak acorn have across ten weighed specimens?", "Mean (average)"],
      ],
    },
    check: {
      prompt:
        "A rooftop solar array generates 18 kWh on Monday, 22 kWh on Tuesday, 14 kWh on Wednesday, and 26 kWh on Thursday. Which value answers how much cumulative electricity the array produced over all four days?",
      choices: [
        "20 kWh, representing the single-day arithmetic average across the four readings",
        "12 kWh, representing the spread between the highest and lowest daily readings",
        "80 kWh, representing the sum of all four daily electrical energy outputs",
      ],
      correct: 2,
    },
    reteach:
      "Before touching a calculator, check the units in your investigation question. If the question asks for a combined amount across days or trials, sum the column to get a total. If it asks how much higher, lower, or greater one treatment was than another, subtract to get a difference. If the question includes the word 'per'—such as liters per day or meters per second—divide the top measurement by the bottom measurement so the units match what the question asks.",
    transfer: {
      setting: "school greenhouse water meter",
      prompt:
        "The school greenhouse water meter reads 1,420 L on Monday morning and 1,770 L five days later on Saturday morning. Which computed daily water-use rate answers how much water the greenhouse used each day?",
      choices: [
        "70 L/day, computed by taking the 350 L five-day difference and dividing by 5 days",
        "350 L/day, computed by subtracting Monday's meter reading from Saturday's reading",
        "638 L/day, computed by adding both meter readings together and dividing by 5 days",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A watershed crew logs river cloudiness over four days: Upstream Station averages 14 NTU and Downstream Station below a road-grading site averages 49 NTU. Which calculation answers how much turbidity increased between the two stations?",
      choices: [
        "63 NTU, by adding the upstream and downstream station averages together",
        "35 NTU, by subtracting the 14 NTU upstream average from the 49 NTU downstream average",
        "12.25 NTU, by dividing the 49 NTU downstream reading across the four sampling days",
      ],
      correct: 1,
      rubric: {
        what: "Select and accurately compute the total, difference, or rate that answers a data-based science question",
        notYet: "Combines table numbers with an operation whose units do not answer the investigation question.",
        partly: "Organizes the right table values and identifies the needed statistic, needing one cue to complete the arithmetic or units accurately.",
        yes: "Organizes measurements accurately and computes the exact total, difference, or rate with matching units to answer the question.",
      },
    },
  },

  "aivo.science.6.model-system-parts": {
    materials: "system-boundary boards, input-output arrows, and component interaction cards",
    stimulus:
      "Classroom Aquaponics System Diagram\nBoundary Inputs: Fish food pellets, electrical energy (pump), grow-light energy, replacement water\nInternal Parts & Interactions: Tilapia eat pellets and release ammonia waste -> Submersible pump lifts water to clay-pebble grow bed -> Nitrifying bacteria convert ammonia into plant-usable nitrates -> Basil roots absorb nitrates, filtering the water -> Siphon drains clean water back to fish tank\nBoundary Outputs: Harvested basil leaves, transpired water vapor, thermal energy from pump and lamp",
    teach:
      "Scientists understand complex phenomena by defining a system boundary and mapping three essentials: what enters across the boundary (inputs), what sits inside and interacts (components), and what leaves across the boundary (outputs). In the Classroom Aquaponics System, fish food, electricity, light, and water cross in as inputs. Inside the boundary, tilapia, the water pump, nitrifying bacteria, and basil roots form a linked chain where the waste of one part becomes the resource of the next. Because those parts depend on one another, a diagram of their connections lets you predict ripple effects across the entire system whenever a single part slows down or breaks.",
    guided: {
      prompt:
        "Using the Classroom Aquaponics System Diagram, why would killing the nitrifying bacteria colonies in the clay pebbles disrupt both the tilapia and the basil plants?",
      choices: [
        "Bacteria physically push water upward through the siphon pipe into the grow bed",
        "Without bacteria converting fish ammonia into nitrates, toxic ammonia builds up for fish while basil loses its nitrogen nutrient",
        "Bacteria generate the electrical current needed to keep the overhead grow lamp illuminated",
      ],
      correct: 1,
      hint: "Trace what enters the bacteria step and what leaves it for the basil roots and returning tank water.",
    },
    practice: {
      prompt:
        "Which list names ONLY external inputs crossing inward across the Classroom Aquaponics system boundary?",
      choices: [
        "Tilapia fish, clay pebbles, nitrifying bacteria, and return siphon pipe",
        "Harvested basil leaves, transpired water vapor, and warm air from the pump",
        "Fish food pellets, electrical energy for the pump, grow-light energy, and replacement water",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each piece of a rooftop passive solar water heater as a system input, an internal component, or a system output.",
      pairs: [
        ["Incoming sunlight striking the glass collector panel", "System input"],
        ["Blackened copper absorber pipes and insulated storage tank", "Internal component"],
        ["Heated water delivered to classroom sinks plus heat escaping through glass", "System output"],
        ["Cold municipal supply water entering the lower intake pipe", "System input"],
      ],
    },
    check: {
      prompt:
        "In the Classroom Aquaponics model, suppose the submersible pump breaks overnight while feeding continues. What system-wide outcome does the component interaction model predict?",
      choices: [
        "Ammonia accumulates in the stagnant fish tank while basil roots in the grow bed dry out and lose nitrate delivery",
        "Basil roots begin pumping water backward through the siphon to aerate the lower tank",
        "Tilapia switch directly to absorbing overhead grow-light energy until electrical power returns",
      ],
      correct: 0,
    },
    reteach:
      "Draw a dashed box around whatever system you are modeling. Anything crossing INTO the dashed box from the outside world is an input; anything crossing OUT is an output. Inside the box, draw labeled arrows showing how Part A changes matter or energy before passing it to Part B. To test your model, cover one internal part with your finger and trace which downstream parts stop receiving what they need.",
    transfer: {
      setting: "campus stormwater detention basin",
      prompt:
        "A campus stormwater basin receives muddy parking-lot runoff (input), routes it through a rock sediment trap, gravel filter berm, and native sedge marsh (internal parts), and discharges clearer water into a creek (output). If silt completely buries the rock sediment trap, what happens downstream?",
      choices: [
        "Native sedges instantly convert trapped asphalt gravel into drinking-quality groundwater",
        "Unsettled mud spills past the trap, clogging the gravel filter berm and raising silt entering the creek",
        "Parking-lot rainfall stops flowing downhill into the basin until the trap is emptied",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Students model a backyard compost tumbler: inputs are food scraps, dry leaves, and air; internal parts are decomposer microbes, tumbling paddles, and an insulated drum; outputs are dark compost, CO2 gas, and heat. Which model explanation best links inputs, internal interactions, and outputs?",
      choices: [
        "The insulated drum destroys oxygen and leaves to manufacture brand-new metal minerals from scratch",
        "Tumbling paddles push scraps directly out of the drum unchanged as CO2 without any microbial activity",
        "Paddles mix air with scraps and leaves so decomposer microbes break them down into compost while releasing CO2 and thermal energy",
      ],
      correct: 2,
      rubric: {
        what: "Model a system's boundary inputs, internal interacting parts, and outputs to explain system behavior",
        notYet: "Lists parts of the device or habitat without distinguishing boundary inputs/outputs or explaining how parts affect one another.",
        partly: "Identifies inputs, outputs, and internal components correctly, needing one cue to trace how disrupting one part alters downstream parts.",
        yes: "Accurately defines boundary inputs, internal interacting components, and outputs, using their causal links to predict system changes.",
      },
    },
  },

  "aivo.science.6.refine-to-measurable": {
    materials: "variable-refinement frames, measurement-unit reference strips, and lab notebook logs",
    stimulus:
      "Draft Student Wonderings vs. Measurable Investigation Checklist\nDraft A: 'Does mulch help garden soil?'\nDraft B: 'Are dark roofs worse during summer?'\nDraft C: 'Do larger parachutes work better?'\nRefinement Checklist:\n1. Name the specific factor you will vary with clear conditions or numbers.\n2. Name an observable outcome measured with standard units (cm, °C, %, g, s).\n3. Frame a testable relationship that collected data can support or refute.",
    teach:
      "Curiosity almost always starts with a broad wondering like 'Does mulch help garden soil?' That is a great spark, but you cannot collect decisive data on the word 'help' because ten students might judge 'help' in ten different ways. Refining a research question means replacing vague adjectives—such as better, worse, stronger, or healthier—with two concrete quantities: what you deliberately change or compare, and what you measure with a standard instrument and unit. Once both quantities and their expected relationship are explicit, any lab partner knows exactly what table columns to record.",
    guided: {
      prompt:
        "Apply the Refinement Checklist to Draft A ('Does mulch help garden soil?'). Which revised question names measurable quantities and a testable relationship?",
      choices: [
        "Why do local gardeners usually prefer buying dark wood-chip mulch over straw?",
        "Does spreading wood-chip mulch make backyard flowerbeds look neater in spring?",
        "How does wood-chip mulch thickness (0 cm, 3 cm, or 6 cm) affect soil moisture percentage after five dry days?",
      ],
      correct: 2,
      hint: "Look for specific numerical mulch levels paired with a measurable soil outcome and unit.",
    },
    practice: {
      prompt:
        "Which refinement transforms Draft B ('Are dark roofs worse during summer?') into a question that collected thermometer data could directly answer?",
      choices: [
        "How does shingle color (white, gray, or black) affect attic temperature in °C after two hours of noon sun?",
        "Do homeowners file more complaints about dark shingle roofs than light shingle roofs during hot July weeks?",
        "Which roof shingle shade appears darkest in afternoon photographs taken from across a neighborhood street?",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each student question by whether it is already a measurable scientific question or still needs measurable refinement.",
      pairs: [
        ["How does water temperature (10°C, 25°C, 40°C) affect the mass in grams of baking soda dissolved in 100 mL?", "Measurable scientific question"],
        ["Does pouring vinegar into potting soil make bean seedlings unhappy?", "Needs measurable refinement"],
        ["How does ramp incline (10°, 20°, 30°) affect a steel marble's rolling distance in centimeters?", "Measurable scientific question"],
        ["Which brand of classroom paper towel is the best choice for cleanup?", "Needs measurable refinement"],
      ],
    },
    check: {
      prompt:
        "A team rewrites Draft C ('Do larger parachutes work better?') into 'How does canopy surface area (100 cm², 225 cm², 400 cm²) affect average drop time in seconds from a 3-meter height?' Why is this refinement scientifically stronger?",
      choices: [
        "It guarantees beforehand that the 400 cm² canopy will outperform every other design",
        "It defines exact numeric areas and a timed descent metric so data can reveal a clear pattern",
        "It eliminates the need to drop parachutes from the same starting height across trials",
      ],
      correct: 1,
    },
    reteach:
      "Use a three-slot template to sharpen any fuzzy wondering: 'How does [Factor You Change + Specific Values] affect [Outcome You Measure + Instrument/Unit]?' Test your sentence by asking a partner: 'What tool would you pick up to measure the outcome?' If they can immediately name a thermometer, graduated cylinder, balance, or ruler, your question is measurable; if they have to guess what 'better' means, tighten the wording.",
    transfer: {
      setting: "community highway noise study",
      prompt:
        "Neighbors near a busy road wonder, 'Do evergreen trees quiet down traffic?' Which refined question could a sixth-grade class test using a handheld decibel meter?",
      choices: [
        "Do neighborhood residents agree that tall pine strips look nicer beside busy highways than bare concrete noise walls?",
        "Why do regional highway departments sometimes plant decorative evergreens along rural interstate exit ramps?",
        "How does evergreen strip width (0 m, 6 m, 12 m) affect mean traffic noise in decibels measured 20 m from the road?",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student writes, 'Does lawn fertilizer make pond algae go wild?' Which revised research question names measurable variables and a relationship that laboratory data could show?",
      choices: [
        "How does dissolved nitrate (0, 5, or 15 mg/L) affect pond algae density in cells per milliliter after seven days?",
        "Do suburban homeowners near neighborhood ponds apply too much commercial lawn fertilizer during rainy spring months?",
        "Why does thick green summer algae produce an unpleasant odor for lakeside visitors during late August heat waves?",
      ],
      correct: 0,
      rubric: {
        what: "Refine a broad research wondering into a testable question naming measurable variables and a data-supported relationship",
        notYet: "Keeps subjective opinion words ('better', 'worse', 'wild') or omits clear units and measurable outcomes.",
        partly: "Identifies either the manipulated variable or a measurable outcome with units, needing one cue to pair both into a testable relationship.",
        yes: "Formulates a precise scientific question specifying both the varied conditions and a quantitatively measured outcome with clear units.",
      },
    },
  },

  // =========================================================================
  // GRADE 6 SCIENCE — EARTH & SPACE SCIENCE (14 skills)
  // =========================================================================

  "ngss.ms-ess1-2.g6": {
    materials: "orbital-motion diagrams, mass-and-distance gravity cards, and Milky Way spiral maps",
    stimulus:
      "Solar System & Galactic Orbital Reference Table\nSun Mass: 99.86% of total Solar System mass\nMercury: Distance 0.39 AU | Mean Orbital Speed 47.4 km/s | Period 0.24 Earth yr\nEarth: Distance 1.00 AU | Mean Orbital Speed 29.8 km/s | Period 1.00 Earth yr\nJupiter: Distance 5.20 AU | Mean Orbital Speed 13.1 km/s | Period 11.9 Earth yr\nNeptune: Distance 30.1 AU | Mean Orbital Speed 5.4 km/s | Period 165 Earth yr\nMilky Way Galaxy: Over 100 billion stars orbiting a dense galactic core (~230 million years per Sun orbit)",
    teach:
      "Gravity is the invisible attractive force acting between any two objects that have mass, growing stronger with greater mass and weaker with greater distance. Inside our Solar System, the Sun holds 99.86% of all mass, so its inward pull continually curves the paths of planets, asteroids, and comets. Planets do not fall straight into the Sun because they also carry forward sideways motion; the constant tug of gravity bends that straight-line motion into a closed orbit. The same physical principle scales up across the universe: billions of stars, including our Sun, orbit the massive central region of the Milky Way galaxy because of mutual gravitational attraction.",
    guided: {
      prompt:
        "Why does Earth stay in a stable orbit around the Sun rather than plunging directly into the Sun or flying straight into deep space?",
      choices: [
        "Earth's forward sideways motion combines with the Sun's continual inward gravitational pull to bend its path into a closed orbit",
        "Magnetic repulsion from the Sun's corona pushes Earth outward at the exact strength that cancels gravity",
        "Empty space exerts air drag that holds Earth suspended at a fixed distance of 1.00 AU",
      ],
      correct: 0,
      hint: "Think about the balance between Earth's sideways forward motion and the Sun's inward gravitational pull.",
    },
    practice: {
      prompt:
        "Examine the distance and orbital speed columns in the reference table from Mercury to Neptune. What pattern emerges as orbital distance from the Sun increases?",
      choices: [
        "Distant planets experience stronger solar gravity and move at higher orbital speeds",
        "Distant planets experience weaker solar gravity and travel at slower orbital speeds with much longer years",
        "All planets travel at Earth's 29.8 km/s speed regardless of how far they orbit from the Sun",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each astronomical motion to the gravitational principle that explains it.",
      pairs: [
        ["Over 90 moons follow closed paths around massive Jupiter", "Planet's concentrated mass governs nearby satellite orbits"],
        ["Billions of stars revolve around the dense core of the Milky Way", "Galactic-scale gravity binds stars into spiral orbits"],
        ["If solar gravity suddenly vanished, Mars would travel off along a straight line", "Inertia continues straight motion without inward pull"],
        ["A comet accelerates as its elliptical path swings close to the Sun", "Smaller separation strengthens gravitational attraction"],
      ],
    },
    check: {
      prompt:
        "Astronomers find an Earth-sized exoplanet orbiting at 1.00 AU around a star that has twice the Sun's mass. How does the star's gravitational pull on that exoplanet compare with solar gravity on Earth?",
      choices: [
        "It is half as strong because heavier stars push surrounding planets farther outward",
        "It is identical because gravitational force depends only on orbital distance, not stellar mass",
        "It is twice as strong because gravitational attraction increases proportionally with the star's greater mass",
      ],
      correct: 2,
    },
    reteach:
      "Picture whirling a soft foam ball tied to a string in a steady circle above a flat table. The string represents gravity pulling constantly toward the center, while the ball's forward motion tries to carry it straight ahead. If you let go of the string, the ball shoots straight off—never inward, never curving. In space there is no physical string; gravity between massive bodies—planets and moons, the Sun and planets, or a galaxy's core and its stars—provides that inward pull.",
    transfer: {
      setting: "satellite orbital-insertion mission",
      prompt:
        "Aerospace engineers launch a climate satellite to 700 km above Earth, but an upper-stage thruster shuts down early, leaving the satellite with far too little sideways velocity. What does the gravity-orbit model predict?",
      choices: [
        "Earth's gravitational pull curves the slow satellite downward until it re-enters the atmosphere",
        "The satellite hovers motionless at 700 km because gravity disappears above Earth's clouds",
        "The satellite spirals outward toward Mars because slower objects experience less gravity",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which model statement accurately explains how gravity drives orbital motions across both the Solar System and the Milky Way galaxy?",
      choices: [
        "Gravity pulls objects in the Solar System inward, whereas spinning clouds of wind push stars around galaxies",
        "Inward gravitational pull from concentrated mass continually bends forward-moving moons, planets, and stars into closed orbits at both scales",
        "Gravity acts only between solid rocky planets and stops acting across the vast distances separating gas giants and stars",
      ],
      correct: 1,
      rubric: {
        what: "Use a gravity-and-inertia orbital model to explain motions of moons, planets, and stars in galaxies",
        notYet: "Attributes orbits to wind, magnetism, or balanced outward pushes rather than inward gravitational attraction combined with forward motion.",
        partly: "Names gravity as the inward pull holding planets in orbit, needing one cue to connect forward motion or extend the model to galactic scale.",
        yes: "Clearly explains how inward gravitational pull from mass bends sideways motion into orbits across both planetary systems and galaxies.",
      },
    },
  },

  "ngss.ms-ess1-3.g6": {
    materials: "solar-system scale tables, metric scale strips, and planetary density comparison cards",
    stimulus:
      "Solar System Scale Properties Dataset (1 AU ≈ 150 million km)\nMercury: Diameter 4,880 km | Distance 0.39 AU | Density 5.43 g/cm³ | Composition: Metallic core, rocky crust\nEarth: Diameter 12,742 km | Distance 1.00 AU | Density 5.51 g/cm³ | Composition: Metallic core, silicate mantle/crust\nMars: Diameter 6,779 km | Distance 1.52 AU | Density 3.93 g/cm³ | Composition: Iron-rich core, basaltic rock\nJupiter: Diameter 139,820 km | Distance 5.20 AU | Density 1.33 g/cm³ | Composition: Hydrogen & helium gas/liquid\nSaturn: Diameter 116,460 km | Distance 9.58 AU | Density 0.69 g/cm³ | Composition: Hydrogen & helium gas/liquid\nNeptune: Diameter 49,244 km | Distance 30.1 AU | Density 1.64 g/cm³ | Composition: Water/ammonia/methane ices + gas",
    teach:
      "Textbook posters squeeze the planets together so they fit on one page, hiding the true scale of the Solar System. Analyzing quantitative tables of diameter, orbital distance in Astronomical Units (AU), and bulk density reveals dramatic structural contrasts. The inner terrestrial planets—Mercury through Mars—are compact rocky worlds with high densities between 3.9 and 5.5 g/cm³ huddled within 1.52 AU of the Sun. Beyond the asteroid belt, outer giant planets span 4 to 11 times Earth's diameter yet have far lower densities (0.69 to 1.64 g/cm³) because they consist mostly of light gases and ices, separated by immense gaps stretching out past 30 AU.",
    guided: {
      prompt:
        "Using the diameter column in the Solar System Scale Properties Dataset, about how many Earths placed side by side would match Jupiter's diameter?",
      choices: [
        "About 3 Earths (comparing 139,820 km with roughly 45,000 km)",
        "About 11 Earths (139,820 km divided by 12,742 km is approximately 11.0)",
        "About 30 Earths (matching Neptune's 30.1 AU orbital distance)",
      ],
      correct: 1,
      hint: "Divide Jupiter's diameter (139,820 km) by Earth's diameter (12,742 km).",
    },
    practice: {
      prompt:
        "Compare the diameter, density, and composition columns for the inner planets (Mercury, Earth, Mars) against the outer planets (Jupiter, Saturn, Neptune). Which scale pattern separates the two families?",
      choices: [
        "Inner worlds are wider with lower gaseous densities than the dense, compact metallic outer worlds",
        "All six planets share roughly equal rocky diameters and densities, differing chiefly in color",
        "Inner worlds are narrower with high rocky densities, whereas outer worlds are wider with low gas-and-ice densities",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each solar-system pair to the quantitative scale relationship supported by the dataset.",
      pairs: [
        ["Neptune's orbital distance compared with Earth's distance from the Sun", "Roughly 30 times farther (30.1 AU vs. 1.00 AU)"],
        ["Earth's diameter compared with Mars's diameter", "Nearly twice as wide (12,742 km vs. 6,779 km)"],
        ["Saturn's average density compared with liquid water (1.00 g/cm³)", "Lower than liquid water (0.69 g/cm³)"],
        ["Spacing between Saturn and Neptune compared with Mercury and Mars", "Outer gap (20.5 AU) dwarfs inner span (1.13 AU)"],
      ],
    },
    check: {
      prompt:
        "A sixth-grade class lays out an outdoor track scale model where 1.00 AU equals 1.0 meter. If Earth sits 1.0 m from the Sun marker, where must Neptune sit to preserve accurate distance scale?",
      choices: [
        "30.1 meters from the Sun marker, highlighting how vastly spread out outer orbits are",
        "5.2 meters from the Sun marker, directly beside Jupiter's scaled position",
        "3.0 meters from the Sun marker, leaving equal 0.5-meter gaps between neighboring planets",
      ],
      correct: 0,
    },
    reteach:
      "When reading planetary scale data, ask two separate questions: 'How big is the object itself?' (diameter and density) and 'How wide is the empty space between objects?' (distance in AU). Converting raw numbers into simple ratios—like Jupiter ≈ 11 Earths wide, or Neptune ≈ 30 times farther than Earth—turns huge numbers into mental pictures you can verify quickly.",
    transfer: {
      setting: "science museum wall mural critique",
      prompt:
        "A museum banner draws Earth half as wide as Jupiter and places all planets at equal 10 cm intervals from the Sun. Which critique accurately identifies the banner's two scale errors?",
      choices: [
        "Earth should be drawn larger than Jupiter, and outer planets should crowd closer together near the edge",
        "Jupiter should be roughly 11 times Earth's width, and outer planetary intervals should be vastly wider than inner intervals",
        "Neptune should be placed inside Mars's orbit because icy worlds orbit closest to solar warmth",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student argues that Jupiter must be built mainly of solid iron because it is the widest planet in the table. Which scale-data comparison directly refutes that argument?",
      choices: [
        "Jupiter orbits 5.20 AU from the Sun, where metallic elements supposedly cannot form around any star",
        "Jupiter's diameter is actually narrower than Mercury's diameter, showing Mercury holds far more iron",
        "Jupiter is ~11 Earths wide yet only 1.33 g/cm³ dense versus Earth's 5.51 g/cm³, indicating gases rather than iron",
      ],
      correct: 2,
      rubric: {
        what: "Analyze quantitative solar-system data to compare planetary sizes, orbital distances, densities, and structural scale properties",
        notYet: "Treats planets as evenly spaced or infers composition from diameter alone without citing density or AU data.",
        partly: "Compares one scale property accurately (such as diameter or AU distance), needing one cue to connect density or ratios to physical differences.",
        yes: "Uses exact diameter ratios, AU distances, and density data to contrast rocky inner worlds with giant outer worlds and evaluate scale models.",
      },
    },
  },

  "ngss.ms-ess1-4.g6": {
    materials: "stratigraphic column strips, index-fossil reference cards, and geologic era timelines",
    stimulus:
      "Red Mesa Canyon Stratigraphic Profile (Undisturbed Horizontal Layers, Top to Bottom)\nLayer A (Top): Sandstone containing fossil horse teeth and broadleaf impressions (Cenozoic Era)\nLayer B: Thin dark clay band enriched with iridium dust sitting directly above Layer C\nLayer C: Gray shale containing coiled ammonite shells and dinosaur footprints (Mesozoic Era)\nLayer D: Tan limestone packed with trilobite exoskeletons and ancient brachiopods (Paleozoic Era)\nLayer E (Bottom): Coarse basal conglomerate with no complex animal shells\nFeature X: Vertical dark basalt igneous dike slicing through Layers E, D, and C, ending cleanly below Layer B",
    teach:
      "Earth's 4.6-billion-year story is recorded like pages in a stacked stone library called rock strata. In undisturbed sedimentary layers, the law of superposition tells geologists that deeper beds formed earlier and upper beds formed later. Features that slice across existing beds—such as faults or magma dikes—must be younger than every layer they cut. Geologists combine this relative ordering with index fossils—distinctive organisms like trilobites or ammonites that lived widely for a limited span before disappearing—and global marker beds to divide deep time into the eras and periods of the geologic time scale.",
    guided: {
      prompt:
        "Using superposition and cross-cutting evidence in the Red Mesa Canyon profile, when did Basalt Igneous Dike X form relative to the sedimentary strata?",
      choices: [
        "Before Layer E formed, because dark volcanic rock is always older than sandstone or limestone",
        "At the exact same moment as Layer A, because magma can only harden at Earth's open surface",
        "After Layers E, D, and C were deposited, and before Layers B and A were laid down unbroken above it",
      ],
      correct: 2,
      hint: "Check which layers the vertical basalt dike cuts across and which upper layers remain unbroken above its top.",
    },
    practice: {
      prompt:
        "Why are trilobites in Layer D and ammonites in Layer C especially valuable as index fossils for matching relative rock ages across distant continents?",
      choices: [
        "Each species was widespread for a limited geologic span, letting geologists match rock strata of equivalent age",
        "Both marine species survived unchanged from Earth's earliest oceans all the way into modern coastal seas",
        "Trilobite shells and coiled ammonites chemically converted into thin iridium clay wherever dinosaurs lived",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each stratigraphic clue from Red Mesa Canyon to the geologic time inference it supports.",
      pairs: [
        ["Undisturbed Layer D rests directly underneath Layer C", "Superposition: Layer D is older than Layer C"],
        ["Basalt Dike X cuts cleanly across Layers E, D, and C", "Cross-cutting: Dike X is younger than Layer C"],
        ["Ammonites and dinosaur tracks vanish above iridium clay Layer B", "Major extinction boundary separating eras"],
        ["Identical trilobite species appear in limestone 300 km away", "Fossil correlation linking strata of matching age"],
      ],
    },
    check: {
      prompt:
        "A second cliff 150 km east shows the same iridium clay band between ammonite shale and horse-tooth sandstone, but the lower trilobite limestone is missing due to ancient erosion. What does matching the upper fossil and clay sequence reveal?",
      choices: [
        "Earth's geologic eras occurred in reversed sequence at the eastern site compared with Red Mesa Canyon",
        "Both cliffs record the same Mesozoic-to-Cenozoic boundary even where erosion removed older layers at the east site",
        "Ancient horses and Paleozoic trilobites lived side by side inside the same coastal marsh 150 km east",
      ],
      correct: 1,
    },
    reteach:
      "Read an undisturbed cliff diagram from the bottom floor upward like building a stack of pancakes: bottom first (oldest), top last (youngest). Next, trace any tilted crack or volcanic dike cutting across layers—it had to arrive AFTER the layers it slices through, yet BEFORE any smooth flat layer resting undisturbed over its top. Finally, check where index fossils suddenly change to spot major boundaries on the geologic time scale.",
    transfer: {
      setting: "national park canyon trail descent",
      prompt:
        "Hikers walk down a 1,200-meter trail from the canyon rim to the river floor, passing sandstone with reptile tracks near the rim, marine limestone with ancient coral midway down, and 1.7-billion-year-old metamorphic rock at river level. What geologic time sequence are hikers traversing?",
      choices: [
        "Walking downward steps forward into younger beds deposited recently along the canyon floor",
        "All canyon rock beds formed simultaneously during a single flood and differ only in mineral color",
        "Descending undisturbed strata moves backward in deep time from younger rim rock to far older crustal rock",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which evidence-based explanation accurately describes how rock strata and fossils organize Earth's 4.6-billion-year history on the geologic time scale?",
      choices: [
        "Superposition and cross-cutting order relative rock ages, while index fossils and marker beds define major geologic eras",
        "Geologists assign exact calendar dates strictly by measuring the vertical thickness of each sandstone layer in meters",
        "Geologists organize Earth's history solely by sorting rock strata from darkest color below to lightest color on top",
      ],
      correct: 0,
      rubric: {
        what: "Use rock-strata order, cross-cutting relationships, and index fossils to explain how Earth's history is organized on the geologic time scale",
        notYet: "Orders layers from top as oldest or overlooks cross-cutting dikes and fossil changes when inferring relative age.",
        partly: "Applies superposition to horizontal strata accurately, needing one cue to interpret cross-cutting features or index-fossil boundaries.",
        yes: "Integrates superposition, cross-cutting rules, and index-fossil transitions to sequence geologic events accurately on the geologic time scale.",
      },
    },
  },

  "ngss.ms-ess2-1.g6": {
    materials: "rock-cycle transformation mats, energy-source tokens, and igneous-sedimentary-metamorphic hand samples",
    stimulus:
      "Earth Material Cycling & Energy Flow Model\nInternal Thermal Energy (Earth's hot interior): Drives mantle convection, crustal uplift, melting into magma, crystallization into igneous rock, and intense heat/pressure recrystallization into metamorphic rock.\nSolar Energy + Gravity (Earth's surface): Powers wind, rain, freeze-thaw, rivers, and glaciers that weather exposed rock into sediment, transport grains downhill, and deposit layers that compact and cement into sedimentary rock.\nMatter Rule: Mineral atoms are conserved and continuously recycled across multiple pathways—never created from nothing or destroyed.",
    teach:
      "Rocks look permanent during a single afternoon hike, yet over geologic time Earth's crust acts like a giant recycling engine powered by two distinct energy flows. Deep underground, Earth's internal thermal energy melts rock into magma that cools into igneous rock, squeezes buried strata into metamorphic rock, and thrusts mountains upward. At Earth's surface, solar energy drives weather and flowing water while gravity pulls broken fragments downhill, turning exposed rock into layers of compacted sedimentary rock. Crucially, the rock cycle is not a single fixed circle: any rock type can transform into any other type whenever shifting energy conditions act on it.",
    guided: {
      prompt:
        "According to the Earth Material Cycling model, which combination of energy sources turns an uplifted granite mountain (igneous rock) into coastal sandstone (sedimentary rock)?",
      choices: [
        "Solar energy drives weather and rivers that break down the granite, while gravity moves sediment downhill to settle and cement",
        "Earth's inner core pulls rain clouds downward while magnetism glues loose sand grains into granite",
        "Solar energy melts mountain peaks into lava that flows straight into the ocean as solid sandstone",
      ],
      correct: 0,
      hint: "Look under the surface-process section of the model for weathering, transport, and deposition.",
    },
    practice: {
      prompt:
        "Beneath a colliding continental mountain belt, buried shale (sedimentary rock) reaches 450°C under crushing pressure without melting into liquid magma. What transformation occurs?",
      choices: [
        "Surface wind erosion blows the deep shale straight into coastal sandstone beds",
        "Internal thermal energy and high pressure recrystallize the shale's minerals into metamorphic rock such as slate or schist",
        "The shale's mineral atoms disappear permanently as heat converts solid rock into pure energy",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each rock-cycle transformation by the primary energy source driving it.",
      pairs: [
        ["Subducted ocean crust melting into magma and crystallizing as volcanic basalt", "Earth's internal thermal energy"],
        ["Rainwater and winter frost wedging cracking cliff rock into loose gravel", "Solar energy and gravity at surface"],
        ["Deeply buried limestone recrystallizing into banded marble under tectonic squeezing", "Earth's internal thermal energy"],
        ["Spring floods transporting mountain silt to a delta where buried beds cement", "Solar energy and gravity at surface"],
      ],
    },
    check: {
      prompt:
        "A classmate draws the rock cycle as a rigid one-way ring: Igneous -> Sedimentary -> Metamorphic -> Igneous. Which real geologic pathway shows that Earth's material cycle has branching shortcuts instead?",
      choices: [
        "Hardened sedimentary rocks remain permanently locked in place and can never weather into fresh sediment again",
        "Igneous rocks must always weather into loose sand before underground heat and pressure can metamorphose them",
        "Igneous rock can metamorphose directly underground, or metamorphic rock can uplift and weather into new sediment",
      ],
      correct: 2,
    },
    reteach:
      "Sort every rock-forming process by asking 'Above ground or deep underground?' Above ground, sunlight powers water and wind while gravity pulls loosened pieces downward to make sediment and sedimentary rock. Deep underground, Earth's internal heat powers melting (making magma -> igneous rock) and baking/squeezing without melting (making metamorphic rock). Follow the arrows in either direction—matter stays conserved while rock forms change.",
    transfer: {
      setting: "coastal conglomerate cliff survey",
      prompt:
        "Field geologists crack open a young sedimentary conglomerate cliff and discover rounded pebbles of ancient metamorphic gneiss cemented inside it. Which sequence of cycling processes explains gneiss pebbles inside sedimentary rock?",
      choices: [
        "Internal heat formed gneiss, uplift exposed it, and solar-driven weathering plus gravity cemented its pieces into conglomerate",
        "Coastal waves melted beach shells into metamorphic gneiss pebbles while keeping the surrounding mud cement cool",
        "Volcanic eruptions blasted already-rounded sedimentary conglomerate boulders straight upward from Earth's iron core",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which model summary accurately explains both matter cycling and energy flow in Earth's rock systems?",
      choices: [
        "Sunlight drives deep underground magma chambers while Earth's internal thermal energy powers surface rainfall and erosion",
        "Conserved minerals shift through branching rock pathways powered by internal thermal energy below and solar energy plus gravity above",
        "Volcanoes continuously create brand-new mineral atoms while weathered sedimentary rock atoms vanish into Earth's upper atmosphere",
      ],
      correct: 1,
      rubric: {
        what: "Model how Earth's materials cycle among rock types driven by internal thermal energy, solar energy, and gravity",
        notYet: "Describes rock types as fixed categories or reverses the internal and surface energy sources driving melting and weathering.",
        partly: "Traces one transformation pathway accurately, needing one cue to pair both internal and surface energy drivers or show branching pathways.",
        yes: "Accurately models branching transformations of conserved Earth materials powered by internal thermal energy below and solar energy plus gravity at the surface.",
      },
    },
  },

  "ngss.ms-ess2-2.g6": {
    materials: "spatial-and-temporal scale grids, landform case cards, and canyon-vs-landslide photo sets",
    stimulus:
      "Geoscience Surface-Change Scale Matrix\nProcess 1 — Grain-Scale Dissolution: Space = millimeters (single limestone face) | Time = decades to centuries | Change = slightly acidic rain dissolves calcite cement crystal by crystal\nProcess 2 — Saturated Hillside Landslide: Space = 0.5 km slope | Time = about 2 minutes | Change = rain-soaked soil drops 120 m, blocking a valley creek\nProcess 3 — River Canyon Incision: Space = 400 km valley | Time = 5 to 6 million years | Change = flowing river plus gradual uplift carves a 1.5 km deep gorge\nProcess 4 — Continental Plate Collision (Himalayas): Space = 2,400 km belt | Time = 50 million years | Change = converging plates lift ancient seafloor rock 8 km high",
    teach:
      "Earth's surface is sculpted simultaneously by rapid, dramatic events and by nearly invisible processes operating over millions of years. On the Geoscience Surface-Change Scale Matrix, a rain-soaked landslide can rearrange half a kilometer of hillside in two minutes, whereas a river cutting a deep canyon or two colliding continents raising a 2,400 km mountain range requires millions of years. Even microscopic processes—like rainwater dissolving calcite grains millimeter by millimeter—can hollow out vast cavern systems when repeated across huge areas for hundreds of thousands of years. Explaining any landform accurately means matching its physical clues to the right spatial and temporal scale.",
    guided: {
      prompt:
        "Comparing Process 2 (hillside landslide) with Process 3 (river canyon incision) on the scale matrix, what major difference in time and space scale stands out?",
      choices: [
        "Both landslides and canyon carving reshape entire continents equally in under an hour",
        "Landslides alter a local 0.5 km slope in minutes, whereas river incision carves a 400 km gorge gradually over millions of years",
        "River incision acts only on millimeter-sized pebbles, whereas landslides build 2,400 km mountain ranges",
      ],
      correct: 1,
      hint: "Compare the Space and Time entries for Process 2 directly against Process 3.",
    },
    practice: {
      prompt:
        "How can a microscopic process like Process 1 (grain-scale chemical dissolution) eventually carve underground limestone caverns large enough to hold multi-story buildings?",
      choices: [
        "Individual rainwater droplets strike limestone rock with the same explosive impact energy as a volcanic blast",
        "Microscopic chemical weathering jumps straight into sudden tectonic uplift whenever cave ceilings thicken",
        "Tiny grain-by-grain reactions acting steadily across broad limestone beds over hundreds of millennia remove huge rock volume",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each surface-reshaping event by its characteristic spatial and temporal scale.",
      pairs: [
        ["A magnitude 7.3 earthquake offsets a pasture fence by 3 meters along a fault", "Rapid local-to-regional change (minutes)"],
        ["Continental ice sheets scour U-shaped valleys across northern North America", "Gradual continental-scale change (tens of thousands of years)"],
        ["A volcanic pyroclastic flow buries a 15 km valley under hot pumice ash", "Rapid local-to-regional change (hours)"],
        ["Slow tectonic collision thrusts marine limestone fossils atop the Andes", "Gradual continental-scale change (millions of years)"],
      ],
    },
    check: {
      prompt:
        "A visitor claims a 1-kilometer-deep desert gorge must have ripped open during a single afternoon earthquake because its cliffs are sheer. Which field evidence best challenges that sudden-split claim?",
      choices: [
        "Rounded river cobbles on high ledges and unbroken matching strata across both walls show gradual water cutting over millions of years",
        "Dry desert regions experience zero wind or seasonal runoff, leaving fault earthquakes as the sole force shaping arid cliffs",
        "Vertical canyon cliffs can only form when thick continental ice sheets melt rapidly across a single unusually warm summer",
      ],
      correct: 0,
    },
    reteach:
      "Every landform tells a two-part story: HOW BIG an area changed (microscopic grain -> local hillslope -> regional valley -> whole continent) and HOW LONG the process took (minutes -> decades -> millions of years). Fast events like quakes, landslides, and eruptions leave sharp, jumbled local scars, while slow steady processes like river cutting, glacial carving, and plate uplift reshape vast regions through millions of tiny steps added together.",
    transfer: {
      setting: "barrier-island coastal planning",
      prompt:
        "Coastal geologists review two datasets for a barrier island: one autumn hurricane sliced a 90-meter tidal inlet across the beach in six hours, while gradual sea-level rise and wave drift shifted the entire 20 km shoreline inland by 40 meters over 80 years. What principle do these paired records illustrate?",
      choices: [
        "Only sudden hurricanes alter sandy barrier islands, while multi-decade wave drift leaves shorelines fixed",
        "Earth's coastlines are shaped by both rapid local storm events and cumulative regional changes over decades",
        "Gradual shoreline wave drift reverses catastrophic hurricane inlet cuts completely within one tidal cycle",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which evidence-based generalization accurately explains how geoscience processes reshape Earth's surface across scales?",
      choices: [
        "Only sudden catastrophic disasters produce visible landforms because microscopic weathering removes too little rock to matter",
        "Only slow continental plate collisions modify Earth's surface because earthquakes and floods leave temporary marks that fade",
        "Earth's surface changes through processes spanning microscopic weathering to plate collisions over minutes to millions of years",
      ],
      correct: 2,
      rubric: {
        what: "Explain with evidence how geoscience processes reshape Earth's surface across contrasting spatial and temporal scales",
        notYet: "Attributes all major landforms strictly to sudden events or overlooks how microscopic changes accumulate across long timescales.",
        partly: "Contrasts one rapid event with one slow process accurately, needing one cue to cite physical landform evidence or spatial scale.",
        yes: "Uses landform evidence to explain how rapid local events and slow microscopic-to-continental processes together reshape Earth's surface across scales.",
      },
    },
  },

  "ngss.ms-ess2-3.g6": {
    materials: "continental-shelf puzzle maps, Gondwana fossil overlays, and seafloor magnetic-striping charts",
    stimulus:
      "South Atlantic Past Plate-Motion Evidence Dossier\nEvidence 1 (Freshwater Fossil): Mesosaurus, a 1-meter freshwater reptile (~270 Ma), occurs only in eastern South America and southwestern Africa—now separated by 5,000 km of salty ocean.\nEvidence 2 (Seed-Fern Fossil): Glossopteris, a heavy-seeded fern, spans South America, Africa, India, Antarctica, and Australia.\nEvidence 3 (Rock & Glacial Fit): 2-billion-year-old rock belts and ancient glacial scratches align seamlessly when South American and African continental shelves meet.\nEvidence 4 (Seafloor Patterns): Atlantic basalt is youngest (0–10 Ma) directly along the Mid-Atlantic Ridge and grows symmetrically older (up to 140 Ma) toward both continents, carrying mirror-image magnetic stripes.",
    teach:
      "How do geoscientists know Earth's continents did not always sit where modern globes show them? No single clue settles the case alone—rather, four independent lines of land and seafloor evidence lock together. Identical fossils of freshwater *Mesosaurus* and heavy-seeded *Glossopteris* appear across wide oceans they could not cross, and 2-billion-year-old rock belts align neatly along continental shelves. Decades later, deep-ocean mapping added the physical mechanism: fresh basalt forms along the Mid-Atlantic Ridge, creating mirror-image magnetic stripes and seafloor that grows symmetrically older outward toward South America and Africa as tectonic plates pull apart.",
    guided: {
      prompt:
        "Why does the distribution of *Mesosaurus* fossils on opposite shores of the South Atlantic provide strong evidence that South America and Africa were once joined?",
      choices: [
        "Mesosaurus could fly between continents only when sea levels rose during winter storms",
        "Modern ocean currents pushed identical Mesosaurus skeletons from Antarctica equally onto both coasts",
        "Mesosaurus was a small freshwater reptile unable to cross 5,000 km of salty open ocean, indicating the landmasses were once connected",
      ],
      correct: 2,
      hint: "Consider *Mesosaurus*'s habitat (freshwater, small size) alongside the 5,000 km salty Atlantic gap today.",
    },
    practice: {
      prompt:
        "Examine Evidence 4 in the dossier. Which tectonic process explains why Atlantic seafloor basalt is youngest directly at the Mid-Atlantic Ridge and grows symmetrically older toward both continents?",
      choices: [
        "Magma rises along the central spreading ridge, cools into new oceanic crust, and pushes older seafloor evenly outward as plates diverge",
        "Rivers wash young sand onto the middle of the Atlantic Ocean while pushing ancient continental granite down into the ridge",
        "Earth's spin gathers all young basalt along the center line while older crust stays permanently frozen near Africa",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each geologic observation to the claim about past plate movement it supports.",
      pairs: [
        ["Heavy Glossopteris plant fossils embedded in frozen Antarctica and warm India", "Southern continents once sat joined in a shared temperate zone"],
        ["Symmetric magnetic polarity stripes flanking both sides of a mid-ocean ridge", "New ocean floor formed continuously as plates separated"],
        ["Severed 2-billion-year-old rock belts aligning across Atlantic continental shelves", "One continuous ancient landmass rifted and drifted apart"],
        ["Deep ocean trench where oldest dense seafloor plunges beside volcanic arcs", "Aging oceanic lithosphere subducts back into the mantle"],
      ],
    },
    check: {
      prompt:
        "Continental crust contains rocks nearly 4 billion years old, yet the oldest basalt on Earth's ocean floors is only about 180 to 200 million years old. What plate-tectonic process explains this stark age gap?",
      choices: [
        "Earth lacked liquid ocean basins until 200 million years ago when icy comets delivered surface seawater",
        "Dense oceanic crust continually recycles into the mantle at subduction trenches while buoyant continents stay above",
        "Salty seawater dissolves continental granite far faster than seafloor basalt, concealing older continents below ridges",
      ],
      correct: 1,
    },
    reteach:
      "Think of plate tectonics evidence like solving a ripped newspaper puzzle. First, the jagged torn edges match (continental shelf shapes). Second, printed lines of text continue smoothly across the tear (matching rock belts, glacial grooves, and freshwater fossil zones). Third, seafloor age maps and symmetric magnetic stripes show the exact conveyor belt that slowly slid the torn halves apart over tens of millions of years.",
    transfer: {
      setting: "geology museum exhibit debate",
      prompt:
        "A museum visitor suggests that the jigsaw fit between South America and Africa might simply be random coastal erosion. Which combined set of evidence from the dossier decisively rules out coincidence?",
      choices: [
        "Both continents currently share warm equatorial beaches, tropical rainfall belts, and similar modern palm trees",
        "Both continents host busy shipping cities positioned directly across the Atlantic Ocean along sheltered harbors",
        "Aligning their shelves matches severed 2-billion-year rock belts, Mesosaurus zones, glacial grooves, and Atlantic age stripes",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which synthesis best connects fossil, rock, continent-shape, and seafloor evidence into a complete case for past plate movement?",
      choices: [
        "Matching shelves, severed rock belts, and cross-ocean fossils show past union, while symmetric seafloor ages and trenches reveal spreading and subduction",
        "Matching coastal outlines alone prove continents drifted like rafts over stationary ocean crust without any seafloor ever forming or sinking",
        "Mid-ocean ridges prove continents are pulling inward toward the Atlantic center while freshwater fossils drift naturally across ocean currents",
      ],
      correct: 0,
      rubric: {
        what: "Analyze fossil, rock, continental-shape, and seafloor-structure patterns as converging evidence for past plate motion",
        notYet: "Relies on coastline appearance alone or treats organisms as swimming across wide salt oceans without citing rock or seafloor patterns.",
        partly: "Explains either terrestrial fossil/rock matching or seafloor spreading accurately, needing one cue to connect land and ocean evidence together.",
        yes: "Synthesizes fossil ranges, aligned rock belts, continental fit, and symmetric seafloor ages/trenches to support past tectonic plate motion.",
      },
    },
  },

  "ngss.ms-ess2-4.g6": {
    materials: "watershed flux boards, phase-change energy cards, and sealed-terrarium condensation jars",
    stimulus:
      "Cascade Mountain Watershed Cycle Model\n1. Ocean Surface (Solar Input): Sunlight transfers thermal energy to liquid water, driving evaporation into rising water vapor.\n2. High Ridge (Cooling & Condensation): Rising moist air expands and cools; vapor releases thermal energy and condenses onto tiny particles into liquid cloud droplets and ice crystals.\n3. Precipitation & Gravity Flow: Heavy droplets fall as rain and snow; gravity pulls meltwater downhill as river runoff, drives glacial creep, and draws rainwater downward through soil into underground aquifers.\n4. Conifer Forest (Transpiration): Tree roots absorb soil moisture and sunlit needles release water vapor back to the atmosphere.",
    teach:
      "Water moves endlessly among oceans, atmosphere, glaciers, rivers, living organisms, and underground aquifers—never disappearing, only shifting location and state. Two engines keep that cycle running: solar energy and gravity. Sunlight supplies thermal energy that evaporates surface water and powers plant transpiration, lifting water vapor upward into the atmosphere. Once moist air cools high above the ground, water releases thermal energy and condenses into clouds. From there, gravity takes over—pulling rain and snow back down, steering streams downhill toward the ocean, creeping heavy glaciers down valleys, and drawing rainwater into porous underground aquifers.",
    guided: {
      prompt:
        "In the Cascade Mountain Watershed model, how do solar energy and gravity divide the work of moving water from the Pacific Ocean onto mountain peaks and back down to rivers?",
      choices: [
        "Solar energy drives evaporation and transpiration upward into the air, while gravity pulls condensed precipitation, runoff, and groundwater back downward",
        "Gravity lifts evaporated water vapor upward into clouds, while solar energy pushes mountain rivers downhill",
        "Solar energy creates brand-new water molecules in clouds, while gravity destroys excess runoff at the ocean shore",
      ],
      correct: 0,
      hint: "Check which step absorbs sunlight to move water upward and which steps move liquid or frozen water downward.",
    },
    practice: {
      prompt:
        "What happens to thermal energy when rising water vapor cools above the mountain ridge and condenses into liquid cloud droplets?",
      choices: [
        "Water vapor absorbs extra thermal energy from cold air to speed up gas molecules into droplets",
        "Water vapor releases thermal energy to surrounding air as molecules slow down and shift from gas to liquid",
        "Thermal energy disappears permanently when liquid droplets replace invisible vapor",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each water-cycle process by whether it is driven primarily by solar energy or by gravity.",
      pairs: [
        ["Midday sunshine warming a coastal lagoon so liquid water turns into rising vapor", "Driven by solar energy"],
        ["Rainwater seeping downward through sandy loam to recharge a deep aquifer", "Driven by gravity"],
        ["Sunlit pine needles releasing water vapor through microscopic pores into dry air", "Driven by solar energy"],
        ["Spring snowmelt rushing down granite valleys into a lowland reservoir", "Driven by gravity"],
      ],
    },
    check: {
      prompt:
        "After three weeks with zero rainfall, a valley creek still carries clear flowing water past a footbridge. Which pathway in the water-cycle model best explains why the creek keeps flowing?",
      choices: [
        "Dry creek-bed stones chemically release brand-new water whenever summer sun heats them",
        "Clouds condense liquid streams directly inside dry creek channels without ever raining",
        "Groundwater stored earlier through gravity-driven infiltration slowly seeps from porous soil and rock into the streambed",
      ],
      correct: 2,
    },
    reteach:
      "Trace every water droplet with an Up-and-Down rule. Going UP against gravity requires an input of solar energy—evaporation from water bodies and transpiration from sunlit plant leaves. Coming DOWN requires cooling (condensation into droplets or crystals) followed by gravity—precipitation falling from clouds, runoff flowing down slopes, glaciers sliding, and water infiltrating downward into aquifers. Total water mass stays conserved across all reservoirs.",
    transfer: {
      setting: "sealed-jar cloud lab model",
      prompt:
        "Students seal 50 mL of warm water inside a clear glass jar, rest an ice pack on the metal lid, and aim a warm lamp at the water below. Soon tiny droplets coat the lid's underside and drip back down. Which Earth processes do the lamp and dripping drops represent?",
      choices: [
        "The lamp models solar energy powering evaporation, and the dripping drops model gravity pulling condensed precipitation downward",
        "The ice pack models solar energy heating ocean water, and the lamp models gravity pulling groundwater upward",
        "The sealed jar models how ocean water escapes permanently into outer space during warm summers",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A poster shows only ocean evaporation, one cloud, and rain falling straight back into the ocean. Which revision builds a scientifically complete middle-school water-cycle model?",
      choices: [
        "Remove ocean evaporation from the diagram because underground springs feed every storm cloud directly",
        "Add solar-driven transpiration, land condensation, and gravity-driven runoff, glaciers, and groundwater return",
        "Replace gravity with surface wind pressure as the sole force pulling mountain runoff and groundwater downhill",
      ],
      correct: 1,
      rubric: {
        what: "Model how solar energy and gravity drive water cycling and phase changes across Earth's reservoirs",
        notYet: "Omits either solar energy or gravity, or limits water movement to an ocean-cloud-rain loop without land, plant, or groundwater paths.",
        partly: "Correctly traces evaporation, condensation, and precipitation, needing one cue to specify energy changes or gravity-driven infiltration and runoff.",
        yes: "Accurately models solar-powered evaporation/transpiration, energy release during condensation, and gravity-driven precipitation, runoff, ice flow, and groundwater cycling.",
      },
    },
  },

  "ngss.ms-ess2-5.g6": {
    materials: "synoptic weather station logs, barometric pressure graphs, and air-mass boundary maps",
    stimulus:
      "Prairie Junction Weather Station 36-Hour Log\nHour 0 (Tue 06:00): Temp 26°C | Dew Point 21°C | Pressure 1012 mb | Wind S at 14 km/h | Sky: Humid, scattered cumulus\nHour 12 (Tue 18:00): Temp 25°C | Dew Point 22°C | Pressure 1003 mb (falling sharply) | Wind SW at 32 km/h | Sky: Towering thunderheads, heavy downpour\nHour 18 (Wed 00:00): Temp 13°C | Dew Point 6°C | Pressure 1011 mb (rising) | Wind NW at 28 km/h | Sky: Showers ending\nHour 36 (Wed 18:00): Temp 15°C | Dew Point 3°C | Pressure 1024 mb | Wind NW at 10 km/h | Sky: Clear, crisp, dry",
    teach:
      "Weather changes dramatically whenever huge bodies of air with different temperatures and humidity—called air masses—move from regions of higher air pressure toward regions of lower pressure and collide. Where two air masses meet, they form a weather front rather than mixing smoothly right away. In the Prairie Junction Weather Station log, warm, humid air from the south held temperatures near 26°C until Hour 12, when a dense, cold northwest air mass slid beneath it along a cold front. That sharp wedge forced warm moist air rapidly upward, dropping barometric pressure to 1003 mb, condensing towering thunderheads, shifting winds to the northwest, and leaving behind crisp 13°C air and rising pressure.",
    guided: {
      prompt:
        "Examine the shifts between Hour 12 and Hour 18 in the Prairie Junction log. Which air-mass interaction best accounts for the 12°C temperature drop, wind shift from SW to NW, and heavy thunderstorms?",
      choices: [
        "A warm dry desert breeze glided gently under cold snow air, stopping clouds from rising",
        "A dense cold, dry air mass wedged under a warm, humid air mass along a cold front, lifting moist air rapidly into thunderheads",
        "Earth tilted abruptly away from the Sun between Tuesday evening and midnight Wednesday",
      ],
      correct: 1,
      hint: "Compare temperature, dew point, wind direction, and pressure at Hour 12 versus Hour 18.",
    },
    practice: {
      prompt:
        "Why did barometric pressure climb steadily from 1003 mb at Hour 12 to 1024 mb by Hour 36 as skies cleared completely?",
      choices: [
        "Warm tropical water vapor rushed upward through the sky, creating a vacuum at ground level",
        "Heavy afternoon rain pushed air molecules into underground aquifers, lowering surface mass",
        "Cooler, denser dry air sank behind the passing front, establishing a high-pressure system that suppressed cloud growth",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each meteorological description to the air-mass or pressure pattern responsible for it.",
      pairs: [
        ["Air developing over the warm Gulf of Mexico carrying abundant water vapor", "Maritime tropical (mT) air mass"],
        ["Dense chill air forming over snow-covered central Canada with low dew points", "Continental polar (cP) air mass"],
        ["Falling barometric pressure and warm humid air forced upward into storm clouds", "Low-pressure frontal boundary"],
        ["Rising barometric pressure with sinking dry air and cloudless afternoon skies", "High-pressure air mass"],
      ],
    },
    check: {
      prompt:
        "A weather broadcast predicts a 70% probability of late-afternoon storms ahead of an incoming cold front instead of guaranteeing exact rainfall on one school block. Why are weather forecasts necessarily probabilistic?",
      choices: [
        "Weather depends on shifting air masses, pressure gradients, moisture, and terrain that create local uncertainty",
        "Meteorologists lack electronic sensors sensitive enough to track outdoor temperatures above 20°C accurately",
        "Large continental air masses travel exclusively overnight, making afternoon radar sweeps unreliable on land",
      ],
      correct: 0,
    },
    reteach:
      "Read a weather-station log by pairing three clues together: pressure, wind direction, and temperature/dew point. Falling pressure plus warm humid southerly air signals air rising and storms brewing along an approaching front. A sharp wind shift to the north or northwest paired with plunging temperature and dew point confirms a cold front just passed. Rising pressure and clear skies mean dense high-pressure air has settled in.",
    transfer: {
      setting: "harbor regional weather briefing",
      prompt:
        "Doppler maps show a warm, humid air mass advancing slowly up and over a retreating cool air mass ahead of Harbor City. Which sequence of weather conditions should coastal residents prepare for?",
      choices: [
        "Brief sub-zero blizzards that clear out in five minutes under howling northwest gusts",
        "Layered gray clouds and steady rain for hours, followed by warmer, more humid air",
        "Completely cloudless skies because warm humid air sinks beneath denser cold air masses",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Using the Prairie Junction 36-hour dataset, which explanation links air-mass flow and interaction accurately to the observed weather changes?",
      choices: [
        "Local forests transpired excess moisture at Hour 12 while winds blew strictly from low pressure toward high pressure",
        "Skies cleared by Hour 36 because local dew point rose to 22°C while barometric pressure dropped below 1000 mb",
        "A cold northwest air mass collided with warm humid air, dropping pressure to 1003 mb with storms before 1024 mb clearing",
      ],
      correct: 2,
      rubric: {
        what: "Use station weather data to explain how moving and colliding air masses produce changing weather and probabilistic forecasts",
        notYet: "Describes individual temperatures or storms without connecting pressure changes, wind shifts, and contrasting air masses.",
        partly: "Identifies the temperature drop and storm passage, needing one cue to connect air-mass density, pressure trends, or wind direction.",
        yes: "Uses temperature, dew point, pressure, and wind data together to explain frontal air-mass interactions and resulting weather changes.",
      },
    },
  },

  "ngss.ms-ess2-6.g6": {
    materials: "global wind-and-ocean-current maps, latitude climate tables, and rotating turntable models",
    stimulus:
      "Same-Latitude Coastal Climate Comparison (Near 52°N) & Equatorial Elevation Contrast\nValentia Island, Ireland (51.9°N, East Atlantic): Warm North Atlantic Drift ocean current + prevailing ocean westerlies | Mean Jan: 7.3°C | Mean Jul: 15.1°C | Annual Rain: 1,550 mm\nBattle Harbour, Labrador, Canada (52.3°N, West Atlantic): Cold Labrador Current from Arctic + continental winds | Mean Jan: -10.4°C | Mean Jul: 11.2°C | Annual Rain: 920 mm\nQuito, Ecuador (0.2°S, Andes, 2,850 m elevation): Mean Year-Round Temp: 14.0°C vs. Coastal Ecuador (0.2°S, 10 m elevation): 26.5°C",
    teach:
      "Regional climates depend on far more than distance from the equator alone. Because Earth is a sphere, sunlight strikes equatorial latitudes steeply and spreads over wider slanted areas near the poles, creating uneven heating that sets giant atmospheric convection belts and density-driven ocean currents in motion. Earth's spin deflects those moving winds and ocean waters into curved global pathways (the Coriolis effect). As shown in the climate comparison, Valentia Island in Ireland and Battle Harbour in Canada share nearly the same latitude (52°N), yet warm water carried northeast by the North Atlantic Drift keeps Irish winters 17.7°C milder than Labrador winters chilled by the Arctic Labrador Current.",
    guided: {
      prompt:
        "Valentia Island and Battle Harbour sit at almost the same latitude (52°N), yet Valentia averages 7.3°C in January while Battle Harbour averages -10.4°C. What circulation pattern explains this 17.7°C winter gap?",
      choices: [
        "Ireland sits 5,000 meters closer to the Sun during winter months than coastal eastern Canada does",
        "Battle Harbour drifts near the equator during summer before shifting north into winter polar air",
        "The warm North Atlantic Drift warms winds reaching Ireland, while the cold Labrador Current chills Canada",
      ],
      correct: 2,
      hint: "Compare the ocean currents and prevailing winds listed for Valentia Island versus Battle Harbour.",
    },
    practice: {
      prompt:
        "Why does unequal solar heating start global atmospheric circulation between equatorial and polar regions in the first place?",
      choices: [
        "Direct equatorial sunlight warms air so it rises, while slanted polar sunlight leaves dense cold air that sinks",
        "The North Pole receives double the direct overhead solar energy each year compared with equatorial oceans",
        "Dissolved ocean salt reflects equatorial sunlight away, chilling tropical air far below polar temperatures",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each regional climate observation to the physical Earth-system factor producing it.",
      pairs: [
        ["Trade winds curve westward instead of blowing straight north-to-south toward the equator", "Coriolis deflection from Earth's rotation"],
        ["Equatorial Quito stays near 14.0°C year-round while nearby sea-level coasts average 26.5°C", "Higher elevation with thinner, cooler air"],
        ["Warm surface currents drift poleward while cold, salty Arctic water sinks into deep basins", "Density-driven ocean circulation"],
        ["Windward coastal slopes receive heavy rain while inland valleys downwind stay arid", "Prevailing winds crossing mountains (rain shadow)"],
      ],
    },
    check: {
      prompt:
        "A student models global winds by drawing perfectly straight arrows running directly from the North Pole straight south to the equator. Which physical cause is missing from that model?",
      choices: [
        "Gravity pulls all global winds vertically upward into outer space before they reach 30°N",
        "Earth's rotation curves moving air and ocean currents into prevailing angled wind belts and circular ocean gyres",
        "Mountains completely stop air from moving anywhere across open oceans",
      ],
      correct: 1,
    },
    reteach:
      "Build any regional climate explanation in four quick checks: (1) Latitude—how direct is incoming sunlight? (2) Rotation & Winds—which direction do curved prevailing winds blow from, off an ocean or off dry land? (3) Ocean Currents—is a warm tropical current or cold polar current sliding past the coast? (4) Landforms & Elevation—do high mountains cool the air or cast a dry rain shadow downwind?",
    transfer: {
      setting: "Peruvian coastal desert study",
      prompt:
        "Lima, Peru sits in the tropics at 12°S right beside the Pacific Ocean, yet the cold Humboldt Current streams northward from Antarctic waters past its shore. How does that current influence Lima's regional climate?",
      choices: [
        "Warm Antarctic water heats coastal air rapidly, triggering heavy tropical rainforest rainstorms every week",
        "The cold ocean current cancels Earth's spin along the coast, forcing prevailing winds straight eastward",
        "Cold surface water chills coastal air and limits evaporation, creating mild, foggy desert conditions at 12°S",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which complete climate model accounts for both the Ireland–Labrador contrast and the Quito–coastal Ecuador contrast in the stimulus table?",
      choices: [
        "Uneven solar heating and Earth's rotation drive winds and currents, while ocean temperature and elevation set regional climate",
        "Latitude alone determines every city's climate identically, so locations near the same parallel share equal winter temperatures",
        "Deep ocean currents flow strictly downhill from high Andean peaks like Quito straight across the Atlantic toward Ireland",
      ],
      correct: 0,
      rubric: {
        what: "Model how uneven solar heating, Earth's rotation, ocean currents, and landforms generate regional climate patterns",
        notYet: "Treats latitude as the sole control on climate or omits Earth's rotation and ocean-current heat transport.",
        partly: "Explains either uneven solar heating or ocean-current transport accurately, needing one cue to integrate Coriolis deflection or elevation effects.",
        yes: "Integrates uneven heating, rotational deflection, ocean currents, prevailing winds, and altitude to explain regional climate contrasts with data.",
      },
    },
  },

  "ngss.ms-ess3-1.g6": {
    materials: "geologic resource overlay maps, aquifer cross-sections, and formation-timescale tables",
    stimulus:
      "Three-Basin Geologic Resource Distribution Survey\nBasin 1 (Ancient Volcanic Subduction Zone): Copper and silver ore veins deposited inside fractured rock where magma-heated, mineral-rich water once circulated.\nBasin 2 (Buried Marine Shale & Ancient Swamp): Petroleum, natural gas, and thick coal seams cooked from buried organic marine algae and wetland forests over 60 to 300 million years.\nBasin 3 (Porous Sandstone over Tight Clay Shale): Freshwater aquifer recharged by mountain snowmelt at 7 million m³/year, currently pumped by farms and towns at 12 million m³/year.",
    teach:
      "Mineral ores, fossil fuels, and underground freshwater are not sprinkled evenly like salt across Earth's continents. Each resource sits where specific past or present geoscience processes concentrated it. Hydrothermal veins of copper and gold form near magma chambers along tectonic plate boundaries; coal, oil, and natural gas accumulate only where ancient swamps or marine plankton were buried under thick sediment and transformed over tens of millions of years; high-yield aquifers form where permeable sandstone traps infiltrating rainwater above impermeable clay or shale. Because these formation timescales span millions of years—or because pumping outpaces annual snowmelt recharge—human extraction steadily depletes local supplies.",
    guided: {
      prompt:
        "According to the Three-Basin Survey, why are concentrated copper and silver deposits found in Basin 1 rather than evenly distributed across Basin 2 and Basin 3?",
      choices: [
        "Past magma intrusions along a subduction zone heated mineral-rich fluids that precipitated copper and silver veins inside fractured volcanic rock",
        "Ancient wetland ferns in Basin 1 absorbed dissolved silver from rain clouds and turned into solid metal",
        "Modern irrigation pumps in Basin 3 flushed all regional copper ore sideways into Basin 1",
      ],
      correct: 0,
      hint: "Look at the specific past geoscience process described in Basin 1's survey entry.",
    },
    practice: {
      prompt:
        "In Basin 3, snowmelt recharges the sandstone aquifer by 7 million m³ per year while pumping removes 12 million m³ per year. What trend does this budget predict for Basin 3's groundwater supply?",
      choices: [
        "Groundwater storage expands by 5 million m³ yearly because deep shale generates extra freshwater",
        "The aquifer loses a net 5 million m³ annually, causing the water table to drop steadily as extraction outpaces recharge",
        "Aquifer volume stays permanently constant because rainwater refills pumped wells instantaneously",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each natural resource to the specific geoscience process responsible for where it occurs.",
      pairs: [
        ["Thick coal seams buried beneath Appalachian valley strata", "Ancient swamp plants compressed and heated over millions of years"],
        ["Deep freshwater aquifers beneath broad sedimentary plains", "Porous sandstone layers trapping infiltrating rain and meltwater"],
        ["Copper and gold veins threading western mountain belts", "Magma-heated hydrothermal fluids precipitating metals in rock cracks"],
        ["Nutrient-rich farmland soils coating broad river deltas", "Repeated seasonal floods depositing fine mineral silt"],
      ],
    },
    check: {
      prompt:
        "Earth's rock cycle and sediment burial still operate today, yet scientists classify crude oil, coal, and copper ore as nonrenewable on human timescales. Why?",
      choices: [
        "Plate tectonics and river deposition stopped functioning completely after humans invented mining",
        "Nonrenewable resources can never occur naturally outside artificial factory laboratories",
        "Geologic burial, heating, and hydrothermal concentration require millions of years, whereas human extraction consumes deposits in decades",
      ],
      correct: 2,
    },
    reteach:
      "Connect every unevenly distributed Earth resource to its geologic recipe. Ask two questions: 'What past or present Earth process concentrated this resource here?' (volcanic fluids for metallic ores, buried organic basins for fossil fuels, porous rock over impermeable rock for aquifers, flood silt for rich soils) and 'How does its natural refill timescale compare with human extraction rate?' Whenever extraction beats refill, supplies decline.",
    transfer: {
      setting: "county municipal well siting",
      prompt:
        "Town hydrologists evaluate two test-drilling sites: Site Alpha rests above 45 meters of porous sandstone sitting on impermeable clay shale, whereas Site Beta sits directly on solid unfractured granite bedrock. Which site provides a far more reliable groundwater supply, and why?",
      choices: [
        "Site Alpha, because interconnected pore spaces in sandstone store abundant infiltrating water sealed above tight shale",
        "Site Beta, because solid unfractured granite holds open pockets of underground ocean water",
        "Both sites hold identical water volumes because groundwater spreads uniformly through all rock types",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A peer claims every state could pump its own oil and mine its own copper simply by drilling deep enough holes. Which evidence-based explanation refutes that claim?",
      choices: [
        "States lacking oil or copper merely have thicker surface soil hiding identical underground deposits of every resource",
        "Ores, fuels, and aquifers sit unevenly because each requires specific tectonic, sedimentary, or hydrologic processes",
        "All metallic copper ores and crude petroleum reserves form strictly within 10 kilometers of modern ocean coastlines",
      ],
      correct: 1,
      rubric: {
        what: "Use geologic evidence to explain why mineral, energy, and groundwater resources are unevenly distributed and depleted by extraction",
        notYet: "Assumes resources lie evenly beneath Earth's crust or overlooks the distinct geologic processes and long timescales that concentrate them.",
        partly: "Links one resource (such as oil or groundwater) to a geologic formation process, needing one cue to address uneven distribution or extraction versus recharge.",
        yes: "Explains with geologic evidence how distinct past and present processes concentrate ores, fossil fuels, and aquifers unevenly and why over-extraction depletes them.",
      },
    },
  },

  "ngss.ms-ess3-2.g6": {
    materials: "historical hazard frequency maps, precursor-signal charts, and mitigation engineering cards",
    stimulus:
      "Pacific Rim Natural Hazard Monitoring Log\nMount Cinder Volcano: 14 days pre-eruption, seismographs logged 300+ daily shallow tremors, GPS showed 18 cm dome swelling, and sensors recorded a 5× jump in sulfur dioxide (SO2) gas. Outcome: 12,000 residents evacuated ahead of ashfall.\nRedline Fault Earthquakes: 60-year catalog documents 4 major quakes (M6.5–M7.2) along the mapped fault, with zero reliable days-ahead precursor warning; automated P-wave sensors issue 10 to 25 seconds of shaking notice once rupture begins.\nCoral Bay Hurricanes: Satellites and ocean buoys tracked wind intensity and storm track 5 days ahead of landfall, guiding floodgate closures and coastal evacuation.",
    teach:
      "Scientists study historical hazard maps and live sensor streams to answer two life-saving questions: where catastrophic events are likely to strike, and whether warning signs can forecast when one is imminent. Some hazards—like hurricanes tracked by satellite or volcanoes producing tremor swarms, ground swelling, and SO2 spikes—give days of advance warning for evacuations. Others—like earthquakes—cannot be forecast days ahead, yet decades of fault-zone records map exactly where severe shaking recurs. Engineers translate both kinds of data into protective technologies, from tsunami ocean buoys and automated P-wave gas shutoffs to base-isolated buildings and elevated coastal floodgates.",
    guided: {
      prompt:
        "Compare Mount Cinder Volcano with Redline Fault in the monitoring log. How do hazard data guide preparedness differently for these two hazards?",
      choices: [
        "Both volcanoes and fault earthquakes release identical 14-day SO2 gas spikes and swelling domes before shaking",
        "Volcanic tremors and gas spikes allow days-ahead warnings, while fault catalogs guide seismic codes and P-wave alerts",
        "Sixty-year fault catalogs guarantee Redline Fault has released all stress and will stay quiet for 60 more years",
      ],
      correct: 1,
      hint: "Contrast the precursor signals recorded at Mount Cinder with the lack of days-ahead precursors along Redline Fault.",
    },
    practice: {
      prompt:
        "Because Redline Fault ruptures occur without days of advance warning, which paired mitigation technology directly uses fault-hazard data and P-wave detection to limit injury and damage?",
      choices: [
        "Installing angled metal rooftop vanes that bounce incoming seismic waves safely back toward the ocean",
        "Drilling vertical air vents along streets to hold underground tectonic fault blocks apart permanently",
        "Base-isolated buildings designed for mapped shaking plus automated P-wave alerts that stop trains and shut gas valves",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each natural-hazard monitoring dataset to the forecasting or mitigation strategy it directly guides.",
      pairs: [
        ["Deep-ocean pressure buoys sensing an abrupt sea-surface wave after an offshore quake", "Issuing coastal tsunami evacuation alerts"],
        ["50-year river flood-stage maps outlining neighborhoods inundated every decade", "Designing raised building foundations and restored floodplains"],
        ["Volcano tiltmeters and gas spectrometers climbing sharply over ten days", "Forecasting an imminent eruption and clearing hazard zones"],
        ["Doppler radar showing intense low-level rotation inside a supercell storm", "Activating tornado sirens and shelter notifications"],
      ],
    },
    check: {
      prompt:
        "After reviewing 100 years of seismic and storm-surge records along an estuary, structural engineers add deep bedrock piers and flexible steel expansion joints to a new bridge. Why is that investment scientifically justified even without knowing the date of the next disaster?",
      choices: [
        "Long-term location and magnitude histories quantify the extreme physical forces the bridge must withstand during its service life",
        "Flexible bridge joints eliminate hurricanes and earthquakes completely across the entire coastline",
        "Hundred-year records guarantee that major quakes strike exclusively on predictable calendar anniversaries",
      ],
      correct: 0,
    },
    reteach:
      "Divide natural hazard science into two complementary tools: FORECASTING (using historical tracks plus real-time sensors like satellites, buoys, tiltmeters, and radar to estimate likelihood, path, and timing) and MITIGATION TECHNOLOGY (using mapped hazard intensity to build safer structures, levees, warning networks, and shutoff valves). Even when exact timing cannot be predicted—as with earthquakes—mapping WHERE and HOW STRONGLY hazards strike still saves thousands of lives.",
    transfer: {
      setting: "burned-watershed debris-flow planning",
      prompt:
        "Following a severe summer wildfire that burned vegetation off steep slopes above Pine Ridge, scientists pair winter storm rainfall forecasts with hillslope soil-moisture gauges. What compound hazard does this monitoring forecast, and what mitigation follows?",
      choices: [
        "Molten volcanic lava emerging from charred pine roots, guiding installation of thick hillside glass barriers",
        "Severe mudslide and debris-flow risk when heavy rain hits bare slopes, guiding evacuations and catchment basins",
        "Permanent winter drought across Pine Ridge, allowing road crews to pave over every hillside storm drain",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which evidence-based statement accurately summarizes how studying natural hazard data reduces catastrophic harm?",
      choices: [
        "Hazard catalogs help only after disasters pass because past locations and live sensors rarely guide future preparedness",
        "Modern ground sensors forecast the exact hour of every major earthquake weeks ahead, removing the need for seismic codes",
        "Historical risk maps and live precursor data forecast where and sometimes when hazards strike, guiding warnings and safer designs",
      ],
      correct: 2,
      rubric: {
        what: "Analyze historical and real-time natural hazard data to forecast risk and inform damage-reducing technologies",
        notYet: "Assumes all hazards can be predicted days ahead with certainty or overlooks how spatial history guides engineering mitigation.",
        partly: "Identifies either precursor forecasting or structural mitigation accurately, needing one cue to connect both to specific hazard datasets.",
        yes: "Distinguishes hazards with multi-day precursors from hazards mapped by spatial likelihood and links both data types to effective mitigation technologies.",
      },
    },
  },

  "ngss.ms-ess3-3.g6": {
    materials: "watershed water-quality kits, stormwater-mitigation design sheets, and before-after sampling tables",
    stimulus:
      "Oak Creek Stormwater Runoff Pilot Study\nIdentified Human Impact: Impervious school parking asphalt washes warm oil droplets, fine silt, and turf fertilizer straight into Oak Creek during rainstorms.\nBaseline Sampling (3 storms pre-project): Mean turbidity = 54 NTU | Mean dissolved nitrate = 9.6 mg/L | Sensitive aquatic insect diversity = 4 species.\nMitigation Intervention: Convert 30% of edge asphalt into permeable pavers and plant a 6-meter native sedge rain garden at the outfall.\nPost-Project Sampling (3 comparable storms after 1 year): Mean turbidity = 18 NTU | Mean dissolved nitrate = 3.2 mg/L | Sensitive aquatic insect diversity = 9 species.",
    teach:
      "Reducing a human impact on the environment takes more than good intentions—it requires a repeatable scientific method that both monitors the problem and tests whether an intervention works. First, engineers and scientists measure baseline indicators before making any change, just as the Oak Creek team recorded storm turbidity (54 NTU), dissolved nitrate (9.6 mg/L), and aquatic insect diversity across three storms. Second, they apply a targeted design—permeable pavers and a native sedge rain garden—to slow runoff and filter pollutants into soil. Third, they repeat identical measurements under comparable storms afterward to verify measurable improvement and refine weak spots.",
    guided: {
      prompt:
        "Why did the Oak Creek study measure turbidity, nitrate, and aquatic insect diversity during three storms BEFORE constructing the rain garden?",
      choices: [
        "Baseline water samples physically absorb dissolved fertilizer out of creek flow before rain gardens are built",
        "Pre-project storm monitoring blocks rainstorms from washing asphalt oil across the parking lot during construction",
        "Baseline readings set a clear before-change reference so later storm tests verify whether the rain garden cut pollution",
      ],
      correct: 2,
      hint: "Think about how you would know whether 18 NTU and 3.2 mg/L after one year actually represent an improvement.",
    },
    practice: {
      prompt:
        "Compare the baseline and post-project data in the Oak Creek study. What quantitative change in dissolved nitrate confirms the rain garden and permeable pavers reduced nutrient runoff?",
      choices: [
        "Dissolved nitrate dropped 6.4 mg/L (from 9.6 to 3.2 mg/L) as turbidity fell to 18 NTU and insect diversity rose",
        "Dissolved nitrate tripled from 3.2 mg/L to 9.6 mg/L because native sedge roots leaked extra fertilizer into runoff",
        "Dissolved nitrate stayed frozen at 54 mg/L while sensitive aquatic insect populations vanished from the stream",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each action in a river-plastic mitigation plan to its stage in a science-based monitoring and reduction method.",
      pairs: [
        ["Counting baseline plastic items per 100 m of creek bank over four weeks", "Establishing baseline impact data"],
        ["Installing stainless mesh trash traps at five downtown storm-drain outfalls", "Deploying a targeted mitigation solution"],
        ["Weighing captured litter and re-surveying downstream banks after each storm", "Monitoring effectiveness over time"],
        ["Widening mesh slots on Trap 3 after autumn leaves caused overflow during heavy rain", "Refining the method using monitoring data"],
      ],
    },
    check: {
      prompt:
        "A city plants shade trees to cool an urban asphalt plaza, compares one sunny July baseline reading (46°C) against one cloudy December reading (12°C), and claims trees cooled the plaza by 34°C. What scientific flaw invalidates that monitoring plan?",
      choices: [
        "Standard surface thermometers stop working reliably whenever winter air drops below freezing in December",
        "Comparing summer to winter mixes seasonal weather with shade; follow-up readings must match season and weather",
        "Urban shade trees warm dark asphalt during summer months, making baseline July sampling scientifically unhelpful",
      ],
      correct: 1,
    },
    reteach:
      "A solid environmental-impact method follows four linked steps: (1) Pinpoint the measurable harm and collect baseline data; (2) Design a science-based reduction targeting the cause; (3) Collect post-change monitoring data under matching seasonal and weather conditions; (4) Inspect the trend and adjust the solution if gaps remain. Without comparable before-and-after measurements, nobody can tell whether a solution truly helped.",
    transfer: {
      setting: "cafeteria food-waste reduction audit",
      prompt:
        "Sixth graders aim to cut methane emissions from school cafeteria food scraps going to landfills. They weigh discarded lunch waste for ten school days (baseline: 42 kg/day), introduce right-sized scoops, a sealed share table, and compost bins, then weigh landfill scraps for ten matching days (16 kg/day). Why is this method scientifically valid?",
      choices: [
        "It replaces daily trash scales with brief student polls asking whether lunchroom tables appeared tidier",
        "It removes any need for cafeteria composting bins once the very first day of weighing finishes cleanly",
        "It logs baseline scrap mass, applies targeted reduction steps, and tracks measurable drops over matching ten-day spans",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Lakefront homes with fertilized lawns extending right to the shore are experiencing worsening summer algae blooms. Which science-based method both monitors and minimizes this human impact?",
      choices: [
        "Measure baseline storm phosphorus and clarity, plant native shoreline buffers to filter runoff, and keep sampling storms to refine gaps",
        "Add blue lake dye before summer holidays so murky algae water appears clearer from shore without tracking storm phosphorus",
        "Plant narrow grass strips once and halt all water testing permanently because any shoreline plants eliminate 100% of runoff",
      ],
      correct: 0,
      rubric: {
        what: "Design a science-based monitoring and mitigation method to track and reduce a specific human environmental impact",
        notYet: "Proposes a general cleanup wish without baseline indicators, comparable follow-up measurements, or a cause-targeted intervention.",
        partly: "Names a sensible environmental mitigation or monitoring metric, needing one cue to pair comparable before-and-after measurements with iterative refinement.",
        yes: "Designs a complete plan linking baseline measurements, a targeted mitigation intervention, matched post-intervention monitoring, and data-driven adjustment.",
      },
    },
  },

  "ngss.ms-ess3-4.g6": {
    materials: "population-by-consumption tables, watershed demand charts, and resource-footprint worksheets",
    stimulus:
      "Twin-Valley Freshwater Demand Table (Shared Sustainable River Limit: 240 million L/day)\nValley A (Year 2000): Population 400,000 | Per-person use 300 L/day | Total demand = 120 million L/day (50% of limit)\nValley A (Year 2025): Population 600,000 | Per-person use 350 L/day | Total demand = 210 million L/day (87.5% of limit)\nValley B (Year 2000): Population 400,000 | Per-person use 300 L/day | Total demand = 120 million L/day (50% of limit)\nValley B (Year 2025): Population 600,000 | Per-person use 200 L/day (efficient fixtures + drip irrigation) | Total demand = 120 million L/day (50% of limit)",
    teach:
      "Human demand on Earth's freshwater, forests, minerals, and atmosphere grows through two multiplying drivers: how many people live in a region (population size) and how much each person consumes (per-capita use). Together, `total demand = population × per-person consumption`. In the Twin-Valley Freshwater Demand Table, both valleys grew from 400,000 to 600,000 residents between 2000 and 2025. Valley A also increased per-person use to 350 L/day, pushing river withdrawal to 210 million L/day—87.5% of the sustainable limit. Valley B held total demand flat at 120 million L/day by adopting efficient fixtures and drip irrigation that lowered per-person use from 300 to 200 L/day.",
    guided: {
      prompt:
        "Compare Valley A and Valley B in Year 2025. Both valleys house 600,000 residents, yet Valley A withdraws 90 million L/day more river water than Valley B. Which evidence explains that gap?",
      choices: [
        "Demand equals population times per-person use: Valley B dropped to 200 L/day while Valley A rose to 350 L/day",
        "Valley A's watershed gained an extra 90 million L/day of afternoon thunderstorm rain throughout Year 2025",
        "Rising human population stops altering regional water demand once a valley exceeds 500,000 total residents",
      ],
      correct: 0,
      hint: "Multiply 600,000 residents by each valley's Year 2025 per-person water use and subtract the totals.",
    },
    practice: {
      prompt:
        "If Valley A keeps pumping 210 million L/day (87.5% of the river's sustainable flow limit), what ecological impact is most likely during a dry summer drought?",
      choices: [
        "Lower river water levels expand wetland marshes and double downstream salmon spawning habitat",
        "Severely reduced river flow shrinks aquatic habitats, warms shallow water, and slows downstream groundwater recharge",
        "High human withdrawals automatically trigger summer thunderstorms that restore river volume",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each regional change by whether it increases total human pressure on Earth's systems or reduces/offsets that pressure.",
      pairs: [
        ["Regional population doubles while average household electricity use rises 25%", "Increases pressure on Earth's systems"],
        ["A growing city upgrades transit and building insulation, cutting per-person fuel use in half", "Reduces or offsets pressure"],
        ["Higher per-person demand for lumber and beef accelerates clearing of native woodlands", "Increases pressure on Earth's systems"],
        ["Manufacturers redesign shipping boxes to use 40% less virgin pulp and recycle fibers", "Reduces or offsets pressure"],
      ],
    },
    check: {
      prompt:
        "Region X has 30 million people emitting 8.0 metric tons of CO2 per person yearly (240 million tons total). Region Y has 120 million people emitting 1.5 metric tons per person yearly (180 million tons total). Which evidence-based argument is accurate?",
      choices: [
        "Region Y automatically places heavier stress on the atmosphere strictly because its total resident count is larger",
        "Both regions produce identical total atmospheric impacts because per-person averages cancel out population totals",
        "Despite having one-fourth Region Y's population, Region X emits 60 million more tons yearly due to 5× higher per-person use",
      ],
      correct: 2,
    },
    reteach:
      "Always check BOTH multipliers before arguing about human resource impacts: Population × Per-Person Use = Total System Demand. If population rises while per-person use stays the same or climbs, total pressure on land, water, and air rises sharply. Conversely, conservation habits and efficient technologies can shrink per-person use enough to stabilize or even lower total demand as communities grow.",
    transfer: {
      setting: "metro landfill capacity audit",
      prompt:
        "A metro area grew from 100,000 to 120,000 residents over ten years, yet curbside composting and reusable packaging reduced per-person landfill trash from 2.5 kg/day to 1.8 kg/day. How did total daily landfill waste change?",
      choices: [
        "Total waste fell by 34,000 kg/day (250,000 to 216,000 kg/day) as lower per-person trash beat 20% growth",
        "Total daily landfill waste increased by 20,000 kg/day because growing populations always send more trash to landfills",
        "Total daily landfill waste dropped straight to zero kilograms once per-person trash fell below 2.0 kg/day",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which evidence-backed argument best explains how human population growth and per-person resource consumption together affect Earth's systems?",
      choices: [
        "Per-person consumption habits have no measurable impact on rivers or forests unless regional population triples simultaneously",
        "Population growth and per-person use multiply total resource demand and habitat strain unless efficiency cuts per-person use",
        "Earth's freshwater aquifers, forests, and fertile soils regenerate instantaneously to match any rise in human consumption",
      ],
      correct: 1,
      rubric: {
        what: "Argue from quantitative evidence how population size and per-person consumption jointly impact Earth's systems",
        notYet: "Considers only population count or only personal habits while overlooking how the two factors multiply into total resource demand.",
        partly: "Computes or compares total demand accurately for one region, needing one cue to link total extraction to concrete ecosystem impacts.",
        yes: "Uses population × per-person consumption calculations and ecosystem evidence to argue how both factors shape stress on Earth's systems.",
      },
    },
  },

  "ngss.ms-ess3-5.g6": {
    materials: "140-year global temperature anomaly graphs, atmospheric CO2 ice-core plots, and solar-output logs",
    stimulus:
      "Global Temperature & Climate Forcing Record (1880–2020)\nGlobal Surface Temperature Anomaly (vs. 1880–1900 baseline): 1880 = 0.0°C | 1940 = +0.2°C | 1980 = +0.4°C | 2020 = +1.1°C\nAtmospheric CO2 Concentration: 1880 = 290 ppm | 1940 = 311 ppm | 1980 = 339 ppm | 2020 = 414 ppm\nTotal Solar Irradiance (Sun output): 1880 = 1360.7 W/m² | 1940 = 1361.2 W/m² | 1980 = 1361.4 W/m² | 2020 = 1360.8 W/m² (small 11-year cycle; slightly lower since 1980)\nMajor Explosive Volcanoes (e.g., Mt. Pinatubo, 1991): Short 1–2 year cooling dip (~0.3°C) from reflective stratospheric sulfate droplets.",
    teach:
      "Global average surface temperature climbed about +1.1°C between 1880 and 2020—with the steepest rise arriving after 1980. Strong scientific thinking does not stop at noticing a rising line; it poses sharp, evidence-seeking questions to test competing explanations. Could a brighter Sun explain post-1980 warming? The irradiance log shows solar output actually ticked slightly downward from 1361.4 to 1360.8 W/m² after 1980. Could volcanoes cause long-term warming? Large eruptions briefly cool Earth for one to two years. Asking targeted questions about carbon-isotope fingerprints, infrared heat trapping, and human fossil-fuel emissions clarifies why greenhouse gases stand out as the primary driver.",
    guided: {
      prompt:
        "Looking at the 1980–2020 columns—where global temperature jumped +0.7°C while solar output edged down from 1361.4 to 1360.8 W/m²—which question best tests natural solar variation against rising CO2?",
      choices: [
        "Which North American city experienced the sunniest outdoor picnic afternoon during the summer of 1980?",
        "With solar output dipping slightly after 1980, what evidence shows CO2 rising from 339 to 414 ppm trapped extra heat?",
        "Why did weather stations stop logging any outdoor surface air temperatures between the years 1880 and 1940?",
      ],
      correct: 1,
      hint: "Pick the question that directly contrasts flat solar output with rising CO2 and heat-trapping evidence.",
    },
    practice: {
      prompt:
        "Which clarifying question best helps scientists verify that human fossil-fuel combustion—rather than natural volcanic vents—caused atmospheric CO2 to climb from 290 ppm to 414 ppm?",
      choices: [
        "Do active volcanic islands attract more summer visitors each year than inland coal-mining towns?",
        "Which line colors make century-long climate graphs easiest to read when printed in middle-school textbooks?",
        "How do atmospheric carbon-isotope ratios and emissions records separate fossil-fuel CO2 from volcanic CO2?",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each student question by whether it sharpens scientific evidence on century-scale global warming or does not clarify climate-trend evidence.",
      pairs: [
        ["How did 1991 Mount Pinatubo aerosols briefly cool global averages while the multi-decade trend kept rising?", "Sharpens climate-warming evidence"],
        ["Why did our town get one cold snowstorm during the second Tuesday of January?", "Does not clarify climate-trend evidence"],
        ["How closely do global ocean heat-content and glacier-retreat records match land thermometer warming since 1900?", "Sharpens climate-warming evidence"],
        ["Which coastal resort offers the cheapest July hotel rates during heat waves?", "Does not clarify climate-trend evidence"],
      ],
    },
    check: {
      prompt:
        "A blog post points to the 0.3°C cooling dip after Mount Pinatubo erupted in 1991 and claims Earth is not warming. Which evidence-focused question best challenges that cherry-picked reasoning?",
      choices: [
        "Across the full 140-year global dataset rather than a two-year volcanic dip, what multi-decade warming trend appears?",
        "Could Mount Pinatubo have erupted in 1880 instead of 1991 if historic mapmakers misdated the eruption logs?",
        "Why do cooled dark volcanic basalt rocks absorb more noon sunlight than pale coastal sandstone beaches?",
      ],
      correct: 0,
    },
    reteach:
      "A sharp climate-evidence question follows three criteria: (1) It looks at long-term global patterns (decades to centuries), not one local storm; (2) It compares specific measurable factors—solar output, volcanic aerosols, CO2, methane, land-use change—against the temperature record; and (3) It asks what additional physical measurements (such as satellite infrared spectra, ice cores, ocean heat, or isotope ratios) confirm cause and effect.",
    transfer: {
      setting: "school climate-scientist Q&A panel",
      prompt:
        "A visiting atmospheric scientist displays century-long graphs of Arctic sea-ice loss, fossil-fuel combustion, tropical deforestation, and methane levels. Which audience question best sharpens the evidence on human warming drivers?",
      choices: [
        "Which brand of insulated winter parka do Arctic climate researchers prefer wearing during February fieldwork?",
        "What share of added warming since 1950 comes from fossil-fuel burning compared with methane and deforestation?",
        "Why does cold Arctic ocean water taste saltier than fresh runoff water melted from summer mountain glaciers?",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Reviewing the 1880–2020 record (+1.1°C warming, CO2 up 124 ppm, flat solar output, brief volcanic dips), which question best guides a rigorous investigation into what drove the past century's global temperature rise?",
      choices: [
        "Which single afternoon in 2020 felt warmer in our school courtyard compared with yesterday's weather report?",
        "Why do middle-school students disagree over whether hot summer afternoons or cool autumn evenings feel nicer?",
        "How do solar output, satellite infrared heat-trapping data, and human emissions explain the +1.1°C rise since 1880?",
      ],
      correct: 2,
      rubric: {
        what: "Pose clarifying, evidence-focused scientific questions about natural and human factors driving century-scale global warming",
        notYet: "Asks opinion questions or focuses on single-day local weather instead of long-term global climate evidence.",
        partly: "Asks a relevant question about CO2 or temperature trends, needing one cue to test competing natural and human drivers with measurable evidence.",
        yes: "Poses precise scientific questions that test solar, volcanic, and human greenhouse-gas evidence against the 140-year global warming record.",
      },
    },
  },

  // =========================================================================
  // GRADE 6 SCIENCE — ENGINEERING IN SCIENCE (4 skills — first 3 here)
  // =========================================================================

  "ngss.ms-ets1-1.g6": {
    materials: "engineering design briefs, criteria-vs-constraints sorting boards, and impact checklists",
    stimulus:
      "Rural Clinic Vaccine Carrier Design Brief\nContext: Community nurses walk 14 km in 35°C outdoor heat delivering heat-sensitive vaccines without grid electricity.\nRelevant Science Principles: Thermal energy moves from warm outdoor air into cooler interiors via conduction, convection, and radiation; reflective outer coatings and trapped-air layers slow heat flow.\nSpecified Targets & Limits:\n- Keep internal vaccine vials strictly between 2°C and 8°C for at least 24 hours.\n- Total loaded carrier mass must not exceed 3.5 kg; unit material cost must stay at or under $20.\n- Use durable, non-toxic, reusable or recyclable insulation with zero ozone-depleting foam propellants.",
    teach:
      "Successful engineering starts long before anyone picks up glue or tools—it starts by defining the problem with sharp precision. Two terms anchor every strong design brief: criteria describe the measurable performance features a solution must achieve to succeed (such as holding vaccines between 2°C and 8°C for 24 hours), while constraints set strict boundaries on resources, safety, physics, and impacts (such as mass under 3.5 kg, cost under $20, and non-toxic recyclable materials). Grounding the brief in relevant science principles—here, conduction, convection, and radiation—and weighing effects on people and ecosystems prevents clever prototypes from causing hidden harm.",
    guided: {
      prompt:
        "Using the Rural Clinic Vaccine Carrier Design Brief, which pairing accurately distinguishes a measurable performance criterion from a design constraint?",
      choices: [
        "Criterion: keeping material cost under $20; Constraint: making nurses enjoy walking 14 km",
        "Criterion: using zero ozone-depleting foams; Constraint: stopping heat from moving through air",
        "Criterion: keeping vaccine vials between 2°C and 8°C for 24 hours; Constraint: limiting loaded mass to 3.5 kg and cost to $20",
      ],
      correct: 2,
      hint: "Separate what the carrier must DO well (performance target) from the hard limits on mass, budget, and materials.",
    },
    practice: {
      prompt:
        "Why does the vaccine carrier brief explicitly require non-toxic, recyclable insulation with zero ozone-depleting foam propellants in addition to temperature and weight limits?",
      choices: [
        "Precise problem definitions weigh human health and ecological impacts alongside technical cooling targets",
        "Non-toxic recyclable foams naturally keep ice frozen indefinitely without slowing conduction or radiation",
        "Environmental safety rules replace temperature bounds so teams no longer need to test 24-hour stability",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each specification for a flooded-creek pedestrian footbridge as a performance criterion, a resource/environmental constraint, or a relevant science principle.",
      pairs: [
        ["Bridge deck must carry a 900 kg load without sagging more than 2 cm", "Performance criterion"],
        ["Total construction cost cannot exceed $4,500 using locally sourced timber", "Design constraint"],
        ["Triangular truss geometry distributes downward compression and tension loads", "Relevant science principle"],
        ["Bridge abutments must stay outside creek gravel to protect spawning trout", "Design constraint"],
      ],
    },
    check: {
      prompt:
        "A team writes an initial problem statement: 'Design a really nice cooler that keeps medicine chilly.' What critical elements must be added before prototyping begins?",
      choices: [
        "A colorful team crest and an agreement to select whichever smooth plastic foam looks cleanest in class",
        "Exact temperature bounds (2°C–8°C), 24-hour duration, mass and cost caps, heat-transfer laws, and material safety",
        "A rule limiting prototype testing strictly to an air-conditioned 18°C classroom rather than 35°C heat",
      ],
      correct: 1,
    },
    reteach:
      "Audit any engineering problem statement with four quick labels: (1) CRITERIA—what measurable job must the solution perform, with exact numbers? (2) CONSTRAINTS—what limits on cost, size, mass, time, or materials cannot be crossed? (3) SCIENCE PRINCIPLES—what physical or biological laws govern how it works? (4) HUMAN & NATURE IMPACTS—how do we keep users safe and prevent environmental harm?",
    transfer: {
      setting: "schoolyard wind-resistant shade canopy",
      prompt:
        "Students define a problem to build a shade shelter beside a sunny middle-school court where autumn gusts reach 65 km/h. Which specification combines a physical science principle with precise user and budget constraints?",
      choices: [
        "Drape a thin cloth sheet over flexible rods so gusts blow the canopy away harmlessly whenever autumn wind picks up",
        "Construct a heavy windowless concrete shelter priced at $90,000 that closes off nearby wheelchair access ramps",
        "Anchor supports against 65 km/h uplift while shading 25 m² with UV fabric under $1,200 and keeping wheelchair access clear",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An engineering club defines a portable solar water-pasteurization pouch for trail hikers. Which problem definition spells out criteria, constraints, science principles, and environmental impacts precisely?",
      choices: [
        "Absorb solar heat to warm 1 L to >= 65°C for 10 min, <= 1.2 kg, <= $18, using reusable food-safe plastic with zero waste",
        "Create an attractive hiking container that warms mountain creek water comfortably whenever trail walkers pause for lunch",
        "Boil 20 liters of stream water with a heavy $150 gasoline burner while overlooking exhaust fumes and spilled trail fuel",
      ],
      correct: 0,
      rubric: {
        what: "Define an engineering design problem precisely with quantified criteria, constraints, scientific principles, and human/environmental impacts",
        notYet: "Writes vague goals ('good', 'chilly') or omits measurable constraints, science principles, or community and ecological impacts.",
        partly: "Lists measurable criteria and budget or mass constraints accurately, needing one cue to include science principles or environmental impacts.",
        yes: "Specifies quantified criteria, hard constraints, governing science principles, and safety or ecological impacts in one precise engineering brief.",
      },
    },
  },

  "ngss.ms-ets1-2.g6": {
    materials: "weighted decision matrices, prototype test logs, and constraint-screening checklists",
    stimulus:
      "Portable Emergency Water-Filter Evaluation Matrix\nHard Constraints: Cost <= $15 | Output turbidity <= 5 NTU (from 80 NTU muddy input) | Dry mass <= 600 g\nWeighted Criteria (1 = low to 5 = high): Flow Rate (×2), Ease of Cleaning (×1), Field Durability (×2)\nPrototype A (Clay Pot): $11 (PASS) | 3 NTU (PASS) | 580 g (PASS) | Flow 2 (×2=4) + Clean 4 (×1=4) + Durable 2 (×2=4) = 12 pts\nPrototype B (Sand + Biochar Tube): $13 (PASS) | 4 NTU (PASS) | 490 g (PASS) | Flow 4 (×2=8) + Clean 3 (×1=3) + Durable 4 (×2=8) = 19 pts\nPrototype C (Ceramic Pump): $28 (EXCEEDS $15 CAP) | 1 NTU (PASS) | 420 g (PASS) | Flow 5 (×2=10) + Clean 5 (×1=5) + Durable 5 (×2=10) = 25 pts",
    teach:
      "When multiple competing designs claim to solve the same problem, engineers do not pick the prettiest prototype or vote by gut feeling—they run a systematic evaluation process. Step one is constraint screening: any design that breaks a hard constraint (budget cap, safety limit, or required performance threshold) is disqualified unless redesigned. Step two is testing every eligible candidate under identical fair conditions and scoring each criterion inside a weighted decision matrix so the highest-priority needs carry greater mathematical weight. On the water-filter matrix, Prototype C posts 25 points yet breaks the $15 cost constraint ($28), leaving eligible Prototype B (19 points) clearly ahead of Prototype A (12 points).",
    guided: {
      prompt:
        "Applying a systematic evaluation process to the Emergency Water-Filter Matrix, which prototype should the engineering team select—and why is Prototype C rejected despite scoring 25 points?",
      choices: [
        "Choose Prototype B (19 pts), because C breaks the $15 cap ($28) while B passes all limits and beats A (12 pts)",
        "Choose Prototype C (25 pts), because high weighted scores automatically override the $15 hard budget limit",
        "Choose Prototype A (12 pts), because lowest purchase cost outweighs both flow rate and field durability scores",
      ],
      correct: 0,
      hint: "Check the Hard Constraints row first before comparing the weighted totals of eligible prototypes.",
    },
    practice: {
      prompt:
        "Between the two constraint-passing filters (Prototypes A and B), which specific weighted criteria earned Prototype B its 7-point lead over Prototype A?",
      choices: [
        "Prototype B edged out Prototype A in Ease of Cleaning (4 vs. 3) while tying Prototype A on both Flow and Durability",
        "Prototype B doubled Prototype A in both ×2 criteria—Flow (8 vs. 4) and Durability (8 vs. 4)—offsetting Cleaning (3 vs. 4)",
        "Prototype B lowered water turbidity down to 1 NTU while Prototype A left muddy water unchanged at 80 NTU",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each step of a systematic design evaluation to the quality safeguard it ensures.",
      pairs: [
        ["Checking all candidates against budget, mass, and safety limits before ranking", "Eliminating constraint-violating designs"],
        ["Multiplying critical criteria like durability by a ×2 priority weight", "Weighting high-impact criteria objectively"],
        ["Running the exact same 80 NTU muddy water batch through all three filters", "Maintaining fair standardized testing"],
        ["Entering measured test numbers rather than voting for a friend's sketch", "Preventing personal bias in selection"],
      ],
    },
    check: {
      prompt:
        "Why must engineering teams agree on criterion weights BEFORE running prototype tests rather than after seeing the scores?",
      choices: [
        "Decision matrices cannot add weighted numbers unless weights are written in blue ink first",
        "Setting weights beforehand guarantees that every single prototype ties with the exact same total score",
        "Locking weights upfront prevents teams from adjusting multipliers afterward to push a favorite prototype into first place",
      ],
      correct: 2,
    },
    reteach:
      "Treat a systematic design evaluation like a two-gate tournament. Gate 1 is Pass/Fail Constraints: did the design obey every cost, mass, safety, and minimum performance rule? Any violation stops at Gate 1. Gate 2 is the Weighted Matrix: score all Gate 1 survivors fairly on identical tests, multiply each score by its pre-agreed priority weight, and sum the totals to uncover the strongest evidence-backed trade-off.",
    transfer: {
      setting: "park trail erosion-barrier selection",
      prompt:
        "Park rangers judge three hillside runoff barriers under a strict $400 budget: Dry-Stone Wall ($650, stops 95% silt, lasts 15 yr), Coir-Log & Native Grass ($310, stops 90% silt, lasts 6 yr), and Plastic Silt Fence ($140, stops 55% silt, tears in 1 yr). Which selection fits a systematic evaluation prioritizing reliable multi-year silt capture within budget?",
      choices: [
        "Coir-Log & Native Grass, because Dry-Stone breaks the $400 cap and Silt Fence scores poorly on silt capture and life",
        "Dry-Stone Wall, because its 15-year lifespan automatically cancels out the park district's strict $400 cost cap",
        "Plastic Silt Fence, because choosing the cheapest upfront hardware is always the top rule in design evaluation",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A team member argues Prototype A should win the water-filter contract simply because clay pots feel traditional. Which systematic evaluation response best resolves the disagreement?",
      choices: [
        "Toss a coin between Prototypes A and B because decision matrices cannot compare clay pots against sand tubes",
        "Follow the agreed constraints and weighted matrix: both pass limits, yet Prototype B beats A 19 to 12 on flow and durability",
        "Remove the durability and flow-rate rows from the scoring sheet until traditional Prototype A moves into first place",
      ],
      correct: 1,
      rubric: {
        what: "Apply a systematic, constraint-first weighted evaluation process to judge competing engineering design solutions",
        notYet: "Chooses a design based on personal preference or selects a high-scoring candidate that violates a hard constraint.",
        partly: "Screens out constraint violations accurately, needing one cue to compute or explain weighted trade-offs among remaining candidates.",
        yes: "Screens hard constraints first, compares standardized test evidence using pre-set criterion weights, and justifies the optimal eligible solution.",
      },
    },
  },

  "ngss.ms-ets1-3.g6": {
    materials: "multi-prototype test comparison tables, component-attribution sheets, and hybrid sketch boards",
    stimulus:
      "Solar Cooker Prototype Test Comparison (60 min noon sun, 500 mL water starting at 22°C)\nGoal: Reach >= 80°C water temperature, stay upright in 25 km/h winds, assemble in <= 5 minutes.\nCooker 1 (Flat-Flap Box): Flat foil flaps, single plastic-wrap lid, white cardboard interior | Peak Temp: 58°C | Setup: 2 min | Wind Stability: High (wide base)\nCooker 2 (Parabolic Dish): Curved foil parabolic reflector, uninsulated open pot, narrow tripod | Peak Temp: 76°C | Setup: 9 min | Wind Stability: Low (tipped in 20 km/h gust)\nCooker 3 (Insulated Box): Small foil flaps, double-pane glass lid + matte-black interior + newspaper insulation | Peak Temp: 71°C | Setup: 3 min | Wind Stability: High (wide base)",
    teach:
      "Rarely does a single first-round prototype beat every success criterion at once. Instead, engineers compare test data across several rival designs to diagnose WHICH exact structural feature created each strength and weakness. In the Solar Cooker Test Comparison, no single cooker reached the 80°C target: Cooker 2 captured the most sunlight with its curved parabolic reflector (76°C) yet tipped over on its narrow tripod, whereas Cooker 3 trapped thermal energy well inside its matte-black insulated box with a double-pane lid and wide wind-stable base (71°C). Combining proven high-performing features from separate designs builds a hybrid stronger than any original entry.",
    guided: {
      prompt:
        "Using the Solar Cooker Test Comparison, which hybrid redesign combines the highest-performing features from separate prototypes to target >= 80°C while staying wind-stable and quick to assemble?",
      choices: [
        "Mount Cooker 1's white cardboard chamber and single plastic lid directly onto Cooker 2's narrow tripod stand",
        "Pair Cooker 2's curved reflectors with Cooker 3's matte-black insulated box, double-pane lid, and wide base",
        "Strip all foil reflectors off Cooker 3 and stretch three loose plastic-wrap layers over an uninsulated pot",
      ],
      correct: 1,
      hint: "Take the feature that concentrated sunlight best in Cooker 2 and combine it with the heat-trapping, wind-stable body of Cooker 3.",
    },
    practice: {
      prompt:
        "Why did Cooker 1 reach only 58°C despite having a wide stable base and 2-minute setup time?",
      choices: [
        "Its wide cardboard footprint blocked Earth's gravity from heating liquid water inside the cooking vessel",
        "Shiny aluminum foil flaps absorbed 100% of noon sunlight and stopped light rays from reaching the pot",
        "Its white interior reflected light outward instead of absorbing it, and its single thin lid leaked heat quickly",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each specific design feature from the solar cooker trials to the performance effect revealed by the test data.",
      pairs: [
        ["Curved parabolic foil reflector (Cooker 2)", "Focused incoming sunlight onto a concentrated cooking zone"],
        ["Double-pane glass lid and newspaper walls (Cooker 3)", "Slowed conductive and convective heat loss"],
        ["Wide flat-bottom box footprint (Cookers 1 & 3)", "Resisted tipping during 20–25 km/h wind gusts"],
        ["Matte-black interior lining (Cooker 3)", "Absorbed light energy and converted it into thermal energy"],
      ],
    },
    check: {
      prompt:
        "Suppose a team builds Hybrid Z by combining Cooker 2's narrow tripod (9 min setup, low wind stability) with Cooker 1's white interior and single plastic lid. What will test data show?",
      choices: [
        "Hybrid Z will perform worse than Cooker 3 because it combines the unstable tripod with the heat-leaking white box",
        "Hybrid Z will automatically exceed 95°C because combining parts from any two designs raises overall performance",
        "Hybrid Z will remain completely steady in wind gusts because white cardboard weighs more than matte-black paper",
      ],
      correct: 0,
    },
    reteach:
      "Before sketching a hybrid design, build a quick Feature-to-Metric table. Circle the highest score in each column (temperature, setup time, stability). Ask: 'Which exact physical part caused that top score?' Pull ONLY those evidence-backed winning features into your new blueprint, and double-check that the combined features physically fit together without creating a new flaw.",
    transfer: {
      setting: "classroom acoustic-panel redesign",
      prompt:
        "Students test three wall panels to quiet cafeteria echo: Panel X (perforated hardwood over foam) cuts echo 65% but weighs 14 kg; Panel Y (recycled felt honeycomb) cuts echo 45%, weighs 3 kg, and snaps onto wall rails; Panel Z (dense cork sheet) cuts echo 35% and resists backpack scuffs. Which hybrid best cuts echo while remaining lightweight and scuff-resistant?",
      choices: [
        "Glue Panel Z's thick solid cork behind Panel X's 14 kg hardwood frame to build a heavy 20 kg wall panel",
        "Pair a thin scuff-resistant perforated cork face with Panel Y's lightweight felt honeycomb core and snap rails",
        "Remove the felt honeycomb core from Panel Y and hang bare aluminum wall rails with zero sound-absorbing backing",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Why is analyzing side-by-side test data from multiple competing prototypes a powerful way to generate a superior next-generation solution?",
      choices: [
        "Comparing several prototypes proves that a team's very first sketch is already optimal without further redesign",
        "Side-by-side metrics let engineers throw away every working feature and build each round from random guesses",
        "Cross-design data show which component drove each strong metric so engineers can merge top features into one hybrid",
      ],
      correct: 2,
      rubric: {
        what: "Analyze test data across multiple prototypes to identify feature-level causes and synthesize an improved hybrid design",
        notYet: "Picks one existing prototype unchanged or merges features without linking them to recorded test performance metrics.",
        partly: "Identifies strong features from two prototypes accurately, needing one cue to cite the specific test metrics justifying the hybrid.",
        yes: "Uses comparative test data to link specific components to performance outcomes and synthesizes a coherent hybrid addressing every criterion.",
      },
    },
  },

  "ngss.ms-ets1-4.g6": {
    materials: "tabletop testing rigs, single-variable iteration logs, and quantitative performance trackers",
    stimulus:
      "Model Wind-Turbine Blade Iteration Log (Constant Fan Wind Speed: 5.0 m/s)\nTrial 1 (Baseline): 3 blades | Pitch angle 10° | Blade length 12 cm -> Output = 1.4 V (rotor barely turned)\nTrial 2 (Adjust pitch only): 3 blades | Pitch angle 25° | Blade length 12 cm -> Output = 3.1 V (+1.7 V gain)\nTrial 3 (Adjust pitch only): 3 blades | Pitch angle 45° | Blade length 12 cm -> Output = 2.2 V (excess drag slowed rotor)\nTrial 4 (Lock best pitch; adjust length): 3 blades | Pitch angle 25° | Blade length 16 cm -> Output = 4.2 V (+1.1 V gain)\nTrial 5 (Lock best pitch & length; adjust count): 4 blades | Pitch angle 25° | Blade length 16 cm -> Output = 3.6 V (extra blade added drag)",
    teach:
      "Engineers rarely guess an optimal design on their first attempt; instead, they build a working scale model or digital simulation that generates quantitative test data across repeated tweaks. In the Model Wind-Turbine Iteration Log, holding fan wind speed steady at 5.0 m/s turns the tabletop rotor into a reliable data generator. Notice the disciplined strategy: Trials 1 to 3 vary ONLY pitch angle (10°, 25°, 45°) while keeping blade count and length fixed, isolating 25° as the peak pitch. Locking 25° and testing blade length next lifts output to 4.2 V, while Trial 5 proves that adding a fourth blade introduces drag and lowers output to 3.6 V.",
    guided: {
      prompt:
        "In Trials 1 through 3 of the Wind-Turbine Iteration Log, why did the engineers keep blade count at 3 and blade length at 12 cm while testing 10°, 25°, and 45° pitch angles?",
      choices: [
        "Classroom voltmeters stop logging accurate voltage readings whenever model turbine blades exceed 12 cm",
        "Changing blade count, length, and pitch angle together always generates higher peak rotor voltage",
        "Varying only one parameter per run isolates how pitch angle alone affects output voltage clearly",
      ],
      correct: 2,
      hint: "Think about what happens if you change pitch angle, blade length, and blade count all in the same trial.",
    },
    practice: {
      prompt:
        "Based on Trials 1 through 5 in the iteration log, which blade setup achieved the highest voltage, and what did Trial 5 demonstrate?",
      choices: [
        "Three 16 cm blades at 25° hit 4.2 V, while Trial 5 showed a fourth blade added drag and fell to 3.6 V",
        "Four 16 cm blades at 45° reached top performance because adding extra blades always increases rotor output",
        "Three 12 cm blades at 10° performed best overall because slower spinning conserves classroom fan power",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each step in the wind-turbine optimization cycle to its role in iterative model-based engineering.",
      pairs: [
        ["Wiring a tabletop rotor to a voltmeter in front of a calibrated 5.0 m/s fan", "Building a data-generating model"],
        ["Logging 1.4 V, 3.1 V, and 2.2 V across three pitch-angle runs", "Collecting quantitative test output"],
        ["Recognizing that a 45° angle increased aerodynamic drag and dropped output", "Diagnosing performance loss from data"],
        ["Locking 25° pitch and testing 16 cm blade length in the next round", "Modifying one parameter toward an optimal design"],
      ],
    },
    check: {
      prompt:
        "A rival team jumps straight from Trial 1 (3 blades, 10°, 12 cm -> 1.4 V) to a second test with 5 curved foam blades at 30° and 18 cm length (yielding 3.0 V). Why is their iteration log weaker for further optimization?",
      choices: [
        "Lightweight curved foam blades cannot spin steadily inside a 5.0 m/s classroom test airflow",
        "Changing four parameters at once hides which tweaks boosted voltage and which added excess drag",
        "Reaching 3.0 V on the second trial proves no further rotor tweaks could generate higher voltage",
      ],
      correct: 1,
    },
    reteach:
      "Think of iterative engineering modeling as climbing a foggy hill one controlled step at a time. First build a repeatable model that outputs a clear number (voltage, mass held, temperature, or erosion depth). Second, change ONE design feature per round and log the new number. Keep changes that raise performance, roll back changes that hurt performance, and repeat until further tweaks yield smaller gains around an optimal peak.",
    transfer: {
      setting: "scale-model flood culvert flume",
      prompt:
        "Civil engineers construct a 1:20 acrylic stream-table model of a highway culvert to measure downstream gravel scour. Across five rounds of shifting rock-baffle spacing by 2 cm per test, gravel erosion drops 78%. Why iterate on a scale model before pouring full-size concrete?",
      choices: [
        "Clear acrylic stream tables prevent heavy winter rainstorms from swelling real roadside creeks",
        "Full-scale concrete baffles are impossible to measure or adjust on engineering blueprints before building",
        "A scale model generates cheap, repeatable test data to optimize baffle spacing before costly construction",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Reviewing Trials 1 through 5 of the wind-turbine log (peak 4.2 V at 3 blades, 16 cm, 25°), what is the strongest Trial 6 iteration to narrow in on an optimal blade pitch?",
      choices: [
        "Hold 3 blades and 16 cm steady while testing 20° and 30° pitch angles around 25° to find the peak voltage",
        "Switch simultaneously to 6 plastic spoons angled at 60° while turning fan wind speed down to 2.0 m/s",
        "Stop testing permanently after Trial 5 because 4.2 V proves 25° is mathematically unbeatable at any angle",
      ],
      correct: 0,
      rubric: {
        what: "Use a data-generating model through controlled single-variable iterations to test, diagnose, and optimize a design",
        notYet: "Modifies multiple design variables at once or selects tweaks without citing quantitative output data from prior trials.",
        partly: "Identifies the highest-performing trial accurately, needing one cue to propose a controlled single-variable next iteration.",
        yes: "Uses repeatable model data to isolate single-variable effects, diagnose trade-offs such as drag, and plan targeted refinements toward optimal performance.",
      },
    },
  },

  // =========================================================================
  // GRADE 6 SCIENCE — LIFE SCIENCE (8 skills)
  // =========================================================================

  "ngss.ms-ls1-1.g6": {
    materials: "compound light microscopes, prepared living and mineral slides, and cell-observation sketches",
    stimulus:
      "Grade 6 Compound Microscope Investigation Log (400× Magnification)\nSpecimen 1 (Pond Water Drop): Free-swimming slipper-shaped Paramecium—one complete oval cell bordered by a membrane, containing internal vacuoles and beating cilia.\nSpecimen 2 (Red Onion Epidermis): Interlocking rectangular walled compartments arranged like bricks, each holding a stained circular nucleus.\nSpecimen 3 (Human Cheek Swab): Flattened, flexible irregular cells showing thin outer membranes and distinct dark central nuclei.\nSpecimen 4 (Table Salt & Quartz Sand): Sharp geometric translucent cubes and jagged mineral grains with zero membranes, nuclei, or repeating biological compartments.",
    teach:
      "Before compound microscopes were invented, people could not see what united a swimming pond speck, an onion bulb, and a human being. Magnifying specimens 400 times reveals a foundational rule of biology: every living thing is made of cells—the smallest unit capable of carrying out life—whereas nonliving materials like salt crystals and quartz sand contain none. Some organisms, like *Paramecium* in pond water, are unicellular, performing feeding, movement, and waste removal inside a single cell. Larger organisms, like onions and humans, are multicellular, built from vast numbers of differently shaped cells specialized for distinct jobs.",
    guided: {
      prompt:
        "What direct microscope evidence in the Grade 6 log supports the claim that living things—unlike nonliving matter—are composed of cells?",
      choices: [
        "Pond, onion, and cheek slides show membrane-bound cells, whereas salt and sand show only mineral crystals",
        "Table salt crystals appear geometric and bright at 400×, indicating salt is a living unicellular plant",
        "Human cheek cells lack rigid brick-like walls, indicating animal tissues consist of nonliving mineral films",
      ],
      correct: 0,
      hint: "Compare the structural features recorded for Specimens 1, 2, and 3 against Specimen 4.",
    },
    practice: {
      prompt:
        "Compare Specimen 1 (*Paramecium*) with Specimens 2 and 3 (onion skin and human cheek cells). What key diversity among living organisms does this comparison reveal?",
      choices: [
        "Every living organism on Earth contains the exact same number and identical rectangular shape of cells",
        "Living organisms can consist of a single independent cell (unicellular) or many differently shaped specialized cells (multicellular)",
        "Only organisms with square cell walls count as living; flexible rounded cells are nonliving debris",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each 400× microscope specimen as a unicellular living organism, multicellular living tissue, or nonliving material.",
      pairs: [
        ["Single Amoeba creeping across pond water by extending its flexible outer membrane", "Unicellular living organism"],
        ["Interlocking green leaf cells of Elodea displaying cell walls and moving green ovals", "Multicellular living tissue"],
        ["Smooth translucent strands of synthetic nylon thread with zero internal compartments", "Nonliving material"],
        ["Bundled cardiac muscle cells aligned in parallel sheets with visible nuclei", "Multicellular living tissue"],
      ],
    },
    check: {
      prompt:
        "A student spots a single green *Euglena* swimming through a drop of ditch water and argues it cannot be alive because it lacks a stomach, brain, or multi-cell tissues. Which evidence-based biological principle answers that claim?",
      choices: [
        "Only large organisms clearly visible without a compound microscope qualify as living things in biology",
        "Microscopic moving specks in ditch water are tiny quartz crystals pushed along by warm microscope light",
        "One cell is a complete living unit able to feed, respond, and reproduce, so unicellular organisms are alive",
      ],
      correct: 2,
    },
    reteach:
      "Check three visual hallmarks whenever you inspect an unknown microscope sample for life: (1) Repeating membrane-enclosed compartments (cells); (2) Organized internal structures such as nuclei, vacuoles, or green chloroplasts; and (3) Evidence of living shapes—whether one lone self-sufficient cell in water or many specialized cells linked into tissues. Sharp, uniform mineral crystals or featureless plastic fibers lack cellular organization.",
    transfer: {
      setting: "astrobiology desert-crust inspection",
      prompt:
        "Researchers examining an extreme desert salt crust under a high-power microscope observe microscopic repeating membrane-enclosed spheres actively pinching into pairs beside jagged iron-oxide dust specks. Which observation provides evidence of living cells?",
      choices: [
        "The dividing membrane-enclosed spheres indicate living cells, whereas jagged iron-oxide specks are nonliving minerals",
        "The sharp iron-oxide specks indicate desert life because living cells always possess geometric crystalline edges",
        "Neither microscopic feature indicates living matter because biological cells occur strictly in moist green plants",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which evidence-based conclusion accurately summarizes the Grade 6 Compound Microscope Investigation Log?",
      choices: [
        "Green plants contain walled cells while swimming pond specks and human cheek swabs consist of dissolved minerals",
        "Every living specimen—from lone Paramecium to onion and cheek tissues—consists of cells, while minerals have none",
        "Cells across plants, animals, and pond microbes share identical square brick shapes and identical internal counts",
      ],
      correct: 1,
      rubric: {
        what: "Use microscopic investigation evidence to show that all living organisms consist of one or many varied cells while nonliving matter does not",
        notYet: "Treats unicellular organisms as nonliving or mistakes geometric crystals and synthetic fibers for living cells.",
        partly: "Distinguishes living cells from nonliving minerals accurately, needing one cue to include both unicellular and varied multicellular examples.",
        yes: "Cites concrete microscopic observations to show all living things are composed of single or multiple specialized cells unlike nonliving materials.",
      },
    },
  },

  "ngss.ms-ls1-2.g6": {
    materials: "plant-and-animal cell model boards, organelle function cards, and selective-membrane demos",
    stimulus:
      "Functional Cell System Model (Plant Leaf Cell vs. Animal Muscle Cell)\nCell Membrane (Plant & Animal): Flexible selective boundary regulating entry of nutrients/oxygen and exit of wastes.\nNucleus (Plant & Animal): Control center storing genetic instructions that guide growth, repair, and cell operations.\nMitochondria (Plant & Animal): Energy-converting structures that break down food molecules with oxygen to release usable cellular energy.\nChloroplasts (Plant only): Green light-capturing structures converting sunlight, water, and CO2 into sugars.\nCell Wall (Plant only): Rigid outer structural box surrounding the membrane to hold upright shape.",
    teach:
      "A cell is not an empty bubble filled with random dots—it operates as an integrated microscopic system whose specialized parts work together to keep the whole cell alive. Both plant and animal cells rely on a selective cell membrane to control what crosses in and out, a nucleus holding genetic instructions, and mitochondria that release usable energy from food molecules. Plant cells add two extra structures suited to life anchored in sunlight: chloroplasts that capture solar energy to manufacture sugars, and a rigid outer cell wall that supports stems and leaves against gravity.",
    guided: {
      prompt:
        "Using the Functional Cell System Model, why do plant leaf cells require BOTH chloroplasts and mitochondria, whereas animal muscle cells have mitochondria without chloroplasts?",
      choices: [
        "Plant chloroplasts convert sunlight into sugars, leaving plant cells with zero energy demands during dark nights",
        "Chloroplasts build sugars from light in plants, while mitochondria release usable energy from food in both cells",
        "Animal muscle cells absorb sunlight straight through flexible membranes without needing specialized organelles",
      ],
      correct: 1,
      hint: "Compare what chloroplasts make (food sugars) with what mitochondria release (usable energy for cell work).",
    },
    practice: {
      prompt:
        "Suppose a chemical toxin suddenly seals a cell's membrane so that NOTHING can pass inward or outward across it. How would that single organelle breakdown impact the cell as a whole?",
      choices: [
        "The central nucleus would immediately convert into a rigid outer wall so the sealed cell could keep dividing",
        "Mitochondria would manufacture brand-new oxygen gas and food sugars from empty space inside the sealed cell",
        "Blocking incoming nutrients and outgoing wastes would starve mitochondria and halt whole-cell survival",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each core cell structure to the specific role it contributes to whole-cell function.",
      pairs: [
        ["Cell membrane", "Selectively controls which nutrients enter and which wastes exit"],
        ["Nucleus", "Houses genetic instructions directing cell activities and repair"],
        ["Mitochondria", "Releases usable energy from food molecules for cell work"],
        ["Cell wall", "Surrounds plant membranes to provide rigid structural support"],
      ],
    },
    check: {
      prompt:
        "When biologists compare an active heart muscle cell (which contracts nonstop day and night) with a quiet outer skin cell, they count far more mitochondria inside the heart cell. What cell-model principle does this illustrate?",
      choices: [
        "Organelle abundance matches whole-cell workload: nonstop muscle contraction demands high energy from many mitochondria",
        "Resting outer skin cells have zero need for genetic nuclei or selective membranes because they hold fewer mitochondria",
        "Heart muscle cells pack extra mitochondria primarily to capture green solar rays passing through the rib cage",
      ],
      correct: 0,
    },
    reteach:
      "Picture a living cell as a self-contained workshop. The cell membrane is the security gate checking deliveries in and trash out. The nucleus is the blueprint office storing operating instructions. Mitochondria are the power generators turning fuel into usable energy. In plant workshops, chloroplasts act as rooftop solar panels making the fuel from sunlight, while the cell wall acts as sturdy brick framing around the outside gate.",
    transfer: {
      setting: "salted celery-stalk lab demo",
      prompt:
        "When sixth graders soak a crisp celery stalk in concentrated salt water for an hour, water moves out of the cells and the stalk turns limp—yet under a microscope the individual plant cells keep their outer rectangular outlines instead of vanishing. Which two cell structures explain this result?",
      choices: [
        "Chloroplasts pumped salt into the celery stalk while the nucleus hardened into mineral quartz",
        "Water exited across the selective cell membrane, while the rigid outer cell wall maintained each cell's rectangular frame",
        "Mitochondria dissolved the cell membrane completely so only bare chloroplasts remained",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student says cell parts work completely independently like loose marbles inside a jar. Which system-model explanation corrects that view by linking parts to whole-cell function?",
      choices: [
        "Only the central nucleus performs active cell work while membranes, chloroplasts, and mitochondria sit idle as filler",
        "Rigid plant cell walls handle every cell job—transport, genetic control, and energy release—without internal parts",
        "Parts cooperate: the membrane manages transport, chloroplasts make sugars, mitochondria release energy, and the nucleus directs",
      ],
      correct: 2,
      rubric: {
        what: "Model a cell as a whole system and explain how nucleus, cell membrane, mitochondria, chloroplasts, and cell wall contribute to overall function",
        notYet: "Confuses organelle functions (such as treating chloroplasts as energy-releasing sites in animals) or describes parts as isolated rather than interdependent.",
        partly: "Matches individual organelles to their jobs accurately, needing one cue to explain how organelles cooperate to keep the whole cell functioning.",
        yes: "Accurately models core plant and animal cell organelles and explains how their coordinated roles maintain whole-cell survival and specialized workloads.",
      },
    },
  },

  "ngss.ms-ls1-3.g6": {
    materials: "body-hierarchy cards (cell-tissue-organ-system), exercise physiology logs, and system-interaction webs",
    stimulus:
      "Student Exercise Physiology Lab Log (Seated Rest vs. Brisk 3-Minute Stair Climb)\nRespiratory System (Breathing Rate): 14 breaths/min at rest -> 34 breaths/min climbing stairs\nCirculatory System (Heart Rate): 72 beats/min at rest -> 136 beats/min climbing stairs\nMuscular System (Thigh & Calf Cells): Rapid fiber contractions burning extra oxygen and glucose while generating extra CO2 and thermal energy\nStructural Organization Example: Specialized cardiac muscle cells -> Contractile heart muscle tissue -> Pumping heart organ -> Blood-delivering circulatory system",
    teach:
      "A multicellular body is not a single giant sack of cells—it is a nested hierarchy of interacting subsystems built from specialized groups of cells. Similar specialized cells organize into tissues, distinct tissues combine into organs like the heart or lungs, and linked organs form organ systems. During the Exercise Physiology stair climb, leg muscle cells demanded extra oxygen and glucose while releasing extra carbon dioxide. Because body subsystems interact constantly, the nervous system signaled the respiratory system to jump from 14 to 34 breaths per minute and the circulatory system to double heart rate from 72 to 136 beats per minute so blood could deliver fuel and sweep wastes away.",
    guided: {
      prompt:
        "Using the Exercise Physiology Lab Log, why did BOTH breathing rate (14 to 34 breaths/min) and heart rate (72 to 136 beats/min) surge together while the student's leg muscles climbed stairs?",
      choices: [
        "Climbing stairs forced outdoor air straight through leg skin into the skeleton, bypassing lungs and blood",
        "The heart and lungs sped up strictly to cool the ankles while leg muscles contracted without needing oxygen",
        "Active muscle cells needed more O2 and made more CO2, so lungs exchanged gas and blood pumped faster together",
      ],
      correct: 2,
      hint: "Trace what working leg muscle cells consume and release, and connect that need to both lungs and heart.",
    },
    practice: {
      prompt:
        "Which structural sequence accurately traces how microscopic cells assemble into a working body subsystem?",
      choices: [
        "Specialized cardiac muscle cells -> contractile heart tissue -> pumping heart organ -> circulatory system",
        "Circulatory system -> pumping heart organ -> specialized muscle cells -> contractile tissue",
        "Contractile heart tissue -> bone organ -> circulatory system -> single specialized muscle cell",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each pair of interacting body subsystems to the coordinated physiological job they carry out together.",
      pairs: [
        ["Digestive system + Circulatory system", "Breaks food into small nutrients and transports them in blood to body cells"],
        ["Respiratory system + Circulatory system", "Loads oxygen from lungs into blood and clears carbon dioxide out"],
        ["Nervous system + Muscular system", "Sends electrical signals directing coordinated limb contractions"],
        ["Skeletal system + Muscular system", "Provides rigid bone levers moved by pulling muscles"],
      ],
    },
    check: {
      prompt:
        "When asthma narrows a student's lung airways (respiratory subsystem) during a brisk walk, their leg muscles quickly feel weak and fatigued even though the leg muscles themselves are completely healthy. What does this demonstrate?",
      choices: [
        "Healthy leg muscles contain tiny built-in lung sacs that close up whenever a student walks outside",
        "Because subsystems interact, reduced lung oxygen intake leaves blood delivering less oxygen to active muscles",
        "The muscular subsystem runs entirely without oxygen and fatigues solely from gravity pulling on leg bones",
      ],
      correct: 1,
    },
    reteach:
      "Remember two linked ideas for body systems. First, zoom out step by step: Specialized Cells -> Tissues -> Organs -> Organ Systems -> Whole Organism. Second, trace the handoffs between systems during any real action—breathing, eating, or sprinting. Ask: 'What resource did System A gather or process, and which System B carries or uses it next?' If one handoff slows, downstream systems feel the impact immediately.",
    transfer: {
      setting: "post-lunch glucose absorption trace",
      prompt:
        "Twenty minutes after a student eats whole-grain pasta, broken-down glucose molecules cross microscopic absorptive cells lining the small intestine straight into tiny surrounding blood capillaries. Which two interacting body subsystems cooperate at that boundary?",
      choices: [
        "The skeletal subsystem dissolves cooked pasta directly into air pockets for the respiratory subsystem",
        "The nervous subsystem packs intact pasta pieces directly inside skull bones for storage until dinner",
        "Digestive absorptive cells pass broken-down nutrients into the circulatory system for body-wide cell delivery",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which evidence-based argument best supports the claim that the human body operates as a system of interacting subsystems made from groups of cells?",
      choices: [
        "Specialized cells form tissues, organs, and systems whose synchronized exercise jumps in breathing and pulse prove interdependence",
        "Each human organ system operates on a completely isolated loop with zero exchange of gases, nutrients, or nerve messages",
        "Major human organs such as the heart and lungs are each molded from a single giant cell without organized tissues",
      ],
      correct: 0,
      rubric: {
        what: "Argue from physiological and structural evidence that the body is a system of interacting subsystems built from groups of cells",
        notYet: "Orders cell-to-system hierarchy inaccurately or treats organ systems as working independently without material or signal handoffs.",
        partly: "Traces either the cell-tissue-organ-system hierarchy or one two-system interaction accurately, needing one cue to connect cellular needs to whole-body data.",
        yes: "Links specialized cells, tissues, and organs to quantitative system-interaction evidence showing how subsystems cooperate to sustain the body.",
      },
    },
  },

  "ngss.ms-ls1-4.g6": {
    materials: "pollination and seed-dispersal specimen cards, field survival tables, and reasoning frames",
    stimulus:
      "Meadow & Polar Reproductive Success Field Dataset\n1. Emperor Penguin Huddling: Eggs incubated inside tight shared male huddles achieved 78% hatching survival vs. 24% for isolated nests during polar blizzards.\n2. Satin Bowerbird Displays: Males decorating twig bowers with bright blue objects averaged 6.4 matings/season vs. 1.1 matings/season for plain bowers.\n3. Wild Bergamot Blossoms: Intact lavender petals with nectar tubes averaged 42 bee visits/hour and formed 88% full seed pods; flowers with petals removed averaged 4 bee visits/hour and formed 19% seed pods.\n4. Silver Maple Samaras: Winged spinning seeds drifted a mean 28 m from parent trees; wingless clipped seeds fell within 1.5 m into dense parent shade.",
    teach:
      "Passing genes to the next generation is challenging in wild habitats, so animals evolve specialized behaviors and plants evolve specialized structures that tilt the odds of reproductive success upward. Courtship displays—like satin bowerbirds arranging blue ornaments—attract mates, while parental care—like emperor penguins huddling tightly against Antarctic blizzards—more than triples egg hatching survival from 24% to 78%. Plants cannot walk or guard offspring, so they rely on specialized physical structures: vivid nectar-rich petals recruit bees to transfer pollen (lifting seed-pod formation from 19% to 88%), and winged maple samaras ride breezes 28 meters away into sunlit ground free from parent-tree competition.",
    guided: {
      prompt:
        "Using Study 3 in the Meadow & Polar Dataset, how do the bright lavender petals and nectar tubes of wild bergamot improve the plant's reproductive success?",
      choices: [
        "Intact petals and nectar raised bee visits from 4 to 42/hr, lifting full seed pods from 19% to 88%",
        "Bright lavender petals mechanically sling ripe seed pods 28 meters across open meadows without insects",
        "Clipping off petals doubled bee visits because pollinators prefer plain green stems over sweet nectar",
      ],
      correct: 0,
      hint: "Compare both bee visits per hour and percent full seed pods between intact flowers and petal-removed flowers.",
    },
    practice: {
      prompt:
        "In Study 4, how do winged maple samaras drifting 28 m from the parent tree increase reproductive odds compared with wingless seeds dropping 1.5 m beneath the trunk?",
      choices: [
        "Spinning winged seeds attract polar birds that carry maple nuts across icy ocean bays each autumn",
        "Wind dispersal moves seeds past parent shade and root competition into open soil where more sprout",
        "Papery seed wings copy extra genetic chromosomes into each maple embryo while gliding on breezes",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each biological trait to the way it raises the probability of successful reproduction.",
      pairs: [
        ["Emperor penguin parents huddling together over eggs during Antarctic storms", "Animal parental care raising offspring survival"],
        ["Hooked burdock burrs latching onto passing deer and coyote fur", "Specialized plant structure aiding animal seed dispersal"],
        ["Male satin bowerbirds decorating display arenas with bright blue items", "Animal courtship behavior increasing mating odds"],
        ["Sweet bright-red berries enclosing tough, digestion-resistant seeds", "Specialized plant structure recruiting birds to spread seeds"],
      ],
    },
    check: {
      prompt:
        "A student concludes from Study 1 that emperor penguin huddling guarantees 100% of eggs will hatch every winter. How does the empirical evidence refine that claim?",
      choices: [
        "Huddling actually reduced hatching survival from 78% down to 24%, showing isolated nests work better",
        "Antarctic penguin eggs cannot hatch outdoors regardless of whether adult males huddle or nest alone",
        "Huddling lifted hatching from 24% to 78%, raising survival probability without guaranteeing 100% success",
      ],
      correct: 2,
    },
    reteach:
      "Connect every reproductive adaptation to a clear cause-and-effect chain backed by numbers. For ANIMALS, ask whether a behavior helps find a mate (courtship songs, displays, nests) or helps young survive to adulthood (huddling, feeding, guarding). For PLANTS, ask whether a structure helps get pollen transferred (vivid petals, fragrance, nectar) or helps scatter seeds to open ground (wings, floating husks, hooks, fleshy fruit). Always speak in terms of higher probability, not 100% guarantees.",
    transfer: {
      setting: "prairie meadowlark nest-defense study",
      prompt:
        "When a red fox nears a ground nest, a parent meadowlark flutters noisily away mimicking an injured wing to draw the fox 40 m from the chicks. Field surveys show 72% chick fledging at distracted nests versus 31% when parents flee silently. What claim does this dataset support?",
      choices: [
        "The parent's broken-wing distraction raises the odds that chicks survive to fledge (72% vs. 31%)",
        "Meadowlark distraction displays guarantee zero nestling chicks are ever lost to prairie foxes",
        "Adult meadowlarks flutter awkwardly strictly to stretch wing muscles rather than protect young",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which evidence-and-reasoning explanation accurately links BOTH animal behaviors and specialized plant structures to reproductive success?",
      choices: [
        "Only mobile animals possess reproductive adaptations because rooted plants cannot attract outside pollinators or move seeds",
        "Animal huddling and displays lift mating and survival odds, while plant petals and winged seeds boost pollination and spread",
        "Bright flower petals and penguin huddles serve purely decorative roles with zero measurable effect on offspring numbers",
      ],
      correct: 1,
      rubric: {
        what: "Construct an evidence-based explanation showing how animal behaviors and specialized plant structures increase reproductive probability",
        notYet: "Describes a behavior or plant part without linking it to empirical pollination, dispersal, mating, or offspring-survival data.",
        partly: "Explains either animal reproductive behaviors or specialized plant structures accurately with data, needing one cue to address both or state probabilistic impact.",
        yes: "Uses quantitative evidence and clear causal reasoning to explain how both animal behaviors and specialized plant structures increase reproductive success.",
      },
    },
  },

  "ngss.ms-ls1-5.g6": {
    materials: "controlled greenhouse growth tables, cultivar comparison bar charts, and factor-isolation mats",
    stimulus:
      "Greenhouse Sweet-Corn Growth Investigation (8 Weeks, 20 Plants per Group, Same Sunlight & Temp)\nGroup 1 — Dwarf Cultivar (Genotype D) + Low Water & Low Nitrogen: Mean height = 62 cm | Mean ear mass = 95 g\nGroup 2 — Dwarf Cultivar (Genotype D) + Optimal Water & High Nitrogen: Mean height = 98 cm | Mean ear mass = 185 g\nGroup 3 — Tall Cultivar (Genotype T) + Low Water & Low Nitrogen: Mean height = 118 cm | Mean ear mass = 140 g\nGroup 4 — Tall Cultivar (Genotype T) + Optimal Water & High Nitrogen: Mean height = 196 cm | Mean ear mass = 310 g",
    teach:
      "How tall an organism grows—or how large its fruits, stems, or body mass become—is never decided by genes alone or by living conditions alone. Both inherited genetic factors and local environmental resources shape growth simultaneously. Controlled two-by-two experiments like the Greenhouse Sweet-Corn Investigation separate those two effects cleanly. Holding water and nitrogen optimal while comparing Dwarf (98 cm) against Tall (196 cm) isolates genetics: inherited alleles doubled stem height. Holding genetics constant inside the Tall cultivar while comparing low resources (118 cm) against optimal resources (196 cm) isolates environment: scarce water and nitrogen cut stem height by 78 cm and sliced ear mass by more than half.",
    guided: {
      prompt:
        "Compare Group 2 (Dwarf + Optimal water & nitrogen: 98 cm) with Group 4 (Tall + Optimal water & nitrogen: 196 cm). What explains why Group 4 grew twice as tall under identical greenhouse conditions?",
      choices: [
        "Group 4 received twice as many hours of bright overhead greenhouse lamps every afternoon",
        "With water, nitrogen, and light held equal, the 98 cm gap isolates inherited genetic differences",
        "High soil nitrogen rewrote Dwarf corn chromosomes into Tall corn chromosomes during Week 4",
      ],
      correct: 1,
      hint: "Notice which variable stayed identical between Groups 2 and 4 and which variable differed.",
    },
    practice: {
      prompt:
        "Now hold genetics constant by comparing Group 3 (Tall + Low resources: 118 cm, 140 g ears) with Group 4 (Tall + Optimal resources: 196 cm, 310 g ears). What does this pair prove?",
      choices: [
        "Tall-cultivar genes force sweet corn to reach 196 cm regardless of severe drought or poor soil",
        "Extra water and nitrogen fertilizer shrink sweet-corn ear mass whenever Tall seeds are planted",
        "With identical Tall genes, scarce water and nitrogen cut height by 78 cm and ear mass by 170 g",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each organism-growth finding as demonstrating primarily a genetic factor, an environmental factor, or both acting together.",
      pairs: [
        ["Genetically identical strawberry clones grow small leaves in deep shade and broad leaves in full sun", "Environmental factor effect"],
        ["Raised in the same warm tank on identical feed, giant-breed goldfish grow triple the length of dwarf goldfish", "Genetic factor effect"],
        ["High-yield wheat seeds still produce sparse grain during severe drought yet out-yield low-yield seeds in wet years", "Genetic and environmental interaction"],
        ["Two dog breeds fed identical nutrition reach adult masses of 4 kg versus 45 kg", "Genetic factor effect"],
      ],
    },
    check: {
      prompt:
        "A student compares ONLY Group 2 (Dwarf + Optimal: 98 cm) against Group 3 (Tall + Low: 118 cm) and claims soil nitrogen and water barely affect corn growth. What experimental-reasoning flaw undermines that conclusion?",
      choices: [
        "Comparing two different cultivars in different soils mixes variables; same-cultivar pairs show 36–78 cm gains",
        "Group 2 and Group 3 shared identical genetic traits, proving water and nitrogen play no role in stem growth",
        "Greenhouse investigations can track corn ear mass reliably but cannot measure vertical stem height accurately",
      ],
      correct: 0,
    },
    reteach:
      "Read a four-group growth table in pairs so only ONE factor changes at a time. To test GENETICS, match two groups sharing the exact same water, food, and temperature (Group 1 vs. 3, or Group 2 vs. 4). To test ENVIRONMENT, match two groups sharing the exact same cultivar or clone (Group 1 vs. 2, or Group 3 vs. 4). Seeing sizable shifts in BOTH comparisons confirms that inherited genes and environmental resources act together.",
    transfer: {
      setting: "rainbow-trout hatchery growth study",
      prompt:
        "Biologists raise two inherited strains of rainbow trout (Fast-Growth Strain A and Wild Strain B) in both cool 12°C tanks and overly warm 21°C tanks. Strain A outgrew Strain B at both temperatures, while BOTH strains weighed 40% more at 12°C than at 21°C. What conclusion matches this study?",
      choices: [
        "Water temperature is the sole factor shaping trout mass because both strains finished at identical weights",
        "Inherited strain genetics separated A from B, while water temperature strongly shaped mass in both strains",
        "Warm 21°C tank water permanently rewrote Strain B's inherited DNA so it matched Strain A's growth rate",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Using all four corn groups (62 cm, 98 cm, 118 cm, and 196 cm), which evidence-based explanation accurately accounts for how organisms grow?",
      choices: [
        "Inherited genes fix adult stem height rigidly, so severe water or nitrogen scarcity leaves final height unchanged",
        "Optimal water and nitrogen make Dwarf corn match Tall corn height because genes exert zero influence on stems",
        "Both genetics and environment shape growth: optimal resources boosted each variety, while Tall outgrew Dwarf in both",
      ],
      correct: 2,
      rubric: {
        what: "Explain with controlled experimental evidence how genetic factors and environmental conditions jointly shape organism growth",
        notYet: "Attributes growth solely to genes or solely to environment, or compares confounded groups where both factors change simultaneously.",
        partly: "Isolates either the genetic difference or the environmental effect accurately with numbers, needing one cue to synthesize both factors together.",
        yes: "Uses matched pair comparisons from the dataset to isolate both genetic and environmental effects and explain their combined influence on growth.",
      },
    },
  },

  "ngss.ms-ls1-6.g6": {
    materials: "aquatic Elodea bubble tubes, bromothymol-blue CO2 indicator charts, and photosynthesis mats",
    stimulus:
      "Elodea Aquatic Plant Light vs. Dark Investigation (40 Minutes in CO2-Rich Water with BTB Indicator)\nTube 1 (Bright LED Light + Elodea): 64 O2 bubbles released | BTB indicator shifted yellow (high CO2) -> deep blue (low CO2) | Leaf starch test: Dark purple-black (positive)\nTube 2 (Dim LED Light + Elodea): 19 O2 bubbles released | BTB indicator shifted yellow -> green (moderate CO2) | Leaf starch test: Faint purple\nTube 3 (Foil-Wrapped Dark + Elodea): 0 O2 bubbles released | BTB indicator stayed yellow (high CO2) | Leaf starch test: Amber (negative)\nTube 4 (Bright LED Light + No Plant Control): 0 O2 bubbles released | BTB indicator stayed yellow | No starch",
    teach:
      "Photosynthesis is the biochemical bridge that brings solar energy and nonliving atmospheric carbon into Earth's living food webs. Inside green chloroplasts of plants, algae, and photosynthetic microorganisms, chlorophyll absorbs light energy and uses it to drive a chemical reaction that rearranges carbon dioxide (CO2) and water (H2O) into energy-rich glucose sugars and oxygen gas (O2). In the *Elodea* investigation, bright light in Tube 1 drove 64 oxygen bubbles, drew dissolved CO2 out of the water (turning yellow indicator deep blue), and built stored starch inside the leaves—whereas wrapping Tube 3 in darkness halted all three outcomes.",
    guided: {
      prompt:
        "Inspect Tubes 1, 3, and 4 in the *Elodea* investigation. What do the 64 oxygen bubbles, blue CO2-indicator shift, and positive starch test in Tube 1 demonstrate together?",
      choices: [
        "Elodea absorbed yellow BTB dye from pond water and transformed clear tube glass into oxygen gas bubbles",
        "Bright LED light boiled plain tap water into oxygen bubbles even inside tubes holding zero aquatic plants",
        "Using light energy, Elodea rearranged CO2 and water into stored starch while releasing oxygen gas bubbles",
      ],
      correct: 2,
      hint: "Connect the disappearance of dissolved CO2 (blue indicator), release of O2 bubbles, and appearance of leaf starch.",
    },
    practice: {
      prompt:
        "Why did the lab design include Tube 4 (Bright LED Light with NO plant) alongside the three *Elodea* tubes?",
      choices: [
        "The no-plant control verifies that light alone cannot remove CO2 or make O2 without living plant cells",
        "Tube 4 demonstrates that plain water without Elodea absorbs dissolved CO2 faster than sunlit leaves do",
        "Tube 4 pumps extra dissolved carbon dioxide gas through the rack directly into foil-wrapped Tube 3",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each component of photosynthesis to its exact role in cycling matter or transferring energy.",
      pairs: [
        ["Sunlight absorbed by chlorophyll inside plant chloroplasts", "Energy input driving the chemical reaction"],
        ["Carbon dioxide gas (CO2) and liquid water (H2O)", "Matter inputs (reactants) entering the plant"],
        ["Glucose sugars linked and stored as leaf starch", "Matter product storing chemical energy"],
        ["Oxygen gas (O2) released through leaf pores into air or water", "Matter product exiting into the environment"],
      ],
    },
    check: {
      prompt:
        "In a famous five-year experiment, a scientist grew a willow sapling in a weighed pot of dry soil: the tree gained 74 kg of wood mass while the dry soil lost only 0.06 kg. Where did nearly all of the tree's added dry wood mass come from?",
      choices: [
        "Massless sunlight photons solidified directly into 74 kg of heavy wooden rings inside the willow trunk",
        "Airborne CO2 and root-absorbed water were chemically rearranged via photosynthesis into carbon-rich wood",
        "Willow roots secretly drew 74 kg of clay gravel upward through the sealed bottom of the wooden tub",
      ],
      correct: 1,
    },
    reteach:
      "Track matter and energy in two separate lanes for photosynthesis. ENERGY LANE: Light energy from the Sun -> Chemical energy stored inside glucose bonds. MATTER LANE: Carbon dioxide (from air or water) + Water (from roots or surroundings) -> Glucose sugars (building plant biomass and starch) + Oxygen gas (released outward). Without light (Tube 3) or without living photosynthetic cells (Tube 4), the reaction stops.",
    transfer: {
      setting: "greenhouse microalgae photobioreactor",
      prompt:
        "Environmental engineers bubble filtered power-plant CO2 exhaust through sunlit glass tubes filled with green microalgae to produce plant-based biofuels. How does photosynthesis cycle matter and move energy inside this system?",
      choices: [
        "Microalgae destroy CO2 carbon atoms completely and convert exhaust smoke back into visible solar light",
        "Warm glass tubes use heat alone to turn released oxygen gas directly back into coal and carbon dioxide",
        "Sunlight drives algae chloroplasts to rearrange CO2 and water into energy-storing fuel molecules and O2",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Comparing Tube 1 (bright light: 64 bubbles, blue BTB, strong starch), Tube 2 (dim light: 19 bubbles, green BTB), and Tube 3 (dark: 0 bubbles, yellow BTB, no starch), which explanation best describes photosynthesis's role in living systems?",
      choices: [
        "Brighter light sped up CO2 uptake, O2 release, and starch building—cycling carbon and capturing solar energy",
        "Elodea released identical oxygen bubble counts and stored equal leaf starch in bright light and total darkness",
        "Green aquatic plants build nearly all their dry body mass from solid soil rocks instead of CO2 and water",
      ],
      correct: 0,
      rubric: {
        what: "Use experimental evidence to explain how photosynthesis uses light energy to cycle CO2, water, sugars, and oxygen into and out of organisms",
        notYet: "Claims plant mass comes primarily from soil, confuses reactants with products, or treats light itself as physical matter.",
        partly: "Identifies photosynthesis inputs and products accurately, needing one cue to connect light-intensity evidence to both matter cycling and energy storage.",
        yes: "Cites bubble, CO2-indicator, and starch evidence to explain how light energy drives rearrangement of CO2 and water into energy-storing sugars and oxygen.",
      },
    },
  },

  "ngss.ms-ls1-7.g6": {
    materials: "carbon-hydrogen-oxygen atom kits, cellular respiration balance charts, and biosynthesis mats",
    stimulus:
      "Molecular Fate of Food Inside Living Organisms (Atom-Conservation Model)\nPathway A — Cellular Respiration (Energy Release):\n  1 Glucose (C6H12O6) + 6 Oxygen (O2)  -->  6 Carbon Dioxide (CO2) + 6 Water (H2O) + Released Usable Energy\n  Atom Tally Before & After: 6 Carbon, 12 Hydrogen, 18 Oxygen (every atom conserved!)\nPathway B — Biosynthesis (Growth, Repair & Storage):\n  Digested food subunits (amino acids, simple sugars, fatty acids) chemically reassemble into new muscle proteins, cell membranes, bone matrix, or stored starch/glycogen/fat.\nConservation Principle: Chemical reactions never destroy food atoms or turn matter into pure energy; they rearrange existing atoms into new molecules while releasing or storing energy.",
    teach:
      "Eating an apple or a bowl of lentils does not magically make food vanish into thin air—every carbon, hydrogen, and oxygen atom obeys conservation of matter as it moves through your body. Inside living cells, chemical reactions route digested food down two major paths. In Pathway A (cellular respiration), glucose reacts with oxygen to release usable energy for muscle contraction, warmth, and nerve signals while rearranging the exact same 6 carbons, 12 hydrogens, and 18 oxygens into exhaled carbon dioxide and water. In Pathway B (biosynthesis), cells chemically snap food subunits into brand-new proteins, cell membranes, or energy-storage molecules that build and repair growing tissues.",
    guided: {
      prompt:
        "Inspect the atom tally in Pathway A (C6H12O6 + 6 O2 -> 6 CO2 + 6 H2O). After your leg muscle cells break down one glucose molecule for hiking energy, what happens to its 6 carbon atoms?",
      choices: [
        "All 6 carbon atoms are conserved and rearranged with oxygen into 6 CO2 molecules carried by blood to the lungs and exhaled",
        "All 6 carbon atoms are destroyed completely and converted into massless heat waves inside the muscle",
        "All 6 carbon atoms fuse into solid iron filings that drop straight down into the leg bones",
      ],
      correct: 0,
      hint: "Count the carbon atoms on the left side (C6H12O6) and trace where those 6 C atoms appear on the right side.",
    },
    practice: {
      prompt:
        "How does Pathway B (biosynthesis) process digested nutrients from beans, rice, and olive oil differently from Pathway A (cellular respiration)?",
      choices: [
        "Pathway B burns digested amino acids directly into exhaled oxygen gas without building body tissues",
        "Pathway B rearranges digested subunits into new proteins, membranes, and reserves for growth and repair",
        "Pathway B glues chewed bean pieces straight onto muscle fibers without any chemical rearrangement",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each cellular activity by whether it models cellular respiration (releasing usable energy) or biosynthesis (rearranging food into new structural or storage molecules).",
      pairs: [
        ["Muscle cells oxidizing glucose with O2 during a brisk hike while exhaling CO2", "Cellular respiration (energy release)"],
        ["Skin cells bonding amino acids from lunch protein to mend a scraped knee", "Biosynthesis (growth and repair)"],
        ["Potato plant roots linking extra glucose rings into stored starch tubers", "Biosynthesis (molecular storage)"],
        ["Sprouting seeds using oxygen and stored sugar in dark soil, releasing warmth and CO2", "Cellular respiration (energy release)"],
      ],
    },
    check: {
      prompt:
        "During a month of steady training, an adult loses 2 kg of stored body fat and wonders where the actual physical mass of those fat atoms went. Based on Pathway A's atom-conservation model, how did most of that mass leave the body?",
      choices: [
        "Active muscle warmth destroyed those fat atoms completely so zero physical mass ever exited the body",
        "Solid stored fat converted directly into pure massless light waves radiating outward through skin pores",
        "Reactions with O2 broke down fat molecules so most rearranged atoms exited as exhaled CO2 and water",
      ],
      correct: 2,
    },
    reteach:
      "Picture food molecules like snapped-together plastic building bricks. Your body never melts bricks into nothingness! Digestion unsnaps large food chains into small individual bricks (simple sugars, amino acids, fatty acids). Then cells either (1) rearrange glucose bricks with oxygen bricks into CO2 and H2O bricks to unlock stored energy, OR (2) snap those exact same bricks into fresh muscle, skin, membrane, or storage structures. Every single atom stays accounted for.",
    transfer: {
      setting: "dark sprouting-seed sensor chamber",
      prompt:
        "Sixth graders place damp bean seeds inside a dark sealed jar fitted with O2, CO2, and temperature probes. After three days, O2 drops, CO2 rises, jar air warms slightly, and stored seed cotyledons shrink as tiny white roots grow. Which paired cellular processes account for all four measurements?",
      choices: [
        "Respiration used stored food and O2 to release heat and CO2, while biosynthesis built new root cells",
        "Photosynthesis in total darkness turned jar CO2 into oxygen while erasing stored cotyledon atoms",
        "Moisture dissolved the bean seed coat straight into pure oxygen gas without any cellular chemistry",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which molecular-model summary accurately explains how chemical reactions handle food inside both plants and animals?",
      choices: [
        "Animals destroy food atoms completely for energy, whereas green plants never perform cellular respiration on sugars",
        "Whole chewed food molecules move intact straight from the stomach into muscle fibers without chemical reactions",
        "Cellular reactions conserve atoms, rearranging food with O2 to release energy (CO2 + H2O) or into new body molecules",
      ],
      correct: 2,
      rubric: {
        what: "Model how cellular chemical reactions conserve atoms while rearranging food molecules to release energy or build new body structures",
        notYet: "Claims food matter disappears or turns into pure energy, or overlooks chemical rearrangement of food into body tissues.",
        partly: "Models either cellular respiration or biosynthesis accurately, needing one cue to verify atom conservation across both pathways.",
        yes: "Accurately models atom conservation across both cellular respiration (energy release to CO2 and H2O) and biosynthesis (rearranging food for growth and storage).",
      },
    },
  },

  "ngss.ms-ls1-8.g6": {
    materials: "sensory-pathway flow strips, receptor-type cards, and stimulus-to-memory case files",
    stimulus:
      "Human Sensory-to-Brain Processing Case Table\nCase 1 (Electromagnetic Stimulus — Light): Retina photoreceptors detect red traffic-light wavelengths -> optic nerve conducts electrical signals to brain -> brain directs immediate action: cyclist squeezes hand brakes.\nCase 2 (Mechanical Stimulus — Sound & Pressure): Inner-ear hair receptors bend from a fire-alarm siren (or skin pressure/heat receptors detect a scorching mug handle) -> sensory nerves fire signals to brain -> immediate protective response: exiting building or setting mug down.\nCase 3 (Chemical Stimulus — Odor & Taste Molecules): Nasal olfactory receptors bind airborne pine-smoke molecules -> nerve signals reach brain -> brain matches the pattern to stored memories of last summer's campfire and prompts the person to inspect the kitchen.",
    teach:
      "Every sight, sound, scent, flavor, and touch begins with specialized sensory receptors tuned to one specific kind of physical stimulus: electromagnetic receptors in your eyes detect light waves, mechanical receptors in your ears and skin detect vibrations and pressure, and chemical receptors in your nose and tongue detect specific dissolved or airborne molecules. When stimulated, receptors convert that environmental input into electrical nerve impulses traveling along sensory neurons to the brain. Once the brain integrates those incoming signals, it puts them to work in two vital ways: triggering an immediate behavioral action—like braking at a red light—or encoding the experience as stored memories to guide future decisions.",
    guided: {
      prompt:
        "Trace Case 1 in the Sensory-to-Brain Processing table. Which pathway accurately links the glowing red traffic light to the cyclist squeezing the brake levers?",
      choices: [
        "Red light travels straight down hollow arm bones to squeeze the metal bicycle brake cable directly",
        "Retina photoreceptors send nerve signals to the brain, which interprets red light and directs hand brakes",
        "Fingertip skin receptors detect red traffic-light wavelengths directly without messaging the brain",
      ],
      correct: 1,
      hint: "Follow the three arrows in Case 1: specialized eye receptor -> nerve signal to brain -> motor action.",
    },
    practice: {
      prompt:
        "Contrast the physical stimuli detected by sensory receptors in Case 2 (fire-alarm sound waves / mug pressure) versus Case 3 (airborne pine-smoke scent).",
      choices: [
        "Both Case 2 and Case 3 detect electromagnetic visible light exclusively through eye photoreceptors",
        "Case 2 detects airborne chemical odor molecules, whereas Case 3 detects mechanical sound pressure waves",
        "Case 2 uses mechanical receptors for vibration or pressure, whereas Case 3 uses chemical odor receptors",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each everyday sensory experience to its receptor stimulus category and brain processing pathway.",
      pairs: [
        ["Inner-ear hair cells bending in response to vibrating violin sound waves", "Mechanical stimulus -> auditory signal to brain"],
        ["Tongue taste receptors binding sour citric-acid molecules in lemonade", "Chemical stimulus -> flavor signal to brain"],
        ["Retina cone cells responding to green traffic-signal light wavelengths", "Electromagnetic stimulus -> visual signal to brain"],
        ["Recognizing a friend's turn weeks later after smelling fresh bakery bread", "Sensory signal stored and retrieved as memory"],
      ],
    },
    check: {
      prompt:
        "Why can a sudden whiff of roasted cinnamon trigger a vivid memory of a family gathering from three years ago even when no physical action is required right now?",
      choices: [
        "Nasal chemical receptors send signals to brain networks that store and recall memories, not only reflexes",
        "Cinnamon spice molecules stay physically trapped inside brain tissue for three straight years until recalled",
        "Chemical taste and smell receptors bypass the brain entirely and store long-term memories inside the nose",
      ],
      correct: 0,
    },
    reteach:
      "Follow any sensory story using a four-box chain: [1. External Stimulus: light, sound/touch, or chemical molecule] -> [2. Matching Sensory Receptor converts stimulus into nerve signals] -> [3. Brain integrates and interprets the incoming signals] -> [4. Two Possible Outputs: immediate behavioral response OR storage as memory to guide future actions]. Match the receptor type carefully: eyes = electromagnetic, ears/skin = mechanical, nose/tongue = chemical.",
    transfer: {
      setting: "nocturnal barn-owl hunting pathway",
      prompt:
        "In a dark winter meadow, a barn owl's sensitive ear receptors detect tiny rustling vibrations from a vole tunneling under snow; neural signals map the sound's exact direction inside the owl's brain, guiding a silent swoop. What sensory pathway is operating?",
      choices: [
        "Chemical scent receptors in owl wing feathers store the vole's odor for next summer without taking action",
        "Electromagnetic photoreceptors inside the owl's ears detect glowing winter snow crystals in total dark",
        "Mechanical ear receptors convert vibrations into nerve signals the brain uses to guide a targeted swoop",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which synthesis best explains how sensory receptors and the brain work together across sight, sound, touch, smell, and taste?",
      choices: [
        "One universal skin receptor senses light, sound, odor, and touch directly without messaging the brain",
        "Specialized receptors send light, mechanical, or chemical signals to the brain for immediate action or memory",
        "Sensory receptors relay brain signals strictly for emergency physical reflexes and never form lasting memories",
      ],
      correct: 1,
      rubric: {
        what: "Synthesize how specialized sensory receptors detect stimuli and transmit signals to the brain for immediate behavior or memory storage",
        notYet: "Confuses receptor stimulus types (electromagnetic, mechanical, chemical) or omits either brain integration or memory storage.",
        partly: "Traces stimulus -> receptor -> immediate response accurately, needing one cue to distinguish receptor categories or include memory storage.",
        yes: "Accurately distinguishes electromagnetic, mechanical, and chemical receptors and explains how brain processing drives both immediate actions and stored memories.",
      },
    },
  },
};


