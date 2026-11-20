/**
 * K12-9 Wave 2 authored skill-lesson source: Science (Grades 3–5, 52 skills).
 *
 * Rigorous upper-elementary NGSS inquiry lessons for Spark covering science
 * practices, engineering design, earth & space science, life science, and
 * physical science across Grades 3, 4, and 5.
 */

export const lessons = {
  // =========================================================================
  // GRADE 3 SCIENCE (20 skills)
  // =========================================================================

  "aivo.science.3.claim-because-evidence": {
    materials: "investigation data-table cards, highlight strips, and claim-evidence sentence frames",
    teach:
      "In science, a claim is your answer to an investigation question, and evidence is the recorded data that backs it up. Joining them with the word 'because' lets another scientist check whether your numbers truly support your conclusion. Suppose our class tested three paper towel brands by counting how many milliliters of water each soaked up: Brand A held 18 mL, Brand B held 31 mL, and Brand C held 22 mL. A strong statement says: Brand B absorbed the most water because it held 31 mL, which is more than Brand A's 18 mL and Brand C's 22 mL.",
    guided: {
      prompt:
        "A table shows how far a toy cart rolled on three surfaces: tile 92 cm, sandpaper 28 cm, and hallway carpet 46 cm. Which statement joins a clear claim with recorded evidence using 'because'?",
      choices: [
        "The cart rolled farthest on tile because it traveled 92 cm, beating 46 cm on carpet and 28 cm on sandpaper.",
        "The cart rolled smoothest on tile because freshly polished hallway tiles always look bright and clean.",
        "Sandpaper stopped the toy cart because coarse gritty paper feels unpleasant beneath classroom shoes.",
      ],
      correct: 0,
      hint: "Choose the sentence that cites actual centimeter measurements from the data table after the word 'because'.",
    },
    practice: {
      prompt:
        "Devon grew three radish trays under different amounts of light for 14 days. Data table: Full Sun = 11 cm tall, Partial Shade = 7 cm tall, Closet Dark = 2 cm tall. Which conclusion uses table data accurately to back the claim?",
      choices: [
        "Radishes grew best from room warmth because every science tray sat near the hallway radiator all week.",
        "Partial shade grew the healthiest sprouts because 7 cm is halfway between the tallest and shortest trays.",
        "Full sunlight grew the tallest sprouts because those seedlings hit 11 cm versus 7 cm and 2 cm.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "A group tested ice-cube melting times on four trays: Aluminum 6 min, Ceramic 14 min, Wood 21 min, Foam 29 min. Sort each sentence by whether it is a data-backed claim or an unsupported opinion.",
      pairs: [
        ["Ice melted most slowly on foam because it lasted 29 minutes versus 6 minutes on aluminum.", "Data-backed claim"],
        ["Aluminum transferred warmth most readily because its ice cube melted in 6 minutes, the shortest time.", "Data-backed claim"],
        ["Ceramic is the nicest tray because white plates match our lunchroom dishes.", "Unsupported opinion"],
        ["Wood kept ice frozen longest because trees grow outside in cold winter weather.", "Unsupported opinion"],
      ],
    },
    check: {
      prompt:
        "Look at the magnet strength table: Bar Magnet lifted 14 paper clips, Horseshoe Magnet lifted 23 paper clips, Ring Magnet lifted 9 paper clips. Claim: The horseshoe magnet had the strongest pull. Which table row best supports that claim?",
      choices: [
        "Ring Magnet lifted 9 paper clips during the classroom test",
        "Horseshoe Magnet lifted 23 paper clips, the highest count in the table",
        "Bar Magnet lifted 14 paper clips when held over the plastic dish",
      ],
      correct: 1,
    },
    reteach:
      "Think of a 'because' statement like a two-part bridge: the claim stands on the left bank, the data stands on the right bank, and 'because' connects them. First read the table and circle the exact measurement that proves your point, such as 42 grams or 19 drops. Next say your answer, add 'because', and read that circled measurement out loud. If your reason only shares a guess or a preference without a recorded number or observation, go back to the table and pull in the actual evidence.",
    transfer: {
      setting: "school cafeteria compost log",
      prompt:
        "Students weighed leftover fruit peels in three lunch periods: Period 1 = 420 g, Period 2 = 680 g, Period 3 = 310 g. Which report statement uses the cafeteria log to back a claim?",
      choices: [
        "Period 2 produced the most fruit waste because its bin hit 680 g, above 420 g and 310 g.",
        "Period 3 wasted the most fruit because older fifth graders pack larger lunchboxes from home.",
        "Period 1 had the freshest apples because the first cafeteria bell rings right before midday.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A rain-gauge chart records rainfall across four weeks: Week 1 = 12 mm, Week 2 = 34 mm, Week 3 = 8 mm, Week 4 = 19 mm. Which statement makes an accurate claim backed by recorded evidence from the chart?",
      choices: [
        "Week 3 was the stormiest week because thunderclouds looked very dark right after afternoon dismissal.",
        "Week 2 had the heaviest rainfall because its gauge collected 34 mm, topping all other weekly totals.",
        "Week 4 had the steadiest drizzle because muddy puddles remained beside the blacktop swings all day.",
      ],
      correct: 1,
      rubric: {
        what: "State a claim joined with 'because' to a specific recorded value from a data table",
        notYet: "States an opinion or general guess without referencing a specific recorded measurement from the table.",
        partly: "States an accurate claim or names a number from the table, needing one prompt to connect both with 'because'.",
        yes: "Selects or states a clear claim linked with 'because' to the exact supporting data value from the table.",
      },
    },
  },

  "aivo.science.3.frame-testable-question": {
    materials: "question-sorting cards, two-color dry-erase frames, and classroom investigation trays",
    teach:
      "Scientists often begin with an open wondering, such as 'I wonder about paper airplanes.' To turn a wondering into a testable question, you name exactly one thing you will purposefully change and one thing you will observe or measure. For example, 'How does folding the wingtip up or flat change how many meters a paper glider flies?' names wingtip fold as the one change and flight distance in meters as the one observation. Questions about favorites, opinions, or unmeasurable feelings cannot be answered by a fair classroom test.",
    guided: {
      prompt:
        "Jada wonders whether warm water dissolves drink powder differently than cold water. Which question turns her wondering into a testable question naming one change and one observation?",
      choices: [
        "Why do so many students enjoy drinking chilled sweet lemonade during sunny summer afternoons?",
        "Which fruity flavor of powdered drink mix tastes best to third graders during lunch break?",
        "How does changing water temperature affect the time a spoonful of powder takes to dissolve?",
      ],
      correct: 2,
      hint: "Look for a question that states one condition you can change and one outcome you can observe or measure.",
    },
    practice: {
      prompt:
        "Marco is curious about bouncing rubber balls on playground surfaces. Which question is structured so his group can actually test it with a meter stick?",
      choices: [
        "Why are playground rubber balls usually painted bright red, yellow, and orange at the factory?",
        "How does dropping one ball onto concrete versus grass change its bounce height in centimeters?",
        "Which outdoor ball game feels the most exciting for students to play during afternoon recess?",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "A science team wrote four questions about plant growth. Sort each question into Testable question or Not testable in a fair lab.",
      pairs: [
        ["How does giving basil 20 mL versus 60 mL of water affect its weekly stem height?", "Testable question"],
        ["How does placing bean pots in sand versus potting soil change the number of leaves sprouted?", "Testable question"],
        ["Which flower color makes our classroom windowsill look the prettiest?", "Not testable in a fair lab"],
        ["Do houseplants feel happier when students play soft music nearby?", "Not testable in a fair lab"],
      ],
    },
    check: {
      prompt:
        "Which pair names the one thing changed and the one thing observed in this question: 'How does the number of rubber bands wrapped around a wooden block change the spring-scale pull needed to slide it?'",
      choices: [
        "Changed: number of rubber bands; Observed: spring-scale pull reading",
        "Changed: classroom desk height; Observed: color of the rubber bands",
        "Changed: spring-scale brand; Observed: weight of the table",
      ],
      correct: 0,
    },
    reteach:
      "Use this two-slot recipe to test any question: 'How does changing [ONE THING] affect [ONE MEASURED RESULT]?' Check the first slot: can we purposely set two or more versions, like smooth ramp versus rough ramp? Check the second slot: can we measure or count it with a ruler, balance, thermometer, or tally sheet? If either slot is missing or asks what someone likes best, rewrite it until both slots hold something concrete.",
    transfer: {
      setting: "home kitchen baking experiment",
      prompt:
        "At home, Sam wonders if chilling cookie dough makes cookies spread less in the oven. Which testable question names what Sam should change and measure?",
      choices: [
        "Do warm chocolate-chip cookies taste sweeter than oatmeal-raisin cookies right off the cooling rack?",
        "How does chilling dough versus room-temperature dough change baked cookie width in centimeters?",
        "Why did Grandma prefer a shiny aluminum baking sheet instead of a dark nonstick cookie pan?",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Your lab group wonders whether salt changes how quickly ice melts on winter sidewalks. Which question names one clear change and one clear observation you can test at your desk?",
      choices: [
        "Why does packed winter snow become so slippery along neighborhood concrete sidewalks every January?",
        "Does solid freezer ice feel colder on bare palms than fresh fluffy snow during morning recess?",
        "How does adding salt versus no salt onto matching ice cubes change meltwater volume after 10 min?",
      ],
      correct: 2,
      rubric: {
        what: "Rewrite a wondering into a testable question naming one variable to change and one outcome to observe",
        notYet: "Chooses an opinion, preference, or broad 'why' question that lacks either a changeable condition or an observable result.",
        partly: "Identifies either the condition to change or the observable outcome, needing support to include both in one testable question.",
        yes: "Selects or writes a clear testable question specifying both the single condition changed and the concrete observation measured.",
      },
    },
  },

  "aivo.science.3.graph-collected-data": {
    materials: "centimeter grid paper, labeled data tables, rulers, and colored bar-graph strips",
    teach:
      "When scientists collect repeated measurements, they organize the numbers in a labeled data table first so nothing gets mixed up. Next, turning that table into a bar graph makes comparisons visible at a glance. Every accurate bar graph needs a clear title, labels on both axes with measurement units, evenly spaced scale numbers starting at zero, and bars whose heights match the exact values in the table. Checking each bar's top against the table row prevents off-by-one plotting slips.",
    guided: {
      prompt:
        "A table lists average rolling distances for three toy cars: Red Car = 45 cm, Blue Car = 60 cm, Green Car = 30 cm. On a bar graph whose vertical scale counts by 10 cm from 0 to 70, where should the top of the Red Car bar stop?",
      choices: [
        "Right on the 60 cm grid line",
        "Directly on the 40 cm grid line",
        "Halfway between the 40 cm and 50 cm grid lines",
      ],
      correct: 2,
      hint: "Find 45 on a scale counting by tens: it sits midway between 40 and 50.",
    },
    practice: {
      prompt:
        "A class recorded how many drops of water fit on three coins before spilling: Penny = 24 drops, Nickel = 32 drops, Quarter = 40 drops. Which bar graph feature is essential so a reader understands what the bars represent?",
      choices: [
        "Labeled axes naming Coin Type horizontally and Number of Water Drops vertically",
        "Detailed coin drawings colored neatly inside each bar with no vertical number scale",
        "A vertical scale starting at 20 and skipping 30 so every coin bar appears much taller",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Four students checked their bar graphs made from a seedling-height table (Day 5: 4 cm, Day 10: 9 cm, Day 15: 15 cm). Sort each graph detail into Accurate graph practice or Needs fixing.",
      pairs: [
        ["Vertical axis begins at 0 cm and steps evenly by 2 cm", "Accurate graph practice"],
        ["Day 15 bar reaches halfway between 14 cm and 16 cm", "Accurate graph practice"],
        ["Bars have no labels showing which day each bar represents", "Needs fixing"],
        ["Scale jumps from 0 to 5, then 6, then 15 on equal grid lines", "Needs fixing"],
      ],
    },
    check: {
      prompt:
        "Table of paper-clip counts held by three magnets: Magnet 1 = 12, Magnet 2 = 18, Magnet 3 = 6. A student draws bars stopping at 12, 16, and 6 on a scale counting by 2s. Which single correction makes the graph match the table?",
      choices: [
        "Lower Magnet 1 from 12 down to 10",
        "Raise Magnet 2 by one grid step from 16 up to 18",
        "Raise Magnet 3 from 6 up to 12 to match Magnet 1",
      ],
      correct: 1,
    },
    reteach:
      "Think of a bar graph as a picture copy of your data table, built in four steady checks. Check 1: Does every column in the table have a matching named bar? Check 2: Does the number axis start at zero and jump by equal steps, like 0, 5, 10, 15? Check 3: Are both axes labeled with what was tested and the unit, such as centimeters or milliliters? Check 4: Lay a ruler flat across each bar top to confirm it hits the exact number written in your table.",
    transfer: {
      setting: "school garden rain barrel log",
      prompt:
        "Garden club measured rainwater collected across three storms: Storm A = 15 L, Storm B = 25 L, Storm C = 10 L. On a bar graph scaled by 5 L per grid line, how many grid squares tall should the Storm B bar be?",
      choices: [
        "Three grid squares tall",
        "Twenty-five grid squares tall",
        "Five grid squares tall",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Your lab table records how many washers three foil boats held before sinking: Flat Boat = 16 washers, High-Wall Boat = 28 washers, Narrow Boat = 12 washers. Which description matches a complete, accurate bar graph of this table?",
      choices: [
        "Labeled axes, even scale from 0, and bars stopping at 16, 28, and 12 washers",
        "Unlabeled axes with bars sorted tallest to shortest at 25, 15, and 10 washers",
        "A vertical scale starting at 10 with uneven jumps to 16, 20, and 28 washers",
      ],
      correct: 0,
      rubric: {
        what: "Translate a labeled data table into an accurately scaled and labeled bar graph",
        notYet: "Draws bars that do not match table values or omits axis labels and an even number scale.",
        partly: "Matches most bar heights to the table but needs one prompt to fix axis labels, units, or scale spacing.",
        yes: "Accurately matches every bar height to the recorded table values with labeled axes and an even scale starting at zero.",
      },
    },
  },

  "aivo.science.3.predict-with-model": {
    materials: "hinged cardboard ramp models, marble tracks, stream-table diagrams, and prediction-check logs",
    teach:
      "Scientists build diagrams and physical models to represent how parts of a system work together. Before running a test, you inspect the model to predict what will happen next—not as a wild guess, but based on how the model's parts connect. Then you run the real test, record what actually occurred, and mark whether your prediction held or needed revision. Even when a test surprises you, comparing the outcome against the model reveals which detail matters most.",
    guided: {
      prompt:
        "A ramp diagram shows a wooden ramp tilted onto 1 book (low angle) and then onto 3 books (steep angle). Using the model, Priya predicts a marble rolled from the steep ramp will push a paper cup farther than from the low ramp. In the test, the low-ramp marble moved the cup 8 cm and the steep-ramp marble moved it 24 cm. How should Priya record the check?",
      choices: [
        "Prediction did not hold because the paper catch-cup slid forward during both ramp trials",
        "Prediction held because the steep ramp pushed the cup 24 cm compared to 8 cm on low ramp",
        "Prediction cannot be checked because round marbles always roll differently on wooden tracks",
      ],
      correct: 1,
      hint: "Compare Priya's prediction about the steeper ramp with the two measured cup distances: 24 cm and 8 cm.",
    },
    practice: {
      prompt:
        "A cardboard shadow model places a wooden stick 15 cm in front of a flashlight. Carlos uses the diagram to predict that moving the flashlight closer to the stick will make the shadow on the screen taller. When he tests it, the shadow grows from 12 cm to 21 cm. Which conclusion matches his model check?",
      choices: [
        "The test confirmed his prediction because closer light grew the shadow by 9 cm.",
        "The test disproved his prediction because the wooden stick remained 10 cm tall.",
        "The cardboard model failed to work because the flashlight beam stayed bright yellow.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "A class used a circuit diagram (battery, switch, wires, bulb) to make four predictions, then tested each setup. Sort each outcome into Prediction held or Prediction did not hold.",
      pairs: [
        ["Predicted bulb stays dark with switch open -> Tested: bulb stayed off", "Prediction held"],
        ["Predicted closed loop lights bulb -> Tested: bulb glowed brightly", "Prediction held"],
        ["Predicted plastic spoon closes loop -> Tested: bulb stayed dark", "Prediction did not hold"],
        ["Predicted one loose wire still lights bulb -> Tested: bulb stayed off", "Prediction did not hold"],
      ],
    },
    check: {
      prompt:
        "In a water-table sand model, Eli predicts pouring water down a steep slope will carve a narrower, deeper channel than pouring the same cup down a flat slope. After testing, the steep slope cut a 3 cm deep groove while the flat slope spread a 0.5 cm puddle. Which check note explains why his prediction held?",
      choices: [
        "Water down the steeper slope carved a groove six times deeper than on the flat tray.",
        "Both sand trays absorbed cup water and turned equally dark brown during the test.",
        "Dry playground sand weighed fewer grams than damp tray mud after the lab ended.",
      ],
      correct: 0,
    },
    reteach:
      "Using a model follows three steady steps: Study, Predict, Check. First, study what changes in the diagram or tabletop setup—such as raising a ramp or blocking a path. Second, state what the model leads you to expect next. Third, run the test and place your result right beside your prediction. Mark 'Held' if the real observation matches what you predicted, or 'Did not hold' if the test turned out differently, and name the one observation that proves it.",
    transfer: {
      setting: "backyard birdhouse shade sketch",
      prompt:
        "Nora sketches the afternoon sun and a maple tree beside a birdhouse, predicting the tree's shadow will cover the birdhouse at 3:00 PM. At 3:00 PM she checks outside and sees the tree's shadow stops two meters short, leaving the birdhouse in bright sun. How should Nora log her model check?",
      choices: [
        "Mark that her prediction held because the tall maple tree still cast a dark shadow across the yard",
        "Erase the 3:00 PM field note from her journal so her original backyard sketch stays neat and clean",
        "Mark that her prediction did not hold because the shade stopped two meters before the birdhouse",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A tabletop pulley model shows a string looped over a wheel holding a 200 g block. Based on the model, you predict pulling the free end downward will lift the block straight upward. When you pull downward 15 cm, the block rises 15 cm. Which summary completes the model-prediction check?",
      choices: [
        "Prediction did not hold because pulling downward and lifting upward point in opposite directions.",
        "Prediction held because pulling 15 cm down lifted the block 15 cm straight up as modeled.",
        "Prediction could not be checked because the hanging wooden block weighed exactly 200 grams.",
      ],
      correct: 1,
      rubric: {
        what: "Make a model-based prediction, compare it to test results, and state whether it held with a reason",
        notYet: "Makes a prediction without connecting to the model or marks the result without comparing it to the observed test outcome.",
        partly: "Correctly marks whether the prediction held but needs one prompt to cite the observed test evidence explaining why.",
        yes: "Uses the model to predict an outcome and accurately records whether the prediction held using concrete test observations.",
      },
    },
  },

  "ngss.3-5-ets1-1": {
    materials: "engineering design-brief charts, criteria-versus-constraint sorting cards, and craft-supply price lists",
    teach:
      "Engineers start by defining a problem clearly before building anything. A solid problem statement names the real need, the success criteria, and the constraints. Success criteria describe what the finished design must do to count as working—for example, holding at least 500 grams without tipping and keeping dry inside. Constraints are the limits you must work inside, such as spending no more than 5 dollars, using only cardboard and tape, or finishing inside two class periods.",
    guided: {
      prompt:
        "Students need a desktop organizer that holds 12 markers upright and keeps scissors out of reach of a loose sleeve, using only 2 cereal boxes and 1 meter of tape. Which item is a constraint (limit) rather than a success criterion?",
      choices: [
        "Must hold 12 markers standing upright without tipping over",
        "May use no more than 2 cereal boxes and 1 meter of tape",
        "Must cover scissor blades cleanly inside a sturdy pocket",
      ],
      correct: 1,
      hint: "A constraint restricts your materials, budget, or schedule, while a criterion tells what the design must accomplish.",
    },
    practice: {
      prompt:
        "A school garden needs a rain cover for delicate seedlings during hailstorms. Which design brief spells out both clear success criteria and clear limits?",
      choices: [
        "Build an attractive cover for the school garden beds whenever the class finds extra afternoon time.",
        "Stretch thick plastic sheeting over tall wooden garden stakes to build a roomy greenhouse shelter.",
        "Shield six seedlings from hail while letting light in, using recycled bottles, twine, and $3 max.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "A team is designing a solar-heated lunch box warmer for a field trip. Sort each statement into Success criterion or Constraint (limit).",
      pairs: [
        ["Raises food temperature by at least 10 degrees Celsius in sunlight", "Success criterion"],
        ["Fits one sealed soup container without spilling when carried", "Success criterion"],
        ["Total supply cost cannot exceed 4 dollars per team", "Constraint (limit)"],
        ["Must be built inside a single 45-minute science block", "Constraint (limit)"],
      ],
    },
    check: {
      prompt:
        "A teacher asks teams to solve a library problem: heavy picture books keep sliding off a slick metal shelf. Which pair lists two measurable success criteria for the fix?",
      choices: [
        "Costs under 2 dollars total and uses only recycled cardboard from classroom supply bins",
        "Can be assembled inside twenty minutes and painted dark blue to match the library walls",
        "Holds ten heavy books upright without sliding and fits within the 25 cm shelf depth",
      ],
      correct: 2,
    },
    reteach:
      "Keep criteria and constraints separate with two quick questions. Ask 'How will we know our design worked?'—those answers are your success criteria, like carrying a 300-gram load or blocking wind. Then ask 'What rules hold us back?'—those answers are your constraints, like allowed supplies, money limits, weight caps, or class time. A complete engineering problem statement always lists the need plus both lists before anyone cuts a single piece of tape.",
    transfer: {
      setting: "neighborhood pet-shelter water station",
      prompt:
        "Volunteers want a shade canopy over outdoor dog bowls so water stays cool, with a maximum budget of 15 dollars and no power tools allowed. Which statement identifies the constraints of this problem?",
      choices: [
        "Spending 15 dollars or less and building without power tools",
        "Keeping water below 22 degrees Celsius and shading both bowls at noon",
        "Standing steady during breezes and letting dogs drink comfortably",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Your school hallway needs a quiet doorstopper so classroom doors stay propped open during pack-up without scratching wood floors. The principal sets a 1-dollar limit and allows only classroom recycled items. Which option states two success criteria AND one constraint accurately?",
      choices: [
        "Criteria: uses recycled items and stays under $1; Constraint: props hallway doors open quietly",
        "Criteria: holds door open cleanly with no floor scratches; Constraint: $1 max using recycled items",
        "Criteria: looks bright and neat beside the doorway; Constraint: classroom doors swing shut alone",
      ],
      correct: 1,
      rubric: {
        what: "Define a design problem by specifying measurable success criteria and material, time, or cost constraints",
        notYet: "Mixes up criteria with constraints or states a vague wish without measurable goals or stated limits.",
        partly: "Lists valid criteria or valid constraints, needing one prompt to distinguish and include both.",
        yes: "Accurately states a design problem with at least two measurable success criteria and clear material, time, or cost limits.",
      },
    },
  },

  "ngss.3-5-ets1-2": {
    materials: "solution-comparison scoring matrices, prototype sketch cards, and shared criteria checklists",
    teach:
      "Rarely does an engineer stop at the very first idea. Brainstorming two or three distinct solutions and scoring every idea against the exact same criteria and constraints reveals trade-offs fairly. Suppose a team needs a bridge across a 20 cm gap that holds 400 g and costs under 3 dollars. By putting Sketch A (folded beam) and Sketch B (arch truss) side by side in a scoring matrix, the team can see which design meets every limit rather than picking whichever drawing looks fancier.",
    guided: {
      prompt:
        "A team needs a book-return drop pad that cushions falling hardcovers, fits inside a 30 cm bin, and costs under 5 dollars. Solution A (foam tiles) costs 4 dollars, fits 28 cm, and cushions well. Solution B (pillow stack) costs 8 dollars, fits 35 cm, and cushions well. Comparing both against the shared limits, which solution meets all requirements?",
      choices: [
        "Solution A, because it cushions books while staying under $5 and inside 30 cm",
        "Solution B, because plush sofa pillows feel much softer than flat foam tiles",
        "Neither solution, because both designs cushion falling hardcover library books",
      ],
      correct: 0,
      hint: "Check each solution against all three requirements: cushioning, 30 cm width limit, and 5-dollar budget.",
    },
    practice: {
      prompt:
        "Students brainstormed three bird-feeder shields to keep squirrels away while staying under 4 dollars and letting sparrows perch. Matrix results: Cone Shield = blocks squirrels, sparrows perch, $3; Full Wire Cage = blocks squirrels, sparrows blocked too, $3; Tall Pole = squirrels climb it, sparrows perch, $2. Which choice applies the comparison table fairly?",
      choices: [
        "Pick the Tall Pole because $2 is the cheapest price on the chart.",
        "Pick the Full Wire Cage because it keeps every animal away from the seeds.",
        "Pick the Cone Shield because it meets all three shared criteria and budget limits.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Teams are comparing two paper-bridge designs (Design X and Design Y) against the criteria: spans 25 cm, holds 15 washers, uses at most 3 index cards. Sort each comparison step into Fair engineering comparison or Unfair comparison.",
      pairs: [
        ["Scoring Design X and Design Y with the same washer-load test", "Fair engineering comparison"],
        ["Counting index cards used by both prototypes against the 3-card cap", "Fair engineering comparison"],
        ["Choosing Design X simply because the team captain drew it first", "Unfair comparison"],
        ["Testing Design Y across a 15 cm gap while Design X spans 25 cm", "Unfair comparison"],
      ],
    },
    check: {
      prompt:
        "Criteria for a classroom seed-watering dripper: drips steadily for 3 days, uses zero electricity, costs under $2. Plan 1 (cotton wick from jar): runs 4 days, no electricity, $1. Plan 2 (small battery pump): runs 5 days, uses AA batteries, $6. Plan 3 (pinhole cup): empties in 4 hours, no electricity, $1. Why does Plan 1 rank highest?",
      choices: [
        "Plan 2 runs for five full days, which beats every other design on duration alone.",
        "Plan 3 uses the fewest craft parts even though its cup runs empty in four hours.",
        "Plan 1 is the only idea meeting the 3-day goal, no-electricity rule, and $2 cap.",
      ],
      correct: 2,
    },
    reteach:
      "A fair comparison chart works like a scoreboard with the same rules for every player. Write each criterion and limit across the top row, and list each different design idea down the left side. Check 'Yes' or 'No'—or give a clear score—for every box using the exact same test. A solution that wins one category while breaking a required budget or safety limit cannot beat a solution that satisfies every rule.",
    transfer: {
      setting: "community bike-rack rain shelter",
      prompt:
        "A town council compares two bike-rack covers that must shade 10 bikes, survive strong winds, and cost under $800. Option 1 (canvas tent) shades 10 bikes, tears in strong gusts, costs $450. Option 2 (sloped metal roof) shades 10 bikes, resists strong gusts, costs $750. Which decision is backed by the shared criteria?",
      choices: [
        "Option 1, because saving $300 matters more than holding steady in strong gusts",
        "Option 2, because it covers 10 bikes, handles gusts, and stays within $800",
        "Reject both options until a $1,200 curved glass shelter is added to the table",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You generated two pencil-case latch ideas that must keep 10 pencils inside when shaken, open with one hand, and use only craft supplies on hand. Velcro Flap passes the shake test, opens one-handed, and uses classroom tape and Velcro. Rubber-Band Wrap passes the shake test, needs two hands to stretch, and uses a rubber band. Which comparison conclusion is sound?",
      choices: [
        "Velcro Flap wins because it passes shaking, opens one-handed, and uses on-hand supplies.",
        "Rubber-Band Wrap wins because stretched rubber bands squeeze tightly around wooden pencils.",
        "Both designs tie because each latch keeps all ten pencils inside during the shake test.",
      ],
      correct: 0,
      rubric: {
        what: "Compare multiple brainstormed solutions fairly against shared criteria and constraints",
        notYet: "Picks a favorite idea based on appearance or one isolated feature while overlooking broken constraints.",
        partly: "Compares two solutions on one criterion, needing a prompt to weigh all shared criteria and constraints together.",
        yes: "Evaluates at least two distinct solutions against all shared criteria and limits to justify the strongest choice.",
      },
    },
  },

  "ngss.3-5-ets1-3": {
    materials: "prototype testing logs, washers or pennies for load tests, masking tape, and craft sticks",
    teach:
      "Building a first prototype is only halfway through engineering; running fair tests reveals exact failure points you can fix. In a fair prototype test, you change one design feature at a time while keeping the test load, drop height, or wind source identical. Watching closely where a model bends, slips, or tears tells you specifically what to strengthen in the next version instead of rebuilding randomly.",
    guided: {
      prompt:
        "A team tests a craft-stick bridge by stacking steel washers in the center until it collapses at 14 washers. Every time it breaks, the middle tape joint peels open while the wooden sticks stay unbroken. Which single improvement targets the observed failure point?",
      choices: [
        "Brace and retape the center joint, then retest with the exact same steel washers",
        "Paint the unbroken outer bridge ends yellow and switch to lighter plastic poker chips",
        "Shorten the desk gap to 10 cm and stack a brand-new set of smaller washers instead",
      ],
      correct: 0,
      hint: "Focus your one change on the exact spot that peeled open, and keep the washer test identical.",
    },
    practice: {
      prompt:
        "Nadia tests a paper parachute carrying a 30 g clay figure from a 2-meter balcony. On Trial 1, two strings snap right where they tie through punched holes in the tissue canopy. Which plan runs a fair redesign test?",
      choices: [
        "Switch to a 10 g clay figure, shorten the drop to 1 meter, and add thicker twine all at once.",
        "Drop the torn tissue canopy again from a taller outdoor roof to test stronger afternoon gusts.",
        "Reinforce the canopy holes with tape tabs, keep the 30 g clay and 2 m drop, and retest.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Four groups tested homemade wind-powered sail cars in front of a classroom fan. Sort each test action into Fair test targeting a weak point or Unfair or unfocused change.",
      pairs: [
        ["Adding cardboard wheel spacers after noticing wobbly axles, then using the same fan setting", "Fair test targeting a weak point"],
        ["Taping a bent mast upright after it folded at the base, then measuring distance from the same start line", "Fair test targeting a weak point"],
        ["Turning the fan from Low to High while also changing both the sail and the wheels", "Unfair or unfocused change"],
        ["Coloring stripes on the body while ignoring a wheel that stays jammed on the axle", "Unfair or unfocused change"],
      ],
    },
    check: {
      prompt:
        "An egg-drop padded box cracked an egg from a 1.5-meter drop because the foam slid to one corner on impact, leaving the egg touching bare cardboard. What should the next test record?",
      choices: [
        "Whether a hard plastic golf ball survives undamaged when tossed sideways across the rug",
        "Whether glued foam pads protect a fresh egg dropped from the exact same 1.5 m height",
        "How many bright colors of washable markers fit neatly across the cardboard lid surface",
      ],
      correct: 1,
    },
    reteach:
      "Think like a doctor checking a prototype: first keep the test conditions steady so you can spot the exact weak point, such as a tipping base or a leaking seam. Second, write down where the breakdown happened. Third, fix just that one part and run the exact same test again. If you change three things AND change the test load at once, you will never know which change actually solved the problem.",
    transfer: {
      setting: "home cardboard phone stand",
      prompt:
        "Luis folds a cardboard tablet stand for video calls, and it tips backward whenever he taps the top of the screen. Which single redesign keeps his test fair and fixes the failure point?",
      choices: [
        "Widen and weight the back flap, then tap the same tablet on the same flat table",
        "Prop a much lighter plastic classroom ruler on the stand instead of testing the tablet",
        "Rebuild the whole stand out of soft modeling clay and rest it on a tilted sofa pillow",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A foil-boat prototype holds 18 pennies before water pours over its low front bow while the back stays high and dry. Which redesign and retest plan follows fair engineering practice?",
      choices: [
        "Replace the copper pennies with dried beans and fold the back boat wall shorter at once.",
        "Raise and pinch the front bow wall higher, keep the same tub and pennies, and retest.",
        "Switch to a store-bought plastic soup bowl so the group avoids folding thin foil walls.",
      ],
      correct: 1,
      rubric: {
        what: "Plan a fair prototype test, locate the failure point, and select one targeted improvement",
        notYet: "Changes multiple unrelated variables or alters the test conditions so the weak point cannot be evaluated.",
        partly: "Spots where the prototype broke down, needing one prompt to hold test conditions constant while changing one feature.",
        yes: "Identifies the exact weak point from test data and plans a single targeted improvement under identical test conditions.",
      },
    },
  },

  "ngss.3-ess2-2": {
    materials: "world climate-zone maps, regional temperature and rainfall tables, and nonfiction climate cards",
    teach:
      "Weather tells you what the air feels like today, while climate describes the typical temperature and precipitation pattern a world region experiences over many decades. Geographers and scientists read climate maps, rainfall charts, and regional texts to compare zones around Earth. Near the equator, tropical rainforest regions stay warm year-round with heavy rain, while arid desert regions stay very dry with wide swings between hot days and cool nights, and polar regions stay freezing most of the year with little precipitation.",
    guided: {
      prompt:
        "A world climate table compares two cities over 30 years: Manaus, Brazil averages 27 degrees C year-round with 2,300 mm of rain per year; Cairo, Egypt averages 22 degrees C with only 25 mm of rain per year. Which conclusion accurately combines this climate evidence?",
      choices: [
        "Both cities share a polar climate because both temperature rows appear on one world chart.",
        "Cairo is much wetter than Manaus because 25 mm of rain pours down every single afternoon.",
        "Both stay warm, yet Manaus has a wet tropical climate while Cairo has a dry desert climate.",
      ],
      correct: 2,
      hint: "Compare both the average temperatures and the huge difference between 2,300 mm and 25 mm of yearly rain.",
    },
    practice: {
      prompt:
        "A climate atlas shows Barrow, Alaska averages below 0 degrees C for nine months a year and gets about 115 mm of yearly precipitation, mostly as snow. Miami, Florida averages above 20 degrees C every month and receives about 1,570 mm of rain. How do these two regions' climates differ?",
      choices: [
        "Barrow has a humid tropical rainforest climate while Miami has a freezing polar climate.",
        "Barrow has a cold, dry polar climate while Miami has a warm, wet climate with heavy rain.",
        "Barrow and Miami share the exact same regional climate because both border ocean water.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Read four regional climate summaries taken from a 30-year world atlas. Sort each summary into its matching climate region.",
      pairs: [
        ["Warm all 12 months with frequent heavy rain totaling over 2,000 mm each year", "Tropical rainforest"],
        ["Very little yearly rainfall, dry air, and sparse cacti or shrubs", "Arid desert"],
        ["Long freezing winters, short cool summers, and frozen tundra soil", "Polar region"],
        ["Four clear seasons with warm summers, cool winters, and moderate rain", "Temperate region"],
      ],
    },
    check: {
      prompt:
        "A student says, 'It rained hard in Phoenix, Arizona today, so Phoenix must have a rainy rainforest climate.' Which correction uses climate data accurately?",
      choices: [
        "One rainy day is weather; 30-year rain totals show Phoenix stays arid with a desert climate.",
        "One stormy afternoon proves the Arizona desert shifted permanently into a lush rainforest.",
        "Regional climate charts count only winter snowfall and ignore rainstorms in warm months.",
      ],
      correct: 0,
    },
    reteach:
      "When comparing climates from maps and tables, always check two clues together: typical temperature across the whole year and typical yearly precipitation (rain plus snow). Do not trust a single day's forecast. Putting both clues side by side—warm and wet, warm and dry, four-season moderate, or cold and dry—lets you describe how any two world regions differ and point straight to the map or chart that backs you up.",
    transfer: {
      setting: "pen-pal packing guide",
      prompt:
        "Your class is writing packing advice for a pen pal moving from a temperate town (four seasons, 950 mm yearly rain) to a tropical coastal city (28 degrees C every month, 2,400 mm yearly rain). Using the climate charts, what comparison helps most?",
      choices: [
        "Expect heavy winter blizzards in the coastal city because its yearly precipitation is higher.",
        "Expect year-round warmth and heavy rain, so pack light rain gear instead of winter parkas.",
        "Pack thick wool mittens because warm coastal cities stay below freezing for six months.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "An atlas table gives 30-year averages: Region X = 26 degrees C all year, 2,600 mm rain; Region Y = -12 degrees C winter and 5 degrees C summer, 180 mm precipitation. Which statement compares the two world regions accurately using the table?",
      choices: [
        "Region X stays much colder than Region Y because heavy tropical rains chill air below zero.",
        "Region X and Region Y both experience four moderate temperate seasons with gentle showers.",
        "Per the 30-year table, Region X is warm and very wet while Region Y is a cold, dry polar zone.",
      ],
      correct: 2,
      rubric: {
        what: "Combine information from maps or tables to compare typical temperature and precipitation of world climate regions",
        notYet: "Confuses a single day's weather with climate or misreads temperature and precipitation values from the source.",
        partly: "Compares either temperature or precipitation for two regions, needing a prompt to cite both features from the source.",
        yes: "Accurately contrasts typical temperature and precipitation across two or more world regions while referencing the climate source.",
      },
    },
  },

  "ngss.3-ess3-1": {
    materials: "weather-hazard design cards, flood-wall and roof-tie diagrams, and claim-evidence checklists",
    teach:
      "People cannot stop hurricanes, floods, lightning, or blizzards from happening, but engineers design structures that lessen the damage those weather hazards cause. To judge whether a hazard plan holds up, make a clear claim about how well it protects people or buildings and back it up with evidence of how the design works. For instance, a lightning rod protects a barn because its metal pole and thick copper cable carry electrical charge safely into the ground instead of through the wooden roof.",
    guided: {
      prompt:
        "A river town builds earthen levees and floodgates along its low riverbank before spring snowmelt. Which claim-and-evidence statement best evaluates this weather-hazard design?",
      choices: [
        "Earthen levees stop spring storm clouds from forming over snowy mountain watersheds.",
        "Earthen levees protect neighborhoods only during dry summers when riverbeds stay low.",
        "Levees reduce flood damage because raised walls hold high river water back from towns.",
      ],
      correct: 2,
      hint: "Focus on how the raised wall physically interacts with rising floodwater rather than changing the clouds.",
    },
    practice: {
      prompt:
        "Coastal builders install metal hurricane straps linking roof rafters tightly to wall studs. A wind-tunnel test shows roofs with straps stayed attached during 180 km/h gusts while unstrapped roofs lifted off. Which claim is supported by this evidence?",
      choices: [
        "Hurricane straps lessen wind damage by anchoring roof frames tightly to house walls.",
        "Hurricane straps push approaching hurricanes offshore before winds reach coastal towns.",
        "Unstrapped roofs stay safer because lifting off releases built-up attic air pressure.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each weather-hazard engineering design to the specific way it lessens damage.",
      pairs: [
        ["Metal lightning rod wired into moist soil", "Guides electrical strikes safely into the ground"],
        ["Houses built on tall concrete stilts near coasts", "Lifts living spaces above rising storm-surge water"],
        ["Steeply pitched roofs with sturdy rafters", "Helps heavy snow slide off before roofs collapse"],
        ["Reinforced window shutters over glass panes", "Blocks flying debris during high-wind storms"],
      ],
    },
    check: {
      prompt:
        "A neighborhood proposes painting wooden fences bright blue to protect homes from flash floods. Why does this proposal fail to hold up under scientific evidence?",
      choices: [
        "Blue house paint peels away only during subfreezing winter snowstorms and sleet.",
        "Paint changes color but never blocks, absorbs, or steers flowing floodwater away.",
        "Painted wooden fence boards always float upward like life jackets during floods.",
      ],
      correct: 1,
    },
    reteach:
      "When evaluating a weather-hazard design, ask two practical questions: First, what exact danger does this hazard bring—rising water, flying debris, lightning charge, or heavy snow weight? Second, how does the design's shape or material reduce that danger? A strong claim states whether the design helps AND names the mechanism or test evidence proving it, such as raised piers keeping water beneath the floor.",
    transfer: {
      setting: "schoolyard storm-drain check",
      prompt:
        "After heavy storms flooded the school soccer field, engineers planted a deep rain garden filled with gravel and thirsty native grasses beside the field. After the next two storms, standing water drained in 20 minutes instead of lasting two days. Which statement evaluates this solution with evidence?",
      choices: [
        "The rain garden stopped heavy spring thunderstorms from crossing over the neighborhood.",
        "The rain garden worsened field flooding because native grasses attract extra cloud rain.",
        "The rain garden cut flooding because gravel and roots drained runoff in 20 min vs 2 days.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A mountain school sits where heavy winter snow piles on flat roofs. One plan adds steel roof braces and a sloped metal cover so snow slides safely into a fenced yard; a second plan puts space heaters on classroom desks. Which claim about the first plan is supported by evidence?",
      choices: [
        "The sloped roof and braces hold up better by shedding snow load and strengthening framing.",
        "Classroom space heaters hold up better because warm indoor air stops outdoor snowstorms.",
        "Both designs shed heavy roof snow equally because both keep third graders cozy indoors.",
      ],
      correct: 0,
      rubric: {
        what: "Make and support an evidence-based claim about how well a design reduces weather-hazard impacts",
        notYet: "Claims a design stops weather from occurring or endorses an ineffective plan without explaining how it works.",
        partly: "States whether a hazard design works well, needing one prompt to cite evidence of how the design reduces impact.",
        yes: "States a clear claim about a hazard solution's merit supported by accurate evidence of how it reduces weather damage.",
      },
    },
  },

  "ngss.3-ls2-1": {
    materials: "animal-group field cards, survival-benefit sorting mats, and observation charts",
    teach:
      "While some animals live alone, many species form groups—such as wolf packs, honeybee hives, musk-ox herds, and meerkat clans—because living together improves their odds of surviving. Group members can spot predators sooner, defend young in a circle, hunt prey larger than one animal could catch alone, or huddle tightly to conserve body warmth in bitter cold. A strong science argument names a specific animal group and links its group behavior directly to a survival advantage.",
    guided: {
      prompt:
        "Emperor penguins stand pressed tightly together in large huddles during Antarctic blizzards, taking turns rotating from the windy outer rim into the warmer center. Which argument best explains how this group behavior helps them survive?",
      choices: [
        "Standing tightly together helps emperor penguins spot hidden fish under thick ice.",
        "Huddling cuts heat loss in icy winds so penguins conserve energy through winter.",
        "Packing into circles teaches young penguins how to fly north away from blizzards.",
      ],
      correct: 1,
      hint: "Think about what happens to body warmth when hundreds of penguins block the wind for one another.",
    },
    practice: {
      prompt:
        "Biologists observed that a single wolf rarely catches a healthy adult elk, whereas a coordinated pack of six wolves can track and bring down an elk that feeds the whole pack. What does this observation support?",
      choices: [
        "Hunting in a pack boosts success and supplies enough food for adults and pups.",
        "Wolves gather in packs mainly so six animals can crowd inside one small den.",
        "A lone wolf consistently secures far more elk meat than a wolf inside a pack.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each animal group behavior to the survival benefit it provides.",
      pairs: [
        ["Meerkat sentries stand tall and bark when a hawk nears", "Early predator warning for the clan"],
        ["Musk oxen form a horn-out ring around their calves", "Shared defense of vulnerable young"],
        ["Worker bees forage, cool the hive, and feed larvae together", "Dividing chores to raise young and store food"],
        ["Dolphins swim in a tightening circle around a school of fish", "Cooperative hunting to trap food"],
      ],
    },
    check: {
      prompt:
        "Fish data show that a lone minnow in open water is caught by a heron 60% of the time, while a minnow inside a tight school of 40 fish is caught only 12% of the time. Which argument does this data support?",
      choices: [
        "Schooling helps minnows survive by confusing herons and cutting capture risk to 12%.",
        "Swimming in a tight school makes young minnows grow twice as heavy in one afternoon.",
        "Hungry pond herons refuse to hunt minnows whenever more than five fish swim together.",
      ],
      correct: 0,
    },
    reteach:
      "To build an argument about animal groups, connect two concrete pieces: what the group DOES together and how that action solves a real survival challenge. Ask yourself: Does the group help them stay warm, find food, protect babies, or watch for danger? Pointing to a real behavior—like adult elephants surrounding a calf or geese flying in a V to save energy—turns a general idea into solid scientific evidence.",
    transfer: {
      setting: "nature-center pond observation",
      prompt:
        "At a wetland overlook, you watch twenty red-winged blackbirds swoop and call loudly together until a raccoon retreats from their reed nests. Which survival argument fits what you observed?",
      choices: [
        "The flock of blackbirds is rehearsing an autumn migration song above the reeds.",
        "The raccoon approached the cattail marsh to help repair weak bird nests.",
        "Mobbing together lets small birds chase off a large nest predator one bird could not.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Leafcutter ants live in colonies where some ants slice leaves, others carry pieces underground, others tend fungus gardens for food, and larger soldiers guard the trails. Which argument best uses this evidence?",
      choices: [
        "Leafcutter ants build colonies only because solitary ants prefer walking in neat rows.",
        "Colony living helps ants survive because specialized workers share food and defense.",
        "Leafcutter ant nests exist mainly to sweep fallen leaves off rainforest hiking paths.",
      ],
      correct: 1,
      rubric: {
        what: "Build an evidence-based argument that living in groups helps members of some animal species survive",
        notYet: "Describes an animal group without linking its cooperative behavior to a survival benefit.",
        partly: "Names a group behavior or a survival benefit, needing one prompt to connect the behavior directly to survival evidence.",
        yes: "States a clear argument connecting specific cooperative group behaviors to concrete survival advantages.",
      },
    },
  },

  "ngss.3-ls3-1": {
    materials: "plant and animal family-trait cards, pea-pod and litter data tables, and Venn-comparison boards",
    teach:
      "Plants and animals pass inherited traits—such as leaf shape, flower color, beak form, or fur markings—from parents to their offspring. That is why ducklings look like ducks and tomato seeds grow into tomato plants rather than sunflowers. Yet even among brothers and sisters from the exact same parents, traits show natural variation: one puppy may have wider white paws or a slightly shorter tail than its littermates. Studying family trait tables reveals both resemblance to parents and variation among siblings.",
    guided: {
      prompt:
        "Two spotted border collie parents have a litter of four puppies. All four have floppy ears and black-and-white fur like their parents, yet Puppy 1 has a white face stripe, Puppy 2 has one black eye patch, Puppy 3 has speckled legs, and Puppy 4 has a mostly black chest. What two ideas does this litter table demonstrate?",
      choices: [
        "Puppies copy their black-and-white coat markings from yard shadows right after birth.",
        "Offspring inherit shared family traits yet show natural individual sibling variation.",
        "Every puppy born to two border collies must look completely identical in coat pattern.",
      ],
      correct: 1,
      hint: "Notice both what all four puppies share with their parents and how the four siblings differ from each other.",
    },
    practice: {
      prompt:
        "A gardener collects seeds from a tall purple-flowered pea plant and grows six offspring plants in identical pots. All six grow climbing tendrils and purple blooms, while their petal widths measure 14 mm, 16 mm, 15 mm, 18 mm, 15 mm, and 17 mm. Which statement matches the data?",
      choices: [
        "The offspring did not inherit parent traits because petal widths did not stay at 16 mm.",
        "Climbing tendrils pass from parents, whereas flower color always switches to yellow.",
        "Offspring inherited purple blooms and tendrils while petal width varied from 14 to 18 mm.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "A class studied five bean seedlings sprouted from the same parent pod, plus a parent sunflower card. Sort each observation into Evidence of inherited trait or Evidence of sibling variation.",
      pairs: [
        ["All five seedlings grew heart-shaped bean leaves matching their parent plant", "Evidence of inherited trait"],
        ["Every seedling produced climbing stems like the parent bean vine", "Evidence of inherited trait"],
        ["Seedling A's first leaf is 3.2 cm wide while Seedling D's is 4.1 cm wide", "Evidence of sibling variation"],
        ["Two seedlings have pale green stems while three have slightly darker stems", "Evidence of sibling variation"],
      ],
    },
    check: {
      prompt:
        "Look at a farm table of four lambs from two curly-wooled sheep: Lamb 1 has curly cream wool (3.8 kg), Lamb 2 has curly cream wool with brown ears (4.2 kg), Lamb 3 has curly cream wool (4.0 kg), Lamb 4 has curly tan wool (3.6 kg). Which detail gives evidence of variation within this sibling group?",
      choices: [
        "All four newborn lambs stand on four hooves and have two drooping ears.",
        "All four young lambs drink warm milk from their curly-wooled mother sheep.",
        "Birth weights vary from 3.6 to 4.2 kg and wool shades and ear markings differ.",
      ],
      correct: 2,
    },
    reteach:
      "When reading a family trait table, look with two lenses: first scan for what stays the same between parents and offspring—that is inheritance, like maple seeds growing jagged maple leaves. Second, scan across the row of brothers and sisters for small differences in size, pattern, or shade—that is variation within a group. Both patterns always appear together in real living populations.",
    transfer: {
      setting: "botanical garden seed bed",
      prompt:
        "In a greenhouse bed planted from one red-spotted lily parent, all twelve new lilies bloom with six curved petals and dark spots, yet spot counts per petal range from 9 to 17. What conclusion does this garden bed support?",
      choices: [
        "Offspring inherit core flower traits from their parent while varying in exact spot count.",
        "Dark spots appear on lily petals randomly only when honeybees land on open blossoms.",
        "Garden plants cannot inherit parent traits whenever siblings show different spot counts.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A bird-banding table records four hatchlings from two barn swallows with forked tails and rusty throats. All four grow forked tails and rusty throats, while their wing lengths at fledging measure 112 mm, 116 mm, 114 mm, and 119 mm. Which conclusion uses the data accurately?",
      choices: [
        "Barn swallow wing length comes only from summer wind speed, never from parent birds.",
        "Hatchlings inherited forked tails and rusty throats while varying in wing length (112–119 mm).",
        "Only the hatchling with 119 mm wings inherited traits from the two parent barn swallows.",
      ],
      correct: 1,
      rubric: {
        what: "Use trait data as evidence for both inheritance from parents and variation among similar offspring",
        notYet: "Claims offspring must be identical to parents or overlooks either inherited similarities or sibling differences in the data.",
        partly: "Cites either parent-offspring similarity or sibling variation from the table, needing one prompt to include both.",
        yes: "Uses specific data values to show both inherited traits shared with parents and trait variation among siblings.",
      },
    },
  },

  "ngss.3-ls3-2": {
    materials: "twin-plant comparison photos, environmental-factor cards, and cause-and-effect tables",
    teach:
      "Not every trait comes strictly from parents; an organism's environment can also shape how its traits develop. Identical plant cuttings placed in full sun grow thick green stems, whereas cuttings from the very same parent grown in dim light stretch pale and spindly. Similarly, a flamingo's bright pink feathers come from pigments in the shrimp and algae it eats, and a tree battered by steady coastal winds leans inland. Comparing genetically similar organisms raised in different surroundings proves when the environment caused the trait difference.",
    guided: {
      prompt:
        "Two genetically identical hydrangea cuttings are planted in different garden beds. Cutting A grows in acidic soil and blooms bright blue; Cutting B grows in alkaline soil and blooms soft pink. What does this evidence show?",
      choices: [
        "Soil chemistry in the environment shaped flower color, not different parents.",
        "Cutting A must belong to a totally separate garden species than Cutting B.",
        "Hydrangea petals change color randomly every time honeybees visit the bush.",
      ],
      correct: 0,
      hint: "Both cuttings started identically from the same parent plant, so look at what differed between the two beds.",
    },
    practice: {
      prompt:
        "Two littermate Labrador retrievers weigh the same at one year old. Over the next two years, Dog A gets daily walks and measured meals and stays lean (29 kg), while Dog B gets little exercise and frequent table scraps and becomes heavy (39 kg). What caused this weight difference?",
      choices: [
        "Dog B inherited heavier bones two whole years after being born in the litter.",
        "Dog A shrank steadily because outdoor afternoon sunlight dissolves dog muscle.",
        "Environmental factors—diet and daily exercise—shaped their adult body weight.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each observed trait difference into Shaped by the environment or Strictly inherited from parents.",
      pairs: [
        ["Pine trees on a windy cliff lean sideways while lowland pines grow straight", "Shaped by the environment"],
        ["A dry potted fern develops brown crispy tips while its watered twin stays lush", "Shaped by the environment"],
        ["A flamingo fed pigment-rich brine shrimp develops bright pink plumage", "Shaped by the environment"],
        ["An oak acorn grows oak leaves instead of smooth willow leaves", "Strictly inherited from parents"],
      ],
    },
    check: {
      prompt:
        "A student grows two trays of identical grass seeds. Tray 1 gets 50 mL of water every other day and grows 14 cm tall; Tray 2 gets 10 mL of water once a week and grows 4 cm tall. Why does this prove environment shaped stem height?",
      choices: [
        "Both trays started from identical seeds, yet only Tray 2 rested beside a blue wall.",
        "Grass blade height shifts randomly regardless of how much water reaches the roots.",
        "Since both used identical seeds, the 10 cm gap came from water supply, not heredity.",
      ],
      correct: 2,
    },
    reteach:
      "How can you tell an environmental trait apart from an inherited one? Look for a 'same start, different surroundings' clue. When two seeds from the same pod, two cuttings from the same bush, or two siblings live in different light, water, food, or wind conditions and turn out differently, the environment caused that difference. Always name the exact outside factor—like drought, soil minerals, or diet—in your explanation.",
    transfer: {
      setting: "backyard vegetable patch",
      prompt:
        "A gardener plants seeds from one zucchini packet in two beds. Bed 1 has rich compost and produces 1.2 kg zucchinis; Bed 2 has packed clay soil and produces 0.4 kg zucchinis. How should the gardener explain the size gap?",
      choices: [
        "The seed packet accidentally mixed giant pumpkin seeds into Bed 1 before planting.",
        "Richer soil nutrients in Bed 1—an environmental factor—grew larger fruit from twin seeds.",
        "Zucchini fruit weight depends mainly on which day of the week garden seeds are sown.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two young goldfish from the same hatch are placed in separate tanks. Fish 1 lives in a spacious filtered tank with balanced food and grows 11 cm long; Fish 2 lives in a tiny crowded bowl with scarce food and stays 5 cm long. Which explanation uses this evidence accurately?",
      choices: [
        "Tank space and food supply—environmental factors—shaped how large each fish grew.",
        "Fish 2 inherited a tiny-body trait that somehow skipped its hatchmate Fish 1 entirely.",
        "Goldfish body length cannot be altered by tank room or diet once eggs have hatched.",
      ],
      correct: 0,
      rubric: {
        what: "Back up with evidence that environmental factors can shape an organism's traits",
        notYet: "Attributes a clear environment-driven trait difference solely to inheritance or ignores the given case evidence.",
        partly: "Identifies the environmental factor, needing one prompt to explain why the case proves environment rather than inheritance.",
        yes: "Accurately links a specific environmental condition to the observed trait difference using evidence from the case.",
      },
    },
  },

  "ngss.3-ls4-1": {
    materials: "fossil cast replicas (ammonite, fern, shark tooth, trilobite), magnifying lenses, and habitat clue charts",
    teach:
      "Fossils are preserved remains or traces—like shells, bones, leaf prints, and footprints—of organisms that lived long ago. By comparing a fossil's body structures to living plants and animals, paleontologists identify what kind of organism it was: fins and gill plates point to fish, while broad flat fronds point to woodland ferns. Even better, the location of fossils reveals ancient environments. Finding marine clam shells and coral fossils inside dry desert limestone is strong evidence that an ancient ocean once covered that land.",
    guided: {
      prompt:
        "Geologists hiking high on a dry, rocky hillside in Utah uncover layers of sandstone packed with fossilized oyster shells and coiled sea-snail shells. What is the best inference about that area long ago?",
      choices: [
        "That dry hillside lay beneath ocean water long ago where shellfish lived.",
        "Ancient oysters crawled slowly up dry rocky cliffs to avoid ocean predators.",
        "Modern hikers recently pushed beach seashells deep inside solid sandstone.",
      ],
      correct: 0,
      hint: "Oysters and sea snails live underwater in salty seas; ask how their shells became buried in ancient sediment there.",
    },
    practice: {
      prompt:
        "Scientists digging in icy Antarctica unearth fossilized tree trunks and wide leafy fern impressions preserved in dark stone. What does this fossil evidence indicate about Antarctica's distant past?",
      choices: [
        "Green ferns and tall forest trees currently sprout underneath Antarctic ice sheets.",
        "Storm winds blew whole rainforest tree trunks across southern oceans last winter.",
        "Antarctica once had a much warmer, greener climate capable of supporting forests.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Examine four fossil finds and match each fossil clue to the ancient environment it indicates.",
      pairs: [
        ["Fossilized shark teeth and coral branches in prairie rock", "Ancient warm ocean"],
        ["Broad fern leaf prints and coal-forming swamp wood", "Ancient wet forest or swamp"],
        ["Fossilized freshwater fish and cattail reeds in shale", "Ancient lake or river"],
        ["Fossilized camel and grazing-horse bones in siltstone", "Ancient dry grassland"],
      ],
    },
    check: {
      prompt:
        "A museum displays a fossil cast showing sharp, jagged triangular teeth and a fin outline, beside a second cast showing flat grinding molars and hooves. What can you infer about the two organisms?",
      choices: [
        "Both rock casts preserved broad leafy wetland plants that floated on a shallow pond.",
        "The first cast came from a meat-eating sea animal; the second from a plant-eating land mammal.",
        "The first creature chewed tough prairie grass while the second swam through ocean reefs.",
      ],
      correct: 1,
    },
    reteach:
      "Read every fossil like a two-part detective clue. Clue 1 (Body Parts): Look at teeth, fins, wings, shells, or leaves to tell what type of organism left the print. Clue 2 (Habitat Match): Ask where an organism with those parts needed to live—salt water, fresh river, humid forest, or dry plain. When that ancient habitat looks totally different from the rocks you see today, the fossil proves the environment changed dramatically over deep time.",
    transfer: {
      setting: "state-park canyon quarry",
      prompt:
        "During a field trip to a dry canyon wall, students spot three-toed dinosaur footprints beside ripple marks hardened in stone. What ancient setting does this combination of fossils suggest?",
      choices: [
        "A muddy shore or riverbank where land animals walked before mud hardened to rock",
        "A deep dark ocean trench far below where any three-toed land animal could stand",
        "A solid polar ice cap with frozen snow and zero wet mud or sandy silt underneath",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A rock slab collected from a grassy Kansas meadow contains fossilized fish skeletons and sea-lily stems. Which statement accurately uses this fossil evidence?",
      choices: [
        "The slab proves Kansas meadows have always stayed dry grasslands with zero oceans nearby.",
        "The fossils show marine fish and sea lilies lived there long ago when that land was underwater.",
        "The rock proves ancient sea fish breathed dry prairie air before summer creeks dried up.",
      ],
      correct: 1,
      rubric: {
        what: "Analyze fossil features and locations as evidence of past organisms and ancient environments",
        notYet: "Misidentifies the organism type or assumes the ancient habitat matched today's landscape without using fossil clues.",
        partly: "Identifies the kind of fossilized organism accurately, needing one prompt to infer the ancient environment it lived in.",
        yes: "Uses fossil body features and rock context to identify past organisms and accurately infer their ancient environment.",
      },
    },
  },

  "ngss.3-ls4-2": {
    materials: "species variation-card decks, habitat-pressure scenario strips, and survival tally charts",
    teach:
      "Even within the exact same species, individuals vary in traits like spine thickness, coat shade, running stamina, or flower scent. When an environmental pressure hits—such as hungry predators, drought, or cold snaps—one version of a trait can give certain individuals a survival or reproduction edge. Those better-suited individuals live longer, find mates more often, and pass their helpful traits to offspring. Using comparison data lets us explain specifically why one individual has an advantage over another of the same species.",
    guided: {
      prompt:
        "On a pale sandy beach, two beach mice of the same species live side by side: Mouse A has light tan fur and Mouse B has dark brown fur. Owls hunt the beach every night. Field counts show 18 of 20 light mice survived the month compared to 5 of 20 dark mice. Which explanation uses the evidence accurately?",
      choices: [
        "Mouse B holds the survival edge because dark brown coats absorb helpful warm moonlight.",
        "Both coat shades face equal hunting risk because nocturnal owls cannot see contrast.",
        "Mouse A has an edge because pale fur blends into sand (18/20 survived vs 5/20 dark).",
      ],
      correct: 2,
      hint: "Compare how each coat color matches the pale beach and look at the survival numbers: 18/20 versus 5/20.",
    },
    practice: {
      prompt:
        "Two desert cacti of the same species grow near hungry jackrabbits. Cactus 1 has sparse short spines (4 per cm); Cactus 2 has dense long spines (14 per cm). Over a dry summer, rabbits chewed 80% of sparse-spined cacti but only 15% of dense-spined cacti. Which individual is more likely to survive and produce seeds?",
      choices: [
        "Cactus 1, because sparse short spines leave extra open stem space for summer rain.",
        "Cactus 2, because dense long spines deter rabbits—only 15% chewed versus 80%.",
        "Neither cactus, because every individual in one plant species shares identical spines.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each trait variation within a species to the specific survival or reproduction advantage it provides.",
      pairs: [
        ["Peacock with bright, symmetrical tail feathers", "Attracts mates more successfully to reproduce"],
        ["Wildflower with sweeter nectar scent than nearby plants of the same species", "Draws more bee pollinators to make seeds"],
        ["Snowshoe hare whose coat turns pure white earliest in snowy autumn", "Camouflages from foxes on fresh snow"],
        ["Prairie grass with deeper roots during a summer drought", "Reaches underground moisture when shallow roots dry out"],
      ],
    },
    check: {
      prompt:
        "In a forest of dark-barked trees, a species of moth appears in light gray and charcoal-black forms. Bird-feeding data: birds ate 34 light moths and 9 charcoal moths in one week. What explains the difference?",
      choices: [
        "Charcoal moths blend into dark bark, giving them an edge escaping hungry birds.",
        "Light gray moths taste far sweeter to woodland birds than dark charcoal moths do.",
        "Charcoal moths migrate south every autumn while light gray moths remain behind.",
      ],
      correct: 0,
    },
    reteach:
      "Always link three pieces when explaining a trait advantage: the variation between two individuals of the SAME species, the real pressure they face (like predators, drought, or attracting pollinators), and the data showing who did better. A trait is not 'good' everywhere—thick fur helps in an Arctic freeze, whereas thin fur helps in a desert heat wave. Naming both the pressure and the data makes your explanation airtight.",
    transfer: {
      setting: "school meadow pollinator count",
      prompt:
        "In a clover patch of one species, wide-petaled blossoms received 42 bee visits in an hour while narrow-petaled blossoms received 16 visits. Which reproduction edge does this count reveal?",
      choices: [
        "Narrow-petaled clover makes more seeds because honeybees leave its flowers undisturbed.",
        "Wide-petaled clover gains a reproduction edge from extra bee visits transferring pollen.",
        "Clover petal width has no measurable link to spring pollinator visits or seed making.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A table compares two individuals of the same finch species during a drought when only hard, thick-shelled seeds remain: Finch A has a thin 7 mm beak (cracked 2 seeds in 5 minutes); Finch B has a stout 12 mm beak (cracked 19 seeds in 5 minutes). Which explanation is backed by the data?",
      choices: [
        "Finch A holds the edge because a thinner, lighter beak makes flying easier in dry heat.",
        "Both finches survive equally well because both birds belong to the exact same species.",
        "Finch B has the edge because its stout 12 mm beak cracked 19 hard seeds versus only 2.",
      ],
      correct: 2,
      rubric: {
        what: "Explain with evidence how a trait difference gives some individuals of a species a survival or reproduction advantage",
        notYet: "Picks the disadvantaged individual or explains survival without connecting the trait variation to the environmental pressure and data.",
        partly: "Identifies the advantaged individual accurately, needing one prompt to cite the pressure and data value explaining why.",
        yes: "Uses concrete trait and performance data to explain why one individual holds an edge in surviving or reproducing under a named pressure.",
      },
    },
  },

  "ngss.3-ls4-3": {
    materials: "habitat profile boards (desert, wetland, coral reef, arctic tundra) and organism-need cards",
    teach:
      "Every habitat supplies a distinct mix of temperature, water, shelter, and food. Because organisms have specialized body structures and needs, any single habitat lets some organisms thrive, lets others barely get by, and leaves others unable to survive at all. In a hot, dry desert, a kangaroo rat thrives without drinking liquid water, a visiting hawk gets by while hunting along the edge, and a freshwater trout cannot survive because it needs cool flowing water for its gills.",
    guided: {
      prompt:
        "A freshwater marsh has warm shallow water, muddy banks, reeds, and plenty of insects, but freezes solid only briefly in mild winters. Which set accurately sorts a bullfrog, a visiting deer, and a saltwater clownfish for this marsh?",
      choices: [
        "Thrive: saltwater clownfish; Barely get by: marsh bullfrog; Cannot survive: deer",
        "Thrive: bullfrog; Barely get by: edge-grazing deer; Cannot survive: clownfish",
        "Thrive: all three animals equally well because fresh water sits inside the marsh",
      ],
      correct: 1,
      hint: "Check each animal's water and food needs: bullfrogs need fresh shallow water, while clownfish require warm salty ocean reefs.",
    },
    practice: {
      prompt:
        "An Arctic tundra habitat has frozen ground, icy winds, low mosses, and temperatures below freezing for most of the year. Using organism-need evidence, why can a tropical banana tree NOT survive there?",
      choices: [
        "Banana trees require year-round warmth and liquid water, so freezing tundra kills them.",
        "Banana trees grow far too slowly because Arctic summers receive zero hours of daylight.",
        "Migrating Arctic caribou eat tropical banana trunks before roots can anchor in moss.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Consider a hot, arid Sonoran Desert habitat (less than 200 mm yearly rain, scorching summer sun, sandy soil). Sort each organism into Thrives well, Barely gets by, or Cannot survive.",
      pairs: [
        ["Saguaro cactus with waxy skin and water-storing pleated stem", "Thrives well"],
        ["Sidewinder rattlesnake that hunts at night and burrows under cool sand", "Thrives well"],
        ["Grassland sparrow relying on rare roadside lawn sprinklers", "Barely gets by"],
        ["Freshwater river otter that needs deep streams and daily fish", "Cannot survive"],
      ],
    },
    check: {
      prompt:
        "A shady northern spruce forest has cool temperatures, acidic pine-needle soil, and dim light on the forest floor. Which plant will thrive best there and why?",
      choices: [
        "A shade-tolerant moss suited to cool, damp, acidic ground",
        "A sun-loving barrel cactus built for hot, dry desert flats",
        "A floating ocean kelp needing salty waves to stay upright",
      ],
      correct: 0,
    },
    reteach:
      "To judge who survives where, put the habitat's conditions on one side and the organism's non-negotiable needs on the other. Check four needs: water type and amount, temperature range, food source, and shelter. If all four needs match closely, the organism thrives. If one or two needs are scarce, it struggles. If an essential need—like salt water for a sea star or unfrozen water for a lily pad—is missing completely, it cannot survive there.",
    transfer: {
      setting: "classroom terrarium planning",
      prompt:
        "Students design a sealed, misted glass terrarium filled with damp moss and low indirect light. Which organism should NOT be placed inside because its habitat needs clash with damp shade?",
      choices: [
        "A small woodland fern whose leaves thrive in cool humid shade",
        "A garden pill bug that breathes through damp gills under wet bark",
        "A desert aloe succulent whose roots rot in constantly soggy shade",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A fast-flowing, icy mountain stream stays near 8 degrees C with rocky rapids and abundant aquatic insects. Which argument accurately predicts who thrives and who cannot survive there?",
      choices: [
        "Warm-water alligators thrive in icy rapids while brook trout cannot survive chilly water.",
        "Brook trout thrive in oxygen-rich 8 °C water with insects, while tropical goldfish freeze.",
        "Both tropical goldfish and desert tortoises thrive whenever rocky mountain streams are clear.",
      ],
      correct: 1,
      rubric: {
        what: "Argue from organism-need evidence why some organisms thrive, some struggle, and some cannot survive in a given habitat",
        notYet: "Places organisms into a habitat without matching their specific water, temperature, shelter, or food needs.",
        partly: "Sorts organisms correctly for a habitat, needing one prompt to justify a placement with a concrete need-based reason.",
        yes: "Accurately classifies organisms as thriving, struggling, or unable to survive in a habitat and defends each with specific need evidence.",
      },
    },
  },

  "ngss.3-ls4-4": {
    materials: "habitat-change case cards, mitigation-plan scorecards, and ecosystem-impact diagrams",
    teach:
      "When an environment changes—such as a wetland being drained for parking, a highway splitting a forest, or a wildfire clearing shrubs—the plants and animals living there are affected too. Some move away, some decline, and different species may move in. Scientists and engineers design solutions to help wildlife adapt or recover, then evaluate each plan with evidence. A worthwhile solution directly addresses the survival need that the environmental change disrupted.",
    guided: {
      prompt:
        "A four-lane highway cuts straight through a forest where spotted salamanders migrate each spring from wooded hills to vernal ponds to lay eggs. Road counts show 70% fewer salamanders reaching the ponds safely. Town engineers build damp underground wildlife tunnels under the road lined with guide fences. How well does this solution address the problem?",
      choices: [
        "Poorly, because spotted salamanders prefer walking across hot dry asphalt over damp tunnels.",
        "Well, because guide fences and moist tunnels let migrating salamanders avoid highway traffic.",
        "Poorly, because burying narrow concrete tunnels drains every spring vernal pond in the woods.",
      ],
      correct: 1,
      hint: "Connect the exact problem (cars blocking migration to breeding ponds) with what the damp tunnels accomplish.",
    },
    practice: {
      prompt:
        "Farmers drained half of a prairie marsh to plant corn, leaving migrating ducks with little shallow water and few marsh reeds for nesting. Two plans are proposed: Plan A builds wooden birdhouses on dry telephone poles; Plan B restores a 4-acre shallow wetland pond beside the field planted with native cattails. Which evaluation uses evidence accurately?",
      choices: [
        "Plan B works better because ducks nest in reeds near shallow water, replacing lost marsh.",
        "Plan A works better because prairie ducks prefer nesting atop tall dry wooden poles.",
        "Both plans fail equally because migrating ducks never return once any wetland changes.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each environmental change to the solution that directly helps the affected living things.",
      pairs: [
        ["A new dam blocks salmon from swimming upstream to spawn", "Build a stepped fish ladder carrying flowing water around the dam"],
        ["Clearing riverside trees warms stream water too much for trout", "Replant native shade trees along the bare stream banks"],
        ["Paving a meadow removes milkweed needed by monarch caterpillars", "Plant connected native milkweed strips along park borders"],
        ["Bright beachfront floodlights confuse newly hatched sea turtles", "Switch to low, shielded amber coastal lights during nesting season"],
      ],
    },
    check: {
      prompt:
        "A wildfire burns mature pine trees across a hillside, leaving bare ash soil that washes mud into a trout creek whenever it rains. One volunteer suggests spreading straw mulch and native grass seed on the slopes; another suggests hanging plastic wind chimes. Which judgment is supported by science?",
      choices: [
        "Straw mulch and roots anchor hillside soil against mud runoff, while chimes cannot hold dirt.",
        "Hanging metal wind chimes works better because loud ringing pushes storm clouds away.",
        "Neither restoration plan helps because mountain trout prefer murky mud over clear creeks.",
      ],
      correct: 0,
    },
    reteach:
      "Evaluate any habitat-change solution in two steps. Step 1: Pinpoint exactly WHICH organisms were harmed and WHAT essential need vanished—breeding ground, safe travel path, shade, clean water, or host plant. Step 2: Check whether the proposed solution actually restores that exact need. A flashy fix that ignores what the affected animals or plants actually require earns a low score.",
    transfer: {
      setting: "town creek culvert upgrade",
      prompt:
        "A narrow raised metal pipe under a park trail blocked creek minnows and frogs from swimming upstream during dry summers. The town replaces it with a wide arched bridge whose bottom is natural creek gravel and flowing water. Why does this solution merit a high rating?",
      choices: [
        "Corrugated metal drainage pipes always rust through during heavy winter snowstorms.",
        "Wider arched park bridges let weekend cyclists cross creek trails with less braking.",
        "Gravel bottoms and steady flow reopen the stream path so minnows and frogs travel upstream.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "After a neighborhood clears wild berry thickets for a soccer complex, local songbird counts drop from 45 birds per morning to 11. Plan 1 plants a dense border of native berry bushes and shade trees around the field edges; Plan 2 sprays the soccer grass greener each week. Which judgment is best backed by evidence?",
      choices: [
        "Plan 2 works better because freshly fertilized turf grass supplies abundant berries for birds.",
        "Plan 1 works better because native berry shrubs and trees replace lost food and nest cover.",
        "Both plans perform equally well because woodland songbirds only need short open lawn grass.",
      ],
      correct: 1,
      rubric: {
        what: "Evaluate a proposed solution to an environmental change using evidence about affected organisms' needs",
        notYet: "Rates a solution without connecting the environmental change to the affected organisms or their survival needs.",
        partly: "Names how a habitat changed or whether a solution helps, needing one prompt to cite evidence tying the fix to affected organisms.",
        yes: "Clearly explains which organisms a habitat change affects and evaluates a solution with need-based evidence.",
      },
    },
  },

  "ngss.3-ps2-1": {
    materials: "dual spring scales, wooden tug-of-war carts, metric weights, and force-arrow diagrams",
    teach:
      "A force is a push or a pull with both a strength and a direction. When forces acting on an object are equal in strength and point in opposite directions, they are balanced—so a stationary object stays still, and a moving object keeps moving steadily without changing direction or speed. When forces are unequal or act in the same direction, they are unbalanced, which changes the object's motion: starting it moving, speeding it up, slowing it down, or turning it. Spring scales let us measure pulls directly to tell balanced trials from unbalanced ones.",
    guided: {
      prompt:
        "Two students hook spring scales to opposite ends of a wooden cart resting on a smooth table. Trial 1: Left pulls 5 N, Right pulls 5 N -> cart stays motionless. Trial 2: Left pulls 5 N, Right pulls 9 N -> cart rolls right. Which trial had unbalanced forces?",
      choices: [
        "Trial 1, because two different lab partners pulled opposite ends of the wooden cart.",
        "Trial 2, because the 9 N right pull beat the 5 N left pull and moved the cart right.",
        "Neither trial, because a classroom cart stays frozen whenever two scales pull on it.",
      ],
      correct: 1,
      hint: "Compare the two opposite pulls: equal pulls (5 N vs 5 N) balance out, while unequal pulls (5 N vs 9 N) are unbalanced.",
    },
    practice: {
      prompt:
        "A heavy supply crate sits still in the hallway. Mia pushes east with 20 N while friction from the floor pushes west with 20 N. What happens to the crate's motion?",
      choices: [
        "The crate glides steadily eastward across the tiled hallway floor without slowing.",
        "The crate bounces upward off the hallway floor because both forces reach 20 N.",
        "The crate stays still because 20 N east and 20 N west friction are balanced forces.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Review four recorded tug-of-war trials on a rolling cart. Sort each trial into Balanced forces or Unbalanced forces.",
      pairs: [
        ["Left pulls 8 N, Right pulls 8 N; cart stays at 0 cm mark", "Balanced forces"],
        ["Book rests steadily on a desk: gravity pulls down 6 N, desk pushes up 6 N", "Balanced forces"],
        ["Left pulls 4 N, Right pulls 10 N; cart accelerates to the right", "Unbalanced forces"],
        ["Rolling ball hits thick grass: friction pushes opposite its motion and slows it to a stop", "Unbalanced forces"],
      ],
    },
    check: {
      prompt:
        "During a cart investigation, a student wants to show that balanced forces keep a resting cart motionless while unbalanced forces make it roll left. Which two trials should the student run?",
      choices: [
        "Trial A: pull right 6 N and left 0 N (rolls right); Trial B: pull right 12 N and left 0 N",
        "Trial A: pull left 0 N and right 0 N (no touch); Trial B: pull right 4 N and left 4 N",
        "Trial A: pull 7 N left vs 7 N right (still); Trial B: pull 11 N left vs 7 N right (left)",
      ],
      correct: 2,
    },
    reteach:
      "Picture force arrows on opposite sides of a block like numbers on a balance scale. If the left arrow says 6 N and the right arrow says 6 N, they cancel to zero—balanced forces, so motion does not change. If one arrow grows bigger, say 10 N left versus 6 N right, there is an extra 4 N pushing left—unbalanced forces, so the block changes motion toward the stronger pull. Checking both arrow sizes and directions tells you immediately whether motion will change.",
    transfer: {
      setting: "grocery cart aisle push",
      prompt:
        "While rolling a heavy grocery cart down a flat aisle, you let go of the handle and floor friction pushes backward against the wheels with no forward push to match it. Why does the cart slow down and stop?",
      choices: [
        "Backward friction acts as an unbalanced force that slows the cart to a stop.",
        "The forces acting on the rolling cart became perfectly balanced when you let go.",
        "Earth's gravity switched off beneath the wheels once your hands left the bar.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Lab table of a wooden block pulled by two opposing spring scales: Trial 1 (Left 6 N, Right 6 N -> stayed still), Trial 2 (Left 12 N, Right 6 N -> slid left), Trial 3 (Left 4 N, Right 9 N -> slid right). Which summary identifies the unbalanced trials accurately?",
      choices: [
        "Only Trial 1 had unbalanced forces because the wooden block stayed locked at zero.",
        "Trials 2 and 3 had unbalanced forces because unequal pulls moved the block.",
        "All three trials had balanced forces because both spring scales stayed hooked on.",
      ],
      correct: 1,
      rubric: {
        what: "Use investigation data to distinguish balanced forces (no change in motion) from unbalanced forces (change in motion)",
        notYet: "Mislabels balanced trials as unbalanced or predicts motion when opposite forces are equal.",
        partly: "Identifies which trials showed motion, needing one prompt to connect the motion change to unequal opposite forces.",
        yes: "Accurately classifies balanced and unbalanced force trials and explains how each affected the object's motion.",
      },
    },
  },

  "ngss.3-ps2-2": {
    materials: "string-and-washer pendulums, meter sticks, bouncy rubber balls, and repeating-motion pattern charts",
    teach:
      "Many objects move in regular, repeating patterns—such as a playground swing gliding back and forth, a string pendulum ticking side to side, or a dropped rubber ball bouncing lower by a steady fraction each bounce. When scientists measure and record the first few cycles of a repeating motion, they uncover a reliable rule. That pattern lets them predict exactly where the object will move next or how high its next bounce will reach, and then test the prediction.",
    guided: {
      prompt:
        "A classroom washer pendulum is released from the 20 cm mark on the left side of a ruler. Its path records: Left 20 cm -> Center 0 cm -> Right 20 cm -> Center 0 cm -> Left 20 cm. Based on this repeating pattern, where will the washer pass next?",
      choices: [
        "Back through Center 0 cm heading toward Right 20 cm",
        "Straight upward above the desk without swinging through center",
        "Stopping immediately at Left 20 cm and reversing upward",
      ],
      correct: 0,
      hint: "Follow the back-and-forth cycle in order: after reaching Left 20 cm, where did it travel the first time?",
    },
    practice: {
      prompt:
        "Tessa drops a tennis ball from 100 cm and records each bounce peak: Bounce 1 = 60 cm, Bounce 2 = 36 cm, Bounce 3 = 22 cm. Using this steady decreasing pattern, which prediction for Bounce 4 is most reasonable?",
      choices: [
        "About 70 cm, rebounding higher than the very first recorded bounce",
        "Exactly 36 cm, repeating the exact height of Bounce 2 forever",
        "About 13 cm, rebounding roughly six-tenths as high as Bounce 3",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each moving object into Predictable repeating pattern or Irregular motion hard to predict.",
      pairs: [
        ["A playground swing released smoothly without extra pushes", "Predictable repeating pattern"],
        ["A Ferris wheel turning at a steady pace around its hub", "Predictable repeating pattern"],
        ["A dry autumn leaf tumbling in shifting gusty wind", "Irregular motion hard to predict"],
        ["A balloon flying wild after its neck is released untied", "Irregular motion hard to predict"],
      ],
    },
    check: {
      prompt:
        "A toy windmill spins 6 full turns every 5 seconds in front of a steady desk fan: 5 s -> 6 turns, 10 s -> 12 turns, 15 s -> 18 turns. What total number of turns does this pattern predict at 25 seconds?",
      choices: [
        "20 turns",
        "24 turns",
        "30 turns",
      ],
      correct: 2,
    },
    reteach:
      "Finding a motion pattern is just like spotting a number rule in math, except you read it from movement. Record at least three steps in order—positions like Left, Center, Right, Center, or measurements like 80 cm, 40 cm, 20 cm. Ask: 'What repeats or changes by the same rule every single turn?' Apply that exact rule one step further to make your prediction, then watch the next cycle to verify it.",
    transfer: {
      setting: "park carousel turn count",
      prompt:
        "At a park, a painted horse on a steady carousel rises to its highest point every 4 seconds: Peak at 0 s, 4 s, 8 s, and 12 s. Using this recorded pattern, when should you expect the horse to reach its next peak?",
      choices: [
        "At 14 seconds",
        "At 16 seconds",
        "At 22 seconds",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A marble rolls back and forth inside a smooth curved bowl. Its highest marks are recorded in order: Left 12 cm -> Right 11 cm -> Left 10 cm -> Right 9 cm. What prediction does this pattern support for the marble's very next peak?",
      choices: [
        "Left side reaching about 8 cm, alternating sides while dropping 1 cm",
        "Right side jumping suddenly back up to 14 cm on the very next swing",
        "Stopping flat at Left 12 cm without crossing the bottom of the bowl",
      ],
      correct: 0,
      rubric: {
        what: "Record a repeating motion pattern and use it to predict the object's next motion accurately",
        notYet: "Guesses a next position or height that contradicts the recorded repeating direction or numerical trend.",
        partly: "Predicts either the next direction or the approximate size accurately, needing one prompt to combine both parts of the pattern.",
        yes: "Uses the recorded motion pattern to make and verify an accurate prediction of the object's next position or value.",
      },
    },
  },

  "ngss.3-ps2-3": {
    materials: "bar and ring magnets, steel paper clips, inflated latex balloons, wool cloth, and tiny tissue bits",
    teach:
      "Some pushes and pulls happen even when two objects never touch—these are non-contact forces. Magnets pull iron and steel across empty air, and their poles attract opposites (north to south) while repelling matching poles (north to north). Static electricity also acts at a distance: rubbing a balloon on wool transfers electrical charge so the balloon pulls tissue scraps upward across a gap. Good science questions about these phenomena ask how changing one cause—like distance, pole orientation, or rub count—changes the effect across the gap.",
    guided: {
      prompt:
        "After noticing a rubbed balloon lifts tiny confetti pieces without touching them, Jamal wants to ask a cause-and-effect question his lab group can investigate with balloons, wool cloth, and a ruler. Which question fits best?",
      choices: [
        "How does rubbing a balloon 5 vs 20 times on wool change its tissue-lifting distance?",
        "Why do grocery-store party balloons usually come in red, yellow, and purple bags?",
        "Which third-grade student in our classroom can inflate the largest round balloon?",
      ],
      correct: 0,
      hint: "Look for a question linking a cause (rubbing count) to a measurable non-contact effect (lifting distance).",
    },
    practice: {
      prompt:
        "A student pushes two bar magnets slowly toward each other with both north poles facing forward, and the second magnet slides away before they ever touch. Which cause-and-effect question can be answered by testing magnets on the desk?",
      choices: [
        "Who built the very first magnetic navigation compass needle hundreds of years ago?",
        "Do horseshoe magnets look more interesting on a science shelf than ceramic ring magnets?",
        "How does flipping one magnet's pole change push or pull across a 3 cm tabletop gap?",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Students wrote four questions after exploring magnets and charged balloons. Sort each question into Testable with classroom magnets or balloons or Cannot be answered by this lab.",
      pairs: [
        ["How does stacking 1, 2, or 3 thin magnets change how far away a paper clip jumps?", "Testable with classroom magnets or balloons"],
        ["Does placing thin cardboard versus aluminum foil between a magnet and a clip change the pull?", "Testable with classroom magnets or balloons"],
        ["What metal lies deep inside Earth's outer core thousands of kilometers below us?", "Cannot be answered by this lab"],
        ["Which color of plastic ruler looks nicest next to a bar magnet?", "Cannot be answered by this lab"],
      ],
    },
    check: {
      prompt:
        "In a desk lab, two balloons are rubbed with wool and hung side by side from threads; they swing away from each other without touching. Which question focuses directly on the cause-and-effect relationship here?",
      choices: [
        "How many total centimeters of cotton string come wound on a classroom supply spool?",
        "How does rubbing both balloons with wool vs none change the gap between hanging balloons?",
        "Do helium party balloons pop noticeably louder during July than during January?",
      ],
      correct: 1,
    },
    reteach:
      "Non-contact questions always spot an invisible push or pull across empty space—magnetic pull, magnetic repulsion, or static cling. To make your question strong and testable, name the two non-touching objects, pick one cause you can change (like distance, number of magnets, pole direction, or wool rubs), and ask what effect happens across the gap. Also check your supply tray: if your tools cannot test it—like asking about lightning inside thunderclouds—sort it as a research question instead of a desk lab.",
    transfer: {
      setting: "home laundry dryer-sheet check",
      prompt:
        "Pulling warm clothes from a home dryer, Maya notices two dry socks clinging together and crackling before touching her hand. Which cause-and-effect question could Maya investigate safely at home?",
      choices: [
        "How does drying socks with vs without a dryer sheet change their pull on paper bits?",
        "Why do families so often misplace one single sock behind the basement washing machine?",
        "Which store brand of striped winter socks feels softest on cold kitchen tile floors?",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You hold a strong magnet beneath a wooden tabletop and move a steel paper clip on top without the magnet touching the clip. Which cause-and-effect question can your group test using magnets, rulers, and layered note cards?",
      choices: [
        "Why do oak and maple trees produce brown wood instead of shiny silver-colored metal?",
        "How does adding stacked note cards between magnet and clip change whether the clip moves?",
        "How many million steel paper clips are manufactured inside factories across the world?",
      ],
      correct: 1,
      rubric: {
        what: "Pose testable cause-and-effect questions about electric or magnetic interactions between objects not touching",
        notYet: "Asks a preference question, a contact-force question, or a broad question untestable with classroom materials.",
        partly: "Asks a question about magnets or static electricity, needing one prompt to name a clear testable cause and non-contact effect.",
        yes: "Poses or selects a clear cause-and-effect question about non-contact magnetic or electric forces testable with available tools.",
      },
    },
  },

  "ngss.3-ps2-4": {
    materials: "ceramic and neodymium magnets, steel washers, cardboard cabinet models, and design-criteria cards",
    teach:
      "Understanding how magnets attract iron and steel—and how like poles repel—lets engineers solve everyday problems cleanly without complex gears or batteries. For example, a kitchen cabinet door that keeps swinging open can be solved by mounting a small magnet on the frame and a steel plate on the door so magnetic pull holds it shut until someone tugs it open. When defining a magnet design problem, clearly state the need, explain which magnetic property solves it, and set at least one testable success criterion.",
    guided: {
      prompt:
        "A classroom supply closet door keeps drifting slightly ajar whenever students walk past. Which statement best defines how a magnet can solve this problem along with a success criterion?",
      choices: [
        "Coat the wooden door hinges in thick gray paint and wait for the metal pins to stiffen.",
        "Attach two lightweight aluminum strips along the wood edge so rainy weather stays outside.",
        "Add a frame magnet and door steel plate so attraction holds it shut yet opens with a tug.",
      ],
      correct: 2,
      hint: "Choose the option that uses a real magnetic material (magnet + steel), explains the attraction, and states how to judge success.",
    },
    practice: {
      prompt:
        "A woodshop teacher drops small steel screws into sawdust on the floor and wants a safe pickup tool that avoids touching sharp points by hand. Which magnetic property solves this problem, and what is a clear success criterion?",
      choices: [
        "Magnets pull wooden sawdust away while leaving heavy steel screws behind for a clean pan.",
        "A magnet wand lifts steel screws from sawdust; success is picking up 15 without hand pokes.",
        "Two repelling magnets bounce dry sawdust off the workshop floor with crisp snapping sounds.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each everyday design problem to the magnetic property that solves it best.",
      pairs: [
        ["Keeping a kitchen cabinet door shut without a loud metal hook", "Opposite magnetic attraction between a frame magnet and a door steel plate"],
        ["Separating steel paper clips mixed into a jar of plastic beads", "Magnets attract steel clips while ignoring plastic beads"],
        ["Keeping a toy hover-train gliding slightly above its track with low friction", "Like magnetic poles facing each other repel upward"],
        ["Holding weekly lab charts flat on a steel classroom board without tape", "Magnetic buttons attract through paper to the steel backing"],
      ],
    },
    check: {
      prompt:
        "A student proposes using a bar magnet to sort broken glass marbles out of clean beach sand. Why will magnets NOT solve this particular problem?",
      choices: [
        "Neither glass nor beach sand contains iron, steel, nickel, or cobalt, so magnets pull neither.",
        "Permanent bar magnets lose all magnetic force the moment they come close to dry sand.",
        "Smooth glass marbles repel bar magnets so strongly that they fly across the lab table.",
      ],
      correct: 0,
    },
    reteach:
      "Before promising a magnet can solve a problem, check two science rules. Rule 1: Is at least one part made of magnetic material (iron, steel, nickel, cobalt) or a second magnet? Magnets ignore plastic, wood, glass, copper, and aluminum. Rule 2: Do you want pull (attraction to hold or sort) or push (repulsion to lift or keep apart)? Finish by writing one clear test—like holding a 200 g clipboard steady—to prove your magnetic fix succeeded.",
    transfer: {
      setting: "home refrigerator reminder board",
      prompt:
        "At home, family permission slips keep slipping off the steel refrigerator door whenever the door swings shut. Which problem definition and criterion fits a magnetic solution?",
      choices: [
        "Tape every family slip onto plastic pantry doors so the steel refrigerator stays blank.",
        "Use a magnet clip holding three papers onto the steel door through ten door swings.",
        "Press shiny copper pennies behind each note because all metals stick to steel doors.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A school nurse wants a desktop bin that keeps steel safety pins neatly gathered in one spot even if the tray gets bumped, while still letting her pick up one pin easily. Which problem statement uses magnetic science and a success criterion accurately?",
      choices: [
        "Line a plastic tray with thick foam because bar magnets only attract plastic clips.",
        "Glue two repelling magnets inside the bowl so steel safety pins bounce onto the desk.",
        "Build a magnet-lined dish holding 20 steel pins at a 45° tilt while one lifts easily.",
      ],
      correct: 2,
      rubric: {
        what: "Define a simple design problem solvable by magnetic properties and include at least one success criterion",
        notYet: "Applies magnets to non-magnetic materials or states a wish without naming how magnetic properties solve it or how success is judged.",
        partly: "Identifies a valid problem magnets can solve, needing one prompt to name a measurable success criterion.",
        yes: "Clearly defines a real problem, explains how magnetic attraction or repulsion solves it, and states a testable success criterion.",
      },
    },
  },

  // =========================================================================
  // GRADE 4 SCIENCE (17 skills)
  // =========================================================================

  "aivo.science.4.choose-tools-and-units": {
    materials: "triple-beam or digital gram balances, 100 mL graduated cylinders, metric rulers, and Celsius thermometers",
    teach:
      "A bare number like '24' means nothing in a lab notebook unless you pair it with the right unit and measure it with the right tool. Scientists match the property being measured to its instrument and metric unit: use a balance for mass in grams (g) or kilograms (kg), a graduated cylinder for liquid volume in milliliters (mL), a metric ruler or meter stick for length in centimeters (cm) or meters (m), and a thermometer for temperature in degrees Celsius (°C). Choosing the proper tool and recording the unit every time keeps lab records clear and repeatable.",
    guided: {
      prompt:
        "Elena needs to find out exactly how much liquid vinegar a small bottle holds before mixing it with baking soda. Which tool and recorded measurement fit this task?",
      choices: [
        "Metric ruler; recorded as 65 cm",
        "Graduated cylinder; recorded as 65 mL",
        "Celsius thermometer; recorded as 65 g",
      ],
      correct: 1,
      hint: "Vinegar is a liquid whose volume you measure in milliliters using a marked cylinder.",
    },
    practice: {
      prompt:
        "A lab group wants to compare the mass of a dry sponge and a wet sponge. Which tool and unit pair should they choose and record in their table?",
      choices: [
        "Digital or pan balance, recording values in grams (g)",
        "Graduated cylinder, recording values in degrees Celsius (°C)",
        "Meter stick, recording values in milliliters (mL)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each science investigation task to the measuring tool and metric unit that fit the job.",
      pairs: [
        ["Finding the mass of a polished granite rock sample", "Balance measured in grams (g)"],
        ["Measuring 45 mL of pond water for a filter test", "Graduated cylinder measured in milliliters (mL)"],
        ["Checking whether shaded soil is cooler than sunlit soil", "Thermometer measured in degrees Celsius (°C)"],
        ["Recording the wingspan of a paper glider", "Metric ruler measured in centimeters (cm)"],
      ],
    },
    check: {
      prompt:
        "Marcus measured the temperature of a beaker of ice water and wrote '4' in his notebook with no unit. Why must he add '°C' beside the number, and what tool gave that reading?",
      choices: [
        "A thermometer gave it, and °C clarifies temperature rather than 4 g or 4 cm.",
        "A pan balance gave it, and adding °C records how heavy the cold ice cubes felt.",
        "A meter stick gave it, and adding °C shows how deep the water sat in the glass.",
      ],
      correct: 0,
    },
    reteach:
      "Use a four-line tool check before you start any measurement. Mass (how much matter) -> Balance -> grams (g). Liquid Volume (how much space liquid fills) -> Graduated Cylinder -> milliliters (mL). Length or Distance -> Metric Ruler or Meter Stick -> millimeters, centimeters, or meters (mm, cm, m). Temperature (how hot or cold) -> Thermometer -> degrees Celsius (°C). Always write the number AND the unit symbol together right when you read the scale.",
    transfer: {
      setting: "home aquarium water care",
      prompt:
        "Before adding tropical fish to a home tank, Tariq must verify that the tank heater keeps the water at 25 degrees Celsius and measure 10 milliliters of water conditioner. Which two tools does he need?",
      choices: [
        "A digital bathroom scale in kilograms and a cloth sewing tape measure in centimeters",
        "A 30-centimeter plastic metric ruler and a digital kitchen countdown timer in minutes",
        "A Celsius aquarium thermometer (°C) and a small graduated measuring tube marked in mL",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You are checking whether a smooth pebble sinks deeper and weighs more than a piece of pumice of similar size. You need to record each rock's length, mass, and the volume of water it displaces. Which entry uses appropriate tools and metric units throughout?",
      choices: [
        "Length by thermometer: 4.2 °C; Mass by ruler: 18 cm; Displaced volume by balance: 9 g",
        "Length by ruler: 4.2 cm; Mass by balance: 18 g; Displaced volume by cylinder: 9 mL",
        "Length by cylinder: 4.2 mL; Mass by thermometer: 18 °C; Displaced volume by ruler: 9 cm",
      ],
      correct: 1,
      rubric: {
        what: "Select appropriate measuring tools and metric units for mass, volume, length, and temperature, recording values with units",
        notYet: "Pairs a physical property with the incompatible tool or omits units when recording measurements.",
        partly: "Matches most tools and units accurately, needing one prompt to pair a measurement with its exact metric unit.",
        yes: "Consistently selects the right tool and metric unit for mass, volume, length, or temperature and justifies why the tool fits.",
      },
    },
  },

  "aivo.science.4.plan-a-fair-test": {
    materials: "fair-test planning mats, variable highlight cards, and flawed-experiment case strips",
    teach:
      "A fair test lets you be sure which cause produced your observed effect. To design one, choose exactly ONE variable to change on purpose across your test setups, decide what outcome you will measure, and hold every other condition strictly the same. If two conditions change at once—for example, testing both a new fertilizer AND extra sunlight on Plant A—you can no longer tell which change made Plant A grow taller. Spotting hidden extra changes turns a messy test into reliable science.",
    guided: {
      prompt:
        "A group wants to test whether salty water freezes at a lower temperature than plain water. They put 100 mL of salty water in a thin metal cup in Freezer A and 250 mL of plain water in a thick foam cup in Freezer B. What makes this test unfair?",
      choices: [
        "They poured liquid tap water instead of starting with solid frozen ice cubes.",
        "They changed cup material, water volume, and freezer along with adding salt.",
        "They recorded water temperature using two matching glass Celsius thermometers.",
      ],
      correct: 1,
      hint: "List every difference between the two setups beyond salt versus no salt—each extra difference spoils the fairness.",
    },
    practice: {
      prompt:
        "Sofia wants to test whether wing width affects how far a paper airplane flies. She builds three planes with narrow, medium, and wide wings. Which set of conditions must she hold the same so her test is fair?",
      choices: [
        "Throw the narrow plane outdoors in wind, the medium plane indoors, and add paper clips to the wide plane.",
        "Use cardboard for the wide plane, printer paper for the medium plane, and tissue paper for the narrow plane.",
        "Use identical paper sheets, fold the same body length, launch indoors from the same line with the same throw angle.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "A class planned an investigation: 'Does darker paper warm up more in sunlight than white paper?' Sort each setup detail into One variable changed on purpose or Condition kept the same.",
      pairs: [
        ["Testing black, gray, and white construction paper sheets", "One variable changed on purpose"],
        ["Cutting every paper sheet to an identical 15 cm by 15 cm square", "Condition kept the same"],
        ["Placing all three sheets under the same lamp at a 25 cm distance", "Condition kept the same"],
        ["Reading every sheet's thermometer after exactly 10 minutes of light", "Condition kept the same"],
      ],
    },
    check: {
      prompt:
        "Owen tests whether warm water dissolves sugar faster than cold water by stirring 10 g of fine powdered sugar in 100 mL of warm water and letting a 10 g solid sugar cube sit unstirred in 100 mL of cold water. Which single pair of fixes makes his test fair?",
      choices: [
        "Stir blue food coloring into the warm beaker and double the cold water volume to 200 mL.",
        "Swap both cups from white sugar to table salt while dimming the overhead classroom lights.",
        "Use the same sugar form and identical stirring in both cups, changing only water temperature.",
      ],
      correct: 2,
    },
    reteach:
      "Check any lab plan with the 'One-Change Rule.' Put your finger on the question you are testing: that names the ONLY thing allowed to differ between Setup A and Setup B. Now scan every other detail—container size, amount of water, starting temperature, surface, drop height, and timing. Every single one of those must match across both setups. Whenever you spot a second difference, adjust the plan so both setups match before collecting data.",
    transfer: {
      setting: "home sourdough starter shelf test",
      prompt:
        "At home, Priya tests whether bread dough rises taller near a warm stove than on a cool counter. She puts one ball of dough in a glass bowl near the stove for 60 minutes and another ball from the same batch in an identical glass bowl on the cool counter for 60 minutes. Why is this a fair test?",
      choices: [
        "Only surrounding air temperature changed while recipe, bowl, and rising time matched.",
        "She changed both glass bowl width and flour brand so each dough ball stayed distinct.",
        "She waited two full hours on the cool counter until both dough balls rose equally tall.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A flawed test checks whether rubber-soled shoes grip a ramp better than smooth plastic shoes by placing a heavy 400 g rubber shoe on sandpaper and a light 150 g plastic shoe on slick wood. Which revision fixes the unfairness completely?",
      choices: [
        "Keep both sandpaper and smooth wood ramps different, and repeat every drop test after dusk.",
        "Match both shoes to 400 g and test both on the same wood ramp, changing only sole material.",
        "Slide two identical rubber-soled shoes down two separate ramps coated with oil and gravel.",
      ],
      correct: 1,
      rubric: {
        what: "Plan a fair test with one changed variable and constant conditions, and fix an unfair test design",
        notYet: "Leaves multiple variables changing at once or alters the variable being tested instead of standardizing other conditions.",
        partly: "Spots one unfair condition in a flawed plan, needing a prompt to standardize all remaining conditions.",
        yes: "Names the single variable to change, lists essential constant conditions, and accurately fixes multi-variable flaws.",
      },
    },
  },

  "aivo.science.4.revise-a-model": {
    materials: "layered tracing-paper overlays, two-color revision pencils, and evaporation/circuit demonstration trays",
    teach:
      "A scientific model is never 'finished' after the first sketch; models grow stronger when new observations challenge what we drew. Suppose your first drawing shows water disappearing into nothing when a dish dries in sunlight. After covering a second sunny dish with clear plastic wrap and observing tiny water droplets forming on the underside, you revise your model to add upward vapor arrows and condensed droplets—and you label exactly what changed and which new observation demanded the update.",
    guided: {
      prompt:
        "A student's first model of sound shows air blowing in a steady wind from a ringing bell all the way into a listener's ear. In a new lab, the student holds a light tissue strip between the bell and ear and sees the tissue stays still even though the bell sounds loud. How should the student revise the model?",
      choices: [
        "Replace the wind arrow with air vibration waves, noting the tissue stayed still.",
        "Erase the ringing metal bell completely because loud sounds cannot cross room air.",
        "Keep the steady wind arrow unchanged and draw a heavy clay brick instead of tissue.",
      ],
      correct: 0,
      hint: "Look at what the motionless tissue proved: air did not rush across like wind, yet sound still reached the ear.",
    },
    practice: {
      prompt:
        "Liam drew an initial model of a simple flashlight showing only ONE wire running from the battery's plus end to the bulb. When he builds it, the bulb stays dark until he adds a second wire returning from the bulb's side to the battery's minus end. What revision and label belong on Version 2 of his model?",
      choices: [
        "Add a sticky note saying 'Battery was weak' while leaving the single-wire sketch identical.",
        "Color bright yellow rays around the dark glass bulb so the circuit drawing looks complete.",
        "Draw the return wire closing the loop and label it: 'Added return path so the bulb lit.'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Four students updated their science diagrams after observing lab tests. Sort each update into Evidence-based model revision or Cosmetic edit without scientific change.",
      pairs: [
        ["Adding tiny rising water-vapor dots after spotting droplets inside a covered sun-warmed cup", "Evidence-based model revision"],
        ["Drawing root hairs absorbing colored water after watching red dye climb celery stems", "Evidence-based model revision"],
        ["Shading the border of the page bright purple without altering any science parts", "Cosmetic edit without scientific change"],
        ["Making the title font larger while keeping an inaccurate arrow that contradicted the lab test", "Cosmetic edit without scientific change"],
      ],
    },
    check: {
      prompt:
        "A class initially modeled melting ice as 'coldness leaking out of the cube into the room.' After wrapping one cup of ice in a warm wool mitten and seeing it melted SLOWER than an unwrapped cup, how should they revise their model?",
      choices: [
        "Draw extra coldness arrows streaming out of the warm wool mitten directly into the ice.",
        "Erase all heat arrows because frozen cubes melt identically inside mittens and open air.",
        "Flip arrows inward to show room warmth moving to ice, labeling wool as slowing heat in.",
      ],
      correct: 2,
    },
    reteach:
      "When revising a drawn model, use a two-step 'Change + Why' sticky note right on your diagram. First, look at the new observation that surprised your first draft. Second, edit the arrows, labels, or hidden parts in a fresh color so the updated model actually explains what you saw. Finally, write a short tag beside your edit: 'Changed ___ because we observed ___.' That tag shows real scientific thinking.",
    transfer: {
      setting: "home bicycle-tire pump check",
      prompt:
        "Maya initially drew air inside a flat bike tire as completely empty space. After pumping air in and feeling the tire turn firm and slightly warmer at the valve, what labeled update improves her model?",
      choices: [
        "Leave the inside of the tire sketch blank because invisible gases take up zero space.",
        "Draw crowded air particles pushing outward, labeled: 'Pumping made the tire feel firm.'",
        "Sketch blue liquid water filling the rubber inner tube to explain why it feels so firm.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Your Version 1 model of a shadow puppet shows light curving around a cardboard cutout to hit the center of the screen. After shining a narrow flashlight beam in a dark room and seeing a crisp dark shadow with straight sharp edges, which Version 2 revision is accurate?",
      choices: [
        "Draw straight rays blocked by the cutout, labeled: 'Fixed to straight rays from sharp edges.'",
        "Keep curved light rays unchanged and add a label reading 'cardboard is transparent to light.'",
        "Erase the handheld flashlight completely so only the shadow puppet and dark screen remain.",
      ],
      correct: 0,
      rubric: {
        what: "Revise a scientific model based on new observations and clearly label what changed and why",
        notYet: "Keeps inaccurate features unchanged despite contradictory observations or edits decoration rather than scientific mechanisms.",
        partly: "Updates a diagram element accurately after new observations, needing one prompt to label the exact evidence causing the change.",
        yes: "Revises the model to match new observations and explicitly labels both the modification and the observation that motivated it.",
      },
    },
  },

  "aivo.science.4.weigh-a-classmates-claim": {
    materials: "peer lab-report data tables, claim-evidence evaluation cards, and green/amber check strips",
    teach:
      "Scientists do not just make their own claims—they review one another's claims against real data tables. When a classmate states a conclusion, inspect every row of their table carefully. Ask two questions: First, do the recorded numbers genuinely back their claim, or do they contradict it? Second, is any key data missing—such as a second material, repeated trials, or a control setup—that you would need to collect before anyone can settle the claim?",
    guided: {
      prompt:
        "A classmate's table records how long three battery brands ran a mini fan: Brand X = 42 min, Brand Y = 58 min, Brand Z = 41 min. The classmate claims: 'Brand X lasts much longer than Brand Z.' How do the table values weigh against this claim?",
      choices: [
        "Not supported: Brand X (42 min) beat Brand Z (41 min) by just 1 min, while Y hit 58 min.",
        "Strongly supported: 42 minutes is dramatically longer than 41 minutes on a classroom chart.",
        "Proved by the table: Brand Z ran shorter solely because its plastic fan blades popped off.",
      ],
      correct: 0,
      hint: "Compare 42 minutes and 41 minutes closely, and also check Brand Y's 58-minute row.",
    },
    practice: {
      prompt:
        "Noah tests one soil type (sandy loam) in full sun and records 12 cm of bean growth in two weeks. He claims: 'Sandy loam grows taller beans than clay soil.' Why is his table NOT enough to settle his claim, and what extra data is needed?",
      choices: [
        "His table is already sufficient because 12 cm exceeds any bean ever grown in clay soil.",
        "He should swap bean seeds for corn kernels and stop measuring stem height each week.",
        "It lacks clay-soil data; he needs a matched trial in clay soil under identical light and water.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "A table lists magnet lifts: Small Neodymium = 26 clips, Large Ceramic = 14 clips, Medium Bar = 11 clips. Sort each classmate claim into Supported by table, Contradicted by table, or Needs extra data.",
      pairs: [
        ["The small neodymium magnet lifted more clips than the large ceramic magnet.", "Supported by table"],
        ["Larger magnets always lift more paper clips than smaller magnets.", "Contradicted by table"],
        ["The small neodymium magnet stays strongest even when heated to 80 °C.", "Needs extra data"],
        ["The medium bar magnet lifted the fewest clips among the three tested.", "Supported by table"],
      ],
    },
    check: {
      prompt:
        "A peer records cup temperatures after 15 minutes of hot water cooling: Ceramic Mug = 54 °C, Steel Tumbler = 67 °C, Paper Cup = 46 °C. Claim: 'The paper cup kept water warmest.' Which peer review response cites exact table numbers?",
      choices: [
        "Your claim holds up well because paper cups feel much softer and warmer to grip than steel.",
        "The table contradicts it: paper cooled lowest to 46 °C while steel stayed warmest at 67 °C.",
        "All three cups stayed equally hot because every container started with heated tap water.",
      ],
      correct: 1,
    },
    reteach:
      "Weighing a classmate's claim is polite, careful detective work. Put the claim right beside the table and check three boxes: (1) Do the exact numbers agree with the direction of the claim? (2) Did the classmate ignore a higher, lower, or nearly tied row? (3) Does the claim mention something never tested in the table—like a second day, another material, or a missing control? Naming both the numbers and any missing test helps the whole team sharpen its science.",
    transfer: {
      setting: "school science-fair poster review",
      prompt:
        "At a science fair, a poster table shows Trial 1 of Paper Brand A held 15 marbles before tearing and Trial 1 of Brand B held 16 marbles. The poster claims: 'Brand B is definitely twice as strong as Brand A.' What critique uses the data constructively?",
      choices: [
        "16 beats 15 by only one marble—far from double—and repeated trials are needed to confirm.",
        "The poster claim holds true because 16 marbles is clearly a larger number than 15 marbles.",
        "Brand A's trial row should be deleted from the chart so Brand B appears stronger alone.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A classmate's table shows rolling distances on a 10-degree ramp: Smooth Wood = 88 cm, Felt Cloth = 34 cm. She claims: 'Smooth wood produces less friction than felt cloth, and metal will roll farther than wood.' Which evaluation is complete?",
      choices: [
        "Both claims are fully supported because smooth wood reached 88 cm and steel looks slicker.",
        "Wood vs felt is backed (88 vs 34 cm), but the metal claim needs actual metal-ramp trials.",
        "Neither part is backed because felt cloth slowed the rolling cart below 50 centimeters.",
      ],
      correct: 1,
      rubric: {
        what: "Evaluate a classmate's claim using specific data-table values and identify missing data needed to settle unsupported parts",
        notYet: "Agrees or disagrees based on personal guesswork without citing recorded numbers or spotting untested claims.",
        partly: "Uses table numbers to check one part of a claim, needing one prompt to identify missing data for an untested comparison.",
        yes: "Accurately cites table values showing where a claim is or is not supported and specifies exact extra data needed.",
      },
    },
  },

  "ngss.4-ess1-1": {
    materials: "layered sedimentary-rock column cards, fossil-strata cutouts, and canyon cross-section diagrams",
    teach:
      "Sedimentary rock builds up layer by layer over millions of years as sand, mud, and shells settle and harden into stone. In undisturbed rock layers, the oldest layer lies at the bottom and each layer stacked above it is progressively younger—a pattern geologists call superposition. When fossils appear inside different layers, they tell a timeline story of how a landscape transformed: a bottom layer full of sea shells topped by a middle layer of swamp ferns and an upper layer of dinosaur tracks proves an ancient sea gave way to wetlands and then dry land.",
    guided: {
      prompt:
        "An undisturbed cliff wall shows four horizontal sedimentary rock layers from bottom to top: Layer A (bottom) holds trilobite sea fossils, Layer B holds coral reefs, Layer C holds forest fern leaves, and Layer D (top) holds mammal bones. Which layer is OLDEST, and how did the landscape change?",
      choices: [
        "Layer D is oldest, showing a leafy forest sank gradually beneath a coral ocean.",
        "All four rock layers hardened in one single year during a powerful coastal storm.",
        "Layer A is oldest, showing the area shifted over ages from ocean floor to forest.",
      ],
      correct: 2,
      hint: "In undisturbed horizontal strata, start at the bottom for the oldest time and read upward toward younger times.",
    },
    practice: {
      prompt:
        "Geologists examine an undisturbed canyon wall where Layer 1 (lowest) contains fish skeletons, Layer 2 (middle) contains mud cracks and fern impressions, and Layer 3 (highest) contains fossilized camel bones. Which ordering lists the ancient environments from oldest to youngest?",
      choices: [
        "Dry land with camels -> muddy fern wetland -> deep water with fish",
        "Water habitat with fish -> muddy fern wetland -> dry land with camels",
        "Muddy fern wetland -> water habitat with fish -> dry land with camels",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "A four-layer undisturbed cliff cross-section reads from bottom to top: Bottom = limestone with marine clams; Lower-Middle = shale with brackish reeds; Upper-Middle = coal seam with swamp tree trunks; Top = red sandstone with land reptile footprints. Match each rock layer to its relative age.",
      pairs: [
        ["Bottom limestone with marine clams", "Oldest layer (formed first)"],
        ["Lower-Middle shale with brackish reeds", "Second oldest (younger than limestone)"],
        ["Upper-Middle coal seam with swamp trees", "Third layer (younger than shale)"],
        ["Top red sandstone with reptile tracks", "Youngest layer (formed last)"],
      ],
    },
    check: {
      prompt:
        "Hikers find fossilized sea-urchin shells embedded in limestone 2,000 meters high up a dry canyon rim. What does this rock-layer evidence support?",
      choices: [
        "That rock formed in an ancient ocean and was later lifted up and exposed by erosion.",
        "Ancient sea urchins climbed two kilometers up steep dry rock walls to lay their eggs.",
        "Spring river floods washed saltwater urchins uphill from a nearby modern lake last year.",
      ],
      correct: 0,
    },
    reteach:
      "Picture a stack of daily newspapers piled on a desk all week: Monday's paper sits on the very bottom and Friday's sits on top. Undisturbed sedimentary rock layers stack the exact same way—oldest on bottom, youngest on top. To read a landscape's history, start at the bottom layer, check what kind of fossils sit in it (sea creatures, swamp plants, or land animals), and walk your eyes upward to watch the environment transform step by step.",
    transfer: {
      setting: "highway roadcut geology stop",
      prompt:
        "Where workers sliced through a hillside for a highway, you see three flat undisturbed rock bands: bottom dark shale with coiled ocean ammonites, middle tan sandstone with shorebird tracks, and top gray volcanic ash. Which sequence happened first to last?",
      choices: [
        "Volcanic eruption fell first, then shallow shore formed, then deep ocean came last",
        "Ancient sea with ammonites first, then sandy shore, then volcanic ash fall last",
        "Shorebird tracks formed first, followed by sea ammonites swimming atop volcanic ash",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "An undisturbed rock-column diagram displays Layer W (top) with horse teeth, Layer X (upper middle) with palm fronds, Layer Y (lower middle) with freshwater snails, and Layer Z (bottom) with marine shark teeth. Which explanation accurately interprets this column?",
      choices: [
        "Layer W is oldest, proving wild horses grazed the area long before ocean sharks lived there.",
        "Layer Y is oldest because freshwater snail ponds always form beneath ancient saltwater seas.",
        "Layer Z is oldest and W is youngest, showing sea -> freshwater -> leafy land -> grassland.",
      ],
      correct: 2,
      rubric: {
        what: "Order undisturbed rock layers from oldest to youngest and cite fossils within layers as evidence of landscape change",
        notYet: "Reverses oldest and youngest layers or treats fossils without connecting them to how the ancient environment changed.",
        partly: "Orders layers from bottom to top accurately, needing one prompt to connect the fossils to the environmental shift.",
        yes: "Accurately sequences rock layers from oldest (bottom) to youngest (top) and explains landscape shifts using embedded fossils.",
      },
    },
  },

  "ngss.4-ess2-2": {
    materials: "world relief and bathymetry maps, volcano-and-earthquake dot overlays, and colored tracing strips",
    teach:
      "When geologists plot mountain ranges, active volcanoes, earthquake epicenters, and deep ocean trenches on a world map, the features are not scattered randomly. Instead, they form striking linear chains and bands along the edges of continents and across the middle of ocean floors. A famous horseshoe belt—the Ring of Fire—clusters most of Earth's volcanoes and major earthquakes right around the edges of the Pacific Ocean, while long underwater mountain ridges run down the center of the Atlantic Ocean.",
    guided: {
      prompt:
        "A class lays a clear sheet of earthquake dots on top of a map of world volcanoes and deep ocean trenches. Nearly every red volcano triangle sits right along the same curved belts as the black earthquake dots around the Pacific rim. What pattern does this map evidence reveal?",
      choices: [
        "Earthquakes occur mainly across flat continental centers far away from volcanic chains.",
        "Volcanoes and earthquakes appear completely at random like raindrops across every continent.",
        "Volcanoes, earthquakes, and trenches cluster along narrow belts ringing the Pacific Ocean.",
      ],
      correct: 2,
      hint: "Look at how tightly the volcano triangles and earthquake dots line up along the same curved ocean border.",
    },
    practice: {
      prompt:
        "Inspecting a topographic map of South America, you trace a continuous 7,000-kilometer chain of jagged peaks (the Andes Mountains) running tightly along the western Pacific coast, with deep ocean trenches right offshore and flat lowlands spreading east. Which statement describes this map pattern?",
      choices: [
        "Major mountain chains and ocean trenches often form long parallel bands near coasts.",
        "Tall mountain ranges always rise as isolated round hills right in the center of plains.",
        "Deep ocean trenches appear strictly inside inland freshwater lakes far from mountains.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Using global Earth-feature maps, match each Earth feature to where map data shows it most commonly clusters.",
      pairs: [
        ["Most active volcanoes and powerful earthquakes (Ring of Fire)", "In narrow bands bordering the Pacific Ocean"],
        ["Deep ocean trenches like the Mariana Trench", "Along edges of ocean basins near volcanic island arcs or coastal mountains"],
        ["Mid-Atlantic Ridge underwater mountain chain", "Running lengthwise down the center of the Atlantic Ocean floor"],
        ["Broad flat plains and stable shields", "Across interior stretches of continents away from active edges"],
      ],
    },
    check: {
      prompt:
        "Looking at a world earthquake-density map, Japan, Chile, and Alaska are heavily covered with tremor dots, whereas central Canada and northern Brazil show very few. What map pattern explains this difference?",
      choices: [
        "Colder northern countries consistently experience far fewer tremors than southern nations.",
        "Earthquakes cluster along active Pacific margin belts rather than evenly across interiors.",
        "Earthquake recording instruments are installed solely inside island and coastal harbors.",
      ],
      correct: 1,
    },
    reteach:
      "Think of Earth's surface features like seams stitched around a soccer ball. When you trace volcanoes, earthquake zones, coastal mountain chains, and deep ocean trenches on a world map, you end up drawing connected lines and rings rather than random polka dots. Always name BOTH the feature and WHERE it clusters—such as 'volcanoes ringing the Pacific Ocean edge' or 'an underwater ridge running down the middle of the Atlantic.'",
    transfer: {
      setting: "museum globe interactive exhibit",
      prompt:
        "At a science museum, you toggle on 'Underwater Relief' on a glowing globe and spot a towering zigzag chain of volcanic peaks snaking continuously beneath the sea between Africa and South America. What Earth-feature pattern are you observing?",
      choices: [
        "A scattered ring of ancient desert sand dunes buried deep beneath Atlantic waters",
        "A single isolated tropical coral reef built near a quiet coastal island harbor",
        "A continuous mid-ocean mountain ridge running down the center of the ocean floor",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A regional map displays dense clusters of volcano icons and earthquake symbols running down California, Mexico, Central America, and Peru along the Pacific margin, while the eastern interior shows almost none. Which map-based conclusion is accurate?",
      choices: [
        "Volcanoes and quake zones form concentrated linear belts along ocean margins, not randomly.",
        "Major earthquakes strike every flat interior region on Earth at the exact same yearly rate.",
        "Active volcanoes form strictly inside wide flat river deltas far from coastal mountains.",
      ],
      correct: 0,
      rubric: {
        what: "Interpret map data to describe spatial patterns of mountains, volcanoes, earthquakes, and ocean trenches",
        notYet: "Describes Earth's major features as randomly scattered or misreads map locations.",
        partly: "Locates a mountain range or volcano cluster on a map, needing one prompt to describe the broader linear or ring pattern.",
        yes: "Accurately traces and describes how Earth's mountains, volcanoes, earthquakes, and trenches cluster in organized bands and rings.",
      },
    },
  },

  "ngss.4-ess3-1": {
    materials: "energy-source research dossiers, renewable/nonrenewable sorting charts, and environmental-impact tables",
    teach:
      "Every watt of electricity and liter of fuel people use comes from natural resources on Earth. Some energy sources are renewable—such as sunlight, wind, and flowing river water—meaning nature replenishes them continuously. Others are nonrenewable fossil fuels—coal, petroleum oil, and natural gas—formed over millions of years from ancient organisms so they cannot be replaced on human timescales. Researching reliable energy guides also shows that EVERY source affects the environment in specific ways: burning coal releases air pollution and greenhouse gases, while damming a river floods valleys and alters fish migration.",
    guided: {
      prompt:
        "From two science fact sheets, a student builds a comparison row: Coal (nonrenewable; mined from rock layers; burning emits smoke and greenhouse gases) versus Wind (renewable; replenished by uneven solar heating of air; requires wide open land and spinning blades that can affect flying birds). Which summary uses both facts accurately?",
      choices: [
        "Coal is renewable because dark rock seams exist worldwide and burning produces clean air.",
        "Wind is renewable with no smokestack gases, while coal is nonrenewable and emits gases.",
        "Spinning wind turbines burn buried natural gas indoors, classifying wind as nonrenewable.",
      ],
      correct: 1,
      hint: "Compare BOTH renewability and the real environmental trade-offs listed for each source.",
    },
    practice: {
      prompt:
        "A student researches hydroelectric dams and solar rooftop panels from a state energy atlas. Which comparison of their environmental effects is supported by science?",
      choices: [
        "Dams alter river habitats, while rooftop solar avoids flooding yet uses mined materials.",
        "Neither hydroelectric dams nor rooftop solar panels draw anything from natural resources.",
        "Rooftop solar panels emit thick dark coal smoke while river dams burn piped crude oil.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each natural energy resource into Renewable energy source or Nonrenewable energy source.",
      pairs: [
        ["Sunlight captured by rooftop photovoltaic panels", "Renewable energy source"],
        ["Flowing river water turning hydroelectric turbines", "Renewable energy source"],
        ["Coal dug from underground seams and burned in power plants", "Nonrenewable energy source"],
        ["Petroleum oil pumped from deep wells to refine into gasoline", "Nonrenewable energy source"],
      ],
    },
    check: {
      prompt:
        "Why do energy researchers classify coal, crude oil, and natural gas as nonrenewable even though they came from living plants and tiny sea organisms?",
      choices: [
        "They took millions of years to form, so people use them far faster than Earth replaces them.",
        "They are built strictly inside modern power factories out of refined steel and glass sheets.",
        "They can only be burned during freezing winter months when midday sunlight grows weaker.",
      ],
      correct: 0,
    },
    reteach:
      "When gathering information about an energy source, fill in a three-column research card: Column 1 = Natural Resource & Source Citation; Column 2 = Renewable (naturally refilled quickly, like wind/sun/moving water) or Nonrenewable (limited supply taking millions of years, like coal/oil/natural gas); Column 3 = Environmental Effect (air emissions, land disturbance, mining, or habitat changes). Remembering that every energy choice has real trade-offs makes your comparisons honest and scientific.",
    transfer: {
      setting: "town library energy brochure",
      prompt:
        "A town newsletter compares replacing a diesel school bus fleet (nonrenewable petroleum fuel emitting exhaust particulates) with electric buses charged by a local wind farm (renewable wind, zero tailpipe exhaust, land needed for turbines). Which fact-based comparison fits the brochure?",
      choices: [
        "Diesel school buses count as renewable because fuel trucks refill depot tanks each week.",
        "Wind-charged electric buses carry zero environmental footprint even when mining battery ore.",
        "Wind-powered buses swap nonrenewable smoky diesel for renewable air-cleaner power using land.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Using an energy-facts reference table: Natural Gas = nonrenewable, releases greenhouse gases when burned and requires drilling wells; Solar Farm = renewable, produces no operational air emissions but takes open land area and mined minerals to build panels. Which report statement accurately cites and compares the two?",
      choices: [
        "Both natural gas wells and solar farms rely on nonrenewable fuels mined from ancient swamps.",
        "Per the table, renewable solar cuts air emissions (using land/minerals) vs nonrenewable gas.",
        "Burning natural gas causes zero environmental effects because fuel flows invisibly in pipes.",
      ],
      correct: 1,
      rubric: {
        what: "Synthesize researched information classifying natural energy sources as renewable or nonrenewable and comparing environmental effects",
        notYet: "Misclassifies renewable versus nonrenewable resources or claims an energy source has no connection to environmental effects.",
        partly: "Classifies two energy sources accurately, needing one prompt to compare a specific environmental effect citing the source.",
        yes: "Accurately classifies energy sources as renewable or nonrenewable and compares their environmental impacts using cited research.",
      },
    },
  },

  "ngss.4-ess3-2": {
    materials: "natural-hazard engineering portfolios, shake-table model frames, and cost-versus-protection rubrics",
    teach:
      "Natural Earth processes—earthquakes, volcanic eruptions, tsunamis, landslides, and river floods—cannot be prevented by human beings, but thoughtful engineering drastically reduces harm to people and buildings. Engineers generate multiple possible solutions to a hazard and compare them on shared criteria like protection strength, cost, and readiness. In an earthquake zone, comparing cross-braced steel frames against base-isolation rubber pads lets city planners weigh budget against how safely a school rides out shaking.",
    guided: {
      prompt:
        "A hillside town faces rainy-season mudslides. Engineers brainstorm two plans: Plan A plants deep-rooted native shrubs and installs drainage pipes ($120,000; stabilizes soil and slows runoff well); Plan B builds a reinforced concrete retaining wall with weep-hole drains ($450,000; holds back very heavy saturated slopes). Which statement compares these two solutions against shared criteria accurately?",
      choices: [
        "Plan A stops winter rainstorms from hitting the ridge so concrete walls are never useful.",
        "Plan A costs far less on moderate slopes, whereas Plan B costs more for heavier protection.",
        "Both hillside plans cost identical budgets and shield houses against lava rather than mud.",
      ],
      correct: 1,
      hint: "Weigh both criteria—cost and level of slope protection—side by side for Plan A and Plan B.",
    },
    practice: {
      prompt:
        "A coastal community sits near an underwater earthquake zone that can trigger tsunamis. Planners compare three hazard-reduction solutions: (1) offshore detection buoys plus loud coastal sirens and marked high-ground evacuation routes; (2) painting beach benches bright orange; (3) elevating emergency shelters on steel columns inland. Which two solutions genuinely lessen human harm and are worth comparing?",
      choices: [
        "Painting wooden beach benches bright orange, since gallon cans of paint cost very little.",
        "Painting beach benches orange and relocating elementary schools onto the flat sandy beach.",
        "Buoy-siren alerts and inland raised shelters, since both warn people or lift them above waves.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each natural Earth hazard to an engineering design solution that reduces its impact on people.",
      pairs: [
        ["Earthquake ground shaking under tall buildings", "Flexible base-isolation pads and diagonal steel cross-bracing"],
        ["Volcanic ashfall and fast-moving mudflows (lahars) down valleys", "Sensor alert networks and hillside diversion channels steering flows away from towns"],
        ["Repeated river flooding into riverside neighborhoods", "Restored upstream floodplains paired with raised home foundations"],
        ["Coastal tsunami waves reaching low harbors", "Deep-ocean pressure sensors linked to sirens and vertical evacuation towers"],
      ],
    },
    check: {
      prompt:
        "A shake-table test compares two low-cost classroom schoolhouse models during 15 seconds of simulated earthquake shaking. Model 1 (unbraced straw walls, $2 supplies) collapsed at 4 seconds. Model 2 (cardboard triangle gussets at corners, $3 supplies) stayed standing all 15 seconds with minor tilt. Model 3 (foam base springs plus triangle gussets, $6 supplies) stayed upright with almost no sway. If the district requires staying standing for 15 seconds under a $4 per-unit budget, which model wins?",
      choices: [
        "Model 1, because $2 is the cheapest build cost even though it fell at 4 seconds.",
        "Model 3, because safety tests should ignore the district's strict $4 supply cap.",
        "Model 2, because it stays upright all 15 seconds while meeting the $4 cost limit.",
      ],
      correct: 2,
    },
    reteach:
      "Comparing Earth-hazard solutions takes three clear steps. First, remember we are reducing IMPACT on people, not stopping plate tectonics or volcanoes. Second, brainstorm at least two workable designs—for example, early warning alerts versus reinforced building walls. Third, compare them using the exact same criteria, such as lives protected, damage prevented, and cost, so leaders can choose the best match for their community's risks and budget.",
    transfer: {
      setting: "city emergency-planning meeting",
      prompt:
        "A volcano-valley town compares two hazard-reduction upgrades under a $200,000 grant: Option X installs valley mudflow sensors and solar sirens ($140,000; gives 20 minutes of evacuation warning); Option Y builds a massive concrete dam across the valley ($2,500,000; blocks medium flows). Comparing protection and budget, which recommendation fits the grant?",
      choices: [
        "Option X fits the $200,000 grant and gives 20-min alerts, while Option Y breaks budget.",
        "Option Y fits the town's $200,000 grant because poured concrete is free in steep valleys.",
        "Reject both engineering plans because valley sensors cannot stop a volcano from erupting.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "An earthquake-prone school compares two classroom bookshelf safety fixes for 30 rooms (budget cap: $600 total): Fix 1 bolts steel L-brackets anchoring every shelf to wall studs ($450 total; holds shelves firmly during strong shaking); Fix 2 puts rubber nonslip mats under the shelves without wall anchors ($180 total; shelves still tip over in strong shaking). Which comparison conclusion is sound?",
      choices: [
        "Fix 2 wins because saving $270 matters more than stopping tall bookcases from toppling.",
        "Fix 1 wins because it stays under $600 and stops tipping, whereas Fix 2 lets shelves tip.",
        "Neither safety plan matters because strong earthquakes only shake exterior brick chimneys.",
      ],
      correct: 1,
      rubric: {
        what: "Generate and compare multiple solutions that reduce the impact of natural Earth hazards against shared criteria",
        notYet: "Proposes stopping a natural Earth process or chooses a solution that leaves people unprotected or breaks stated criteria.",
        partly: "Names two hazard-reduction solutions, needing one prompt to compare them systematically on shared criteria like protection and cost.",
        yes: "Generates or selects viable Earth-hazard solutions and compares them rigorously against shared protection and budget criteria.",
      },
    },
  },

  "ngss.4-ls1-1": {
    materials: "plant and animal anatomy cards, magnified leaf-vein and bird-beak photos, and structure-function charts",
    teach:
      "Every plant and animal is built from both external (outside) structures—such as thorns, feathers, roots, petals, and webbed feet—and internal (inside) structures—such as hearts, lungs, stomachs, bones, and plant water tubes (xylem). None of these parts exist by accident: each structure has a specific job that supports survival, growth, behavior, or reproduction. Building a strong argument means naming the structure, classifying it as inside or outside, and giving clear evidence of how its shape or action performs its job.",
    guided: {
      prompt:
        "Rose bushes have sharp exterior thorns along their woody stems and tiny internal xylem tubes running from roots up to leaves. Which statement accurately matches both structures to their jobs?",
      choices: [
        "External thorns deter browsers for survival; internal xylem carries water up for growth.",
        "External thorns pull water out of dry soil, while internal xylem attracts garden bees.",
        "Both stem thorns and internal xylem exist mainly to help rose seeds drift on autumn wind.",
      ],
      correct: 0,
      hint: "Think about what sharp points on the outside prevent, and what hollow tubes inside a stem transport.",
    },
    practice: {
      prompt:
        "A student inspects a mallard duck's webbed feet (external) and hollow, lightweight wing bones plus strong chest muscles (internal). Which argument links these structures to their biological roles?",
      choices: [
        "Webbed duck feet digest pond seeds in the stomach while hollow bones pump blood through veins.",
        "Hollow wing bones weigh ducks down underwater while webbed feet manufacture hard eggshells.",
        "Webbed feet power swimming behavior, and light bones with flight muscles enable flying.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each internal or external plant or animal structure to the main life job it supports.",
      pairs: [
        ["Brightly colored flower petals and sweet nectar glands (external)", "Reproduction: attracting pollinators to move pollen"],
        ["Muscular four-chambered heart (internal)", "Survival and growth: pumping oxygen- and nutrient-rich blood through the body"],
        ["Branching fibrous root system (external)", "Growth and survival: anchoring the plant and absorbing soil water"],
        ["Hard hinged shell of a box turtle (external)", "Survival: shielding soft internal organs from predators"],
      ],
    },
    check: {
      prompt:
        "In a celery lab, stalks placed in blue-dyed water develop bright blue dots inside the stem cross-section and blue veins across the leaves within two hours. What argument does this observation support?",
      choices: [
        "Celery stalks absorb blue dye strictly through the dry outer tips of their upper leaves.",
        "Garden plants lack internal structures because green stalks are solid waterproof rubber.",
        "Internal stem tubes carry liquid water upward from roots to leaves for growth and survival.",
      ],
      correct: 2,
    },
    reteach:
      "Connect every body part using the formula: 'Structure (Inside or Outside) -> Special Feature -> Life Job (Survival, Growth, Behavior, or Reproduction).' For example, fish gills (internal/covered) have thin blood-rich filaments -> they pull dissolved oxygen out of water -> survival. Cactus waxy skin (external) seals in moisture -> prevents drying out in desert heat -> survival. Always check both inside and outside parts when explaining how an organism stays alive.",
    transfer: {
      setting: "aquarium sea-otter exhibit",
      prompt:
        "At an aquarium, you read that sea otters have the densest fur of any mammal (external) and a high-working digestive system that processes sea urchins and clams rapidly (internal). How do these two structures work together for survival in cold Pacific kelp forests?",
      choices: [
        "Dense waterproof fur lets otters breathe underwater while stomachs act as wide flippers.",
        "Dense fur traps warm air against cold water while digestion turns food into body warmth.",
        "Dense fur attracts mates strictly in August while stomachs store cold seawater for buoyancy.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A sunflower has broad green external leaves, tiny internal tubes inside its stem, and a central seed head of hundreds of tiny florets. Which evidence-backed claim explains how these parts work together?",
      choices: [
        "Leaves capture light, stem tubes transport water and sugars, and flowers make seeds.",
        "Broad green leaves anchor stems in soil while internal stem tubes chase away hungry birds.",
        "Only exterior plant parts assist survival; internal parts never affect growth or seeds.",
      ],
      correct: 0,
      rubric: {
        what: "Argue from evidence how internal and external structures of plants and animals support survival, growth, behavior, or reproduction",
        notYet: "Confuses internal and external structures or states vague functions unsupported by how the structure works.",
        partly: "Correctly matches structures to jobs, needing one prompt to cite observational or researched evidence supporting the claim.",
        yes: "Builds a clear evidence-backed argument connecting both internal and external structures to survival, growth, behavior, or reproduction.",
      },
    },
  },

  "ngss.4-ls1-2": {
    materials: "sense-brain-response pathway boards, stimulus cards, and reaction-pathway arrow strips",
    teach:
      "Animals constantly gather clues from their surroundings through sense receptors—eyes for light, ears for sound vibrations, nose for chemical odors, tongue for taste, and skin for touch or heat. Signals travel along nerves from the sense organ to the brain, where the brain processes the information and often checks stored memories before sending movement instructions out to muscles. That sense -> brain -> response pathway explains both instant protective actions (pulling a hand from a hot pan) and learned choices (recognizing a predator's warning call and hiding).",
    guided: {
      prompt:
        "A squirrel hears the sharp screech of a red-tailed hawk overhead, recognizes the call as danger, and sprints straight up an oak trunk. Which pathway sequence accurately models this event?",
      choices: [
        "Hawk screech -> ears -> brain checks danger memory -> leg muscles climb the oak",
        "Oak trunk -> leg muscles -> ears -> brain chooses to ignore the overhead screech",
        "Hawk feathers -> squirrel tail -> legs climb first -> ears hear the call afterward",
      ],
      correct: 0,
      hint: "Trace the information strictly in order: outside stimulus -> sense receptor -> brain processing -> muscle response.",
    },
    practice: {
      prompt:
        "A dog sniffs two bowls: Bowl A smells like plain kibble and Bowl B smells like medicine it tasted yesterday and disliked. The dog eats Bowl A and backs away from Bowl B. What role did the dog's brain play in this model?",
      choices: [
        "The dog's wet nose steered its paws directly without passing any signal to the brain.",
        "The brain switched off the sense of smell so both food bowls appeared completely blank.",
        "The brain matched Bowl B's odor to stored bitter-taste memory and signaled to back away.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Trace the scenario: 'A soccer goalie sees a ball curving toward the upper corner, judges its path, and dives to catch it.' Match each element to its step in the information-processing model.",
      pairs: [
        ["Light reflecting off the curving soccer ball", "External stimulus"],
        ["Light-detecting cells inside the goalie's eyes", "Sense receptor"],
        ["Judging the ball's path using past practice memory", "Brain processing"],
        ["Leg and arm muscles launching a diving catch", "Motor response"],
      ],
    },
    check: {
      prompt:
        "How does an instant protective response (blinking immediately when a puff of dust hits near the eye) compare to a remembered choice (stopping at a red crosswalk light)?",
      choices: [
        "Neither human response relies on sense organs or nerve pathways carrying signals.",
        "Both start at sense organs, yet blinking is automatic while red-light stopping uses memory.",
        "Blinking relies solely on leg muscles while stopping at a crosswalk never uses the eyes.",
      ],
      correct: 1,
    },
    reteach:
      "Draw three connected boxes for every animal reaction: [1. SENSE] -> [2. BRAIN] -> [3. REACT]. Inside Box 1, write the clue and the body organ that caught it (like skin feeling sharp heat or whiskers brushing a tight tunnel wall). Inside Box 2, write what the brain figures out—including whether it matches an old memory. Inside Box 3, write what the muscles do. No animal can react purposefully without information flowing across that chain.",
    transfer: {
      setting: "kitchen cookie-sheet safety",
      prompt:
        "You reach toward a baking tray, feel strong radiating heat on your fingertips before touching the metal, remember getting burned once before, and pause to grab oven mitts. Which description accurately traces this model?",
      choices: [
        "Skin heat receptors alerted your brain, which used burn memory to signal grabbing mitts.",
        "The cloth oven mitts beamed nerve signals into your eyes so your fingertips cooled off.",
        "Your arm muscles grabbed the mitts automatically before any warmth ever hit your skin.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A young monarch butterfly tastes bitter milkweed nectar on a garden plant while a blue jay that once got sick from eating a bright orange monarch immediately flies past without attacking it. Using a sense-brain-response model, why did the blue jay fly past?",
      choices: [
        "Forest blue jays are completely colorblind and cannot spot orange wings in daylight.",
        "Its eyes saw the orange wings, its brain recalled getting sick, and it flew past.",
        "The monarch's wings sent air signals straight into the jay's muscles without its brain.",
      ],
      correct: 1,
      rubric: {
        what: "Model how animals receive sensory information, process it in the brain (including memory), and produce varied responses",
        notYet: "Skips the brain-processing step or reverses the stimulus-to-response sequence.",
        partly: "Traces sense organ to response accurately, needing one prompt to show how brain processing or memory shapes different responses.",
        yes: "Accurately models stimulus -> sense organ -> brain processing -> response and distinguishes instant reactions from memory-guided choices.",
      },
    },
  },

  "ngss.4-ps3-1": {
    materials: "adjustable wooden ramps, identical steel marbles, lightweight paper catch-cups, and meter sticks",
    teach:
      "Every moving object carries energy of motion, and that energy depends directly on its speed: when the same object moves at a higher speed, it carries MORE energy. You can observe this clearly in a ramp-and-cup investigation. Releasing the same marble from a higher starting point on a ramp gives it a higher speed at the bottom; when it strikes a resting paper cup, the higher-speed marble pushes the cup much farther across the table because it transferred more energy on impact.",
    guided: {
      prompt:
        "A class rolls the exact same 30 g glass marble down a ramp into an empty paper cup from three release heights. Low release (slow speed): cup slid 7 cm. Medium release (moderate speed): cup slid 16 cm. High release (greatest speed): cup slid 31 cm. What conclusion does this evidence support?",
      choices: [
        "The slow marble held the most energy because it took more seconds rolling down the wood.",
        "All three rolls carried equal motion energy because the glass marble stayed 30 g throughout.",
        "The highest release moved at the greatest speed and held the most energy, moving the cup 31 cm.",
      ],
      correct: 2,
      hint: "Look at how far the same cup slid in each trial: a longer push shows more energy transferred by the moving marble.",
    },
    practice: {
      prompt:
        "Two identical wooden blocks rest at the bottom of matching lanes. Bowling Ball A rolls at 2 meters per second and knocks its block 18 cm; identical Bowling Ball B rolls at 5 meters per second and knocks its block 64 cm. Which ball carried more energy, and what is the evidence?",
      choices: [
        "Ball A carried more energy because 2 m/s leaves its wooden block closer to the start line.",
        "Ball B carried more energy—its higher 5 m/s speed pushed the block 64 cm instead of 18 cm.",
        "Neither bowling ball carried energy because energy exists solely inside circuits and lamps.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Compare pairs of identical objects moving at different speeds. Sort each description into Carries more energy of motion or Carries less energy of motion.",
      pairs: [
        ["A baseball pitched at 35 m/s smacking loudly into a catcher's mitt", "Carries more energy of motion"],
        ["An identical baseball tossed gently underhand at 6 m/s into the mitt", "Carries less energy of motion"],
        ["A cyclist pedaling steadily downhill at 8 m/s", "Carries more energy of motion"],
        ["The same cyclist coasting slowly along a flat path at 2 m/s", "Carries less energy of motion"],
      ],
    },
    check: {
      prompt:
        "In two collision trials using the same toy truck hitting a foam target wall, Collision 1 dented the foam 3 mm deep while Collision 2 dented the foam 14 mm deep. Based on this evidence, which truck was moving at a higher speed before impact?",
      choices: [
        "Collision 2's truck, because the 14 mm dent shows it delivered more motion energy.",
        "Collision 1's truck, because a shallow 3 mm dent proves it saved extra motion energy.",
        "Both toy trucks rolled at the exact same speed because both struck identical foam.",
      ],
      correct: 0,
    },
    reteach:
      "Remember the simple link between speed and energy: More Speed = More Energy of Motion (for the same object). Because you cannot see energy directly, watch what the moving object DOES when it hits something—how far it shoves a cup, how deeply it dents soft clay, or how loudly it clacks another marble. Greater visible change in the target is your concrete evidence that the swifter object carried more energy.",
    transfer: {
      setting: "park bocce-ball lawn",
      prompt:
        "During a lawn game, Nadia rolls a metal ball softly into a wooden target ball and nudges it 15 cm. On her next turn, she rolls an identical metal ball much harder at a higher speed and sends the target ball 95 cm across the grass. How does energy explain the difference?",
      choices: [
        "The lawn grass suddenly turned smoother between turns while ball energy stayed constant.",
        "The higher-speed roll carried more energy, transferring it to push the target 95 vs 15 cm.",
        "The gentle slow roll carried greater motion energy because it glided smoothly over grass.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Lab table for an identical steel sphere rolling onto clay: Trial A (speed 1 m/s -> crater width 6 mm), Trial B (speed 3 m/s -> crater width 19 mm). Which explanation relates speed and energy using this evidence?",
      choices: [
        "Speed and motion energy are unrelated because the steel sphere kept its exact same mass.",
        "Trial A carried greater energy because a tidy 6 mm clay crater is cleaner than 19 mm.",
        "Trial B's sphere moved at triple speed with more energy, shown by its 19 mm vs 6 mm crater.",
      ],
      correct: 2,
      rubric: {
        what: "Use collision evidence to explain that a faster-moving object possesses greater energy than the same object moving slowly",
        notYet: "Claims identical objects have equal energy regardless of speed or overlooks the observed collision evidence.",
        partly: "Identifies which moving object had more energy, needing one prompt to cite the specific target movement or dent as evidence.",
        yes: "Clearly explains that greater speed means more energy and supports the claim with concrete comparative collision data.",
      },
    },
  },

  "ngss.4-ps3-2": {
    materials: "tuning fork and rice-grain drum, solar mini-spinner with lamp, metal conduction spoon in warm water, and battery-bulb circuit board",
    teach:
      "Energy does not stay locked in one spot—it travels from place to place through sound, light, heat, and electric currents. When you strike a tuning fork and hold it near a tight drumhead sprinkled with salt grains, the salt dances without the fork touching the drum because sound transferred energy across the air. Likewise, a bright lamp spins a solar rotor across a table, warm soup heats the handle of a metal spoon, and electric current travels along copper wires to light a distant bulb.",
    guided: {
      prompt:
        "At Station 2, students shine a desk lamp across a 40 cm gap onto a small solar panel wired to a mini fan, and the fan blades begin spinning. When they slide black cardboard in front of the lamp, the blades stop. What does this station demonstrate?",
      choices: [
        "Breezes blowing straight out of the warm desk lamp pushed the cardboard across the desk.",
        "The mini fan generated its own battery electricity strictly while ceiling lights stayed dim.",
        "Light transferred energy across the gap from lamp to solar panel to spin the fan blades.",
      ],
      correct: 2,
      hint: "Notice what traveled across the 40 cm air gap and what happened as soon as cardboard blocked the beam.",
    },
    practice: {
      prompt:
        "Maya places a small dot of solid butter on the dry top tip of a metal spoon and stands the spoon's bowl in a mug of hot water. Four minutes later, the butter at the top tip softens and slides down. Which mechanism moved energy from the hot water to the butter?",
      choices: [
        "Heat energy traveled up the metal spoon from hot water to melt the butter tip.",
        "Sound waves vibrating from the ceramic mug shook the solid butter off the handle.",
        "Electric current from warm tap water leaped upward onto the dry metal spoon tip.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Students rotated through four lab stations where something happened at a distance from the source. Match each station observation to the form moving energy from place to place.",
      pairs: [
        ["Salt grains jump on stretched plastic wrap when a loud speaker plays nearby", "Sound transferring energy"],
        ["A dark thermometer placed 30 cm beneath a heat lamp climbs from 21 °C to 33 °C", "Light and heat transferring energy"],
        ["A buzzer 1 meter away from a D-cell battery chimes when a copper switch closes", "Electric current transferring energy"],
        ["Wax beads drop one by one along a heated copper rod held over a candle", "Heat transferring energy"],
      ],
    },
    check: {
      prompt:
        "Which pair of observations gives evidence of TWO DIFFERENT ways energy moves from place to place?",
      choices: [
        "A sharpened wooden pencil rests quietly on a desk beside a pink rubber eraser block.",
        "A lamp beam warms black paper (light/heat), and wired current spins a motor 50 cm away.",
        "Two identical ceramic bar magnets stay snapped together inside a closed plastic tray.",
      ],
      correct: 1,
    },
    reteach:
      "Whenever something starts moving, warming up, glowing, or buzzing AWAY from the source, ask: 'What invisible bridge carried energy from Point A to Point B?' There are four main bridges in Grade 4 science: Sound waves (vibrations making nearby objects jiggle), Light beams (making solar cells spin or dark surfaces warm), Heat (traveling from warmer objects to cooler ones), and Electric currents (flowing through closed wire paths to power bulbs or buzzers).",
    transfer: {
      setting: "home outdoor solar garden lamp",
      prompt:
        "During the afternoon, sunlight shines on a backyard pathway lamp with no cords plugged into the house, charging its tiny battery so its LED glows all night. Which sequence shows energy moving from place to place?",
      choices: [
        "Traffic sound from nearby streets travels underground through lawn soil to light the dome.",
        "Evening chill from damp backyard grass climbs up the plastic stake to power the LED bulb.",
        "Sunlight carries energy to the solar cell, and electric current later carries it to the LED.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "At two lab stations, you observe: (1) clapping loudly beside a hanging strip of tissue paper makes the paper flutter; (2) closing a knife switch connected by 60 cm wires to a battery lights a miniature bulb across the table. What overarching science principle do both observations support?",
      choices: [
        "Energy moves place to place—via sound in air or electric current in wires—causing distant changes.",
        "Only solid copper wires can move energy; empty air blocks every form of energy transfer.",
        "Energy stays permanently trapped inside its starting source and never causes distant changes.",
      ],
      correct: 0,
      rubric: {
        what: "Use recorded observations to show that sound, light, heat, and electric currents transfer energy from place to place",
        notYet: "Describes station events without identifying that energy moved from a source to produce a change at a distance.",
        partly: "Identifies one energy-transfer pathway accurately, needing one prompt to cite a second pathway as comparative evidence.",
        yes: "Uses two or more concrete station observations as evidence that sound, light, heat, or electric currents transfer energy across space.",
      },
    },
  },

  "ngss.4-ps3-3": {
    materials: "grooved marble tracks, identical glass and steel marbles, collision carts, and clay bumpers",
    teach:
      "Whenever two moving objects—or a moving object and a still one—collide, energy does not vanish; it transfers between the objects and changes into other forms. In a line of touching marbles, a rolling marble strikes the first marble, slows down or stops, and transfers motion energy so the end marble shoots forward, while a sharp 'clack' shows part of the energy became sound. In softer crashes, such as a cart hitting a clay bumper, motion energy changes into sound, tiny amounts of heat, and shape change in the dented clay.",
    guided: {
      prompt:
        "Before rolling Marble 1 along a groove straight into resting Marble 2 of identical mass, Priya asks: 'What will happen to Marble 1's energy at impact?' What is the best scientific prediction?",
      choices: [
        "Marble 1's energy disappears totally so both marbles freeze in place with complete silence.",
        "Motion energy transfers to Marble 2 so it rolls ahead while Marble 1 slows and clacks.",
        "Both glass marbles double their speed and shoot backward up the wooden launch track.",
      ],
      correct: 1,
      hint: "Track where motion energy moves during an impact—into the target marble's motion plus sound and a bit of heat.",
    },
    practice: {
      prompt:
        "A rolling toy cart hits a soft modeling-clay wall taped to a brick and comes to a dead stop, leaving a deep squashed dent and a dull thud. Where did the rolling cart's energy of motion go?",
      choices: [
        "Into denting the clay's shape, producing the thud sound, and slight impact heat.",
        "It vanished completely into room air without affecting the clay wall or bumper.",
        "It jumped straight backward into the student's hand that had already let go.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "During four classroom collisions, students observed different energy outcomes. Match each collision observation to the main form energy transformed or transferred into.",
      pairs: [
        ["A stationary billiard ball rockets across the table after being struck", "Motion energy transferred to the second object"],
        ["Two cymbals crash together and ring loudly across the gym", "Sound energy vibrating through the air"],
        ["A metal hammer head feels noticeably warm after striking an iron nail twenty times", "Heat (thermal) energy at the impact spot"],
        ["An aluminum soda can flattens when a heavy wooden block drops onto it", "Shape change (deformation) of the object"],
      ],
    },
    check: {
      prompt:
        "Two identical skate carts roll toward each other at equal speeds and collide with Velcro bumpers so they stick together and stop dead. Which testable question focuses on tracking energy in this collision?",
      choices: [
        "Where did the carts' motion energy go—sound, bumper heat, or bending—upon stopping?",
        "Which neon color of sticky Velcro strips shines brightest under ceiling lamps?",
        "How many spare plastic axles and wheels come packed inside one classroom cart kit?",
      ],
      correct: 0,
    },
    reteach:
      "Treat every collision like an energy detective checklist with four pockets: Motion, Sound, Heat, and Shape Change. Right before impact, the moving object holds energy of motion. Right after impact, check all four pockets: Did the second object start moving? Did you hear a bang or clack? Did the bumper squash or bend? Did the crash spot warm slightly? Naming which pockets received the energy explains every crash without ever losing energy.",
    transfer: {
      setting: "home wooden-block tower",
      prompt:
        "A rolling soccer ball strikes a tall tower of wooden blocks indoors; the ball slows down dramatically while blocks clatter loudly and scatter across the rug. Which energy accounting matches what happened?",
      choices: [
        "The ball's motion energy vanished into nothing as soon as the soccer ball slowed down.",
        "All of the soccer ball's original motion energy remained stored inside the rubber ball.",
        "Motion energy transferred into scattering blocks, loud clattering sound, and slight heat.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You line up three touching steel marbles in a track and predict what happens when a fourth marble rolls briskly into the left end. On impact, the rolling marble stops, you hear a crisp click, and the rightmost marble shoots out swiftly. Which explanation accounts for the energy accurately?",
      choices: [
        "The rightmost steel marble generated brand-new motion energy directly from the wood groove.",
        "Incoming motion energy passed through to launch the end marble plus click sound and heat.",
        "The rolling marble lost every bit of its energy to room air before reaching the marble row.",
      ],
      correct: 1,
      rubric: {
        what: "Ask testable collision questions, predict outcomes, and explain how energy transfers or transforms during collisions",
        notYet: "Claims energy disappears when objects slow down or ignores observable outcomes like target motion, sound, or shape change.",
        partly: "Predicts motion transfer accurately, needing one prompt to account for sound, heat, or shape change after impact.",
        yes: "Makes clear collision predictions and accurately traces post-collision energy into motion, sound, heat, or shape change.",
      },
    },
  },

  "ngss.4-ps3-4": {
    materials: "D-cell batteries, copper wires, mini bulbs, buzzers, rubber-band spools, solar cells, and aluminum-foil solar-oven boxes",
    teach:
      "Engineers apply energy science to build devices that convert energy from a convenient input form into a useful output form. A flashlight converts stored chemical energy in its battery into electrical energy and then light (and a little heat). A rubber-band car converts stored elastic energy in a twisted band into motion energy of spinning wheels. Testing your device, naming the exact energy-in and energy-out forms, and making one targeted improvement after a test turn a rough build into a dependable energy converter.",
    guided: {
      prompt:
        "A team builds a simple doorbell device using a D-cell battery, copper wires, a push-button switch, and a piezo buzzer. When pressed, the buzzer rings faintly because one wire barely touches the battery terminal. Which statement identifies the energy conversion AND the best improvement?",
      choices: [
        "Converts hand motion into bright sunlight; paint the wooden circuit base lime green.",
        "Converts battery/electrical energy into sound; clip the loose wire tight to the terminal.",
        "Converts loud buzzer sound into stored chemical energy; take the battery out of the holder.",
      ],
      correct: 1,
      hint: "Name what form enters from the battery/circuit, what form comes out of the buzzer, and fix the loose electrical connection.",
    },
    practice: {
      prompt:
        "Students build a foil-lined cardboard solar cooker to warm water in a black cup. On Trial 1, water temperature rises only 3 °C in 20 minutes because sunlight leaks out the open top and shadows fall across the cup. Which science-guided improvement will boost its light-to-heat conversion?",
      choices: [
        "Replace the dark black cup with a shiny white foam cup and move the cooker into tree shade.",
        "Peel off every reflective aluminum foil flap so brown cardboard absorbs all direct light.",
        "Aim foil flaps directly onto the black cup and add a clear plastic lid to trap warm air.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each student-built energy-converting device to its primary energy-in -> energy-out transformation.",
      pairs: [
        ["Wound rubber-band axle launching a cardboard car across the floor", "Stored elastic energy -> motion energy"],
        ["Battery wired through a closed switch to a glowing mini LED bulb", "Electrical energy -> light energy"],
        ["Mini pinwheel turbine turned by falling water to spin a small generator lighting a bulb", "Motion energy of water -> electrical -> light energy"],
        ["Solar panel in sunlight spinning a small plastic fan blade", "Light energy -> electrical -> motion energy"],
      ],
    },
    check: {
      prompt:
        "A team's rubber-band car spins its back cardboard wheels wildly in place on smooth tile without rolling forward. Which science-based redesign solves this conversion problem?",
      choices: [
        "Unwind and remove the rubber band entirely so the cardboard axle stops turning in place.",
        "Pile heavy clay bricks across the front hood until the wooden rear axle snaps in two.",
        "Wrap thin rubber bands onto the back wheel rims for grip so spin converts to forward roll.",
      ],
      correct: 2,
    },
    reteach:
      "Every energy-changer design starts with an arrow: [ENERGY IN] ---> [DEVICE] ---> [ENERGY OUT]. Check your test results right at the arrow. If little useful output comes out—dim bulb, weak spin, small temperature rise—look for where energy is leaking away as wasted friction, loose wires, or escaping heat. Fix that single leak and run a fair retest to prove your redesign increased useful energy output.",
    transfer: {
      setting: "camping hand-crank lantern",
      prompt:
        "During a family power outage, you turn the handle on a hand-crank flashlight and its LED shines brightly without any disposable batteries. What energy conversion chain makes this device work?",
      choices: [
        "Crank motion energy -> electrical energy in generator -> light energy from LED",
        "Dark-room light energy -> hand motion energy spinning the plastic crank handle",
        "Spoken sound energy -> stored wooden energy -> glowing heat inside the lens",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You design a wind-powered paper-cup turbine meant to lift a small paper clip on a string when placed in front of a desk fan. On Trial 1, the cups stall because flat paper blades twist sideways. After curving stiff card-stock blades at a steady angle, the turbine smoothly lifts 4 paper clips. Which summary documents your engineering work?",
      choices: [
        "The turbine converted room heat into sound while curving stiff blades stalled the fan.",
        "It converted wind motion into lifting motion, and stiff angled blades fixed the twisting.",
        "The paper turbine generated brand-new lifting energy from still air with the fan unplugged.",
      ],
      correct: 1,
      rubric: {
        what: "Design, test, and refine an energy-converting device while accurately identifying input and output energy forms",
        notYet: "Misidentifies input or output energy forms or suggests arbitrary changes unrelated to test observations.",
        partly: "Names input and output energy forms accurately, needing one prompt to link a design improvement to a test result.",
        yes: "Accurately identifies energy-in and energy-out forms and uses science ideas from testing to make a targeted improvement.",
      },
    },
  },

  "ngss.4-ps4-1": {
    materials: "long coiled springs, jump ropes, clear rectangular water trays, floating corks, and metric wave-grid backdrops",
    teach:
      "Waves are regular repeating patterns of motion that transfer energy across a rope, spring, or water surface. Two key measurements describe every wave: amplitude is the height of a wave from the flat rest line to its peak (crest), and wavelength is the horizontal distance from one crest to the next crest. Larger amplitude means the wave carries more energy. Crucially, water waves carry energy forward while a floating object like a cork bobs mostly up and down in place instead of surfing all the way across the tray.",
    guided: {
      prompt:
        "Two students shake a coiled spring along a floor grid. In Wave A, crests rise 12 cm above the center line and sit 40 cm apart. In Wave B, crests rise 25 cm above the center line and sit 40 cm apart. How do Wave A and Wave B compare?",
      choices: [
        "Wave B has larger amplitude (25 vs 12 cm) and more energy; both share a 40 cm wavelength.",
        "Wave B has a longer crest-to-crest wavelength and a smaller crest amplitude than Wave A.",
        "Wave A and Wave B have equal amplitudes because both spring waves space crests 40 cm apart.",
      ],
      correct: 0,
      hint: "Amplitude is crest height from center (12 cm vs 25 cm); wavelength is crest-to-crest spacing (40 cm vs 40 cm).",
    },
    practice: {
      prompt:
        "A student floats a small cork in the middle of a clear water tray and gently taps a wooden bar up and down at the left end to send steady ripples to the right edge. What motion will the cork show as ripples pass beneath it?",
      choices: [
        "The cork shoots straight across to the right wall riding the very first water ripple.",
        "The cork sinks directly to the clear plastic bottom and remains underwater afterward.",
        "The cork bobs mainly up and down in place while wave crests keep traveling rightward.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Using a rope-and-water wave model, match each wave feature or action to its accurate description.",
      pairs: [
        ["Amplitude", "Vertical height from the resting line to a wave crest (or depth to a trough)"],
        ["Wavelength", "Horizontal distance from one wave crest to the very next crest"],
        ["Shaking a rope gently with small flicks", "Produces low-amplitude waves carrying less energy"],
        ["Shaking a rope faster back and forth at the same height", "Shortens the wavelength so crests pack closer together"],
      ],
    },
    check: {
      prompt:
        "On a grid diagram, Wave 1 shows 2 complete crests across a 100 cm rope (50 cm crest-to-crest), while Wave 2 shows 4 complete crests across the same 100 cm rope (25 cm crest-to-crest). Both rise 10 cm high. Which wave has the shorter wavelength?",
      choices: [
        "Wave 1 has the shorter wavelength because 50 cm is a larger measurement than 25 cm.",
        "Neither wave has a measurable wavelength because both crests rise 10 cm above rest.",
        "Wave 2 has the shorter wavelength because its crests sit 25 cm apart versus 50 cm.",
      ],
      correct: 2,
    },
    reteach:
      "Lock in the two wave words with hand motions. Hold your hand UP and DOWN from the desk line—that height is AMPLITUDE (bigger bounce = more energy). Stretch your two hands SIDE TO SIDE from one crest peak to the next peak—that spacing is WAVELENGTH. And remember the floating rubber duck on a pond: the ripple pattern marches across the water carrying energy, while the duck mainly bobs up and down right where it floats.",
    transfer: {
      setting: "lake dock fishing bobber",
      prompt:
        "A fishing bobber floats quietly 5 meters from a dock. A passing motorboat sends tall rolling waves past the bobber toward the shore. What happens to the bobber as the high-amplitude wakes pass?",
      choices: [
        "The boat waves flatten immediately to zero amplitude before touching the floating bobber.",
        "The bobber rises and falls higher than in small ripples while staying near the 5 m spot.",
        "The floating bobber glides smoothly backward against the waves toward the passing boat.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a water-tray model, Trial 1 uses a small 1 cm plunger dip and makes ripples 0.5 cm tall spaced 8 cm apart; a floating bead bobs gently in place. Trial 2 uses a deep 4 cm plunger dip and makes waves 2 cm tall spaced 8 cm apart; the bead bobs much higher in place. Which analysis is accurate?",
      choices: [
        "Trial 2 boosted amplitude (0.5 to 2 cm) at 8 cm wavelength, making the bead bob higher.",
        "Trial 2 doubled crest-to-crest wavelength while keeping wave amplitude identical to Trial 1.",
        "Trial 2 proved tray ripples carry both water and floating beads permanently to the far wall.",
      ],
      correct: 0,
      rubric: {
        what: "Model waves identifying amplitude and wavelength patterns and showing how waves cause floating objects to move in place",
        notYet: "Confuses amplitude with wavelength or predicts that water waves carry floating objects straight across with the crest.",
        partly: "Identifies amplitude or wavelength accurately, needing one prompt to describe both patterns or explain bobbing motion.",
        yes: "Accurately distinguishes amplitude and wavelength in a wave model and explains how waves transfer energy to make floating objects bob.",
      },
    },
  },

  "ngss.4-ps4-2": {
    materials: "darkened shoebox viewing tunnels, small LED flashlights, mirrors, matte toys, and light-ray arrow strips",
    teach:
      "We see everyday objects—like a book, a tree, or a red apple—because light travels from a light source, reflects (bounces) off the surface of the object, and enters our eyes. Our eyes do not send beams outward to touch objects; they only detect light arriving inside them. That is why in a completely sealed, dark box with no light source—or when an opaque barrier blocks either the path from the lamp to the toy or from the toy to your eye—you cannot see the toy at all.",
    guided: {
      prompt:
        "A student draws arrows to model how Maya sees a yellow banana sitting on a kitchen table under a ceiling lamp. Which arrow path is scientifically accurate?",
      choices: [
        "Ceiling lamp -> straight ray down to banana -> reflected ray bouncing off banana -> straight into Maya's eyes",
        "Maya's eyes -> straight ray shooting onto banana -> reflected ray bouncing up to the ceiling lamp",
        "Banana glows on its own -> ray travels to ceiling lamp -> stops at ceiling without reaching Maya's eyes",
      ],
      correct: 0,
      hint: "Start your light arrow at the light source (the lamp), bounce it off the banana, and finish inside the eye.",
    },
    practice: {
      prompt:
        "Inside a darkened shoebox with a small peephole at one end and a plastic dinosaur at the far end, the lid is taped shut with zero openings for light. When Noah peeks through the hole, he sees only blackness. How does the light-reflection model explain this?",
      choices: [
        "Noah's eyes failed to emit bright vision beams inside a sealed dark cardboard shoebox.",
        "The small plastic dinosaur turns completely transparent whenever it sits inside cardboard.",
        "With zero light entering the box, no light reflects off the dinosaur into Noah's eye.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "In a tabletop viewing-box model containing a lamp, a wooden block, and a viewing eye, sort each change into Object is clearly visible or Object cannot be seen.",
      pairs: [
        ["Lamp shines directly on the block with an open straight path to the eye", "Object is clearly visible"],
        ["A flat mirror angles lamp light onto the block, which bounces light to the eye", "Object is clearly visible"],
        ["An opaque black card blocks the space directly between the block and the eye", "Object cannot be seen"],
        ["The lamp is switched off inside a completely light-tight room", "Object cannot be seen"],
      ],
    },
    check: {
      prompt:
        "If an opaque cardboard divider sits between a flashlight and a white ball in a dark room—leaving a clear path from the ball to your eye—why can you still not see the ball?",
      choices: [
        "Smooth white balls absorb every bit of flashlight energy and never reflect light rays.",
        "The divider blocks light from hitting the ball, leaving no light to bounce to your eye.",
        "Opaque cardboard dividers bend flashlight rays into loops circling around your eyeball.",
      ],
      correct: 1,
    },
    reteach:
      "Check every vision diagram for an unbroken three-stop trip: Stop 1 = Light Source (sun, lamp, candle) -> Stop 2 = Object (reflects light) -> Stop 3 = Eye (receives reflected light). Arrowheads ALWAYS point away from the light source and INTO the eye—never out of the eye. If any stop is missing or blocked by an opaque wall, the light trip breaks and you see darkness instead of the object.",
    transfer: {
      setting: "evening bicycle reflector safety",
      prompt:
        "At dusk, a bicycle's rear red reflector has no battery inside, yet it shines bright red to a driver behind it when the car's headlights turn on. Which light-path explanation fits?",
      choices: [
        "Headlight rays hit the reflector, bounce back off its angled surfaces, and enter the driver's eyes.",
        "The driver's eyes shoot invisible red vision beams that illuminate plastic bicycle reflectors.",
        "The plastic reflector generates its own electric current from cool night air when cars approach.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student opens a small flap on the top of a dark viewing box so room light shines onto a green frog figurine inside, and immediately sees the frog through the side peephole. Which model statement explains why opening the flap worked?",
      choices: [
        "Opening the top flap let stale air out so the student's eye beams could hit the green frog.",
        "Opening the flap let room light hit the frog and reflect out the peephole to the eye.",
        "Opening the top flap caused the plastic frog to generate its own glow-in-the-dark light.",
      ],
      correct: 1,
      rubric: {
        what: "Model how light travels from a source, reflects off an object, and enters the eye so the object is seen",
        notYet: "Draws light arrows leaving the eye or omits how blocking or removing a light source prevents seeing the object.",
        partly: "Traces light from source to object to eye accurately, needing one prompt to explain why a blocked or dark path hides the object.",
        yes: "Accurately models light traveling from source off object into eye and uses the model to explain why blocked or absent light prevents seeing.",
      },
    },
  },

  "ngss.4-ps4-3": {
    materials: "mini flashlights, rhythm drums, colored semaphore cards, binary 0/1 code grids, and message-comparison scorecards",
    teach:
      "People send information over distances every day by turning messages into repeatable patterns—such as short and long light flashes (Morse code), high and low drum beats, colored flag positions, or digital 0-and-1 grids used by computers and cell phones. Both sender and receiver must share the exact same codebook so the pattern decodes accurately. Engineers invent two or more pattern systems and compare them against shared criteria like message accuracy, clear range across noise or darkness, and ease of decoding.",
    guided: {
      prompt:
        "Two teams must send a 4-word weather alert across a noisy gymnasium using patterns. Team A uses soft wooden tapping rhythms (3 of 4 words misheard over gym noise). Team B uses bright flashlight short-and-long flash patterns matched to a printed code card (all 4 words decoded cleanly). Comparing both against accuracy in a noisy room, which solution performs better?",
      choices: [
        "Team A's wood taps, because tapping uses zero batteries even when three words go missing.",
        "Neither team's code, because signal patterns cannot convey words without spoken speech.",
        "Team B's light flashes, because visual pulses cut through gym noise with 4-of-4 accuracy.",
      ],
      correct: 2,
      hint: "Compare how well sound patterns versus light patterns hold up inside a noisy gym using the decoded accuracy counts.",
    },
    practice: {
      prompt:
        "A class encodes black-and-white pixel icons onto a 4-by-4 grid using '1' for shaded squares and '0' for blank squares, then sends the row strings (like 0110, 1001, 1001, 0110) to a partner behind a screen. Why does this digital binary pattern transfer the image accurately?",
      choices: [
        "Each receiving partner invents a random pixel picture based on their favorite class shape.",
        "Each 1 or 0 maps clearly to shaded or blank squares, so the shared key rebuilds one exact icon.",
        "Digital 0-and-1 binary patterns transmit math numbers only and cannot represent any image.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each pattern-communication system to the environment where its design works most reliably.",
      pairs: [
        ["Short and long bright flashlight pulses (visual Morse pattern)", "Sending messages across a quiet or noisy dark field with clear line of sight"],
        ["Distinct loud drum-beat rhythms", "Sending alerts around a hallway corner where visual line of sight is blocked"],
        ["0-and-1 binary pixel strings sent over a wire", "Transmitting exact drawings or text digits cleanly without smudging"],
        ["High-contrast colored flag signals held in set arm positions", "Sending signals across a sunlit harbor where faint lights are hard to see"],
      ],
    },
    check: {
      prompt:
        "A team designs a color-card code to send three snack orders across a dim theater: Dark Navy = Pretzels, Dark Purple = Apples, Black = Popcorn. Receivers mix up the cards on 5 out of 6 tries. What single change will most improve accuracy?",
      choices: [
        "Switch to bright light pulses or bold contrasting shapes easily distinguished in dim light.",
        "Add twelve extra shades of dark navy and charcoal so the snack codebook holds more colors.",
        "Stand farther back in the dim theater so receivers practice squinting harder at dark cards.",
      ],
      correct: 0,
    },
    reteach:
      "Every code solution needs three parts: (1) a physical signal pattern (flashes, beats, flags, or 0/1 digits), (2) a shared key that maps each pattern to a meaning, and (3) a match to the real-world channel (noisy room, dark yard, blocked corner). When comparing two code systems, score both on the exact same test message for accuracy, distance, and effort so your choice rests on test data rather than opinion.",
    transfer: {
      setting: "campground evening trail check-in",
      prompt:
        "Two cabin groups 60 meters apart across a dark lake want to confirm 'Ready' or 'Need Help' without yelling across the quiet camp. Group 1 proposes waving dark green pine branches; Group 2 proposes a lantern code (2 slow blinks = Ready, 5 rapid blinks = Need Help). Which comparison justifies the stronger system?",
      choices: [
        "Waving dark pine branches is much clearer across a nighttime lake than glowing lantern flashes.",
        "The lantern blink code is far more accurate across 60 m of night since dark branches vanish.",
        "Both camp designs fail because blinking light patterns cannot separate two distinct meanings.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Your lab compares two ways to send a 5-letter secret code across a sunny, loud playground: System 1 (whistle blast count per letter: 2 errors in loud recess noise, took 55 seconds); System 2 (large high-contrast black-and-white symbol cards held up one by one: 0 errors in noise, took 30 seconds). Which choice applies the shared criteria accurately?",
      choices: [
        "System 1 performs better because loud plastic whistle blasts pass cleanly through brick walls.",
        "Both code systems tie evenly because both transmitted five total symbols for five letters.",
        "System 2 wins on the sunny, loud playground with zero errors and shorter decoding time.",
      ],
      correct: 2,
      rubric: {
        what: "Design pattern-based systems for transmitting information and compare two solutions against shared criteria",
        notYet: "Creates ambiguous patterns without a shared key or picks a communication system that performs poorly in the stated setting.",
        partly: "Designs one working pattern code, needing one prompt to compare two solutions systematically on shared criteria like accuracy and clarity.",
        yes: "Uses unambiguous shared-key patterns and compares two communication designs against shared criteria using test evidence.",
      },
    },
  },

  // =========================================================================
  // GRADE 5 SCIENCE (15 skills)
  // =========================================================================

  "aivo.science.5.average-repeated-trials": {
    materials: "multi-trial data sheets, calculators, graph paper, and marble-ramp setups",
    teach:
      "Even when scientists follow a procedure carefully, tiny measurement differences creep into single trials—a slight release wiggle, a puff of air, or reading between ruler ticks. Running three or more repeated trials for each condition and computing the average (mean) smooths out those small ups and downs. To find the average of three trials—say 21 cm, 24 cm, and 27 cm—add all three measurements (72 cm) and divide by the number of trials (3) to get 24 cm. Plotting those averages on a graph gives a far more trustworthy comparison than trusting one lucky or unlucky run.",
    guided: {
      prompt:
        "A team measured how far a toy car rolled off a 15-degree ramp across three identical trials: Trial 1 = 42 cm, Trial 2 = 46 cm, Trial 3 = 44 cm. What average value should they plot for the 15-degree condition?",
      choices: [
        "132 cm, by summing all three recorded ramp distances into one total",
        "46 cm, by choosing only the longest single roll recorded on the chart",
        "44 cm, by summing 42 + 46 + 44 = 132 cm and dividing by 3 trials",
      ],
      correct: 2,
      hint: "Add the three trial distances first (42 + 46 + 44), then divide that total by 3.",
    },
    practice: {
      prompt:
        "Students timed a paper rotor falling from a 3-meter height across three identical drops: Trial 1 = 3.2 s, Trial 2 = 3.5 s, Trial 3 = 3.8 s. Which mean descent time belongs on their bar graph?",
      choices: [
        "3.5 s, because (3.2 + 3.5 + 3.8) divided by 3 equals 3.5 s",
        "3.8 s, because the third trial is always the most practiced drop",
        "10.5 s, because graphing the sum makes the bar stand out clearly",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Compute the mean of each three-trial measurement set and match it to its accurate average.",
      pairs: [
        ["Trial heights: 10 cm, 12 cm, 14 cm", "Average = 12 cm"],
        ["Trial volumes: 15 mL, 19 mL, 14 mL", "Average = 16 mL"],
        ["Trial distances: 18 cm, 20 cm, 22 cm", "Average = 20 cm"],
        ["Trial masses: 24 g, 21 g, 27 g", "Average = 24 g"],
      ],
    },
    check: {
      prompt:
        "Rubber-band launch distances were tested three times per brand. Brand A: 30 cm, 32 cm, 34 cm (mean 32 cm). Brand B: 26 cm, 29 cm, 35 cm (mean 30 cm). Why does averaging beat picking the single highest trial here?",
      choices: [
        "Averaging repeated numbers always forces every tested rubber-band brand to tie evenly.",
        "Brand B hit one 35 cm high, yet Brand A averaged 32 cm vs 30 cm, showing higher typical pull.",
        "Single peak runs are far more reliable because dividing totals shrinks real lab distances.",
      ],
      correct: 1,
    },
    reteach:
      "Think of averaging repeated trials in three steady steps: Sum, Count, Divide. First add up every trial recorded for that one test condition. Second count how many trials you ran (usually 3 or 4). Third divide the sum by the trial count—and always check that your answer sits sensibly between the lowest and highest trials! Plotting one clean bar or point for each condition's average shows the true pattern without letting one shaky trial mislead your graph.",
    transfer: {
      setting: "backyard bird-feeder daily count",
      prompt:
        "Over four mornings with sunflower seeds, Maya counted 8, 12, 10, and 14 chickadees visiting the feeder. What average daily count should she plot on her neighborhood wildlife chart?",
      choices: [
        "14 chickadees per morning",
        "44 chickadees per morning",
        "11 chickadees per morning",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A lab table records paper clips lifted across three trials for two stacks: One-Magnet Stack = 9, 11, 10 clips; Two-Magnet Stack = 17, 19, 18 clips. Which plotted averages and explanation are accurate?",
      choices: [
        "Plot 10 and 18 clips, since trial means smooth minor trial-to-trial variation.",
        "Plot 30 and 54 clips, since summing all three rows shows total magnet strength.",
        "Plot 11 and 17 clips, selecting one single representative trial from each row.",
      ],
      correct: 0,
      rubric: {
        what: "Calculate accurate means from repeated trials, plot the averages, and explain why averaging beats a single trial",
        notYet: "Graphs a trial sum or an arbitrary single trial instead of calculating the mean across repeated trials.",
        partly: "Calculates accurate means from trials, needing one prompt to explain why averaging smooths out measurement variation.",
        yes: "Accurately computes and plots trial averages and clearly explains why means are more trustworthy than single measurements.",
      },
    },
  },

  "aivo.science.5.claim-evidence-reasoning": {
    materials: "CER color-coded organizer strips (claim, evidence, reasoning), lab data tables, and model science paragraphs",
    teach:
      "A complete fifth-grade science explanation follows the Claim–Evidence–Reasoning (CER) structure. Your Claim directly answers the investigation question. Your Evidence supplies specific, quantitative observations from your lab table or graph. Your Reasoning supplies the underlying science idea—such as heat conduction, gravity, or matter conservation—that explains WHY your evidence proves your claim. Without reasoning, a reader sees the numbers but never learns the scientific principle linking those numbers to your conclusion.",
    guided: {
      prompt:
        "Read this student paragraph: 'Metal spoons transfer heat more readily than wooden spoons. After 5 minutes in 70 °C water, the metal handle climbed to 41 °C while the wooden handle stayed at 23 °C. Metals are strong thermal conductors whose closely packed particles pass heat energy rapidly from the hot water up the handle, whereas wood is an insulator.' Which sentence is the REASONING?",
      choices: [
        "Metals are strong thermal conductors whose closely packed particles pass heat energy rapidly from the hot water up the handle, whereas wood is an insulator.",
        "After 5 minutes in 70 °C water, the metal handle climbed to 41 °C while the wooden handle stayed at 23 °C.",
        "Metal spoons transfer heat more readily than wooden spoons.",
      ],
      correct: 0,
      hint: "Look for the sentence naming the general science principle (conductors vs insulators) that links the temperature data to the claim.",
    },
    practice: {
      prompt:
        "A student writes: 'Claim: Adding salt makes an egg float higher in water. Evidence: In plain water the egg sank to the bottom (0 cm), whereas in water with 45 g of dissolved salt the egg floated with its top 1 cm above the surface.' Which sentence adds scientific REASONING to complete the CER paragraph?",
      choices: [
        "Next Tuesday our science group should also test whether brown eggs look cleaner than white eggs.",
        "Our lab glass beaker contained exactly 300 mL of tap water measured at 21 °C on Tuesday afternoon.",
        "Dissolved salt raises water density above the egg's density, creating upward force that floats it.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Read four sentences from a fifth-grade CER paragraph about why wet puddles vanish on sunny days. Match each sentence to its CER role.",
      pairs: [
        ["Warm sunlight speeds up the evaporation of liquid water from open surfaces.", "Claim"],
        ["The sunlit dish lost 38 mL of water in 3 hours while the shaded dish lost only 9 mL.", "Evidence"],
        ["Absorbing thermal energy gives surface water particles enough energy to escape into the air as invisible water vapor.", "Reasoning"],
        ["Our investigation asked how sunlight affects the amount of liquid water remaining in a shallow tray.", "Investigation question (setup)"],
      ],
    },
    check: {
      prompt:
        "Look at a peer's paragraph: 'Dark asphalt gets hotter than light concrete in sunlight. At 2:00 PM our thermometer read 49 °C on black asphalt and 34 °C on light concrete.' Which essential CER component is missing?",
      choices: [
        "Evidence, because the student omitted recorded Celsius thermometer values from the paragraph",
        "Reasoning, because it omits the science rule that dark surfaces absorb more light energy as heat",
        "Claim, because the student never answered which playground pavement surface grew hotter at 2 PM",
      ],
      correct: 1,
    },
    reteach:
      "Color-check any science explanation with three quick markers: Claim = What is my answer? Evidence = What exact measurements did we observe? Reasoning = What science rule explains WHY that data proves my answer? If a paragraph only repeats the numbers a second time, it still lacks reasoning—step back and ask which bigger concept from class (friction, reflection, evaporation, density, or energy transfer) ties the evidence tightly to the claim.",
    transfer: {
      setting: "school garden frost-blanket report",
      prompt:
        "Garden club reports: 'Covering tomato beds with fabric protects soil warmth overnight. Covered soil stayed at 11 °C while uncovered soil dropped to 4 °C.' Which sentence adds accurate scientific reasoning to finish their report?",
      choices: [
        "Still air trapped under the cloth slows heat loss to night air, keeping soil warmer.",
        "Garden tomato vines usually ripen bright red fruit during sunny July and August weeks.",
        "The white fabric roll measured two meters wide and came from a local hardware shop.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Lab data on dropping identical coffee filters: 1 stacked filter fell in 2.4 s; 4 stacked filters fell in 1.1 s (same shape and width). Which complete CER paragraph links claim, evidence, and science reasoning accurately?",
      choices: [
        "Four nested filters dropped more quickly because heavy paper stacks feel nicer to release, and 1.1 s is less than 2.4 s.",
        "More filters fall sooner (1.1 s vs 2.4 s). Same width gives equal air drag, yet four filters have stronger downward gravity.",
        "One filter took 2.4 s and four took 1.1 s, proving room air vanishes underneath stacked coffee filters during classroom drops.",
      ],
      correct: 1,
      rubric: {
        what: "Construct and dissect a Claim-Evidence-Reasoning paragraph linking recorded data to a scientific principle",
        notYet: "Omits recorded data or science reasoning, or confuses the claim, evidence, and reasoning sections.",
        partly: "Includes a clear claim and accurate evidence, needing one prompt to supply the science principle connecting them.",
        yes: "Clearly articulates or identifies Claim, quantitative Evidence, and accurate scientific Reasoning linking the two.",
      },
    },
  },

  "aivo.science.5.model-unseen-process": {
    materials: "transparent terrarium water-cycle jars, particle-motion diagram boards, and numbered process-arrow chips",
    teach:
      "Many critical processes in nature happen out of sight—either too tiny to see with bare eyes (like invisible water-vapor molecules rising into air or sugar particles spreading through water) or too vast and slow to watch all at once (like water cycling between oceans, clouds, aquifers, and rivers). Scientists build labeled cycle and particle models to make these unseen processes visible, then trace a single drop or particle completely around the pathway step by step to check that no matter mysteriously vanishes or appears.",
    guided: {
      prompt:
        "In a labeled water-cycle model, follow one tiny parcel of water starting in a warm sunlit ocean. Which complete ordered path traces it all the way around back to the ocean?",
      choices: [
        "Ocean liquid sinks straight into high clouds -> freezes into solid granite rock -> melts into dry air",
        "Ocean liquid precipitates upward into outer space -> evaporates downward into buried sandstone layers",
        "Ocean water evaporates as vapor -> condenses into clouds -> falls as rain -> flows back as runoff",
      ],
      correct: 2,
      hint: "Trace each phase change and location in exact order: liquid -> invisible gas -> cloud droplets -> falling rain -> return flow.",
    },
    practice: {
      prompt:
        "You drop a spoonful of clear salt crystals into warm water and stir until you can no longer see any grains. Tasting a safe test drop shows it is salty throughout. Which unseen-process model best explains what happened?",
      choices: [
        "The solid salt crystals vanished from existence and left salty flavor behind by coincidence.",
        "Salt split into unseen tiny particles spread evenly among water particles inside the cup.",
        "Every white salt particle evaporated immediately upward into room air when stirring began.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Trace one complete path of water through Earth's unseen water cycle. Match each step in order to what happens to the water.",
      pairs: [
        ["Step 1: Evaporation from a sunlit lake", "Liquid water absorbs solar energy and rises as invisible gas (water vapor)"],
        ["Step 2: Condensation high in cool air", "Invisible water vapor cools and clusters into tiny visible liquid cloud droplets"],
        ["Step 3: Precipitation over mountain ridges", "Heavy cloud droplets or ice crystals fall downward under gravity as rain or snow"],
        ["Step 4: Runoff and groundwater infiltration", "Meltwater and rain travel over land and through porous soil back toward lakes and seas"],
      ],
    },
    check: {
      prompt:
        "Someone opens a bottle of peppermint extract in the front corner of a still classroom, and two minutes later students in the back row smell peppermint even though they see nothing moving through the air. Which unseen-process model explains this?",
      choices: [
        "Unseen mint particles evaporated and drifted through air particles to students' noses.",
        "Classroom sound vibrations carried tiny liquid peppermint droplets along the tile walls.",
        "The glass bottle lost mass because solid clear glass slowly changed into sweet mint gas.",
      ],
      correct: 0,
    },
    reteach:
      "When modeling something you cannot watch directly, pretend you are wearing 'microscope goggles' and following ONE tiny traveler from start to finish. Ask at every arrow: Where is my traveler now? What form is it in (solid, liquid, or invisible gas)? What pushed or changed it to the next step? Checking that every arrow connects cleanly—with no gaps or disappearing matter—makes an unseen process crystal clear.",
    transfer: {
      setting: "home bathroom mirror mist",
      prompt:
        "After a hot shower in a closed bathroom, clear air turns foggy and tiny water beads coat the cool glass mirror, eventually trickling down to the sink. Which ordered trace models this unseen process?",
      choices: [
        "The glass mirror leaks cold tap water out of the bathroom wall -> freezes -> turns to hot vapor",
        "Shower water evaporates as vapor -> cools and condenses on mirror -> beads drip down to sink",
        "Liquid water drops leap directly from the shower spray through solid glass without becoming gas",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A sealed glass terrarium sits by a sunny window with damp soil and ferns inside; no one waters it for a month, yet the plants stay green and drops form inside the lid every evening. Which traced cycle accurately models the unseen water pathway inside the jar?",
      choices: [
        "Fresh outdoor water seeps through sealed solid glass overnight and vanishes inside fern stems by noon.",
        "Damp soil moisture stays frozen inside the jar floor and never rises upward into the closed jar air.",
        "Soil/leaf water evaporates -> cools and condenses on lid -> drips back to soil -> roots absorb again.",
      ],
      correct: 2,
      rubric: {
        what: "Model an unseen natural process and accurately trace one complete ordered path through all steps",
        notYet: "Skips invisible steps, puts cycle steps out of order, or depicts matter disappearing instead of transforming and moving.",
        partly: "Labels key stages of an unseen process accurately, needing one prompt to trace one complete ordered loop without gaps.",
        yes: "Builds or selects a complete labeled model of an unseen process and traces one full continuous path in accurate order.",
      },
    },
  },

  "aivo.science.5.name-the-variables": {
    materials: "independent/dependent/constant variable sorting mats, color-coded lab highlighters, and experiment blueprints",
    teach:
      "Fifth-grade scientists use precise vocabulary to name the three parts of any controlled investigation. The independent variable is the ONE factor the experimenter purposefully changes (the cause). The dependent variable is the factor measured or observed to see the result (the effect). Constants (controlled variables) are all the other conditions held strictly identical across every trial so they cannot sneak in and distort the results.",
    guided: {
      prompt:
        "Investigation plan: 'How does the amount of baking soda (5 g, 10 g, 15 g) mixed into 50 mL of room-temperature vinegar inside identical bottles change the circumference of an attached balloon?' Which assignment names all three variable types accurately?",
      choices: [
        "Independent: baking soda mass; Dependent: balloon size; Constants: 50 mL vinegar, temperature, bottles",
        "Independent: balloon circumference; Dependent: baking soda mass; Constants: only classroom table color",
        "Independent: plastic bottle size; Dependent: liquid vinegar warmth; Constants: baking soda mass added",
      ],
      correct: 0,
      hint: "Independent = what YOU change on purpose (5 g, 10 g, 15 g); Dependent = what YOU measure as the outcome (balloon size).",
    },
    practice: {
      prompt:
        "A team tests how parachute canopy diameter (15 cm, 25 cm, 35 cm) affects drop time from a 4-meter stairwell, using identical plastic bag material, 30 cm strings, and a 20 g clay weight. Which factor is the DEPENDENT variable?",
      choices: [
        "The three tested parachute canopy widths of 15 cm, 25 cm, and 35 cm",
        "The 20 g clay payload mass and the fixed 4-meter stairwell drop height",
        "The measured drop time in seconds for each parachute to reach the floor",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Read this lab plan: 'A student tests whether water temperature (10 °C, 25 °C, 50 °C) changes how many seconds an effervescent tablet takes to finish fizzing inside 150 mL of water in identical glass beakers.' Sort each factor into its variable role.",
      pairs: [
        ["Water temperature set at 10 °C, 25 °C, and 50 °C", "Independent variable (changed)"],
        ["Time in seconds until the tablet finishes fizzing", "Dependent variable (measured)"],
        ["Volume of water held at 150 mL in every beaker", "Constant (kept the same)"],
        ["Using identical whole tablets from the same sealed pack", "Constant (kept the same)"],
      ],
    },
    check: {
      prompt:
        "In a magnet-ramp lab testing how ramp height (10 cm, 20 cm, 30 cm) changes a marble's rolling distance across the floor, why does holding the marble's mass and floor surface constant matter?",
      choices: [
        "Holding every constant condition identical cuts lab cleanup time in half after science class.",
        "Controlled constants matter mainly during plant growth tests and rarely apply to rolling marbles.",
        "If floor texture or marble mass varied, you could not isolate ramp height as the cause of distance.",
      ],
      correct: 2,
    },
    reteach:
      "Use the handy memory trick 'I Change -> Independent, Data Measured -> Dependent, Same Always -> Constants.' Put any lab question into an arrow: [Independent Variable] ---> affects ---> [Dependent Variable]. Everything else needed to run the lab—container size, starting mass, room temperature, release spot—goes into the Constants box, and every constant matters because letting it drift would confuse the cause and effect.",
    transfer: {
      setting: "home sourdough-bread oven test",
      prompt:
        "A baker tests how oven temperature (180 °C vs 210 °C) affects crust browning score after 25 minutes, using identical loaf weights, flour recipe, and baking pans. Which statement identifies the independent variable and explains why keeping loaf weight constant matters?",
      choices: [
        "Independent: crust browning score; holding loaf weight steady matters only when slicing bread.",
        "Independent: oven temperature; matching loaf weight keeps loaf size from distorting browning.",
        "Independent: steel baking pan brand; oven temperature stays constant throughout all 25 minutes.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A group investigates how the number of wire coils (10, 20, 30 turns) wrapped around an iron nail affects how many steel paper clips an electromagnet picks up, using the same fresh D-cell battery and same iron nail. Which breakdown accurately labels every variable and justifies a constant?",
      choices: [
        "Indep: coil count; Dep: clips lifted; Constant: same fresh battery so power drop does not skew lift.",
        "Indep: steel clips lifted; Dep: iron nail length; Constant: 10, 20, and 30 copper wire turns wrapped.",
        "Indep: D-cell battery brand; Dep: wire coil count; Constant: total steel paper clips lifted per run.",
      ],
      correct: 0,
      rubric: {
        what: "Identify independent, dependent, and constant variables in a planned investigation and explain why a constant matters",
        notYet: "Swaps independent and dependent variables or lists constants without explaining how they protect a fair cause-and-effect test.",
        partly: "Correctly names independent and dependent variables, needing one prompt to list constants and justify why one matters.",
        yes: "Accurately labels independent, dependent, and constant variables and clearly explains why holding a key constant matters.",
      },
    },
  },

  "ngss.5-ess1-2": {
    materials: "yardstick shadow-length logs, compass roses, daylight-hours graphs, and seasonal constellation wheels",
    teach:
      "Graphing sky observations over days and months reveals clockwork patterns caused by Earth's motions in space. Each day, Earth's rotation makes the Sun appear to cross the sky from east to west, causing shadows to start long pointing west in the morning, shrink shortest near solar noon, and stretch long pointing east by late afternoon. Over a full year, Earth's orbit around the Sun and tilted axis produce longer summer days, shorter winter days, and different constellations visible in the nighttime sky each season.",
    guided: {
      prompt:
        "Students in Ohio graphed a 1-meter vertical pole's shadow length across a sunny May day: 8:00 AM = 220 cm (west), 10:00 AM = 105 cm (northwest), 12:30 PM = 38 cm (north), 3:00 PM = 98 cm (northeast), 5:00 PM = 215 cm (east). What pattern does the graph reveal?",
      choices: [
        "Pole shadows keep the exact same 100 cm length all day while spinning unpredictably in circles.",
        "Shadows trace a U-shape—long at 8 AM and 5 PM, shortest at 12:30 PM—sweeping west to east.",
        "Pole shadows stretch to their maximum length right at solar noon when the Sun sits highest.",
      ],
      correct: 1,
      hint: "Trace the numbers from 220 cm down to 38 cm and back up to 215 cm, and note how the compass direction swings.",
    },
    practice: {
      prompt:
        "A star chart shows the constellation Orion shining high in the southern sky at 9:00 PM in January, yet invisible in the night sky in July while Scorpius shines brightly instead. What causes different constellations to appear in different seasons?",
      choices: [
        "As Earth orbits the Sun, Earth's night side faces opposite parts of space in January vs July.",
        "Distant winter stars migrate behind the Moon every summer before flying back in November.",
        "Earth pauses its daily spin during July so only warm summer constellations stay overhead.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each graphed or charted sky pattern to the Earth motion or timing pattern it reveals.",
      pairs: [
        ["Shadow length shrinks from 240 cm at 8:00 AM to 45 cm at noon, then grows to 235 cm at 4:00 PM", "Daily pattern caused by Earth rotating once every 24 hours"],
        ["Daylight hours graph peaks near 15 hours in June and dips near 9 hours in December (Northern Hemisphere)", "Yearly seasonal pattern as Earth orbits the Sun on its tilted axis"],
        ["Morning shadow points west while late-afternoon shadow points east", "Daily apparent east-to-west path of the Sun from Earth's rotation"],
        ["Orion appears in winter night skies while Cygnus dominates summer night skies", "Seasonal night-view shift as Earth orbits to opposite sides of the Sun"],
      ],
    },
    check: {
      prompt:
        "A daylight-hours line graph for Chicago plots: March = 12.0 hr, June = 15.2 hr, September = 12.1 hr, December = 9.1 hr. Based on this repeating seasonal pattern, what daylight length should you predict for the following June?",
      choices: [
        "About 15.2 hours, matching the repeating summer peak of the annual cycle",
        "About 6.0 hours, continuing downward steadily past December every year",
        "Exactly 24.0 hours of unbroken polar daylight across northern Illinois",
      ],
      correct: 0,
    },
    reteach:
      "Separate daily sky patterns from yearly sky patterns cleanly. DAILY patterns (every 24 hours) come from Earth spinning on its axis: day and night, plus shadows shortening toward noon and stretching west-to-east. YEARLY patterns (every 365 days) come from Earth orbiting the Sun: daylight length lengthening in summer and shrinking in winter, plus nighttime skies looking outward at different seasonal constellations. Graphing the numbers makes both cycles jump right off the page.",
    transfer: {
      setting: "schoolyard flagpole sundial check",
      prompt:
        "On a clear October morning at 8:30 AM, a flagpole's shadow measures 14 meters stretching west across the grass. Without moving the flagpole, how will its shadow look four hours later at 12:30 PM?",
      choices: [
        "Longer than 20 meters pointing straight west across the schoolyard grass",
        "Unchanged at 14 meters pointing directly south beneath the noon Sun",
        "Much shorter and swung toward the north as the Sun climbs higher",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A graph tracks shadow length every 2 hours on a clear equinox day: 8 AM = 180 cm, 10 AM = 90 cm, Noon = 55 cm, 2 PM = 92 cm, 4 PM = 185 cm. A second chart shows daylight lasting 14.5 hours in June and 9.5 hours in December. Which summary interprets both graphs accurately?",
      choices: [
        "Daily shadows reach their longest peak at noon while daylight stays locked at 12 hours all year.",
        "Shadows dip shortest at noon as Earth rotates; daylight shifts 5 hours seasonally as Earth orbits.",
        "Earth completes one full orbit around the Sun every 24 hours, driving both noon shadows and June.",
      ],
      correct: 1,
      rubric: {
        what: "Graph and interpret data showing daily shadow/day-night patterns and seasonal daylight or constellation patterns",
        notYet: "Reverses noon and morning shadow trends or confuses daily rotation patterns with annual orbital patterns.",
        partly: "Reads a daily shadow graph or seasonal chart accurately, needing one prompt to describe both daily and seasonal patterns.",
        yes: "Accurately interprets graphed daily shadow patterns and seasonal daylight or constellation cycles using Earth's motions.",
      },
    },
  },

  "ngss.5-ess2-1": {
    materials: "four-sphere Earth system cards (geosphere, hydrosphere, atmosphere, biosphere) and interaction-loop boards",
    teach:
      "Earth functions as four tightly connected systems—called spheres—that constantly exchange matter and energy. The geosphere includes all solid rock, soil, mountains, and landforms; the hydrosphere includes all liquid and frozen water on Earth; the atmosphere is the envelope of air, wind, and weather gases; and the biosphere encompasses every living organism from redwood forests to tiny ocean plankton. Modeling how two spheres interact—like river water carving canyon rock or tree roots anchoring hillside soil—shows how a change in one sphere ripples directly into another.",
    guided: {
      prompt:
        "A rushing mountain river wears away granite boulders over thousands of years and carries sandy sediment downstream to build a delta. Which two Earth spheres are directly interacting in this model?",
      choices: [
        "Biosphere (forest mammals) and atmosphere (high mountain breezes)",
        "Hydrosphere (flowing river water) and geosphere (rock and sandy sediment)",
        "Atmosphere and biosphere solely, because neither water nor rock changes",
      ],
      correct: 1,
      hint: "Identify which sphere holds flowing river water (hydro = water) and which sphere holds rock and sand (geo = Earth/rock).",
    },
    practice: {
      prompt:
        "During a summer afternoon, dense Amazon rainforest trees pull water through their roots and release massive plumes of invisible water vapor from their leaves into the air, fueling afternoon rain clouds. Which sphere labels accurately model this interaction?",
      choices: [
        "Geosphere bedrock dissolving straight into the biosphere with zero air involved",
        "Hydrosphere mountain glaciers grinding directly against active geosphere volcanoes",
        "Biosphere (trees) moving hydrosphere water into the atmosphere as vapor and clouds",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Label each real-world Earth interaction with the exact pair of Earth spheres shown interacting.",
      pairs: [
        ["Ocean waves pounding and reshaping a rocky coastal cliff", "Hydrosphere interacting with Geosphere"],
        ["Steady desert winds blowing sand dunes across a valley", "Atmosphere interacting with Geosphere"],
        ["Volcanic eruption pumping ash clouds and gases high into the sky", "Geosphere interacting with Atmosphere"],
        ["Beaver dams flooding a meadow and turning it into a pond", "Biosphere interacting with Hydrosphere"],
      ],
    },
    check: {
      prompt:
        "A student models a rain shadow: moist ocean air rises up a tall coastal mountain range, cools, drops heavy rain on the ocean-facing slope where lush conifers grow, and leaves dry desert air behind the peaks. Which statement accurately tags all four spheres present in this single model?",
      choices: [
        "Geosphere = conifers; Biosphere = mountain rock; Hydrosphere = dry air; Atmosphere = rain",
        "Atmosphere = rocky peaks; Geosphere = ocean air; Hydrosphere = conifer roots; Biosphere = rain clouds",
        "Atmosphere = moving air; Geosphere = mountain range; Hydrosphere = ocean and rain; Biosphere = lush conifer forest",
      ],
      correct: 2,
    },
    reteach:
      "Break the four sphere roots down so you never mix them up: GEO = ground and rock; HYDRO = water and ice; ATMO = air and gases; BIO = living things. Whenever you model an event—like a wildfire, a hurricane, or coral building a reef—circle the two main actors, tag each with its sphere name, and draw an arrow telling exactly HOW the first sphere changes the second sphere.",
    transfer: {
      setting: "neighborhood park stream bank",
      prompt:
        "After volunteers plant willow shrubs along a muddy creek bank, tangled willow roots lock the soil tightly in place so spring floods no longer wash mud into the creek. Which sphere interaction did the volunteers strengthen?",
      choices: [
        "Biosphere (willow roots) anchoring geosphere (bank soil) against hydrosphere floods",
        "Atmosphere winter winds freezing geosphere creek mud into solid granite boulders",
        "Hydrosphere spring floods converting living willow roots into dry volcanic ash",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A labeled diagram shows cold winter winds blowing across the warm, unfrozen Great Lakes, picking up water vapor and dropping heavy lake-effect snowstorms onto lakeside towns and snowy hills. Which sphere explanation matches this model?",
      choices: [
        "The living biosphere freezes lake water into rocky hills without involving moving air.",
        "Atmosphere wind draws hydrosphere lake moisture and drops snow onto geosphere land.",
        "Only the solid geosphere participates because heavy snow settles on neighborhood streets.",
      ],
      correct: 1,
      rubric: {
        what: "Model a concrete interaction among Earth's geosphere, hydrosphere, atmosphere, and biosphere and label each sphere accurately",
        notYet: "Mislabels one or more Earth spheres or lists spheres separately without describing how one affects another.",
        partly: "Labels the Earth spheres accurately in an example, needing one prompt to describe how one sphere changes the other.",
        yes: "Accurately labels the geosphere, hydrosphere, atmosphere, or biosphere in a model and clearly explains their cause-and-effect interaction.",
      },
    },
  },

  "ngss.5-ess2-2": {
    materials: "1,000 mL demonstration beakers, eyedroppers, 100-square water-budget grids, and Earth-reservoir graphs",
    teach:
      "From space Earth looks like a blue water planet, yet graphing where all that water actually sits reveals a striking reality. Roughly 97% of all water on Earth is salty ocean water unusable for drinking or most crops without costly desalination. Only about 3% of Earth's water is fresh water—and roughly two-thirds of that fresh water (about 2% of Earth's total) is locked up as solid ice in glaciers and polar ice caps. That leaves only about 1% as liquid fresh water—mostly underground in aquifers, with surface lakes and rivers holding well under 1% (a tiny fraction) of Earth's total water.",
    guided: {
      prompt:
        "A class models all of Earth's water on a 100-square grid (each square = 1%). How should students shade the grid to match Earth's real water budget?",
      choices: [
        "50 squares salty oceans, 25 squares surface rivers and lakes, and 25 squares frozen ice",
        "60 squares liquid freshwater lakes and rivers, 30 squares salt oceans, and 10 squares ice",
        "97 squares salt ocean, ~2 squares frozen ice caps, and ~1 square liquid fresh water total",
      ],
      correct: 2,
      hint: "Remember: nearly all of Earth's water (97 out of 100 squares) is salty ocean water, leaving only 3 squares total for all fresh water.",
    },
    practice: {
      prompt:
        "A bar graph compares Earth's reservoirs out of 1,000 mL representing all planetary water: Oceans = 970 mL; Glaciers & Ice Caps = 21 mL; Groundwater = 8.5 mL; Surface Lakes, Rivers & Soil Moisture = 0.5 mL. What claim does this graph strongly support?",
      choices: [
        "Only a tiny share (0.5 of 1,000 mL) is liquid surface lakes/rivers, making conservation vital.",
        "Freshwater surface lakes and rivers hold nearly half of Earth's total water supply by volume.",
        "Underground aquifers hold significantly more total water than all of Earth's oceans combined.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Order Earth's water reservoirs from largest share to smallest share by matching each reservoir to its rank and description.",
      pairs: [
        ["Oceans (~97% of total water)", "Largest reservoir: salty water covering most of Earth's surface"],
        ["Glaciers and polar ice caps (~2% of total water)", "Second largest: frozen fresh water locked in ice sheets"],
        ["Underground aquifers / groundwater (~0.8%–1% of total water)", "Third largest: liquid fresh water stored in underground rock pores"],
        ["Freshwater lakes, rivers, and streams (less than 0.1% of total water)", "Smallest major liquid reservoir: accessible surface fresh water"],
      ],
    },
    check: {
      prompt:
        "Looking at a pie graph of ONLY Earth's fresh water (ignoring oceans), which reservoir holds the largest portion of Earth's fresh water?",
      choices: [
        "City water towers and backyard swimming pools",
        "Glaciers and polar ice caps (frozen fresh water)",
        "Rivers flowing into oceans",
      ],
      correct: 1,
    },
    reteach:
      "Picture a full 1-liter (1,000 mL) jug holding every drop of water on Earth. Pour 970 mL into the salty Ocean bowl—you cannot drink it. Take the remaining 30 mL of fresh water: freeze 20 mL into a solid Ice Cap cube, tuck about 9 mL deep underground as Groundwater, and use an eyedropper to put just a few tiny drops (~1 mL or less) into the Surface Lakes & Rivers dish. Seeing those few drops explains instantly why fresh liquid water is so precious.",
    transfer: {
      setting: "town water-conservation poster",
      prompt:
        "A neighbor asks why the town cares about fixing leaky pipes when oceans cover 71% of Earth's surface. Which graph-based explanation answers accurately?",
      choices: [
        "Earth's salty oceans are mostly empty caves beneath the top meter of wind-blown waves.",
        "Municipal drinking pipes pump raw salty seawater straight into residential kitchen taps.",
        "About 97% of water is salty and 2% is frozen ice, leaving under 1% as liquid fresh water.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A proportional water-budget chart lists: Saltwater Oceans 97.2%, Glaciers/Ice 2.1%, Groundwater 0.6%, Freshwater Lakes & Rivers 0.02%, Atmosphere/Soil ~0.08%. Which statement uses this chart accurately?",
      choices: [
        "97.2% of Earth's water is salty, 2.1% is frozen ice, and liquid lakes/rivers are only 0.02%.",
        "Freshwater lakes and rivers hold 2.1% of Earth's water while polar glaciers hold only 0.02%.",
        "Salty global oceans and underground freshwater aquifers hold roughly equal shares of water.",
      ],
      correct: 0,
      rubric: {
        what: "Graph or model Earth's salt and fresh water distribution and use it as evidence of scarce accessible liquid fresh water",
        notYet: "Overestimates the share of liquid fresh water or reverses the relative sizes of oceans, ice caps, and rivers.",
        partly: "Accurately identifies oceans as the largest reservoir, needing one prompt to distinguish frozen fresh water from scarce liquid fresh water.",
        yes: "Uses proportional graphs or models accurately to show 97% salt water, ~2% frozen ice, and <1% liquid fresh water.",
      },
    },
  },

  "ngss.5-ess3-1": {
    materials: "community conservation case-study briefs, watershed protection articles, and source-citation charts",
    teach:
      "Across the world, real communities put science ideas directly to work protecting local soil, water, air, and wildlife habitats. For example, farming towns plant wide strips of deep-rooted native grass along creek edges (riparian buffers) because ecological research shows roots trap fertilizer runoff before it causes algae blooms downstream. Coastal cities rebuild oyster reefs because biologists documented that a single adult oyster filters tens of gallons of murky bay water daily. Researching credible sources lets us explain HOW a community practice protects a specific resource and cite where the evidence came from.",
    guided: {
      prompt:
        "According to a Chesapeake Bay Foundation report, towns along the bay are restoring crushed-shell oyster reefs and planting marsh grasses along shorelines. How does this science-based practice protect Earth's resources?",
      choices: [
        "Filter-feeding oysters clear excess algae and sediment while marsh roots stop erosion.",
        "Crushed oyster shells dissolve into extra salt that evaporates coastal rivers away.",
        "Thick shoreline marsh grasses block sunlight so bay fish stay away from nearby towns.",
      ],
      correct: 0,
      hint: "Connect the biology of oysters (filter feeding) and marsh roots (anchoring soil) to water quality and shoreline protection.",
    },
    practice: {
      prompt:
        "A city Public Works fact sheet reports that starting curbside food-scrap composting diverted 14,000 tons of organic waste from landfills last year, turning it into nutrient-rich soil for community parks and reducing landfill methane gas. Which summary reports the practice and cites the source accurately?",
      choices: [
        "Curbside food composting destroys topsoil minerals and adds extra garbage to town landfills.",
        "Neighborhood residents guessed that city parks prefer shredded plastic bags over compost.",
        "Per Public Works, composting cut landfill methane and recycled 14,000 tons into park soil.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each real community conservation program to the Earth resource it primarily protects using science ideas.",
      pairs: [
        ["Planting rain gardens and permeable gravel alleys beside city streets", "Protects local waterways by filtering stormwater runoff before it enters rivers"],
        ["Installing solar arrays and smart LED streetlights across school campuses", "Protects air quality and cuts fossil-fuel use by shifting to renewable energy"],
        ["Creating pesticide-free native wildflower corridors along city power lines", "Protects biodiversity and native bee and butterfly pollinator populations"],
        ["Rotating crops and leaving winter cover crops on plowed farm fields", "Protects topsoil from wind and rain erosion while replenishing nutrients"],
      ],
    },
    check: {
      prompt:
        "A student researches how her town's watershed district prevents muddy construction runoff from entering Trout Creek. Which pair shows BOTH a science-based explanation AND proper source citation?",
      choices: [
        "I personally believe cloth silt fences look neat and every homeowner should buy a roll.",
        "Per the Watershed Guide, silt fences slow runoff so dirt settles before hitting the creek.",
        "Cloth silt fences freeze muddy rainwater solid so work trucks stay spotless on dirt roads.",
      ],
      correct: 1,
    },
    reteach:
      "When reporting on community Earth-protection practices, include four clean pieces: (1) WHO—which community or town acted; (2) WHAT—the specific practice (watershed buffers, recycling, solar microgrid, composting); (3) SCIENCE HOW—the scientific mechanism showing how it guards air, water, soil, or living things; and (4) SOURCE—the article, agency sheet, or museum report where you gathered the facts.",
    transfer: {
      setting: "school green-team proposal",
      prompt:
        "Using an Environmental Protection Agency (EPA) school-waste guide showing that aluminum recycling uses 95% less energy than making new aluminum from mined ore, your school sets up clearly labeled aluminum-can bins in the cafeteria. Which argument cites the science accurately?",
      choices: [
        "Per the EPA guide, recycling cans saves 95% of ore-smelting energy, protecting air and land.",
        "Empty aluminum drink cans regrow naturally on orchard trees if tossed into landfill trash.",
        "Melting recycled aluminum cans demands 95% more electricity than mining fresh bauxite ore.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "From two provided sources—a State Forestry Bulletin and a City Water Report—you learn that planting 2,000 street trees lowered neighborhood summer asphalt temperatures by 3 °C, captured 18 million liters of stormwater through roots and canopies, and sheltered urban songbirds. Which report accurately synthesizes these sources?",
      choices: [
        "Urban street trees heated neighborhood asphalt by 3 °C and drained municipal water pipes.",
        "Per both reports, 2,000 trees cooled streets 3 °C, cut runoff 18M L, and sheltered birds.",
        "Both agencies showed maple and oak trees grow only in wild forests and never aid cities.",
      ],
      correct: 1,
      rubric: {
        what: "Research and report how communities apply science ideas to protect Earth's resources while citing sources used",
        notYet: "Describes a vague slogan without explaining the science mechanism protecting a resource or citing any source.",
        partly: "Explains how a community program protects a resource, needing one prompt to cite the source or clarify the science mechanism.",
        yes: "Accurately explains how a community practice applies science to protect land, water, air, or ecosystems and cites provided sources.",
      },
    },
  },

  "ngss.5-ls1-1": {
    materials: "hydroponic bean-jar stations, potted-plant vs soil-mass balance tables, and photosynthesis matter diagrams",
    teach:
      "Most people first assume a towering oak tree built its heavy wooden trunk by eating soil through its roots—yet careful mass experiments prove otherwise! In a classic investigation, a willow sapling gained 74 kilograms over five years while the dry soil in its tub lost less than 60 grams (0.06 kg). Modern hydroponic farms even grow full heads of lettuce in plain water plus a tiny pinch of dissolved minerals with zero soil at all. Plants build the vast majority of their new matter from carbon dioxide gas taken in from the AIR and liquid WATER pulled up by roots, using sunlight as the ENERGY (not weight) to combine them.",
    guided: {
      prompt:
        "A fifth-grade class grows a bean plant in a sealed-bottom pot for 6 weeks, adding only pure water. Start: dry soil mass = 500 g, seedling mass = 4 g. End: dry soil mass = 499 g, full plant mass = 62 g. What does this data prove about where the plant's 58 g of new body mass came from?",
      choices: [
        "The growing bean plant consumed 58 g of solid soil particles directly through its roots.",
        "Window sunlight converted directly into 58 g of solid green plant mass inside the leaves.",
        "Since soil lost just 1 g while the plant gained 58 g, its matter came from air and water.",
      ],
      correct: 2,
      hint: "Compare how much mass the plant gained (+58 g) with how little mass the soil lost (-1 g).",
    },
    practice: {
      prompt:
        "A classmate challenges you: 'Doesn't a pumpkin vine get all its heavy material straight out of garden dirt?' Which recorded observation best answers that challenge?",
      choices: [
        "Rich garden dirt looks dark brown whereas thick pumpkin vines look bright spring green.",
        "Hydroponic crops and pot-mass tests show huge growth with little or no soil loss—matter comes from air and water.",
        "Autumn pumpkins grow several kilograms heavy because farmers pack wet mud inside their shells.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each item involved in plant growth by its exact scientific role in building a plant.",
      pairs: [
        ["Carbon dioxide gas entering tiny pores in leaves", "Major source of plant MATTER (mass)"],
        ["Liquid water absorbed through root hairs", "Major source of plant MATTER (mass)"],
        ["Sunlight shining onto green chlorophyll", "Source of ENERGY powering food-making (not matter)"],
        ["Soil holding roots upright and supplying trace minerals", "Physical support and tiny trace nutrients (not main mass)"],
      ],
    },
    check: {
      prompt:
        "A student sprouts 10 radish seeds on a damp folded paper towel inside a clear dish (zero soil) and waters them daily. After 12 days, the dry mass of the leafy sprouts is triple the original dry seed mass. Where did that extra solid plant material come from?",
      choices: [
        "Chiefly from carbon dioxide gas in air and water added to the towel",
        "From microscopic hidden soil grains clinging inside the clear dish lid",
        "From solid mass beamed directly downward by classroom ceiling lamps",
      ],
      correct: 0,
    },
    reteach:
      "Keep MATTER and ENERGY cleanly separated when thinking about plants. Ask: 'What physical stuff has mass that enters the plant?' Two huge inputs: invisible carbon dioxide gas from the air and liquid water from the roots—together they supply nearly all of a plant's mass. Sunlight is energy (like electricity running a mixer—it powers the recipe without adding grams to the bowl), and soil mainly anchors roots and lends a tiny pinch of minerals.",
    transfer: {
      setting: "greenhouse hydroponic basil tower",
      prompt:
        "At a local urban farm, lush basil plants grow in vertical water tubes with zero soil, bathed in circulating water, fresh indoor air, and grow lights. A visitor wonders how thick woody basil stems form with no dirt. What explanation fits?",
      choices: [
        "The white plastic irrigation pipes slowly dissolve into thick basil stems over three weeks.",
        "Basil builds matter from air carbon dioxide and water—powered by light—without needing soil.",
        "Overhead purple LED grow lights beam tiny solid green atoms straight onto the basil leaves.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Table from a 10-week potted-tomato investigation: Starting plant dry mass = 5 g, Ending plant dry mass = 125 g (+120 g gain); Starting dry soil mass = 2,000 g, Ending dry soil mass = 1,998 g (-2 g loss). Which argument answers 'didn't the plant come from the soil?' accurately?",
      choices: [
        "Yes: losing 2 g of soil proves every gram of the 120 g tomato plant came straight from dirt.",
        "No: the entire 120 g gain came from heavy sunlight rays soaking into the wet potting tray.",
        "No: soil lost just 2 g while the plant gained 120 g, showing matter came from air and water.",
      ],
      correct: 2,
      rubric: {
        what: "Argue from balance or hydroponic evidence that plants acquire their matter chiefly from air and water rather than soil",
        notYet: "Claims soil or sunlight supplies the bulk of plant mass without using recorded weight or hydroponic evidence.",
        partly: "States that plants use air and water, needing one prompt to cite quantitative soil-vs-plant mass evidence answering the soil misconception.",
        yes: "Cites recorded mass-change or hydroponic evidence to prove plant matter comes chiefly from air and water while distinguishing sunlight as energy.",
      },
    },
  },

  "ngss.5-ls2-1": {
    materials: "ecosystem food-web cards (producers, consumers, decomposers, air, water, soil) and matter-cycle yarn arrows",
    teach:
      "Inside every healthy ecosystem, matter never piles up endlessly as dead waste and never vanishes into nothing—it cycles continuously among plants, animals, decomposers, and the nonliving environment. Plants (producers) take matter from air, water, and soil to build leaves and seeds. Animals (consumers) eat plants or other animals to build their bodies. When leaves drop or organisms die, decomposers—fungi, bacteria, and earthworms—break that dead matter back down into soil minerals, water, and carbon dioxide gas, returning the exact building blocks that new plants absorb all over again.",
    guided: {
      prompt:
        "A fallen maple log decays over three years on a forest floor covered with bracket fungi, beetles, and soil bacteria until rich dark humus remains and young ferns sprout right beside it. Which arrow sequence accurately traces matter through this model?",
      choices: [
        "Dead log -> decomposers (fungi/bacteria) -> soil and air -> absorbed by sprouting ferns",
        "Dead log -> vanishes completely into empty air -> young ferns make atoms out of nothing",
        "Young ferns -> eat woodland soil bacteria -> transform straight back into fallen logs",
      ],
      correct: 0,
      hint: "Follow the matter from the dead wood through the decomposers back into soil/air, then into new living plants.",
    },
    practice: {
      prompt:
        "In a prairie food-web model containing clover, grasshoppers, meadowlarks, hawks, soil bacteria, air, water, and soil, what would happen to matter cycling if ALL decomposers (fungi and bacteria) suddenly vanished?",
      choices: [
        "Prairie clover would grow twice as tall because dry dead leaves would pile much higher.",
        "Soaring red-tailed hawks would start eating rocks and air to replace lost grasshoppers.",
        "Dead matter would pile up unbroken, blocking nutrient return to soil and starving plants.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each group in a woodland matter-cycle model to its role moving matter through the ecosystem.",
      pairs: [
        ["Oak trees and wild berries (Producers)", "Take in matter from air, water, and soil to build living plant tissue"],
        ["Cottontail rabbits and caterpillars (Primary consumers)", "Take in plant matter as food to build animal bodies and release gases"],
        ["Red foxes and owls (Secondary consumers)", "Obtain matter by eating other animals in the food web"],
        ["Mushrooms, mold, and soil bacteria (Decomposers)", "Break down dead organisms and wastes back into soil minerals and air gases"],
      ],
    },
    check: {
      prompt:
        "In a pond food-web diagram, arrows show the direction MATTER moves (from what is eaten/broken down toward what takes it in). Which arrow chain is drawn in the scientifically accurate direction?",
      choices: [
        "Heron -> perch -> water beetle -> green algae -> pond air, water, and dissolved minerals",
        "Soil decomposers -> dead yellow perch -> live pond heron -> floating green pond algae",
        "Pond air/water/minerals -> algae -> beetle -> perch -> decomposers -> pond air/water/minerals",
      ],
      correct: 2,
    },
    reteach:
      "Picture a food web as a giant closed recycling loop rather than a dead-end street. Producers pull matter IN from air, water, and soil. Consumers pass that matter ALONG when they eat plants or prey. Decomposers—the cleanup crew of mushrooms, bacteria, and worms—close the circle by returning matter from dead leaves, logs, and animals BACK to soil, air, and water so producers can reuse it. Check every model for those return arrows!",
    transfer: {
      setting: "schoolyard autumn compost bin",
      prompt:
        "Students layer fallen autumn leaves and apple cores into an outdoor compost bin; by spring, worms, fungi, and bacteria have turned the scraps into crumbly dark compost that students mix into tomato beds. How does this bin model matter cycling?",
      choices: [
        "The dry autumn leaves and apple cores vanished permanently into zero remaining grams.",
        "Decomposers broke dead scraps into soil nutrients and gases, cycling matter to tomatoes.",
        "Summer tomato plants donated nutrients backward into apple cores before autumn arrived.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student's meadow model draws arrows: Air & Water -> Grass -> Mouse -> Owl. Which missing link must be added to complete how matter moves from the dead owl back into the meadow environment?",
      choices: [
        "Add Dead Owl -> Decomposers -> Soil, Air, and Water -> Grass to close the matter loop.",
        "Add an arrow from Owl straight into the Sun so animal matter transforms back into soil.",
        "Remove Air & Water completely because meadow grass draws matter strictly from live owls.",
      ],
      correct: 0,
      rubric: {
        what: "Model how matter cycles among plants, animals, decomposers, and the nonliving environment (air, water, soil)",
        notYet: "Draws a one-way chain without decomposers or reverses matter arrows so they point away from consumers and decomposers.",
        partly: "Builds a producer-to-consumer web accurately, needing one prompt to trace dead matter through decomposers back into soil, air, and water.",
        yes: "Models a complete closed matter cycle linking producers, consumers, decomposers, and air/water/soil with accurate arrow directions.",
      },
    },
  },

  "ngss.5-ps1-2": {
    materials: "digital gram scales (0.1 g precision), sealed zipper bags, ice cubes, sugar, vinegar, baking soda, and before/after weight graphs",
    teach:
      "Whether matter melts, freezes, dissolves out of sight, or even reacts to form fizzing gas inside a sealed container, the total weight of all the matter stays exactly the same—a fundamental rule called conservation of matter. Suppose you weigh 150 g of water, 20 g of sugar, and a 15 g cup for a total of 185 g. Even after you stir until every sugar crystal disappears into clear liquid, the digital scale still reads 185 g because every sugar particle is still inside the cup. Weight only appears to drop if a gas escapes out of an unsealed container.",
    guided: {
      prompt:
        "A sealed glass jar weighs 25 g empty. A student puts 85 g of solid ice cubes inside, screws the lid tight, and records a total starting weight of 110 g. After sitting in a warm room until all ice melts into liquid water, what will the sealed jar weigh?",
      choices: [
        "95 g, because cold liquid water always weighs fewer grams than solid ice cubes",
        "110 g, because melting changes state without adding or removing any jar matter",
        "130 g, because water expands when warmed and gains extra grams inside the jar",
      ],
      correct: 1,
      hint: "No matter entered or escaped the tightly sealed jar—only the ice's state changed from solid to liquid.",
    },
    practice: {
      prompt:
        "Nadia pours 120 g of cold milk and 30 g of chocolate syrup into a 40 g lidded shaker cup (total before mixing = 190 g) and shakes vigorously until completely blended. What bar height belongs on her 'After Mixing' graph?",
      choices: [
        "190 g, equal to the exact total weight before mixing",
        "160 g, because the syrup dissolved into the milk",
        "220 g, because shaking adds liquid weight to the cup",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Each change happens inside a tightly sealed container on a digital scale. Sort each predicted before-and-after total weight comparison into Weight stays identical (conserved) or Apparent scale drop only if unsealed.",
      pairs: [
        ["50 g ice cube melting into liquid water inside a sealed bottle (starts 80 g -> ends 80 g)", "Weight stays identical (conserved)"],
        ["15 g salt dissolving completely in 100 g water inside a capped jar (starts 145 g -> ends 145 g)", "Weight stays identical (conserved)"],
        ["Baking soda fizzing with vinegar inside a tightly zipped bag that inflates (starts 90 g -> ends 90 g)", "Weight stays identical (conserved)"],
        ["Baking soda fizzing with vinegar in an OPEN cup where gas bubbles escape into the room", "Apparent scale drop only if unsealed"],
      ],
    },
    check: {
      prompt:
        "A team seals 60 g of vinegar and 10 g of baking soda inside a 20 g zipper bag (total = 90 g), then tips the soda into the vinegar without opening the seal. The mixture fizzes vigorously and puffs the bag full of gas. What will the scale read now?",
      choices: [
        "90 g, because all newly formed gas stayed sealed inside so total matter was conserved",
        "70 g, because invisible fizzing gas weighs zero grams inside zipped plastic bags",
        "110 g, because puffing out a sealed plastic bag generates 20 g of brand-new matter",
      ],
      correct: 0,
    },
    reteach:
      "Remember the Closed-Container Conservation Rule: Before Weight = After Weight, ALWAYS—no matter whether you freeze, melt, crush, dissolve, or mix! If a number looks smaller after an experiment, check the lid immediately: an invisible gas (like water vapor or carbon dioxide bubbles) floated out into the room. Close the seal to trap every particle, and your before-and-after graph bars will always match to the exact gram.",
    transfer: {
      setting: "home kitchen baking prep",
      prompt:
        "At home, Carlos places 200 g of solid butter and 100 g of chocolate chips into a covered 150 g microwave-safe bowl (total 450 g) and gently melts them into a smooth liquid glaze with the lid kept tight. What should the kitchen scale read right after melting?",
      choices: [
        "300 g, because microwaving butter deletes the 150 g weight of the covered glass bowl",
        "400 g, because solid butter sticks lose 50 g of matter as soon as they turn runny",
        "450 g, because melting in a covered bowl conserves the full 200 + 100 + 150 g mass",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student weighs a capped bottle containing 95 g of water and 15 g of dry salt resting in a dry cap pouch (bottle + contents = 145 g). After shaking until every salt grain vanishes into clear saltwater, the scale reads 145 g. Which statement explains the before-and-after graph accurately?",
      choices: [
        "The white salt grains disappeared totally while the water randomly gained 15 g of mass.",
        "Total weight stayed 145 g because dissolved salt particles remain inside the closed bottle.",
        "If frozen solid, the closed 145 g saltwater bottle will suddenly climb to 160 g on the scale.",
      ],
      correct: 1,
      rubric: {
        what: "Use before-and-after weight measurements and graphs to show total weight is conserved across heating, cooling, and mixing",
        notYet: "Predicts total weight drops during dissolving or melting in a closed container, or predicts weight increases upon freezing or inflating.",
        partly: "Predicts equal before-and-after weight for one change, needing one prompt to explain conservation in terms of particles kept inside the system.",
        yes: "Accurately calculates and graphs conserved total weight across state changes and mixing and explains why closed-system weight stays constant.",
      },
    },
  },

  "ngss.5-ps1-3": {
    materials: "mystery powder trays (salt, baking soda, cornstarch, fine sand), metal strips (iron, copper, aluminum), bar magnets, conductivity testers, and vinegar droppers",
    teach:
      "Every pure material has a distinctive fingerprint of observable and measurable properties—such as color, hardness, reflectivity (luster), electrical conductivity, magnetic attraction, solubility in water, and reaction with vinegar. Because two different substances can easily share ONE property (both table salt and baking soda are white powders), scientists test at least TWO or three properties and compare the results against a reference table to identify an unknown material reliably.",
    guided: {
      prompt:
        "Reference table of three shiny metal strips: Iron = silver-gray, conducts electricity, attracted to a magnet; Aluminum = silver-gray, conducts electricity, NOT magnetic; Copper = reddish-brown, conducts electricity, NOT magnetic. Unknown Strip X is silver-gray, lights a conductivity bulb, and does NOT stick to a magnet. Which material is Strip X?",
      choices: [
        "Iron, because iron strips are shiny silver-gray and conduct electricity in circuits",
        "Aluminum, because silver-gray, conductive, and non-magnetic matches only aluminum",
        "Copper, because copper strips do not stick to bar magnets and conduct electricity",
      ],
      correct: 1,
      hint: "Check ALL three properties together—silver-gray eliminates copper, and non-magnetic eliminates iron.",
    },
    practice: {
      prompt:
        "Mystery Powder Reference Table: Salt = crystalline grains, dissolves completely in water, no fizz in vinegar; Baking Soda = fine powder, dissolves in water, fizzes strongly in vinegar; Cornstarch = silky powder, stays cloudy/does not dissolve cleanly, no fizz; Fine Sand = gritty grains, sinks without dissolving, no fizz. Unknown Powder Q dissolves completely in water AND fizzes briskly when vinegar is added. What is Powder Q?",
      choices: [
        "Fine sand, because clear liquid vinegar always causes heavy sand grains to sink cleanly",
        "Table salt, because crystalline table salt dissolves completely inside warm tap water",
        "Baking soda, because dissolving in water plus brisk vinegar fizz matches only baking soda",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each laboratory property test to the measurable property it checks on an unknown sample.",
      pairs: [
        ["Stirring 5 g of powder into 50 mL of warm water to see if it disappears evenly", "Solubility in water"],
        ["Scratching a mineral with a fingernail, copper penny, and steel nail", "Hardness"],
        ["Touching two wires from a battery-and-bulb tester onto opposite ends of a bar", "Electrical conductivity"],
        ["Bringing a strong bar magnet close to a sample to check for pull", "Response to a magnet (magnetism)"],
      ],
    },
    check: {
      prompt:
        "A student looks at Unknown White Powder Z and says, 'It is white and powdery, so it must be sugar!' Why is a single property not enough to identify Powder Z safely or accurately?",
      choices: [
        "Fine white kitchen powders cannot be weighed accurately on classroom digital gram scales.",
        "Granulated white sugar actually looks dark chocolate brown whenever inspected under lenses.",
        "Many powders—salt, baking soda, flour, sugar—are white, so two or more tests are needed.",
      ],
      correct: 2,
    },
    reteach:
      "Identifying a mystery material works just like a game of 'Guess Who?' with lab tools. Never guess after just one clue like color! Run two or three clean tests—such as solubility in water, magnetic pull, hardness scratch, or conductivity—and cross off every known substance in your reference table that disagrees with even one result. The single material matching EVERY recorded property is your winner.",
    transfer: {
      setting: "community recycling sorting line",
      prompt:
        "A recycling center receives a mixed bin of crushed silver-colored soda cans (aluminum) and soup cans (tin-coated steel). Both are silver-gray and shiny. Which measurable property separates them cleanly without reading labels?",
      choices: [
        "Magnetism: an overhead magnet pulls out steel soup cans and leaves aluminum cans behind.",
        "Color sorting: crushed tin-coated steel soup cans always turn bright crimson red indoors.",
        "Water solubility: thin aluminum soda cans dissolve completely when washed in warm water.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Mineral Reference Table: Quartz = glassy luster, scratches steel nail (hard), no fizz in vinegar; Calcite = pearly luster, scratched by steel nail (softer), fizzes in vinegar; Pyrite = metallic brassy yellow, scratches glass, no fizz. Unknown Rock M is glassy clear, scratches a steel nail cleanly, and shows zero fizz with vinegar. Which identification cites two recorded properties accurately?",
      choices: [
        "Rock M is calcite because calcite crystals are always transparent and scratch steel nails.",
        "Rock M is quartz: glassy luster, scratching steel, and no vinegar fizz match only quartz.",
        "Rock M is pyrite because metallic pyrite never fizzes when drops of vinegar are tested.",
      ],
      correct: 1,
      rubric: {
        what: "Observe and measure multiple properties to identify unknown materials against reference data",
        notYet: "Guesses a material's identity from a single shared property like color or contradicts recorded property tests.",
        partly: "Identifies the mystery material accurately, needing one prompt to cite at least two recorded properties ruling out alternatives.",
        yes: "Accurately identifies unknown materials by citing at least two measured properties matching reference data.",
      },
    },
  },

  "ngss.5-ps1-4": {
    materials: "mixing cups, thermometers, baking soda, vinegar, calcium chloride, steel wool, sand, sugar, and evidence sorting charts",
    teach:
      "When you mix two substances together, one of two very different things happens. Sometimes they simply form a physical mixture—no new substance is created, as when sand and pebbles mingle or sugar dissolves in water (evaporating the water gives your exact sugar crystals back). Other times, mixing triggers a chemical reaction that forms one or more BRAND-NEW substances with completely new properties. Scientists watch for telltale evidence of a new substance: unexpected gas bubbles (fizzing), a sudden temperature change without a heater or ice, a surprising color change, or a new solid settling out of two clear liquids.",
    guided: {
      prompt:
        "A student mixes two clear, room-temperature liquids (21 °C): vinegar and baking-soda solution. Instantly, foam erupts with gas bubbles and the thermometer drops to 17 °C. What does this evidence indicate?",
      choices: [
        "No new substance formed because both starting room-temperature ingredients looked clear.",
        "The clear vinegar simply froze into tiny slushy ice crystals when it cooled down to 17 °C.",
        "New substances formed, shown by rapid gas fizzing and an uncooled 4 °C temperature drop.",
      ],
      correct: 2,
      hint: "Look for two classic clues of a new substance: vigorous new gas bubbles and an unheated/uncooled temperature shift.",
    },
    practice: {
      prompt:
        "Elena mixes 10 g of white sand into 100 mL of warm water and stirs for a minute. The water stays 24 °C, no bubbles form, no color change occurs, and when she stops stirring the unchanged sand settles cleanly to the bottom where she filters it right back out. How should she classify this mix?",
      choices: [
        "Physical mixture (no new substance), since sand and water kept original traits and separated.",
        "New substance formed, since wet sand sitting underwater looks noticeably darker than dry sand.",
        "Chemical reaction occurred, since brisk glass-rod stirring swirled sand grains around the cup.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Students tested four pairings and recorded careful observations. Sort each test into New substance formed or No new substance (physical mixture).",
      pairs: [
        ["Baking soda + vinegar: vigorous carbon-dioxide fizzing and 4 °C cooling", "New substance formed"],
        ["Damp steel wool left in air: shiny gray iron turns into crumbly reddish-orange rust", "New substance formed"],
        ["Two clear solutions mixed: bright yellow solid powder suddenly clouds and settles out", "New substance formed"],
        ["Iron filings stirred with table salt: gray specks stay magnetic and salt stays salty", "No new substance (physical mixture)"],
      ],
    },
    check: {
      prompt:
        "Marco adds a drop of blue food coloring to plain water and sees the water turn pale blue, with no bubbles, no temperature shift, and no new solid. Does diluted food coloring prove a brand-new chemical substance formed?",
      choices: [
        "Yes, because any change in a liquid's shade automatically proves a brand-new substance formed.",
        "No: already-blue dye merely spread physically in water, unlike an unexpected new color forming.",
        "Yes, because plain tap water always undergoes a chemical reaction with liquid kitchen dyes.",
      ],
      correct: 1,
    },
    reteach:
      "To decide whether mixing created something genuinely NEW, run the 'Four-Sign Chemical Check': (1) Did new gas bubbles fizz out? (2) Did temperature jump up or drop down on its own? (3) Did an UNEXPECTED new color or new odor appear (not just diluting paint)? (4) Did a solid clump suddenly form from two clear liquids? If the substances simply sit together, dissolve, or separate cleanly with a filter or magnet, no new substance formed.",
    transfer: {
      setting: "home kitchen pancake griddle",
      prompt:
        "Mixing dry flour, baking powder, and milk forms runny batter, and heating it on a griddle produces fluffy gas pockets, browned crust, a toasted smell, and a firm pancake that cannot be turned back into runny milk and flour. Did a new substance form?",
      choices: [
        "No, because a cooked golden pancake can easily be stirred back into dry white flour and milk.",
        "No, because white kitchen flour simply mingled physically with tiny room air bubbles on heat.",
        "Yes, because gas pockets, permanent browning, new smell, and firm texture show new substances.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Lab table of two tests: Mix 1 (calcium chloride powder + water + baking soda -> cup warms from 21 °C to 34 °C, fizzes strongly, and white chalky solid forms); Mix 2 (sugar + warm water -> stays clear, no fizz, tastes sweet, sugar crystals return when water evaporates). Which sorting and explanation are accurate?",
      choices: [
        "Mix 1 made new substances (13 °C rise, gas, new solid); Mix 2 kept sugar recoverable by drying.",
        "Both Mix 1 and Mix 2 created new chemical substances since both powders changed look in water.",
        "Mix 2 formed a new substance when sugar turned clear, while Mix 1 remained a physical mixture.",
      ],
      correct: 0,
      rubric: {
        what: "Investigate mixtures and use observable evidence (gas, temperature change, unexpected color, new solid) to tell whether new substances formed",
        notYet: "Classifies simple dissolving or physical mixing as creating a new substance, or ignores clear signs like fizzing and spontaneous temperature change.",
        partly: "Sorts mixes accurately into new-substance versus mixture groups, needing one prompt to cite the specific evidence for each.",
        yes: "Accurately distinguishes new-substance chemical changes from physical mixtures using concrete observational signs.",
      },
    },
  },

  "ngss.5-ps2-1": {
    materials: "classroom Earth globes, small clay figures with sticky dots, plumb-line strings, and drop-direction diagrams",
    teach:
      "Every time you drop a pencil, toss a ball upward, or watch rain fall, Earth's gravitational force pulls the object straight down toward the ground. Because Earth is a nearly spherical planet floating in space, 'down' does NOT mean toward the bottom of a classroom map or toward the South Pole—'down' everywhere on Earth means straight toward Earth's CENTER! If you place tiny clay figures on Alaska, Brazil, Kenya, and Australia around a globe and draw arrows showing where each person's dropped ball falls, every single arrow points inward toward the center of the globe.",
    guided: {
      prompt:
        "On a classroom globe, Priya sticks a small figure standing in the United States (Northern Hemisphere) and a second figure standing directly opposite in Australia (Southern Hemisphere). Both drop an apple. Which direction does Earth's gravity pull each apple?",
      choices: [
        "Both apples pull straight inward toward Earth's center—'down' toward each person's feet.",
        "The U.S. apple falls to Earth's center while Australia's drops off into space below.",
        "Both dropped apples pull horizontally sideways across the surface toward the North Pole.",
      ],
      correct: 0,
      hint: "On a sphere in space, gravity always pulls radially inward toward the planet's center, no matter which side you stand on.",
    },
    practice: {
      prompt:
        "A classmate looks at a globe standing on a desk and asks, 'Why don't penguins standing near the South Pole fall off the bottom of Earth?' Which scientific argument uses the globe model accurately?",
      choices: [
        "Freezing Antarctic glacier ice acts like sticky glue gripping penguin feet onto the globe.",
        "Adult penguins are simply too heavy for empty outer space air to tug them downward away.",
        "Space has no universal bottom—gravity pulls penguins toward Earth's center ('down' for them).",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Using a spherical globe model of Earth, match each observer's dropped-ball path to how it looks on the globe diagram.",
      pairs: [
        ["Observer standing at the North Pole", "Arrow points straight inward toward Earth's center (downward on a standard upright globe)"],
        ["Observer standing at the South Pole", "Arrow points straight inward toward Earth's center (upward on a standard upright globe)"],
        ["Observer standing on the Equator on the right edge of the globe", "Arrow points straight inward to the left toward Earth's center"],
        ["Observer standing on the Equator on the left edge of the globe", "Arrow points straight inward to the right toward Earth's center"],
      ],
    },
    check: {
      prompt:
        "Two pen pals—one in Spain and one on the opposite side of Earth in New Zealand—both hold a weighted string (plumb line) motionless outdoors. How do the directions of their two hanging strings compare in space?",
      choices: [
        "Both weighted strings point in one parallel direction straight toward the South Pole.",
        "Their strings point in opposite space directions since both point inward to Earth's center.",
        "Spain's string points into Earth while New Zealand's floats upward toward the clouds.",
      ],
      correct: 1,
    },
    reteach:
      "Picture Earth as a giant magnet-like sphere pulling every object toward its very middle dot (its center). Draw a circle for Earth and put a dot right in the center. Now draw tiny stick figures standing all around the outside rim—top, bottom, left, and right—with their feet touching the circle and heads pointing out to space. For EVERY figure, draw an arrow from their hand toward the center dot: every arrow points to their feet, proving 'down' always means toward Earth's center!",
    transfer: {
      setting: "international soccer broadcast",
      prompt:
        "During a televised match played in Argentina (Southern Hemisphere), a goalkeeper punts a soccer ball high above the pitch and it arcs right back down onto the grass. Why did the ball curve back to the Argentine grass instead of drifting away from Earth?",
      choices: [
        "Earth's gravity pulled the ball back toward Earth's center—downward onto the field.",
        "Giant stadium roof fans pushed downward air currents that forced the soccer ball back.",
        "Planetary gravity switches directions strictly during evening matches in South America.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student draws a round Earth with four dropped stones positioned at North, South, East, and West around the planet. In Diagram A, all four arrows point toward the bottom edge of the page; in Diagram B, all four arrows point inward toward Earth's center; in Diagram C, all four arrows point outward away from Earth. Which diagram and argument are scientifically sound?",
      choices: [
        "Diagram A is accurate because everything in space falls toward the bottom of a paper map.",
        "Diagram B is accurate because gravity pulls all objects inward toward Earth's center.",
        "Diagram C is accurate because Earth's spin flings dropped stones outward into space.",
      ],
      correct: 1,
      rubric: {
        what: "Argue using observations and a spherical Earth model that Earth's gravity pulls objects toward Earth's center ('down' everywhere)",
        notYet: "Draws downward arrows pointing uniformly toward the bottom of the page instead of inward toward Earth's center.",
        partly: "States that gravity pulls objects down, needing one prompt to show on a globe how 'down' points toward Earth's center from opposite sides.",
        yes: "Uses a spherical Earth model to argue accurately that Earth's gravity pulls objects toward its center from every point on the planet.",
      },
    },
  },

  "ngss.5-ps3-1": {
    materials: "sun-to-plate energy flow cards, food-chain arrow boards, and animal energy-use charts",
    teach:
      "Every time an animal runs across a field, heals a scraped paw, grows taller, or keeps its body warm in winter, it spends chemical energy released from the food it ate. Trace any animal's food far enough back—whether an herbivore's crisp apple or a hawk's field mouse—and that energy ALWAYS traces back to sunlight! Green plants capture sunlight energy during photosynthesis and store it inside food molecules. Animals eat plants (or eat other animals that ate plants), transferring that original solar energy straight onto their plates and into motion, growth, body repair, and warmth.",
    guided: {
      prompt:
        "Trace the original source of the energy inside a grilled cheese sandwich (wheat bread plus cheddar cheese made from cow's milk). Which model diagram traces the energy accurately?",
      choices: [
        "Pasture dirt -> grazing dairy cow -> cheddar cheese -> person's energy (no Sun involved)",
        "Hot kitchen stove burner -> wheat grain -> toasted bread slices -> bright outdoor sunlight",
        "Sunlight -> wheat & grass -> cow milk/cheese & bread -> human growth, repair, motion, warmth",
      ],
      correct: 2,
      hint: "Start with the Sun as the original energy source captured by plants (wheat and grass), even for animal foods like cheese.",
    },
    practice: {
      prompt:
        "A grizzly bear catches a wild salmon that fed on tiny ocean shrimp, which ate microscopic marine algae. Where did the energy the bear uses to stay warm and climb a rocky trail originally come from?",
      choices: [
        "From chilly river currents rushing steadily past the migrating wild salmon's gills",
        "From sunlight captured by marine algae and passed through shrimp and salmon to the bear",
        "From the grizzly bear's own thick leg muscles inventing brand-new energy from mountain air",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Animals use food energy (originally from sunlight) for four major life jobs. Match each real animal observation to the energy job it shows.",
      pairs: [
        ["A puppy doubling in height and building stronger leg bones over six months", "Body growth"],
        ["Skin cells knitting a scraped elbow closed with fresh tissue", "Body repair"],
        ["A red fox shivering and burning calories to keep its body at 38 °C in snow", "Maintaining body warmth"],
        ["A hummingbird flapping its wings 50 times per second hovering at a flower", "Body motion"],
      ],
    },
    check: {
      prompt:
        "A student says, 'My turkey sandwich has meat, not vegetables, so its food energy did NOT start as sunlight.' Which diagram-based reply corrects this misconception?",
      choices: [
        "Turkeys eat plant grains holding solar energy, so turkey meat energy still began as sunlight.",
        "Farm turkeys absorb direct midday sunlight through wing feathers to manufacture bread slices.",
        "Only fresh green salads hold usable food energy; animal meats supply zero calories to bodies.",
      ],
      correct: 0,
    },
    reteach:
      "Play 'Trace Back to the Sun' with ANY meal on your plate. Pick an item—oatmeal, scrambled eggs, or tuna salad. Ask: 'What did this come from?' If it is a plant (oats), the plant captured sunlight directly. If it is an animal food (eggs from chickens, tuna from ocean fish), ask 'What did that animal eat?' Follow the chain back two or three links and you ALWAYS land on a photosynthetic plant or algae capturing sunlight—fueling your growth, repair, movement, and warmth.",
    transfer: {
      setting: "school cafeteria lunch tray",
      prompt:
        "Looking at a lunch tray with whole-grain pasta, tomato sauce, and a glass of milk, how does an energy-flow diagram connect your afternoon soccer practice back to the Sun?",
      choices: [
        "Afternoon sunlight bounces off leather soccer cleats and pushes running legs forward directly.",
        "Sunlight captured by wheat, tomatoes, and cow forage fuels your body's motion and warmth.",
        "Only red tomato sauce started as sunlight; pasta and milk got energy from grocery store bulbs.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student models an Arctic fox chasing a lemming that grazed on tundra moss, noting the fox stays warm at -20 °C and heals a torn ear. Which complete explanation uses the energy-flow model accurately?",
      choices: [
        "The fox draws its body heat strictly from icy Arctic gales because tundra moss ignores light.",
        "Food energy travels backward from the warm Arctic fox into the lemming and back to the Sun.",
        "Sunlight captured by tundra moss passed via lemming to fox, fueling motion, warmth, and repair.",
      ],
      correct: 2,
      rubric: {
        what: "Use models to trace animal food energy back to sunlight and connect it to repair, growth, motion, and body warmth",
        notYet: "Claims meat-based food energy does not originate from sunlight or omits how animals use food energy.",
        partly: "Traces plant food back to sunlight accurately, needing one prompt to trace an animal-based food chain or name all four life uses.",
        yes: "Accurately models energy from sunlight through plants to herbivore or carnivore food and connects it to growth, repair, motion, and warmth.",
      },
    },
  },
};
