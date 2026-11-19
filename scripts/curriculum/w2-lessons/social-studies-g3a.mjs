/**
 * Wave 2 Grade 3 Social Studies skill lessons — Part A (`social-studies-g3a`).
 *
 * Covers 42 Grade 3 Social Studies skills across personal finance, history, civics,
 * geography in social studies, economics, and C3 inquiry & sources (compiles together
 * with `social-studies-g3b` into `social-studies-g3-lessons-fall-2026`, tutor: Chrono).
 * Every lesson follows the full 7-phase instructional arc with concrete Grade 3
 * scenarios, primary-source and civic case stimuli, unique distractor sets, balanced
 * answer keys, and observable rubrics.
 */

export const lessons = {
  // ─────────────────────────── AIVO CORE GRADE 3 SKILLS (15 skills) ───────────────────────────

  "aivo.social-studies.3.bank-savings-grow": {
    materials: "play-money bills, classroom bank passbook ledgers, simple-interest tokens, and balance tracking strips",
    stimulus:
      "Classroom Bank Passbook — Account #304\nOpening Deposit: $30\nRule: The bank adds $3 simple interest on the opening deposit at the end of each month the money stays in the account.\nMonth 1 Ending Balance: $30 + $3 = $33\nMonth 2 Ending Balance: $33 + $3 = $36",
    teach:
      "Money sitting in a coin jar stays the exact same amount unless you put in more coins, but money kept in a bank savings account grows on its own through interest. Banks do not lock your dollars in an unused drawer; they safely lend pooled savings to families and local businesses who pay the bank to borrow, and the bank shares part of that earnings back with savers as interest. Look at Classroom Bank Passbook #304: an opening deposit of $30 earns $3 in simple interest after Month 1 to reach $33, and another $3 in simple interest after Month 2 to reach $36. Tracking each deposit and each interest addition line by line shows both how the balance climbs and where the extra $6 came from.",
    guided: {
      prompt: "Look at Classroom Bank Passbook #304 with its $30 opening deposit and $3 monthly simple interest. What balance belongs on the Month 2 line, and why is it higher than $30?",
      choices: [
        "$36, because the bank added $3 in simple interest at the end of Month 1 and another $3 at the end of Month 2",
        "$30, because banks return only the exact bills you handed the teller on opening day",
        "$33, because a savings account earns interest only once and stops growing after the first month",
      ],
      correct: 0,
      hint: "Add the $3 simple interest twice to the $30 starting deposit, once for Month 1 and once for Month 2.",
    },
    practice: {
      prompt: "Sam deposits $40 in a play-money savings account that pays $4 in simple interest at the close of each year. Sam makes no withdrawals or extra deposits for two full years. Which record shows Sam's growing balance accurately?",
      choices: [
        "Start $40, Year 1 balance $42, Year 2 balance $44 because interest splits in half each year",
        "Start $40, Year 1 balance $44, Year 2 balance $48 because the bank adds $4 interest twice",
        "Start $40, Year 1 balance $36, Year 2 balance $32 because banks subtract $4 to store bills",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each savings ledger entry or explanation to the bank savings idea it represents.",
      pairs: [
        ["The original $30 placed into Account #304", "Opening deposit"],
        ["The extra $3 added at the end of Month 1", "First simple interest payment"],
        ["Adding a second $3 to bring $33 up to $36", "Second simple interest payment"],
        ["Bank lending pooled deposits and rewarding savers", "Source of the extra money"],
      ],
    },
    check: {
      prompt: "Maya starts a play-money savings ledger with $20 and receives $2 in simple interest twice, ending with $24. Her partner asks where the extra $4 came from since Maya never added new chore money. Which explanation is accurate?",
      choices: [
        "The bank printed brand-new $4 bills solely for students who keep tidy passbooks",
        "A classmate accidentally put $4 into Maya's envelope during math center",
        "The bank paid Maya $4 in interest as a reward for keeping her savings available for the bank to lend",
      ],
      correct: 2,
    },
    reteach:
      "Set out three index cards in a row labeled Start, After Period 1, and After Period 2. Put your play-money starting deposit on the Start card, such as $20. Place one colored interest strip—say $2—next to the stack for Period 1 and write the new sum ($22) in your ledger. For Period 2, add a second matching $2 interest strip on top and record the new balance ($24). Remember that interest is the bank's thank-you payment for letting it use pooled savings for safe loans while keeping your balance ready when you need it.",
    transfer: {
      setting: "at a neighborhood credit union youth desk",
      prompt: "A neighborhood credit union offers a youth savings plan that adds $5 in simple interest every year on a $50 deposit. If Jamal leaves his $50 untouched for two years, what will his statement show?",
      choices: [
        "Year 1 ending total of $55 and Year 2 ending total of $60 from two $5 interest credits",
        "Year 1 ending total of $55 and Year 2 ending total of $55 because youth accounts cap growth at one year",
        "Year 1 ending total of $50 and Year 2 ending total of $55 because banks skip paying interest in Year 1",
      ],
      correct: 0,
    },
    show: {
      prompt: "Leo puts $60 of play money into a savings account that earns $6 in simple interest each period. After two periods with no withdrawals, which statement accurately reports both his final ledger balance and the reason for the growth?",
      choices: [
        "Leo's balance reaches $66 because banks pay interest only once on the full two-period stay",
        "Leo's ledger climbs from $60 to $66 and then to $72 as the bank adds two $6 rewards for holding his deposit",
        "Leo's balance climbs to $72 because the teller matched every $10 bill with an extra $10 gift bill",
      ],
      correct: 1,
      rubric: {
        what: "recording two simple-interest additions to a savings balance and explaining where the interest comes from",
        notYet: "Leaves the balance unchanged at the starting deposit or guesses a total without showing two interest additions or a bank explanation.",
        partly: "Calculates one or both balance steps accurately with a cue, yet describes the extra money as a gift or extra deposit rather than bank interest.",
        yes: "Adds simple interest accurately across two periods, records each growing balance cleanly, and explains in plain words why banks pay savers interest.",
      },
    },
  },

  "aivo.social-studies.3.cause-effect-chain": {
    materials: "three-link paper chain strips, local history photo cards, arrow tiles, and community change storyboards",
    stimulus:
      "Cedar Creek Town Chronicle (1882–1890)\n1882: Workers finish laying iron tracks and open the Cedar Creek Railroad Depot.\n1885: Grain merchants, a hardware store, and a hotel open right along Depot Street to serve arriving trains.\n1890: Families move to Cedar Creek for steady store and depot jobs, doubling the town's population.",
    teach:
      "Historians trace how communities change by linking events in a cause-and-effect chain rather than listing isolated dates. In a three-link chain, Link 1 sparks Link 2, and Link 2 then triggers Link 3—so the middle link works as both an effect of the first event and the cause of the last event. Read the Cedar Creek Town Chronicle: the railroad depot arrives first (Link 1), which brings travelers and freight so merchants open a hardware store, grain mill, and hotel (Link 2), and those new shops create jobs that attract more families so the town doubles in size (Link 3). If you swapped Link 2 and Link 3, the story would lose its logical bridge.",
    guided: {
      prompt: "Using the Cedar Creek Town Chronicle, why does 'businesses open along Depot Street' belong strictly in the middle link between 'railroad arrives' and 'town grows'?",
      choices: [
        "Because families had to double the town's size before workers could build any iron railroad tracks",
        "Because train traffic caused new shops to open, and those shops then created jobs that drew more families to settle",
        "Because every history timeline must place store openings in the middle regardless of the dates",
      ],
      correct: 1,
      hint: "Notice how the middle event is caused by the railroad arriving and then causes more families to move in.",
    },
    practice: {
      prompt: "A river town built a sturdy stone bridge in 1912 to replace a slow rowboat ferry. Soon, nearby dairy farmers began hauling fresh milk trucks into town every morning, and three years later a creamery factory opened to bottle cheese and butter for the region. Which three-link chain orders these events accurately?",
      choices: [
        "Creamery factory opens -> Stone bridge is built -> Farmers haul milk trucks across the river",
        "Farmers haul milk trucks across the river -> Creamery factory opens -> Stone bridge is built",
        "Stone bridge is built -> Farmers haul milk trucks daily -> Creamery factory opens to process the milk",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each event from a coastal harbor's growth to its role in a three-link cause-and-effect chain.",
      pairs: [
        ["Engineers build a stone breakwater to calm harbor waves", "Link 1: Initial cause"],
        ["Cargo ships and fishing boats dock safely all year", "Link 2: Middle bridge (effect then cause)"],
        ["Boatyards and fish markets hire dozens of local workers", "Link 3: Later community effect"],
        ["Explaining how calm docks made boatyard jobs possible", "Reason the middle link connects both ends"],
      ],
    },
    check: {
      prompt: "Elena lays out three cards for Maple Ridge: Card A 'A new highway exit opens near Maple Ridge', Card B 'The town builds a second elementary school for growing neighborhoods', Card C 'Warehouse and cafe employers open near the exit and hire workers'. Which card belongs in the middle link?",
      choices: [
        "Card C, because the highway exit drew new employers, and those jobs brought families who needed a second school",
        "Card B, because opening a second school caused engineers to pour a highway exit",
        "Card A, because highway exits always happen after neighborhoods have already doubled",
      ],
      correct: 0,
    },
    reteach:
      "Lay three blank paper strips left to right and draw two arrows pointing rightward between them: [Link 1] -> [Link 2] -> [Link 3]. Read your chain aloud using the test word 'SO': 'First [Link 1] happened, SO [Link 2] happened, SO [Link 3] happened.' If a link sounds backward when you say 'SO', slide the middle card into a different slot and test the sentence again. Remember that the middle link always answers two questions: what made it happen (Link 1), and what did it make happen next (Link 3)?",
    transfer: {
      setting: "at a neighborhood park renovation exhibit",
      prompt: "A city exhibit shows three photos of Oakside Park: Photo 1 shows volunteers repairing muddy flooded trails with gravel paths, Photo 2 shows neighborhood families and cyclists visiting the dry trails daily, and Photo 3 shows a local bike-repair cart opening by the park entrance. Why must Photo 2 sit in the middle of the exhibit?",
      choices: [
        "The bike-repair cart caused the park trails to flood before volunteers spread gravel",
        "Repaired trails were only opened after the bike-repair cart sold helmets to cyclists",
        "Dry gravel trails invited daily riders to visit, and steady riders gave the bike-repair cart enough customers to open",
      ],
      correct: 2,
    },
    show: {
      prompt: "In 1924, engineers finished an irrigation canal bringing mountain water to Dry Valley. Farmers switched from dry grazing to planting peach orchards, and packing sheds soon opened along the road to crate fruit for nearby cities. Which statement best constructs and explains this three-link chain?",
      choices: [
        "Canal brings water -> peach orchards grow -> fruit packing sheds open; orchards belong in the middle because water made them possible and their harvest created work for packing sheds",
        "Packing sheds open -> canal brings water -> peach orchards grow; the canal belongs in the middle because boxes attract rainfall",
        "Peach orchards grow -> packing sheds open -> canal brings water; packing sheds belong in the middle because fruit crates guide river water",
      ],
      correct: 0,
      rubric: {
        what: "ordering a three-link community cause-and-effect chain and explaining the middle link's bridge role",
        notYet: "Places community events out of causal order or lists them as unrelated facts without explaining how one triggered the next.",
        partly: "Orders all three events accurately in sequence, needing a prompt to explain why the middle link acts as both an effect and a cause.",
        yes: "Builds an accurate three-link cause-and-effect chain and clearly explains how the middle event follows from Link 1 and produces Link 3.",
      },
    },
  },

  "aivo.social-studies.3.community-change-timeline": {
    materials: "horizontal timeline strips, four historical milestone cards, date markers, and before-and-after comparison charts",
    stimulus:
      "Pinehaven Community Milestones (Unordered Card Deck)\n• 1965: Interstate highway opens; three new neighborhoods and a public library are built.\n• 1848: First families build wooden cabins and a gristmill beside Pine Creek.\n• Today: Solar buses serve 28,000 residents and historic mill walls frame a riverfront park.\n• 1894: Brick railroad station connects Pinehaven farms to regional city markets.",
    teach:
      "A community timeline arranges big turning points from earliest to most recent so we can see how everyday life transformed over decades. Start by reading the year or era clues on each card and placing them left to right from founding to today. On Pinehaven's timeline, the founding cabins and gristmill come first (1848), followed by the brick railroad station (1894), then the highway and big neighborhood growth (1965), and finally today's solar-bus community. Once the turning points sit in order, pick one milestone and compare daily life before and after it—for instance, before the 1894 railroad, farmers hauled wagons slowly over dirt roads, whereas afterward they shipped crates by train to distant city markets.",
    guided: {
      prompt: "Arrange the four Pinehaven Community Milestones from earliest on the left to most recent on the right. Which sequence places all four turning points accurately?",
      choices: [
        "1894 railroad station -> 1848 cabins and gristmill -> 1965 highway growth -> Today's riverfront park",
        "1848 cabins and gristmill -> 1965 highway growth -> 1894 railroad station -> Today's riverfront park",
        "1848 cabins and gristmill -> 1894 railroad station -> 1965 highway growth -> Today's riverfront park",
      ],
      correct: 2,
      hint: "Compare the four years from smallest number (1848) to largest number, ending with Today.",
    },
    practice: {
      prompt: "Look at the 1894 brick railroad station on Pinehaven's timeline. Which statement accurately describes one way everyday life in Pinehaven differed before and after that turning point?",
      choices: [
        "Before 1894 farmers carried crops only to nearby neighbors by wagon, whereas afterward they could send harvests by train to city markets",
        "Before 1894 residents commuted on solar buses, whereas afterward everyone switched back to wooden gristmills",
        "Before 1894 Pinehaven already had 28,000 residents, whereas afterward all the new neighborhoods closed down",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each milestone from Riverbend's history to its proper era label on a four-stage community timeline.",
      pairs: [
        ["1835: Settlers open a trading post at the river fork", "1. Founding"],
        ["1889: Steel streetcar bridge links both riverbanks", "2. New road or rail"],
        ["1958: Two factories attract 4,000 new families and three schools", "3. Big growth"],
        ["Present day: Renovated brick mills house a science museum and apartments", "4. Today"],
      ],
    },
    check: {
      prompt: "A class timeline for Harborview lists: 1820 Founding fishing pier -> 1878 Coastal rail line opens -> 1952 Deep-water container port brings rapid growth -> Today's public boardwalk and ferries. A student says life before and after 1952 stayed completely identical. Which counterexample uses timeline evidence?",
      choices: [
        "In 1820 the coastal rail line had not been replaced by horse wagons yet",
        "Before 1952 Harborview was a small fishing and rail town, while the new container port brought large shipping crews and new housing blocks",
        "Today's public boardwalk proves Harborview was founded after 1952",
      ],
      correct: 1,
    },
    reteach:
      "Draw a straight horizontal line across your desk and write 'Earliest' on the left arrow and 'Today' on the right arrow. First find the founding card—the smallest year when the community began—and tape it on the far left. Next find 'Today' and tape it on the far right. Now compare the two middle cards: the new road or rail line usually came before the major population boom that followed it. Finally, put a finger on one card and say: 'Before this year, people ___; after this year, people ___.'",
    transfer: {
      setting: "at a county historical society display",
      prompt: "Curators are mounting four plaques for Oakton: Plaque W (1972: four-lane bypass brings shopping plazas and 10,000 new residents), Plaque X (1856: founders build a sawmill and schoolhouse), Plaque Y (Today: residents ride electric commuter rail past restored barns), Plaque Z (1903: gravel county highway replaces muddy wagon tracks). Which left-to-right wall order is correct?",
      choices: [
        "Plaque X (1856) -> Plaque W (1972) -> Plaque Z (1903) -> Plaque Y (Today)",
        "Plaque X (1856) -> Plaque Z (1903) -> Plaque W (1972) -> Plaque Y (Today)",
        "Plaque Z (1903) -> Plaque X (1856) -> Plaque W (1972) -> Plaque Y (Today)",
      ],
      correct: 1,
    },
    show: {
      prompt: "Meadowbrook's timeline shows: 1860 Founding farm village -> 1908 Interurban trolley line -> 1962 Suburbs and community hospital built -> Today's bike-trail greenbelt. Which response both confirms the order and explains a real before-and-after difference?",
      choices: [
        "The trolley line belongs before founding because passengers needed rides to choose farm lots",
        "The four events go backward from 1962 to 1860, proving residents stopped needing hospitals after bike trails opened",
        "The sequence runs 1860 to 1908 to 1962 to Today, and after 1908 residents could ride the trolley to jobs instead of walking or using horse carts",
      ],
      correct: 2,
      rubric: {
        what: "placing four community turning points in chronological order and describing a before-and-after change",
        notYet: "Places turning points out of date order or omits any comparison between daily life before and after a milestone.",
        partly: "Orders all four timeline milestones accurately from founding to today, needing a cue to contrast life before and after one turning point.",
        yes: "Orders all four community milestones chronologically on a timeline and clearly describes a concrete way daily life differed before and after one event.",
      },
    },
  },

  "aivo.social-studies.3.community-decisions": {
    materials: "civic decision method cards (Vote, Town Meeting, City Council), classroom ballot slips, and local meeting agendas",
    stimulus:
      "Three Ways Willow Creek Makes Shared Choices\n• Classroom Ballot Vote: Every third grader marks one secret paper slip to pick the Friday read-aloud book; the book with the most votes wins.\n• Open Town Meeting: Neighbors gather at the civic hall, take turns speaking at the microphone about new park benches, and raise hands to approve the plan.\n• City Council Session: Five elected council members hear residents during public comment, discuss costs, and vote on the city's bus-route budget.",
    teach:
      "When hundreds or even twenty people share a space, one person cannot simply decide everything for everyone else—communities use shared decision-making methods so voices are heard and choices feel legitimate. Three common methods are a direct vote, an open town meeting, and an elected council. In a classroom ballot vote, every student casts one equal vote and the majority wins. In a town meeting, residents discuss an idea face to face before raising hands together. In a city council session, citizens elect representatives who listen to public comment and vote on detailed local laws and budgets.",
    guided: {
      prompt: "According to the Willow Creek chart, who has a direct voice and how is the final choice settled during a City Council Session?",
      choices: [
        "Residents share ideas during public comment, and the five elected council members vote to settle the final budget",
        "Only the bus drivers meet secretly and draw a route out of a cardboard box",
        "Every single resident in the entire state mails in a secret ballot for each city bus stop",
      ],
      correct: 0,
      hint: "Look closely at the third bullet on the Willow Creek chart to see both who speaks and who casts the deciding vote.",
    },
    practice: {
      prompt: "At Lincoln Elementary, Room 14 wants to choose a name for its class turtle. Every student gets one ballot slip to circle either 'Shelly', 'Pebble', or 'Moss', and the teacher tallies the slips on the board so the highest count wins. Which method is Room 14 using, and who got a say?",
      choices: [
        "An elected council where only two captains chose the turtle's name privately",
        "A classroom majority vote where every student in Room 14 cast one equal ballot",
        "A town meeting where parents from outside the school voted by raising hands",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each local decision example to the community decision-making method it demonstrates.",
      pairs: [
        ["Every student marks a paper ballot to pick the field-day theme", "Direct vote"],
        ["Neighbors debate playground hours at the hall and raise hands together", "Town meeting"],
        ["Seven elected city officials hold public comment and pass a bike-lane plan", "City council decision"],
        ["All residents speak at the mic before voting directly on tree planting", "Town meeting"],
      ],
    },
    check: {
      prompt: "A small Vermont village holds an annual town meeting in the school gym to decide whether to buy a new fire truck. After residents ask questions about cost and safety, everyone eligible raises a voting card and a majority approves the purchase. Why does this count as a town meeting rather than a council vote?",
      choices: [
        "Because only one mayor spoke and no neighbors were allowed to attend",
        "Because the fire chief signed the purchase order without holding any vote",
        "Because residents themselves debated the proposal face to face and cast the deciding vote directly",
      ],
      correct: 2,
    },
    reteach:
      "When you read any community decision story, ask two quick check questions: 'Who got to share their voice?' and 'Who cast the final deciding vote?' If everyone in the group marks a ballot and the highest total wins, call it a direct vote. If neighbors gather in one room to talk back and forth and then vote together on the spot, call it a town meeting. If voters picked a smaller group of officials earlier—like a city council or school board—to listen to neighbors and cast the final vote for everyone, call it a council decision.",
    transfer: {
      setting: "at a neighborhood library branch",
      prompt: "The Oakdale City Council holds an evening meeting about extending Saturday library hours. Twelve third graders and parents speak at the microphone in favor of staying open until 5:00 p.m., and then the council members vote 6 to 1 to approve the funding. Who participated and how was the decision finalized?",
      choices: [
        "Community members shared input during public comment, and the elected council finalized the plan by a 6-to-1 vote",
        "The twelve speakers counted their own raised hands and immediately changed the library's city budget",
        "Library visitors took a secret ballot in the parking lot without informing any city leaders",
      ],
      correct: 0,
    },
    show: {
      prompt: "Your school's student council has one elected representative from each classroom. After collecting suggestions from classmates about adding a recess buddy bench, the representatives discuss costs and vote 14 to 2 to buy the bench. Which description accurately names the method, who had a say, and how the choice was made?",
      choices: [
        "It was a secret all-school ballot where every single student voted directly without representatives",
        "It was a representative council decision where classmates gave suggestions to their elected reps, who then voted 14 to 2",
        "It was a single-leader order because the principal picked the bench before students shared ideas",
      ],
      correct: 1,
      rubric: {
        what: "describing a community decision method and identifying who had a voice and how the final choice was settled",
        notYet: "Names a decision outcome without identifying the method (vote, town meeting, or council) or explaining who participated.",
        partly: "Identifies the decision-making method accurately, needing a cue to specify both who got a say and how the final vote was decided.",
        yes: "Clearly describes a vote, town meeting, or council example and accurately explains both who had a say and how the final choice was made.",
      },
    },
  },

  "aivo.social-studies.3.continents-oceans-locate": {
    materials: "unlabeled world outline map, laminated continent and ocean name tiles, mystery pin markers, and compass rose card",
    stimulus:
      "World Map Reference Grid (Compass Anchors)\n• Western Hemisphere: North America (north) and South America (south), bordered by the Pacific Ocean on the west and the Atlantic Ocean on the east.\n• Eastern Hemisphere: Europe (northwest), Africa (south of Europe), Asia (largest landmass to the east), and Australia (southeast island continent); Indian Ocean lies south of Asia and east of Africa.\n• Polar Caps: Arctic Ocean surrounds the North Pole; Antarctica covers the South Pole, ringed by the Southern Ocean.",
    teach:
      "Geographers divide Earth's surface into seven continents and five oceans so anyone can pinpoint a location even on a blank world map. Start with landmarks you recognize by shape and compass position: North America and South America stretch north-to-south in the west, separated from Europe and Africa by the Atlantic Ocean. To the east of Europe sits huge Asia, with Australia tucked southeast and the Indian Ocean nestled between Africa, Asia, and Australia. The vast Pacific Ocean spans the far west of the Americas all the way to eastern Asia, while the Arctic Ocean caps the far north and Antarctica sits at the far south surrounded by the Southern Ocean.",
    guided: {
      prompt: "A mystery pin is placed on the large landmass directly south of Europe, with the Atlantic Ocean on its west coast and the Indian Ocean on its east coast. Which continent is marked, and which ocean borders its eastern shore?",
      choices: [
        "South America, bordered on its eastern shore by the Pacific Ocean",
        "Africa, bordered on its eastern shore by the Indian Ocean",
        "Australia, bordered on its eastern shore by the Arctic Ocean",
      ],
      correct: 1,
      hint: "Check the Eastern Hemisphere anchor: find the continent south of Europe and look toward its eastern coast.",
    },
    practice: {
      prompt: "On an unlabeled world map, a red star marks the icy landmass at the very bottom surrounding the South Pole. Which continent and nearest ocean match that star?",
      choices: [
        "Europe and the Atlantic Ocean",
        "North America and the Arctic Ocean",
        "Antarctica and the Southern Ocean",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each unlabeled world-map clue to the exact continent or ocean it identifies.",
      pairs: [
        ["Largest landmass on Earth, extending east from Europe to the Pacific", "Asia"],
        ["Ocean stretching between North/South America and Europe/Africa", "Atlantic Ocean"],
        ["Island continent located southeast of Asia between the Indian and Pacific", "Australia"],
        ["Cold ocean surrounding the North Pole north of Canada and Russia", "Arctic Ocean"],
      ],
    },
    check: {
      prompt: "A shipping route leaves the west coast of South America and sails straight westward across the widest ocean on Earth toward Japan in eastern Asia. Which ocean is the ship crossing?",
      choices: [
        "The Pacific Ocean",
        "The Indian Ocean",
        "The Atlantic Ocean",
      ],
      correct: 0,
    },
    reteach:
      "Point across a blank world map in three quick sweeps. Sweep 1 (West): trace North America on top and South America below, with the Pacific Ocean on the left edge and the Atlantic Ocean in the middle gap. Sweep 2 (East): touch Europe on top left, Africa right under it, giant Asia stretching across the top right, Australia down in the bottom right, and the triangle-shaped Indian Ocean tucked between Africa, Asia, and Australia. Sweep 3 (Poles): tap the Arctic Ocean at the very top and Antarctica ringed by the Southern Ocean at the very bottom. Count aloud to check: seven continents, five oceans.",
    transfer: {
      setting: "planning a museum globe exhibit",
      prompt: "A curator puts a blue flag on the eastern coast of South America where cargo ships depart toward western Africa. Which continent holds the flag, and which ocean lies right off that coast?",
      choices: [
        "North America, right beside the Indian Ocean",
        "Asia, right beside the Southern Ocean",
        "South America, right beside the Atlantic Ocean",
      ],
      correct: 2,
    },
    show: {
      prompt: "A mystery pin sits on the northwest coast of Australia, facing the warm ocean that lies south of India and east of Africa. Which continent and nearest ocean identify that pin accurately?",
      choices: [
        "Australia, with the Indian Ocean right off its northwest coast",
        "Europe, with the Arctic Ocean right off its northwest coast",
        "Africa, with the Pacific Ocean right off its northwest coast",
      ],
      correct: 0,
      rubric: {
        what: "locating the seven continents and five oceans on an unlabeled map and naming a mystery point's continent and nearest ocean",
        notYet: "Confuses continents with oceans or places mystery pins in an unrelated hemisphere without using compass landmarks.",
        partly: "Identifies either the continent or the nearest ocean for a mystery point accurately, needing a cue to verify the paired landmass or ocean.",
        yes: "Accurately locates all seven continents and five oceans on an unlabeled world map and names both the continent and nearest ocean for any marked mystery point.",
      },
    },
  },

  "aivo.social-studies.3.environment-use-compare": {
    materials: "two-community photo pairs (farming valley and fishing port), land-use Venn diagram, and physical-feature cards",
    stimulus:
      "Two Towns Side by Side\n• Sunridge Valley: Flat riverside floor with deep dark topsoil, mild spring rain, and a long warm growing season. Most land holds cornfields, apple orchards, and dairy pastures.\n• Cape Gull Port: Steep rocky headland jutting into a deep sheltered ocean bay with cold nutrient-rich currents. Most shoreline holds boat piers, lobster-trap sheds, and seafood packing docks.",
    teach:
      "Communities shape how they use land and water around what nature gives them. Compare Sunridge Valley and Cape Gull Port side by side: Sunridge sits on flat, fertile soil with steady warm weather, so residents plant wide rows of crops and orchards. Cape Gull sits on thin rocky hills beside a deep sheltered bay teeming with fish and shellfish, so residents build wharves, mend nets, and run fishing boats instead of plowing fields. Naming both what each community does and the exact physical feature behind that choice shows how geography guides human work.",
    guided: {
      prompt: "Using the Two Towns Side by Side profiles, why does Cape Gull Port focus on piers and fishing boats instead of wide cornfields like Sunridge Valley?",
      choices: [
        "Cape Gull residents dislike eating fresh apples or dairy products",
        "Sunridge Valley sits closer to deep cold ocean waves than Cape Gull does",
        "Cape Gull has thin rocky slopes and a deep sheltered bay rich in sea life, whereas Sunridge has flat fertile topsoil",
      ],
      correct: 2,
      hint: "Compare each town's land and water features—flat deep soil versus rocky cliffs and a deep bay.",
    },
    practice: {
      prompt: "Cedar Basin lies in a wide flat plain with soft rich soil and a gentle meandering creek, while Timber Peak sits high on steep pine-covered mountains with heavy winter snow. Which comparison connects each community's land use to its physical environment?",
      choices: [
        "Cedar Basin farms grain across its level topsoil, whereas Timber Peak harvests timber and hosts winter ski trails on its snowy forested slopes",
        "Cedar Basin builds alpine ski lifts across flat creeks, whereas Timber Peak plants wide soybean fields on rocky cliffs",
        "Both towns use their land in the exact same way because climate and slope never change local jobs",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each land or water activity to the physical environment that best supports it.",
      pairs: [
        ["Planting rows of wheat and sweet corn", "Flat valley with deep fertile soil"],
        ["Building boat docks and cold-storage fish sheds", "Deep sheltered coastal harbor"],
        ["Cutting cedar logs and operating a sawmill", "Steep forested mountain slopes"],
        ["Grazing hardy sheep on sparse grasses", "Dry, rocky upland plateau"],
      ],
    },
    check: {
      prompt: "During a class comparison, Marcus writes: 'Sunridge Valley grows orchards and Cape Gull Port catches lobster.' His teacher asks him to add the geographic reason behind the difference. Which sentence completes Marcus's comparison best?",
      choices: [
        "Both communities simply picked their favorite jobs out of a hat when the towns were founded",
        "Sunridge Valley's flat fertile soil and warm season support fruit trees, while Cape Gull's rocky shoreline and deep bay suit fishing boats",
        "Cape Gull Port has deeper dark topsoil than Sunridge Valley, so farmers moved to the rocky cliffs",
      ],
      correct: 1,
    },
    reteach:
      "Fold a sheet of paper in half to make two columns: Community 1 (Farming Valley) and Community 2 (Fishing Port). On Row 1 write 'What nature gives': flat fertile soil and rain on the left; rocky shore and deep bay water on the right. On Row 2 write 'How people use it': plowing fields and orchards on the left; building docks and fishing on the right. Draw a line straight down from Row 1 to Row 2 in each column so your explanation always ties the job directly to the land or water.",
    transfer: {
      setting: "at a state fair geography booth",
      prompt: "Two county booths sit next to each other at the state fair. Meadow County showcases strawberries and pumpkin farms, while Bayview County displays oyster farming cages and charter fishing boats. What environmental difference best explains these two displays?",
      choices: [
        "Bayview County receives more sunshine than Meadow County, making oyster cages grow on dry hills",
        "Meadow County has wide level cropland suited to berries and pumpkins, whereas Bayview County borders tidal saltwater bays ideal for shellfish and fishing",
        "Meadow County banned boats on all ponds, forcing every family to plant pumpkins on rocky beaches",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare Riverplain (flat alluvial soil, warm summers, fresh irrigation canal) and Rocky Cove (steep granite shore, deep ocean inlet, foggy cool summers). Which statement accurately contrasts their land use and gives an environment-based reason?",
      choices: [
        "Riverplain builds deep-sea trawler piers on its irrigation canal because granite cliffs block tractors",
        "Both towns rely mainly on orchard farming because ocean fog helps grain ripen quickly",
        "Riverplain uses its flat fertile soil and canal water for vegetable farms, while Rocky Cove uses its deep ocean inlet for fishing docks because steep granite slopes cannot be easily plowed",
      ],
      correct: 2,
      rubric: {
        what: "comparing how two communities use their land or water and naming an environment-based reason for the difference",
        notYet: "Describes only one community or states a difference without linking it to soil, landforms, water, or climate.",
        partly: "Accurately names how each community uses its land or water, needing a cue to connect the contrast to physical environment features.",
        yes: "Clearly contrasts how both communities use land or water and gives a concrete reason grounded in each place's physical environment.",
      },
    },
  },

  "aivo.social-studies.3.first-budget": {
    materials: "monthly budget pie-and-bar sheet, three labeled jars (Spend, Save, Share), play-money dollar bills, and surprise-expense cards",
    stimulus:
      "Tessa's Monthly Pretend Allowance Budget ($20 Total)\n• Spending (school book fair, snacks): $10\n• Saving (toward a $36 soccer ball): $6\n• Sharing (animal shelter food drive): $4\nCheck Total: $10 + $6 + $4 = $20 (Balanced!)",
    teach:
      "A budget is a simple plan that gives every dollar of your allowance a job before you spend it. Third graders often organize a monthly budget into three buckets: Spending for small things now, Saving for a bigger goal later, and Sharing to help a neighbor or cause. Look at Tessa's $20 budget: $10 for Spending + $6 for Saving + $4 for Sharing adds up to exactly $20—not a dollar over. Even better, a real budget stays flexible: if an unexpected $3 expense pops up, such as replacing a lost library book cover, you adjust one category down by $3 so your whole plan still totals $20.",
    guided: {
      prompt: "Check Tessa's $20 monthly allowance plan. If a classmate tries to make a different balanced $20 budget across Spending, Saving, and Sharing, which split totals $20 accurately?",
      choices: [
        "Spending $9, Saving $7, and Sharing $4 because 9 + 7 + 4 equals $20",
        "Spending $12, Saving $6, and Sharing $5 because every jar has at least $5",
        "Spending $8, Saving $5, and Sharing $4 because leaving $3 uncounted prevents mistakes",
      ],
      correct: 0,
      hint: "Add all three dollar amounts together to confirm the sum equals exactly $20.",
    },
    practice: {
      prompt: "Noah budgets his $24 monthly allowance as Spending $11, Saving $8, and Sharing $5 ($11 + $8 + $5 = $24). Halfway through the month, his bike tire gets a flat and needs a $4 patch kit. How can Noah adjust his budget to pay for the $4 patch kit while keeping his total at $24?",
      choices: [
        "Keep Spending at $11, Saving at $8, and Sharing at $5 and simply add $4 on top for a $28 total",
        "Lower Spending from $11 to $7 to cover the $4 patch kit, keeping Saving at $8 and Sharing at $5 ($7 + $4 + $8 + $5 = $24)",
        "Cut Saving to $0 and put all $8 toward the $4 patch kit while leaving $4 unaccounted for",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each allowance choice to the monthly budget category it belongs in.",
      pairs: [
        ["Buying a $5 pack of colored gel pens at the school store", "Spending"],
        ["Setting aside $7 each month toward a new skateboard", "Saving"],
        ["Donating $3 to buy canned soup for the community pantry", "Sharing"],
        ["Trimming $4 from movie snacks to cover a broken recorder", "Rebalancing after a surprise expense"],
      ],
    },
    check: {
      prompt: "Elena receives an $18 monthly pretend allowance and writes down Spending $9, Saving $7, and Sharing $4. Before she uses the plan, she adds the numbers and gets $20. What should Elena change to balance her $18 budget?",
      choices: [
        "Pretend her allowance is $20 even though she only receives $18",
        "Erase the Sharing category completely so she ends up with $16",
        "Reduce one category by $2—such as changing Spending from $9 to $7—so $7 + $7 + $4 equals $18",
      ],
      correct: 2,
    },
    reteach:
      "Count out your exact monthly allowance in play-money $1 bills first—say 20 ones—so you can see every single dollar. Deal those 20 bills into three cups labeled Spend, Save, and Share until zero bills remain in your hand, then write each cup's count on paper and add them back up to check the total equals $20. When a surprise expense card arrives, pull that exact number of $1 bills out of one cup (usually Spend) and place them on the surprise card. Because no bills left the table, your budget stays balanced.",
    transfer: {
      setting: "planning a school garden club budget",
      prompt: "The third-grade garden club has a $30 monthly budget split into $14 for supplies (spending), $10 for next spring's greenhouse fund (saving), and $6 for neighbor flower bouquets (sharing). Suddenly a $5 watering wand cracks and must be replaced. Which adjustment keeps the club balanced at $30?",
      choices: [
        "Trim supplies from $14 to $9 to pay the $5 wand cost, keeping $10 in saving and $6 in sharing ($9 + $5 + $10 + $6 = $30)",
        "Spend $14 on supplies, $10 on saving, $6 on sharing, and $5 on the wand for a $35 total",
        "Reduce both saving and sharing to $0 so the club can spend $25 on extra wands",
      ],
      correct: 0,
    },
    show: {
      prompt: "Devon splits his $25 monthly allowance into Spending $12, Saving $8, and Sharing $5. When an unexpected $3 school art-apron fee comes up, which revised plan keeps every dollar accounted for at $25?",
      choices: [
        "Spending $12, Saving $8, Sharing $5, and Apron Fee $3 totaling $28",
        "Spending $9, Apron Fee $3, Saving $8, and Sharing $5 totaling $25",
        "Spending $12, Apron Fee $3, Saving $4, and Sharing $3 totaling $22",
      ],
      correct: 1,
      rubric: {
        what: "building a balanced three-category monthly budget and rebalancing it after a surprise expense",
        notYet: "Creates category amounts that exceed or fall short of the monthly allowance or adds a surprise cost without reducing another bucket.",
        partly: "Builds an accurate initial three-part budget totaling the allowance, needing a cue to subtract a surprise expense from an existing category.",
        yes: "Allocates the full allowance cleanly across spending, saving, and sharing and adjusts one category accurately to absorb a surprise cost without breaking the total.",
      },
    },
  },

  "aivo.social-studies.3.indigenous-nation-change": {
    materials: "nation-specific heritage fact cards (Wampanoag, Haudenosaunee, Pueblo, Ojibwe), museum source citations, and Then-and-After comparison mats",
    stimulus:
      "Nation Spotlight: The Wampanoag Nation (Coastal Massachusetts & Rhode Island)\nSource: Mashpee Wampanoag Museum & Plimoth Patuxet Indigenous Historians\n• Before European Contact (1500s): Families lived in seasonal domed bark homes called wetus, planted corn, beans, and squash together ('Three Sisters'), harvested herring and clams from the coast, and traded wampum beads and furs along woodland trails.\n• After European Contact (1600s): Wampanoag families traded furs for metal kettles and woven cloth, while newly introduced European illnesses and expanding colonial towns caused painful losses of people and traditional planting lands.",
    teach:
      "Long before Europeans ever crossed the Atlantic, hundreds of distinct Indigenous nations lived across North America, each with its own language, homes, foods, and trade networks shaped by its home region. Rather than treating all Native peoples as one group, historians study one specific nation using museum and tribal sources. Look at the Wampanoag spotlight from the Mashpee Wampanoag Museum: before European contact, families built snug bark-covered wetus, farmed corn, beans, and squash, and fished coastal bays. After English colonists arrived in the 1600s, Wampanoag daily life changed—families adopted metal pots through trade, yet also faced devastating imported illnesses and shrinking access to coastal homelands. Always name both the nation and the source behind your facts.",
    guided: {
      prompt: "Using the Mashpee Wampanoag Museum spotlight, which statement accurately describes Wampanoag daily life before European contact?",
      choices: [
        "Wampanoag families lived in stone castles and mined silver coins for English kings",
        "Wampanoag families lived in seasonal bark wetus, grew corn, beans, and squash, and harvested coastal fish and clams",
        "Wampanoag families traveled across the Great Plains herding cattle brought from Spain",
      ],
      correct: 1,
      hint: "Look at the 'Before European Contact (1500s)' bullet in the Wampanoag spotlight.",
    },
    practice: {
      prompt: "Based on the same Mashpee Wampanoag Museum source, what is one documented change for the Wampanoag Nation after European contact in the 1600s?",
      choices: [
        "Wampanoag families stopped living near the Atlantic coast before any ships ever arrived",
        "Wampanoag artisans began making wampum beads only after 1900",
        "Wampanoag people traded for metal kettles and woven cloth while also facing new European illnesses and lost planting lands",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each nation-specific detail from tribal museum sources to either life before European contact or a documented change after contact.",
      pairs: [
        ["Haudenosaunee families living in bark longhouses and farming Three Sisters (Ganondagan Site)", "Daily life before European contact"],
        ["Pueblo builders crafting multistory adobe homes and irrigating desert cornfields (Indian Pueblo Cultural Center)", "Daily life before European contact"],
        ["Ojibwe trappers trading beaver pelts for iron axes and copper kettles (Mille Lacs Indian Museum)", "Change after European contact"],
        ["Wampanoag communities losing traditional coastal planting grounds as colonial towns expanded (Mashpee Wampanoag Museum)", "Change after European contact"],
      ],
    },
    check: {
      prompt: "A student writes a report about the Haudenosaunee (Iroquois) Confederacy using the Ganondagan State Historic Site guide. Which sentence correctly cites a specific nation, source, and post-contact change?",
      choices: [
        "According to the Ganondagan Historic Site, Haudenosaunee villagers lived in bark longhouses before contact and later traded furs with Dutch and French posts for iron tools and cloth",
        "A cartoon movie said all Native Americans everywhere lived in teepees and never changed after 1600",
        "According to my guess, the Haudenosaunee nation built brick factories right beside the Pacific Ocean in 1500",
      ],
      correct: 0,
    },
    reteach:
      "When studying an Indigenous nation of your region, keep a three-box source card in front of you. Box 1 holds the exact Nation Name and Source (for example, 'Ojibwe Nation — Mille Lacs Indian Museum'). Box 2 records concrete Before-Contact details: homes (birchbark wigwams), food (wild rice, maple sugar, lake fish), and work or trade. Box 3 records one clear After-Contact change documented by that same source (such as iron kettles entering the fur trade or treaties changing where families could hunt and harvest). Naming the exact nation and source keeps your history respectful and accurate.",
    transfer: {
      setting: "at a regional heritage museum exhibit",
      prompt: "At the Indian Pueblo Cultural Center exhibit, a panel explains that before Spanish arrival in the 1500s, Pueblo farmers irrigated maize and beans near multistory adobe villages and wove cotton cloth. After Spanish colonists arrived, Pueblo communities incorporated sheep's wool and wheat while resisting rules that restricted Pueblo religious dances. Which summary reports this accurately?",
      choices: [
        "The exhibit claims Pueblo peoples moved away from adobe homes before Spanish ships reached North America",
        "The exhibit states Pueblo life never involved farming until after 1950",
        "According to the Indian Pueblo Cultural Center, Pueblo families farmed maize in adobe villages before contact and later added sheep's wool and wheat while defending their traditions after Spanish arrival",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this summary from the Mille Lacs Indian Museum: 'Before European arrival, Ojibwe families around the Great Lakes harvested wild rice by canoe, tapped maple trees, lived in birchbark lodges, and traded copper and furs with neighboring nations. After French traders arrived in the 1600s, Ojibwe communities traded beaver pelts for brass kettles and iron needles while later treaties shrank their hunting territories.' Which student answer best meets both history goals?",
      choices: [
        "Using the Mille Lacs Indian Museum, Ojibwe families harvested wild rice and lived in birchbark lodges before contact, and after contact traded furs for iron tools while facing shrinking lands under treaties",
        "Every Indigenous nation across America lived in birchbark lodges and stopped trading completely after 1600",
        "The Ojibwe people lived on the desert coast and learned how to paddle canoes from French traders",
      ],
      correct: 0,
      rubric: {
        what: "describing pre-contact daily life of a specific Indigenous nation and naming one post-contact change with its source",
        notYet: "Generalizes about Indigenous peoples as one undifferentiated group or omits either pre-contact details, a post-contact change, or the source.",
        partly: "Describes accurate pre-contact life or a post-contact change for a named nation, needing a cue to add the missing time period or cite the source.",
        yes: "Accurately describes homes, food, work, or trade of a named Indigenous nation before contact, explains one documented change after contact, and cites the nation-specific source.",
      },
    },
  },

  "aivo.social-studies.3.laws-prevent-harm": {
    materials: "everyday law cards, harm-prevention matching mats, and convenience-vs-safety T-charts",
    stimulus:
      "Cedar Grove Safety Code — Three Everyday Laws\n1. School-Zone 20 mph Speed Limit: Drivers must slow down whenever yellow school lights flash.\n2. Restaurant Food-Safety Inspections: Kitchens must keep milk cold, wash produce, and pass health checks.\n3. Bicycle Helmet Law for Riders Under 16: Young cyclists must buckle a fitted helmet on streets and paths.",
    teach:
      "Communities pass laws not just to create chores, but to prevent specific, predictable harms when people live close together. Every law on Cedar Grove's safety code blocks a real danger: a 20 mph school-zone speed limit gives drivers time to stop for students crossing the street; restaurant food-safety checks prevent spoiled ingredients from making diners sick; and bike helmet laws protect riders from serious head injuries during a fall. Even when a law feels mildly inconvenient—like taking two extra minutes through a school zone or buckling a chin strap—communities keep it because preventing injury or illness matters far more than saving a few moments.",
    guided: {
      prompt: "Look at the three laws in the Cedar Grove Safety Code. Which pairing matches the restaurant food-safety inspection law with the exact harm it prevents?",
      choices: [
        "It prevents bicycles from skidding on gravel sidewalks after rain",
        "It prevents drivers from parking in front of neighborhood fire hydrants",
        "It prevents diners from getting food poisoning from spoiled food or unclean kitchens",
      ],
      correct: 2,
      hint: "Focus on what goes wrong when kitchens fail to chill food properly or wash tools.",
    },
    practice: {
      prompt: "A town passes an ordinance requiring every dog on public park trails to stay on a leash. Some dog owners say clipping on a leash is less convenient than letting pets roam loose. Why does the community keep this law anyway?",
      choices: [
        "Keeping dogs on leashes prevents bites, knocked-down toddlers, and collisions with passing cyclists—protections worth the small inconvenience",
        "The town council wants to stop families from ever bringing pets outdoors",
        "Leash laws raise the price of dog treats at neighborhood pet shops",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each community law to the specific harm it is designed to prevent.",
      pairs: [
        ["Stopping completely when a school bus extends its red stop arm", "Vehicles striking children stepping off the bus"],
        ["Banning burning dry leaves during summer droughts", "Sparks igniting neighborhood wildfires"],
        ["Requiring smoke alarms in every apartment hallway", "Families being trapped without warning during a nighttime fire"],
        ["Testing public swimming pool water for clean chlorine levels", "Swimmers catching eye or stomach infections from dirty water"],
      ],
    },
    check: {
      prompt: "Drivers sometimes grumble about waiting behind a stopped yellow school bus with flashing red lights when they are late for work. Which argument best explains why the town refuses to repeal that law?",
      choices: [
        "Waiting three minutes lets drivers inspect the bus's paint color up close",
        "A brief delay for drivers is minor compared to preventing a car from hitting a student crossing the road",
        "Repealing the law would make yellow school buses move slower on hills",
      ],
      correct: 1,
    },
    reteach:
      "Whenever you examine a law, run the 'What If It Vanished?' test. Say the law out loud—for example, 'No parking in front of a fire hydrant'—and picture what could go wrong if that law disappeared tomorrow: a fire truck arrives at a burning house and cannot reach the water hydrant! Write the law on the left side of a T-chart and the prevented harm on the right side. Then compare the tiny inconvenience (walking half a block from a legal spot) against the huge harm avoided (saving a home and family).",
    transfer: {
      setting: "at a neighborhood recycling and river cleanup",
      prompt: "Riverdale enforces a law prohibiting factories and residents from pouring motor oil or paint into street storm drains, requiring people to drive old cans to a Saturday drop-off site instead. Why does Riverdale keep this rule even though driving to the drop-off site takes extra effort?",
      choices: [
        "Pouring motor oil down storm drains makes neighborhood sidewalks too shiny in sunlight",
        "Storm drains lead straight to the local river, so dumping oil would poison fish and pollute drinking water",
        "The Saturday drop-off site needs paint cans to repaint city crosswalks every week",
      ],
      correct: 1,
    },
    show: {
      prompt: "Pair these three laws with their prevented harms: (A) crosswalk yield law, (B) hard-hat rule on construction sites, (C) no-blocking-fire-exit rule in theaters. Which explanation both matches all three accurately and defends keeping an inconvenient safety rule?",
      choices: [
        "Crosswalk laws prevent falling bricks, hard-hat rules prevent crowded theater doors, and fire-exit rules prevent traffic jams",
        "All three rules exist only so inspectors can hand out colorful stickers on weekends",
        "Crosswalk laws protect walkers from cars, hard hats protect workers from falling objects, and clear exits let crowds escape fires—communities keep them because avoiding injury outweighs brief delays",
      ],
      correct: 2,
      rubric: {
        what: "pairing everyday laws with the specific harms they prevent and explaining why communities keep inconvenient safety laws",
        notYet: "Names laws without matching them to specific harms or argues a law should be dropped solely because it causes a small delay.",
        partly: "Matches most laws to accurate prevented harms, needing a cue to explain why a community accepts small inconveniences for public safety.",
        yes: "Accurately pairs three everyday laws with the concrete harms each prevents and clearly justifies keeping a law despite minor inconvenience.",
      },
    },
  },

  "aivo.social-studies.3.location-shapes-settlement": {
    materials: "labeled regional settlement map (river fork, deep harbor, highway crossroads), magnifying pointers, and clue tags",
    stimulus:
      "Map of Three Early Towns in Meridian County\n• Town A — Forkton: Sits exactly where the Clear River meets the Broad River, surrounded by level fields.\n• Town B — Anchor Bay: Sits inside a curved rocky peninsula forming a calm, deep saltwater harbor.\n• Town C — Junction City: Sits where the North-South Wagon Road crosses the East-West Rail Line on flat prairie.",
    teach:
      "Towns rarely spring up in random spots—early settlers chose locations with map features that made daily survival, travel, and trade easier. Examine our Meridian County map: Forkton grew at a river fork because rivers supplied fresh drinking water, water power for mills, and smooth boat travel in two directions. Anchor Bay grew along a curved deep harbor because ocean ships could dock safely out of high waves to unload cargo. Junction City grew at a road-and-rail crossroads because travelers and merchants from four directions met there to buy supplies, rest, and ship goods. When explaining why a town grew, point straight to the map feature that made that spot valuable.",
    guided: {
      prompt: "Look at the Meridian County map descriptions. Which map feature explains why Forkton grew at Town A's exact spot?",
      choices: [
        "The meeting of the Clear River and Broad River, which provided fresh water, mill power, and boat routes",
        "A steep snowy glacier that blocked wagon travel during summer months",
        "A dry salt flat miles away from any stream, road, or shoreline",
      ],
      correct: 0,
      hint: "Read Town A's description and notice the two water features joining right where Forkton sits.",
    },
    practice: {
      prompt: "On a labeled state map, Millport sits beside a dramatic waterfall on the Swift River, while Crossroads Station sits fifty miles inland where two major freight trails intersect. Why did early builders place Millport right beside the waterfall?",
      choices: [
        "Because tall cargo ships could easily sail straight up a vertical waterfall",
        "Because falling river water pushed heavy waterwheels to grind grain and saw lumber",
        "Because waterfalls keep nearby farm soil completely dry all summer long",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each labeled map feature to the advantage that helped a settlement grow right beside it.",
      pairs: [
        ["Curved deep-water harbor sheltered by a peninsula", "Safe docking for cargo and fishing ships out of rough waves"],
        ["Intersection of two major roads and a rail line", "Busy meeting point where travelers and goods switch routes"],
        ["River fork surrounded by flat floodplains", "Drinking water, boat transport, and fertile soil"],
        ["Natural mountain pass through high peaks", "Easier passage for wagons and trains crossing steep terrain"],
      ],
    },
    check: {
      prompt: "Looking at Meridian County's map, Sofia points to Town C (Junction City) and says, 'This town grew because ocean cargo liners anchored in its deep cove.' What map clue corrects Sofia's claim?",
      choices: [
        "Junction City actually sits on top of a glacier where sleds unload fish",
        "Junction City actually grew because Clear River waterfalls spun its sawmills",
        "Junction City sits on inland prairie at a road-and-rail crossroads—it was travelers and freight meeting from four directions, not an ocean harbor, that built the town",
      ],
      correct: 2,
    },
    reteach:
      "Put your fingertip right on the town dot on a labeled map and trace a small circle around it. Ask three map-detective questions: 'Is there a river or waterfall touching my circle?' 'Is there a curved bay or harbor touching my circle?' 'Do two roads or train lines cross inside my circle?' Whichever feature sits right under the dot is your evidence—connect it to one human need such as water, safe docking, or easy trade.",
    transfer: {
      setting: "studying a state capital map at the library",
      prompt: "A historical map of Riverdale shows the town clustered tightly around a shallow gravel crossing (ford) on the wide Red River where stagecoaches could cross safely without sinking. Which explanation uses the map feature accurately?",
      choices: [
        "Riverdale grew at the shallow gravel ford because stagecoaches and wagons funneled to that safe river crossing, bringing inns and blacksmiths",
        "Riverdale grew at the shallow gravel ford because giant ocean cruise liners prefer shallow rocks",
        "Riverdale grew there only because mapmakers needed a dot in the empty corner of the paper",
      ],
      correct: 0,
    },
    show: {
      prompt: "A labeled map marks Port Haven on a sheltered cove where the Pine River empties into the Atlantic Ocean. Which student explanation best links the map feature to why Port Haven grew?",
      choices: [
        "Port Haven grew because high desert dunes blocked Atlantic winds from reaching the town",
        "Port Haven grew at the sheltered river-mouth cove because ocean vessels docked safely there and transferred goods onto riverboats heading inland",
        "Port Haven grew there because no boats could enter the cove, keeping the town isolated from trade",
      ],
      correct: 1,
      rubric: {
        what: "explaining why a community grew in a specific spot by citing a labeled map feature",
        notYet: "Guesses a reason for town growth without pointing to any river, harbor, crossroads, or other feature on the map.",
        partly: "Names the correct map feature next to the town, needing a cue to explain how that feature helped settlers live or trade.",
        yes: "Points to the exact labeled map feature (river, harbor, crossroads, or pass) and clearly explains how it drew settlers and growth to that location.",
      },
    },
  },

  "aivo.social-studies.3.price-up-or-down": {
    materials: "supply-and-demand story cards, Price-Up and Price-Down sorting mats, and shortage/surplus picture strips",
    stimulus:
      "Market Weather Bulletin — Citrus County\nStory 1: A sudden December freeze ruins half of the ripe orange crop right before harvest. Grocery shoppers still want fresh oranges for winter lunches.\nStory 2: Warm sunshine and gentle rain produce the biggest strawberry bumper crop in ten years. Local stands have twice as many baskets as usual to sell before berries spoil.",
    teach:
      "Prices in a market move up or down when something shifts how much of a good is available compared to how many people want to buy it. When a freeze wipes out half the orange crop while shoppers still want oranges, stores face a shortage—fewer oranges than buyers want—so the price of oranges tends to rise. When ideal weather delivers a huge strawberry harvest with baskets piling up at every stand, sellers face a surplus—more berries than buyers normally buy at the old price—so sellers lower the price to move the extra fruit before it spoils.",
    guided: {
      prompt: "Read Story 1 in the Market Weather Bulletin about the December freeze on oranges. Which prediction and explanation match what usually happens to orange prices?",
      choices: [
        "Orange prices fall because a giant surplus of frozen oranges sits untouched in every orchard",
        "Orange prices rise because the freeze destroyed much of the crop, creating a shortage while shoppers still want oranges",
        "Orange prices stay locked at ten cents forever no matter how many trees freeze",
      ],
      correct: 1,
      hint: "Ask whether the freeze left fewer oranges (a shortage) or far more oranges (a surplus) for shoppers.",
    },
    practice: {
      prompt: "Now examine Story 2 in the Market Weather Bulletin about the record strawberry harvest. How will farmers-market strawberry prices most likely move, and why?",
      choices: [
        "Strawberry prices will double because sunny weather caused a sudden berry shortage",
        "Strawberry prices will rise steeply so shoppers throw away extra baskets",
        "Strawberry prices will fall because the huge bumper crop created a surplus that sellers want to sell quickly",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each market story into whether the item's price is likely to rise or fall.",
      pairs: [
        ["Heavy rain floods tomato farms right before salsa season", "Price goes up (shortage)"],
        ["A toy factory produces twice as many sleds during a snowless winter", "Price goes down (surplus)"],
        ["A hit children's book sells out at every shop while hundreds wait for copies", "Price goes up (shortage)"],
        ["Four new lemonade stands open side by side on a cool cloudy afternoon", "Price goes down (surplus)"],
      ],
    },
    check: {
      prompt: "After a mild rainy spring, apple orchards pick 40 percent more Honeycrisp apples than last autumn, filling cold-storage barns to the rafters. Which economic term explains why grocery stores mark down bags of apples?",
      choices: [
        "A surplus of apples, because growers have far more fruit than usual and lower prices to attract more buyers",
        "A shortage of apples, because mild rain prevents apple blossoms from opening",
        "A monopoly on apples, because only one customer in town likes eating fruit",
      ],
      correct: 0,
    },
    reteach:
      "Draw a simple balance scale with 'Supply on Shelves' on the left pan and 'Buyers Wanting It' on the right pan. If a frost, storm, or sudden craze shrinks shelves compared to buyers, write SHORTAGE—fewer items are left, so prices climb UP. If a bumper crop, extra shipment, or quiet season piles shelves high compared to buyers, write SURPLUS—extra items sit waiting, so sellers mark prices DOWN to clear them out.",
    transfer: {
      setting: "at a winter sporting-goods shop",
      prompt: "An unusually snowy November arrives three weeks early, and dozens of families rush into a small town's only sporting-goods store to buy snow shovels when only ten shovels remain in stock. What price shift is most likely, and why?",
      choices: [
        "Shovel prices drop to half off because early snow created an unwanted surplus of shovels",
        "Shovel prices stay low because nobody needs shovels when snow covers driveways",
        "Shovel prices rise because sudden demand with only ten shovels left created a shortage",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare two town market updates: Update A—a drought dries up hayfields, leaving half as many bales for local horse barns. Update B—a bumper pumpkin harvest leaves twice as many pumpkins piled outside farm stands on October 29. Which pair of predictions is accurate?",
      choices: [
        "Hay prices rise due to a drought shortage, while pumpkin prices fall due to a late-October surplus",
        "Hay prices fall due to a drought surplus, while pumpkin prices rise due to extra pumpkins on shelves",
        "Both hay and pumpkin prices drop to zero because weather never changes market supply",
      ],
      correct: 0,
      rubric: {
        what: "predicting whether prices rise or fall in simple market stories and naming the shortage or surplus behind the shift",
        notYet: "Predicts price direction randomly or mixes up shortage and surplus explanations.",
        partly: "Predicts rise or fall accurately for one scenario, needing a cue to link the shift explicitly to shortage or surplus.",
        yes: "Consistently predicts whether prices rise or fall across scenarios and clearly explains the shortage or surplus driving each movement.",
      },
    },
  },

  "aivo.social-studies.3.three-branches-jobs": {
    materials: "three-branch U.S. government triangle chart, federal action sorting cards, and branch badge markers",
    stimulus:
      "The Three Branches of the U.S. Government\n• Legislative Branch (Congress — Senate & House): Writes, debates, and passes federal laws.\n• Executive Branch (President, Vice President & Cabinet): Carries out and enforces federal laws.\n• Judicial Branch (Supreme Court & federal courts): Interprets laws and decides court cases about whether laws follow the Constitution.",
    teach:
      "The U.S. Constitution splits national government power among three separate branches so no single person or group holds total control. Each branch has one primary job: the Legislative Branch (Congress) makes the laws, the Executive Branch (led by the President) carries out and enforces the laws, and the Judicial Branch (led by the Supreme Court) interprets the laws and settles legal disputes. When you see a headline about Washington, D.C., check the action verb—voting on a new bill belongs to Legislative, running national parks or signing a bill into enforcement belongs to Executive, and ruling on a constitutional court case belongs to Judicial.",
    guided: {
      prompt: "Look at the Three Branches chart. Congress debates and votes to pass a new national clean-water bill. Which branch is performing its main job?",
      choices: [
        "The Judicial Branch, because courts write bills before anyone votes on them",
        "The Executive Branch, because the President's cabinet replaces Congress during votes",
        "The Legislative Branch, because Congress has the job of making federal laws",
      ],
      correct: 2,
      hint: "Match the verb 'passes a new bill' to the branch whose core job is making laws.",
    },
    practice: {
      prompt: "The U.S. Supreme Court hears arguments about whether a federal law conflicts with the First Amendment of the Constitution and issues a written ruling. Which branch is acting, and what is its job?",
      choices: [
        "The Judicial Branch, which interprets laws and decides court cases",
        "The Legislative Branch, which collects mail at post offices",
        "The Executive Branch, which drafts bills inside the Senate chamber",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each federal government action to the branch responsible for carrying it out.",
      pairs: [
        ["Senators and Representatives vote to pass a national highway bill", "Legislative Branch (makes laws)"],
        ["The President directs federal agencies to carry out a food-safety law", "Executive Branch (carries out laws)"],
        ["Supreme Court justices rule whether a law matches the Constitution", "Judicial Branch (interprets laws)"],
        ["A federal judge settles a dispute over what a national statute means", "Judicial Branch (interprets laws)"],
      ],
    },
    check: {
      prompt: "After Congress passes a federal law protecting endangered sea turtles, the President signs it and federal wildlife rangers begin enforcing the beach protections. Which branch directs those agencies to carry out the law?",
      choices: [
        "The Judicial Branch, because judges patrol ocean beaches every summer",
        "The Executive Branch, because carrying out and enforcing federal laws is its constitutional job",
        "The Legislative Branch, because senators personally guard every turtle nest",
      ],
      correct: 1,
    },
    reteach:
      "Use the three-letter memory anchor L-E-J like three teammates on a relay squad. L is for Legislative = Laws made (Congress writes and passes bills). E is for Executive = Enforces and carries out (President and agencies put laws into action). J is for Judicial = Judges interpret (Supreme Court and courts explain what laws mean and check them against the Constitution). Whenever you sort an example card, circle the action word first—make, enforce, or judge—then drop it onto L, E, or J.",
    transfer: {
      setting: "watching a student news broadcast",
      prompt: "A student news clip explains three headlines from Washington: (1) Congress approves a new national park law, (2) Park Service officers under the President open trails and enforce park rules, and (3) a federal court settles a legal question about the park boundary. Which sequence names the three branches shown in order?",
      choices: [
        "Judicial first, then Legislative, then Executive",
        "Legislative first, then Executive, then Judicial",
        "Executive first, then Judicial, then Legislative",
      ],
      correct: 1,
    },
    show: {
      prompt: "A classmate mixes up the three U.S. government branches and claims the President writes every law while Supreme Court justices run the military. Which correction accurately pairs all three branches with their true jobs?",
      choices: [
        "The Judicial Branch passes bills, the Legislative Branch commands agencies, and the Executive Branch hears court appeals",
        "Only the Executive Branch makes, enforces, and interprets every federal law without help",
        "The Legislative Branch makes laws, the Executive Branch carries out laws, and the Judicial Branch interprets laws",
      ],
      correct: 2,
      rubric: {
        what: "naming the three U.S. government branches and matching each branch to its core job and example actions",
        notYet: "Leaves out a branch or assigns lawmaking, enforcement, and court rulings to the incorrect branches.",
        partly: "Names all three branches accurately, needing a cue to sort concrete actions like signing bills or deciding court cases to the right branch.",
        yes: "Names legislative, executive, and judicial accurately, matches each to makes, carries out, or interprets laws, and sorts concrete federal actions cleanly.",
      },
    },
  },

  "aivo.social-studies.3.three-resource-types": {
    materials: "product breakdown mats (bread, pencil, apple cider), colored sorting cards (Natural, Human, Capital), and picture icons",
    stimulus:
      "Inside One Loaf of Bakery Bread\n• Natural Resource (from nature): golden wheat grain, water, and salt.\n• Human Resource (people doing the work): the baker kneading dough and monitoring baking times.\n• Capital Resource (human-made tools & machines): the brick deck oven, metal mixing bowl, and dough scraper.",
    teach:
      "Every familiar product you hold—whether a loaf of bread or a yellow pencil—combines three kinds of productive resources. Natural resources come straight from Earth without humans building them, like wheat grain, cedar wood, graphite, or clean water. Human resources are the people doing physical and mental work, like bakers, loggers, and factory technicians. Capital resources are the human-made tools, machines, and buildings reused to make goods, like bakery ovens, woodworking saws, and delivery vans. Sorting a product's ingredients into these three buckets shows how nature, workers, and tools team up together.",
    guided: {
      prompt: "Look at the Bakery Bread breakdown. If we instead break down a wooden #2 pencil, which trio correctly lists one natural, one human, and one capital resource in that exact order?",
      choices: [
        "Cedar timber from forests (natural), factory machinist shaping wood (human), and electric lathe machine (capital)",
        "Electric lathe machine (natural), cedar timber (human), and graphite mineral (capital)",
        "Pencil sharpener (natural), finished pencil box (human), and pine cone (capital)",
      ],
      correct: 0,
      hint: "Check each item in order: first from nature, second a working person, third a human-made machine or tool.",
    },
    practice: {
      prompt: "At an autumn orchard press making apple cider, workers pick ripe apples from trees, operate a heavy steel cider press, and bottle juice. Which item in this cider business is a capital resource?",
      choices: [
        "The ripe red apples hanging on the orchard trees",
        "The heavy steel cider press used to squeeze juice from the apples",
        "The orchard worker checking bottles for tight caps",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each item used to craft a sturdy wooden classroom chair into Natural, Human, or Capital resource.",
      pairs: [
        ["Oak trees harvested from a managed forest", "Natural resource"],
        ["Skilled carpenter measuring and joining chair legs", "Human resource"],
        ["Cordless power drill and sanding belt", "Capital resource"],
        ["Woodworking shop bandsaw cutting seat planks", "Capital resource"],
      ],
    },
    check: {
      prompt: "During a sorting game for making cotton T-shirts, Carlos puts 'sewing machine' into the Natural Resource column because it is made of metal. Why should 'sewing machine' move to Capital Resources?",
      choices: [
        "Because sewing machines grow inside cotton bolls only in warm southern states",
        "Because sewing machines are living workers who choose fabric colors",
        "Because a sewing machine is a human-made machine built to help workers produce shirts, not a raw material found directly in nature",
      ],
      correct: 2,
    },
    reteach:
      "Ask three quick sorting questions about any card in front of you. Question 1: 'Did Earth make it on its own (water, soil, trees, ore)?' -> Natural resource. Question 2: 'Is it a person using effort or skill (baker, carpenter, driver)?' -> Human resource. Question 3: 'Is it a human-made tool, machine, or building used again and again to make the product (oven, tractor, saw)?' -> Capital resource. Test one familiar object from your desk—like a notebook—and find one card for each bucket.",
    transfer: {
      setting: "touring a neighborhood pizza kitchen",
      prompt: "While visiting Sal's Pizzeria, your class watches a chef stretch dough made from wheat flour and tomatoes, then slide the pie into a stone pizza oven with a long wooden peel. Which classification of the chef, tomatoes, and stone oven is accurate?",
      choices: [
        "Tomatoes are a natural resource, the chef is a human resource, and the stone oven is a capital resource",
        "The stone oven is a natural resource, tomatoes are a capital resource, and the chef is a natural resource",
        "The chef is a capital resource, the stone oven is a human resource, and tomatoes are a human resource",
      ],
      correct: 0,
    },
    show: {
      prompt: "A local jam maker uses wild blueberries, a brass cooking kettle, and a food-safety specialist who blends and seals jars. Which breakdown accurately labels all three resource types for this jam business?",
      choices: [
        "Brass kettle = natural resource, wild blueberries = human resource, food specialist = capital resource",
        "Wild blueberries = natural resource, food-safety specialist = human resource, brass cooking kettle = capital resource",
        "Wild blueberries = capital resource, brass kettle = human resource, food-safety specialist = natural resource",
      ],
      correct: 1,
      rubric: {
        what: "identifying and sorting natural, human, and capital resources used to produce a familiar good",
        notYet: "Groups raw materials, workers, and tools interchangeably without distinguishing nature, people, and human-made equipment.",
        partly: "Correctly names two of the three resource types for a product, needing a cue to separate tools (capital) from raw materials (natural).",
        yes: "Accurately names and sorts natural, human, and capital resources across familiar products and explains why each belongs in its category.",
      },
    },
  },

  "aivo.social-studies.3.ways-to-pay": {
    materials: "play-money bills and coins, pretend debit card, paper checking-account ledger card, and classroom store items",
    stimulus:
      "Two Ways to Buy an $8 Field Guide at the Bookshop\n• Paying with Cash: Hand over one $5 bill and three $1 bills straight from your wallet. Your wallet now holds $8 less.\n• Paying with a Debit Card: Tap the plastic card at the register. The bank electronically subtracts $8 from your checking account ledger (for example, $35 drops to $27).",
    teach:
      "Whether someone hands over paper bills or taps a plastic card at the checkout counter, real money leaves their personal pool of funds—a card never creates magical extra money. When you pay $8 in cash, the bills move directly from your hand or wallet into the shop's cash drawer. When you tap a debit card, the payment terminal sends a message to your bank, which immediately subtracts $8 from the balance stored inside your checking account. Even with a credit card, the card company pays the store now and sends you a bill you must repay from your own money later. Always trace a payment back to where the money truly sits.",
    guided: {
      prompt: "According to the Bookshop guide, suppose Maya has $35 in her checking account and taps her debit card to buy an $8 field guide. Where does the $8 come from, and what happens to her account?",
      choices: [
        "The plastic card prints $8 of free store money, so her checking account stays at $35",
        "The bank subtracts $8 from Maya's checking account, lowering her balance from $35 to $27",
        "The bookshop cashier takes $8 out of the store's own register and hands it to the bank",
      ],
      correct: 1,
      hint: "Trace the debit card tap straight back to the $35 checking account ledger.",
    },
    practice: {
      prompt: "During a classroom store role-play, Owen has $12 in cash in his pocket and $0 in his bank checking account. He tries to tap his play debit card for a $9 backpack clip, thinking a card always works even without account funds. What is the real rule about debit cards?",
      choices: [
        "A debit card automatically invents $9 whenever a shopper runs out of cash",
        "A debit card borrows cash directly from the person standing next in line",
        "A debit card draws from the bank account linked to it, so with $0 in the account there is no money for the card to spend",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each checkout action to where the buyer's money actually comes from.",
      pairs: [
        ["Handing a $10 bill and two $1 bills to a farmers-market vendor", "Directly from cash bills in the buyer's wallet"],
        ["Tapping a debit card for a $15 haircut", "Subtracted immediately from the buyer's bank checking account"],
        ["Dropping four quarters into a transit ticket machine", "Directly from coins carried by the buyer"],
        ["Checking a bank balance drop from $50 to $38 after swiping a debit card", "Proof the card drew from deposited account funds"],
      ],
    },
    check: {
      prompt: "A younger sibling watches Mom tap a debit card for $22 of groceries and says, 'Cards are awesome because we did not spend any real money!' How can you show your sibling the truth using a checking-account ledger?",
      choices: [
        "Show that the bank reduced Mom's checking account balance by $22 right away, proving the card spent real money stored in the bank",
        "Agree that grocery stores give food free whenever shoppers bring plastic cards",
        "Explain that debit cards work only when you stuff paper bills inside the card slot",
      ],
      correct: 0,
    },
    reteach:
      "Set two stations on your desk: a Wallet Envelope holding $20 in play cash and a Bank Account Sheet showing $20 written at the top. Role-play buying a $6 notebook with cash: physically pull $6 out of the Wallet Envelope so $14 stays inside. Next, role-play buying a $6 lunchbox with a play debit card: tap the card, then pick up a pencil and cross out $20 on the Bank Account Sheet to write $14. Seeing both totals shrink by $6 proves cash and cards spend real money—they just pull from two different storage spots.",
    transfer: {
      setting: "at a neighborhood museum gift shop",
      prompt: "At the science museum shop, Aunt Clara buys a $14 star chart with a debit card linked to her checking account holding $60, while Uncle Ben buys a $14 fossil kit using a $10 bill and four $1 bills from his wallet. How do their two payments compare?",
      choices: [
        "Only Uncle Ben spent real money, while Aunt Clara got the star chart free by tapping plastic",
        "Aunt Clara's bank added $14 to her checking account while Uncle Ben lost $14 from his wallet",
        "Both spent $14 of their own money—Ben's came straight from his wallet cash, while Clara's was subtracted from her $60 checking account down to $46",
      ],
      correct: 2,
    },
    show: {
      prompt: "Sam has $15 cash in a pouch and $25 in a play checking account. He buys a $6 sketchbook with cash and a $9 paint set with his debit card. Which account summary accurately tracks where every dollar came from?",
      choices: [
        "Wallet cash dropped from $15 to $9 for the sketchbook, and the checking account dropped from $25 to $16 for the paint set—neither card nor cash created extra money",
        "Wallet cash dropped from $15 to $9, while the checking account stayed at $25 because plastic cards carry unlimited money",
        "Both the wallet pouch and the checking account stayed full because the store clerk charged the bank instead of Sam",
      ],
      correct: 0,
      rubric: {
        what: "identifying where money comes from for cash and card payments and explaining why a card is not extra money",
        notYet: "Treats a payment card as free or separate extra money without connecting it to an underlying bank balance.",
        partly: "Traces cash to the wallet accurately, needing a cue to show how a debit card reduces the linked bank account balance.",
        yes: "Clearly traces cash to bills/coins on hand and debit cards to the linked bank checking account, showing that a card spends existing money rather than creating extra funds.",
      },
    },
  },

  "aivo.social-studies.3.why-people-trade": {
    materials: "classroom specialization game kits (cardstock, hole punches, braiding yarn, scissors), production tally boards, and trade reflection cards",
    stimulus:
      "Room 12 Craft-Fair Making Game Results\n• Group North (has heavy cardstock, corner-rounders, and hole punches): Produced 18 decorated bookmark cards in one round, but only 2 uneven braided tassels.\n• Group South (has colorful embroidery yarn, weaving looms, and sharp shears): Produced 20 neat braided tassels in one round, but only 2 crooked bookmark cards.\n• Goal: Each group wants complete bookmarks with neat tassels for the school book fair.",
    teach:
      "In our classroom specialization game, neither group had the best tools or practice for every step, yet each group excelled at making one specific part. Group North focused on punching and decorating crisp cardstock bookmarks, while Group South specialized in braiding colorful yarn tassels. By trading 9 extra bookmark cards for 9 extra braided tassels, both tables ended up with far more complete bookmarks than either could make alone. If trade between the two groups stopped completely, both tables would have piles of unfinished pieces and far fewer complete bookmarks for the fair.",
    guided: {
      prompt: "Look at the Room 12 Craft-Fair Making Game Results. Why did Group North and Group South decide to trade with each other after the round ended?",
      choices: [
        "Because Group North had no interest in owning braided tassels for the book fair",
        "Because both groups produced identical piles of 20 tassels and zero bookmark cards",
        "Because Group North made crisp bookmark cards best while Group South made braided tassels best, so swapping gave both sides complete bookmarks",
      ],
      correct: 2,
      hint: "Compare what each group made in large numbers versus what each group lacked to finish complete bookmarks.",
    },
    practice: {
      prompt: "Based on the Room 12 Craft-Fair Making Game Results, what would happen to both Group North and Group South if the teacher suddenly paused all trading between tables?",
      choices: [
        "Both groups would be stuck with extras of one part and very few finished tasseled bookmarks because each struggles to make the other part",
        "Group North would instantly finish 40 braided tassels without needing yarn or looms",
        "Group South would have more finished bookmarks than before because trading always slows down craft fairs",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each observation from a classroom paper-model making game to the economic idea it illustrates.",
      pairs: [
        ["Table A focuses solely on folding sturdy paper glider wings", "Specialization"],
        ["Table B focuses solely on taping balanced paper nose cones", "Specialization"],
        ["Table A swaps six extra wings for six of Table B's nose cones", "Voluntary trade"],
        ["Both tables end up with half-built gliders when swapping is banned", "Consequence of stopping trade"],
      ],
    },
    check: {
      prompt: "In a class picnic-prep game, Team Orchard has apple slicers and bowls to prepare 24 neat fruit cups, while Team Bakery has rolling pins and ovens to bake 24 warm rolls. Why does trading 12 fruit cups for 12 rolls benefit both teams?",
      choices: [
        "Only Team Orchard benefits because warm rolls cannot be shared across tables",
        "Each team specializes in what its tools let it make best, so swapping lets both tables serve a complete meal of fruit and rolls",
        "Trading makes both teams throw away half of what they produced",
      ],
      correct: 1,
    },
    reteach:
      "Lay two paper plates on the desk for Team 1 and Team 2. Put ten green bookmark cards on Team 1's plate and ten blue yarn tassels on Team 2's plate. Ask: 'How many complete tasseled bookmarks can either plate make right now without trading?' Zero! Now slide five green cards to Team 2 and five blue tassels to Team 1. Count again: each plate now holds five complete bookmarks! Point to what each team makes best, and remember that stopping trade shrinks what both sides can enjoy.",
    transfer: {
      setting: "at a neighborhood community garden swap",
      prompt: "Two neighboring garden plots run a harvest exchange: Sunny Slope Plot has rocky warm dirt where herbs and cherry tomatoes thrive, while Shady Brook Plot has cool damp soil where crisp lettuce and spinach grow abundantly. If the two plots stop swapping produce at the end of summer, what is the likeliest outcome?",
      choices: [
        "Sunny Slope Plot will suddenly grow giant heads of cool-weather spinach on its dry rocks",
        "Both garden plots will have less variety for salads—one overflowing with tomatoes and herbs, the other with only leafy greens",
        "Both garden plots will harvest twice as many tomatoes and spinach leaves as before",
      ],
      correct: 1,
    },
    show: {
      prompt: "In a third-grade poster-making simulation, Squad Alpha specializes in neat hand-lettered titles (making 16 headers) while Squad Beta specializes in detailed neighborhood maps (drawing 16 maps). Which explanation best captures why they trade and what happens if trade stops?",
      choices: [
        "Squad Alpha trades only because it prefers blank posters, and stopping trade would double every squad's maps",
        "Neither squad needs to specialize because both already produced 16 complete map-and-title posters individually",
        "Alpha excels at titles and Beta excels at maps so swapping creates complete posters for both; if trade stopped, each squad would hold unfinished halves and finish far fewer posters",
      ],
      correct: 2,
      rubric: {
        what: "explaining why specialized groups trade based on what each makes best and predicting the impact if trade stops",
        notYet: "Describes trading as random sharing without identifying each group's specialty or what both groups lose if trade ends.",
        partly: "Names what each group makes best during the game, needing a cue to predict what happens to both sides if trading stops.",
        yes: "Accurately names each group's specialty to explain why they trade and predicts clearly how both groups lose finished goods or variety if trade stops.",
      },
    },
  },

  // ─────────────────────────── C3 INQUIRY & SOURCES (5 skills) ───────────────────────────

  "c3.3.d1.q1": {
    materials: "community wonder-wall sticky notes, focused-question checklist cards, and audience-impact chart (Classmates, Families, Local Leaders)",
    stimulus:
      "Third-Grade Community Inquiry Board — Oakridge Town\n• Too Broad: 'What is everything about Oakridge?'\n• Too Narrow (one-word answer): 'What color is the Oakridge fire truck?'\n• Focused Compelling Question: 'How should Oakridge redesign Main Street crosswalks so children, seniors, and delivery trucks can all travel safely?'",
    teach:
      "Good social studies inquiries start with a focused compelling question about how people live and work together in a community. A compelling question is neither so huge that you could never finish researching it nor so tiny that one glance answers it; instead, it digs into a real community issue worth investigating. Just as important, a strong compelling question matters to people beyond your own desk—classmates care because they walk to school, parents and seniors care about daily errands, and shop owners care about deliveries arriving safely. When you test a question, ask both whether it focuses clearly on community life and why peers or adults would want to hear the answer.",
    guided: {
      prompt: "Look at the Oakridge Inquiry Board. Why is the third question about redesigning Main Street crosswalks a strong compelling question for classmates and adults?",
      choices: [
        "It focuses on a specific shared community issue and affects how students walk to school, how seniors cross safely, and how local shops receive deliveries",
        "It asks for a single paint color that takes two seconds to check from the sidewalk",
        "It covers every single building, animal, and raindrop in Oakridge since the year 1800",
      ],
      correct: 0,
      hint: "Notice both how focused the crosswalk topic is and how many different community members care about its answer.",
    },
    practice: {
      prompt: "Maya wants to investigate work and daily life in her town. Which of her three draft questions is focused enough to study AND meaningful to classmates and adult neighbors?",
      choices: [
        "How many bricks are on the front wall of the post office?",
        "How do local Saturday farmers markets help both nearby growers and neighborhood families get fresh food?",
        "What is the entire history of every job in North America?",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each draft inquiry question about community life to its best evaluation label.",
      pairs: [
        ["Why should our town invest in bike paths linking schools and public libraries?", "Focused compelling question"],
        ["What year did the town library paint its front door blue?", "Too narrow (single tiny fact)"],
        ["Tell everything that ever happened to people in every town.", "Too broad to investigate"],
        ["How can neighborhood parks serve both young kids and older walkers fairly?", "Focused compelling question"],
      ],
    },
    check: {
      prompt: "Devon proposes the compelling question: 'How can our town keep downtown storefronts lively when more families shop online?' His partner asks why third graders and adults would both care about this question. Which explanation is strongest?",
      choices: [
        "Only people who own cardboard box factories ever read signs downtown",
        "Third graders never visit bakeries, bookstores, or parks near downtown streets",
        "Classmates care about visiting neighborhood shops and parks safely, while adult workers and store owners rely on local jobs and town tax revenue",
      ],
      correct: 2,
    },
    reteach:
      "Test any community question with the Two-Finger Check. Finger 1 checks Focus: 'Does it zero in on one real part of how people live or work here—not too huge, not a one-word trivia fact?' Finger 2 checks Audience: 'Name one classmate and one adult (like a parent, shopkeeper, or city worker) who would genuinely want to know the answer, and finish the sentence: They care because ___.' If both fingers pass, you have a compelling question ready for research.",
    transfer: {
      setting: "preparing a neighborhood newsletter pitch",
      prompt: "Your third-grade class is pitching a front-page inquiry story to the town library newsletter. Which question gives readers a focused community topic and a clear reason for peers and adults to care?",
      choices: [
        "How do neighborhood snow-shoveling teams help older residents and school buses stay moving after winter storms?",
        "How many snowflakes fell on our school roof last Tuesday morning?",
        "What are all the kinds of winter weather across every planet?",
      ],
      correct: 0,
    },
    show: {
      prompt: "A group chooses the focused question: 'How does our town's public bus schedule affect where families work, shop, and go to after-school clubs?' Which statement best explains why this compelling question matters to both peers and adults?",
      choices: [
        "It matters only to museum collectors who frame paper bus tickets from the 1940s",
        "Peers care because reliable routes help kids reach libraries and sports practices, while adults care because schedules affect commuting to jobs, clinics, and grocery stores",
        "It is actually a weak question because bus schedules never change how people live or work",
      ],
      correct: 1,
      rubric: {
        what: "forming a focused community compelling question and explaining why classmates and adults care about its answer",
        notYet: "Selects an overly broad topic or one-word trivia fact without explaining why other people care.",
        partly: "Chooses a focused community question, needing a cue to articulate why both peers and adults would want it answered.",
        yes: "Formulates or selects a focused compelling question about community life and clearly explains why both classmates and adults find its answer meaningful.",
      },
    },
  },

  "c3.3.d1.q2": {
    materials: "compelling-question sentence strips, colored concept highlighters, and two-perspective interpretation cards",
    stimulus:
      "Class Compelling Question Strip:\n'Was the new bridge toll a FAIR way for our town to fund riverfront trade and settlement repairs?'\n• Key Social Studies Concepts Inside: fairness (civics), trade (economics), settlement (geography/history).\n• Open to Interpretation: 'Fair' — commuters who cross daily see a toll as an unfair extra burden, while residents who rarely cross see pay-as-you-use fees as fair.",
    teach:
      "Inside almost every big social studies compelling question hide disciplinary concepts—anchor ideas from civics, economics, geography, or history like fairness, trade, rights, scarcity, or settlement. Some facts in a question are easy to verify, yet key concepts are often open to differing interpretations because reasonable people weigh them differently. Look at our class question about a new bridge toll: the concepts hiding inside are fairness, trade, and settlement. Two honest neighbors can disagree over what makes a toll 'fair'—one focuses on people who drive the bridge to work every day, while another focuses on charging only bridge users instead of taxing everyone. Spotting those debatable concepts early prepares you to listen for multiple viewpoints.",
    guided: {
      prompt: "Look at the Class Compelling Question Strip about the bridge toll. Which key concept in the question is most open to differing reasonable interpretations, and why?",
      choices: [
        "'Bridge', because nobody can tell whether a bridge goes over water or under clouds",
        "'Fair', because daily commuters and occasional travelers can reasonably define fairness in different ways",
        "'New', because every calendar agrees on the exact date the tollbooth opened",
      ],
      correct: 1,
      hint: "Look for a value or civics concept where two thoughtful citizens could disagree without either one ignoring the facts.",
    },
    practice: {
      prompt: "Consider the compelling question: 'Did rapid factory growth bring true progress to Milltown's neighborhoods?' Which disciplinary concept inside this question can people reasonably interpret in more than one way?",
      choices: [
        "The spelling of the word 'Milltown'",
        "The total number of smokestacks photographed in 1910",
        "'Progress', because some residents measure progress by steady jobs and higher pay while others weigh clean river water and quiet streets",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each social studies concept found inside a compelling question to the discipline it primarily represents.",
      pairs: [
        ["Fairness and citizens' rights in a rule debate", "Civics concept"],
        ["Trade, costs, and limited resources in a town budget", "Economics concept"],
        ["Settlement location and human use of rivers", "Geography concept"],
        ["Turning points and continuity across decades", "History concept"],
      ],
    },
    check: {
      prompt: "Your class studies the compelling question: 'Should cities set aside limited waterfront land for public parks or cargo trade docks?' Which student accurately names TWO key disciplinary concepts in the question and identifies where interpretations differ?",
      choices: [
        "Concepts: public goods (civics) and trade/land use (economics & geography); people reasonably differ over whether green park space or shipping jobs bring greater community value",
        "Concepts: paint colors and boat names; everyone automatically agrees parks should never sit near water",
        "Concepts: multiplication and spelling; the question has only one mathematical answer with zero debate",
      ],
      correct: 0,
    },
    reteach:
      "Put a compelling question on a long sentence strip and grab two colored highlighters. With Yellow, underline the big social studies idea words—words like fairness, freedom, trade, progress, settlement, or responsibility. Next, pick up Blue and circle ONE underlined word where two thoughtful neighbors could say, 'To me, that word means X,' and another says, 'To me, it means Y.' That circled concept is why your compelling question sparks genuine investigation instead of a quick dictionary lookup.",
    transfer: {
      setting: "reviewing a school board debate topic",
      prompt: "A local paper asks: 'Is requiring school uniforms a respectful way to build equality across elementary classrooms?' Which concept inside this headline is open to multiple reasoned readings?",
      choices: [
        "The count of elementary classrooms inside the school district",
        "The exact day of the week when autumn classes begin",
        "'Equality' and 'respectful', because some families view matching clothes as reducing pressure while others view choosing personal clothing as respecting individuality",
      ],
      correct: 2,
    },
    show: {
      prompt: "Analyze this compelling question: 'Was building a dam on Cedar River a responsible use of our region's natural resources?' Which response accurately identifies key concepts and explains why one concept invites differing interpretations?",
      choices: [
        "Key concepts are natural resources (geography/economics) and responsible use (civics); people can interpret 'responsible' differently depending on whether they prioritize flood control and electricity or protecting river fish habitats",
        "The only concept is the name 'Cedar River', and everyone agrees dams have zero trade-offs",
        "Key concepts are concrete weight and calendar months, leaving nothing open to differing viewpoints",
      ],
      correct: 0,
      rubric: {
        what: "identifying social studies concepts inside a compelling question and explaining how one concept allows differing interpretations",
        notYet: "Points only to concrete names or dates without naming social studies concepts or recognizing where viewpoints can reasonably differ.",
        partly: "Lists accurate social studies concepts in the question, needing a cue to explain why one concept can be interpreted in more than one way.",
        yes: "Identifies the disciplinary concepts embedded in a compelling question and explains clearly how reasonable people can interpret a key concept differently.",
      },
    },
  },

  "c3.3.d1.q3": {
    materials: "supporting-question sorting pocket chart, Fact-Check vs. Judgment badges, and concept index cards",
    stimulus:
      "Three Supporting Questions for Our Park Inquiry\n• SQ1: 'How many acres of open green space does Oakdale currently own?' (Concept: land measurement / geography)\n• SQ2: 'Which city tax funds pay for mowing and playground repairs?' (Concept: public funding / economics)\n• SQ3: 'What counts as a truly welcoming playground for children of all abilities?' (Concept: inclusion & fairness / civics)",
    teach:
      "Even smaller supporting questions inside an inquiry rest on specific social studies concepts—and not every supporting question works the same way. Some supporting questions have a single factual answer you can verify directly from a map, census table, or budget ledger, like 'How many acres does Oakdale own?' Other supporting questions depend on a concept that still requires human judgment and interpretation, like 'What counts as a truly welcoming playground?' because families, kids using wheelchairs, and park engineers may highlight different features. Checking each supporting question for its hidden concept and marking whether it is factual or interpretive tells you what kind of evidence you need.",
    guided: {
      prompt: "Examine SQ1, SQ2, and SQ3 on the Oakdale Park Inquiry board. Which supporting question leans on an interpretive concept requiring judgment rather than a single number or budget line?",
      choices: [
        "SQ1, because counting park acres on a town deed changes depending on your opinion",
        "SQ2, because the city budget never writes down which tax pays for park mowing",
        "SQ3, because 'welcoming for all abilities' is a civics concept people weigh with judgment and varied lived experiences",
      ],
      correct: 2,
      hint: "Ask which question cannot be settled merely by reading one number off a map or budget sheet.",
    },
    practice: {
      prompt: "A class studies local food markets using three supporting questions: Q-A 'On which days does the River Street Market open?' Q-B 'How many farm booths rented tables last July?' Q-C 'Which market prices are affordable for working families?' Which analysis of Q-A, Q-B, and Q-C is accurate?",
      choices: [
        "Q-A and Q-B have single factual answers from schedules and records, whereas Q-C leans on the economic concept of affordability and needs judgment across different family budgets",
        "Q-A requires deep interpretation while Q-C has one exact dictionary number everyone shares",
        "All three questions are purely personal guesses with no economic or calendar facts involved",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each supporting question into whether it has a single verifiable factual answer or relies on a concept needing interpretation.",
      pairs: [
        ["In what year did the town library first open on Maple Avenue?", "Single factual answer"],
        ["What percentage of the city budget went to snowplows last winter?", "Single factual answer"],
        ["Which neighborhood streets have the most urgent need for shade trees?", "Needs interpretation and judgment"],
        ["What makes a local grocery store truly accessible to older residents?", "Needs interpretation and judgment"],
      ],
    },
    check: {
      prompt: "Look at the supporting question: 'Which historical landmark best represents our town's identity?' Which disciplinary concept does this question depend on, and why does it require interpretation?",
      choices: [
        "It depends on arithmetic and can be answered by measuring whichever building is tallest in feet",
        "It depends on historical significance and community identity, which different residents weigh differently based on which stories they value",
        "It depends on weather forecasts and has one exact factual answer in a thermometer chart",
      ],
      correct: 1,
    },
    reteach:
      "Line up three supporting questions on desk cards and place two signposts above them: 'One Fact Check' and 'Needs Judgment.' First, underline the social studies concept inside each question (budget, location, fairness, significance, affordability). Second, ask: 'Could two careful researchers look at the exact same record and still reasonably weigh this differently?' If no—like a founding date or vote count—slide it under 'One Fact Check.' If yes—like 'most urgent' or 'truly affordable'—slide it under 'Needs Judgment.'",
    transfer: {
      setting: "organizing a class field-trip study",
      prompt: "Before visiting a historic canal museum, students draft three supporting questions: (1) 'How many miles long was the canal in 1845?' (2) 'What goods traveled on canal barges?' (3) 'Was canal work a worthwhile hardship for immigrant laborers?' Which pair matches each question to its type accurately?",
      choices: [
        "Questions 1 and 3 are single factual measurements, while Question 2 needs personal judgment",
        "Questions 1 and 2 can be confirmed from historical maps and shipping logs, while Question 3 rests on weighing human cost and economic benefit through interpretation",
        "All three questions are unanswerable opinions because 1845 happened too long ago",
      ],
      correct: 1,
    },
    show: {
      prompt: "Examine three supporting questions on town transit: (A) 'How many bus routes stop near elementary schools?' (concept: spatial layout), (B) 'How much does a youth bus pass cost?' (concept: price), (C) 'Is the current bus schedule dependable enough for working parents?' (concept: public service quality). Which classification is accurate?",
      choices: [
        "Only Question B has a verifiable answer, while Questions A and C are pure feelings",
        "Question C has one exact factual count, while Questions A and B depend on interpretation",
        "Questions A and B have single factual answers verifiable from transit schedules and fare tables, while Question C depends on interpreting what counts as 'dependable enough'",
      ],
      correct: 2,
      rubric: {
        what: "identifying the concept behind supporting questions and distinguishing single-fact questions from interpretive questions",
        notYet: "Labels all supporting questions as identical facts or opinions without naming the concepts they depend on.",
        partly: "Separates factual from interpretive supporting questions accurately, needing a cue to name the underlying social studies concept for each.",
        yes: "Names the social studies concept inside each supporting question and accurately marks which questions have single factual answers versus which require interpretation.",
      },
    },
  },

  "c3.3.d1.q4": {
    materials: "inquiry puzzle-piece chart (Big Question + Supporting Pieces), gap-finder magnifying card, and sticky notes",
    stimulus:
      "Inquiry Plan — Big Compelling Question:\n'Should our town turn the empty Elm Street railroad yard into a community garden OR a neighborhood skate park?'\nCurrent Supporting Questions:\n• SQ1: 'How much sunlight and clean soil does the Elm Street lot have for growing vegetables?'\n• SQ2: 'How much would building ramps and fences for a skate park cost the town budget?'\n• Notice the Gap: Neither question yet checks what neighborhood residents and youth actually want or how many people would use each option!",
    teach:
      "Think of a big compelling question as a jigsaw puzzle and each supporting question as one puzzle piece you need to complete the picture. Every supporting question should contribute one specific slice of evidence toward answering the big question: in our Elm Street inquiry, SQ1 checks whether the lot's physical soil and sunlight can even support a garden, and SQ2 checks whether the town can afford skate-park construction. Just as important, checking all your supporting pieces together helps you spot a gap—a vital part of the big question no current supporting question covers yet, such as finding out what neighbors want or comparing garden upkeep costs.",
    guided: {
      prompt: "Look at the Elm Street Inquiry Plan. What specific piece of the compelling question does SQ2 contribute, and what major gap is still missing?",
      choices: [
        "SQ2 supplies the financial cost of building a skate park, while a missing gap is learning what local families prefer and comparing garden costs",
        "SQ2 already answers the entire compelling question on its own with zero gaps left",
        "SQ2 checks soil sunlight for carrots, while the only gap is counting how many trains ran in 1902",
      ],
      correct: 0,
      hint: "Read what SQ2 measures (cost of the skate park) and compare it against what is still unasked about the garden and neighbors.",
    },
    practice: {
      prompt: "A class investigates the big question: 'How did the opening of the Steel Mill in 1920 change both jobs and daily family life in Brookside?' Their two supporting questions so far are: SQ1 'What kinds of factory jobs did the Steel Mill create?' and SQ2 'How much did steelworkers earn per week?' Which gap do their supporting questions fail to cover yet?",
      choices: [
        "They forgot to check what jobs existed inside the Steel Mill",
        "They have no supporting question asking how daily family life—such as housing, school attendance, or neighborhood routines—changed outside the factory",
        "They forgot to include the name of the town in their compelling question",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each supporting question to what it contributes toward answering: 'Should our school switch to reusable metal lunch trays instead of foam trays?'",
      pairs: [
        ["How many foam trays does our cafeteria throw into landfills each month?", "Shows the environmental waste problem"],
        ["How much does it cost to buy metal trays and run a dishwasher?", "Shows financial cost and equipment needs"],
        ["How much extra washing time would cafeteria staff need each day?", "Shows impact on school workers' workload"],
        ["Does our cafeteria even have space and plumbing for a commercial washer?", "Checks physical feasibility of the switch"],
      ],
    },
    check: {
      prompt: "To answer 'Why do farmers in our county grow apples instead of bananas?', Rosa writes three supporting questions: (1) 'What winter temperatures occur in our county?' (2) 'What climate do banana trees require to survive?' (3) 'What kind of soil and chill hours help apple trees bear fruit?' How do these three supporting questions work together?",
      choices: [
        "None of them connect to the big question because temperatures never affect fruit crops",
        "Only Question 1 helps, while Questions 2 and 3 talk about unrelated topics",
        "Together they compare local weather and soil against what bananas and apples each need, building a full evidence-based answer",
      ],
      correct: 2,
    },
    reteach:
      "Draw a big roof at the top of your page and write the Compelling Question inside it. Underneath, draw three or four pillars for your Supporting Questions. On each pillar write: 'This pillar gives us ___.' Now check every key word inside the roof! If a major word in the roof—like 'cost', 'fairness', 'daily life', or 'environment'—has NO pillar underneath it holding it up, you have just spotted a gap. Write one new supporting question to build that missing pillar.",
    transfer: {
      setting: "planning a class animal-shelter service project",
      prompt: "Your grade wants to answer: 'Which donation drive—pet food, warm blankets, or volunteer reading hours—will help Oak County Animal Shelter most this winter?' So far your team wrote: SQ1 'How many bags of dog and cat food does the shelter use each week?' and SQ2 'How many clean fleece blankets does the shelter currently have?' Which supporting question fills the remaining gap?",
      choices: [
        "Does the shelter need youth volunteers to read to shy animals, and what rules or hours apply?",
        "What breed of dog won the national television show in another state?",
        "How many bags of dog food does the shelter buy in a single week?",
      ],
      correct: 0,
    },
    show: {
      prompt: "Big Question: 'How did the 1955 highway bridge reshape both travel times and downtown small businesses in Riverport?' Supporting Questions: SQ1 'How many minutes did crossing the river take by ferry before 1955 versus by bridge after 1955?' and SQ2 'Which new suburbs became reachable in 15 minutes after the bridge opened?' Which evaluation accurately explains what SQ1–SQ2 contribute and identifies the missing gap?",
      choices: [
        "SQ1 and SQ2 already answer both halves completely, leaving no gap to research",
        "SQ1 and SQ2 answer the travel-time half by comparing ferry vs. bridge commutes, while a clear gap remains because neither question examines what happened to downtown small businesses",
        "SQ1 and SQ2 cover only downtown small businesses and completely ignore bridge travel times",
      ],
      correct: 1,
      rubric: {
        what: "explaining what each supporting question contributes to a compelling question and spotting an uncovered gap",
        notYet: "Repeats the questions without explaining how any supporting question contributes evidence or noticing what part of the big question is missing.",
        partly: "Explains accurately what one or more supporting questions add to the big question, needing a cue to spot the uncovered part of the inquiry.",
        yes: "Clearly states what evidence each supporting question contributes toward the compelling question and accurately identifies a substantive gap still uncovered.",
      },
    },
  },

  "c3.3.d1.q5": {
    materials: "source-type deck (eyewitness interview, city budget, old map, newspaper editorial, census table) and source-disagreement forecast sheet",
    stimulus:
      "Inquiry Question: 'Did widening Pine Street from two lanes to four lanes in 2018 help or hurt the neighborhood?'\nFour Possible Sources:\n1. City traffic safety report (crash counts and commute minutes from 2017 vs. 2022)\n2. Interview with a bakery owner on Pine Street\n3. Interview with a parent who walks two children across Pine Street to school\n4. 2016 and 2023 aerial neighborhood maps showing sidewalks and trees",
    teach:
      "No single source tells the whole truth of a community question—skilled investigators select at least two different types of sources that fit the exact question and also expect sources to disagree. Look at the Pine Street widening inquiry: a city traffic report gives hard commute and crash numbers, while interviews with a bakery owner and a walking parent show lived daily experiences. Expecting disagreement is smart research: the bakery owner might praise easier delivery parking and faster customer access, whereas the walking parent might report louder traffic and harder street crossings! Planning ahead for where sources could clash keeps you open-minded and helps you cross-check evidence.",
    guided: {
      prompt: "For the Pine Street inquiry, choosing both Source 1 (city traffic report) and Source 3 (interview with a walking parent) is a strong plan. Where might those two sources—or Sources 2 and 3—reasonably disagree?",
      choices: [
        "They will disagree on whether Pine Street actually exists inside the town",
        "The bakery owner or traffic report might highlight faster car flow and deliveries, while the walking parent might report that wider lanes feel noisier and less safe for children crossing",
        "Neither source can disagree because eyewitness interviews always repeat traffic numbers word for word",
      ],
      correct: 1,
      hint: "Think about how someone driving deliveries versus a parent walking kids across four lanes experiences the exact same street differently.",
    },
    practice: {
      prompt: "Your class asks: 'How has our town's main river changed over the past 50 years?' Which pair of source types best fits this question, and where might older and newer sources show contrasting pictures?",
      choices: [
        "Two fictional fantasy novels about dragons, which will disagree on magic spells",
        "Only a single comic strip from yesterday's newspaper with no older comparison",
        "A 1975 town river map paired with a current water-quality and shoreline survey; they may show contrasting pictures because industrial docks from 1975 were later replaced by parks or altered banks",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each community inquiry question to the pair of sources best suited to investigate it.",
      pairs: [
        ["How did our school playground change since 1980?", "Old yearbook photos + interview with a retired teacher"],
        ["Which town services receive the largest share of local tax dollars?", "Official city budget table + town council meeting summary"],
        ["Did closing Main Street to cars on Saturdays help local cafes?", "Cafe sales tally + interviews with both shopkeepers and drivers"],
        ["Where do floodwaters collect during heavy spring storms?", "Topographic elevation map + public works storm-drain log"],
      ],
    },
    check: {
      prompt: "To study whether building a new youth sports complex helped Maple County, Nadia selects ONLY a promotional brochure printed by the stadium builder. Why should Nadia add a second source type?",
      choices: [
        "A builder's brochure emphasizes benefits and leaves out drawbacks; adding a county cost report and interviews with nearby neighbors reveals perspectives that may disagree",
        "Promotional brochures never contain photographs or numbers",
        "Adding a second source guarantees every single person in Maple County agrees completely",
      ],
      correct: 0,
    },
    reteach:
      "When building a source plan, follow the Rule of Two Plus One. Step 1 (Two Source Types): pair one Numbers-or-Records source (a map, budget table, or official log) with one People-or-Voices source (an interview, letter, or newspaper article) and state why each matches your question. Step 2 (Plus One Disagreement): ask yourself, 'Who gained and who faced a drawback here?' Predict one exact point where two eyewitnesses—or old data versus new data—might pull in opposite directions.",
    transfer: {
      setting: "researching a local bike-lane proposal",
      prompt: "City planners propose converting twenty curb parking spots on Oak Avenue into a protected bike lane. You choose two sources: (A) a survey of fifth-grade cyclists and parents, and (B) interviews with Oak Avenue shopkeepers. What disagreement should you anticipate before collecting answers?",
      choices: [
        "Both groups will refuse to talk about Oak Avenue and only discuss winter snowstorms",
        "Shopkeepers and cyclists will agree identically that parking spots are never used by customers",
        "Cyclists and parents may focus on safer rides to school, while some shopkeepers may worry that removing curb parking could reduce quick customer stops",
      ],
      correct: 2,
    },
    show: {
      prompt: "Inquiry Question: 'Was moving the county fair from the downtown square to the new fairgrounds outside town a good change?' Which inquiry plan best selects two fitting source types, justifies one choice, and predicts a believable disagreement?",
      choices: [
        "Use attendance and parking tables (to compare crowd size before and after) plus interviews with downtown merchants and rural families; predict disagreement because rural families may praise ample parking while downtown merchants miss foot traffic",
        "Use only one dictionary entry for the word 'fair' and predict that everyone holds the exact same opinion",
        "Use a recipe book and a world atlas because local records cannot help answer county questions",
      ],
      correct: 0,
      rubric: {
        what: "choosing fitting source types for an inquiry question, justifying a choice, and predicting a plausible disagreement among sources",
        notYet: "Picks irrelevant or single-sided sources without justifying why they fit or anticipating any differing perspectives.",
        partly: "Selects two helpful source types for the question, needing a cue to justify one choice or predict a concrete point of disagreement.",
        yes: "Selects two well-matched source types, justifies how a source answers the question, and predicts a realistic point where eyewitnesses or old/new data may disagree.",
      },
    },
  },

  // ─────────────────────────── C3 CIVICS (13 skills) ───────────────────────────

  "c3.3.d2.civ.1": {
    materials: "three-column public officials chart (Mayor, State Governor, Judge), duty sorting cards, and power-boundary scenario strips",
    stimulus:
      "Public Officials Power Chart\n• City Mayor (Local Executive): Proposes the city budget, oversees local police, fire, parks, and street repair.\n• State Governor (State Executive): Signs or vetoes state bills, oversees state highways and agencies, and commands the State National Guard during emergencies.\n• Judge (Judicial Branch): Presides over trials, interprets laws fairly, and decides court rulings—cannot write new city budgets or command troops.",
    teach:
      "Government officials do not all share the same powers; each public job carries clear responsibilities and strict boundaries across levels (local, state, national) and branches. Look at our chart: a city mayor runs local services like street snowplowing and neighborhood parks, a state governor leads statewide agencies, signs or vetoes state laws, and activates the National Guard in a flood, and a judge runs courtrooms and interprets laws without making budgets or patrolling streets. Knowing who holds which power tells citizens exactly where to go when a problem arises—and explains why one official cannot step into another official's job.",
    guided: {
      prompt: "Look at the Public Officials Power Chart. A severe hurricane floods highways across twelve counties in the state. Which official has the power to call out the State National Guard and coordinate state highway repairs?",
      choices: [
        "A single town's municipal traffic judge",
        "The city mayor of one small inland town",
        "The state governor, who leads statewide emergency agencies and the State National Guard",
      ],
      correct: 2,
      hint: "Check which official on the chart holds statewide executive authority rather than local or courtroom authority.",
    },
    practice: {
      prompt: "A neighbor gets a speeding ticket and believes the street sign was completely hidden behind overgrown branches. She wants a fair hearing to decide whether the ticket follows the law. Why does a judge—and NOT the city mayor—hold the power to decide this court case?",
      choices: [
        "Judges hold judicial authority to hear evidence and interpret laws in court, whereas a mayor holds executive duties running city services rather than ruling on trials",
        "Mayors are not allowed to live inside the city where traffic tickets happen",
        "Judges write all speed limits personally while mayors sit on juries",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each public duty onto the column of the government official responsible for performing it.",
      pairs: [
        ["Overseeing neighborhood trash pickup, local parks, and city fire stations", "City Mayor"],
        ["Signing or vetoing a statewide school-funding bill passed by the state legislature", "State Governor"],
        ["Presiding over a trial and issuing a legal ruling on what a law means", "Judge"],
        ["Activating the State National Guard to deliver water after a statewide storm", "State Governor"],
      ],
    },
    check: {
      prompt: "During a civics role-play, the student playing the City Mayor announces, 'I am going to send the State National Guard to another state and overturn a state Supreme Court ruling!' Which boundary check corrects the role-play accurately?",
      choices: [
        "A mayor can overturn court rulings on weekends as long as the city council agrees",
        "A city mayor manages local city services only—neither commanding the State National Guard (governor's power) nor overturning court rulings (higher courts' power)",
        "Only a neighborhood park ranger holds the power to overturn state Supreme Court rulings",
      ],
      correct: 1,
    },
    reteach:
      "Think of public officials as having two address tags on their badge: Level (City, State, or Nation) and Job (Makes laws, Runs services, or Judges court cases). A Mayor wears 'City + Runs services.' A Governor wears 'State + Runs services & signs/vetoes state bills.' A Judge wears 'Courtroom + Interprets laws.' Whenever a scenario asks who can act, match both tags—a city pothole goes to the Mayor, a statewide bill goes to the Governor, and a trial ruling goes to the Judge.",
    transfer: {
      setting: "writing a civic letter from Room 18",
      prompt: "Third graders want two things fixed: (1) a broken swing set at their city neighborhood park, and (2) a new statewide law protecting migrating monarch butterflies across every county. Who is the right official to contact for each request?",
      choices: [
        "Ask a courtroom judge to repair the swing set and ask the city mayor to sign a statewide law",
        "Ask the city mayor and city parks department about the neighborhood swing set, and ask state lawmakers and the state governor about the statewide butterfly law",
        "Ask the state governor to bolt the park swing personally and ask a judge to write the butterfly bill",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare the powers of a City Mayor, a State Governor, and a Judge in this scenario: after a heavy ice storm, oak branches block Oakville's streets, a state highway bridge cracks, and a homeowner challenges an unfair repair fine in court. Which assignment correctly matches each official's power and notes one power another official lacks?",
      choices: [
        "The Judge clears Oakville branches, the Mayor repairs the state bridge, and the Governor runs the courtroom trial",
        "The Mayor handles all three tasks because mayors outrank state governors and state courts",
        "The Mayor directs Oakville street crews, the Governor directs state highway crews, and the Judge hears the fine challenge—the Governor can sign state emergency orders that a Mayor cannot, and only the Judge can rule in court",
      ],
      correct: 2,
      rubric: {
        what: "sorting duties among a mayor, state governor, and judge and explaining one power boundary between officials",
        notYet: "Mixes up local, state, and judicial duties or assumes one official can perform every government job.",
        partly: "Sorts most duties accurately among mayor, governor, and judge, needing a cue to explain a specific power one holds that another does not.",
        yes: "Accurately sorts duties across mayor, state governor, and judge and clearly explains one distinct power one official holds that another lacks.",
      },
    },
  },

  "c3.3.d2.civ.10": {
    materials: "perspective-lens cards (Experience, Value, Viewpoint), two-sided civic issue mats, and respectful-paraphrase stems",
    stimulus:
      "Class Civic Issue: Should Oak School keep silent independent reading for the first 20 minutes of recess on rainy days, OR open the gym for energetic team games?\n• Sam's View: 'Keep quiet reading in the classroom, because noisy echoey gyms give me a headache and I value calm time to recharge.'\n• Priya's View: 'Open the gym for games, because after sitting through math all morning my legs feel restless and I value moving with friends.'",
    teach:
      "When two classmates or neighbors disagree on a community issue, it rarely means one person is trying to be mean—usually different life experiences and core values sit quietly behind each opinion. Look at Sam and Priya on rainy-day recess: Sam values calm recharge because loud echoes trigger headaches, while Priya values energetic movement because sitting all morning makes her feel restless. Strong civic thinkers can state their own position along with the experience or value behind it, AND describe a believable, respectful reason behind someone else's different view without teasing or mocking it.",
    guided: {
      prompt: "Read Sam's and Priya's views on rainy-day recess. Suppose you agree with Priya's position. Which statement explains Sam's different viewpoint respectfully without mocking it?",
      choices: [
        "Sam prefers quiet reading because loud gym echoes bother him and he values a calm space to recharge",
        "Sam only wants quiet reading because he hates having fun with other third graders",
        "Sam has no real reason for his view and just wants to ruin rainy-day gym time",
      ],
      correct: 0,
      hint: "Look back at Sam's exact experience and value in the stimulus, and state it fairly in neutral words.",
    },
    practice: {
      prompt: "A town debates extending evening lights at the neighborhood basketball court until 9:00 p.m. Mateo favors keeping lights on later because his older sister works until 6:00 p.m. and plays afterward. Which believable experience or value could explain why Mrs. Alvarez, who lives right across the street, opposes 9:00 p.m. lights?",
      choices: [
        "Mrs. Alvarez dislikes basketballs solely because they are orange",
        "Mrs. Alvarez values quiet rest at night because she wakes up at 5:00 a.m. for her hospital shift and bright lights shine into her bedroom",
        "Mrs. Alvarez wants nobody in the neighborhood to ever get exercise",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each community speaker's opinion on a new town dog park to the underlying experience or value shaping it.",
      pairs: [
        ["'Let's build a fenced dog run so my energetic terrier can sprint safely off-leash.'", "Pet-owner experience & value of safe play"],
        ["'Keep that open meadow unfenced so songbirds and wildflowers are not trampled.'", "Value of wildlife habitat conservation"],
        ["'Put the dog park far from the tot lot because a big dog once knocked down my toddler.'", "Past safety experience & protecting young children"],
        ["'Spend the budget on sidewalk ramps first because my grandfather uses a wheelchair.'", "Family mobility experience & value of accessibility"],
      ],
    },
    check: {
      prompt: "During a class discussion about banning single-use plastic juice pouches at lunch, Leo says, 'I support reusable bottles because I care about cutting plastic trash, and I think anyone who likes juice pouches is just lazy.' How should Leo revise the second half of his sentence to show strong civic perspective-taking?",
      choices: [
        "Change 'lazy' to 'unfriendly' so his side sounds louder",
        "Remove his own reason about plastic trash so nobody knows where he stands",
        "Replace 'just lazy' with a realistic reason, such as 'some families rely on sealed pouches because they pack quickly on busy mornings and do not leak in backpacks'",
      ],
      correct: 2,
    },
    reteach:
      "Draw a simple iceberg on paper for each side of a civic question. Above the waterline write the Opinion ('Yes to later library hours' or 'No to later hours'). Below the waterline write two invisible supports: Experience ('What happened to this person?') and Value ('What matters deeply to them—safety, rest, saving money, fairness, nature?'). Whenever you explain a view you disagree with, swim below the waterline first and give that person a sensible, respectful Experience and Value.",
    transfer: {
      setting: "at a neighborhood block-party planning meeting",
      prompt: "Neighbors debate closing Maple Street to cars for a Saturday afternoon block party. One neighbor favors closing the street so children can chalk-draw safely and families can meet. What believable experience or value might lead another neighbor on Maple Street to prefer holding the party in the nearby park instead?",
      choices: [
        "That neighbor cares for an older parent who needs driveway car access for a Saturday clinic appointment and values reliable home access",
        "That neighbor secretly refuses to speak to anyone living on Maple Street",
        "That neighbor believes sidewalk chalk permanently melts asphalt roads",
      ],
      correct: 0,
    },
    show: {
      prompt: "Your school considers replacing traditional Friday spelling tests with weekly project showcases. Ava supports showcases because she learns best by building models and values creative teamwork. Which response shows Ava naming BOTH the value behind her own view AND a respectful, believable value behind a classmate who prefers keeping spelling tests?",
      choices: [
        "Ava says showcases are smart while spelling-test fans simply love boring worksheets",
        "Ava states she values creative hands-on teamwork from her own experience, and recognizes a classmate may prefer spelling tests because clear routines and predictable study lists help them feel confident",
        "Ava refuses to state her own position because having an opinion on school issues is not allowed",
      ],
      correct: 1,
      rubric: {
        what: "identifying the experiences and values behind one's own civic opinion and respectfully identifying those behind a differing view",
        notYet: "States an opinion without naming any underlying experience or value, or mocks and dismisses people who hold a different position.",
        partly: "Explains the experience or value behind their own view accurately, needing a cue to construct a respectful, plausible value behind the opposing view.",
        yes: "Clearly connects their own stance to a real experience or value and offers a believable, respectful experience or value behind a differing viewpoint.",
      },
    },
  },

  "c3.3.d2.civ.11": {
    materials: "three-row comparison chart (Classroom, Whole School, Town Council), formality clue cards, and procedure step strips",
    stimulus:
      "Comparing Decision Procedures Across Three Settings\n• Classroom (24 students): Teacher asks for suggestions, students talk briefly on the rug, and everyone votes by raising hands to pick Friday's art project.\n• Whole School (450 students): Class reps collect ideas, the Student Council and Principal check budget and safety rules, and the Principal announces the shared spirit-week plan.\n• Town Council (18,000 residents): Officials publish an official agenda days ahead, hold timed public comment, debate written ordinances in open session, and record roll-call votes in permanent minutes.",
    teach:
      "Small groups and large towns both make decisions, yet their procedures look quite different because scale and consequences change everything. Look at our three-row comparison chart: in a 24-student classroom, quick rug talk and raised hands settle Friday's art project in five minutes; across a 450-student school, representatives, budgets, and safety checks add structure; and in an 18,000-resident town council, formal steps—posted agendas, public comment, written ordinances, and recorded roll-call votes—protect fairness because thousands of people cannot fit on one classroom rug and town laws affect taxes and safety for years.",
    guided: {
      prompt: "Look at the three-row comparison chart. What is ONE concrete way the Town Council's procedure is more formal than the Classroom's procedure, and why?",
      choices: [
        "The Town Council skips letting anyone speak so meetings end in two minutes",
        "The Town Council posts written agendas in advance and records official roll-call votes because its laws affect 18,000 residents who cannot all meet informally on a rug",
        "The Town Council uses a random coin toss while third-grade classrooms write official ordinances",
      ],
      correct: 1,
      hint: "Compare the written steps and group size in Row 3 (Town Council) against Row 1 (Classroom).",
    },
    practice: {
      prompt: "Why does a whole-school decision—like changing cafeteria lunch dismissal routes for 450 students—use student representatives and principal safety reviews instead of asking every student to shout ideas at once in the hallway?",
      choices: [
        "Because elementary students are never allowed to share ideas with teachers",
        "Because shouting in the hallway always produces quieter cafeteria lines",
        "Because 450 people cannot hold one informal chat together, so structured channels gather student input while ensuring safety rules are checked",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each decision-making procedure to the setting where it fits best.",
      pairs: [
        ["Raising hands on the rug to choose a 15-minute indoor recess game", "Classroom setting"],
        ["Elected class reps meeting with the principal to pick an all-school read-a-thon theme", "Whole-school setting"],
        ["Publishing a public notice, holding hearings, and taking a recorded roll-call vote on zoning", "Town council setting"],
        ["Taking a quick partner vote on whether to draw maps with markers or colored pencils", "Classroom setting"],
      ],
    },
    check: {
      prompt: "Liam fills out a comparison chart and writes under Town Council: 'Members just chat casually at lunch and change town traffic laws without writing anything down.' Why is Liam's entry inaccurate for democratic local government?",
      choices: [
        "Town councils must follow formal public procedures—posted agendas, open meetings, and written recorded votes—so all residents know what is being decided and can speak before laws pass",
        "Town council members are legally required to make every decision by raising hands inside a third-grade classroom",
        "Town councils never vote on traffic laws; only school principals write town traffic ordinances",
      ],
      correct: 0,
    },
    reteach:
      "Line up three boxes from smallest to largest: Classroom (about 25 people) -> School (about 450 people) -> Town (thousands of people). Under each box write WHO decides and HOW they decide. Notice the staircase pattern: as the number of people and the long-term impact grow bigger, the procedure climbs higher in formality—from a quick hand raise, to class reps plus school leaders, to posted agendas, public hearings, and written recorded votes.",
    transfer: {
      setting: "comparing a neighborhood club and city hall",
      prompt: "A six-member neighborhood chess club picks its next Saturday snack by asking everyone around one kitchen table, whereas the City Parks Commission spends three public meetings with posted plans and recorded votes before rebuilding a bridge. Why does the City Parks Commission use that more formal process?",
      choices: [
        "Because chess club members do not like eating snacks outdoors",
        "Because bridge construction uses no city money and involves only six neighbors",
        "Because a public bridge spends community tax funds and affects thousands of drivers and walkers for decades, requiring transparent notice, public input, and official records",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare who decides and how across (1) Room 9 choosing a class song, (2) Oak Elementary setting hallway walk rules, and (3) Pine City passing a winter parking ordinance. Which summary completes the comparison accurately and explains why the city procedure is most formal?",
      choices: [
        "Room 9 votes informally by raised hands, Oak Elementary blends student-council input with principal review, and Pine City posts agendas, hears public comment, and records roll-call votes—more formal because thousands of residents and enforceable fines are at stake",
        "All three settings must post legal newspaper notices two weeks ahead before choosing a class song",
        "Pine City uses the least formal method because council members raise hands privately without agendas or records",
      ],
      correct: 0,
      rubric: {
        what: "comparing decision-making procedures across classroom, school, and town council and explaining why town procedures are more formal",
        notYet: "Treats classroom, school, and town decisions as identical or cannot identify who decides in each setting.",
        partly: "Completes who decides and how across the three settings accurately, needing a cue to explain why town procedures require greater formality.",
        yes: "Accurately compares who decides and how across classroom, school, and town council, and clearly explains how group size, public funds, and legal impact make town procedures more formal.",
      },
    },
  },

  "c3.3.d2.civ.12": {
    materials: "two-way arrow civics board (Laws Change Society <-> People Change Laws), real-world case cards (seat belts, curbside recycling, resident petition), and timeline slips",
    stimulus:
      "Two Civic Case Cards — Maplewood\n• Card 1 (A Law Changes Everyday Habits): In 1986, the state passed a mandatory seat-belt law. Before the law, only 2 out of 10 drivers buckled up; within five years, 8 out of 10 drivers clicked their belts automatically every ride.\n• Card 2 (Residents Change a Local Rule): In 2021, Maplewood barred backyard vegetable gardens in front yards. Neighbors collected 650 signatures on a petition, brought photos of tidy edible gardens to City Hall, and convinced the council to rewrite the ordinance so front-yard gardens are now legal.",
    teach:
      "Rules and society shape each other like a two-way street: laws change how people behave every day, AND ordinary people can organize to change outdated or unfair laws. Look at Maplewood's two case cards: when the state passed a seat-belt law, everyday car habits transformed as clicking a seat belt became second nature for nearly every family. Going the other way, when residents felt a ban on front-yard vegetable gardens made no sense for sunny small lots, they did not simply shrug—they gathered 650 petition signatures, presented evidence at City Hall, and persuaded lawmakers to rewrite the local rule.",
    guided: {
      prompt: "Look at Card 1 and Card 2 from Maplewood. Which statement accurately describes BOTH directions of the two-way street between laws and people?",
      choices: [
        "Once a town writes a rule, residents can never ask elected leaders to change it",
        "Seat-belt laws had zero effect on drivers, and only front-yard gardens ever change behavior",
        "The seat-belt law changed everyday driving habits from 2-in-10 to 8-in-10 buckling up, while residents used a 650-signature petition to change the front-yard garden ordinance",
      ],
      correct: 2,
      hint: "Connect Card 1 (law -> habit change) and Card 2 (residents -> rule change) together.",
    },
    practice: {
      prompt: "In 2010, Harbor City passed a curbside recycling law providing blue bins and charging extra for unsorted trash bags. Soon, most households began rinsing cans, sorting paper, and cutting landfill waste in half. What does this story illustrate?",
      choices: [
        "How a new community law changed everyday household routines across the city",
        "How residents abolished recycling bins by refusing to sort paper",
        "How laws can only change highway driving and never home habits",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each civic story into whether it shows a law changing everyday behavior or people working to change a rule or law.",
      pairs: [
        ["After a city adds a 10-cent paper-bag fee, shoppers start bringing reusable cloth totes", "Law changes everyday behavior"],
        ["Students collect 300 signatures asking the town council to allow skateboards on the paved park loop", "People work to change a law"],
        ["After a smoke-free restaurant law takes effect, families dine indoors in clean air", "Law changes everyday behavior"],
        ["Neighbors present traffic-count charts at a hearing to lower their street's speed limit from 35 to 25 mph", "People work to change a law"],
      ],
    },
    check: {
      prompt: "After a school district barred students from bringing reusable water bottles into classrooms because of spills, fourth and third graders surveyed classmates, tested leak-proof flip-top bottles, and presented a written proposal to the school board, which updated the policy. What changed and how?",
      choices: [
        "Students secretly broke the rule until the school closed down",
        "Students gathered evidence and presented a practical proposal, convincing the school board to change the rule to allow spill-proof water bottles",
        "The school board passed the ban after students asked for fewer water fountains",
      ],
      correct: 1,
    },
    reteach:
      "Draw two bold arrows pointing in opposite directions between a box labeled LAWS and a box labeled PEOPLE. Above the top arrow (LAWS -> PEOPLE) write: 'A new rule changes what people do daily' (like buckling seat belts or sorting blue recycling bins). Below the bottom arrow (PEOPLE -> LAWS) write: 'Residents petition, speak up, and vote to update a rule' (like Maplewood's 650-signature garden petition). Whenever you hear a civics story, point to which arrow is in motion!",
    transfer: {
      setting: "reading a local town-hall news brief",
      prompt: "In Cedar Falls, residents noticed that an old 1970 ordinance banned food trucks from parking near the riverfront park even during summer concerts. Local chefs and families gathered 480 signatures, spoke at two council hearings, and won a new permit rule allowing four inspected food trucks on concert nights. Which summary accurately retells what happened?",
      choices: [
        "A 1970 law forced every resident to open a riverfront concert hall",
        "Residents and chefs organized a 480-signature petition and public testimony to persuade the city council to rewrite the outdated food-truck ban into a concert permit rule",
        "Food trucks started parking without asking anyone, so the council repealed all park safety rules",
      ],
      correct: 1,
    },
    show: {
      prompt: "A classmate says, 'Laws are a one-way street—government tells people what to do, and ordinary citizens have no way to update rules.' Which response uses concrete evidence to show BOTH halves of how laws and people change each other?",
      choices: [
        "Agree with the classmate because citizens can never submit petitions to a city council",
        "Argue that laws never change everyday habits like wearing seat belts or recycling cans",
        "Explain that laws truly reshape daily habits—such as curbside recycling laws increasing household sorting—AND residents can petition and testify at hearings to rewrite outdated local rules like a front-yard garden ban",
      ],
      correct: 2,
      rubric: {
        what: "explaining both how laws change everyday behavior and how residents organize to change local rules or laws",
        notYet: "Describes only one direction or suggests citizens cannot influence laws or that laws do not affect daily routines.",
        partly: "Gives a clear example of either a law changing behavior or residents changing a rule, needing a cue to add the other direction.",
        yes: "Clearly explains a concrete example of a law changing daily behavior and accurately retells a case of residents petitioning or organizing to change a rule.",
      },
    },
  },

  "c3.3.d2.civ.13": {
    materials: "four-step policy-cycle flow cards (Problem Noticed, Ideas Proposed, Decision Made, Plan Carried Out) and local case strips",
    stimulus:
      "Brookside Safe-Walk Policy Story (Unordered Cards)\n• Card W (Plan Carried Out): Public works crews paint bright crosswalks, install flashing beacons, and assign a crossing guard every morning.\n• Card X (Problem Noticed): Parents and teachers document twelve near-misses where fast cars fail to stop for walkers at Birch & 4th Street.\n• Card Y (Decision Made): City council votes 5–0 to approve the flashing-beacon crosswalk and crossing-guard budget.\n• Card Z (Ideas Proposed): Engineers and neighbors propose three fixes: a pedestrian tunnel, a full traffic light, or flashing crosswalk beacons plus a crossing guard.",
    teach:
      "Public policies do not appear out of thin air—communities develop them step by step to solve a shared public problem. Follow the four-step policy cycle using Brookside's crosswalk story: (1) Problem Noticed—residents spot and document a shared danger, like near-misses at Birch & 4th; (2) Ideas Proposed—citizens and experts brainstorm workable solutions; (3) Decision Made—elected officials weigh costs and vote on one plan; and (4) Plan Carried Out—public workers put the policy into action by painting crosswalks and hiring the crossing guard. Tracing all four steps also lets you look backward at any finished policy and name the exact public problem it was created to solve.",
    guided: {
      prompt: "Put the four Brookside Safe-Walk Policy Story cards into the exact order of the policy cycle from first to last.",
      choices: [
        "Card X (Problem Noticed) -> Card Z (Ideas Proposed) -> Card Y (Decision Made) -> Card W (Plan Carried Out)",
        "Card Z (Ideas Proposed) -> Card X (Problem Noticed) -> Card W (Plan Carried Out) -> Card Y (Decision Made)",
        "Card W (Plan Carried Out) -> Card Y (Decision Made) -> Card Z (Ideas Proposed) -> Card X (Problem Noticed)",
      ],
      correct: 0,
      hint: "Start with discovering the safety problem, then brainstorming fixes, then voting, and finish with crews building it.",
    },
    practice: {
      prompt: "A town passes a new policy setting up free shade tents, misting fans, and chilled water stations at all three public parks whenever July temperatures climb above 95°F. What shared public problem was this policy developed to fix?",
      choices: [
        "Winter ice coating park sledding hills in January",
        "Residents and children risking heat exhaustion and dehydration outdoors during severe summer heat waves",
        "Park visitors struggling to find winter coats in July",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each event from Cedarville's creek-cleanup policy to its exact step in the four-stage policy cycle.",
      pairs: [
        ["Students count 90 plastic bottles washed onto Mill Creek banks after a storm", "1. Problem noticed"],
        ["Neighbors suggest mesh storm-drain filters and monthly volunteer cleanups", "2. Ideas proposed"],
        ["The town board votes to fund 30 storm-drain mesh filters this spring", "3. Decision made"],
        ["Sanitation crews bolt mesh baskets into drains and empty debris weekly", "4. Plan carried out"],
      ],
    },
    check: {
      prompt: "In Lakeview, winter snowplows accidentally bury neighborhood fire hydrants, making them hard for firefighters to find. Neighbors propose a 'Sign-Up-to-Shovel-a-Hydrant' program and a tall orange flag rule. The council approves the orange flags and volunteer map. Which action represents Step 4 (Plan Carried Out)?",
      choices: [
        "Neighbors first noticing that snowbanks hid five hydrants on Oak Lane",
        "Council members still debating whether orange or purple flags cost less",
        "Public works crews attaching bright orange flags to every hydrant and volunteers shoveling a three-foot circle after each snowfall",
      ],
      correct: 2,
    },
    reteach:
      "Tap four boxes across your desk like stepping-stones: 1. SPOT (Problem noticed) -> 2. THINK (Ideas proposed) -> 3. PICK (Decision made) -> 4. DO (Plan carried out). You cannot build a bridge (DO) before leaders approve it (PICK), and leaders cannot pick a fix before someone notices the problem (SPOT) and suggests ideas (THINK). And if you are handed a finished policy first, jump straight back to Box 1 and ask: 'What real trouble would people face without this plan?'",
    transfer: {
      setting: "evaluating a county library policy notice",
      prompt: "Elm County launches a 'Books-by-Bus' mobile library van visiting four rural farm villages every Wednesday afternoon. Which public problem was this county policy most likely created to address?",
      choices: [
        "Families in outlying rural villages lived too far from the main downtown library to check out books regularly",
        "Downtown library shelves had zero books left to lend to city walkers",
        "County bus drivers wanted to race tractors along dirt farm lanes",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this mixed-up policy story from Sunview: (A) City crews place locked composting bins outside apartments and run Tuesday pickups. (B) Compost piles in landfills were producing foul odors and wasting rich garden scraps. (C) City council approves a neighborhood food-scrap collection policy. (D) Residents and waste planners propose curbside bins or drop-off kiosks. Which choice orders all four steps accurately AND identifies the public problem?",
      choices: [
        "Order: C -> B -> A -> D; problem solved: apartment hallways needed brighter paint",
        "Order: B (Problem noticed) -> D (Ideas proposed) -> C (Decision made) -> A (Plan carried out); problem solved: food scraps causing landfill odors and wasted organic matter",
        "Order: A -> C -> D -> B; problem solved: residents lacked Tuesdays on their calendars",
      ],
      correct: 1,
      rubric: {
        what: "ordering the four stages of public policy development and identifying the public problem a policy addresses",
        notYet: "Places policy stages out of logical sequence or cannot link a described government plan to the community problem it addresses.",
        partly: "Orders the four stages accurately or identifies the target public problem, needing a cue to complete both parts cleanly.",
        yes: "Accurately orders problem noticed, ideas proposed, decision made, and plan carried out, and clearly identifies the public problem behind a described policy.",
      },
    },
  },

  "c3.3.d2.civ.14": {
    materials: "Then-and-Now Civic Action cards (historical & contemporary examples), civic-method badges (Petition, Volunteering, Voting, Boycott/Letter-Writing), and comparison mats",
    stimulus:
      "Organizing for Better Communities — Past & Present\n• Historical Example (1889, Chicago): Jane Addams and Ellen Gates Starr opened Hull-House, organizing neighborhood volunteers, classes, and city petitions to win Chicago's first public playground and better garbage collection.\n• Present-Day Example (Today, Local Towns): Youth and adult volunteers gather petition signatures, speak at city hearings, and vote in local elections to fund protected bike lanes and community food pantries.",
    teach:
      "Across both past and present, ordinary people—not just presidents or governors—have improved where they live by organizing together. Historically, community leaders like Jane Addams and Hull-House neighbors in 1889 used volunteering, neighborhood meetings, and petitions to bring playgrounds and cleaner streets to crowded Chicago blocks, while women suffragists marched and petitioned for decades to win voting rights in 1920. Today, residents still use time-tested civic tools alongside new ones—signing online or paper petitions, volunteering for river cleanups, speaking at town meetings, and voting on local school or park ballots. Naming both the community improvement and the specific civic method shows how civic change actually happens.",
    guided: {
      prompt: "Look at the Organizing for Better Communities card. What civic methods did Jane Addams and Hull-House neighbors use in the 1880s–1890s to improve their Chicago neighborhood?",
      choices: [
        "They waited quietly indoors hoping playgrounds would build themselves without residents speaking up",
        "They organized neighborhood volunteers, hosted community meetings, and petitioned city officials for playgrounds and cleaner streets",
        "They outlawed public parks across Illinois by signing a private secret contract",
      ],
      correct: 1,
      hint: "Look closely at the actions listed under the 1889 Chicago Hull-House example.",
    },
    practice: {
      prompt: "Which pairing accurately matches ONE historical example and ONE present-day example of people organizing to improve their communities, naming the civic method in each?",
      choices: [
        "Historical: astronauts landing on Mars in 1820; Present-day: ignoring town elections completely",
        "Historical: passing a math quiz in 1910; Present-day: painting your own bedroom ceiling",
        "Historical: 1913 suffragists marching and submitting petitions to win women's voting rights; Present-day: neighbors volunteering on Saturdays and voting on a town ballot to build a community garden",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each historical or contemporary community-change action to the specific civic method being used.",
      pairs: [
        ["Collecting 800 resident signatures asking the city to save an old neighborhood theater", "Petitioning"],
        ["Forty students and parents planting native marsh grass along an eroded creek bank", "Volunteering"],
        ["Casting ballots on Election Day to approve a local public library renovation bond", "Voting"],
        ["Writing factual letters to state lawmakers urging safe drinking-water testing in schools", "Contacting elected representatives"],
      ],
    },
    check: {
      prompt: "In 1955–1956, residents of Montgomery, Alabama organized a peaceful bus boycott and carpool network for over a year to end unfair bus segregation laws. Today, third graders and families organize a letter-writing and petition drive asking their town to install Braille signs at park trails. What do both examples share?",
      choices: [
        "Both show ordinary community members using peaceful, organized civic methods to win fairer public conditions",
        "Both happened exclusively through smartphone apps invented in the 1950s",
        "Both relied on a single person working in total secrecy without involving neighbors",
      ],
      correct: 0,
    },
    reteach:
      "Build a two-row Civic Action Chart: Row 1 is 'Then (Historical)' and Row 2 is 'Now (Present Day).' Across both rows, fill in three columns: Who organized? What improvement did they seek? Which civic method did they use (petitioning, volunteering, voting, peaceful marching, or writing leaders)? Seeing the exact same civic methods show up in both rows proves that tools used a century ago still empower communities today.",
    transfer: {
      setting: "designing a civics hall display at school",
      prompt: "Your class mounts a hallway board titled 'Citizens Make Change: Then & Now.' Panel 1 shows 1960s community residents forming neighborhood tree-planting volunteer brigades to cool city blocks. Which Panel 2 card best completes the board with a present-day example and a clear civic method?",
      choices: [
        "A photo of an empty parking garage with no people or community organization described",
        "A fictional comic about superheroes lifting an entire city into outer space",
        "A photo of local high-school and elementary families circulating a petition and speaking at a city council hearing to fund shaded bus-stop benches today",
      ],
      correct: 2,
    },
    show: {
      prompt: "Your teacher asks for one historical example and one present-day example of people organizing to improve their community, clearly naming the civic method used in each. Which student response fulfills both parts accurately?",
      choices: [
        "Historically, Jane Addams and Chicago neighbors used volunteering and city petitions in the 1890s to win public playgrounds; today, residents use local voting and weekend volunteering to fund and maintain neighborhood food pantries",
        "Historically, people never tried to improve towns before computers existed; today, only mayors are allowed to volunteer",
        "Historically, kings gave away parks without petitions; today, people change communities by refusing to vote",
      ],
      correct: 0,
      rubric: {
        what: "giving one historical and one present-day example of community organizing and naming the civic method used in each",
        notYet: "Gives only one time period, uses a non-civic private example, or omits the method people used to organize.",
        partly: "Describes both a historical and contemporary improvement accurately, needing a cue to name the specific civic method (petition, volunteering, voting) in each.",
        yes: "Clearly describes one accurate historical and one present-day example of people organizing for community improvement and names the exact civic method used in each.",
      },
    },
  },

  "c3.3.d2.civ.3": {
    materials: "rule-origin cards (School Rule, Town Ordinance, U.S. Constitution), constitutional-protection scenario slips, and matching mats",
    stimulus:
      "Where Rules, Laws, and Constitutional Protections Come From\n• School Rule ('Walk calmly in hallways'): Created by the principal, teachers, and student council so everyone moves between classes without collisions.\n• Community Law ('Yield to walkers in marked crosswalks'): Created by elected town or state lawmakers to protect pedestrians from traffic.\n• U.S. Constitutional Provision (Bill of Rights, 1791): Written by the nation's founders and ratified by the states to protect fundamental freedoms—such as Free Speech (First Amendment) and Fair Trials by Jury (Sixth Amendment).",
    teach:
      "Rules and laws come from different authorities depending on who they cover, yet all fair rules share a clear purpose: keeping people safe and protecting rights. A school rule like walking calmly in hallways comes from school leaders and teachers to keep students safe inside the building; a community law like yielding at crosswalks comes from elected city or state lawmakers to protect residents on public roads; and the U.S. Constitution—our nation's highest written framework—comes from the American people through its founders and state ratification to guarantee core freedoms like free speech and fair trials that no local or national official can take away.",
    guided: {
      prompt: "Look at the stimulus chart. A newspaper editor prints an article respectfully criticizing the town's new parking fee, and town officials cannot arrest the editor for sharing that view. Which U.S. constitutional idea protects this scenario?",
      choices: [
        "A school hallway walking rule written by the third-grade teachers",
        "A local bicycle-parking fee ordinance passed last Tuesday",
        "Free speech and freedom of the press under the First Amendment of the U.S. Constitution",
      ],
      correct: 2,
      hint: "Look under the U.S. Constitutional Provision bullet for the protection covering speaking and publishing opinions.",
    },
    practice: {
      prompt: "Marcus is accused of breaking a town park fence, though he says he was at baseball practice across town. Under the U.S. Constitution, he has the right to hear the exact charge, share witnesses, and have an impartial jury decide the case rather than being punished immediately without a hearing. Which constitutional provision protects Marcus?",
      choices: [
        "The constitutional right to a fair trial (Sixth Amendment)",
        "A school cafeteria rule about stacking lunch trays neatly",
        "A city zoning map showing where grocery stores can open",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each rule, law, or constitutional protection to both who created it and what it protects.",
      pairs: [
        ["Keep hands to yourself on the school playground", "Made by school leaders & staff — protects student safety at recess"],
        ["No dumping yard chemicals into town storm drains", "Made by elected city lawmakers — protects clean local water"],
        ["Citizens may gather peacefully on the courthouse lawn to protest a tax", "U.S. Constitution (First Amendment) — protects peaceful assembly & speech"],
        ["A person accused of a crime receives a public hearing with an impartial jury", "U.S. Constitution (Sixth Amendment) — protects fair trials"],
      ],
    },
    check: {
      prompt: "Elena explains the origin and purpose of two rules: 'Our classroom silent-reading rule was created by our teacher and class to protect everyone's focus, and our town's fire-lane parking law was passed by the elected city council so fire trucks can reach buildings.' Why is Elena's explanation complete?",
      choices: [
        "Because she guessed that the U.S. President wrote her classroom silent-reading rule",
        "Because for both the school rule and the community law, she named who created it AND the exact purpose it protects",
        "Because she claimed neither rule serves any real purpose for students or neighbors",
      ],
      correct: 1,
    },
    reteach:
      "Stack three nesting cups from smallest to biggest: Small Cup = School Rule (made by principal, teachers, and students for a safe learning space). Medium Cup = Community Law (made by elected city or state lawmakers for public safety and fairness in town). Giant Cup = U.S. Constitution (America's highest law, ratified by the states to protect big rights like free speech, peaceful assembly, and fair trials across the entire country). Always check two things: WHO made it, and WHAT does it protect?",
    transfer: {
      setting: "at a neighborhood town-hall listening session",
      prompt: "Dozens of residents hold handmade signs outside City Hall peacefully asking officials to keep the local swimming pool open in August. A passerby asks why police protect their right to stand there instead of telling them to leave. Which constitutional principle explains this?",
      choices: [
        "A neighborhood swim-team rule written by lifeguards",
        "The U.S. Constitution's First Amendment protects peaceful assembly and free speech so citizens can voice concerns to government",
        "A federal rule requiring every town swimming pool to close in August",
      ],
      correct: 1,
    },
    show: {
      prompt: "Pair each example with its true origin and purpose: (1) Library whisper rule, (2) Town crosswalk yield law, (3) Constitutional guarantee of fair jury trials. Which student response explains all three accurately?",
      choices: [
        "All three were created by the U.S. Supreme Court solely to raise money for books",
        "School librarians made the crosswalk law, city mayors wrote the U.S. Constitution, and Congress wrote the library whisper rule",
        "The school made the whisper rule so readers can focus, elected lawmakers passed the crosswalk law to keep walkers safe, and the U.S. Constitution established fair jury trials so accused citizens get impartial justice",
      ],
      correct: 2,
      rubric: {
        what: "explaining the origin and purpose of school rules and community laws and matching constitutional provisions to scenarios they protect",
        notYet: "Confuses who makes school rules, local laws, and constitutional rights, or cannot link free speech or fair trials to a scenario.",
        partly: "Identifies either the origins/purposes of local rules or a constitutional right accurately, needing a cue to connect both accurately.",
        yes: "Accurately names who created a school rule and a community law along with their purposes, and matches constitutional ideas like free speech and fair trials to concrete scenarios.",
      },
    },
  },

  "c3.3.d2.civ.4": {
    materials: "Duty-and-Freedom two-column cards, club-charter scenario strips, and rule-drafting mats",
    stimulus:
      "Third-Grade Makerspace Club Charter — Rule #2\n'Clean up tools and return scissors and glue to the supply caddy five minutes before club ends.'\n• Responsibility (Duty) Created: Every member must spend five minutes putting shared tools back in order.\n• Freedom Protected: Every member stays free to find sharp, working tools right away at the next meeting instead of wasting club time searching.",
    teach:
      "At first glance, group rules can sound like a list of chores—yet well-designed group rules always have two sides working together like two faces of a coin: they create a shared responsibility (duty) AND protect an important freedom for everyone in the group. Look at Makerspace Club Rule #2: asking members to tidy tools creates a clear duty, and in return it protects everyone's freedom to jump straight into building projects next week. Without duties, one person's mess or interruption takes away other people's freedom to learn, speak, or play. When drafting a fair club or class rule, always label both the duty it asks of members and the freedom it shields.",
    guided: {
      prompt: "Look at the Makerspace Club Charter. Now consider a class discussion rule: 'Listen quietly without interrupting while another classmate is speaking.' What duty does it create, and what freedom does it protect?",
      choices: [
        "Duty: wait your turn and listen respectfully; Freedom protected: every classmate is free to share ideas clearly and be heard",
        "Duty: nobody may ever share an opinion; Freedom protected: only the tallest student gets to talk",
        "Duty: leave tools on the floor; Freedom protected: skipping math lessons",
      ],
      correct: 0,
      hint: "Name what listeners must do (their duty) and what speakers become free to do because listeners keep that duty.",
    },
    practice: {
      prompt: "In the after-school board-game club, two fast players keep grabbing the most popular chess set every single day, leaving newer members never able to try chess. Which fair club rule best solves this problem while clearly balancing duty and freedom?",
      choices: [
        "Lock the chess set in a closet forever so no member can play chess",
        "Create a rotating sign-up chart (duty: take turns and reset pieces after one game; freedom protected: every club member gets fair access to play chess)",
        "Let whoever runs through the hallway doorway first keep the chess set all month",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each group rule to the specific freedom it protects when members fulfill its duty.",
      pairs: [
        ["Return borrowed classroom library books within two weeks", "Freedom for every classmate to discover and read popular books"],
        ["Keep personal backpacks tucked under desks off the aisle", "Freedom to walk safely around the room without tripping"],
        ["Share science microscope stations for five minutes per partner", "Freedom for every student to observe specimens up close"],
        ["Speak politely when disagreeing during student-council debates", "Freedom for members to voice honest ideas without fear of teasing"],
      ],
    },
    check: {
      prompt: "During robotics club, Devon says, 'Rules only take freedoms away—if we had zero rules, we would all be totally free!' Using the two-sided rule model, how can a teammate respond?",
      choices: [
        "Agree that total chaos always helps teams share fragile robot sensors safely",
        "Explain that rules are only meant to give club captains extra chores",
        "Point out that without duties like charging batteries and sharing build kits, one person could hog or break equipment and take away everyone else's freedom to build robots",
      ],
      correct: 2,
    },
    reteach:
      "Fold an index card in half to make a two-door flip card. On the left flap write 'OUR DUTY (What we each promise to do).' On the right flap write 'OUR FREEDOM (What everyone gets to enjoy safely).' Test any rule on the card: for 'Check out sports balls and return them to the bin at the whistle,' the left flap says 'Bring the ball back to the bin,' and the right flap says 'Everyone stays free to play soccer and four-square tomorrow.' A fair rule always fills both flaps!",
    transfer: {
      setting: "setting guidelines for a neighborhood bike-lending shed",
      prompt: "Families on Maple Court build a shared tool-and-bike-pump shed. After tools go missing twice, neighbors agree on a sign-out clipboard rule: write your house number when borrowing a pump or wrench and return it by sundown. Which statement accurately labels this rule's duty and protected freedom?",
      choices: [
        "Duty: sign the clipboard and return tools by sundown; Freedom protected: every neighbor remains free to fix flat tires reliably whenever needed",
        "Duty: buy a brand-new wrench every week; Freedom protected: never lending tools to neighbors",
        "Duty: lock out kids under age 12; Freedom protected: throwing away the sign-out clipboard",
      ],
      correct: 0,
    },
    show: {
      prompt: "Problem in Room 16's Art Studio: Paintbrushes are left unwashed in cups, ruining the bristles for the next table group. Which rule best fixes the problem and accurately labels BOTH the responsibility created and the freedom protected?",
      choices: [
        "Rule: Ban watercolor painting for the rest of the year so nobody has any duty or freedom",
        "Rule: Rinse brushes clean and lay them flat on the drying rack before cleanup ends — Duty: every artist washes their own brushes; Freedom protected: every classmate remains free to paint with soft, clean brushes next session",
        "Rule: Let one volunteer wash all thirty brushes while everyone else leaves early — Duty: none; Freedom protected: leaving paint jars uncapped",
      ],
      correct: 1,
      rubric: {
        what: "explaining how group rules create responsibilities while protecting freedoms and selecting a balanced rule for a group problem",
        notYet: "Names a rule without identifying either the duty it asks of members or the freedom it protects for the group.",
        partly: "Selects a fair rule for a group problem and identifies either its duty or its protected freedom, needing a cue to label both sides.",
        yes: "Clearly labels both the responsibility created and the freedom protected by a group rule and applies this balance to solve a new group problem fairly.",
      },
    },
  },

  "c3.3.d2.civ.5": {
    materials: "three-tier government structure diagram (Local, State, National), constitutional charter cards, and leadership-selection comparison chart",
    stimulus:
      "How the U.S. Federal System Divides Jobs (Guided by U.S. & State Constitutions)\n• Local Government (City/Town Charter): Runs neighborhood fire stations, public libraries, and city streets.\n• State Government (State Constitution): Issues driver's licenses, funds public universities, and maintains state highways.\n• National Government (U.S. Constitution): Prints U.S. money, runs the postal service, and leads national defense and treaties.\nComparing Two Systems for Choosing Leaders:\n• Constitutional Republic (like the U.S.): Citizens vote in scheduled elections to choose representatives and presidents.\n• Hereditary Monarchy (historical kingdoms): Leadership passes down within one royal family from parent to child rather than by citizen ballot.",
    teach:
      "Constitutions act like blueprints that explain where a government's authority comes from and how its jobs are organized. Under the U.S. Constitution and state constitutions, American government operates on three connected levels—local cities handle neighborhood fire trucks and libraries, state governments handle driver's licenses and state highways, and the national government handles U.S. currency, mail, and treaties with other countries. Looking beyond the United States also shows that nations organize leadership differently: in a constitutional republic, voters choose leaders in regular elections, whereas in a traditional hereditary monarchy, the crown passes inside one royal family instead of through citizen votes.",
    guided: {
      prompt: "Use the three-tier diagram in the stimulus. Which pairing matches each U.S. government level with a job assigned to it?",
      choices: [
        "Local prints U.S. dollar bills, State signs foreign treaties, and National runs neighborhood libraries",
        "Local runs city fire stations and libraries, State issues driver's licenses and state highways, and National prints currency and negotiates foreign treaties",
        "National issues neighborhood library cards while Local commands the entire U.S. Navy",
      ],
      correct: 1,
      hint: "Check each bullet in the Federal System diagram and match the scale of the job to local, state, or national.",
    },
    practice: {
      prompt: "Read two descriptions of fictional islands: Island A chooses its prime minister and assembly every four years through adult citizen ballots under a written constitution; Island B passes the ruler's title automatically to the eldest royal child for life. How do these two government systems differ in choosing leaders?",
      choices: [
        "Both islands elect every ruler through secret citizen ballots every four years",
        "Neither island has any rule explaining who leads next",
        "Island A selects leaders through citizen elections under a representative system, whereas Island B selects leaders by royal inheritance in a hereditary monarchy",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each public service or authority to the level of U.S. government responsible for it.",
      pairs: [
        ["Maintaining town playgrounds and neighborhood snowplowing", "Local government"],
        ["Setting state teacher licenses and maintaining state park campgrounds", "State government"],
        ["Coining U.S. quarters and signing peace treaties with other nations", "National government"],
        ["Running the U.S. Postal Service across all fifty states", "National government"],
      ],
    },
    check: {
      prompt: "A state constitution explains how that state's governor, legislature, and state courts share power, while the U.S. Constitution sets the structure for the whole nation. Why do both documents matter in our federal system?",
      choices: [
        "They act as written blueprints that define each level's jobs and set clear limits so citizens know where government powers come from",
        "They prevent local cities from ever building fire stations or public parks",
        "They let one single official write local, state, and national budgets alone",
      ],
      correct: 0,
    },
    reteach:
      "Draw three stacked circles like a bullseye: inner circle = Local (your town: libraries, city streets, fire station), middle ring = State (your whole state: driver's licenses, state highways, state schools), outer ring = National (all 50 states: U.S. money, treaties, national defense). Then draw a two-column chart beside it comparing how two systems pick leaders: Column 1 'Elected Republic' = citizens vote at the ballot box; Column 2 'Hereditary Monarchy' = crown passes inside a royal family.",
    transfer: {
      setting: "touring a state capitol exhibit",
      prompt: "At the state capitol museum, an exhibit contrasts the U.S. constitutional system with an ancient absolute monarchy where one king made every rule and passed the throne to his son. What key difference in both leader selection and structure does the exhibit highlight?",
      choices: [
        "In the U.S. system one king appoints every town mayor across fifty states",
        "In the ancient monarchy citizens voted every two years for separate state governors",
        "In the U.S. system citizens elect leaders and constitutions divide jobs across local, state, and national levels, whereas in the absolute monarchy leadership passed by birth and power stayed in one ruler",
      ],
      correct: 2,
    },
    show: {
      prompt: "Complete BOTH parts of this civics summary: (1) assign one job each to local, state, and national government; (2) contrast how a parliamentary or presidential republic chooses leaders versus a hereditary monarchy. Which answer is accurate?",
      choices: [
        "Local runs city parks and fire stations, state issues driver's licenses, and national coins money and makes treaties; republics choose leaders through citizen voting while hereditary monarchies pass rule through family birth",
        "Local makes foreign treaties, state coins U.S. dollars, and national runs neighborhood swings; both republics and hereditary monarchies hold public elections for kings",
        "Only national government holds constitutional jobs, and both government systems choose leaders by lottery ticket",
      ],
      correct: 0,
      rubric: {
        what: "labeling jobs of local, state, and national governments and comparing how two government systems select leaders",
        notYet: "Assigns government functions to an unintended level or leaves out how two described government systems differ in choosing leaders.",
        partly: "Labels the three levels of U.S. government accurately, needing a cue to contrast how two systems select leaders.",
        yes: "Accurately assigns concrete jobs to local, state, and national levels and clearly contrasts how two described government systems choose who leads.",
      },
    },
  },

  "c3.3.d2.civ.6": {
    materials: "community worker role cards, shared-need matching board, and Elected vs. Appointed leader chart",
    stimulus:
      "Working Together in Oakdale — Community Workers & Leaders\n• Public Works Sanitation Crew: Collects household recycling and trash so neighborhoods stay clean and healthy.\n• School Crossing Guard: Stops morning traffic at intersections so students reach school safely.\n• Elected Mayor & Council Members: Chosen directly by Oakdale voters on Election Day to pass town budgets and ordinances.\n• Appointed Fire Chief & Library Director: Selected by the mayor and council for specialized training to lead fire safety and public libraries.",
    teach:
      "Communities run smoothly because workers, organizations, families, and public leaders divide up essential jobs that nobody could handle alone. Each community worker meets a real shared need—sanitation crews keep streets sanitary, paramedics respond to emergencies, librarians open free books and computers for all, and crossing guards protect walkers. Communities also choose local leaders in two main ways: voters elect officials like the mayor, town council, and school board on Election Day, while elected leaders appoint trained specialists like the fire chief, city engineer, or library director. Working together brings huge benefits—yet also takes coordination, funding, and listening when different groups have competing priorities.",
    guided: {
      prompt: "Look at the Oakdale community chart. How does choosing the Mayor differ from choosing the Fire Chief in Oakdale?",
      choices: [
        "The Fire Chief is chosen by a random playground raffle while the Mayor inherits the office",
        "Neither the Mayor nor the Fire Chief serves any shared community need",
        "Voters elect the Mayor directly on Election Day, whereas the elected Mayor and Council appoint the Fire Chief based on fire-safety training",
      ],
      correct: 2,
      hint: "Compare the third bullet (Elected) against the fourth bullet (Appointed) in the stimulus.",
    },
    practice: {
      prompt: "Which set of community workers is accurately matched to the shared public need each one serves?",
      choices: [
        "Water-treatment technicians ensure clean tap water, paramedics provide emergency medical care, and public librarians preserve free learning access for everyone",
        "Water-treatment technicians deliver bedtime stories, librarians plow icy highways, and paramedics sell concert tickets",
        "Community workers serve only their own households and never coordinate with neighbors",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each local leader or community worker to how they are chosen or the shared need they fulfill.",
      pairs: [
        ["School board member chosen by residents on November ballots", "Chosen by election"],
        ["City parks director hired by the mayor and council for forestry expertise", "Chosen by appointment"],
        ["Paramedic crew answering 911 calls across town", "Serves emergency health and safety"],
        ["Municipal bus driver running morning neighborhood routes", "Serves reliable shared transportation"],
      ],
    },
    check: {
      prompt: "Working together through local government and volunteer organizations helps a town accomplish big goals like running a community food pantry—yet what challenge can arise when many people cooperate?",
      choices: [
        "Cooperation guarantees nobody ever has to schedule shifts or agree on budgets",
        "Groups must coordinate schedules, share limited funds, and listen patiently when members disagree on the best plan",
        "Organizations cannot operate unless every single resident works the exact same job",
      ],
      correct: 1,
    },
    reteach:
      "Make two quick pocket charts: Pocket A is 'Community Jobs & Shared Needs'—match each worker card (librarian, paramedic, sanitation worker, bus driver) to the community need it solves (learning, emergency care, clean streets, travel). Pocket B is 'How Local Leaders Are Chosen'—put ballot-box jobs (mayor, city council, school board) under ELECTED, and hired-specialist jobs (police chief, fire chief, city engineer, library director) under APPOINTED. Remember why both exist: voters pick overall decision-makers, who then appoint trained experts.",
    transfer: {
      setting: "attending a neighborhood career fair",
      prompt: "At a third-grade community career fair, two guests introduce themselves: Ms. Lin says, 'Residents across our district voted for me last November to help set school policies.' Mr. Ortiz says, 'The mayor and city council selected me because of my civil-engineering degree to oversee safe city bridges.' How was each leader chosen?",
      choices: [
        "Both Ms. Lin and Mr. Ortiz were appointed without any election taking place",
        "Ms. Lin was chosen by voter election to the school board, while Mr. Ortiz was chosen by appointment as the city's bridge engineer",
        "Mr. Ortiz was elected by neighborhood ballots while Ms. Lin appointed herself",
      ],
      correct: 1,
    },
    show: {
      prompt: "Explain how community workers and leaders keep Cedar Springs running by selecting the response that BOTH matches three community jobs to shared needs AND accurately contrasts election with appointment.",
      choices: [
        "Sanitation workers serve libraries, fire chiefs are elected by fourth graders, and appointments mean nobody checks qualifications",
        "Only elected officials help a town, while sanitation workers, paramedics, and librarians are private hobbies",
        "Paramedics serve emergency medical care, librarians serve public learning, and sanitation crews keep neighborhoods clean; residents choose mayors and council members by election, who in turn appoint trained leaders like the fire chief",
      ],
      correct: 2,
      rubric: {
        what: "matching community jobs to the shared needs they serve and explaining election versus appointment for local leaders",
        notYet: "Names jobs without connecting them to shared community needs or cannot distinguish elected leaders from appointed leaders.",
        partly: "Matches community jobs to shared needs accurately, needing a cue to explain both election and appointment of local leaders.",
        yes: "Accurately pairs multiple community jobs with the shared needs they serve and clearly explains how local leaders are chosen through election or appointment.",
      },
    },
  },

  "c3.3.d2.civ.7": {
    materials: "group-project role badges (Note-Taker, Illustrator, Fact-Checker, Presenter), civic-virtue anchor strip (Honesty, Fairness, Respect, Service, Responsibility), and agreement tracker",
    stimulus:
      "Room 204 Group Poster Agreement — 'Rivers of Our State'\n• Role Agreements: Maya (Fact-Checker), Omar (Map Illustrator), Chloe (Caption Writer), Ben (Materials & Cleanup).\n• Team Promise: Finish your part by Thursday, listen before changing someone's work, and credit every teammate's contribution when presenting.",
    teach:
      "Democratic habits do not wait until you turn eighteen—you practice civic virtues every time you work with a classroom group. Core school civic habits include taking a fair role, keeping your team agreements, showing honesty when a mistake happens, giving teammates credit for their ideas, and serving the group even after your own slice is done. Look at Room 204's poster agreement: when Maya catches a misspelled river name and kindly checks it with Chloe instead of erasing Chloe's handwriting secretly, she practices both honesty and respect—and when Ben tells the class, 'Omar drew our accurate river map,' he practices fairness by crediting others.",
    guided: {
      prompt: "During Room 204's poster presentation, Omar points to the caption box and tells the class, 'Chloe researched and wrote all three river facts, and Maya checked every date for accuracy.' Which civic habit is Omar practicing?",
      choices: [
        "Fairness and honesty—crediting his teammates' real contributions instead of claiming all the praise himself",
        "Refusing to follow his illustrator role during the project",
        "Ignoring the team's Thursday deadline agreement",
      ],
      correct: 0,
      hint: "Notice that Omar made sure the class knew exactly what Chloe and Maya contributed to the shared poster.",
    },
    practice: {
      prompt: "While painting the group diorama, Priya accidentally spills blue watercolor on the group's mountain label. Nobody saw it happen. She immediately tells her teammates what happened, apologizes, and offers to rewrite the label neatly during free choice. Which civic virtue does Priya's action demonstrate most clearly?",
      choices: [
        "Secretiveness, because she hid the wet paper behind the bookshelf",
        "Honesty and personal responsibility, because she owned up truthfully and fixed the problem for her team",
        "Selfishness, because she blamed another table for bumping her elbow",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each classmate action during a school project to the civic virtue it demonstrates.",
      pairs: [
        ["Admitting you forgot to bring the atlas and offering to look up facts at recess", "Honesty & responsibility"],
        ["Staying five extra minutes to stack chairs and wipe tables for the whole class", "Service to the community"],
        ["Making sure a quiet teammate gets an uninterrupted turn to explain their diagram", "Fairness & respect"],
        ["Telling the teacher which partner came up with the clever timeline layout", "Crediting others' contributions"],
      ],
    },
    check: {
      prompt: "In a four-person science-and-history group, Tyler finishes coloring the border early, puts his feet up, and refuses to help his teammate tape fact cards even though the team agreed to finish the whole display together. What civic habit would improve Tyler's teamwork?",
      choices: [
        "Erasing his teammate's work so he gets to redo the whole board alone",
        "Walking out of the group so only three names stay on the poster",
        "Keeping team agreements and showing service by asking how he can assist his teammate in finishing the display",
      ],
      correct: 2,
    },
    reteach:
      "Before any group project begins, run through the Three-C Civic Checklist: (1) Commit—take one clear role and honor your agreements; (2) Credit—name what each teammate contributed so everyone's effort is seen; (3) Care—practice honesty when errors happen and offer service if a teammate falls behind. Practicing Commit, Credit, and Care turns an ordinary school table into a small, respectful democracy.",
    transfer: {
      setting: "running a school book-swap table",
      prompt: "Four third graders volunteer at the school's Saturday book-swap booth. When the librarian compliments the tidy mystery-book shelf, Devon replies, 'Nadia sorted every mystery book by author, and I made the shelf signs.' Meanwhile, Nadia helps a younger student reach a top book. Which pair of civic virtues are Devon and Nadia modeling?",
      choices: [
        "Devon models fairness and honesty by crediting Nadia's work, and Nadia models service by helping a younger visitor",
        "Devon models hogging credit, and Nadia models ignoring visitors at the booth",
        "Both students model breaking booth agreements during the book swap",
      ],
      correct: 0,
    },
    show: {
      prompt: "During a class community-map project, Sofia accepts the Fact-Checker role, finishes her five neighborhood cards on schedule, honestly tells the group when she notices a date error on her own card, and tells the class during sharing that Leo designed the map key. Which evaluation of Sofia's habits is accurate?",
      choices: [
        "Sofia broke civic agreements because admitting a date error slows down a project",
        "Sofia applied core civic habits by taking a role, keeping agreements, practicing honesty, and crediting her teammate's contribution",
        "Sofia showed no civic virtues because she did not take over every other teammate's job",
      ],
      correct: 1,
      rubric: {
        what: "applying civic virtues (taking a role, keeping agreements, crediting peers) and identifying civic virtues in classmate actions",
        notYet: "Takes credit for peers' work, skips group agreements, or cannot identify honesty, fairness, respect, or service in described school scenarios.",
        partly: "Identifies civic virtues accurately in scenarios or fulfills one role agreement, needing a cue to credit teammates or link actions to named virtues.",
        yes: "Consistently demonstrates role follow-through and peer credit in group settings and accurately identifies civic virtues such as honesty, fairness, respect, and service in classmate actions.",
      },
    },
  },

  "c3.3.d2.civ.8": {
    materials: "democratic-principle anchor cards (Equality, Liberty, Common Good), neighborhood scenario deck, and rule-purpose sorting mats",
    stimulus:
      "Three Core Democratic Principles\n• Equality: Every person receives fair, equal treatment and equal access under the rules—no group gets shut out unfairly.\n• Liberty: Individuals hold personal freedoms—such as speaking their mind, practicing their faith, or choosing hobbies—as long as they do not harm others.\n• Common Good: Choices and rules that care for the shared health, safety, and well-being of the entire community.",
    teach:
      "Fair communities do not just invent random rules—they anchor their laws in core democratic principles like equality, liberty, and the common good. Equality means opening doors fairly to everyone, such as adding wheelchair ramps so every resident can enter the public library. Liberty protects individual freedom, such as letting families choose their own books, newspapers, or place of worship without officials dictating personal beliefs. Common good puts the whole neighborhood's shared well-being first, such as conserving tap water during a summer drought so fire hydrants and hospitals never run dry. Spotting which principle a rule serves explains why fair communities keep it.",
    guided: {
      prompt: "Use the Three Core Democratic Principles card. A town installs ramps, elevators, and large-print ballots at every voting site so voters with disabilities have the exact same access as every other citizen. Which principle does this policy serve most directly?",
      choices: [
        "Ignoring public services during election years",
        "Equality, because it ensures every eligible resident receives equal access to vote",
        "Private profit, because only paying members may enter voting sites",
      ],
      correct: 1,
      hint: "Focus on the goal of giving every voter the same fair access without shutting anyone out.",
    },
    practice: {
      prompt: "During a severe August drought, Cedar Valley passes a temporary watering schedule asking every household to water lawns only twice a week so the town reservoir stays full for drinking water and firefighters. Which democratic principle does this rule serve, and how?",
      choices: [
        "Liberty, because it lets households spray unlimited water onto sidewalks all afternoon",
        "Royalty, because only the mayor's garden receives reservoir water",
        "Common good, because shared conservation protects essential drinking water and fire safety for the entire community",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each community scenario to the democratic principle it illustrates most directly.",
      pairs: [
        ["Allowing both boys and girls to join the town's public youth soccer leagues on equal terms", "Equality"],
        ["Protecting a family's freedom to worship at a church, mosque, synagogue, temple, or none at all", "Liberty"],
        ["Planting shade trees and keeping public storm drains clear so neighborhood streets do not flood", "Common good"],
        ["Protecting a student's right to write a respectful opinion letter to the town newspaper", "Liberty"],
      ],
    },
    check: {
      prompt: "A city rule guarantees that every neighborhood—whether wealthy or low-income—receives the same weekly trash pickup, paved sidewalks, and bright streetlights. Which principle explains why residents defend this rule?",
      choices: [
        "Equality, because every neighborhood deserves fair, equal public services rather than favoritism",
        "Secrecy, because city crews hide where streetlights are installed",
        "Competition, because neighborhoods must outbid each other to get paved sidewalks",
      ],
      correct: 0,
    },
    reteach:
      "Hold up three fingers for our three fair-community words. Finger 1 = EQUALITY ('Same fair chance and open doors for everyone'). Finger 2 = LIBERTY ('Personal freedom to speak, read, believe, and choose safely'). Finger 3 = COMMON GOOD ('Protecting the shared health, safety, and resources of the whole town'). Read any rule aloud and ask: 'Does it open equal doors, protect personal freedom, or guard shared town safety?' Match it straight to Finger 1, 2, or 3.",
    transfer: {
      setting: "at a neighborhood library board review",
      prompt: "Oak Park Public Library keeps three core policies: (A) anyone living in town gets a free library card regardless of background, (B) patrons may choose any age-appropriate book they wish to read without officials dictating their views, and (C) patrons return books on time so the shared shelves stay stocked for everyone. Which order matches A, B, and C to the three democratic principles?",
      choices: [
        "A = Common good, B = Equality, C = Liberty",
        "A = Liberty, B = Common good, C = Equality",
        "A = Equality, B = Liberty, C = Common good",
      ],
      correct: 2,
    },
    show: {
      prompt: "A city passes a clean-air rule requiring municipal buses to switch to low-emission engines so children with asthma and older residents can breathe healthier air near bus stops. Which response correctly names the democratic principle served and explains how?",
      choices: [
        "Common good, because reducing exhaust pollution protects the shared health and clean air of the whole neighborhood",
        "Liberty, because bus drivers can drive on any grassy playground they choose",
        "Equality, because every bus must be painted the exact same shade of purple",
      ],
      correct: 0,
      rubric: {
        what: "matching equality, liberty, and common good to community scenarios and explaining which principle a described rule serves",
        notYet: "Confuses equality, liberty, and common good or cannot link a community rule to any democratic principle.",
        partly: "Matches scenarios to equality, liberty, and common good accurately, needing a cue to explain how a specific rule serves that principle.",
        yes: "Accurately matches equality, liberty, and common good to concrete scenarios and clearly explains which principle a described community rule serves and how.",
      },
    },
  },

  "c3.3.d2.civ.9": {
    materials: "four-step deliberation mat (Share, Listen & Restate, Weigh Options & Reasons, Decide), group planning T-chart, and discussion cue cards",
    stimulus:
      "Four Steps of Deliberation — Room 11 Field-Trip Choice\n1. Share: Each student proposes an idea (Nature Center vs. History Museum).\n2. Listen & Restate: Before adding your own point, restate what a classmate just said ('So you are saying the Nature Center lets us test real pond water...').\n3. Weigh Options & Reasons: List pros and drawbacks for BOTH options on a shared planning sheet.\n4. Decide: Cast a thoughtful vote or reach agreement after weighing everyone's reasons.",
    teach:
      "Jumping straight into a quick vote before talking can leave classmates feeling unheard and overlook smart details. Deliberation is a calm, four-step way for a group to make better decisions together: Share ideas, Listen and restate a peer's point before adding your own, Weigh all options and reasons on a shared planning sheet, and only then Decide. Restating a peer's idea ('I hear Priya saying the museum has real pioneer wagons; I want to add that the nature center costs $2 less per student') proves you truly listened and helps the group build a balanced list of options and reasons before anyone votes.",
    guided: {
      prompt: "Look at the Four Steps of Deliberation in Room 11. During Step 2, Maya says, 'I like the History Museum because we can see real local artifacts from 1880.' Which response by Jordan best models the Listen & Restate step before adding his own point?",
      choices: [
        "'Whatever, museums are boring—let's just vote for the Nature Center right now!'",
        "'I did not listen to Maya, so I will repeat my own idea louder.'",
        "'I hear you saying the History Museum gives us a close look at 1880 local artifacts; I also want us to weigh that the Nature Center lets us walk outdoors along the creek.'",
      ],
      correct: 2,
      hint: "Look for the response that accurately summarizes Maya's point first and then calmly adds a new reason.",
    },
    practice: {
      prompt: "Your student council has $150 to spend on either new recess jump ropes, library graphic novels, or hallway recycling stations. Before voting, why should the group fill out a planning sheet listing all three options along with reasons for and against each?",
      choices: [
        "Listing options and reasons lets members compare benefits, costs, and how many students each choice helps so the final vote is well-informed",
        "Filling out a planning sheet guarantees the tallest option name always wins automatically",
        "Writing options down wastes discussion time because voting without reasons is always fairer",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each group discussion action to the exact deliberation step it represents.",
      pairs: [
        ["Suggesting three themes for the third-grade showcase night", "1. Share ideas"],
        ["Saying 'So Leo thinks a science fair fits our class labs—I'd like to add a map booth'", "2. Listen and restate a peer's point"],
        ["Writing pros, costs, and time needs for each option on a shared chart", "3. Weigh options and reasons"],
        ["Holding a calm ballot vote once every reason has been discussed", "4. Decide together"],
      ],
    },
    check: {
      prompt: "In a group planning meeting to pick a class service project, Sam interrupts two classmates mid-sentence and shouts, 'Hands up right now for baking cookies—let's skip writing down the other ideas!' Which two deliberation steps did Sam skip?",
      choices: [
        "Sam skipped decorating cookies and mailing invitations",
        "Sam skipped Listen & Restate (hearing peers out) and Weigh Options & Reasons (listing options and pros/cons on the planning sheet before voting)",
        "Sam followed all four deliberation steps in perfect order",
      ],
      correct: 1,
    },
    reteach:
      "Keep a four-square deliberation coaster in the center of your table: Square 1 = SHARE (put ideas on the table); Square 2 = ECHO & ADD ('You said ___; I want to add ___'); Square 3 = WEIGH (fill in the Options + Reasons planning sheet for EVERY choice); Square 4 = DECIDE (vote or agree). Never jump from Square 1 straight to Square 4—Squares 2 and 3 are where good listening turns disagreements into smart group choices.",
    transfer: {
      setting: "planning a neighborhood youth garden",
      prompt: "Six neighborhood kids meet to decide whether to plant pumpkins or cherry tomatoes in a narrow raised bed. Elena says, 'Pumpkins are super fun for autumn carving.' Which reply shows strong deliberation across both restating and weighing reasons?",
      choices: [
        "'No way, pumpkins are silly—vote for tomatoes right now!'",
        "'I hear Elena saying pumpkins would be exciting for autumn carving; let's put pumpkins and tomatoes on our planning sheet and check whether pumpkin vines fit inside our narrow bed.'",
        "'Let's skip talking about space or sunlight and pick whichever word has fewer letters.'",
      ],
      correct: 1,
    },
    show: {
      prompt: "A four-student team must decide how to present its local history report (skit, poster board, or slide deck). Which team transcript demonstrates complete deliberative process?",
      choices: [
        "Team A argues loudly for thirty seconds and lets whoever spoke last choose a skit without listening to the poster idea",
        "Team B skips discussion completely and picks a slide deck by flipping a coin before anyone shares an idea",
        "Team C shares all three formats, each member restates a peer's point before adding their own, they chart pros and prep time for all three options on their planning sheet, and then vote calmly",
      ],
      correct: 2,
      rubric: {
        what: "using deliberative steps—restating a peer's point and charting options and reasons before deciding",
        notYet: "Pushes straight to a vote or interrupts peers without restating others' ideas or weighing options and reasons.",
        partly: "Lists group options on a planning sheet or restates one peer's point, needing a cue to sustain restating and weighing before voting.",
        yes: "Consistently restates peers' viewpoints before adding new points and helps chart options and reasons thoughtfully before the group decides.",
      },
    },
  },

  // ─────────────────────────── C3 ECONOMICS (9 skills) ───────────────────────────

  "c3.3.d2.eco.10": {
    materials: "interest-rate comparison cards (Saver vs. Borrower), 100-dollar play-money grids, and one-year percentage strips",
    stimulus:
      "What a 5% Annual Interest Rate Means (5% = $5 for Every $100 Each Year)\n• For a Saver (deposits $100 in a savings account at 5%): 5% is the REWARD for saving—after 1 year, the bank adds $5 interest, bringing the balance to $105.\n• For a Borrower (takes a $100 loan at 5%): 5% is the PRICE of borrowing—after 1 year, the borrower repays the $100 loan plus $5 interest, totaling $105.",
    teach:
      "An interest rate is a percentage that tells you how much extra money is paid per year for every $100 saved or borrowed—it acts like two sides of the same coin: a reward for saving and a price for borrowing. Look at our 5% card: '5 percent' literally means 5 out of every 100, or $5 per $100 in one year. If a saver puts $100 into an account paying 5% annual interest, the bank rewards them with $5 extra after a year (total $105). If a borrower takes out a $100 loan at a 5% annual interest rate, the borrower pays $5 as the price of using the bank's money (repaying $105). Knowing the percentage rate lets you calculate one-year interest quickly on any clean multiple of $100 or $10.",
    guided: {
      prompt: "Using the 5% Annual Interest Rate guide, how does a 5% interest rate work differently for a saver versus a borrower who each start with $100 for one year?",
      choices: [
        "The saver earns $5 as a reward for saving ($105 total), while the borrower pays $5 as the price of borrowing ($105 repaid)",
        "Both the saver and the borrower pay $5 fees and end up with $95",
        "The saver loses $5 while the borrower gets a $5 bonus from the bank",
      ],
      correct: 0,
      hint: "Remember: interest is a reward earned by the saver and a fee paid by the borrower.",
    },
    practice: {
      prompt: "Nadia deposits $200 into a one-year savings certificate that pays a 5% annual interest rate ($5 for every $100). How much interest will Nadia earn after one full year, and what will her new balance be?",
      choices: [
        "$5 in interest, bringing her balance to $205",
        "$10 in interest, bringing her balance to $210",
        "$25 in interest, bringing her balance to $225",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each interest-rate situation or calculation to its accurate meaning or one-year interest amount.",
      pairs: [
        ["Interest rate on a family's home or car loan", "Price of borrowing money"],
        ["Interest rate on a youth savings account", "Reward for saving money"],
        ["One year of interest on $100 at a 4% annual rate", "$4 earned in one year"],
        ["One year of interest on $300 at a 5% annual rate", "$15 earned in one year"],
      ],
    },
    check: {
      prompt: "Carlos places $60 into a classroom savings bond that pays a 10% annual interest rate (one-tenth of the deposit, or $1 for every $10 saved). How much interest does Carlos earn in one year?",
      choices: [
        "$10 in interest because every account pays ten dollars no matter how much is saved",
        "$1 in interest because 10% always equals a single dollar",
        "$6 in interest, because $60 contains six $10 groups and each $10 earns $1 at 10%",
      ],
      correct: 2,
    },
    reteach:
      "Break any percentage interest rate into friendly $100 or $10 bundles using play bills. For a 5% rate, stack $100 play bills and set a $5 bill right on top of EACH $100 stack: one $100 stack -> $5 interest; two $100 stacks ($200) -> $10 interest; four $100 stacks ($400) -> $20 interest! For a 10% rate, set a $1 bill on top of each $10 stack ($60 -> six $10s -> $6 interest). Then check who gets the top bills: if you are SAVING, you keep them as your reward; if you are BORROWING, you pay them as the price of the loan.",
    transfer: {
      setting: "at a neighborhood bicycle-repair shop",
      prompt: "A local bike mechanic borrows $300 from a community bank at a 5% annual interest rate to buy a new wheel-truing stand. After one year, how much interest is the price of borrowing that $300, and what is the full repayment?",
      choices: [
        "$15 in interest ($5 for each $100), making the full repayment $315",
        "$5 in interest total, making the full repayment $305",
        "$30 in interest, making the full repayment $330",
      ],
      correct: 0,
    },
    show: {
      prompt: "Explain what a 5% annual interest rate means AND compute one year of savings interest on $400 at 5%. Which response gets both parts right?",
      choices: [
        "A 5% rate is a fine charged to savers; on $400 for one year, a saver loses $20 down to $380",
        "A 5% rate is the reward for saving and the price for borrowing ($5 per $100 per year); on $400 saved for one year, four $100s earn $20 in interest for a $420 total",
        "A 5% rate means adding $5 regardless of account size; on $400 saved for one year, the saver earns only $5 for a $405 total",
      ],
      correct: 1,
      rubric: {
        what: "explaining an interest rate for both savers and borrowers and computing one-year interest on a small savings amount",
        notYet: "Describes interest for only one side inaccurately or miscalculates one-year simple percentage interest on multiples of $100 or $10.",
        partly: "Explains saver/borrower meaning or computes the one-year interest accurately, needing a cue to complete the other half cleanly.",
        yes: "Clearly explains an interest rate as both the reward for saving and price of borrowing, and computes one-year interest accurately on a given savings amount.",
      },
    },
  },

  "c3.3.d2.eco.11": {
    materials: "economy vocabulary cards (Inflation, Deflation, Unemployment), family grocery-receipt comparisons (Last Year vs. This Year), and budget-shift cards",
    stimulus:
      "The Rivera Family's Weekly Grocery Receipt — Then & Now\n• Last Year: Milk $3 + Bread $3 + Apples $4 + Eggs $3 + Cereal $4 = $17 total.\n• This Year (During Inflation): Milk $4 + Bread $4 + Apples $5 + Eggs $4 + Cereal $5 = $22 total.\n• Same weekly food budget ($20): Because prices rose across nearly all items, the Rivera family now swaps brand-name cereal for oats and buys seasonal fruit to stay within $20.",
    teach:
      "Economists use three plain-idea words to describe big trends that families feel in daily life: inflation, deflation, and unemployment. Inflation happens when general prices across many everyday goods—like milk, bread, gas, and shoes—rise over time so the same $20 bill buys less than last year. Deflation is the opposite: general prices across the economy fall over time. Unemployment happens when adults who want to work and are actively looking for a job cannot find one. Watching the Rivera family's grocery receipt shows how inflation changes real household choices—families compare store brands, buy seasonal produce, or trim extra treats to make the same budget stretch.",
    guided: {
      prompt: "Look at the Rivera Family's grocery receipt comparison. Which economic term describes prices rising across milk, bread, apples, eggs, and cereal from $17 to $22, and how did it change what the family buys?",
      choices: [
        "Deflation, causing the family to buy extra brand-name cereal with leftover cash",
        "Inflation, causing the family to switch to oats and seasonal fruit so their $20 grocery budget still covers the week",
        "Unemployment, meaning the grocery store stopped selling milk and eggs entirely",
      ],
      correct: 1,
      hint: "Notice that prices across all five items went UP, pushing the family to adjust what goes in the cart.",
    },
    practice: {
      prompt: "A factory in Pine City closes its assembly line, leaving 120 skilled workers actively applying for new jobs each week without being hired yet. Which economic term accurately names this situation?",
      choices: [
        "Inflation, because factory shoes cost more at the mall",
        "Deflation, because workers stopped paying attention to price tags",
        "Unemployment, because able workers who want jobs and are looking for work do not currently have jobs",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each plain-language economic situation to Inflation, Deflation, or Unemployment.",
      pairs: [
        ["Over two years, average prices for groceries, bus fares, and haircuts all climb steadily", "Inflation"],
        ["Across many stores and months, average prices for clothes, lumber, and appliances drop steadily", "Deflation"],
        ["A trained carpenter searches and interviews for months without finding a paying job", "Unemployment"],
        ["A family's $50 grocery bill buys fewer bags of food than it bought a year ago", "Inflation"],
      ],
    },
    check: {
      prompt: "Liam says, 'My grandmother is retired and enjoys gardening instead of looking for a paid job, so she counts as part of unemployment.' Why is Liam's definition slightly off?",
      choices: [
        "Unemployment refers specifically to people who want a job and are actively looking for work, not retired people or kids who are not seeking jobs",
        "Unemployment only describes rising prices at neighborhood bakeries",
        "Grandmothers are never allowed to plant vegetable gardens during inflation",
      ],
      correct: 0,
    },
    reteach:
      "Connect each big economy word to a simple hand motion and plain phrase. Inflation = hands lifting UP like inflating a balloon ('general prices rising—your dollar buys less'). Deflation = hands pressing DOWN like letting air out of a balloon ('general prices falling across the economy'). Unemployment = holding up an empty toolbox ('people who want a job and are looking cannot find one'). Then test inflation on a real $20 family shopping list: when every price tag ticks up $1, which smart swap keeps the cart inside $20?",
    transfer: {
      setting: "planning a family snack budget at the market",
      prompt: "Over the past year, inflation lifted prices on juice boxes, crackers, yogurt, and berries at the corner grocery, while the Chen family's weekly snack budget stayed fixed at $15. Which realistic change shows how rising prices alter what a family buys?",
      choices: [
        "The Chen family ignores the price tags and pays $25 out of a $15 bill",
        "The Chen family buys twice as many expensive berries because inflation makes prices cheaper",
        "The Chen family switches from single-serve juice boxes and pricey berries to tap water in reusable bottles and lower-cost bananas so the cart stays within $15",
      ],
      correct: 2,
    },
    show: {
      prompt: "Match all three terms accurately AND describe how inflation affects a household: (1) broad rising prices, (2) broad falling prices, (3) job-seekers unable to find work. Which response is complete and accurate?",
      choices: [
        "1 = inflation, 2 = deflation, 3 = unemployment; when inflation raises prices across groceries and gas, a family on a fixed budget adjusts by choosing store brands, cooking at home more, or trimming non-essential extras",
        "1 = deflation, 2 = inflation, 3 = surplus; when inflation rises, families always get extra free items at checkout",
        "1 = unemployment, 2 = inflation, 3 = deflation; rising prices never change what families put in their grocery carts",
      ],
      correct: 0,
      rubric: {
        what: "matching inflation, deflation, and unemployment to plain-language examples and explaining how rising prices change a family's buying choices",
        notYet: "Mixes up inflation, deflation, and unemployment or cannot describe a realistic shopping adjustment when prices rise.",
        partly: "Matches all three economic terms accurately, needing a cue to explain a concrete way rising prices reshape a described family's purchases.",
        yes: "Accurately matches inflation, deflation, and unemployment to everyday examples and clearly explains how rising prices cause a family to adjust what it buys.",
      },
    },
  },

  "c3.3.d2.eco.12": {
    materials: "tax-to-service flow diagram (Property Tax -> Schools/Fire, Gas Tax -> Roads/Snowplows, Park Entry Fee -> Trails), funding cutout cards, and service-impact strips",
    stimulus:
      "Oak County Public Funding Diagram\n• Local Property Tax (paid by home & building owners) ---> Public Elementary Schools & Fire Stations\n• State Gasoline Tax (few cents per gallon bought at pumps) ---> Highway Paving, Bridges & Winter Snowplows\n• City Recreation & Pool Fees (paid by visitors/swimmers) ---> Lifeguards & Summer Pool Maintenance",
    teach:
      "Public goods and services like public schools, paved bridges, winter snowplows, and fire trucks feel free when you walk through the doors or ride the school bus—yet every single one costs real money to build, fuel, and staff. Government pays those bills primarily by collecting taxes (such as property taxes, sales taxes, income taxes, and gasoline taxes) plus user fees (like state park passes or municipal pool admission). Trace the arrows on Oak County's funding diagram: taxes flow in from residents and businesses and fund specific shared services flowing back out. If a dedicated tax disappeared without any replacement funding, the exact public service connected to that arrow could no longer be paid for.",
    guided: {
      prompt: "Trace the arrows on the Oak County Public Funding Diagram. Which tax funds highway paving, bridge repairs, and winter snowplows, and what happens if that tax disappeared with no replacement?",
      choices: [
        "City swimming pool fees fund winter snowplows, so nothing would change if gasoline taxes vanished",
        "Private toy sales fund bridges automatically even with zero taxes collected",
        "The state gasoline tax funds roads and snowplows, so if it disappeared without another funding source, Oak County could not pay crews to repave highways or plow winter snow",
      ],
      correct: 2,
      hint: "Follow the middle arrow on Oak County's diagram from the tax box to the service box.",
    },
    practice: {
      prompt: "On Oak County's funding diagram, local property taxes flow directly to public elementary schools and local fire stations. Suppose a resident asks, 'Who actually pays the salaries of third-grade teachers and firefighters?' Which answer traces the diagram accurately?",
      choices: [
        "Residents and property owners pay local property taxes to government, which uses those pooled tax dollars to pay teacher salaries, school supplies, fire trucks, and firefighters",
        "Teachers and firefighters volunteer for zero pay because schools and fire stations have no bills",
        "Only visitors buying summer swimming-pool passes pay for every school building in the county",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each public funding source to the government good or service it commonly helps pay for.",
      pairs: [
        ["Local property taxes paid by town homeowners and businesses", "Public schools, fire departments, and town libraries"],
        ["State gasoline taxes collected at fuel stations", "Highway repaving, bridges, and winter snowplows"],
        ["State park parking and campsite user fees", "Trail upkeep, park rangers, and campground restrooms"],
        ["State and local sales taxes added at retail registers", "General city and state public services like parks and transit"],
      ],
    },
    check: {
      prompt: "In Maple Town's budget diagram, a 1-cent local sales tax pays 100% of the town's public bus system and downtown streetlights. If voters repealed that 1-cent tax and added no other revenue, which outcome follows directly from the diagram?",
      choices: [
        "Maple Town would double the number of buses and streetlights for free",
        "Maple Town would lose the funding needed to run its public buses and power downtown streetlights",
        "State gasoline taxes would automatically shut down every private grocery store",
      ],
      correct: 1,
    },
    reteach:
      "Picture a community water wheel powered by two sides: 'Money Flowing In' (Taxes & Fees) and 'Services Flowing Out' (Schools, Roads, Snowplows, Fire Stations, Parks). Put your finger on one funding arrow—like Gasoline Tax -> Snowplows & Bridges—and trace it forward to see what gets paid. Now cover the Gasoline Tax box with your hand: if the water stops flowing into that pipe, the snowplows and road crews connected to that pipe lose their funding!",
    transfer: {
      setting: "reading a town budget flyer at the library",
      prompt: "A city budget diagram shows that Oakdale's Library Property Levy pays for new children's books, evening librarian hours, and free public Wi-Fi computers. A neighbor wonders why the levy appears on local tax bills. Which explanation uses the diagram accurately?",
      choices: [
        "The levy is collected so the library can charge $20 every time a child opens a picture book",
        "Pooled tax dollars from the Library Property Levy pay the library's ongoing bills for books, librarians, and computers—without it, those free public services could not be funded",
        "Libraries receive free buildings and electricity automatically without needing any city budget",
      ],
      correct: 1,
    },
    show: {
      prompt: "Trace this county budget diagram: Local Property Tax -> Public Schools & Emergency Paramedics; Gasoline Tax -> County Bridges & Snowplows; Municipal Pool Fees -> Lifeguards. Which student explanation accurately traces the diagram AND explains what happens if the Gasoline Tax disappears?",
      choices: [
        "Gasoline taxes pay for lifeguards, so if gasoline taxes disappeared, the summer pool would close while bridges repaved themselves",
        "Government prints free unlimited money for every county service, so removing taxes has zero effect on snowplows or schools",
        "Taxes and fees pool money to fund public services—property taxes fund schools and paramedics, pool fees fund lifeguards, and gasoline taxes fund bridges and snowplows, meaning county bridge repairs and snowplowing could not be paid for if the gasoline tax vanished without replacement",
      ],
      correct: 2,
      rubric: {
        what: "tracing a funding diagram from taxes and fees to government services and explaining what goes unfunded if a tax disappears",
        notYet: "Treats public services as free with no cost or misreads which tax funds which service on the diagram.",
        partly: "Traces taxes to funded services accurately on the diagram, needing a cue to explain what could not be paid for if a named tax disappeared.",
        yes: "Accurately traces taxes and fees to the public goods and services they fund and clearly explains the specific service loss if a named tax disappears.",
      },
    },
  },

  "c3.3.d2.eco.13": {
    materials: "two-column productivity charts (Hand Shovel vs. Snow Blower; Untrained vs. Trained Baker), output counter tokens, and capital/human-capital tags",
    stimulus:
      "Winter Driveway Output Comparison (Same Two-Hour Morning Shift)\n• Column A — Basic Tool (Hand Snow Shovel): One worker clears 2 driveways in two hours.\n• Column B — Better Capital Good (Motorized Snow Blower): The same worker clears 6 driveways in two hours.\nBakery Output Comparison (Same Oven, Better Training — Human Capital)\n• Before Knife-and-Dough Workshop: An apprentice shapes 15 braided rolls per hour.\n• After Practice & Bakery Training: Using the exact same hands and oven, the trained baker shapes 30 braided rolls per hour.",
    teach:
      "Productivity measures how much output a worker can produce during the same shift or workday. Businesses and workers raise productivity in two powerful ways: better capital goods (upgraded tools and machines) and improved human capital (training, practice, and sharper skills). Look at our two-column chart: swapping a hand shovel for a snow blower—a better capital good—lifts a worker's output from 2 driveways to 6 driveways in the exact same two hours. Notice the second chart too: even with zero new equipment, training a bakery worker in better dough-shaping techniques—improved human capital—doubles output from 15 to 30 rolls per hour!",
    guided: {
      prompt: "Compare Column A and Column B in the Winter Driveway chart. Why did the worker's output jump from 2 driveways to 6 driveways during the exact same two-hour shift?",
      choices: [
        "Upgrading from a hand shovel to a snow blower—a better capital good—let the worker clear three times as many driveways with the same two hours of labor",
        "Winter snow suddenly stopped falling in Column B so no driveways had snow",
        "The worker hired five extra friends in Column B while keeping only one hand shovel",
      ],
      correct: 0,
      hint: "Identify what changed between Column A and Column B—the tool (capital good) rather than the length of the shift.",
    },
    practice: {
      prompt: "Which real-world scenario shows improved HUMAN CAPITAL (training and skill)—NOT new equipment—raising how much a worker produces?",
      choices: [
        "A lawn crew replaces push mowers with wide riding tractors to mow twice as many parks",
        "A bike mechanic completes a wheel-alignment certification course and now repairs 8 bicycles a day instead of 4 using the exact same wrench rack",
        "A printing shop buys an automated folding machine that folds 500 newsletters per hour",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each productivity boost into whether it came from better Capital Goods (tools/machines) or improved Human Capital (skills/training).",
      pairs: [
        ["Switching from a hand snow shovel to a motorized snow blower", "Better capital goods"],
        ["Taking a touch-typing class so a reporter types twice as many story pages per morning", "Improved human capital"],
        ["Upgrading from a manual citrus squeezer to an electric commercial juicer", "Better capital goods"],
        ["Attending a master-gardener pruning clinic so a landscaper trims twice as many hedges accurately", "Improved human capital"],
      ],
    },
    check: {
      prompt: "At Cedar Valley Berry Farm, pickers using wooden ladders harvested 12 crates of apples per morning, and after the orchard bought wheeled hydraulic picking platforms, the same crew harvested 24 crates per morning. What drove this productivity gain?",
      choices: [
        "Fewer apples grew on the orchard trees that autumn",
        "Workers stopped coming to work in the morning",
        "Better capital goods (hydraulic platforms) reduced climbing effort and let the same crew harvest double the crates in the same morning",
      ],
      correct: 2,
    },
    reteach:
      "Make a two-column Productivity Booster card. Column 1 says 'BETTER TOOLS (Capital Goods)'—draw a snow blower next to a hand shovel: same worker, same hours, stronger machine = more output! Column 2 says 'BETTER TRAINING (Human Capital)'—draw a graduation cap or workshop notebook next to the exact same tool: same equipment, sharper worker skill = more output! Whenever you inspect an output jump, check whether the machine upgraded or the person's skill upgraded.",
    transfer: {
      setting: "at a neighborhood community print shop",
      prompt: "Maya's aunt runs a neighborhood print shop. In January, she keeps her exact same computer and printer, yet takes an evening graphic-design shortcut workshop so she can lay out 10 community flyers per afternoon instead of 5. What kind of investment raised her shop's productivity?",
      choices: [
        "Improved human capital, because new design skills and training doubled her flyer output using the exact same equipment",
        "Better capital goods, because she replaced her printer with a larger printing press",
        "Lower demand, because fewer neighbors wanted flyers printed in January",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare two woodshop updates: Update 1—replacing a hand crosscut saw with an electric miter saw raises chair-leg cuts from 10 to 40 per shift. Update 2—keeping the exact same paintbrushes while training painters in clean edging techniques raises finished rooms from 1 to 2 per day. Which explanation analyzes BOTH updates accurately?",
      choices: [
        "Both updates came strictly from better machines because training never changes worker output",
        "Update 1 raised productivity through a better capital good (electric miter saw), whereas Update 2 raised productivity through improved human capital (painter training) without changing tools",
        "Update 1 came from human training and Update 2 came from buying robotic paint sprayers",
      ],
      correct: 1,
      rubric: {
        what: "comparing output changes from better capital goods and giving an example where worker training (human capital) raises output",
        notYet: "Confuses equipment upgrades with worker training or cannot explain why output increased across the same time period.",
        partly: "Explains the output gain from better equipment accurately, needing a cue to give or recognize an example where training alone raises output.",
        yes: "Clearly explains how upgraded capital goods raise output per shift and accurately identifies or explains how worker training (human capital) raises productivity using existing tools.",
      },
    },
  },

  "c3.3.d2.eco.14": {
    materials: "world trade-route yarn map, everyday-product origin cards (sneakers, chocolate bar, bicycle), and interdependence impact slips",
    stimulus:
      "Countries Behind One Pair of Running Shoes\n• Country A (Malaysia): Harvests natural tree rubber used for bouncy shoe soles.\n• Country B (Vietnam): Cuts breathable mesh fabric and stitches and glues the finished shoes.\n• Country C (United States): Designs the arch-support blueprints and sells the shoes in neighborhood sports shops.\n• Interdependence Link: Every partner relies on the other two—none builds and sells the exact same shoe alone at the same cost.",
    teach:
      "When you inspect the tags inside everyday items—a running shoe, a chocolate bar, or a bicycle—you see economic interdependence in action: trade ties countries together so each nation relies on partners for raw materials, specialized parts, or buyers. Trace our running-shoe map: Malaysia contributes natural rubber, Vietnam contributes skilled assembly factories, and the United States contributes engineering designs and retail buyers. Because each country focuses on what it supplies well and trades across borders, every partner gains—and if that cross-border trade stopped suddenly, every partner would lose something vital: assembly factories would lack rubber soles, rubber farmers would lose buyers, and shoppers would face empty shelves or much steeper prices.",
    guided: {
      prompt: "Trace the Countries Behind One Pair of Running Shoes map. If Malaysia stopped exporting natural rubber to Vietnam's shoe factories, what would BOTH trading partners lose?",
      choices: [
        "Neither country would feel any change because Vietnam would grow rubber inside metal shoe boxes overnight",
        "Vietnam's factories would lose key rubber soles needed to finish shoes, while Malaysia's rubber growers would lose paying customers and export income",
        "Only U.S. shoppers would gain extra free running shoes from empty rubber warehouses",
      ],
      correct: 1,
      hint: "Check what each side gives up when a trade link snaps: the buyer loses needed materials, and the seller loses income from customers.",
    },
    practice: {
      prompt: "Making a single milk-chocolate bar links three countries: Ghana grows cocoa beans in its warm tropical climate, Switzerland blends and molds smooth chocolate using dairy and precision machines, and Canada imports finished bars while exporting wheat and maple products. Why does this illustrate economic interdependence?",
      choices: [
        "Because Canada grows all its own tropical cocoa beans in winter snow",
        "Because Switzerland refuses to trade with any nation outside its border",
        "Because each country contributes resources or skills suited to its place and depends on the others to complete and sell the finished product",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each country's contribution in making a student bicycle to its role in global economic interdependence.",
      pairs: [
        ["Australia mines iron ore and bauxite for lightweight metal frames", "Supplies raw natural materials"],
        ["Taiwan manufactures precision gear shifters and aluminum rims", "Supplies specialized components"],
        ["United States designs safety geometry and retails assembled bikes", "Supplies design and retail market"],
        ["All three nations lose parts or export sales if ports close", "Proof of mutual interdependence"],
      ],
    },
    check: {
      prompt: "Suppose Japan exports precision camera lenses to Mexico for tablet assembly, and Mexico exports assembled tablets and fresh avocados to Japan. If trade stopped completely between them, which statement accurately describes what EACH partner would lose?",
      choices: [
        "Mexico's assembly plants would lose camera lenses and avocado export sales, while Japan's lens makers would lose buyers and Japanese shoppers would lose Mexican tablets and avocados",
        "Only Mexico would lose anything because Japan never imports food or electronics",
        "Both countries would automatically produce double the avocados and lenses inside one week",
      ],
      correct: 0,
    },
    reteach:
      "Pin three country cards on a desk map—say Ghana (cocoa), Switzerland (chocolate processing), and the United States (shoppers & farm exports)—and stretch pieces of yarn linking all three into a triangle. Label each yarn strand with what travels along it. Now pretend to snip ONE yarn strand with your fingers! Ask two questions immediately: 'What does the receiver lose (missing ingredient or product)?' and 'What does the sender lose (missing buyers and pay)?' Whenever BOTH sides lose when a strand snaps, that is economic interdependence.",
    transfer: {
      setting: "unpacking a classroom soccer ball shipment",
      prompt: "A classroom soccer ball uses synthetic leather panels made in South Korea, hand-stitched in Pakistan, and purchased by schools in the United States, which exports cotton and software worldwide. Which statement explains how this trade creates economic interdependence?",
      choices: [
        "Every U.S. elementary school manufactures its own synthetic leather in gym closets",
        "South Korean material makers never need stitching factories or international buyers",
        "Each country supplies a distinct stage—materials, skilled stitching, and buyers—so all three partners rely on open cross-border trade and would lose supplies or jobs if exchanges halted",
      ],
      correct: 2,
    },
    show: {
      prompt: "Map a winter wool sweater made through trade: New Zealand raises sheep for soft wool, Italy spins and knits patterned sweaters, and Canada imports the sweaters while exporting lumber and grain. Which explanation maps each country's contribution AND states what partners would lose if trade stopped?",
      choices: [
        "New Zealand contributes raw wool, Italy contributes skilled knitting, and Canada contributes retail buyers and lumber/grain exports; if trade halted, New Zealand ranchers would lose wool sales, Italian mills would lose both raw wool and buyers, and Canadian shoppers would have fewer affordable wool sweaters",
        "Canada supplies all the tropical sheep wool while Italy and New Zealand have zero trade links",
        "Stopping trade would leave every single country with identical wool supply, knitting orders, and sweater choices",
      ],
      correct: 0,
      rubric: {
        what: "mapping countries' contributions to an everyday traded product and explaining what each partner loses if trade stops",
        notYet: "Treats a multi-country product as made in one place or mentions only one partner's loss when trade stops.",
        partly: "Maps each country's contribution accurately, needing a cue to explain what BOTH buying and selling partners lose if trade halts.",
        yes: "Accurately labels what each country contributes to a traded product and clearly explains the specific losses to each trading partner if the exchange stops.",
      },
    },
  },

  "c3.3.d2.eco.15": {
    materials: "two-sided trade-impact mat (Who Gains? vs. Who Is Squeezed?), town trade-story cards, and stakeholder perspective badges",
    stimulus:
      "Trade Story — Oakton's Winter Coat Market\nOakton begins importing warm winter parkas from factories overseas that sew coats for $35 instead of the $75 charged by Oakton's small local coat workshop.\n• Group 1 — Oakton Families & Shoppers: Now buy sturdy winter coats for $35, saving $40 per child to spend on groceries and boots.\n• Group 2 — Workers at Oakton's Local Coat Workshop: Lose half their seasonal orders because fewer buyers choose the $75 locally sewn coats, squeezing paychecks and forcing the shop to cut hours.",
    teach:
      "Expanding international trade rarely affects every person in a town the exact same way—it often helps some groups noticeably while squeezing others at the exact same time. Read Oakton's Winter Coat Story carefully: Oakton families who shop for children's coats gain big savings ($40 per coat) and more choices, and port truckers gain shipping work. Meanwhile, tailors and owners at Oakton's small local coat workshop feel squeezed because competing with $35 imported coats shrinks their orders and jobs. Looking closely at both the winners and those squeezed helps third-grade economists understand why trade debates feel so important to real communities.",
    guided: {
      prompt: "Read Oakton's Winter Coat Market story. Which summary accurately identifies ONE group that gains and ONE group that is squeezed, with a one-sentence reason for each?",
      choices: [
        "Shoppers are squeezed by paying $40 less, while local coat makers gain double the orders",
        "Every single person in Oakton loses money when winter coats drop from $75 to $35",
        "Oakton families gain by saving $40 per winter coat for other household needs, while local coat-workshop workers are squeezed because lost orders threaten their hours and pay",
      ],
      correct: 2,
      hint: "Look directly at the two contrasting bullets in Oakton's Winter Coat Market story.",
    },
    practice: {
      prompt: "When River State opens new overseas export deals for its sweet blueberries, foreign buyers purchase huge crates at higher prices. Local blueberry farmers earn higher profits and hire extra harvest helpers, while local bakery owners who buy blueberries for muffins must pay $2 more per pound. Who gains and who is squeezed in this export story?",
      choices: [
        "Local blueberry farmers gain higher earnings from overseas buyers, while local bakery owners are squeezed by paying more for blueberry ingredients",
        "Local bakery owners gain cheaper muffins, while blueberry farmers are squeezed by selling more berries",
        "Neither farmers nor bakers notice any price change when overseas buyers enter the market",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each group in a town's new imported-furniture trade story into whether it generally gains or is squeezed.",
      pairs: [
        ["Young families buying sturdy kitchen tables for $120 less than before", "Group that gains from trade"],
        ["Small neighborhood woodshop competing directly with cheaper imported tables", "Group that is squeezed by trade"],
        ["Harbor dockworkers and truck drivers unloading more furniture containers", "Group that gains from trade"],
        ["Local sawmill selling less oak lumber to the shrinking neighborhood woodshop", "Group that is squeezed by trade"],
      ],
    },
    check: {
      prompt: "During a class debate on trade, Noah says, 'Trade is purely good for every single worker and shopper with zero downsides.' Maya replies, 'Trade is purely bad for everyone.' Using evidence from Oakton's coat story, what more balanced view corrects BOTH students?",
      choices: [
        "Agree completely with Maya because lower coat prices never help families",
        "Explain that trade creates mixed effects within the same country—helping shoppers and shippers with lower prices or new markets while squeezing local producers whose higher-cost goods lose customers",
        "Agree completely with Noah because local workshop employees never lose orders when cheaper imports arrive",
      ],
      correct: 1,
    },
    reteach:
      "Whenever you read a trade story, split your page into two lenses: a Green Plus Box ('Who Gains?') and an Orange Squeeze Box ('Who Is Squeezed?'). First ask: 'Who gets lower prices, wider selection, or new foreign buyers?' Put that group in the Green Plus Box with a one-sentence 'because...' reason. Next ask: 'Whose local shop faces tougher lower-priced competition, or who pays higher prices for exported materials?' Put that group in the Orange Squeeze Box with its own one-sentence 'because...' reason.",
    transfer: {
      setting: "discussing a regional apple-export headline",
      prompt: "A state news report explains that Maple Valley's apple growers won a major contract to ship crisp Gala apples to buyers in Asia, lifting orchard income—while local cider mills now pay steeper prices for apples to press into autumn cider. Which statement captures both sides clearly?",
      choices: [
        "Both cider mills and apple orchards lose money because exporting apples stops trees from growing",
        "Maple Valley orchard growers gain higher income from new overseas buyers, while local cider mills are squeezed by steeper raw-apple costs",
        "Local cider mills gain free apples while orchard growers lose every single customer",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this trade update: Harbor Town begins importing low-cost steel bicycles from abroad, cutting retail bike prices from $260 to $150. Local families buy twice as many bikes for kids, while Harbor Town's small domestic bike-frame welder sees orders drop sharply. Which response identifies one gaining group, one squeezed group, and explains each in a clear sentence?",
      choices: [
        "Harbor Town's frame welder gains twice as many orders, while local families are squeezed by saving $110",
        "Only bicycle helmets change price, so neither families nor local welders are affected",
        "Local families gain because lower $150 prices let more children afford bikes, while the local bike-frame welder is squeezed because shoppers shift away from costlier locally welded frames",
      ],
      correct: 2,
      rubric: {
        what: "identifying one group that gains and one group that is squeezed in a trade story and explaining each effect",
        notYet: "Claims trade affects everyone identically or names groups without explaining why one gains and the other is squeezed.",
        partly: "Identifies both a gaining group and a squeezed group accurately, needing a cue to write a clear one-sentence explanation for each.",
        yes: "Accurately identifies one group that gains and one group that is squeezed in a trade scenario and explains each group's gain or squeeze clearly.",
      },
    },
  },

  "c3.3.d2.eco.2": {
    materials: "Positive vs. Negative Incentive sorting mat, everyday-choice scenario cards (prizes, discounts, late fines, deposit fees), and decision-nudge arrows",
    stimulus:
      "Four Everyday Incentives Around Oakdale\n1. Library Reading Prize: Read 8 books this summer and earn a free pass to the town splash pad. (Positive incentive — reward)\n2. Overdue Video Fine: Keeping a borrowed library DVD past its due date costs $1 per extra day. (Negative incentive — penalty)\n3. Reusable-Bag Discount: Corner Market takes 15 cents off your bill whenever you bring cloth totes. (Positive incentive — reward)\n4. No-Parking Tow Fee: Leaving a car in a snow-plow lane during a storm brings a $50 ticket. (Negative incentive — penalty)",
    teach:
      "An incentive is anything—a reward or a penalty—that nudges people toward making one choice instead of another. Positive incentives attract you with a benefit or prize, like earning a splash-pad pass for reading eight library books or saving 15 cents for bringing reusable grocery bags. Negative incentives discourage a choice with a cost or penalty, like paying a $1 daily overdue fee on late DVDs or risking a $50 snow-lane ticket. Whenever you read a decision story, spot the exact incentive, label it positive or negative, and explain which behavior it nudges people toward.",
    guided: {
      prompt: "Look at the Four Everyday Incentives Around Oakdale. How should you classify the Corner Market 15-cent reusable-bag discount, and which choice does it nudge shoppers toward?",
      choices: [
        "Positive incentive (reward), nudging shoppers to remember and bring cloth totes instead of taking disposable bags",
        "Negative incentive (penalty), punishing shoppers who bring cloth totes into the store",
        "Not an incentive at all because 15 cents never influences how anyone shops",
      ],
      correct: 0,
      hint: "Ask whether saving 15 cents is a helpful reward (positive) or an unwanted fine (negative), and notice what habit it encourages.",
    },
    practice: {
      prompt: "To cut down on litter at the town skate park, Oakdale launches a bottle-return kiosk that pays 10 cents for every clean aluminum can dropped in. Which classification and behavioral explanation match this kiosk?",
      choices: [
        "Negative incentive (fine) pushing skaters to hide aluminum cans under park benches",
        "Positive incentive (cash reward) nudging visitors to pick up and recycle empty cans instead of leaving litter behind",
        "Negative incentive (penalty) pushing families to stop visiting the skate park",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each community or school scenario into whether it uses a Positive Incentive (reward) or a Negative Incentive (penalty).",
      pairs: [
        ["Earning a free ice-cream scoop coupon for completing ten neighborhood trail walks", "Positive incentive (reward)"],
        ["Paying a $25 fine for failing to pick up pet waste along city sidewalks", "Negative incentive (penalty)"],
        ["Receiving a 20% early-bird discount for registering for youth soccer in March", "Positive incentive (reward)"],
        ["Losing ten minutes of club game time after repeatedly ignoring tool-cleanup rules", "Negative incentive (penalty)"],
      ],
    },
    check: {
      prompt: "A city notices commuters rarely carpool to downtown offices, jamming morning bridges. Officials open an express carpool lane with zero bridge toll for cars carrying 3+ riders, while raising the toll for solo drivers by $3. Which statement explains BOTH incentives?",
      choices: [
        "Both rules are negative fines designed to ban cars from ever crossing the river",
        "Neither rule is an incentive because drivers never pay attention to bridge tolls",
        "The free carpool lane is a positive incentive rewarding ride-sharing, while the extra $3 solo toll is a negative incentive discouraging driving alone—both nudge commuters toward carpooling",
      ],
      correct: 2,
    },
    reteach:
      "Picture a street sign with two colored magnets: a Gold Star Magnet for POSITIVE INCENTIVE ('If you do this, you get a reward, prize, or savings!') and a Red Stop-Fee Magnet for NEGATIVE INCENTIVE ('If you do that, you face a fine, extra cost, or lost privilege!'). Read the scenario, pick Gold Star or Red Stop-Fee, and finish the nudge arrow: 'This incentive pushes people toward ___ because ___.'",
    transfer: {
      setting: "at a neighborhood bike-to-school morning",
      prompt: "Oak Elementary wants fewer idling cars blocking the morning drop-off lane. The PTA sets up a 'Bike & Walk Punch Card' where ten morning walks or rides earn a reflective spoke light, while the city strictly tickets cars parked in the painted fire lane. Which analysis of the punch card is accurate?",
      choices: [
        "The punch card is a positive incentive that nudges families toward walking or biking to earn the reflective light",
        "The punch card is a negative penalty punishing children who ride bicycles to school",
        "The fire-lane ticket is a positive prize rewarding drivers who block school exits",
      ],
      correct: 0,
    },
    show: {
      prompt: "Label each of these two town rules and explain the choice it pushes toward: (A) Paying a $5 extra fee to rent a park picnic pavilion without recycling bins; (B) Earning a $10 utility bill credit for planting drought-tolerant native shrubs. Which analysis is accurate?",
      choices: [
        "Rule A is a positive incentive encouraging extra trash, and Rule B is a negative fine punishing native shrubs",
        "Rule A is a negative incentive (extra fee) pushing renters to choose recycling bins, while Rule B is a positive incentive (bill credit) pushing homeowners to plant water-saving native shrubs",
        "Both Rule A and Rule B are penalties that force residents to pay higher water bills",
      ],
      correct: 1,
      rubric: {
        what: "labeling positive and negative incentives across scenarios and explaining which choice each incentive pushes people toward",
        notYet: "Confuses rewards with penalties or leaves out which decision the incentive encourages.",
        partly: "Labels incentives as positive or negative accurately, needing a cue to explain which choice the incentive nudges toward and why.",
        yes: "Accurately labels positive and negative incentives across scenarios and clearly explains which decision each reward or penalty nudges people toward.",
      },
    },
  },

  "c3.3.d2.eco.3": {
    materials: "business-production profile cards (Pottery Studio, Maple Syrup Farm, Bike Repair Shop, Greenhouse Nursery), three-resource mat (Human Capital, Physical Capital, Natural Resources), and replaceability rating tokens",
    stimulus:
      "Inside Cedar Creek Maple Syrup Farm\n• Natural Resources (from Earth): 40-year-old sugar maple grove, spring freeze-thaw weather, and fresh snowmelt water.\n• Physical Capital (tools, machines & buildings): Stainless-steel sap tubing, wood-fired evaporator pan, and sugarhouse shed.\n• Human Capital (workers' knowledge & skills): Master syrup maker's training in tapping trees safely without harming bark and judging the exact boiling point for pure amber syrup.",
    teach:
      "Economists look beneath every neighborhood business to identify three building blocks of production: natural resources (raw gifts of Earth like mature maple groves or river clay), physical capital (buildings, tools, and machines like evaporator pans or pottery kilns), and human capital (not just the warm bodies of workers, but their learned knowledge, experience, and craft skills!). Going one step further, smart economists ask which resource is hardest to replace if lost: a cracked steel pan (physical capital) can be ordered from a supplier in a week, whereas a 40-year-old sugar maple forest (natural resource) takes decades to regrow—and decades of master syrup-making expertise (human capital) takes years of patient training to pass on.",
    guided: {
      prompt: "Examine Cedar Creek Maple Syrup Farm in the stimulus. Which item represents HUMAN CAPITAL specifically—the workers' learned skill and knowledge—and which resource would take the longest to replace if destroyed by a windstorm?",
      choices: [
        "Human capital is the stainless-steel sap tubing, and the steel pan takes forty years to replace",
        "Human capital is the master syrup maker's trained skill in tapping trees and judging boiling points, and the 40-year-old maple grove (natural resource) is hardest to replace because mature trees take decades to grow",
        "Human capital is snowmelt water, and the wood shed is impossible to rebuild with new lumber",
      ],
      correct: 1,
      hint: "Remember that human capital means learned skills and knowledge, and think how many decades a mature maple grove takes to regrow.",
    },
    practice: {
      prompt: "At Willow Wheel Bicycle Repair Shop, mechanics use calibrated torque wrenches and repair stands (physical capital), metal lubricants derived from petroleum/minerals (natural resource), and years of diagnostic training fixing tricky derailleurs and hydraulic brakes (human capital). Which statement evaluates all three resources accurately?",
      choices: [
        "Torque wrenches are natural resources mined directly as finished wrenches from hills",
        "Metal lubricants are human capital because they know how to read repair manuals",
        "Diagnostic brake-and-gear skill is human capital, repair stands and wrenches are physical capital, and mineral lubricants are natural resources—with deep diagnostic skill harder to replace than an off-the-shelf wrench",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each resource at Riverside Pottery Studio into Human Capital, Physical Capital, or Natural Resource.",
      pairs: [
        ["Riverbank earthenware clay and clean well water", "Natural resource"],
        ["Electric potter's wheel and brick firing kiln", "Physical capital"],
        ["Ceramicist's years of training in centering wet clay and mixing food-safe glazes", "Human capital"],
        ["Wooden drying racks and glaze dipping tongs", "Physical capital"],
      ],
    },
    check: {
      prompt: "At a coastal oyster-farming business, a storm washes away wooden sorting tables, forces the trained marine biologist to move away, and pollutes the clean tidal estuary with oil. Why might the owner argue the clean tidal estuary (natural resource) is the hardest resource to replace?",
      choices: [
        "Wooden sorting tables can be rebuilt quickly, whereas restoring a polluted coastal estuary's clean water and living ecosystem can take years of cleanup",
        "Wooden tables take a hundred years to hammer together while oil vanishes from ocean water in five minutes",
        "Oysters never rely on clean ocean water or trained marine scientists",
      ],
      correct: 0,
    },
    reteach:
      "Lay three bright title cards across a business story: NATURE (raw earth, water, trees, clay), GEAR (physical capital—tools, kilns, vans, ovens), and SKILLS (human capital—what workers know how to do thanks to practice and training). After sorting one example under each card, hold up the 'Hardest to Replace?' star and compare replacement time: a wrench or table takes days to buy or build, while deep worker expertise takes years of training and mature ecosystems or slow-growing forests can take decades!",
    transfer: {
      setting: "visiting a neighborhood greenhouse nursery",
      prompt: "Sunburst Greenhouse grows heirloom tomato seedlings using rich composted soil and sunlight, glass greenhouse benches and misting timers, and a head horticulturist trained in preventing plant blights and grafting strong stems. Which breakdown names all three resource types AND gives a reasoned 'hardest to replace' judgment?",
      choices: [
        "Glass benches are natural resources, sunlight is physical capital, and misting timers are human capital",
        "Composted soil is physical capital because workers sweep glass greenhouses daily",
        "Soil and sunlight are natural resources, glass benches and timers are physical capital, and the horticulturist's blight-and-grafting knowledge is human capital—which is far harder to replace than a misting timer because it takes years of botanical training",
      ],
      correct: 2,
    },
    show: {
      prompt: "Analyze Harbor Violin Workshop: craftspeople carve aged spruce wood using precision chisels and glue clamps, relying on master luthiers who trained for ten years to shape resonant soundboards. Which response classifies all three resources accurately and justifies which is hardest to replace?",
      choices: [
        "Aged spruce wood = natural resource, chisels and clamps = physical capital, luthiers' ten-year violin-shaping expertise = human capital; both the master luthier's decade of skill and century-old spruce are far harder to replace than chisels that can be ordered quickly",
        "Precision chisels = natural resource, aged spruce wood = human capital, master luthier's training = physical capital; chisels are hardest to replace because nobody sells metal tools",
        "Only aged spruce wood counts as a productive resource, while chisels and trained skills play no role in making violins",
      ],
      correct: 0,
      rubric: {
        what: "identifying human capital, physical capital, and natural resources in a business and justifying which is hardest to replace",
        notYet: "Mixes up skills (human capital), equipment (physical capital), and raw nature, or picks a resource as hardest to replace without giving a reason.",
        partly: "Lists accurate examples of all three resource types for a business, needing a cue to defend which resource is hardest to replace and why.",
        yes: "Accurately identifies human capital, physical capital, and natural resources for a described business and gives a clear, well-reasoned explanation of which resource is hardest to replace.",
      },
    },
  },

  "c3.3.d2.eco.4": {
    materials: "business-specialization web cards (Baker, Wheat Farmer, Flour Miller, School Nurse, Librarian, Custodian) and trade-connection yarn strips",
    stimulus:
      "Why Ms. Delgado's Corner Bakery Buys Bags of Flour\n• What Ms. Delgado Does Best (Specialty): Mixing sourdough starters, shaping artisan loaves, and baking 180 crisp loaves every morning.\n• What She Trades Money For: Buying milled wheat flour from Valley Grain Mill (which buys wheat from prairie farmers) and fresh butter from Clover Dairy.\n• Why She Does Not Grow Her Own Wheat: Planting, harvesting, and grinding acres of wheat would eat up her whole year—leaving almost zero time or skill left to bake great bread!",
    teach:
      "Have you ever noticed that a neighborhood baker buys sacks of flour instead of plowing a wheat field behind the shop? That choice is specialization and trade in action. Because time, tools, and talents are limited, individuals and businesses specialize—focusing deeply on the one job they do best—and trade earnings for everything else they need. Ms. Delgado produces far more delicious bread by concentrating on baking and relying on prairie wheat farmers, millers, and dairy workers for ingredients. Look around your own school or town and you will spot specialization everywhere: the school nurse focuses on health care while relying on custodians for clean rooms, bus drivers for safe travel, and teachers for daily lessons.",
    guided: {
      prompt: "Look at Ms. Delgado's Corner Bakery card. Why does Ms. Delgado buy flour from Valley Grain Mill instead of planting and harvesting her own wheat?",
      choices: [
        "Because bakery ovens only cook flour that has never been near any wheat farm",
        "Because Ms. Delgado is banned by town law from ever touching soil or seeds",
        "Because specializing in baking lets her do what she does best and produce far more bread, while trading for flour from farmers and millers who specialize in growing and grinding grain",
      ],
      correct: 2,
      hint: "Focus on the idea of doing what you do best and letting other specialists supply the ingredients.",
    },
    practice: {
      prompt: "In Oakwood Elementary School, Mr. Park works as the school librarian, Ms. Gomez works as the school nurse, and Mr. Reed works as the head custodian. How does this school team show specialization and reliance on others?",
      choices: [
        "Each staff member focuses deeply on one specialized service—books and research, student health, or building safety—and relies on the other specialists to handle the rest smoothly",
        "Every staff member ignores their own job title and tries to drive all ten school buses at once",
        "Specialization means the school nurse must also build every wooden bookshelf in the library",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each specialized town worker or business to what they focus on doing best and what they rely on others for.",
      pairs: [
        ["Neighborhood dentist", "Focuses on tooth care; relies on manufacturers for clean tools and farmers for groceries"],
        ["Shoe cobbler & leather repair shop", "Focuses on resoling boots; relies on tanneries for leather and electricians for shop lighting"],
        ["Third-grade classroom teacher", "Focuses on planning lessons; relies on cafeteria cooks for lunches and bus drivers for commutes"],
        ["Local auto mechanic", "Focuses on fixing engines; relies on factories for spare parts and bakers for lunch bread"],
      ],
    },
    check: {
      prompt: "Suppose a town passed a rule forbidding specialization—requiring every household to sew its own shoes, drill its own dental fillings, build its own bicycles, and grow every single vegetable. What would happen to quality and daily output?",
      choices: [
        "Every single family would instantly become an expert dentist, cobbler, mechanic, and farmer with zero mistakes",
        "People would spend huge time learning dozens of jobs poorly, producing far fewer goods of much lower quality than when workers specialize and trade",
        "Grocery stores and repair shops would expand twice as big because nobody would trade anymore",
      ],
      correct: 1,
    },
    reteach:
      "Draw a simple specialization star with 'THE BAKER' in the center circle. Write 'What the Baker Does Best: Kneading & baking warm loaves' inside the circle. Now draw four outward spokes pointing to four helpers the baker relies on through trade: Wheat Farmer (grain), Miller (flour), Dairy (butter), and Repair Technician (oven upkeep). Next, swap the center circle for a worker in your school—like the School Nurse or Bus Driver—and draw three spokes naming who they rely on!",
    transfer: {
      setting: "interviewing a neighborhood pizza-shop owner",
      prompt: "Tony owns a busy neighborhood pizza shop. He focuses on hand-tossing crusts and crafting house sauces, while buying mozzarella cheese from a local cheesemaker and cardboard boxes from a packaging printer. Why does Tony run his business this way instead of milking cows and making cardboard boxes himself?",
      choices: [
        "Because cardboard box makers refuse to eat pizza unless Tony stays inside his kitchen",
        "Because specializing in pizza making lets Tony focus his time, skill, and ovens on what he does best while trading with cheesemakers and box printers who specialize in those goods",
        "Because milking cows and printing cardboard boxes take less than three minutes a week",
      ],
      correct: 1,
    },
    show: {
      prompt: "Explain why a baker buys flour instead of growing wheat AND give one concrete example of specialization in a school or town showing who those workers rely on. Which student answer nails both parts?",
      choices: [
        "A baker buys flour only because wheat seeds do not grow on planet Earth, and school workers never rely on anyone else",
        "A baker should actually grow her own wheat and build her own ovens so she never trades with neighbors",
        "A baker specializes in baking—doing what she does best to produce more quality bread—and trades for flour from grain farmers and millers; similarly, a town's firefighters specialize in fire rescue and rely on truck mechanics, uniform makers, and local grocers for the rest",
      ],
      correct: 2,
      rubric: {
        what: "explaining why individuals and businesses specialize and trade and giving a school or town example of specialization",
        notYet: "Cannot explain why a baker buys flour rather than growing wheat or gives no concrete school or town specialization example.",
        partly: "Explains the baker's specialization accurately, needing a cue to give a school or town example naming what those workers rely on others for.",
        yes: "Clearly explains why businesses like a baker focus on what they do best and trade for supplies, and gives a concrete school or town specialization example naming who those workers rely on.",
      },
    },
  },
};
