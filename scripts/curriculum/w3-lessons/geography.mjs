/**
 * Wave 3 lesson sources — geography (Grades 6–8, k12w2-geography-k-8, Atlas).
 * Authored per skill against the Wave 3 manifest for Grades 6, 7, and 8
 * with shared spatial stimuli, balanced answer keys per grade, and R11–R15 compliance.
 */
export const lessons = {
  // ─────────────────────────── GRADE 6 (18 skills) ───────────────────────────

  "aivo.geography.6.analyze-migration-case": {
    materials: "annotated migration case excerpts, three-column Push-Pull-Barrier sorting mats, and regional route maps",
    stimulus:
      "Case Brief — 1935–1939 Southern Plains to Central Valley Migration\n• Excerpt A (Oklahoma farm ledger, 1936): 'Three dry summers turned topsoil to drifting dust; wheat yields fell below seed cost, and the county bank foreclosed on two neighboring sections.'\n• Excerpt B (Handbill posted in Amarillo, 1937): 'Cotton and peach growers in Kern County, California seek seasonal pickers—cash wages paid weekly beside irrigated groves.'\n• Excerpt C (Family travel diary, 1938): 'Our truck radiator boiled twice crossing the Mojave Desert, and border inspection officers turned back families who lacked cash savings for fuel.'",
    teach:
      "Geographers analyze migration by sorting real evidence into three distinct forces: push factors, pull factors, and intervening barriers. A push factor is a hardship that drives residents away from their origin, such as Excerpt A's prolonged drought, dust storms, and farm foreclosures on the Southern Plains. A pull factor is an opportunity that attracts migrants toward a specific destination, such as Excerpt B's advertised cash wages in California's irrigated orchards. An intervening barrier is a physical, financial, or legal obstacle along the journey itself, shown in Excerpt C by desert heat, vehicle breakdowns, and highway inspection checkpoints.",
    guided: {
      prompt: "Using the 1935–1939 Southern Plains case brief, which evidence belongs in the Push Factor column rather than the Barrier column?",
      choices: [
        "Three consecutive dry summers that destroyed wheat crops and triggered farm foreclosures",
        "Desert highway heat that overheated migrant truck radiators near the California border",
        "Border inspection officers turning away travelers who carried little cash for fuel",
      ],
      correct: 0,
      hint: "Separate conditions that drove families out of Oklahoma from obstacles they met along the road.",
    },
    practice: {
      prompt: "In the Southern Plains case brief, how should a geographer classify the Amarillo handbill promising weekly cash wages in Kern County groves?",
      choices: [
        "A physical barrier blocking westbound roads across the desert",
        "A pull factor drawing migrants toward a specific destination",
        "A push factor forcing farm owners to abandon ruined fields",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each detail from the Southern Plains migration record into the geographic factor it represents.",
      pairs: [
        ["Drifting dust storms and bank foreclosures in Oklahoma", "Push factor"],
        ["Advertised weekly cash wages in irrigated California orchards", "Pull factor"],
        ["Overheated engines while crossing the Mojave Desert", "Physical barrier"],
        ["State border checkpoints screening travelers without savings", "Legal or financial barrier"],
      ],
    },
    check: {
      prompt: "A classmate classifies 'border inspection checkpoints turning back travelers' as a push factor in Oklahoma. Why does that label need revision?",
      choices: [
        "Checkpoints advertised seasonal orchard wages and housing for newly arriving farmworkers",
        "Checkpoints operated inside Oklahoma farm towns before families loaded their trucks",
        "Checkpoints obstructed migrants along the journey rather than driving them from home",
      ],
      correct: 2,
    },
    reteach:
      "Draw a simple arrow from Origin on the left to Destination on the right, with a tall hurdle drawn across the middle of the arrow. Any hardship sitting at the Origin side that makes staying untenable goes under Push. Any attraction sitting at the Destination side that draws people toward that specific place goes under Pull. Anything standing on the arrow between them—such as mountain passes, arid deserts, steep travel fares, or restrictive border rules—is an intervening barrier.",
    transfer: {
      setting: "Great Migration history exhibit",
      prompt: "A 1918 museum panel describes Black families leaving rural Mississippi sharecropping debt and Jim Crow laws for Chicago meatpacking plants, while noting expensive train fares and southern rail-station police harassment. Which item from the exhibit is an intervening barrier?",
      choices: [
        "Expensive rail tickets and station police interference along the route north",
        "Higher industrial wages offered by Chicago factories and stockyards",
        "Unfair sharecropping contracts and discriminatory local laws in rural counties",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this modern field account: 'After a coastal cyclone flooded rice paddies in southern Bangladesh, young adults looked toward garment workshops in Dhaka, though washed-out ferry docks delayed travel for two weeks.' Which classification matches all three migration factors accurately?",
      choices: [
        "Push: washed-out ferry docks; Pull: coastal cyclone; Barrier: Dhaka garment workshops",
        "Push: flooded rice paddies; Pull: Dhaka garment jobs; Barrier: damaged ferry docks",
        "Push: Dhaka garment jobs; Pull: flooded rice paddies; Barrier: seasonal rice planting",
      ],
      correct: 1,
      rubric: {
        what: "classifying push factors, pull factors, and intervening barriers from migration case excerpts",
        notYet: "Groups hardships from the origin, destination attractions, and journey obstacles into one category without distinguishing where each acts.",
        partly: "Identifies push and pull factors accurately from the account, needing a reminder to separate route obstacles into the barrier category.",
        yes: "Accurately separates origin push factors, destination pull factors, and intervening route barriers using direct textual evidence.",
      },
    },
  },

  "aivo.geography.6.apply-carrying-capacity": {
    materials: "carrying-capacity balance cards, fishery harvest charts, and rangeland renewal tables",
    stimulus:
      "Resource Brief — Grand Banks Atlantic Cod Fishery (Northwest Atlantic)\n• Estimated sustainable annual renewal (1955–1965): ~250,000 metric tons/year\n• Peak factory-trawler harvest (1968): 810,000 metric tons/year\n• Remaining spawning stock by 1992: under 1% of 1960 levels, prompting a total commercial fishing moratorium\n• Note: Bottom-dragging nets also scraped seafloor sponge nurseries, lowering the sea's future capacity to rebuild cod stocks.",
    teach:
      "Carrying capacity is the largest population or harvest level an environment can sustain over time without degrading the resource base. Think of a fishery or pasture like a living savings account: if people harvest no more than the annual renewal rate, stocks stay healthy. On the Grand Banks, factory trawlers pulled up 810,000 metric tons in 1968—more than triple the cod population's natural renewal rate of 250,000 metric tons. Worse still, heavy bottom nets damaged seafloor breeding habitat, proving that carrying capacity is not a fixed constant—overuse and habitat damage can shrink what a place can support.",
    guided: {
      prompt: "Look at the Grand Banks cod fishery data brief. What comparison directly demonstrates that fishing exceeded the ocean's carrying capacity in 1968?",
      choices: [
        "Coastal fishing crews replaced small wooden dories with larger steel-hulled vessels",
        "Harvests hit 810,000 metric tons while natural renewal averaged 250,000 metric tons",
        "Atlantic cod remained the highest-priced seafood export across eastern Canadian ports",
      ],
      correct: 1,
      hint: "Compare the amount harvested in 1968 against the amount the cod population could naturally replace each year.",
    },
    practice: {
      prompt: "In the Grand Banks brief, why did cod populations remain scarce even years after the 1992 commercial fishing closure?",
      choices: [
        "Seasonal cold ocean currents carried all adult cod south toward warmer subtropical waters",
        "Regional fishing moratoriums lasted only two winter months before trawling resumed fully",
        "Bottom-dragging nets destroyed seafloor nursery habitat, lowering future carrying capacity",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each resource-management event to its effect on carrying capacity or resource balance.",
      pairs: [
        ["Harvesting 810,000 tons when renewal is 250,000 tons", "Exceeds carrying capacity"],
        ["Scraping seafloor nursery sponges with weighted nets", "Lowers future carrying capacity"],
        ["Setting catch limits below annual fish reproduction", "Stays within carrying capacity"],
        ["Restoring seagrass beds where juvenile fish shelter", "Raises future carrying capacity"],
      ],
    },
    check: {
      prompt: "A student argues that carrying capacity for a grazing valley never changes once scientists measure it. Which real-world observation disproves that claim?",
      choices: [
        "Prolonged drought and soil compaction slow grass regrowth, shrinking the herd supported",
        "Ranchers rotate cattle across fenced pastures while annual rainfall remains steady",
        "Seasonal grazing herds follow identical creek corridors during morning and evening hours",
      ],
      correct: 0,
    },
    reteach:
      "Picture a rainwater tank feeding a garden: the roof gutter refills 250 liters a day, which is your renewal rate. If you draw 200 liters a day, the water level stays full forever. If you pump out 810 liters a day, the tank empties—and if cracks split the tank wall, it cannot even hold 250 liters anymore. In geography, carrying capacity compares the resource's renewal rate against human extraction, while checking whether habitat damage or restoration has shifted the ceiling itself.",
    transfer: {
      setting: "Sahel rangeland stewardship briefing",
      prompt: "During a dry decade in a semi-arid pasture, native grasses regenerate enough forage for 400 goats, yet herds expand to 950 goats around one deep borehole. Trampled soil forms a hard crust where rain runs off instead of soaking in. What explains the resulting rangeland decline?",
      choices: [
        "Deep borehole pumps cooled local groundwater too sharply for native grass roots to sprout",
        "Grazing demand surpassed grass renewal while soil crusting lowered carrying capacity",
        "Local pastoral herds avoided the borehole zone whenever seasonal drought temperatures peaked",
      ],
      correct: 1,
    },
    show: {
      prompt: "A coastal bay produces about 12,000 pounds of new oysters each year. After automated dredges take 32,000 pounds annually for four years and crush the shell reefs baby oysters attach to, harvests crash. Which geographic conclusion is strongest?",
      choices: [
        "Consumer demand collapsed abruptly after nearby harbor towns switched to farmed shellfish",
        "Carrying capacity stays constant because modern dredges locate deeper untouched beds",
        "Harvesting outpaced natural renewal and reef damage lowered the bay's carrying capacity",
      ],
      correct: 2,
      rubric: {
        what: "applying carrying capacity to explain overfishing or overgrazing and showing why capacity shifts",
        notYet: "Describes a shortage vaguely without comparing extraction rates to natural renewal or noting habitat effects.",
        partly: "Compares harvest volume against natural renewal accurately, needing support to explain how habitat damage changes future capacity.",
        yes: "Explains overharvesting by comparing extraction to renewal rates and shows with case evidence why carrying capacity can decrease or recover.",
      },
    },
  },

  "aivo.geography.6.calculate-population-density": {
    materials: "country population-and-area data cards, grid-square density models, and calculators",
    stimulus:
      "Country Density Reference Table (rounded figures)\n• Netherlands: Population 18,000,000 | Land Area 40,000 km²\n• Mongolia: Population 3,300,000 | Land Area 1,500,000 km²\n• Egypt: Population 110,000,000 | Land Area 1,000,000 km² (Note: ~95% of Egyptians live along the narrow Nile Valley and Delta, roughly 5% of national land)",
    teach:
      "Population density measures how many people share each unit of land area: divide total population by total land area. Using the reference table, the Netherlands has 18,000,000 people divided by 40,000 square kilometers, giving 450 people per square kilometer. Mongolia has 3,300,000 people divided by 1,500,000 square kilometers, giving just 2.2 people per square kilometer. That huge gap shapes daily life—compact rail networks and multistory apartments in the Netherlands versus long highway distances and mobile herding in Mongolia—yet geographers remember that national averages hide uneven clustering, just as Egypt's 110 people per square kilometer masks dense crowding beside the Nile and empty desert beyond.",
    guided: {
      prompt: "Using the Country Density Reference Table, what is Egypt's national population density, and what critical caution must accompany that number?",
      choices: [
        "1,100 people/km², showing that nearly every desert oasis across Egypt is tightly crowded",
        "11 people/km², showing that sparse settlement extends right along the Nile River valley",
        "110 people/km², noting that ~95% of residents actually cluster along the Nile corridor",
      ],
      correct: 2,
      hint: "Divide 110,000,000 by 1,000,000, then check the table's note about where most Egyptians actually live.",
    },
    practice: {
      prompt: "Island Nation A has 600,000 residents on 1,200 km² of land. Mountain Nation B has 1,200,000 residents on 60,000 km² of land. Which comparison states both densities accurately?",
      choices: [
        "Island Nation A averages 500 people/km², while Mountain Nation B averages 20 people/km²",
        "Island Nation A averages 20 people/km², while Mountain Nation B averages 500 people/km²",
        "Island Nation A averages 50 people/km², while Mountain Nation B averages 200 people/km²",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each population-density figure or limitation to the everyday spatial conclusion it supports.",
      pairs: [
        ["Netherlands: 450 people/km²", "High demand for multi-story housing and frequent public transit"],
        ["Mongolia: 2.2 people/km²", "Long travel distances between towns and sparse road grids"],
        ["Egypt: 110 people/km² national mean", "Average hides extreme crowding along the Nile and empty Sahara"],
        ["Total population divided by total land area", "Formula that turns raw headcount into a space comparison"],
      ],
    },
    check: {
      prompt: "A student notes that Mongolia has 3.3 million people and an island nation has 600,000 people, so the student concludes Mongolia must feel more crowded. What mistake did the student make?",
      choices: [
        "The student multiplied both national totals by their average household sizes first",
        "The student compared raw population totals without dividing by total land area",
        "The student excluded Mongolia's capital city residents from the national population count",
      ],
      correct: 1,
    },
    reteach:
      "Always write the density fraction with People on top and Land Area on the bottom: Density = People ÷ Area. Check your zeros carefully by canceling matching zeros in numerator and denominator before dividing—for example, 18,000,000 ÷ 40,000 simplifies to 1,800 ÷ 4 = 450 people per square kilometer. Once you have two density numbers, pause for a second step: ask whether mountains, deserts, or rivers squeeze most residents into a tiny slice of the map instead of spreading them evenly.",
    transfer: {
      setting: "State ambulance funding review",
      prompt: "A state health board compares Coastal County (240,000 residents on 400 km²) with Ranch County (18,000 residents on 3,000 km²). Which density comparison and service implication fits the figures?",
      choices: [
        "Coastal County has 60/km² and Ranch County has 600/km², so Ranch County needs urban trauma towers",
        "Coastal County (600/km²) and Ranch County (60/km²) need identical station spacing per square mile",
        "Coastal County (600/km²) needs high-capacity hospitals; Ranch County (6/km²) needs mobile air coverage",
      ],
      correct: 2,
    },
    show: {
      prompt: "Country X has 9,000,000 people across 30,000 km². Country Y also has 9,000,000 people, spread across 900,000 km² that include a vast dry interior. Which analysis accurately calculates both densities and interprets daily life?",
      choices: [
        "Country X averages 300/km² and Country Y averages 10/km²; X favors dense transit while Y's mean may hide crowded coasts",
        "Country X averages 30/km² and Country Y averages 100/km², proving Country Y's desert towns hold identical crowds to its ports",
        "Both countries share identical neighborhood crowding and commute patterns because both hold exactly 9,000,000 residents total",
      ],
      correct: 0,
      rubric: {
        what: "calculating population density for two places and interpreting daily-life patterns without assuming uniform spread",
        notYet: "Confuses total population with density or divides area by population without linking the value to land sharing.",
        partly: "Computes at least one density value correctly and notes a daily-life difference, needing a cue to caution against assuming uniform distribution.",
        yes: "Calculates both population densities accurately, explains realistic daily-life implications, and notes that averages can mask uneven local clustering.",
      },
    },
  },

  "aivo.geography.6.classify-region-types": {
    materials: "regional classification cards, transit-hub diagrams, and perceptual mental-map surveys",
    stimulus:
      "Regional Classification Dossier\n• Case 1 — State of Colorado: Defined by legal survey borders where one state government enforces the same statutes.\n• Case 2 — Twin Cities Metro Commuter Shed: Defined by highway corridors, light-rail lines, and daily work trips flowing into Minneapolis–St. Paul.\n• Case 3 — 'The Midwest': Defined by residents' cultural associations and mental maps, with different people including or excluding states like Missouri or Oklahoma.\n• Case 4 — Köppen Arid Climate Zone: Defined by measured annual rainfall falling below a set evaporation threshold.",
    teach:
      "Geographers divide Earth into three types of regions depending on what holds the area together. A formal region shares a measurable, uniform trait across its boundary—such as Colorado's legal jurisdiction or the Köppen Arid Climate Zone's rainfall threshold. A functional region is organized around a central node and the active flows connecting it outward, like the Twin Cities commuter rail and highway network. A perceptual (or vernacular) region exists in people's shared cultural perceptions and mental maps, like 'the Midwest,' whose exact borders shift depending on whom you ask.",
    guided: {
      prompt: "In the Regional Classification Dossier, why are both Case 1 (State of Colorado) and Case 4 (Köppen Arid Climate Zone) classified as formal regions?",
      choices: [
        "Each shares one measurable, uniform trait across a defined mapped boundary",
        "Each expands and shrinks whenever commuters switch to different regional bus routes",
        "Each relies strictly on informal cultural nicknames that vary among local residents",
      ],
      correct: 0,
      hint: "Look for what legal jurisdiction and a measured rainfall threshold have in common as boundary rules.",
    },
    practice: {
      prompt: "A regional public radio station broadcasts traffic and weather alerts from a hilltop tower in Denver, reaching listeners across 45 surrounding miles before static fades the signal. Which region type describes its listening area?",
      choices: [
        "A perceptual region shaped by residents' personal opinions about nearby towns",
        "A functional region organized around a central tower hub and signal reach",
        "A formal region defined by uniform elevation across the Front Range foothills",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each geographic example into the region category that matches how its boundaries are defined.",
      pairs: [
        ["French-speaking majority provinces mapped from census data", "Formal region"],
        ["Suburban towns linked by daily ferry commutes into Seattle", "Functional region"],
        ["'Downstate' or 'The Sun Belt' drawn differently by different residents", "Perceptual region"],
        ["County boundary where one school board sets uniform tax rates", "Formal region"],
      ],
    },
    check: {
      prompt: "Why do geographers classify 'The American South' or 'The Midwest' as perceptual regions rather than formal regions?",
      choices: [
        "They are organized around a single central rail hub and electric power substation",
        "They follow one fixed latitude parallel established by federal survey legislation",
        "People draw their borders differently based on cultural identity and mental maps",
      ],
      correct: 2,
    },
    reteach:
      "Test any region with three quick diagnostic questions. First, ask: 'Does every square mile share one measurable rule, trait, or border?' If yes—like a language majority, state line, or climate band—it is Formal. Second, ask: 'Does everything flow toward or out from one central hub like a transit terminal, warehouse, or hospital?' If yes, it is Functional. Third, ask: 'Do different people disagree on where the edge lies because it lives in cultural reputation and mental maps?' If yes, it is Perceptual.",
    transfer: {
      setting: "Regional tourism planning workshop",
      prompt: "A state tourism board examines three maps: Map X traces the official watershed boundary of the Chesapeake Bay; Map Y maps the delivery radius of a Baltimore produce depot; Map Z shows areas locals casually call 'Crab Country.' How should the board label Map X, Map Y, and Map Z?",
      choices: [
        "Map X: formal region; Map Y: functional region; Map Z: perceptual region",
        "Map X: perceptual region; Map Y: formal region; Map Z: functional region",
        "Map X: functional region; Map Y: perceptual region; Map Z: formal region",
      ],
      correct: 0,
    },
    show: {
      prompt: "A student claims a city's subway service area is a formal region because all riders buy fare cards. Which correction accurately classifies the area and justifies the label?",
      choices: [
        "It is a perceptual region because neighborhood riders draw subway boundaries differently on mental maps",
        "It is a functional region defined by daily transit links radiating from central downtown transfer hubs",
        "It is a formal region because every station along the line shares identical municipal sales tax rates",
      ],
      correct: 1,
      rubric: {
        what: "classifying formal, functional, and perceptual regions and justifying each label with boundary criteria",
        notYet: "Assigns region labels without linking them to uniform traits, hub connections, or shifting cultural perceptions.",
        partly: "Labels two region types accurately but mixes up hub-linked functional regions with uniform formal traits.",
        yes: "Classifies formal, functional, and perceptual regions accurately and justifies each label using clear boundary evidence.",
      },
    },
  },

  "aivo.geography.6.classify-settlement-patterns": {
    materials: "topographic settlement map strips, aerial land-use cards, and pattern classification charts",
    stimulus:
      "Settlement Survey Brief\n• Map A (St. Lawrence Valley, Quebec): Narrow farmhouses and barns stand side by side along the riverbank road, with long thin fields stretching back from the water.\n• Map B (Alpine Crossroads Village, Bavaria): Thirty homes, a bakery, and a school cluster tightly around a central stone plaza where two valley passes intersect.\n• Map C (Saskatchewan Prairie Township): Single farmsteads sit half a mile to a mile apart in the middle of vast, square mechanized wheat sections.",
    teach:
      "Geographers read settlement patterns on maps and aerial views to uncover how physical terrain and economic work shape where buildings stand. A linear settlement stretches in a line along a transport or resource corridor—such as Map A's farmhouses lined up so every family gets St. Lawrence River dock access. A clustered (nucleated) settlement bunches tightly around a shared focal point, such as Map B's crossroads plaza, water well, or market square. A dispersed settlement spreads isolated homes far apart across wide acreage, as in Map C, where large-scale prairie farming requires broad open fields around each homestead.",
    guided: {
      prompt: "Look at Map A in the Settlement Survey Brief. Which settlement pattern appears along the St. Lawrence Valley, and what cause explains it?",
      choices: [
        "Dispersed, because dense forest clearings forced farmsteads to stay miles away from neighbors",
        "Linear, because residents aligned homes in a ribbon for shared riverfront and road access",
        "Clustered, because farmers packed all barns tightly into one circular courtyard away from water",
      ],
      correct: 1,
      hint: "Notice the straight-line layout of houses along the riverbank and why every farm wanted water frontage.",
    },
    practice: {
      prompt: "Which cause best explains why Map C's Saskatchewan prairie township developed a dispersed settlement pattern?",
      choices: [
        "Steep valley walls restricted farm buildings to one narrow canyon trail beside the creek",
        "Early settlers grouped cabins tightly inside defensive palisades around a central well",
        "Mechanized grain farms span large square tracts so each homestead sits on its own land",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each mapped landscape description to the settlement pattern it illustrates.",
      pairs: [
        ["Cottages strung out for six miles along a narrow fjord highway", "Linear settlement"],
        ["Homes and shops grouped tightly around a desert oasis spring", "Clustered settlement"],
        ["Ranch houses separated by wide fenced grazing pastures", "Dispersed settlement"],
        ["Houses lining both banks of an irrigation canal in a flat delta", "Linear settlement"],
      ],
    },
    check: {
      prompt: "An aerial photo of an old farming valley shows twenty houses tightly grouped around a church and millpond, surrounded by unfenced fields. How should you classify this settlement and explain its formation?",
      choices: [
        "Clustered settlement formed so neighbors could share water, milling, and community services",
        "Dispersed settlement formed because each family isolated its home across separate square miles",
        "Linear settlement formed along a straight highway running across the outer edge of the valley",
      ],
      correct: 0,
    },
    reteach:
      "Step back from the map and trace the dots representing buildings with your finger. If the dots form a tight bunch like grapes around one hub—a spring, harbor, mine, or crossroads—that is Clustered. If the dots string out like beads on a wire following a river, canal, valley floor, or highway, that is Linear. If the dots scatter thinly across the entire square with wide open gaps between neighbors, that is Dispersed. Always finish by naming the physical or economic reason—water frontage, shared defense, or large farm acreage—that produced the layout.",
    transfer: {
      setting: "County rural zoning review",
      prompt: "Planners examine a narrow Appalachian hollow where 48 homes sit in a single ribbon beside a creek and two-lane road, hemmed in by steep wooded ridges on both sides. Which pattern classification and causal explanation belong in their report?",
      choices: [
        "Dispersed pattern caused by level mechanized wheat tracts stretching wide across the ridge",
        "Linear pattern shaped by steep valley walls confining homes to the flat creekside strip",
        "Clustered pattern caused by converging interstate rail hubs radiating outward in a circle",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare two aerial maps: Area 1 shows isolated cattle ranches spaced two miles apart across rolling grassland; Area 2 shows fishing cabins packed tightly around a protected crescent cove. Which summary classifies both accurately with sound causes?",
      choices: [
        "Area 1 is linear along a stream corridor; Area 2 is dispersed to keep docks far apart along shore",
        "Area 1 is clustered around a central stockyard; Area 2 is linear along a straight coastal highway",
        "Area 1 is dispersed across wide grazing tracts; Area 2 is clustered around a sheltered cove harbor",
      ],
      correct: 2,
      rubric: {
        what: "classifying settlements as clustered, linear, or dispersed and explaining a physical or human cause",
        notYet: "Names a settlement shape inconsistently or describes building color without connecting layout to terrain or land use.",
        partly: "Identifies clustered, linear, or dispersed shapes accurately, needing a prompt to link each pattern to a geographic cause.",
        yes: "Classifies settlement patterns accurately from maps or descriptions and explains realistic physical or economic causes for each layout.",
      },
    },
  },

  "aivo.geography.6.combine-source-types": {
    materials: "three-source place dossiers (map, photograph, data table) and source-citation tracking grids",
    stimulus:
      "Three-Source Place Dossier — Port of Rotterdam, Netherlands (Question: How does Rotterdam stay a major European shipping gateway despite sitting on low delta land?)\n• Source 1 (Hydrologic Map): Traces the Rhine and Meuse river mouths meeting the North Sea, ringed by storm-surge barriers and deep dredged channels.\n• Source 2 (Aerial Photograph): Shows automated gantry cranes lifting shipping containers off ocean freighters directly onto inland river barges and rail cars.\n• Source 3 (Port Data Table, 2023): Cargo handled = 438 million metric tons; Average polder elevation = −2 meters below sea level; Inland freight split = 39% river barge, 47% truck, 14% rail.",
    teach:
      "No single geographic source tells a complete story about a place, so geographers triangulate a map, a photograph, and a data table together. In the Rotterdam dossier, the hydrologic map explains spatial position—where the Rhine and Meuse connect inland Europe to the North Sea behind storm barriers. The aerial photograph reveals visible on-the-ground infrastructure—cranes transferring containers straight onto barges and trains. The data table supplies hard measurements—438 million tons of cargo, −2 meter elevation, and exact inland transport shares. Citing which specific source provided each detail keeps your geographic argument verifiable.",
    guided: {
      prompt: "Using the Rotterdam Three-Source Dossier, which statement correctly matches a geographic fact to the source that actually supplies it?",
      choices: [
        "The aerial photograph proves annual cargo tonnage reached 438 million metric tons",
        "The port data table traces the curved bends where the Rhine meets the North Sea",
        "The hydrologic map locates storm-surge barriers along the Rhine–Meuse mouths",
      ],
      correct: 2,
      hint: "Check each bullet in the dossier to verify whether a map, a photo, or a table can actually display that kind of evidence.",
    },
    practice: {
      prompt: "If a student wants to show how Rotterdam transfers cargo from ocean vessels to inland barges and also quantify what share moves by barge, which pair of sources from the dossier must be cited?",
      choices: [
        "Source 2 (photo) for crane-to-barge transfer and Source 3 (table) for the 39% barge share",
        "Source 1 (map) for crane equipment layout and Source 2 (photo) for exact metric tons shipped",
        "Source 3 (data table) alone because port tables display both visual pier layouts and tonnage",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each research detail about the Port of Rotterdam to the source type best suited to provide it.",
      pairs: [
        ["Location of storm-surge barriers along river mouths", "Hydrologic map"],
        ["Visual layout of cranes loading rail cars beside piers", "Aerial photograph"],
        ["438 million metric tons of yearly freight and −2 m elevation", "Port data table"],
        ["Path connecting North Sea shipping lanes to inland Europe", "Hydrologic map"],
      ],
    },
    check: {
      prompt: "Why does answering the Rotterdam question with all three sources produce a stronger geographic explanation than relying solely on the data table?",
      choices: [
        "Data tables are less reliable than photographs for counting exact annual shipping tonnage",
        "The map locates river links and the photo shows port equipment that raw figures omit",
        "Aerial photographs measure elevation below sea level more precisely than survey tables do",
      ],
      correct: 1,
    },
    reteach:
      "Make a three-box evidence log before writing your answer about a place: Box 1 Map (Where features sit and connect), Box 2 Photo (What land use and structures look like on the ground), and Box 3 Data Table (How much, how high, or what percentage). Take one fact from each box and tag it with its source name in parentheses. That discipline prevents claiming a photo gave you a percentage or a table showed you compass directions.",
    transfer: {
      setting: "National park trailhead briefing",
      prompt: "To investigate why Glacier National Park's Going-to-the-Sun Road closes most of the year, a ranger shares a topographic route map, a June snowplow photo showing 15-foot drifts, and a monthly snowfall table averaging 640 inches at Logan Pass. Which synthesis cites all three sources accurately?",
      choices: [
        "The photo gives the 640-inch annual average, the table maps the alpine switchbacks, and the map shows snowplow height",
        "Only the snowplow photograph is needed because route maps and snowfall tables duplicate the same visual scene",
        "The map traces the high alpine pass, the photo shows 15-foot June snow walls, and the table documents 640-inch snowfall",
      ],
      correct: 2,
    },
    show: {
      prompt: "Students investigate why Phoenix expanded rapid cooling centers across central neighborhoods using (1) a shaded heat-island map highlighting asphalt downtown tracts, (2) a street photo showing bare concrete bus stops without shade trees, and (3) a city table recording 113 days above 100°F and emergency heat calls by ZIP code. Which response combines and cites all three sources properly?",
      choices: [
        "Map: downtown heat-island tracts; Photo: unshaded concrete bus stops; Table: 113 hot days and ZIP-code calls",
        "Photo: exact citywide ZIP-code heat calls; Table: sidewalk shade-tree spacing; Map: bus-stop concrete glare",
        "Map alone covers all three points because heat-island maps embed street photos and hospital dispatch tables",
      ],
      correct: 0,
      rubric: {
        what: "answering a geographic place question by synthesizing and accurately citing a map, photograph, and data table",
        notYet: "Draws details from only one source or attributes numerical figures to a photo or spatial shapes to a data table.",
        partly: "Uses two of the three sources accurately to support the place answer, needing a cue to integrate and cite the third.",
        yes: "Synthesizes complementary evidence from a map, photo, and data table and cites accurately what each source contributed.",
      },
    },
  },

  "aivo.geography.6.compare-arid-adaptations": {
    materials: "desert water-engineering cross-sections, climate comparison cards, and society case briefs",
    stimulus:
      "Arid Water-Adaptation Brief\n• Society 1 — Historic Iranian Plateau (Qanat System): Communities dug gently sloped underground tunnels from mountain alluvial fans to desert towns. Gravity carried cool snowmelt miles underground, cutting surface evaporation to near zero and sustaining oasis orchards without mechanical pumps.\n• Society 2 — Ancestral Puebloan & Hopi Mesas (Arizona): Farmers built low stone check-dams across seasonal washes and sunken gridded 'waffle gardens' mulched with gravel and clay walls to trap brief summer monsoon runoff and slow soil drying.",
    teach:
      "Desert societies do not survive by fighting climate—they engineer smart adaptations fitted to their local landforms and water sources. On the Iranian Plateau, nearby snow-capped mountains feed deep gravel aquifers, so builders carved underground qanat tunnels that move mountain water by gravity while shielding it from scorching surface evaporation. On the arid mesas of northern Arizona, where perennial rivers are absent and rain arrives in brief summer cloudbursts, Hopi and Ancestral Puebloan farmers captured flash runoff using stone check-dams and sunken waffle gardens. Comparing two settings reveals how each method matches its specific terrain and moisture cycle.",
    guided: {
      prompt: "According to the Arid Water-Adaptation Brief, why did Iranian qanat builders tunnel underground instead of digging open surface ditches across the desert?",
      choices: [
        "Buried tunnels kept gravity-fed water cool and curbed intense desert evaporation",
        "Surface soils across the Iranian Plateau stayed frozen beneath thick winter glaciers",
        "Open surface canals could not follow gentle downward slopes using gravity flow alone",
      ],
      correct: 0,
      hint: "Think about what blazing dry desert air does to shallow water flowing in open sunlight.",
    },
    practice: {
      prompt: "How did Hopi and Ancestral Puebloan stone check-dams and sunken waffle gardens suit the physical geography of Arizona's high mesas?",
      choices: [
        "They pumped deep marine aquifers uphill from coastal basins south of the border",
        "They trapped brief summer monsoon runoff and slowed soil drying in sheltered beds",
        "They diverted steady year-round snowmelt rivers directly from nearby alpine glaciers",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each desert water-adaptation practice to the society and environmental condition it fits.",
      pairs: [
        ["Sloped underground tunnels carrying mountain snowmelt", "Iranian qanat adaptation to nearby mountain aquifers"],
        ["Stone barriers across washes slowing monsoon flash flows", "Southwest mesa adaptation to brief seasonal rain"],
        ["Sunken clay-walled garden grids conserving soil moisture", "Southwest mesa adaptation to dry winds and evaporation"],
        ["Gravity-driven flow avoiding surface sun and mechanical pumps", "Iranian qanat adaptation to arid plains"],
      ],
    },
    check: {
      prompt: "Why would building a qanat tunnel directly into a flat Arizona mesa top without nearby snow-fed mountain aquifers be ineffective?",
      choices: [
        "Qanat tunnels function solely in humid rainforest basins receiving steady daily rain",
        "Sandstone mesa layers rapidly convert freshwater snowmelt into salty mineral brine",
        "Qanats require higher mountain aquifers upslope to supply gravity-driven flow",
      ],
      correct: 2,
    },
    reteach:
      "When comparing two arid communities, ask two twin questions for each place: (1) Where does the moisture actually start—mountain snowpack, brief storm runoff, coastal fog, or deep wells? (2) How does the community keep dry desert air from stealing that water before crops or households use it? Putting those two answers side by side shows immediately why qanats fit mountain-rimmed basins while check-dams and mulched waffle gardens fit storm-fed mesas.",
    transfer: {
      setting: "Global arid-lands engineering showcase",
      prompt: "In Chile's coastal Atacama Desert, villages stretch fine mesh fog-catching nets across seaside ridges to condense ocean mist, while inland Negev Desert farms in Israel lay pressurized drip tubes straight to plant roots. What geographic difference explains why each method fits its setting?",
      choices: [
        "Atacama ridges harvest coastal marine fog, while Negev drip tubes minimize evaporation of piped irrigation",
        "Atacama villages divert snowmelt rivers year-round, while Negev farms capture seasonal tropical hurricanes",
        "Both communities favor wide open flood trenches because arid air causes minimal surface evaporation loss",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare the ancient Nabataean city of Petra (which carved rock-cut channels and covered stone cisterns to store winter flash floods) with modern Phoenix (which pipes Colorado River water via the Central Arizona Project and enforces turf-removal incentives). Which comparison best highlights how each adaptation matches its setting?",
      choices: [
        "Both Petra and modern Phoenix avoided engineered storage and relied strictly on regular summer drizzle",
        "Petra shielded local flash runoff in stone cisterns, while Phoenix imports canal water and curbs turf demand",
        "Modern Phoenix relies solely on hand-dug hillside qanats, while Petra relied on coastal desalination plants",
      ],
      correct: 1,
      rubric: {
        what: "comparing how two arid societies obtain and conserve water and linking each method to local setting",
        notYet: "Describes desert dryness generally without comparing concrete water-gathering or conservation practices from two societies.",
        partly: "Names water methods used by both desert societies accurately, needing a prompt to connect each practice to its local geography.",
        yes: "Compares how two desert societies obtain and conserve water using source facts and explains why each strategy fits its physical setting.",
      },
    },
  },

  "aivo.geography.6.compare-projections": {
    materials: "orange-peel globe-flattening kits, side-by-side Mercator and Gall-Peters world maps, and area comparison cards",
    stimulus:
      "Map Projection Reference Table\n• Real Land Area Facts: Africa = 30.37 million km² | Greenland = 2.16 million km² (Africa is ~14 times larger than Greenland)\n• Mercator Projection (1569): Keeps compass directions straight and local coastline shapes accurate, making it useful for navigation—but severely inflates high-latitude areas (Greenland looks nearly as large as Africa).\n• Gall-Peters Projection (Equal-Area): Preserves accurate relative land areas (Africa appears ~14 times larger than Greenland)—but stretches continents near the equator vertically and flattens shapes near the poles.\n• Robinson Projection (Compromise): Balances moderate distortion of both shape and size across mid-latitudes without keeping either perfectly exact.",
    teach:
      "Every flat world map distorts Earth's curved sphere in at least one way—area, shape, distance, or direction—just like peeling an orange flat tears or stretches the rind. Cartographers pick a projection based on the job the map must do. A Mercator map keeps straight compass bearings and clean local shapes for ocean navigation, yet drastically enlarges regions near the poles so Greenland rivals Africa despite Africa being fourteen times larger. An equal-area projection like Gall-Peters restores true size ratios across every continent, yet pays for it by stretching equatorial lands tall and squashing polar shapes.",
    guided: {
      prompt: "Using the Map Projection Reference Table, what specific distortion appears on a Mercator map that disappears on a Gall-Peters map?",
      choices: [
        "Mercator shrinks Antarctica to a tiny dot near the edge while Gall-Peters enlarges the South Pole",
        "Mercator inflates Greenland toward Africa's size, while Gall-Peters restores true 14-to-1 areas",
        "Mercator omits meridians of longitude while Gall-Peters erases the Equator across central Africa",
      ],
      correct: 1,
      hint: "Compare how each projection portrays the relative sizes of Greenland and Africa.",
    },
    practice: {
      prompt: "If a geographer switches from a Mercator projection to a Gall-Peters projection to fix land-area distortion, which new distortion must the reader watch for?",
      choices: [
        "Equatorial continents shrink to half the area of Greenland near the top border",
        "Compass roses reverse east and west bearings across Atlantic and Pacific oceans",
        "Equatorial landmasses stretch tall vertically while polar regions look flattened",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each map projection feature or distortion to the projection that exhibits it.",
      pairs: [
        ["Preserves straight compass directions for ship routing", "Mercator projection"],
        ["Makes Greenland appear comparable in area to Africa", "Mercator projection"],
        ["Shows true relative continent areas while elongating Africa vertically", "Gall-Peters projection"],
        ["Trades minor shape and size errors for a visually balanced classroom map", "Robinson projection"],
      ],
    },
    check: {
      prompt: "A textbook editor needs a world map comparing total forest area across Brazil, Congo, Canada, and Russia. Why is an equal-area projection a better fit than Mercator for this task?",
      choices: [
        "Mercator inflates high-latitude Canada and Russia relative to equatorial Brazil and Congo",
        "Equal-area projections eliminate shape, distance, area, and compass distortion all at once",
        "Mercator maps cannot plot tropical forest regions located south of the Equator accurately",
      ],
      correct: 0,
    },
    reteach:
      "Remember the globe-flattening rule: you can save some truths on a flat map, never all four at once (Size, Shape, Distance, Direction). Put two projections side by side and inspect two anchor landmarks: Greenland near the pole and Africa across the equator. On Mercator, Greenland balloons in size while coastline shapes look familiar. On Gall-Peters, Africa towers over Greenland at its true 14-to-1 ratio while Africa's silhouette looks stretched vertically. Always name both the strength preserved and the specific place distorted.",
    transfer: {
      setting: "Maritime museum map gallery",
      prompt: "A museum displays a 1600s Mercator sea chart next to a modern Robinson world wall map. A visitor asks why sailors kept Mercator even though Alaska looks huge compared to Mexico. What is the clearest geographic answer?",
      choices: [
        "Sailors believed Alaska actually covered more total land area than Mexico and Central America combined",
        "Mercator kept straight compass bearings for routing despite inflating high-latitude areas like Alaska",
        "Robinson compromise maps cannot represent ocean coastlines or Pacific island chains at maritime scale",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare how Antarctica and Africa appear on a Mercator projection versus a Mollweide equal-area projection (which curves meridians inward toward an oval). Which evaluation identifies one concrete distortion in each projection?",
      choices: [
        "Mercator shrinks Antarctica away completely while Mollweide forces every continent into identical rectangles",
        "Neither projection distorts high latitudes because wide ocean basins absorb Earth's spherical curvature",
        "Mercator stretches Antarctica's area massively, while Mollweide keeps true area but bends outer-edge shapes",
      ],
      correct: 2,
      rubric: {
        what: "comparing two map projections and pinpointing a concrete size or shape distortion in each",
        notYet: "Treats one flat world map as distortion-free or describes map colors rather than size or shape distortion.",
        partly: "Identifies a distortion accurately in one projection, needing a cue to specify the trade-off distortion in the second map.",
        yes: "Compares two map projections accurately and pinpoints a specific region's size or shape distortion on each map.",
      },
    },
  },

  "aivo.geography.6.debate-land-use": {
    materials: "parcel fact sheets, two-sided T-chart evidence boards, and municipal zoning maps",
    stimulus:
      "Parcel Fact Sheet — Cedar Creek 42-Acre Tract (East Edge of Town)\n• Option A (Preserve as Wetland Park): Marsh soil absorbs ~18 million gallons of storm runoff during heavy rains, reducing downstream basement flooding; native cattails filter fertilizer runoff before it reaches the municipal reservoir; provides nesting habitat for migrating herons.\n• Option B (Build Mixed Retail & Grocery Center): Projected to create 240 full- and part-time jobs; adds ~$1.1 million per year in municipal sales and property tax revenue for schools and roads; gives three east-side neighborhoods a walkable fresh-food grocery within half a mile.",
    teach:
      "Land-use debates rarely pit good people against bad people—they pit competing community needs over the same finite parcel of land. Geographers practice fair analysis by building a fact-based case for each side before weighing trade-offs. On the Cedar Creek tract, supporters of the wetland preserve cite flood storage of 18 million gallons and reservoir water filtration. Supporters of the retail center cite 240 local jobs, $1.1 million in annual public tax revenue, and walkable grocery access for underserved east-side blocks. Presenting solid, relevant facts for both perspectives equips communities to make transparent choices or design compromises.",
    guided: {
      prompt: "Using the Cedar Creek Parcel Fact Sheet, which argument gives the strongest evidence-backed case for Option B (Mixed Retail & Grocery Center)?",
      choices: [
        "Wetland soil cannot absorb heavy summer storms because cattail roots plug municipal drains",
        "Local commuters strongly prefer open paved parking lots over wildlife trails beside town",
        "It adds 240 jobs, $1.1 million in yearly taxes, and walkable grocery access east of town",
      ],
      correct: 2,
      hint: "Pull specific economic and neighborhood-access figures directly from Option B in the fact sheet.",
    },
    practice: {
      prompt: "Which evidence-backed point belongs on the Wetland Preserve side of the Cedar Creek land-use debate?",
      choices: [
        "Preserving the marsh stores 18 million gallons of runoff and filters reservoir water",
        "Preserving the marsh generates 240 full-time retail positions directly along Cedar Creek",
        "Preserving the marsh replaces municipal school tax funding across all east-side districts",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each factual detail from the Cedar Creek brief into the land-use proposal it supports.",
      pairs: [
        ["Absorbs 18 million gallons of peak storm runoff", "Case for wetland preserve"],
        ["Adds walkable fresh-food access for east-side neighborhoods", "Case for retail center"],
        ["Filters fertilizer before water enters the town reservoir", "Case for wetland preserve"],
        ["Contributes ~$1.1 million annually toward public services", "Case for retail center"],
      ],
    },
    check: {
      prompt: "During a class debate on Cedar Creek, a speaker gives three real statistics favoring the wetland preserve, then summarizes the retail side as 'developers just want concrete.' Why does that fall short of a fair two-sided geographic case?",
      choices: [
        "It cites too many storm-runoff figures from the town's hydrologic watershed study",
        "It uses an insult instead of citing retail facts like jobs, tax revenue, or grocery access",
        "It ignores opportunities to convert the municipal reservoir itself into commercial retail lots",
      ],
      correct: 1,
    },
    reteach:
      "When you prepare both sides of a land-use issue, fold a sheet down the middle and label each column with a neutral title—never 'Good' vs. 'Bad.' Underneath Column A, write at least one measurable benefit and name who gains it. Underneath Column B, do the exact same thing using facts that supporters of Option B actually care about—such as housing, jobs, transit, or tax revenue versus flood protection, clean water, or recreation. A fair geographer makes both columns strong enough that each side would recognize its own case.",
    transfer: {
      setting: "County farmland preservation forum",
      prompt: "A growing town debates converting 80 acres of edge-of-town orchard into affordable townhomes. Orchard defenders note prime topsoil supplying 14 local schools and farmers' markets; housing advocates note a 600-unit local shortage forcing teachers and nurses into 50-minute commutes. Which summary represents both sides fairly with facts?",
      choices: [
        "Housing advocates want to wipe out local agriculture while orchard owners oppose new neighborhood schools",
        "Housing matters exclusively because imported produce carries zero transport cost or supply disruption",
        "Orchard land feeds 14 schools on prime soil; townhomes ease a 600-unit shortage and 50-minute commutes",
      ],
      correct: 2,
    },
    show: {
      prompt: "A riverfront town must choose between building a new regional warehouse on a 30-acre gravel lot (bringing 180 logistics jobs and $850,000 in yearly taxes, plus 120 daily diesel truck trips) or turning the site into a floodable riverfront park (protecting 90 nearby homes from 10-year floods and adding a 2-mile bike trail). Which pair of statements offers a fair, fact-based case for both uses?",
      choices: [
        "Warehouse: adds 180 jobs and $850,000 in annual tax revenue; Park: shields 90 homes from floods and adds a 2-mile trail",
        "Warehouse: guarantees silent zero-emission freight forever; Park: generates higher sales tax than regional factories",
        "Warehouse: improves highway visibility for passing motorists; Park: keeps out-of-town commuters off local streets",
      ],
      correct: 0,
      rubric: {
        what: "presenting balanced, fact-based arguments for two competing uses of the same land parcel",
        notYet: "Supports only one land use or relies on personal insults or stereotypes rather than factual trade-offs.",
        partly: "Presents a factual case for one side and mentions the other side briefly without a specific supporting fact.",
        yes: "Explains both competing land uses fairly, citing at least one accurate, relevant fact that each side values.",
      },
    },
  },

  "aivo.geography.6.describe-functional-region": {
    materials: "concentric commuter-zone maps, hub-and-spoke flow tables, and transit-line diagrams",
    stimulus:
      "Functional Region Data — Central City Regional Transit & Commuter Zone\n• Central Node: Union Rail Terminal (Downtown Central City)\n• Ring 1 (0–10 km from hub): 78% of employed residents commute into Central City; trains every 10 minutes.\n• Ring 2 (11–25 km from hub): 44% commute into Central City; trains every 20 minutes.\n• Ring 3 (26–45 km from hub): 15% commute into Central City; hourly express trains.\n• Ring 4 (46–65 km from hub): 3% commute into Central City; 62% commute east toward Harborport instead.",
    teach:
      "A functional region is organized around a central node—a hub such as a downtown rail station, regional hospital, or distribution warehouse—and extends outward across all the places actively connected to it. Unlike a state border drawn as a crisp legal line, links to a functional hub usually follow distance decay: they are strongest close to the center and gradually weaken farther away. In the Union Rail Terminal dataset, 78% of workers in Ring 1 commute downtown, dropping to 44% in Ring 2, 15% in Ring 3, and just 3% in Ring 4, where commuters shift toward rival hub Harborport. Mapping where those flows fade defines the functional region's outer edge.",
    guided: {
      prompt: "In the Central City Regional Transit table, where does the functional region centered on Union Rail Terminal effectively end, and what evidence shows it?",
      choices: [
        "Past Ring 3 (~45 km), where Central City commutes fall to 3% and 62% shift to Harborport",
        "At Ring 1's edge (10 km), because zero residents beyond Ring 1 ride rail into Central City",
        "Beyond 65 km, because functional transit regions always match the full outer state boundary",
      ],
      correct: 0,
      hint: "Trace the commuter percentage outward ring by ring until links to Central City become tiny and another hub takes over.",
    },
    practice: {
      prompt: "Which pattern across Rings 1 through 4 illustrates distance decay inside a functional region?",
      choices: [
        "Express train frequency doubles in every outer ring farther from downtown",
        "Commuter share drops from 78% near downtown to 44%, 15%, and 3% outward",
        "Roughly half of workers in every ring commute downtown regardless of miles",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each component of the Central City commuter map to its role in a functional region.",
      pairs: [
        ["Union Rail Terminal downtown", "Central node (hub)"],
        ["Ring 1 with 78% daily downtown commuters", "Core zone of strongest interaction"],
        ["Ring 3 dropping to 15% commuter share", "Outer fringe showing distance decay"],
        ["Ring 4 where 62% commute to Harborport", "Zone captured by a competing hub"],
      ],
    },
    check: {
      prompt: "A regional bakery delivers fresh bread from its central ovens to 40 grocery stores within 35 miles; stores 50 miles away buy from a closer city's bakery instead. How should a student map this bakery's functional region?",
      choices: [
        "Shade the full surrounding state evenly because political county lines stay fixed",
        "Plot a single point symbol for the ovens without shading any surrounding road zone",
        "Mark the bakery hub and bound its service zone at the 35-mile delivery limit",
      ],
      correct: 2,
    },
    reteach:
      "Think of a functional region like the signal circles around a Wi-Fi router. The router is the central hub. Right beside it, the connection has full bars—that is the core zone. Two rooms away, the bars drop—that is distance decay. Across the street, your phone drops off and joins a neighbor's router—that is the functional boundary where another hub takes over. Whenever you describe a functional region, always name (1) the central hub, (2) what flows between hub and surroundings, and (3) where those connections weaken or stop.",
    transfer: {
      setting: "Regional trauma-hospital service review",
      prompt: "A state emergency planner maps helicopter patient transfers to Mercy Regional Trauma Center. Counties within 40 miles send 85% of trauma cases to Mercy; counties 41–75 miles out send 38%; counties past 80 miles send 4% to Mercy and 88% to Valley Medical Center. Which description maps Mercy's functional region accurately?",
      choices: [
        "Mercy's core spans 0–40 miles, weakens at 41–75 miles, and ends near 80 miles at Valley Medical's zone",
        "Mercy's functional region covers all counties past 80 miles equally because helicopters fly straight",
        "Mercy cannot form a functional region because hospital networks are classified solely as formal zones",
      ],
      correct: 0,
    },
    show: {
      prompt: "A newspaper tracks print delivery routes radiating from its printing plant in Riverbend: 72% of subscribers live inside Riverbend County, 21% live in adjacent Pine County, 6% live in Oak County, and under 1% live in Cedar County (which reads Bayview Daily). Which summary best describes this functional region?",
      choices: [
        "Riverbend County is a formal climate district whose legal borders ignore newspaper delivery routes",
        "Delivery centers on Riverbend, fades through Pine and Oak, and ends before Cedar's Bayview Daily zone",
        "Cedar County anchors the core of Riverbend's delivery region because it sits farthest from the presses",
      ],
      correct: 1,
      rubric: {
        what: "mapping and describing a functional region around its central hub and identifying where connections fade",
        notYet: "Names a place without identifying the central hub, the flow connecting surrounding areas, or where links diminish.",
        partly: "Identifies the central hub and general service area accurately, needing a prompt to describe distance decay or the outer cutoff.",
        yes: "Identifies the central hub, explains the active flow organizing the region, and traces with data where links weaken and give way to another hub.",
      },
    },
  },

  "aivo.geography.6.explain-biome-location": {
    materials: "world biome overlay maps, station temperature-and-precipitation cards, and latitude bands",
    stimulus:
      "Station Biome Climate Table\n• Station A (Manaus, Brazil — 3°S): Avg Jan 27°C, Avg Jul 27°C | Annual Precipitation: 2,300 mm (wet all year)\n• Station B (Utqiaġvik, Alaska — 71°N): Avg Jan −25°C, Avg Jul 5°C | Annual Precipitation: 115 mm (permafrost beneath shallow thaw)\n• Station C (Fairbanks, Alaska — 65°N): Avg Jan −23°C, Avg Jul 17°C | Annual Precipitation: 280 mm (short mild summer; long subzero winter)\n• Station D (Phoenix, Arizona — 33°N): Avg Jan 13°C, Avg Jul 35°C | Annual Precipitation: 205 mm (intense summer heat, scarce rain)",
    teach:
      "Large plant and animal communities called biomes sit where they do primarily because of long-term patterns of temperature and precipitation. At Station A (Manaus, 3°S), constant warmth around 27°C and 2,300 mm of year-round rain support multi-layered tropical rainforests. Far north at Station B (71°N), summer averages reach only 5°C over frozen permafrost, restricting growth to low mosses and sedges of the Arctic tundra. Slightly warmer summers at Station C (17°C in July) let evergreen conifer forests—the boreal taiga—thrive, whereas intense 35°C heat paired with just 205 mm of rain at Station D produces a hot desert biome.",
    guided: {
      prompt: "Compare Station B (Utqiaġvik) and Station C (Fairbanks) in the Station Biome Climate Table. Which seasonal difference best explains why tall evergreen conifers grow in Fairbanks's boreal forest while Utqiaġvik supports only low tundra?",
      choices: [
        "Fairbanks stays above 15°C all winter long without subzero frost or deep winter snowpack",
        "Fairbanks reaches 17°C in July with 280 mm moisture, while Utqiaġvik stays 5°C over permafrost",
        "Utqiaġvik receives over 1,500 mm of coastal rainfall that waterlogs conifer seedlings in summer",
      ],
      correct: 1,
      hint: "Compare the July temperatures and precipitation of Station B and Station C rather than focusing only on winter cold.",
    },
    practice: {
      prompt: "Why does Station D (Phoenix) develop a hot desert biome even though its annual precipitation (205 mm) is higher than Station B's (115 mm)?",
      choices: [
        "Phoenix sits at higher polar latitude where frozen soil blocks deep shrub roots",
        "Phoenix receives all 205 mm as salty ocean spray carried inland by winter gales",
        "High 13°C–35°C temperatures drive intense evaporation, drying soil far too rapidly",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each climate profile to the biome whose distribution it explains.",
      pairs: [
        ["27°C all year with 2,300 mm of steady rainfall", "Tropical rainforest"],
        ["July peak of 5°C, 115 mm precipitation, and permafrost", "Arctic tundra"],
        ["Subzero winters, 17°C mild summers, 280 mm moisture", "Boreal forest (taiga)"],
        ["35°C scorching summers with only 205 mm annual rain", "Hot desert"],
      ],
    },
    check: {
      prompt: "A savanna station records warm temperatures year-round (22°C–28°C) and 950 mm of rain, but nearly all of that rain falls in five summer months followed by a seven-month dry season. Why do scattered drought-hardy trees and tall grasses grow here instead of a dense rainforest?",
      choices: [
        "A seven-month dry season limits dense canopy trees, favoring grasses and hardy trees",
        "Temperatures near 22°C stay too cold in winter for broad-leaved equatorial forests to grow",
        "Deep savanna grass roots require frozen underground permafrost throughout the dry winter",
      ],
      correct: 0,
    },
    reteach:
      "Use a two-axis biome grid in your head: Temperature runs from Cold to Hot, and Moisture runs from Dry to Wet. Never look at rainfall alone or temperature alone—pair them together! Cold + Dry gives Tundra; Cold-Winter + Mild-Summer + Moderate Moisture gives Boreal Taiga; Warm + Very Wet all year gives Tropical Rainforest; Warm + Wet-and-Dry Seasons gives Savanna; Hot + Scarce Rain gives Hot Desert. Always check both the warmth range and how precipitation spreads across the seasons.",
    transfer: {
      setting: "Botanical conservatory climate exhibit",
      prompt: "A conservatory plans a Temperate Grassland (Prairie) dome using climate data from Wichita, Kansas: −1°C January average, 27°C July average, and 820 mm annual rain concentrated in spring and summer, with periodic dry late summers. Why does this profile support deep-rooted prairie grasses rather than dense rainforest or tundra?",
      choices: [
        "Subzero winter frost creates year-round permafrost so only Arctic moss can survive in summer",
        "Cold winters, hot summers, and seasonal rain with dry spells favor grasses over dense forest",
        "Annual totals of 820 mm exceed equatorial rainforest averages and flood woody tree roots year-round",
      ],
      correct: 1,
    },
    show: {
      prompt: "Station X (48°N coastal) averages 4°C in January, 16°C in July, and 2,400 mm of rain spread across cool misty seasons. Station Y (48°N inland) averages −10°C in January, 22°C in July, and 360 mm of precipitation. Which biome pairing matches both stations with clear climate reasoning?",
      choices: [
        "Station X: Hot desert from ocean glare; Station Y: Tropical rainforest because both share 48°N latitude",
        "Station X: Arctic tundra from cool 16°C summers; Station Y: Savanna because inland winters stay frost-free",
        "Station X: Temperate rainforest (mild, 2,400 mm wet); Station Y: Semi-arid steppe (wide swing, 360 mm dry)",
      ],
      correct: 2,
      rubric: {
        what: "explaining biome locations using seasonal temperature and precipitation data",
        notYet: "Guesses a biome from a place name or latitude alone without referencing temperature and precipitation values.",
        partly: "Matches one biome correctly using either temperature or precipitation, needing a cue to combine both seasonal measures.",
        yes: "Links seasonal temperature patterns and precipitation totals accurately to explain why specific biomes occur in each location.",
      },
    },
  },

  "aivo.geography.6.explain-trade-route": {
    materials: "physical-relief trade route maps, elevation profile strips, and historical caravan brief cards",
    stimulus:
      "Historical Route Brief — Silk Road Corridors Across Central Asia (c. 100 BCE–1400 CE)\n• Direct straight-line distance from Chang'an (Xi'an) to Samarkand cuts straight across the hyper-arid Taklamakan Desert ('shifting sands', under 50 mm rain/year) and high glaciated ridges of the Tibetan Plateau (>4,500 m elevation).\n• Actual caravan tracks bent northwest through the Hexi Corridor, then split into northern and southern rim loops along snowmelt-fed oasis cities (Dunhuang, Turpan, Kashgar) before crossing lower passes through the Pamir Mountains.",
    teach:
      "On a flat political map, the shortest route between two trade centers looks like a ruler-straight line—but physical geography rarely lets travelers walk straight. Along the historic Silk Road, merchant caravans bypassed two lethal natural barriers: the waterless interior of the Taklamakan Desert and the oxygen-thin, glacier-choked Tibetan Plateau. Instead, routes curved along the Hexi Corridor and skirted the desert's rim where snowmelt from surrounding mountain ranges fed oasis towns like Dunhuang and Kashgar, then funneled through lower Pamir mountain passes. Reading relief and water sources explains why trade routes bend where they do.",
    guided: {
      prompt: "Based on the Silk Road Corridors brief, which two physical obstacles forced overland caravans to split around the Tarim Basin instead of traveling straight west?",
      choices: [
        "Strong Atlantic ocean currents and flooded coastal mangrove swamps along the route",
        "Thick Arctic winter sea ice and wide marshy river deltas blocking inland pack trails",
        "The hyper-arid Taklamakan Desert interior and the glaciated Tibetan Plateau highlands",
      ],
      correct: 2,
      hint: "Look at the first bullet of the brief for the two extreme landforms sitting directly on the straight-line path.",
    },
    practice: {
      prompt: "Why did Silk Road routes hug the northern and southern edges of the Tarim Basin rather than cutting across its sandy center?",
      choices: [
        "Snowmelt fed oasis towns along the rim, providing water, pasture, and markets",
        "Deep freight shipping canals crossed the desert center, blocking camel pack trains",
        "Imperial road edicts required caravans to follow steep mountain glaciers instead",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each physical feature along Central Asian trade routes to the way it shaped caravan movement.",
      pairs: [
        ["Hyper-arid Taklamakan sand sea", "Obstacle avoided by splitting onto rim loops"],
        ["Snowmelt-fed oasis cities (Dunhuang, Kashgar)", "Water and supply stepping-stones guiding the track"],
        ["High glaciers of the Tibetan Plateau", "Elevation barrier bypassed to the north"],
        ["Lower passes through the Pamir range", "Funnel corridors permitting mountain crossing"],
      ],
    },
    check: {
      prompt: "A map shows ancient Trans-Saharan gold-and-salt caravans zigzagging northwest from Timbuktu through Taghaza and Sijilmasa instead of marching straight north to the Mediterranean. Which geographic factor best explains the zigzags?",
      choices: [
        "Merchants followed paved coastal rail lines built around the northern mountain foothills",
        "Caravans linked scattered desert oases while avoiding shifting dunes and dry plateaus",
        "Magnetic compass bearings reversed direction south of the Mediterranean shoreline",
      ],
      correct: 1,
    },
    reteach:
      "Put yourself in the boots of a merchant leading pack animals carrying heavy trade goods with no engines and limited water skins. Lay a relief map beside a rainfall map. Mark every barrier that steals energy or life—waterless sand seas, sheer 4,500-meter mountain walls, impenetrable swamps, or storm-wracked capes—with a red X. Mark every helper—river valleys, mountain passes, oases, and steady seasonal winds—with a green arrow. Historical routes almost always connect the green arrows while dodging the red Xs.",
    transfer: {
      setting: "Early American westward trails exhibit",
      prompt: "In the 1840s, the Oregon Trail followed the flat Platte River valley and crossed the Continental Divide through wide, gentle South Pass in Wyoming rather than cutting straight over Colorado's towering 14,000-foot Front Range or crossing the arid Great Basin head-on. What two physical obstacles did South Pass and the Platte River help wagons avoid?",
      choices: [
        "Dense coastal rainforest swamps and offshore coral reefs along the western shoreline",
        "Frozen subarctic bay ice sheets and deep submarine trenches across the central plains",
        "Steep high-altitude Rocky Mountain walls and dry stretches lacking water and grass",
      ],
      correct: 2,
    },
    show: {
      prompt: "Historical spice merchants sailing the Indian Ocean timed voyages to ride predictable seasonal monsoon winds between East Africa, India, and Southeast Asia, hugging coastal ports and avoiding the stormy southern tip of Africa and arid inland Arabian deserts. Which explanation best connects physical geography to their route choices?",
      choices: [
        "Sailors rode seasonal monsoon winds between ports, avoiding arid deserts and stormy southern capes",
        "Sailors chose longer zigzag paths mainly to stay inside calm freshwater lakes along inland plateaus",
        "Merchants disregarded wind shifts and landforms because wooden ships sailed equally well in all directions",
      ],
      correct: 0,
      rubric: {
        what: "explaining how physical geography steered a historical trade route and naming two obstacles it avoided",
        notYet: "Describes trade goods without linking the route's path to landforms, water, winds, or specific obstacles avoided.",
        partly: "Connects a historical route to one helpful feature or one obstacle, needing a cue to name a second physical obstacle avoided.",
        yes: "Explains clearly how terrain, water, or climate guided a historical trade route and identifies at least two concrete physical obstacles bypassed.",
      },
    },
  },

  "aivo.geography.6.link-plates-landforms": {
    materials: "tectonic plate arrow overlays, cross-section landform cards, and world relief maps",
    stimulus:
      "Tectonic Boundary Field Guide\n• Convergent (Continental + Continental collision, → ←): Two buoyant continental plates crumple upward into towering folded mountain chains (e.g., Indian and Eurasian plates building the Himalayas).\n• Convergent (Oceanic + Continental subduction, → ←): Denser oceanic crust dives beneath continental crust, carving a deep ocean trench offshore and feeding a volcanic mountain arc onshore (e.g., Peru–Chile Trench and Andes).\n• Divergent (Pulling apart, ← →): Plates separate as magma rises to form new crust, creating underwater mid-ocean ridges (Mid-Atlantic Ridge) or continental rift valleys (East African Rift).\n• Transform (Sliding past, ↑↓): Plates grind horizontally past one another along offset fault valleys with frequent earthquakes (e.g., San Andreas Fault).",
    teach:
      "Earth's outer shell consists of moving tectonic plates, and the direction those plates move at their edges predicts the major landforms built there. When two continental plates collide head-on, neither sinks easily, so rock folds upward into massive mountain ranges like the Himalayas. When denser oceanic crust collides with continental crust, it subducts downward, digging a deep ocean trench while melting rock rises to build coastal volcanoes like the Andes. Where plates pull apart at divergent boundaries, rising magma builds mid-ocean ridges or splits continents into rift valleys; where plates slide sideways at transform boundaries, they carve offset fault valleys.",
    guided: {
      prompt: "Using the Tectonic Boundary Field Guide, arrows showing denser oceanic Nazca crust colliding with and sinking under South America explain which paired landforms?",
      choices: [
        "A deep offshore ocean trench paired with an onshore volcanic mountain arc",
        "A broad flat coastal plain marked by minimal seismic or volcanic activity",
        "A widening continental rift valley pulling South America eastward from Africa",
      ],
      correct: 0,
      hint: "Look closely at the second bullet covering convergent oceanic-continental subduction.",
    },
    practice: {
      prompt: "Along the floor of the Atlantic Ocean, plate-motion arrows point directly away from each other (← →) as magma wells up between North America and Eurasia. Which landform develops along this boundary?",
      choices: [
        "A continental-collision folded mountain belt resembling the Himalayas",
        "An underwater mid-ocean ridge chain built by rising new volcanic crust",
        "A deep oceanic subduction trench pulling granite crust into the mantle",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each plate-boundary motion arrow pattern to the real-world landform it builds.",
      pairs: [
        ["Continental plates colliding head-on (→ ←)", "Folded mountain range (Himalayas)"],
        ["Oceanic plate subducting beneath continent (→ ←)", "Deep ocean trench and volcanic arc (Andes)"],
        ["Plates pulling apart on ocean floor (← →)", "Mid-ocean ridge (Mid-Atlantic Ridge)"],
        ["Plates grinding horizontally side-by-side (↑↓)", "Offset fault zone (San Andreas Fault)"],
      ],
    },
    check: {
      prompt: "Why do the Himalayas feature towering folded peaks with almost no active volcanoes, while the Andes feature a deep adjacent ocean trench and many active volcanoes?",
      choices: [
        "The Himalayas sit on a horizontal transform fault while the Andes sit atop a mid-ocean ridge",
        "Cold alpine winds extinguish Himalayan lava vents while Pacific winds heat Andean summits",
        "Himalayan collision crumples buoyant continental plates, while Andean subduction melts wet ocean crust",
      ],
      correct: 2,
    },
    reteach:
      "Use your two hands as tectonic plates to test every boundary question. Push your palms together evenly so your fingers arch skyward—that is continental collision making folded mountains. Slide one hand steeply under the other—the V-groove is the deep ocean trench and your upper knuckles are the volcanic arc. Pull your hands apart slowly—the widening gap is a divergent rift valley or mid-ocean ridge where magma fills the seam. Rub your knuckles sideways past each other—that jerky friction models a transform fault.",
    transfer: {
      setting: "East African geology museum panel",
      prompt: "Satellite GPS measurements show eastern Africa slowly pulling away from the rest of the continent along divergent arrows (← →), thinning the crust into steep-walled valleys holding long, deep lakes like Lake Tanganyika. Which boundary type and landform match this panel?",
      choices: [
        "A divergent continental boundary forming a rift valley",
        "A convergent continental collision forming folded alpine peaks",
        "A transform boundary carving a deep Pacific subduction trench",
      ],
      correct: 0,
    },
    show: {
      prompt: "A tectonic map displays Pacific oceanic crust moving northwest directly into the Eurasian continental margin near Japan, accompanied by arrows pointing toward each other (→ ←). Which landform pair best matches this boundary motion?",
      choices: [
        "A level mid-continent prairie bordered by shallow dry salt flats",
        "A deep oceanic trench paired with a curved chain of volcanic islands",
        "A gently widening rift valley pushing Japan away from the ocean trench",
      ],
      correct: 1,
      rubric: {
        what: "matching tectonic plate boundary motions to the major landforms they create",
        notYet: "Pairs landforms with unrelated boundary arrows or treats all mountain chains as formed by the same plate motion.",
        partly: "Matches convergent or divergent motion to one landform accurately, needing support to distinguish subduction from continental collision.",
        yes: "Uses plate-motion directions accurately to connect convergent collision, subduction, divergent, and transform boundaries to their landforms.",
      },
    },
  },

  "aivo.geography.6.plot-coordinate-route": {
    materials: "latitude-longitude world graticule maps, dry-erase route trackers, and voyage waypoint logs",
    stimulus:
      "Pacific Research Vessel Waypoint Table (Latitude listed first, Longitude second)\n• Stop 1 — Honolulu, Hawaii: 21°N, 158°W\n• Stop 2 — Midway Atoll: 28°N, 177°W\n• Stop 3 — Tokyo, Japan: 36°N, 140°E\n• Stop 4 — Manila, Philippines: 15°N, 121°E\n• Reference Check: Equator = 0° latitude; Prime Meridian = 0° longitude; International Date Line ≈ 180°.",
    teach:
      "Plotting a multi-stop geographic route requires recording every stop as an ordered coordinate pair—latitude (North or South of the Equator) first, followed by longitude (East or West of the Prime Meridian)—in the exact travel sequence. Checking the Pacific Research Vessel log, Stop 1 starts at 21°N, 158°W (Honolulu). Moving northwest to Stop 2 (28°N, 177°W) increases north latitude and pushes closer to 180°W. Crossing 180° into the Eastern Hemisphere brings the ship to Stop 3 (36°N, 140°E, Tokyo), then south-southwest to Stop 4 (15°N, 121°E, Manila). Verifying hemisphere letters (N/S and E/W) prevents landing on the wrong side of Earth.",
    guided: {
      prompt: "Look at the leg from Stop 1 (21°N, 158°W) to Stop 2 (28°N, 177°W) in the Waypoint Table. Which compass direction did the research vessel sail?",
      choices: [
        "Southeast, dropping 7 degrees south toward the Equator and moving east",
        "Northwest, climbing 7 degrees north latitude and shifting 19 degrees west",
        "Due east, holding steady on 21°N latitude while heading toward the Prime Meridian",
      ],
      correct: 1,
      hint: "Compare 21°N → 28°N (northward or southward?) and 158°W → 177°W (eastward or westward?).",
    },
    practice: {
      prompt: "A deckhand accidentally transcribes Stop 3 (Tokyo: 36°N, 140°E) as '140°N, 36°E' on the bridge log. Why is that coordinate error impossible on Earth's graticule?",
      choices: [
        "Longitude measurements can never exceed 90° east of the Prime Meridian on sea charts",
        "Maritime coordinate logs always write western Pacific ports before eastern longitudes",
        "Latitude runs only from 0° to 90°, so 140°N cannot exist—the two values were swapped",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each navigation check to the coordinate rule it verifies on a multi-stop route.",
      pairs: [
        ["Listing 21°N before 158°W for Honolulu", "Standard latitude-first, longitude-second order"],
        ["Shifting from 177°W to 140°E across the Pacific", "Crossing 180° from Western to Eastern Hemisphere"],
        ["Moving from 36°N (Tokyo) down to 15°N (Manila)", "Traveling southward toward the Equator"],
        ["Confirming S instead of N for Sydney (34°S, 151°E)", "Verifying Southern Hemisphere label"],
      ],
    },
    check: {
      prompt: "Suppose the vessel adds Stop 5 in Sydney, Australia (34°S, 151°E) after Stop 4 in Manila (15°N, 121°E). Which ordered coordinate list correctly logs Stops 3 → 4 → 5?",
      choices: [
        "(36°N, 140°E) → (15°N, 121°E) → (34°S, 151°E)",
        "(140°E, 36°N) → (121°E, 15°N) → (151°E, 34°S)",
        "(36°N, 140°E) → (34°S, 151°E) → (15°N, 121°E)",
      ],
      correct: 0,
    },
    reteach:
      "Treat every coordinate pair like a two-step address check: Step 1 Ladder (Latitude climbs North or drops South from 0° to 90°), Step 2 Sideways (Longitude moves East or West from 0° to 180°). When plotting a multi-stop trip, number each stop 1, 2, 3, 4 on the map, trace arrows between consecutive stops, and verify two things before finishing: did every pair put N/S before E/W, and does every arrow match the change in numbers and hemisphere letters?",
    transfer: {
      setting: "Atlantic hurricane-tracking flight plan",
      prompt: "A weather aircraft flies a three-stop Atlantic loop: Leg 1 departs Miami (26°N, 80°W), Leg 2 turns northeast to Bermuda (32°N, 65°W), and Leg 3 heads south to San Juan (18°N, 66°W). Which ordered route table matches this exact itinerary?",
      choices: [
        "Stop 1: (80°W, 26°N) → Stop 2: (65°W, 32°N) → Stop 3: (66°W, 18°N)",
        "Stop 1: (26°N, 80°W) → Stop 2: (32°N, 65°W) → Stop 3: (18°N, 66°W)",
        "Stop 1: (26°N, 80°W) → Stop 2: (18°N, 66°W) → Stop 3: (32°N, 65°W)",
      ],
      correct: 1,
    },
    show: {
      prompt: "A cargo courier maps a South American coastal run starting north at Lima (12°S, 77°W), continuing south to Valparaíso (33°S, 72°W), and ending east across the Andes at Buenos Aires (35°S, 58°W). Which entry plots all three stops in travel order and verifies the final leg's direction?",
      choices: [
        "(77°W, 12°S) → (72°W, 33°S) → (58°W, 35°S); final leg heads 14° west toward the Pacific",
        "(35°S, 58°W) → (33°S, 72°W) → (12°S, 77°W); route runs northward from Lima to Valparaíso",
        "(12°S, 77°W) → (33°S, 72°W) → (35°S, 58°W); final leg moves slightly south and 14° east",
      ],
      correct: 2,
      rubric: {
        what: "listing multi-stop coordinate pairs in travel order and verifying latitude, longitude, and direction against the map",
        notYet: "Reverses latitude and longitude, drops hemisphere labels (N/S/E/W), or lists stops out of travel sequence.",
        partly: "Lists stops in order with latitude first, needing a check to verify hemisphere shifts or travel direction between stops.",
        yes: "Plots multi-stop routes in exact travel order using latitude-then-longitude pairs with accurate hemisphere labels and verified directions.",
      },
    },
  },

  "aivo.geography.6.read-climate-graph": {
    materials: "12-month climograph cards, dual-axis reading rulers, and monthly temperature-precipitation tables",
    stimulus:
      "Monthly Climate Table — East Harbor Station (Northern Hemisphere)\n• Jan: −3°C, 22 mm | Feb: −1°C, 28 mm | Mar: 5°C, 46 mm | Apr: 12°C, 74 mm\n• May: 18°C, 98 mm | Jun: 22°C, 142 mm | Jul: 25°C, 365 mm | Aug: 26°C, 318 mm\n• Sep: 21°C, 138 mm | Oct: 14°C, 54 mm | Nov: 7°C, 48 mm | Dec: 0°C, 26 mm",
    teach:
      "A climate graph (climograph) packs a full year of climate into one chart: bars along one axis show monthly precipitation (usually in millimeters), and a line along the other axis shows monthly average temperature (usually in degrees Celsius). To read East Harbor Station cleanly, separate the two questions. First, scan the precipitation column for the tallest bar: July leads at 365 mm, making July the wettest month. Second, find the highest and lowest monthly temperatures—August peaks at 26°C and January dips to −3°C—then subtract the minimum from the maximum: 26 − (−3) = 29°C for the yearly temperature range.",
    guided: {
      prompt: "Using the East Harbor Station Monthly Climate Table, what are the station's wettest month and its annual temperature range?",
      choices: [
        "Wettest month: August (318 mm); annual temperature range: 23°C",
        "Wettest month: July (365 mm); annual temperature range: 23°C",
        "Wettest month: July (365 mm); annual temperature range: 29°C",
      ],
      correct: 2,
      hint: "Remember that subtracting a negative winter temperature (−3°C) from 26°C measures the full gap across zero degrees.",
    },
    practice: {
      prompt: "A climate table for an equatorial Andean highland city lists: Jan 15°C / 110 mm, Apr 15°C / 175 mm, Jul 14°C / 22 mm, Oct 15°C / 135 mm. Which reading reports the wettest month and temperature range accurately?",
      choices: [
        "April is the wettest listed month (175 mm), and the temperature range is 1°C",
        "July is the wettest listed month (22 mm), and the temperature range is 15°C",
        "October is the wettest listed month (135 mm), and the temperature range is 29°C",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each climograph reading task to the correct step on the chart or table.",
      pairs: [
        ["Finding the wettest month", "Locate the tallest precipitation bar or highest mm value"],
        ["Finding the warmest month", "Locate the highest point on the temperature line"],
        ["Calculating yearly temperature range", "Subtract the lowest monthly temperature from the highest"],
        ["Handling a below-zero winter average (e.g., −3°C)", "Count degrees from −3°C up to 0°C, then up to the summer high"],
      ],
    },
    check: {
      prompt: "A student calculates East Harbor Station's annual temperature range as 26 − 3 = 23°C instead of 29°C. What error happened in the calculation?",
      choices: [
        "The student accidentally subtracted millimeters of rain from summer degrees Celsius",
        "The student dropped January's minus sign instead of counting across 0°C to 26°C",
        "The student picked June's temperature instead of August's highest monthly average",
      ],
      correct: 1,
    },
    reteach:
      "Always treat a climate graph as two separate readings wearing different hats. Put on your Rain Hat first: ignore temperatures completely, scan every month's millimeter bar, and circle the largest number—that is the wettest month. Switch to your Thermometer Hat second: sketch a quick vertical number line with 0°C marked in the middle. Plot the warmest month above zero and the coolest month wherever it sits—if it sits below zero, add the two distances to zero together (for example, 26 degrees above zero plus 3 degrees below zero equals a 29°C range).",
    transfer: {
      setting: "Agricultural planting-calendar review",
      prompt: "Orchard planners examine a Mediterranean coastal station: Jan 11°C / 108 mm, Apr 16°C / 58 mm, Jul 24°C / 6 mm, Nov 14°C / 124 mm. Which summary accurately states its wettest season peak and temperature range?",
      choices: [
        "Wettest month: July (6 mm); yearly temperature range: 35°C",
        "Wettest month: January (108 mm); yearly temperature range: 10°C",
        "Wettest month: November (124 mm); yearly temperature range: 13°C",
      ],
      correct: 2,
    },
    show: {
      prompt: "An inland northern station records: Jan −14°C / 18 mm, Apr 4°C / 34 mm, Jun 17°C / 88 mm, Jul 20°C / 76 mm, Oct 5°C / 31 mm. Which analysis states both the wettest month and the annual temperature range accurately?",
      choices: [
        "June is the wettest month (88 mm), and the annual temperature range is 34°C",
        "July is the wettest month (76 mm), and the annual temperature range is 6°C",
        "January is the wettest month (18 mm), and the annual temperature range is 20°C",
      ],
      correct: 0,
      rubric: {
        what: "reading a climate graph or table to identify the wettest month and compute annual temperature range",
        notYet: "Confuses temperature and precipitation axes or drops negative signs when computing yearly temperature range.",
        partly: "Identifies either the wettest month or the yearly temperature range correctly, needing a check on negative-value subtraction or month peak.",
        yes: "Accurately names the wettest month and calculates the exact annual temperature range, including stations with subzero winter averages.",
      },
    },
  },

  "aivo.geography.6.read-density-map": {
    materials: "dot-density district maps, shaded choropleth legend keys, and area-comparison cards",
    stimulus:
      "River Basin Dot-Density Map Data (Legend: 1 dot = 2,500 residents)\n• Harbor Ward: 44 dots packed into 10 km² (110,000 people → 11,000/km²)\n• Canal District: 28 dots across 14 km² (70,000 people → 5,000/km²)\n• Mid-Valley: 20 dots across 25 km² (50,000 people → 2,000/km²)\n• Pine Ridge: 6 dots scattered over 60 km² (15,000 people → 250/km²)",
    teach:
      "Dot-density and shaded density maps visualize how tightly or sparsely people are packed across space—not merely how large a district looks. On a dot map, read the legend value first (here, 1 dot = 2,500 residents) and examine how tightly dots cluster per unit of area. Harbor Ward holds 44 dots packed inside just 10 square kilometers, creating the highest concentration on the map (11,000 people per square kilometer). Pine Ridge spreads only 6 dots across a huge 60-square-kilometer expanse, making it the least concentrated zone (250 people per square kilometer).",
    guided: {
      prompt: "Using the River Basin Dot-Density Map Data, which districts represent the highest and lowest population concentrations, and how do the symbols show it?",
      choices: [
        "Most concentrated: Harbor Ward (44 dots in 10 km²); least: Pine Ridge (6 dots in 60 km²)",
        "Most concentrated: Pine Ridge (widest 60 km² tract); least: Harbor Ward (smallest 10 km²)",
        "Most concentrated: Mid-Valley (center of the basin); least: Canal District (14 km² tract)",
      ],
      correct: 0,
      hint: "Check both the number of dots and how tightly packed they sit within each district's land area.",
    },
    practice: {
      prompt: "On a shaded population-density map of an island, light cream represents 0–50 people/km², tan represents 51–250 people/km², orange represents 251–1,000 people/km², and dark brown represents over 1,000 people/km². North Cape is shaded dark brown while Central Plateau is shaded light cream. What does the map show?",
      choices: [
        "Central Plateau holds a denser population cluster than North Cape's dark brown coast",
        "Population is densest along North Cape and sparsest across Central Plateau",
        "Dark brown shading marks steep uninhabited volcanic ridges across North Cape",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each map-reading observation to the concentration conclusion it supports.",
      pairs: [
        ["Dots overlapping tightly inside a small harbor tract", "Highest population concentration"],
        ["Few dots separated by wide blank spaces across uplands", "Lowest population concentration"],
        ["Legend reading '1 dot = 2,500 residents'", "Scale converting symbol counts into population totals"],
        ["Darkest shading class (>1,000 people/km²) on a legend", "Densest inhabited corridor on a shaded map"],
      ],
    },
    check: {
      prompt: "District North has 18 dots spread evenly across 90 km², while District South has 15 dots packed inside 5 km² (same 1-dot scale). A student says District North is more concentrated because 18 is greater than 15. Why is that reading inaccurate?",
      choices: [
        "Dot-density legends count urban apartment towers differently on northern versus southern sides",
        "District South holds more total residents because compact borders double each dot's value",
        "Concentration tracks dots per area—15 dots in 5 km² are far denser than 18 dots in 90 km²",
      ],
      correct: 2,
    },
    reteach:
      "Before judging a population map, look straight at the legend box for five seconds. On a shaded map, darker tones almost always mean denser settlement—never guess without verifying the color key! On a dot map, ignore which polygon is biggest and notice dot spacing: dots crowded shoulder-to-shoulder signal high concentration, while isolated dots surrounded by open space signal low concentration. Comparing spacing against area keeps raw totals from fooling you.",
    transfer: {
      setting: "County broadband expansion map review",
      prompt: "Internet planners inspect a county dot map (1 dot = 500 households). Milltown (8 km²) displays 32 tightly clustered dots; Brookside (20 km²) displays 24 moderately spaced dots; Cedar Flats (120 km²) displays 10 widely scattered dots. Where is household demand most concentrated and least concentrated?",
      choices: [
        "Most concentrated: Milltown (4 dots/km²); least concentrated: Cedar Flats (<0.1 dots/km²)",
        "Most concentrated: Cedar Flats (120 km² span); least concentrated: Brookside (20 km² span)",
        "Equally concentrated in all three tracts because every dot stands for 500 households",
      ],
      correct: 0,
    },
    show: {
      prompt: "A shaded density table for four coastal provinces uses four shading classes: Class 1 (<25/km², pale yellow), Class 2 (25–150/km², gold), Class 3 (151–500/km², rust), Class 4 (>500/km², deep maroon). Province Delta is deep maroon (840/km²), Province Bay is rust (310/km²), Province Hills is gold (95/km²), and Province Steppe is pale yellow (14/km²). Which statement summarizes the map accurately?",
      choices: [
        "Province Steppe is most concentrated because pale yellow highlights major arid metropolitan basins",
        "Most concentrated: deep-maroon Delta (840/km²); least concentrated: pale-yellow Steppe (14/km²)",
        "Province Bay and Province Hills share identical densities because both lie in middle legend classes",
      ],
      correct: 1,
      rubric: {
        what: "interpreting dot or shaded density maps and legends to locate highest and lowest population concentrations",
        notYet: "Mistakes larger polygon area or higher raw dot count for higher concentration without consulting the map legend.",
        partly: "Identifies the highest or lowest concentration area correctly, needing a reminder to cite the legend scale or area spacing.",
        yes: "Uses dot spacing or legend density classes accurately to identify where population is most and least concentrated.",
      },
    },
  },

  "aivo.geography.6.recommend-school-fix": {
    materials: "school floor-plan grids, passing-period tally charts, and spatial action-plan cards",
    stimulus:
      "Oakridge Middle School Passing-Period Congestion Tally (5-day average between Periods 3 and 4)\n• Locker Junction B (narrow 2.4 m corridor, 90 lockers): 148 students/min | 4 gridlock stoppages/day\n• Cafeteria Door West (single open door): 112 students/min | 3 doorway backups/day\n• South Stairwell (wide 4.0 m landing): 62 students/min | 0 stoppages/day\n• Library Hallway (quiet wing): 38 students/min | 0 stoppages/day",
    teach:
      "Geographers apply spatial thinking right inside their own school by mapping where problems cluster before proposing fixes. Look at Oakridge Middle School's passing-period tally: instead of guessing or putting monitors in every hallway equally, the counts pinpoint two hotspots—especially Locker Junction B (148 students per minute and 4 daily stoppages inside a narrow 2.4-meter hall) followed by Cafeteria Door West (112 students per minute through a single open door). A strong spatial recommendation targets the worst-tally bottleneck first with a concrete site fix—such as relocating half of Junction B's lockers or opening one-way traffic loops—and explains why that spot takes priority.",
    guided: {
      prompt: "Using the Oakridge Middle School Congestion Tally, which location should the student council prioritize first, and what site evidence justifies putting it ahead of South Stairwell?",
      choices: [
        "Library Hallway, because its 38 students/min count indicates underused space needing extra monitors",
        "Locker Junction B, logging 148 students/min and 4 daily stoppages vs. South Stairwell's 0 delays",
        "South Stairwell, because its wide 4.0 m landing carries students vertically between two school floors",
      ],
      correct: 1,
      hint: "Compare both the per-minute student counts and the daily stoppage counts across all four school locations.",
    },
    practice: {
      prompt: "After prioritizing Locker Junction B, what targeted physical fix best addresses the second-busiest hotspot (Cafeteria Door West: 112 students/min through a single open door)?",
      choices: [
        "Close Library Hallway doors during passing periods to reroute readers outside",
        "Add extra hall monitors and floor decals along the wide South Stairwell landing",
        "Prop open both cafeteria double doors and mark separate entry and exit lanes",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each school-map tally finding to the targeted geographic fix it supports.",
      pairs: [
        ["Locker Junction B: 148/min, narrow hall, 90 lockers", "Reassign half the lockers to lower-traffic Library Hallway"],
        ["Cafeteria Door West: 112/min through one door", "Open the second door leaf and mark one-way arrows"],
        ["South Stairwell: 62/min, 0 stoppages", "Monitor normally without spending scarce redesign funds"],
        ["Library Hallway: 38/min, spare wall space", "Use as overflow route or secondary locker zone"],
      ],
    },
    check: {
      prompt: "A student proposes spending the entire safety budget repainting arrows in Library Hallway because 'that hallway is near my homeroom.' Why is that proposal weak geographically?",
      choices: [
        "Tallies show Library Hallway has the lowest flow (38/min) and 0 delays, leaving bottlenecks untouched",
        "Students never travel past homeroom wings during busy passing periods between morning classes",
        "Floor arrows peel off hallway tiles within a week whenever library book carts roll over them",
      ],
      correct: 0,
    },
    reteach:
      "Turn raw school observations into a four-step spatial fix: (1) Tally counts by exact spot on a floor map; (2) Rank spots from highest problem count to lowest; (3) Match your fix directly to the top hotspot's physical cause (narrow lockers, single open door, unshaded bike rack, missing trash bin); (4) Defend why Spot #1 comes first by citing its numbers against calmer spots. Good spatial fixes aim resources where data shows the pinch.",
    transfer: {
      setting: "Schoolyard litter-reduction audit",
      prompt: "Environmental club members map litter pieces collected across four campus zones over one week: Bleacher Steps = 164 items (nearest bin 45 m away), Bus Loop Curb = 118 items (1 overflowing bin), Main Entry Plaza = 14 items (3 bins), Science Courtyard = 9 items (2 bins). Which recommendation best uses these mapped counts?",
      choices: [
        "Place two extra bins inside Science Courtyard first so already clean courtyards stay spotless",
        "Add bins at Bleacher Steps (164 items) first and upsize Bus Loop Curb (118 items) next",
        "Remove two bins from Main Entry Plaza first so every campus area shares an equal bin count",
      ],
      correct: 1,
    },
    show: {
      prompt: "A middle school tallies after-school pickup near-misses over ten days: West Crosswalk (no crossing guard, parked cars blocking sightlines) = 19 near-misses; Bus Lane North (coned walkway) = 2 near-misses; Bike Path East (marked curb) = 1 near-miss. Which recommendation best turns this spatial data into action?",
      choices: [
        "Close Bike Path East during dismissal so cyclists share the coned Bus Lane North corridor",
        "Double traffic cones along Bus Lane North first because two recorded incidents are easiest to fix",
        "Fix West Crosswalk first—ban corner parking and add a guard where 19 of 22 near-misses happened",
      ],
      correct: 2,
      rubric: {
        what: "turning location-tallied school counts into a prioritized spatial recommendation with justification",
        notYet: "Suggests a general school rule or picks a low-count spot without linking the proposal to tallied location data.",
        partly: "Identifies the highest-count hotspot accurately, needing a cue to tie a specific physical fix directly to that location's cause.",
        yes: "Uses mapped tally counts to prioritize the highest-need school location, proposes a matching site fix, and justifies why that spot comes first.",
      },
    },
  },

  "aivo.geography.6.track-boundary-change": {
    materials: "transparent dated map overlays, same-frame coordinate grids, and regional change logs",
    stimulus:
      "Dated Boundary Comparison — Metro River-Basin Transit District (Same Map Frame: 1995 vs. 2025)\n• 1995 District Boundary: Ran west along Cedar River to Milepost 12, placing Oakton and Millville INSIDE the transit district, while Brookhaven and Pinecrest sat OUTSIDE (unserved rural townships).\n• 2025 District Boundary: Expanded 10 km north and west after suburban rail extension, bringing Brookhaven and Pinecrest INSIDE the transit district; meanwhile, after a 2012 municipal split, Cedar Bend moved from County North's fare zone into County South's fare zone. Oakton remained inside across both dates.",
    teach:
      "Regional boundaries are rarely frozen forever—rivers shift, cities expand, climates warm, and voters redraw service districts. To track boundary change accurately, geographers align two dated maps on the exact same spatial frame (matching fixed landmarks like rivers, highways, or coordinates) so shifting lines stand out cleanly. Comparing the 1995 and 2025 Metro Transit maps on the same frame shows three clear statuses: places that stayed inside (Oakton), places that crossed from outside to inside (Brookhaven and Pinecrest), and a town that changed regional labels (Cedar Bend shifting from County North to County South).",
    guided: {
      prompt: "Aligning the 1995 and 2025 Metro Transit District descriptions on the same map frame, which towns crossed from outside the transit district in 1995 to inside it by 2025?",
      choices: [
        "Oakton and Millville, which were newly annexed after the 2012 county fare-zone split",
        "Cedar Bend alone, because its boundary line shifted from County North to County South",
        "Brookhaven and Pinecrest, brought inside by the 10 km north-west rail extension",
      ],
      correct: 2,
      hint: "Compare each town's 1995 status directly against its 2025 status in the brief.",
    },
    practice: {
      prompt: "Why must a geographer align a 1995 map and a 2025 map to the exact same scale and reference landmarks before tracing how a boundary moved?",
      choices: [
        "Matching frames proves line shifts reflect ground change, not differing map scale or crop",
        "Matching frames keeps every town locked permanently inside its original 1995 fare boundary",
        "Matching frames clears away rivers and rail lines so only shaded county zones stay visible",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each town from the 1995–2025 Metro Transit comparison by how its boundary status changed.",
      pairs: [
        ["Oakton", "Remained inside the district on both dates"],
        ["Brookhaven", "Changed from outside (1995) to inside (2025)"],
        ["Pinecrest", "Changed from outside (1995) to inside (2025)"],
        ["Cedar Bend", "Switched regional fare-zone label (North to South)"],
      ],
    },
    check: {
      prompt: "A student compares a 1990 plant-hardiness map showing Springfield in Zone 5b with a 2023 map on the same county grid showing Springfield in Zone 6a (warmer winter lows). What boundary shift occurred?",
      choices: [
        "Springfield's municipal boundary expanded fifty miles southward along the state line",
        "The warmer Zone 6a boundary moved northward across Springfield from 1990 to 2023",
        "Average winter lows in Springfield dropped colder by two full plant-hardiness zones",
      ],
      correct: 1,
    },
    reteach:
      "Use the Same-Frame Anchor Check whenever you compare two dated maps. Pick three fixed towns or river junctions that appear on both maps and label them A, B, and C. On the earlier map, write each town's regional label in Column 1. On the later map, write each town's label in Column 2. Any row where Column 1 and Column 2 differ proves exactly which places changed sides or swapped regional labels, and lets you describe the direction the boundary moved.",
    transfer: {
      setting: "River-meander county border study",
      prompt: "An 1880 county map draws the county line down the center of the Winding River, placing Ferry Landing on the west bank in West County. After an 1898 flood cuts a straight channel west of Ferry Landing, a 1910 state survey keeps the historic river channel as the border while the active river flows to the west. Comparing 1880 and 1910 on one frame, what changed?",
      choices: [
        "Ferry Landing shifted automatically into East County because borders always jump with floods",
        "Both the historic county line and the new river channel stayed aligned along the east bank",
        "Ferry Landing stayed legally in West County while the active river shifted to its west side",
      ],
      correct: 2,
    },
    show: {
      prompt: "Two dated watershed-conservation maps use the same county grid. In 2000, the Protected Buffer Zone extended 2 km from Clear Creek, placing Farms 1 and 2 inside and Farms 3 and 4 outside. In 2024, new runoff rules widened the buffer to 5 km, bringing Farm 3 inside while Farm 4 remained outside at 7 km. Which statement traces the boundary change accurately?",
      choices: [
        "Widening the buffer to 5 km kept Farms 1–2 inside, moved Farm 3 inside, and left Farm 4 out",
        "Widening the buffer to 5 km shifted Farms 1–2 outside while leaving Farms 3–4 unchanged",
        "All four farms shifted from outside in 2000 to inside in 2024 once county runoff rules expanded",
      ],
      correct: 0,
      rubric: {
        what: "tracing regional boundary shifts across two dated maps on the same frame and identifying places that changed status",
        notYet: "Describes only one dated map or misidentifies which towns or sites switched sides between dates.",
        partly: "Notes that the boundary expanded or shifted, needing a prompt to identify specific unchanged and newly reclassified places.",
        yes: "Aligns both dated maps on a shared spatial frame and accurately identifies which places stayed unchanged and which switched sides or labels.",
      },
    },
  },

  // ─────────────────────────── GRADE 7 (17 skills) ───────────────────────────

  "aivo.geography.7.analyze-border-change": {
    materials: "before-and-after historical border maps, dated treaty excerpts, and territorial change comparison sheets",
    stimulus:
      "Historical Border Dossier — Central Europe (1914 vs. 1920)\n• Map 1 (1914): The German Empire bordered France along the western edge of Alsace-Lorraine and spanned unbroken territory from Berlin east to Königsberg; Poland did not appear as an independent state.\n• Map 2 (1920): Alsace-Lorraine returned inside France's eastern border; an independent Poland reappeared on the map with a northern strip (the Polish Corridor) reaching the Baltic Sea, separating East Prussia from the rest of Germany.\n• Primary Treaty Note (Treaty of Versailles, June 1919): Allied signatories reassigned borders following World War I to restore French control of Alsace-Lorraine and grant newly re-established Poland direct sea access to the port area of Danzig (Gdańsk).",
    teach:
      "Political borders are human agreements that can redraw entire regions after wars or treaties. Analyzing a border shift requires pairing two dated maps with a primary account explaining the decision behind the lines. Comparing the 1914 and 1920 maps of Central Europe shows two sharp shifts: Alsace-Lorraine shifted back into France, and a newly restored Poland gained a corridor to the Baltic Sea that split East Prussia from mainland Germany. The June 1919 Treaty of Versailles excerpt supplies the why—Allied leaders redrew those borders after World War I to return territory to France and give Poland commercial access to the Baltic.",
    guided: {
      prompt: "Using the Central Europe 1914 vs. 1920 dossier, how does the Treaty of Versailles excerpt explain the new Polish Corridor visible on the 1920 map?",
      choices: [
        "Allied treaty makers created it to grant newly restored Poland direct Baltic Sea port access",
        "Natural flood channels carved a new navigable sea outlet between Berlin and Königsberg in 1919",
        "Regional German and Polish voters merged northern border districts into one joint customs zone",
      ],
      correct: 0,
      hint: "Link the strip reaching the Baltic Sea on Map 2 directly to the reason stated in the June 1919 treaty note.",
    },
    practice: {
      prompt: "Comparing Map 1 (1914) and Map 2 (1920) in the dossier, which geographic consequence directly resulted from drawing the Polish Corridor to the Baltic coast?",
      choices: [
        "France lost its northeastern industrial ports along the Atlantic coastline",
        "East Prussia became geographically separated from mainland German territory",
        "Poland became fully landlocked with zero direct commercial outlet to the sea",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each evidence item from the 1914–1920 border dossier to the analytical question it answers.",
      pairs: [
        ["1914 map showing Alsace-Lorraine inside Germany", "Baseline border before the conflict"],
        ["1920 map showing Poland's strip to the Baltic Sea", "Spatial shape of the redrawn frontier"],
        ["June 1919 Treaty of Versailles clause on sea access", "Dated political reason for the shift"],
        ["Separation of East Prussia from mainland Germany", "Geographic consequence created by the new border"],
      ],
    },
    check: {
      prompt: "A student looks solely at a 1920 map of Europe and claims Alsace-Lorraine shifted because the Rhine River flooded. Why is checking both dated maps alongside a contemporary treaty excerpt essential?",
      choices: [
        "Navigable European rivers are never used as international borders on political maps",
        "Post-1918 political atlases routinely leave out major rivers and valley floodplains",
        "Pairing dated maps with primary accounts separates treaty decisions from physical shifts",
      ],
      correct: 2,
    },
    reteach:
      "Use the 3-W Border Frame whenever you study a historical boundary change: (1) What moved? Lay the earlier map beside the later map and name the exact province, river, or corridor that switched sovereignty. (2) When did the switch happen? Anchor it to the exact war or treaty date. (3) Why did decision-makers draw the line there? Quote the treaty clause or contemporary account—such as sea access, security buffers, or wartime victory—rather than guessing from shapes alone.",
    transfer: {
      setting: "North American treaty archives exhibit",
      prompt: "A museum pairs an 1845 map showing the Rio Grande and Nueces River with an 1849 map showing the U.S.–Mexico border shifted far south and west to the Rio Grande and California coast. A February 1848 excerpt from the Treaty of Guadalupe Hidalgo notes Mexico ceded northern territories after the Mexican–American War in exchange for $15 million. Which explanation connects the maps to the dated decision?",
      choices: [
        "The 1848 treaty ended the war, ceding northern territories and fixing the Rio Grande border",
        "An 1848 shift in the Nueces River channel moved California north without any diplomatic pact",
        "Both governments dissolved the 1845 border altogether in 1849 under a shared trade federation",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare a 1946 map of British India (one unified territory) with a 1948 map showing independent India and West/East Pakistan, paired with an August 1947 boundary commission report stating borders were drawn rapidly along majority religious districts before independence. Which analysis accurately connects the border shift to the dated decision?",
      choices: [
        "The 1946 and 1948 maps show unchanged borders because independence left provincial lines intact",
        "The August 1947 partition divided British India by religious-majority districts into India and Pakistan",
        "West and East Pakistan split from India in 1947 solely along a single central watershed ridge",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how and why a political border changed using two dated maps and a contemporary account",
        notYet: "Notes that a map looks different without naming which territories shifted or linking the change to a dated war or treaty.",
        partly: "Identifies what moved between the two map dates accurately, needing a prompt to tie the shift to the dated treaty or historical account.",
        yes: "Compares before-and-after maps precisely and cites the dated treaty or historical account to explain why the border shifted and what spatial effect followed.",
      },
    },
  },

  "aivo.geography.7.analyze-river-system": {
    materials: "longitudinal river profile diagrams, meander cross-section models, and sediment grain-size cards",
    stimulus:
      "River System Profile — Cascade River from Headwaters to Coastal Delta\n• Reach 1 — Mountain Headwaters (Elevation 2,400 m → 1,200 m, steep slope): Fast turbulent flow over boulders carves a narrow V-shaped gorge; bedrock scours downward.\n• Reach 2 — Middle Valley Meanders (Elevation 300 m → 60 m, gentle slope): Wide S-shaped bends wind across a floodplain; water moves fastest along the outer curve (undercutting a steep cut bank) and slowest along the inner curve (dropping sand and gravel on a sloping point bar).\n• Reach 3 — River Mouth & Delta (Elevation 5 m → 0 m at sea level): Current slows sharply upon entering the bay, dropping vast fans of fine silt and clay to build marshy delta islands.",
    teach:
      "A river system behaves like a giant sorting conveyor belt powered by gravity and water velocity from source to mouth. High in Reach 1's steep mountain headwaters, fast-flowing water cuts downward through rock, making vertical erosion dominant and carving V-shaped canyons. Through Reach 2's broad middle valley, erosion and deposition operate side by side on every meander bend: swift current scours the outer cut bank while sluggish water along the inner curve drops sand to form a point bar. At Reach 3's flat river mouth, entering standing bay water kills velocity, making fine-sediment deposition dominant and building a fertile delta.",
    guided: {
      prompt: "Using the Cascade River Profile, where along a single middle-valley meander bend does lateral erosion dominate, and where does deposition build new land?",
      choices: [
        "Erosion builds sandbars along the slow inner curve while deposition carves cliffs outside",
        "Swift current erodes the outer cut bank while slower inner current builds a point bar",
        "Both inner and outer banks show equal sediment buildup because valley slopes stay gentle",
      ],
      correct: 1,
      hint: "Check Reach 2 to match fast water versus slow water to the outer cut bank and inner point bar.",
    },
    practice: {
      prompt: "Why does Reach 3 (the river mouth meeting the bay) accumulate thick layers of fine silt and clay instead of carving a steep bedrock gorge like Reach 1?",
      choices: [
        "Salty tidal bays solidify suspended river sand before currents reach the delta shore",
        "Channel gradient steepens sharply near sea level, doubling velocity over coarse cobbles",
        "Flat slope and standing bay water slow the flow, dropping suspended silt and clay",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each river reach or landform feature to the dominant fluvial process shaping it.",
      pairs: [
        ["Steep upper-course V-shaped canyon", "Strong vertical erosion"],
        ["Steep undercut outer bank of a meander bend", "Lateral bank erosion"],
        ["Gently sloping sandy inner point bar", "Localized bend deposition"],
        ["Broad marshy delta fan at the river mouth", "Widespread fine-sediment deposition"],
      ],
    },
    check: {
      prompt: "A farmer notices that a river bend beside a pasture loses two meters of steep bank every spring flood while a broad gravel beach grows directly across the channel. Which explanation fits this observation?",
      choices: [
        "The pasture borders the fast outer cut bank (erosion); the beach sits on the slow inner point bar",
        "The pasture sits on the calm inner point bar while swift currents carve away the gravel beach",
        "Upstream snowmelt stopped transporting silt downward, causing both riverbanks to slump inward",
      ],
      correct: 0,
    },
    reteach:
      "Remember one golden rule of river physics: Speed picks up; slowness drops off. Trace your river from high mountain to sea level. At the steep headwaters, gravity drives maximum speed, so the river acts like a saw—erosion dominates. At a middle-valley bend, imagine riding a sled around a turn: you swing wide and slam the outside rail (outer cut bank = erosion), leaving the inside lane calm (inner point bar = deposition). At the flat mouth where the river hits the ocean or lake, the brakes slam on—deposition dominates and builds a delta.",
    transfer: {
      setting: "Watershed bridge-engineering inspection",
      prompt: "County engineers plan to place a concrete bridge pier near a curving middle-course river channel. Soil cores show cobbles and active bank slumping along the north outer bend, and fresh rippled sand piling up along the south inner bend. What spatial risk must engineers account for on the north bank?",
      choices: [
        "Marshy delta deposition will bury the north bridge abutment under twenty feet of dry silt",
        "Ongoing lateral erosion on the outer cut bank could undercut the north pier footing",
        "Water velocity drops near zero along outer curves, preventing any undercutting of soil",
      ],
      correct: 1,
    },
    show: {
      prompt: "A field survey maps three sites along the Redstone River: Site A (elevation 1,900 m, rocky rapids in a steep narrow notch), Site B (elevation 140 m, looping curves with exposed root walls on outer bends and sandbars inside), and Site C (elevation 2 m, braided silt channels fanning into a gulf). Which summary locates erosion and deposition accurately across the full system?",
      choices: [
        "Site A shows pure delta deposition, Site B stays unchanged, and Site C carves the deepest canyon",
        "Erosion dominates solely at Site C where gulf currents scour bedrock cliffs below sea level",
        "Site A: vertical erosion; Site B: outer-bank erosion and inner deposition; Site C: delta deposition",
      ],
      correct: 2,
      rubric: {
        what: "analyzing a river system from source to mouth to locate dominant erosion and deposition zones",
        notYet: "Reverses erosion and deposition zones or assumes a river erodes uniformly from headwaters to mouth.",
        partly: "Locates headwater erosion and mouth deposition accurately, needing a prompt to distinguish outer cut-bank erosion from inner point-bar deposition.",
        yes: "Tracks water velocity from source to mouth accurately to locate upper-course erosion, opposing meander cut-bank and point-bar processes, and lower-course delta deposition.",
      },
    },
  },

  "aivo.geography.7.analyze-water-scarcity": {
    materials: "global water-stress maps, renewable-supply vs. tap-access tables, and regional case cards",
    stimulus:
      "Water Scarcity Comparison Table\n• Region 1 — Arid Basin (Yemen / Jordan profile): Renewable fresh water = 110 m³ per person/year (far below the 1,000 m³ scarcity threshold); rainfall < 150 mm/year; groundwater aquifers pumped at 180% of recharge rate.\n• Region 2 — Humid River Basin (Central African Basin profile): Renewable fresh water = 12,500 m³ per person/year (abundant rainfall > 1,500 mm/year and major perennial rivers); yet only 46% of rural households have safely managed drinking water within 30 minutes due to lack of treatment plants, piped networks, and maintenance funds.",
    teach:
      "When communities lack clean water, geographers distinguish between two very different causes: physical water scarcity and economic water scarcity. Region 1 illustrates physical scarcity—scarce rainfall (under 150 mm/year), low renewable supply (110 cubic meters per person), and heavy aquifer over-pumping leave demand exceeding nature's supply. Region 2 illustrates economic scarcity—rivers and rain supply an abundant 12,500 cubic meters per person, yet underfunded pipes, missing filtration plants, and broken pumps leave 54% of rural households unable to reach safe water. Telling supply apart from access matters because each crisis demands a different solution.",
    guided: {
      prompt: "Using the Water Scarcity Comparison Table, why is Region 2 classified under economic water scarcity rather than physical water scarcity?",
      choices: [
        "Region 2 receives under 150 mm of annual rainfall and has no perennial rivers nearby",
        "Region 2's groundwater aquifers are pumped at 180% of natural recharge every season",
        "Region 2 has 12,500 m³/person of supply, but missing pipes and treatment block access",
      ],
      correct: 2,
      hint: "Compare Region 2's huge renewable water figure against its low percentage of households with safe tap access.",
    },
    practice: {
      prompt: "In Region 1, which combination of natural and human factors drives its physical water scarcity?",
      choices: [
        "Low rainfall (<150 mm/yr) paired with human pumping at 180% of aquifer recharge",
        "Heavy summer monsoon floods bursting municipal filtration pipes across river deltas",
        "Ample river flow paired with rural districts opting not to build piped tap networks",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each indicator from water-scarcity maps and data tables as pointing to physical scarcity or economic scarcity.",
      pairs: [
        ["Annual renewable water below 500 m³ per person", "Physical water scarcity"],
        ["Ample perennial river flow but no municipal filtration plant", "Economic water scarcity"],
        ["Aquifer water table dropping 2 meters every year from irrigation", "Physical water scarcity"],
        ["Families spending 3 hours walking or paying high fees to private water trucks despite wet climate", "Economic water scarcity"],
      ],
    },
    check: {
      prompt: "An aid agency proposes fixing Region 2's water crisis solely by drilling deeper drought wells to hunt for hidden water, ignoring leaky pipes and untreated river water. Why does that plan miss the mark geographically?",
      choices: [
        "Deep groundwater drilling works solely inside polar tundra zones with shallow frost",
        "Region 2 already has ample rain and rivers—its gap is treatment, pipes, and access",
        "Region 2 contains no underground aquifers or perennial streams inside its basin",
      ],
      correct: 1,
    },
    reteach:
      "Run a two-step Water Check before naming the cause of scarcity. Step 1 (Nature's Bucket): Look at annual rainfall and renewable cubic meters per person—is there physically enough fresh water in rivers, rain, and aquifers to meet demand? If the bucket is nearly empty or drained beyond recharge, that is Physical Scarcity. Step 2 (The Plumbing): If Nature's Bucket is overflowing yet families still lack safe drinking water because pipes, treatment stations, or fair pricing are missing, that is Economic Scarcity. Sometimes a city faces both at once—so always read both maps together.",
    transfer: {
      setting: "International water-policy summit",
      prompt: "Delegates compare two provinces: Province Alpha sits in a rain-shadow desert averaging 120 mm/year where cotton irrigation drains reservoirs dry; Province Beta receives 1,900 mm/year of rain along a wide river, yet industrial runoff contaminates untreated wells and municipal water mains skip informal hillside neighborhoods. How should delegates classify Alpha and Beta?",
      choices: [
        "Both provinces face purely physical scarcity driven by inadequate seasonal rainfall",
        "Province Alpha faces economic scarcity alone; Province Beta faces physical scarcity",
        "Alpha faces physical scarcity (arid + irrigation); Beta faces economic/access scarcity",
      ],
      correct: 2,
    },
    show: {
      prompt: "A regional dataset shows District East has 220 m³ of renewable water per person and 94% piped connections facing strict summer rationing; District West has 8,400 m³ per person from wet mountain streams yet only 51% safe drinking-water access because rural treatment systems lack funding. Which geographic diagnosis matches both districts?",
      choices: [
        "District East faces physical scarcity (low supply); District West faces economic scarcity (low access)",
        "District West has lower physical water supply than District East because its piped access is smaller",
        "Neither district faces water scarcity because both share the same national boundary and river basin",
      ],
      correct: 0,
      rubric: {
        what: "analyzing physical and human causes of water scarcity and distinguishing limited supply from limited access",
        notYet: "Assumes all water shortages result solely from low rainfall without distinguishing physical supply from economic access.",
        partly: "Separates natural supply from infrastructure access in one case, needing a cue to cite data for both physical and human causes.",
        yes: "Uses renewable-supply and access data accurately to distinguish physical scarcity from economic scarcity and match causes to each region.",
      },
    },
  },

  "aivo.geography.7.compare-energy-choices": {
    materials: "regional energy resource maps, cost-reliability-impact comparison matrices, and local site briefs",
    stimulus:
      "Municipal Energy Matrix — Sunridge, New Mexico (High-desert town: 310 sunny days/yr, 28,000 residents, no nearby coal mines, seasonal winter river low-flow)\n• Option 1 — Utility Solar Array + 4-Hour Battery Storage: Levelized cost ≈ $48/MWh; high daytime output matching afternoon summer cooling peaks, with batteries covering evening demand; zero air-pollutant emissions; requires ~180 acres of flat arid land.\n• Option 2 — Imported Coal-Fired Generator: Levelized cost ≈ $96/MWh (rail freight adds fuel expense); steady 24/7 baseload output; emits high CO₂, sulfur dioxide, and fine particulate haze; draws 1.2 million gallons/day of scarce desert cooling water.",
    teach:
      "No energy source is ideal everywhere—geographers evaluate energy choices by matching local physical resources against three criteria: cost, reliability, and environmental impact. In Sunridge, New Mexico, 310 sunny days per year make utility solar with battery storage roughly half the cost of imported rail-shipped coal ($48 vs. $96 per megawatt-hour). Batteries bridge sunset hours to boost reliability, while solar avoids coal's heavy air emissions and avoids pulling 1.2 million gallons of daily cooling water from a dry desert basin. Checking all three criteria side by side against local geography builds a defensible recommendation.",
    guided: {
      prompt: "Using the Sunridge Municipal Energy Matrix, which recommendation best weighs local resource fit, cost, reliability, and environmental effects?",
      choices: [
        "Solar + Battery: $48/MWh, batteries bridge evenings, and avoids haze and 1.2M gal/day water use",
        "Imported Coal: Sunridge sits directly atop rich coal seams with abundant year-round cooling rivers",
        "Unbacked Solar alone: desert towns require zero electricity after sunset during summer or winter",
      ],
      correct: 0,
      hint: "Weigh Sunridge's desert sunshine and scarce water against the cost, evening reliability, and impact rows for both options.",
    },
    practice: {
      prompt: "In the Sunridge matrix, what is the key geographic limitation of relying solely on coal-fired power in this specific town beyond carbon emissions?",
      choices: [
        "Coal boilers shut down automatically whenever dry desert summer temperatures climb past 35°C",
        "Rail shipping raises power to $96/MWh and cooling draws 1.2M gal/day of scarce desert water",
        "Coal plants need 180 acres of curved solar mirrors to heat steam turbines during evening hours",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each evaluation detail from the Sunridge energy comparison to the decision criterion it measures.",
      pairs: [
        ["$48/MWh for solar-plus-storage versus $96/MWh for railed coal", "Cost comparison"],
        ["Pairing solar panels with 4-hour batteries for evening demand", "Reliability planning"],
        ["Avoiding 1.2 million gallons/day of desert cooling water and haze", "Environmental effect"],
        ["310 sunny days per year on flat desert land", "Local resource suitability"],
      ],
    },
    check: {
      prompt: "Suppose a town sits in northern Iceland—dark most of winter with active volcanic hot springs underground. Why would recommending Sunridge's solar-first plan there ignore geographic reasoning?",
      choices: [
        "Photovoltaic panels crack apart whenever outdoor winter air drops below zero degrees Celsius",
        "Northern Icelandic towns lack local distribution wires linking power stations to residences",
        "Dark winters limit solar reliability, whereas local geothermal heat supplies 24/7 clean power",
      ],
      correct: 2,
    },
    reteach:
      "Build a three-column scorecard whenever you compare two energy sources for one town: Column 1 Cost (fuel + transport + build), Column 2 Reliability (steady 24/7 output or paired with storage/backup to match local peak hours), and Column 3 Environmental Impact (air, water, and land footprint). Then place the town's Physical Geography Card right above the chart—sunshine, wind, volcanic heat, rivers, or fuel distance. The strongest recommendation always explains why one source fits that exact place better while acknowledging its trade-off.",
    transfer: {
      setting: "North Atlantic island utility board",
      prompt: "A windy Scottish coastal island (average steady wind 9 m/s, 140 cloudy/rainy days/year, expensive barged diesel fuel at $190/MWh with heavy exhaust) compares an Offshore Wind + Grid Interconnector plan ($62/MWh, low emissions, visible turbines offshore, interconnector covers calm days) against expanding Diesel Generators. Which choice fits best?",
      choices: [
        "Offshore Wind + Interconnector: $62/MWh, cuts exhaust, and covers calm days via grid link",
        "Expanded Diesel Generators: barging fuel over rough seas lowers costs and eliminates smoke",
        "Unbacked Desert Solar Array: 140 rainy cloudy days produce steady glare for island panels",
      ],
      correct: 0,
    },
    show: {
      prompt: "A mountainous East African rift town with active underground geothermal vents compares Geothermal Power ($55/MWh, 95% steady 24/7 reliability, very low emissions, high upfront drilling cost) against Imported Fuel-Oil Turbines ($145/MWh, steady output, high sulfur/CO₂ smoke, lower upfront build cost). Which recommendation evaluates all three criteria fairly?",
      choices: [
        "Choose Fuel-Oil Turbines because importing liquid fuel lowers long-term costs and curbs smoke",
        "Choose Geothermal despite upfront drilling cost: local heat yields $55/MWh 24/7 clean power",
        "Reject both options because neither geothermal steam nor fuel turbines work after sunset",
      ],
      correct: 1,
      rubric: {
        what: "comparing two energy sources on cost, reliability, and environmental effects to recommend one for a specific place",
        notYet: "Picks an energy option from personal preference without comparing cost, reliability, and environmental impacts for the site.",
        partly: "Compares two of the three criteria accurately for the place, needing a cue to weigh the missing factor or acknowledge a trade-off.",
        yes: "Evaluates both energy sources across cost, reliability, and environmental effects and justifies a place-specific recommendation including trade-offs.",
      },
    },
  },

  "aivo.geography.7.compare-regions-data": {
    materials: "matched two-region data tables (climate, demographics, economy) and contrast-ranking frames",
    stimulus:
      "Two-Region Comparable Data Table\n• Metric | Region A (Mekong Delta, Vietnam) | Region B (Patagonian Steppe, Argentina)\n• Annual Precipitation | 1,850 mm (tropical monsoon wet/dry) | 220 mm (rain-shadow semi-arid)\n• Population Density | 430 people/km² | 3 people/km²\n• Leading Economic Base | Intensive irrigated rice, aquaculture, food processing (44% agriculture/fishery jobs) | Extensive sheep ranching, wind energy, oil/gas extraction (58% services/energy, 8% ranching)\n• Urban Share | 26% urban (dense rural canal villages) | 89% urban (clustered in scattered coastal/oil towns)",
    teach:
      "When comparing two regions across multiple datasets—climate, population, and economy—geographers do not merely list numbers side by side; they look for the sharpest meaningful contrast and explain how the variables interact. In the Mekong Delta vs. Patagonian Steppe table, climate shows an eightfold moisture gap (1,850 mm vs. 220 mm), yet the most dramatic divergence runs through population density and land use: 430 people per square kilometer living largely in dense rural rice-and-aquaculture villages (26% urban) versus just 3 people per square kilometer (over 140 times sparser) clustered into scattered towns (89% urban) amid dry sheep rangeland.",
    guided: {
      prompt: "Using the Two-Region Comparable Data Table, which statement summarizes the sharpest meaningful contrast between the Mekong Delta and the Patagonian Steppe?",
      choices: [
        "Both regions record almost identical rainfall and population densities, differing chiefly by time zone",
        "Wet Mekong Delta holds 430/km² in rural rice villages (26% urban); dry Patagonia holds 3/km² (89% urban)",
        "Patagonia harvests more irrigated wet-rice than the Mekong Delta because 89% of residents live in towns",
      ],
      correct: 1,
      hint: "Compare the scale of differences across rainfall, population density, and settlement/economic structure.",
    },
    practice: {
      prompt: "Why is it critical that the Two-Region Data Table uses identical units (mm of precipitation, people/km², percent urban) for both the Mekong Delta and the Patagonian Steppe?",
      choices: [
        "Matching units force both regions to average out to nearly identical scores across every row",
        "Regional maps cannot be printed cleanly unless both places fall within the same climate band",
        "Matching units allow fair ratio comparisons so the sharpest real contrast stands out cleanly",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each measured contrast between the Mekong Delta and Patagonian Steppe to the geographic category it compares.",
      pairs: [
        ["1,850 mm monsoon rain vs. 220 mm rain-shadow moisture", "Climate contrast"],
        ["430 people/km² vs. 3 people/km²", "Population density contrast"],
        ["26% urban canal villages vs. 89% urban scattered towns", "Settlement distribution contrast"],
        ["Intensive rice/aquaculture vs. sheep ranching and energy extraction", "Economic base contrast"],
      ],
    },
    check: {
      prompt: "A student summarizes the table by writing only: 'The Mekong Delta is in Asia and Patagonia is in South America.' Why does that miss the goal of data-based regional comparison?",
      choices: [
        "It names continents without comparing matched climate, population, and economic figures",
        "Patagonia and the Mekong Delta actually share the same continental landmass and ocean coast",
        "Continent labels are prohibited whenever geographers present multi-variable regional tables",
      ],
      correct: 0,
    },
    reteach:
      "When you face a multi-row regional comparison table, run the Ratio Scan down every row. Compute how many times larger one region's number is than the other's: here, rainfall is ~8× higher (1,850 vs. 220 mm), density is ~143× higher (430 vs. 3 people/km²), and urban share flips from 26% to 89%. Circle the row with the starkest gap, then link it to a second row—showing how abundant water and fertile delta mud enable dense rural farming while dry rain-shadow steppe supports sparse ranching and town-clustered extraction.",
    transfer: {
      setting: "Global trade-delegation regional briefing",
      prompt: "Compare two regions: Region X (Swiss Alpine Midlands: 1,100 mm precip, 215 people/km², GDP/capita $88,000, 77% finance/precision services) and Region Y (Sahelian Savanna Belt: 480 mm seasonal precip, 42 people/km², GDP/capita $1,100, 68% subsistence farming/herding). Which summary names the sharpest contrast accurately?",
      choices: [
        "Both regions rely equally on financial banking services and share nearly identical annual precipitation",
        "An 80-fold GDP/capita gap ($88,000 services vs. $1,100 farming) alongside denser, wetter Region X",
        "Region Y carries five times Region X's population density despite receiving less than half the rain",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare Pacific Northwest Coastal Valley (2,100 mm rain, 95 people/km², timber/tech/ports, $68,000 median household income) with Interior Great Basin Desert (240 mm rain, 8 people/km², mining/ranching/logistics, $59,000 median household income). Which conclusion identifies the sharpest contrast from the table?",
      choices: [
        "Median income is the starkest gap because $68,000 is nearly ten times higher than $59,000",
        "Neither region displays any notable physical, demographic, or land-use contrast in the data",
        "Incomes are fairly close, while rainfall (~9× higher) and density (~12× higher) contrast sharply",
      ],
      correct: 2,
      rubric: {
        what: "comparing two regions across matched climate, population, and economic measures to identify the sharpest contrast",
        notYet: "Repeats unrelated facts or names a tiny gap as the main difference without comparing matched regional indicators.",
        partly: "Compares two regions using accurate numbers from at least two categories, needing a cue to pinpoint the sharpest meaningful contrast.",
        yes: "Compares matched climate, population, and economic data accurately and synthesizes the sharpest meaningful contrast with numerical evidence.",
      },
    },
  },

  "aivo.geography.7.compare-urbanization-rates": {
    materials: "multi-country urban-share trend tables, decade change bar charts, and push-pull economic briefs",
    stimulus:
      "Urbanization Trend Table (Share of Total Population Living in Urban Areas, 2000–2025)\n• Country A (High-Income Island Economy): 2000 = 79% | 2025 = 92% | Change = +13 percentage points\n• Country B (Rapidly Industrializing East Asian Economy): 2000 = 36% | 2025 = 66% | Change = +30 percentage points\n• Country C (Emerging South Asian Economy): 2000 = 24% | 2025 = 42% | Change = +18 percentage points\n• Country D (Mature European Economy): 2000 = 75% | 2025 = 78% | Change = +3 percentage points",
    teach:
      "Geographers carefully separate two distinct urban measurements: urbanization level (what percent of people already live in cities today) and urbanization rate of change (how many percentage points the urban share climbed over a fixed period). In the 2000–2025 table, Country A holds the highest current urban level at 92%, and Country D already sat high at 75% in 2000 so it grew by only +3 points. By contrast, Country B surged by +30 percentage points (from 36% to 66%), making its pace of urban growth the steepest on the chart. Such rapid urban jumps usually occur where new factory corridors, export ports, and farm mechanization draw millions of rural workers into expanding cities.",
    guided: {
      prompt: "Using the Urbanization Trend Table (2000–2025), which country shows the highest current urban share, and which country experienced the steepest rate of urban-share growth?",
      choices: [
        "Highest current share: Country B (66%); steepest growth rate: Country D (+3 percentage points)",
        "Highest current share: Country D (78%); steepest growth rate: Country A (+13 percentage points)",
        "Highest current share: Country A (92%); steepest growth rate: Country B (+30 percentage points)",
      ],
      correct: 2,
      hint: "Compare the 2025 column for current level, then compare the Change column (2025 minus 2000) for rate of expansion.",
    },
    practice: {
      prompt: "Why did Country D's urban share rise by only +3 percentage points between 2000 and 2025 compared with Country B's +30 percentage points?",
      choices: [
        "Country D was already 75% urban in 2000, leaving a much smaller rural shift than Country B",
        "Country D halted all suburban apartment building after 2001 to return families to farms",
        "Country B started near 98% urban in 2000 and gradually moved residents out to rural counties",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each country's 2000–2025 urban data to the demographic pattern it illustrates.",
      pairs: [
        ["Country A: 79% → 92%", "Already highly urban with moderate further concentration"],
        ["Country B: 36% → 66% (+30 pts)", "Most rapid industrial-era rural-to-urban shift"],
        ["Country C: 24% → 42% (+18 pts)", "Majority-rural nation accelerating in urban growth"],
        ["Country D: 75% → 78% (+3 pts)", "Mature urban economy near plateau"],
      ],
    },
    check: {
      prompt: "A student proposes that Country B's +30-point urban jump happened because factories and port jobs opened in coastal cities while mechanized tools reduced rural farm labor needs. Which extra piece of evidence would best test that explanation?",
      choices: [
        "A historical archive listing national flag designs adopted by Countries A through D",
        "Job data comparing rural farm-labor declines against new urban factory hires (2000–2025)",
        "A monthly snowfall table measuring winter blizzards across Country D's northern mountains",
      ],
      correct: 1,
    },
    reteach:
      "Never confuse 'already tall' with 'growing rapidly' on an urbanization chart. Draw a two-column quick check: Column 1 copies the latest year's percentage (Urban Level—who is highest now?). Column 2 subtracts the starting year from the ending year (Urban Change—who jumped the most percentage points?). Mature economies often sit at 75–90% already, so their percentage-point climb looks small. Developing and newly industrializing economies starting around 25–40% often record the steepest jumps as factory jobs, universities, and transit corridors pull rural youth cityward.",
    transfer: {
      setting: "United Nations urban infrastructure briefing",
      prompt: "UN analysts review 1995–2025 urban shares: Nation 1 rose from 82% to 85% (+3 pts); Nation 2 rose from 31% to 56% (+25 pts); Nation 3 rose from 19% to 35% (+16 pts). Which nation faces the sharpest urgent pressure to build new urban water mains, transit, and housing, and why?",
      choices: [
        "Nation 1, because rising from 82% to 85% requires far more new city housing than +25 points",
        "Nation 3 has paused urbanizing completely because its 2025 urban share stays below 50%",
        "Nation 2, because its +25-point surge shifted a quarter of its share into cities rapidly",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare four countries from 2005 to 2025: Alpha (68% → 72%), Beta (28% → 51%), Gamma (84% → 86%), Delta (40% → 49%). Which analysis correctly identifies the steepest urbanization rate and proposes a testable geographic cause?",
      choices: [
        "Beta (+23 pts), likely driven by factory/service job growth testable via employment records",
        "Gamma (+2 pts), because reaching 86% makes it the highest-ranked urban figure in 2025",
        "Alpha and Delta tied for steepest growth because both remained below 75% urban in 2025",
      ],
      correct: 0,
      rubric: {
        what: "comparing urbanization rates across countries using comparable figures and proposing a testable cause for rapid growth",
        notYet: "Confuses highest current urban percentage with steepest rate of urban-share growth or offers no geographic cause.",
        partly: "Computes percentage-point urban growth accurately across countries, needing a prompt to propose a testable economic or demographic cause.",
        yes: "Distinguishes current urban share from rate of urban change accurately across countries and proposes a testable geographic explanation.",
      },
    },
  },

  "aivo.geography.7.evaluate-siting-decision": {
    materials: "historical facility-siting maps, neighborhood demographic overlays, and benefit-burden matrices",
    stimulus:
      "Past Siting Case Brief — 1966 Cedar Valley Regional Landfill & Transfer Highway\n• Siting Decision: County commissioners placed a 160-acre regional landfill and 4-lane transfer spur on low-priced wetlands bordering Riverside Ward (82% working-class renters; 3,400 residents within 1 km).\n• Primary Beneficiaries: Seven affluent hillside suburbs 12–20 km upwind (48,000 residents) gained cheaper trash collection and kept waste trucks off hillside avenues.\n• Documented Local Effects (1968–1985): Riverside Ward experienced 210 daily diesel dump-truck trips, summer odor plumes, asthma clinic visits double the county rate, and a 28% drop in nearby home values—while hosting zero county parks funded by landfill tipping fees until 1994.",
    teach:
      "Every highway, power plant, factory, or landfill has to go somewhere—and geographers evaluate past siting decisions by mapping who gained the benefits alongside who absorbed the local costs. In the 1966 Cedar Valley case, seven distant hillside suburbs enjoyed low-cost waste disposal and quiet streets, while Riverside Ward residents living within one kilometer bore daily diesel truck exhaust, odors, elevated asthma rates, and falling property values. Overlaying project locations with nearby resident profiles exposes unequal spatial burdens and informs fairer public siting rules today.",
    guided: {
      prompt: "Using the 1966 Cedar Valley Siting Case Brief, what spatial mismatch shows that the benefits and burdens of the landfill were unevenly shared?",
      choices: [
        "Distant suburbs gained cheaper service while Riverside Ward bore trucks, asthma, and value loss",
        "Riverside Ward produced all county waste while distant hillside towns hosted the 210 diesel trucks",
        "Both Riverside Ward and the hillside suburbs saw matching air quality and 28% property value gains",
      ],
      correct: 0,
      hint: "Compare who lived 12–20 km upwind against who lived within 1 km of the 160-acre landfill and truck spur.",
    },
    practice: {
      prompt: "Which evidence from the Cedar Valley brief shows a long-term financial burden placed specifically on Riverside Ward neighbors?",
      choices: [
        "Hillside suburbs cut annual trash-collection bills by building waterfront neighborhood parks",
        "Local home values dropped 28% while tipping fees funded zero local parks until 1994",
        "County fleets replaced noisy diesel dump trucks with electric haulers right after 1968",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each outcome from the 1966 Cedar Valley case into who gained a benefit versus who bore a localized cost.",
      pairs: [
        ["Lower waste-hauling fees for seven distant hillside suburbs", "Benefit enjoyed outside host zone"],
        ["210 daily diesel truck trips and doubled asthma clinic rates", "Health burden borne by Riverside Ward"],
        ["28% drop in residential home values within 1 km", "Economic burden borne by host neighbors"],
        ["Quiet hillside streets kept free of regional garbage trucks", "Benefit enjoyed outside host zone"],
      ],
    },
    check: {
      prompt: "A county memo from 1966 defended the Riverside site purely because 'land along the wetland edge cost less per acre than hillside lots.' What critical geographic dimension did that memo leave out?",
      choices: [
        "Whether heavy regional dump trucks could navigate paved county roads during snowy winters",
        "How many curbside residential trash bins were manufactured across neighboring counties",
        "How shifting noise, exhaust, and falling home values onto one nearby ward created hidden costs",
      ],
      correct: 2,
    },
    reteach:
      "Evaluate any past siting choice with a simple Two-Ring Audit Map. Inside the Inner Ring (0–2 km around the facility or highway), write down every on-the-ground effect—noise, exhaust, severed streets, water runoff, or displaced homes—and note who lived there. Inside the Outer Ring (the broader metro area), write down who used the highway, electricity, or landfill daily. Whenever the Outer Ring collects nearly all convenience while the Inner Ring carries nearly all harm without compensation or voice, the siting distribution is inequitable.",
    transfer: {
      setting: "Urban expressway historical review",
      prompt: "In 1959, planners routed a six-lane commuter expressway straight through historic Oak Street—demolishing 420 family homes and 35 neighborhood shops in a minority community—so suburban drivers 15 miles away could cut 12 minutes off downtown drives. Which evaluation best captures how effects were shared?",
      choices: [
        "Suburban drivers cut commute times while Oak Street absorbed home loss, noise, and division",
        "Oak Street shop owners gained 420 new walkable storefront blocks right beneath highway ramps",
        "Both suburban commuters and Oak Street homeowners shared displacement equally across all zones",
      ],
      correct: 0,
    },
    show: {
      prompt: "In 1978, a city built a coal-ash storage pond next to Mill Creek Terrace (1,800 residents relying on shallow backyard wells) to serve an electrical grid powering downtown office towers 14 km east. Ten years later, testing detected heavy metals in 40 Mill Creek wells while downtown power rates stayed low. Which judgment evaluates the siting decision rigorously?",
      choices: [
        "The siting was fully equitable because Mill Creek Terrace residents owned downtown office towers",
        "Downtown gained cheap power while Mill Creek bore contaminated wells and unequal health risks",
        "The ash pond produced no spatial trade-off because 14 km separates downtown offices from wells",
      ],
      correct: 1,
      rubric: {
        what: "evaluating a past facility-siting decision by comparing who benefited with who bore localized costs",
        notYet: "Describes the facility's function without comparing who used it against which nearby communities bore health, noise, or economic burdens.",
        partly: "Identifies either the project's regional benefits or one nearby community harm, needing a prompt to weigh both sides together.",
        yes: "Evaluates a past siting decision using mapped proximity and impact evidence to show clearly who gained benefits and who bore localized burdens.",
      },
    },
  },

  "aivo.geography.7.explain-gps-location": {
    materials: "compass-and-string trilateration boards, satellite-range circle transparencies, and coordinate grids",
    stimulus:
      "GPS Trilateration Model (How a Receiver Fixes Position)\n• Step 1 (Distance from Time): Each GPS satellite broadcasts its exact position and timestamp at the speed of light (~300,000 km/s). Multiplying signal travel time by light speed gives the receiver's distance from that satellite.\n• Step 2 (Narrowing Circles/Spheres): 1 satellite places you anywhere on a huge sphere/circle of radius d₁. Adding Satellite 2 shrinks possibilities to the overlap of two spheres (two points on a 2D map). Adding Satellite 3 locks onto one unique 2D latitude–longitude intersection.\n• Step 3 (4th Satellite): A 4th satellite resolves exact 3D altitude (elevation) and corrects tiny microsecond clock drift inside the handheld receiver.",
    teach:
      "Your phone's GPS does not send a beacon up to satellites to ask where you are—instead, satellites broadcast precise time-stamped radio signals, and your receiver listens and solves geometry called trilateration. By measuring how long a signal took to arrive at the speed of light, the receiver calculates its exact distance from Satellite 1, placing itself somewhere along a giant circle (or sphere in 3D). Adding a distance circle from Satellite 2 cuts that down to just two intersecting spots. Adding Satellite 3 leaves only one single point where all three rings meet—and Satellite 4 fixes elevation and corrects tiny clock errors.",
    guided: {
      prompt: "Look at the GPS Trilateration Model. Why is receiving a signal from only ONE GPS satellite insufficient to pinpoint your location on a flat map?",
      choices: [
        "One satellite radio beam measures atmospheric pressure rather than receiver distance",
        "One distance leaves you anywhere along an entire circle of points at that exact radius",
        "Handheld GPS receivers stay locked offline until twelve orbital satellites pass overhead",
      ],
      correct: 1,
      hint: "Picture drawing a circle with a compass around Satellite 1 using your measured distance—how many points lie on that ring?",
    },
    practice: {
      prompt: "On a 2D tabletop model, a student draws Distance Circle 1 around Satellite A and Distance Circle 2 around Satellite B; the two rings cross at both Point X and Point Y. What does adding Satellite C accomplish?",
      choices: [
        "It cancels out both earlier crossing points so the receiver restarts from scratch",
        "It doubles the radius of Circles 1 and 2 to widen the possible search corridor",
        "Its circle intersects only one of those two crossings, locking onto one true spot",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each number of locked GPS satellites to what the receiver can determine.",
      pairs: [
        ["1 satellite distance", "Anywhere on one single circle or sphere"],
        ["2 satellite distances (2D map)", "Narrowed to two possible intersecting points"],
        ["3 satellite distances (2D surface)", "One unique latitude–longitude fix"],
        ["4 satellite distances (3D real world)", "Exact latitude, longitude, altitude, and clock sync"],
      ],
    },
    check: {
      prompt: "Why does GPS lose accuracy inside a narrow downtown canyon of glass skyscrapers or a deep rocky gorge even when the phone's battery is full?",
      choices: [
        "Tall walls block direct signals and bounce waves, stretching measured travel times",
        "Reflective office glass reverses Earth's magnetic poles across downtown city blocks",
        "Orbiting satellites pause their atomic clock broadcasts while crossing dense metros",
      ],
      correct: 0,
    },
    reteach:
      "Model GPS trilateration right on a desk with three pushpins and three pieces of string cut to exact lengths. Pin 1 with a 10 cm string lets your pencil sweep an entire circle—too many guesses! Add Pin 2 with an 8 cm string: now only two spots let both strings pull taut at once. Add Pin 3 with a 6 cm string: only ONE single spot on the board lets all three strings meet simultaneously. Real GPS satellites do the exact same thing using radio travel times instead of string, plus a 4th satellite to lock height and sync your watch.",
    transfer: {
      setting: "Search-and-rescue drone navigation brief",
      prompt: "A mountain rescue team needs exact latitude, longitude, AND cliffside altitude (elevation) for a hiker's beacon in rugged terrain. How many clear satellite locks must the beacon's GPS receiver hold, and why?",
      choices: [
        "Only two satellites, since one computes latitude while the second computes altitude directly",
        "At least four satellites—three for horizontal fix, plus a fourth for altitude and clock sync",
        "Exactly one geostationary satellite, because one broadcast fixes three dimensions together",
      ],
      correct: 1,
    },
    show: {
      prompt: "A classmate explains GPS by saying, 'A satellite takes a photograph of your phone from space and emails back your street address.' Which explanation corrects that misconception using the true satellite-signal model?",
      choices: [
        "Satellites sweep infrared lasers across rooftops to read painted street numbers directly",
        "Receivers sample nearby Wi-Fi air temperatures and estimate coordinates by hemisphere",
        "Receivers time signals from 3–4 satellites to intersect distance spheres into 3D coordinates",
      ],
      correct: 2,
      rubric: {
        what: "explaining how a GPS receiver uses timed signals from multiple satellites (trilateration) to narrow down position",
        notYet: "Describes GPS as overhead photography or claims one satellite alone pinpoints an exact location.",
        partly: "Notes that multiple satellites narrow down a receiver's position, needing support to explain signal timing, distance circles, or the 4th satellite's role.",
        yes: "Models clearly how signal travel time gives distance spheres and how 3–4 satellites intersect to fix horizontal position, altitude, and clock accuracy.",
      },
    },
  },

  "aivo.geography.7.explain-regional-identity": {
    materials: "real-world regional identity case excerpts, linguistic/cultural maps, and primary resident accounts",
    stimulus:
      "Regional Identity Account — Québec, Canada\n• Language & Law: Over 77% of Québec residents speak French as a primary home language; provincial Charter of the French Language sets French as the primary language of public schools, civic courts, and commercial signage across cities like Montréal and Québec City.\n• Shared History & Cultural Landscape: Stonewalled Old Québec (founded 1608), Catholic parish church spires anchoring historic riverfront villages, and annual June 24 Fête nationale (Saint-Jean-Baptiste Day) celebrations express a distinct Francophone North American heritage preserved since the 1763 Treaty of Paris.",
    teach:
      "Regions are not defined solely by climate or trade—they are also shaped by shared human experiences such as language, religion, and history that give residents a recognizable regional identity. In Québec, centuries of Francophone settlement since 1608, historic parish towns along the St. Lawrence River, public French signage, and annual Saint-Jean-Baptiste celebrations bind residents to a shared cultural identity distinct within predominantly English-speaking Canada. Citing real accounts and visible landscape clues lets geographers explain how shared heritage builds regional identity while recognizing that diverse communities also live inside every region.",
    guided: {
      prompt: "Using the Québec Regional Identity Account, which specific details best demonstrate how language and shared history reinforce Québec's regional identity?",
      choices: [
        "Long subarctic winters and wide prairie wheat tracts matching neighboring western provinces",
        "Direct coastal Pacific ferry networks linking Québec City ports with Vancouver Island towns",
        "Over 77% French speakers, French civic signage, 1608 stone heritage, and June 24 festivals",
      ],
      correct: 2,
      hint: "Cite concrete cultural, linguistic, and historical details directly from the Québec brief.",
    },
    practice: {
      prompt: "When analyzing regional identity in a place like Québec or Louisiana's Acadiana, why should geographers cite real cultural markers while avoiding claiming that every single person in the region shares identical beliefs?",
      choices: [
        "Shared heritage anchors public identity, yet every real region also holds diverse communities",
        "Local languages and historic landmarks rarely shape public signage, civic holidays, or schools",
        "Regional cultural identity is determined strictly by annual precipitation totals and altitude",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each real-world regional example to the primary cultural element highlighted in its shared identity.",
      pairs: [
        ["French civic signage and schools across Québec", "Shared language"],
        ["Historic Catholic parish spires along St. Lawrence villages", "Religious and architectural heritage"],
        ["Annual June 24 Fête nationale parades recalling 1608 roots", "Shared historical memory"],
        ["Quechua-language radio and Inca terrace traditions in highland Peru", "Indigenous language and ancestral history"],
      ],
    },
    check: {
      prompt: "A travel writer claims that 'the Basque Country in northern Spain and southwestern France has no distinct regional identity because it crosses a national border.' Which geographic fact counters that claim?",
      choices: [
        "Modern international borders erase regional dialects and local cuisine within one decade",
        "Shared Euskara language, cuisine, and traditions unite Basque communities across the border",
        "Basque provinces share zero highway tunnels or rail corridors linking their coastal cities",
      ],
      correct: 1,
    },
    reteach:
      "Connect regional identity to real evidence using the L-R-H Lens: Language (what languages appear on street signs, radio, and schools?), Religion/Belief (what sacred sites, holidays, or architectural traditions mark towns?), and History (what founding stories, migrations, or shared struggles do residents commemorate?). Pick one real region—such as Québec, the Basque Country, or the Andean highlands—and attach at least two concrete L-R-H examples straight from source accounts.",
    transfer: {
      setting: "Heritage music festival exhibit",
      prompt: "At a festival in Lafayette, Louisiana (Acadiana), museum panels highlight 18th-century exile of French-speaking Acadians from Nova Scotia, Cajun and Creole French phrases on local menus, Zydeco and fiddle traditions, and community Mardi Gras runs. How do these panels illustrate regional identity?",
      choices: [
        "They indicate that Acadiana's distinct identity derives purely from interstate highway routes",
        "They demonstrate that lowland marsh soils automatically produce identical regional folk music",
        "They show how migration history, dialects, and festivals anchor Acadiana's shared identity",
      ],
      correct: 2,
    },
    show: {
      prompt: "An ethnographic brief on the Andes highlands around Cusco, Peru describes residents greeting neighbors in Quechua as well as Spanish, celebrating Inti Raymi (a sun-solstice festival rooted in Inca history), and preserving stone agricultural terraces alongside colonial-era plazas. Which explanation best links shared experience to regional identity?",
      choices: [
        "Quechua language, Inti Raymi traditions, and layered plazas anchor Cusco's regional identity",
        "Cusco's cultural identity stems solely from lower mountain air pressure relative to Lima",
        "Every Peruvian resident speaks exclusively Quechua and wears identical traditional garments",
      ],
      correct: 0,
      rubric: {
        what: "explaining how language, religion, or shared history shapes a real region's identity using authentic case evidence",
        notYet: "Makes broad generalizations or cites physical weather alone without linking language, belief, or shared history to a real regional example.",
        partly: "Names one real region and one cultural element accurately, needing a prompt to cite specific evidence or avoid overgeneralizing.",
        yes: "Explains clearly how language, religion, or shared history anchors a real region's identity, citing authentic examples while acknowledging internal diversity.",
      },
    },
  },

  "aivo.geography.7.explain-storm-formation": {
    materials: "frontal cross-section boards, warm-and-cold air-mass density models, and surface weather maps",
    stimulus:
      "Frontal Storm Cross-Section Model\n• Air Masses: Continental Polar (cP) = cold, dense, dry air pushing southeast; Maritime Tropical (mT) = warm, lighter, moisture-rich air flowing north from the warm ocean.\n• Cold Front Collision: Because cold air is denser, its steep leading edge slides beneath the warm moist air mass like a wedge, forcing the warm air upward rapidly.\n• Cloud & Storm Sequence: Rising warm air expands and cools to its dew point → water vapor condenses around tiny dust particles into towering cumulonimbus clouds → heavy rain, gusty winds, lightning, and sometimes hail develop along the narrow frontal line.",
    teach:
      "Powerful mid-latitude storms often erupt along weather fronts—boundaries where contrasting warm and cold air masses collide. Because cold air molecules pack tightly together, a cold air mass is denser than a warm air mass. When a fast-advancing cold front wedges underneath warm, humid ocean air, the lighter warm air is shoved sharply upward. As that moist air climbs to higher, lower-pressure altitudes, it cools until water vapor condenses into droplets, building towering cumulonimbus storm clouds that unleash heavy rain, gusty winds, and thunder.",
    guided: {
      prompt: "Using the Frontal Storm Cross-Section Model, why does warm moist air rise when it collides with a cold air mass at a cold front?",
      choices: [
        "Denser cold air wedges beneath lighter warm moist air, forcing it steeply upward",
        "Heavier warm moist air sinks underneath dry cold air, shoving frigid air upward",
        "High coastal humidity weakens surface gravity directly along advancing fronts",
      ],
      correct: 0,
      hint: "Compare the density of cold air versus warm air in the first two bullets of the model.",
    },
    practice: {
      prompt: "Once moist air is forced upward along a front, what physical process turns invisible water vapor into storm clouds and rain?",
      choices: [
        "Rising air compresses and warms rapidly, evaporating remaining moisture into fog",
        "Rising air expands and cools to dew point, condensing vapor into cloud droplets",
        "Advancing cold air freezes dry nitrogen gas directly into heavy sleet and hail",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Place each step of frontal storm formation in order by matching the stage to what occurs in the cross-section.",
      pairs: [
        ["Step 1: Air-mass collision", "Dense cold air wedges under lighter warm moist air"],
        ["Step 2: Frontal lifting", "Warm humid air is pushed upward into cooler altitudes"],
        ["Step 3: Condensation", "Cooled water vapor forms towering cumulonimbus clouds"],
        ["Step 4: Precipitation", "Merged droplets and ice crystals fall as storm rain or hail"],
      ],
    },
    check: {
      prompt: "How does precipitation along a gently sloped warm front (where warm air glides gradually over retreating cold air) typically differ from a steeply sloped cold front?",
      choices: [
        "Warm fronts rarely produce clouds because gradual rising keeps air warm enough to stay clear",
        "Cold fronts bring multi-day light drizzle while warm fronts trigger narrow intense squall lines",
        "Warm fronts bring broad steady rain; steep cold fronts trigger brief intense thunderstorms",
      ],
      correct: 2,
    },
    reteach:
      "Picture a heavy metal snowplow sliding under a blanket of warm humid fog: the dense cold front is the snowplow blade, and the warm moist air gets scooped skyward. Follow the four-word chain every time: Collide → Lift → Cool → Condense. Without moisture, lifting makes dry wind; without lifting and cooling, moisture stays invisible vapor. Put dense cold air, warm humid air, rapid lifting, and cooling condensation together, and you have the engine of a frontal storm.",
    transfer: {
      setting: "Plains meteorology broadcast desk",
      prompt: "On an April weather map of Oklahoma, dry cold air from Canada (cP) drives southeast directly into warm humid air surging north from the Gulf of Mexico (mT). Forecasters issue a severe thunderstorm watch along the boundary. Which physical sequence explains the forecast?",
      choices: [
        "Dense Canadian cold air lifts warm Gulf moisture steeply, cooling vapor into storm clouds",
        "Warm Gulf air sinks beneath dense Canadian air, warming the ground and clearing cloud cover",
        "Matching densities between Canadian and Gulf air masses halt wind flow across the plains",
      ],
      correct: 0,
    },
    show: {
      prompt: "A cross-section diagram shows a dense blue arrow (8°C dry air) moving east into a red wavy arrow (29°C humid air), with tall anvil-shaped clouds towering right above the steep boundary. Which model explanation links all parts of the diagram accurately?",
      choices: [
        "The 29°C humid air wedges below the 8°C cold air, preventing tall cloud tops from forming",
        "Dense 8°C air lifts lighter 29°C humid air steeply, cooling vapor into cumulonimbus clouds",
        "Storm clouds grow strictly as dry 8°C air warms rapidly while sinking straight downslope",
      ],
      correct: 1,
      rubric: {
        what: "modeling how colliding warm moist and cold dense air masses lift, cool, condense, and form frontal storms",
        notYet: "Claims warm and cold air simply mix to create rain without explaining density differences, upward lifting, or cooling condensation.",
        partly: "Notes that warm air rises when meeting cold air, needing a prompt to connect rising air to cooling and water-vapor condensation.",
        yes: "Uses density contrast, frontal lifting, cooling, and condensation accurately to explain how colliding air masses build storms.",
      },
    },
  },

  "aivo.geography.7.interpret-choropleth": {
    materials: "five-region choropleth maps, shaded class-interval legends, and underlying raw-value tables",
    stimulus:
      "Choropleth Map & Data Table — Broadband Median Download Speed (Mbps) Across 5 Districts\n• Legend Classes: Pale Gray = 0–50 | Light Teal = 51–100 | Medium Teal = 101–150 | Deep Navy = 151–300\n• Metro Core: 278 Mbps (Deep Navy)\n• River Valley: 142 Mbps (Medium Teal)\n• North Coast: 105 Mbps (Medium Teal)\n• Central Plains: 98 Mbps (Light Teal)\n• High Desert: 36 Mbps (Pale Gray)",
    teach:
      "A choropleth map shades entire regions according to numeric intervals—called class breaks—listed in its legend. Reading a choropleth critically means checking BOTH the shading pattern and the underlying numbers. Ranking the five districts from highest to lowest gives: (1) Metro Core at 278 Mbps—a clear high outlier nearly double the runner-up—(2) River Valley at 142, (3) North Coast at 105, (4) Central Plains at 98, and (5) High Desert at 36. Notice the subtle choropleth trap: River Valley (142) and North Coast (105) wear the exact same Medium Teal shade despite a 37 Mbps gap, whereas North Coast (105) and Central Plains (98) wear different colors despite sitting only 7 Mbps apart!",
    guided: {
      prompt: "Using the Broadband Choropleth Map & Data Table, which district stands out as the clear high outlier, and what exact rank order runs from highest to lowest?",
      choices: [
        "Outlier: High Desert (36 Mbps); Rank: High Desert, Central Plains, North Coast, River Valley, Metro Core",
        "Outlier: Metro Core (278 Mbps); Rank: Metro Core, River Valley, North Coast, Central Plains, High Desert",
        "Outlier: River Valley (142 Mbps); Rank: River Valley, Metro Core, Central Plains, North Coast, High Desert",
      ],
      correct: 1,
      hint: "Scan the five Mbps figures from largest to smallest and spot the value sitting far above the rest of the group.",
    },
    practice: {
      prompt: "Looking solely at the shaded map colors in the Broadband table, why might a reader wrongly conclude that North Coast and River Valley have identical speeds while North Coast and Central Plains are wildly different?",
      choices: [
        "Choropleth maps assign contrasting colors alphabetically without following numeric legend bins",
        "Central Plains households recorded zero broadband connections across all county survey tracts",
        "The 101–150 bin hides a 37 Mbps gap (142 vs. 105) while splitting close values 105 and 98",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each feature of the Broadband choropleth dataset to the map-interpretation insight it demonstrates.",
      pairs: [
        ["Metro Core at 278 Mbps vs. all others under 145 Mbps", "High statistical outlier"],
        ["River Valley (142) and North Coast (105) both Medium Teal", "Within-class difference hidden by shared shade"],
        ["North Coast (105) vs. Central Plains (98) in adjacent colors", "Close neighbors separated by a class boundary"],
        ["Five regions ordered 278 → 142 → 105 → 98 → 36", "Exact numeric ranking verified from table"],
      ],
    },
    check: {
      prompt: "On a choropleth map of state solar adoption where the top class is '20%–50%', State A sits at 49% and State B sits at 21%. What can a viewer tell from the map colors alone, and what requires checking the data table?",
      choices: [
        "Colors place both in the 20%–50% tier; the table reveals their 28-point gap (49% vs. 21%)",
        "Colors prove State A and State B share the exact same percentage to the nearest tenth",
        "Neither the legend colors nor the table shows which state sits in the highest shading bin",
      ],
      correct: 0,
    },
    reteach:
      "Read every choropleth map with a two-pass lens. Pass 1 (Big Picture): Use the color ramp to spot regional clusters and extreme high or low outliers. Pass 2 (Class-Break Reality Check): Inspect the legend boundaries—two regions wearing the exact same color can actually sit at opposite ends of a wide bin, while two regions straddling a cut line (like 98 and 105 around a cut at 100) can look dramatically different despite being almost tied. Checking raw values alongside colors turns you into a sharp data reader.",
    transfer: {
      setting: "State public-library funding report",
      prompt: "A five-county choropleth maps library spending per resident (Bins: $0–$25 pale, $26–$50 tan, $51–$75 blue, $76–$150 navy): County 1 = $138 (navy), County 2 = $72 (blue), County 3 = $53 (blue), County 4 = $49 (tan), County 5 = $21 (pale). Which interpretation captures both the ranking and the class-break catch?",
      choices: [
        "Counties 2 and 3 tie at $72 each while County 1 falls near the five-county regional median",
        "Rank 1→5 ($138 outlier down to $21); blue hides a $19 gap while $50 splits $53 and $49",
        "County 5 leads all counties in library funding because pale shading marks maximum spending",
      ],
      correct: 1,
    },
    show: {
      prompt: "Five watersheds are shaded for tree canopy percent (Bins: 0–20% light, 21–40% medium, 41–60% dark, 61–90% forest green): Pine Basin 82%, Oak Creek 58%, Maple Fork 43%, Cedar Run 39%, Sage Flat 16%. Which summary correctly ranks all five, flags an outlier or extreme, and spots what the shading hides?",
      choices: [
        "Rank: Sage Flat highest down to Pine Basin lowest; shading alone prints exact canopy figures",
        "Oak Creek and Maple Fork tie at 50% canopy because both share the identical dark legend bin",
        "Rank: Pine (82% outlier), Oak, Maple, Cedar, Sage (16%); dark hides 58–43 and splits 43–39",
      ],
      correct: 2,
      rubric: {
        what: "interpreting a choropleth map and data table to rank five regions, note outliers, and explain class-break effects",
        notYet: "Misorders regions, ignores the legend bins, or treats identical map colors as proving identical underlying values.",
        partly: "Ranks all five regions and identifies an outlier accurately, needing a prompt to note how class breaks hide gaps or split near-ties.",
        yes: "Ranks all five regions accurately, flags the clear outlier, and explains precisely where class breaks mask differences or exaggerate narrow gaps.",
      },
    },
  },

  "aivo.geography.7.map-stakeholder-conflict": {
    materials: "stakeholder interest matrices, watershed land-use maps, and gain-and-risk sorting cards",
    stimulus:
      "Land-Use Conflict Brief — Proposed Silver Gorge Hydropower Dam\n• Municipal Power Utility: Wants steady carbon-free electricity for 65,000 growing urban homes; risks peak summer blackouts and expensive fossil-fuel purchases if the dam is rejected.\n• Downstream Valley Farmers: Want reliable late-summer irrigation releases stored behind the dam; risk severe drought crop losses without regulated water storage.\n• River Outfitters & Salmon Fishery Cooperative: Want an unobstructed free-flowing river; risk losing cold-water salmon runs, whitewater rapids, and 190 seasonal tourism/fishing jobs if the canyon floods.\n• Upstream Tribal Council: Wants protection of ancestral burial terraces and traditional fishing sites along the gorge floor; risks permanent submergence of irreplaceable cultural heritage.",
    teach:
      "Complex environmental conflicts rarely have just two sides—they involve multiple stakeholders whose goals overlap in some places and collide in others. Mapping a stakeholder conflict means listing every affected group on a spatial matrix and recording two concrete facts for each: what the group hopes to gain, and what it risks losing. In Silver Gorge, the power utility and valley farmers both favor water storage for electricity and drought irrigation, whereas river outfitters and the upstream tribal council oppose flooding because it would submerge salmon runs, rafting rapids, and ancestral heritage sites. Clear stakeholder mapping clarifies where coalitions form and where hard trade-offs lie.",
    guided: {
      prompt: "Using the Silver Gorge Hydropower Dam brief, which pair of stakeholders shares an interest in approving the dam, and what distinct gain does each seek?",
      choices: [
        "River Outfitters and the Tribal Council, who both want deep flatwater reservoir boating",
        "The Power Utility and River Outfitters, who both seek unobstructed whitewater rapids",
        "The Power Utility (clean power for 65,000 homes) and Farmers (stored summer irrigation)",
      ],
      correct: 2,
      hint: "Look across all four stakeholder bullets to find the two groups whose goals benefit from building the dam.",
    },
    practice: {
      prompt: "Why does mapping both what the Upstream Tribal Council wants AND what it risks losing prevent planners from treating its concern as identical to the River Outfitters' concern?",
      choices: [
        "Outfitters risk seasonal jobs; the Tribal Council risks losing irreplaceable ancestral sites",
        "Both groups want a taller dam wall built to attract larger downhill winter ski resorts",
        "The Tribal Council sits downstream in the city and focuses strictly on residential power bills",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each Silver Gorge stakeholder to the core risk it faces in the dam decision.",
      pairs: [
        ["Municipal Power Utility", "Summer peak blackouts or costly fossil-fuel power if rejected"],
        ["Downstream Valley Farmers", "Late-summer drought crop loss without stored irrigation water"],
        ["River Outfitters & Fishery Co-op", "Loss of salmon runs, rapids, and 190 seasonal jobs if flooded"],
        ["Upstream Tribal Council", "Permanent submersion of ancestral burial and fishing sites"],
      ],
    },
    check: {
      prompt: "A draft stakeholder chart for a new coastal cargo port lists only the Shipping Company and Port Authority, leaving out nearby commercial crab fishers and waterfront neighborhood residents. What flaw weakens this stakeholder map?",
      choices: [
        "Private shipping companies do not qualify as affected stakeholders in harbor expansions",
        "Leaving out local groups hides risks like crab habitat loss and truck noise, skewing the map",
        "Geographic stakeholder tables are restricted to comparing at most two competing groups",
      ],
      correct: 1,
    },
    reteach:
      "Build a four-column Stakeholder Map for any geographic dispute: Column 1 Stakeholder Group, Column 2 Where They Live/Work on the Map, Column 3 What They Hope to Gain, and Column 4 What They Risk Losing. Before stopping, walk your eyes across the whole map—upstream, downstream, nearby, and distant—to make sure no quiet or smaller group got left off the table. Seeing every group's gain and risk side by side reveals potential compromises, like off-river storage or solar-plus-battery alternatives.",
    transfer: {
      setting: "County lithium-mine permitting hearing",
      prompt: "A desert county reviews a proposed lithium brine mine: Electric-Vehicle Manufacturers want domestic battery minerals (risking supply shortages); Local Ranchers want protected aquifer levels for cattle wells (risking dried-out pastures); County Commissioners want 320 high-wage mining jobs and school tax revenue (risking budget cuts); Desert Conservationists want intact springs for endangered pupfish (risking species extinction). Which summary maps two opposing stakeholders' gains and risks accurately?",
      choices: [
        "Ranchers and EV Manufacturers both favor deeper aquifer pumping to supply cooling ponds",
        "County Commissioners risk pupfish extinction while Conservationists seek 320 mine jobs",
        "Commissioners seek 320 jobs/taxes (risking budget cuts); Ranchers seek stable wells (risking dry pastures)",
      ],
      correct: 2,
    },
    show: {
      prompt: "A town considers turning an abandoned rail corridor running behind 200 homes into either a paved regional bike greenway or a light-rail commuter line. Stakeholders include: Daily Downtown Commuters (want 20-minute rail transit; risk worsening highway gridlock), Adjacent Homeowners (want quiet, shaded trail buffers; risk train vibration and lost privacy), and Main Street Merchants (want increased foot traffic from either corridor; risk losing customers to suburban strip malls). Which stakeholder entry accurately states wants and risks?",
      choices: [
        "Commuters want rail to cut gridlock; Homeowners want quiet trail buffers; Merchants want foot traffic",
        "Adjacent Homeowners want loud freight trains beside backyards so commercial zoning rates climb",
        "Only Daily Downtown Commuters count as true stakeholders because they travel the farthest miles",
      ],
      correct: 0,
      rubric: {
        what: "identifying affected stakeholders in a land-use conflict and stating what each group wants to gain and risks losing",
        notYet: "Names only one side of the conflict or omits either what stakeholders hope to gain or what they risk losing.",
        partly: "Lists multiple stakeholders and their positions accurately, needing a cue to specify concrete risks for each group.",
        yes: "Maps all key affected stakeholders clearly, specifying realistic spatial gains and concrete risks for each group.",
      },
    },
  },

  "aivo.geography.7.predict-ecosystem-cascade": {
    materials: "food-web arrow chains, trophic-cascade flowcharts, and ecosystem case cards",
    stimulus:
      "Ecosystem Cascade Brief — North Pacific Kelp Forest\n• Feeding Chain: Sea Otters (top predator) → eat Sea Urchins (herbivore grazers) → which graze Giant Kelp (underwater forest producer providing shelter for juvenile rockfish and crabs).\n• Observed Disturbance (1800s–1900s fur trade): Intense hunting eliminated sea otters along stretches of the Aleutian and California coasts.\n• Recorded Knock-On Effects: Without otter predation, sea urchin populations exploded across the rocky seabed, mowing down giant kelp holdfasts and turning dense kelp forests into bare 'urchin barrens' that lost juvenile rockfish and crab nurseries.",
    teach:
      "Ecosystems are tightly linked webs, so removing or adding one species sends ripples—called a trophic cascade—several steps down the chain. Look at the North Pacific Kelp Forest brief: when hunting removed sea otters (Step 0), two clear knock-on effects followed in sequence. First, freed from predation, sea urchin populations surged (Effect 1). Second, hordes of grazing urchins devoured giant kelp holdfasts, collapsing the kelp forest canopy and eliminating sheltered habitat for young rockfish and crabs (Effect 2). Tracing feeding arrows step by step lets geographers predict cascading landscape changes before they unfold.",
    guided: {
      prompt: "Using the North Pacific Kelp Forest brief, which two sequential knock-on effects followed the removal of sea otters?",
      choices: [
        "Effect 1: Urchins surged without predation; Effect 2: Overgrazing cleared kelp and fish nurseries",
        "Effect 1: Giant kelp doubled in canopy height; Effect 2: Sea urchins vanished from rocky reefs",
        "Effect 1: Coastal currents reversed southward; Effect 2: Juvenile rockfish moved onto dry land",
      ],
      correct: 0,
      hint: "Follow the feeding arrows from sea otters → sea urchins → giant kelp and juvenile fish.",
    },
    practice: {
      prompt: "In the Yellowstone National Park ecosystem (Wolves → eat Elk → which browse riverside Willow and Aspen saplings → which Beavers use to build dams), what two knock-on effects did ecologists predict after wolves were eradicated in the 1920s?",
      choices: [
        "Elk herds collapsed sharply while dense willow groves expanded outward across park highways",
        "Unchecked elk overbrowsed riverside willows, causing beaver colonies and wetlands to decline",
        "Beaver populations began preying on young elk calves along steep ridges to stabilize rivers",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Trace the Yellowstone wolf-removal trophic cascade by matching each step to its place in the cause-and-effect chain.",
      pairs: [
        ["Initial disturbance", "Top predator (gray wolves) removed from the park"],
        ["First knock-on effect", "Elk herds linger openly along riverbanks and browse heavily"],
        ["Second knock-on effect", "Young riverside willow and aspen stands shrink sharply"],
        ["Third habitat effect", "Beavers lose wood supply, reducing pond wetlands and bank stability"],
      ],
    },
    check: {
      prompt: "Why did reintroducing gray wolves to Yellowstone in 1995 affect even physical riverbanks and songbirds that wolves never eat directly?",
      choices: [
        "Wolf packs dug new wetland flood channels along valley floors to expand territory size",
        "Migratory songbirds abandoned North American mountain parks shortly after wolves returned",
        "Keeping elk off stream banks let willows rebound, stabilizing soil and restoring bird shelter",
      ],
      correct: 2,
    },
    reteach:
      "Draw a vertical three-box domino chain whenever you predict an ecosystem cascade: Top Box = Predator, Middle Box = Prey/Grazer, Bottom Box = Plant/Habitat. Place a down-arrow next to the Top Box if the predator is removed. Now flip the arrow at every step down: Top goes DOWN (fewer predators) → Middle goes UP (prey multiply) → Bottom goes DOWN (plants get overeaten, shrinking shelter for other animals). Naming two distinct downward dominoes proves you traced the cascade rather than stopping at step one.",
    transfer: {
      setting: "Coastal estuary shellfish management briefing",
      prompt: "In an Atlantic coastal bay, large sharks eat cownose rays, and cownose rays eat bay scallops that filter cloudy water clean. After heavy commercial fishing depletes large sharks along the coast, which two knock-on effects follow logically from this food chain?",
      choices: [
        "Effect 1: Cownose rays multiply rapidly; Effect 2: Heavy ray feeding crashes scallops and water clarity",
        "Effect 1: Bay scallops prey on remaining sharks; Effect 2: Tidal mixing stops across the Atlantic bay",
        "Effect 1: Cownose rays disappear quickly; Effect 2: Scallops double in mass while stopping filtration",
      ],
      correct: 0,
    },
    show: {
      prompt: "On a grassland prairie, coyotes prey on red foxes and prairie dogs, while prairie dogs clip tall shrubs and dig burrows used by burrowing owls and black-footed ferrets. If a disease wipes out 90% of a valley's prairie dogs, which prediction traces two plausible knock-on effects accurately?",
      choices: [
        "Effect 1: Black-footed ferrets surge tenfold without prey; Effect 2: Grass turns overnight into pine forest",
        "Effect 1: Ferrets decline sharply from prey loss; Effect 2: Shrubs spread while owls lose active burrows",
        "Effect 1: Prairie grasses die off completely; Effect 2: Coyotes switch exclusively to consuming rainwater",
      ],
      correct: 1,
      rubric: {
        what: "predicting two sequential knock-on effects in an ecosystem food web following a population disturbance",
        notYet: "Names an unrelated environmental change or stops after stating the initial removal without tracing cascading impacts.",
        partly: "Predicts one accurate immediate food-web consequence, needing a cue to trace a second downstream knock-on effect.",
        yes: "Uses feeding and habitat links accurately to predict at least two logical sequential knock-on effects after an ecosystem change.",
      },
    },
  },

  "aivo.geography.7.propose-local-solution": {
    materials: "neighborhood street-audit maps, pedestrian-count tables, and solution-impact templates",
    stimulus:
      "Local Street Audit — Elm Avenue School & Senior Center Corridor (10-Day Observation Map)\n• Intersection 1 (Elm & 4th St — links Middle School, Senior Center, and Bus Route 12): 640 daily pedestrians; 4 lanes of 40 mph traffic; NO painted crosswalk or pedestrian beacon; 14 close calls recorded in 10 days.\n• Intersection 2 (Elm & 7th St — residential corner): 95 daily pedestrians; existing 4-way stop sign; 1 close call in 10 days.\n• Intersection 3 (Elm & 11th St — commercial plaza): 210 daily pedestrians; existing traffic light with countdown timer; 0 close calls in 10 days.",
    teach:
      "Applied geography turns neighborhood maps and local counts into practical improvements that serve real people. In the Elm Avenue Corridor Audit, plotting counts directly onto the street map makes one hotspot unmistakable: Elm & 4th Street handles 640 daily pedestrians—including middle-school students, older adults, and Route 12 bus riders—crossing four 40-mph lanes with zero crosswalk markings and logging 14 of 15 recorded close calls. A strong geographic proposal selects a workable physical fix for that exact spot—such as a raised high-visibility crosswalk with a pedestrian refuge island and push-button flashing beacon—and states clearly who benefits.",
    guided: {
      prompt: "Using the Elm Avenue Local Street Audit, which solution best matches the mapped location evidence and clearly identifies who it reaches?",
      choices: [
        "Add a second countdown signal at Elm & 11th St where commercial plazas already draw shoppers",
        "Add a marked crosswalk, refuge island, and beacon at Elm & 4th for 640 daily walkers",
        "Relocate Bus Route 12 and close Senior Center access so residents stop crossing Elm Avenue",
      ],
      correct: 1,
      hint: "Match the highest pedestrian volume and close-call count to a realistic street-safety upgrade and name the groups using that corner.",
    },
    practice: {
      prompt: "Why does proposing a crosswalk and flashing beacon specifically at Elm & 4th St outperform a vague suggestion like 'remind drivers to drive carefully everywhere in town'?",
      choices: [
        "Painted crosswalk stripes permanently block motor vehicles from using Elm Avenue lanes",
        "Local commuters ignore speed-limit and caution signs everywhere outside commercial centers",
        "It applies a physical safety fix directly where 14 of 15 recorded close calls clustered",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each element of a strong local geographic proposal to its supporting example from the Elm Avenue audit.",
      pairs: [
        ["Pinpointed hotspot from mapped counts", "Elm & 4th St (640 walkers/day, 14 close calls)"],
        ["Specific, workable physical fix", "High-visibility crosswalk, refuge island, and flashing beacon"],
        ["Target beneficiaries reached", "Middle-school students, Senior Center visitors, and Route 12 riders"],
        ["Low-priority comparison site", "Elm & 11th St (existing signal, 0 close calls)"],
      ],
    },
    check: {
      prompt: "Before submitting the Elm & 4th St proposal to the city council, what map or model check ensures the crossing works for wheelchair users and visually impaired neighbors?",
      choices: [
        "Check level ADA curb ramps, tactile domes, and audible signals at curbs and island",
        "Narrow the center pedestrian island to six inches wide so traffic lanes stay wider",
        "Mount push-button poles thirty feet back from the curb away from pedestrian paths",
      ],
      correct: 0,
    },
    reteach:
      "Structure any place-based solution around four concrete building blocks—Where, Proof, Fix, and Who: (1) Where on the map is the problem concentrated? (2) What local count proves it beats calmer spots? (3) What realistic site change fixes the actual cause? (4) Who specifically will benefit every day—students, commuters, older adults, wheelchair users, or local families? Checking all four keeps your proposal grounded, fair, and persuasive.",
    transfer: {
      setting: "Neighborhood heat-equity bus-stop plan",
      prompt: "A city transit audit maps afternoon pavement temperatures and daily boardings at three stops: Stop A (Hospital/Clinic Gate: 520 daily riders, 114°F unshaded asphalt, no bench); Stop B (Oak Park: 180 riders, 89°F under mature oaks, wooden bench); Stop C (Civic Plaza: 310 riders, 94°F glass shelter with seating). Which proposal best applies the mapped evidence?",
      choices: [
        "Relocate Civic Plaza's glass shelter over to Oak Park so park riders receive double shade",
        "Build a shade canopy, bench, and trees first at Stop A for 520 riders facing 114°F heat",
        "Suspend afternoon bus service past Stop A so clinic patients avoid hot unshaded asphalt",
      ],
      correct: 1,
    },
    show: {
      prompt: "Youth mappers audit evening bicycle safety across three routes to a recreation center: Creek Path (unlit 800 m stretch, 190 evening cyclists/walkers, 9 reported fall/collision incidents), Main Blvd Bike Lane (LED streetlights + green paint, 240 cyclists, 0 incidents), Hilltop Rd (18 cyclists, 1 incident). Which proposal makes the strongest evidence-backed local recommendation?",
      choices: [
        "Repaint Main Blvd Bike Lane brighter green first because it logs the largest rider total",
        "Widen Hilltop Rd into a four-lane cycling boulevard first to serve its 18 evening riders",
        "Install solar LED lights and edge striping on Creek Path first for 190 users (9 incidents)",
      ],
      correct: 2,
      rubric: {
        what: "proposing a workable local solution backed by mapped location data and specifying who it reaches",
        notYet: "Offers an unspecific wish or targets a low-incident location without referencing mapped local counts.",
        partly: "Selects the highest-need location and proposes a workable fix, needing a prompt to specify which local users it reaches.",
        yes: "Uses mapped counts to prioritize the highest-need site, proposes a concrete feasible improvement, and identifies specifically who benefits.",
      },
    },
  },

  "aivo.geography.7.read-population-pyramid": {
    materials: "age-sex population pyramid charts, three-cohort percentage tables, and public-service planning cards",
    stimulus:
      "Age-Structure Summary Table (Three Countries — Total = 100% each)\n• Country X (Expansive / Wide-Base Pyramid): Ages 0–14 = 42% | Ages 15–64 = 54% | Ages 65+ = 4% (broad bottom bars tapering sharply to a narrow tip)\n• Country Y (Constrictive / Top-Heavy Pyramid): Ages 0–14 = 12% | Ages 15–64 = 59% | Ages 65+ = 29% (narrow bottom bars bulging outward at ages 50–80)\n• Country Z (Stationary / Column Pyramid): Ages 0–14 = 20% | Ages 15–64 = 64% | Ages 65+ = 16% (nearly even vertical bars tapering gradually near the top)",
    teach:
      "A population pyramid stacks horizontal bars for each age group from newborns at the bottom to seniors at the top, revealing at a glance whether a country is young, aging, or balanced—and what public services it must build next. Country X's wide triangular base (42% under age 15, just 4% aged 65+) signals a rapidly growing young population needing new primary schools, pediatric clinics, and future entry-level jobs. Country Y's narrow base and bulging top (29% aged 65+, only 12% under 15) signals an aging population facing rising retirement pension, healthcare, and eldercare demand with fewer younger workers entering the labor force. Country Z's straight-sided column indicates a balanced, stable age distribution.",
    guided: {
      prompt: "Using the Age-Structure Summary Table, how should geographers classify Country Y's age structure, and what major public-service pressure follows from it?",
      choices: [
        "Young and expanding rapidly, needing double the elementary classrooms within five years",
        "Balanced and stationary, holding equal shares of young children and retired older adults",
        "Aging (29% aged 65+ vs. 12% under 15), driving rising eldercare and pension demands",
      ],
      correct: 2,
      hint: "Compare Country Y's 65+ cohort (29%) against its 0–14 cohort (12%) and link that shape to public services.",
    },
    practice: {
      prompt: "Why do education and urban planners in Country X (42% aged 0–14) focus heavily on building schools, youth training centers, and entry-level job opportunities?",
      choices: [
        "Over two-fifths are children needing schools now and entry-level jobs within fifteen years",
        "Nearly half of Country X's population is already retired and leaving the active workforce",
        "Country X holds almost zero residents between ages 15 and 64 to staff existing industries",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each population-pyramid shape to its demographic label and primary service priority.",
      pairs: [
        ["Wide base (42% ages 0–14), narrow point (4% 65+)", "Young/expanding — schools and youth employment"],
        ["Narrow base (12% ages 0–14), wide top (29% 65+)", "Aging/constrictive — pensions and elder healthcare"],
        ["Steady vertical column (20% youth, 16% seniors)", "Balanced/stationary — steady replacement planning"],
        ["Large bulge in ages 20–34 moving upward over decades", "Future wave of mid-career housing and later retirement demand"],
      ],
    },
    check: {
      prompt: "A classmate looks at Country Z (Ages 0–14 = 20%, Ages 15–64 = 64%, Ages 65+ = 16%) and calls it an 'extreme youth boom' because 64% is the largest bar group. Why is that reading off-base?",
      choices: [
        "The 64% category counts retirees over age 80 rather than working-age adult residents",
        "Ages 15–64 spans fifty adult years; youth (20%) vs. senior (16%) shows balanced structure",
        "Standard population pyramids exclude working-age adults when calculating demographic shape",
      ],
      correct: 1,
    },
    reteach:
      "Read every population pyramid like a building blueprint from bottom to roof. Check the Foundation (Ages 0–14) and the Penthouse (Ages 65+). Huge Foundation + tiny Penthouse (like 42% vs. 4%) = Young country → think classrooms, pediatricians, and upcoming first jobs. Tiny Foundation + wide Penthouse (like 12% vs. 29%) = Aging country → think senior clinics, pensions, and worker shortages. Nearly matched Foundation and Penthouse (like 20% vs. 16%) = Balanced country → think steady maintenance across generations.",
    transfer: {
      setting: "Municipal 20-year school & hospital budget forecast",
      prompt: "A coastal prefecture in Japan releases its 2025 age breakdown: Ages 0–14 = 11%, Ages 15–64 = 55%, Ages 65+ = 34%. Which capital budget shift matches this demographic reality?",
      choices: [
        "Triple new elementary school construction across every village while closing senior wards",
        "Keep school and hospital budgets frozen because 55% remains over half the total population",
        "Consolidate low-enrollment schools while expanding geriatric clinics and accessible transit",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare Country M (Ages 0–14 = 44%, Ages 15–64 = 53%, Ages 65+ = 3%) with Country N (Ages 0–14 = 14%, Ages 15–64 = 61%, Ages 65+ = 25%). Which statement accurately interprets both pyramids and connects each to a service need?",
      choices: [
        "M is young (needing schools and future jobs); N is aging (needing pensions and eldercare)",
        "M is aging rapidly because 53% are adults; N is booming because 61% are working-age",
        "Both countries share identical service priorities because both exceed 50% working-age",
      ],
      correct: 0,
      rubric: {
        what: "interpreting population pyramids or age-cohort data to classify young, aging, or balanced structures and link them to service needs",
        notYet: "Misreads age bands as total population size or leaves pyramid shape unconnected to concrete public service implications.",
        partly: "Classifies young, aging, or balanced structure accurately, needing a prompt to tie the pattern to specific school, job, or eldercare needs.",
        yes: "Accurately classifies age structure from pyramid bars or cohort percentages and links each shape directly to realistic service and workforce demands.",
      },
    },
  },

  "aivo.geography.7.sort-economic-sectors": {
    materials: "economic sector sorting cards (Primary, Secondary, Tertiary) and national workforce-mix charts",
    stimulus:
      "National Workforce Mix by Economic Sector (Total = 100% each)\n• Primary Sector (extracting raw materials from Earth): farming, timber logging, commercial fishing, copper mining.\n• Secondary Sector (transforming raw materials into finished goods): auto assembly, textile sewing, steel smelting, home construction.\n• Tertiary Sector (providing services and moving/selling goods): nursing, teaching, retail sales, banking, truck logistics, software support.\n• Country Alpha: 62% Primary | 14% Secondary | 24% Tertiary\n• Country Beta: 6% Primary | 34% Secondary | 60% Tertiary\n• Country Gamma: 2% Primary | 18% Secondary | 80% Tertiary",
    teach:
      "Economists and geographers trace how a product moves from nature to people by sorting jobs into three main sectors. Primary-sector workers harvest raw materials directly from land or sea—like wheat farmers, loggers, and miners. Secondary-sector workers process and manufacture those raw materials into physical goods—like flour millers, smartphone assemblers, and bridge builders. Tertiary-sector workers deliver services rather than making physical items—like nurses, teachers, delivery drivers, and store clerks. Comparing national workforce mixes tells a vivid economic story: Country Alpha (62% primary) relies heavily on rural farming and raw exports, Country Beta (34% secondary) has a strong industrial manufacturing engine, and Country Gamma (80% tertiary) operates as a post-industrial service economy.",
    guided: {
      prompt: "Trace a loaf of bread across the Workforce Mix guide: a wheat farmer harvests grain, a commercial bakery bakes and packages loaves, and a grocery cashier sells them. Which sector order matches those three jobs?",
      choices: [
        "Farmer = Primary; Commercial bakery worker = Secondary; Grocery cashier = Tertiary",
        "Farmer = Tertiary; Commercial bakery worker = Primary; Grocery cashier = Secondary",
        "Farmer = Secondary; Commercial bakery worker = Tertiary; Grocery cashier = Primary",
      ],
      correct: 0,
      hint: "Follow the chain from raw harvest (Primary) → factory processing (Secondary) → customer service (Tertiary).",
    },
    practice: {
      prompt: "Looking at Country Gamma (2% Primary, 18% Secondary, 80% Tertiary) in the stimulus table, what does that workforce mix suggest about its economy?",
      choices: [
        "Nearly all families work by hand on small rural subsistence grain and livestock farms",
        "Mechanized farms and imports supply raw goods while 80% work in services and finance",
        "Country Gamma produces zero domestic food, timber, or physical structures of any kind",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each job into the primary, secondary, or tertiary economic sector.",
      pairs: [
        ["Commercial lobster fisher hauling traps offshore", "Primary sector"],
        ["Assembly-line technician welding electric-bus frames", "Secondary sector"],
        ["Emergency-room nurse treating clinic patients", "Tertiary sector"],
        ["Open-pit iron-ore miner extracting raw metal", "Primary sector"],
      ],
    },
    check: {
      prompt: "Why is a truck driver delivering boxed shoes from a factory to a shopping mall classified in the tertiary sector rather than the secondary sector?",
      choices: [
        "Long-haul drivers harvest natural latex straight from tropical plantation trees",
        "Footwear assembly lines operate outside the secondary manufacturing sector",
        "Freight shipping delivers a transport service without making a new physical good",
      ],
      correct: 2,
    },
    reteach:
      "Apply the Three-Verb Sector Test to any job title: Does the worker EXTRACT or GROW a raw material straight from nature? → Primary (farm, mine, fish, log). Does the worker BUILD or MANUFACTURE raw parts into a physical product? → Secondary (factory, refinery, bakery, carpentry). Does the worker SERVE, TEACH, HEAL, SELL, or TRANSPORT without making a new physical object? → Tertiary. Then step back to the country table: high Primary = rural/resource economy; high Secondary = industrial manufacturing hub; very high Tertiary = service-driven economy.",
    transfer: {
      setting: "Regional economic development profile",
      prompt: "Between 1970 and 2025, an Asian coastal economy's workforce shifted from 51% Primary / 20% Secondary / 29% Tertiary to 5% Primary / 28% Secondary / 67% Tertiary. Which geographic narrative matches that 55-year shift?",
      choices: [
        "It shifted from an agrarian economy to an industrial, service-led economy as farms mechanized",
        "It phased out urban services and assembly plants to shift most workers back into fishing",
        "Its active workforce shrank by 51% because domestic farms stopped planting staple food crops",
      ],
      correct: 0,
    },
    show: {
      prompt: "Sort these three jobs—(1) coffee bean grower, (2) coffee roasting-plant operator, (3) café barista—and then interpret Country Alpha's mix (62% Primary, 14% Secondary, 24% Tertiary). Which response gets both the job sorting and national interpretation right?",
      choices: [
        "Grower = Secondary, Roaster = Tertiary, Barista = Primary; Country Alpha is a service hub",
        "Grower = Primary, Roaster = Secondary, Barista = Tertiary; Alpha is a raw-resource economy",
        "All three belong in the primary sector; Country Alpha depends mainly on urban banking jobs",
      ],
      correct: 1,
      rubric: {
        what: "classifying jobs into primary, secondary, and tertiary sectors and interpreting what a country's job mix suggests",
        notYet: "Mixes up manufacturing with raw extraction or service delivery, or leaves national sector shares uninterpreted.",
        partly: "Classifies individual jobs into primary, secondary, and tertiary sectors accurately, needing a prompt to link a country's mix to its economic profile.",
        yes: "Classifies jobs accurately across all three economic sectors and interprets realistically what a country's sector percentages indicate about its economy.",
      },
    },
  },

  "aivo.geography.7.test-region-claim": {
    materials: "regional climate-station exception tables, relief-and-rainfall overlays, and claim-testing cards",
    stimulus:
      "Claim Under Test: 'All of North Africa and Southwest Asia is hot, rainless sand desert.'\n• Station 1 — Cairo, Egypt (30°N, Nile Delta edge): Avg Jan 14°C, Avg Jul 28°C | Annual Precip: 25 mm (arid)\n• Station 2 — Beirut, Lebanon (34°N, Mediterranean coast): Avg Jan 14°C, Avg Jul 27°C | Annual Precip: 825 mm (wet winter rains, lush coastal hills)\n• Station 3 — Ifrane, Morocco (33°N, Atlas Mountains, 1,665 m elevation): Avg Jan 2°C (frequent winter snow; record −24°C), Avg Jul 21°C | Annual Precip: 1,105 mm (cedar forests & ski slopes)\n• Station 4 — Erzurum, eastern Türkiye (40°N, Anatolian highlands, 1,890 m): Avg Jan −9°C, Avg Jul 19°C | Annual Precip: 430 mm (long snowy winters)",
    teach:
      "Geographers treat sweeping regional stereotypes—statements beginning with 'all of' or 'everywhere in'—as hypotheses to test against local station data. Consider the common claim: 'All of North Africa and Southwest Asia is hot, rainless sand desert.' Station 1 (Cairo, 25 mm/year) supports the arid piece of that generalization, yet three other stations inside the very same region shatter the 'all' claim: coastal Beirut receives 825 mm of winter rain, mountain Ifrane in Morocco gets 1,105 mm with cedar forests and winter snow, and highland Erzurum averages −9°C in January. Showing exact locations and numbers where a broad claim breaks down replaces stereotypes with accurate geography.",
    guided: {
      prompt: "Using the Claim Under Test dataset, which two stations provide the sharpest counterevidence against the claim that all of North Africa and Southwest Asia is hot and rainless?",
      choices: [
        "Cairo alone, because 25 mm of annual rain shows every Nile basin town gets winter snow",
        "Ifrane (1,105 mm, winter snow) and Beirut (825 mm rain), alongside cold Erzurum (−9°C)",
        "None of the stations, because all four cities fall inside the 30°N–40°N subtropical belt",
      ],
      correct: 1,
      hint: "Look for stations whose precipitation totals and winter temperatures directly contradict 'hot and rainless.'",
    },
    practice: {
      prompt: "What physical geographic factors explain why the sweeping desert claim breaks down at Beirut and Ifrane even though both lie at nearly the same latitude (33°N–34°N) as arid deserts nearby?",
      choices: [
        "Coastal desalination pipes spray artificial winter mist across Beirut and Atlas ridges",
        "Earth's thermal equator shifts northward over Morocco and Lebanon every January",
        "Mediterranean winter winds soak coastal Beirut, while 1,665 m elevation cools snowy Ifrane",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each local station record by how it tests the sweeping claim 'All of North Africa and Southwest Asia is hot, rainless desert.'",
      pairs: [
        ["Cairo, Egypt: 25 mm/yr precipitation", "Consistent with the arid part of the claim"],
        ["Beirut, Lebanon: 825 mm/yr coastal rainfall", "Breaks down the 'rainless' claim"],
        ["Ifrane, Morocco: 1,105 mm/yr and winter snow", "Breaks down both 'hot' and 'rainless' claims"],
        ["Erzurum, Türkiye: −9°C January average", "Breaks down the 'year-round hot' claim"],
      ],
    },
    check: {
      prompt: "After reviewing all four stations, how should a middle-school geographer revise the sweeping claim so it stays accurate?",
      choices: [
        "Much of the interior is arid desert, yet Mediterranean coasts and high mountains see wet winters",
        "None of North Africa or Southwest Asia is desert because mountain stations record winter snow",
        "Every city across North Africa and Southwest Asia receives over 1,000 mm of winter snowfall",
      ],
      correct: 0,
    },
    reteach:
      "Whenever you hear an 'All of Region X is ___' claim, turn into a geographic fact-checker looking for edge zones: coasts, high mountains, river valleys, and far northern or southern tips. Pull at least three real data stations from different sub-areas of that region. Notice where the broad label holds true—and pinpoint by name and number exactly where it breaks down. Then rewrite the statement using accurate qualifying words like 'much of the interior' alongside the specific exceptions.",
    transfer: {
      setting: "South America travel-guide fact check",
      prompt: "A brochure claims: 'All of South America is humid tropical rainforest.' A student checks three South American stations: Manaus, Brazil (2,300 mm rain, 27°C avg); Arica, Chile in the Atacama Desert (1 mm rain/yr); Ushuaia, Argentina at 55°S (1°C July winter avg, subpolar snow). Where does the brochure's claim break down?",
      choices: [
        "It breaks down in Manaus because 2,300 mm of rain is far too arid for tropical canopy trees",
        "It holds in Manaus, yet breaks down in hyper-arid Arica (1 mm) and subpolar Ushuaia (1°C)",
        "It holds everywhere across the continent because northern South America crosses the Equator",
      ],
      correct: 1,
    },
    show: {
      prompt: "Test the broad claim: 'All of the United States West of the Mississippi River is sparsely populated rural ranchland.' Census data show Wyoming at 2.3 people/km² and Montana at 3.0 people/km², while Los Angeles County holds 9.7 million people (~930/km²) and San Francisco exceeds 7,000 people/km². Which response evaluates the claim accurately?",
      choices: [
        "The claim is completely accurate because Wyoming and Montana both average under 4 people/km²",
        "The claim breaks down everywhere because zero rural ranchland remains west of the Mississippi",
        "It fits Wyoming and Montana, yet breaks down in dense metros like Los Angeles and San Francisco",
      ],
      correct: 2,
      rubric: {
        what: "testing a sweeping regional generalization against local data and pinpointing where it breaks down",
        notYet: "Accepts the sweeping statement at face value or rejects the entire region without citing specific local counterexamples.",
        partly: "Identifies one local exception to the broad regional claim, needing a prompt to back it with data or qualify where the pattern still holds.",
        yes: "Tests the sweeping regional claim against concrete local figures, specifies exactly where it breaks down, and revises the claim with accurate geographic qualifiers.",
      },
    },
  },

  // ─────────────────────────── GRADE 8 (17 skills) ───────────────────────────

  "aivo.geography.8.analyze-hazard-patterns": {
    materials: "global seismic and hurricane event overlays, plate-boundary maps, and sea-surface temperature charts",
    stimulus:
      "Global Hazard Overlay Dossier (1980–2024 Recorded Major Events)\n• Seismic Layer (Magnitude ≥ 7.0 Earthquakes): Over 80% of plotted epicenters form a tight horseshoe band rimming the Pacific Ocean—Japan, Chile, Indonesia, Alaska, and California—while continental interiors like central Brazil and western Australia show very few dots.\n• Tropical Cyclone Layer (Hurricanes / Typhoons): Storm formation tracks cluster over warm ocean waters (>26.5°C) between roughly 5° and 20° north and south of the Equator (Atlantic Caribbean, Western Pacific, Bay of Bengal), with almost zero cyclonic spin directly on the 0° Equator.\n• Companion Physical Layers: (1) Tectonic Plate Boundaries map; (2) Seasonal Sea-Surface Temperature & Coriolis Belt map.",
    teach:
      "Natural hazards rarely scatter randomly across Earth—they cluster tightly where specific physical Earth systems concentrate energy. Overlaying an earthquake event map with a tectonic plate-boundary map immediately explains the Pacific 'Ring of Fire': over 80% of magnitude 7+ earthquakes trace active subduction trenches and transform faults where lithospheric plates grind and lock. Overlaying hurricane tracks with sea-surface temperature maps explains a second cluster: tropical cyclones draw heat energy from ocean water warmer than 26.5°C and need Earth's Coriolis spin away from the 0° Equator (between 5° and 20° latitude) to organize rotation.",
    guided: {
      prompt: "Using the Global Hazard Overlay Dossier, which companion physical map best explains why over 80% of magnitude 7.0+ earthquakes cluster around Japan, Chile, Indonesia, and Alaska?",
      choices: [
        "An annual precipitation map plotting summer monsoon rain totals across continental plains",
        "A plate-boundary map tracing active subduction trenches and faults rimming the Pacific",
        "A sea-surface temperature map highlighting warm equatorial currents above 26.5°C",
      ],
      correct: 1,
      hint: "Match the horseshoe cluster of seismic epicenters around the Pacific to the physical Earth layer that generates crustal stress.",
    },
    practice: {
      prompt: "In the Tropical Cyclone Layer, why do hurricanes and typhoons almost never form directly on the 0° Equator even though equatorial ocean water is very warm?",
      choices: [
        "Equatorial sea-surface layers cool below 15°C during peak summer hurricane months",
        "Deep ocean trenches along the Equator absorb atmospheric wind shear before storms rise",
        "Coriolis deflection nears zero at 0°, preventing cyclonic spin until roughly 5° latitude",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each spatial hazard cluster to the companion physical layer that explains its geographic pattern.",
      pairs: [
        ["Earthquake belt rimming Chile, Japan, and Alaska", "Tectonic plate subduction and fault map"],
        ["Typhoon tracks curving out of the warm Western Pacific", "Sea-surface temperature (>26.5°C) and Coriolis belt map"],
        ["Repeat spring river floods across Bangladesh and Louisiana", "Low-elevation floodplain and river-delta relief map"],
        ["Minimal seismic clusters in central Brazil and western Australia", "Stable continental plate-interior map"],
      ],
    },
    check: {
      prompt: "A city planner argues that an inland city in Ohio should spend the same share of its emergency budget on hurricane storm-surge seawalls as coastal Miami, Florida. How does hazard-pattern mapping refute that budget split?",
      choices: [
        "Hurricanes weaken inland away from warm oceans, so Miami faces surge while Ohio faces floods",
        "Ohio faces steeper coastal storm surges than Miami because Lake Erie warms faster than seas",
        "Historical hazard maps show neither Ohio nor Florida experiences recurring severe storm events",
      ],
      correct: 0,
    },
    reteach:
      "Turn every hazard map into a two-layer detective puzzle: Layer 1 asks 'Where do the dots bunch up?' and Layer 2 asks 'What physical engine sits underneath that exact bunch?' For earthquakes and tsunamis, slide the Plate Boundary map underneath. For hurricanes and typhoons, slide the Warm Ocean (>26.5°C) + Latitude 5°–20° map underneath. For river floods, slide the Flat Floodplain + Upstream Snowmelt/Monsoon map underneath. Explaining the spatial match between Layer 1 and Layer 2 proves you understand the cause, not just the dots.",
    transfer: {
      setting: "Regional catastrophe-insurance risk review",
      prompt: "Actuaries compare 40 years of flood-claim dots across a midwestern state with two companion layers: (1) a topographic elevation map showing low flat river floodplains and (2) an urban impervious-asphalt cover map. Nearly 85% of claims stack where paved suburban neighborhoods sit inside flat river bottoms. What explains this cluster?",
      choices: [
        "Active tectonic subduction beneath suburban river valleys lifts water tables during droughts",
        "Low floodplain elevation pools overflow while impervious asphalt accelerates flash runoff",
        "Recorded flood claims concentrate mainly on steep mountain crests above 3,000 meters",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare two hazard overlays: Map A shows dense active-volcano and earthquake dots arcing along Indonesia and the Philippines; Map B shows severe wildfire perimeters clustering across dry Mediterranean-climate foothills of California, Greece, and southern Australia. Which synthesis explains BOTH spatial patterns using companion physical layers?",
      choices: [
        "Both hazard clusters are driven primarily by cold polar ocean currents chilling nearby coasts",
        "Neither map shows a spatial pattern because earthquakes and fires occur randomly across biomes",
        "Map A tracks converging subduction plates; Map B tracks wet-winter, hot-dry-summer fuel climates",
      ],
      correct: 2,
      rubric: {
        what: "analyzing spatial clusters on hazard maps and using companion physical layers to explain one or more patterns",
        notYet: "Lists places hit by disasters without identifying a spatial cluster or linking it to an underlying physical layer.",
        partly: "Identifies a clear hazard cluster accurately, needing a prompt to explain the physical Earth layer generating that distribution.",
        yes: "Pinpoints spatial hazard clusters from event data and uses companion physical layers accurately to explain why events concentrate where they do.",
      },
    },
  },

  "aivo.geography.8.analyze-impact-data": {
    materials: "multi-year air and water quality trend tables, policy-timeline cards, and confounding-variable checklists",
    stimulus:
      "Environmental Trend Brief — Harbor Lake Water Quality (2015–2024)\n• Measured Variable: Summer Dissolved Phosphorus (µg/L — drives toxic algal blooms; safe target < 25 µg/L)\n• 2015: 62 µg/L | 2016: 65 µg/L | 2017: 60 µg/L | 2018: 64 µg/L\n• Policy Action (Jan 2019): City upgraded its sewage treatment plant with chemical phosphorus removal AND county banned phosphorus lawn fertilizers.\n• 2019: 46 µg/L | 2020: 34 µg/L | 2021: 26 µg/L | 2022: 22 µg/L | 2023: 20 µg/L | 2024: 19 µg/L\n• Check Variable (Annual Watershed Rainfall): 2015–2018 avg = 940 mm/yr; 2019–2024 avg = 965 mm/yr (normal-to-slightly wetter—NOT a drought).",
    teach:
      "Linking an environmental trend to human rules takes more than spotting two dates that line up—geographers also test rival explanations before claiming cause and effect. In Harbor Lake, dissolved phosphorus stayed stubbornly high around 60–65 µg/L from 2015 to 2018, then dropped by more than two-thirds down to 19 µg/L right after the January 2019 sewage upgrade and fertilizer ban. A sharp analyst pauses to ask: 'Could a multi-year drought have simply washed less fertilizer off lawns?' Checking the rainfall control row settles it: 2019–2024 averaged 965 mm per year—slightly wetter than before—ruling out drought and strengthening the causal link to the 2019 actions.",
    guided: {
      prompt: "Using the Harbor Lake Water Quality brief, why did researchers include the 2015–2024 annual watershed rainfall figures alongside phosphorus measurements?",
      choices: [
        "To demonstrate that dissolved phosphorus evaporates rapidly whenever winter rains increase",
        "To estimate how many recreational fishing charters visited Harbor Lake each summer season",
        "To rule out drought as a rival cause, confirming phosphorus fell despite slightly wetter years",
      ],
      correct: 2,
      hint: "Think about what rival weather cause could mimic a drop in lawn-fertilizer runoff if nobody checked rainfall.",
    },
    practice: {
      prompt: "Based on the Harbor Lake dataset, what limitation remains even after ruling out drought as the cause of the 62 → 19 µg/L drop?",
      choices: [
        "Because both 2019 actions started together, lake totals alone cannot split each rule's share",
        "Summer phosphorus readings climbed higher in 2024 than during the 2015–2018 baseline years",
        "No municipal upgrades or fertilizer policies took effect inside the watershed after 2018",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each analytical step in the Harbor Lake study to its scientific purpose.",
      pairs: [
        ["2015–2018 plateau around 60–65 µg/L", "Pre-policy baseline trend"],
        ["Sharp drop from 64 to 19 µg/L beginning in 2019", "Post-action timing alignment"],
        ["Checking 940 mm vs. 965 mm annual rainfall", "Testing a rival weather explanation"],
        ["Measuring outflow pipes separately from suburban creeks", "Separating sewage-plant gains from lawn-ban gains"],
      ],
    },
    check: {
      prompt: "A city's summer smog readings dropped 35% in 2020 right after a new bike-lane law passed. Before crediting the bike lanes alone, which competing cause must an 8th-grade geographer check first?",
      choices: [
        "Whether municipal bike-lane paint colors reflected additional afternoon sunlight in summer",
        "Whether 2020 pandemic remote-work lockdowns cut car and truck traffic across those months",
        "Whether suburban streetlamps remained switched off earlier during late December nights",
      ],
      correct: 1,
    },
    reteach:
      "Treat every air- or water-quality graph like a courtroom investigation with three checks: (1) Timing Check—did the pollutant trend bend AFTER the factory closed, scrubber installed, or rule took effect, not before? (2) Rival-Cause Check—did rainfall, wind patterns, factory shutdowns, or economic slowdowns change at the exact same moment? (3) Mechanism Check—does the rule actually control the measured pollutant? Passing all three checks turns a coincidence into strong geographic evidence.",
    transfer: {
      setting: "State clean-air monitoring review",
      prompt: "Sulfur dioxide (SO₂) levels downwind of an industrial valley plunged 72% between 2014 and 2018. In January 2015, the region's two coal power plants installed flue-gas scrubbers; electricity output stayed steady and wind direction did not change. Which conclusion follows rigorously?",
      choices: [
        "SO₂ plunged mainly because households stopped running electric appliances starting in 2015",
        "Prevailing valley winds reversed direction in 2014 and carried emissions into another basin",
        "Steady output and winds rule out rivals, strongly linking the 72% drop to 2015 coal scrubbers",
      ],
      correct: 2,
    },
    show: {
      prompt: "Nitrate pollution in Valley Creek fell 40% from 2020 to 2023 after upstream farms planted grass riparian buffer strips in spring 2020. However, creek gauges also reveal that 2021–2023 saw the driest three-year drought on record (rainfall down 55%). What is the most careful geographic evaluation of this trend?",
      choices: [
        "Timing fits the 2020 buffers, yet the 55% drought is a rival cause needing wet-year follow-up",
        "The buffer strips definitely caused 100% of the drop because rainfall never affects runoff",
        "The dry spell proves riparian grass strips actually raise creek nitrate levels in wet years",
      ],
      correct: 0,
      rubric: {
        what: "analyzing air or water trend data, linking shifts to human actions or rules, and checking an alternative cause",
        notYet: "Claims an automatic cause-and-effect link from dates alone without checking baseline trends or any competing explanation.",
        partly: "Connects a measured environmental shift accurately to policy timing, needing a prompt to test a realistic rival factor like weather or traffic changes.",
        yes: "Analyzes before-and-after quality trends accurately, links shifts to human actions or rules, and weighs alternative causes before stating a calibrated conclusion.",
      },
    },
  },

  "aivo.geography.8.analyze-industry-location": {
    materials: "industrial siting factor matrices, mineral-transport-energy maps, and regional case dossiers",
    stimulus:
      "Industrial Location Dossier — Why Two Metal Industries Sited Differently\n• Case 1 — 1890s Pittsburgh, Pennsylvania Steel Mills: Producing 1 ton of steel then required ~2 tons of heavy coking coal and ~1.5 tons of iron ore. Pittsburgh sat directly atop rich Appalachian coal seams, where three navigable rivers (Allegheny, Monongahela, Ohio) and rail junctions met Great Lakes ore shipments—minimizing heavy bulk-haul costs.\n• Case 2 — Modern Iceland Aluminum Smelters: Iceland mines ZERO bauxite ore (the raw mineral for aluminum), importing refined alumina by ship from overseas. Yet smelting alumina into pure aluminum consumes colossal electricity (~14,000 kWh per ton). Iceland's abundant, low-cost hydroelectric and geothermal power plus deep ice-free ports outweigh shipping alumina by sea.",
    teach:
      "Industries do not choose sites by dartboard—they weigh raw materials, energy, labor, transport access, and proximity to customers to minimize total cost and operational risk. Comparing two metal industries reveals how the dominant factor shifts by process. In 1890s Pittsburgh, steelmaking burned massive tonnages of bulky coal alongside iron ore, so sitting atop Appalachian coal at a river-and-rail break-of-bulk junction slashed haulage costs. Modern aluminum smelting, by contrast, is intensely energy-hungry, pulling smelters to Iceland—even with zero local ore—because ultra-cheap renewable hydroelectric and geothermal power beside deep seaports beats every other input cost.",
    guided: {
      prompt: "Using the Industrial Location Dossier, which single location advantage best explains why aluminum smelters operate in Iceland despite Iceland having zero local bauxite ore?",
      choices: [
        "Abundant low-cost hydro and geothermal power beside ice-free ports offsets ore shipping",
        "Iceland's interior highlands hold Europe's largest open-pit coking coal and bauxite mines",
        "Iceland contains the largest domestic consumer market for finished automobiles in Europe",
      ],
      correct: 0,
      hint: "Compare the massive electricity requirement per ton of aluminum against Iceland's local energy supply.",
    },
    practice: {
      prompt: "In 1890s Pittsburgh, how did resource access and transport access work together to anchor American steel manufacturing there?",
      choices: [
        "Deep-draft ocean freighters sailed straight inland from coastal ports to Pittsburgh wharves",
        "Local Appalachian coal met Great Lakes iron ore cheaply at river-and-rail junctions",
        "Early 1890s steel mills operated solely on solar electricity without bulky coal or iron ore",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each industry to the primary location advantage that most strongly pulls it toward its chosen site.",
      pairs: [
        ["1890s Pittsburgh blast-furnace steelworks", "Heavy bulk coal seams plus river-rail junctions"],
        ["Modern Iceland aluminum smelting", "Low-cost, abundant hydroelectric and geothermal power"],
        ["Fresh bottled-beverage plants near large metros", "Market proximity (water adds weight near consumers)"],
        ["Semiconductor design and fabrication hubs (e.g., Phoenix/Taiwan)", "Specialized engineering labor, ultra-pure water, and air-freight access"],
      ],
    },
    check: {
      prompt: "Why do soft-drink bottling plants usually locate right outside major cities rather than next to remote mountain springs, whereas copper smelters locate right beside remote mines?",
      choices: [
        "Bottled cases weigh far less than dry flavor syrup concentrate during interstate trucking",
        "Mountain springs lack paved municipal water lines needed for industrial bottle washing",
        "Bottling gains water weight (favoring markets); copper smelting sheds waste rock (favoring mines)",
      ],
      correct: 2,
    },
    reteach:
      "Weigh any industry's location with the Five-Factor Filter: Raw Materials (is the input super heavy or perishable?), Energy (does the process consume huge power?), Transport (does it need rail, rivers, deep ports, or air cargo?), Labor (does it need specialized engineers or lower-wage assembly?), and Market (does the finished product gain weight or spoil rapidly?). Rank which ONE or TWO factors carry the biggest dollar cost for that specific product—that top driver almost always explains the map.",
    transfer: {
      setting: "Regional economic-development siting pitch",
      prompt: "A frozen-seafood processing company compares three sites: Site A (inland rail yard 600 km from coast, cheap warehouse rent), Site B (coastal fishing port with cold-storage docks, highway link, and seasonal packing crew), Site C (remote mountain pass with wind turbines). Which factor weighting explains why Site B wins?",
      choices: [
        "Fish spoils rapidly and loses weight when filleted, so coastal docks beat cheaper inland rent",
        "Inland rail yards keep unchilled seafood fresh for three weeks without cold-storage freezers",
        "High mountain wind farms at Site C automate fish filleting without crews or highway links",
      ],
      correct: 0,
    },
    show: {
      prompt: "An electric-vehicle battery factory needs lithium/cobalt imports arriving via container ship, reliable high-voltage clean power, skilled chemical technicians from nearby universities, and rail links to auto-assembly plants within 400 km. Site 1 is an isolated rural valley with cheap land but no rail, weak power lines, and few technicians. Site 2 is a mid-sized port-and-university corridor with upgraded grid power, freight rail, and technical colleges, though land costs triple. Which analysis weighs location factors accurately?",
      choices: [
        "Choose Site 1 solely because lower upfront land prices always outweigh power and rail access",
        "Choose Site 2: grid power, port/rail links, and technical labor outweigh higher land costs",
        "Reject both sites because EV battery assembly plants must sit directly atop lithium mines",
      ],
      correct: 1,
      rubric: {
        what: "weighing resources, energy, labor, transport, and market factors to explain why an industry locates at a site",
        notYet: "Cites a single minor factor (like land price) without weighing key production inputs, transport, and labor needs.",
        partly: "Identifies two relevant location advantages accurately, needing a prompt to weigh which factor dominates for that specific industry.",
        yes: "Weighs resources, energy, labor, transport, and market access systematically to justify why a specific industry sited where it did.",
      },
    },
  },

  "aivo.geography.8.analyze-region-change": {
    materials: "multi-decade regional economic profiles, employment shift tables, and manufacturing-belt maps",
    stimulus:
      "Regional Change Brief — U.S. Great Lakes Manufacturing Belt (1970–2020)\n• 1970 Snapshot: Steel, auto, and heavy machinery plants across Ohio, Michigan, Indiana, and western Pennsylvania supplied >50% of U.S. manufacturing jobs, drawing workers to cities like Detroit, Cleveland, Youngstown, and Pittsburgh.\n• 1970–2010 Contraction Evidence: (1) Global Competition & Offshoring/Sunbelt Shifts—lower-cost factories in Asia, Mexico, and right-to-work Sunbelt states captured steel and auto assembly share as container shipping and interstate highways slashed long-distance freight costs; (2) Automation—modern electric-arc mini-mills and robotic assembly lines produced comparable U.S. steel/auto output using far fewer factory workers.\n• 2000–2020 Partial Divergence: Youngstown's population fell >50% from its peak after steel mills closed, whereas Pittsburgh stabilized by pivoting toward medical centers, robotics, and university research (healthcare & education rose to >25% of metro employment).",
    teach:
      "Regions rise, decline, and reinvent themselves over decades—and rarely from a single cause. Analyzing why the Great Lakes Manufacturing Belt contracted between 1970 and 2010 requires citing at least two interacting causes backed by place-specific evidence. First, falling container-ship and interstate-highway freight costs let global competitors and lower-wage Sunbelt plants capture auto and steel production away from aging Great Lakes factories. Second, rapid factory automation—like robotic welding and electric-arc mini-mills—cut the number of workers needed per ton of steel even inside factories that stayed open. Tracking sub-regional outcomes also shows why places diverged: Youngstown struggled after single-industry mill closures, while Pittsburgh diversified into healthcare and university robotics.",
    guided: {
      prompt: "Using the Great Lakes Manufacturing Belt brief, which two causes together explain the sharp loss of factory jobs across cities like Youngstown, Detroit, and Cleveland between 1970 and 2010?",
      choices: [
        "Rapid drying of Great Lakes shipping lanes paired with year-round freezing of canal locks",
        "Lower-cost Sunbelt/global shifts via cheaper freight, plus automation cutting labor per unit",
        "A 1975 federal statute prohibiting steel mills and auto assembly across Great Lakes states",
      ],
      correct: 1,
      hint: "Check both numbered causes listed under 1970–2010 Contraction Evidence in the brief.",
    },
    practice: {
      prompt: "Why does the Great Lakes brief compare Youngstown with Pittsburgh between 2000 and 2020?",
      choices: [
        "To show every city inside a manufacturing belt faces identical decline without recovery",
        "To document how new open-pit coal discoveries revived Pittsburgh's blast furnaces in 2015",
        "To show uneven change: single-industry Youngstown shrank while Pittsburgh diversified",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each evidence detail from the Great Lakes brief to the geographic driver of regional change it illustrates.",
      pairs: [
        ["Container ships and interstates cutting long-haul freight costs", "Transport shift enabling production relocation"],
        ["Electric-arc mini-mills and robotic assembly lines", "Automation reducing labor needed per unit"],
        ["Youngstown losing >50% population after mill closures", "Vulnerability of a single-industry town"],
        ["Pittsburgh growing healthcare and university robotics >25% of jobs", "Post-industrial economic diversification"],
      ],
    },
    check: {
      prompt: "A commentator claims the U.S. stopped making steel entirely after 1980 because Great Lakes steel employment fell sharply. How does the automation evidence complicate that claim?",
      choices: [
        "Mini-mills and robotics kept steel output substantial while cutting workers per ton",
        "Factory robotics doubled the headcount required inside each surviving blast furnace",
        "National steel output vanished after 1981 because highways switched to timber bridges",
      ],
      correct: 0,
    },
    reteach:
      "When analyzing why any economic region boomed or declined—whether the Great Lakes Manufacturing Belt, Shenzhen's Pearl River Delta, or a historic mining valley—build a Two-Cause Evidence Frame. Cause 1 looks OUTSIDE the region (global trade, rival regions, shifting transport routes, changing world prices). Cause 2 looks INSIDE the region (new automation, depleted local resources, or anchor universities/ports). Attach one named city and one concrete number or shift to each cause so your explanation rests on real geography.",
    transfer: {
      setting: "East Asian economic-geography seminar",
      prompt: "Between 1980 and 2020, Shenzhen in China's Pearl River Delta exploded from a fishing and market town of ~300,000 into a tech metropolis of over 17 million. Evidence notes: (1) China designated Shenzhen a 1980 Special Economic Zone adjacent to Hong Kong's global port and capital, and (2) massive rural-to-urban migration supplied millions of workers and later electronics engineers. Which analysis cites two evidence-backed causes of growth?",
      choices: [
        "Shenzhen expanded mainly because mountain snowmelt widened coastal beaches for tourism",
        "1980 SEZ policy beside Hong Kong's port AND massive migrant labor/engineering inflows",
        "Shenzhen shrank during the 1990s after container lines bypassed southern Chinese harbors",
      ],
      correct: 1,
    },
    show: {
      prompt: "Historical records on New England's 19th-century textile belt (Lowell and Lawrence, Massachusetts) show steep mill closures between 1920 and 1960. Sources point to two drivers: (1) Southern Piedmont states offered proximity to cotton fields, cheaper hydroelectric power, and lower non-union wages, and (2) aging multi-story brick waterwheel mills in New England could not easily fit wide single-floor automated electric looms. Which explanation analyzes this regional decline rigorously?",
      choices: [
        "New England mills closed mainly because heavy summer snows blocked coastal cotton ports",
        "Global demand for woven textiles disappeared after 1920 as consumers shifted to paper cloth",
        "Lower-cost Southern Piedmont mills near cotton/power plus obsolete multi-story brick mills",
      ],
      correct: 2,
      rubric: {
        what: "analyzing why an economic region grew or declined by citing two distinct causes backed by place-specific evidence",
        notYet: "Asserts a region changed without identifying two clear causes or grounding the explanation in place-specific evidence.",
        partly: "Explains one accurate cause of regional growth or decline with evidence, needing a cue to add a second distinct contributing factor.",
        yes: "Analyzes regional growth or decline convincingly by integrating two distinct, evidence-backed geographic causes tied to specific places.",
      },
    },
  },

  "aivo.geography.8.argue-geographic-evidence": {
    materials: "historical trade-city map packets, waterway elevation diagrams, and three-fact argument builders",
    stimulus:
      "Historical Geography Dossier — Why New York City Surpassed Philadelphia and Boston as the Leading U.S. Trade Port (1825–1860)\n• Geographic Fact 1 (Site — Deep Sheltered Ice-Free Harbor): Upper New York Bay formed a deep, protected natural harbor that stayed navigable through winter freezes while handling large Atlantic sailing ships and steamships.\n• Geographic Fact 2 (Physical Corridor — Hudson–Mohawk Lowland Gap): Unlike Philadelphia and Boston, which faced steep Appalachian mountain ridges directly inland, the navigable Hudson River and low Mohawk Valley cut the only low-elevation natural pass straight through the northern Appalachians.\n• Geographic Fact 3 (Human-Modified Network — 1825 Erie Canal): Engineers linked the Hudson–Mohawk corridor to Lake Erie across 363 miles, slashing grain freight costs from Buffalo to New York Harbor from ~$100/ton by wagon down to ~$10/ton by barge and funneling Midwest commerce through Manhattan wharves.",
    teach:
      "History happens in physical space—so defending a historical claim becomes far stronger when you weave together at least three interlocking geographic facts. Ask why New York City outpaced Boston and Philadelphia in the early 1800s. Fact 1 (Site): New York possessed a deep, sheltered, ice-free harbor ready for Atlantic ocean ships. Fact 2 (Physical Corridor): The Hudson and Mohawk Valleys opened the only low natural gap through the rugged Appalachian barrier. Fact 3 (Network Connection): Completing the 1825 Erie Canal through that gap cut Midwest-to-coast shipping costs by 90% ($100 to $10 per ton), channeling Great Lakes grain and western trade straight onto New York docks. Together, three spatial facts turn a claim into a compelling historical argument.",
    guided: {
      prompt: "Using the New York City Trade Port Dossier, how do Geographic Fact 2 (Hudson–Mohawk Gap) and Geographic Fact 3 (1825 Erie Canal) reinforce each other to explain New York's lead over Boston and Philadelphia?",
      choices: [
        "Boston and Philadelphia dug deeper river canyons straight west across the Appalachian crest",
        "The Erie Canal crossed the Atlantic Ocean directly without connecting to inland waterways",
        "The low gap enabled the Erie Canal, slashing freight from $100 to $10/ton into New York Bay",
      ],
      correct: 2,
      hint: "Connect the natural break in the Appalachian barrier directly to why New York could link cheaply to the Great Lakes.",
    },
    practice: {
      prompt: "Why does citing all three facts (deep ice-free harbor + Hudson–Mohawk gap + Erie Canal link) build a stronger historical defense than citing only 'New York had a big harbor'?",
      choices: [
        "Rival ports had good harbors too; only the gap and canal explain why interior trade flowed here",
        "Natural harbor depth played almost no role in accommodating large 1800s Atlantic cargo ships",
        "Philadelphia and Boston were landlocked inland towns far removed from Atlantic trade routes",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each piece of New York City evidence to the geographic concept it contributes to the historical argument.",
      pairs: [
        ["Deep, sheltered, ice-free Upper New York Bay", "Favorable physical harbor site"],
        ["Low Hudson–Mohawk gap piercing the Appalachians", "Natural terrain corridor"],
        ["1825 Erie Canal cutting freight cost from $100 to $10/ton", "Human-engineered hinterland link"],
        ["Midwest grain flowing from Lake Erie straight to Manhattan ships", "Connected continental trade network"],
      ],
    },
    check: {
      prompt: "A student writes: 'Constantinople (Istanbul) prospered for over a millennium because its emperors were clever.' Which revision strengthens that historical claim with three concrete geographic facts?",
      choices: [
        "Constantinople prospered mainly because regional merchants favored gold coins stamped in bronze",
        "It controlled the Bosphorus sea strait, bridged Europe–Asia land routes, and held a safe harbor",
        "It thrived because vast waterless deserts shielded it completely from maritime shipping traffic",
      ],
      correct: 1,
    },
    reteach:
      "Build any map-backed historical argument with the Three-Anchor Checklist: Anchor 1 = Local Site (harbor depth, defensible peninsula, fertile river silt, fresh water); Anchor 2 = Surrounding Situation/Corridor (strait, mountain pass, navigable river, monsoon winds); Anchor 3 = Connected Network/Resource (which distant markets, hinterlands, or trade goods flowed into that spot). Linking all three anchors explicitly to the historical outcome proves WHY that exact place thrived or struggled.",
    transfer: {
      setting: "World-history museum cartography wall",
      prompt: "An exhibit asks why medieval Timbuktu became a famed West African center of trade and scholarship. Map evidence shows: (1) proximity to the northern bend of the navigable Niger River for boat transport and food supply, (2) position right on the ecological transition zone where West African savanna gold/kola met Sahara desert salt caravans, and (3) location linking major Trans-Saharan oasis trails northward to Mediterranean markets. Which statement defends the claim using all three geographic facts?",
      choices: [
        "Timbuktu grew wealthy mainly because deep ocean freighters sailed up into the central Sahara",
        "Timbuktu lacked navigable water or caravan roads, relying strictly on high mountain passes",
        "Niger River food/boats, savanna–desert gold/salt exchange, and oasis trails north built its hub",
      ],
      correct: 2,
    },
    show: {
      prompt: "Defend the historical claim: 'Chicago grew from a tiny 1830 outpost into the Midwest's dominant rail and trade hub by 1890.' Choose the argument supported by three linked geographic facts.",
      choices: [
        "Lake Michigan port access, a low canal portage to the Mississippi, and flat plains funneling railroads",
        "Dense coastal rainforests, steep Atlantic tidal bays, and volcanic peaks blocking northern train routes",
        "Early city surveyors selected a memorable name on an otherwise isolated prairie lacking water routes",
      ],
      correct: 0,
      rubric: {
        what: "supporting a historical argument about a place with at least three linked geographic facts",
        notYet: "Makes a historical claim without citing specific landforms, waterways, corridors, or trade networks.",
        partly: "Supports the historical claim with one or two accurate geographic facts, needing a cue to integrate a third linked spatial fact.",
        yes: "Defends the historical argument convincingly by weaving together at least three accurate, interconnected geographic facts tied to site and situation.",
      },
    },
  },

  "aivo.geography.8.assess-technology-limits": {
    materials: "water-technology trade-off cards, energy-and-cost comparison tables, and arid-region case briefs",
    stimulus:
      "Water Technology Assessment Table (Coastal Arid Region — 300,000 Residents, 240 mm/yr Rain)\n• Technology 1 — Reverse-Osmosis Seawater Desalination Plant: Loosens dependence on scarce rainfall and fluctuating rivers by turning ocean water into steady drinking water 24/7. Trade-offs: High electricity demand (~3.5–4.0 kWh per 1,000 liters), steep cost (~$2,000/acre-foot vs. ~$600 for local surface water), and concentrated salty brine discharge that can stress nearshore seafloor organisms unless carefully diffused.\n• Technology 2 — Pressurized Subsurface Drip Irrigation (Agriculture): Delivers slow drops directly to crop roots, cutting evaporative water waste by 40–60% compared to open flood furrows. Trade-offs: High upfront tubing/pump/filter cost, plastic line replacement and clogging maintenance, and risk of 'rebound'—farmers using saved water to plant extra dryland acres instead of letting aquifers recover.",
    teach:
      "Human technology can loosen natural environmental limits, yet it never erases physics or cost—every engineering fix introduces new trade-offs. Reverse-osmosis desalination lets dry coastal cities like Carlsbad or Ashkelon create drought-proof drinking water from the sea, yet it demands heavy electricity, higher utility bills ($2,000/acre-foot), and careful disposal of hypersaline brine to protect marine habitats. Pressurized drip irrigation dramatically lowers farm evaporation by 40–60%, yet demands capital for tubing and filters and can backfire if farms expand irrigated acreage instead of conserving groundwater. Smart geographic assessment weighs both what limit loosens AND what the community must pay or manage.",
    guided: {
      prompt: "Using the Water Technology Assessment Table, which summary accurately states how seawater desalination loosens a natural limit AND identifies its main costs?",
      choices: [
        "Supplies drought-proof water from the sea, trading off high energy, ~$2,000/ac-ft cost, and brine",
        "Removes ocean salt naturally while generating surplus renewable electricity for nearby coastal grids",
        "Operates chiefly in landlocked mountain basins at lower energy cost than surface river reservoirs",
      ],
      correct: 0,
      hint: "Pair the natural constraint desalination loosens with the energy, financial, and marine trade-offs in Technology 1.",
    },
    practice: {
      prompt: "In Technology 2 (Subsurface Drip Irrigation), what is the 'rebound effect' risk that water managers must guard against when subsidizing drip lines?",
      choices: [
        "Buried drip tubing freezes and splits during scorching desert summer afternoons",
        "Farms may expand irrigated acres with saved water, keeping total aquifer pumping high",
        "Pressurized emitter lines convert fresh groundwater directly into salty marine brine",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each detail from the Water Technology Assessment Table as either a natural limit loosened or a cost/trade-off created.",
      pairs: [
        ["Steady drinking water independent of multi-year droughts", "Limit loosened by desalination"],
        ["~3.5–4.0 kWh electricity per 1,000 L and brine management", "Trade-off of desalination"],
        ["Cutting agricultural evaporation losses by 40–60%", "Limit loosened by drip irrigation"],
        ["Upfront filter/tubing expense and potential acreage rebound", "Trade-off of drip irrigation"],
      ],
    },
    check: {
      prompt: "A landlocked agricultural town 500 km inland from any ocean considers copying a coastal city's seawater desalination plant instead of pairing drip irrigation with leak repairs. Why does geographic assessment favor drip irrigation and leak repair here?",
      choices: [
        "Reverse-osmosis membranes stop filtering salt whenever inland summer temperatures climb",
        "Subsurface drip tubing generates new groundwater aquifers automatically beneath dry valleys",
        "Pumping ocean water 500 km uphill costs far too much energy; drip and leak fixes save local supply",
      ],
      correct: 2,
    },
    reteach:
      "Assess any geographic technology with the Gain-Pay-Watch ledger. Column 1 GAIN: Which specific natural limit (aridity, drought timing, soil moisture loss) does the tool loosen? Column 2 PAY: What money, electricity, infrastructure, or maintenance must the community supply continuously? Column 3 WATCH: What unintended ecological or behavioral side effect—like hypersaline brine plumes or irrigation rebound—must policies regulate? Balancing all three columns produces realistic engineering geography.",
    transfer: {
      setting: "Regional water-district capital plan",
      prompt: "A coastal California water district faces severe multi-year droughts. Compare two options: (A) Wastewater Recycling (purifying treated municipal wastewater to drinking standards at ~$1,100/acre-foot and half the electricity of ocean desalination, with no ocean brine discharge, though requiring public-trust education); (B) New Ocean Desalination (~$2,100/acre-foot, high energy, brine diffuser needed). Which assessment captures the trade-offs fairly?",
      choices: [
        "Recycling costs half the energy/money with no brine (needing public trust); desalination costs more",
        "Both plants consume identical electricity and release identical concentrated ocean brine plumes",
        "Ocean desalination costs less than wastewater recycling because saltwater filters at lower pressure",
      ],
      correct: 0,
    },
    show: {
      prompt: "A semi-arid farming valley deploys solar-powered deep electric tube-wells to replace hand-dug shallow wells, allowing winter vegetable harvests year-round and raising household incomes. Five years later, groundwater tables have dropped 18 meters and shallow drinking wells are running dry. Which judgment best assesses this technology?",
      choices: [
        "Solar tube-wells solved local aridity permanently with zero unintended long-term side effects",
        "Solar pumps loosened seasonal and fuel limits, yet low-cost pumping sped aquifer depletion",
        "Shallow hand-dug wells caused the 18-meter drop because rooftop solar panels block rainfall",
      ],
      correct: 1,
      rubric: {
        what: "assessing how a water technology loosens a natural environmental limit and evaluating its financial, energy, or ecological trade-offs",
        notYet: "Praises or rejects a water technology unconditionally without identifying both the natural limit loosened and concrete trade-offs.",
        partly: "Explains either the benefit of the water technology or one cost accurately, needing a prompt to balance both sides together.",
        yes: "Evaluates clearly how a water technology loosens a local natural limit while identifying realistic cost, energy, ecological, or rebound trade-offs.",
      },
    },
  },

  "aivo.geography.8.build-thematic-map": {
    materials: "blank district basemaps, tactile pattern swatches, graduated-circle templates, and local data tables",
    stimulus:
      "Neighborhood Park Canopy Data Table (City Parks Department)\n• Park A: 420 trees | 10 acres → 42 trees/acre\n• Park B: 180 trees | 20 acres → 9 trees/acre\n• Park C: 95 trees | 5 acres → 19 trees/acre\n• Park D: 310 trees | 10 acres → 31 trees/acre\n• Park E: 50 trees | 10 acres → 5 trees/acre\n• Park F: 260 trees | 10 acres → 26 trees/acre\n• Cartographic Rule: Choropleth shading fits normalized rates (like trees per acre); proportional/graduated circles fit raw totals (like total tree count). Class breaks must never overlap or leave gaps.",
    teach:
      "Turning a raw table into a clear thematic map—or an accessible tactile graphic—requires two crucial cartographic decisions: picking the right symbol type and setting clean class breaks. First, match symbol to data: never shade whole polygons on a choropleth map using raw counts (Park B's 180 trees look denser than Park C's 95 trees, even though Park B is four times larger and has less than half Park C's density!). Use choropleth shading (or raised tactile textures: smooth, dotted, hatched) for normalized rates like trees per acre, and graduated circles for raw tree counts. Second, design contiguous, non-overlapping class breaks—such as 0–15, 16–30, and 31–45 trees/acre—so every park lands cleanly in one unambiguous class.",
    guided: {
      prompt: "Using the Neighborhood Park Canopy Data Table, which map type and class-break scheme properly maps tree DENSITY (trees per acre) across Parks A through F?",
      choices: [
        "Choropleth shading raw total tree counts with overlapping bins (0–20, 20–30, 30–50)",
        "Choropleth (or tactile) map of trees/acre using clean bins: 0–15, 16–30, and 31–45",
        "Unordered rainbow hues assigned alphabetically by park name without numeric breaks",
      ],
      correct: 1,
      hint: "Verify that rates (trees/acre) use choropleth shading and that no value sits on a repeated endpoint across two bins.",
    },
    practice: {
      prompt: "Suppose a student wants to map RAW total tree counts (50 up to 420 trees) instead of trees per acre. Which symbol choice best respects cartographic standards?",
      choices: [
        "Solid choropleth shading so the largest-acreage parks dominate visually regardless of density",
        "Distinct animal icons placed randomly inside each park polygon without numeric legend scaling",
        "Graduated circles scaled to total tree count, keeping raw counts separate from park land area",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each mapping choice to the design principle it satisfies or violates.",
      pairs: [
        ["Shading polygons by trees per acre (normalized rate)", "Appropriate choropleth design"],
        ["Scaling circle areas to total tree count (50–420)", "Appropriate proportional-symbol design"],
        ["Legend intervals 0–15, 16–30, 31–45", "Contiguous, non-overlapping class breaks"],
        ["Using three distinct raised patterns (blank, dots, dense lines)", "Accessible tactile thematic encoding"],
      ],
    },
    check: {
      prompt: "A draft map legend uses these three intervals for trees/acre: '0–10', '10–25', and '30–45'. What two structural errors break this class-break design?",
      choices: [
        "10 overlaps across two bins AND values 26–29 (such as Park F at 26) fall in a gap",
        "Three thematic classes are too few to display any six-park dataset on a county map",
        "The numeric intervals run low-to-high rather than grouping alternating parks randomly",
      ],
      correct: 0,
    },
    reteach:
      "Follow a four-step Map Builder's Checklist whenever turning a table into a thematic or tactile map: (1) Rate or Raw? Rate/percentage → shaded polygons (choropleth); Raw total → scaled dots or circles. (2) Span the Data: check your minimum and maximum values (here 5 to 42) so nothing spills outside. (3) Clean Cut Lines: make 3–5 non-overlapping, gap-free intervals (e.g., 0–15, 16–30, 31–45). (4) Ordered Visual/Tactile Ramp: move smoothly from light to dark shade—or sparse to dense raised texture—so readers grasp low-to-high instantly.",
    transfer: {
      setting: "Accessible transit-equity tactile exhibit",
      prompt: "Students build a tactile thematic map showing percent of households without a car across 6 neighborhoods: 4%, 11%, 19%, 27%, 38%, 44%. Which symbol and class design makes the tactile graphic clearest for both sighted and blind readers?",
      choices: [
        "Shade raw household counts using identical smooth plastic textures across all six tracts",
        "Pair high-contrast shades with 3 raised textures for 0–15%, 16–30%, and 31–45% plus Braille",
        "Use seven overlapping bins capping at 35% so the 38% and 44% tracts stay unshaded",
      ],
      correct: 1,
    },
    show: {
      prompt: "A table lists bike-rack capacity per 100 students at five middle schools: School 1 = 6, School 2 = 14, School 3 = 22, School 4 = 28, School 5 = 37. Which thematic-map blueprint chooses the right symbol method, class breaks, and visual progression?",
      choices: [
        "Assign green, purple, yellow, orange, and gray to overlapping classes 0–15, 15–25, and 25–30",
        "Place identical small point symbols on every school so capacity differences stay visually flat",
        "Use a single-hue light-to-dark ramp (or tactile textures) across clean bins 0–15, 16–30, 31–45",
      ],
      correct: 2,
      rubric: {
        what: "building a thematic map or tactile graphic from a data table with fitting symbols and clean class breaks",
        notYet: "Creates overlapping or gapped class intervals, maps raw totals misleadingly on choropleths, or picks unordered colors.",
        partly: "Chooses an appropriate symbol type or ordered ramp accurately, needing a check to fix class-break overlaps or gaps.",
        yes: "Selects symbols matching rate vs. count data, constructs contiguous non-overlapping class breaks covering the full range, and uses an ordered visual or tactile ramp.",
      },
    },
  },

  "aivo.geography.8.combine-two-layers": {
    materials: "transparent GIS layer overlays, two-variable district grids, and spatial intersection tables",
    stimulus:
      "Two-Layer GIS Overlay Table — Siting Mobile Solar Water-Purification Units\n• Siting Criteria (BOTH layers must hold): Layer 1 Annual Rainfall < 250 mm (arid need) AND Layer 2 Population Density > 150 people/km² (sufficient community reach)\n• Zone 1 (Coastal Basin): Rainfall = 180 mm | Density = 340 people/km²\n• Zone 2 (Highland Valley): Rainfall = 920 mm | Density = 410 people/km²\n• Zone 3 (Interior Dune): Rainfall = 95 mm | Density = 12 people/km²\n• Zone 4 (Delta Marsh): Rainfall = 1,450 mm | Density = 620 people/km²\n• Zone 5 (Steppe Corridor): Rainfall = 210 mm | Density = 185 people/km²",
    teach:
      "Geographic Information Systems (GIS) solve real-world 'where' questions by stacking separate thematic layers onto the same spatial grid and finding where conditions overlap. In our mobile water-unit siting table, Layer 1 maps dry areas receiving under 250 mm of annual rain (Zones 1, 3, and 5), while Layer 2 maps populated areas exceeding 150 people per square kilometer (Zones 1, 2, 4, and 5). Looking at only one layer misleads you—Zone 3 is dry yet nearly empty (12/km²), while Zone 4 is crowded yet soaking wet (1,450 mm). Intersecting BOTH layers isolates Zones 1 and 5 as the exact candidate zones meeting both criteria.",
    guided: {
      prompt: "Using the Two-Layer GIS Overlay Table, which zones satisfy BOTH Layer 1 (Rainfall < 250 mm) and Layer 2 (Density > 150 people/km²)?",
      choices: [
        "Zones 2 and 4, because both hold population densities exceeding 400 people/km²",
        "Zone 3 alone, because 95 mm represents the lowest annual rainfall on the chart",
        "Zones 1 (180 mm, 340/km²) and 5 (210 mm, 185/km²), passing both thresholds",
      ],
      correct: 2,
      hint: "Check each zone row against BOTH cutoffs (<250 mm AND >150 people/km²) and keep only rows passing both checks.",
    },
    practice: {
      prompt: "Why does Zone 3 (Interior Dune: 95 mm rain, 12 people/km²) drop out once Layer 2 is stacked on top of Layer 1?",
      choices: [
        "It meets the <250 mm arid cutoff, yet 12 people/km² misses the >150/km² density rule",
        "Its 95 mm annual rainfall total exceeds the 250 mm Layer 1 dry-climate threshold",
        "Interior desert zones cannot be aligned on the same GIS grid as coastal basins",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each zone from the Two-Layer GIS Overlay Table by which siting criteria it meets.",
      pairs: [
        ["Zone 1 (180 mm, 340/km²) and Zone 5 (210 mm, 185/km²)", "Meets BOTH Layer 1 and Layer 2"],
        ["Zone 3 (95 mm, 12/km²)", "Meets Layer 1 (arid) only"],
        ["Zone 2 (920 mm, 410/km²) and Zone 4 (1,450 mm, 620/km²)", "Meets Layer 2 (dense) only"],
        ["Checking where Layer 1 AND Layer 2 polygons intersect", "GIS spatial overlay analysis"],
      ],
    },
    check: {
      prompt: "To overlay a city's flood-zone layer onto its senior-housing layer accurately in GIS, what must both map layers share before you evaluate the overlap?",
      choices: [
        "Identical dark-red polygon shading across every residential neighborhood block",
        "Matching coordinate grids, map scale, and alignment so ground features line up",
        "Equal numbers of senior-housing apartments inside every municipal flood zone",
      ],
      correct: 1,
    },
    reteach:
      "Treat a two-layer GIS question like a two-column checklist beside every district name: Column 1 = Pass Layer A? (Yes/No); Column 2 = Pass Layer B? (Yes/No). Go row by row without skipping. Any row with Yes + No satisfies only half the goal. Only rows earning Yes + Yes appear in the shaded overlap zone on the combined map. Checking each criterion systematically prevents getting distracted by an extreme value on just one layer.",
    transfer: {
      setting: "Utility-scale wind-farm GIS siting",
      prompt: "Energy planners seek sites with Layer 1 Average Wind ≥ 7.5 m/s AND Layer 2 Distance to High-Voltage Grid ≤ 10 km: Parcel A (8.4 m/s, 6 km), Parcel B (9.1 m/s, 38 km), Parcel C (5.2 m/s, 3 km), Parcel D (7.8 m/s, 9 km). Which parcels lie in the qualifying two-layer overlap?",
      choices: [
        "Parcel B alone, because 9.1 m/s leads all four parcels on the Layer 1 wind map",
        "Parcel C alone, because 3 km is the shortest distance to high-voltage grid lines",
        "Parcels A (8.4 m/s, 6 km) and D (7.8 m/s, 9 km), meeting both wind and grid limits",
      ],
      correct: 2,
    },
    show: {
      prompt: "Emergency planners combine two layers to site cooling shelters: Layer 1 (Summer Surface Temp ≥ 100°F) and Layer 2 (Share of Households Without Air Conditioning ≥ 25%). Tract North: 103°F, 12% no-AC; Tract East: 104°F, 34% no-AC; Tract South: 92°F, 31% no-AC; Tract West: 101°F, 29% no-AC. Where should shelters go first based on the two-layer overlap?",
      choices: [
        "Tracts East (104°F, 34%) and West (101°F, 29%), where extreme heat and low AC overlap",
        "Tracts North and South, because each leads one separate GIS layer taken individually",
        "All four tracts equally, because average citywide temperature exceeds 98°F in summer",
      ],
      correct: 0,
      rubric: {
        what: "combining two thematic map layers or matched tables to locate where both spatial criteria overlap",
        notYet: "Relies on a single layer's highest value without verifying whether the chosen place also meets the second layer's threshold.",
        partly: "Checks both layers for one candidate zone accurately, needing a prompt to test every row and identify the complete overlap set.",
        yes: "Evaluates both aligned map layers across all zones accurately and identifies the exact overlap areas meeting both criteria.",
      },
    },
  },

  "aivo.geography.8.compare-climate-controls": {
    materials: "same-latitude station comparison cards, ocean-current maps, and elevation-rain-shadow cross-sections",
    stimulus:
      "Same-Latitude Climate Control Pairs\n• Pair 1 (~53°N Latitude — Ocean Currents & Maritime Air): Dublin, Ireland (coastal, bathed by warm North Atlantic Drift) = Jan avg +5°C, Jul avg 15°C | Goose Bay, Labrador, Canada (coastal, brushed by cold Labrador Current + continental cold air) = Jan avg −18°C, Jul avg 15°C.\n• Pair 2 (~0° Equator — Elevation): Manaus, Brazil (elevation 92 m) = annual avg 27°C | Quito, Ecuador (elevation 2,850 m in the Andes) = annual avg 14°C.\n• Pair 3 (~47°N Latitude — Mountain Rain Shadow): Forks, Washington (west windward slope of Olympic/Cascade coast) = 3,000 mm precip/yr | Yakima, Washington (east leeward side of Cascades) = 210 mm precip/yr.",
    teach:
      "Latitude controls how much direct sunlight a place receives, yet two cities on the exact same parallel can experience drastically different climates because four other climate controls reshape temperature and rainfall: elevation, ocean currents, distance to the sea (continentality), and mountain rain shadows. At ~53°N, Dublin stays a mild +5°C in January thanks to the warm North Atlantic Drift, while Goose Bay freezes at −18°C beside the cold Labrador Current. Right on the Equator, Quito averages a cool 14°C because climbing 2,850 meters drops air temperature sharply (~6.5°C per 1,000 meters). At 47°N, moist Pacific air dumps rain on windward Forks (3,000 mm) before sinking dry over leeward Yakima (210 mm).",
    guided: {
      prompt: "Using Pair 1 in the Same-Latitude Climate Control table, why does Dublin average +5°C in January while Goose Bay at the exact same 53°N latitude plunges to −18°C?",
      choices: [
        "Warm North Atlantic Drift currents moderate Dublin; the cold Labrador Current chills Goose Bay",
        "Goose Bay sits twenty degrees farther north toward the Arctic Circle than Dublin in winter",
        "Dublin absorbs direct overhead winter sunlight while Goose Bay receives polar dark skies",
      ],
      correct: 0,
      hint: "Compare the ocean currents and prevailing wind influences listed for Dublin versus Goose Bay at ~53°N.",
    },
    practice: {
      prompt: "In Pair 2 (0° Equator), both Manaus and Quito receive intense overhead equatorial sunlight all year. What physical climate control explains Quito's 13°C cooler annual average (14°C vs. 27°C)?",
      choices: [
        "Cold Antarctic surface currents drift inland past Quito's mountain plateau every month",
        "Quito sits at 2,850 m elevation where thinner high-altitude air cools sharply vs. 92 m Manaus",
        "Manaus sits much closer to the Tropic of Capricorn where solar angles remain higher",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each same-latitude climate contrast to the physical climate control primarily responsible for it.",
      pairs: [
        ["Dublin (+5°C Jan) vs. Goose Bay (−18°C Jan) at 53°N", "Warm vs. cold ocean currents and maritime air"],
        ["Quito (14°C avg) vs. Manaus (27°C avg) at 0°", "Elevation (altitude cooling)"],
        ["Forks, WA (3,000 mm) vs. Yakima, WA (210 mm) at 47°N", "Mountain rain shadow (orographic barrier)"],
        ["Coastal San Francisco (narrow 7°C seasonal swing) vs. inland St. Louis (27°C swing) at 38°N", "Distance from the ocean (continentality)"],
      ],
    },
    check: {
      prompt: "Why does inland St. Louis, Missouri (38°N) swing from −1°C in January to 26°C in July (a 27°C range), whereas coastal San Francisco, California (also 38°N) swings only from 11°C to 18°C (a 7°C range)?",
      choices: [
        "St. Louis sits atop a 4,000-meter mountain plateau far above coastal sea-level pressure",
        "San Francisco shifts closer to the Equator during winter as Pacific winds swing south",
        "Ocean water heats and cools far more slowly than land, buffering San Francisco's seasons",
      ],
      correct: 2,
    },
    reteach:
      "When two stations share the SAME latitude, cross Latitude off your suspect list immediately—they get the same sun angle! Now inspect the four remaining climate controls using the acronym L-E-O-D-M (already checked Latitude → check Elevation, Ocean Currents, Distance to Sea, and Mountain Barriers). Higher altitude cools air (~6.5°C per km); warm currents warm coastal winters while cold currents chill and dry coasts; oceans buffer yearly swings while deep continents swing wildly; mountains soak their windward side and cast dry rain shadows downwind.",
    transfer: {
      setting: "South American coastal ecology study",
      prompt: "Lima, Peru (12°S, Pacific coast) averages a cool 19°C and receives under 15 mm of rain per year, whereas Salvador, Brazil (also 12°S, Atlantic coast) averages a warm 26°C with over 2,000 mm of rain. What climate control drives this dramatic same-latitude contrast?",
      choices: [
        "Cold Peru Current chills and dries Lima's coast; warm Brazil Current feeds Salvador's rain",
        "Lima sits 4,500 meters higher above sea level than coastal towns along Brazil's Atlantic rim",
        "Salvador lies deep inside the South American interior far away from any ocean current",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare two cities at 40°N: Denver, Colorado (1,609 m elevation, 1,500 km inland behind the Rockies: Jan −1°C, Jul 23°C, 390 mm precip) and Eureka, California (13 m elevation, Pacific coast: Jan 9°C, Jul 14°C, 1,020 mm precip). Which explanation accurately links their differences to specific climate controls?",
      choices: [
        "Eureka is cooler in summer and wetter mainly because it lies twenty degrees nearer the pole",
        "Ocean proximity buffers wet Eureka; altitude, inland distance, and rain shadow shape dry Denver",
        "Both stations share matching weather patterns because all 40°N cities receive equal sunlight",
      ],
      correct: 1,
      rubric: {
        what: "explaining why two places at the same latitude have different climates using elevation, ocean currents, distance to sea, or mountain barriers",
        notYet: "Attributes same-latitude climate differences to distance from the Equator or guesses without naming physical climate controls.",
        partly: "Identifies one accurate climate control (such as elevation or ocean proximity), needing a cue to link all observed temperature or moisture differences.",
        yes: "Uses elevation, ocean currents, continentality, or mountain rain shadows accurately to explain temperature and precipitation contrasts along the same latitude.",
      },
    },
  },

  "aivo.geography.8.compare-footprints": {
    materials: "ecological-footprint breakdown charts (global hectares), component gap tables, and lifestyle profiles",
    stimulus:
      "Ecological Footprint Component Table (Global Hectares per Person — gha/person)\n• Profile A (Auto-Dependent Suburban High-Consumption Lifestyle): Carbon/Energy = 4.6 gha | Food/Cropland = 1.6 gha | Grazing & Forest Products = 1.2 gha | Built-Up Land = 0.6 gha → Total = 8.0 gha\n• Profile B (Compact Rail-Urban Moderate-Consumption Lifestyle): Carbon/Energy = 1.3 gha | Food/Cropland = 1.0 gha | Grazing & Forest Products = 0.6 gha | Built-Up Land = 0.3 gha → Total = 3.2 gha\n• Reference Benchmark: Earth's average renewable biocapacity ≈ 1.6 gha per person globally.",
    teach:
      "An ecological footprint measures how much productive land and sea area—expressed in global hectares (gha)—is needed to supply a person's energy, food, fiber, and built space and absorb their carbon emissions. Comparing Profile A (8.0 gha) and Profile B (3.2 gha) on identical components reveals a total gap of 4.8 gha per person. Subtracting component by component pinpoints the biggest driver: Carbon/Energy accounts for 3.3 gha of that gap (4.6 minus 1.3)—more than two-thirds of the entire difference—while Food (0.6 gha), Grazing/Forest (0.6 gha), and Built Land (0.3 gha) play smaller roles. Pinpointing the single largest driver directs conservation efforts where they move the needle most.",
    guided: {
      prompt: "Using the Ecological Footprint Component Table, what is the total footprint gap between Profile A and Profile B, and which single component drives the largest share of that gap?",
      choices: [
        "Total gap = 2.0 gha; Built-Up Land (0.3 gha) accounts for the single largest share",
        "Total gap = 4.8 gha; Carbon/Energy drives 3.3 gha (~69% of the total difference)",
        "Total gap = 11.2 gha; Food/Cropland accounts for nearly 90% of the total difference",
      ],
      correct: 1,
      hint: "Subtract Profile B from Profile A in each row (4.6−1.3, 1.6−1.0, 1.2−0.6, 0.6−0.3) and compare the four differences.",
    },
    practice: {
      prompt: "Based on the Footprint Table's component breakdown, which policy shift would shrink Profile A's 8.0 gha footprint the most dramatically?",
      choices: [
        "Narrowing residential sidewalks by 0.1 gha while leaving daily driving and fossil heating unchanged",
        "Expanding curbside office-paper recycling programs while leaving electricity generation unchanged",
        "Shifting power, heating, and commutes to clean energy and transit to cut the 4.6 gha Carbon bar",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each component gap between Profile A (8.0 gha) and Profile B (3.2 gha) to its exact numerical size and role.",
      pairs: [
        ["Carbon/Energy (4.6 vs. 1.3 gha)", "Largest driver (+3.3 gha gap)"],
        ["Food/Cropland (1.6 vs. 1.0 gha)", "Moderate secondary gap (+0.6 gha)"],
        ["Grazing & Forest (1.2 vs. 0.6 gha)", "Moderate secondary gap (+0.6 gha)"],
        ["Built-Up Land (0.6 vs. 0.3 gha)", "Smallest component gap (+0.3 gha)"],
      ],
    },
    check: {
      prompt: "Notice that even Profile B's much lower 3.2 gha footprint sits at twice Earth's 1.6 gha average biocapacity per person. What does that benchmark tell geographers?",
      choices: [
        "Even compact cities need cleaner grids and lower-waste food systems to live within biocapacity",
        "Profile B actually consumes more total resources per resident than Profile A's 8.0 gha lifestyle",
        "Global biocapacity doubles automatically whenever metropolitan commuters shift to passenger rail",
      ],
      correct: 0,
    },
    reteach:
      "Never judge a footprint chart by eyeballs alone—run a Row-by-Row Subtraction Table! List every shared category (Carbon/Energy, Food, Forest/Grazing, Built Land), subtract Country B from Country A in every row, and check that your row gaps add up to the total gap (here 3.3 + 0.6 + 0.6 + 0.3 = 4.8 gha). Circle the single tallest gap number—that is your biggest driver. Comparing matched units keeps every lifestyle or country evaluation fair and transparent.",
    transfer: {
      setting: "School-district sustainability audit",
      prompt: "Two middle schools calculate annual per-student resource footprints (metric tons CO₂e/student): School North totals 3.6 t (Building Heating/Electric = 2.1, Bus/Car Commutes = 1.0, Cafeteria Food = 0.4, Paper/Supplies = 0.1). School South totals 1.8 t (Building Heating/Electric = 0.6 via solar + heat pumps, Bus/Car Commutes = 0.8, Cafeteria Food = 0.3, Paper/Supplies = 0.1). What is the single largest driver of the 1.8 t gap?",
      choices: [
        "Paper and classroom supplies, accounting for 1.5 t of the difference between both schools",
        "Building Heating and Electric, accounting for 1.5 t (83%) of the entire 1.8 t school gap",
        "Cafeteria Food alone, accounting for 1.2 t because School North serves five hot lunches weekly",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare Country X (Total = 6.5 gha: Carbon 3.8, Cropland/Food 1.2, Grazing/Meat 0.9, Forest 0.4, Built 0.2) with Country Y (Total = 2.1 gha: Carbon 0.7, Cropland/Food 0.7, Grazing/Meat 0.3, Forest 0.3, Built 0.1). Which analysis computes the gap accurately and names the biggest driver?",
      choices: [
        "Total gap = 2.0 gha; Forest use (0.1 gha gap) accounts for the largest single component share",
        "Total gap = 8.6 gha; Built-Up Land explains almost the entire difference between X and Y",
        "Total gap = 4.4 gha; Carbon/Energy (3.1 gha gap, ~70%) is by far the single largest driver",
      ],
      correct: 2,
      rubric: {
        what: "comparing resource footprints of two lifestyles or countries on matched components and identifying the biggest driver of the gap",
        notYet: "Cites overall totals without comparing matching components or misidentifies a minor component as the primary driver.",
        partly: "Computes the total footprint gap correctly, needing a prompt to subtract individual components and name the biggest single driver.",
        yes: "Compares footprints across identical components accurately, calculates component gaps cleanly, and pinpoints the largest driver with numerical proof.",
      },
    },
  },

  "aivo.geography.8.compare-territory-views": {
    materials: "side-by-side territorial overlay maps, jurisdiction vs. watershed diagrams, and perspective comparison tables",
    stimulus:
      "Competing Territory Maps — The Columbia River Basin (Pacific Northwest)\n• Map View A — State & National Political Map: Divides the region along straight geometric survey lines and river channels into one Canadian province (British Columbia) and parts of seven U.S. states (Washington, Oregon, Idaho, Montana, Wyoming, Nevada, Utah), emphasizing separate tax, highway, and legal jurisdictions.\n• Map View B — Indigenous Ancestral & Watershed Basin Map: Traces the continuous natural drainage divide of the entire Columbia–Snake watershed as one ecological unit, highlighting ancestral homelands and treaty-protected salmon fishing stations (such as Celilo Falls and tributary spawning creeks) of Yakama, Nez Perce, Umatilla, Warm Springs, and Colville peoples—territories that cross modern state lines.",
    teach:
      "Maps are never neutral mirrors—every map draws boundaries around what its maker wants to organize, govern, or protect. Laying two maps of the exact same Columbia River Basin side by side makes that clear. Map View A (political jurisdictions) slices the basin across British Columbia and seven U.S. states to show where state laws, courts, and budgets begin and end. Map View B (watershed and ancestral homeland map) erases straight state lines to show one connected river ecosystem and treaty-recognized tribal fishing homelands stretching seamlessly across modern borders. Comparing what each map includes and omits helps geographers navigate real-world water, treaty, and border debates.",
    guided: {
      prompt: "Comparing Map View A and Map View B in the Columbia River Basin brief, what major features become visible when switching from the State Political Map to the Indigenous Ancestral & Watershed Map?",
      choices: [
        "Straight county tax zones and interstate highway corridors replace natural river channels",
        "British Columbia drops off the watershed map because drainage divides stop at border lines",
        "One connected river basin and cross-border tribal fishing homelands come into sharp focus",
      ],
      correct: 2,
      hint: "Contrast what Map View B highlights and connects against what Map View A divides along straight political borders.",
    },
    practice: {
      prompt: "Why can relying SOLELY on Map View A (state political lines) create coordination blind spots when managing migratory salmon or flood reservoirs across the Columbia Basin?",
      choices: [
        "Water and salmon cross Canadian and seven state lines, linking upstream dams to downstream sites",
        "State political maps prohibit fishery biologists from surveying migrating salmon inside rivers",
        "Straight survey borders physically slow spring snowmelt from reaching lower Columbia tributaries",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each mapped element into whether it is foregrounded by Map View A (Political Jurisdiction) or Map View B (Watershed & Ancestral Homeland).",
      pairs: [
        ["Straight geometric lines separating Washington, Oregon, and Idaho", "Political jurisdiction map (View A)"],
        ["Continuous drainage divide linking mountain headwaters to river mouth", "Watershed & ancestral map (View B)"],
        ["Treaty-protected salmon fishing stations crossing state lines", "Watershed & ancestral map (View B)"],
        ["Separate provincial and state taxation and highway authorities", "Political jurisdiction map (View A)"],
      ],
    },
    check: {
      prompt: "When two groups present different maps of the same coastal sea—one country showing its 200-nautical-mile Exclusive Economic Zone from its mainland, and an island neighbor showing historic local fishing grounds overlapping the same reef—what is a geographer's first analytical step?",
      choices: [
        "Discard both charts completely because overlapping marine claims invalidate all map legends",
        "Align both maps on one shared grid to identify agreed areas, overlap zones, and cited evidence",
        "Accept whichever chart uses bolder boundary ink as the legally binding maritime border",
      ],
      correct: 1,
    },
    reteach:
      "Use the Switch-the-Lens table whenever two groups define the same territory differently. Row 1: Who drew Map 1, and what borders/places does it include? Row 2: Who drew Map 2, and what borders/places does it include? Row 3: What overlaps, and what gets split or left out when you toggle from Map 1 to Map 2? Staying factual and descriptive—naming exactly what changes on the map rather than dismissing either perspective—lets you explain territorial disputes with precision.",
    transfer: {
      setting: "Metropolitan regional planning commission",
      prompt: "In the greater Chicago area, a County Tax Map divides Cook, DuPage, Lake, and Will Counties into separate municipal budgets, whereas a Regional Commuter-Rail & Airshed Map merges parts of Illinois, northwestern Indiana, and southeastern Wisconsin into one tri-state zone. What changes when planners switch from the County Tax Map to the Regional Airshed Map?",
      choices: [
        "Lake Michigan disappears from the regional map because airshed zones cover dry land only",
        "Suburban Illinois towns transfer tax authority automatically out of Cook County into Indiana",
        "Cross-border rail commutes and air drift across three states appear as one connected system",
      ],
      correct: 2,
    },
    show: {
      prompt: "Two maps show the Great Lakes region: Map 1 draws the international U.S.–Canada border running down the center of Lakes Superior, Huron, Erie, and Ontario; Map 2 maps the historic Haudenosaunee (Iroquois) and Anishinaabe homeland networks and unified Great Lakes freshwater watershed across both shores. Which comparison accurately explains what each map defines and what shifts between viewpoints?",
      choices: [
        "Map 1 divides four lakes by national border; Map 2 unites Indigenous homelands and one basin",
        "Map 1 and Map 2 trace identical boundaries because modern borders follow ancestral watersheds",
        "Map 2 omits Lake Superior and Lake Erie completely because water bodies never appear on basin maps",
      ],
      correct: 0,
      rubric: {
        what: "comparing how two groups define the same territory differently and specifying what each map includes or omits",
        notYet: "Describes only one group's territorial map or treats competing boundaries as simple drawing mistakes.",
        partly: "Describes both territorial definitions accurately, needing a prompt to highlight specifically what changes or overlaps when switching viewpoints.",
        yes: "Compares two competing territorial definitions objectively on a shared frame, specifying what each includes, excludes, and reveals.",
      },
    },
  },

  "aivo.geography.8.critique-map-choices": {
    materials: "paired misleading-vs-revised choropleth cards, legend audit sheets, and map-framing strips",
    stimulus:
      "Cartographic Critique Exhibit — Two Maps of the Same State Recycling Data\n• Raw County Recycling Rates (% of Waste Recycled): 18%, 21%, 24%, 25%, 27%, 29%, 31%, 33%, 35%, 52%.\n• Misleading Draft Map Choices:\n  1. Skewed Class Breaks: Bin 1 = 0%–24% (pale yellow), Bin 2 = 25%–26% (orange), Bin 3 = 27%–60% (deep red) — making 8 of 10 counties look wildly extreme or hiding the huge gap between 27% and 52%.\n  2. Unordered Rainbow Palette: Uses bright red for 27%–60%, neon green for 25%–26%, and dark purple for 0%–24%, breaking visual low-to-high intuition.\n  3. Cropped Inset: Crops out the rural northern counties (18%, 21%) to claim 'the entire state recycles over 24%.'",
    teach:
      "Even when every number in a table is 100% true, a mapmaker's design choices—class breaks, color schemes, normalization, and framing/cropping—can twist the visual story dramatically. Inspect the Misleading Draft Recycling Map: skewed class breaks lump 27% and 52% into the exact same dark tier while isolating a tiny 1-point sliver (25%–26%); a jumbled rainbow color palette scrambles readers' sense of low vs. high; and cropping off the two lowest northern counties manufactures a false headline. Critiquing a map means identifying the exact design flaw and proposing one concrete fix—such as balanced intervals, a single sequential light-to-dark color ramp, and an uncropped state frame.",
    guided: {
      prompt: "In the Cartographic Critique Exhibit, how do the skewed class breaks (0–24%, 25–26%, 27–60%) distort the state recycling pattern, and what fix corrects it?",
      choices: [
        "They bury 27%–52% in one bin while pinching 25–26%; fix with balanced 10-point intervals",
        "They mislabel northern counties so 18% appears numerically larger than 52% in the table",
        "They leave every county unshaded; fix by removing numeric legends from state recycling maps",
      ],
      correct: 0,
      hint: "Look at how wide Bin 3 (27%–60%) is compared to Bin 2 (25%–26%) and how balanced intervals expose the true distribution.",
    },
    practice: {
      prompt: "Why is cropping the two northern counties (18% and 21%) off the edge of the state map considered a misleading cartographic choice?",
      choices: [
        "Rural northern counties produce zero recyclable materials worth tracking on state charts",
        "Cropping out low values hides regional gaps and falsely implies the whole state tops 24%",
        "Cartographic standards restrict state choropleths to displaying capital counties centrally",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each misleading map-design tactic to the clear cartographic fix that corrects it.",
      pairs: [
        ["Jumbled rainbow colors (purple, neon green, red) for ordered rates", "Switch to a sequential light-to-dark single-hue ramp"],
        ["Skewed bins (0–24%, 25–26%, 27–60%) hiding an outlier", "Replace with balanced equal-interval or natural-break classes"],
        ["Cropping low-performing counties out of the state boundary", "Show the complete full-extent frame with all regions"],
        ["Shading raw total crimes per county on a choropleth map", "Normalize into rates per 100,000 residents before shading"],
      ],
    },
    check: {
      prompt: "A news blog publishes a shaded U.S. county map of 'Total Number of Hospital Visits' where huge-population counties like Los Angeles and Cook County glow dark red while tiny rural counties look pale green, claiming 'cities are ten times unhealthier.' What cartographic flaw creates that illusion?",
      choices: [
        "Rural counties lack highway corridors connecting households to regional medical clinics",
        "Dark red shading prints visually heavier on large coastal counties than inland rectangles",
        "Shading raw counts instead of per-capita rates merely maps population size, not illness rate",
      ],
      correct: 2,
    },
    reteach:
      "Run the Four-Check Map Lie Detector on any thematic map before trusting its headline: (1) Normalization Check—did they shade raw totals instead of per-capita rates? (2) Break Check—are the legend bins stretched weirdly to lump an outlier or split a tie? (3) Color Check—does shade step smoothly from light (low) to dark (high), or jump around confusingly? (4) Frame Check—did they crop off inconvenient neighborhoods or counties? Name the exact flaw and state one direct fix.",
    transfer: {
      setting: "City council housing-report review",
      prompt: "A developer presents a neighborhood transit-access map using bright green for '0–10 minutes walk to rail,' bright yellow for '11–12 minutes,' and dark gray for '13–60 minutes,' while cropping out three outlying working-class districts 45 minutes from rail. Which critique and fix directly address the design?",
      choices: [
        "Flag the 11–12 min break and cropped districts; fix with full extent and equal 10-min bins",
        "Swap green for neon magenta while keeping the three outlying districts cropped off the map",
        "Remove walking-time numbers from the legend so council members judge rail proximity by eye",
      ],
      correct: 0,
    },
    show: {
      prompt: "A campaign flyer shows a shaded district map titled 'Park Funding Crisis' using five classes: $0–$95 (dark crimson), $96–$98 (medium red), $99–$100 (pink), $101–$102 (light blue), $103–$105 (deep blue), even though almost every district spends between $92 and $104 per resident. What design flaw exaggerates the pattern, and what single fix makes the map honest?",
      choices: [
        "The flaw is plotting dollars per resident rather than total park acres; fix by erasing the title",
        "Tiny $1–$2 breaks and red/blue splits inflate minor gaps; fix with wider even bins and one hue",
        "Nothing distorts the data because $95 and $103 represent a dramatic tenfold funding disparity",
      ],
      correct: 1,
      rubric: {
        what: "identifying how map colors, class breaks, normalization, or cropping mislead readers and suggesting one concrete fix",
        notYet: "Calls a map 'confusing' or 'biased' generally without pinpointing the specific color, break, normalization, or cropping flaw and a matching fix.",
        partly: "Spots the misleading design choice accurately, needing a prompt to explain how it skews interpretation or propose a clear cartographic fix.",
        yes: "Pinpoints how specific color ramps, class breaks, raw counts, or cropping distort a map's message and proposes a concrete, workable cartographic fix.",
      },
    },
  },

  "aivo.geography.8.forecast-development-effects": {
    materials: "town baseline land-use maps, proposed site-plan blueprints, and traffic-housing-retail impact grids",
    stimulus:
      "Baseline Town & Development Proposal — Riverview (Population 24,000)\n• Current Baseline: Historic Main Street has 42 locally owned shops and cafés with 2-hour curb parking; Two-lane Route 9 carries 8,500 vehicles/day at free flow; Median two-bedroom rent = $1,350/month (vacancy rate 3%, tight housing market).\n• Proposed Project (North Edge, 4 km from Main St on Route 9): A 450,000-sq-ft Regional Outlet Mall & Big-Box Plaza with 2,200 free parking spaces and 480 projected retail/warehouse jobs (estimated to add 9,200 daily vehicle trips onto Route 9; includes ZERO new apartments).",
    teach:
      "Geographers use baseline community maps to forecast how a major development ripples across traffic, existing shops, and housing BEFORE bulldozers arrive. Compare Riverview's proposal against its baseline across three linked systems. First, Traffic: adding 9,200 daily trips onto two-lane Route 9 more than doubles volume (8,500 → 17,700 vehicles/day), forecasting severe congestion and turn-lane backups. Second, Local Shops: 450,000 square feet of big-box stores with 2,200 free parking spaces 4 km away threatens to pull shoppers off historic Main Street, risking empty storefronts unless Main Street pivots to dining and specialty goods. Third, Housing: adding 480 worker jobs with zero new apartments in a tight 3% vacancy market forecasts rising rents and longer worker commutes.",
    guided: {
      prompt: "Comparing Riverview's baseline to the proposed North Edge mall, which pair of forecasted effects is most strongly supported by the data?",
      choices: [
        "Route 9 traffic drops by half overnight, while Main Street apartment rents fall below $800",
        "Route 9 traffic more than doubles (17,700/day), AND 480 new jobs push 3%-vacancy rents up",
        "Historic Main Street widens automatically into four lanes to match 2,200 new parking spots",
      ],
      correct: 1,
      hint: "Compare the proposed 9,200 new trips against Route 9's baseline 8,500, and compare 480 new jobs against the 3% housing vacancy rate.",
    },
    practice: {
      prompt: "Why do urban geographers forecast a likely drop in foot traffic for basic-goods retailers on Riverview's Main Street after the North Edge Outlet Mall opens?",
      choices: [
        "Historic Main Street sits 400 kilometers outside Riverview's primary retail trade zone",
        "Municipal zoning rules prohibit big-box outlet plazas from selling everyday basic goods",
        "Large chains with 2,200 free spaces 4 km away draw convenience shoppers off Main Street",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each feature of the Riverview Outlet Mall proposal to the specific baseline community impact it forecasts.",
      pairs: [
        ["+9,200 vehicle trips onto a two-lane road carrying 8,500/day", "Severe peak traffic congestion and intersection delays"],
        ["450,000 sq ft of big-box retail with 2,200 free parking stalls", "Customer diversion and vacancy risk for Main Street shops"],
        ["+480 retail/warehouse jobs with zero new housing units", "Tighter housing competition and upward rent pressure"],
        ["Large new asphalt parking lot on the northern edge", "Increased stormwater runoff unless retention basins are added"],
      ],
    },
    check: {
      prompt: "Suppose Riverview's town council wants the tax revenue and jobs from a project yet wants to soften two forecasted negative effects. Which revision directly targets the traffic and housing forecasts?",
      choices: [
        "Fund Route 9 turn lanes and a Main Street bus shuttle, plus add mixed-income apartments",
        "Require bright signage and landscaped berms along Route 9 so cars spot entrances sooner",
        "Restrict Main Street shoppers from turning onto Route 9 during peak Saturday afternoons",
      ],
      correct: 0,
    },
    reteach:
      "Forecast development effects using the Three-Lens Baseline Test: write down the town's TODAY numbers for (1) Traffic/Transit capacity, (2) Existing Local Shops/Jobs, and (3) Housing Vacancy/Rent. Next, plug the project's additions right into those three rows: how many extra cars, competing square feet, or incoming workers/households arrive? Forecasting at least TWO concrete, directionally sound consequences—tied directly back to baseline numbers—separates geographic analysis from speculation.",
    transfer: {
      setting: "Suburban light-rail station impact study",
      prompt: "A city proposes opening a new light-rail station in quiet Oakwood neighborhood (currently 15-minute bus wait, 12 small family eateries, affordable $1,100 rents in older duplexes). Planners forecast 4,000 daily rail boardings within three years. Which pair of likely effects follows from comparing the proposal to Oakwood's baseline?",
      choices: [
        "Oakwood loses half its residents rapidly and all twelve family eateries lose foot traffic",
        "Higher foot traffic boosts local eateries, while transit demand pushes rents up without caps",
        "Light-rail passenger trains double heavy diesel truck congestion along narrow side alleys",
      ],
      correct: 1,
    },
    show: {
      prompt: "A coastal town (population 18,000; 2-lane bridge to mainland; 4% housing vacancy; local hardware and fishing-supply shops) considers approving a 900-unit seasonal resort condo complex on its southern peninsula with a private shuttle-free parking garage. Which forecast projects two well-reasoned effects on town systems?",
      choices: [
        "Summer bridge traffic drops by half while winter fishing-supply sales triple automatically",
        "Peninsula housing prices plunge sharply while seasonal bridge wait times vanish completely",
        "900 units strain the two-lane bridge in summer AND push tight 4%-vacancy housing prices up",
      ],
      correct: 2,
      rubric: {
        what: "forecasting two likely effects of a proposed development on traffic, shops, and housing from baseline conditions",
        notYet: "Predicts extreme or disconnected outcomes without comparing the proposed project to current town traffic, retail, or housing baselines.",
        partly: "Forecasts one realistic effect tied to baseline data accurately, needing a prompt to trace a second distinct impact across another town system.",
        yes: "Compares the proposed project against town baseline figures to forecast at least two logical, well-supported consequences across traffic, local shops, or housing.",
      },
    },
  },

  "aivo.geography.8.map-migration-flows": {
    materials: "proportional-arrow world migration flow maps, UN bilateral corridor tables, and push-pull-safety evidence cards",
    stimulus:
      "Global Inter-Regional Migration Flow Data (Illustrative Recent Major Corridors)\n• Arrow Width Key: Thin arrow = 0.5–2 million migrants | Medium arrow = 2–5 million | Thick arrow = >5 million cumulative corridor stock.\n• Corridor 1 (Latin America & Caribbean → North America — Thick arrow): Driven by wage differentials, family networks, AND gang violence/political instability in parts of Central America and Venezuela.\n• Corridor 2 (South Asia → Gulf Cooperation Council states, e.g., UAE/Saudi Arabia — Thick arrow): Driven largely by construction, hospitality, and healthcare wage opportunities enabling remittances back home.\n• Corridor 3 (Syria / Ukraine / Sudan → Neighboring Countries & Europe — Medium-to-Thick arrows): Driven primarily by armed conflict, displacement, and urgent safety needs, with most displaced people crossing first into immediate neighboring states (e.g., Türkiye, Poland, Chad/Egypt).",
    teach:
      "Flow maps visualize human migration across world regions using directional arrows—where the arrow shaft points from origin to destination, and the arrow's thickness scales proportionally to the number of migrants moving along that corridor. Reading major world flows reveals two distinct primary forces operating across regions: economic opportunity and safety/protection. Corridor 2 (South Asia to the Gulf states) reflects predominantly economic labor migration and family remittances, whereas Corridor 3 (Syria, Ukraine, and Sudan into neighboring countries and Europe) reflects conflict-driven forced displacement seeking physical safety. Corridor 1 (Latin America to North America) shows how economic aspirations and safety threats often operate side by side within the same broad regional corridor.",
    guided: {
      prompt: "Using the Global Inter-Regional Migration Flow Data, what two pieces of spatial information does a proportional flow arrow communicate at a single glance?",
      choices: [
        "Average elevation and annual rainfall totals for each receiving capital city",
        "Exact national border lengths and time-zone divisions without showing travel",
        "Travel direction (origin to destination) AND relative volume (scaled arrow width)",
      ],
      correct: 2,
      hint: "Look at the Arrow Width Key and the arrow notation (Origin → Destination) across Corridors 1–3.",
    },
    practice: {
      prompt: "Which evidence from Corridor 3 challenges the common assumption that most people fleeing war immediately travel halfway across the globe to wealthy Western nations?",
      choices: [
        "Most conflict-displaced migrants cross first into nearby states like Türkiye, Poland, or Chad",
        "Flow records show zero residents crossed international borders out of Syria, Ukraine, or Sudan",
        "Every arrow in Corridor 3 points exclusively across the Pacific toward Australia and Canada",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each global migration corridor or map element to the driver or cartographic feature it represents.",
      pairs: [
        ["Thick arrow from South Asia → Gulf states (UAE, Saudi Arabia)", "Large-volume economic labor & remittance corridor"],
        ["Arrows from Syria, Ukraine, and Sudan → neighboring states", "Safety-driven forced displacement flow"],
        ["Arrow width changing from thin (1M) to thick (>5M)", "Proportional magnitude encoding"],
        ["Central American/Venezuelan flows toward North America", "Mixed economic opportunity and safety/stability corridor"],
      ],
    },
    check: {
      prompt: "A student draws a world migration map using identical thin arrows for a 400,000-person corridor and a 10,000,000-person corridor, leaving arrowheads off both lines. What two cartographic features must be added to turn it into a valid flow map?",
      choices: [
        "Swap lines for equal square symbols and erase continental coastlines from the base layer",
        "Add arrowheads showing direction AND scale shaft widths to migrant volume with a legend",
        "Shade every receiving continent solid green so thin connecting lines stand out brighter",
      ],
      correct: 1,
    },
    reteach:
      "Read—or draw—every migration flow map with the D-S-W rule: Direction (arrow points cleanly from Origin to Destination), Size (wider shaft = larger migrant flow, backed by a legend), and Why (cite at least one Economic cause—such as higher wages, construction/tech jobs, or remittances—and one Safety cause—such as armed conflict, persecution, or climate/disaster displacement). Remembering that real corridors often mix both motives keeps your human-geography analysis sharp and accurate.",
    transfer: {
      setting: "International demographic-atlas review",
      prompt: "An atlas plots two major flows inside Africa and Europe: Flow A (Medium arrow: West African coastal towns → Western Europe & regional hubs like Accra/Abidjan for trade, education, and wage remittances); Flow B (Medium arrow: eastern Democratic Republic of the Congo → Uganda and Rwanda fleeing armed militia clashes). Which explanation accurately contrasts the two flows?",
      choices: [
        "Both Flow A and Flow B stem primarily from seasonal winter tourism between coastal resorts",
        "Flow A reflects coastal earthquake displacement while Flow B reflects tech-startup recruiting",
        "Flow A reflects economic/education pull to wage hubs; Flow B reflects safety displacement",
      ],
      correct: 2,
    },
    show: {
      prompt: "A student maps three inter-regional flows: (1) Southeast Asia → Singapore/Australia (thick arrow, nursing/engineering/service jobs), (2) Horn of Africa → Kenya/Ethiopia (medium arrow, drought famine and civil conflict), (3) Eastern Europe → Western Europe (thick arrow, higher EU industrial/service wages). Which summary explains the map symbols AND one economic and one safety cause accurately?",
      choices: [
        "Arrowheads show direction and width scales volume; Flows 1 & 3 are economic, Flow 2 is safety",
        "Thinner shafts indicate larger migrant volumes, and all three corridors stem from volcanic risk",
        "Migration flow maps cannot distinguish economic motives from safety displacement on legends",
      ],
      correct: 0,
      rubric: {
        what: "mapping inter-regional migration flows with directional proportional arrows and explaining one economic and one safety cause",
        notYet: "Omits arrow direction or volume scaling, or explains migration using vague guesses rather than distinct economic and safety evidence.",
        partly: "Uses directional flow arrows accurately and states one economic or safety cause, needing a prompt to explain both distinct drivers with evidence.",
        yes: "Maps or interprets major migration flows using accurate direction and proportional width and explains both an economic and a safety cause with regional evidence.",
      },
    },
  },

  "aivo.geography.8.profile-unfamiliar-region": {
    materials: "unfamiliar-region multi-map dossiers (relief, rainfall, population, economy) and regional synthesis matrices",
    stimulus:
      "Unfamiliar Region Dossier — The Fergana Valley & Surrounding Tian Shan Rim (Central Asia: parts of Uzbekistan, Kyrgyzstan, Tajikistan)\n• Land & Climate Map: A flat, fertile sunken basin (~400 m elevation, hot dry summers <200 mm rain/yr) ringed almost completely by glaciated Tian Shan & Pamir peaks (>4,500 m, heavy winter snowpack feeding the Syr Darya River).\n• Population Map: The valley floor is one of Central Asia's densest corridors (~400–600 people/km², >14 million residents across dense towns and canal villages); the steep surrounding mountain rim holds sparse herder settlements (<15 people/km²).\n• Economy Data: Valley floor relies on glacier-irrigated cotton, orchards (apricots, grapes), silk/textile workshops, and cross-border bazaars; mountain rim relies on seasonal alpine sheep/yak grazing, hydropower dams on snowmelt rivers, and gold/mineral mining.",
    teach:
      "Real geographers frequently investigate regions they have never visited by pulling together physical, population, and economic maps into one coherent profile—while capturing internal variation instead of flattening the region into one label. Look at the Fergana Valley & Tian Shan Rim dossier. Physically, it pairs a dry, sunken lowland basin (<200 mm rain) with towering snow-capped mountains (>4,500 m) that feed glacial rivers downward. That physical contrast directly explains people and work: over 14 million residents pack onto the irrigated valley floor (400–600 people/km²) growing cotton, fruit, and textiles, whereas sparse highland communities (<15 people/km²) manage alpine herds and snowmelt hydropower dams.",
    guided: {
      prompt: "Synthesizing all three layers of the Fergana Valley & Tian Shan Dossier, how do the surrounding mountains make dense agriculture possible on a dry basin floor receiving under 200 mm of rain?",
      choices: [
        "Glacial snowpack above 4,500 m feeds the Syr Darya, supplying irrigation for dense towns",
        "High mountain ridges shade valley orchards completely so soils stay cold and frostbound",
        "Highland mining shafts pump coastal Pacific water uphill into valley canal networks",
      ],
      correct: 0,
      hint: "Connect the Land & Climate snowmelt detail to the Population density and Economy rows for the valley floor.",
    },
    practice: {
      prompt: "Which statement captures internal variation across Land, People, and Economy in the Fergana–Tian Shan region WITHOUT flattening it into a single uniform picture?",
      choices: [
        "Every square kilometer of the region is an uninhabited alpine glacier lacking towns or farms",
        "Dense irrigated valley towns (400–600/km²) farm cotton/fruit; sparse rim (<15/km²) herds/mines",
        "The entire region operates as coastal shipping harbors lining the navigable Syr Darya Sea",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each synthesized fact from the Fergana–Tian Shan dossier into the sub-zone and profile pillar it describes.",
      pairs: [
        ["Glaciated peaks >4,500 m feeding snowmelt rivers", "Mountain rim — Physical land & climate"],
        ["Dense towns at 400–600 people/km² along canals", "Valley floor — Population distribution"],
        ["Irrigated orchards, cotton, and silk/textile workshops", "Valley floor — Economic base"],
        ["Seasonal alpine herding, hydropower dams, and mining", "Mountain rim — Economic base"],
      ],
    },
    check: {
      prompt: "A classmate profiles the Fergana–Tian Shan region by writing only: 'It is dry (<200 mm rain), so very few people can live there and nothing grows.' Which two errors show up when checking the full dossier?",
      choices: [
        "It exaggerates deepwater container ports located along the eastern Pacific shoreline",
        "It overstates valley-floor rain by claiming 3,000 mm of summer tropical monsoon storms",
        "It misses glacial irrigation feeding 14M valley residents AND ignores the snowy mountain rim",
      ],
      correct: 2,
    },
    reteach:
      "When handed an unfamiliar region on a map packet, build a 3×2 Synthesis Grid before writing a single sentence. Put three rows down the left: Land/Climate, People/Density, and Economy/Work. Put two columns across the top: Sub-Zone A (e.g., Coast or Valley) and Sub-Zone B (e.g., Interior or Highlands). Fill every box directly from the maps and tables, then draw arrows showing how Row 1 shapes Row 2 and Row 3. That grid guarantees you cover land, people, economy, AND internal variation every time.",
    transfer: {
      setting: "Geography Olympiad regional profile challenge",
      prompt: "Review an unfamiliar region—Hokkaido, Japan: (1) Land/Climate: cool snowy north island; flat Ishikari Plain in west, volcanic forested ranges in center/east, cold-current seas offshore; (2) People: 5.1 million total, heavily concentrated in metro Sapporo (~1.9 million, ~1,700/km²) while eastern plains/mountains average <25/km²; (3) Economy: Sapporo runs services/tech/winter tourism, while rural plains produce Japan's top share of dairy/potatoes and coastal ports harvest crab/salmon. Which profile synthesizes all three pillars and internal variation?",
      choices: [
        "Contrasts dense urban Sapporo (services/tech) with sparse rural dairy plains and fishing coasts",
        "Stays uniformly crowded at 1,700/km² with tropical banana estates across volcanic ridges",
        "Holds almost zero urban residents because cold offshore currents halt farming and fisheries",
      ],
      correct: 0,
    },
    show: {
      prompt: "Build a profile of Northern Chile from three layers: (1) Land/Climate: hyper-arid Atacama coast & desert basin (<15 mm rain) climbing sharply east to the 4,000 m Andean Altiplano with salt flats and seasonal summer storms; (2) People: ~90% clustered in coastal port/mining cities like Antofagasta (>400,000) and Iquique, while interior desert and highland villages stay <2 people/km²; (3) Economy: world-leading copper and lithium mining in interior basins, port export shipping/desalination on the coast, and alpaca herding plus astronomy observatories in clear dry highlands. Which profile integrates land, people, economy, and internal variation accurately?",
      choices: [
        "Uniformly humid rainforest where 90% of residents grow irrigated wet-rice atop the 4,000 m Altiplano",
        "Pairs dense arid port cities (~90% of people) with sparse desert mines and 4,000 m Altiplano herding",
        "Because rainfall stays under 15 mm, Northern Chile supports zero large ports or export industries",
      ],
      correct: 1,
      rubric: {
        what: "creating a multi-layer profile of an unfamiliar region covering land, people, economy, and internal variation",
        notYet: "Summarizes only one map layer or flattens the unfamiliar region into a single stereotype ignoring internal contrasts.",
        partly: "Covers land, people, and economy accurately from the data, needing a prompt to highlight internal variation across sub-zones.",
        yes: "Synthesizes physical geography, population distribution, and economic activities cleanly from maps and data while highlighting concrete internal variation.",
      },
    },
  },

  "aivo.geography.8.read-cultural-landscape": {
    materials: "annotated neighborhood streetscape photos, historical zoning records, and evidence-vs-assumption charts",
    stimulus:
      "Cultural Landscape Field Notes — Canal Street District (3-Block Survey)\n• Visible Architecture: Repurposed 1910 red-brick four-story textile warehouses now fitted with solar panels, ground-floor cafés, and upstairs design studios.\n• Signage & Civic Clues: Bilingual English–Spanish and English–Vietnamese storefront signs (bakery, community legal clinic, bicycle repair co-op), plus a historic stone plaque reading 'Canal Mill #4 — Built 1911.'\n• Streetscape & Land Use: Protected two-way bike lanes, pedestrian plazas replacing former rail spurs, and a municipal bus rapid-transit shelter.\n• Verification Rule: Visible clues let geographers propose hypotheses about land use, history, and neighborhood services—verified with city zoning, census language tables, and archives—NEVER by assuming any individual passerby's personal background.",
    teach:
      "A cultural landscape is the visible imprint humans leave on a place—its buildings, street layouts, signs, monuments, and land uses layered across time. Walking Canal Street with a geographer's eye reveals rich clues: 1910 brick warehouses adapted into cafés and design studios show adaptive reuse from industrial manufacturing to a mixed-use service corridor; bilingual English–Spanish and English–Vietnamese storefront signs point to multilingual neighborhood commerce and community services; rail spurs converted into bike plazas show shifting urban transport priorities. Crucially, geographers treat street clues as hypotheses to verify against zoning maps, census tables, and archives—never guessing any individual person's identity.",
    guided: {
      prompt: "Using the Canal Street Cultural Landscape Field Notes, what historical land-use transition do the 1910 brick warehouses and converted rail-spur bike plazas suggest?",
      choices: [
        "The corridor has functioned continuously as low-density rural dairy pastureland since 1910",
        "It shifted from an early 1900s rail-textile zone into mixed-use studios, cafés, and transit",
        "New heavy steel blast furnaces were installed directly over the pedestrian bike plazas",
      ],
      correct: 1,
      hint: "Compare what the 1911 stone plaque and former rail spurs indicate about the past against the ground-floor cafés, studios, and bike plazas visible today.",
    },
    practice: {
      prompt: "After spotting English–Spanish and English–Vietnamese signage at a bakery and community legal clinic on Canal Street, what is the most rigorous and respectful way for an 8th-grade geographer to verify what those clues mean?",
      choices: [
        "Infer each passing pedestrian's ancestry and home language strictly from personal appearance",
        "Conclude that 100% of households across the entire metro area speak just one home language",
        "Propose multilingual neighborhood services and verify using census tables and directories",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each visible clue in the Canal Street cultural landscape to the geographic inference it supports.",
      pairs: [
        ["1911 brick textile mills converted into cafés and studios", "Adaptive reuse from industrial to service land use"],
        ["Former freight rail spur rebuilt as a pedestrian bike plaza", "Shift from freight transport to active mobility"],
        ["Bilingual storefronts and community legal clinic", "Multilingual local commercial and civic services"],
        ["Checking census tables and historical zoning records", "Verifying landscape hypotheses without stereotyping individuals"],
      ],
    },
    check: {
      prompt: "Why do geographers describe many city neighborhoods as 'palimpsests' (layered manuscripts) when reading cultural landscapes?",
      choices: [
        "Older structures like 1910 mills remain visible beneath newer storefronts and transit layers",
        "City zoning boards demolish every structure older than five years so only one era stands",
        "Cultural landscapes document exclusively natural bedrock and forests without human buildings",
      ],
      correct: 0,
    },
    reteach:
      "Read any cultural landscape using the Observe → Propose → Verify routine. Step 1 OBSERVE concrete physical objects: building materials/dates, signage languages, land-use mix (housing, factories, farms, transit), and public monuments. Step 2 PROPOSE what those features suggest about economic activity, community services, or historical change. Step 3 VERIFY your hypothesis against zoning maps, census aggregates, or historic photos—always studying places and land uses rather than making assumptions about individual people.",
    transfer: {
      setting: "Rural watershed heritage survey",
      prompt: "Survey photos of a New Mexico river valley show hand-dug earthen irrigation ditches (acequias) branching off a creek, flat-roofed adobe buildings alongside modern metal solar-roofed barns, and bilingual English–Spanish road markers pointing to a historic mission plaza. What does this cultural landscape reveal, and how should students verify it?",
      choices: [
        "It reveals a newly constructed 2024 suburban retail center lacking earlier agricultural roots",
        "It signals historic acequia farming plus modern solar upgrades, verifiable via county archives",
        "It allows observers to identify every passing motorist's family background without data checks",
      ],
      correct: 1,
    },
    show: {
      prompt: "Field photos of Harborview Avenue show wide stone piers with rusted iron mooring cleats, converted seafood cannery lofts housing marine-biology labs and apartments, a multilingual ferry timetable, and a mural honoring 20th-century dockworkers. Which interpretation reads the cultural landscape rigorously and respectfully?",
      choices: [
        "Harborview Avenue was built originally as an inland tech park with zero maritime port history",
        "Observers can confirm every resident's exact background solely by examining the street mural",
        "Piers, cannery lofts, and signage suggest port-to-mixed-use reuse, verifiable via port records",
      ],
      correct: 2,
      rubric: {
        what: "interpreting visible cultural-landscape clues to infer land use and history and verifying ideas without stereotyping individuals",
        notYet: "Makes unverified guesses about individual people's identities or overlooks visible architectural, signage, and land-use clues.",
        partly: "Infers plausible land use or historical layers from visible clues accurately, needing a prompt to specify objective verification sources.",
        yes: "Reads architecture, signage, and land-use clues perceptively to infer economic and historical layers, and plans respectful verification using census, zoning, or archival data.",
      },
    },
  },

  "aivo.geography.8.simulate-planning-hearing": {
    materials: "municipal parcel overlay maps, role-brief cards, AAC/sign/spoken/written testimony frames, and counter-evidence checklists",
    stimulus:
      "Mock Planning Hearing Packet — Proposal: Rezoning 14-Acre South Rail Yard (Near Bus Rapid Transit Hub)\n• Spatial Map Facts: Parcel sits 200 m from Central Bus Rapid Transit station and 1.2 km from two elementary schools; sits OUTSIDE the 100-year floodplain; currently vacant gravel lot emitting summer heat-island glare; adjacent Elm Street (2 lanes) currently operates at 70% peak capacity.\n• Proposal A (Mixed-Income Transit Housing + Corner Park): 260 apartments (40% affordable), ground-floor grocery, 2-acre public pocket park, limited parking (0.5 spaces/unit) to encourage bus/bike commuting.\n• Competing Concern (Elm Street Neighborhood Association): Worries 260 apartments will flood Elm Street with overflow parked cars and exceed school capacity.\n• Accessibility Standard: Hearing testimony may be delivered by speaking, sign language, AAC device, or submitted written brief—all carry equal weight on the official record.",
    teach:
      "Civic planning hearings put spatial evidence to work in public decision-making. Whether a participant testifies by speaking, signing, using an AAC device, or reading a prepared written brief, the strongest testimony does two jobs: (1) anchors its own position directly to mapped spatial facts, and (2) responds respectfully to an opposing concern with map evidence or a concrete design adjustment rather than dismissing neighbors. In the South Rail Yard hearing, a Housing Advocate can cite the parcel's 200-meter walk to rapid transit and safe position outside the 100-year floodplain—and directly answer Elm Street's overflow-parking worry using the transit proximity map, residential permit-parking zones, and school-enrollment data.",
    guided: {
      prompt: "In the South Rail Yard planning hearing, a student representing the Housing Coalition uses an AAC device to testify. Which response best uses map evidence to BOTH support Proposal A and answer Elm Street's parking concern?",
      choices: [
        "Dismiss Elm Street's parking concern completely because the parcel is currently vacant gravel",
        "Claim the lot sits underwater in the floodplain so zero new cars will park along Elm Street",
        "Cite 200 m transit access outside the floodplain, and propose Elm Street permit parking",
      ],
      correct: 2,
      hint: "Look for testimony that combines mapped site facts (200 m to transit, outside floodplain) with a direct, constructive answer to Elm Street's concern.",
    },
    practice: {
      prompt: "Suppose you are assigned the role of the Elm Street Neighborhood Representative at the hearing. Which opening statement anchors your concern in spatial evidence rather than personal frustration?",
      choices: [
        "Cite Elm Street's 70% peak load and request traffic calming and school-seat verification",
        "Argue that new apartment residents should be barred from moving into this side of town",
        "Ignore the transit map and demand converting the rail yard into a ten-lane bypass road",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each planning-hearing move to its role in a rigorous, inclusive civic deliberation.",
      pairs: [
        ["Citing 200 m distance to rapid transit and outside-floodplain status", "Grounding a position in spatial map evidence"],
        ["Proposing Elm Street permit parking to address neighbor overflow fears", "Answering a competing view constructively"],
        ["Honoring spoken, signed, AAC, and written testimony equally", "Inclusive civic participation standard"],
        ["Checking enrollment counts at the two schools 1.2 km away", "Verifying a contested claim with local data"],
      ],
    },
    check: {
      prompt: "During the mock hearing, a council member claims a classmate's AAC-generated testimony should be skipped because 'hearings only count live spoken speeches.' How does the planning-hearing standard address this?",
      choices: [
        "AAC and sign participants wait until the final zoning vote concludes before commenting",
        "Spoken, signed, AAC, and written testimony carry equal weight, judged on spatial evidence",
        "Only licensed commercial developers may submit mapped testimony during city hearings",
      ],
      correct: 1,
    },
    reteach:
      "Prepare for any mock planning hearing with a three-card Testimony Deck (usable via voice, sign, AAC, or text): Card 1 MY ROLE & POSITION—state clearly who you represent and what you recommend. Card 2 MY MAP PROOF—cite at least two exact spatial facts from the packet (distances, flood zones, capacity percentages, transit reach). Card 3 MY ANSWER TO THE OTHER SIDE—name one real concern raised by a competing group and answer it with map data or a practical compromise fix. Evidence plus respect wins hearings.",
    transfer: {
      setting: "Watershed greenway public comment session",
      prompt: "At a county hearing on building a paved 5-mile flood-wall trail along Bear Creek, Bike Advocates point to a map linking three underserved schools to downtown; Creekfront Farmers worry construction trucks will damage farm access lanes and narrow drainage ditches. Speaking, signing, or using AAC as a County Planner mediating a compromise, which response answers BOTH views with spatial evidence?",
      choices: [
        "Cancel all three school connections permanently without reviewing alternate trail routes",
        "Disregard watershed drainage maps because paved bike trails never border farm ditches",
        "Route trucks via the north highway, keep ditch widths intact, and link all three schools",
      ],
      correct: 2,
    },
    show: {
      prompt: "In a mock hearing over siting a new regional library branch, Group 1 argues for Downtown Plaza (served by 5 bus routes, 12,000 residents within 1 km, high land cost) while Group 2 argues for Westside Park (free city-owned land, only 1 hourly bus, 3,200 residents within 1 km, zero existing library within 5 km). Taking Group 2's role via voice, sign, or AAC, which argument uses map evidence AND directly answers Group 1's transit-access counterpoint?",
      choices: [
        "Cite Westside's 5 km library gap and use saved land funds for a frequent downtown shuttle",
        "Insist Downtown Plaza has zero bus connections and fewer than 1,000 nearby households",
        "Skip Downtown's transit map completely and argue libraries belong strictly beside free lots",
      ],
      correct: 0,
      rubric: {
        what: "taking a role in a mock planning hearing (via speech, sign, AAC, or text), supporting a position with mapped evidence, and answering a competing view",
        notYet: "States a preference for a role without citing mapped spatial facts or addressing any competing stakeholder's concern.",
        partly: "Supports the assigned role with accurate map evidence, needing a cue to respond constructively to a competing view with data or compromise.",
        yes: "Delivers role-consistent testimony via voice, sign, AAC, or text backed by mapped evidence and directly answers a competing perspective with spatial counter-evidence or compromise.",
      },
    },
  },
};


