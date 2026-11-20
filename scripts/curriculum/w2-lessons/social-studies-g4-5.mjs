/**
 * Wave 2 lesson sources — Social Studies Grades 4–5 (`social-studies-g4-5`, Chrono).
 *
 * Covers all 17 Grade 4 and 16 Grade 5 Social Studies skills (33 total) across
 * civics, economics, geography in social studies, history, inquiry & sources,
 * and personal finance. Authored with upper-elementary primary-source excerpts,
 * civic/economic models, verifiable calculations, and full R11–R15 compliance.
 */

export const lessons = {
  // =========================================================================
  // GRADE 4 (17 skills)
  // =========================================================================

  "aivo.social-studies.4.ad-tricks-spot": {
    materials: "two printed sample advertisements, two-color highlighters (blue for facts, yellow for persuasion tricks), and a fact-restatement card",
    stimulus:
      "Advertisement A — ColorBurst Gel Pens: 'FINAL DAY ONLY—do not be left behind! Every fourth grader at Oakridge already carries a pack! Includes 10 click-top gel pens in a clear snap case for $8.00.'\nAdvertisement B — GlacierGrip Water Bottle: 'Almost gone from shelves! Join millions of smart kids making the switch! Holds 20 ounces of cold water, stainless steel body, screw-top lid, $14.00.'",
    teach:
      "Advertisements mix plain product facts with persuasion tricks meant to nudge your emotions before you think carefully. Two common tricks show up in almost every store flyer: a limited-time push ('FINAL DAY ONLY' or 'Almost gone') tries to make you buy right away without comparing options, and an everyone-has-one push ('Every fourth grader already carries a pack' or 'Join millions of smart kids') suggests you will feel left out unless you buy. When we read Advertisement A like a sharp consumer, we underline the tricks in yellow and keep only the verifiable facts in blue: 'This pack sells 10 click-top gel pens in a clear snap case for $8.00.' Stripping away the push lets you judge whether the product truly fits your needs and budget.",
    guided: {
      prompt: "Read Advertisement A for ColorBurst Gel Pens. Which pair correctly names the two persuasion tricks used in the opening lines?",
      choices: [
        "Limited-time urgency ('FINAL DAY ONLY') and everyone-has-one pressure ('Every fourth grader already carries a pack')",
        "A detailed ingredient list and a money-back repair guarantee",
        "A price-per-pen division chart and a neutral safety rating",
      ],
      correct: 0,
      hint: "Look at the first two sentences of Advertisement A: one puts pressure on the calendar, and the other tells you what everybody else supposedly owns.",
    },
    practice: {
      prompt: "Suppose you want to strip every persuasion trick out of Advertisement B for the GlacierGrip Water Bottle and write a single fact-only sentence. Which restatement includes only verifiable product facts?",
      choices: [
        "The GlacierGrip bottle is selling out because millions of smart kids love carrying it.",
        "The GlacierGrip is a 20-ounce stainless steel water bottle with a screw-top lid priced at $14.00.",
        "You should switch to the GlacierGrip bottle today before every store runs dry.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each line from a youth sports flyer into the exact persuasion trick it uses or label it as a plain product fact.",
      pairs: [
        ["'Offer vanishes tonight at midnight!'", "Limited-time urgency trick"],
        ["'All the coolest riders on your block already own one!'", "Everyone-has-one bandwagon trick"],
        ["'Aluminum kick scooter with rear foot brake, $38.00'", "Verifiable product fact"],
        ["'Only 2 left—grab yours before they disappear!'", "Limited-time urgency trick"],
      ],
    },
    check: {
      prompt: "A poster for SkyZoom Backpacks reads: 'Weekend flash deal—ends Sunday! Don't be the only student without one! Two zippered compartments and padded straps for $24.00.' Which analysis accurately identifies both the tricks and the plain facts?",
      choices: [
        "The two compartments and $24.00 price are persuasion tricks, while 'ends Sunday' is the only real fact.",
        "There are no persuasion tricks because the poster prints a dollar price at the bottom.",
        "The poster pairs a limited-time deadline with everyone-has-one pressure, while the plain facts are two compartments, padded straps, and $24.00.",
      ],
      correct: 2,
    },
    reteach:
      "Use a quick two-column Ad Filter whenever you see a commercial or poster. Label the left column 'Push Words' and toss in any phrase that pressures the clock ('Today only', 'Almost gone') or pressures your desire to fit in ('Everyone owns it', 'Join the crowd'). Label the right column 'Just the Facts' and write down only what you could measure, count, or check on a receipt—size, material, piece count, and price. Reading the right column out loud turns a flashy pitch into calm, useful information.",
    transfer: {
      setting: "Book fair flyer at home",
      prompt: "At a school book fair, a flyer promotes a comic bundle: 'One-day blowout—vanishes after lunch! Every reader in Grade 4 is grabbing this set! Four paperback comics, 96 pages each, $16.00.' Which statement gives a fact-only summary for a parent?",
      choices: [
        "The bundle contains four 96-page paperback comics and costs $16.00.",
        "Every fourth grader is buying this one-day blowout bundle before lunch ends.",
        "This comic set is the most popular series in the entire school district.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A cereal box banner says: 'Limited-edition batch—almost gone! Millions of families start their morning with CrunchOats! Net weight 16 ounces, whole-grain oats, 2 grams of sugar per serving, $4.50.' Which choice accurately spots both persuasion tricks and restates just the facts?",
      choices: [
        "The banner has only facts because whole-grain oats and millions of families can both be counted on the box.",
        "It uses limited-time scarcity ('almost gone') and everyone-has-one appeal ('Millions of families'); the facts are a 16-ounce box of whole-grain oats with 2 grams of sugar per serving for $4.50.",
        "It uses celebrity endorsement and secret pricing, so a buyer cannot find any real facts on the box.",
      ],
      correct: 1,
      rubric: {
        what: "spotting two persuasion tricks in an advertisement and restating only the verifiable facts",
        notYet: "Repeats emotional slogans or urgency claims as facts without separating persuasion language from measurable product details.",
        partly: "Identifies one persuasion trick or lists partial facts, needing a cue to name the second trick or finish a clean fact-only sentence.",
        yes: "Names both persuasion tricks accurately and restates only verifiable product details in a clear, neutral sentence.",
      },
    },
  },

  "aivo.social-studies.4.change-environment-costs": {
    materials: "two-column benefit-and-cost chart, regional watershed map, and environmental project profile cards",
    stimulus:
      "Project Brief — Red Cedar Dam & Irrigation Canals\nIn 1954, engineers built a concrete dam across Red Cedar River and dug 30 miles of irrigation canals into the dry eastern valley. Behind the dam, a deep reservoir stored snowmelt for towns and generated hydroelectric power, while the canals turned dusty flats into productive apple orchards. Downstream, however, seasonal floods stopped carrying rich silt to wetlands, rising reservoir water submerged a historic valley trail, and migrating river trout lost access to upstream spawning gravel.",
    teach:
      "People reshape physical environments—by building dams, digging shipping canals, or channeling river water through irrigation ditches—to solve real human problems like drought, flooding, or costly travel. Yet every large change to land or water carries both benefits and costs. In the Red Cedar Dam brief, the concrete dam and canals brought clear benefits: stored drinking water, clean electricity, and irrigated farmland where orchards could thrive. At the same time, the project created real costs: flooded valley land behind the dam, drier downstream wetlands, and blocked paths for migrating trout. Geographers weigh both sides honestly before deciding whether a project was worth its trade-offs or how to reduce harm.",
    guided: {
      prompt: "Using the Red Cedar Dam & Irrigation Canals brief, which option pairs one accurate benefit of the project with one accurate cost?",
      choices: [
        "Benefit: migrating trout gained easier upstream paths; Cost: orchards lost all access to water",
        "Benefit: stored water and canals supported orchards and electricity; Cost: downstream wetlands lost silt and trout migration was blocked",
        "Benefit: historic valley trails grew wider; Cost: towns had too much hydroelectric power to store",
      ],
      correct: 1,
      hint: "Re-read the second sentence for what communities gained, and the third sentence for what habitats or places lost.",
    },
    practice: {
      prompt: "A state builds a 40-mile shipping canal linking an inland farming town to a coastal port. Barges can now carry grain at half the cost of mountain wagons, but digging the canal drained two freshwater marshes that migrating ducks used each spring. Which statement captures both sides of this environmental change?",
      choices: [
        "The canal improved duck habitats while forcing farmers back onto expensive mountain wagons.",
        "The canal produced only benefits because moving grain cheaply matters more than wetland birds.",
        "The canal lowered grain shipping costs for towns, while draining marshes reduced habitat for migrating ducks.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each outcome of building a river dam and valley irrigation canals as either a benefit or an environmental/human cost.",
      pairs: [
        ["Generating steady hydroelectric power for valley homes", "Benefit of the change"],
        ["Submerging riverside meadows and wildlife nests under reservoir water", "Cost of the change"],
        ["Delivering irrigation water to grow vegetables during dry summers", "Benefit of the change"],
        ["Blocking salmon and trout from swimming upriver to spawn", "Cost of the change"],
      ],
    },
    check: {
      prompt: "A student writes a report on desert irrigation canals and concludes: 'Bringing river water into dry plains is completely good because farmers can grow alfalfa and melons.' What essential part of geographic analysis is missing from the report?",
      choices: [
        "Naming at least one real cost, such as lower river levels downstream or salt buildup in irrigated soil",
        "Deleting the mention of melons so the report lists only one single crop",
        "Arguing that people should never build canals or bridges anywhere on Earth",
      ],
      correct: 0,
    },
    reteach:
      "Imagine setting a large engineering project—a dam, a canal, or an irrigation network—onto a two-pan balance scale. First, state in one plain sentence what people physically altered ('People built a concrete wall across a river to hold back a lake'). Next, fill the left pan with one concrete benefit: what human problem did that change solve (drinking water, power, farming, or barge travel)? Then fill the right pan with one concrete cost: what habitat, waterway, or land use got disrupted? A balanced geographic explanation always fills both pans.",
    transfer: {
      setting: "County river-levee hearing",
      prompt: "A riverside town proposes raising tall earthen levees along three miles of riverbank to keep spring floodwaters out of downtown basements. Engineers note that narrowing the river between walls will push higher water onto farmland two miles downstream and remove shade trees along the bank. Which summary accurately frames the decision?",
      choices: [
        "The levees guarantee zero flooding anywhere in the watershed while adding new riverside forest.",
        "The levees protect downtown homes from spring floods, at the cost of lost riverbank trees and heavier flooding downstream.",
        "The levees change nothing about the river because earthen walls are made of natural dirt.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Farmers in an arid basin pump deep underground water through sprinklers to grow corn all summer. Crop harvests double and local grocery stores get fresh produce, yet the underground water table drops six feet every five years and nearby spring-fed creeks go dry. Which statement best evaluates this environmental change?",
      choices: [
        "Groundwater pumping removes all water costs because corn stalks release moisture back into deep wells.",
        "Pumping groundwater causes dry creeks without offering any noticeable agricultural benefit.",
        "Irrigation pumping expands food production in a dry basin, while creating the cost of depleting groundwater and drying nearby creeks.",
      ],
      correct: 2,
      rubric: {
        what: "describing an environmental modification along with one benefit and one cost",
        notYet: "Names an engineering project or lists only advantages without recognizing any environmental or community cost.",
        partly: "Describes how people altered the land or water and states either a benefit or a cost, needing a cue to add the balancing side.",
        yes: "Clearly describes the environmental modification and accurately links it to at least one concrete benefit and one concrete cost.",
      },
    },
  },

  "aivo.social-studies.4.competition-prices": {
    materials: "two-scenario seller comparison cards, price-and-quality ledger slips, and a supply-store roleplay mat",
    stimulus:
      "Scenario 1 — Only One Seller: Maple Street has a single bike repair shop, WheelWorks. Tune-ups cost $28, repairs take five days, and riders pay extra for tire air.\nScenario 2 — Two Competing Sellers: Six months later, Spoke & Gear opens across the street offering tune-ups for $22 with free tire checks. Within two weeks, WheelWorks drops its tune-up price to $21 and adds free chain oiling.",
    teach:
      "In a market economy, competition happens when two or more sellers try to win the same buyers. Look closely at the Maple Street bike-shop comparison. In Scenario 1, WheelWorks was the only shop in town, so riders had no local alternative even when prices stayed high ($28) and wait times stretched to five days. In Scenario 2, once Spoke & Gear opened across the street, buyers suddenly had a choice. To keep customers from walking over to its rival, WheelWorks lowered its price to $21 AND boosted quality by including free chain oiling. Competition pushes sellers to cut prices, improve quality, or provide better service to earn shoppers' business.",
    guided: {
      prompt: "Compare Scenario 1 and Scenario 2 on Maple Street. What caused WheelWorks to lower its tune-up price from $28 to $21 and add free chain oiling?",
      choices: [
        "Bike tires stopped needing air during the summer months",
        "A new city law banned bike shops from charging more than $21",
        "Competition from Spoke & Gear pushed WheelWorks to cut prices and raise quality to keep customers",
      ],
      correct: 2,
      hint: "Notice what changed on Maple Street right before WheelWorks updated its price and service.",
    },
    practice: {
      prompt: "At a Saturday farmers market, Sunny Berry Stand is the only booth selling strawberries and charges $6 a pint, even though some berries are bruised. The next weekend, two neighboring farms open strawberry booths next door selling fresh unbruised berries for $4.50 a pint. What is Sunny Berry Stand's most likely business response?",
      choices: [
        "Lower its price closer to $4.50 and sort out bruised berries so shoppers do not switch to rival booths",
        "Raise its price to $8 a pint because more booths mean buyers have extra money to spend",
        "Keep bruised berries at $6 because shoppers never compare neighboring market tables",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each marketplace situation to the likely effect on prices or product quality.",
      pairs: [
        ["One movie theater owns the only snack counter in town", "Higher prices with little pressure to improve service"],
        ["Three neighboring taco trucks compete for lunch customers", "Lower prices or fresher toppings to win repeat buyers"],
        ["A rival bookstore offers free gift wrapping and $2 discounts", "The first bookstore adds loyalty perks or matches the lower price"],
        ["A town's sole ferry company has no competing bridge or boat", "Fares stay high because travelers lack another crossing option"],
      ],
    },
    check: {
      prompt: "Two neighborhood lawn-care teams both charge $20 per yard. Team Green starts trimming sidewalk edges for free while keeping its $20 rate, and several families switch to Team Green. How does this scenario show competition working even when prices stay equal?",
      choices: [
        "Competition ended as soon as both teams charged $20.",
        "Competition pushed quality upward by motivating a seller to offer extra service at the same price.",
        "Team Green raised the neighborhood mowing price by adding edge trimming.",
      ],
      correct: 1,
    },
    reteach:
      "Picture buyers standing at a fork in the road between Seller A and Seller B. When only Seller A exists, buyers have no second path, so Seller A feels little pressure to lower prices or upgrade quality. As soon as Seller B opens on the other branch, buyers ask two questions: 'Which costs less?' and 'Which gives me better quality?' That constant comparison forces both sellers to sharpen their offers—either trimming prices, using better ingredients, or giving friendlier service—just to stay in the running.",
    transfer: {
      setting: "School carnival snack booths",
      prompt: "During a neighborhood block party, Lemon Squeeze was the sole lemonade table and sold small cups for $3. At noon, Citrus Crew sets up ten feet away selling chilled lemonade with real lemon slices for $2. Which prediction best explains what Lemon Squeeze will likely do next?",
      choices: [
        "Double its price to $6 so buyers think its cups are more exclusive",
        "Stop using ice so it can pour smaller cups at the original $3 price",
        "Drop its price toward $2 or offer larger refills to keep thirsty walkers from choosing Citrus Crew",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare Town East (one ice-cream parlor selling single scoops for $5 with two flavors) and Town West (three competing ice-cream parlors on Main Street selling single scoops for $3.25 with twelve homemade flavors). Which explanation best accounts for the difference and predicts what happens if a fourth parlor opens in Town West at $2.95?",
      choices: [
        "Competition in Town West drives lower prices and richer variety, and a $2.95 rival will likely push existing shops to run specials or boost quality to retain buyers.",
        "Town East has lower prices because having only one shop lets the owner save on signs, and a fourth shop in Town West will double prices.",
        "Number of sellers does not affect prices; flavor variety depends solely on whether a town sits east or west.",
      ],
      correct: 0,
      rubric: {
        what: "explaining how competition affects prices and quality and predicting a seller's response to a rival",
        notYet: "Predicts that sellers ignore rivals or raise prices when a cheaper competitor enters without giving an economic reason.",
        partly: "Recognizes that competition lowers prices or raises quality, needing a cue to justify how a specific seller responds to a rival.",
        yes: "Accurately compares solo versus competing seller scenarios, links competition to lower prices or higher quality, and predicts a logical rival response with a clear reason.",
      },
    },
  },

  "aivo.social-studies.4.idea-to-rule": {
    materials: "three-stage rule-making flowchart (Proposal, Discussion, Vote), classroom bill slips, and stop-sign checkpoint cards",
    stimulus:
      "Oakridge Fourth-Grade Rule Trace — Quiet Reading Tables\nStage 1 (Proposal): Two students write a clear proposal asking to turn two cafeteria tables into quiet reading spots during indoor recess.\nStage 2 (Discussion): Homerooms debate whether enough lunch tables remain for board games, and students revise the draft to use just one corner table.\nStage 3 (Vote): Every fourth grader casts a ballot; 58 vote yes and 16 vote no, so the student council and principal adopt the new rule.",
    teach:
      "Fair classroom and school rules rarely appear out of thin air—they travel through three clear civic stages: proposal, discussion, and vote. First, someone puts an idea into a written proposal that states what will change and why. Second, during discussion, everyone affected asks questions, spots problems, and revises the draft so it works for the whole group—just like Oakridge students shrinking two reading tables down to one corner table. Third, the group holds a vote to see whether a majority agrees. Just as in state and national lawmaking, an idea can pause or stop at ANY stage if it is unclear, unsafe, fails to resolve objections during discussion, or does not win a majority vote.",
    guided: {
      prompt: "Look at the Oakridge Fourth-Grade Rule Trace. What happened during Stage 2 (Discussion) that helped the idea survive and move toward a vote?",
      choices: [
        "Classmates raised a concern about space for board games and revised the proposal from two tables to one corner table",
        "The two authors skipped homeroom feedback and posted the rule on the wall immediately",
        "Students counted 58 yes ballots before writing down what the proposal was about",
      ],
      correct: 0,
      hint: "Check Stage 2 in the trace to see how students responded to their classmates' questions before voting.",
    },
    practice: {
      prompt: "A fourth grader proposes letting students bring pet frogs to class every Friday. Which checkpoint reason would most accurately stop this idea right at Stage 1 (Proposal) or Stage 2 (Discussion)?",
      choices: [
        "Too many classmates already voted yes during morning announcements",
        "The proposal was written neatly on lined notebook paper",
        "Classmates and teachers raise serious animal-welfare, allergy, and safety concerns that cannot be solved in a classroom",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each checkpoint event to the rule-making stage where it occurs and could stop or reshape the idea.",
      pairs: [
        ["An idea is too vague—nobody can tell what rule is being asked for", "Stage 1: Proposal"],
        ["Classmates debate unfair side effects and send the draft back for edits", "Stage 2: Discussion"],
        ["Only 9 out of 26 students raise their hands in favor when ballots are counted", "Stage 3: Vote"],
        ["Two students draft a clear written plan for sharing recess soccer balls", "Stage 1: Proposal"],
      ],
    },
    check: {
      prompt: "In Room 204, Maria proposes rotating classroom line-leader jobs every Monday. Her classmates discuss it, agree the plan is fair, and hold a secret ballot where 10 vote yes and 14 vote no. What happens next under democratic rule-making?",
      choices: [
        "The proposal automatically becomes a rule because discussion went smoothly.",
        "The idea stops at the Vote stage because it did not win a majority, though Maria can revise and propose it again later.",
        "Maria crosses out five no ballots so the proposal reaches a tie.",
      ],
      correct: 1,
    },
    reteach:
      "Think of turning an idea into a rule like passing through three gates on a path: Gate 1 is Proposal (put the plan clearly in words so everyone understands it). Gate 2 is Discussion (test the plan with questions and fix weak spots together). Gate 3 is Vote (let the group decide by majority). At Gate 1, an unclear or unsafe plan stops; at Gate 2, unsolved objections send it back for editing; at Gate 3, too few yes votes stop it from becoming a rule. Passing all three gates makes the final rule legitimate and fair.",
    transfer: {
      setting: "After-school robotics club",
      prompt: "Members of an after-school club want a new rule about sharing battery chargers. Jonah writes the plan, everyone debates how many minutes each team gets and edits the draft to 20-minute turns, and then 14 of 18 members vote yes. Which order correctly traces the three stages?",
      choices: [
        "Proposal (written plan) -> Discussion (debating and editing to 20-minute turns) -> Vote (14 of 18 approve)",
        "Vote (14 approve) -> Proposal (writing the plan) -> Discussion (editing to 20-minute turns)",
        "Discussion (editing turns) -> Vote (counting ballots) -> Proposal (thinking of a rule afterward)",
      ],
      correct: 0,
    },
    show: {
      prompt: "A fifth-period library crew wants to extend book checkout from one week to two weeks. They draft a clear plan, hold a class meeting where classmates worry popular graphic novels will run out so they add a 'one graphic novel per student' limit, and hold a vote that passes 21 to 5. Which statement accurately traces the rule and names what could have stopped it at Discussion?",
      choices: [
        "The rule skipped Proposal and went straight from Vote to Discussion; it could only have stopped if the librarian lost the pencils.",
        "The rule moved from Vote to Proposal to Discussion; nothing can stop an idea once two students like it.",
        "The idea traveled through Proposal, Discussion (with revision), and Vote; unsolved worries about graphic novels running out could have stalled it during Discussion.",
      ],
      correct: 2,
      rubric: {
        what: "tracing a school or classroom idea through proposal, discussion, and vote and identifying stage stop points",
        notYet: "Places stages out of order or treats an idea as an automatic rule without noting discussion revisions or voting outcomes.",
        partly: "Sequences proposal, discussion, and vote accurately, needing a cue to explain what could pause or stop the idea at a specific stage.",
        yes: "Traces an idea cleanly through proposal, discussion, and vote and accurately identifies realistic reasons it could stop or be revised at each stage.",
      },
    },
  },

  "aivo.social-studies.4.latitude-longitude-cities": {
    materials: "world political-grid map with highlighted Equator and Prime Meridian, coordinate city cards, and four-hemisphere quadrant mat",
    stimulus:
      "World City Coordinate Reference Table\n• Cairo, Egypt: 30° N, 31° E\n• Lima, Peru: 12° S, 77° W\n• Tokyo, Japan: 36° N, 140° E\n• Sydney, Australia: 34° S, 151° E\n• Mexico City, Mexico: 19° N, 99° W\nGrid Guide: 0° Latitude = Equator (separates North and South). 0° Longitude = Prime Meridian (separates East and West).",
    teach:
      "Geographers pinpoint any city on Earth with two numbers called coordinates: latitude first, then longitude. Latitude measures degrees North (N) or South (S) of the Equator (0°), telling you whether a city sits in the Northern or Southern Hemisphere. Longitude measures degrees East (E) or West (W) of the Prime Meridian (0°), telling you whether it sits in the Eastern or Western Hemisphere. Take Lima, Peru at 12° S, 77° W: the 'S' places it south of the Equator (Southern Hemisphere), the 'W' places it west of the Prime Meridian (Western Hemisphere), and following those two grid lines on a world map lands right on the west coast of South America. Always read the N/S and E/W letters first to narrow your search to one quarter of the globe.",
    guided: {
      prompt: "Check Tokyo, Japan in the Coordinate Reference Table (36° N, 140° E). Which hemispheres and continent accurately locate Tokyo?",
      choices: [
        "Southern and Western Hemispheres, in South America",
        "Northern and Eastern Hemispheres, in Asia",
        "Northern and Western Hemispheres, in North America",
      ],
      correct: 1,
      hint: "Match 'N' with north of the Equator and 'E' with east of the Prime Meridian, then locate Japan on the eastern side of Asia.",
    },
    practice: {
      prompt: "Look at the coordinates for Sydney, Australia (34° S, 151° E). How do those coordinates position Sydney relative to Earth's two zero lines?",
      choices: [
        "34 degrees south of the Equator and 151 degrees east of the Prime Meridian, in the Southern and Eastern Hemispheres",
        "34 degrees north of the Equator and 151 degrees west of the Prime Meridian, in the Northern and Western Hemispheres",
        "151 degrees south of the Prime Meridian and 34 degrees east of the Equator, in Europe",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each world city's coordinates to its correct hemisphere pair and continent.",
      pairs: [
        ["Cairo (30° N, 31° E)", "Northern & Eastern Hemispheres — Africa"],
        ["Lima (12° S, 77° W)", "Southern & Western Hemispheres — South America"],
        ["Mexico City (19° N, 99° W)", "Northern & Western Hemispheres — North America"],
        ["Sydney (34° S, 151° E)", "Southern & Eastern Hemispheres — Australia"],
      ],
    },
    check: {
      prompt: "A classmate inspects Cairo (30° N, 31° E) and says, 'Because Cairo is in Africa, it must be in the Southern Hemisphere.' What coordinate evidence corrects that claim?",
      choices: [
        "The '31° E' proves Cairo is south of the Equator.",
        "All of Africa lies completely inside the Western Hemisphere.",
        "The latitude '30° N' shows Cairo lies 30 degrees north of the Equator, placing it in the Northern Hemisphere.",
      ],
      correct: 2,
    },
    reteach:
      "Draw a giant plus sign (+) over a blank page to build a four-box hemisphere map. Label the horizontal line 'Equator (0°)' with N above and S below. Label the vertical line 'Prime Meridian (0°)' with W on the left and E on the right. Whenever you get a city coordinate like 19° N, 99° W, finger-tap the N half first, then slide to the W side—now you are inside the top-left box (Northern and Western Hemispheres). Check which continent fills that box near 19° N, 99° W, and you land directly on Mexico City in North America.",
    transfer: {
      setting: "Global pen-pal map wall",
      prompt: "Your class receives a postcard from a pen-pal school in Buenos Aires at 35° S, 58° W. Which hemisphere pair and continent should you pin on the hallway map?",
      choices: [
        "Northern and Eastern Hemispheres, in Europe",
        "Southern and Western Hemispheres, in South America",
        "Southern and Eastern Hemispheres, in Asia",
      ],
      correct: 1,
    },
    show: {
      prompt: "An international weather station logs a city at 1° S, 37° E (Nairobi) and another at 42° N, 88° W (Chicago). Which statement accurately places both cities using their coordinates?",
      choices: [
        "Nairobi sits just south of the Equator and east of the Prime Meridian in Africa, while Chicago sits north of the Equator and west of the Prime Meridian in North America.",
        "Nairobi sits north of the Equator in Europe, while Chicago sits south of the Equator in South America.",
        "Both cities lie in the Northern and Eastern Hemispheres because both have longitude numbers larger than 30.",
      ],
      correct: 0,
      rubric: {
        what: "locating world cities by hemisphere and continent using latitude and longitude coordinates",
        notYet: "Confuses N/S with E/W or guesses a continent without matching latitude to the Equator and longitude to the Prime Meridian.",
        partly: "Identifies one hemisphere accurately from N/S or E/W, needing a cue to combine both directions and confirm the continent.",
        yes: "Reads latitude (N/S of Equator) and longitude (E/W of Prime Meridian) accurately to place cities in the right hemispheres and continents.",
      },
    },
  },

  "aivo.social-studies.4.opportunity-cost-choice": {
    materials: "three-slot priority ladder cards, decision scenario slips, and an opportunity-cost highlight frame",
    stimulus:
      "Saturday Afternoon Priority Ladder — Maya\nMaya has one free hour on Saturday afternoon and ranks her three favorite choices from most wanted to least wanted:\n1st Choice (Picked): Join the neighborhood soccer scrimmage\n2nd Choice (Next-best given up): Paint a birdhouse at the community center\n3rd Choice (Skipped): Organize her comic-book shelf",
    teach:
      "Whenever you have limited time or money, picking one option means giving up something else. Economists have a precise name for what you give up: your opportunity cost is ONLY your single next-best alternative—the option ranked #2 that you would have picked if your #1 choice were unavailable. Look at Maya's Saturday priority ladder: she chooses #1 (the soccer scrimmage). Even though she skips both painting a birdhouse (#2) and organizing comics (#3), she never had enough time to do BOTH of those in one hour anyway! Therefore, Maya's true opportunity cost is solely painting a birdhouse—her next-best option given up.",
    guided: {
      prompt: "Look at Maya's Saturday Priority Ladder. Because Maya chose the soccer scrimmage (#1), what is her exact opportunity cost?",
      choices: [
        "Organizing her comic-book shelf alone",
        "Both painting a birdhouse and organizing her comic-book shelf together",
        "Painting a birdhouse at the community center, her single next-best option",
      ],
      correct: 2,
      hint: "Opportunity cost is never all skipped options combined—look strictly at the #2 choice right below Maya's pick.",
    },
    practice: {
      prompt: "Devon saved $15 and ranks three items he wants: 1st) a chapter-book trilogy, 2nd) a sketchbook with colored pencils, 3rd) a glow-in-the-dark yo-yo. He buys the chapter-book trilogy. Which statement accurately identifies his opportunity cost and separates it from the other skipped option?",
      choices: [
        "The chapter-book trilogy is his opportunity cost because he spent $15 to get it.",
        "The sketchbook with colored pencils is his opportunity cost; the yo-yo is a lower-ranked skipped option, not the next-best alternative.",
        "Both the sketchbook set and the yo-yo together are his opportunity cost because he left both on the store shelf.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "In a scenario where Eli has 30 free minutes and ranks Reading (#1), Drawing (#2), and Jump-Roping (#3), match each item to its economic role.",
      pairs: [
        ["Reading a mystery chapter (#1)", "Chosen option"],
        ["Drawing a comic strip (#2)", "Opportunity cost (next-best given up)"],
        ["Jump-roping on the driveway (#3)", "Lower-ranked skipped option"],
        ["Having only 30 free minutes before dinner", "Scarcity that forces a choice"],
      ],
    },
    check: {
      prompt: "Sofia can join only one Wednesday club. She ranks Robotics 1st, Choir 2nd, and Chess 3rd, and signs up for Robotics. Her friend says, 'Your opportunity cost is Choir plus Chess.' Why is her friend mistaken?",
      choices: [
        "Sofia could only have attended one club on Wednesday anyway, so her opportunity cost is solely her #2 choice, Choir.",
        "Sofia's opportunity cost is Robotics because that is the club she picked.",
        "Choir and Chess are free clubs, so there is no opportunity cost when no money is spent.",
      ],
      correct: 0,
    },
    reteach:
      "Build a simple 1-2-3 podium for any decision. Place the option you actually choose on Step #1. Place the runner-up—the exact thing you would have chosen if #1 disappeared—on Step #2. Place the third option on Step #3. Now draw a bold circle ONLY around Step #2 and label it 'Opportunity Cost'. Remind yourself why Step #3 stays outside the circle: you only had enough time or money for ONE choice, so you only truly gave up the runner-up on Step #2.",
    transfer: {
      setting: "Family weekend trip vote",
      prompt: "Your family has time for one Sunday outing and ranks three destinations: 1st) the state history museum, 2nd) the botanical garden, 3rd) the miniature golf course. Everyone goes to the history museum. What is the family's opportunity cost?",
      choices: [
        "Both the botanical garden and the miniature golf course combined",
        "The miniature golf course because it sat at the bottom of the list",
        "Visiting the botanical garden, the next-best outing given up",
      ],
      correct: 2,
    },
    show: {
      prompt: "Amara earns one $10 gift card and ranks her choices: 1st) a tabletop puzzle, 2nd) a packet of wildflower seeds, 3rd) a set of metallic stickers. After she buys the puzzle, which choice correctly names her opportunity cost and explains why the stickers are not part of it?",
      choices: [
        "The tabletop puzzle is her opportunity cost because she traded a $10 card to acquire it.",
        "The wildflower seeds are her opportunity cost because they were her next-best option; with $10 she could never have bought both the seeds and the stickers.",
        "Both the wildflower seeds and the metallic stickers form her opportunity cost because she walked away without either.",
      ],
      correct: 1,
      rubric: {
        what: "identifying the opportunity cost as the single next-best alternative in a three-option choice",
        notYet: "Names the chosen item itself or lumps every skipped option together as the opportunity cost.",
        partly: "Points to the #2 alternative accurately, needing a cue to explain why the #3 skipped option is excluded.",
        yes: "Names the single #2 next-best option as the opportunity cost and clearly distinguishes it from lower-ranked skipped choices.",
      },
    },
  },

  "aivo.social-studies.4.push-pull-migration": {
    materials: "two-column Push and Pull sorting mat, regional migration story cards, and arrow strips on a state map",
    stimulus:
      "Historical Migration Case — 1930s Plains to Western Valleys\nDuring the 1930s, multi-year drought and blinding dust storms ruined wheat farms across parts of the southern Great Plains, leaving many families unable to pay bank loans. Rumors and handbills advertised steady harvest jobs, milder winters, and irrigated fruit valleys farther west. Tens of thousands of families loaded trucks and migrated to start new lives in western farming towns.",
    teach:
      "Historians understand why people move from one place to another by sorting causes into push factors and pull factors. A push factor is a hardship or problem in a person's home area that pushes them to leave—such as severe drought, ruined harvests, scarce jobs, or unsafe conditions. A pull factor is an attraction or opportunity in a new place that draws people toward it—such as steady factory or orchard wages, fertile land, family members already living there, or good schools. In the 1930s Plains migration, dust storms and failed farms pushed families away from home, while irrigated valleys and advertised harvest jobs pulled them toward western towns. Almost every real migration combines both pushes and pulls.",
    guided: {
      prompt: "Read the 1930s Plains-to-Western-Valleys case. Which pair accurately separates one push factor from one pull factor?",
      choices: [
        "Push factor: multi-year drought and ruined wheat crops; Pull factor: advertised harvest jobs and irrigated fruit valleys",
        "Push factor: milder western winters; Pull factor: blinding dust storms on the Plains",
        "Push factor: loading trucks for travel; Pull factor: unpaid bank loans",
      ],
      correct: 0,
      hint: "Ask which condition drove families OUT of their old home (push) and which condition drew them TOWARD the new region (pull).",
    },
    practice: {
      prompt: "In the late 1800s, many rural families moved from rocky mountain farms into growing river-valley mill cities within their state. Small hillside farms no longer produced enough income to support large families, while new textile mills offered year-round paychecks and neighborhood schools. Which statement accurately identifies the pull factor?",
      choices: [
        "Thin rocky soil that made hillside farming difficult",
        "Year-round mill wages and neighborhood schools in the growing valley cities",
        "Harsh frosts that damaged hillside vegetable gardens",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each historical migration card into the Push Factor column (drives people to leave) or the Pull Factor column (attracts people to a new place).",
      pairs: [
        ["Years of severe drought drying up local wells and pastures", "Push factor"],
        ["New railroad depot opening hundreds of steady town jobs", "Pull factor"],
        ["Closing of the region's main coal mine leaving workers without pay", "Push factor"],
        ["Affordable fertile river-valley land near relatives", "Pull factor"],
      ],
    },
    check: {
      prompt: "A classmate places 'Higher factory wages in the port city' into the Push Factor column because 'wages pushed people to pack their bags.' How would you gently correct that sorting?",
      choices: [
        "Keep it in Push Factor because any job change counts as a push.",
        "Remove it from both columns because money never influences where families move.",
        "Move it to Pull Factor because higher wages are an attraction in the destination city drawing newcomers in, not a hardship driving them out of home.",
      ],
      correct: 2,
    },
    reteach:
      "Picture a heavy suitcase on wheels between an old town on the left and a new town on the right. Stand behind the suitcase in the old town and PUSH it away whenever something bad happens at home—drought, flooding, lost jobs, or overcrowding. Now walk to the new town on the right and PULL the suitcase toward you whenever something promising waits ahead—new jobs, fertile land, safety, or relatives nearby. Checking whether a clue happens in the old home (push) or the new destination (pull) keeps the two columns crystal clear.",
    transfer: {
      setting: "State history museum exhibit",
      prompt: "An exhibit describes how lumber-town families in 1912 relocated to a coastal shipyard after a wildfire destroyed the local sawmill and the shipyard advertised free worker housing and steady wages. Which pair labels both migration causes correctly?",
      choices: [
        "Push: steady shipyard wages; Pull: destroyed sawmill",
        "Push: coastal breezes; Pull: wildfire smoke in the forest",
        "Push: wildfire destroying the local sawmill; Pull: steady shipyard wages and worker housing",
      ],
      correct: 2,
    },
    show: {
      prompt: "In 1885, heavy river flooding washed out crops for three seasons in Oak Bend, while fifty miles away a newly built canal town offered dry building lots, a brick schoolhouse, and grain-warehouse jobs. Which explanation best identifies one push factor and one pull factor behind families moving to the canal town?",
      choices: [
        "Repeated crop-destroying floods in Oak Bend acted as a push factor driving residents away, while dry lots, a schoolhouse, and warehouse jobs acted as pull factors drawing them to the canal town.",
        "Warehouse jobs in the canal town pushed people out of Oak Bend, while river floods pulled them toward the canal.",
        "Both the floods and the brick schoolhouse were push factors because they made families travel fifty miles.",
      ],
      correct: 0,
      rubric: {
        what: "explaining push and pull factors behind a regional migration and sorting factor cards accurately",
        notYet: "Reverses push and pull definitions or describes only where people moved without naming a reason they left or chose the destination.",
        partly: "Identifies either the push factor or the pull factor accurately, needing a cue to connect the matching opposite factor.",
        yes: "Distinguishes push factors (hardships in the origin) from pull factors (opportunities in the destination) accurately across real migration scenarios.",
      },
    },
  },

  "aivo.social-studies.4.resources-shape-work": {
    materials: "regional resource profile cards, occupation matching tokens, and a state natural-resources map",
    stimulus:
      "Regional Resource Profiles\n• Prairie Heartland: Flat land, deep dark topsoil, warm summers with steady spring rain.\n• Rocky Harbor Coast: Sheltered deep bays, cold ocean currents rich with cod and lobster, brisk sea breezes.\n• Evergreen Ridge: Miles of tall pine and fir forests, snow-fed rushing rivers.",
    teach:
      "What a region has in nature—its natural resources like rich soil, ocean bays, thick timber, or underground minerals—strongly shapes the jobs people do there. Look at the Prairie Heartland profile: flat terrain and deep topsoil make large-scale grain farming, tractor repair, and flour milling common local careers. Now compare that to the Rocky Harbor Coast: thin rocky ground is tough for big cornfields, yet sheltered deep bays and cold fish-rich waters support commercial fishing, boatbuilding, and seafood packing. Once you identify a region's main natural resources, you can predict the industries and jobs likely to grow around them.",
    guided: {
      prompt: "Check the Evergreen Ridge profile (miles of tall pine and fir forests and snow-fed rivers). Which cluster of jobs links most directly to those natural resources?",
      choices: [
        "Saltwater lobster trapping and ocean lighthouse repair",
        "Forestry, sawmill work, lumber hauling, and paper making",
        "Desert cactus farming and deep-sea coral diving",
      ],
      correct: 1,
      hint: "Look at the primary resource named in Evergreen Ridge—dense pine and fir trees—and ask what jobs turn trees into goods.",
    },
    practice: {
      prompt: "A newly mapped region called Copper Basin has rugged dry hills rich in copper ore and abundant year-round sunshine, but no ocean coast or dense forests. Which industry prediction is best supported by its resources?",
      choices: [
        "Commercial whale watching and wooden schooner building, supported by dry hills",
        "Maple-syrup tapping and deep-water shrimp trawling, supported by sunshine",
        "Copper mining and solar-power generation, directly supported by mineral ore and bright sunshine",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Connect each regional natural resource to the common local industry it most directly supports.",
      pairs: [
        ["Deep, fertile prairie topsoil and level plains", "Wheat farming and grain-elevator operations"],
        ["Cold coastal bays teeming with fish and shellfish", "Commercial fishing and boatbuilding"],
        ["Dense stands of cedar, pine, and fir trees", "Timber harvesting and sawmill carpentry"],
        ["Rich underground veins of iron and limestone", "Mining and quarry stonework"],
      ],
    },
    check: {
      prompt: "Compare two regions: the fertile River Delta and the forested Pine Highlands. Why do the two regions develop different main industries?",
      choices: [
        "Each region's distinct natural resources—rich alluvial soil in the delta versus tall timber in the highlands—create opportunities for different kinds of work.",
        "Workers in highland forests are not permitted to eat crops grown in river deltas.",
        "River deltas have no natural resources at all, so residents rely only on imported timber.",
      ],
      correct: 0,
    },
    reteach:
      "Use a simple 'Resource -> Work' bridge whenever you read about a place. Step 1: Circle the biggest natural gift in the landscape (soil, fish-filled water, trees, wind, minerals, or oil). Step 2: Ask, 'How do people harvest, process, or transport that gift?' For example: fertile soil -> farming, grain hauling, food packing; ocean bays -> fishing, dock shipping, boat repair. Every solid job prediction names the exact natural resource that anchors it.",
    transfer: {
      setting: "Regional career fair booth",
      prompt: "At a state career fair, a display describes High Wind Plateau: treeless open rangeland with strong steady winds 300 days a year and grassy pastures. Which pair of local industries fits High Wind Plateau best?",
      choices: [
        "Wind-turbine maintenance and cattle ranching, backed by steady winds and open grassland",
        "Deep-sea tuna canning and cedar logging, backed by treeless rangeland",
        "River-barge piloting and tropical banana farming, backed by cool upland breezes",
      ],
      correct: 0,
    },
    show: {
      prompt: "A student compares Coastal Bay (deep ocean harbor, rich fisheries) with Sun Valley (fertile irrigated soil, warm sunny summers), then predicts work for a third region called Granite Peaks (steep granite cliffs, snowy winter slopes, clear mountain lakes). Which statement connects all three regions accurately?",
      choices: [
        "Coastal Bay supports wheat combines, Sun Valley supports lobster boats, and Granite Peaks supports flat-land rice paddies.",
        "Coastal Bay supports fishing and harbor shipping, Sun Valley supports fruit and vegetable farming, and Granite Peaks likely supports granite quarrying and winter ski tourism backed by its stone and snowy slopes.",
        "All three regions will have identical jobs because natural resources rarely influence what industries grow in a state.",
      ],
      correct: 1,
      rubric: {
        what: "linking regional natural resources to common occupations and predicting an industry for a new region",
        notYet: "Matches occupations randomly to regions without connecting jobs to the soil, water, timber, mineral, or climate resources present.",
        partly: "Connects resources to jobs for familiar regions like farmland or coast, needing a cue to predict an industry for a third described region.",
        yes: "Accurately connects natural resources to local jobs across two example regions and predicts a fitting industry for a third region by naming its key resource.",
      },
    },
  },

  "aivo.social-studies.4.rights-responsibilities": {
    materials: "two-column Rights and Responsibilities card deck, community scenario strips, and civic-pair mats",
    stimulus:
      "Community Civic Guide — Cedar Grove\nRights are freedoms or fair protections community members hold, such as speaking respectfully at a town meeting, borrowing books from the public library, and using public parks safely.\nResponsibilities are duties community members share so everyone can enjoy those rights, such as listening without interrupting others, returning library books on time, obeying crosswalk rules, and keeping parks clean.",
    teach:
      "Rights and responsibilities travel together like two sides of the same coin. A right protects what you are free to do or enjoy as a community member—for instance, sharing your opinion at a neighborhood meeting or checking out books from the public library. A responsibility is the duty you carry so your neighbors can enjoy the exact same rights—such as listening politely while another neighbor speaks, returning borrowed books undamaged so the next reader can use them, and obeying traffic signals to keep streets safe. Without shared responsibilities, everyone's community rights quickly break down.",
    guided: {
      prompt: "Look at the Cedar Grove Community Civic Guide. Which everyday action pairs a community right with the responsibility that travels directly with it?",
      choices: [
        "Right: leaving trash on picnic tables; Responsibility: avoiding public parks altogether",
        "Right: borrowing free books from the public library; Responsibility: ignoring due dates whenever you like a book",
        "Right: using public parks safely; Responsibility: picking up litter and following playground safety signs",
      ],
      correct: 2,
      hint: "Find the pair where the responsibility directly protects the shared space or freedom named in the right.",
    },
    practice: {
      prompt: "During a neighborhood council meeting about building a new skatepark, Priya gets two minutes at the microphone to share why she wants beginner ramps. Afterward, she sits quietly while an older neighbor shares concerns about evening noise. Which civic pair is Priya demonstrating?",
      choices: [
        "The right to voice her opinion in public and the responsibility to listen respectfully to others' views",
        "The right to change traffic laws alone and the responsibility to pay store sales tax",
        "The right to ignore community meetings and the responsibility to build ramps herself",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each everyday community action into whether it demonstrates exercising a Right or carrying out a Responsibility.",
      pairs: [
        ["Sharing your viewpoint peacefully at a town-hall listening session", "Community right"],
        ["Stopping at red crosswalk signals and wearing a helmet on bike lanes", "Community responsibility"],
        ["Checking out science books and using study tables at the public library", "Community right"],
        ["Returning borrowed books on time and shelving reference books neatly", "Community responsibility"],
      ],
    },
    check: {
      prompt: "Marcus says, 'My right to ride my bike on the neighborhood greenway means I can weave around walkers without ringing my bell.' Why does Marcus's view miss half of civic membership?",
      choices: [
        "Kids do not hold any rights on public trails until they turn eighteen.",
        "His right to use the shared trail travels with the responsibility to ride safely and respect walkers' equal right to the path.",
        "Walking on a public greenway is a responsibility, while biking is never allowed.",
      ],
      correct: 1,
    },
    reteach:
      "Whenever you spot a community scenario, run a two-question Civic Check. Question 1: 'What freedom or shared protection is someone enjoying here?' That names the RIGHT (such as speaking up, using a public park, or attending school safely). Question 2: 'What careful habit keeps that freedom working for everyone else too?' That names the RESPONSIBILITY (listening politely, packing out trash, obeying safety rules). Pairing every 'I may...' right with an 'I should...' responsibility makes community life fair.",
    transfer: {
      setting: "Public recreation pool",
      prompt: "Everyone in Riverview has the right to swim during open public hours at the town pool. Which action best shows a matching community responsibility in action?",
      choices: [
        "Running along the wet tile deck to claim a diving spot before younger swimmers",
        "Walking carefully on the wet deck and following lifeguard whistle signals so every swimmer stays safe",
        "Bringing glass bottles onto the pool steps because public pools belong to everyone",
      ],
      correct: 1,
    },
    show: {
      prompt: "A fourth grader prepares two examples for a civic poster: one showing a community right in action and one showing a community responsibility in action. Which pair is complete and accurate?",
      choices: [
        "Right: paying library overdue fines; Responsibility: reading comic books on Saturday",
        "Right: cutting in front of younger students at the drinking fountain; Responsibility: deciding which books neighbors may borrow",
        "Right: attending a public school board meeting to share an idea about recess equipment; Responsibility: obeying neighborhood bike-lane laws and recycling cans at the park",
      ],
      correct: 2,
      rubric: {
        what: "distinguishing community rights from responsibilities and matching each to an everyday example",
        notYet: "Treats rights as unlimited personal wishes or reverses examples of rights and responsibilities.",
        partly: "Lists accurate rights or responsibilities, needing a cue to provide concrete everyday actions that pair both sides.",
        yes: "Names distinct community rights and responsibilities accurately and matches each to a clear real-life example in action.",
      },
    },
  },

  "aivo.social-studies.4.state-eras-timeline": {
    materials: "horizontal four-era timeline strip, continuous Indigenous-nations ribbon band, and dated state event cards",
    stimulus:
      "State History Era Timeline Model\n[Continuous Band Across ALL Eras -> Indigenous Nations: living, governing, adapting, and thriving from earliest times through today]\nEra 1: Indigenous Nations Before European Arrival -> Era 2: Newcomers & Settlement -> Era 3: Statehood & Growth -> Era 4: Modern State Today",
    teach:
      "Historians organize a state's long story into major eras on a timeline so we can see how communities changed over centuries. Four key eras shape a state timeline: Indigenous Nations before outside settlement, Newcomers and Settlement, Statehood and Growth, and Today. Look closely at the continuous ribbon running along the entire bottom of our timeline model: Indigenous nations did NOT disappear when settlers arrived or when statehood began! Sovereign Indigenous nations have lived on these lands from the earliest era straight through settlement, statehood, and right into today as active citizens, governments, and neighbors. Placing dated event cards into the right era while keeping that continuous Indigenous strand visible tells a truthful, complete state story.",
    guided: {
      prompt: "Look at the State History Era Timeline Model. Why is the Indigenous Nations strand drawn as a continuous band stretching through every era all the way to Today?",
      choices: [
        "Because Indigenous peoples and nations continued living, governing, and shaping the state across every era and remain vibrant communities today",
        "Because statehood took place before any Indigenous nations lived in North America",
        "Because timelines can only be drawn with a single solid color from left to right",
      ],
      correct: 0,
      hint: "Notice what a continuous band shows about whether Indigenous communities ended in Era 1 or continued through every later era.",
    },
    practice: {
      prompt: "You draw a state event card that reads: 'In 1848, voters approve the state's first constitution and Congress admits the territory as a new state in the Union.' Into which era on the timeline does this card belong?",
      choices: [
        "Era 1: Indigenous Nations Before European Arrival",
        "Era 4: Modern State Today",
        "Era 3: Statehood & Growth",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Place each state history event card into its matching era on the illustrated timeline.",
      pairs: [
        ["Native villages build seasonal river trade networks centuries before European ships arrive", "Era 1: Indigenous Nations Before European Arrival"],
        ["Early fur-trading posts and pioneer wagon towns grow beside river crossings", "Era 2: Newcomers & Settlement"],
        ["Delegates write a state constitution and build the first state capitol building", "Era 3: Statehood & Growth"],
        ["Solar microgrids, state universities, and tribal cultural centers serve residents this year", "Era 4: Modern State Today"],
      ],
    },
    check: {
      prompt: "A classmate draws a state timeline with four separate boxes in this order: '1. Statehood -> 2. Indigenous Nations -> 3. Today -> 4. Newcomers & Settlement' and stops the Indigenous Nations box completely after Box 2. Which two corrections fix this timeline?",
      choices: [
        "Keep Statehood first, move Newcomers & Settlement to the end, and drop Today so the timeline covers only historical events from the 1800s.",
        "Order the eras chronologically (Indigenous Nations -> Newcomers & Settlement -> Statehood -> Today) and extend the Indigenous Nations band continuously through Today.",
        "Place Today on the far left so the newest events come first, and keep Indigenous Nations limited strictly to Box 1 before European arrival.",
      ],
      correct: 1,
    },
    reteach:
      "Lay four index cards left-to-right from oldest to newest: (1) Indigenous Nations Before European Arrival, (2) Newcomers & Settlement, (3) Statehood & Growth, and (4) Today. Next, tape one long colored ribbon right underneath ALL FOUR cards labeled 'Indigenous Nations: Past to Present' so you visually see that Indigenous history never cuts off when later eras begin. When you get an event card, ask 'Did this happen before newcomers arrived, during early towns, when the state joined the Union, or in modern life?' and place it above the matching card.",
    transfer: {
      setting: "Local history library display",
      prompt: "A town museum displays four unlabeled plaques: (A) a 2022 state robotics championship trophy, (B) an 1819 settler ferry landing map, (C) a 1,000-year-old Indigenous pottery vessel, and (D) an 1858 first governor's oath. Which order arranges them from earliest era to most recent?",
      choices: [
        "D -> B -> C -> A",
        "B -> C -> D -> A",
        "C -> B -> D -> A",
      ],
      correct: 2,
    },
    show: {
      prompt: "You are creating an illustrated state-era timeline and receive this event card: 'This spring, a state-recognized tribal council opens a new language-immersion school alongside state public schools.' How should your timeline order the eras and handle this card?",
      choices: [
        "Sequence Indigenous Nations -> Newcomers & Settlement -> Statehood -> Today with a continuous Indigenous-nations band, and place the new language-immersion school in Today along that continuing band.",
        "Place the language-immersion school in Era 1 because every Indigenous event belongs before newcomers arrived.",
        "Start the timeline at Newcomers & Settlement and place Statehood after Today.",
      ],
      correct: 0,
      rubric: {
        what: "sequencing state history eras accurately with a continuous Indigenous-nations strand and placing event cards",
        notYet: "Places eras out of chronological order or portrays Indigenous nations as ending before settlement and statehood.",
        partly: "Orders the four eras correctly and places an event card, needing a cue to show Indigenous nations continuing through Today.",
        yes: "Sequences all four state eras chronologically, represents Indigenous nations as a continuous band through Today, and places event cards accurately.",
      },
    },
  },

  "aivo.social-studies.4.state-government-parts": {
    materials: "three-branch state government reference cards (Governor, State Legislature, State Courts) and civic-action slips",
    stimulus:
      "Three Parts of State Government\n• State Legislature (Senators & Representatives): Writes, debates, and votes on new state laws and the state budget.\n• Governor (Executive Branch): Signs or vetoes state bills, runs state agencies (parks, highways, emergency management), and carries out state laws.\n• State Courts (Judges & Juries): Settle legal disputes under state law, interpret the state constitution, and decide whether state laws were followed fairly.",
    teach:
      "Just like the United States national government, every state divides power among three distinct parts so no single person holds total control. The state legislature—made up of elected representatives and senators—writes, debates, and votes on state bills and approves how state taxes are spent. The governor leads the executive branch, signing bills into law (or vetoing them) and directing state agencies like highway crews and state parks. State courts form the judicial branch, where judges and juries interpret the state constitution and resolve disputes fairly under state law. Matching any civic headline to who writes laws, who carries them out, or who judges disputes lets you identify the right branch immediately.",
    guided: {
      prompt: "After lawmakers pass a new bill requiring reflective markers along state bike paths, the bill arrives on a desk to be signed into law or vetoed. Which part of state government carries out this job?",
      choices: [
        "The state courts",
        "The governor",
        "The city library board",
      ],
      correct: 1,
      hint: "Check the three-branch reference chart to see who signs or vetoes state bills after lawmakers vote on them.",
    },
    practice: {
      prompt: "Two neighboring counties disagree over whether a newly passed state water rule matches the wording of the state constitution, and they bring a lawsuit for an official ruling. Which part of state government handles this situation?",
      choices: [
        "State courts, because judges interpret the state constitution and settle legal disputes",
        "The governor, because the governor writes court verdicts for county lawsuits",
        "The state legislature, because lawmakers act as trial juries during state lawsuits",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each state government action to the branch or official responsible for doing it.",
      pairs: [
        ["Debating and voting on a new state school-funding bill", "State legislature"],
        ["Signing a passed state bill and directing state emergency agencies after a storm", "Governor"],
        ["Ruling on whether a state rule follows the state constitution", "State courts"],
        ["Approving the state's yearly budget of taxes and spending", "State legislature"],
      ],
    },
    check: {
      prompt: "A fourth grader asks, 'If the governor sees a highway safety problem, can the governor simply write and pass a new state traffic law alone?' Which answer accurately describes how state government parts work?",
      choices: [
        "Yes, because the governor runs both the state legislature and the state courts.",
        "No, because only state court judges have the power to write new state traffic laws.",
        "No, because the governor can propose an idea, but the state legislature must write and pass the bill before the governor signs it.",
      ],
      correct: 2,
    },
    reteach:
      "Use three action verbs to lock in the three parts of state government: MAKE, CARRY OUT, and JUDGE. The State Legislature MAKES laws (lawmakers debate and vote). The Governor CARRIES OUT laws (signs or vetoes bills and leads state agencies like highways and parks). State Courts JUDGE laws (judges and juries settle disputes and check laws against the state constitution). Whenever you read a real state news scenario, spot the main verb—making, carrying out, or judging—and point right to that branch.",
    transfer: {
      setting: "State capitol field trip",
      prompt: "During a tour of the state capitol, your class watches elected senators and representatives debate whether to make the monarch butterfly the official state insect and hold a roll-call vote. Which part of state government are you observing?",
      choices: [
        "The state legislature debating and voting on a state bill",
        "The governor issuing an emergency storm warning",
        "The state supreme court hearing an appeal",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read these three state headlines: (1) Elected lawmakers vote to expand state park trails; (2) The state's chief executive signs the bill and directs park rangers to build the trails; (3) Judges hear a case over a property boundary beside the trail. Which matching order names the three parts of state government?",
      choices: [
        "(1) Governor, (2) State courts, (3) State legislature",
        "(1) State legislature, (2) Governor, (3) State courts",
        "(1) State courts, (2) State legislature, (3) Governor",
      ],
      correct: 1,
      rubric: {
        what: "identifying the governor, state legislature, and state courts and matching real situations to each branch",
        notYet: "Mixes up lawmaking, executive leadership, and judicial duties when given everyday state government scenarios.",
        partly: "Identifies two branches accurately, needing a cue to distinguish the governor's executive duties from legislative lawmaking.",
        yes: "Accurately matches the governor, state legislature, and state courts to their main jobs across both definitions and real scenarios.",
      },
    },
  },

  "aivo.social-studies.4.state-landforms-settlement": {
    materials: "state physical-relief map with legend, clear settlement-dot overlay, and landform-to-town T-chart",
    stimulus:
      "Physical Map Summary — Cascade & Riverbend Region\n• Green lowland valley along the Wide River: flat fertile soil, gentle barge water -> 14 towns and the state capital.\n• Deep Coastal Bay on the western edge: calm natural harbor protected from ocean storms -> 6 busy port towns.\n• High Jagged Granite Range in the center: steep cliffs, narrow snowy passes -> 1 tiny mining village.\n• Dry Alkaline Flats in the southeast: sparse springs, salty soil -> scattered ranches only.",
    teach:
      "A physical map uses colors, shading, and symbols to show Earth's natural features—mountains, river valleys, coastal bays, plains, and deserts. When you lay a town map over a physical map, a strong geographic pattern jumps out: people settle where landforms provide water, level building ground, fertile soil, or easy travel routes. In the Cascade & Riverbend map summary, fourteen towns clustered along the Wide River valley for drinking water, farming soil, and boat transport, while six port towns grew beside the sheltered Coastal Bay. Meanwhile, steep granite peaks and dry alkaline flats held far fewer people because building roads, farming, and finding fresh water there is much harder.",
    guided: {
      prompt: "Study the Cascade & Riverbend Physical Map Summary. Which two landforms clearly attracted the heaviest town settlement, and why?",
      choices: [
        "High Jagged Granite Range and Dry Alkaline Flats, because steep cliffs and salty flats make travel effortless",
        "Only the Dry Alkaline Flats, because cities never build near rivers or bays",
        "The Wide River lowland valley and the Deep Coastal Bay, because they offered flat fertile land, fresh water, and sheltered shipping harbors",
      ],
      correct: 2,
      hint: "Compare the town counts listed next to each of the four landforms on the physical map summary.",
    },
    practice: {
      prompt: "On a physical map of a neighboring state, dark brown shading marks a rugged 11,000-foot mountain chain with only one winding pass, while light green shading marks a broad river plain intersecting two navigable streams. Where would geographers expect the state's largest trading city to have grown?",
      choices: [
        "On the highest rugged peak, because thin air helps freight wagons climb faster",
        "At the junction of the two navigable streams on the broad river plain, where water routes and level ground meet",
        "Equally spread across every rocky ridge, because physical landforms do not influence town locations",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each physical-map landform to the way it most likely shaped human settlement.",
      pairs: [
        ["Broad river floodplain with rich soil and flat banks", "Clustered farming towns and river-barge landings"],
        ["Sheltered deep-water coastal bay", "Busy port city for ships and fishing fleets"],
        ["Steep, snow-covered mountain ridge", "Few small villages tucked near rare low passes"],
        ["Hot, water-scarce desert basin", "Sparse settlement concentrated near rare oases or springs"],
      ],
    },
    check: {
      prompt: "A physical map shows three towns lined up neatly along the base of a mountain ridge right where swift mountain rivers flatten out into a valley. What landform explanation best accounts for that line of towns?",
      choices: [
        "Settlers chose spots where rushing river water met level valley land, providing waterpower, fresh water, and easier travel routes.",
        "Town planners placed towns in a straight line solely to match the border of the map page.",
        "Mountains always have warmer winters than flat valleys, so towns avoid riverbanks.",
      ],
      correct: 0,
    },
    reteach:
      "Read a physical map like an early town builder packing a checklist of three needs: Water, Flat Ground, and a Travel Path. First, check the map legend so you know what green lowlands, blue rivers/bays, and brown mountain ridges represent. Next, point to two landforms on the map and run the checklist on each one. A river valley checks Water, Flat Ground, and Travel Path—so towns bloom there! A steep rocky ridge fails Flat Ground and Travel Path—so few towns appear until engineers blast passes.",
    transfer: {
      setting: "State park trail overlook",
      prompt: "From a scenic overlook, you study a physical map of a coastal peninsula. A rocky cliff shoreline faces pounding ocean surf on the west, while a calm sandy bay with a freshwater creek inlet lies on the east. Where did the historic fishing town most likely form?",
      choices: [
        "On the pounding west cliffs where boats could never anchor safely",
        "Along the calm eastern bay near the freshwater creek inlet, where boats had shelter and residents had drinking water",
        "Far inland away from both the bay and the freshwater creek",
      ],
      correct: 1,
    },
    show: {
      prompt: "Inspect a physical map showing the Fertile Delta Plains (green lowlands along a wide river), Cedar Harbor (deep coastal bay), and Dry Mesa (high rocky plateau with no streams). Which statement accurately names two landforms and explains how one shaped settlement?",
      choices: [
        "Two landforms on the map are Dry Mesa and rocky cliffs; those steep highland areas shaped settlement by giving early ports wide dry shelves above high tides.",
        "Two landforms on the map are state highways and capitol halls; physical maps show political buildings rather than rivers, coastal bays, or desert mesas.",
        "Two landforms on the map are the Fertile Delta Plains and Cedar Harbor; the river plain shaped settlement by offering flat farmland, fresh water, and boat transport.",
      ],
      correct: 2,
      rubric: {
        what: "reading a physical map to name two landforms and explaining how a landform shaped settlement",
        notYet: "Names towns without identifying physical landforms from the map or disconnects settlement from water, terrain, or travel access.",
        partly: "Identifies two landforms accurately from a physical map, needing a cue to explain how one landform attracted or limited settlement.",
        yes: "Reads physical-map features accurately to name two landforms and clearly explains how a landform shaped where people settled.",
      },
    },
  },

  "aivo.social-studies.4.two-accounts-compare": {
    materials: "paired primary-source excerpt cards, two-circle Venn diagram mat, and speaker-role clue strips",
    stimulus:
      "Two Accounts of the June 1884 Riverbend Railroad Opening\nAccount A (Grain Merchant's Newspaper Letter, June 1884): 'At last the iron locomotive rolled into Riverbend on June 14! Now my wheat sacks reach the capital in six hours instead of four muddy days by wagon. Our town's trade will double this autumn!'\nAccount B (Stagecoach Driver's Diary, June 1884): 'The loud steam train reached Riverbend on June 14 and spooked my team of horses twice. Passengers are already buying train tickets instead of stage seats, and cinders from the smokestack scorched dry grass along Miller's fence.'",
    teach:
      "When two people witness the exact same historical event in their state, their accounts often agree on core facts yet tell very different stories. Compare Account A and Account B from June 14, 1884 in Riverbend. Both sources agree on the core event: the new steam railroad arrived in Riverbend on June 14. Yet the grain merchant celebrates quicker shipping and doubled trade, while the stagecoach driver focuses on frightened horses, scorching cinders, and losing passengers. Historians look at each teller's role and daily stake to explain why two accounts highlight different details—comparing both gives us a fuller picture than reading just one.",
    guided: {
      prompt: "Compare Account A and Account B about the Riverbend railroad opening. What is one clear difference in what the two accounts tell?",
      choices: [
        "Account A highlights faster wheat shipping and business growth, while Account B highlights spooked horses, scorched grass, and lost stagecoach passengers",
        "Account A says the train arrived in June 1884, while Account B says no railroad was ever built in Riverbend",
        "Account A was written by a modern textbook author, while Account B describes an ocean steamship",
      ],
      correct: 0,
      hint: "Notice what effects of the train the merchant chooses to describe versus what effects the stagecoach driver records.",
    },
    practice: {
      prompt: "Why do the grain merchant (Account A) and the stagecoach driver (Account B) remember the exact same June 14 train arrival so differently?",
      choices: [
        "One writer must have completely forgotten what month the train rolled into town.",
        "Their jobs gave them opposite stakes: the train helped the merchant ship wheat cheaply, while it threatened the stagecoach driver's livelihood.",
        "Diary entries are always fictional, whereas newspaper letters never contain opinions.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each detail from the Riverbend 1884 sources into whether it appears in Both Accounts, Account A Only (Merchant), or Account B Only (Stagecoach Driver).",
      pairs: [
        ["The steam train arrived in Riverbend on June 14, 1884", "Both accounts"],
        ["Wheat sacks can reach the capital in six hours instead of four muddy days", "Account A only (Merchant)"],
        ["Locomotive cinders scorched grass and horses were spooked", "Account B only (Stagecoach Driver)"],
        ["Passengers switched from stagecoach seats to train tickets", "Account B only (Stagecoach Driver)"],
      ],
    },
    check: {
      prompt: "Two 1921 town records describe a new paved highway replacing a narrow dirt bridge. A fruit grower writes, 'Our peach crates finally reach market unbruised!' A toll-ferry owner writes, 'Not a single wagon paid to cross my river boat this week.' What explains the contrast between these two accounts?",
      choices: [
        "The fruit grower and ferry owner are describing two completely unrelated counties.",
        "The ferry owner never noticed that a new highway had been paved.",
        "Each writer reports how the same highway affected their own work—helping the grower ship peaches while ending business for the ferry owner.",
      ],
      correct: 2,
    },
    reteach:
      "Draw a simple two-ring Venn diagram whenever you compare two accounts of one state event. Put the shared fact both sources confirm inside the middle overlap (for instance, 'Train reached Riverbend on June 14, 1884'). Put what only Speaker 1 emphasizes in the left ring, and what only Speaker 2 emphasizes in the right ring. Finally, write each speaker's role or job right above their ring. Looking at the role labels immediately explains why each person noticed different gains or worries.",
    transfer: {
      setting: "State park centennial display",
      prompt: "Two 1936 letters describe the creation of Pine Hollow State Park. A city camper writes, 'Families finally have shaded trails and clean picnic shelters to visit!' A local timber contractor writes, 'Putting those acres inside park fences closed off trees our crew hoped to harvest.' Which statement compares the accounts accurately?",
      choices: [
        "Both letters refer to the same new state park, yet the camper emphasizes public recreation while the contractor emphasizes lost logging access because of their different roles.",
        "The camper and the contractor disagree on whether Pine Hollow has any trees at all.",
        "Only the camper's letter can be used by historians because contractors never visit parks.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read two accounts of an 1898 town electric streetcar launch: (1) A factory worker writes, 'I now ride ten blocks dry and warm instead of walking through sleet.' (2) A livery-stable owner writes, 'Overhead wires clutter Main Street, and fewer visitors are renting buggies.' Which comparison best points out a difference and gives a reason for it?",
      choices: [
        "Both writers disliked the 1898 streetcar equally because factory workers preferred walking through sleet and stable owners wanted louder electrical poles on Main Street.",
        "The two accounts must describe completely different towns because the worker writes about winter sleet while the stable owner writes about rental buggies on Main Street.",
        "The worker praises a dry, warmer commute while the stable owner criticizes wire clutter and lost buggy rentals—reflecting how the streetcar helped commuters yet rivaled stables.",
      ],
      correct: 2,
      rubric: {
        what: "comparing two accounts of a state or regional event, spotting a difference, and explaining why they differ",
        notYet: "Treats one account as true and dismisses the other without identifying what each emphasizes or why their roles shape their view.",
        partly: "Points out one real difference between the two accounts, needing a cue to connect that difference to the tellers' roles or stakes.",
        yes: "Identifies shared facts and a concrete difference between two accounts and offers a logical reason tied to the writers' roles or experiences.",
      },
    },
  },

  "aivo.social-studies.4.unit-price-deal": {
    materials: "unit-price division strips, grocery package comparison cards, and play coins or base-ten decimal models",
    stimulus:
      "Smart Shopper Unit-Price Guide\nUnit Price = Total Package Price ÷ Number of Units\nWorked Check — Granola Bars:\n• Small Pack: 6 bars for $3.00 -> $3.00 ÷ 6 = $0.50 per bar\n• Family Pack: 10 bars for $4.00 -> $4.00 ÷ 10 = $0.40 per bar\nComparison: $0.40 < $0.50, so the Family Pack saves $0.10 per bar.",
    teach:
      "A lower total sticker price does not always mean a better bargain—to compare two package sizes fairly, find the unit price, or the cost of ONE single item. Divide the total price by the number of units inside the package: Unit Price = Total Price ÷ Number of Units. In the granola-bar guide, the 6-pack costs less upfront ($3.00 vs. $4.00), yet dividing shows $3.00 ÷ 6 = $0.50 per bar, whereas the 10-pack is $4.00 ÷ 10 = $0.40 per bar. Paying $0.40 instead of $0.50 per bar makes the 10-pack the better deal. Always compute both unit prices before choosing, because occasionally a smaller pack actually wins!",
    guided: {
      prompt: "A school-supply aisle sells a 4-pack of notebooks for $6.00 and an 8-pack of the same notebooks for $10.00. Which choice finds both unit prices accurately and names the better deal?",
      choices: [
        "4-pack is $2.00 per notebook and 8-pack is $2.00 per notebook, so they tie.",
        "4-pack is $1.50 per notebook ($6.00 ÷ 4) and 8-pack is $1.25 per notebook ($10.00 ÷ 8), so the 8-pack is the better deal.",
        "4-pack is the better deal solely because $6.00 is smaller than $10.00.",
      ],
      correct: 1,
      hint: "Divide $6.00 by 4 notebooks, then divide $10.00 by 8 notebooks, and compare the cost of a single notebook.",
    },
    practice: {
      prompt: "Your teacher compares glue-stick packs: Box A has 5 glue sticks for $4.00, and Box B has 12 glue sticks for $7.20. Which package gives the better unit price, supported by the math?",
      choices: [
        "Box A, because $4.00 minus 5 is smaller than $7.20 minus 12",
        "Box A, because $4.00 ÷ 5 = $0.50 per stick while Box B costs $0.90 per stick",
        "Box B, because $7.20 ÷ 12 = $0.60 per stick compared with $4.00 ÷ 5 = $0.80 per stick",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each package price tag to its exact unit price (total price divided by item count).",
      pairs: [
        ["3 juice boxes for $1.50", "$0.50 per unit"],
        ["8 pencils for $2.00", "$0.25 per unit"],
        ["5 folders for $5.00", "$1.00 per unit"],
        ["4 erasers for $1.60", "$0.40 per unit"],
      ],
    },
    check: {
      prompt: "At a produce stand, a 6-apple bag costs $3.60 and a 10-apple bag costs $6.50. A shopper grabs the 10-apple bag saying, 'The bigger bag is always cheaper per apple.' What does the unit-price math show?",
      choices: [
        "The 6-apple bag is actually the better deal: $3.60 ÷ 6 = $0.60 per apple, whereas $6.50 ÷ 10 = $0.65 per apple.",
        "The 10-apple bag is cheaper because $6.50 ÷ 10 = $0.50 per apple.",
        "Both bags cost exactly $0.60 per apple, so package size makes no difference.",
      ],
      correct: 0,
    },
    reteach:
      "Think of unit price as 'One-Item Cost'. Write a fraction-style bar with DOLLARS on top and COUNT on the bottom: Price ÷ Count. If 4 cans cost $3.20, turn $3.20 into 320 cents and divide 320 ÷ 4 = 80 cents ($0.80 per can). Converting dollars to cents makes whole-number division super clear! Compute the cents-per-item for Package 1, compute the cents-per-item for Package 2, and pick the lower per-item number—never assume the bigger or smaller box wins without dividing.",
    transfer: {
      setting: "Neighborhood pet-supply aisle",
      prompt: "You are buying canned cat food for a shelter drive. Pack X offers 4 cans for $3.20, and Pack Y offers 10 cans for $7.50. Which option is the better value per can?",
      choices: [
        "Pack X, because $3.20 is less money than $7.50 even though each can costs $0.80",
        "Pack Y, because $7.50 ÷ 10 = $0.75 per can, which beats Pack X at $3.20 ÷ 4 = $0.80 per can",
        "Pack X, because 4 cans divide into $3.20 to make $0.70 per can",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare two boxes of washable markers: Small Box holds 6 markers for $4.80, and Studio Box holds 9 markers for $6.30. Which choice identifies the better deal and justifies it with accurate per-unit math?",
      choices: [
        "Studio Box is the better deal because $6.30 ÷ 9 = $0.70 per marker, which is $0.10 less than Small Box at $4.80 ÷ 6 = $0.80 per marker.",
        "Small Box is the better deal because $4.80 ÷ 6 = $0.60 per marker, beating Studio Box at $0.90 per marker.",
        "Studio Box is the better deal solely because 9 markers is 3 more markers than 6 markers.",
      ],
      correct: 0,
      rubric: {
        what: "computing unit prices of two package sizes and justifying the better deal with division",
        notYet: "Picks a package solely by lower sticker price or larger quantity without computing cost per single unit.",
        partly: "Identifies the better deal accurately, needing a cue to show both division steps and compare the two unit prices.",
        yes: "Divides total price by item count accurately for both packages, selects the lower unit price, and justifies the pick with the exact math.",
      },
    },
  },

  "aivo.social-studies.4.weeks-to-goal": {
    materials: "weekly savings ladder grid, goal-tracker cards, and play dollar bills",
    stimulus:
      "Savings Plan Worked Model — $36 Skateboard Helmet\n• Starting Savings: $0 | Remaining Goal: $36\n• Plan A ($6 saved per week): $36 ÷ $6 = 6 weeks\n• Plan B ($9 saved per week): $36 ÷ $9 = 4 weeks (raising weekly saving by $3 cuts 2 weeks off the wait!)\n• Remainder Check ($5 saved per week): 7 weeks = $35 (still $1 short), so you need 8 full weeks ($40) to buy the helmet.",
    teach:
      "A clear savings plan turns a big purchase into steady weekly steps. First, subtract any money you already have from your goal price to find the remaining amount needed. Second, divide that remaining amount by how much you plan to save each week: Weeks Needed = Remaining Goal ÷ Weekly Savings. If the division leaves a remainder—like saving $5 a week toward a $36 helmet, where 7 weeks gives only $35—round UP to the next full week (8 weeks) so you have enough cash at the register. And notice how changing your weekly amount changes your timeline: boosting weekly savings from $6 to $9 shrinks a 6-week wait down to 4 weeks!",
    guided: {
      prompt: "Elena wants to buy a $45 watercolor art kit, starts with $0, and plans to save $5 every week from chores. How many weeks will she need to reach her $45 goal?",
      choices: [
        "7 weeks",
        "8 weeks",
        "9 weeks",
      ],
      correct: 2,
      hint: "Divide her $45 total goal by the $5 she puts into her jar each week.",
    },
    practice: {
      prompt: "Mateo wants a $48 pair of soccer cleats and already has $12 saved in his envelope. If he saves $6 every week from now on, how many more weeks will it take to reach $48?",
      choices: [
        "6 weeks, because he still needs $36 ($48 − $12) and $36 ÷ $6 = 6",
        "8 weeks, because $48 ÷ $6 = 8 regardless of the $12 he already saved",
        "10 weeks, because $48 + $12 = $60 and $60 ÷ $6 = 10",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each savings goal and weekly savings amount (starting from $0) to the exact number of weeks needed.",
      pairs: [
        ["$24 book series saving $4 per week", "6 weeks"],
        ["$40 science microscope saving $8 per week", "5 weeks"],
        ["$28 board game saving $7 per week", "4 weeks"],
        ["$48 bike pannier saving $6 per week", "8 weeks"],
      ],
    },
    check: {
      prompt: "Jada is saving for a $60 beginner telescope from $0. Under Plan 1, she saves $6 per week (10 weeks). She switches to Plan 2 and saves $10 per week instead. How does changing her weekly savings affect her timeline?",
      choices: [
        "Her wait grows longer from 10 weeks to 16 weeks.",
        "Her wait drops from 10 weeks to 6 weeks ($60 ÷ $10 = 6), reaching the telescope 4 weeks sooner.",
        "Her wait stays at 10 weeks because the telescope still costs $60.",
      ],
      correct: 1,
    },
    reteach:
      "Draw a weekly stepping-stone strip and write your weekly savings on every stone—for example, +$6, +$6, +$6—while keeping a running total underneath ($6, $12, $18, $24, $30, $36). Stop as soon as the running total hits or passes your goal! Count the stones to find the exact number of weeks. If you already saved some money at the start, write that starting amount on Stone 0 before adding weekly stones. Whenever your weekly amount goes up, each step grows wider, so you need fewer stones to cross the finish line.",
    transfer: {
      setting: "School garden club budget",
      prompt: "Your school garden club needs $54 to buy rain-barrel parts and starts with $0. At $6 per week from recycling cans, it takes 9 weeks. If the club expands its effort and collects $9 per week, how many weeks will it take now?",
      choices: [
        "9 weeks, because the rain-barrel parts still cost $54",
        "15 weeks, because $6 + $9 = 15",
        "6 weeks, because $54 ÷ $9 = 6",
      ],
      correct: 2,
    },
    show: {
      prompt: "Noah wants a $32 camping lantern and starts with $0. He tests two plans: saving $5 per week versus saving $8 per week. Which calculation correctly determines the full weeks needed under each plan?",
      choices: [
        "6 weeks at $5 per week (giving $30), or 4 weeks at $8 per week (giving $32)",
        "7 full weeks at $5 per week (since 6 weeks yields only $30, $2 short), or 4 weeks at $8 per week ($32 ÷ $8 = 4)",
        "5 weeks at $5 per week, or 8 weeks at $8 per week",
      ],
      correct: 1,
      rubric: {
        what: "computing weeks needed to reach a savings goal and recomputing when the weekly amount changes",
        notYet: "Adds or subtracts instead of dividing the remaining goal by weekly savings, or stops short when a remainder leaves the saver below the goal.",
        partly: "Computes exact weeks for one savings rate accurately, needing a cue to round up on remainders or recompute after a rate change.",
        yes: "Accurately computes weeks needed (including subtracting starting savings and rounding up remainders) and correctly recomputes the new timeline when weekly savings change.",
      },
    },
  },

  "c3.4.d2.eco.1": {
    materials: "two-option Cost-Benefit T-chart, scarcity decision cards, and gain-versus-give-up sentence frames",
    stimulus:
      "Scarcity Decision Chart — Saturday Morning (Only 2 Hours Free)\nOption A: Help Aunt Rosa pull garden weeds for $16 pay\n  • Benefit: Earns $16 toward a new skateboard\n  • Cost: Misses Saturday morning neighborhood pickup basketball\nOption B: Play two hours of neighborhood pickup basketball\n  • Benefit: Exercises and laughs with friends all morning\n  • Cost: Earns $0 toward the skateboard this weekend",
    teach:
      "Economics starts with scarcity: we never have unlimited time, money, or classroom space to do everything we want at once. Because resources are scarce, every choice asks us to compare what we gain (benefits) against what we give up (costs). Look at the Saturday Morning chart: both Option A and Option B carry a real benefit AND a real cost. Listing one benefit and one cost for EACH option before picking helps you avoid one-sided thinking. When you explain your final decision—whether you choose the $16 garden job or basketball—a strong economic explanation names both what you gain and what you accept giving up.",
    guided: {
      prompt: "Review the Saturday Morning Scarcity Decision Chart. Why is it helpful to list a benefit and a cost for BOTH Option A and Option B before deciding?",
      choices: [
        "It lets you weigh what you gain against what you give up in each option before choosing the one that fits your top priority",
        "It proves that one option always has zero costs if you plan carefully enough",
        "It gives you two extra hours on Saturday so you can complete both options at the same time",
      ],
      correct: 0,
      hint: "Look at how both columns show a gain and a trade-off, helping the decision-maker compare them honestly.",
    },
    practice: {
      prompt: "You have $12 left at the museum gift shop and face two choices: buy a hardcover dinosaur encyclopedia ($12) or buy a wooden fossil-dig kit ($12). Which analysis properly compares benefits and costs for both options?",
      choices: [
        "The encyclopedia carries only benefits because hardcover books stay on a shelf forever, while the fossil-dig kit carries only costs once the wooden tools wear down.",
        "The encyclopedia gains lasting reference facts at the cost of skipping hands-on digging; the dig kit gains an interactive activity today at the cost of no reference book.",
        "Neither museum item carries a real economic cost because a $12 gift-shop allowance is meant to be spent completely before leaving the building.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "In a choice between spending $10 on a movie ticket versus saving $10 for a bike bell, sort each statement into Benefit or Cost.",
      pairs: [
        ["Enjoying a new animated film with cousins tonight", "Benefit of buying the movie ticket"],
        ["Delaying the bike bell purchase by another week", "Cost of buying the movie ticket"],
        ["Moving $10 closer to owning a durable safety bell for your bike", "Benefit of saving the $10"],
        ["Skipping tonight's theater trip with cousins", "Cost of saving the $10"],
      ],
    },
    check: {
      prompt: "Owen decides to join after-school pottery instead of swim practice because he only has one open afternoon. He explains: 'I picked pottery because clay is fun.' How can Owen strengthen his economic explanation?",
      choices: [
        "List five more hobbies he cannot do on Tuesdays.",
        "Replace 'clay is fun' with 'pottery is always better than swimming for every student.'",
        "State both what he gains (learning pottery skills) and what he gives up (missing swim practice and lap improvement) because afternoon time is scarce.",
      ],
      correct: 2,
    },
    reteach:
      "Fold a sheet of paper into four squares before making a tough choice. Top-left: Option 1 Benefit (+). Bottom-left: Option 1 Cost (−). Top-right: Option 2 Benefit (+). Bottom-right: Option 2 Cost (−). Remember why you even need the chart: scarcity (limited dollars, minutes, or space) stops you from grabbing both. Once all four boxes are filled, complete this explanation frame: 'Because my [time/money] is limited, I choose ___ to gain ___, even though I give up ___.'",
    transfer: {
      setting: "Class field-trip committee",
      prompt: "A fourth-grade class has bus funding for one spring field trip: the Science Dome (hands-on planetarium show, 50-minute bus ride each way) or the River Nature Center (live wetland hike, 15-minute bus ride, might rain). Which decision statement shows clear cost-benefit reasoning?",
      choices: [
        "Pick the River Nature Center because no bus ride could ever have a benefit.",
        "Pick the River Nature Center to gain more exploration time and a live wetland hike, accepting the cost of missing the planetarium and risking rain.",
        "Pick both trips on the same budget by forgetting to count bus fuel costs.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Lena has 45 minutes before dinner and must pick between finishing her math practice now or riding scooters with neighbors until dinner (and doing math right before bedtime). Which response best models scarcity and cost-benefit analysis?",
      choices: [
        "With scarce pre-dinner time, doing math now gains a calm evening at the cost of missing scooters; riding now gains outdoor play at the cost of late-night homework.",
        "Lena does not face scarcity because 45 minutes gives enough space to finish every math problem and still ride scooters for an hour before dinner.",
        "Finishing math immediately carries zero trade-offs or costs because completing schoolwork early never requires giving up anything else you enjoy.",
      ],
      correct: 0,
      rubric: {
        what: "comparing benefits and costs of two individual options under scarcity and defending a choice",
        notYet: "Names only one benefit of a preferred option without recognizing scarcity or identifying what is given up.",
        partly: "Lists a benefit and cost for one option, needing a cue to weigh both options and connect the choice to what is gained versus given up.",
        yes: "Clearly explains how scarcity forces the choice, states a benefit and cost for each option, and defends a decision by comparing gain against trade-off.",
      },
    },
  },

  "c3.4.d2.his.2": {
    materials: "paired historical perspective cards, shared-facts anchor strip, and viewpoint comparison frames",
    stimulus:
      "Shared Historical Facts — 1852 Overland Wagon Crossing at Ash Creek\nIn July 1852, forty covered wagons camped for three days beside Ash Creek along a western trail to rest oxen, refill water barrels, and repair wooden wheels before crossing dry hills ahead.\n• Viewpoint 1 (Eleven-Year-Old Wagon Traveler): Relieved to reach cool creek water and grassy pasture so the family's exhausted oxen can recover for the long journey west.\n• Viewpoint 2 (Local Cheyenne Elder): Concerned because hundreds of passing wagon herds graze down vital buffalo grass, muddy the drinking creek, and cut timber along the community's seasonal camping grounds.",
    teach:
      "People living through the very same historical period rarely experience an event identically—their perspectives are shaped by their communities, daily needs, and what they stand to gain or lose. Notice how both viewpoints at Ash Creek in July 1852 keep the core historical facts identical: forty covered wagons camped for three days by the creek to water oxen and fix wheels. Yet to the young wagon traveler, the stop feels like welcome relief and survival on a hard journey. To the Cheyenne elder whose nation depends on Ash Creek's clean water, timber, and buffalo grass, repeated wagon camps mean damaged resources and disrupted seasonal life. Holding the facts steady while examining both lived experiences explains WHY historical perspectives differed so deeply.",
    guided: {
      prompt: "Look at the 1852 Ash Creek stimulus. Which statement accurately keeps the shared historical facts the same while contrasting the two perspectives?",
      choices: [
        "The wagon traveler says forty wagons camped at Ash Creek, while the Cheyenne elder says no wagons ever crossed the plains.",
        "Both describe forty wagons camping three days at Ash Creek; the traveler views the creek as rescue for tired oxen, while the Cheyenne elder views heavy wagon camps as harming vital grass, water, and timber.",
        "Both people felt completely joyful about the wagon camp because everyone wanted more wooden wheels repaired.",
      ],
      correct: 1,
      hint: "Find the answer that preserves the shared 1852 event facts and accurately explains each person's distinct stake.",
    },
    practice: {
      prompt: "In 1892, a factory town installs loud electric arc streetlights that glow all night along Mill Street. A night-shift baker welcomes the bright sidewalks that make walking home at 2:00 a.m. safer, while an upstairs tenement parent complains that harsh glare shines through bedroom windows and keeps infants awake. Why did these two neighbors hold different perspectives?",
      choices: [
        "They disagreed over whether the streetlights ran on electricity or candlelight.",
        "One neighbor lived in 1892 and the other lived fifty years later.",
        "Their different daily routines—commuting late at night versus sleeping beside the street—caused them to experience the exact same lights differently.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "For an 1849 gold-rush supply town where food prices tripled overnight, sort each reaction by whose perspective it matches while keeping the price jump constant.",
      pairs: [
        ["'Selling a barrel of flour for $40 pays for the perilous ocean voyage to haul it here.'", "General-store merchant's perspective"],
        ["'Paying $40 for plain flour drains my savings before I even find gold dust.'", "Newly arrived miner's perspective"],
        ["'Crowded mining camps along the river frighten away deer and foul our fishing streams.'", "Local Indigenous community member's perspective"],
        ["'Three hundred newcomers arrived in town this month and flour rose to $40 a barrel.'", "Shared historical fact"],
      ],
    },
    check: {
      prompt: "A student tries to retell the 1852 Ash Creek stop from two perspectives: for the traveler she writes 'forty wagons rested at the creek in July,' and for the Cheyenne elder she writes 'two wagons passed by in winter snow.' What historical writing rule did the student break?",
      choices: [
        "Perspective retellings must keep the underlying historical facts consistent (forty wagons in July) while changing how each person experienced and judged those facts.",
        "Perspective retellings should invent opposite seasons so the two stories sound more exciting.",
        "Historical perspectives cannot be compared unless both people wrote published books.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a historical event like a statue standing in the middle of a room—the statue (the core facts: who, what, when, where) NEVER changes shape! What changes is where each historical person stands around it. First, write the unchanging Shared Facts inside a center box. Second, step into Person A's shoes and ask: 'What daily need, hope, or worry shapes how they see this event?' Third, walk to Person B's shoes and ask the exact same question. Keeping the center box identical while explaining each person's real-life stakes produces true historical perspective-taking.",
    transfer: {
      setting: "Local canal-bridge bicentennial",
      prompt: "In 1835, a state built a low stone bridge across Cedar River so farm wagons could cross year-round without waiting for ferries, though tall-masted river sailboats could no longer pass upriver. Which pair keeps the facts consistent while showing two accurate perspectives?",
      choices: [
        "Farmer: 'No stone bridge was built across Cedar River, so my wagon still waits for slow ferries.' Sailboat captain: 'The new low bridge blocked my tall mast.'",
        "Farmer: 'I enjoy watching tall river sailboats pass upriver every spring.' Sailboat captain: 'I prefer waiting on muddy farm ferries rather than sailing under bridges.'",
        "Farmer: 'The new stone bridge lets me haul autumn apples without waiting on ferries.' Sailboat captain: 'That same low stone bridge blocks my tall mast from upriver docks.'",
      ],
      correct: 2,
    },
    show: {
      prompt: "In 1908, a coastal town replaced its wooden boardwalk with a wide stone seawall after two fierce hurricanes. A shopkeeper on Front Street cheered the wall for protecting storefronts from storm surge, while a clam digger worried the stone wall blocked easy beach access and shifted shoreline sand. Which explanation best accounts for both perspectives?",
      choices: [
        "One person must be inventing the hurricanes because two residents in the same town cannot view a seawall differently.",
        "Both people agreed on the 1908 seawall, yet their differing perspectives grew out of their distinct livelihoods—protecting storefront buildings versus working directly along the tidal beach.",
        "The shopkeeper's viewpoint is the only factual account because stone seawalls never affect shoreline access.",
      ],
      correct: 1,
      rubric: {
        what: "retelling one historical event from two consistent viewpoints and explaining why perspectives differed",
        notYet: "Changes basic facts between retellings or assumes everyone in a historical period shared the same reaction.",
        partly: "Retells two contrasting viewpoints accurately, needing a cue to keep core facts aligned or explain the underlying reason for the difference.",
        yes: "Keeps shared historical facts consistent across two viewpoints and clearly explains how each person's role, needs, or experiences shaped their perspective.",
      },
    },
  },

  // =========================================================================
  // GRADE 5 (16 skills)
  // =========================================================================

  "aivo.social-studies.5.bill-of-rights-match": {
    materials: "First Amendment excerpt cards, everyday civic scenario strips, and three-column freedom mat (Speech, Press, Religion)",
    stimulus:
      "First Amendment Excerpt (Ratified 1791)\n'Congress shall make no law respecting an establishment of religion, or prohibiting the free exercise thereof; or abridging the freedom of speech, or of the press...'\nPlain-Language Key:\n• Freedom of Speech: Expressing viewpoints, ideas, or peaceful disagreement without government censorship.\n• Freedom of the Press: Reporting, investigating, and publishing news or opinions in newspapers, broadcasts, or websites without government control.\n• Freedom of Religion: Practicing one's chosen faith—or choosing no religion—without government interference or an official national church.",
    teach:
      "In 1791, Americans added the first ten amendments—the Bill of Rights—to the US Constitution to shield individual liberties from government overreach. Right in the First Amendment live three protections people exercise every week: freedom of speech, freedom of the press, and freedom of religion. When a resident speaks at a city council hearing to oppose closing a neighborhood pool, they use freedom of speech. When a local reporter investigates delayed bridge repairs and publishes a front-page story without asking the mayor's permission, that relies on freedom of the press. When families gather at a synagogue, mosque, church, temple, or choose not to attend any religious service without government penalties, that relies on freedom of religion. Checking WHO is acting—an individual speaking out, journalists publishing news, or people practicing faith—locks in the right match.",
    guided: {
      prompt: "A fifth-grade student writes an editorial for an independent town youth newsletter questioning why the city cut Saturday library hours, and the city cannot order the editors to erase the article. Which First Amendment freedom protects this publication?",
      choices: [
        "Freedom of the press, because reporters and publishers can share news and opinions without government censorship",
        "Freedom of religion, because libraries hold books about world holidays",
        "The right to appoint federal judges without an election",
      ],
      correct: 0,
      hint: "Look closely at what medium is being protected here: an independent newsletter publishing articles and editorials.",
    },
    practice: {
      prompt: "Every Friday afternoon, Omar's family attends prayer services at their community mosque, while his neighbor Chloe attends Sunday choir practice at her church and his friend Ben's family observes no religion at all—and the town government treats all three families equally. Which Bill of Rights protection is at work?",
      choices: [
        "Freedom of the press, because each neighborhood publishes a weekly calendar",
        "Freedom of religion, because government neither forces a single church on citizens nor blocks anyone from practicing or declining a faith",
        "Freedom of speech alone, because religious practices only happen through printed speeches",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each everyday scenario to the specific First Amendment freedom it demonstrates.",
      pairs: [
        ["A parent speaks peacefully at a public zoning meeting to oppose tearing down an oak grove", "Freedom of speech"],
        ["An independent local newspaper publishes an investigation into city water-pipe leaks", "Freedom of the press"],
        ["A town council cannot require residents to join one official church to hold public office", "Freedom of religion"],
        ["A resident wears a peaceful message button reading 'Save Cedar Park' on the public sidewalk", "Freedom of speech"],
      ],
    },
    check: {
      prompt: "A student matches 'A radio journalist broadcasts a report about rising bus fares' to Freedom of Speech instead of Freedom of the Press. Which explanation clarifies the best match?",
      choices: [
        "Radio broadcasts are protected only by Freedom of Religion because stations operate on Sundays.",
        "Journalists are not protected by the Bill of Rights unless they print stories on paper.",
        "Freedom of the press specifically protects independent journalists and news outlets investigating and broadcasting public information without government censorship.",
      ],
      correct: 2,
    },
    reteach:
      "Tie each First Amendment freedom to a quick everyday icon: a Microphone for Speech (people voicing opinions peacefully in public), a Newspaper/Broadcast Tower for Press (reporters and editors publishing facts and commentary independently), and a House of Worship / Conscience Compass for Religion (choosing how—or whether—to worship freely). Read any scenario and ask: 'Is someone voicing an opinion, publishing news for the public, or practicing personal faith?' Match the icon, then explain in one crisp sentence how the government stays out of the way.",
    transfer: {
      setting: "Public town-hall livestream",
      prompt: "During a city-budget livestream, Maya's aunt holds up a cardboard sign reading 'Fund Youth Rec Centers' outside City Hall while an independent news crew films and posts an article about the turnout. Which pair accurately names both Bill of Rights freedoms shown?",
      choices: [
        "Freedom of speech (the resident expressing her viewpoint on a sign) and freedom of the press (the independent news crew reporting the event)",
        "Freedom of religion (holding a sign outdoors) and freedom to set city tax rates",
        "Freedom of the press only, because signs cannot be protected under freedom of speech",
      ],
      correct: 0,
    },
    show: {
      prompt: "Examine three everyday scenes: (A) A state government refuses to declare an official state faith so residents may worship freely; (B) A citizen peacefully criticizes a proposed highway toll at an open hearing; (C) A local podcast journalist publishes public-record findings about school bus delays. Which option matches all three freedoms accurately and explains one match?",
      choices: [
        "A = Speech, B = Press, C = Religion; Scene B is Press because citizens speak into a microphone.",
        "A = Religion, B = Speech, C = Press; Scene C illustrates freedom of the press because an independent journalist reports public-interest findings without government censorship.",
        "A = Press, B = Religion, C = Speech; Scene A illustrates Press because state laws are printed in books.",
      ],
      correct: 1,
      rubric: {
        what: "matching First Amendment freedoms (speech, press, religion) to everyday scenarios and explaining a match",
        notYet: "Confuses speech, press, and religion scenarios or treats personal preferences as unrelated to government limits.",
        partly: "Matches two of the three freedoms accurately, needing a cue to distinguish press from speech or explain one match in a full sentence.",
        yes: "Matches speech, press, and religion accurately to everyday civic scenarios and explains how the protection limits government interference.",
      },
    },
  },

  "aivo.social-studies.5.class-economy-ledger": {
    materials: "monthly class-economy running-balance ledger sheet, income/expense transaction slips, and error-check highlighter",
    stimulus:
      "October Class-Economy Ledger (Class Bucks)\n• Oct 1 — Starting Balance: $20\n• Oct 4 — Income (+$15, Class Librarian Pay) -> Running Balance: $35\n• Oct 8 — Expense (−$12, Weekly Desk Rent) -> Running Balance: $23\n• Oct 15 — Income (+$15, Class Librarian Pay) -> Running Balance: $38\nRule: Add every income entry, subtract every expense entry, and plan spending so the running balance never drops below $0.",
    teach:
      "In a month-long class economy, a ledger is a written record that tracks every dollar coming in (income) and every dollar going out (expense) to keep an accurate running balance. Look at the October ledger: starting at $20, adding $15 of librarian pay raises the balance to $35 ($20 + $15 = $35); subtracting $12 for desk rent lowers it to $23 ($35 − $12 = $23); adding the next $15 paycheck brings it to $38 ($23 + $15 = $38). Two habits keep a ledger healthy all month: first, plan ahead for fixed expenses like desk rent so your balance never goes negative; second, audit each row to catch recording mistakes, such as accidentally adding an expense instead of subtracting it.",
    guided: {
      prompt: "Continue the October Class-Economy Ledger from the Oct 15 running balance of $38. On Oct 20, you record an expense of $10 for an art-pass purchase, and on Oct 26 you pay an $8 supply fee. What are your updated running balances?",
      choices: [
        "$48 on Oct 20, then $56 on Oct 26",
        "$28 on Oct 20 ($38 − $10), then $20 on Oct 26 ($28 − $8)",
        "$28 on Oct 20, then $36 on Oct 26",
      ],
      correct: 1,
      hint: "Both the art pass ($10) and the supply fee ($8) are expenses, so subtract each amount step by step from the previous running balance.",
    },
    practice: {
      prompt: "On Oct 24, your class-economy balance stands at $14. Required desk rent of $12 is due Friday, and today the class store offers a $5 sticker raffle ticket. Which spending decision keeps your ledger from going negative?",
      choices: [
        "Buy the $5 raffle ticket today, because $14 − $5 = $9 is still enough to pay $12 rent on Friday",
        "Record the $5 raffle ticket as income so your balance rises to $19 before rent is due",
        "Skip the $5 raffle ticket so you can pay Friday's $12 rent and stay positive at $2 ($14 − $12 = $2)",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each class-economy transaction by how it changes a student's running ledger balance.",
      pairs: [
        ["Weekly classroom tech-helper paycheck of $15", "Income — add to running balance"],
        ["Required desk rent payment of $12", "Expense — subtract from running balance"],
        ["Bonus of $4 earned for organizing library shelves", "Income — add to running balance"],
        ["Buying a $7 choice-time pass at the class store", "Expense — subtract from running balance"],
      ],
    },
    check: {
      prompt: "Audit this student ledger for one recording error: Start = $18 -> Row 1: +$12 job pay = $30 -> Row 2: −$9 desk rent = $39 -> Row 3: −$5 pencil box = $34. Which correction fixes the ledger completely?",
      choices: [
        "Row 2 added the $9 rent instead of subtracting it; correcting Row 2 to $21 ($30 − $9) updates Row 3 to $16 ($21 − $5).",
        "Row 1 added the $12 job pay instead of subtracting it; correcting Row 1 to $6 ($18 − $12) updates Row 2 to $15 and Row 3 to $10.",
        "All three rows are recorded accurately because Row 1 equals $30, Row 2 adds $9 to reach $39, and Row 3 subtracts $5 to end at $34.",
      ],
      correct: 0,
    },
    reteach:
      "Treat every line of a running ledger like a three-step safety check: Sign, Math, Future Rent. Step 1 (Sign): Circle whether the entry is Income (+) or Expense (−) before touching any numbers—most ledger bugs happen when an expense gets added by mistake! Step 2 (Math): Compute Previous Balance + Income or Previous Balance − Expense, and double-check with the opposite operation. Step 3 (Future Rent): Before buying an optional treat, subtract upcoming fixed expenses (like desk rent) mentally to verify your balance stays at or above $0.",
    transfer: {
      setting: "School garden market cash box",
      prompt: "The fifth-grade garden club tracks its cash box in a ledger: Start $25 -> earns $18 selling seed packets -> spends $14 on potting soil -> spends $11 on plant labels. What is the accurate ending balance?",
      choices: [
        "$28, after adding $18 and subtracting only $14",
        "$18, because $25 + $18 = $43, $43 − $14 = $29, and $29 − $11 = $18",
        "$40, because all four numbers are combined with addition",
      ],
      correct: 1,
    },
    show: {
      prompt: "Inspect this ledger before deciding on a $20 field-trip badge: Start = $22 -> Row 1: +$10 job pay = $32 -> Row 2: −$14 desk rent = $46. Spot the recording error, compute the true balance, and decide whether the student can buy the $20 badge without going negative.",
      choices: [
        "Row 2 is accurate at $46, so buying the $20 badge leaves a positive $26 balance.",
        "Row 1 should equal $12, leaving a true balance of $26 so the student can buy the badge.",
        "Row 2 added $14 instead of subtracting it; the true balance is $18 ($32 − $14), so buying a $20 badge would push the ledger negative (−$2) and must be skipped.",
      ],
      correct: 2,
      rubric: {
        what: "maintaining a non-negative running balance ledger and diagnosing a recording error",
        notYet: "Adds expenses instead of subtracting them or approves purchases that push the running balance below $0.",
        partly: "Finds the recording error or computes one row accurately, needing a cue to update later rows and check affordability.",
        yes: "Spots and corrects ledger recording errors accurately, updates all subsequent rows, and plans purchases so the running balance never goes negative.",
      },
    },
  },

  "aivo.social-studies.5.colonies-geography-economy": {
    materials: "thirteen-colonies regional outline map, three-column Geography-Economy-Labor chart, and colonial trade cards",
    stimulus:
      "Three Colonial Regions — Geography, Economy & Labor\n• New England (MA, NH, RI, CT): Rocky soil, cold long winters, thick forests, deep ocean harbors -> fishing, whaling, shipbuilding, lumber, small subsistence farms; labor mainly by farm families, artisans, apprentices, plus some indentured and enslaved workers in ports.\n• Middle Colonies (NY, PA, NJ, DE): Moderate climate, fertile river valleys, wide ports -> wheat and grain ('breadbasket'), flour mills, ironworks, trade; labor by family farmers, hired hands, indentured servants, and enslaved laborers.\n• Southern Colonies (MD, VA, NC, SC, GA): Warm long growing season, flat rich Tidewater plains, wide slow rivers -> large cash-crop plantations (tobacco, rice, indigo); plantation labor relied heavily on enslaved African men, women, and children forced to work without pay or freedom, alongside earlier indentured servants and small inland family farms.",
    teach:
      "Along North America's Atlantic coast in the 1600s and 1700s, the thirteen British colonies grouped into three distinct regions—New England in the north, the Middle Colonies in the center, and the Southern Colonies in the south—each shaped powerfully by its land and climate. New England's rocky soil and harsh winters limited giant farms, so colonists turned to dense timber and deep harbors for shipbuilding, cod fishing, and Atlantic trade, staffed mainly by family workers, skilled craftspeople, and port laborers. The Middle Colonies combined milder weather with fertile river valleys to earn the nickname 'the breadbasket,' exporting wheat, flour, and iron through bustling ports like Philadelphia and New York. In the Southern Colonies, long warm summers and flat coastal plains supported massive cash-crop plantations growing tobacco, rice, and indigo—an economy built directly on the forced labor of enslaved African people.",
    guided: {
      prompt: "Study the Three Colonial Regions chart. Why did large cash-crop plantations growing tobacco, rice, and indigo develop in the Southern Colonies rather than in New England, and who performed most of that plantation labor?",
      choices: [
        "New England's rocky soil grew the most rice, harvested entirely by shipbuilders.",
        "Southern colonists lived exclusively on snowy mountains and relied only on fur trappers.",
        "Warm climates, long growing seasons, and flat fertile coastal plains suited cash crops, and plantations relied heavily on the forced labor of enslaved African people.",
      ],
      correct: 2,
      hint: "Compare New England's rocky soil and cold winters with the Southern Colonies' climate, plains, and labor system in the stimulus.",
    },
    practice: {
      prompt: "A merchant ship loads barrels of milled wheat flour and forged iron bars in Philadelphia (Pennsylvania) to trade across the Atlantic. Which colonial region does this cargo represent, and what geographic feature supported it?",
      choices: [
        "The Middle Colonies, supported by fertile river valleys, moderate growing seasons, and navigable port rivers",
        "The New England Colonies, supported by subtropical swamps and indigo fields",
        "The Southern Colonies, supported by arctic whaling waters and rocky glacier soil",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each colonial colony group or geographic-economic profile to its correct colonial region.",
      pairs: [
        ["Massachusetts, Rhode Island, Connecticut, New Hampshire — timber shipbuilding & deep-water fishing", "New England Colonies"],
        ["New York, Pennsylvania, New Jersey, Delaware — wheat farms, flour mills & trade ports", "Middle Colonies"],
        ["Virginia, Maryland, Carolinas, Georgia — tobacco, rice & indigo plantations worked by enslaved people", "Southern Colonies"],
        ["Rocky glacial fields and short summers pushing towns toward lumber and maritime commerce", "New England Colonies"],
      ],
    },
    check: {
      prompt: "A student's map report describes the Southern colonial economy by listing tobacco, rice, and indigo exports along Tidewater rivers, but forgets to mention who worked the plantation fields. Why is that omission historically incomplete?",
      choices: [
        "Because Southern tobacco, rice, and indigo grew naturally along Tidewater banks without needing large crews of human workers to plant or harvest them.",
        "Because naming who performed the labor—especially enslaved African people forced to work cash-crop plantations—is essential to understanding how that economy operated.",
        "Because New England shipbuilders traveled south every autumn to harvest all Tidewater rice and tobacco fields before returning north for winter.",
      ],
      correct: 1,
    },
    reteach:
      "Picture traveling down the Atlantic coast from north to south across three giant geography stripes. Top stripe (New England): Rocky + Cold + Tall Pine Forests + Harbors -> Ships, Fish, Timber, small family farms, and port artisans. Middle stripe (Middle Colonies): Mild + Rich River Soil -> Wheat 'Breadbasket,' flour mills, ironworks, family and hired/indentured/enslaved workers. Bottom stripe (Southern Colonies): Warm + Long Summers + Wide Flat Plains -> Tobacco, Rice, Indigo plantations built on the forced labor of enslaved African people. Linking 'Where on the map -> What land/climate -> What goods -> Who did the labor' locks all three regions together.",
    transfer: {
      setting: "Colonial maritime museum map",
      prompt: "At a museum exhibit, an unlabeled 1750 port ledger lists exports of salted codfish, pine ship masts, and barrel staves from a harbor surrounded by rocky hills and thick evergreens. Which colonial region belongs on the plaque?",
      choices: [
        "The Southern Colonies, where warm Tidewater swamps and indigo plantations produced salted codfish and pine ship masts",
        "The Middle Colonies, where salted codfish exports and rocky evergreen hills earned that region the breadbasket nickname",
        "The New England Colonies, where rocky soil, dense forests, and cold ocean bays drove fishing and shipbuilding",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare all three colonial regions for a Grade 5 map key. Which summary accurately maps each region's location, links geography to economy, and names colonial labor honestly?",
      choices: [
        "New England (north: rocky soil/harbors -> fishing and shipbuilding by families and artisans); Middle (center: fertile valleys -> grain/milling by family, hired, indentured, and enslaved workers); Southern (south: warm flat plains -> cash-crop plantations relying heavily on enslaved African laborers).",
        "New England (south: warm flat rice plantations worked by ship captains); Middle (north: rocky whaling coasts worked only by lumber crews); Southern (center: snowy wheat mills worked strictly by apprentice sailors and dock workers).",
        "All thirteen colonies shared identical warm flat Tidewater geography, identical year-round growing seasons, and identical tobacco-plantation economies staffed solely by small farm families from Massachusetts down to Georgia.",
      ],
      correct: 0,
      rubric: {
        what: "mapping New England, Middle, and Southern colonies and linking each region's geography, economy, and labor",
        notYet: "Places colonial regions in an inaccurate geographic order on the Atlantic coast or disconnects regional exports and labor systems from physical geography.",
        partly: "Maps the three regions and links geography to main goods accurately, needing a cue to include who performed the labor in each region.",
        yes: "Accurately maps all three colonial regions, links each region's climate and terrain to its key economic products, and honestly identifies colonial labor including enslaved people on Southern plantations.",
      },
    },
  },

  "aivo.social-studies.5.columbian-exchange-effects": {
    materials: "two-way Atlantic crossing map (Americas <-> Europe/Africa/Asia), primary-source summary cards, and cause-effect arrow strips",
    stimulus:
      "Historical Source Summary — The Columbian Exchange (After 1492)\nAfter Christopher Columbus's 1492 voyages linked the Eastern and Western Hemispheres permanently, plants, animals, goods, and diseases crossed the Atlantic in both directions:\n• Americas -> Europe, Africa & Asia (West to East): Potatoes, maize (corn), tomatoes, squash, and cacao. Potatoes thrived in cool northern European soil, boosting food harvests and helping European populations grow.\n• Europe, Africa & Asia -> Americas (East to West): Horses, cattle, wheat, sugarcane, metal tools, and infectious diseases such as smallpox and measles. Smallpox and other Old World diseases devastated Indigenous peoples across the Americas, who had no prior immunity—killing huge numbers of people and shattering communities. Meanwhile, horses spread across the Great Plains, transforming travel, trade, and bison hunting for many Plains Indigenous nations.",
    teach:
      "Historians call the sweeping transfer of crops, animals, tools, people, and germs between the Americas and Europe, Africa, and Asia after 1492 the Columbian Exchange. To understand it accurately, always trace crossings in BOTH directions and cite concrete effects. Traveling west-to-east from the Americas, crops like potatoes and maize (corn) transformed diets worldwide—for example, potatoes grew reliably in cool European soil and fed growing populations. Traveling east-to-west into the Americas, Old World diseases like smallpox caused catastrophic loss of life among Indigenous nations who lacked immunity, weakening communities and leadership, while European-introduced horses reshaped travel and hunting across the Great Plains. Every crossing brought profound biological and human consequences.",
    guided: {
      prompt: "Cite the Historical Source Summary to identify one crossing from the Americas to Europe/Africa/Asia and one crossing in the opposite direction, paired with an accurate effect of each.",
      choices: [
        "Americas -> Europe: potatoes boosted European food supplies and population; Europe -> Americas: smallpox devastated Indigenous populations who lacked prior immunity",
        "Americas -> Europe: horses crossed east to invent European farming; Europe -> Americas: potatoes crossed west to cure smallpox",
        "Americas -> Europe: wheat traveled east for the first time; Europe -> Americas: maize traveled west to start Plains hunting",
      ],
      correct: 0,
      hint: "Check the two bulleted directions in the source summary—one list moves West to East, and the other moves East to West.",
    },
    practice: {
      prompt: "According to the Historical Source Summary, how did two different east-to-west crossings (Europe/Africa/Asia -> Americas) produce contrasting effects on Indigenous peoples?",
      choices: [
        "Both smallpox and horses immediately reduced Indigenous travel across the Americas.",
        "Neither horses nor diseases affected Indigenous communities because both stayed inside coastal European ships.",
        "Smallpox caused devastating population losses among Indigenous peoples lacking immunity, while horses later transformed travel, trade, and bison hunting for many Plains nations.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each item from the Columbian Exchange by the direction it originally crossed the Atlantic after 1492.",
      pairs: [
        ["Potatoes, maize (corn), and tomatoes", "Americas -> Europe, Africa & Asia (West to East)"],
        ["Smallpox and measles germs", "Europe, Africa & Asia -> Americas (East to West)"],
        ["Horses, cattle, and wheat", "Europe, Africa & Asia -> Americas (East to West)"],
        ["Cacao (chocolate) and squash", "Americas -> Europe, Africa & Asia (West to East)"],
      ],
    },
    check: {
      prompt: "A classmate says, 'The Columbian Exchange was simply a friendly food swap where both sides traded vegetables and everybody benefited equally.' Using the Historical Source Summary, why is that statement inaccurate?",
      choices: [
        "Because no crops, seeds, or domesticated livestock ever crossed the Atlantic Ocean in either direction during the century after 1492.",
        "Because Old World diseases like smallpox devastated Indigenous peoples lacking immunity, causing massive loss of life alongside crop and animal transfers.",
        "Because European farmers refused to plant American potatoes, tomatoes, or maize for nearly three centuries after Columbus's voyages.",
      ],
      correct: 1,
    },
    reteach:
      "Draw the Atlantic Ocean down the center of your page with two big curved arrows: Arrow 1 curving RIGHT (Americas -> Europe/Africa/Asia) and Arrow 2 curving LEFT (Europe/Africa/Asia -> Americas). On Arrow 1, write 'Potatoes & Maize -> more food and population growth across Europe, Africa, and Asia.' On Arrow 2, write 'Smallpox -> catastrophic population loss for Indigenous nations with no prior immunity' AND 'Horses -> transformed travel and bison hunting for Plains Indigenous nations.' Naming one item on each arrow plus one source-backed effect keeps both directions crystal clear.",
    transfer: {
      setting: "World food-history museum panel",
      prompt: "A museum wall asks visitors why Italian tomato sauce and Irish potato stew could NOT have existed in Europe in the year 1450. Which explanation uses the Columbian Exchange accurately?",
      choices: [
        "Tomatoes and potatoes are native to the Americas and only crossed east to Europe during the Columbian Exchange after 1492.",
        "European ships carried all remaining tomatoes and potatoes from Europe to the Americas in 1450 and ran completely out of seeds at home.",
        "European kings banned red garden fruits and underground root vegetables across Italy and Ireland until the middle of the 1800s.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Using the Historical Source Summary, which response best fulfills a Grade 5 brief asking for two Columbian Exchange items (one crossing each way) and one effect of each—explicitly including effects on Indigenous peoples?",
      choices: [
        "Cattle and horses crossed from the Americas to Europe causing widespread European famines, while maize and squash crossed from Europe to the Americas curing Indigenous epidemics.",
        "Tomatoes, potatoes, and cacao all crossed west from Europe to the Americas, improving colonial harvests while leaving Indigenous communities and populations completely unchanged.",
        "Potatoes crossed from the Americas to Europe, boosting harvests and population; smallpox and horses crossed to the Americas, causing devastating Indigenous losses while reshaping Plains travel.",
      ],
      correct: 2,
      rubric: {
        what: "naming two opposite-direction Columbian Exchange crossings and citing source-backed effects including impacts on Indigenous peoples",
        notYet: "Reverses the Atlantic directions of crops, animals, or diseases, or omits effects on Indigenous peoples.",
        partly: "Names accurate crossings in both directions, needing a cue to cite concrete effects from the source on both hemispheres including Indigenous communities.",
        yes: "Accurately names items crossing in both Atlantic directions and cites clear, source-backed effects of each, including devastating disease impacts and ecological changes on Indigenous peoples.",
      },
    },
  },

  "aivo.social-studies.5.compare-government-forms": {
    materials: "two-column Government Systems matrix (Hereditary Monarchy vs. Representative Democracy) and fictional-nation profile cards",
    stimulus:
      "Comparing Two Forms of Government\n• Hereditary Monarchy (Example: 1700s France under King Louis XVI): Leadership passes by family birthright from parent to child, usually for life. In an absolute monarchy, the monarch holds final authority to issue decrees, set taxes, and direct judges without needing voters' consent.\n• Representative Democracy (Example: The United States): Citizens vote in regular elections to choose leaders (such as members of Congress and a president) for limited terms. Elected representatives debate, revise, and vote on laws on the people's behalf, and voters can replace them in the next election.",
    teach:
      "Not every country chooses leaders or passes laws the same way. Comparing a traditional hereditary monarchy with a representative democracy comes down to two civic questions: 'Who picks the leaders?' and 'Who makes the laws?' In a hereditary monarchy like 1700s France under King Louis XVI, the crown passed down through one royal family by birthright rather than elections, and the king could issue royal edicts without answering to voters. In a representative democracy like the United States, citizens hold regular elections to choose lawmakers for fixed terms; those representatives debate and vote on laws for the public, and voters can elect different representatives if they disagree with their choices. Using those two questions lets you classify any real or fictional government instantly.",
    guided: {
      prompt: "Look at the Government Systems comparison. How do a traditional hereditary monarchy and a representative democracy differ on choosing leaders?",
      choices: [
        "Both systems choose national leaders solely through random town lotteries every year.",
        "In a hereditary monarchy, rule passes by family birthright (often for life), whereas in a representative democracy citizens vote in regular elections for fixed-term leaders.",
        "In a representative democracy, the oldest child of the president automatically becomes president next.",
      ],
      correct: 1,
      hint: "Compare how King Louis XVI gained leadership in 1700s France versus how leaders are chosen in the United States.",
    },
    practice: {
      prompt: "Read this fictional nation profile — Republic of Veridia: 'Every four years, adult citizens across twelve provinces cast ballots to choose 60 assembly members and a national president. Bills become law only after the elected assembly debates and passes them by majority vote.' How should Veridia be classified, and why?",
      choices: [
        "Representative democracy, because citizens elect lawmakers in regular elections to debate and pass laws on their behalf",
        "Hereditary monarchy, because the assembly has exactly 60 members across twelve provinces",
        "Hereditary monarchy, because a single president serves alongside an assembly",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each real or fictional government feature as belonging to a Hereditary Monarchy or a Representative Democracy.",
      pairs: [
        ["Power passes automatically from Queen Aurelia to her eldest son for life", "Hereditary monarchy"],
        ["Citizens vote every two years to choose lawmakers who write tax and road laws", "Representative democracy"],
        ["In 1700s France, King Louis XVI ruled by royal birthright and issued decrees", "Hereditary monarchy"],
        ["Voters in the United States elect members of Congress to represent their districts", "Representative democracy"],
      ],
    },
    check: {
      prompt: "Read this fictional profile — Crownland of Solis: 'When King Orin retires or passes away, his daughter Princess Lyra takes the throne automatically. She appoints royal advisors and declares national trade laws by royal seal without holding public elections.' Which classification and reason fit Solis?",
      choices: [
        "Representative democracy, because Princess Lyra consults royal advisors before sealing laws.",
        "Representative democracy, because trade laws apply to every harbor in Solis.",
        "Hereditary monarchy, because leadership passes through royal family birthright and the ruler issues laws without elected representatives.",
      ],
      correct: 2,
    },
    reteach:
      "Apply the 'Crown vs. Ballot' two-question test to any nation card. Question 1 (Leaders): Did the ruler inherit the seat through a royal family tree (Crown = Monarchy), or did everyday citizens vote them into office for a set term (Ballot = Representative Democracy)? Question 2 (Laws): Does one royal ruler proclaim laws alone (Monarchy), or do elected representatives debate and vote on bills while answering to voters (Representative Democracy)? Real examples anchor both columns: 1700s France under King Louis XVI for absolute monarchy, and the United States for representative democracy.",
    transfer: {
      setting: "World-building civics workshop",
      prompt: "Two students design fictional countries for a map project. In Crestfall, citizens from eight island towns elect delegates every three years to pass fishing and school laws. In Highspire, Lord Galen inherited rule from his grandfather and decrees grain taxes himself. Which pairing classifies both nations accurately?",
      choices: [
        "Crestfall = Hereditary monarchy; Highspire = Representative democracy",
        "Crestfall = Representative democracy (elected delegates make laws); Highspire = Hereditary monarchy (inherited rule and lone decrees)",
        "Both Crestfall and Highspire are representative democracies because both collect taxes or pass rules",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which statement accurately compares a hereditary monarchy and a representative democracy using one real example of each AND correctly classifies the fictional Commonwealth of Brookhaven (where voters choose 40 councilors every two years to write laws)?",
      choices: [
        "In a hereditary monarchy like 1700s France, kings inherited rule and issued decrees, whereas in a representative democracy like the United States citizens elect lawmakers to pass laws; Brookhaven is a representative democracy because voters choose its lawmaking councilors.",
        "In a hereditary monarchy like the United States, voters elect kings every four years, whereas 1700s France was a representative democracy; Brookhaven is a monarchy because it has 40 councilors.",
        "Monarchies and representative democracies make laws identically, so Brookhaven could belong to either category equally.",
      ],
      correct: 0,
      rubric: {
        what: "comparing monarchy and representative democracy on leadership and lawmaking with real and fictional examples",
        notYet: "Confuses inherited royal rule with elected representation or classifies fictional governments without citing how leaders are chosen or laws are made.",
        partly: "Compares leadership or lawmaking accurately for one system, needing a cue to give a real example or justify a fictional classification.",
        yes: "Accurately compares how monarchies and representative democracies choose leaders and make laws, cites real examples, and classifies fictional governments with clear evidence.",
      },
    },
  },

  "aivo.social-studies.5.constitution-purpose": {
    materials: "US Constitution Blueprint poster, two-column Sets-Up and Limits sorting mat, and constitutional clause cards",
    stimulus:
      "The US Constitution as a Government Blueprint (Written 1787)\nJust like an architectural blueprint shows both how to build a house and where the outer fences stop, the US Constitution does two core jobs:\n• What It Sets Up (Builds): Creates Congress to make federal laws (Article I), the Presidency to carry out laws (Article II), the Supreme Court and federal courts to interpret laws (Article III), plus rules for elections and amending the plan.\n• What It Limits (Fences In): Divides power with checks and balances so no branch acts alone (Congress can override a presidential veto; courts review laws), sets fixed terms requiring voters' renewal, and—through the Bill of Rights—bars government from taking away key liberties like speech, religion, or fair trials.",
    teach:
      "Think of the US Constitution not as an ordinary rulebook for one day, but as the permanent blueprint for the entire American government. A blueprint accomplishes two essential purposes at the same time: it SETS UP the structure of government, and it LIMITS what government is allowed to do. On the 'sets up' side, the Constitution builds three federal branches—Congress to write laws, the Presidency to enforce them, and the Supreme Court to interpret them—along with fair procedures for national elections. On the 'limits' side, it builds guardrails: checks and balances keep any single branch from seizing total power, regular elections limit how long officials serve without voter approval, and constitutional rights forbid government from silencing peaceful speech or jailing people without fair trials.",
    guided: {
      prompt: "Use the US Constitution Blueprint summary to select the option that accurately names TWO things the Constitution sets up and ONE thing it limits.",
      choices: [
        "Sets up: state soccer leagues and grocery prices; Limits: how many books citizens may read",
        "Sets up: a lifetime king and royal tax collectors; Limits: voters from attending elections",
        "Sets up: Congress (lawmakers) and the federal court system; Limits: government power through checks and balances so no single branch rules alone",
      ],
      correct: 2,
      hint: "Look for two national institutions created by Articles I–III ('Sets Up') paired with one guardrail restricting government power ('Limits').",
    },
    practice: {
      prompt: "Read this constitutional rule: 'Even if the President rejects a bill passed by Congress, a two-thirds vote in both houses of Congress can override the veto—and the President cannot simply make federal laws alone.' Into which column of a Constitution blueprint chart does this rule belong?",
      choices: [
        "What the Constitution sets up as a private business",
        "What the Constitution limits, because checks and balances fence in the President's authority",
        "Neither column, because vetoes are chosen by town councils rather than written in the Constitution",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each US constitutional provision into whether it Sets Up part of government or Limits government power.",
      pairs: [
        ["Creates a two-house Congress to write federal laws", "Sets up part of government"],
        ["Establishes the Supreme Court and federal court system", "Sets up part of government"],
        ["Forbids Congress from passing laws that silence peaceful speech or press", "Limits government power"],
        ["Requires presidential elections every four years and lets Congress check executive power", "Limits government power"],
      ],
    },
    check: {
      prompt: "Why did the framers of the US Constitution include BOTH 'sets up' clauses AND 'limits' clauses in the same blueprint?",
      choices: [
        "They wanted a national government strong enough to pass laws, defend the nation, and resolve disputes, while fenced in enough to protect citizens' freedoms from abuse of power.",
        "They wanted to prevent Congress, the President, and the courts from ever working together on any law.",
        "They added 'limits' clauses only to limit how tall federal buildings could be constructed.",
      ],
      correct: 0,
    },
    reteach:
      "Picture building a community playground with a two-part plan: 'Build' and 'Fence.' The 'Build' list tells crews what structures to put up—swings, slides, walkways. In the US Constitution, the 'Sets Up' list builds Congress, the Presidency, federal courts, and election rules. The 'Fence' list marks strict boundaries so nothing unsafe spills past the edge. In the Constitution, the 'Limits' list fences in government with checks and balances, fixed terms, and Bill of Rights protections. Whenever you inspect a constitutional job, ask: 'Is this building a government structure (Sets Up), or fencing in what officials may do (Limits)?'",
    transfer: {
      setting: "Student-council charter drafting",
      prompt: "Your school writes a student-council constitution modeled on the US Constitution. It creates an elected council and a student treasurer, AND adds a clause saying no officer may spend club funds without a recorded majority vote. Which part mirrors the Constitution's 'limits' function?",
      choices: [
        "Creating the elected student council",
        "Creating the student treasurer position",
        "Barring any officer from spending club funds without a recorded majority vote",
      ],
      correct: 2,
    },
    show: {
      prompt: "A classmate asks, 'In one clear explanation, what is the US Constitution for?' Which answer explains it as a plan for government, names two things it sets up, and names one thing it limits?",
      choices: [
        "The US Constitution is a historical letter that sets up only a national army and places no limits on elected officials.",
        "The US Constitution is the nation's blueprint for government: it sets up Congress to make laws and federal courts (plus the Presidency) to apply them, while limiting power through checks and balances and protected individual rights.",
        "The US Constitution is a yearly budget that sets up store prices and limits how much allowance families can save.",
      ],
      correct: 1,
      rubric: {
        what: "explaining the US Constitution as a plan that both sets up government institutions and limits government power",
        notYet: "Describes the Constitution only as a list of classroom rules or omits either what institutions it builds or how it limits power.",
        partly: "Names institutions set up by the Constitution accurately, needing a cue to add a concrete constitutional limit or sort jobs cleanly.",
        yes: "Explains the Constitution as a government blueprint, names at least two institutions it sets up and one power it limits, and sorts constitutional jobs accurately.",
      },
    },
  },

  "aivo.social-studies.5.incentives-change-behavior": {
    materials: "incentive-prediction cards (Positive vs. Negative Incentives), real-world outcome slips, and check-your-prediction chart",
    stimulus:
      "Everyday Incentives Tracker\nAn incentive is anything—a reward or a penalty—that motivates people to change how they act.\n• Positive Incentives (encourage an action): Half-price Tuesday bike rentals, bonus reward points for reusable tote bags, extra recess minutes for tidy supply bins.\n• Negative Incentives (discourage an action): A $0.25-per-day late library fee, a $25 parking fine in fire lanes, a surcharge for unreturned locker keys.",
    teach:
      "Economists pay close attention to incentives—rewards or penalties that nudge people's choices in predictable directions. Positive incentives offer a gain (like a 30% winter coat sale or loyalty reward points) to encourage buyers or citizens to do more of something. Negative incentives impose a cost (like a littering fine or an overdue rental fee) to discourage unwanted behavior. A sharp fifth-grade economist does two steps: first, spot the exact incentive and predict how most people will respond; second, test that prediction against the actual outcome, because sometimes people respond in surprising ways when an incentive is too small or triggers a clever workaround!",
    guided: {
      prompt: "A neighborhood grocery store starts giving 50 reward points every time a shopper brings a reusable cloth bag, and 500 points earn a $5 grocery voucher. What type of incentive is this, and how will shoppers most likely change their behavior?",
      choices: [
        "A positive incentive that will motivate more shoppers to bring reusable bags from home to earn the $5 voucher",
        "A negative incentive that will force shoppers to stop buying groceries at that store",
        "Neither positive nor negative, because reward points never influence human choices",
      ],
      correct: 0,
      hint: "Ask whether earning reward points toward a $5 voucher rewards a helpful habit (positive) or penalizes a bad one (negative).",
    },
    practice: {
      prompt: "Oakwood Public Library introduces a $1.00 daily fine on overdue video games to encourage timely returns. Predict the likely behavior change, then check this outcome: 'Late returns dropped by 70% in the first month.' What does the outcome show?",
      choices: [
        "The $1.00 fine was a positive reward that made borrowers keep video games longer.",
        "The $1.00 fine acted as a negative incentive, and the 70% drop in late returns confirms the prediction that borrowers returned games on time to avoid paying the fee.",
        "The outcome disproves the prediction because late returns did not fall to 0% on the very first day.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each everyday situation to whether it uses a Positive Incentive or a Negative Incentive.",
      pairs: [
        ["'Buy one paperback, get the second half off this weekend!'", "Positive incentive (encourages buying)"],
        ["'$30 fine for blocking a neighborhood fire hydrant'", "Negative incentive (discourages blocking)"],
        ["'Earn 10 trail-steward stamps for a free state-park patch'", "Positive incentive (encourages volunteering)"],
        ["'$2 extra fee when a sports jersey is turned in unwashed'", "Negative incentive (discourages late/unwashed return)"],
      ],
    },
    check: {
      prompt: "A city raises bus fares by $2 on weekday mornings while cutting bicycle-locker rental fees to $0. Suppose ridership logs show morning bus riders fell slightly while bike-locker use tripled. Which statement accurately checks the prediction against the outcome?",
      choices: [
        "Higher bus fares were a positive incentive for riding buses, so the outcome makes no sense.",
        "Free bike lockers were a negative incentive designed to keep people from riding bicycles.",
        "Both incentives worked as predicted: the higher fare discouraged some bus rides while free lockers encouraged commuters to switch to biking.",
      ],
      correct: 2,
    },
    reteach:
      "Run a quick three-box 'Spot -> Predict -> Check' strip for any incentive story. Box 1 (Spot): Name the carrot (positive incentive like a sale, bonus, or points) or the stick (negative incentive like a fine, tax, or penalty). Box 2 (Predict): Ask 'What action becomes cheaper or more rewarding? What action becomes costlier?' People generally do MORE of what gets rewarded and LESS of what gets penalized. Box 3 (Check): Compare your prediction to the recorded data—did people respond as expected, or did the outcome reveal an unexpected twist?",
    transfer: {
      setting: "School cafeteria composting trial",
      prompt: "A school tests an incentive to cut lunchtime trash: every homeroom that sorts compost cleanly all week gets first pick of Friday field-day games. After three weeks, unsorted lunch waste drops by 65%. Which analysis fits best?",
      choices: [
        "The incentive was a negative fine, and the 65% drop shows students stopped eating lunch.",
        "The incentive had zero effect because field-day games do not involve money.",
        "First pick of Friday games served as a positive incentive, and the 65% waste reduction confirms the prediction that rewards shift group behavior.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A neighborhood car wash posts two signs: (1) '$4 off every Tuesday before noon' and (2) '$15 cleanup fee if mud is dumped in the vacuum bay.' Tuesday morning washes double while mud dumping drops nearly to zero. Which evaluation identifies both incentives and checks the outcomes accurately?",
      choices: [
        "The $4 discount is a positive incentive that drew drivers to Tuesday mornings (outcome: washes doubled), and the $15 fee is a negative incentive that deterred mud dumping (outcome: dumping dropped near zero).",
        "Both signs are negative incentives because both mention dollar amounts, and neither matched its outcome.",
        "The $4 discount is a negative incentive that reduced Tuesday visits, while the $15 fee rewarded drivers for leaving mud behind.",
      ],
      correct: 0,
      rubric: {
        what: "identifying positive and negative incentives, predicting behavioral changes, and checking predictions against outcomes",
        notYet: "Confuses rewards with penalties or predicts behavior changes opposite to what the incentive encourages.",
        partly: "Identifies the incentive accurately, needing a cue to predict the behavioral shift or verify it against observed outcome data.",
        yes: "Distinguishes positive and negative incentives accurately, predicts realistic behavior shifts, and checks those predictions against scenario outcomes.",
      },
    },
  },

  "aivo.social-studies.5.market-day-prices": {
    materials: "class market-day stall ledger, price-change tracking cards, and supply-and-demand shift arrows",
    stimulus:
      "Room 5B Class Market Day Log (Class Bucks)\n• Stall 1 — Beaded Keychains: Opened at $3 with 10 keychains; 22 shoppers lined up right away -> raised price in Round 2 to $5 and still sold out.\n• Stall 2 — Plain Paper Bookmarks: Opened at $4 with 30 bookmarks (four other stalls also sold bookmarks); only 3 buyers stopped by -> lowered price in Round 2 to $2 to attract buyers.\n• Stall 3 — Origami Cranes: Opened at $3 with 18 cranes; a neighbor stall ran out of paper and closed early, leaving Stall 3 as the sole crane seller -> raised price in Round 2 to $4.",
    teach:
      "When fifth graders run a class market day, stall prices rarely stay frozen from start to finish—they move in response to shifts in supply (how much sellers offer) and demand (how many buyers want it and can pay). Look at our Room 5B Market Day Log: at the Beaded Keychain stall, high demand (22 eager buyers) met limited supply (only 10 keychains), pushing the price UP from $3 to $5. At the Plain Paper Bookmark stall, heavy supply across five stalls met low demand, pushing the price DOWN from $4 to $2 so inventory would sell. Even a sudden drop in market supply—like a rival Origami Crane stall closing early—can lift prices when buyer demand stays strong.",
    guided: {
      prompt: "Check Stall 2 (Plain Paper Bookmarks) in the Room 5B Market Day Log. What supply-and-demand shift explains why the owners cut their price from $4 to $2 in Round 2?",
      choices: [
        "Shoppers lined up by the dozens and fought over the last two bookmarks.",
        "Plentiful supply across several bookmark stalls combined with low buyer demand forced sellers to lower prices to attract customers.",
        "Bookmarks became impossible to make because paper ran out across the entire classroom.",
      ],
      correct: 1,
      hint: "Compare how many bookmarks were available across the room with how many shoppers actually stopped at Stall 2.",
    },
    practice: {
      prompt: "At a class market day, Maya's Painted Rock stall opens at $2 per rock with 12 rocks. After recess, a popular classmate shows off a glowing rock from Maya's table, and suddenly 25 shoppers crowd her booth asking to buy one. Which price adjustment and economic reason fit best?",
      choices: [
        "Drop the price to $0.50 because demand has collapsed.",
        "Keep the price at $2 and throw away half the rocks to increase supply.",
        "Raise the price above $2 because a sharp jump in buyer demand against a fixed supply of 12 rocks pushes prices upward.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each class market-day shift to the price movement it typically causes.",
      pairs: [
        ["Buyer demand surges while only 6 friendship bracelets remain", "Price moves up"],
        ["Five stalls bring stacks of identical stickers and few shoppers want them", "Price moves down"],
        ["One of two clay-charm booths runs out of charms and closes early while buyers stay eager", "Price moves up"],
        ["A new booth brings 40 cheap colorful pencils onto the floor, flooding the market", "Price moves down"],
      ],
    },
    check: {
      prompt: "Look at Stall 3 (Origami Cranes) in the Room 5B Market Day Log. Why did Stall 3 raise its price from $3 to $4 in Round 2 even though the number of shoppers did not suddenly double?",
      choices: [
        "Total market supply shrank when the rival crane stall ran out of paper and closed early, leaving steady demand chasing fewer cranes.",
        "Raising the sign price from $3 to $4 automatically increased classroom paper supply so Stall 3 could fold twice as many cranes.",
        "Buyer demand for paper crafts dropped to zero during Round 2, so Stall 3 raised its price to keep shoppers away from the table.",
      ],
      correct: 0,
    },
    reteach:
      "Picture a tug-of-war rope between Buyers (Demand) and Goods on the Table (Supply). Whenever Buyers pull harder than Goods (high demand, small supply—long lines and empty trays), prices get pulled UP. Whenever Goods outweigh Buyers (large supply, weak demand—piles of unsold items and quiet tables), prices get pulled DOWN so sellers can clear their shelves. On market day, simply record your starting price, your changed price, and point to which side of the tug-of-war shifted!",
    transfer: {
      setting: "Neighborhood youth craft fair",
      prompt: "At a chilly autumn outdoor craft fair, two booths sell hand-knitted mittens for $8. Suddenly an icy wind blows in and dozens of cold visitors rush over to buy mittens while only 9 pairs remain. What price shift makes economic sense?",
      choices: [
        "Prices rise toward $10–$12 because sudden cold weather sparked a surge in demand against very limited mitten supply.",
        "Prices fall to $3 because cold wind always forces sellers to discount warm clothing.",
        "Prices drop to $0 because high demand means mittens have lost all value.",
      ],
      correct: 0,
    },
    show: {
      prompt: "During class market day, Liam's Comic Zine stall records two changes: (A) Issue #1 starts at $3, sells 14 copies in ten minutes with 10 students still waiting for the final 4 copies, so he raises the price to $4; (B) His plain blank notebooks start at $4, sell zero copies while three rivals sell notebooks, so he cuts the price to $2. Which explanation correctly identifies both shifts?",
      choices: [
        "Both price changes happened because Liam changed his mind randomly between rounds.",
        "Issue #1 rose from $3 to $4 due to strong demand outpacing scarce supply, while blank notebooks fell from $4 to $2 due to abundant competing supply and weak demand.",
        "Issue #1 rose because supply flooded the room, while blank notebooks fell because buyers demanded too many.",
      ],
      correct: 1,
      rubric: {
        what: "recording a market-day price change and explaining the supply or demand shift behind it",
        notYet: "Describes a price change without connecting it to shifts in buyer demand or available supply.",
        partly: "Identifies whether a price rose or fell accurately, needing a cue to link the shift specifically to supply or demand.",
        yes: "Records concrete price movements accurately and explains how shifts in buyer demand or seller supply drove each price up or down.",
      },
    },
  },

  "aivo.social-studies.5.migration-route-factors": {
    materials: "US historical migration-route physical map, transparent trail-tracing overlays, and geographic push/pull factor cards",
    stimulus:
      "Major US Migration Route Brief — The Oregon Trail (1840s–1860s)\n• Route Trace (East to West, ~2,000 miles): Starts at Independence, Missouri -> follows the flat Platte River valley westward -> crosses the Rocky Mountains through wide, gentle South Pass (Wyoming) -> follows the Snake and Columbia rivers -> ends in the green Willamette Valley of Oregon.\n• Geographic Factors: River valleys supplied drinking water, grass for oxen, and flat wagon corridors; South Pass offered a low crossing through steep mountains; the Willamette Valley's mild climate, abundant rain, and deep fertile soil acted as a powerful geographic pull factor (while overcrowded eastern farms and 1830s economic hard times acted as push factors).",
    teach:
      "When geographers trace a major historical migration route on a physical map, they notice two connected things: WHERE the path bends around landforms, and WHY geography pushed people away from one region or pulled them toward another. Look at the Oregon Trail in our route brief: wagons did not travel in a straight compass line across jagged peaks! Instead, travelers started in Independence, Missouri, hugged the Platte River for water and grass, threaded through wide, gentle South Pass to cross the Rocky Mountains, and followed the Snake and Columbia rivers into Oregon's fertile, rain-watered Willamette Valley. River corridors shaped HOW migrants traveled, while fertile valleys, mild rain, or escaping severe drought explained WHY geography pulled or pushed them along the route.",
    guided: {
      prompt: "Trace the Oregon Trail in the Migration Route Brief. Which statement accurately connects a physical landform along the trail to why wagons followed it?",
      choices: [
        "Wagons climbed straight over the tallest snowbound Rocky Mountain peaks to avoid rivers.",
        "Wagons sailed directly from Independence, Missouri across an ocean bay to Wyoming.",
        "Wagons followed the Platte River for water and grass and crossed the Rockies through wide, gentle South Pass toward Oregon's fertile Willamette Valley.",
      ],
      correct: 2,
      hint: "Look at the order of landmarks in the Route Trace and notice which river valley and mountain pass made wagon crossings possible.",
    },
    practice: {
      prompt: "In the 1930s, hundreds of thousands of Great Plains families traced U.S. Highway 66 southwest from Oklahoma and the Texas Panhandle across New Mexico and Arizona into California's irrigated Central Valley. Which pair accurately names one geographic push factor and one geographic pull factor along this route?",
      choices: [
        "Geographic push: severe Dust Bowl drought and eroded topsoil on the Plains; Geographic pull: irrigated, milder valleys with year-round fruit and cotton harvests in California",
        "Geographic push: deep ocean harbors in Oklahoma; Geographic pull: freezing blizzards along the California coast",
        "Geographic push: too much fertile rain on the Plains; Geographic pull: dry mountain cliffs in central California",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each geographic landmark or condition on a major US migration route to its role.",
      pairs: [
        ["Platte River valley along the Oregon Trail", "Natural travel corridor supplying water and pasture"],
        ["South Pass through the Rocky Mountains", "Low, wide mountain crossing for heavy wagons"],
        ["Fertile, rain-watered soil of Oregon's Willamette Valley", "Geographic pull factor at the destination"],
        ["Multi-year Dust Bowl drought destroying southern Plains crops", "Geographic push factor driving departure"],
      ],
    },
    check: {
      prompt: "During the Great Migration (1910s–1970s), millions of African American families traveled north and west along major railroad corridors from the rural South to cities like Chicago, Detroit, and New York. Alongside fleeing racial injustice and seeking factory work, which geographic push factor drove many southern rural families off farms in the 1910s–1920s?",
      choices: [
        "A sudden ice age freezing the Gulf of Mexico solid each winter",
        "Severe river floods and boll-weevil crop devastation that wiped out southern cotton harvests",
        "The lack of any rail lines connecting southern towns to northern cities",
      ],
      correct: 1,
    },
    reteach:
      "Lay a physical map underneath a migration map so landforms and travel arrows overlap. First, trace the route with your finger from Origin -> Key Landform Corridor (like a river valley, canal, or low mountain pass) -> Destination. Second, point to the Origin and ask: 'Did a physical hardship like drought, flooding, or depleted soil push families away?' Third, point to the Destination and ask: 'Did a physical blessing like fertile soil, reliable rain, navigable lake ports, or mineral riches pull families there?' Naming the route path AND a concrete geographic push or pull completes the map analysis.",
    transfer: {
      setting: "National historic trails map kiosk",
      prompt: "In 1775, settlers traveling west from Virginia into Kentucky followed the Wilderness Road through the Cumberland Gap—a narrow V-shaped break in the steep Appalachian Mountains—toward bluegrass river pastures. Why did the route funnel through the Cumberland Gap?",
      choices: [
        "Settlers preferred climbing steeper ridges instead of using mountain openings.",
        "The Cumberland Gap offered a rare natural passage through rugged mountain walls, leading directly to fertile bluegrass pastures.",
        "Kentucky sat directly on the Atlantic shoreline east of Virginia.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A student traces the Oregon Trail from Independence, Missouri along the Platte River and South Pass to the Willamette Valley, and explains why migrants took that path. Which summary accurately traces the route AND explains a geographic factor?",
      choices: [
        "The Oregon Trail led east from Oregon's rainy coast across desert plains toward Missouri because families wanted to leave fertile farmland behind.",
        "The Oregon Trail headed straight north into Canada over icy peaks because covered wagons avoided river valleys and gentle mountain passes.",
        "The trail ran west from Missouri along the Platte River and through gentle South Pass in the Rockies to Oregon's fertile, well-watered Willamette Valley.",
      ],
      correct: 2,
      rubric: {
        what: "tracing a major historical migration route on a map and explaining a geographic push or pull factor",
        notYet: "Reverses the route direction or omits physical landforms, water corridors, and geographic push/pull reasons.",
        partly: "Traces the start and destination of a migration route accurately, needing a cue to connect landforms or climate as a geographic push or pull.",
        yes: "Traces a major migration route accurately across key geographic landmarks and clearly explains how physical geography pushed or pulled migrants along it.",
      },
    },
  },

  "aivo.social-studies.5.public-goods-payers": {
    materials: "two-column Public Goods vs. Store Goods sorting mat, local tax-budget pie cards, and neighborhood photo strips",
    stimulus:
      "Public Good Analysis — Oak Street Streetlights & Neighborhood Park\n• Who Pays? Community residents and businesses pay together through local, state, or national taxes.\n• Who Benefits? Everyone who walks, bikes, drives, or plays in the neighborhood—whether or not they drop coins into a meter each evening.\n• Why Stores Do Not Sell It: Once a streetlight shines over a public sidewalk or a neighborhood road opens, a private store cannot easily block non-payers from enjoying the light or charge every single passerby at the curb, so a private shop could not earn back its costs selling streetlights one walker at a time.",
    teach:
      "Every day you use two very different kinds of goods: store goods (like a backpack, bicycle helmet, or apple) and public goods (like streetlights, neighborhood parks, public roads, and fire-hydrant protection). Private stores happily sell apples because if you do not pay at the register, you do not take the apple home. Public goods work differently: once a streetlight turns on along Maple Avenue, every walker and driver shares its glow, and no private store can put up a velvet rope to block non-payers from seeing the light! Because private shops could never recover their costs selling streetlights one customer at a time, communities pool money together through taxes so local, state, or federal governments can build and maintain public goods for everyone's benefit.",
    guided: {
      prompt: "Use the Oak Street analysis to identify who pays for neighborhood streetlights, who benefits from them, and why private stores do not sell streetlighting one walker at a time.",
      choices: [
        "Community members pay together through taxes, everyone on the street benefits, and private stores cannot easily stop non-payers from using the light once it shines",
        "Only people who walk out after 9:00 p.m. pay cash to a corner store, and only shoppers with receipts can see the light",
        "Streetlight bulbs are free from nature, so neither taxes nor stores ever pay for them",
      ],
      correct: 0,
      hint: "Check all three bullet points in the Oak Street analysis: payers (taxes), beneficiaries (everyone), and why a store cannot easily block non-payers.",
    },
    practice: {
      prompt: "A fifth grader compares two items: a city public playground and a boxed soccer ball sold at a sporting-goods shop. Which classification and reason are economically accurate?",
      choices: [
        "Both items are public goods because neighborhood kids can enjoy playing on swings and kicking soccer balls outdoors on sunny weekends.",
        "Both items are store goods because city tax departments buy boxed soccer balls and sell playground tickets to every visiting family.",
        "The city playground is a tax-funded public good open for shared use, while the soccer ball is a store good sold privately to one paying buyer.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each item as either a Public Good (funded by taxes for shared community benefit) or a Store Good (sold privately to individual paying buyers).",
      pairs: [
        ["Neighborhood streetlights illuminating public sidewalks", "Public good"],
        ["A pair of waterproof hiking boots on a retail rack", "Store good"],
        ["A paved city road and traffic signals open to all travelers", "Public good"],
        ["A hardcover graphic novel bought at a bookstore register", "Store good"],
      ],
    },
    check: {
      prompt: "Why do private businesses rarely build open coastal lighthouses or free neighborhood storm-warning sirens on their own?",
      choices: [
        "Because federal trade laws forbid private businesses from purchasing loud sirens, tower glass, or bright electric lamps.",
        "Because once a beacon or siren runs, every nearby ship or resident benefits without paying a fee, so stores cannot charge each user.",
        "Because lighthouses and neighborhood storm sirens serve only government ships and never help families who shop in stores.",
      ],
      correct: 1,
    },
    reteach:
      "Test any item with the 'Cash-Register Fence' rule. Ask: 'Can a shopkeeper easily keep people from using this unless they pay at a register?' For a sandwich, skateboard, or notebook—YES! Put it in Store Goods. Now try a neighborhood streetlight, city park, or public road—NO! Everyone shares the light, trails, and safe roadways, and stopping non-payers at every sidewalk block would fail. That is why communities fund Public Goods together with taxes so everyone benefits fairly.",
    transfer: {
      setting: "City budget town meeting",
      prompt: "At a town-hall meeting, a resident asks why city taxes pay for a neighborhood bridge and paved crosswalks instead of letting a grocery chain sell crosswalks on aisle four. Which answer gives the clearest economic explanation?",
      choices: [
        "Grocery stores lack storage shelves wide enough to display heavy concrete slabs or painted street stripes near food aisles.",
        "Public bridges and crosswalks benefit only elected city officials who walk to City Hall rather than neighborhood shoppers.",
        "A bridge and crosswalks serve everyone together, and a private store could not charge each pedestrian every time they cross.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Analyze a community public park: tell who pays for it, who benefits from it, why stores do not sell neighborhood parks, and classify a park bench versus a folding camp chair. Which response covers all four parts accurately?",
      choices: [
        "Taxpayers fund the park so everyone benefits; stores do not sell open parks because excluding non-payers is impractical; the park bench is a public good while a camp chair is a store good.",
        "Local toy stores fund public parks from weekend cash-register profits so only regular shoppers benefit, and both a fixed park bench and a personal folding camp chair count as store goods.",
        "Nobody pays anything to build or maintain public parks because grass and trees grow naturally, so only park rangers benefit while private hardware stores sell public benches on sidewalks.",
      ],
      correct: 0,
      rubric: {
        what: "analyzing a public good (payers, beneficiaries, why stores do not sell it) and classifying public versus store goods",
        notYet: "Claims public goods are free without tax funding or confuses private retail items with tax-funded shared community goods.",
        partly: "Identifies who pays and who benefits accurately, needing a cue to explain why private stores do not sell public goods.",
        yes: "Accurately names taxes as funding, explains shared community benefit, explains why stores cannot sell public goods individually, and classifies items with clear reasons.",
      },
    },
  },

  "aivo.social-studies.5.revolution-causes": {
    materials: "1765–1775 Policy-to-Response timeline cards, cause-effect connectors, and colonial primary-source snippets",
    stimulus:
      "Road to 1775 — British Policies & Colonial Responses\n• 1765 — Stamp Act: Parliament taxed colonial printed paper (newspapers, legal documents, playing cards) without colonial representatives -> Colonists formed the Stamp Act Congress, petitioned Britain, and boycotted British goods ('no taxation without representation').\n• 1765 (expanded 1774) — Quartering Act: Required colonies to supply housing and provisions for British soldiers -> Colonial assemblies protested and refused funding, viewing peacetime troops as a threat to self-government.\n• 1773 — Tea Act: Gave the British East India Company a tax-favored monopoly on colonial tea -> Colonists staged the Boston Tea Party (Dec 1773), dumping 342 chests of tea into Boston Harbor.\n• 1774 — Coercive (Intolerable) Acts: Closed Boston Harbor and curtailed Massachusetts town meetings -> Twelve colonies united in the First Continental Congress (Sept 1774) to coordinate boycotts and defense, leading to Lexington and Concord in April 1775.",
    teach:
      "The American Revolution did not erupt overnight—it escalated over a decade through a chain of British policies and colonial responses between 1765 and 1775. After the costly French and Indian War, Britain's Parliament passed policies like the 1765 Stamp Act (taxing colonial paper goods) and the Quartering Act (requiring colonies to house and supply British troops). Because colonists had no elected lawmakers in Parliament, they answered with boycotts, petitions, and assembly protests—insisting on 'no taxation without representation.' When the 1773 Tea Act sparked the Boston Tea Party, Parliament struck back with the 1774 Coercive (Intolerable) Acts closing Boston Harbor, which pushed twelve colonies to unite at the First Continental Congress just months before fighting broke out in April 1775.",
    guided: {
      prompt: "Check the 1765–1775 chronology table. Which colonial response directly answered Parliament's 1765 Stamp Act?",
      choices: [
        "Colonists immediately drafted the US Constitution in 1765.",
        "Colonists organized the Stamp Act Congress, sent petitions, and boycotted British imports while protesting 'no taxation without representation.'",
        "Colonists closed Boston Harbor themselves to stop tea ships from sailing to France.",
      ],
      correct: 1,
      hint: "Look at the right-hand arrow beside the 1765 Stamp Act entry in the Road to 1775 table.",
    },
    practice: {
      prompt: "How did Parliament's Quartering Act (1765, expanded 1774) provoke resistance across American colonies?",
      choices: [
        "Requiring colonies to house and provision British soldiers led colonial assemblies to protest and withhold funds, seeing peacetime troops as a threat to self-rule.",
        "Quartering soldiers lowered paper taxes, so colonists celebrated by sending extra ships to London.",
        "The Quartering Act banned all colonial newspapers, causing printers to move to Canada.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each British imperial policy from 1765–1774 to the colonial response it directly triggered.",
      pairs: [
        ["Stamp Act (1765) taxing colonial paper and legal documents", "Stamp Act Congress, petitions, and boycotts of British goods"],
        ["Quartering Act (1765/1774) requiring housing and supplies for British troops", "Colonial assembly protests and refusal to fund peacetime troops"],
        ["Tea Act (1773) granting a British tea sales monopoly", "Boston Tea Party dumping 342 chests of tea into the harbor"],
        ["Coercive / Intolerable Acts (1774) closing Boston Harbor", "First Continental Congress uniting twelve colonies in boycott and defense"],
      ],
    },
    check: {
      prompt: "Place these four policy-and-response milestones in exact chronological order leading toward April 1775: (A) Coercive Acts -> First Continental Congress; (B) Stamp Act -> Stamp Act Congress & boycotts; (C) Tea Act -> Boston Tea Party; (D) Fighting at Lexington and Concord.",
      choices: [
        "C (1773) -> B (1765) -> A (1774) -> D (1775)",
        "A (1774) -> C (1773) -> B (1765) -> D (1775)",
        "B (1765) -> C (1773) -> A (1774) -> D (1775)",
      ],
      correct: 2,
    },
    reteach:
      "Think of the years 1765 to 1775 as a chain of falling dominoes—each British Policy domino knocks over a Colonial Response domino, which triggers an even tougher Policy domino! Domino 1 (1765): Stamp Act & Quartering Act -> Boycotts, petitions, and assembly protests. Domino 2 (1773): Tea Act -> Boston Tea Party. Domino 3 (1774): Coercive/Intolerable Acts closing Boston Harbor -> First Continental Congress uniting the colonies. Domino 4 (April 1775): Lexington and Concord. Reading both halves of each domino—Policy -> Response—shows WHY tensions climbed step by step.",
    transfer: {
      setting: "Revolutionary history museum timeline",
      prompt: "A museum curator needs to mount two missing caption cards in chronological order between 1765 and 1775. Which pair correctly orders the earlier policy-response pair before the later one?",
      choices: [
        "First: 1765 Stamp Act & Quartering Act protests; Later: 1774 Coercive Acts leading to the First Continental Congress",
        "First: 1774 First Continental Congress; Later: 1765 Stamp Act boycotts",
        "First: 1775 Lexington and Concord; Later: 1773 Boston Tea Party",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which historical summary links two British policies accurately to the colonial responses they provoked AND places those policy-response pairs in accurate chronological order toward 1775?",
      choices: [
        "First, the 1774 Intolerable Acts prompted colonists to call the 1765 Stamp Act Congress; next, the 1773 Tea Act persuaded colonial assemblies to house British soldiers voluntarily.",
        "First, the 1765 Stamp and Quartering Acts sparked boycotts and assembly protests; later, the 1773 Tea Act led to the Boston Tea Party, and 1774 Coercive Acts united twelve colonies in Congress.",
        "First, elected colonial assemblies passed the Stamp Act and Tea Act themselves in 1774 to pay war debts, which pushed Parliament to assemble the First Continental Congress in 1775.",
      ],
      correct: 1,
      rubric: {
        what: "linking British policies (taxes, quartering, Tea/Coercive Acts) to colonial responses in chronological order toward 1775",
        notYet: "Mixes up which colonial reaction matched which British policy or places 1765–1775 events out of historical sequence.",
        partly: "Connects two policies to accurate responses, needing a cue to sequence the pairs chronologically leading toward 1775.",
        yes: "Accurately links British policies such as taxes and quartering to the colonial responses each provoked and orders the escalation cleanly toward 1775.",
      },
    },
  },

  "aivo.social-studies.5.simple-interest-compute": {
    materials: "simple-interest calculation strip (Interest = Principal × Rate × Years), 100-square percent grids, and savings-growth tables",
    stimulus:
      "Simple Interest Worked Model\nFormula: Simple Interest = Principal × Annual Rate × Years\nExample: Deposit $200 at 5% (0.05) simple interest per year.\n• Year 1 Interest: $200 × 0.05 = $10  (Account Total after 1 year = $210)\n• Year 3 Interest: $10 × 3 = $30  (or $200 × 0.05 × 3 = $30; Account Total after 3 years = $230)\nKey Pattern: Because simple interest is computed on the original principal each year, tripling the time (1 year -> 3 years) triples the interest earned ($10 -> $30)!",
    teach:
      "When you deposit savings in a bank or credit union, the institution pays you interest as a reward for letting it hold your money. With simple interest, you earn the exact same dollar amount every year based strictly on your starting deposit (principal) and annual rate: Simple Interest = Principal × Annual Rate × Years. Follow our worked model for $200 at 5% simple interest: 5% means 5 cents per dollar (or $5 per $100), so $200 earns $10 in Year 1. Over 3 years, you earn $10 every single year—$10 × 3 = $30 total interest! Notice the proportional rule: tripling the time from 1 year to 3 years automatically triples your simple interest from $10 to $30.",
    guided: {
      prompt: "Maya deposits $100 in a youth savings account earning 4% simple interest per year. How much simple interest does she earn after 1 year, and how much simple interest after 3 years?",
      choices: [
        "$40 after 1 year, and $120 after 3 years",
        "$4 after 1 year, and $7 after 3 years",
        "$4 after 1 year ($100 × 0.04), and $12 after 3 years ($4 × 3)",
      ],
      correct: 2,
      hint: "Find 4% of $100 for 1 year first ($4 per hundred), then multiply that 1-year interest by 3 for three years.",
    },
    practice: {
      prompt: "Carlos puts $300 into a savings account paying 5% simple interest per year. Which pair correctly shows the simple interest earned after 1 year and after 3 years?",
      choices: [
        "$5 after 1 year, and $15 after 3 years",
        "$15 after 1 year ($300 × 0.05), and $45 after 3 years ($15 × 3)",
        "$15 after 1 year, and $30 after 3 years",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each savings deposit, simple interest rate, and time period to the exact dollar amount of simple interest earned.",
      pairs: [
        ["$100 saved at 6% simple interest for 1 year", "$6 interest earned"],
        ["$100 saved at 6% simple interest for 3 years", "$18 interest earned"],
        ["$200 saved at 5% simple interest for 2 years", "$20 interest earned"],
        ["$400 saved at 5% simple interest for 3 years", "$60 interest earned"],
      ],
    },
    check: {
      prompt: "Suppose a $250 deposit earns $10 of simple interest in 1 year at a 4% annual rate. Using your 1-year result, how much simple interest will that same $250 earn in 3 years, and what pattern proves it?",
      choices: [
        "$30, because simple interest pays $10 on the original $250 each year, so tripling time triples interest (3 × $10 = $30).",
        "$13, because simple interest adds the 3-year time count directly onto the $10 earned during the first year ($10 + 3 = $13).",
        "$100, because holding a $250 savings deposit for 3 years multiplies the first year's $10 interest by 10 ($10 × 10 = $100).",
      ],
      correct: 0,
    },
    reteach:
      "Turn percent rates into a quick 'Per-$100 Rule'! A 3% rate means you earn $3 every year for each $100 deposited; a 5% rate means $5 every year for each $100 deposited. Suppose you save $400 at 3%: since $400 is four hundreds, 1 year earns 4 × $3 = $12. Now stack three identical year-bars side by side: Year 1 ($12) + Year 2 ($12) + Year 3 ($12) = $36! Seeing three equal year-bars proves visually why tripling the years always triples your simple interest.",
    transfer: {
      setting: "Youth credit-union savings booth",
      prompt: "A youth credit union offers 4% annual simple interest on a $500 scholarship deposit. How much simple interest does the account earn in 1 year, how much in 3 years, and what is the total balance after 3 years?",
      choices: [
        "$4 in 1 year, $12 in 3 years, and $512 total balance",
        "$20 in 1 year ($500 × 0.04), $60 in 3 years ($20 × 3), and $560 total balance ($500 + $60)",
        "$200 in 1 year, $600 in 3 years, and $1,100 total balance",
      ],
      correct: 1,
    },
    show: {
      prompt: "Priya deposits $400 at 3% annual simple interest. Compute her simple interest after 1 year and after 3 years, and show how her numbers demonstrate the tripling-time rule.",
      choices: [
        "1 year earns $3 and 3 years earns $9, because the principal does not affect simple interest.",
        "1 year earns $12 and 3 years earns $15, because adding 2 extra years adds $3.",
        "1 year earns $12 ($400 × 0.03) and 3 years earns $36 ($12 × 3), showing directly that tripling time from 1 year to 3 years triples simple interest ($36 = 3 × $12).",
      ],
      correct: 2,
      rubric: {
        what: "calculating 1-year and 3-year simple interest and demonstrating that tripling time triples simple interest",
        notYet: "Adds the number of years directly to the dollar amount or misplaces the decimal when converting percent to a rate.",
        partly: "Computes 1-year simple interest accurately, needing a cue to multiply by 3 for three years or explain the proportional time pattern.",
        yes: "Accurately calculates simple interest for both 1 year and 3 years and uses the numerical results to show that tripling time triples simple interest.",
      },
    },
  },

  "aivo.social-studies.5.three-perspectives-1770s": {
    materials: "three-column 1770s Perspectives Chart (Colonist, British Official, Native Leader), shared-facts anchor card, and historical role profiles",
    stimulus:
      "Shared 1774–1775 Historical Facts — Tensions Over Western Lands & British Rule\nBritain kept the Royal Proclamation boundary barring colonial settlement west of the Appalachian Mountains, stationed royal soldiers in eastern North America, and enforced Parliament's trade and tax laws—while tensions moved toward open war in 1775.\n• Patriot Colonist (Frontier Farmer): Frustrated by Parliament's taxes without colonial votes and eager to clear new farms beyond the Appalachians.\n• British Royal Official: Responsible for paying off Britain's heavy war debt through imperial taxes, upholding Parliament's authority, and preventing costly frontier wars by enforcing boundary treaties.\n• Native Leader (Haudenosaunee / Shawnee Council): Determined to protect sovereign ancestral homelands, hunting territories, and diplomatic trade from surging colonial settlement—carefully weighing whether neutrality or alliance best protects their people.",
    teach:
      "Understanding the 1770s requires looking through more than one pair of eyes. The exact same events—imperial taxes, British troops, and disputes over the Appalachian frontier boundary—meant completely different things to three major groups living side by side. Keep the underlying 1774–1775 facts constant while listening to each figure's core concern: a Patriot colonist focused on self-government, unfair taxes, and opening western farmland; a British royal official focused on enforcing Parliament's laws, paying war debts, and avoiding expensive frontier battles; and a Haudenosaunee or Shawnee leader focused on defending sovereign homelands and deciding how diplomacy could keep settlers from seizing Native territory. Retelling the event through all three voices keeps history honest and human.",
    guided: {
      prompt: "Using the 1774–1775 stimulus, which set accurately names one specific concern for EACH of the three historical figures while keeping the shared facts consistent?",
      choices: [
        "Colonist: wanting self-taxation and western farmland; British official: upholding Parliament's laws and preventing costly frontier war; Native leader: protecting sovereign homelands from settler expansion",
        "Colonist: wanting higher royal taxes; British official: handing all colonies to France; Native leader: encouraging settlers to clear ancestral hunting grounds",
        "All three figures shared the exact same single goal of repealing the 1763 Proclamation Line immediately",
      ],
      correct: 0,
      hint: "Check each bullet in the stimulus to match the colonist's, British official's, and Native leader's distinct priorities.",
    },
    practice: {
      prompt: "In 1775, word spreads through the Ohio River valley that fighting has started in Massachusetts. Why did many Native nations carefully debate whether to stay neutral or ally with Britain rather than automatically joining Patriot colonists?",
      choices: [
        "Native nations living in the Ohio River valley had no diplomatic contact with British forts or colonial settlers anywhere in 1775.",
        "Britain's Proclamation Line had officially tried to slow settler expansion west, so Native leaders weighed which path best protected their homelands.",
        "Native councils hoped to send delegates across the Atlantic Ocean to vote on British tax bills inside Parliament in London.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each 1774–1775 statement about frontier boundaries and imperial tensions to the historical figure whose viewpoint it reflects.",
      pairs: [
        ["'Parliament taxes us without a vote and fences us out of fertile valleys west of the ridges.'", "Patriot colonist"],
        ["'Enforcing royal treaties and collecting revenue keeps order and avoids another costly frontier war.'", "British royal official"],
        ["'Whether king or rebel wins, our first duty is defending our nations' ancestral lands and villages.'", "Native leader"],
        ["'Royal laws barred new colonial farms west of the Appalachians while tensions grew in 1774–1775.'", "Shared historical fact"],
      ],
    },
    check: {
      prompt: "A classmate writes three retellings of the 1774 frontier crisis: for the colonist they say 'Britain restricted settlement west of the Appalachians,' for the British official they say 'Britain gave away all western land for free in 1774,' and for the Native leader they leave out any specific Native concern. What two errors need fixing?",
      choices: [
        "Remove the British official's retelling completely, change the date from 1774 to 1874, and combine the colonist and Native entries into one note.",
        "Keep both conflicting land facts so readers can guess which one happened, and leave the Native leader section blank until after 1776.",
        "Keep the shared fact consistent across all three views (Britain restricted western settlement) and add the Native leader's concern for defending homelands.",
      ],
      correct: 2,
    },
    reteach:
      "Draw a triangle around a central box titled 'Shared 1770s Event Facts' (so all three retellings stick to the same true dates and policies). Put 'Colonist' at Corner 1 with their key concern (self-government, taxes, western farms). Put 'British Official' at Corner 2 with their key concern (imperial authority, war-debt revenue, keeping frontier peace). Put 'Native Leader' at Corner 3 with their key concern (protecting ancestral homelands, sovereignty, and safe diplomacy). Check that each voice reacts to the SAME center box from its own genuine 1770s stakes.",
    transfer: {
      setting: "Living-history debate hall",
      prompt: "At a living-history forum on the 1774 Quebec Act and frontier tensions, three actors speak in character. Actor 1 worries Parliament is curbing colonial assemblies and limiting western claims; Actor 2 worries rebellion will shatter imperial trade and law; Actor 3 warns that broken land treaties endanger Indigenous villages. Who is each actor portraying?",
      choices: [
        "Actor 1 = Patriot colonist, Actor 2 = British royal official, Actor 3 = Native leader",
        "Actor 1 = Native leader, Actor 2 = Patriot colonist, Actor 3 = British royal official",
        "Actor 1 = British royal official, Actor 2 = Native leader, Actor 3 = Patriot colonist",
      ],
      correct: 0,
    },
    show: {
      prompt: "You must summarize the 1775 outbreak of conflict across the colonies and frontier from three consistent perspectives. Which summary keeps the facts aligned and captures one distinct concern for the colonist, British official, and Native leader?",
      choices: [
        "Facing the 1775 crisis, colonists urged Parliament to keep royal troops in towns, British officials cheered colonial boycotts, and Native leaders fought to expand colonial plantations.",
        "Facing the 1775 crisis, colonists and British officials held sharp disagreements over trade and royal authority, while Native nations remained completely unaffected until the 1850s.",
        "Facing the 1775 breakdown, a colonist focuses on self-rule and lifting taxes, a British official focuses on restoring royal order, and a Native leader focuses on protecting tribal lands and sovereignty.",
      ],
      correct: 2,
      rubric: {
        what: "retelling one 1770s event consistently from colonist, British official, and Native leader viewpoints with distinct concerns",
        notYet: "Contradicts core historical facts across viewpoints or omits the distinct concern of one or more of the three figures.",
        partly: "Retells two of the three 1770s perspectives clearly, needing a cue to articulate the third figure's historically grounded concern.",
        yes: "Keeps core 1770s facts consistent across all three retellings and accurately names one specific, historically grounded concern for the colonist, British official, and Native leader.",
      },
    },
  },

  "aivo.social-studies.5.windfall-split": {
    materials: "three-bucket Windfall Planner (Spending, Saving, Giving), play dollar bills, and two-sentence justification frame",
    stimulus:
      "Worked Windfall Plan — $50 Birthday & Prize Money\n• Spending Bucket: $15 (for a new paperback book and ice cream with a friend this weekend)\n• Saving Bucket: $25 (half of the windfall put toward a $100 bicycle goal)\n• Giving Bucket: $10 (donated to buy pet food for the neighborhood animal shelter)\n• Balance Check: $15 + $25 + $10 = $50 exactly!\n• Two-Sentence Justification: 'I placed half ($25) in saving so I move steadily closer to my $100 bicycle while keeping $15 for a small reward now. Putting $10 in giving lets me share part of my surprise money with animals at the local shelter.'",
    teach:
      "A windfall is unexpected extra money—like birthday cash, contest prize money, or a surprise bonus for helping with a big family project. Instead of spending a windfall all in one afternoon without thinking, smart money planners divide it intentionally across three buckets: Spending (for an enjoyable purchase now), Saving (for a larger future goal), and Giving (to support a community cause or help someone else). Every valid windfall plan passes two checks: first, the three bucket amounts MUST add up to the exact windfall total (for example, $15 + $25 + $10 = $50); second, you back up your split with a clear two-sentence justification linking each dollar amount to your real goals and values.",
    guided: {
      prompt: "Tessa receives a $40 windfall from winning a school science poster contest. She wants to save half ($20) for summer art camp, give $8 to a neighborhood food pantry, and put the rest in spending. How much goes into her Spending bucket so her plan balances exactly?",
      choices: [
        "$15, because $20 + $8 + $15 = $40",
        "$12, because $20 saving + $8 giving = $28, leaving $40 − $28 = $12 for spending",
        "$20, because spending and saving must always be equal amounts",
      ],
      correct: 1,
      hint: "Add Tessa's saving ($20) and giving ($8) first, then subtract that sum from her $40 windfall total.",
    },
    practice: {
      prompt: "Devon gets a $60 windfall and sets two priorities: include all three buckets (spending, saving, giving) and put at least half ($30 or more) toward his future acoustic guitar. Which split balances to $60 and fits his priorities?",
      choices: [
        "$20 spending, $35 saving, $15 giving (total $70)",
        "$30 spending, $30 saving, $0 giving (total $60)",
        "$15 spending, $35 saving, $10 giving (total $60)",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each action in a windfall plan to the bucket or verification step it belongs to.",
      pairs: [
        ["Setting aside $30 toward next autumn's bicycle", "Saving bucket"],
        ["Buying a $10 mystery novel at the bookstore this Saturday", "Spending bucket"],
        ["Contributing $10 to the school library book drive", "Giving bucket"],
        ["Verifying that $30 + $10 + $10 equals the $50 prize exactly", "Total-windfall math check"],
      ],
    },
    check: {
      prompt: "Two students split a $30 windfall into $10 spending, $15 saving, and $5 giving. Student A writes: 'I picked these numbers because they looked neat and fun.' Student B writes: 'I put the largest share ($15) in saving to reach my $45 skateboard goal sooner, while keeping $10 for a craft kit today. Setting aside $5 for giving lets me support our class food drive.' Why is Student B's justification stronger?",
      choices: [
        "Student B writes two clear sentences linking all three bucket amounts to concrete personal goals and community giving.",
        "Student B's three buckets add up to $45 instead of $30, which gives extra money for both saving and spending.",
        "Student A wrote too many extra details about skateboards and craft kits instead of keeping the defense short.",
      ],
      correct: 0,
    },
    reteach:
      "Use a three-jar drawing whenever surprise money arrives: Jar 1 = Spend, Jar 2 = Save, Jar 3 = Give. Step 1: Write the exact windfall amount across the top (for example, $80). Step 2: Decide which jar matches your biggest priority right now (such as saving for camp) and drop dollars into all three jars. Step 3: Add Jar 1 + Jar 2 + Jar 3—if the total is over or under $80, adjust before stopping! Step 4: Write two crisp sentences: Sentence 1 explains your Saving and Spending choices; Sentence 2 explains your Giving choice.",
    transfer: {
      setting: "Family garage-sale bonus",
      prompt: "After helping run a family garage sale, you earn an $80 bonus. You want to put at least $40 toward a robotics-camp deposit, donate something to a trail cleanup group, and still enjoy a weekend treat. Which split balances to $80 and honors every goal?",
      choices: [
        "$30 spending, $35 saving, $15 giving",
        "$20 spending, $48 saving, $12 giving",
        "$25 spending, $45 saving, $20 giving",
      ],
      correct: 1,
    },
    show: {
      prompt: "You win a $50 essay-contest windfall and want to save at least $25 toward a digital camera, donate part to the local library book drive, and keep a small spending treat. Which response shows an accurate three-bucket split AND a strong two-sentence justification?",
      choices: [
        "Split: $10 spending, $30 saving, $10 giving ($50 total). 'I saved $30 so I pass my $25 camera milestone early while keeping $10 for a small weekend treat. Putting $10 in giving lets me buy a children's book for the library drive.'",
        "Split: $20 spending, $25 saving, $15 giving ($60 total). 'I like books and cameras so I chose these numbers.'",
        "Split: $35 spending, $15 saving, $0 giving ($50 total). 'I spent almost all of it right away because saving takes too long.'",
      ],
      correct: 0,
      rubric: {
        what: "dividing a windfall accurately across spending, saving, and giving and defending the split in two sentences",
        notYet: "Creates bucket amounts that do not sum to the windfall total, leaves out a bucket, or gives no reason tied to goals.",
        partly: "Divides the windfall accurately across all three buckets, needing a cue to write a two-sentence justification linking numbers to priorities.",
        yes: "Allocates the exact windfall total across spending, saving, and giving and defends all three shares clearly in two goal-linked sentences.",
      },
    },
  },

  "c3.5.d2.civ.2": {
    materials: "Democratic Participation Case Cards, Rights-and-Duties T-chart, and civic scenario sorting board",
    stimulus:
      "How Democracy Depends on Citizens — Oakridge Civic Brief\nIn a democracy, power comes from the people—which means the system works only when citizens stay active and responsible.\n• Key Citizen Rights: Voting in free elections (at age 18+), speaking and petitioning elected officials, receiving a fair trial by jury, and equal protection under the law.\n• Key Citizen Responsibilities: Staying informed using accurate news sources, casting informed ballots, serving on juries when called, obeying democratically passed laws, paying lawful taxes for public services, and participating respectfully in civic hearings.",
    teach:
      "A democracy is not a machine that runs itself—it depends every single day on responsible citizen participation. Citizens hold vital rights like voting in elections, petitioning lawmakers, speaking openly about public issues, and receiving fair jury trials. Yet each right survives only because citizens accept matching responsibilities: a right to a fair jury trial works only when adults answer jury summonses honestly; free elections produce wise leaders only when voters research candidates and show up at the polls; and public debates stay constructive only when participants listen respectfully and follow shared laws. Even before age 18, fifth graders practice democratic citizenship by staying informed, speaking up constructively on school or neighborhood issues, and honoring community rules.",
    guided: {
      prompt: "Read the Oakridge Civic Brief. Why does the democratic right to a fair trial by jury depend directly on a matching citizen responsibility?",
      choices: [
        "Because judges cannot hold trials unless defendants pay jurors personally in cash",
        "Because juries are appointed for life by royal governors rather than citizens",
        "Because fair jury trials can exist only when everyday citizens accept the responsibility to serve honestly on juries when summoned",
      ],
      correct: 2,
      hint: "Think about who actually sits in the jury box during a fair trial and what happens if nobody accepts that civic duty.",
    },
    practice: {
      prompt: "Before a city election on whether to fund a new public library branch, Mr. Alvarez reads both sides of the ballot summary, attends a neighborhood Q&A forum, and casts his vote on Election Day. What democratic principle is Mr. Alvarez demonstrating?",
      choices: [
        "Democracy depends on informed, active participation—exercising the right to vote paired with the responsibility to research public issues first.",
        "Citizens should wait for officials to make every local funding decision without public input.",
        "Attending a neighborhood forum replaces the need to obey library rules afterward.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each civic scenario to whether it illustrates a Citizen Right or a Citizen Responsibility that keeps democracy working.",
      pairs: [
        ["Presenting a peaceful petition to the city council asking for safer bike lanes", "Citizen right"],
        ["Serving thoughtfully on a local jury to weigh courtroom evidence fairly", "Citizen responsibility"],
        ["Reading reliable facts about candidates before voting in a local election", "Citizen responsibility"],
        ["Receiving equal protection under local, state, and federal laws", "Citizen right"],
      ],
    },
    check: {
      prompt: "Suppose only 10% of voters in a town bother to vote, few residents attend public hearings, and people regularly ignore jury notices. What is the most likely consequence for their local democracy?",
      choices: [
        "Town services automatically improve because fewer people slow down meetings.",
        "Decisions may no longer reflect the whole community's needs, and courts struggle to provide timely, fair jury trials.",
        "Democracy works identically whether citizens participate or stay completely uninvolved.",
      ],
      correct: 1,
    },
    reteach:
      "Imagine democracy as a community rowboat: everyone holds the RIGHT to ride safely in the boat and help steer where it goes, and everyone shares the RESPONSIBILITY to pick up an oar—staying informed, voting when eligible, obeying laws, serving on juries, and speaking up constructively for neighbors. If people enjoy the ride while dropping every oar, the boat drifts off course! Whenever you analyze a civic scenario, ask two questions: (1) Does this show a protected Right or a shared Responsibility? (2) How does doing this duty keep the whole democracy strong?",
    transfer: {
      setting: "School-board public comment night",
      prompt: "A group of fifth graders researches sidewalk safety near their elementary school, gathers neighbor signatures on a respectful petition, and presents their data during public comment at a school-board meeting. Which civic combination does this show?",
      choices: [
        "Breaking local laws to force the school board to vote immediately",
        "Waiting until age 18 before taking any responsible interest in community problems",
        "Exercising the right to petition officials while modeling the democratic responsibility of informed, respectful civic participation",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which response accurately names two rights citizens hold, pairs them with two responsibilities that keep democracy working, and gives an everyday example of how individual participation matters?",
      choices: [
        "Rights: skipping taxes and ignoring speed limits; Responsibilities: choosing favorite sports teams; democracy runs automatically without citizen involvement.",
        "Rights: voting in elections and receiving a fair jury trial; Responsibilities: staying informed before casting ballots and serving on juries when called—for instance, researching a school-bond measure before voting ensures community decisions reflect informed voices.",
        "Rights: serving on a jury and paying lawful taxes; Responsibilities: never disagreeing with elected officials in public.",
      ],
      correct: 1,
      rubric: {
        what: "explaining how democracy relies on responsible participation and distinguishing citizens' rights and responsibilities with examples",
        notYet: "Lists rights without connecting them to civic duties or claims democracy functions well without citizen participation.",
        partly: "Names accurate citizen rights and responsibilities, needing a cue to explain how individual participation keeps democratic institutions working.",
        yes: "Distinguishes citizen rights from responsibilities with concrete everyday examples and clearly explains why democracy depends on active, informed participation.",
      },
    },
  },

  "c3.5.d3.src.1": {
    materials: "Erie Canal inquiry-question card, four numbered Source Evaluation Cards (Origin, Date, Type, Relevance), and two-pile sorting mat",
    stimulus:
      "Inquiry Question: 'How did the opening of the Erie Canal in 1825 change trade for New York towns?'\n• Source 1 (1826 Rochester Flour Mill Shipping Ledger): Weekly records of flour barrels shipped by canal barge vs. earlier overland wagons.\n• Source 2 (2023 New York State History Museum Article): Historian's overview citing 1820–1835 canal toll records and town growth maps.\n• Source 3 (1825 Pamphlet Paid For by the Mohawk Turnpike Road Company): Claims canal boats are slow, muddy, and unsafe compared with paying tolls on the company's wagon road.\n• Source 4 (2024 Travel Blog — 'Best Weekend Bike Rentals on the Erie Canal Trail'): Rates modern rental shops and ice-cream stands along the bike path.",
    teach:
      "Good historians do not grab the very first source they see—they evaluate every source for RELEVANCE (does it actually help answer my specific inquiry question?) and ORIGIN, CONTEXT, & BIAS (who made it, when, and why?). Look at our four Erie Canal sources for the 1825 trade question: Source 1 (an 1826 mill ledger) is a firsthand primary source directly measuring 1825–1826 shipments, and Source 2 (a 2023 museum article citing state records) is a trustworthy secondary source synthesizing evidence across towns. Source 4 is accurate for renting bikes in 2024, yet it goes into the 'does not help' pile because it says nothing about 1825 trade! And Source 3—written in 1825 by a rival turnpike road company—is relevant to understanding opposition, yet its financial stake signals clear bias that must be checked against neutral shipping data.",
    guided: {
      prompt: "Check the four sources against our inquiry question ('How did the opening of the Erie Canal in 1825 change trade for New York towns?'). Which source belongs in the 'Does Not Help My Question' pile, and why?",
      choices: [
        "Source 4 (2024 Travel Blog on weekend bike rentals), because it covers modern recreation rather than 1825 commercial trade",
        "Source 1 (1826 Rochester Flour Mill Ledger), because old shipping records cannot answer trade questions",
        "Source 2 (2023 State History Museum Article), because secondary sources are never useful for history",
      ],
      correct: 0,
      hint: "Compare each source's topic directly against the inquiry question about 1825 trade—one source is completely off-topic for that question.",
    },
    practice: {
      prompt: "Look closely at Source 3 (the 1825 pamphlet paid for by the Mohawk Turnpike Road Company). How do its origin (who made it) and context affect how much a researcher should trust its claim that canal barges were unsafe?",
      choices: [
        "Because it was printed in 1825, every claim inside it must be 100% objective and free of bias.",
        "Because a rival toll-road company paid for the pamphlet to protect its own wagon customers, it has strong commercial bias and must be cross-checked against independent shipping records.",
        "Because turnpike companies built the Erie Canal themselves, they are praising their own work.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each Erie Canal source card into the evaluation category that best describes its usefulness for the 1825 trade question.",
      pairs: [
        ["Source 1: 1826 Rochester Flour Mill shipping ledger", "Helps my question — direct primary trade data"],
        ["Source 2: 2023 State History Museum article citing toll records", "Helps my question — reliable secondary overview"],
        ["Source 3: 1825 rival turnpike company anti-canal pamphlet", "Use with caution — relevant origin but strong commercial bias"],
        ["Source 4: 2024 bike-rental and ice-cream travel blog", "Does not help my question — off-topic modern recreation"],
      ],
    },
    check: {
      prompt: "Why is combining Source 1 (1826 mill ledger) AND Source 2 (2023 museum article citing 1820–1835 toll records) stronger than relying on Source 3 alone?",
      choices: [
        "Because recent online travel blogs and museum summaries always replace firsthand shipping records from the 1800s.",
        "Because Source 3 contains shorter paragraphs than Source 1, and longer documents are automatically more accurate in history.",
        "Because pairing a firsthand 1826 ledger with an evidence-backed museum overview corroborates trade shifts better than one biased rival pamphlet.",
      ],
      correct: 2,
    },
    reteach:
      "Run every research source through a three-step 'Q-W-W' Filter before taking notes. Step 1 (Question match): Does this source give facts that actually answer MY question? If not—even if it is fun to read—park it in 'Does Not Help.' Step 2 (Who made it & why?): Check the author or sponsor—do they have a money or opinion stake that could slant the story (like a rival turnpike company attacking a canal)? Step 3 (When was it made?): Note whether it is a firsthand primary record from the time or a well-researched secondary source citing evidence, then cross-check multiple reliable sources together.",
    transfer: {
      setting: "Fifth-grade history-fair research table",
      prompt: "Your research question is: 'How did the 1903 Wright brothers flight at Kitty Hawk work?' You find (A) Orville Wright's 1903 diary entry describing wind speed and wingspan, (B) a 2022 airline ad selling beach vacations to North Carolina, and (C) a Smithsonian aerospace historian's diagram based on original flight logs. Which decision sorts these sources best?",
      choices: [
        "Keep only Source B because a 2022 travel ad has newer facts about North Carolina beaches than any diary written in 1903.",
        "Keep Sources A and C (primary diary plus evidence-based diagram) and set aside Source B as irrelevant modern advertising.",
        "Discard Source A and keep Sources B and C because personal diaries never hold reliable wind-speed or wingspan measurements.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A researcher asks: 'Why did salmon harvests decline on Cedar River after 1960?' They examine (1) 1955–1975 state wildlife fish-count tables, (2) a 1962 flyer from a dam-building contractor promising zero impact on fish, and (3) a 2025 recipe blog for grilled salmon. Which evaluation best sorts relevance AND weighs origin and bias?",
      choices: [
        "Use the 1955–1975 fish-count tables as relevant evidence, set aside the 2025 recipe blog as off-topic, and weigh the 1962 contractor flyer cautiously for financial bias.",
        "Trust the 1962 contractor flyer as the single unbiased primary source from that era, keep the 2025 recipe blog for salmon facts, and discard the wildlife fish-count tables.",
        "Treat all three sources as equally trustworthy evidence for the 1960 harvest decline because every document mentions Cedar River or salmon in its headline.",
      ],
      correct: 0,
      rubric: {
        what: "evaluating multiple sources for relevance, origin, date, and potential bias relative to an inquiry question",
        notYet: "Keeps off-topic sources solely for matching keywords or accepts financially biased sources at face value without examining origin.",
        partly: "Sorts relevant from irrelevant sources accurately, needing a cue to explain how who made a source and when shapes trustworthiness.",
        yes: "Accurately sorts sources by relevance to the inquiry question and clearly explains how author origin, timing, and potential bias affect reliability.",
      },
    },
  },
};
