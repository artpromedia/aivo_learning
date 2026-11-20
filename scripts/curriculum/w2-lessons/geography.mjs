/**
 * Wave 2 lesson sources — geography (Grades 3–5, k12w2-geography-k-8, Atlas).
 * Authored per skill against the Wave 2 manifest evidence statements.
 */
export const lessons = {
  // ─────────────────────────── GRADE 3 (17 skills) ───────────────────────────

  "aivo.geography.3.choose-garden-site": {
    materials: "schoolyard site profile cards, sun-hour logs, soil texture jars, and plant need charts",
    teach:
      "Geographers choose the best location for a project by matching site conditions to what the project needs. Suppose our third-grade class wants to plant tomatoes and snap beans, which require at least six hours of direct sunlight, loose dark soil that drains well, and a nearby water faucet. Compare two yard profiles: Site A sits along the south fence with seven sun hours, crumbly loamy soil, and a wall spigot twenty feet away. Site B sits in a north courtyard with two sun hours, hard-packed gravel, and a spigot across the playground. Because Site A matches the plants' light, soil, and water needs, we can defend it with concrete site evidence rather than a guess.",
    guided: {
      prompt: "Your class is choosing between two spots for sun-loving sunflowers. Spot East gets 8 hours of sun, has loose dark soil, and is next to a hose bib. Spot North gets 2 hours of sun, has puddles that sit for days, and has no faucet nearby. Which spot fits the sunflowers best, and which two clues prove it?",
      choices: [
        "Spot East, because it provides 8 hours of sunlight and nearby hose water",
        "Spot North, because sitting puddles keep sunflower roots cool in deep shade",
        "Spot East, because it sits closest to the school parking lot fence",
      ],
      correct: 0,
      hint: "Match the sunflowers' need for bright light and accessible water against the numbers in each spot's profile.",
    },
    practice: {
      prompt: "A plant chart says lettuce prefers 4 to 5 hours of gentle morning sun, moist crumbly soil, and easy watering. Plot 1 gets 5 morning sun hours, has dark composted soil, and sits beside a rain barrel. Plot 2 gets 9 hours of blazing afternoon sun over dry rocky clay far from any tap. Which decision is best supported by the evidence?",
      choices: [
        "Choose Plot 2 because rocky clay holds extra heat for tender leaves",
        "Select Plot 1 for its morning light, loose soil, and nearby rain barrel",
        "Pick Plot 2 because afternoon glare replaces the need for regular watering",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each schoolyard site clue to the plant need it helps a gardener evaluate.",
      pairs: [
        ["Seven hours of open southern exposure", "Sunlight availability"],
        ["Outdoor spigot fifteen feet from the bed", "Water access"],
        ["Dark, crumbly loam that drains after rain", "Soil quality"],
        ["Low spot where mud puddles remain for three days", "Drainage limitation"],
      ],
    },
    check: {
      prompt: "Two students argue for Site C for a bean bed. Maya says, 'Site C is near our classroom door.' Devon says, 'Site C gets 7 hours of sun and has deep loamy soil right beside the hose.' Why is Devon's argument stronger geographically?",
      choices: [
        "Devon chose a spot farther from the classroom hallway",
        "Devon guessed that beans never need soil nutrients",
        "Devon linked two physical site features directly to what bean plants need",
      ],
      correct: 2,
    },
    reteach:
      "When comparing two garden locations, build a quick three-row checklist on paper: Sunlight, Water, and Soil. Read the plant card first and write down what that specific crop needs in each row. Next, read Site 1 and place a check beside every row it satisfies; then do the exact same check for Site 2. A site might look neat or close to the door, yet still fail to help plants grow if it stays shaded all afternoon or has hard, waterlogged clay. Always point to at least two checked site features when explaining your final choice.",
    transfer: {
      setting: "on a community library patio",
      prompt: "Library volunteers want to grow shade-tolerant mint and parsley in planter boxes. Corner Alpha sits under a tree awning with 3 hours of filtered light, a hose hookup, and rich potting mix. Corner Beta sits on unshaded asphalt with 9 hours of intense afternoon heat and no water line. Which location fits these herbs?",
      choices: [
        "Corner Alpha, because filtered light and water hookup match shade-tolerant herbs",
        "Corner Beta, because hot asphalt warms mint roots throughout the summer",
        "Corner Beta, because volunteers can carry buckets across the street each morning",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read the two site profiles for a school pollinator garden needing full sun, well-drained soil, and water access. Bed Willow has 7 sun hours, sandy loam that drains quickly, and a spigot 12 feet away. Bed Pine has 1 sun hour under evergreens, acidic pine-needle clay, and a broken tap. Which recommendation best justifies the site?",
      choices: [
        "Recommend Bed Pine because evergreen needles stop bees from landing on mud",
        "Choose Bed Willow because its full sun, draining loam, and working spigot fit the plants",
        "Recommend Bed Willow only because willow trees sound nicer than pine trees",
      ],
      correct: 1,
      rubric: {
        what: "selecting a garden site from sun, water, and soil profiles with two supporting reasons",
        notYet: "Picks a site based on personal preference or convenience alone without referencing sun, water, or soil data from the profiles.",
        partly: "Chooses the better garden site and names one accurate environmental feature, needing a cue to add a second supporting site clue.",
        yes: "Compares both site profiles accurately, selects the site matching the plants' needs, and cites at least two specific sun, water, or soil features.",
      },
    },
  },

  "aivo.geography.3.compare-home-region": {
    materials: "two-column region comparison charts, climate summaries, landform photos, and daily-life cards",
    teach:
      "Comparing our home region with a distant region helps us notice how landforms and climate shape everyday routines. Imagine building a two-column chart with rows for Land, Climate, and Daily Life. In the Kansas Plains column, we record flat grasslands, hot summers with snowy windy winters, and wide wheat farms plus sturdy storm shelters. In the Southeast Alaska Coast column, we record steep forested mountains beside deep ocean inlets, cool rainy weather all year, and daily ferry boats plus waterproof rain gear. Placing matching rows side by side lets us connect one physical trait directly to how residents travel, dress, or work.",
    guided: {
      prompt: "Look at a two-column chart comparing the Iowa River Valley and the Arizona Sonoran Desert. Under Climate, Iowa lists freezing snowy winters while the Sonoran Desert lists mild dry winters and very hot summers. Which daily-life fact belongs in the Sonoran Desert column to match its physical climate?",
      choices: [
        "Communities run fleets of snowplows from November through March",
        "Outdoor sports often start early in the morning before peak midday heat",
        "Families travel between towns primarily by wooden iceboats on frozen lakes",
      ],
      correct: 1,
      hint: "Look for a routine that responds to very hot, dry summers rather than snow and frozen lakes.",
    },
    practice: {
      prompt: "A chart compares a flat Midwestern farming valley with a steep Rocky Mountain mining town. The valley column lists level fertile plains, warm summers, and bicycle trails linking neighborhoods. The mountain column lists narrow steep slopes and heavy winter snow. Which daily-life connection accurately links the mountain town's physical features to local activity?",
      choices: [
        "Flat canal barges carry mountain residents between high peaks",
        "Broad open cornfields cover the steepest snowy cliffs above town",
        "Winding switchback roads and winter ski buses help residents move across steep snow",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each regional land or climate feature to the daily-life activity most closely connected to it.",
      pairs: [
        ["Sheltered coastal bay with deep water", "Fishing boats and harbor ferry commutes"],
        ["Long, snowy winter on high mountain slopes", "Snow-clearing crews and downhill skiing"],
        ["Flat, wide prairie with rich topsoil", "Large grain harvests using wide tractors"],
        ["Hot, arid basin with bright sunshine", "Shaded courtyards and drought-tolerant gardens"],
      ],
    },
    check: {
      prompt: "A student completes a two-column chart comparing Coastal Maine and Central Nevada. In the Maine column she puts rocky shoreline, cool foggy summers, and lobster trapping. In the Nevada column she puts dry desert basins and sagebrush valleys, then writes 'ocean surfing' under Daily Life. What needs fixing in her chart?",
      choices: [
        "Replace 'ocean surfing' with a land-based daily activity that fits Nevada's dry inland basins",
        "Move rocky shoreline into the Nevada column so both columns share an ocean",
        "Delete the Climate row because weather has no link to how people spend their day",
      ],
      correct: 0,
    },
    reteach:
      "Think of a two-column region chart like two matching suitcases packed for two different trips. Put your home region at the top of Column 1 and the farther region at the top of Column 2. Fill Row 1 with Land (such as flat prairie versus rugged coast), Row 2 with Climate (such as dry and hot versus cool and rainy), and Row 3 with Daily Life (clothes, homes, jobs, or travel). Then draw one arrow from a Row 1 or Row 2 fact down to Row 3 and say out loud: 'Because the land or weather here is ___, people often ___.' That arrow proves the link.",
    transfer: {
      setting: "in a pen-pal video exchange",
      prompt: "Students in a humid Louisiana bayou town exchange region charts with students in a high, dry New Mexico plateau town. The Louisiana chart lists low wetlands and heavy summer downpours; the New Mexico chart lists high mesas and very low humidity. Which statement accurately links a physical difference to daily life?",
      choices: [
        "Both towns rely on airboats to cross flooded cypress swamps on the way to school",
        "Bayou residents often use boats and raised walkways, while plateau residents plan around dry trails and cool nights",
        "Plateau residents clear monsoon puddles from marsh docks every single afternoon",
      ],
      correct: 1,
    },
    show: {
      prompt: "Examine two regions in a comparison table. Region North has rugged snowy mountains, long freezing winters, and timber forests. Region South has flat warm coastal plains, mild rainy winters, and sandy barrier islands. Which summary accurately compares both regions and links a physical feature to local life?",
      choices: [
        "Both regions share flat coastlines and mild winters, so both towns focus on warm-water beaches and harbor ferries",
        "Region South has steeper icy mountains than Region North, so southern communities rely on snowplows and timber camps",
        "Region North's snowy mountains support winter snow gear and logging, while Region South's mild flat coast supports harbor work",
      ],
      correct: 2,
      rubric: {
        what: "comparing a home region and a distant region across land, climate, and daily life",
        notYet: "Lists unrelated facts or confuses the physical traits of the two regions without connecting land or climate to daily life.",
        partly: "Fills in land and climate facts for both regions accurately, needing a prompt to link one physical difference to a specific daily activity.",
        yes: "Organizes land, climate, and daily-life facts accurately for both regions and clearly connects a documented physical difference to how residents live.",
      },
    },
  },

  "aivo.geography.3.compare-map-globe": {
    materials: "classroom globes, flat world wall maps, orange-peel flattening models, and continent locator strips",
    teach:
      "A globe is a round three-dimensional model of Earth, so continents keep their true shapes, relative sizes, and shortest curved paths. Try peeling an orange and pressing the curved skin completely flat on a desk: it tears and stretches around the edges. Flat world maps face that exact same geometry problem! Look at Greenland on a classroom globe and then on a flat Mercator map: on the flat map, Greenland looks nearly as huge as Africa, even though Africa is roughly fourteen times larger in real area. Notice also that a flat map has to make a cut—usually down the middle of the Pacific Ocean—so Alaska and eastern Russia appear at opposite edges even though they sit right next to each other across the Bering Strait on the globe.",
    guided: {
      prompt: "Find Antarctica on a round globe and then along the bottom edge of a flat rectangular world map. How does Antarctica's appearance change when flattened onto the rectangular map?",
      choices: [
        "It shrinks into a tiny green dot near the equator",
        "It disappears completely because flat maps only show northern lands",
        "It stretches from a compact icy continent around the South Pole into a wide strip across the bottom",
      ],
      correct: 2,
      hint: "Compare the round cap at the bottom of the globe with the long white band running from left to right on the flat map.",
    },
    practice: {
      prompt: "On a standard flat world map centered on the Atlantic Ocean, Hawaii sits near the left margin and Japan sits near the right margin. When you locate both on a globe, they sit across the same continuous Pacific Ocean. What explains why they look so far apart on the flat map?",
      choices: [
        "The flat map was cut along a seam through the Pacific Ocean, splitting that ocean onto opposite edges",
        "The Pacific Ocean actually stops at a giant wall between Asia and North America",
        "Globes remove several thousand miles of ocean to make the ball smaller",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each geographic observation to whether it describes a round globe or a flat rectangular world map.",
      pairs: [
        ["Shows Greenland and Africa in accurate relative size", "Round globe"],
        ["Stretches polar landmasses wider near the top and bottom borders", "Flat rectangular map"],
        ["Lets you trace across the Pacific without hitting a paper edge", "Round globe"],
        ["Splits one ocean along a seam so two neighboring shores sit on opposite margins", "Flat rectangular map"],
      ],
    },
    check: {
      prompt: "A student measures Greenland and South America on a flat Mercator wall map and concludes that Greenland is bigger. How can you use a globe to check that claim?",
      choices: [
        "Spin the globe to show that South America sits closer to the North Pole than Greenland",
        "Compare both landmasses on the globe to see that South America is much larger and the flat map stretched Greenland near the pole",
        "Fold the flat map in half because folding removes all polar stretching",
      ],
      correct: 1,
    },
    reteach:
      "Hold a half-peeled tangerine in one hand and a flat sheet of paper in the other. On the round tangerine, every patch of peel sits smoothly with no gaps. Now push that curved peel flat onto the desk: the top and bottom parts have to split apart or stretch out. A globe shows Earth's true curve, so continents keep accurate shapes and no ocean is cut in half. A flat map is handy to fold into a book or hang on a wall, yet flattening always stretches shapes near the poles or creates a seam down one edge.",
    transfer: {
      setting: "at an airline flight-map display",
      prompt: "An airplane flies from Anchorage, Alaska to Tokyo, Japan. On a flat map cut down the Pacific, the route arrow runs off the left edge and reappears on the right edge. What does a globe show about that flight?",
      choices: [
        "The plane followed an eastward path across Canada, Greenland, Europe, and central Asia to reach Tokyo",
        "The route had to cross a wide strip of land dividing the left ocean from the right ocean",
        "Alaska and Japan sit across one continuous northern Pacific Ocean path with no paper seam",
      ],
      correct: 2,
    },
    show: {
      prompt: "You locate Alaska and Siberia on a globe and on a flat world map centered on Europe and Africa. Which statement accurately describes one visible difference between the two representations?",
      choices: [
        "They sit close together across a narrow strait on the globe, yet appear at opposite edges on the flat map",
        "Both landmasses sit along the equator on the globe, yet shift northward toward the Arctic Circle on the flat map",
        "Both landmasses keep identical polar shapes and stay touching in the center on both the globe and the flat map",
      ],
      correct: 0,
      rubric: {
        what: "comparing how the same landmass appears on a globe versus a flat map and noting distortion or seam effects",
        notYet: "Names a continent on only one model or states that flat maps and globes show identical shapes and edges.",
        partly: "Locates the named landmass on both the globe and flat map and points to a visible difference after a cue about poles or map seams.",
        yes: "Locates the same landmass on both models and clearly explains one visible shape, size, or map-seam difference caused by flattening Earth's sphere.",
      },
    },
  },

  "aivo.geography.3.compare-with-scale": {
    materials: "regional maps with bar scales, blank paper measuring strips, string pieces, and fine markers",
    teach:
      "A map shrinks real distances so an entire state or park fits on one page, and the scale bar tells us how many real miles or kilometers each segment represents. To compare which of two destinations is farther from a starting town, lay the straight edge of a paper strip across the map from the start dot to Town A and mark both dots on the paper. Next, slide that marked strip down to the scale bar to read the distance—say, two scale-bar lengths of 25 miles each, which equals 50 miles. Then use a fresh edge of the strip to measure from the same start dot to Town B—say, three scale-bar lengths, or 75 miles. Comparing both marks against the same scale bar shows that Town B is farther away.",
    guided: {
      prompt: "On a state park map, the scale bar shows that 1 full bar length equals 4 kilometers. From the Visitor Center, your paper strip measures 2 bar lengths to Eagle Point and 3 bar lengths to Cedar Falls. Which destination is farther from the Visitor Center, and how far is it?",
      choices: [
        "Cedar Falls is farther at 12 kilometers, compared to Eagle Point at 8 kilometers",
        "Eagle Point is farther at 12 kilometers, compared to Cedar Falls at 4 kilometers",
        "Both destinations are the exact same distance because they share one starting point",
      ],
      correct: 0,
      hint: "Multiply each number of bar lengths by 4 kilometers, then compare 8 km with 12 km.",
    },
    practice: {
      prompt: "A county map has a scale bar where 1 bar unit represents 10 miles. From Oakridge, a string stretched straight to Maplewood matches 4 bar units, while a string stretched straight from Oakridge to Pinehurst matches 2.5 bar units. Which comparison is accurate?",
      choices: [
        "Pinehurst is farther from Oakridge at 40 miles",
        "Maplewood is farther from Oakridge at 40 miles versus 25 miles",
        "Maplewood is closer to Oakridge at 14 miles versus 25 miles",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each measured paper-strip length on a map where 1 bar length equals 20 miles to its real-world distance.",
      pairs: [
        ["Half of one bar length", "10 miles"],
        ["One and a half bar lengths", "30 miles"],
        ["Two full bar lengths", "40 miles"],
        ["Three full bar lengths", "60 miles"],
      ],
    },
    check: {
      prompt: "Two maps sit side by side. Map X shows 1 inch = 100 miles, and two cities sit 2 inches apart. Map Y shows 1 inch = 20 miles, and two towns sit 4 inches apart. Which pair of places is actually farther apart in real life?",
      choices: [
        "The towns on Map Y, because 4 inches is always longer than 2 inches on any map",
        "Both pairs are equally far apart because both maps use inches",
        "The cities on Map X are 200 miles apart, which is farther than the 80 miles on Map Y",
      ],
      correct: 2,
    },
    reteach:
      "You never need to guess distances by eye when you have a scrap of paper or a piece of string. Step 1: place the left corner of your paper strip directly on the starting dot. Step 2: turn the paper edge so it touches the first destination dot, and make a small pencil tick labeled A. Step 3: keeping the same corner on the starting dot, swing the strip to the second destination and make a tick labeled B. Step 4: lay the strip right beside the map's scale bar so the left corner lines up with zero. Whichever tick reaches farther along the scale bar is the greater real-world distance.",
    transfer: {
      setting: "planning a nature trail hike",
      prompt: "On a trail brochure map where 1 scale segment equals 2 kilometers, a hiking club compares two loops starting at the Trailhead. A string laid along the River Bend trail matches 3 segments, and a string laid along the Summit Ridge trail matches 4.5 segments. Which trail covers the longer distance?",
      choices: [
        "Summit Ridge at 9 kilometers, which is 3 kilometers longer than River Bend",
        "River Bend at 9 kilometers, which is longer than Summit Ridge at 6 kilometers",
        "Both trails measure 5 kilometers because they begin at the same trailhead",
      ],
      correct: 0,
    },
    show: {
      prompt: "Using a map with a scale bar of 1 bar = 50 miles, a student measures straight from Harbor City to three towns: Milltown is 1 bar, Riverview is 3 bars, and Lakeport is 2 bars. Which order ranks the towns from closest to farthest from Harbor City?",
      choices: [
        "Riverview (150 mi), Lakeport (100 mi), Milltown (50 mi)",
        "Milltown (50 mi), Lakeport (100 mi), Riverview (150 mi)",
        "Lakeport (50 mi), Milltown (100 mi), Riverview (150 mi)",
      ],
      correct: 1,
      rubric: {
        what: "measuring and ordering two or more map distances from a common starting point using a scale bar",
        notYet: "Guesses which destination is farther by visual estimate alone or ignores the map scale bar units.",
        partly: "Marks distances from the starting point with a strip or string, needing support to align zero on the scale bar and convert to miles or kilometers.",
        yes: "Accurately transfers measured segments to the scale bar, calculates each distance in the stated unit, and orders destinations from closest to farthest.",
      },
    },
  },

  "aivo.geography.3.explain-community-change": {
    materials: "paired historical and current town maps, dated street photographs, and local interview excerpts",
    teach:
      "Communities rarely stay frozen in time; buildings, roads, and open spaces change as residents' needs shift. Geographers verify how a neighborhood changed by comparing at least two dated sources from different years, such as a 1955 town map and a 2024 map, or a 1970 photograph paired with an elder's interview. Look closely at the same corner on both maps: in 1955, Oak Street ended at a wooden dairy barn and gravel lane, whereas the 2024 map shows Oak Street paved through to a public library and commuter bus stop. Pointing to a specific dated detail in both sources turns a story into solid geographic evidence.",
    guided: {
      prompt: "Compare two dated photographs of Riverfront Avenue. The 1968 photo shows two brick coal warehouses and railroad tracks along the riverbank. The 2023 photo shows a paved walking trail, kayak dock, and neighborhood park in the exact same bend of the river. Which statement best explains the change using source evidence?",
      choices: [
        "The river dried up completely after 1968 and moved to another town",
        "The 1968 and 2023 photos show that industrial warehouses were replaced by a public riverfront park and trail",
        "The 2023 photo proves the brick warehouses were never built near water",
      ],
      correct: 1,
      hint: "Name what appears in the earlier 1968 photo and contrast it with what stands in the same spot in 2023.",
    },
    practice: {
      prompt: "In a 2024 interview, retired grocer Mr. Alvarez recalls: 'When I opened my corner store in 1979, farm fields stretched behind Elm School; by 1998, four blocks of apartments stood there.' A 1978 aerial map confirms open farmland behind Elm School. What community change do both sources support?",
      choices: [
        "Elm School moved out of town during the 1990s",
        "Residents tore down apartment buildings to plant new farm fields",
        "Open farmland behind Elm School was developed into multi-block apartment housing",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each dated community source to the type of geographic change it directly documents.",
      pairs: [
        ["1940 and 2020 street maps showing a two-lane lane widened into a highway", "Transportation route expansion"],
        ["1965 photo of a corner shoe shop and 2022 photo of a community clinic at that address", "Building reuse or replacement"],
        ["1950 aerial view of woods and 2015 view of a neighborhood soccer complex", "Land-use change from forest to recreation"],
        ["1982 flood marker and 2010 map showing a new levee wall along the creek", "Community hazard protection upgrade"],
      ],
    },
    check: {
      prompt: "A student says, 'Our town has way more shops now than fifty years ago.' Which step gives credible geographic evidence for that statement?",
      choices: [
        "Count and mark retail storefronts on a 1975 downtown map and compare them with a current downtown map",
        "Ask a classmate whether downtown feels busier on Saturday mornings",
        "Draw a brand-new imaginary shopping mall on blank graph paper",
      ],
      correct: 0,
    },
    reteach:
      "To spot real community change without getting confused, anchor your eyes on one landmark that stayed in the same place—like a river bend, a main avenue, or an older school building. Put your left finger on that landmark in the older map or photo and check its year. Put your right finger on the exact same landmark in the newer map or photo. Now ask two questions: what was right next to my finger in the earlier year, and what is in that exact spot in the newer year? Naming both dates and both features gives a complete explanation.",
    transfer: {
      setting: "at a local history museum exhibit",
      prompt: "At the museum, you compare an 1895 streetcar route map with today's transit map of the same city center. The 1895 map shows horse-drawn streetcars stopping at the central market, while today's map shows electric light-rail tracks serving the same market plus an airport line. What does this pair of maps show?",
      choices: [
        "The city removed public transit after 1895 and closed its central market",
        "Transit technology shifted from horse-drawn streetcars to electric light rail and expanded to reach an airport",
        "An airport already operated beside the horse-drawn streetcar stable in 1895",
      ],
      correct: 1,
    },
    show: {
      prompt: "Look at two dated community maps of Cedar Creek. The 1980 map shows a single wooden footbridge across the creek and an empty quarry to the east. The 2024 map shows a two-lane concrete bridge with bike lanes and a restored wetland nature preserve where the quarry sat. Which explanation accurately cites the evidence?",
      choices: [
        "Cedar Creek kept the same wooden footbridge and open quarry from 1980 to 2024 without major rebuilding",
        "Between 1980 and 2024, the town removed a wetland nature preserve to dig a brand-new eastern rock quarry",
        "Between 1980 and 2024, a concrete bridge replaced the footbridge and a wetland preserve replaced the quarry",
      ],
      correct: 2,
      rubric: {
        what: "explaining a community change over time using specific details from dated maps, photos, or interviews",
        notYet: "Describes a community feature without comparing two time periods or without citing a source detail.",
        partly: "Identifies one real change between an older and newer source, needing a cue to name the specific dated source detail that proves it.",
        yes: "Compares two dated sources at the same location, clearly states a verified change, and points to concrete details from both time periods.",
      },
    },
  },

  "aivo.geography.3.explain-dam-changes": {
    materials: "cross-section river-and-dam diagrams, flow arrows, reservoir cards, and stakeholder role cards",
    teach:
      "Building a dam across a flowing river creates major changes both upstream (behind the dam wall) and downstream (below the dam wall). Upstream, trapped water spreads out into a deep lake called a reservoir, which stores drinking water for towns, supplies hydroelectric power, and floods low-lying riverbanks. Downstream, operators can release water steadily to irrigate dry farms and reduce sudden spring floods, though less natural silt reaches downstream fields. For migratory fish like salmon that swim upriver to lay eggs, a solid concrete wall blocks their journey unless engineers add a stepped fish ladder. A complete geographic look weighs changes for people, farms, and wildlife together.",
    guided: {
      prompt: "Look at a river diagram showing a newly built concrete dam. Upstream of the wall, a wide blue reservoir has formed; downstream, water flows through a controlled gate and into a farm canal. How does the dam change conditions for downstream farms during a dry summer?",
      choices: [
        "Downstream farms lose all access to river water forever",
        "Upstream fish automatically carry soil into the farm fields",
        "Controlled releases from the reservoir send steady irrigation water into farm canals",
      ],
      correct: 2,
      hint: "Follow the arrow leaving the dam gate into the side canal leading toward the crops.",
    },
    practice: {
      prompt: "Before a dam was built on Silver River, salmon swam sixty miles upstream every autumn to spawn in gravel beds. After the dam closed off the channel, salmon stopped appearing above the dam. Which change best explains what happened and how engineers often address it?",
      choices: [
        "The dam wall blocked fish migration, so engineers build stepped fish ladders around the barrier",
        "The reservoir made the river too salty for freshwater salmon to swim",
        "Salmon preferred walking overland across irrigated farm canals instead",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each effect of building a river dam to the group or river zone it mainly affects.",
      pairs: [
        ["Wide lake forms behind the concrete wall, covering former valley cabins", "Upstream reservoir zone"],
        ["Migrating fish need a stepped bypass channel to reach spawning gravel", "River fish"],
        ["Steady summer water flows into ditches watering valley orchards", "Downstream farms"],
        ["Turbines inside the dam generate electricity for nearby towns", "Local people and cities"],
      ],
    },
    check: {
      prompt: "A town considers building a dam upriver. One resident says, 'A dam only helps everyone with zero drawbacks.' Which geographic detail from a river model challenges that claim?",
      choices: [
        "The dam causes downstream irrigation ditches to dry out permanently during every single season",
        "The upstream reservoir floods valley habitats and can block migrating fish unless a fish ladder is added",
        "The dam forces river water to flow backward uphill away from all surrounding farms and valleys",
      ],
      correct: 1,
    },
    reteach:
      "Draw a simple vertical line across the middle of a river sketch to represent a dam wall, and label the left side Upstream and the right side Downstream. Water flows left to right and piles up against the wall on the Upstream side, creating a deep reservoir lake. On the Downstream side, operators open or narrow the gates to control how much water passes through. Now check three cards one by one: People (stored drinking water, electricity, flood control, yet flooded upstream homes), Farms (steady irrigation canals, yet less natural river mud), and Fish (blocked migration paths unless a fish ladder is installed).",
    transfer: {
      setting: "at a watershed town hall model",
      prompt: "At a community meeting, planners display a river model of a proposed dam on Clear Creek. The diagram shows a reservoir lake covering a lowland trail upstream, a spillway feeding a city water pipe, and no fish passage on the blueprint. Which three-part summary accurately traces the effects for people, farms, and fish?",
      choices: [
        "People lose all drinking water access, downstream farms flood daily, and fish swim directly through the spillway",
        "Downstream farms move into the upstream reservoir, while towns and migrating fish see zero changes in river flow",
        "People gain stored city water, downstream farms get steady flow, and fish migration is blocked without a fish ladder",
      ],
      correct: 2,
    },
    show: {
      prompt: "Examine a labeled river-and-dam cross-section showing a deep reservoir above the wall, a hydroelectric powerhouse, a side irrigation gate below the wall, and a fish ladder beside the spillway. Which explanation accurately traces how the dam alters the river?",
      choices: [
        "An upstream reservoir supplies town power, downstream gates feed farms, and the fish ladder aids migrating fish",
        "Water piles into a deep lake below the wall while drying out the upstream riverbed and blocking irrigation gates",
        "Upstream and downstream depths stay unchanged so towns, irrigated farms, and migrating fish experience no flow shift",
      ],
      correct: 0,
      rubric: {
        what: "tracing upstream and downstream changes caused by a dam for people, fish, and farms",
        notYet: "Confuses upstream reservoir and downstream flow or names an effect for only one group without linking to the river diagram.",
        partly: "Identifies the reservoir and downstream reach and explains changes for one or two groups, needing a cue to connect all three (people, fish, farms).",
        yes: "Accurately locates upstream and downstream zones on the diagram and explains concrete flow or access changes for people, fish, and farms.",
      },
    },
  },

  "aivo.geography.3.explain-river-shaping": {
    materials: "sand-and-water stream tables, sequence diagram cards, erosion/deposition labels, and landform photos",
    teach:
      "Moving river water is a patient sculptor that both removes earth and builds new land. High on a steep slope, swiftly flowing water carries gritty sand and pebbles that scrape away rock and soil—a process called erosion. Over thousands of years, erosion cuts downward to carve steep-sided valleys and deep canyons. When that same river reaches flat lowland and empties into a calm lake or ocean, the current slows down and can no longer carry its load of mud and silt. Dropping that sediment layer by layer is called deposition, which builds a broad, fan-shaped landform called a delta at the river's mouth.",
    guided: {
      prompt: "In our stream-table model, water pours down a steep sandy ramp into a flat pan of still water at the bottom. Where does the water erode a narrow valley, and where does it deposit sand into a fan-shaped delta?",
      choices: [
        "Erosion carves a valley on the steep upper ramp, and deposition builds a delta where water slows in the flat pan",
        "Deposition carves a valley on the steep upper ramp, and erosion builds a delta in the still pan",
        "Erosion and deposition only happen when the water is completely frozen solid",
      ],
      correct: 0,
      hint: "Swift water on a steep slope picks up and removes sand; slower water entering a calm basin drops sand.",
    },
    practice: {
      prompt: "Look at three river sequence cards: Card 1 shows a steep mountain gorge with rushing water; Card 2 shows a winding middle river; Card 3 shows muddy channels fanning out into a calm bay with new mudbars. Which process builds the landform shown on Card 3?",
      choices: [
        "Erosion scraping away the bay floor to deepen a canyon",
        "Deposition dropping carried silt as the river current slows at the bay",
        "Earthquakes folding dry desert sand into tall snowcapped peaks",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each river action or location to whether it represents erosion (wearing away) or deposition (dropping material).",
      pairs: [
        ["Swift mountain current scraping sand from canyon walls", "Erosion"],
        ["Slow water dropping silt at a river mouth to build a delta", "Deposition"],
        ["Rushing stream cutting a deeper V-shaped valley along a steep slope", "Erosion"],
        ["Mud and pebbles settling on the calm inside bend of a lowland river", "Deposition"],
      ],
    },
    check: {
      prompt: "After a heavy rainstorm, a muddy river flows into a quiet reservoir lake and a brown fan of new sand appears right where the stream enters the lake. Why did the sand settle in that exact spot?",
      choices: [
        "The lake pushed the sand uphill back toward the mountain ridge",
        "The sand evaporated into clouds as soon as it touched lake water",
        "The moving river slowed down upon entering still lake water and dropped its sediment",
      ],
      correct: 2,
    },
    reteach:
      "Picture carrying a handful of small gravel while jogging briskly versus standing still. When water rushes down a steep hill, it has enough energy to lift and carry sand grains away—remember E for Erosion means Earth exits that spot, carving out a valley. When the river reaches flat ground or enters a calm sea, its energy drops and it lets go of its heavy load—remember D for Deposition means Dirt drops down, building up a delta fan. Follow the slope from steep to flat to predict which landform forms where.",
    transfer: {
      setting: "examining a satellite river photo",
      prompt: "A satellite photo of the Mississippi River shows rocky bluffs carved along steep upstream tributaries and a broad triangle of new marshy islands extending into the Gulf of Mexico at the river mouth. Which statement correctly links both landforms to river processes?",
      choices: [
        "Upstream erosion carved valleys and bluffs, while downstream deposition of river silt built the delta at the mouth",
        "Upstream deposition built the rocky bluffs, while ocean waves eroded the delta outward into the Gulf",
        "Both the steep bluffs and the marshy mouth formed only from wind blowing across dry meadows",
      ],
      correct: 0,
    },
    show: {
      prompt: "In a four-stage stream sequence, Stage 1 shows a flat sandy hill with a trickle; Stage 2 shows a deeper V-shaped notch on the slope; Stage 3 shows muddy water entering a calm pool; Stage 4 shows a fan-shaped sand apron growing in the pool. Which pair accurately labels the processes at Stages 2 and 4?",
      choices: [
        "Stage 2 shows deposition building a delta; Stage 4 shows erosion carving a valley",
        "Stage 2 shows erosion carving a valley; Stage 4 shows deposition building a delta",
        "Both Stage 2 and Stage 4 show erosion removing sand from the calm pool",
      ],
      correct: 1,
      rubric: {
        what: "linking river erosion to valleys and river deposition to deltas using models or sequence cards",
        notYet: "Swaps erosion and deposition or describes valleys and deltas without linking them to water speed and slope.",
        partly: "Identifies either the erosion site or the deposition site accurately, needing a prompt to explain why slower water builds a delta.",
        yes: "Correctly locates erosion on steeper stretches carving valleys and deposition at slower mouths building deltas, explaining sediment movement clearly.",
      },
    },
  },

  "aivo.geography.3.group-region-traits": {
    materials: "place attribute cards, regional sorting mats, dry-erase boundary markers, and variable tables",
    teach:
      "A geographic region is a group of places linked by at least one shared characteristic, such as an ocean coastline, a dry climate, or high mountain terrain. To group places fairly, geographers first name the exact rule—for example, 'Places that receive less than 12 inches of rain each year.' Next, we check every place on our table against that exact same rule. Tucson (11 inches), Las Vegas (4 inches), and El Paso (9 inches) all qualify for the Dry Climate Region, whereas Seattle (38 inches) is left out because its rainfall is far higher. Naming both the shared trait and why an excluded place does not fit keeps our region clear.",
    guided: {
      prompt: "Check this table of four places: Bayport (ocean coast, 42 in. rain), Saltcliff (ocean coast, 14 in. rain), Harborview (ocean coast, 39 in. rain), and Pinecrest (inland mountains, 45 in. rain). If we define a Coastal Region by the trait 'borders an ocean,' which place must be excluded?",
      choices: [
        "Saltcliff, because it gets less rain than Bayport",
        "Pinecrest, because it lies inland and does not border an ocean",
        "Harborview, because it has fewer inches of rain than Pinecrest",
      ],
      correct: 1,
      hint: "Focus strictly on the chosen regional rule—'borders an ocean'—rather than rainfall.",
    },
    practice: {
      prompt: "Four towns are listed with their average elevation and yearly snowfall: Summitville (7,200 ft, 140 in. snow), Timberline (6,800 ft, 125 in. snow), Meadowbrook (900 ft, 12 in. snow), and Ridgeline (7,500 ft, 160 in. snow). You group Summitville, Timberline, and Ridgeline into one region. What shared trait defines your group, and which town is excluded?",
      choices: [
        "Low-elevation farming valleys; Ridgeline is excluded",
        "Warm coastal beaches; Timberline is excluded",
        "High mountain elevation above 6,000 feet; Meadowbrook is excluded",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each set of grouped places to the single shared regional trait that links them.",
      pairs: [
        ["Oregon Coast, Maine Coast, and Florida Keys", "Borders an ocean coastline"],
        ["Phoenix, Tucson, and Yuma (all under 12 inches of yearly rain)", "Arid desert climate"],
        ["Denver, Leadville, and Aspen (all above 5,000 feet)", "High mountain elevation"],
        ["Kansas, Nebraska, and Iowa prairies", "Broad flat grassland terrain"],
      ],
    },
    check: {
      prompt: "A student creates a 'Wet Forest Region' using the rule 'more than 40 inches of rain per year and dense trees.' She places Olympic Peninsula (90 in., dense spruce), Smoky Mountains (55 in., dense oak), and Death Valley (2 in., desert scrub) inside the region. Which fix makes her region accurate?",
      choices: [
        "Remove Death Valley because its 2 inches of rain and desert scrub do not match the rule",
        "Remove Smoky Mountains because its 55 inches of yearly rainfall is much lower than 90 inches",
        "Adjust the region rule to include all three places even though Death Valley has desert scrub",
      ],
      correct: 0,
    },
    reteach:
      "Grouping places into a region works just like sorting books onto labeled shelves. First, write your shelf label clearly—only one rule at a time, like 'Has an Ocean Coastline' or 'Averages Under 15 Inches of Rain.' Second, hold up one place card at a time and read ONLY the row that matches your label. If it fits the rule, place it inside the region circle; if it does not fit, set it outside the circle as an excluded place. Checking every card against the exact same variable keeps your region honest and clear.",
    transfer: {
      setting: "organizing a state travel guide",
      prompt: "An editor wants one guide chapter for 'Great Lakes Shoreline Towns.' The candidate table lists Marquette (Lake Superior shore), Erie (Lake Erie shore), Duluth (Lake Superior shore), and Omaha (Missouri River plains, 400 miles from any Great Lake). Which grouping fits the chapter's regional trait?",
      choices: [
        "Include Marquette, Erie, Duluth, and Omaha because every town sits near a freshwater lake or river",
        "Group Marquette, Erie, and Duluth as Great Lakes towns and leave out inland Omaha",
        "Group Omaha, Duluth, and Marquette together while excluding Erie because Erie sits farther east",
      ],
      correct: 1,
    },
    show: {
      prompt: "Look at a five-town dataset: Mesa Verde (9 in. rain, rocky canyon), Red Rock (7 in. rain, desert flat), Sun Valley (10 in. rain, sandy basin), Fernwood (52 in. rain, coastal forest), and Canyon Rim (8 in. rain, dry plateau). Which response correctly defines a Dry Climate Region from this table?",
      choices: [
        "Group Fernwood, Mesa Verde, and Sun Valley together because all three receive more than 8 inches of rain",
        "Include all five listed towns inside the region because every town appears together in the same climate table",
        "Group Mesa Verde, Red Rock, Sun Valley, and Canyon Rim (10 in. or less rain) and exclude rainy Fernwood",
      ],
      correct: 2,
      rubric: {
        what: "grouping places into a region by one stated shared trait and identifying an excluded place",
        notYet: "Groups places arbitrarily without naming a shared map trait or includes places that contradict the chosen trait.",
        partly: "Names a shared trait and groups most qualifying places, needing a cue to verify and point out the excluded place.",
        yes: "States a clear regional trait, accurately groups all qualifying places from the data, and identifies an excluded place with its contrasting evidence.",
      },
    },
  },

  "aivo.geography.3.lay-out-event": {
    materials: "classroom and courtyard floor-plan maps, movable station tokens, accessibility route strips, and safety icons",
    teach:
      "Planning where stations belong on a room or yard map is practical geography in action. Before placing a single table, check fixed map clues: entrance ramps, emergency exits, electrical outlets, sinks, and wide walkways so students using wheelchairs, walkers, or strollers can roll smoothly between every stop. For a class geography fair, placing the welcome sign-in desk near the main accessible entrance guides visitors inside without crowding the doorway. Putting the water-table river model near the floor drain and sink prevents slippery puddles across the main aisle, while placing the quiet map-reading nook away from the noisy drum display helps everyone concentrate.",
    guided: {
      prompt: "Look at a gym floor plan for Family Geography Night. The main ramp door is on the south wall, the emergency exit is on the north wall, a sink sits in the northeast corner, and electrical outlets line the west wall. Where should you place the muddy stream-table station, and why?",
      choices: [
        "Directly across the north emergency exit so any spilled water drains easily into the outdoor hallway",
        "Right inside the south ramp doorway so incoming visitors can wash their hands immediately on entry",
        "Near the northeast sink with a wide aisle so water stays close and exits stay clear",
      ],
      correct: 2,
      hint: "Keep exits and ramps completely clear, and match wet activities to water and cleanup access.",
    },
    practice: {
      prompt: "You are placing three stations in a courtyard with a wide paved perimeter path, a sunny grassy lawn, and a shaded pavilion with outlets. Station 1 is an audio-story listening table; Station 2 is a chalk compass-rose activity; Station 3 is a sun-shadow sundial demo. Which placement uses the yard's physical clues best?",
      choices: [
        "Audio table at the shaded outlets, chalk compass on the paved path edge, sundial on sunny grass",
        "Sundial beneath the shaded pavilion roof, audio table on sunny grass with no power, chalk on lawn",
        "Audio table, chalk compass, and sundial all clustered right beside the narrow courtyard entrance ramp",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each class event station to the room or yard map feature that best supports its placement.",
      pairs: [
        ["Clay relief-map sculpting table", "Near the sink for easy handwashing"],
        ["Digital globe projector station", "Along the wall with power outlets"],
        ["Quiet audio-map listening corner", "Across the room from the loud demonstration stage"],
        ["Welcome map and schedule pickup", "Just inside the wide accessible entrance with open circulation space"],
      ],
    },
    check: {
      prompt: "On a draft room map for a school fair, a team places the craft table tightly against the only ramp leading into the auditorium, leaving just 18 inches of space. What is the strongest geographic reason to move that table?",
      choices: [
        "Craft supplies will catch brighter stage lighting if placed against the back auditorium curtain",
        "Blocking the ramp narrows the accessible path and creates a safety bottleneck at the entrance",
        "Event tables should always sit in the center of the floor regardless of doors, sinks, or exits",
      ],
      correct: 1,
    },
    reteach:
      "Treat a room or yard map like a mini city plan with three checks: Access, Resources, and Safety. First, trace a wide, unbroken walkway from the main entrance to every station and out to every emergency exit—nothing may sit on that safety path. Second, mark fixed utilities like sinks, outlets, shade, or sunlight. Third, drop each station token beside the utility it needs while keeping noisy spots away from quiet spots. If a visitor using a wheelchair can visit all three stations comfortably without squeezing past hazards, your layout succeeds.",
    transfer: {
      setting: "setting up an outdoor field day",
      prompt: "For a schoolyard Geography Field Day, you must place a water-refill station, a map-puzzle shade tent, and a giant painted US map game on the playground map. The drinking fountain is near the east fence, a large oak tree shades the west grass, and wide open blacktop fills the center. Which layout works best?",
      choices: [
        "Painted map under the west oak tree roots, puzzle tent on the hot blacktop, and water far from the east fence",
        "Water refills, map puzzles, and giant map game all lined up inside the narrow bike-rack alley near the buses",
        "Water refills by the east fountain, puzzles under west oak shade, and the giant map on open blacktop",
      ],
      correct: 2,
    },
    show: {
      prompt: "Review three proposed layouts for a three-station museum walk in a school multipurpose room with a south accessible entrance, a north fire exit, west wall outlets, and an east washbasin. Which layout satisfies access, resource, and safety clues?",
      choices: [
        "Welcome desk by south aisle, video at west outlets, clay table by east basin, north exit clear",
        "Clay table across the north fire exit, video station beside the east washbasin, welcome table on the ramp",
        "Welcome desk, video station, and clay table lined side by side directly across the main south entrance door",
      ],
      correct: 0,
      rubric: {
        what: "planning accessible, safe station placement on a room or yard map with geographic justification",
        notYet: "Places stations blocking exits or accessible aisles, or ignores fixed room features like sinks, outlets, and shade.",
        partly: "Places three stations with an open path, needing a prompt to justify a placement using safety, access, or utility clues.",
        yes: "Arranges all three stations along a clear accessible route while matching fixed map clues and explaining the choice using access, space, or safety reasons.",
      },
    },
  },

  "aivo.geography.3.map-community-land-use": {
    materials: "community grid maps, land-use symbol tokens (homes, shops, farms, parks), and traffic count tables",
    teach:
      "When you look down on a town from above, land is organized by how people use it—called land use. Residential areas hold houses and apartments; commercial areas hold shops, cafes, and offices; agricultural areas hold crop fields and pastures; and recreational areas hold parks and playgrounds. By marking each land use on a community map and overlaying bus lines, crosswalks, or foot-traffic counts, geographers can identify the busiest hub. Usually the busiest spot sits where main roads, sidewalks, and transit routes intersect beside dense shops and community services, rather than out along a quiet dead-end farm lane.",
    guided: {
      prompt: "On a community map of Maplewood, Row 1 has wide cornfields, Row 2 has quiet tree-lined houses, Row 3 has Main Street's grocery, bakery, library, and three intersecting bus routes, and Row 4 has a wooded riverside park. A Saturday count records 420 visitors on Main Street, 95 in the park, 40 on residential lanes, and 12 by the cornfields. Which area is busiest, and what map clue supports it?",
      choices: [
        "Main Street's commercial row, supported by three intersecting bus routes and 420 recorded visitors",
        "Row 1's cornfields, because fields cover the largest green rectangle on the map",
        "Row 2's quiet houses, because every house has its own front yard",
      ],
      correct: 0,
      hint: "Compare both the intersecting route lines and the Saturday visitor counts across all four land-use areas.",
    },
    practice: {
      prompt: "You are adding four symbols to a blank community map: Homes, Shops, Farm, and Park. The map shows rich flat soil at the edge of town, a creek with shade trees near the neighborhood, a central square where four paved avenues meet, and quiet side streets just north of the square. Which placement matches typical community land use?",
      choices: [
        "Farm in the central avenue square and Shops out on the edge of the plowed soil",
        "Shops at the central square, Homes on the side streets, Park along the shaded creek, and Farm on the outer flat soil",
        "Park inside the grocery store and Farm across every paved avenue intersection",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each community place to the land-use category it belongs in on a town map.",
      pairs: [
        ["Apartment buildings and family houses on Cedar Lane", "Residential (homes)"],
        ["Grocery store, hardware shop, and neighborhood cafe", "Commercial (shops)"],
        ["Apple orchards and vegetable fields outside town", "Agricultural (farms)"],
        ["Playground, soccer meadow, and shaded walking trail", "Recreational (parks)"],
      ],
    },
    check: {
      prompt: "A student points to the huge farm area on the edge of a community map and claims it must be the busiest spot in town because it takes up the most space. How do route clues and observation counts test that claim?",
      choices: [
        "Larger shaded blocks on a map always guarantee larger crowds of shoppers",
        "Observation counts only apply to indoor buildings and never to outdoor places",
        "Space size does not equal crowd size; busy hubs appear where routes converge and visitor counts peak, such as downtown shops",
      ],
      correct: 2,
    },
    reteach:
      "Imagine coloring a town map with four crayons: yellow for Homes, red for Shops, brown for Farms, and green for Parks. Put green along streams or open neighborhood space for play, brown on wide outer land for growing food, yellow along calm streets for living, and red where main roads and bus stops cross so lots of people can reach stores easily. To find the busiest spot, do not just look for the biggest colored patch—trace where the most road and path lines meet and check any people-count numbers in the legend.",
    transfer: {
      setting: "reviewing a neighborhood bike-rack map",
      prompt: "Town planners want to add twenty new public bike racks in the busiest part of Cedarville. Their land-use and path map shows 310 hourly walkers at Station Plaza (shops + train stop + 4 sidewalks), 65 at Willow Park, 25 on Oak Lane homes, and 8 at North Farm. Where should the racks go first?",
      choices: [
        "Station Plaza, where shops, the train stop, four sidewalks, and 310 hourly walkers concentrate",
        "North Farm, because open fields have the fewest sidewalks and 8 walkers",
        "Oak Lane dead-end, because fewer people pass by to see the racks",
      ],
      correct: 0,
    },
    show: {
      prompt: "On a completed land-use model of Brookside, homes line West Street, a wheat farm sits along the north border, a playground park follows South Creek, and shops cluster at Center Crossing where the highway, bus line, and three bike paths meet (510 daily visitors). Which analysis accurately reads this map?",
      choices: [
        "The north wheat farm is busiest because farm markers sit near the top of the page",
        "Center Crossing's shop district is the busiest spot, supported by converging routes and 510 daily visitors",
        "South Creek Park is a commercial zone because people walk along its trail",
      ],
      correct: 1,
      rubric: {
        what: "placing residential, commercial, agricultural, and park markers on a community map and justifying the busiest area",
        notYet: "Places land-use markers inconsistently or names the busiest area without referencing routes or observation counts.",
        partly: "Places all four land-use categories accurately on the map, needing a cue to cite path intersections or visitor data for the busiest spot.",
        yes: "Accurately maps homes, shops, farms, and parks and justifies the busiest area using converging routes or supplied observation counts.",
      },
    },
  },

  "aivo.geography.3.map-state-landforms": {
    materials: "state physical relief maps, raised tactile landform models, elevation color keys, and state landmark tags",
    teach:
      "A physical relief map shows the shape and height of the land across a state using color shading, contour lines, or raised textures you can feel with your fingertips. Always check the map key before naming a landform! On a typical relief map, green marks low, flat plains or river valleys; yellow and tan mark rolling hills or mid-elevation plateaus; and brown, orange, or purple mark rugged mountain ranges. For example, on a relief map of California, brown ridges along the east trace the high Sierra Nevada mountains, while a long green oval down the middle marks the flat Central Valley. Reading the color or tactile key lets you locate major landforms accurately across any state.",
    guided: {
      prompt: "Examine a physical relief map of Colorado. The elevation key shows pale green/yellow for 3,500–5,000 ft plains and dark brown/white for peaks above 10,000 ft. The eastern third of Colorado is shaded pale yellow, and a wide band through central and western Colorado is dark brown with white peaks. Which landforms do those two shaded zones show?",
      choices: [
        "Ocean beaches in the east and low swampy islands in the west",
        "High plains in eastern Colorado and the tall Rocky Mountains across central and western Colorado",
        "A giant flat lake covering central Colorado and volcanoes along the eastern border",
      ],
      correct: 1,
      hint: "Match pale yellow on the east and dark brown/white in the center-west directly to the elevation key.",
    },
    practice: {
      prompt: "On a raised tactile relief map of North Carolina, the eastern region feels completely smooth and flat near the ocean, the middle region feels gently rolling, and the far western border has tall, steep ridges. Using the key (smooth = Coastal Plain, rolling = Piedmont hills, tall ridges = Blue Ridge Mountains), where are the Blue Ridge Mountains located?",
      choices: [
        "Along the flat eastern Atlantic shore",
        "Scattered only as tiny islands inside the central Piedmont",
        "Along the far western border of the state where the tallest ridges rise",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each physical relief map clue to the state landform it typically represents.",
      pairs: [
        ["Dark brown jagged band labeled above 9,000 feet", "High mountain range"],
        ["Wide flat green band near sea level along the ocean", "Coastal plain"],
        ["Long narrow green trough flanked by higher brown hills on both sides", "River valley"],
        ["Broad flat tan tabletop area elevated well above surrounding lowlands", "High plateau"],
      ],
    },
    check: {
      prompt: "A student looks at a state physical map and says, 'Green means forest and brown means dry desert everywhere on this map.' Why should the student recheck the map key?",
      choices: [
        "On elevation relief maps, green marks low land and brown marks high land, not trees or desert",
        "State relief maps use green only for farmland crops and brown strictly for paved highways",
        "Brown shading marks deep ocean trenches while green shading marks high snowy mountain peaks",
      ],
      correct: 0,
    },
    reteach:
      "Whenever you open a state landform map, point to the key box in the corner first—never guess what colors mean! Read the key from lowest to highest, like climbing a staircase: sea-level lowlands at the bottom (often green), middle hills or plateaus in the middle (yellow or tan), and mountain ranges at the top (brown or purple). If you are using a raised tactile model, glide your hand slowly from east to west and north to south, noticing where the surface stays flat like a tabletop versus where steep ridges rise under your fingers. Then name both the landform and its compass part of the state.",
    transfer: {
      setting: "planning a state road-trip exhibit",
      prompt: "A museum exhibit shows a relief map of Washington State. Its key marks green for lowland valleys, orange-brown for high mountain ranges, and tan for dry elevated plateaus. You see green around Puget Sound in the northwest, a tall orange-brown north-south ridge down the middle (the Cascades), and broad tan land across the east (Columbia Plateau). Which description accurately uses the key?",
      choices: [
        "Washington is a single flat coastal lowland from Puget Sound all the way to its eastern border",
        "Lowlands border Puget Sound, the Cascade Mountains run down the center, and a plateau spans the east",
        "The tallest mountain peaks line the eastern state border while a broad tan lowland surrounds Puget Sound",
      ],
      correct: 1,
    },
    show: {
      prompt: "Using a state physical map of California with an elevation key (green = low valley, dark brown = high mountains, light tan = desert basin), you trace a flat green strip through the middle, a tall dark-brown chain along the east side, and tan basins in the southeast. Which statement correctly locates two named landforms using the key?",
      choices: [
        "Dark-brown shading shows deep valleys below sea level, while tan marks snowy coastal mountains",
        "Green shading marks high forested mountain ranges down the center, while brown marks flat coastal plains",
        "The green strip marks the Central Valley, and the dark-brown eastern chain marks the Sierra Nevada",
      ],
      correct: 2,
      rubric: {
        what: "locating two or more major landforms on a state relief map using its color, contour, or tactile key",
        notYet: "Misreads elevation colors as vegetation or water, or names landforms without referencing their mapped positions.",
        partly: "Locates one major state landform accurately using the relief key, needing a cue to find and explain a second landform area.",
        yes: "Accurately identifies two or more named landform areas on a state map and explains how the color, contour, or tactile key confirms each location.",
      },
    },
  },

  "aivo.geography.3.match-homes-climate": {
    materials: "house cross-section diagrams, climate cards (alpine snow, arid desert, river floodplain, humid tropics), and feature tags",
    teach:
      "People around the world adapt house designs to solve the specific weather challenges of their local climate. In snowy alpine mountains, builders construct steeply pitched roofs so heavy snow slides off instead of crushing the rafters. In hot, dry desert towns, thick adobe or mud-brick walls with small shaded windows block blazing midday heat and hold gentle warmth during chilly desert nights. Along tropical river deltas prone to seasonal monsoon floods, families raise timber houses on sturdy stilts so floodwaters pass safely underneath while breezes cool the floor. Looking at a building's roof, walls, and foundation reveals clues about the climate it handles.",
    guided: {
      prompt: "Look at Cross-Section A: a house built with a very steep A-frame metal roof and triple-pane insulated windows. Which climate card matches Cross-Section A, and what problem does the steep roof solve?",
      choices: [
        "Hot dry desert, because steep metal roofs collect scarce rainwater for gardens",
        "Warm coastal marsh, because steep roofs stop tidewater from rising into doorways",
        "Heavy-snow mountain climate, because the steep slope lets heavy snow slide off safely",
      ],
      correct: 2,
      hint: "Think about what heavy winter precipitation would pile dangerously on a flat roof.",
    },
    practice: {
      prompt: "Compare two house diagrams for a river-delta village that experiences five feet of seasonal floodwater during summer monsoons. Design 1 has a basement dug underground. Design 2 stands on eight-foot concrete and timber stilts with wide overhanging eaves. Which design fits this climate and why?",
      choices: [
        "Design 2, because elevated stilts keep living rooms above floodwater and wide eaves shed heavy rain",
        "Design 1, because an underground basement stops monsoon rain from touching the yard",
        "Design 1, because flat roofs with no overhang keep water flowing straight into basements",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each house design feature to the local climate challenge it helps solve.",
      pairs: [
        ["Steeply sloped roof with strong rafters", "Heavy winter snowfall"],
        ["Thick adobe mud-brick walls and small deep-set windows", "Intense desert daytime heat and cool nights"],
        ["Raised pilings or stilts under the main floor", "Seasonal river or coastal flooding"],
        ["Wide shaded verandas and louvered window vents", "Hot, humid air needing steady breezes"],
      ],
    },
    check: {
      prompt: "Why do traditional homes in hot, dry desert regions often have flat roofs and light-colored thick walls instead of dark metal steep roofs?",
      choices: [
        "Desert valleys receive heavy winter blizzards that collapse flat wooden roof beams",
        "Light thick walls reflect sun and slow daytime heat, while flat roofs fit scarce rain",
        "Flat roofs collect cool humid air indoors while thin glass walls block blowing desert sand",
      ],
      correct: 1,
    },
    reteach:
      "To match a house to its climate, play detective on three parts of the building: the Roof, the Walls, and the Base. Ask what weather trouble each part fights! A super-steep roof fights heavy snow weight. Thick earth or stone walls with small windows fight scorching desert sun. Open shutters and big porch roofs fight sticky tropical heat and driving rain. Tall stilts under the base fight rising floodwater. Once you name the weather problem and the building part that blocks it, you have a solid geographic reason.",
    transfer: {
      setting: "designing a field-station cabin",
      prompt: "Scientists are building a small weather station in a hot, humid rainforest with daily downpours and sticky air. Which pair of architectural features best suits this environment?",
      choices: [
        "Small sealed windows with flat flush roofs and an underground basement built into the soil",
        "Dark insulated steel walls built directly on river mud to hold afternoon warmth inside",
        "Wide eaves to shed heavy rain plus raised floors and screened vents for cooling breezes",
      ],
      correct: 2,
    },
    show: {
      prompt: "You are given two climate cards—Card 1: Snowy Northern Valley (110 in. annual snow, subzero winds) and Card 2: Arid Southwest Basin (105°F summers, 8 in. annual rain)—along with two building cross-sections. Which matching pair with reasoning is accurate?",
      choices: [
        "Steep insulated cabins fit Card 1 to shed snow, and thick light-colored adobe fits Card 2 to slow heat",
        "Open stilt huts with screened walls fit Card 1 for airflow, and steep metal roofs fit Card 2 for winter snow",
        "Thin uninsulated tents fit Card 1 for easy packing, and underground ice cellars fit Card 2 to block rain",
      ],
      correct: 0,
      rubric: {
        what: "matching house designs to local climates and explaining the weather problem each feature solves",
        notYet: "Pairs building designs with mismatched climates or names a feature without connecting it to rain, heat, snow, or cold.",
        partly: "Matches two house diagrams to their climates accurately, needing a prompt to explain how one feature handles rain, heat, or cold.",
        yes: "Accurately pairs each house cross-section with its matching climate and clearly explains the specific weather problem each building feature solves.",
      },
    },
  },

  "aivo.geography.3.sort-push-pull": {
    materials: "two-way migration sorting mats (origin pressure, destination attraction, both) and family story cards",
    teach:
      "When people move from one place to another, geographers look closely at two directions of reasons: push factors (origin pressures that make staying difficult) and pull factors (destination attractions that draw people toward a new place). For example, a severe drought that dries up crops is a push factor at the origin, while a new medical clinic hiring workers in a neighboring city is a pull factor at the destination. Often a real migration story contains BOTH at once: a family might leave a river town after repeated spring floods (origin pressure) and specifically choose a highland town because relatives live there and schools have robotics clubs (destination attraction).",
    guided: {
      prompt: "Read this story card: 'After the timber mill in Pine Hollow closed, Jonah's parents could no longer find local work, so the family moved to River City.' Is the closed timber mill an origin pressure (push), a destination attraction (pull), or both?",
      choices: [
        "Origin pressure (push factor), because losing jobs in Pine Hollow pressed the family to leave",
        "Destination attraction (pull factor), because the closed mill invited people to move into Pine Hollow",
        "Neither, because work opportunities never influence where families live",
      ],
      correct: 0,
      hint: "Ask whether the closed mill happened in the town they left (origin) or the city they moved toward (destination).",
    },
    practice: {
      prompt: "Read this migration card: 'Elena's family enjoyed their small town, yet they moved to Oakville because Oakville opened a state university with a program Elena's older brother wanted and Grandma lived two blocks away.' How should this story's reasons be classified?",
      choices: [
        "Only origin pressures forcing them out of their old town",
        "Destination attractions (pull factors) drawing them specifically toward Oakville",
        "Natural disaster push factors caused by flooding in Oakville",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each migration reason from a family's story to whether it acts as an origin pressure (push), a destination attraction (pull), or both combined.",
      pairs: [
        ["Repeated coastal hurricanes damaged houses in the hometown", "Origin pressure (push)"],
        ["A new renewable-energy plant in another state offers good wages", "Destination attraction (pull)"],
        ["A long drought dried up farm wells in the home valley", "Origin pressure (push)"],
        ["Leaving an overcrowded city after rent doubled to join family in a quieter town with open jobs", "Both push and pull"],
      ],
    },
    check: {
      prompt: "Read this story: 'Severe wildfires burned the pastureland outside Sam's hometown, and Sam's aunt offered his parents jobs at her bakery in Harbor Bend.' Why does a geographer classify this story under 'Both' rather than only one side?",
      choices: [
        "Because Sam visited Harbor Bend once before moving, which always counts as both push and pull",
        "Because Harbor Bend also suffered severe pastureland wildfires right beside his aunt's bakery",
        "Because wildfire losses pushed them from home while family and bakery jobs pulled them to Harbor Bend",
      ],
      correct: 2,
    },
    reteach:
      "Use two big directional arrows on your desk to sort migration stories: a red arrow pointing OUT of the old place labeled 'Origin Pressure (Push)' and a green arrow pointing INTO the new place labeled 'Destination Attraction (Pull).' As you read a story, underline every reason mentioned. Ask: 'Did this trouble happen in the place they left?'—put it on the red OUT arrow. Ask: 'Did this opportunity wait in the new place?'—put it on the green IN arrow. If a story has clues on both arrows, place the card in the middle 'Both' zone!",
    transfer: {
      setting: "analyzing historic family letters",
      prompt: "An 1885 letter from a farmer moving from Ohio to Oregon reads: 'Our creek flooded our corn three springs in a row, and letters from Uncle George say the Willamette Valley has rich soil and a brand-new rail depot.' How does this letter connect push and pull factors to specific places?",
      choices: [
        "Ohio creek floods acted as a push factor, while rich soil, relatives, and rail access pulled them to Oregon",
        "Uncle George's warning acted as a push from Oregon, while Ohio's flooded cornfields pulled them eastward",
        "The rail depot acted as a push factor leaving Ohio, while repeated floods pulled them toward Oregon",
      ],
      correct: 0,
    },
    show: {
      prompt: "Review three short migration stories: Story 1—a coastal factory shuts down so workers leave; Story 2—a nurse accepts a dream job near relatives in another city; Story 3—a prolonged dust storm ruins crops at home while a distant valley advertises irrigated orchard jobs. Which classification accurately sorts all three stories?",
      choices: [
        "Story 1: destination attraction (pull); Story 2: origin pressure (push); Story 3: origin pressure only",
        "Story 1: origin pressure (push); Story 2: destination attraction (pull); Story 3: both push and pull",
        "Story 1: both push and pull; Story 2: origin pressure (push); Story 3: destination attraction (pull) only",
      ],
      correct: 1,
      rubric: {
        what: "classifying migration reasons as origin pressure (push), destination attraction (pull), or both and linking each to its place",
        notYet: "Reverses push and pull factors or treats every reason in a two-part story as coming from only one place.",
        partly: "Accurately sorts simple push-only and pull-only stories, needing a cue to spot stories that combine both origin pressure and destination attraction.",
        yes: "Accurately classifies migration reasons across origin pressure, destination attraction, and combined stories and ties each factor to its specific origin or destination.",
      },
    },
  },

  "aivo.geography.3.sort-renewable-nonrenewable": {
    materials: "resource fact cards with formation timescales, two-column sorting boards, and sustainability scenario strips",
    teach:
      "Geographers sort natural resources into renewable and nonrenewable groups by checking how long nature takes to replace them relative to a human lifetime. Renewable resources—such as sunlight, blowing wind, flowing rivers, and replanted pine forests—can be replenished on human timescales of days, seasons, or decades. Nonrenewable resources—such as coal, crude oil, natural gas, and copper ore—took millions of years to form deep underground, so once mined and used they will not return within human lifetimes. Importantly, renewable does NOT mean unlimited: if people pump freshwater from an aquifer or log a forest faster than rain or seedlings can replace it, even a renewable resource can run dry locally.",
    guided: {
      prompt: "Check two resource fact cards. Card 1 says: 'Coal formed from buried ancient swamp plants over 300 million years.' Card 2 says: 'Pine timber trees can be replanted and grown to harvest size in about 30 years.' How should these two resources be sorted?",
      choices: [
        "Both coal and pine timber are renewable because both began from living forest plants",
        "Coal is nonrenewable (millions of years to form); pine timber is renewable (decades)",
        "Coal is renewable because mines hold deep seams, while timber is nonrenewable once cut",
      ],
      correct: 1,
      hint: "Compare 300 million years against 30 years—which one replaces itself within a human lifetime?",
    },
    practice: {
      prompt: "A valley pumps freshwater from an underground aquifer at twice the rate that yearly snowmelt and rain can refill it. Even though freshwater is classified as a renewable resource, what does this scenario show?",
      choices: [
        "Pumped freshwater loses its renewable status and turns into a nonrenewable mineral deposit",
        "Renewable supplies never drop locally because rain automatically matches any pumping rate",
        "Renewable does not mean unlimited—using water faster than rain refills it can run it low",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each natural resource to whether it is renewable on human timescales or nonrenewable.",
      pairs: [
        ["Sunlight hitting rooftop solar panels every day", "Renewable resource"],
        ["Natural gas formed underground over millions of years", "Nonrenewable resource"],
        ["Steady coastal winds turning turbine blades", "Renewable resource"],
        ["Iron ore mined from fixed rock deposits in Earth's crust", "Nonrenewable resource"],
      ],
    },
    check: {
      prompt: "A classmate places 'crude oil' in the Renewable pile and explains, 'More oil is still forming underground somewhere on Earth.' Why is crude oil classified as nonrenewable instead?",
      choices: [
        "Crude oil forms over millions of years, far too slowly to replace use on human timescales",
        "Crude oil is manufactured only in chemical refineries rather than forming in Earth's crust",
        "Crude oil floats solely on ocean waves and disappears whenever sunlight warms the surface",
      ],
      correct: 0,
    },
    reteach:
      "To decide whether a resource is renewable or nonrenewable, ask one timescale question: 'Can nature refill or regrow this within a human lifetime—days, years, or a few decades?' Sunlight, wind, moving water, and managed forests get a YES (renewable). Coal, oil, natural gas, and metal ores took millions of years or exist in fixed underground deposits, so they get a NO (nonrenewable). Then add one smart reminder: even renewable gifts like clean groundwater and timber still need careful conservation so we never use them up faster than nature replaces them.",
    transfer: {
      setting: "at a town energy planning display",
      prompt: "A town's display lists five local supplies: rooftop solar power, wind turbines on the ridge, coal hauled by train, sustainably replanted cedar lumber, and mined copper wire. Which grouping sorts all five accurately?",
      choices: [
        "Renewable: coal and mined copper; Nonrenewable: rooftop solar, ridge wind, and cedar lumber",
        "Renewable: solar, wind, and replanted cedar; Nonrenewable: coal and mined copper",
        "Renewable: all five supplies, because every single material comes naturally from Earth",
      ],
      correct: 1,
    },
    show: {
      prompt: "Look at five resource cards with replacement facts: wind (continuous daily), groundwater aquifer (refills over decades with rain), natural gas (millions of years), managed forest timber (regrows in 25–40 years), and aluminum ore (fixed rock deposit). Which explanation sorts them accurately and avoids the 'unlimited' myth?",
      choices: [
        "All five are nonrenewable because none of these supplies can be completely replaced within one single day",
        "Wind, groundwater, and timber are renewable and therefore can never decline locally no matter how heavily used",
        "Wind, groundwater, and timber are renewable while gas and ore are not, yet water and timber still need pacing",
      ],
      correct: 2,
      rubric: {
        what: "sorting natural resources as renewable or nonrenewable using replacement timescales without equating renewable with unlimited",
        notYet: "Misclassifies fossil fuels or ores as renewable, or claims renewable resources can never be depleted.",
        partly: "Sorts five named sources accurately into renewable and nonrenewable groups, needing a cue to justify one placement using formation time or refill limits.",
        yes: "Accurately sorts all five sources, justifies placements with renewal or formation timescales, and recognizes that renewable resources still need balanced stewardship.",
      },
    },
  },

  "aivo.geography.3.sort-weather-climate": {
    materials: "dated weather log cards, 30-year climate summary cards, highlighter strips, and two-column sorting boards",
    teach:
      "Weather and climate both talk about temperature, wind, and rain, yet they measure very different spans of time. Weather describes what the atmosphere is doing at a specific place right now, today, or over a few days—like 'On October 12, heavy hail fell in Omaha at 4:00 p.m.' Climate describes the usual pattern of a place calculated across many years, typically thirty years or more—like 'Over the past thirty years, Omaha averages cold snowy winters and warm humid summers.' Whenever you read a statement, circle the time clue first: one dated afternoon or week signals weather, whereas 'usually,' 'averages,' or 'over 30 years' signals climate.",
    guided: {
      prompt: "Compare two cards from Chicago's atmospheric records. Card A reads: 'On January 18, 2024, a blizzard dropped 9 inches of snow and winds reached 40 mph.' Card B reads: 'From 1991 to 2020, Chicago averaged 38 inches of snowfall each winter.' Which card describes climate, and what time clue proves it?",
      choices: [
        "Card A describes climate because 9 inches is a large snowstorm",
        "Both cards describe weather because both mention snow in Chicago",
        "Card B describes climate because it summarizes a 30-year winter average from 1991 to 2020",
      ],
      correct: 2,
      hint: "Look for the multi-year span ('1991 to 2020' and 'averaged each winter') versus one single date.",
    },
    practice: {
      prompt: "Read this report: 'Although Seattle's climate averages cool, cloudy winters, this Thursday afternoon broke records with clear blue skies and 74°F sunshine.' Which part of the report describes weather?",
      choices: [
        "This Thursday afternoon's clear blue skies and 74°F sunshine",
        "Seattle's multi-year pattern of cool, cloudy winters",
        "Neither part, because sunshine never counts as weather",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each atmospheric record card to whether it describes short-term weather or long-term climate.",
      pairs: [
        ["Thunderstorms soaked Austin between 2:00 and 5:00 p.m. on May 6", "Weather"],
        ["Phoenix averages fewer than 9 inches of rain per year over 30 years", "Climate"],
        ["Tomorrow morning's forecast calls for dense fog and 48°F temperatures", "Weather"],
        ["Summers along Maine's coast are usually cool and breezy from June to August", "Climate"],
      ],
    },
    check: {
      prompt: "On a chilly April morning in Phoenix, it rains steadily for three hours and the temperature drops to 58°F. A student asks, 'Does this mean Phoenix no longer has a dry desert climate?' What is the accurate geographic answer?",
      choices: [
        "Yes, one rainy morning immediately changes a city's climate zone",
        "No, one rainy morning is a short-term weather event, while climate is measured across decades of averages",
        "Yes, unless the rain stops before noon on the exact same date",
      ],
      correct: 1,
    },
    reteach:
      "Think of weather as the outfit you choose for THIS morning, and climate as every seasonal piece hanging inside your whole closet. Look right at the calendar clue in every sentence! Words like 'today,' 'last Tuesday,' 'this weekend,' or a single date like 'March 4' point to a short snapshot—that is Weather. Words like 'usually,' 'every summer,' 'averages,' or a span like '1990–2020' describe a long-term pattern—that is Climate. Circle the time clue before placing any card.",
    transfer: {
      setting: "reading a national park travel brochure",
      prompt: "A brochure for Glacier National Park states: (1) 'July highs typically average 78°F with dry afternoons based on 30 years of ranger records.' (2) 'A passing cold front brought sleet to Logan Pass yesterday morning.' Which statement helps visitors understand the park's climate, and which reports recent weather?",
      choices: [
        "Statement 1 reports weather and Statement 2 describes the park's climate",
        "Both statements report weather because both happened in July",
        "Statement 1 describes climate using 30-year averages, while Statement 2 reports yesterday's weather",
      ],
      correct: 2,
    },
    show: {
      prompt: "You sort six cards about Miami and Minneapolis into Weather and Climate piles. Which completed pair correctly matches each card with its time clue?",
      choices: [
        "Weather: 'Miami recorded 3.2 inches of rain on September 9' (single date); Climate: 'Minneapolis winters average 20°F over 30 years' (multi-year average)",
        "Weather: 'Miami summers are usually hot and humid' (multi-year pattern); Climate: 'Minneapolis had light snow this morning' (single morning)",
        "Weather and Climate both require at least 30 years of dates before sorting any card",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing weather from climate statements by identifying short-term versus multi-year time clues",
        notYet: "Sorts statements by whether they mention rain or temperature instead of checking the time span described.",
        partly: "Sorts most weather and climate cards accurately, needing a prompt to underline the exact time clue in one card of each type.",
        yes: "Accurately sorts dated events as weather and multi-year averages as climate, citing the exact time clue supporting each category.",
      },
    },
  },

  "aivo.geography.3.trace-culture-sharing": {
    materials: "sourced story-map route strips, dated origin cards, carrier/route icons, and documented-vs-inferred tags",
    teach:
      "Foods, words, and games often travel far from where they first began as people trade, migrate, and share ideas across regions. For example, historians have documented that tomatoes were first domesticated in the Andes and Mesoamerica, carried across the Atlantic on 1500s Spanish ships to Europe, adopted into southern Italian cooking by the 1700s, and then brought in family recipes by Italian immigrants to United States cities in the late 1800s. When tracing culture sharing on a story map, we connect an earlier place to a later place through a real carrier or route—and we carefully separate documented paths backed by written logs or recipes from unverified guesses.",
    guided: {
      prompt: "A sourced word-history card traces the English word 'chocolate': (1) Aztec speakers in central Mexico used the Nahuatl word 'xocolātl' for a cacao drink; (2) 1500s Spanish letters recorded it as 'chocolate' when cacao crossed the Atlantic to Spain; (3) English cookbooks adopted 'chocolate' in the 1600s. What is the documented intermediary route in this story map?",
      choices: [
        "Spanish travelers and 1500s ships carried cacao and the word to Spain before English adopted it",
        "English merchants coined the word in London ports and later traded it westward to central Mexico",
        "Aztec traders sailed directly to London in 1600 without passing through Spain or Spanish letters",
      ],
      correct: 0,
      hint: "Look at Step 2 between central Mexico and 1600s English cookbooks.",
    },
    practice: {
      prompt: "Read a story map about paper folding (origami): Documented temple records show Buddhist monks carried papermaking from China through Korea to Japan around 610 CE, where Japanese artists developed ceremonial paper folding. A classmate guesses, 'Maybe Vikings sailed paper cranes to Canada in 700 CE too.' Which part of the map is documented and which is inferred?",
      choices: [
        "The Viking ocean journey to Canada is documented while the China-to-Japan route is only inferred",
        "The China-to-Korea-to-Japan monk route is documented, while the Viking story is an inference",
        "Both the temple monk route and the Viking sailing guess carry equal written historical evidence",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each step in a food or game's journey to its role on a culture-sharing story map.",
      pairs: [
        ["Andean and Mesoamerican farmers domesticating wild tomatoes", "Earlier origin location"],
        ["1500s merchant ships carrying seeds and recipes across the Atlantic", "Intermediary carrier or route"],
        ["Late-1800s Italian-American bakeries serving tomato-topped pizza in New York", "Later destination and adaptation"],
        ["A classmate's unverified guess about a secret tunnel between two continents", "Inferred or undocumented claim"],
      ],
    },
    check: {
      prompt: "Documented museum records show West African enslaved people brought okra seeds and cooking methods to the American South in the 1700s, helping shape dishes like gumbo. Why is naming the carrier or route essential on a culture-sharing map?",
      choices: [
        "Because naming a route confirms that identical crops grow naturally on every continent without travel",
        "Because naming a single route proves no other culture ever borrowed cooking ingredients afterward",
        "Because the carrier and route document how the food and knowledge actually traveled between places",
      ],
      correct: 2,
    },
    reteach:
      "Build every culture-sharing story map in three solid stepping stones: Start, Bridge, and New Home. Stone 1 (Start) marks the earlier documented place and time. Stone 2 (Bridge) names the real people or route—such as merchants, sailors, migrants, or written books—that carried the food, word, or game onward. Stone 3 (New Home) shows the later place where people used or adapted it. Finally, use a dashed line—never a solid line—for anything that is only guessed instead of proven by a dated record.",
    transfer: {
      setting: "building a school cultural cookbook map",
      prompt: "Your class traces the word 'banana' using encyclopedia entries: (1) West African Wolof speakers used a name like 'banaana'; (2) 1500s Portuguese traders along the West African coast recorded the word and carried banana plants to the Canary Islands and the Americas; (3) English speakers adopted 'banana' from Portuguese and Spanish trade lists. Which summary accurately reads this story map?",
      choices: [
        "It began in West Africa, moved via 1500s Portuguese trade to the Americas, and entered English lists",
        "English growers coined 'banana' in Europe first and shipped both plants and name back to West Africa",
        "Spanish ships bypassed West Africa completely and recorded the word solely from Canary Island farmers",
      ],
      correct: 0,
    },
    show: {
      prompt: "Look at a sourced story map for the game of chess: Documented texts place early chaturanga in India (around 600 CE), Persian court writings record shatranj (600s–700s), and Islamic trade and scholarship in Spain introduced chess to Europe (900s–1000s). A dashed arrow asks whether sailors carried chess straight from India to Iceland without written proof. Which statement distinguishes the documented path from an inference?",
      choices: [
        "All four stops—including the direct sea trip to Iceland—are equally verified by dated records",
        "Texts document India -> Persia -> Islamic Spain -> Europe, while the dashed Iceland arrow is inferred",
        "Written records show chess began in Europe around 1000 CE and spread eastward to Persia and India",
      ],
      correct: 1,
      rubric: {
        what: "tracing a shared food, word, or game across origin, carrier/route, and later location while distinguishing documented from inferred paths",
        notYet: "Reverses earlier and later locations or treats unverified guesses as documented historical routes.",
        partly: "Marks an earlier and later location with a connecting carrier or route, needing a cue to separate documented facts from an inferred path.",
        yes: "Accurately maps an earlier location, documented intermediary carrier/route, and later location, and clearly distinguishes documented evidence from inference.",
      },
    },
  },

  "aivo.geography.3.use-intermediate-directions": {
    materials: "eight-point compass rose overlays, labeled US regional maps, transparent direction grids, and start-to-end route arrows",
    teach:
      "The four main cardinal directions—north, south, east, and west—work well when a place lies straight up, down, left, or right. Often, though, a destination sits diagonally between two main points, so geographers use the four intermediate directions: northeast (between north and east), southeast (between south and east), southwest (between south and west), and northwest (between north and west). Always center your compass rose on the STARTING place first! On a standard US map, if you start in Kansas and head diagonally up and right toward Maine, you travel northeast; if you start in Kansas and head diagonally down and left toward Arizona, you travel southwest.",
    guided: {
      prompt: "Place the center of your compass rose on Kansas on a standard US map (north at top). To travel from Kansas to Washington State—which lies farther north and farther west—which intermediate direction do you travel?",
      choices: [
        "Southeast, because you move downward and right",
        "Northwest, because you move both north and west from Kansas",
        "Northeast, because Washington sits near the top right corner",
      ],
      correct: 1,
      hint: "Trace from Kansas upward (north) and left (west) toward Washington State, then combine those two words.",
    },
    practice: {
      prompt: "On a standard US map, start in Missouri and trace a straight line to Georgia, which lies farther south and farther east. Which intermediate direction describes traveling from Missouri to Georgia?",
      choices: [
        "Northwest",
        "Southwest",
        "Southeast",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Starting from Kansas in the center of a standard US map, match each destination state to the intermediate direction you travel to reach it.",
      pairs: [
        ["Kansas to Maine (north and east)", "Northeast"],
        ["Kansas to Florida (south and east)", "Southeast"],
        ["Kansas to Arizona (south and west)", "Southwest"],
        ["Kansas to Oregon (north and west)", "Northwest"],
      ],
    },
    check: {
      prompt: "Traveling from Colorado to Illinois heads northeast. If you turn around and travel back from Illinois to Colorado, which intermediate direction do you follow?",
      choices: [
        "Southwest, because reversing your start and end flips both north-south and east-west",
        "Northeast again, because the direction between two states never changes",
        "Northwest, because only the east-west half reverses on a return trip",
      ],
      correct: 0,
    },
    reteach:
      "Never rush intermediate directions—solve them in two calm steps using a clear compass rose! Step 1: put your finger right on the START place named after the word 'from.' Step 2: ask 'Do I go up (North) or down (South) to reach the end?' Write N or S first—north and south ALWAYS come first in the name! Step 3: ask 'Do I go right (East) or left (West)?' Write E or W second. Put them together: North + East = Northeast, South + West = Southwest. Checking start-to-end order stops accidental flips.",
    transfer: {
      setting: "navigating a state park trail map",
      prompt: "On a park map with north at the top, the Ranger Cabin sits in the center. Lookouts lie diagonally around it: Pine Peak sits up and right; Cedar Marsh sits down and left; Eagle Cliff sits up and left; Heron Cove sits down and right. Which direction leads from the Ranger Cabin to Cedar Marsh?",
      choices: [
        "Northeast, because Cedar Marsh sits above and right of the cabin",
        "Southwest, because reaching Cedar Marsh moves south and west from the cabin",
        "Southeast, because moving down and left points toward the east",
      ],
      correct: 1,
    },
    show: {
      prompt: "Center your compass rose on Missouri on a standard US map. Which complete set correctly names all four intermediate directions from Missouri to New York, Florida, Arizona, and Washington?",
      choices: [
        "New York: northwest; Florida: southwest; Arizona: southeast; Washington: northeast",
        "New York: southeast; Florida: northeast; Arizona: northwest; Washington: southwest",
        "New York: northeast; Florida: southeast; Arizona: southwest; Washington: northwest",
      ],
      correct: 2,
      rubric: {
        what: "using northeast, southeast, southwest, and northwest accurately in the stated start-to-end order",
        notYet: "Uses only cardinal directions or reverses start and end points when reading diagonal map pairs.",
        partly: "Identifies two or three diagonal directions accurately from the compass rose, needing a cue to keep north/south first or verify the starting point.",
        yes: "Consistently centers the compass rose on the stated starting point and accurately selects northeast, southeast, southwest, or northwest for all four diagonal pairs.",
      },
    },
  },

  // ─────────────────────────── GRADE 4 (17 skills) ───────────────────────────

  "aivo.geography.4.compare-past-present-maps": {
    materials: "paired historical and current community maps, transparent alignment grids, and dated archive notes",
    teach:
      "When comparing a historical map with a current map of the same town, geographers first align both maps using stable anchor landmarks that did not move—such as a river bend, a stone courthouse square, or a mountain ridge. Once both maps line up, scan systematically to spot genuine changes, not just different printing colors. For example, lining up a 1925 and a 2024 map of Bayview at the Old Stone Bridge reveals two real changes: a wooden ferry slip became a four-lane highway bridge, and marshland on the south shore became a shipping container port. Finally, checking a dated 1962 harbor engineering notice tests a likely cause instead of making an unsupported guess.",
    guided: {
      prompt: "You align a 1910 map and a 2024 map of Milltown at the Main Street river crossing. Two changes appear: the 1910 textile factory beside the waterfall is now a city science museum, and a new commuter rail line runs along the eastern ridge. A 1988 city planning note records that the factory closed and residents voted to build a museum and transit line for growing suburbs. Which statement connects a genuine map change to a documented likely cause?",
      choices: [
        "The textile factory became a science museum after the mill closed and voters funded its reuse, supported by the 1988 planning note",
        "The river moved five miles north because the 2024 map uses darker blue ink than the 1910 map",
        "Commuter trains ran across the ridge in 1910 but mapmakers forgot to draw the tracks",
      ],
      correct: 0,
      hint: "Pair one real feature change visible between the aligned 1910 and 2024 maps with the dated 1988 planning note.",
    },
    practice: {
      prompt: "A 1950 map of Pine Valley shows a winding creek and narrow two-lane road across open meadows. A 2024 map of the exact same valley aligned at Oak Hill shows a wide reservoir lake covering the lower meadow and a rerouted highway curving higher along the hillside. A 1974 newspaper photo shows workers pouring concrete for Pine Valley Dam. What is the strongest explanation of the two map changes?",
      choices: [
        "The 1950 mapmaker accidentally left out a natural lake that had been there for centuries",
        "Building Pine Valley Dam around 1974 flooded the lower meadow into a reservoir and forced the highway onto higher ground",
        "Higher rainfall in 2024 washed the old highway into the middle of the lake without any human construction",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each map-comparison step to why geographers use it when comparing historical and current maps.",
      pairs: [
        ["Lining up a river fork and historic courthouse on both maps", "Aligning stable anchor points"],
        ["Noting a new interstate bypass and expanded housing grid", "Identifying genuine geographic changes"],
        ["Ignoring the shift from brown ink to green printing paper", "Filtering out map-style differences"],
        ["Reading a dated 1968 bridge dedication article", "Supporting a plausible cause with evidence"],
      ],
    },
    check: {
      prompt: "A student compares a 1930 map and a 2024 map of Cedar Harbor. The 1930 map uses dotted lines for dirt roads; the 2024 map uses solid red lines for paved highways and adds an airport on the west edge. Which list names TWO genuine geographic changes rather than print-style differences?",
      choices: [
        "The 2024 map is laminated in plastic and uses a larger title font",
        "The compass rose moved from the bottom left corner to the top right corner",
        "Dirt roads were upgraded to paved highways and a new airport was built on the west edge",
      ],
      correct: 2,
    },
    reteach:
      "Follow a simple three-step routine whenever you compare an old map and a new map. Step 1 (Lock the Anchors): find two landmarks that stayed put—like a river junction or downtown square—and orient north the same way on both pages. Step 2 (Spot Real Changes): circle two physical or human features that were built, removed, or reshaped, ignoring paper color or font changes. Step 3 (Test the Why): check a dated photograph, timeline entry, or town record to see whether your likely cause matches the dates on the maps.",
    transfer: {
      setting: "researching a coastal wildlife refuge",
      prompt: "Comparing a 1940 coastal survey map and a 2024 satellite map aligned at Pelican Lighthouse shows two changes: a narrow sandy barrier island split into two smaller islands, and beachfront cottages disappeared from the east tip. A 1995 hurricane report documents a storm surge that cut an inlet across the sandbar. What explains these changes?",
      choices: [
        "The 1995 hurricane surge breached the barrier island into two parts and removed buildings on the east tip",
        "Lighthouse keepers moved Pelican Lighthouse inland to create a wider beach",
        "The 1940 survey map accidentally drew a mountain range instead of a sandbar",
      ],
      correct: 0,
    },
    show: {
      prompt: "You align an 1890 town map and a 2024 map of Riverbend at the stone canal lock. Two genuine changes stand out: the 1890 steamboat wharf is gone while a highway bridge crosses the river, and former orchards north of town are now an industrial park. A 1952 town ledger records the bridge opening and rail spur construction. Which summary meets all map-comparison standards?",
      choices: [
        "The 1890 map looks older because its border is thick black ink, which shows the town lost its bridges",
        "Aligned at the lock, the wharf became a highway bridge and north orchards became an industrial park, backed by 1952 records",
        "Both maps show unchanged farmland north of town and identical river wharves, proving routes stayed fixed since 1890",
      ],
      correct: 1,
      rubric: {
        what: "aligning historical and current maps at stable points, naming two genuine changes, and supporting one likely cause with a dated source",
        notYet: "Mistakes map printing differences for real-world changes or guesses a cause without checking dated notes or photos.",
        partly: "Aligns the maps and names two real changes accurately, needing a prompt to connect a likely cause to a dated archive detail.",
        yes: "Uses stable anchor points to align both maps, identifies two genuine landscape changes, and justifies a plausible cause using a dated note or photograph.",
      },
    },
  },

  "aivo.geography.4.contrast-place-views": {
    materials: "place perspective cards (desert, wetland, mountain pass, coastline), visitor goal strips, and Venn charts",
    teach:
      "The exact same landscape can look completely different depending on a person's goals, work, and daily needs. Imagine a broad, sunny Sonoran Desert valley: a desert botanist may focus on rare saguaro cacti and seasonal wildflower blooms; a solar-farm engineer may notice clear skies and open flat acreage for generating clean electricity; and an alfalfa farmer may worry immediately about scarce irrigation water and high evaporation. Geographers remember one vital caution too: no group thinks identically! Two different tourists or two different farmers can still notice and value different details in the same place.",
    guided: {
      prompt: "Consider a foggy, wave-pounded coastal bay. Visitor A is a commercial oyster grower planning shellfish beds; Visitor B is a landscape photographer arriving for a weekend gallery shoot. Which pair accurately links each person's specific goal to a local feature they would value?",
      choices: [
        "Both visitors care only about finding flat desert dunes away from the shore",
        "The oyster grower checks tidal water quality and sheltered mudflats, while the photographer notices dramatic sea stacks and morning fog light",
        "The photographer checks salinity charts for oysters, while the oyster grower ignores the water completely",
      ],
      correct: 1,
      hint: "Connect what each person needs to accomplish in the bay with a concrete physical feature present there.",
    },
    practice: {
      prompt: "A wide forested mountain pass connects two valleys. Read two viewpoints: Elena drives a freight truck hauling groceries across the pass in winter; Marcus is a wildlife biologist studying elk migration. Which contrast best captures what each notices without stereotyping whole groups?",
      choices: [
        "Every freight driver avoids mountain scenery completely, while every biologist opposes building highways",
        "Both Elena and Marcus pay attention only to gas stations and roadside hotel prices near the summit",
        "Elena watches road grade and snow clearance for delivery, while Marcus tracks forest corridors for elk",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each person's specific goal in a river valley to the geographic feature they are most likely to prioritize first.",
      pairs: [
        ["Kayak guide planning a safe youth paddle", "Current speed, rapids, and shallow put-in banks"],
        ["Vegetable grower selecting fields for spring planting", "Rich floodplain topsoil and irrigation access"],
        ["Civil engineer designing a town floodwall", "Historical high-water marks and levee elevation"],
        ["Birdwatcher searching for migrating herons", "Quiet marsh reeds and undisturbed mudbars"],
      ],
    },
    check: {
      prompt: "A student writes: 'All tourists love snowy mountains for skiing, and all local residents hate snow because they have to shovel.' Why does a careful geographer revise that sentence?",
      choices: [
        "People in any group hold varied views—some residents enjoy winter snow and jobs, while some visitors dislike cold",
        "Mountain towns usually keep snowfall out of ski areas until late spring when summer visitors start arriving",
        "Local residents spend most of their time indoors and rarely notice mountain landforms or seasonal weather",
      ],
      correct: 0,
    },
    reteach:
      "Think of perspective like putting on two different pairs of tinted glasses while standing at the same scenic overlook. First, read Person 1's exact goal—what are they trying to DO in this place? Match that job or goal to one real physical feature on the map or photo. Next, read Person 2's goal and match it to a different feature of the exact same place. Finally, check your wording: say 'this farmer' or 'a hiker looking for shade' instead of claiming every member of a group always feels one single way.",
    transfer: {
      setting: "at a city wetland park hearing",
      prompt: "Two residents speak at a neighborhood meeting about a grassy marsh beside Oak Creek. Maya, a flood-insurance planner, highlights how marsh soil absorbs heavy storm runoff before it reaches nearby basements. Sam, a parent pushing a stroller, asks for an elevated boardwalk so families can cross without sinking in mud. What does their discussion show?",
      choices: [
        "Maya and Sam are looking at two separate creeks because one person focuses on rain while the other focuses on trails",
        "Different practical goals lead people to value water storage versus accessible trails in the same marsh",
        "Adding a wooden boardwalk along the marsh edge permanently stops wet soil from absorbing heavy storm runoff",
      ],
      correct: 1,
    },
    show: {
      prompt: "Look at an arid red-rock canyon with a winding desert river. Goal 1: A hydrologist measuring seasonal drinking-water supply for downstream towns. Goal 2: A geologist mapping layered sandstone cliffs. Which explanation best contrasts their perspectives accurately?",
      choices: [
        "Every hydrologist ignores canyon rock layers completely, while every geologist pays zero attention to flowing water",
        "Both specialists ignore river levels and sandstone walls because both focus mainly on paved tourist overlooks above",
        "This hydrologist values river volume while this geologist maps rock strata, showing goals shape views without stereotyping groups",
      ],
      correct: 2,
      rubric: {
        what: "contrasting how two people with different goals notice and value features of the same place without stereotyping groups",
        notYet: "Describes two unrelated places or makes blanket generalizations claiming all members of a group think alike.",
        partly: "Connects one local feature to each person's goal, needing a cue to avoid stereotyping or to tie a feature to a specific use.",
        yes: "Selects a distinct local feature valued by each person based on their specific goal and explains the contrast thoughtfully without assuming whole groups share one view.",
      },
    },
  },

  "aivo.geography.4.describe-cultural-region": {
    materials: "cultural region source packets (dated recipes, signage photos, festival calendars), overlap maps, and comparison tables",
    teach:
      "A cultural region is an area where many communities share connected patterns in language, food traditions, architecture, or celebrations—yet cultural regions never stop at a razor-sharp fence! Consider the American Southwest: dated 1800s town records and 2020s restaurant menus both highlight Spanish and Indigenous place names, adobe earth construction, and dishes built around roasted chiles, corn, and beans. At the same time, cultural traits vary within the region—Pueblo, Navajo, Apache, Hispanic, and newer immigrant neighbors each keep distinct traditions—and Southwest foodways and bilingual signage overlap seamlessly into Colorado, Texas, and Southern California.",
    guided: {
      prompt: "Read two dated sources from southern Louisiana's Acadiana cultural region: a 1938 festival poster announcing Cajun French ballads and crawfish boils, and a 2023 parish map showing French-English street signs alongside Creole zydeco concerts. A third note mentions zydeco festivals held across the border in Beaumont, Texas. What do these three sources show?",
      choices: [
        "Cultural food and music traditions stop cleanly at the surveyed state border between Louisiana and Texas",
        "Louisiana communities follow one uniform music tradition with almost no local variation between parishes",
        "Acadiana keeps recurring French-Creole language, food, and music patterns that also overlap into East Texas",
      ],
      correct: 2,
      hint: "Notice both the repeating pattern across 1938 and 2023 and the cross-border Beaumont, Texas example.",
    },
    practice: {
      prompt: "A student describes the New England cultural region using a 1912 town-hall charter (annual town-meeting voting) and a 2022 state harvest guide (maple syrup sugarhouses and clam chowder stands). To avoid drawing a hard cultural wall around New England, which overlapping detail should the student add from the provided sources?",
      choices: [
        "Maple sugarhouses also thrive across borders in northern New York and Quebec, showing gradual overlap",
        "Maple syrup production is limited strictly by state law to the six New England states and stops at New York",
        "Town meetings and maple harvests connect New England to zero neighboring states or Canadian provinces",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each source detail about a cultural region to the geographic idea it illustrates.",
      pairs: [
        ["1890s adobe plaza photo and 2024 bilingual street signs in Santa Fe", "Documented regional cultural pattern"],
        ["Roasted-chile dishes common in New Mexico and also popular in southern Colorado", "Gradual cultural overlap across boundaries"],
        ["Distinct Hopi, Navajo, and Hispanic festivals celebrated within the same Southwest region", "Internal cultural diversity within a region"],
        ["Claiming every single person inside a state speaks only one language", "Oversimplified hard-line stereotype"],
      ],
    },
    check: {
      prompt: "Why do geographers prefer shaded, blended zones rather than thick solid walls when sketching cultural regions on a map?",
      choices: [
        "Because thick border ink hides nearby river labels and highway shields on printed classroom maps",
        "Because languages, foods, and traditions blend gradually across borders and vary within the same region",
        "Because cultural regions track physical elevation height rather than languages, foods, or community customs",
      ],
      correct: 1,
    },
    reteach:
      "Think of a cultural region like watercolor paint spreading across wet paper instead of rigid plastic tiles snapped together. First, gather at least two real dated examples of a shared pattern—such as traditional foods, music, architecture, or languages spoken in that area. Second, zoom in and look for variation inside the region so you remember multiple communities live there. Third, look just beyond the region's edge to find one overlapping example where that same food, language, or festival appears in a neighboring area. That proves why cultural lines stay flexible.",
    transfer: {
      setting: "curating a regional folklife display",
      prompt: "Museum curators document the Appalachian cultural region with a 1927 recording of banjo and fiddle ballads, a 2021 craft-fair brochure showcasing white-oak basket weaving, and a note that similar string-band traditions also thrive in the Ozark Mountains farther west. Which display caption is geographically accurate?",
      choices: [
        "Appalachian ballad and craft traditions ended in 1927 and never spread into any other highland region",
        "Every resident living across the Appalachian Mountains weaves white-oak baskets and plays identical fiddle tunes",
        "Dated sources show lasting string-band and basket traditions in Appalachia that also overlap with the Ozarks",
      ],
      correct: 2,
    },
    show: {
      prompt: "Using provided sources on the Upper Midwest cultural region—a 1905 Norwegian-American newspaper from Minnesota, a 2023 county fair list featuring lutefisk, Hmong egg rolls, and Somali sambusas, and a Wisconsin-Michigan pasty-bakery map—which description accurately characterizes the region without drawing a hard line?",
      choices: [
        "Sources show Nordic and pasty traditions alongside Hmong and Somali foods, overlapping across neighboring states",
        "The 1905 newspaper shows that Upper Midwest food and language traditions stopped changing over a century ago",
        "Upper Midwest food patterns end sharply at the Mississippi River with no shared dishes in neighboring states",
      ],
      correct: 0,
      rubric: {
        what: "describing a cultural region with dated examples while recognizing internal variation and gradual overlap across neighbors",
        notYet: "Draws rigid stereotypes claiming everyone in a region shares identical traits or omits dated examples and overlap.",
        partly: "Uses two dated examples to describe a cultural trait, needing a prompt to identify an overlapping neighbor example or internal variation.",
        yes: "Cites at least two dated sources for a regional language, food, or tradition pattern and accurately explains one overlapping example or internal variation.",
      },
    },
  },

  "aivo.geography.4.estimate-distance-scale": {
    materials: "state road maps with bar scales, metric and inch rulers, paper straightedges, and ratio workmats",
    teach:
      "A scale bar turns a tiny ruler measurement on paper into real-world miles or kilometers using a simple ratio. First, measure the scale bar and the straight line between two cities using the EXACT SAME ruler unit—never mix inches and centimeters! Suppose a map's scale bar measures 2 centimeters long and is labeled 100 kilometers. Dividing tells us each 1 centimeter represents 50 kilometers. Next, measure the straight line from Riverport to Hilltop: it measures 5 centimeters. Multiply 5 centimeters by 50 kilometers per centimeter to estimate 250 kilometers—and always include the unit 'kilometers' so no one mistakes it for 250 miles.",
    guided: {
      prompt: "On an Oregon highway map, the scale bar shows that 1 inch equals 40 miles. Using an inch ruler, you measure a straight line of 3.5 inches from Portland to Bend. What is the estimated real-world distance between the two cities?",
      choices: [
        "140 miles, because 3.5 inches multiplied by 40 miles per inch equals 140 miles",
        "43.5 miles, because you add 3.5 inches to 40 miles",
        "140 kilometers, because inch rulers always convert to kilometers",
      ],
      correct: 0,
      hint: "Multiply 3 full inches by 40 miles (120 miles), add half of 40 miles (20 miles), and keep the scale bar's unit.",
    },
    practice: {
      prompt: "On a regional atlas map, the scale bar is 2 centimeters long and represents 60 kilometers. You measure a straight line of 7 centimeters between Northbay and Ridgefield. What is the estimated distance?",
      choices: [
        "420 kilometers",
        "210 kilometers",
        "67 kilometers",
      ],
      correct: 1,
    },
    sort: {
      prompt: "On a map with a scale bar where 1 centimeter equals 25 miles, match each measured straight line to its real-world distance.",
      pairs: [
        ["2 centimeters on the map", "50 miles"],
        ["4 centimeters on the map", "100 miles"],
        ["6 centimeters on the map", "150 miles"],
        ["8 centimeters on the map", "200 miles"],
      ],
    },
    check: {
      prompt: "Devon measures a map's scale bar with the inch side of his ruler (1 inch = 50 miles), then accidentally flips the ruler and measures the distance between two cities as 4 centimeters, reporting '200 miles.' What mistake did Devon make?",
      choices: [
        "He multiplied 4 by 50 incorrectly instead of getting 150",
        "He should never measure a straight line between two cities on a map",
        "He mixed inches on the scale bar with centimeters on the map line instead of using one matching unit for both",
      ],
      correct: 2,
    },
    reteach:
      "Use a three-box ratio mat to turn any map line into real distance cleanly. Box 1 (One Unit Value): measure the scale bar and find what ONE centimeter or ONE inch equals—for instance, if 2 cm = 80 km, divide 80 by 2 so 1 cm = 40 km. Box 2 (Map Length): using that exact same side of the ruler, measure straight from city dot to city dot. Box 3 (Multiply + Label): multiply your map length by Box 1's value and copy the exact unit word—miles or kilometers—straight off the scale bar.",
    transfer: {
      setting: "estimating a wildlife migration flight",
      prompt: "On a bird-tracking map, the scale bar shows that 1 inch represents 80 kilometers. A banded hawk flies straight from Harbor Marsh to Canyon Lookout, which measures 2.5 inches on the map. What estimated distance did the hawk cover?",
      choices: [
        "200 kilometers",
        "160 miles",
        "82.5 kilometers",
      ],
      correct: 0,
    },
    show: {
      prompt: "On a state map, the scale bar measures 2 inches long and is labeled 150 miles. Using the same inch ruler, you measure a straight line of 4 inches from Riverbend to Summit City. Which estimate and explanation are accurate?",
      choices: [
        "600 miles, because 4 inches times 150 miles equals 600 miles",
        "300 miles, because 4 inches equals two 2-inch scale bars (or 4 × 75 miles per inch), labeled in miles",
        "300 kilometers, because doubling 150 miles switches the unit to kilometers",
      ],
      correct: 1,
      rubric: {
        what: "measuring a straight map line and scale bar in matching units to calculate real distance with the correct unit label",
        notYet: "Mixes ruler units, adds instead of applying the scale ratio, or omits miles/kilometers from the final answer.",
        partly: "Applies the scale ratio accurately when 1 unit is given, needing support when the scale bar spans 2 units or involves a half-unit.",
        yes: "Measures both line and scale bar in identical units, accurately calculates the real-world distance via ratio, and labels the answer in the stated miles or kilometers.",
      },
    },
  },

  "aivo.geography.4.explain-settlement-sites": {
    materials: "early regional settlement maps, river-and-soil overlays, dated charter excerpts, and site feature charts",
    teach:
      "Early towns and Indigenous settlements rarely sprang up by random luck—people chose sites where physical geography made daily survival, farming, and travel workable. Look at maps of early American settlements: Cahokia grew near the meeting of the Mississippi and Missouri Rivers around 1050 CE, where rich floodplain soil nourished maize crops and canoe highways met; centuries later, 1764 French records show St. Louis founded right across the same river junction for fur trade. Along the Atlantic coast, 1600s and 1700s towns like Richmond and Philadelphia grew along the Fall Line—where waterfalls powered grain mills and marked the farthest inland point ocean ships could sail. Linking a settlement dot to water, soil, or route evidence plus a dated source explains why it thrived.",
    guided: {
      prompt: "Look at an 1825 regional map of upstate New York showing rapid town growth at Rochester and Buffalo. A 1826 canal ledger notes that the Erie Canal linked Lake Erie to the Hudson River, and Rochester's Genesee River waterfalls spun dozens of flour mills. Which geographic explanation fits the map and 1826 ledger?",
      choices: [
        "Settlers chose Rochester and Buffalo because steep icy cliffs prevented any boats from docking",
        "Waterfalls supplied mill power at Rochester while the Erie Canal water route connected farm grain to port markets",
        "Both cities grew solely because neither site had access to rivers, lakes, or fertile farmland",
      ],
      correct: 1,
      hint: "Connect the waterfalls and the Erie Canal shipping corridor mentioned in the 1826 ledger to town growth.",
    },
    practice: {
      prompt: "An archaeological map and a 1790 surveyor's journal describe two early Ohio Valley settlements. Site 1 sat on dry rocky ridge-tops ten miles from water. Site 2 sat on level river-bottom terraces where two navigable rivers merged and rich silt covered the valley floor. Why did Site 2 grow into a much larger trading town?",
      choices: [
        "Dry rocky ridge-tops flooded every afternoon, making Site 1 impossible to visit",
        "Settlers preferred avoiding flat soil and river travel routes",
        "Navigable river junctions provided drinking water, boat transport, and fertile alluvial soil for crops",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each physical site feature to the practical advantage it offered early regional settlements.",
      pairs: [
        ["Meeting point (confluence) of two wide rivers", "Natural crossroads for canoe and boat trade"],
        ["Deep, sheltered coastal bay protected from ocean gales", "Safe harbor for anchoring supply ships"],
        ["Level river-valley alluvial soil replenished by silt", "Productive ground for growing staple crops"],
        ["Waterfall drop along a Piedmont Fall Line river", "Waterpower to turn grain and lumber mills"],
      ],
    },
    check: {
      prompt: "A student looks at a map of early Virginia settlements and notices Jamestown, Williamsburg, and Richmond clustered near tidal rivers rather than deep inside roadless mountain swamps. Which dated-source detail best confirms why?",
      choices: [
        "1600s shipping manifests show planters loaded tobacco barrels directly onto river vessels bound for coastal ports",
        "Modern interstate highway signs show speed limits along mountain bridges",
        "A 2024 weather forecast predicts scattered afternoon showers near the coast",
      ],
      correct: 0,
    },
    reteach:
      "When examining an early settlement map, ask the 'Three Big Needs' test at each town dot: Water, Food, and Movement. First, trace a blue line—is there a river, spring, or sheltered bay for drinking water and boats? Second, check the land—is there flat fertile soil, timber, or hunting and fishing grounds nearby? Third, trace routes—does a mountain pass, river confluence, or trail cross right here? Then pair your map clue with one dated record (such as an old trade ledger, journal, or archaeology report) to complete your explanation.",
    transfer: {
      setting: "exploring a historic state park map",
      prompt: "A historic marker at Fort Vancouver along the Columbia River displays an 1825 trading-post map. It shows deep river water where ocean-going supply ships could anchor, open grassy meadows for gardens and pastures, and Indigenous Chinookan trade routes meeting along the riverbanks. Which factor pair explains this site's selection?",
      choices: [
        "High desert cliffs and complete isolation from all rivers and trade trails",
        "Deep-water ship access, fertile meadowland for food, and established river trade routes",
        "Subzero tundra ice and underground coal tunnels dug in 1825",
      ],
      correct: 1,
    },
    show: {
      prompt: "Review two documented settlements on a regional map: Settlement A (established 1764 at the Mississippi-Missouri river confluence; dated trade journals note keelboats hauling furs from both rivers) and Settlement B (established 1733 on a high river bluff overlooking a deep Atlantic harbor; colonial port logs list coastal ships). Which explanation accurately connects both sites to geographic evidence?",
      choices: [
        "Settlement A relied on deep ocean harbor tides while Settlement B relied on inland mountain snowmelt waterfalls",
        "Both early towns developed far from water routes and depended mostly on paved cross-country wagon highways",
        "Settlement A grew at a river confluence (fur journals), while Settlement B grew on a coastal harbor bluff (port logs)",
      ],
      correct: 2,
      rubric: {
        what: "explaining early settlement locations using mapped physical features (rivers, soil, routes) and dated historical sources",
        notYet: "Describes a settlement without connecting it to rivers, soil, harbors, or routes, or omits supporting evidence.",
        partly: "Connects one documented settlement to a clear geographic feature, needing a cue to link a second settlement or cite a dated source.",
        yes: "Locates two documented settlements on a map and clearly ties site choice and growth to specific water, soil, or route advantages backed by dated sources.",
      },
    },
  },

  "aivo.geography.4.identify-country-regions": {
    materials: "five-region and four-region US maps, regional trait cards, and boundary-comparison overlays",
    teach:
      "Geographers divide large countries like the United States into major regions so people can study patterns across states with shared land, climate, or history. In a common five-region school map, the US is grouped into the Northeast (dense historic ports and Appalachian hills), Southeast (warm humid plains and Gulf/Atlantic coasts), Midwest (flat fertile interior plains and Great Lakes), Southwest (arid deserts, mesas, and canyons), and West (tall Pacific/Rocky mountain ranges and varied coasts). Yet regional boundaries are human organizing tools, not brick walls! For instance, the US Census Bureau uses a four-region scheme (Northeast, Midwest, South, West) that places Texas and Oklahoma in the South instead of creating a separate Southwest region.",
    guided: {
      prompt: "Using the standard five-region US map (Northeast, Southeast, Midwest, Southwest, West), you examine Kansas, Iowa, Illinois, and Michigan—states known for broad interior plains, rich farmland, and Great Lakes access. Which region do these states belong to?",
      choices: [
        "The Southwest, known for arid desert basins and red-rock canyons",
        "The West, known for rugged Pacific coastlines and towering peaks",
        "The Midwest, known for fertile interior plains and Great Lakes waterways",
      ],
      correct: 2,
      hint: "Match interior plains, grain agriculture, and the Great Lakes to the central region on the five-region map.",
    },
    practice: {
      prompt: "Compare two valid US regional maps side by side. Map 1 (a 5-region textbook scheme) places Arizona, New Mexico, Oklahoma, and Texas in the Southwest. Map 2 (the 4-region US Census scheme) places Arizona and New Mexico in the West and Texas and Oklahoma in the South. What does this comparison teach about country regions?",
      choices: [
        "Different legitimate regional schemes draw different borders depending on the grouping traits chosen",
        "Only Map 1 can be accurate because state regional memberships never shift across different map schemes",
        "Texas and Oklahoma moved southward geographically after the 4-region Census Bureau map was published",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Using the five-region US map scheme, match each region to one defining physical or human trait.",
      pairs: [
        ["Northeast", "Historic Atlantic port cities and northern Appalachian hills"],
        ["Southeast", "Warm humid coastal plains and long growing seasons"],
        ["Midwest", "Broad fertile prairies and Great Lakes shipping"],
        ["Southwest", "Arid desert basins, red-rock plateaus, and dry canyons"],
      ],
    },
    check: {
      prompt: "A student locates California, Oregon, Washington, Colorado, and Alaska on a five-region US map and pairs them with the trait 'flat, dry desert basins everywhere.' How should that regional description be revised?",
      choices: [
        "Move California, Oregon, and Alaska out of the West into the Northeast coastal region instead",
        "Describe the West by major mountain ranges like the Rockies and Cascades plus Pacific coasts",
        "Relabel all five western states as Great Lakes prairie lowlands with flat river farming",
      ],
      correct: 1,
    },
    reteach:
      "To master country regions cleanly, always check the map title first so you know WHICH regional scheme you are reading—such as the 5-region school map or the 4-region Census map. Point to each colored block, say its region name aloud, and link it to one unmistakable anchor trait: Northeast = historic Atlantic bays & hills; Southeast = warm humid coastal lowlands; Midwest = Great Lakes & prairie farmland; Southwest = dry deserts & mesas; West = towering Rockies, Cascades, & Pacific rim. Remember: changing the scheme can shift border states like Maryland or Texas without changing the real land underneath!",
    transfer: {
      setting: "planning a national weather broadcast",
      prompt: "A television meteorologist uses the four-region US Census map (Northeast, Midwest, South, West) rather than a five-region map. Where will viewers find Georgia, Florida, and Texas grouped on tonight's forecast map?",
      choices: [
        "Grouped in the Northeast alongside Maine, Vermont, and New Hampshire",
        "Split between the Midwest plains and the Northeast coastal states",
        "Grouped together in the South under the four-region Census scheme",
      ],
      correct: 2,
    },
    show: {
      prompt: "Look at a five-region US map showing Northeast, Southeast, Midwest, Southwest, and West. Which statement correctly matches regions to traits AND recognizes how schemes differ?",
      choices: [
        "Midwest has plains/Great Lakes, Southwest has arid mesas, West has high mountains—and another scheme may shift borders",
        "Southeast holds the high Rocky Mountains and Northeast holds the Sonoran Desert under the only valid US border scheme",
        "All five US regions share the same elevation and climate traits, so every map scheme draws identical regional boundaries",
      ],
      correct: 0,
      rubric: {
        what: "locating major country regions on a stated scheme, matching each to a defining trait, and recognizing that alternative schemes draw different boundaries",
        notYet: "Confuses region names on the map or pairs regions with inaccurate physical or human traits.",
        partly: "Locates regions and matches accurate traits within one scheme, needing a cue to note that a different valid scheme may draw other boundaries.",
        yes: "Accurately locates each region in the supplied scheme, matches each to a clear physical or human trait, and explains how an alternative scheme can boundary states differently.",
      },
    },
  },

  "aivo.geography.4.link-climate-foodweb": {
    materials: "biome food-web arrow charts, moisture-drop scenario cards, and species dependency trackers",
    teach:
      "A biome's climate sets the water and warmth available for plants at the very base of its food web—so when rainfall drops sharply, effects ripple upward from species to species. Look at a temperate grassland food web: prairie grasses need regular spring rain to grow thick leaves and seeds; prairie dogs eat those grasses; and ferruginous hawks hunt prairie dogs. If a multi-year drought cuts rainfall in half, grass growth shrinks first, leaving prairie dogs with less food and smaller populations, which in turn reduces prey for hawks. Still, real food webs have extra links that can alter the outcome—for example, if hawks can switch to hunting insects or snakes that tolerate dry weather better, hawk numbers may drop less sharply.",
    guided: {
      prompt: "Trace this wetland biome food web when spring rainfall drops well below normal: marsh sedges dry out -> marsh snails lose wet stems to graze -> snowy egrets lose snail prey. What happens first, and how does the drought reach both animal species?",
      choices: [
        "Lower rainfall reduces marsh sedge growth first, which leaves less food for marsh snails and then lowers prey for snowy egrets",
        "Snowy egrets grow twice as large because dry mud creates extra marsh snails immediately",
        "Lower rainfall affects only snowy egrets while marsh sedges and snails remain completely unchanged",
      ],
      correct: 0,
      hint: "Start at the bottom of the food web (plants needing moisture) and follow the arrows through snails to egrets.",
    },
    practice: {
      prompt: "In a deciduous forest food web, oak trees need adequate summer rain to produce heavy acorn crops; gray squirrels rely heavily on acorns for winter survival; and red foxes prey on squirrels. Suppose a severe drought cuts acorn production drastically. Which extra relationship in the food web could soften the impact on red foxes?",
      choices: [
        "Red foxes begin making their own food from sunlight like oak leaves",
        "Red foxes also eat berries, mice, and rabbits, allowing them to shift diets when squirrel numbers dip",
        "Oak trees grow faster when roots receive zero moisture for two years",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each step in a drought food-web trace to its ecological role.",
      pairs: [
        ["Annual rainfall drops 45% across the savanna biome", "Climate change trigger"],
        ["Shallow-rooted savanna grasses wither early in the dry season", "Primary producer plant response"],
        ["Grazing zebras decline or migrate farther to find grass", "First-level consumer effect"],
        ["Lions shift toward browsing antelopes eating deep-rooted shrubs", "Alternative link that modifies predator outcome"],
      ],
    },
    check: {
      prompt: "In a desert-scrub food web, desert wildflowers bloom after winter rain, harvester ants collect wildflower seeds, and horned lizards eat harvester ants. If winter rain fails for two years in a row, which chain of effects follows the food-web arrows accurately?",
      choices: [
        "Horned lizards eat dry sand, causing harvester ants to double and wildflowers to bloom without water",
        "Harvester ants stop eating seeds and begin hunting horned lizards",
        "Fewer winter wildflowers produce fewer seeds, reducing harvester ant food and then limiting prey for horned lizards",
      ],
      correct: 2,
    },
    reteach:
      "Think of a biome food web during a drought like a row of dominoes—with one helpful side path. Domino 1 is Climate (less rain). Domino 2 is Plants (less moisture slows grass, leaf, or seed growth). Domino 3 is Plant-Eaters (herbivores find less food). Domino 4 is Predators (meat-eaters find fewer herbivores). Once you trace those dominoes in order, look sideways at the web arrows: does Domino 3 or Domino 4 have a second food arrow to a drought-hardy plant or alternate prey? Spotting that side link shows how real ecosystems can partially buffer a dry spell.",
    transfer: {
      setting: "analyzing a mountain meadow study",
      prompt: "Ranger data from an alpine meadow shows that warm, dry summers shrink snowmelt streams. Meadow clover declines first, followed by a drop in nectar-feeding bumblebees, and then fewer cliff swallows catching bees. However, swallows along the eastern lake stayed steady because lakeside midges still hatched. What explains the difference at the eastern lake?",
      choices: [
        "Lakeside midges provided an alternative prey link that kept cliff swallows fed even when bumblebees declined",
        "Cliff swallows at the lake switched to eating dry meadow clover petals",
        "Snowmelt streams have no connection to alpine plant growth",
      ],
      correct: 0,
    },
    show: {
      prompt: "Examine a prairie food web with feeding notes: Prairie bluestem grass (needs spring rain) -> grasshoppers (eat grass) -> meadowlarks (eat grasshoppers and also wild sunflower seeds; wild sunflowers have deep taproots that survive moderate drought). If spring rainfall drops sharply, which analysis traces all required parts?",
      choices: [
        "Grasshoppers decline first, which lowers spring rainfall and turns bluestem grass into wild sunflowers",
        "Less rain shrinks grass, lowering grasshoppers and insect prey, while drought-hardy sunflowers partly cushion meadowlarks",
        "Lower spring rain slows deep-rooted wild sunflowers first while shallow bluestem grass and grasshoppers stay unchanged",
      ],
      correct: 1,
      rubric: {
        what: "tracing a rainfall drop from plant growth through two connected food-web species and identifying a relationship that could alter the outcome",
        notYet: "Reverses food-web arrows or claims lower rainfall affects animals without first affecting biome plants.",
        partly: "Traces reduced plant growth through two animal species accurately, needing a prompt to spot a side food-web link that could modify the outcome.",
        yes: "Accurately links reduced rainfall to lower plant growth, traces the effect sequentially through two species, and identifies a documented alternative feeding relationship that could alter the result.",
      },
    },
  },

  "aivo.geography.4.link-regions-trade": {
    materials: "paired regional production profile cards, two-way trade flow arrows, and climate/resource comparison mats",
    teach:
      "Regions trade with one another because no single place has every climate, natural resource, or specialized industry needed to make everything on its own. Look at two real regional profiles: the Pacific Northwest has cool, wet slopes suited for dense evergreen timber and crisp apples, while Florida has a warm, nearly frost-free peninsula suited for citrus orchards and winter tomatoes. Drawing two opposite arrows shows mutual trade—lumber and apples travel southeast from the Pacific Northwest, while oranges and winter produce travel northwest from Florida. Linking each arrow to a specific resource, climate, or skilled production condition explains why both regions benefit.",
    guided: {
      prompt: "Compare two production profiles: Region A (Great Plains) has vast flat grasslands and deep topsoil producing surplus wheat; Region B (Great Lakes industrial belt) has steel mills, ports, and skilled machinery factories building combine harvesters. Which two-way trade arrows match their profiles?",
      choices: [
        "Great Plains sends combine harvesters to Great Lakes; Great Lakes sends tropical pineapples back",
        "Great Plains sends surplus wheat to Great Lakes; Great Lakes sends combine harvesters to Great Plains",
        "Both regions keep all goods locally because states inside the same country rarely exchange surpluses",
      ],
      correct: 1,
      hint: "Send each region's surplus strength along the arrow toward the partner region that needs it.",
    },
    practice: {
      prompt: "Coastal Maine's cold, nutrient-rich ocean waters support a large lobster and scallop fishery, while Iowa's warm summers and deep prairie soils support massive corn and soybean harvests. Why do Maine and Iowa exchange these goods?",
      choices: [
        "Iowa ships coastal lobsters eastward while Maine ships prairie soybeans westward across Great Lakes barges",
        "Maine ports are barred from catching shellfish unless Iowa farmers first ship winter corn to New England",
        "Each region specializes in what its resources produce best and trades surpluses for goods it lacks",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each traded product flow to the regional resource, climate, or production condition that supports it.",
      pairs: [
        ["Florida shipping fresh oranges northward in January", "Warm, nearly frost-free subtropical winter climate"],
        ["Oregon shipping Douglas-fir lumber to desert builders", "Cool, rainy slopes growing dense timber forests"],
        ["Michigan shipping engineered vehicles across the nation", "Skilled manufacturing plants and Great Lakes transport links"],
        ["Wyoming shipping wind-generated electricity to neighboring grids", "Wide, consistently windy open plains"],
      ],
    },
    check: {
      prompt: "A student draws two trade arrows between Alaska and California: 'Alaska ships fresh avocados to California; California ships frozen wild salmon to Alaska.' Check the production profiles (Alaska: cold subarctic fisheries; California: sunny mild avocado valleys). What needs correcting?",
      choices: [
        "Swap the goods—Alaska exports cold-water salmon while California exports mild-climate avocados",
        "Keep both arrows as drawn because subarctic coasts grow abundant avocados for warmer southern markets",
        "Remove both arrows because coastal states with ocean ports do not exchange food goods with one another",
      ],
      correct: 0,
    },
    reteach:
      "Think of regional trade like two neighbors with different backyards swapping garden extras over the fence. Step 1: read Region 1's card and underline its special strength—climate, mineral, water, or skilled workshop. Draw an arrow AWAY from Region 1 carrying that product. Step 2: read Region 2's card, underline its different strength, and draw a second arrow pointing BACK from Region 2 carrying its product. Step 3: finish the sentence 'Region 1 sells ___ because it has ___.' That links every trade arrow straight to real geography.",
    transfer: {
      setting: "tracking school cafeteria supplies",
      prompt: "A school lunch map traces two shipments arriving in Colorado: Idaho sends russet potatoes grown in volcanic river-valley soil, while Washington sends apples grown in irrigated orchard valleys; meanwhile, Colorado ships high-plains beef and wheat outward. What geographic principle does this lunch map demonstrate?",
      choices: [
        "Every state must grow identical staple foods locally regardless of soil type, water, or growing season",
        "Regions trade complementary crops shaped by each area's distinct soil, water, and climate strengths",
        "Colorado imports potatoes and apples strictly because high-plains freight trains cannot ship grain outward",
      ],
      correct: 1,
    },
    show: {
      prompt: "Examine matched production profiles for Coastal Washington (rainy forests, hydroelectricity, deep Pacific ports producing timber and commercial aircraft) and Central Texas (warm sun, limestone quarries, cattle ranches, and tech labs producing beef and computer microchips). Which trade summary accurately places goods on arrows with reasons?",
      choices: [
        "Washington sends tropical citrus and limestone to Texas, while Texas sends Douglas-fir timber north to Washington",
        "Neither state has a resource or factory advantage over the other, so both produce identical goods without trading",
        "Washington sends lumber and aircraft (forests and aerospace hubs); Texas sends beef and microchips (ranches and tech)",
      ],
      correct: 2,
      rubric: {
        what: "matching traded products to directional arrows between two regions and explaining each flow via resources, climate, or production skills",
        notYet: "Reverses product arrows between regions or names traded goods without linking them to regional resources or production conditions.",
        partly: "Places two traded goods on correct arrows between regions, needing a cue to explain the resource, climate, or skill behind one flow.",
        yes: "Correctly maps two-way trade flows between regions and links each region's exported good to a documented resource, climate, or production strength.",
      },
    },
  },

  "aivo.geography.4.make-hazard-plan": {
    materials: "official local hazard guidance cards (earthquake, tornado, flood, wildfire), supply checklists, and meeting-point maps",
    teach:
      "Natural hazards like earthquakes, tornadoes, flash floods, and wildfires affect different geographic regions, so smart communities build clear preparedness plans long before an emergency happens. Every effective family or class hazard plan follows official local guidance and contains three concrete parts: a hazard-specific safe action (such as Drop, Cover, and Hold On during an earthquake, or moving to an interior lowest-level room away from windows during a tornado), two practical emergency supplies (like bottled water, a flashlight with spare batteries, a whistle, or a battery weather radio), and an agreed meeting place plus out-of-area check-in contact so everyone reunites safely.",
    guided: {
      prompt: "Your school sits in an earthquake-prone coastal valley. Following official school guidance, you draft a class earthquake plan. Which combination correctly pairs a safe action, two appropriate supplies, and a meeting point?",
      choices: [
        "Run onto the glass stairway during shaking; pack roller skates and a board game; wait wherever you feel like",
        "Stand directly beneath hanging ceiling lights; pack an electric toaster and candles; meet inside the elevator",
        "Drop, Cover, and Hold On under sturdy desks away from windows; keep bottled water and a battery flashlight; gather at the open soccer field after shaking stops",
      ],
      correct: 2,
      hint: "Look for official earthquake protection away from glass, practical battery/water supplies, and an open outdoor reunion spot.",
    },
    practice: {
      prompt: "A Midwestern family lives in a region with spring tornado warnings. Their official county checklist recommends sheltering on the lowest floor in an interior hallway or basement away from windows. Which pair of supplies and contact plan best completes their tornado plan?",
      choices: [
        "Battery-powered weather radio and sturdy closed-toe shoes, plus an agreed basement corner and out-of-town aunt as phone contact",
        "Beach umbrella and sandals, plus meeting under tall trees in the backyard during the warning",
        "Open glass lanterns and paper kites, plus waiting in the parked car until sirens stop",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each regional natural hazard to the official safe action that belongs in a preparedness plan.",
      pairs: [
        ["Earthquake shaking indoors", "Drop, Cover, and Hold On under a sturdy table away from glass"],
        ["Tornado warning at school", "Move to an interior lowest-level hallway and protect heads"],
        ["Flash flood approaching roads", "Move to higher ground and never walk or drive through floodwater"],
        ["Wildfire evacuation order", "Leave promptly along official routes with a packed go-bag"],
      ],
    },
    check: {
      prompt: "Why do official emergency plans recommend choosing BOTH a nearby neighborhood meeting spot AND an out-of-area phone contact?",
      choices: [
        "Out-of-area contacts monitor local weather sirens and drive buses directly to each neighborhood shelter",
        "Everyone knows where to reunite nearby and whom to message outside the hazard zone if local lines jam",
        "Out-of-area contacts replace local shelter sites so families never need a neighborhood gathering place",
      ],
      correct: 1,
    },
    reteach:
      "Build any hazard plan with a quick three-part pocket card: Action, Kit, and Reunion. Part 1 (Action): check official local guidance for THAT exact hazard—tornadoes mean going low and inside away from windows; floods mean going to higher ground; earthquakes mean Drop, Cover, and Hold On. Part 2 (Kit): pick two simple, no-plug supplies that work if power goes out, like bottled water, a flashlight, a whistle, or a battery radio. Part 3 (Reunion): write down one exact safe meeting spot and one trusted contact number so nobody has to guess where to go.",
    transfer: {
      setting: "preparing for coastal hurricane season",
      prompt: "A class in a Gulf Coast town uses county emergency guidance to create a hurricane-readiness sheet for families. Which plan covers safe action, two useful supplies, and a clear meeting/contact arrangement?",
      choices: [
        "Drive down to the beach pier to check storm surge; pack a plugged-in TV and perishable snacks; pick no contact",
        "Wait until floodwater covers the highway before deciding; pack glass jars and candles; meet at the low boat dock",
        "Follow official evacuation or shelter orders early; pack water and a battery radio; set an inland contact home",
      ],
      correct: 2,
    },
    show: {
      prompt: "Your town sits in a canyon prone to seasonal wildfires and summer flash floods. Using official school safety guidance for a wildfire evacuation warning, which student plan includes every required element?",
      choices: [
        "Evacuate promptly on official routes; pack water, dust masks, and medicines; meet at county fairgrounds and call Grandma",
        "Stay on the wooden porch to watch wind direction; pack board games without water; meet in the narrow canyon creek bed",
        "Drive up closed hillside roads for a clearer view; leave emergency supplies behind assuming local shops remain open",
      ],
      correct: 0,
      rubric: {
        what: "building a local hazard preparedness plan with an official safe action, two practical supplies, and a meeting or contact point",
        notYet: "Recommends unsafe actions (such as entering floodwater or standing near glass) or omits supplies or a meeting/contact plan.",
        partly: "Lists a safe action and appropriate supplies for the named hazard, needing a cue to add an agreed meeting spot or check-in contact.",
        yes: "Uses official guidance for the named hazard to combine an accurate safe action, two practical non-powered supplies, and a clear meeting place or contact.",
      },
    },
  },

  "aivo.geography.4.map-quake-volcano-pattern": {
    materials: "Pacific-centered world outline maps, earthquake/volcano coordinate lists, colored dot stickers, and plate-rim overlays",
    teach:
      "When you plot dozens of major earthquakes and active volcanoes onto one world map, they do not scatter evenly like confetti across every continent. Instead, most form a dramatic horseshoe-shaped arc curving all the way around the edges of the Pacific Ocean—from Chile and Peru up through Mexico, California, and Alaska, then sweeping across Japan, the Philippines, Indonesia, and New Zealand. Geographers call this huge belt the Pacific Ring of Fire because shifting slabs of Earth's crust meet along its edges. At the same time, careful map readers always check for exceptions outside the belt—such as Hawaii's volcanic islands rising over a hotspot right in the middle of the Pacific, or rare inland quakes like New Madrid, Missouri.",
    guided: {
      prompt: "You plot eight active volcanoes from a data list onto a Pacific-centered map: Mount St. Helens (Washington), Mount Fuji (Japan), Mount Rainier (Washington), Cotopaxi (Ecuador), Mount Pinatubo (Philippines), Mount Ruapehu (New Zealand), Mount Redoubt (Alaska), and Kilauea (Hawaii). Which pattern appears, and which event lies outside the rim belt?",
      choices: [
        "Seven volcanoes trace a Pacific rim belt, while Kilauea sits mid-ocean away from the rim",
        "All eight plotted volcanoes form a straight east-west line along the northern Arctic Circle",
        "All eight volcanoes scatter evenly across flat inland plains with zero Pacific rim clustering",
      ],
      correct: 0,
      hint: "Trace the seven rim sites around the edges of the Pacific, then notice where Hawaii sits in the open ocean center.",
    },
    practice: {
      prompt: "A data table lists ten strong earthquakes: seven occurred along coastal Chile, Alaska, Japan, Sumatra, and California; two occurred along the Mid-Atlantic Ridge near Iceland; and one occurred inland near New Madrid, Missouri. What accurate conclusion does plotting this data support?",
      choices: [
        "Earthquakes happen strictly along the Pacific Ring of Fire and never strike Atlantic or inland faults",
        "Quakes cluster along the Pacific rim, yet notable events also occur on Atlantic ridges and inland faults",
        "Earthquakes scatter completely evenly across Earth's surface with zero clustering near ocean plate edges",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each plotted volcano or earthquake location to whether it lies along the Pacific Ring of Fire belt or outside that rim.",
      pairs: [
        ["Mount Fuji in Japan and coastal Chile earthquakes", "Along the Pacific Ring of Fire belt"],
        ["Mount St. Helens in Washington and Alaskan Aleutian tremors", "Along the Pacific Ring of Fire belt"],
        ["Kilauea volcano on the Big Island of Hawaii (mid-ocean hotspot)", "Outside the Pacific rim belt"],
        ["New Madrid, Missouri inland seismic zone (central United States)", "Outside the Pacific rim belt"],
      ],
    },
    check: {
      prompt: "A classmate traces the Pacific Ring of Fire on a map and concludes, 'Since Kansas and Hawaii are not on the Pacific rim, neither place can ever experience a volcano or earthquake.' How does real plotted data answer that claim?",
      choices: [
        "Plotted maps confirm the classmate's rule because seismic activity stops entirely outside the Pacific rim",
        "Hawaii actually sits along the Rocky Mountain crest in North America rather than inside the Pacific Ocean",
        "Data confirms strong Pacific rim clustering while also showing off-belt events like Hawaii and inland quakes",
      ],
      correct: 2,
    },
    reteach:
      "Picture a giant horseshoe magnet laid around the borders of the Pacific Ocean. Put one sticker dot on each event from your data list: red dots for volcanoes, yellow dots for earthquakes. Step back and trace your finger along the crowded arc hugging the western coasts of South and North America and the eastern islands of Asia down to New Zealand—that crowded curve is the Pacific Ring of Fire. Next, look across the rest of the map and circle one sticker sitting away from that horseshoe, like Hawaii in mid-Pacific or Iceland in the Atlantic. Describing BOTH the main belt and an off-belt exception makes you a sharp map analyst.",
    transfer: {
      setting: "reviewing a science museum seismic globe",
      prompt: "At a museum exhibit, glowing pins light up the last 100 major quakes and eruptions. Thick bands glow along Peru, Mexico, Kamchatka, Japan, and Indonesia, while a bright single cluster glows in mid-Pacific Hawaii and a line runs down the center of the Atlantic Ocean through Iceland. Which caption accurately describes the globe?",
      choices: [
        "Most pins ring the Pacific Ocean, while off-belt clusters appear in mid-Pacific Hawaii and along Iceland's Atlantic ridge",
        "Glowing pins spread evenly across every continent and ocean basin with no noticeable belts or clustered arcs",
        "Active quakes and volcanoes appear strictly on small islands like Hawaii and Iceland, bypassing mainland coasts",
      ],
      correct: 0,
    },
    show: {
      prompt: "You plot nine supplied events on a Pacific-centered map: quakes in Chile, California, Alaska, Japan, and New Zealand; eruptions in Mexico, the Philippines, and Indonesia; plus an eruption at Mauna Loa in central-Pacific Hawaii. Which summary accurately reports the pattern?",
      choices: [
        "The nine events form no clustering pattern and spread equally across central Africa, Europe, and Antarctica",
        "Eight events trace the Pacific Ring of Fire arc, while Mauna Loa marks an active exception in mid-Pacific",
        "Mauna Loa connects Chile directly to Japan along a straight mid-ocean ridge dividing the Pacific in half",
      ],
      correct: 1,
      rubric: {
        what: "plotting earthquake and volcano locations to describe the Pacific rim clustering belt and identify an off-belt exception",
        notYet: "Describes events as purely random or claims earthquakes and volcanoes occur only along the Pacific rim with zero exceptions.",
        partly: "Plots Pacific events and traces the Ring of Fire arc accurately, needing a cue to mark and describe an event outside that belt.",
        yes: "Accurately plots the event list, traces the Pacific Ring of Fire clustering arc, and clearly marks and explains at least one off-belt exception.",
      },
    },
  },

  "aivo.geography.4.map-settlement-growth": {
    materials: "dated regional settlement sequence maps, Indigenous homeland overlays, primary-source migration excerpts, and timeline strips",
    teach:
      "Settlement history in any region unfolds in layers over time—starting long before later newcomers arrived. For example, a dated sequence of Oregon's Willamette Valley begins with Kalapuya Indigenous communities who managed prairie oak savannas, harvested camas bulbs, and fished salmon rivers for millennia. A second map from the 1840s–1850s shows thousands of wagon-train settlers arriving over the Oregon Trail, drawn by documented reports of fertile valley soil, mild rainy winters, and federal Donation Land Claims, which displaced Indigenous residents. Mapping earlier Indigenous homelands alongside later migration waves and tying each stop to a dated source gives an honest, complete geographic timeline.",
    guided: {
      prompt: "Look at a three-stage map sequence of Colorado's Front Range: Map 1 (pre-1850) marks Arapaho, Cheyenne, and Ute homelands and seasonal mountain-and-plains camp corridors; Map 2 (1859) marks new mining camps where Cherry Creek meets the South Platte River after documented gold discoveries; Map 3 (1870) shows rail lines linking Denver to transcontinental trade. What does this sequence reveal?",
      choices: [
        "Colorado's Front Range remained completely uninhabited until transcontinental rail crews built Denver in 1870",
        "Indigenous nations lived across the Front Range first, followed by 1859 gold camps and 1870 rail growth",
        "Arapaho, Cheyenne, and Ute communities first migrated into the Denver basin after 1870 to mine coal",
      ],
      correct: 1,
      hint: "Include both the earlier Indigenous presence on Map 1 and the documented gold and railroad draws on Maps 2 and 3.",
    },
    practice: {
      prompt: "A dated map sequence of the Ohio River Valley shows: (1750) Shawnee, Miami, and Haudenosaunee towns and river-trade paths; (1788) Marietta founded by eastern settlers traveling flatboats down the Ohio River; (1832) the Ohio and Erie Canal linking Lake Erie to the Ohio River, tripling inland town populations. Which documented reason best explains the 1832 growth wave?",
      choices: [
        "Ocean steamships sailed directly up from Chesapeake Bay over Appalachian passes into central Ohio",
        "Regional riverbeds dried out in 1832, pushing settlers away from waterways onto high wooded ridges",
        "The 1832 Ohio and Erie Canal opened low-cost water shipping linking inland farms to Lake Erie markets",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each dated regional source in a settlement sequence to the stage or factor it documents.",
      pairs: [
        ["Archaeological and oral-history maps of Kalapuya camas prairies before 1800", "Earlier Indigenous homeland and land use"],
        ["1843 wagon-train diary praising rich valley soil along the Willamette River", "Documented pull factor for later agricultural settlers"],
        ["1869 railway map showing a new depot town built at a mountain pass junction", "Transportation-driven settlement growth"],
        ["1855 treaty records documenting loss of ancestral valley lands", "Impact of later settlement expansion on earlier communities"],
      ],
    },
    check: {
      prompt: "A student starts a state settlement timeline in 1848 with the label 'First people arrive in California for the Gold Rush.' Using regional historical sources, what vital correction does the timeline need?",
      choices: [
        "Start earlier with diverse California Indigenous nations plus Spanish and Mexican communities before 1848",
        "Move the Gold Rush marker forward to 1948 because Sierra Nevada gold mining began after World War II",
        "Erase the 1848 Gold Rush completely because mineral rushes never drew large waves of regional settlers",
      ],
      correct: 0,
    },
    reteach:
      "Build a settlement-growth map sequence like a three-chapter flipbook so no chapter gets skipped. Chapter 1 shows who lived on and cared for the land earlier—naming Indigenous communities and how they used local rivers, coasts, or prairies. Chapter 2 marks a later dated wave of settlers and traces the actual route they traveled (river, trail, canal, or railroad). Chapter 3 attaches one sticky-note source card—a dated diary, land law, or shipping ledger—proving what drew newcomers to that exact town or valley.",
    transfer: {
      setting: "designing a state history hall exhibit",
      prompt: "Exhibit designers plan three sequential maps of Minnesota: Map 1 marks Dakota and Ojibwe villages, wild-rice lakes, and Mississippi river trade routes; Map 2 (1850s) shows lumber mills and flour mills expanding at St. Anthony Falls; Map 3 (1880s) shows rail spokes carrying prairie wheat to Minneapolis mills. Which summary connects the sequence to evidence?",
      choices: [
        "Human settlement in Minnesota began only in the 1880s after railroads bypassed St. Anthony Falls",
        "Dakota and Ojibwe waterway communities came first, followed by 1850s waterfall mills and 1880s wheat rail hubs",
        "Wild-rice lakes and river trade played no documented role in earlier Indigenous life across Minnesota",
      ],
      correct: 1,
    },
    show: {
      prompt: "Review a three-panel regional map set for the Hudson Valley: Panel 1 (pre-1609) maps Lenape and Mohican river villages and planting fields; Panel 2 (1624–1664) maps Dutch fur-trading posts at New Amsterdam and Fort Orange backed by company trade logs; Panel 3 (1825) shows booming canal towns after the Erie Canal opens. Which analysis accurately reads this sequence?",
      choices: [
        "Panel 2 documents Dutch fur traders as the earliest human communities ever to settle along the Hudson River",
        "Panel 3 shows that opening the Erie Canal in 1825 drew trade away from New Amsterdam and shrank canal towns",
        "It traces earlier Lenape and Mohican homelands, 1600s Dutch fur posts (trade logs), and 1825 Erie Canal growth",
      ],
      correct: 2,
      rubric: {
        what: "building a dated regional settlement sequence that includes earlier Indigenous communities and ties later movements to documented reasons",
        notYet: "Omits earlier Indigenous presence or lists settlement waves without dates or documented geographic reasons.",
        partly: "Orders dated settlement stages accurately, needing a prompt to include earlier Indigenous land use or tie one site to a documented reason.",
        yes: "Constructs an accurate dated sequence honoring earlier Indigenous communities alongside later waves and connects settlement sites to documented geographic draws.",
      },
    },
  },

  "aivo.geography.4.name-hemispheres": {
    materials: "globes with highlighted Equator and Prime Meridian/Antimeridian rings, hemisphere quadrants, and continent cutouts",
    teach:
      "Geographers divide Earth's sphere into halves called hemispheres using two great reference circles. The Equator (0° latitude) splits Earth into the Northern Hemisphere (north of 0°) and Southern Hemisphere (south of 0°). The Prime Meridian (0° longitude, passing through Greenwich, London) together with the Antimeridian (180° longitude in the Pacific) splits Earth into the Eastern Hemisphere (east of 0° to 180°) and Western Hemisphere (west of 0° to 180°). Every place sits in TWO hemispheres at once—and large continents that cross a dividing line sit in THREE or even ALL FOUR! For example, Australia sits strictly in the Southern and Eastern Hemispheres, South America crosses the Equator into Northern, Southern, and Western, and Africa crosses BOTH lines—putting Africa in all four hemispheres.",
    guided: {
      prompt: "Locate Australia on a globe marked with the Equator (0° latitude) and Prime Meridian/Antimeridian (0°/180° longitude). Australia lies entirely south of the Equator and east of the Prime Meridian (well west of 180°). Which hemispheres contain Australia?",
      choices: [
        "Northern and Western Hemispheres",
        "Northern and Eastern Hemispheres",
        "Southern and Eastern Hemispheres",
      ],
      correct: 2,
      hint: "Check south of 0° latitude first (Southern), then east of 0° longitude toward 180° (Eastern).",
    },
    practice: {
      prompt: "Trace the Equator (0° latitude) and the Prime Meridian (0° longitude) across Africa on a world map. The Equator cuts across central Africa (Kenya, Uganda, Gabon), and the Prime Meridian runs down western Africa (Algeria, Mali, Ghana). Which hemispheres does Africa lie in?",
      choices: [
        "All four hemispheres—Northern, Southern, Eastern, and Western",
        "Only the Southern and Eastern Hemispheres",
        "Only the Northern and Western Hemispheres",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each continent to the exact set of hemispheres it occupies relative to the Equator and Prime Meridian/Antimeridian split.",
      pairs: [
        ["Australia", "Southern and Eastern Hemispheres"],
        ["South America (crosses Equator; lies west of 0°)", "Northern, Southern, and Western Hemispheres"],
        ["Africa (crosses both 0° latitude and 0° longitude)", "Northern, Southern, Eastern, and Western Hemispheres"],
        ["Antarctica (surrounds South Pole across all longitudes)", "Southern, Eastern, and Western Hemispheres"],
      ],
    },
    check: {
      prompt: "A student looks at Europe on a map and says, 'Europe is entirely in the Northern and Eastern Hemispheres.' Trace the Prime Meridian (0° longitude) through London, France, and Spain. Why is the student's answer incomplete?",
      choices: [
        "Because southern Europe crosses the 0° Equator into the Southern Hemisphere along the Mediterranean",
        "Because Ireland, Portugal, and western Britain and Spain lie west of 0°, placing Europe in Northern, Eastern, and Western",
        "Because Europe lies south of the Prime Meridian, placing it inside the Southern and Eastern Hemispheres",
      ],
      correct: 1,
    },
    reteach:
      "Check hemispheres with two crisp ribbon cuts on a globe—one horizontal, one vertical! Cut 1 (Horizontal Equator): does the continent sit only above the Equator (Northern), only below (Southern), or cross right over it (BOTH Northern and Southern)? Cut 2 (Vertical Prime Meridian 0° and back-side Antimeridian 180°): does the continent sit east of 0° (Eastern), west of 0° (Western), or cross one of those vertical lines (BOTH Eastern and Western)? Checking both cuts separately ensures you never miss a hemisphere when a continent straddles a line.",
    transfer: {
      setting: "plotting a global sailboat race map",
      prompt: "A round-the-world sailboat tracking map shows vessels rounding Cape Horn at the southern tip of South America and later sailing north past Colombia and Ecuador. Because South America crosses the Equator while remaining west of the Prime Meridian, which three hemispheres does South America span?",
      choices: [
        "Northern, Southern, and Eastern Hemispheres",
        "Only Southern and Western Hemispheres",
        "Northern, Southern, and Western Hemispheres",
      ],
      correct: 2,
    },
    show: {
      prompt: "Using a globe with the Equator, Prime Meridian, and 180° Antimeridian highlighted, compare Antarctica and Africa. Which hemisphere classification is completely accurate for both?",
      choices: [
        "Antarctica lies in Southern, Eastern, and Western Hemispheres; Africa lies in all four hemispheres",
        "Both Antarctica and Africa lie strictly within the Southern and Eastern Hemispheres without crossing 0°",
        "Antarctica lies in all four hemispheres, while Africa lies strictly in Northern and Eastern Hemispheres",
      ],
      correct: 0,
      rubric: {
        what: "identifying all hemispheres a continent occupies using the Equator and Prime Meridian/Antimeridian, including continents crossing boundaries",
        notYet: "Confuses latitude and longitude dividing lines or names only one hemisphere per continent.",
        partly: "Identifies hemispheres accurately for single-quadrant continents like Australia, needing a cue when a continent crosses the Equator or Prime Meridian.",
        yes: "Accurately determines a continent's position against both the Equator and the 0°/180° meridian split, naming multiple hemispheres whenever a continent crosses a boundary.",
      },
    },
  },

  "aivo.geography.4.pick-right-map": {
    materials: "matched road, physical, and political map trios of the same state, legend highlight strips, and inquiry cards",
    teach:
      "Geographers do not crowd every detail onto one messy page; instead, they create specialized map types—each designed to answer different questions cleanly. A political map uses clear boundary lines, distinct country or state colors, and star symbols to show borders, capitals, and cities. A physical map uses elevation colors, shading, and blue river lines to show landforms like mountain ranges, valleys, plateaus, and basins. A road map highlights numbered highways, interstates, exits, bridges, and town-to-town mileage. Checking the question first—and verifying the map legend—guarantees you grab the exact tool you need.",
    guided: {
      prompt: "A traveler asks: 'Which interstate highway connects Denver to Salt Lake City, and which towns have rest stops along the drive?' You have three maps of the region: a physical map, a political map, and a road map. Which map answers this question, and what legend feature proves it?",
      choices: [
        "The road map, because its legend shows interstate shields, highway routes, and rest-stop icons",
        "The physical map, because elevation shading and contour lines show interstate speeds and rest exits",
        "The political map, because state capital stars and county lines list every highway exit along the drive",
      ],
      correct: 0,
      hint: "Match 'interstate highway' and 'rest stops' to the map legend built for driving routes.",
    },
    practice: {
      prompt: "Your science group needs to answer this question: 'Where are the highest mountain ridges and lowest river valleys located inside Montana?' Which map should your group select?",
      choices: [
        "A road map showing interstate mile markers, highway exits, and bridge routes",
        "A physical map whose elevation key shows mountain ranges, peaks, and valleys",
        "A political map showing colored county borders, towns, and capital stars",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each geographic question to the specific map type designed to answer it best.",
      pairs: [
        ["Which countries share a land border with Brazil, and what is Brazil's capital?", "Political map"],
        ["Where do the Appalachian Mountains rise highest above the Coastal Plain?", "Physical map"],
        ["Which state route avoids toll bridges between Harrisburg and Pittsburgh?", "Road map"],
        ["Which counties sit in the northwest corner of Illinois?", "Political map"],
      ],
    },
    check: {
      prompt: "A student needs to find which US states touch Lake Michigan and name each state's capital city. The student grabs a physical elevation map with no state borders or capital symbols. Why is a political map a better choice?",
      choices: [
        "Physical maps are unable to print freshwater lakes, shorelines, or major river systems",
        "Road maps cannot be printed for states bordering the Great Lakes shipping corridors",
        "Political maps display state boundary lines, state names, and capital star symbols",
      ],
      correct: 2,
    },
    reteach:
      "Remember the three map jobs with three quick keywords: Borders = Political, Landforms = Physical, Routes = Road. Read your question and underline the main clue word: words like 'capital,' 'border,' 'state,' or 'county' send you to the Political map; words like 'elevation,' 'mountains,' 'plain,' 'valley,' or 'basin' send you to the Physical map; words like 'interstate,' 'highway,' 'exit,' or 'bridge route' send you to the Road map. Always peek at the map key to confirm that exact symbol is on the page!",
    transfer: {
      setting: "helping at a public library reference desk",
      prompt: "Three library visitors ask questions at once: Visitor 1 wants the capital city of Peru and its neighboring countries; Visitor 2 wants to see where the Andes Mountains meet the Amazon Basin; Visitor 3 wants the paved highway route from Lima to Cusco. Which map order serves Visitors 1, 2, and 3?",
      choices: [
        "Visitor 1: political map; Visitor 2: physical map; Visitor 3: road map",
        "Visitor 1: road map; Visitor 2: political map; Visitor 3: physical map",
        "Visitor 1: physical map; Visitor 2: road map; Visitor 3: political map",
      ],
      correct: 0,
    },
    show: {
      prompt: "Match three questions to the right map layers and explain one key feature: (Q1) 'What is the shortest paved highway between Austin and San Antonio?' (Q2) 'Which states border Tennessee?' (Q3) 'Where is the Edwards Plateau elevated above the coastal plain?' Which selection is completely accurate?",
      choices: [
        "Q1: physical map (elevation key); Q2: road map (highway numbers); Q3: political map (capital star symbols)",
        "Q1: road map (highway numbers); Q2: political map (state borders); Q3: physical map (elevation shading)",
        "Q1: political map (state borders); Q2: physical map (elevation shading); Q3: road map (highway shields)",
      ],
      correct: 1,
      rubric: {
        what: "selecting between road, physical, and political maps for given questions and justifying with legend features",
        notYet: "Selects map types that lack the required layer or cannot link a chosen map to its legend features.",
        partly: "Matches two of three questions to the right map type, needing a cue to cite a legend symbol or feature supporting one choice.",
        yes: "Selects the right road, physical, or political map for all three questions and cites specific legend features that provide the needed data.",
      },
    },
  },

  "aivo.geography.4.plan-trip-route": {
    materials: "regional highway maps, mileage charts, speed/schedule cards, and trip-time check tables",
    teach:
      "Planning a practical day trip takes two geographic skills working together: ordering stops cleanly so you do not waste miles zigzagging back and forth, and checking total travel PLUS visit time against your schedule. Suppose a class bus leaves Oak Town at 9:00 a.m.: Leg 1 runs 30 miles north to River Museum at 60 mph (30 minutes driving); Leg 2 continues 45 miles north to Cedar Park at 45 mph (1 hour driving); Leg 3 loops 15 miles back to Oak Town at 30 mph (30 minutes driving). Adding leg distances gives 30 + 45 + 15 = 90 miles, and adding driving legs gives 0.5 + 1 + 0.5 = 2 hours. Adding 1.5 hours spent exploring the museum and park yields 3.5 hours total—arriving home at 12:30 p.m.",
    guided: {
      prompt: "A field-trip bus follows a three-leg loop: Leg 1 from School to Science Center is 20 miles at 40 mph; Leg 2 from Science Center to Botanical Garden is 30 miles at 60 mph; Leg 3 from Botanical Garden back to School is 25 miles at 50 mph. What are the total loop distance and total driving time (not counting visit stops)?",
      choices: [
        "75 miles total and 3 hours of driving (1 hour per leg)",
        "75 miles total and 1 hour 30 minutes of driving (30 minutes per leg)",
        "50 miles total and 1 hour of driving across the three legs",
      ],
      correct: 1,
      hint: "Find each leg's time first: 20 mi at 40 mph = 30 min; 30 mi at 60 mph = 30 min; 25 mi at 50 mph = 30 min. Then add both distances and times.",
    },
    practice: {
      prompt: "A family leaves home at 9:00 a.m. for a two-stop day trip. Leg 1 to Fort History is 45 miles at 45 mph (1 hour). They explore Fort History for 1 hour. Leg 2 from Fort History to Lake Overlook is 30 miles at 60 mph (30 minutes). What time do they reach Lake Overlook?",
      choices: [
        "10:30 a.m., adding 1 hour driving plus 30 minutes driving without stop time",
        "12:30 p.m., counting 1 hour visiting plus 2 hours driving on the second leg",
        "11:30 a.m., combining 1 hour driving, 1 hour visiting, and 30 minutes driving",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each highway leg's distance and steady travel speed to its estimated driving time.",
      pairs: [
        ["30 miles at 60 miles per hour", "30 minutes"],
        ["45 miles at 45 miles per hour", "1 hour"],
        ["75 miles at 50 miles per hour", "1 hour 30 minutes"],
        ["120 miles at 60 miles per hour", "2 hours"],
      ],
    },
    check: {
      prompt: "A student plans a 9:00 a.m. museum trip with three driving legs (40 minutes, 50 minutes, and 30 minutes) plus 1 hour at Museum A and 1 hour at Museum B, then writes: 'We will return to school by 11:30 a.m.' Run a total trip-time check on this plan!",
      choices: [
        "Short by 1.5 hours—2 hours driving plus 2 hours visiting takes 4 hours, returning at 1:00 p.m.",
        "On schedule—40 + 50 + 30 minutes equals 1 hour driving plus 1.5 hours visiting, returning at 11:30 a.m.",
        "Arrives early at 10:30 a.m.—counting 30 minutes per leg plus 30 minutes visiting both museums together",
      ],
      correct: 0,
    },
    reteach:
      "Treat trip planning like a four-column ledger: Leg, Miles, Speed, and Minutes. First, trace your three stops on the road map in one clean forward path or loop so you never backtrack across the same road twice. Second, divide miles by speed for each leg (remember: half the speed in miles = 30 minutes, full speed = 1 hour). Third, add ALL driving times AND ALL visit times together—forgetting stop time is the #1 trip-planning slip! Finally, add that grand total onto your departure clock time to verify whether you get back before dismissal.",
    transfer: {
      setting: "planning a ferry-and-shuttle island outing",
      prompt: "A summer camp group departs Harbor Depot at 8:30 a.m. using fixed transit schedules: a 20-minute bus ride to North Pier, a 40-minute ferry ride to Pine Island, a 1-hour guided Lighthouse tour, and a 30-minute island shuttle to Cove Beach. If every connection leaves promptly, when does the group reach Cove Beach?",
      choices: [
        "10:00 a.m., adding the 20-minute bus, 40-minute ferry, and 30-minute shuttle without the tour",
        "11:00 a.m., totaling 2 hours 30 minutes across all transit legs and the Lighthouse tour",
        "12:15 p.m., counting 3 hours 45 minutes across the bus, ferry, tour, and shuttle legs",
      ],
      correct: 1,
    },
    show: {
      prompt: "Along an east-west highway, Town A sits at Mile 0, Old Mill sits at Mile 20, Cedar Falls sits at Mile 50, and Sky Observatory sits at Mile 80. Your class visits all three stops in order from Town A at an average driving speed of 40 mph, spending 20 minutes at each of the three stops (1 hour total visiting). Which trip plan and total-time check are accurate?",
      choices: [
        "Order: Observatory -> Mill -> Falls; 80 miles one-way; 1 hour total driving and visiting combined",
        "Order: Mill -> Observatory -> Falls; 60 miles one-way; 4 hours total driving and visiting combined",
        "Order: Mill (20 mi) -> Falls (30 mi) -> Observatory (30 mi) = 80 mi; 2 hr driving + 1 hr stops = 3 hr",
      ],
      correct: 2,
      rubric: {
        what: "sequencing three day-trip stops, estimating leg distances and travel times from stated rates, and checking total trip time",
        notYet: "Orders stops inefficiently with unnecessary backtracking or omits visit times or legs when checking total trip time.",
        partly: "Sequences three stops and calculates leg distances accurately, needing support to convert rates to time or run a final total-time check.",
        yes: "Sequences three stops logically, calculates accurate leg distances and travel times from stated rates or schedules, and verifies total trip time with an explicit check.",
      },
    },
  },

  "aivo.geography.4.read-population-map": {
    materials: "population density choropleth maps, dot-density overlays, state city tables, and physical/route overlay cards",
    teach:
      "A population map reveals an uneven pattern across almost every state and continent: residents cluster densely in certain corridors while vast stretches remain lightly settled. Always inspect the legend first—on a shaded choropleth map, dark red or purple usually shows hundreds or thousands of people per square mile, while pale yellow shows fewer than ten people per square mile. Next, place a physical or transportation map beside the population map to spot WHY that contrast exists! Dense clusters commonly line sheltered port harbors, navigable river valleys, major highway/rail crossroads, and urban job centers, whereas rugged alpine peaks, arid deserts, and marshy lowlands typically have far fewer residents.",
    guided: {
      prompt: "Look at a population density map of Egypt alongside a physical map. The narrow dark-purple ribbon of the Nile River Valley and Delta holds over 1,000 people per square mile, while the wide pale-yellow Sahara Desert on both sides holds fewer than 2 people per square mile. Which reason best pairs this contrast with a geographic feature?",
      choices: [
        "The Sahara Desert stays lightly populated because seasonal ocean tides flood its interior sand basins",
        "Egypt's main paved highways and railways cross the open desert dunes rather than following the Nile Valley",
        "The Nile provides freshwater, fertile soil, and transport, while the arid Sahara limits water and farming",
      ],
      correct: 2,
      hint: "Compare what the Nile Valley provides for drinking water, crops, and cities versus the dry desert flanking it.",
    },
    practice: {
      prompt: "A population table of Colorado shows over 80% of residents living in a narrow north-south strip along the Front Range (Denver, Colorado Springs, Fort Collins) where interstate highways, airports, universities, and flat plains meet the foothills, while high alpine counties above 9,000 feet hold very small towns. What best explains this high-versus-low concentration?",
      choices: [
        "The Front Range concentrates jobs, flat land, airports, and highways, while steep snowy peaks limit urban size",
        "High alpine counties sit below sea level along flooded valleys where towns cannot build paved highways",
        "Alpine counties hold more interstate corridors and airports than Denver yet keep smaller residential districts",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each map zone to whether it typically shows high population concentration or low population concentration, based on access and environment clues.",
      pairs: [
        ["Coastal harbor hub with rail lines, universities, and hospitals", "High population concentration"],
        ["Steep, glaciated mountain peaks above treeline with one seasonal pass", "Low population concentration"],
        ["River-port metro area where three interstates intersect", "High population concentration"],
        ["Arid interior salt-flat basin far from rivers and major highways", "Low population concentration"],
      ],
    },
    check: {
      prompt: "On a state population map, dark shading marks over 500 people per square mile and light tan marks under 10 people per square mile. A student points to the biggest light-tan county on the map and says, 'That huge county must have the most residents.' Why does the map legend show otherwise?",
      choices: [
        "Light-tan shading marks dense urban districts while dark shading marks sparsely settled rural counties",
        "Large area does not mean high population—light tan shows under 10 residents per square mile, far below dark cities",
        "County population maps display farmland acres rather than the number of people living per square mile",
      ],
      correct: 1,
    },
    reteach:
      "Read any population map with a two-step 'Spot and Pair' habit. Step 1 (Spot with the Key): look at the legend first so you know which color or dot cluster means MANY people and which means FEW people—never confuse a big empty area with a crowded one! Point to one high-density cluster and one low-density area. Step 2 (Pair with a Clue): ask what helps people live and work in the high spot—such as a port, river, highway corridor, or job hub—versus what limits building in the low spot, such as extreme aridity, steep cliffs, or limited transport access.",
    transfer: {
      setting: "locating a new regional public library",
      prompt: "County planners compare two sites on a population dot map (1 dot = 500 residents) overlaid with bus lines. East Junction shows 24 tightly packed dots beside two commuter rail stations and a shopping hub; North Ridge shows 2 scattered dots along an unpaved mountain road. Which insight from the map guides planners?",
      choices: [
        "North Ridge serves more daily patrons because its two dots cover a wider mountain area than East Junction",
        "Population dots count library books per square mile rather than showing where county residents live",
        "East Junction clusters roughly 12,000 residents near rail transit, reaching far more people than North Ridge",
      ],
      correct: 2,
    },
    show: {
      prompt: "Examine a population-density map of Australia paired with a rainfall and port map: dark shading packs southeastern and coastal cities like Sydney, Melbourne, and Brisbane (mild coasts, deep harbors, major job centers), while vast pale-shaded central interior plains (arid Outback) show under 1 person per square mile. Which explanation accurately interprets both maps?",
      choices: [
        "Residents cluster along mild southeastern ports and job hubs, while the arid central interior stays sparsely settled",
        "Most residents live across the wide central Outback because pale shading on density maps marks the largest totals",
        "Population distributes evenly across Australia's coast and interior regardless of rainfall, harbors, or job centers",
      ],
      correct: 0,
      rubric: {
        what: "using a population map key or table to identify high and low concentrations and pairing contrasts with geographic or access reasons",
        notYet: "Misreads density shading (such as equating large land area with large population) or omits a geographic reason for the contrast.",
        partly: "Identifies high and low population zones accurately from the key, needing a cue to link the contrast to jobs, water, terrain, or access routes.",
        yes: "Uses the map key accurately to locate both high and low population concentrations and connects the contrast to concrete features such as job hubs, water, or transport routes.",
      },
    },
  },

  "aivo.geography.4.read-resource-map": {
    materials: "regional economic resource maps, pictograph legends, production tables, and cluster-tracing frames",
    teach:
      "A resource map uses picture symbols or color patterns in a key to show what raw materials, crops, and energy a region produces—and WHERE producers cluster together. For example, a Pacific Northwest resource map might show clusters of tree icons across western mountain slopes, apple icons grouped tightly inside irrigated central Washington valleys, and fish icons along coastal bays. Always read the map key carefully before drawing conclusions about AMOUNT: a slightly larger symbol drawn in open white space does NOT mean larger harvest volume unless the legend explicitly states that symbol size equals quantity!",
    guided: {
      prompt: "Examine a resource map of the Great Lakes region. Its key lists: Gear = manufacturing, Corn = grain farming, Ore Cart = iron mining, and Log = timber. Eight Ore Cart icons cluster tightly around northern Minnesota's Mesabi Range, while Corn icons cover southern Illinois and Indiana, and Gear icons cluster around Detroit and Chicago. What does this map show?",
      choices: [
        "Iron mining clusters in northern Minnesota, grain farming spans southern plains, and factories cluster at lake hubs",
        "Northern Minnesota specializes strictly in corn farming while Detroit and Chicago mine iron along the Mesabi Range",
        "Southern Illinois and Indiana focus solely on timber logging while northern Minnesota runs large urban factories",
      ],
      correct: 0,
      hint: "Match each cluster of repeated icons directly to its label in the resource map key.",
    },
    practice: {
      prompt: "On a state resource map, the key says 'One Peach icon = peach orchards present' (with NO size scale). Central Valley has six small Peach icons clustered tightly together; North County has one oversized Peach icon drawn large to fill empty space. A student claims North County grows more peaches because its icon is bigger. What is the accurate map reading?",
      choices: [
        "North County produces more peaches because any oversized symbol on a map automatically represents higher volume",
        "Icon size does not show quantity unless the key says so; Central Valley's six icons show the main cluster",
        "Both counties produce identical peach harvests because one large icon always equals six small clustered icons",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each map-reading observation on a state resource map to whether it is an accurate reading or a common map-key mistake.",
      pairs: [
        ["Identifying wheat and cattle by matching icons directly to the map key", "Accurate map reading"],
        ["Circling five tightly grouped copper icons in southern Arizona as a mining cluster", "Accurate map reading"],
        ["Assuming a larger drawn fish symbol means double the catch when the key lists no size scale", "Common map-key mistake"],
        ["Claiming an unlabeled white gap produces gold without checking the legend", "Common map-key mistake"],
      ],
    },
    check: {
      prompt: "A data table of county production in Idaho lists: Canyon County (potatoes, onions, dairy), Twin Falls County (potatoes, sugar beets, dairy), Bingham County (potatoes, wheat), and Shoshone County (silver, timber). Where does potato production cluster, and what other resource appears in Shoshone County?",
      choices: [
        "Potatoes cluster strictly in Shoshone County while Canyon and Bingham Counties focus exclusively on silver mining",
        "All four Idaho counties mine silver and harvest timber while importing potatoes from outside the state",
        "Potatoes cluster across Canyon, Twin Falls, and Bingham Counties, while Shoshone produces silver and timber",
      ],
      correct: 2,
    },
    reteach:
      "Read every resource map in three calm steps: Key, Cluster, Check Size! First (Key): point to each icon in the legend and name the exact product it stands for. Second (Cluster): scan the map for spots where several matching icons sit close together—that tight group is a production cluster tied to local soil, water, or mineral deposits. Third (Check Size): ask 'Does the legend say big icon = more tons?' If NOT, ignore icon size and rely on icon clusters or a supplied production table instead.",
    transfer: {
      setting: "planning a farm-to-market exhibit",
      prompt: "An agricultural resource map of California shows Almond icons clustered down the Central Valley, Grape icons clustered in Napa, Sonoma, and Central Valley, and Timber icons along the rainy northern coast. The legend states 'Each symbol marks a major producing district; symbol size is decorative.' Which statement accurately uses this map?",
      choices: [
        "Almonds and grapes cluster in Central/wine valleys, timber clusters on the north coast, and icon size is decorative",
        "Timber production clusters across the southern desert while almond orchards line only the northern foggy coast",
        "Whichever district displays the tallest drawn grape icon automatically produces the greatest tonnage of fruit",
      ],
      correct: 0,
    },
    show: {
      prompt: "Inspect a resource map of Wyoming and neighboring plains with a key stating 'Icons show presence of producing sites (not scaled by volume).' Coal icons cluster tightly in northeast Wyoming's Powder River Basin, Wind Turbine icons cluster across windy southern corridors, and Cattle icons appear across eastern grasslands. Which reading accurately identifies products and a cluster without misreading symbol size?",
      choices: [
        "The largest drawn cattle icon proves eastern grasslands produce greater total tonnage than coal or wind turbines",
        "Wyoming produces coal (clustering in northeast Powder River Basin), southern wind power, and cattle—ignoring icon size",
        "Because coal clusters in the northeast basin, Wyoming produces neither wind electricity nor cattle anywhere else",
      ],
      correct: 1,
      rubric: {
        what: "reading a resource map key to name regional products and locate clusters without misinterpreting unscaled symbol sizes",
        notYet: "Misidentifies map symbols or treats decorative icon size as production quantity when the key gives no size scale.",
        partly: "Uses the map key to name two regional products and one cluster, needing a cue to verify whether symbol size indicates quantity.",
        yes: "Accurately reads the key to name multiple products, locates a production cluster on the map, and correctly avoids reading unscaled symbol size as quantity.",
      },
    },
  },

  "aivo.geography.4.trace-watershed-drainage": {
    materials: "crumpled-paper watershed models, raised relief maps, washable ridge markers, spray bottles, and outlet flags",
    teach:
      "A watershed—also called a drainage basin—is all the land area whose rain and melting snow flow downhill into one shared river, lake, or bay. Gravity pulls every drop of water downhill along the steepest slope, so small hillside trickles merge into creeks, creeks merge into tributaries, and tributaries join one main river stem flowing to a single outlet. What separates two neighboring watersheds? A high crest of land called a ridge or divide! On a raised relief map or crumpled-paper model, rain landing just one foot west of a mountain ridge flows down into the Western River watershed, while rain landing one foot east of that exact same ridge flows into the Eastern River watershed.",
    guided: {
      prompt: "Look at a raised relief map with a high north-south ridge running down the center. Raindrop A lands on the western slope of the ridge; Raindrop B lands in a valley west of the ridge; Raindrop C lands just over the crest on the eastern slope. Western streams flow to Pine Bay, while eastern streams flow to Cedar Lake. Which raindrops drain to the same outlet?",
      choices: [
        "Raindrops A and C drain together to Cedar Lake by climbing over the crest",
        "Raindrops A and B both drain downhill into Pine Bay, while the central ridge sends Raindrop C toward Cedar Lake",
        "All three raindrops stay motionless at the top of the ridge forever",
      ],
      correct: 1,
      hint: "Follow gravity downhill from each dot without ever crossing upward over the central ridge line.",
    },
    practice: {
      prompt: "In the classroom crumpled-paper watershed model, you trace the highest paper ridges in brown marker and spray blue water over the crumpled peaks. Blue streams pool in two separate low creases—Left Basin and Right Basin—separated by a tall central fold. What real-world feature does that tall central fold represent?",
      choices: [
        "A river mouth delta at sea level",
        "An underground aquifer pipe pumping water uphill",
        "A watershed divide (ridge) that separates rain into two different drainage basins",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each watershed map feature to its role in guiding rainfall downhill.",
      pairs: [
        ["High mountain ridge or crest between two valleys", "Watershed divide separating two drainage areas"],
        ["Small hillside creek flowing into a larger river", "Tributary feeding the main channel"],
        ["Bay or ocean mouth where the main river empties", "Watershed outlet"],
        ["Entire land slope whose runoff drains to that single river", "Watershed (drainage basin)"],
      ],
    },
    check: {
      prompt: "In North America, the Continental Divide runs along the high crests of the Rocky Mountains. Rain falling on the western slopes drains toward the Pacific Ocean, while rain falling on the eastern slopes drains toward the Mississippi River and Gulf of Mexico. Suppose a rainstorm drops water 5 miles east of the Continental Divide in Colorado. Where does that runoff head?",
      choices: [
        "Eastward down the eastern slope toward the Mississippi River system and Gulf of Mexico",
        "Westward uphill across the Rocky Mountain crest into the Pacific Ocean",
        "Straight north across the ridge into both oceans at the same instant",
      ],
      correct: 0,
    },
    reteach:
      "Think of a watershed like the sloping roof of a house with a peak ridge running down the middle. Rain hitting the left roof slope slides strictly into the left gutter and downspout (Outlet 1); rain hitting the right roof slope slides strictly into the right gutter and downspout (Outlet 2). Water never climbs backward over the roof peak! On any raised map, put your finger on a raindrop dot, feel which way the land slopes downward, and follow that slope until creeks join one river outlet. Every dot on the same side of the ridge shares the same watershed.",
    transfer: {
      setting: "investigating stream water quality",
      prompt: "A town draws drinking water from Clear River, which empties into Clear Bay. Fertilizer spills occur at two farms: Farm 1 sits in Clear River's upstream valley inside the ridge rim; Farm 2 sits across the eastern mountain divide where creeks flow away into Muddy Creek. Which farm's runoff could reach Clear River's outlet?",
      choices: [
        "Only Farm 2, because ridges funnel rainwater backward uphill from Muddy Creek",
        "Farm 1, because it sits inside Clear River's watershed slope, whereas the ridge separates Farm 2 into Muddy Creek's drainage area",
        "Neither farm, because rain falling on hillside fields never enters valley streams",
      ],
      correct: 1,
    },
    show: {
      prompt: "On a relief model with a clear central ridge, Point X sits high on the north slope above Willow Creek (flowing to Willow Lake), Point Y sits lower along a side ravine feeding Willow Creek, and Point Z sits south of the ridge above Stone Brook (flowing to Ocean Cove). Which drainage trace is completely accurate?",
      choices: [
        "Points X, Y, and Z all drain into Ocean Cove because Ocean Cove sits at the bottom of the model",
        "Point X drains over the ridge into Stone Brook, while Points Y and Z share Willow Lake",
        "Points X and Y both drain downhill through Willow Creek to Willow Lake, while the central ridge separates Point Z so it drains via Stone Brook to Ocean Cove",
      ],
      correct: 2,
      rubric: {
        what: "tracing downhill runoff paths from multiple points to their outlets and using a ridge to separate two watersheds",
        notYet: "Traces water uphill across ridges or assigns points on opposite sides of a divide to the same river outlet.",
        partly: "Traces downhill paths accurately from two points to an outlet, needing a cue to use the ridge line to separate a third point into a neighboring basin.",
        yes: "Accurately traces downhill paths from all three mapped points to their correct outlets and clearly identifies the ridge dividing the two drainage areas.",
      },
    },
  },

  // ─────────────────────────── GRADE 5 (17 skills) ───────────────────────────

  "aivo.geography.5.classify-earth-processes": {
    materials: "Earth-process diagram cards, local-gain/loss sorting mats, sediment-flow arrows, and landform case photos",
    teach:
      "Earth's surface is constantly reshaped by two opposing kinds of processes: constructive processes that build land UP at a specific spot, and destructive processes that wear land DOWN at a specific spot. Volcanic eruptions pouring cooling lava along Hawaii's shore, tectonic forces uplifting mountain ridges, and rivers depositing silt to grow a delta all cause local land gain. Conversely, rushing river erosion carving a canyon, ocean waves undercutting sea cliffs, and glaciers scraping mountain valleys all cause local land loss. Crucially, Earth material does not simply disappear when worn away—geographers trace where moved material travels, because rock eroded from an upstream cliff often settles downstream to build up a sandbar or delta.",
    guided: {
      prompt: "Trace a river system from mountain to sea: high in the canyon, swift rapids undercut rock walls and carry pebbles away; at the coast, calm bay water slows the river and drops silt to form new marsh islands. How should you classify the process at each specific location?",
      choices: [
        "Upstream canyon erosion wears down land (local loss), while downstream delta deposition builds up land (local gain) using that moved sediment",
        "Upstream canyon erosion builds up tall cliffs, while downstream deposition wears away islands",
        "Both locations experience only land loss because river sediment vanishes into thin air",
      ],
      correct: 0,
      hint: "Check whether earth material is being removed (loss) or added (gain) at each exact spot along the river.",
    },
    practice: {
      prompt: "On a sandy ocean coast, strong winter storm waves scour sand off North Cliff (shrinking the beach by 15 feet), and a coastal current carries that sand two miles south where calmer cove water piles it into a wider spit at South Point. Which statement accurately tracks both processes and where the sand goes?",
      choices: [
        "North Cliff experiences constructive deposition while South Point experiences volcanic uplift",
        "Wave erosion wears down North Cliff, and the coastal current moves that sand south where deposition builds up South Point",
        "Storm waves permanently destroy the sand grains so zero material reaches South Point",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each location-specific Earth process by whether it builds up land (local gain) or wears down land (local loss).",
      pairs: [
        ["Cooling lava flows adding fresh basalt shoreline on Hawaii's coast", "Builds up land (local gain)"],
        ["River rapids cutting deeper into sandstone along the Grand Canyon", "Wears down land (local loss)"],
        ["Wind dropping fine sand behind beach grass to pile taller coastal dunes", "Builds up land (local gain)"],
        ["Moving valley glacier scraping and plucking rock from high cirque walls", "Wears down land (local loss)"],
      ],
    },
    check: {
      prompt: "A classmate says, 'Weathering and erosion make rocks vanish forever, so Earth shrinks smaller every year.' How does tracing sediment movement correct that idea?",
      choices: [
        "Erosion only breaks rocks inside deep oceans where dry land never loses sediment",
        "Volcanic eruptions remove coastal rock faster than rivers can carry silt downstream",
        "Erosion wears one spot down, while water, wind, or ice deposits that material elsewhere",
      ],
      correct: 2,
    },
    reteach:
      "When classifying any Earth process, zoom into ONE exact spot on the diagram and ask: 'Is rock or soil being ADDED here (+) or REMOVED here (-)?' Lava erupting onto a slope, plates folding upward, or mud settling at a river mouth all get a plus sign (+) for building up. Waves battering a cliff, glaciers grinding rock, or streams carving gullies all get a minus sign (-) for wearing down. Finally, draw one arrow from every minus-sign erosion spot to show where water, wind, or ice carries that sediment next!",
    transfer: {
      setting: "interpreting a national park geology trail",
      prompt: "Along a desert park trail, wind blasts sand against a sandstone arch (slowly thinning its rock pillars) and sweeps loose grains across a valley floor where they pile into tall crescent dunes against a ridge. How would a park sign classify both locations?",
      choices: [
        "Wind erosion wears down the sandstone arch, and deposition builds valley dunes with that sand",
        "Both the thinning sandstone arch and the rising valley dunes result from tectonic mountain uplift",
        "Wind deposition carves away the sandstone arch while volcanic lava piles up the crescent dunes",
      ],
      correct: 0,
    },
    show: {
      prompt: "Look at five mapped sites: (1) Lava hardening on a volcanic island shore; (2) Ocean surf undercutting a chalk cliff; (3) River silt extending a bay delta; (4) Glacier carving a U-shaped mountain trough; (5) Wind blowing eroded soil onto a leeward dune ridge. Which grouping sorts all five accurately and tracks material movement?",
      choices: [
        "Building up: Sites 2 and 4; Wearing down: Sites 1, 3, and 5—with cliff rock vanishing into open water",
        "Building up: Sites 1, 3, and 5; Wearing down: Sites 2 and 4—with moved sediment carried to deposit sites",
        "All five sites build up land locally because rivers, glaciers, and ocean surf always add extra rock layers",
      ],
      correct: 1,
      rubric: {
        what: "classifying location-specific Earth processes as building up or wearing down land and tracking where moved material travels",
        notYet: "Confuses constructive deposition/eruption with destructive erosion, or assumes eroded material disappears completely.",
        partly: "Sorts four or five processes accurately by local gain or loss, needing a cue to show with arrows or words where moved sediment travels.",
        yes: "Accurately classifies all five location-specific processes by local gain or loss and clearly traces where eroded material is transported and deposited.",
      },
    },
  },

  "aivo.geography.5.compare-immigration-waves": {
    materials: "dated immigration-wave maps, port arrival charts, primary-source letters, and two-wave comparison tables",
    teach:
      "Over the last two centuries, different immigration waves brought newcomers from changing world regions to the United States for varied combinations of reasons—and newcomers settled in different places depending on arrival ports, jobs, and family networks. Compare two documented waves: in the 1840s–1850s, severe potato blight and rural poverty pressed many Irish families toward Northeast port cities like Boston and New York, while many German immigrants sought farmland or fled 1848 political unrest and settled in Midwest towns like Milwaukee and St. Louis. By contrast, in the 1880s–1920s, millions arrived from Southern and Eastern Europe (such as Italy, Poland, and Russia) and East Asia, settling heavily in industrial factory cities like Chicago and Pittsburgh or West Coast farming and rail hubs. Even inside one wave, motives were never uniform—some sought wages, others safety, and others reunion with relatives.",
    guided: {
      prompt: "Compare two dated source packets: Wave 1 (1845–1855) documents heavy Irish migration through Boston and New York during the potato famine alongside German migration to Midwest farms; Wave 2 (1890–1915) documents large Italian and Polish migrations into Ellis Island and industrial factory cities like Chicago and Pittsburgh. Which comparison accurately contrasts origins, reasons, and destinations?",
      choices: [
        "Both waves came mainly from East Asian ports and settled strictly on rural farming valleys across the South",
        "Wave 1 drew Northern/Western Europeans to ports and farms; Wave 2 drew Southern/Eastern Europeans to factory cities",
        "Wave 2 arrived fifty years earlier than Wave 1 and centered exclusively on frontier towns along the Pacific coast",
      ],
      correct: 1,
      hint: "Compare each wave's origin region, documented reason, and destination cities directly from the two dated packets.",
    },
    practice: {
      prompt: "A primary-source packet on 1890–1910 Italian immigration includes three letters: Letter A describes leaving southern Italy because rocky hillsides yielded tiny harvests; Letter B describes a stonecutter invited by his brother who already owned a shop in Philadelphia; Letter C describes a music teacher seeking conservatory work in New York. What does reading all three letters teach us?",
      choices: [
        "Every Italian newcomer left for one identical economic reason and settled into the exact same trade",
        "Personal family letters cannot reveal why immigrants selected particular American cities or workshops",
        "Even within one wave, families had varied motives—from farm hardship to family ties and skilled careers",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each dated historical immigration source to the wave element it helps compare.",
      pairs: [
        ["1847 ship manifest sailing from Cork, Ireland to Boston", "Mid-1800s origin and Northeast port destination"],
        ["1905 census record of Polish steelworkers living near Chicago mills", "Turn-of-the-century industrial Midwest settlement"],
        ["1978 interview with a Vietnamese refugee family resettling in Houston", "Late-1900s Southeast Asian wave and Sunbelt metro settlement"],
        ["Two letters from the same year giving different reasons—factory wages versus joining an aunt", "Evidence that group motives are varied, not uniform"],
      ],
    },
    check: {
      prompt: "Compare Wave A (1850s–1870s Chinese migration to California during the Gold Rush and transcontinental railroad construction) with Wave B (post-1965 migration from India, Mexico, and the Philippines following the 1965 Immigration Act, settling in major coastal and Sunbelt metros). Which statement highlights a genuine geographic difference between the two waves?",
      choices: [
        "Wave A focused on 1800s West Coast rail and mining, while post-1965 Wave B drew global origins to diverse metros",
        "Wave A arrived via modern commercial flights into Atlanta, while post-1965 Wave B crossed overland by wagon train",
        "Both waves avoided California completely and settled strictly inside small northern New England fishing harbors",
      ],
      correct: 0,
    },
    reteach:
      "Compare two immigration waves cleanly using a four-row matrix: Row 1 = Dates, Row 2 = Origin Regions, Row 3 = Documented Reasons (remember to note more than one motive because no group thinks identically!), and Row 4 = Key Settlement Regions. Fill Column 1 for the earlier wave and Column 2 for the later wave straight from dated maps and primary letters. Then read straight across each row to state how origins shifted, how destinations shifted with new jobs or ports, and how individual families' reasons varied.",
    transfer: {
      setting: "researching a local heritage archive",
      prompt: "A Minnesota heritage archive displays two dated migration maps: Map 1 (1870–1890) traces Swedish and Norwegian families moving to prairie wheat farms and lumber towns; Map 2 (1975–2000) traces Hmong and Somali refugees and families resettling in Minneapolis–St. Paul neighborhoods near community centers and metro employers. Which comparison is supported by both maps?",
      choices: [
        "Both migration waves originated in northern Europe and settled strictly on rural prairie grain farms",
        "Map 1 shows 1800s Nordic farm and timber towns, while Map 2 shows Hmong and Somali Twin Cities resettlement",
        "Map 2 documents that zero international immigrants settled anywhere in Minnesota prior to the year 1975",
      ],
      correct: 1,
    },
    show: {
      prompt: "Using two dated summaries—Wave 1 (1840s–1850s: Ireland and Germany; potato blight, political upheaval, and farmland opportunities; Boston, New York, Milwaukee, St. Louis) and Wave 2 (1970s–2000s: Latin America and Asia; family reunification, university study, economic jobs, and fleeing regional conflict; Los Angeles, Houston, New York, Miami)—which analysis best compares both waves?",
      choices: [
        "Both waves arrived from the same Northern European nations and shared one single uniform reason for relocating",
        "Wave 1 settled mainly in Houston and Miami while Wave 2 settled strictly in 1840s Midwest river towns and farms",
        "Origins shifted from 1840s Europe (Northeast/Midwest) to Latin America/Asia (coastal/Sunbelt metros), with varied motives",
      ],
      correct: 2,
      rubric: {
        what: "comparing origins, documented reasons, and settlement locations across two immigration waves without treating group motives as uniform",
        notYet: "Confuses timelines or origins of the two waves, omits settlement locations, or claims every person in a wave shared one identical motive.",
        partly: "Compares origins, one reason, and settlements accurately for both waves, needing a cue to acknowledge varied individual motives within a wave.",
        yes: "Uses dated sources accurately to compare origins, documented reasons, and settlement locations across two waves while explicitly recognizing diverse individual motives.",
      },
    },
  },

  "aivo.geography.5.compare-region-traits": {
    materials: "matched world-region fact tables, climate-and-elevation maps, and regional living-pattern cards",
    teach:
      "When comparing two world regions far apart on the globe, geographers use matched fact tables so both regions are checked against the exact same questions: elevation, landforms, climate, water access, and daily life. Place the High Andes of Peru beside the Lowland Amazon Basin just to the east! The High Andes table lists 10,000–13,000 ft mountain plateaus, cool thin air with chilly nights, terraced hillside potato farms, alpaca wool clothing, and winding mountain roads. The Amazon Basin table lists low flat rainforest under 600 ft, hot humid rain all year, riverboat highways, stilted wooden homes, and cassava and river-fish diets. Comparing matching rows lets us anchor every daily-life contrast in specific map and table evidence.",
    guided: {
      prompt: "Examine a matched table comparing Coastal Norway (Fjord Subarctic) and Southern Greece (Mediterranean Coast). Norway lists steep glaciated sea inlets, cool damp summers, icy snowy inland winters, timber ferries, and hydroelectricity. Greece lists dry rocky hills, hot sunny rainless summers, mild wet winters, olive groves, and whitewashed stone towns. Which contrast ties a daily-life difference directly to table evidence?",
      choices: [
        "Norway's hot rainless summers support widespread olive orchards along its frozen high mountain glaciers",
        "Greece relies mainly on steep icy sea inlets and subarctic hydroelectricity to operate winter sled ferries",
        "Norway's steep wet inlets support ferries and hydropower; Greece's dry sunny summers support olives and stone towns",
      ],
      correct: 2,
      hint: "Match each daily-life pattern back to the exact landform and climate row of its own region.",
    },
    practice: {
      prompt: "Compare two Asian regions from a fact table: Region 1 (Tibetan Plateau) has 14,000+ ft elevation, dry cold winds, short alpine grass, yak herding, and thick wool robes; Region 2 (Mekong River Delta) has flat sea-level mudplains, tropical monsoon rain, flooded rice paddies, floating boat markets, and airy cotton clothes. Which physical trait pair best explains why Region 2 grows flooded rice while Region 1 relies on yak herding?",
      choices: [
        "Region 2's flat wet delta floods paddies, while Region 1's cold high altitude favors hardy alpine grazing",
        "Region 1 receives twice as much warm summer monsoon rainfall across flat river plains as the Mekong Delta",
        "Region 2 perches 14,000 feet above sea level where shallow riverboats cannot navigate flooded rice fields",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each world-region physical profile from a fact table to the daily-life adaptation supported by that profile.",
      pairs: [
        ["High Andean mountain valleys (11,000 ft, cool nights, steep slopes)", "Stepped hillside terraces for hardy potatoes and warm wool layers"],
        ["Lowland Amazon rainforest (under 500 ft, heavy daily rain, wide rivers)", "Motorized riverboats and raised ventilated wooden houses"],
        ["Arid Saharan oasis towns (under 4 in. yearly rain, intense sun, deep wells)", "Date-palm oasis irrigation and thick shaded courtyard walls"],
        ["Monsoon Bangladesh river delta (flat fertile silt, heavy summer rain)", "Intensive wet-rice farming and elevated flood-resilient paths"],
      ],
    },
    check: {
      prompt: "A student reads matched tables for the Sahara Desert and Monsoon South Asia and writes: 'People in South Asia wear lighter clothes simply because they like cotton better than people in the Arctic.' How can the student strengthen that comparison with geographic evidence?",
      choices: [
        "Set aside the regional climate tables because temperature and rainfall records rarely guide daily clothing",
        "Cite South Asia's hot humid temperatures beside Arctic subzero data to link clothing directly to climate",
        "Assume both South Asia and the Arctic share nearly identical 75°F averages throughout the entire calendar year",
      ],
      correct: 1,
    },
    reteach:
      "When two world-region fact tables sit side by side, treat them like a paired science experiment. Pick two physical rows first—for example, Elevation and Annual Rainfall—and circle the big number gap between Region A and Region B. Next, drop down to the Daily Life row (housing, transport, crops, or clothing) and ask: 'Which circled physical gap helps explain this human pattern?' Always quote one concrete number or landform from the table in your answer so your comparison rests on evidence, not guesses.",
    transfer: {
      setting: "editing a student world atlas page",
      prompt: "An atlas spread compares Japan's mountainous archipelago (steep forested islands, narrow coastal plains, deep Pacific harbors, high-speed rail linking coastal cities, rich seafood traditions) with Mongolia's landlocked steppe (high dry interior plateau, wide grasslands, freezing winters, nomadic felt gers and horse/sheep herding). Which caption accurately pairs two physical traits with one daily-life contrast?",
      choices: [
        "Mongolia's deep Pacific harbors sustain coastal rail corridors while Japan's dry steppe relies on portable felt gers",
        "Both Japan and Mongolia are flat tropical island chains with nearly identical fisheries and year-round grazing plains",
        "Japan's steep islands and harbors support coastal transit and seafood, while Mongolia's dry steppe supports herding and gers",
      ],
      correct: 2,
    },
    show: {
      prompt: "Use two matched fact tables: Region North (Canadian Subarctic Shield: thin rocky soil, long freezing winters averaging 5°F in January, dense boreal forests and lakes; timber, ice roads, insulated homes) and Region South (Central Valley of Chile: mild Mediterranean climate averaging 48°F in winter and 82°F in summer, irrigated fertile valleys between Andes and coast; vineyards, orchards, year-round highways). Which comparison satisfies every criterion?",
      choices: [
        "Region North's rocky soil and 5°F winters fit forestry and ice roads; Region South's mild fertile valleys fit orchards",
        "Region North harvests year-round fruit orchards in rocky shield soil while Region South builds ice roads in 82°F valleys",
        "Both regions share identical valley soils and mild winter averages, so residents rely on identical highway and crop patterns",
      ],
      correct: 0,
      rubric: {
        what: "comparing two world regions across two physical traits and one daily-life pattern tied directly to map and table evidence",
        notYet: "Lists facts for only one region or states daily-life differences without linking them to physical evidence from the matched tables.",
        partly: "Compares two physical traits accurately from the tables, needing a prompt to connect one contrast specifically to a daily-life pattern.",
        yes: "Uses matched fact tables and maps to compare two physical traits and one daily-life pattern accurately, backing the contrast with specific evidence.",
      },
    },
  },

  "aivo.geography.5.describe-land-reclamation": {
    materials: "before-and-after reclamation maps, Dutch polder cross-sections, wetland restoration diagrams, and requirement cards",
    teach:
      "Across history, people have not only adapted to existing landforms—they have created brand-new usable land from shallow water and restored damaged landscapes back to health. In the Netherlands, engineers turned shallow coastal sea beds and marshes into fertile farmland called polders by constructing sturdy earthen dikes (seawalls), cutting grids of drainage canals, and running windmills—and later electric pumps—continuously to lift water back over the dikes. On the restoration side, damaged gravel quarries and drained marshes like sections of Florida's Everglades are repaired by tearing out old drainage levees, re-grading bare pits, restoring natural sheet water flow, and replanting native grasses. Both creating and restoring land require major engineering, money, materials, and ongoing long-term maintenance.",
    guided: {
      prompt: "Examine a before-and-after diagram of a Dutch polder (Flevoland). Initial condition: shallow Zuiderzee sea floor under water. Changes shown: a massive enclosing dike wall built across the bay, drainage ditches carved across the mud, and electric pumping stations running year-round. Which summary accurately captures the initial condition, two physical changes, and one ongoing requirement?",
      choices: [
        "Initial shallow sea floor was enclosed by dikes and drained via canals into dry land, requiring continuous pumping and dike maintenance to prevent re-flooding",
        "Initial high mountain cliffs were blown away with wind so ocean fish could farm wheat automatically",
        "Once the dikes were closed in one afternoon, pumps were removed forever because seawater cannot seep back",
      ],
      correct: 0,
      hint: "Include what the land started as, two built physical structures, and what keeps the low polder dry over time.",
    },
    practice: {
      prompt: "Compare an 1855 map and an 1885 map of Boston's Back Bay. In 1855, Back Bay was a wide, muddy tidal flat along the Charles River; by 1885, it was dry city blocks lined with brick streets and parks. Historical records note steam shovels excavated gravel from hills nine miles away and trains ran round-the-clock for twenty-five years to fill the basin behind granite seawalls. What did creating this new land take?",
      choices: [
        "Waiting through one low tide so wet river mud hardened into dry building blocks with no hauled gravel fill",
        "Hauling vast gravel fill by rail, building granite seawalls, and coordinating twenty-five years of labor",
        "Pumping coastal ocean seawater beneath brick streets until the tidal mudflat froze into permanent ground",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each documented land-reclamation or restoration case to the key physical change and requirement involved.",
      pairs: [
        ["Dutch polders below sea level", "Dikes and drainage canals plus nonstop water pumping"],
        ["Boston's 1800s Back Bay neighborhood", "Granite seawalls and millions of railcars of gravel fill"],
        ["Restoring a drained Florida Everglades marsh", "Removing blocking canal levees to restore natural water flow"],
        ["Reclaiming a scarred open-pit coal strip mine into meadow", "Re-grading rock slopes, adding topsoil, and replanting native grasses"],
      ],
    },
    check: {
      prompt: "After a former surface gravel mine leaves steep bare rock pits and muddy acidic runoff, a county restores the 200-acre site into a wildlife park. Which pair names two physical restoration changes plus a realistic requirement?",
      choices: [
        "Paving over the steep pit floor with dark asphalt and painting green meadow lines without adding topsoil",
        "Leaving vertical rock walls untouched while expecting native oak forests to sprout on bare gravel overnight",
        "Re-sloping walls and adding topsoil and native plants, backed by earthmoving funding and water monitoring",
      ],
      correct: 2,
    },
    reteach:
      "Read any reclaimed or restored landscape diagram in four crisp boxes: (1) Before—what was the damaged or underwater starting state? (2) Physical Change A—how did people alter water or seawalls/drainage? (3) Physical Change B—how did people alter earth, fill, soil, or plants? (4) What It Took—name the engineering, heavy materials, labor, funding, or ongoing pump and upkeep care required so the land stays usable or healthy.",
    transfer: {
      setting: "visiting a restored urban waterfront park",
      prompt: "A city turns a polluted, concrete-lined industrial barge slip into a living tidal wetland park. Before-and-after maps show workers removing contaminated factory soil, breaking up vertical concrete bulkheads into gently sloping marsh shelves, and planting native cordgrass—supported by a multi-year clean-water grant and seasonal invasive-weed crews. Which element represents an ongoing requirement?",
      choices: [
        "Multi-year grant funding and seasonal crews monitoring water quality and removing invasive weeds",
        "The vertical concrete bulkheads that lined the industrial barge slip before demolition began",
        "The commercial cargo barges that used to deliver coal along the concrete slip decades earlier",
      ],
      correct: 0,
    },
    show: {
      prompt: "Review a restoration diagram for a drained prairie pothole wetland in Iowa: Initial condition (1950): underground clay drain tiles emptied the marsh into dry cornfields that suffered severe downstream flooding. Restoration (2018): crews broke the drain tiles, built a low earthen water-holding berm, and seeded native sedges and prairie flowers, backed by watershed funding and five years of water-level tracking. Which summary covers every required detail?",
      choices: [
        "Crews installed extra clay drain tiles to dry the prairie faster with zero public funding or follow-up tracking",
        "From a drained marsh, crews broke drain tiles, added a berm, and seeded natives—requiring funding and 5-year tracking",
        "Natural ocean tides flooded dry Iowa cornfields into a salt marsh in one week without human engineering or funds",
      ],
      correct: 1,
      rubric: {
        what: "describing a documented land-reclamation or restoration case including initial condition, two physical changes, and one requirement",
        notYet: "Names a site without explaining its starting condition, physical alterations, or what resources and effort the project required.",
        partly: "Identifies the starting condition and one or two physical changes, needing a prompt to specify a concrete engineering, material, funding, or upkeep requirement.",
        yes: "Clearly traces the initial condition, two concrete physical changes from dated maps or diagrams, and at least one realistic material, funding, or maintenance requirement.",
      },
    },
  },

  "aivo.geography.5.explain-city-growth": {
    materials: "dated city population tables, historic port/railroad maps, industry timeline cards, and cause-evidence mats",
    teach:
      "Major cities grow rapidly when geographic advantages—such as deep ports, canal or railroad crossroads, and booming industries—stack together over specific decades. Look at Chicago's dated records: in 1840, Chicago was a small lakefront town of about 4,500 residents; by 1890, its population had surged past 1.1 million! Why? Contextual maps mark clear dated turning points: the 1848 Illinois and Michigan Canal connected Lake Michigan shipping to the Mississippi River system, converging 1850s–1870s railroads made Chicago the nation's central rail hub, and the 1865 Union Stock Yards plus grain elevators turned raw prairie farm goods into massive industrial jobs. Pairing two dated population snapshots with two dated growth factors proves HOW and WHEN a city expanded.",
    guided: {
      prompt: "Examine dated records for Seattle, Washington: Population rose from 3,500 in 1880 to 237,000 in 1910. Contextual maps note: (1) Seattle sits on deep-water Puget Sound; (2) the Great Northern Railway reached Seattle in 1893; (3) the 1897 Klondike Gold Rush made Seattle the main ship-and-supply outfitting port for Alaska-bound miners. Which explanation connects population growth to TWO dated factors?",
      choices: [
        "Seattle expanded mainly because Alaska gold miners crossed overland on foot from Puget Sound before 1880",
        "Deep Puget Sound, the 1893 Great Northern Railway, and the 1897 Klondike outfitting boom drove growth",
        "Seattle shrank sharply between 1880 and 1910 because newly built western railroads bypassed deep harbors",
      ],
      correct: 1,
      hint: "Anchor the 1880-to-1910 population jump with the exact 1893 and 1897 transport and trade milestones.",
    },
    practice: {
      prompt: "New York City grew from about 124,000 residents in 1820 to over 813,000 in 1860. Historical maps mark two key factors: its deep, ice-free Atlantic harbor and the 1825 opening of the Erie Canal connecting Great Lakes interior grain and lumber straight to New York docks. How did those two features work together?",
      choices: [
        "Opening the Erie Canal in 1825 closed New York's ocean docks to international Atlantic cargo vessels",
        "New York lost dockworkers after 1825 because Midwestern farmers stopped shipping grain toward eastern ports",
        "The 1825 Erie Canal fed interior grain into New York's deep harbor, booming trade and dock jobs by 1860",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each dated urban growth milestone to the geographic growth factor it demonstrates.",
      pairs: [
        ["1848 canal and 1850s rail lines converging on Chicago", "Transportation crossroads hub"],
        ["1865 Union Stock Yards and steel mills hiring thousands of workers", "Industrial job concentration"],
        ["Deep sheltered Puget Sound harbor welcoming Pacific cargo ships", "Natural port advantage"],
        ["1960s interstate highway junction and major international airport in Atlanta", "Modern air and road connectivity"],
      ],
    },
    check: {
      prompt: "A student tries to explain why Pittsburgh grew from 46,000 in 1850 to 321,000 in 1900 by citing 'the opening of Pittsburgh International Airport in 1952.' Why does checking dates show that factor cannot explain the 1850–1900 surge?",
      choices: [
        "A 1952 airport opened after 1900; 1850–1900 growth came from river barges, coal, railroads, and 1870s–1890s steel mills",
        "Commercial airports never encourage urban business growth or job expansion in any twentieth-century city",
        "Pittsburgh sits far from navigable rivers and railroads, so industrial cargo moved exclusively by modern aircraft",
      ],
      correct: 0,
    },
    reteach:
      "Always check city growth like a detective checking an alibi—the DATES must match! First, write down the two population observations and their years (for example, 1850 = 50,000 -> 1900 = 300,000). Second, scan your contextual map and timeline ONLY for factors operating BEFORE or DURING that exact window—such as a deep harbor, a newly opened canal or railroad junction, or a major factory or port boom. Third, name TWO dated factors and explain how each brought trade, transport, or jobs that pulled people to live there.",
    transfer: {
      setting: "building a regional museum timeline",
      prompt: "Dated census data shows Houston, Texas grew from 45,000 in 1900 to 292,000 in 1930. Contextual records show: (1) the 1901 Spindletop oil discovery nearby launched regional oil refining and company offices; (2) the dredged 1914 Houston Ship Channel connected inland Houston to ocean tankers in the Gulf of Mexico. Which museum label explains this 1900–1930 surge accurately?",
      choices: [
        "Houston grew between 1900 and 1930 mainly because NASA launched the 1969 lunar mission from nearby facilities",
        "The 1901 oil boom and 1914 Houston Ship Channel built an energy-port hub, driving growth from 45,000 to 292,000",
        "Houston's population stayed unchanged until 1930 because dredging the 1914 Ship Channel blocked coastal vessels",
      ],
      correct: 1,
    },
    show: {
      prompt: "Use two population records for St. Louis (1830: 5,000; 1870: 311,000) and a timeline map noting: (1) site just below the Mississippi-Missouri river confluence; (2) 1830s–1850s steamboat hub outfitting westward trail supply wagons; (3) 1850s–1860s eastern rail lines reaching the riverbanks and fueling flour mills and brickworks. Which explanation accurately supports two dated growth factors?",
      choices: [
        "St. Louis surged from 1830 to 1870 mainly due to a 1990 light-rail network and deepwater ocean cruise terminals",
        "St. Louis had minimal river trade until 1870, when arriving rail lines caused its population to fall to 5,000",
        "From 5,000 (1830) to 311,000 (1870), 1830s–1850s steamboat trade and 1850s–1860s rail lines spurred mills and growth",
      ],
      correct: 2,
      rubric: {
        what: "explaining a city's population growth between two dates using two dated geographic factors such as ports, routes, or industries",
        notYet: "Names only one vague reason or cites factors from a mismatched time period that do not align with the population dates.",
        partly: "Connects population growth to two plausible urban factors, needing a cue to verify and mark the specific dates of both factors.",
        yes: "Accurately links two dated population observations to two chronologically aligned geographic growth factors (ports, rails, canals, or industries) with dated evidence.",
      },
    },
  },

  "aivo.geography.5.explain-fuzzy-boundaries": {
    materials: "transparent regional-overlay maps (physical, political, linguistic, economic), overlap rings, and criteria cards",
    teach:
      "Political borders between countries or states look sharp because governments draw exact surveyed lines on the ground—yet most geographic regions have fuzzy edges where one place genuinely belongs to two regions at the same time! Lay two legitimate maps over each other to see why: on a physical continent map, Mexico lies firmly inside North America; on a cultural-language map, Mexico lies firmly inside Latin America because Spanish is its main language alongside vibrant Indigenous languages and shared Latin American history. Neither map is mistaken—each uses a different valid criterion, creating an overlap zone along the edges of regions.",
    guided: {
      prompt: "Lay two legitimate US regional maps over each other: Map 1 (US Census regional scheme) places Maryland in the South; Map 2 (a coastal urban-corridor map tracking high-speed rail and metro density from Boston to Washington, D.C.) places Maryland in the Northeast Megalopolis. Why does Maryland fit both regions at once?",
      choices: [
        "Map 1 and Map 2 both misprinted Maryland's location because Chesapeake Bay sits along the western border",
        "Maryland belongs to neither region because coastal states cannot appear inside both Census and transit maps",
        "Each map uses a separate valid rule—Census grouping versus coastal rail density—so Maryland fits both",
      ],
      correct: 2,
      hint: "Identify the separate rule each map used to draw its regional boundary around Maryland.",
    },
    practice: {
      prompt: "Compare two valid world maps: a physical continent map places Egypt in Africa (west of the Red Sea), while a cultural-historical map places Egypt in the Middle East (Arabic-speaking, arid Southwest Asia–North Africa corridor). Which explanation best accounts for Egypt fitting both?",
      choices: [
        "One map groups by physical landmass and the other by shared language and history, creating an overlap",
        "One of the two world maps must be incorrect because no nation can sit inside two regional groups at once",
        "Cultural world maps override physical continents whenever nations share desert climates across a sea",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each overlapping place to the two separate regional criteria that legitimately include it in two regions at once.",
      pairs: [
        ["Mexico (North America + Latin America)", "Physical continent landmass vs. Spanish-language cultural heritage"],
        ["El Paso, Texas (United States + Borderlands region)", "Political national border vs. bilingual cross-border economy and desert basin"],
        ["Turkey (Europe + Southwest Asia)", "European northwestern Thrace/ties vs. Asian Anatolian peninsula landmass"],
        ["Missouri (Midwest + Upper South overlap)", "Census prairie-plains scheme vs. Ozark highland and southern cultural ties"],
      ],
    },
    check: {
      prompt: "A student argues: 'If Oklahoma is placed in the Southwest on one climate map and in the South on a Census map, one of the maps must contain a printing error.' How does understanding fuzzy regional boundaries answer that student?",
      choices: [
        "Every state belongs strictly to one fixed region under all physical, cultural, and statistical map rules",
        "Different valid criteria—semi-arid climate versus Census regions—legitimately place Oklahoma in both",
        "Climate maps and US Census maps are prohibited from displaying the same central states together",
      ],
      correct: 1,
    },
    reteach:
      "Use two overlapping transparent circles (a Venn diagram) over a real map to see fuzzy boundaries right away! Label Circle 1 with Map A's exact rule (for example, 'Located on the North American continent'). Label Circle 2 with Map B's exact rule (for example, 'Spanish- or Portuguese-speaking Latin American cultural heritage'). Place Mexico right inside the overlapping lens in the middle! Whenever a place satisfies two separate, legitimate map rules at once, it shows why regional edges blend rather than snapping off cleanly.",
    transfer: {
      setting: "planning a world-music festival map",
      prompt: "Festival organizers sort performers by world regions. A band from Istanbul, Turkey plays on the European stage on Saturday (because western Istanbul sits in Europe across the Bosporus Strait) and joins an Anatolian/Southwest Asian showcase on Sunday (because most of Turkey's landmass sits in Asia). What geographic idea does Istanbul illustrate?",
      choices: [
        "Istanbul sits isolated in the Mediterranean Sea far from both the European and Asian continents",
        "Festival planners mixed up two separate cities because no single city can border two continents",
        "A transition city can fit two regions depending on whether European ties or Asian landmass is emphasized",
      ],
      correct: 2,
    },
    show: {
      prompt: "Overlay two legitimate maps of the central United States: Map A defines the Great Plains by semi-arid grassland under 20 inches of yearly rain (including western Kansas and eastern Colorado); Map B defines the Mountain West by states containing major Rocky Mountain ranges (including all of Colorado). Which statement accurately identifies the overlap and both criteria?",
      choices: [
        "Eastern Colorado fits both—Great Plains by under-20-inch semi-arid rain and Mountain West by state Rockies",
        "Colorado drops off both maps because surveyed state borders must always follow exact annual rainfall lines",
        "Western Kansas sits inside both maps because the highest Rocky Mountain peaks rise across western Kansas",
      ],
      correct: 0,
      rubric: {
        what: "explaining fuzzy regional boundaries by identifying a place fitting two overlapping regions and naming each map's separate criterion",
        notYet: "Claims one legitimate regional map must be mistaken or cannot name the separate criterion each map uses.",
        partly: "Identifies a place fitting two regions accurately, needing a prompt to state the exact separate criterion behind each map.",
        yes: "Overlays two legitimate region definitions, marks an accurate overlapping place, and clearly explains the separate criterion each map used to include it.",
      },
    },
  },

  "aivo.geography.5.explain-resource-trade": {
    materials: "paired global resource-production and consumption maps, shipping-lane overlays, and supply/demand tables",
    teach:
      "Key natural resources are spread unevenly across Earth's crust and climate belts, while large populations and factories that need those resources often sit thousands of miles away. Overlaying a production map with a consumption map immediately explains global resource trade! For example, Chile's arid Atacama Desert and Australia hold vast lithium and iron-ore reserves, yet major electric-battery and steel manufacturing hubs cluster in East Asia, Europe, and North America. Tracing an ocean shipping lane from an exporting port like Antofagasta, Chile across the Pacific to Japanese or US ports links physical supply surplus directly to industrial demand.",
    guided: {
      prompt: "Compare two world maps: Map 1 (Coffee Production) shows dense coffee harvests in tropical highlands of Colombia, Brazil, and Ethiopia; Map 2 (Coffee Consumption) shows high consumer demand across temperate Europe, Canada, and the United States where winters are too cold for coffee shrubs. What explains the heavy maritime trade between these regions?",
      choices: [
        "Tropical highlands hold surplus coffee supply while cooler markets hold high demand, driving sea trade",
        "Northern Europe and Canada harvest surplus coffee beans in winter and ship them south to Brazil",
        "Coffee beans spoil during sea voyages, so European consumers grow most beans outdoors locally",
      ],
      correct: 0,
      hint: "Compare where climate allows coffee production (supply) versus where large markets drink it (demand).",
    },
    practice: {
      prompt: "Examine a pair of industrial maps: Australia and northern Brazil show massive iron-ore mining clusters far exceeding local factory use, while Japan and South Korea have very little domestic iron ore yet operate huge shipbuilding and automotive steel plants. Which trade flow and route accurately connect source and user?",
      choices: [
        "Japan loads domestic raw iron ore onto bulk ships bound southward for Brazilian coastal steel mills",
        "Ocean bulk freighters carry surplus Australian iron ore north across the Pacific to Japanese steel mills",
        "South Korea ships heavy iron ore overland across paved highways straight into central Australia",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each global resource trade link to the supply-and-demand pair driving it.",
      pairs: [
        ["Chilean lithium shipped across the Pacific to East Asian battery plants", "Mineral-rich desert salt flats supplying high-tech manufacturing demand"],
        ["Colombian highland coffee shipped by sea to US and European ports", "Tropical highland crop surplus meeting temperate consumer demand"],
        ["Northern Minnesota iron ore shipped across the Great Lakes to Ohio steel mills", "Regional mineral deposit supplying heavy industrial steel demand"],
        ["Canadian boreal timber shipped by rail to US Sunbelt homebuilders", "Vast northern forest supply meeting rapid housing construction demand"],
      ],
    },
    check: {
      prompt: "On a world energy map, Japan imports nearly all of its crude oil and liquefied natural gas by tanker from the Persian Gulf and Australia, while Norway exports surplus North Sea oil and hydroelectricity to neighboring European countries. Why does Norway export energy while Japan imports it?",
      choices: [
        "Japan lacks deep coastal ports where liquefied gas tankers or crude-oil vessels can safely unload",
        "Norway consumes almost no electricity during winter months despite subarctic nights and cold weather",
        "Norway's offshore oil and hydropower exceed local needs, while Japan's industry has high demand and little domestic fuel",
      ],
      correct: 2,
    },
    reteach:
      "Every resource trade story runs on a simple three-part bridge: Surplus Source -> Plausible Route -> High-Demand User. First, check Map 1 (Production) to circle a region that digs, pumps, or grows far MORE of a resource than it uses locally. Second, check Map 2 (Use) to circle a region whose factories or cities need that resource yet have little of their own. Third, trace a realistic water, rail, or pipeline route between their ports or hubs—never draw a truck route across an ocean! Naming supply surplus on one end and demand on the other completes the explanation.",
    transfer: {
      setting: "tracing a smartphone supply chain",
      prompt: "A museum exhibit maps how copper reaches electronics factories: major copper mines cluster in Peru and Chile along the Andes, while dense cable and circuit-board factories operate in eastern China and California. Sea freighters haul refined copper across the Pacific Ocean. Which factor best explains why copper moves along this route?",
      choices: [
        "Andean mines produce surplus copper while eastern China and California have heavy wiring demand",
        "Eastern China exports raw mined copper ore across the Pacific to supply factories inside Chile",
        "Copper ore forms strictly beneath dense downtown electronics districts along coastal California",
      ],
      correct: 0,
    },
    show: {
      prompt: "Inspect two supplied maps of North America: Map 1 marks dense potash fertilizer mines in Saskatchewan, Canada; Map 2 marks intense corn and soybean farming across the US Midwest Corn Belt (Iowa, Illinois, Indiana) needing potassium nutrients. Rail corridors run southeast from Saskatchewan into Chicago and Des Moines. Which summary links source, user, route, and cause?",
      choices: [
        "US Midwest farms ship excess potash northwest by rail to Saskatchewan because cornfields require no potassium",
        "Saskatchewan exports potash southeast by rail to the US Midwest, linking Canadian mineral supply to farm demand",
        "Ocean bulk freighters carry potash from landlocked Saskatchewan across the Atlantic to Chicago and Des Moines",
      ],
      correct: 1,
      rubric: {
        what: "connecting exporting and using regions across production/consumption maps with a plausible route and supply-demand reasoning",
        notYet: "Reverses exporting and importing regions, draws impossible transport routes, or omits supply/demand differences.",
        partly: "Identifies an exporting and a using region accurately on the maps, needing a cue to trace a plausible route or link trade to supply and demand.",
        yes: "Accurately marks exporting and using regions, traces a realistic maritime, rail, or land route, and explains trade through uneven supply and demand.",
      },
    },
  },

  "aivo.geography.5.link-geography-history": {
    materials: "historical event terrain maps (Yorktown, Cumberland Gap, Panama Canal, Gettysburg), source excerpts, and multi-cause charts",
    teach:
      "Landforms, waterways, and mountain passes have repeatedly shaped major historical turning points—though careful geographers remember that geography influences events alongside human decisions, technology, and alliances rather than acting as the ONLY cause! Consider the 1781 Siege of Yorktown during the American Revolution: British forces camped on a narrow Virginia peninsula flanked by the York and James Rivers opening into Chesapeake Bay. That coastal terrain let the French navy blockade sea escape while American and French troops sealed the land neck—yet victory also depended on George Washington's march strategy, the Franco-American alliance, and supply timing. Showing how terrain shaped an outcome WITHOUT ignoring human choices is sharp historical geography.",
    guided: {
      prompt: "Look at an 18th-century Appalachian relief map marking Cumberland Gap—a narrow natural notch cutting through steep mountain ridges between Virginia, Tennessee, and Kentucky. Historical journals note Daniel Boone's crew widened a trail through this gap in 1775, guiding thousands of settlers westward. How did geography shape this migration without being its sole cause?",
      choices: [
        "Cumberland Gap forced colonial families westward automatically even though few settlers sought new Kentucky land",
        "The mountain notch gave a passable corridor, working alongside land demand, trail crews, and frontier conflicts",
        "Cumberland Gap was a wide coastal strait that carried river steamships straight across the Appalachian crest",
      ],
      correct: 1,
      hint: "Explain how the narrow pass eased travel across the mountains while also recognizing the human motivations and decisions involved.",
    },
    practice: {
      prompt: "Examine a 1904–1914 map of the Isthmus of Panama showing only 50 miles of land separating the Atlantic and Pacific Oceans, paired with records of lock engineering, mosquito disease control, and tens of thousands of Caribbean laborers. Why did the Panama Canal succeed in that location?",
      choices: [
        "Only because the narrow 50-mile strip required minimal lock engineering, medical work, or hired construction labor",
        "Because Panama offered flat, dry desert sand with zero hills, heavy rainstorms, or tropical disease barriers",
        "Its 50-mile isthmus gave the shortest crossing, while locks, mosquito control, and vast labor made it work",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each historical event to the key geographic feature that helped shape what happened alongside human actions.",
      pairs: [
        ["1781 Siege of Yorktown", "Narrow peninsula trapped between rivers and a blockaded bay"],
        ["1775 Wilderness Road migration into Kentucky", "Cumberland Gap natural notch through steep Appalachian ridges"],
        ["1904–1914 construction of the Panama Canal", "Narrow 50-mile isthmus linking Atlantic and Pacific shipping"],
        ["1863 Battle of Gettysburg", "Elevated rocky ridges (Cemetery Ridge, Little Round Top) aiding defense"],
      ],
    },
    check: {
      prompt: "A student writes: 'The Battle of Gettysburg was decided 100% by the height of Cemetery Ridge, so leadership, troop numbers, and supplies did not matter at all.' How should a fifth-grade geographer revise that claim?",
      choices: [
        "High ridges aided defense and sightlines, yet leadership, supply lines, and soldiers' choices were also vital",
        "Remove Cemetery Ridge from the explanation entirely because slope height never influences battle visibility",
        "Explain that Gettysburg took place on a flat Atlantic coastal island rather than hilly Pennsylvania terrain",
      ],
      correct: 0,
    },
    reteach:
      "Think of historical geography as a stage AND its actors! First, point to the Stage (the exact terrain feature on the map—a peninsula, a mountain gap, a narrow isthmus, a river crossing, or a high ridge) and state what physical advantage or barrier it created. Second, point to the Actors (the dated human choices, engineering, alliances, or resources noted in the historical source). Connect both with a balanced frame: 'The [terrain feature] helped shape the event by ___, working alongside [human action/factor].' That avoids overclaiming geography as the lone cause.",
    transfer: {
      setting: "exploring a historic canal museum",
      prompt: "An exhibit on the 1825 Erie Canal shows the Mohawk River Valley—the only low, gentle gap cutting across the Appalachian Mountain chain in the northern United States—alongside New York State funding laws and thousands of Irish and local laborers who dug 363 miles of channel and 83 locks. Which caption reflects balanced historical geography?",
      choices: [
        "The Mohawk River Valley carved a natural boat channel all the way to Lake Erie without locks or state funding",
        "The low Mohawk corridor eased the mountain crossing, while state funds, lock design, and workers built the canal",
        "Appalachian ridge height had no effect on where New York engineers chose to dig the 363-mile Erie Canal",
      ],
      correct: 1,
    },
    show: {
      prompt: "Examine a map of ancient and colonial New Orleans sited on a crescent bend of the lower Mississippi River near the Gulf of Mexico, paired with 1718 French colonial records noting control of upriver trade, plus levee construction and port laws. Which analysis links geography to history most accurately?",
      choices: [
        "River geography alone determined every outcome in New Orleans without any human levee work or port policies",
        "New Orleans sat too far inland from Gulf shipping lanes for river geography to influence its colonial growth",
        "Its river-mouth site opened inland and Gulf trade, while levees, trade laws, and residents shaped its growth",
      ],
      correct: 2,
      rubric: {
        what: "explaining how a mapped geographic feature shaped a historical event while recognizing human factors alongside geography",
        notYet: "Names a location without linking its terrain to the event, or claims geography was the sole cause determining the outcome.",
        partly: "Connects a real terrain or route feature to a historical outcome accurately, needing a prompt to note that human decisions also shaped the result.",
        yes: "Marks a key terrain or route feature from a map, cites a historical source explaining its effect, and explicitly balances geography with human choices and factors.",
      },
    },
  },

  "aivo.geography.5.locate-world-regions": {
    materials: "world-region scheme wall maps, country locator decks, boundary-case flags, and continent-vs-region charts",
    teach:
      "World-region maps group nearly two hundred countries into broad clusters—such as Latin America, Europe, Sub-Saharan Africa, North Africa & Southwest Asia, South Asia, and East Asia—so geographers can compare patterns across the globe. Always read the map scheme's legend first! Under a standard school world-region scheme, Brazil and Peru lie in Latin America; Japan and South Korea lie in East Asia; Kenya and Nigeria lie in Sub-Saharan Africa; France and Poland lie in Europe; and India and Nepal lie in South Asia. Good map readers also flag boundary cases noted by the scheme—such as Mexico (North American landmass, Latin American cultural region) or Turkey (spanning Europe and Southwest Asia).",
    guided: {
      prompt: "On a standard world-region map, locate East Asia (along the western Pacific rim) and Sub-Saharan Africa (south of the Sahara Desert). Which pairing places TWO accurate example countries inside each of those two regions?",
      choices: [
        "East Asia: Brazil and Argentina; Sub-Saharan Africa: France and Italy",
        "East Asia: India and Nepal; Sub-Saharan Africa: Morocco and Egypt",
        "East Asia: Japan and South Korea; Sub-Saharan Africa: Kenya and Nigeria",
      ],
      correct: 2,
      hint: "Check eastern Pacific Asian nations for East Asia and countries south of the Sahara Desert for Sub-Saharan Africa.",
    },
    practice: {
      prompt: "Look at a supplied world-region scheme that includes Latin America, Europe, and South Asia, and flags Mexico and Turkey as boundary cases. Which set correctly matches two countries to Latin America and explains Mexico's boundary note?",
      choices: [
        "Latin America has Brazil and Colombia; Mexico is a boundary case in North America culturally grouped with Latin America",
        "Latin America includes Spain and Portugal because Romance languages originated across the Iberian Peninsula in Europe",
        "Latin America includes Kenya and Ghana, while Mexico is a boundary case sitting inside South Asia near India",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each pair of example countries to the broad world region where it sits on a standard world-region map.",
      pairs: [
        ["Brazil and Peru", "Latin America"],
        ["Japan and South Korea", "East Asia"],
        ["Kenya and Ghana", "Sub-Saharan Africa"],
        ["France and Poland", "Europe"],
      ],
    },
    check: {
      prompt: "A student locates India and Bangladesh on a world-region map and labels them 'East Asia,' then places Egypt in 'Sub-Saharan Africa.' Using a standard world-region scheme, what corrections are needed?",
      choices: [
        "Place India and Bangladesh inside Europe and place Egypt inside Latin America under the regional map scheme",
        "Move India and Bangladesh to South Asia, and move Egypt to North Africa / Southwest Asia (noting Sinai in Asia)",
        "Keep both labels unchanged because world-region schemes never divide Asia or Africa into separate subregions",
      ],
      correct: 1,
    },
    reteach:
      "Learn broad world regions by anchoring each region to a clear landmark shape on the map and two memorable partner countries! Latin America stretches from Mexico through South America (think Brazil + Peru, with Mexico as the North/Latin boundary case). Europe sits north of the Mediterranean Sea (France + Poland). Sub-Saharan Africa covers Africa south of the Sahara Desert (Kenya + Nigeria). North Africa & Southwest Asia bridges the Sahara and Arabian Peninsula (Morocco + Jordan, with Egypt straddling Africa and Asia). South Asia forms the triangular Indian peninsula (India + Nepal). East Asia faces the Pacific east of the Himalayas (China + Japan + South Korea).",
    transfer: {
      setting: "sorting international pen-pal postcards",
      prompt: "Your school receives postcards from six partner classrooms: Buenos Aires (Argentina), Lima (Peru), Seoul (South Korea), Tokyo (Japan), Nairobi (Kenya), and Accra (Ghana). To mount them on three regional bulletin boards using a standard world-region map, how should you group them?",
      choices: [
        "Latin America: Seoul and Nairobi; East Asia: Lima and Accra; Sub-Saharan Africa: Buenos Aires and Tokyo",
        "Europe: Argentina and Peru; South Asia: South Korea and Japan; Latin America: Kenya and Ghana",
        "Latin America: Argentina and Peru; East Asia: South Korea and Japan; Sub-Saharan Africa: Kenya and Ghana",
      ],
      correct: 2,
    },
    show: {
      prompt: "Using a supplied world-region scheme dividing the globe into Latin America, Europe, North Africa & Southwest Asia, Sub-Saharan Africa, South Asia, and East Asia (with Russia and Turkey marked as transcontinental boundary cases), which summary accurately locates three regions with two countries each plus one boundary case?",
      choices: [
        "Latin America (Chile, Colombia), East Asia (China, Japan), and South Asia (India, Nepal)—noting Turkey as a boundary case spanning southeastern Europe and Southwest Asia",
        "Latin America (Japan, Chile), East Asia (Nepal, France), and South Asia (Nigeria, China)—with zero boundary cases anywhere on Earth",
        "Europe (Brazil, Egypt), Sub-Saharan Africa (Poland, India), and East Asia (Peru, Kenya)",
      ],
      correct: 0,
      rubric: {
        what: "locating three named world regions on a supplied scheme, matching two countries to each, and noting a boundary case",
        notYet: "Places countries into incorrect continents or world regions without checking the supplied regional map scheme.",
        partly: "Locates three world regions and pairs two accurate countries with each, needing a cue to note a scheme-identified boundary case.",
        yes: "Accurately locates three world regions on the stated map scheme, matches two valid countries to each, and explains one relevant boundary case.",
      },
    },
  },

  "aivo.geography.5.rate-park-sites": {
    materials: "candidate park site maps, class criteria scorecards (1–5 scale), weighted-priority notes, and site photos",
    teach:
      "When a neighborhood has two or three empty parcels and funding for only one public park, geographers avoid arguing by gut feeling—they build a shared criteria scorecard! Suppose our class agrees on three criteria scored 1 (poor) to 5 (excellent): Accessible Paths & Transit, Mature Shade Canopy, and Flat Play Space. On the table, Cedar Lot scores 5 + 4 + 4 = 13/15, Hilltop Strip scores 2 + 5 + 2 = 9/15, and Rail Yard Edge scores 3 + 1 + 5 = 9/15. Scoring every candidate on the exact same criteria makes trade-offs visible and lets us link our final park recommendation directly to clear numbers.",
    guided: {
      prompt: "Rate two candidate neighborhood park sites on a 1–5 scale across three class criteria: Riverbank Parcel scores Accessible Ramp/Paths = 4, Shade Trees = 5, Flood Safety = 2 (total 11/15). Oak Corner scores Accessible Ramp/Paths = 5, Shade Trees = 4, Flood Safety = 5 (total 14/15). Which recommendation links cleanly to the scorecard?",
      choices: [
        "Choose Oak Corner (14/15 over 11/15), leading in wheelchair paths (5) and flood safety (5) with strong shade (4)",
        "Choose Riverbank Parcel (11/15) because its shade score of 5 outweighs its low flood safety score of 2 on rainy days",
        "Set aside the 1–5 scorecard totals and choose whichever site sits closer to the main neighborhood entrance sign",
      ],
      correct: 0,
      hint: "Compare both the overall totals (14 vs. 11) and each criterion row—especially safety and accessibility.",
    },
    practice: {
      prompt: "Three lots are scored 1–5 on Sidewalk/Bus Access, Tree Shade, and Quietness Away from Highway Traffic: Site A earns 5 + 4 + 4 = 13; Site B earns 2 + 5 + 5 = 12; Site C earns 4 + 2 + 3 = 9. Based strictly on these equal-weight criteria scores, which site should the class recommend?",
      choices: [
        "Site C (9), because lower scorecard totals require smaller annual landscaping budgets",
        "Site A (13), because it earns the top total with strong access, shade, and quietness",
        "Site B (12), because high shade and quietness outrank equal-weight sidewalk and bus access",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each field observation at a proposed park parcel to the class evaluation criterion it provides evidence for.",
      pairs: [
        ["Curb cuts, smooth paved walkways, and a bus stop 100 feet away", "Accessible routes and transit"],
        ["Twelve mature oak trees covering half the picnic lawn", "Summer shade canopy"],
        ["Gravel lot sitting four feet below the creek's annual high-water mark", "Flood and drainage safety"],
        ["Three elementary schools and apartment blocks within a five-minute walk", "Nearby resident access"],
      ],
    },
    check: {
      prompt: "Two candidate park sites tie at 10 total points on a three-criterion table: Site X scores Wheelchair Access = 5, Shade = 2, Parking = 3 (10); Site Y scores Wheelchair Access = 2, Shade = 4, Parking = 4 (10). Before scoring, the class agreed that Wheelchair Access is its #1 top priority. Which site should win the tiebreaker, and why?",
      choices: [
        "Site Y, because earning higher scores on two columns automatically overrides the agreed #1 priority",
        "Neither site can be selected once a tie happens, so the class must discard its scorecard completely",
        "Site X, because it leads strongly on the agreed #1 priority (Wheelchair Access 5 vs. 2)",
      ],
      correct: 2,
    },
    reteach:
      "Rating park sites fairly works just like judging a fair contest with one rubric. Step 1: list the exact criteria your class agreed on—like Accessible Routes, Shade, and Safety—at the top of the table. Step 2: inspect site clues for Parcel A and assign an honest 1–5 score in each column, then do the exact same for Parcel B and Parcel C. Step 3: add each row carefully and double-check the math! Step 4: state your choice in one clear sentence that quotes BOTH the winning total and the specific criteria where it stood out.",
    transfer: {
      setting: "presenting to a town parks board",
      prompt: "Fifth-graders present a scorecard for a new skate-and-garden plaza (1–5 per criterion: Bus/Walk Access, Shade, Drainage): Maple Plaza scores 5 + 4 + 4 = 13; Quarry Basin scores 1 + 3 + 2 = 6; West Strip scores 4 + 1 + 5 = 10. Which statement accurately defends the recommendation to the parks board?",
      choices: [
        "Recommend Maple Plaza (13/15), citing top bus/walk access (5) plus balanced shade (4) and drainage (4)",
        "Recommend Quarry Basin (6/15), citing its quiet isolation away from bus stops and natural water collection",
        "Recommend West Strip (10/15), citing its top drainage score of 5 despite scoring only 1 for summer shade",
      ],
      correct: 0,
    },
    show: {
      prompt: "Review a three-site park scorecard (1–5 scale on Wheelchair-Accessible Paths, Mature Shade Canopy, and Nearby Housing Access): Parcel North = 5 + 5 + 4 (14); Parcel East = 3 + 4 + 4 (11); Parcel South = 2 + 2 + 5 (9). Which final recommendation accurately uses the table?",
      choices: [
        "Pick Parcel South (9/15) because scoring 5 on nearby housing outweighs low scores of 2 on paths and shade",
        "Recommend Parcel North (14/15), backed by top scores in wheelchair paths (5) and shade (5) plus strong housing access (4)",
        "Pick Parcel East (11/15) because balanced mid-range scores across three criteria beat Parcel North's total of 14",
      ],
      correct: 1,
      rubric: {
        what: "scoring two or three candidate park sites against agreed criteria and justifying one recommendation from the scores",
        notYet: "Chooses a site without adding or referencing criteria scores, or miscalculates totals to justify a lower-scoring site.",
        partly: "Scores candidate sites accurately on two or more agreed criteria, needing a prompt to link the final recommendation explicitly to those scores.",
        yes: "Consistently scores all candidate sites on agreed criteria such as accessibility and shade, verifies totals, and justifies the winning site directly from the score evidence.",
      },
    },
  },

  "aivo.geography.5.read-elevation-map": {
    materials: "topographic contour maps, color-layered relief models, contour-interval guides, and route-tracing yarn",
    teach:
      "An elevation map shows how high land rises above sea level using either color-elevation bands or thin curving lines called contour lines—where every point along one contour line shares the exact same elevation. Always check the map key for the contour interval (the vertical height jump between neighboring lines, such as 100 feet or 50 meters). To determine which of two trails climbs higher, trace each route from start to finish and record the highest contour line or elevation band it crosses—ignoring which trail looks longer on flat paper! Remember too that tightly packed contour lines warn of a steep climb, while widely spaced lines show a gentle slope.",
    guided: {
      prompt: "Read a park topographic map with a contour interval of 50 meters. Both Trail Pine and Trail Eagle begin at the 200-meter trailhead. Trail Pine crosses the 250 m, 300 m, and 350 m contour lines before looping back down. Trail Eagle crosses the 250 m, 300 m, 350 m, 400 m, 450 m, and 500 m contour lines. Which route reaches higher ground, and by how much?",
      choices: [
        "Trail Pine climbs higher, reaching 500 meters",
        "Trail Eagle climbs higher, reaching 500 meters compared to Trail Pine's 350 meters—a difference of 150 meters",
        "Both routes reach identical elevations because both start at 200 meters",
      ],
      correct: 1,
      hint: "Compare the highest labeled contour line crossed by Trail Eagle (500 m) against Trail Pine (350 m).",
    },
    practice: {
      prompt: "A layered relief elevation map uses this key: green = 0–300 m, yellow = 300–600 m, orange = 600–900 m, brown = 900–1,200 m. Highway 1 winds strictly through green and yellow zones from start to finish; Highway 2 crosses green, yellow, orange, and into the brown mountain pass before descending. Which highway crosses higher ground?",
      choices: [
        "Highway 1, because green and yellow elevation bands mark mountain peaks well above 1,000 meters",
        "Neither highway climbs higher because paved mountain highways always stay level at sea level",
        "Highway 2, because crossing into the brown band reaches 900–1,200 m versus Highway 1's 300–600 m max",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each elevation-map visual clue to what it tells a hiker or route planner.",
      pairs: [
        ["Contour lines drawn very tightly together along a slope", "Steep incline or cliff face"],
        ["Contour lines spaced far apart across a valley floor", "Gentle, nearly flat ground"],
        ["Closed inner contour ring labeled 1,400 feet", "Hilltop or mountain summit area"],
        ["Highest elevation band or contour line crossed by a traced trail", "Maximum ground height reached by that route"],
      ],
    },
    check: {
      prompt: "On an elevation map, Route X is 8 miles long and follows a flat river canyon staying right along the 400-foot contour line. Route Y is only 4 miles long yet climbs directly over a ridge crossing the 1,400-foot contour line. Which route crosses higher ground?",
      choices: [
        "Route Y (1,400 ft vs. 400 ft), because contour height—not trail length—shows maximum elevation",
        "Route X (8 miles vs. 4 miles), because a longer trail across a map always reaches higher ground",
        "Both routes reach 1,000 feet because elevation equals the average of route distance and contour height",
      ],
      correct: 0,
    },
    reteach:
      "Think of contour lines and relief layers like stacked foam pancakes forming a hill! Before tracing any route, put your finger on the map key to find the jump between layers (for instance, +100 ft per contour line or green -> yellow -> brown). Trace Route A carefully from beginning to end and write down the single HIGHEST number or color layer it touches. Then trace Route B and write down its HIGHEST number or layer. Compare those two peak numbers—not how long or curvy the lines look—to name the higher route with proof.",
    transfer: {
      setting: "choosing an accessible bicycle trail",
      prompt: "A regional bike map uses a 100-foot contour interval. Both routes leave Civic Park at 200 feet. Riverway Path stays along the 200-foot contour and rises only once across the 300-foot line; Ridge Loop climbs across the 300-foot, 400-foot, 500-foot, and 600-foot contour lines before returning. Which route reaches higher ground, and which stays lower for an easier ride?",
      choices: [
        "Riverway Path climbs above 600 feet while Ridge Loop stays flat near 200 feet along the stream",
        "Ridge Loop climbs higher (600+ ft), while Riverway Path stays lower (near 300 ft) for an easier ride",
        "Both routes reach 1,000 feet because every bike loop adds its 200-foot starting elevation twice",
      ],
      correct: 1,
    },
    show: {
      prompt: "Inspect a contour map with 200-meter contour intervals: Route North starts at 400 m, crosses the 600 m and 800 m contour lines (without reaching 1,000 m), and descends; Route South starts at 400 m and stays entirely below the 600 m contour line. Which conclusion accurately names the higher route with key evidence?",
      choices: [
        "Route South crosses higher ground, reaching above 1,000 meters by staying inside the lower contour ring",
        "Both routes share a 400-meter maximum height because both routes begin and end on the 400-meter contour",
        "Route North climbs higher (800–1,000 m interval after crossing 800 m) than Route South (400–600 m interval)",
      ],
      correct: 2,
      rubric: {
        what: "comparing maximum elevations of two routes using contour lines or layered relief keys",
        notYet: "Confuses route distance with elevation or misreads contour intervals and color-elevation keys.",
        partly: "Names the higher route accurately, needing a prompt to cite the exact maximum contour line or elevation band from the key.",
        yes: "Traces both routes accurately, states each route's maximum mapped elevation or interval from the key, and identifies the higher route with clear evidence.",
      },
    },
  },

  "aivo.geography.5.relate-latitude-climate": {
    materials: "latitude-and-temperature city data tables, globe sunlight-angle models, and exception-analysis cards",
    teach:
      "Distance from the Equator—measured by absolute latitude in degrees north OR south of 0°—is the biggest clue to a city's average warmth! Near the Equator (low latitude), sunlight strikes Earth almost straight overhead all year, heating cities like Singapore (1°N, ~81°F average). Moving poleward to mid-latitudes and high latitudes spreads sunlight over a wider tilted area, producing cooler averages: Miami (26°N, ~77°F), Chicago (42°N, ~50°F), and Fairbanks (65°N, ~27°F). Yet latitude is NOT the only climate control! High mountain elevation or warm ocean currents create striking exceptions—for instance, Quito, Ecuador sits right at 0° latitude yet averages a brisk 57°F because it perches 9,350 feet high in the Andes Mountains.",
    guided: {
      prompt: "Order these four lowland cities from closest to farthest from the Equator and check their 30-year annual average temperatures: Singapore (1°N, 81°F), Miami (26°N, 77°F), Chicago (42°N, 50°F), and Fairbanks (65°N, 27°F). What broad relationship appears across all four?",
      choices: [
        "Cities farther from the Equator receive steeper overhead sunlight and higher multi-year temperatures",
        "Latitude shows no clear pattern across the table because 26°N and 65°N have nearly identical averages",
        "As distance from the Equator rises from 1° to 65°, average warmth drops from 81°F down to 27°F",
      ],
      correct: 2,
      hint: "Compare the increasing latitude numbers (1° -> 26° -> 42° -> 65°) with the dropping temperatures (81°F -> 77°F -> 50°F -> 27°F).",
    },
    practice: {
      prompt: "Look at a five-city latitude and average-temperature table: Singapore (1°N, 50 ft elevation, 81°F), Quito (0° latitude, 9,350 ft elevation, 57°F), Cairo (30°N, 75 ft elevation, 72°F), Paris (49°N, 115 ft elevation, 54°F), and Fairbanks (65°N, 440 ft elevation, 27°F). Which city breaks the simple latitude pattern, and which physical control explains it?",
      choices: [
        "Quito breaks the pattern—at 0° latitude, its 9,350-foot Andean elevation cools its average to 57°F",
        "Fairbanks breaks the pattern—sitting at 65°N should make it warmer than 30°N Cairo at low elevation",
        "Singapore breaks the pattern—sitting at 50 feet elevation normally freezes coastal equatorial cities",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each climate pattern or city exception to the geographic factor that best explains it.",
      pairs: [
        ["Lowland Singapore (1°N) averaging 81°F while Fairbanks (65°N) averages 27°F", "Broad latitude effect (distance from Equator)"],
        ["Quito, Ecuador (0° latitude, 9,350 ft) averaging a cool 57°F", "High-elevation cooling exception"],
        ["Reykjavik, Iceland (64°N, coast) averaging 41°F—14°F milder than inland Fairbanks (65°N)", "Warm ocean current moderating coastal air"],
        ["Buenos Aires (35°S) sharing similar mild mid-latitude warmth with Los Angeles (34°N)", "Symmetric absolute distance north or south of 0°"],
      ],
    },
    check: {
      prompt: "A student sorts four cities by latitude: City A (35°S), City B (10°N), City C (55°N), City D (20°S). Which order correctly ranks them from CLOSEST to FARTHEST from the Equator (using absolute latitude)?",
      choices: [
        "City A (35°S), City D (20°S), City B (10°N), City C (55°N)",
        "City B (10°N), City D (20°S), City A (35°S), City C (55°N)",
        "City C (55°N), City A (35°S), City D (20°S), City B (10°N)",
      ],
      correct: 1,
    },
    reteach:
      "Test latitude as a warmth clue in three organized steps! Step 1 (Ignore N or S for Distance): write each city's absolute distance from 0°—so 20°S is 20 degrees away and 35°N is 35 degrees away—and rank cities from smallest degree number (closest to Equator) to largest degree number (closest to pole). Step 2 (Check the Trend): scan the multi-year average temperatures alongside your ranked list; normally they cool down smoothly from top to bottom. Step 3 (Flag Any Exception): if one city jumps out way cooler or warmer than its neighbors in latitude, check the Elevation or Ocean Current column for the hidden climate control!",
    transfer: {
      setting: "checking a South American climate table",
      prompt: "Rank four South American cities by distance from the Equator: Manaus, Brazil (3°S, 300 ft, 81°F); La Paz, Bolivia (16°S, 11,940 ft, 48°F); Buenos Aires, Argentina (35°S, 80 ft, 64°F); Ushuaia, Argentina (55°S, 100 ft, 42°F). Which city is the clear exception to the latitude-warmth order, and why?",
      choices: [
        "Ushuaia is the exception because 55°S sits closest to the Equator yet averages a chilly 42°F",
        "Manaus is the exception because 3°S sits near the South Pole yet reaches 81°F at low elevation",
        "La Paz is the exception—at 16°S, its 11,940-foot elevation cools it (48°F) below Buenos Aires (64°F)",
      ],
      correct: 2,
    },
    show: {
      prompt: "Analyze four cities: Bangkok (14°N, sea level, 83°F), Mexico City (19°N, 7,350 ft, 62°F), Tokyo (36°N, sea level, 60°F), and Anchorage (61°N, sea level, 37°F). Which statement accurately ranks them by absolute latitude, describes the broad trend, and explains the exception?",
      choices: [
        "Bangkok (14°N), Mexico City (19°N), Tokyo (36°N), Anchorage (61°N): warmth drops poleward, except high-altitude Mexico City",
        "Anchorage (61°N), Tokyo (36°N), Mexico City (19°N), Bangkok (14°N): warmth climbs steadily toward the North Pole with no exceptions",
        "Bangkok (14°N), Tokyo (36°N), Mexico City (19°N), Anchorage (61°N): Tokyo is warmer than Bangkok because sea level heats 36°N",
      ],
      correct: 0,
      rubric: {
        what: "ranking cities by absolute latitude and multi-year warmth, stating the broad trend, and explaining an elevation or current exception",
        notYet: "Orders cities out of sequence relative to 0° latitude or claims latitude alone determines every city's exact temperature.",
        partly: "Ranks cities by latitude and states the broad cooling-poleward trend, needing a cue to flag and explain an elevation or ocean-current exception.",
        yes: "Accurately ranks four cities by absolute latitude and multi-year warmth, explains the broad latitude relationship, and identifies one exception backed by elevation or ocean-current data.",
      },
    },
  },

  "aivo.geography.5.sketch-mental-map": {
    materials: "blank country outline frames, movable feature tiles (oceans, Rockies, Appalachians, Mississippi River, Great Lakes), and reference US atlases",
    teach:
      "A mental map is the internal geographic picture you carry in your head of where major places sit in relation to one another—and sketching or describing one from memory lets you test and sharpen your spatial sense! For the contiguous United States, anchor five core macro-features first: the Pacific Ocean borders the west coast; the Atlantic Ocean borders the east coast; the Rocky Mountains run north-to-south through the western interior; the Appalachian Mountains run northeast-to-southwest in the eastern interior; and the Mississippi River flows north-to-south down the middle into the Gulf of Mexico (with the Great Lakes clustered along the north-central border). Comparing your quick sketch against a reference map and fixing even one misplaced feature strengthens your mental map permanently.",
    guided: {
      prompt: "A fifth-grader sketches a mental map of the contiguous United States from memory and places: (1) Pacific Ocean on the west coast, (2) Atlantic Ocean on the east coast, (3) Mississippi River flowing north-to-south down the center into the Gulf of Mexico, (4) Rocky Mountains along the east coast beside the Atlantic, and (5) Great Lakes along the northern central border. Checking against a reference atlas, which single feature must be moved?",
      choices: [
        "Move the Rocky Mountains from the east coast to the western interior (Appalachians sit in the east)",
        "Move the Pacific Ocean from the western shoreline down to the southern border beside Mexico",
        "Move the Great Lakes from the northern Canadian border out into the central Atlantic Ocean",
      ],
      correct: 0,
      hint: "Compare the Rocky Mountains' real western interior location with where the student drew them.",
    },
    practice: {
      prompt: "You verbally describe a mental map of the contiguous United States to a partner: 'Start at the Pacific Ocean on the west edge, head east across the Rocky Mountains, keep going east across the central plains until you reach the Mississippi River flowing south to the Gulf of Mexico, continue east over the Appalachian Mountains, and end at the Atlantic Ocean.' Which spatial check confirms this mental map?",
      choices: [
        "The west-to-east sequence is backwards because the Atlantic Ocean borders the western coast",
        "All five major physical features sit in accurate west-to-east relative positions across the country",
        "The Mississippi River actually flows west-to-east across the Rocky Mountains into coastal California",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each of these major United States physical features to its broad relative position on a mental map of the contiguous country.",
      pairs: [
        ["Pacific Ocean", "Western coastline border"],
        ["Rocky Mountains", "Western interior north-to-south mountain chain"],
        ["Mississippi River", "Central interior flowing southward into the Gulf of Mexico"],
        ["Appalachian Mountains", "Eastern interior mountain range inland from the Atlantic"],
      ],
    },
    check: {
      prompt: "After comparing her mental-map sketch against a classroom reference map, Elena notices she drew the Great Lakes along the southern Gulf Coast instead of the northern border with Canada. Why is comparing a sketch to a reference map and repairing one error a core geographic habit?",
      choices: [
        "Mental maps work best when kept strictly separate from atlases so sketches stay completely original",
        "Memorizing exact curving highway lines matters far more than placing broad water and mountain anchors",
        "Spotting and fixing a misplaced anchor updates your spatial frame so future map work stays accurate",
      ],
      correct: 2,
    },
    reteach:
      "Build a rock-solid US mental map in five easy west-to-east steps across a blank sheet of paper—no fancy art skills needed! Touch the left edge: Pacific Ocean. Move a hand-width right: tall Rocky Mountains. Move to the middle: north-south Mississippi River emptying south into the Gulf of Mexico, with the five Great Lakes tucked near the top-center border. Move a hand-width right: older Appalachian Mountains. Touch the right edge: Atlantic Ocean. Lay a real reference map beside your sketch, check each of the five positions, and circle and slide any feature that landed on the wrong side.",
    transfer: {
      setting: "following a national radio news report",
      prompt: "A radio weather report announces a winter storm moving from the Pacific Northwest across the Rocky Mountains, dropping snow around the Great Lakes, and pushing over the Appalachian Mountains toward the Atlantic coast. Without looking at a wall map, which direction is this storm traveling across your mental map?",
      choices: [
        "Generally from west to east across the contiguous United States",
        "Generally from east to west starting over the Atlantic Ocean",
        "Strictly southward along the Pacific coast without crossing interior ranges",
      ],
      correct: 0,
    },
    show: {
      prompt: "Inspect a student's memory map of five US features: Pacific Ocean (west coast), Rocky Mountains (western interior), Mississippi River (central north-to-south to Gulf of Mexico), Appalachian Mountains (eastern interior), and Gulf of Mexico (drawn on the far northern Canadian border). Which review accurately evaluates the map and names the exact correction?",
      choices: [
        "All five mapped features sit on reversed coasts and must be rotated upside down to match an atlas",
        "Four features sit accurately, while the Gulf of Mexico belongs on the southern coast at the Mississippi's mouth",
        "Move the Appalachian Mountains onto the far northern Canadian border right beside the Gulf of Mexico",
      ],
      correct: 1,
      rubric: {
        what: "placing five major national geographic features in accurate broad relative positions from memory and correcting a misplaced feature against a reference map",
        notYet: "Places three or more macro-features on opposite coasts or reversed cardinal sides and needs modeling to spot differences against a reference map.",
        partly: "Places four of five features accurately from memory, needing a cue to compare against a reference map and repair the misplaced feature.",
        yes: "Accurately arranges or describes five major country features in correct broad relative positions and independently verifies and fixes any misplaced feature using a reference map.",
      },
    },
  },

  "aivo.geography.5.trace-ocean-currents": {
    materials: "world ocean-current maps with red (warm) and blue (cold) directional arrows, tactile arrow strips, and coastal climate cards",
    teach:
      "Huge rivers of moving seawater called ocean currents loop steadily around Earth's ocean basins, carrying heat from the tropics toward the poles and chilly polar water back toward the Equator. On a current map, red arrows mark warm currents and blue arrows mark cold currents—and tracing each arrow's direction shows which coasts it warms or cools! In the North Atlantic, the warm Gulf Stream and North Atlantic Current flow northeastward from the Gulf of Mexico past the US East Coast across to Western Europe, keeping British and Norwegian ports remarkably mild and ice-free in winter. Along the US West Coast, the cold California Current flows southward from cool northern waters, bringing crisp summer breezes and coastal fog to San Francisco.",
    guided: {
      prompt: "Trace the red arrow of the Gulf Stream and North Atlantic Current on a labeled ocean map: it flows northeast from the warm Gulf of Mexico up the US East Coast and crosses to Great Britain and Norway. Compare climate observations at 51°N: London, UK averages 41°F in January (mostly rain), while inland Calgary, Canada at the same 51°N latitude averages 19°F (deep snow). What explains London's milder winters?",
      choices: [
        "London sits much closer to the 0° Equator than Calgary, receiving far more direct winter sunlight",
        "Warm water carried northeast by the Gulf Stream and North Atlantic Current warms European coastal air",
        "The cold California Current turns eastward across the Atlantic Ocean to keep London warm in winter",
      ],
      correct: 1,
      hint: "Follow the warm red current arrow across the North Atlantic to Western Europe and link it to coastal winter air.",
    },
    practice: {
      prompt: "On a Pacific ocean-current map, trace the blue arrow of the cold California Current flowing southward along Oregon and California, and compare summer July average highs: coastal San Francisco (38°N) averages 67°F with frequent fog, while inland Sacramento just 90 miles east averages 92°F. How does tracing the California Current explain San Francisco's cool summers?",
      choices: [
        "San Francisco perches at 12,000 feet elevation on snowy coastal peaks above warm Sacramento",
        "Warm equatorial Pacific water flows northward into San Francisco Bay each July to cool the shore",
        "The southward cold California Current chills coastal ocean air and produces cool summer fog",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each major ocean current and its flow direction to the coast and climate effect it helps shape.",
      pairs: [
        ["Gulf Stream / North Atlantic Current (warm, flowing northeast)", "Keeps Western European coasts like Britain and Norway milder in winter"],
        ["California Current (cold, flowing south)", "Cools summer air and promotes fog along California's coast"],
        ["Peru / Humboldt Current (cold, flowing north)", "Chills air and contributes to dry coastal deserts along Peru and Chile"],
        ["Kuroshio Current (warm, flowing northeast)", "Warms coastal waters and moderates temperatures along eastern Japan"],
      ],
    },
    check: {
      prompt: "Trace the cold Peru (Humboldt) Current moving northward from chilly Antarctic waters along the western coast of South America past Chile and Peru. Because cold ocean water cools overlying air and suppresses heavy raincloud formation, which coastal climate observation matches Peru's shoreline?",
      choices: [
        "Cool coastal air and the very dry Atacama Desert coast right beside the Pacific Ocean",
        "Steamy tropical rainstorms dropping 150 inches of warm monsoon rain across coastal Peru",
        "Thick polar sea ice freezing Lima's Pacific beaches solid throughout the summer months",
      ],
      correct: 0,
    },
    reteach:
      "Read an ocean-current map in two tactile moves! Move 1 (Follow the Arrow Tail to Tip): put your finger on the arrow tail—does it come FROM warm equatorial waters (red = warm current) or FROM chilly polar waters (blue = cold current)? Never trace an arrow backwards! Move 2 (Touch the Neighboring Coast): slide your finger off the arrow onto the shoreline it brushes past. Warm red currents deliver milder, often moister air to adjacent coasts (like the Gulf Stream warming Britain), while cold blue currents chill coastal air and often bring cool fog or dry shores (like the California and Peru Currents).",
    transfer: {
      setting: "comparing two Atlantic harbor climates",
      prompt: "Compare two North Atlantic ports near 48°N–50°N: St. John's in Newfoundland, Canada sits beside the southward-flowing cold Labrador Current (averaging 24°F in January with spring sea ice offshore), while coastal southwestern England sits beside the northeastward-flowing warm North Atlantic Current (averaging 44°F in January with ice-free harbors). What drives this cross-ocean contrast?",
      choices: [
        "St. John's sits 30 degrees closer to the North Pole than England, creating much colder winter sunlight",
        "The cold Labrador Current chills Canada's coast from the north; the warm North Atlantic Current warms Britain",
        "Major ocean currents circulate strictly around the Pacific basin and leave North Atlantic harbors unaffected",
      ],
      correct: 1,
    },
    show: {
      prompt: "On a tactile ocean-current map, you trace Arrow 1 (warm Gulf Stream/North Atlantic Current flowing northeast past the US East Coast to Western Europe) and Arrow 2 (cold California Current flowing south along the US West Coast). Which statement accurately matches both currents' directions and coastal observations?",
      choices: [
        "Both arrows flow northward from polar waters, chilling both Western European ports and California's summer coast",
        "The warm Gulf Stream flows south to chill Florida while the cold California Current flows north to warm Alaska",
        "The warm Gulf Stream/North Atlantic flows northeast moderating Europe, while the cold California Current flows south cooling California",
      ],
      correct: 2,
      rubric: {
        what: "tracing warm and cold ocean currents in proper direction and connecting each to an affected coast and climate observation",
        notYet: "Traces current arrows backward or swaps warm and cold coastal climate effects.",
        partly: "Traces one warm and one cold current in the right direction, needing a cue to link both to supplied coastal temperature or climate observations.",
        yes: "Accurately traces both warm and cold current arrows in their proper direction and links each to an affected coast with a matching temperature or climate observation.",
      },
    },
  },

  "aivo.geography.5.track-cultural-diffusion": {
    materials: "cultural-diffusion route maps, dated timeline strips (jazz, hip-hop, soccer, reggae), and mechanism tags (migration, touring, media)",
    teach:
      "Cultural diffusion is the spread of a cultural practice—like a style of music, a sport, or an architectural form—from its hearth (place of origin) to new regions across time. Geographers map at least three dated locations AND identify the specific transmission mechanism—such as human migration, live touring, or mass media (radio, vinyl records, television, and internet)—that carried it onward! Trace jazz music as an example: rooted in late-1890s/early-1900s New Orleans, jazz traveled north via African American musicians moving to Chicago and New York during the Great Migration (1915–1930), and then spread globally to Paris and Tokyo (1920s–1950s) through phonograph records, radio broadcasts, and touring bands.",
    guided: {
      prompt: "Trace three dated stops in the diffusion of hip-hop music: (1) 1973—born at block parties in the Bronx, New York; (2) 1980s—spread across the United States to Los Angeles and Atlanta via cassette mixtapes, radio stations, and touring concerts; (3) 1990s–2000s—adopted and blended with local languages in London, Paris, and Seoul via television music channels and internet streaming. Which mechanism accelerated its 1990s–2000s global reach?",
      choices: [
        "Only permanent relocation of every Bronx resident directly to cities across Europe and East Asia",
        "Private handwritten letters exchanged between families without any audio recordings or live shows",
        "Mass media—radio, television, and internet streaming—working alongside international touring",
      ],
      correct: 2,
      hint: "Look at how Stops 2 and 3 carried music instantaneously across oceans without requiring every listener to migrate.",
    },
    practice: {
      prompt: "Read a route map for Association Football (soccer): (1) 1863—formal rules codified in London, England; (2) 1880s–1890s—British sailors, railway engineers, and schoolteachers moving for work founded clubs in Buenos Aires, Argentina and Montevideo, Uruguay; (3) 1930–present—international World Cup matches and television broadcasts spread the sport to nearly every nation. How did transmission shift between Stage 2 and Stage 3?",
      choices: [
        "Stage 2 spread via migrating workers to South American ports; Stage 3 expanded via tournaments and broadcast media",
        "Stage 2 spread via global television broadcasts in 1885, while Stage 3 relied strictly on merchant cargo vessels",
        "Stage 2 kept soccer strictly inside London schools, and Stage 3 brought it abroad only after the year 2000",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each real-world example of cultural diffusion to the primary transmission mechanism that carried the practice onward.",
      pairs: [
        ["New Orleans jazz players relocating to Chicago during the Great Migration (1915–1930)", "Human migration"],
        ["A Jamaican reggae band performing live concerts across London and Lagos (1970s)", "Live touring"],
        ["Listeners in Tokyo hearing American swing records on radio broadcasts (1930s)", "Mass media (radio and recordings)"],
        ["Youth in Seoul learning Bronx breakdancing moves from online music videos (2000s)", "Digital media"],
      ],
    },
    check: {
      prompt: "Trace reggae music across three documented dates: late-1960s Kingston, Jamaica (origin) -> early-1970s London, UK (Jamaican immigrant communities and local record labels) -> late-1970s–1980s North America and Africa (vinyl albums and international concert tours). How did the London stop change the way reggae spread?",
      choices: [
        "London radio stations restricted Jamaican recordings, stopping reggae from reaching North America or Africa",
        "London's immigrant hub and record labels amplified reggae into global vinyl sales and international tours",
        "London's 1970s record charts proved that reggae originated in Britain before migrating back to Kingston",
      ],
      correct: 1,
    },
    reteach:
      "Track cultural diffusion like mapping a relay race with dated batons! First, pin at least THREE dated locations on your map in time order: Stop 1 (where the practice began), Stop 2 (an intermediate hub), and Stop 3 (a broader regional or global destination). Second, label EVERY connecting arrow with its exact transmission mechanism: did people move permanently (Migration), visit briefly to perform (Touring), or beam sound and video across distances (Media)? Third, notice how a major hub stop—like Chicago for jazz or London for reggae—often speeds up and reshapes how the practice travels next.",
    transfer: {
      setting: "curating a school music-history podcast",
      prompt: "Your class tracks salsa music: (1) early 1900s—Cuban son and Puerto Rican plena rhythms develop in Havana and San Juan; (2) 1940s–1960s—Puerto Rican and Cuban migrants bring these rhythms to New York City neighborhoods where musicians blend them with jazz horns; (3) 1970s–1990s—New York record labels and touring orchestras carry salsa back across Colombia, Venezuela, and worldwide. Which statement tracks all three steps accurately?",
      choices: [
        "Salsa stayed unchanged inside Havana and San Juan until New York musicians visited the islands in 1990",
        "Global radio broadcasts existed in 1900, so Caribbean migration played no role in bringing rhythms to New York",
        "Migration brought Caribbean rhythms to New York (blending with jazz), then labels and touring carried salsa worldwide",
      ],
      correct: 2,
    },
    show: {
      prompt: "Review a three-stop route card for blue jeans: (1) 1873—Levi Strauss and Jacob Davis patent riveted denim work pants in San Francisco for California miners; (2) 1930s–1950s—Hollywood Western movies and traveling rodeo shows popularize jeans across the entire United States; (3) 1950s–1980s—exported US films, rock-and-roll albums, and international clothing retailers spread jeans across Europe and Japan. Which analysis accurately maps locations and mechanisms?",
      choices: [
        "From 1873 San Francisco, jeans spread nationally via 1930s–1950s film/rodeos, then globally via media and trade",
        "Riveted jeans originated in 1980s Tokyo clothing shops and spread eastward by ship to 1873 California miners",
        "California miners personally migrated to every city in Europe and Japan in 1873 to open local denim factories",
      ],
      correct: 0,
      rubric: {
        what: "tracking a cultural practice across at least three dated locations and distinguishing transmission mechanisms such as migration, touring, or media",
        notYet: "Lists fewer than three locations/dates or describes spread without naming a clear transmission mechanism.",
        partly: "Marks three dated stops accurately on a route map, needing a cue to distinguish how one stop or mechanism (migration, touring, or media) drove onward spread.",
        yes: "Maps at least three documented locations and dates accurately, distinguishes concrete transmission mechanisms, and explains how a key hub shaped further diffusion.",
      },
    },
  },

  "aivo.geography.5.use-latitude-longitude": {
    materials: "world and regional graticule maps (10° and 15° intervals), tactile grid rulers, and coordinate locator tables",
    teach:
      "A global coordinate pair—latitude and longitude—lets geographers pinpoint any spot on Earth within a few degrees, just like an address grid wrapped around the planet. Always read and write LATITUDE FIRST (degrees North or South of the 0° Equator, from 0° to 90°), followed by LONGITUDE SECOND (degrees East or West of the 0° Prime Meridian, from 0° to 180°). Remember: latitude lines run horizontally like ladder rungs measuring north-south position, while longitude lines run vertically from pole to pole measuring east-west position. For example, New Orleans lies near 30°N, 90°W (north of the Equator, west of the Prime Meridian), whereas Sydney, Australia lies near 34°S, 151°E (south of the Equator, east of the Prime Meridian).",
    guided: {
      prompt: "Locate Cairo, Egypt on a world graticule map with 15° grid intervals: Cairo sits right on the 30°N latitude line (north of the Equator) and just past the 30°E longitude line (east of the Prime Meridian), at roughly 30°N, 31°E. Which coordinate pair accurately locates Cairo in proper latitude-first order?",
      choices: [
        "30°N, 31°E",
        "31°E, 30°N",
        "30°S, 31°W",
      ],
      correct: 0,
      hint: "Put latitude (N or S of the Equator) first, then longitude (E or W of the Prime Meridian) second.",
    },
    practice: {
      prompt: "A coordinate table lists three cities: Denver (40°N, 105°W), Lima (12°S, 77°W), and Tokyo (36°N, 140°E). Which city sits in the Southern and Western Hemispheres, just south of the Equator along western South America?",
      choices: [
        "Denver (40°N, 105°W)",
        "Lima (12°S, 77°W)",
        "Tokyo (36°N, 140°E)",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each latitude-and-longitude coordinate pair to the world city and hemisphere check where it plots on a graticule.",
      pairs: [
        ["30°N, 90°W", "New Orleans, USA (Northern & Western Hemispheres)"],
        ["34°S, 151°E", "Sydney, Australia (Southern & Eastern Hemispheres)"],
        ["36°N, 140°E", "Tokyo, Japan (Northern & Eastern Hemispheres)"],
        ["35°S, 58°W", "Buenos Aires, Argentina (Southern & Western Hemispheres)"],
      ],
    },
    check: {
      prompt: "A student wants to plot New Orleans (30°N, 90°W) on a world graticule, but accidentally swaps the two numbers and plots 90°N, 30°W. Where did the student's pin actually land, and why?",
      choices: [
        "In Sydney, Australia, because swapping 30 and 90 moves the location south of the 0° Equator",
        "Still in New Orleans, because latitude and longitude numbers give the exact same point in any order",
        "At the North Pole (90°N), because putting 90° first turns longitude into maximum northern latitude",
      ],
      correct: 2,
    },
    reteach:
      "Plot any coordinate without ever mixing up the two numbers using the 'Elevator First, Hallway Second' rule! First number = Latitude (N or S): ride the elevator UP from 0° Equator for N or DOWN for S, stopping right at your latitude line (or estimating between grid lines like 30° and 45°). Second number = Longitude (E or W): walk sideways along that floor—RIGHT of 0° Prime Meridian for E or LEFT for W—until you meet your longitude line. Double-check both compass letters (N/S and E/W) before dropping your pin!",
    transfer: {
      setting: "tracking a research vessel at sea",
      prompt: "A marine biology ship radios three weekly checkpoints on a 10°-interval Pacific grid: Week 1 at 20°N, 156°W (near Hawaii); Week 2 at 0°, 140°W (crossing the Equator in the central Pacific); Week 3 at 34°S, 151°E (arriving in Sydney Harbor). Which direction did the vessel generally travel from Week 1 to Week 3?",
      choices: [
        "Southwestward—from 20°N across 0° to 34°S, and west past 180° into 151°E",
        "Northeastward—climbing from 20°N toward the North Pole and Greenland across the Arctic",
        "Due east—sailing straight across South America into the South Atlantic Ocean near 0°",
      ],
      correct: 0,
    },
    show: {
      prompt: "Plot three coordinates on a world graticule with 15° intervals: Point A (51°N, 0°), Point B (34°S, 18°E), and Point C (0°, 78°W). Which set correctly identifies the hemisphere location and landmark match for all three?",
      choices: [
        "A: Quito (Northern & Eastern); B: London (Southern & Western); C: Cape Town (Northern & on 0° Meridian)",
        "A: London (Northern, 0° Meridian); B: Cape Town (Southern & Eastern); C: Quito (0° Equator, Western)",
        "A: Cape Town (Southern, 0° Equator); B: Quito (Northern & Eastern); C: London (Southern & Western)",
      ],
      correct: 1,
      rubric: {
        what: "plotting three locations in degrees of latitude and longitude in proper order and verifying hemisphere positions",
        notYet: "Swaps latitude and longitude order, ignores N/S or E/W hemisphere labels, or misses grid intervals by wide margins.",
        partly: "Plots two of three coordinates accurately within the grid interval, needing a cue to verify N/S or E/W hemisphere sides.",
        yes: "Keeps latitude first and longitude second, accurately plots all three coordinates within the supplied grid interval, and checks each point's hemispheres.",
      },
    },
  },

  "aivo.geography.5.weigh-farming-impacts": {
    materials: "irrigation and fertilizer case-study diagrams, benefit-cost-solution tables, and watershed runoff cards",
    teach:
      "Modern farming practices like irrigation and chemical fertilizers help feed billions of people—yet each practice brings real environmental trade-offs that geographers weigh carefully alongside practical solutions. Irrigation delivers steady water to dry valley crops, turning arid fields into abundant orchards and vegetable farms; however, heavy pumping can lower underground aquifers, shrink downstream rivers, and leave salty mineral crusts in soil as open ditch water evaporates. Similarly, nitrogen and phosphorus fertilizers boost grain harvests per acre, yet heavy rain can wash excess nutrients into streams and bays, triggering algae blooms that drain oxygen needed by fish. Farmers reduce these harms through targeted practices like buried drip irrigation, soil-moisture sensors, soil testing before fertilizing, and grassy buffer strips along creeks.",
    guided: {
      prompt: "Read a case study of an arid valley using open flood-ditch irrigation: Crops yield three times more lettuce and melons per acre, yet local well levels dropped 40 feet over twenty years and white salt buildup is reducing yields on lower plots. Which summary accurately weighs a benefit, an environmental cost, and one feasible harm-reduction method?",
      choices: [
        "Benefit: none, since irrigation lowers yields; Cost: dry air; Fix: shut off all valley farm water permanently",
        "Benefit: tripled harvests; Cost: dropping wells and soil salt; Fix: drip lines with soil-moisture sensors",
        "Benefit: salt crusts boost lettuce growth; Cost: drip tubing wastes water; Fix: widen open flood ditches",
      ],
      correct: 1,
      hint: "Pair the documented harvest gain with the groundwater/salt cost, then pick the water-saving farming technique.",
    },
    practice: {
      prompt: "In a Midwest watershed, corn farmers spread heavy doses of nitrogen fertilizer before spring storms. Harvest bushels per acre climbed strongly, yet summer monitoring in the downstream bay recorded massive green algae blooms and low-oxygen zones harming crabs and fish. Which feasible farming practice reduces this off-site water cost while keeping fields productive?",
      choices: [
        "Apply double doses of nitrogen fertilizer right before heavy spring rainstorms so more nutrients soak in",
        "Replace grassy creek banks with smooth concrete channels so stormwater flushes straight into the bay",
        "Test soil to match fertilizer doses, plant winter cover crops, and add grassy buffer strips along creeks",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each irrigation or fertilizer case detail to whether it represents a crop benefit, an environmental cost, or a harm-reduction practice.",
      pairs: [
        ["Steady watering allows arid valley orchards to produce abundant fruit harvests", "Crop production benefit"],
        ["Excess fertilizer runoff triggers oxygen-depleting algae blooms in downstream bays", "Off-site environmental cost"],
        ["Buried drip-irrigation tubing delivers water directly to roots with minimal evaporation", "Harm-reduction practice"],
        ["Vegetated grass-and-tree buffer strips trap nutrient runoff beside farm creeks", "Harm-reduction practice"],
      ],
    },
    check: {
      prompt: "A farm switches from overhead spray sprinklers running at hot midday to low-pressure drip lines guided by soil-moisture sensors. Why does this switch reduce environmental costs without sacrificing crop harvests?",
      choices: [
        "Drip lines feed roots with minimal evaporation, saving groundwater and slowing salt buildup while watering crops",
        "Drip lines spray fine mist high into afternoon winds so extra moisture cools leaves and refills shallow creeks",
        "Soil-moisture sensors replace irrigation water entirely by pulling underground moisture straight into stems",
      ],
      correct: 0,
    },
    reteach:
      "Weigh any farm practice cleanly using a three-column balance chart: Gain (+), Cost (-), and Smart Fix (✓). In Column 1 (Gain), write what the practice adds to food production—more bushels per acre or steady harvests in dry weather. In Column 2 (Cost), trace ONE real side effect on nearby soil, groundwater, or downstream creeks—like shrinking aquifers, salty soil, or nutrient runoff causing algae blooms. In Column 3 (Smart Fix), choose a realistic change farmers actually use—like drip lines, soil testing, cover crops, or creekside buffer strips—that keeps food growing while cutting the harm.",
    transfer: {
      setting: "advising a watershed stewardship council",
      prompt: "A county agricultural report shows hillside berry farms rely on spring fertilizer for high berry yields, yet rain is washing phosphorus down sloped rows into Trout Lake, clouding the water with algae. Council members want a plan that protects both local berry harvests and Trout Lake. Which recommendation balances both goals?",
      choices: [
        "End all berry farming across the county immediately so zero agricultural nutrients can ever reach slopes",
        "Keep harvests while testing soil, timing fertilizer away from storms, and planting grassy slope buffer strips",
        "Apply extra phosphorus along the lake edge so thicker green algae absorbs muddy hillside rainwater",
      ],
      correct: 1,
    },
    show: {
      prompt: "Evaluate an irrigation case on the dry High Plains: Center-pivot groundwater irrigation transformed semi-arid ranchland into major corn and wheat production, yet the underlying Ogallala Aquifer is dropping much faster than rainfall refills it. Which response connects the crop benefit, documented environmental cost, and a feasible harm-reduction strategy?",
      choices: [
        "Benefit: larger cattle herds; Cost: zero aquifer loss because deep wells refill weekly; Fix: run midday sprinklers",
        "Benefit: lower grain harvests; Cost: flooded prairie creeks; Fix: pump extra groundwater onto bare winter pastures",
        "Benefit: high grain yields; Cost: Ogallala Aquifer depletion; Fix: precision drip/sensors and drought-hardy sorghum",
      ],
      correct: 2,
      rubric: {
        what: "weighing crop benefits and environmental costs of irrigation or fertilizer use and proposing a feasible harm-reduction practice",
        notYet: "Lists only benefits or only costs without balancing both, or proposes an unrealistic fix disconnected from the soil or water issue.",
        partly: "Connects a farming practice to a clear crop gain and an environmental cost, needing a cue to select a feasible method that reduces the harm.",
        yes: "Clearly links an irrigation or fertilizer case to a crop production benefit, a documented soil or off-site water cost, and a realistic practice that reduces harm.",
      },
    },
  },
};
