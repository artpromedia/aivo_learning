/**
 * Wave 1 lesson sources — geography (Grades 1 & 2, k12w2-geography-k-8, Atlas).
 * Authored per skill against the Wave 1 manifest evidence statements.
 */
export const lessons = {
  // ─────────────────────────── GRADE 1 (18 skills) ───────────────────────────

  "aivo.geography.1.do-conservation-action": {
    materials: "five-day tally charts, conservation picture cards, and small sticker dots",
    teach:
      "Conserving means saving Earth's resources like water, paper, and electricity so nothing goes to waste. Our class can pick one small saving habit to practice for five school days, Monday through Friday. Look at our tally chart: each day has its own box. Suppose our habit is turning off the classroom lights whenever everyone leaves for recess. On Monday, we flip the switch off and place one mark in Monday's box. On Tuesday, we forget and leave the lights glowing, so we leave Tuesday's box blank. Honest marks and honest blanks help us see how our saving habit grows through the week.",
    guided: {
      prompt: "Maya chose the habit of shutting off the sink faucet while scrubbing her hands with soap. On Wednesday she turned the tap off before lathering. What should she put in Wednesday's box on her chart?",
      choices: [
        "Leave Wednesday's box blank until Friday",
        "Place one tally mark in Wednesday's box",
        "Put five tally marks in Wednesday's box",
      ],
      correct: 1,
      hint: "She completed her saving habit on Wednesday. One completed day earns one honest mark in that day's box.",
    },
    practice: {
      prompt: "Leo is tracking a paper-saving habit for five school days. On Thursday he grabbed a fresh sheet even though the back of his first page was empty. How should he record Thursday on his chart?",
      choices: [
        "Add a star in Thursday's box anyway",
        "Cross out Monday's mark to make up for it",
        "Keep Thursday's box blank with no mark",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each small classroom action to the resource it helps save.",
      pairs: [
        ["Switch off the room lights at recess", "Saves electricity"],
        ["Turn off the faucet while soaping hands", "Saves water"],
        ["Draw on both sides of a drawing sheet", "Saves paper"],
        ["Close the outside door on a cold morning", "Saves heat energy"],
      ],
    },
    check: {
      prompt: "Look at Sam's five-day chart for turning off lights: Monday has a mark, Tuesday is blank, Wednesday has a mark, Thursday has a mark, and Friday has a mark. What does the blank box on Tuesday tell us?",
      choices: [
        "The lights were not turned off that day",
        "Sam forgot to bring a pencil to school",
        "School was closed on every day with a mark",
      ],
      correct: 0,
    },
    reteach:
      "Let's practice tracking with two slow checks on a real chart. First, touch the picture card at the top of your chart so you remember your one saving habit, like turning off the tap while soaping. Next, touch today's day name on the chart, like Monday or Tuesday. Ask yourself one quiet question: did I do my saving habit today? If yes, place one sticker dot or draw one tall tally line right in today's box. If not, keep your sticker in your hand and leave today's box empty. Tomorrow brings a brand-new box to try again.",
    transfer: {
      setting: "in the school art room",
      prompt: "During art week, Noah uses a five-day chart to track picking paper from the scrap bin before cutting a new sheet. He uses scrap paper on Monday, Wednesday, and Friday, and uses a new sheet on Tuesday and Thursday. Which chart matches his week?",
      choices: [
        "Marks in all five boxes from Monday to Friday",
        "Marks on Monday, Wednesday, and Friday, with Tuesday and Thursday blank",
        "Marks only on Tuesday and Thursday, with the other boxes empty",
      ],
      correct: 1,
    },
    show: {
      prompt: "You picked one saving habit from the picture cards and tracked it from Monday through Friday. Which completed chart shows accurate tracking of a five-day conservation habit?",
      choices: [
        "Every box filled in ahead of time on Monday morning",
        "Random stickers scattered outside the day boxes",
        "One mark in each day box where the habit happened and blanks on skipped days",
      ],
      correct: 2,
      rubric: {
        what: "tracking one chosen conservation action accurately across five days on a tally chart",
        notYet: "Places marks in every box regardless of whether the action happened or adds marks without checking the day labels.",
        partly: "Chooses one habit and marks completed days accurately after an adult points to the matching day box and prompts whether to leave a blank.",
        yes: "Selects a saving habit card and independently records one mark for each completed day while leaving uncompleted days blank across five class days.",
      },
    },
  },

  "aivo.geography.1.match-nature-materials": {
    materials: "untreated wooden blocks, wool yarn swatches, clay cups, and nature source cards",
    teach:
      "Many things we hold and use every day began as materials from nature. Pick up this smooth wooden block and feel its grain: wood comes from the trunks and branches of trees. Now rub this soft, fuzzy wool swatch between your fingers: wool grows as a warm fleece coat on sheep, and farmers gently shear it like a haircut. Next, tap this cool, hard clay cup: potters shape clay dug from the earth and bake it until it is sturdy. When we feel and look closely at an object, its texture and parts give us clues about where in nature it started.",
    guided: {
      prompt: "Hold this smooth wooden chair leg and look at the lines running along the surface. Which natural source did the wood for this chair come from?",
      choices: [
        "Trees growing in a forest",
        "Fluffy sheep grazing in a pasture",
        "Wet clay dug beside a riverbank",
      ],
      correct: 0,
      hint: "Think about what tall living plant has a sturdy woody trunk we can saw into boards.",
    },
    practice: {
      prompt: "Ava pulls on a cozy knitted wool scarf before stepping outside in winter. Touch the fuzzy yarn card. Where did the material for her scarf begin?",
      choices: [
        "Inside an oak tree trunk",
        "On the warm fleece of a sheep",
        "Under rocky soil in a clay pit",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each everyday object to the natural source where its material started.",
      pairs: [
        ["Untreated wooden block", "Tree trunk"],
        ["Fuzzy wool mitten", "Sheep fleece"],
        ["Baked pottery bowl", "Earth clay"],
        ["Soft cotton T-shirt", "Cotton plant"],
      ],
    },
    check: {
      prompt: "Devon sets a baked clay mug beside a picture of a sheep and a wooden spoon beside a picture of a tree. Which object needs to move to a different nature card?",
      choices: [
        "The wooden spoon needs to move to the sheep",
        "Both objects are already next to their natural sources",
        "The clay mug needs to move to the earth clay source",
      ],
      correct: 2,
    },
    reteach:
      "Let's use our hands and our eyes to link each object to nature one at a time. First, knock softly on the wooden block. It feels firm and shows brown rings, just like a cut tree branch, so lay it beside the tree card. Second, pinch the wool swatch. It feels soft and springy like a cozy coat, so lay it beside the sheep card. Third, feel the cool, smooth sides of the clay cup. Before baking, it was squishy mud-like earth, so lay it beside the clay bank card. Feel first, then match to its natural home.",
    transfer: {
      setting: "in the school cafeteria",
      prompt: "At lunch, Malik notices a paper napkin, a wooden stir stick, and a heavy ceramic soup bowl on the serving counter. Which pair of items both started from trees?",
      choices: [
        "The paper napkin and the wooden stir stick",
        "The ceramic soup bowl and the metal fork",
        "The paper napkin and the ceramic soup bowl",
      ],
      correct: 0,
    },
    show: {
      prompt: "On the table sit a wooden block, a wool swatch, and a clay cup next to picture cards of a tree, a sheep, and a clay bank. Which set of matches puts every object with its true natural source?",
      choices: [
        "Wooden block with clay bank, wool swatch with tree, clay cup with sheep",
        "Wooden block with tree, wool swatch with sheep, clay cup with clay bank",
        "Wooden block with sheep, wool swatch with clay bank, clay cup with tree",
      ],
      correct: 1,
      rubric: {
        what: "matching everyday objects to the natural materials they come from",
        notYet: "Places objects beside source cards without attending to texture or material clues.",
        partly: "Matches one or two objects to the right natural source and corrects the remaining item after feeling the material with a cue.",
        yes: "Accurately pairs the wooden block, wool swatch, and clay cup with tree, sheep, and clay-source pictures by touch, pointing, or selection.",
      },
    },
  },

  "aivo.geography.1.show-weather-choices": {
    materials: "hot, rainy, and snowy weather scene cards, clothing picture cards, and activity tiles",
    teach:
      "The weather outside helps people decide what to wear and what activities are safe and comfortable to do. On a hot, sunny afternoon, people choose light shorts, a sun hat, and a water bottle, and they might play in the shade or splash by a sprinkler. On a rainy morning, people pull on raincoats and waterproof boots so they can stay dry while walking or read cozy books indoors. On a snowy day, people bundle up in thick coats, hats, and mittens so they can build a snow sculpture or sip warm soup inside. Matching our gear and plans to the sky keeps us safe and happy.",
    guided: {
      prompt: "Look at the picture card: dark clouds are pouring rain across the playground and puddles cover the sidewalk. Which outfit and plan fit this weather best?",
      choices: [
        "Flip-flops and sunglasses for lying on the grass",
        "A thick snowsuit for sledding down a dry hill",
        "A raincoat and boots for splashing safely or playing indoor games",
      ],
      correct: 2,
      hint: "Look at the falling drops and puddles. Which clothes keep water off your body?",
    },
    practice: {
      prompt: "The outdoor thermometer is high, the sun is blazing bright, and there is not a cloud in sight. Which plan makes the best sense for recess today?",
      choices: [
        "Wear a sun hat, drink plenty of water, and play under the shade trees",
        "Put on heavy wool mittens and search for icicles",
        "Carry an open umbrella to block falling snow",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each weather scene to the gear and activity that fit it best.",
      pairs: [
        ["Bright hot sun", "Sun hat and cool water break"],
        ["Steady pouring rain", "Rain boots and indoor board games"],
        ["Deep fresh snow", "Warm mittens and building a snow fort"],
        ["Chilly breezy autumn sky", "Zip-up jacket and flying a kite"],
      ],
    },
    check: {
      prompt: "Jada sees fresh snow piling up on the school steps and packs sandals and a sleeveless tank top for outdoor recess. What should she swap into her cubby instead?",
      choices: [
        "A sun visor and a beach towel",
        "A warm winter coat, knit hat, and insulated boots",
        "A thin rain poncho with bare feet",
      ],
      correct: 1,
    },
    reteach:
      "Let's match weather in two simple steps: sky first, body second. Look closely at the scene card and name the weather clue—bright yellow sun, falling rain streaks, or white snowflakes. Now ask what your body needs in that weather. Hot sun means stay cool and shaded, so pick light clothes and water. Rain means stay dry, so pick a raincoat, boots, or an indoor game. Snow means stay warm, so pick a heavy coat, hat, and mittens. Checking the sky before picking gear makes every outdoor plan work.",
    transfer: {
      setting: "on a family weekend outing",
      prompt: "On Saturday morning, Omar's family planned a park picnic, but thunder rumbles and steady rain starts soaking the benches. Which new plan matches the weather?",
      choices: [
        "Spread the blanket on the wet grass in short sleeves",
        "Pack snow shovels and wool scarves for the playground",
        "Put on rain jackets and move the picnic to the indoor community library lounge",
      ],
      correct: 2,
    },
    show: {
      prompt: "Three cards on your desk show a hot sunny beach, a rainy street, and a snowy park. Which set matches suitable gear and a workable activity to all three scenes?",
      choices: [
        "Sun hat and shade play for hot, raincoat and indoor puzzles for rainy, mittens and snow building for snowy",
        "Winter coat for hot, sandals for rainy, and sun hat for snowy",
        "Rain boots for all three scenes with swimming outside in the snow",
      ],
      correct: 0,
      rubric: {
        what: "selecting weather-appropriate clothing and activities for hot, rainy, and snowy scenes",
        notYet: "Chooses favorite clothes or games without matching them to the hot, rainy, or snowy weather clues.",
        partly: "Matches suitable clothing to the weather scenes but needs a cue to pair a realistic activity with one of the three days.",
        yes: "Selects fitting gear and a feasible activity for each hot, rainy, and snowy scene independently using cards or AAC.",
      },
    },
  },

  "aivo.geography.1.explain-towns-near-water": {
    materials: "tabletop town-and-river boards, toy boats, water-tower markers, and reason picture cards",
    teach:
      "If you look at maps around the world, you will notice that many towns sit right beside a river or a lake. Water does important jobs for the people who live nearby. First, towns clean water from rivers and lakes so families have water for drinking, cooking, washing, and watering gardens. Second, before paved highways existed—and even today—boats and barges carry people, food, and heavy supplies along the water. Third, rivers and lakes give neighbors places to fish and enjoy boating. That is why builders long ago chose sunny banks right beside flowing water.",
    guided: {
      prompt: "Look at our tabletop model of Cedar Town sitting beside a wide, calm river. We place a little cargo boat right on the blue river strip. Why does the river help the people of Cedar Town here?",
      choices: [
        "Boats can carry people and supplies to and from the town",
        "Rivers keep all the streetlights turned on without wires",
        "Boats can drive straight over rooftops when streets are busy",
      ],
      correct: 0,
      hint: "Look at the boat sitting on the water. What useful job can boats do for neighbors and shops?",
    },
    practice: {
      prompt: "On our model, a small water-pump station stands on the shore of Bluebird Lake next to a group of houses. What job is the lake doing for those homes?",
      choices: [
        "Growing pine boards for roofs right inside the water",
        "Supplying fresh water that gets cleaned for drinking and cooking",
        "Blocking the sun from shining on the neighborhood",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each riverside picture piece on our town model to the way it helps the town.",
      pairs: [
        ["Wooden boat dock", "Carries travelers and cargo"],
        ["Water-pump house", "Brings water for homes and gardens"],
        ["Fishing pier", "Helps people catch fresh food"],
        ["Lakeside park bench", "Gives neighbors a cool place to rest"],
      ],
    },
    check: {
      prompt: "Eli says towns are built next to lakes only because blue water looks pretty in photographs. What stronger everyday reason explains why towns grow near water?",
      choices: [
        "Lakes make snow disappear during winter",
        "Houses cannot be built unless they float on waves",
        "People need water daily for drinking, farming, and moving goods by boat",
      ],
      correct: 2,
    },
    reteach:
      "Let's touch the blue river on our town model and count two big jobs water does. First, cup your hands like you are taking a sip of cool water. Every person, pet, and garden in a town needs fresh water every single day, so living near a lake or river keeps water close. Second, slide a toy boat along the blue river strip from one end of the table to the other. The river works like a moving water road that floats heavy crates and carries passengers. Water gives a town both a water supply and a travel path.",
    transfer: {
      setting: "at a lakeside park model",
      prompt: "A new town called Pinehaven is being planned on our sand-table map beside a deep, clear lake. Where should we place the ferry landing and why?",
      choices: [
        "Far up on a dry rocky cliff with no path to the shore",
        "Right along the flat lakeshore so boats can bring visitors and supplies safely",
        "In the middle of the forest behind the school",
      ],
      correct: 1,
    },
    show: {
      prompt: "On the town-and-river board, place a picture card by the water and match it to its reason. Which pairing clearly explains why many towns sit near rivers or lakes?",
      choices: [
        "A boat and water-pipe card at the river, paired with moving goods and supplying water",
        "A school desk card floating in the river, paired with keeping books dry",
        "A fire truck parked underwater, paired with hiding vehicles from rain",
      ],
      correct: 0,
      rubric: {
        what: "showing a realistic use of a nearby river or lake for a town on a model",
        notYet: "Places picture markers on the model without connecting the water to a human need such as water supply, food, or boat travel.",
        partly: "Places a boat or water-supply icon at the river but needs a prompt to match it with its reason card.",
        yes: "Places a plausible water-use picture at the river or lake on the model and matches or communicates a clear reason why towns sit near water.",
      },
    },
  },

  "aivo.geography.1.match-transport-trip": {
    materials: "trip scenario cards, vehicle picture tiles, and distance or water reason icons",
    teach:
      "When we plan a trip, we choose a way to travel that fits two clues: how far away the place is, and what land or water we need to cross. If your friend lives just two blocks down the sidewalk, walking, rolling in a wheelchair, or riding a scooter works great without using fuel. If you are heading across town to a museum, a bus or car handles the longer street ride. If an island sits across wide water, a ferry boat glides over the waves. And if Grandma lives in a faraway city across the country, an airplane flies high and covers that huge distance safely.",
    guided: {
      prompt: "Priya wants to visit her uncle in a faraway city on the other side of the country, thousands of miles away. Which vehicle fits this long trip best?",
      choices: [
        "A sidewalk kick scooter",
        "A wooden rowboat",
        "A passenger airplane",
      ],
      correct: 2,
      hint: "Look at how far away the city is. Which way of traveling covers huge distances across the whole country?",
    },
    practice: {
      prompt: "Our class needs to visit a lighthouse built on an island across a wide bay with no bridge. Which travel choice can actually reach the lighthouse?",
      choices: [
        "A passenger ferry boat across the bay",
        "A city subway train under the sidewalk",
        "Walking across the waves on foot",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each trip to the way of traveling that fits its distance or crossing.",
      pairs: [
        ["Two blocks to a neighbor's porch", "Walking or rolling on the sidewalk"],
        ["Across the wide bay to an island", "Ferry boat"],
        ["Faraway city across the country", "Airplane"],
        ["Across town to the science museum", "School bus"],
      ],
    },
    check: {
      prompt: "Toby picks an airplane to travel to the corner bakery one block from his apartment. Why is another choice much better for that trip?",
      choices: [
        "Airplanes only fly over oceans and never over land",
        "The bakery is very close, so walking or rolling takes you right to the door",
        "Bakeries do not let anyone arrive on sidewalks",
      ],
      correct: 1,
    },
    reteach:
      "Let's check two travel clues with our fingers before we pick a vehicle card. Clue one: is it close by, across town, or super far away? Close trips need simple sidewalk travel like walking, rolling, or biking. Very far trips need an airplane or long-distance train. Clue two: is there wide water in the way with no bridge? If blue water blocks the road, pick a boat or ferry. Always check distance first and water second, then match the vehicle that solves both clues.",
    transfer: {
      setting: "planning a class field trip",
      prompt: "Next week our class has two trips: one to the community garden right across the street, and one to the zoo twelve miles across town. Which travel plan fits both trips?",
      choices: [
        "Take a ferry to the garden and walk twelve miles to the zoo",
        "Take an airplane to the garden and rowboats to the zoo",
        "Walk or roll safely to the garden across the street, and ride a school bus to the zoo",
      ],
      correct: 2,
    },
    show: {
      prompt: "Trip A goes across a wide lake to a nature camp, and Trip B goes to a faraway state across tall mountains. Which choices and reasons match both trips?",
      choices: [
        "Boat for Trip A because of water, and airplane for Trip B because of huge distance",
        "Bicycle for Trip A because of water, and rowboat for Trip B because of mountains",
        "Walking for both trips so no vehicle is needed",
      ],
      correct: 0,
      rubric: {
        what: "choosing appropriate transportation for different distances and water crossings with a supporting reason",
        notYet: "Selects a favorite vehicle without considering whether the trip is short, very far, or across water.",
        partly: "Picks a workable vehicle for each trip but needs a prompt to match the distance or water reason icon.",
        yes: "Selects suitable vehicles for trips with different distance or water constraints and pairs a matching reason icon independently.",
      },
    },
  },

  "aivo.geography.1.sort-goods-services": {
    materials: "two sorting mats labeled Goods and Services and picture cards of apples, shoes, haircuts, and bus rides",
    teach:
      "In every neighborhood, people spend money on two different kinds of things: goods and services. Goods are real objects you can touch, hold, carry in a bag, or bring home, like a crisp red apple, a pair of sneakers, or a new backpack. Services are helpful jobs that people do for you, even though you do not carry an object home in a sack—like a barber giving a haircut, a driver taking you on a bus ride, or a veterinarian checking a puppy. To tell them apart, ask one question: can I put this in a bag, or is someone doing helpful work for me?",
    guided: {
      prompt: "Look at the picture card showing a barber snipping hair in a chair while a child smiles in the mirror. Does a haircut belong on the Goods mat or the Services mat?",
      choices: [
        "On the Goods mat because scissors are metal",
        "On the Services mat because a barber is doing a helpful job",
        "On neither mat because it happens indoors",
      ],
      correct: 1,
      hint: "Think about our bag test: are you carrying home a packaged object, or did someone perform helpful work for you?",
    },
    practice: {
      prompt: "Rosa goes to the neighborhood market and buys a crunchy green apple to pack in her lunchbox. Which group does the apple belong to?",
      choices: [
        "Services, because someone picked it",
        "A neighborhood rule rather than a purchase",
        "Goods, because it is an object you can hold and carry",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each familiar neighborhood card into Goods people buy or Services people do for others.",
      pairs: [
        ["Crunchy red apple", "Good"],
        ["Pair of running shoes", "Good"],
        ["Trim at the barbershop", "Service"],
        ["Ride on the city bus", "Service"],
      ],
    },
    check: {
      prompt: "Mateo put the bus-ride card on the Goods mat because a bus is a big vehicle you can touch. Why does a bus ride actually belong on the Services mat?",
      choices: [
        "Passengers pay for the helpful driving trip, not to keep the bus",
        "Buses are too heavy to fit inside a backpack",
        "Bus drivers only work on sunny weekends",
      ],
      correct: 0,
    },
    reteach:
      "Let's try the shopping-bag check with four cards in our hands. Hold up an imaginary shopping bag. First card: a pair of shoes. Can you put shoes into your bag and take them home? Yes! Shoes are a good. Second card: a crisp apple. Can it go into your lunch bag? Yes! An apple is a good. Third card: a haircut. Can you drop a haircut into a bag? No—a hairdresser uses skill to help you, so it is a service. Fourth card: a bus ride. You ride to your stop and step off—the driver did a service for you. Bag it means good; helpful work means service.",
    transfer: {
      setting: "on Main Street",
      prompt: "Walking down Main Street, Chloe picks up a warm loaf of bread from the baker and watches a mechanic fix a flat bike tire. Which one is a service?",
      choices: [
        "The warm loaf of bread in the paper sack",
        "The mechanic repairing the flat bicycle tire",
        "The shiny bell sold on the bike-shop shelf",
      ],
      correct: 1,
    },
    show: {
      prompt: "Sort these four cards—an apple, a shoe, a haircut, and a bus ride—onto the Goods and Services mats. Which arrangement is sorted accurately?",
      choices: [
        "Goods: haircut and bus ride; Services: apple and shoe",
        "Goods: apple and haircut; Services: shoe and bus ride",
        "Goods: apple and shoe; Services: haircut and bus ride",
      ],
      correct: 2,
      rubric: {
        what: "sorting everyday examples accurately into goods and services",
        notYet: "Mixes objects and jobs across both mats or sorts cards by color or size instead of goods versus services.",
        partly: "Correctly sorts two or three cards and adjusts the remaining item after the bag-test cue.",
        yes: "Accurately sorts the apple and shoe as goods and the haircut and bus ride as services by moving or selecting cards independently.",
      },
    },
  },

  "aivo.geography.1.match-season-changes": {
    materials: "four local season mats, tree-change cards, clothing cards, and seasonal activity tiles",
    teach:
      "As the year turns through spring, summer, fall, and winter, our local trees, clothes, and outdoor activities change along with the weather. In spring, tiny green buds open on branches, people wear light rain jackets, and families plant seeds in damp soil. In summer, trees wear thick dark-green leaves, days stay warm and bright, and kids wear sun hats for water play. In fall, days grow cooler, many leaves turn gold and red before drifting down, and people pull on cozy sweaters to rake leaves or visit an orchard. In winter, branches stand bare or hold snow, and people wear heavy coats and warm hats.",
    guided: {
      prompt: "Look at the scene card: oak leaves have turned bright orange and red and are drifting onto the grass while children wear cozy knit sweaters. Which season mat matches these clues?",
      choices: [
        "Fall",
        "Summer",
        "Spring",
      ],
      correct: 0,
      hint: "Look closely at the colored falling leaves and sweaters. Which season comes when warm summer days begin to cool?",
    },
    practice: {
      prompt: "On this card, pale green buds and pink blossoms are opening on branches after a cool rain, and a neighbor wears a light jacket while planting flower seeds. Which season fits both clues?",
      choices: [
        "Winter",
        "Spring",
        "Summer",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each seasonal tree and clothing clue to the local season it belongs to.",
      pairs: [
        ["Tiny green buds and light rain jacket", "Spring"],
        ["Full leafy shade and sun hat", "Summer"],
        ["Red and gold falling leaves and sweater", "Fall"],
        ["Bare branches and thick puffy coat", "Winter"],
      ],
    },
    check: {
      prompt: "Hannah placed a picture of kids picking pumpkins in warm sweaters onto the Summer mat next to a swimming pool. Which clue tells us the pumpkin-and-sweater card belongs on a different mat?",
      choices: [
        "Pumpkins only grow inside school classrooms",
        "Swimming pools stay frozen all year long",
        "Cool-weather sweaters and ripe pumpkins are fall clues, not summer clues",
      ],
      correct: 2,
    },
    reteach:
      "Let's be season detectives using three clues on every mat: look at the tree, look at the coat, and look at the game. Put your finger on the Summer mat: full dark-green tree, short sleeves, and cool water games. Slide to the Fall mat: orange and yellow leaves falling, cozy sweater, and leaf raking. Slide to the Winter mat: bare twigs or frosty ground, warm coat and mittens, and indoor crafts or snow play. Slide to the Spring mat: new buds popping out, light raincoat, and planting garden seeds. Matching tree plus clothing always points to the season.",
    transfer: {
      setting: "at the neighborhood park",
      prompt: "In July, the park maple tree gives deep green shade and families wear T-shirts while eating cold melon on the grass. Which tree and clothing clues will appear at the same park six months later in January?",
      choices: [
        "Bare branches and warm winter coats with knit hats",
        "Pink spring blossoms and shorts with flip-flops",
        "Bright red falling leaves and light swimsuits",
      ],
      correct: 0,
    },
    show: {
      prompt: "You have tree, clothing, and activity cards for local seasons. Which set matches two true clues and one fitting activity to its season?",
      choices: [
        "Winter: pink blossoms, sandals, and planting corn seeds",
        "Fall: colorful falling leaves, warm sweaters, and raking leaf piles",
        "Spring: bare icy trees, heavy mittens, and sledding down a hill",
      ],
      correct: 1,
      rubric: {
        what: "matching characteristic tree, clothing, and activity clues to local seasons",
        notYet: "Places tree, clothing, or activity cards onto season mats without linking them to seasonal clues.",
        partly: "Matches tree or clothing clues correctly to seasons and completes the activity match with one guiding cue.",
        yes: "Independently matches two characteristic clues and one suitable activity to each local seasonal scene by placing or selecting cards.",
      },
    },
  },

  "aivo.geography.1.name-basic-landforms": {
    materials: "raised-line tactile landform maps, clay hill and water models, and landform label cards",
    teach:
      "Earth's surface has shapes called landforms and water bodies, and we can recognize them with our eyes or by tracing their edges with our fingers. A hill is a rounded mound of land that rises higher than the flat ground around it. A river is a long, winding ribbon of water that flows across the land. Now pay special attention to two shapes that look like opposites: an island is a piece of land with water all the way around its outside edge, while a lake is a body of water with land all the way around its outside edge. Checking what is in the middle and what wraps around the edge tells them apart every time!",
    guided: {
      prompt: "Trace your finger around this raised shape on our tactile map: you feel dry bumpy land right in the middle, and smooth blue water completely circling every side of it. What feature did you find?",
      choices: [
        "A winding river",
        "A rounded hill",
        "An island",
      ],
      correct: 2,
      hint: "Notice what is in the center and what wraps all around it: land inside, water all around.",
    },
    practice: {
      prompt: "Now trace a different spot on our clay model: your finger dips into a bowl of blue water, and dry green land wraps completely around every side so the water cannot flow away. Which feature is this?",
      choices: [
        "A lake",
        "An island",
        "A hill",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each shape description from our raised-line map to the landform or water feature it names.",
      pairs: [
        ["Rounded raised mound of land", "Hill"],
        ["Long winding ribbon of moving water", "River"],
        ["Land surrounded on all sides by water", "Island"],
        ["Water surrounded on all sides by land", "Lake"],
      ],
    },
    check: {
      prompt: "Kai points to a blue circle surrounded completely by green meadows and calls it an island. How can we help Kai check the difference between a lake and an island?",
      choices: [
        "An island is always painted blue while lakes are painted green",
        "Check the middle: water surrounded by land is a lake, while land surrounded by water is an island",
        "Both shapes are islands whenever they look round",
      ],
      correct: 1,
    },
    reteach:
      "Let's feel all four shapes on our clay tray with two fingers. First, climb up and over the rounded clay bump—up one side, down the other—that is a hill. Second, trace the narrow curving trench from top to bottom—that flowing water path is a river. Third, tap the little green land dot sitting out in the wide blue water; swim your finger around its edge—water all around land makes an island. Fourth, put your finger in the blue puddle sitting inside the green land; walk your finger around its edge—land all around water makes a lake.",
    transfer: {
      setting: "at the tabletop sand tray",
      prompt: "In our tabletop sand tray, Elena builds a tall rounded mound of damp sand and carves a long curvy ditch filled with water winding beside it. Which two features did Elena model?",
      choices: [
        "A lake and an ocean",
        "An island and a pond",
        "A hill and a river",
      ],
      correct: 2,
    },
    show: {
      prompt: "On the raised-line map, you trace a hill, a river, an island, and a lake. Which description clearly separates the island from the lake?",
      choices: [
        "The island is land completely encircled by water, while the lake is water completely encircled by land",
        "The island is a long winding stream, while the lake is a tall steep mountain",
        "The island and the lake both have water in the center with no shoreline",
      ],
      correct: 0,
      rubric: {
        what: "identifying a hill, river, island, and lake and distinguishing an island from a lake by shape and edge",
        notYet: "Points to features without matching raised or visual shape clues, or reverses island and lake even after tracing.",
        partly: "Identifies hill and river accurately and distinguishes island from lake after an adult prompts to check what is inside versus around the edge.",
        yes: "Locates hill, river, island, and lake on a picture or tactile map and accurately explains or shows the edge difference between an island and a lake.",
      },
    },
  },

  "aivo.geography.1.observe-water-flow": {
    materials: "tilted clay and sand trays, small watering cups, blue flow arrows, and low-spot pool markers",
    teach:
      "Have you ever watched raindrops race down a window or a sloped driveway? Water always moves downhill, from higher ground toward lower ground, because gravity pulls it down. Look at our tilted clay tray: the wooden block underneath lifts one end high like a hillside, and the other end sits low with a shallow dip in the clay. Watch as I pour a slow, gentle trickle near the high top edge. We put a green flag where the trickle starts, lay blue arrows along the downward stream path, and place a round marker at the low dip where the water stops and collects into a tiny pool.",
    guided: {
      prompt: "Our clay tray is propped up high on the left end and sits flat with a shallow hollow on the right end. If we pour a small cup of water near the high left end, which way will the trickle travel?",
      choices: [
        "Straight up over the raised left wall",
        "Downhill from the high left end toward the low right hollow",
        "It will stay frozen in a single dot without moving",
      ],
      correct: 1,
      hint: "Find which side of the tray is lifted higher and which side is lower. Water always travels downhill.",
    },
    practice: {
      prompt: "After pouring a small stream on our sloped sand model, the trickle winds down past two pebbles and stops in a low basin near the bottom corner. Where should you place the pool marker?",
      choices: [
        "At the very top edge where the cup poured",
        "Halfway up the steepest ridge beside a dry rock",
        "In the low basin at the bottom where the water gathers",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each spot on our tilted clay tray to what happens to the water there.",
      pairs: [
        ["High raised edge", "Starting point of the pour"],
        ["Sloped middle track", "Downhill path of the trickle"],
        ["Low shallow dip at the bottom", "Place where water collects"],
      ],
    },
    check: {
      prompt: "Nadia predicts that water poured in the middle of a tilted sand tray will climb backward up to the high top rim. What will actually happen when she pours?",
      choices: [
        "The water will flow downward from the middle toward the lower end",
        "Half the water will climb uphill and stop at the raised wooden block",
        "The sand will soak up the tray and lift the lower end higher",
      ],
      correct: 0,
    },
    reteach:
      "Let's test slope with a marble before we pour water! Lay one hand on the high end of the tray and one hand on the low end so you can feel the slant. Set a small marble at the high end and let go: it rolls downhill every time and settles in the lowest dip. Poured water follows the exact same rule. First, mark where your pour starts at the top. Second, trace your finger downhill along the wet trail. Third, tap the puddle at the bottom where the water collects because there is nowhere lower to go.",
    transfer: {
      setting: "outside on the sloped sidewalk",
      prompt: "After a morning rainstorm, our class looks at a playground sidewalk that tilts gently down toward a low grass ditch. Where will we find the biggest puddle collecting?",
      choices: [
        "Balanced on the highest bump of the sidewalk",
        "In the low grass ditch at the bottom of the slope",
        "Stuck partway up a steep concrete step",
      ],
      correct: 1,
    },
    show: {
      prompt: "On a tilted clay tray with a high ridge and a low bowl, you mark the start, trace the wet path, and place the pool marker. Which record matches how water really moves?",
      choices: [
        "Start at the bottom bowl, arrows pointing uphill, pool marker on the high ridge",
        "Start in the middle, arrows pointing in circles, no water collecting anywhere",
        "Start on the high slope, arrows pointing downhill, pool marker in the low collecting bowl",
      ],
      correct: 2,
      rubric: {
        what: "tracking the downhill path of poured water on a tilted model and marking where it collects",
        notYet: "Places flow arrows pointing uphill or puts the pool marker on a high dry ridge rather than the low basin.",
        partly: "Marks the starting spot and traces the wet trail accurately, then locates the low collecting spot after one prompt.",
        yes: "Independently marks the pour start, traces the downhill flow path, and points to or marks the low place where water collects.",
      },
    },
  },

  "aivo.geography.1.compare-city-farm": {
    materials: "large city street and farm scene mats, feature picture cards, and clue pointer sticks",
    teach:
      "Different places have different sights, buildings, and land uses, and picture clues help us tell a city scene from a farm scene. In a city scene, buildings often rise tall and close together, sidewalks stay busy with shops, crosswalks, and buses, and parks sit nestled between streets. In a farm scene, wide green fields stretch across open space for growing crops, big barns and silos store hay and grain, and tractors roll down dirt lanes. Some features—like a friendly dog, a shade tree, or a pickup truck—can fit in both places if we point to a real clue in the picture!",
    guided: {
      prompt: "Look at this feature card showing a tall glass apartment building beside a painted crosswalk and a city bus stop. Which scene mat does this card fit best?",
      choices: [
        "The city street scene mat",
        "The farm pasture scene mat",
        "A snowy mountaintop with no roads",
      ],
      correct: 0,
      hint: "Look closely at the tall apartment building, crosswalk, and bus stop. Where do buildings stand tall and close together?",
    },
    practice: {
      prompt: "Next, look at a picture card showing a red hay barn, a round grain silo, and rows of sprouting corn stretching across a wide field. Which scene does this belong in?",
      choices: [
        "A crowded downtown subway station",
        "The farm scene with open land",
        "An indoor shopping mall",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Place each picture feature into the scene where it fits best—city, farm, or both.",
      pairs: [
        ["Tall apartment tower and subway stairs", "City scene"],
        ["Red barn and tractor in a cornfield", "Farm scene"],
        ["Busy crosswalk with traffic signals", "City scene"],
        ["School bus picking up children", "Can fit in both scenes"],
      ],
    },
    check: {
      prompt: "Owen placed a picture of a big shady maple tree onto the city scene mat, and Mia says trees only belong on farms. Who has a good point?",
      choices: [
        "Mia, because cities never have any green plants or parks",
        "Neither child, because maple trees only grow on ocean islands",
        "Owen, because trees can grow in city parks and along sidewalks as well as on farms",
      ],
      correct: 2,
    },
    reteach:
      "Let's look for two big space clues before placing each card. Open your arms wide: wide open fields, barns, fences, and tractors belong in the farm scene because crops and animals need lots of open land. Now bring your hands close together like tall buildings standing shoulder to shoulder: skyscrapers, apartments, storefronts, and city buses belong in the city scene because many neighbors share a compact space. And if a card shows something both places share—like a library bookmobile or a garden tree—point to a clue in the scene to explain your spot.",
    transfer: {
      setting: "reading a class picture book",
      prompt: "On page six of our storybook, the illustration shows cows grazing beside a wooden fence, a chicken coop, and a gravel lane with no traffic lights. Which setting is the story showing?",
      choices: [
        "A farm setting with open pasture and animal buildings",
        "A busy city avenue lined with skyscrapers",
        "An airport runway full of jet planes",
      ],
      correct: 0,
    },
    show: {
      prompt: "You sorted four cards—a subway entrance, a tractor, a tall apartment building, and a dairy barn—onto the city and farm mats. Which sorting and clue match accurately?",
      choices: [
        "Tractor and barn in the city because both have wheels and doors",
        "Subway entrance and apartment in the city; tractor and dairy barn on the farm, backed by building and field clues",
        "All four cards stacked on the farm mat because farms have tall towers",
      ],
      correct: 1,
      rubric: {
        what: "sorting city and farm feature cards into matching scenes using visual clues",
        notYet: "Places feature cards onto city and farm mats without connecting them to building, land, or vehicle clues.",
        partly: "Sorts three or four feature cards accurately and points to a supporting clue after an adult asks what detail stands out.",
        yes: "Places four supplied feature cards into appropriate city or farm scenes (allowing justified overlap) and identifies a supporting visual detail independently.",
      },
    },
  },

  "aivo.geography.1.describe-own-place": {
    materials: "town photo strips, landmark symbol cards, Velcro guide boards, and label tiles",
    teach:
      "Every town has its own special mix of places that help people recognize it. If a brand-new friend visited our town for the first time, we could build a three-picture guide to show what is really here! Look at our photo board for Maple Creek: we see the brick public library, the green playground by Maple Creek, and the corner bakery on Oak Street. We pick three true features from our town and line them up with clear labels or symbols. We leave out pictures of things our town does not have—like a giant ocean lighthouse if our town sits far inland—so our guide tells the real story of home.",
    guided: {
      prompt: "Our sample town of Maple Creek has a creek bridge, a brick library, a community park, and a fire station, and sits far from the ocean. Which three cards make an accurate picture guide for Maple Creek?",
      choices: [
        "Ocean beach, coral reef, and cruise ship",
        "Desert sand dunes, cactus trail, and camel barn",
        "Brick library, creek bridge, and community park",
      ],
      correct: 2,
      hint: "Check which features actually exist in Maple Creek rather than in a faraway beach or desert.",
    },
    practice: {
      prompt: "Sora is making a three-symbol town guide for her hometown of Pine Valley, which has a train depot, an elementary school, and a tall sledding hill. Which symbol does NOT belong on her guide?",
      choices: [
        "A salty ocean pier with surfboards",
        "The neighborhood train depot",
        "The red-brick elementary school",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each town feature card to how a visitor would use it in a town picture guide.",
      pairs: [
        ["Public library photo", "Place to borrow books"],
        ["Neighborhood park symbol", "Place to play outside"],
        ["Main Street grocery card", "Place to buy fresh food"],
        ["Town creek bridge picture", "Place to cross the water"],
      ],
    },
    check: {
      prompt: "Gabe built a town guide with just one picture—a playground—and left the other two slots empty. What does Gabe need to add so his guide shows three features of his town?",
      choices: [
        "Two more copies of the exact same playground photo",
        "Two different real features from his town, such as the library and firehouse",
        "Two pictures of castles from a fairy-tale book",
      ],
      correct: 1,
    },
    reteach:
      "Let's build a town guide row one square at a time using three helper questions. Square one: where do people in this town learn or borrow books? Pick that real photo or symbol, like the school or library. Square two: where do people go outside to play or enjoy nature? Pick the real park, pond, or trail card. Square three: where do people shop, eat, or get help? Pick the real market, bakery, or fire station card. Now touch all three squares from left to right and check: can a visitor really see every single one in this town? Three real features make a true guide!",
    transfer: {
      setting: "making a welcome card for a new classmate",
      prompt: "A new student is moving to Riverbend Town, which is known for its Saturday farmers' market, its bike path beside the river, and its yellow schoolhouse. Which welcome strip helps the classmate learn about Riverbend?",
      choices: [
        "Three blank boxes with no words or symbols",
        "Pictures of a snow volcano, a jungle waterfall, and a space rocket",
        "Labeled cards for the farmers' market, river bike path, and schoolhouse",
      ],
      correct: 2,
    },
    show: {
      prompt: "You are creating a labeled three-feature picture guide for a familiar town. Which finished board clearly shows three accurate features of that town?",
      choices: [
        "Three distinct real town features arranged in a labeled row, tactile strip, or AAC sequence",
        "One real town picture paired with two imaginary dragon castles",
        "A pile of ten mixed cards with no labels showing which town they fit",
      ],
      correct: 0,
      rubric: {
        what: "selecting and presenting three accurate features of a familiar or supplied town",
        notYet: "Selects fewer than three features or includes unrelated places not found in the familiar or supplied town.",
        partly: "Chooses two accurate town features independently and adds a third real feature with one educator prompt.",
        yes: "Selects three accurate, distinct features of the familiar or supplied town and presents them in a labeled picture row, tactile panel, or AAC response.",
      },
    },
  },

  "aivo.geography.1.locate-town-state": {
    materials: "raised-border state maps, tactile town dot stickers, and state name cards",
    teach:
      "Think of how a lunchbox fits inside a backpack: a smaller thing lives inside a bigger thing. On a map, your home town works the exact same way—your town is a small dot sitting INSIDE the larger outline of your state! Look at our raised-line map of Ohio. First, I search inside the border until my finger finds the small star or dot labeled with our town's name. Next, I trace my finger all the way around the raised outer border of the whole state shape that holds our town dot. One town dot inside, one bigger state shape surrounding it.",
    guided: {
      prompt: "On our tactile regional map, the dot for Springfield sits inside the outlined shape of Illinois, right next to the neighboring shape of Indiana. When you trace the state that holds Springfield, which border should your finger follow?",
      choices: [
        "The raised border of Illinois surrounding the Springfield dot",
        "The border of Indiana on the far side of the line",
        "Only the tiny circle around the town dot itself",
      ],
      correct: 0,
      hint: "Find the Springfield dot first, then look at which larger state shape wraps all the way around that dot.",
    },
    practice: {
      prompt: "A state map shows three town dots inside Oregon—Portland, Salem, and Bend—and one dot across the northern border in Washington. Where do you look to find Salem?",
      choices: [
        "Outside Oregon in the blue ocean margin",
        "At the labeled Salem dot inside Oregon's state border",
        "Inside Washington's state border to the north",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each map part to what it shows when you locate a town inside its state.",
      pairs: [
        ["Small labeled dot", "Location of one town"],
        ["Large outlined shape around the dot", "The state holding the town"],
        ["Raised outer line", "Border between two states"],
      ],
    },
    check: {
      prompt: "Liam wants to show his grandma where his town of Austin sits in Texas. He taps the dot for Austin, then points to a tiny island far away in the corner box. What should he trace instead to show Austin's state?",
      choices: [
        "The map title printed at the very top of the paper",
        "The small key box beside the corner",
        "The large Texas state shape that contains the Austin dot",
      ],
      correct: 2,
    },
    reteach:
      "Let's use a two-step finger game called Dot-Then-Outline. Step one: put your pointer finger right on the named town dot and say 'My town is a dot.' Keep your other hand flat on the map so it does not slide. Step two: start at the town dot and walk your finger outward until you bump into the raised border line, then trace all the way around that one shape until you come back to where you met the line. Everything inside that loop is the state! Small dot = town; big surrounding shape = state.",
    transfer: {
      setting: "at the school hallway map",
      prompt: "On the large United States wall map in the hallway, Clara finds the dot for her cousin's town of Burlington inside Vermont. Which statement describes what the map shows?",
      choices: [
        "Burlington is a smaller town located inside the larger state of Vermont",
        "Vermont is a tiny town located inside the larger state of Burlington",
        "Burlington and Vermont are two separate continents across the sea",
      ],
      correct: 0,
    },
    show: {
      prompt: "Look at our labeled tactile map with town dots and state borders. Which action shows how to locate a chosen town and its state?",
      choices: [
        "Trace a neighboring state first and leave the town dot unfound",
        "Point to or select the labeled town dot, then trace or select the state outline containing that dot",
        "Point to the center of the ocean and read a random state name",
      ],
      correct: 1,
      rubric: {
        what: "locating a chosen town dot and tracing or selecting the state that contains it on a labeled map",
        notYet: "Touches random spots on the map without connecting the town label to its dot or the dot to its surrounding state.",
        partly: "Finds either the town dot or the state outline on their own and locates the other piece after one directional cue.",
        yes: "Points to or selects the labeled town dot and traces or selects the containing state shape accurately on a print or tactile map.",
      },
    },
  },

  "aivo.geography.1.compare-then-now-photos": {
    materials: "paired then-and-now neighborhood photo cards, green same-clue rings, and yellow change stickers",
    teach:
      "Old photographs are like time machines that let us see what a neighborhood looked like long ago. To match a 'then' photo with a 'now' photo of the exact same place, look first for a steady landmark that stayed put—like a tall stone clock tower, a curved river bend, or an old brick schoolhouse. Once you spot that same landmark in both pictures, play change detective! Look around the edges to find one thing that changed over time: maybe a dusty dirt road became a smooth paved street, saplings grew into giant trees, or a new bus shelter appeared.",
    guided: {
      prompt: "Photo A (from 1930) shows a stone clock tower beside a dirt lane with a horse wagon. Which newer photo matches the exact same street corner?",
      choices: [
        "A photo of a beach pier with sailboats and no buildings",
        "A photo of snowy evergreen woods with a wooden cabin",
        "A photo of the same stone clock tower beside a paved street with city buses",
      ],
      correct: 2,
      hint: "Look for the sturdy landmark from 1930 that would still stand in the same spot today.",
    },
    practice: {
      prompt: "You matched two photos of Cedar School from 1955 and today because both show the same arched brick doorway. In the 1955 photo there is an empty gravel yard, and today there is a bright playground and tall shade trees. What is one clear change?",
      choices: [
        "A playground and tall shade trees replaced the empty gravel yard",
        "The arched brick doorway vanished completely",
        "The sky disappeared from the newer photo",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each detail from our paired Main Street photos into Stayed the Same or Changed Over Time.",
      pairs: [
        ["Old brick clock tower on the corner", "Stayed the same"],
        ["Curved stone bridge over the creek", "Stayed the same"],
        ["Dirt lane turned into paved sidewalk", "Changed over time"],
        ["Small saplings grew into wide shade trees", "Changed over time"],
      ],
    },
    check: {
      prompt: "Zoe pairs an old black-and-white photo of a train station with a new color photo of a grocery store simply because both photos have a blue sky. Why is that not a strong match?",
      choices: [
        "Old black-and-white photos never show buildings",
        "Many places share a sky; matching photos need a steady landmark in the same spot",
        "Grocery stores can never appear in color photographs",
      ],
      correct: 1,
    },
    reteach:
      "Let's use two colored markers side by side: green for Same and yellow for Changed. Put the old photo on the left and the new photo on the right. First, take your green ring and look for one big steady thing that shows up in both frames—like a hill shape, a brick arch, or a stone bridge. Set a green ring on it in both photos to prove it is the same place! Second, pick up one yellow sticker and scan the road, trees, and small shops until you spot something brand new or different. Stick yellow on that one change.",
    transfer: {
      setting: "visiting the local history display",
      prompt: "At the town hall photo board, a 1940 photo shows the stone library steps facing an open grass lot, and a photo from this year shows the same stone library steps facing a tiled fountain plaza. Which detail proves both photos show the same spot?",
      choices: [
        "The tiled fountain that was not built in 1940",
        "The modern sneakers worn by visitors today",
        "The matching stone library steps standing in the same spot",
      ],
      correct: 2,
    },
    show: {
      prompt: "You have an old photo and three newer photos of nearby streets. Which step completes the then-and-now match accurately?",
      choices: [
        "Pair the two photos sharing the same steady landmark, then mark one feature that changed in the newer view",
        "Pick the brightest newer photo and ignore what buildings appear",
        "Mark the landmark that stayed identical and call it the only change",
      ],
      correct: 0,
      rubric: {
        what: "pairing old and new photos of the same place using a stable landmark and identifying one change",
        notYet: "Pairs unrelated photos or points to a stable feature without identifying what changed between then and now.",
        partly: "Matches the photo pair using a steady landmark and marks one changed feature after an adult cues to look at roads, trees, or new additions.",
        yes: "Accurately pairs a then-and-now photo using a stable feature and marks or indicates one clear changed feature independently.",
      },
    },
  },

  "aivo.geography.1.plan-playground-route": {
    materials: "laminated playground maps, dry-erase path pens, landmark check-off chips, and mover tokens",
    teach:
      "A simple playground map helps us plan where to go before we even take our first step! Suppose we start at the classroom door and want to reach the sandbox on the far side of the yard. First, I trace a clear, safe path with my finger on the map from the door to the sandbox. Next, I pick two big landmarks sitting right along my drawn line—first the big oak tree, and second the blue swing set—and place numbered check-off chips on them in order. As we walk, roll, or slide our map token along the route, we check off the oak tree first and the swing set second so we know we stayed right on track.",
    guided: {
      prompt: "On our playground map, the path from the school door to the garden shed passes the red slide first and the water fountain second. Which landmark should we check off FIRST as we follow the path?",
      choices: [
        "The garden shed before leaving the door",
        "The red slide along the first stretch of the path",
        "The water fountain before passing the slide",
      ],
      correct: 1,
      hint: "Trace from the school door toward the garden shed and notice which landmark your finger meets first.",
    },
    practice: {
      prompt: "Our planned path on the map goes from the blacktop gate past the basketball hoop, then past the picnic bench, and ends at the climbing dome. You just passed and checked off the basketball hoop. Which landmark comes next?",
      choices: [
        "Back to the blacktop gate",
        "The school bus lane outside the fence",
        "The picnic bench on the way to the climbing dome",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each part of our playground route plan to its job.",
      pairs: [
        ["Classroom door symbol", "Start of the route"],
        ["Big oak tree chip #1", "First landmark to pass"],
        ["Blue swing set chip #2", "Second landmark to pass"],
        ["Sandbox star marker", "Finish spot"],
      ],
    },
    check: {
      prompt: "While testing a playground map route that should pass the oak tree then the swing set, Jayden heads straight across the field to the fence and never sees the oak tree. What does that tell us?",
      choices: [
        "He drifted off the planned route and should check the map to head past the oak tree",
        "The oak tree moved to a different playground",
        "Landmarks do not matter once you start moving",
      ],
      correct: 0,
    },
    reteach:
      "Let's rehearse our playground path with a little mover token on the tabletop map first! Place the token on the Start door. Now slide your finger slowly along the green path line until you pass a big landmark—stop! Put Chip 1 there and name it. Keep sliding toward the Finish star until you pass a second landmark—stop! Put Chip 2 there and name it. Now move your token from Start, tap Chip 1, tap Chip 2, and land on Finish. When we head outside—walking, rolling, or guiding our token—we look for Chip 1 first and Chip 2 second.",
    transfer: {
      setting: "at the community park",
      prompt: "At Maple Park, the park map shows a paved trail from the parking gate past the stone fountain first and the wooden bridge second to reach the duck pond. Which order of landmarks confirms you are on the right path?",
      choices: [
        "Wooden bridge first, then parking gate, then stone fountain",
        "Stone fountain first, then wooden bridge, then duck pond",
        "Duck pond first, then wooden bridge, then stone fountain",
      ],
      correct: 1,
    },
    show: {
      prompt: "Using the playground map, you trace a route from the gym door to the garden beds passing the hopscotch court and then the shade pergola. Which plan checks off the route accurately?",
      choices: [
        "Pick two landmarks on the opposite side of the yard away from your drawn path",
        "Skip checking landmarks and guess which way to turn",
        "Trace the path, mark hopscotch first and shade pergola second, and check off each in order while traveling or moving the token",
      ],
      correct: 2,
      rubric: {
        what: "planning a playground route on a simple map and checking off two landmarks in order",
        notYet: "Draws a path disconnected from the destination or picks landmarks not on the chosen route.",
        partly: "Shows a workable path on the map and checks off two landmarks in order after an adult cues which landmark comes first.",
        yes: "Plans a clear playground route on a map or model, selects two landmarks in sequence, and confirms each during a guided trip or token simulation.",
      },
    },
  },

  "aivo.geography.1.site-class-item": {
    materials: "classroom floor maps, movable furniture markers, reason cards, and yarn path strips",
    teach:
      "A classroom map is not only for finding things—it also helps us solve space problems and decide where something new should go! Suppose our class gets a cozy new reading corner with floor pillows and a low bookshelf. Before picking a spot on the room map, we check three smart questions: Is there enough open floor space? Is it quiet enough for reading, away from the noisy door or sink? And can every classmate, including someone using a wheelchair or walker, travel along a clear, wide walkway to reach it without bumping furniture? A good map plan always gives a clear reason.",
    guided: {
      prompt: "Look at our classroom map to place a new quiet reading corner. One open corner sits by the back bookshelf away from the noisy doorway, another spot blocks the hallway door, and a third spot sits right under the splashing art sink. Which spot works best?",
      choices: [
        "The open corner beside the back bookshelf away from the doorway",
        "Right in front of the hallway door where everyone lines up",
        "Under the splashing art sink where wet paintbrushes drip",
      ],
      correct: 0,
      hint: "Books need a dry, calm place with open room and a clear walkway so no doorway gets blocked.",
    },
    practice: {
      prompt: "Our class is adding a tray of sunny tomato seedlings that need bright sunlight every day and room for students to water them safely. Look at the room map: where should we place the plant table?",
      choices: [
        "Inside the dark coat closet behind the jackets",
        "Beside the sunny south window with a wide walkway in front",
        "Directly across the fire exit path",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each new classroom item to the best location reason on our room map.",
      pairs: [
        ["Cozy reading rug", "Quiet corner away from the busy door"],
        ["Seedling plant table", "Sunny window ledge with water access"],
        ["Paint drying rack", "Close to the art sink with open aisle"],
        ["Backpack cubby shelf", "Near the entrance without blocking the door"],
      ],
    },
    check: {
      prompt: "Marco puts the marker for a new puzzle table right in the narrow walkway between the desks and the bathroom door. Why should our class choose a different spot on the map?",
      choices: [
        "Puzzle tables are only allowed outdoors",
        "Tables cannot sit near blue painted walls",
        "Blocking a walkway makes it hard and unsafe for classmates to pass through",
      ],
      correct: 2,
    },
    reteach:
      "Let's test any new spot on our room map with the Three-Check Yarn Test. First, place your furniture token on an open space on the map—make sure it does not cover another table. Second, lay a piece of yarn from the classroom door to your token and to the sink: if the yarn bends smoothly without hitting walls or squeezed desks, everyone has clear access! Third, pick a reason card that matches what the item needs—Quiet for reading, Sunlight for plants, or Near Water for painting. Open space, clear path, and smart reason make a winning spot.",
    transfer: {
      setting: "helping set up the school library",
      prompt: "The librarian asks our class to pick a spot on the library map for a new tactile puzzle basket. Which site and reason fit best?",
      choices: [
        "At a low open table beside the quiet story rug with a wide clear aisle",
        "Stacked right on top of the checkout scanner counter",
        "Tucked behind the swinging entrance door where people step in",
      ],
      correct: 0,
    },
    show: {
      prompt: "Place a marker for a new quiet listening station on our classroom map and explain your choice. Which plan shows thoughtful map siting?",
      choices: [
        "Set the listening station beside the noisy block crash zone with chairs blocking the path",
        "Set the listening station in a quiet back alcove with open space and an unobstructed path from the desks",
        "Set the listening station in front of the emergency exit so nobody walks past it",
      ],
      correct: 1,
      rubric: {
        what: "choosing a practical classroom map site for a new item and supporting it with a space, quiet, or access reason",
        notYet: "Places the item marker in a blocked doorway, occupied space, or mismatched area without offering a workable reason.",
        partly: "Chooses an open, workable site on the map and selects a matching reason card or traces a clear path with one prompt.",
        yes: "Places the new item marker at a feasible location on the class map and independently indicates a valid space, quiet, light, or clear-access reason.",
      },
    },
  },

  "aivo.geography.1.find-symbol-key": {
    materials: "picture and tactile park maps with separate map keys, symbol matching tiles, and location pointers",
    teach:
      "A map cannot fit full-sized buildings or long sentences everywhere, so mapmakers draw small pictures or shapes called symbols. How do we know what each symbol stands for? We check the map key first! The map key is the small box tucked in the corner that pairs every symbol with its meaning—for example, a pine tree triangle means picnic grove, a blue wave means duck pond, and a red cross means first-aid station. Once I read the symbol in the key, I scan the map until I spot that exact same symbol and point to its location.",
    guided: {
      prompt: "Look at our park map key: a green bench means rest area, a brown bridge means footbridge, and a yellow star means playground. You want to find the playground on the map. Which symbol should you search for?",
      choices: [
        "The brown bridge symbol",
        "The green bench symbol",
        "The yellow star symbol",
      ],
      correct: 2,
      hint: "Always check the key box first. Which little shape sits right next to the word playground?",
    },
    practice: {
      prompt: "On our neighborhood tactile map, the key shows that an open book stands for library, a red bell stands for firehouse, and a white letter M stands for market. On the map, the open book sits beside Oak Street. What is located beside Oak Street?",
      choices: [
        "The neighborhood library",
        "The corner firehouse",
        "The grocery market",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Use this map key rule to match each symbol to the place it represents on the town map.",
      pairs: [
        ["Open book icon", "Public library"],
        ["Pine tree triangle", "Picnic park"],
        ["Blue wavy lines", "Duck pond"],
        ["Red cross square", "First-aid booth"],
      ],
    },
    check: {
      prompt: "Devon sees a red cross symbol near the park gate and guesses it means a pizza stand without looking at the map key. What should Devon do before naming the place?",
      choices: [
        "Draw a pizza slice on top of the map",
        "Look in the map key box to see what the red cross symbol really stands for",
        "Ask a friend to guess a different food",
      ],
      correct: 1,
    },
    reteach:
      "Let's practice the Key-First Finger Hop! Step one: place your left finger on the map key box at the corner of the page and keep it parked there. Find the word or picture for the place you need—say, the duck pond—and notice its symbol, the blue wave. Step two: hop your right finger across the map looking only for that exact blue wave. When your right finger lands on the matching blue wave, check back at your left finger in the key to make sure they match. Key first, map second—no guessing needed!",
    transfer: {
      setting: "at the children's zoo",
      prompt: "At the children's zoo, the map key shows a paw print for animal barns, a cup for the snack stand, and a water droplet for drinking fountains. You feel thirsty near the giraffe fence. Which symbol in the key helps you find water on the map?",
      choices: [
        "The paw print symbol",
        "The cup symbol for popcorn",
        "The water droplet symbol",
      ],
      correct: 2,
    },
    show: {
      prompt: "Our accessible town map key shows a tent for campground, a canoe for boat launch, and a hiker icon for trailhead. Which sequence shows finding all three features correctly using the key?",
      choices: [
        "Check each symbol in the key first, then locate the matching tent, canoe, and hiker icons on the map",
        "Point to three random spots on the map before ever looking at the key",
        "Match all three places to the canoe icon because it is blue",
      ],
      correct: 0,
      rubric: {
        what: "checking a map key to decode symbols and locating three matching features on a map",
        notYet: "Guesses feature locations on the map without referring to the map key symbols.",
        partly: "Checks the key and finds one or two features accurately, locating the third after a reminder to match the symbol shape.",
        yes: "Independently checks the map key for three symbols and accurately points to or selects each matching feature on the map.",
      },
    },
  },

  "aivo.geography.1.make-simple-map": {
    materials: "blank room-outline mats, foam shape symbols, key strip templates, and matching picture labels",
    teach:
      "Today you get to be the mapmaker! You can create a simple map of a classroom or bedroom using your own clear symbols, seen from above like a bird looking down. Start with three big objects in the room—for example, a bed by the left wall, a round rug in the middle, and a desk under the window. Choose a simple shape for each one: a blue rectangle for the bed, a yellow circle for the rug, and a green square for the desk. Place each shape in the right part of your room outline, and then put every shape into a key box at the bottom with its name so anyone can read your map!",
    guided: {
      prompt: "You are making a bedroom map where the round rug lies in the center, the bed sits along the left wall, and the bookcase stands under the top window. You pick a purple circle for the rug. Where should you place the purple circle on your room outline?",
      choices: [
        "Right in the center of the room outline",
        "Outside the bedroom wall in the hallway",
        "Stacked on top of the window line",
      ],
      correct: 0,
      hint: "Look at where the real rug lies in the bedroom, and place its circle symbol in that matching spot.",
    },
    practice: {
      prompt: "Nina drew a triangle, a star, and a rectangle on her classroom map, and put them in the exact spots of the sink, teacher desk, and reading rug—but her classmate cannot tell which shape means what. What important part did Nina leave off her map?",
      choices: [
        "A drawing of the clouds outside",
        "A map key showing what each of her three symbols stands for",
        "Ten more unlabeled squiggles along the border",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each foam symbol on our bedroom map to the matching key entry it needs.",
      pairs: [
        ["Blue rectangle along left wall", "Key: Blue rectangle = Bed"],
        ["Yellow circle in middle of floor", "Key: Yellow circle = Rug"],
        ["Green square under window", "Key: Green square = Desk"],
        ["Red strip at bottom wall", "Key: Red strip = Door"],
      ],
    },
    check: {
      prompt: "Ben used a plain blue square to stand for the sink, the bookshelf, AND the round table on his classroom map. Why will that confuse someone reading Ben's map?",
      choices: [
        "Blue squares are too bright for paper maps",
        "Classrooms never have sinks and bookshelves together",
        "Each different object needs its own distinct symbol so readers can tell them apart",
      ],
      correct: 2,
    },
    reteach:
      "Let's build a three-symbol room map together in three easy steps. Step one: pick three different foam shapes—say a rectangle, a circle, and a triangle—so no two objects share the exact same symbol. Step two: look at where each real piece sits in the room (near the door, by the window, or in the center) and set its matching foam shape in that same spot on your map mat. Step three: place a matching twin of each foam shape onto your key strip at the bottom beside its picture or word label. Now any visitor can read your map right away!",
    transfer: {
      setting: "mapping a play corner",
      prompt: "To map the classroom play corner, Theo places an orange square for the puppet stage along the back wall, a green oval for the dress-up bin on the right, and a blue diamond for the seating mat in front. What completes his map key?",
      choices: [
        "Pairing orange square with puppet stage, green oval with dress-up bin, and blue diamond with seating mat",
        "Writing only his own name in the corner with no shapes",
        "Putting three red triangles in the key instead of the shapes on the map",
      ],
      correct: 0,
    },
    show: {
      prompt: "You build a bedroom or classroom map with three symbols placed in recognizable positions and a key strip at the bottom. Which map is ready for a classmate to read?",
      choices: [
        "Three symbols piled in one corner with an empty key strip",
        "Three distinct symbols placed where the real furniture sits, each matched to its object label in the key",
        "One big drawing of a smiling face covering the entire room mat",
      ],
      correct: 1,
      rubric: {
        what: "creating a simple room map with three positioned symbols and a matching key",
        notYet: "Places fewer than three symbols, scatters symbols without relation to room positions, or omits matching key entries.",
        partly: "Places three distinct symbols in recognizable spots and completes the matching key after an adult prompts to label each mark.",
        yes: "Builds or draws three distinct symbols in recognizable room positions and pairs each symbol with its matching object or label in a key independently.",
      },
    },
  },

  "aivo.geography.1.use-left-right": {
    materials: "floor masking-tape paths, left and right arrow cards, wrist-band cues, and floor start mats",
    teach:
      "Left and right turn words help us guide a partner cleanly around corners! Remember one golden rule of turns: always check left and right from the direction the TRAVELER is facing, not from where someone else is standing. Look at our taped floor path: the traveler starts facing forward toward the blue door. First, walk or roll straight to the yellow cone, turn left—toward your left wrist band—and move to the red block. Next, face the red block and turn right—toward your right wrist band—to reach the star mat. When we line up a Left arrow card and then a Right arrow card in order, our partner can follow every corner!",
    guided: {
      prompt: "A traveler faces forward down a taped hallway path, walks to the first corner, and sees the tape bend toward their left hand with the green wrist band. Which turn direction should we give at this corner?",
      choices: [
        "Turn backward to the start mat",
        "Turn right toward the opposite wall",
        "Turn left toward the green wrist band",
      ],
      correct: 2,
      hint: "Imagine standing in the traveler's shoes facing down the tape. Which hand side does the tape bend toward?",
    },
    practice: {
      prompt: "On a two-turn taped floor maze, a robot toy starts facing the window. At corner one, the tape bends to the robot's right. After turning right, the robot rolls to corner two where the tape bends to the robot's left toward the finish star. Which arrow strip guides the robot from start to finish?",
      choices: [
        "Right arrow first, then Left arrow second",
        "Left arrow first, then Left arrow second",
        "Right arrow first, then Right arrow second",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each path instruction to what the traveler does on the taped floor route.",
      pairs: [
        ["Stand on the Start square", "Face forward down the first tape line"],
        ["Left arrow card at corner one", "Turn toward the traveler's left side"],
        ["Right arrow card at corner two", "Turn toward the traveler's right side"],
        ["Star mat at the end", "Stop—route complete"],
      ],
    },
    check: {
      prompt: "Sienna stands facing her partner from the opposite end of the path and tells him to turn toward HER left, which sends him off the tape into the chairs! Why did her partner step off the path?",
      choices: [
        "Floor tape paths only allow straight walking with zero turns",
        "Turns must be named from the traveler's facing direction, not someone facing the opposite way",
        "Partners should always turn right twice at every corner",
      ],
      correct: 1,
    },
    reteach:
      "Let's make left and right super clear with our body and a tiny arrow strip! Put a green paper band on your left wrist and hold a toy figure facing the exact same way your toes point. Slide the toy straight to the first corner of the tape. Freeze! Does the next strip of tape go toward your green left wrist or your bare right wrist? Lay that arrow card in slot one. Now turn the toy AND your shoulders to face down that new tape line before sliding to corner two! Check your wrists again and lay the second arrow in slot two. Turning your shoulders with the traveler makes every turn easy to spot.",
    transfer: {
      setting: "in the school hallway maze",
      prompt: "To travel from the art door to the drinking fountain, you head straight down the hall, turn left at the bulletin board, and then turn right at the trophy case. Which two arrow cards in order will guide a classmate to the fountain?",
      choices: [
        "Right arrow first, then Left arrow second",
        "Two Right arrows in a row",
        "Left arrow first, then Right arrow second",
      ],
      correct: 2,
    },
    show: {
      prompt: "A two-turn taped route bends left at the green cone and then right at the blue hoop from the traveler's facing view. Which arrow sequence guides a partner accurately to the finish?",
      choices: [
        "Place Left arrow first and Right arrow second, matching each turn from the traveler's facing direction",
        "Place Right arrow first and Left arrow second by guessing from the opposite wall",
        "Place only one straight arrow and skip both corners",
      ],
      correct: 0,
      rubric: {
        what: "following and sequencing left and right turn directions along a two-turn path from the traveler's facing perspective",
        notYet: "Turns or sequences arrows randomly without aligning left and right to the traveler's facing direction.",
        partly: "Completes or sequences the first turn accurately and corrects the second turn after turning their body or token to face the new direction.",
        yes: "Follows or traces a two-turn path and sets directional arrow cards in accurate order from the traveler's facing direction independently.",
      },
    },
  },

  // ─────────────────────────── GRADE 2 (18 skills) ───────────────────────────

  "aivo.geography.2.find-resources-in-objects": {
    materials: "labeled bicycle diagrams, wooden pencils, natural resource source cards, and yarn connectors",
    teach:
      "Most everyday objects are not made from just one material—they are built from several natural resources put together! Take a close look at a bicycle. Its sturdy steel frame comes from iron ore mined out of rock in the earth. Its clear headlight lens is made of glass melted from fine silica sand. Its grippy tires can be made with natural rubber tapped as milky latex sap from rubber trees—though some modern tires use synthetic rubber made in factories from petroleum oil instead. When we break one familiar object into separate parts, we can trace each piece all the way back to the earth, plants, or rocks where it began.",
    guided: {
      prompt: "Point to the sturdy metal frame on our labeled bicycle diagram. Which natural resource source card connects directly to the metal frame?",
      choices: [
        "Milky latex sap tapped from rubber trees",
        "Metal ore mined from rocks inside the earth",
        "Wool fleece sheared from pasture sheep",
      ],
      correct: 1,
      hint: "Metal frame tubes are forged from iron or aluminum. Where do people dig up metal ore?",
    },
    practice: {
      prompt: "Look closely at the clear glass lens covering a bicycle's front headlight. Which natural source card belongs beside that part?",
      choices: [
        "Pine boards cut from forest logs",
        "Soft white bolls picked from cotton plants",
        "Fine silica sand heated until it melts clear",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Connect each part of a bicycle to the source where its material starts.",
      pairs: [
        ["Steel frame tubes", "Metal ore from underground rock"],
        ["Glass headlight lens", "Melted silica sand"],
        ["Natural rubber tire tread", "Latex sap from rubber trees"],
        ["Synthetic rubber handlebar grip", "Factory-made from petroleum oil"],
      ],
    },
    check: {
      prompt: "A diagram shows two tire tags: one says natural rubber and one says synthetic rubber. How does the source of natural rubber differ from synthetic rubber?",
      choices: [
        "Natural rubber starts as tree sap, while synthetic rubber is manufactured from oil chemicals",
        "Natural rubber is mined as shiny rock, while synthetic rubber grows on oak branches",
        "Both types of rubber are melted directly from beach glass",
      ],
      correct: 0,
    },
    reteach:
      "Let's take a classroom wooden pencil apart with our eyes—it has three different natural sources in one tiny tool! Touch the yellow wooden barrel: wood starts in forest trees. Touch the shiny silver ferrule ring holding the eraser: metal starts as ore dug from rock. Touch the dark writing core inside the tip: graphite is a soft mineral mined from the earth, and many pink erasers use natural rubber from tree sap! Whenever you study an object like a bicycle, name ONE part at a time, ask what material it is made of, and lay a yarn line to its matching natural source card.",
    transfer: {
      setting: "examining a school backpack",
      prompt: "Jalen inspects three parts of his sturdy canvas backpack: the woven cotton fabric, the brass metal zipper teeth, and a natural rubber corner patch. Which set of sources matches all three parts?",
      choices: [
        "Silica sand for cotton, sheep wool for brass, and clay mud for rubber",
        "Cotton plants for fabric, metal ore for zipper teeth, and rubber-tree sap for the patch",
        "Pine trees for all three parts because the backpack sits on a wooden desk",
      ],
      correct: 1,
    },
    show: {
      prompt: "On the labeled bicycle chart, you connect the metal frame, glass headlight, and natural rubber tire to their origin cards. Which set traces all three materials accurately?",
      choices: [
        "Frame to rubber trees, headlight to cotton plants, tire to metal ore",
        "Frame to melted sand, headlight to sheep wool, tire to oak lumber",
        "Frame to metal ore in rock, headlight to melted sand, natural tire to rubber-tree sap",
      ],
      correct: 2,
      rubric: {
        what: "identifying multiple natural resources inside one familiar object and distinguishing natural from synthetic sources when shown",
        notYet: "Links parts of the object to unrelated sources or treats the whole multi-part object as coming from a single material.",
        partly: "Connects two parts accurately to natural resource cards and resolves the third part or natural-versus-synthetic distinction with one cue.",
        yes: "Points to three parts of a bicycle or familiar object and independently connects each to its accurate source card, distinguishing natural rubber from a synthetic alternative when shown.",
      },
    },
  },

  "aivo.geography.2.plan-class-saving": {
    materials: "two-column class saving charts, action icon cards, paired tally stamps, and counting cubes",
    teach:
      "In Grade 2, our class can move beyond one saving habit and build a two-step waste-saving plan! First, we pick TWO realistic ways our class can cut paper or water waste—for instance, Action A: picking half-sheets from the scrap tray for math scratch work, and Action B: checking that the sink tap shuts completely after handwashing. Second, we attach a different tally symbol to each action—blue droplets for water checks and green squares for scrap paper—and record every day from Monday to Friday. At the end of the five school days, we count and compare the two totals to see where our class shines and where we can improve next week.",
    guided: {
      prompt: "Our class picks two saving actions to track for five days: using the scrap-paper box and turning off the faucet while soaping. After five days, the scrap-paper column has 4 green tallies and the faucet column has 5 blue tallies. What does comparing the two totals show?",
      choices: [
        "Our class completed the faucet habit one more day than the scrap-paper habit",
        "Our class wasted more water than paper all week",
        "Our class forgot both habits on every single day",
      ],
      correct: 0,
      hint: "Compare 5 blue tallies with 4 green tallies. Which column has the higher count, and by how many?",
    },
    practice: {
      prompt: "Ms. Rivera's second graders want two practical classroom actions that really cut water or paper waste. Which pair makes a workable class plan?",
      choices: [
        "Stop drinking water all week and throw away every notebook on Tuesday",
        "Write on both sides of practice paper and report dripping sink faucets right away",
        "Turn off the library heater in winter and lock the recycling bin",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each part of our two-step class waste plan to its job during the five-day week.",
      pairs: [
        ["Two action icon cards", "Show the two chosen waste-saving habits"],
        ["Blue droplet stamp", "Tallies completed water-saving days"],
        ["Green square stamp", "Tallies completed paper-saving days"],
        ["Friday total comparison row", "Shows which habit had more completed days"],
      ],
    },
    check: {
      prompt: "Look at Room 204's weekly chart: Action 1 (two-sided printing) earned 5 tallies, and Action 2 (closing the water tap firmly) earned 2 tallies. What smart next step does the chart suggest for Monday?",
      choices: [
        "Erase the two-sided printing tallies so both rows match at two",
        "Stop tracking water because two tallies is already enough",
        "Put a visual reminder card near the sink so the class remembers Action 2 more often",
      ],
      correct: 2,
    },
    reteach:
      "Let's build our two-action chart with real counting cubes so the comparison pops right off the table! Pick two feasible saving icon cards and set them side by side—say, Scrap Paper on the left and Shut-Off Tap on the right. Assign a green stamp to Scrap Paper and a blue stamp to Shut-Off Tap so the two rows never mix together. Each school day from Monday through Friday, add one stamp—and one matching cube—only for each action the class really did. On Friday, stand the green tower beside the blue tower to compare which saving habit happened more days.",
    transfer: {
      setting: "in the school lunchroom",
      prompt: "Second graders design a five-day lunchroom waste plan with two actions: taking only one napkin at a time and pouring leftover milk cleanly before stacking trays. After five days, Napkins has 5 tallies and Tray Stacking has 3 tallies. Which conclusion is accurate?",
      choices: [
        "Students met the napkin goal every day and met the tray-stacking goal on three of the five days",
        "Students skipped both lunchroom habits all week long",
        "Tray stacking happened two more days than taking one napkin",
      ],
      correct: 0,
    },
    show: {
      prompt: "You choose two practical ways to cut classroom water or paper waste, assign each a tally symbol, and record five school days (4 marks for paper reuse, 5 marks for faucet shut-off). Which report accurately summarizes the plan and results?",
      choices: [
        "One habit was tracked with mixed symbols and the two totals cannot be compared",
        "Two clear waste-saving habits were tracked with paired symbols, showing faucet shut-off beat paper reuse by 1 day",
        "Paper reuse happened more days than faucet shut-off because 4 is larger than 5",
      ],
      correct: 1,
      rubric: {
        what: "planning two practical class waste-reduction actions, tracking each with a tally symbol across five days, and comparing totals",
        notYet: "Chooses unworkable actions, mixes tallies without distinct symbols, or leaves totals uncompared.",
        partly: "Selects two feasible actions and records tallies across five days, comparing the two totals after one guiding prompt.",
        yes: "Independently chooses two realistic waste-saving actions via icons or AAC, pairs a tally symbol with each, tracks five days, and accurately compares both weekly totals.",
      },
    },
  },

  "aivo.geography.2.spot-land-changes": {
    materials: "before-and-after landscape photo pairs, transparent change-marker chips, and human-vs-season clue cards",
    teach:
      "People often reshape the land to build homes, travel safely, or grow food—and before-and-after maps or photos let us spot those human changes clearly. When you compare an older photo of a valley with a newer photo of the exact same valley, look for things people added, moved, or cleared: a paved road curving across grass, neat plowed rows of a new farm field, a bridge spanning a creek, or a row of new houses. Be careful not to mix human land changes with natural seasonal changes! Snow melting or maple leaves turning orange happen every year on their own, while roads, farms, and buildings show how people changed the land.",
    guided: {
      prompt: "Compare two aerial photos of Willow Valley taken ten years apart. In the newer photo, oak trees are covered in autumn gold leaves, a new two-lane highway crosses the hill, and a solar farm sits in the meadow. Which two changes were made by people?",
      choices: [
        "The autumn gold leaves and the blue afternoon clouds",
        "Only the shadows stretching behind the oak trees",
        "The new two-lane highway and the solar farm in the meadow",
      ],
      correct: 2,
      hint: "Separate what nature changes every fall from what human builders constructed on the land.",
    },
    practice: {
      prompt: "In a 1995 photo of Cedar Creek, grassy meadows border both sides of the stream. In a 2025 photo of the exact same bend, a stone bridge crosses the creek and plowed strawberry rows cover the north bank. Which pair shows human-made land changes?",
      choices: [
        "The stone bridge and the plowed strawberry rows",
        "The creek water flowing downhill toward the valley",
        "A passing flock of geese flying above the trees",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each difference spotted in our before-and-after valley photos into Human Land Change or Seasonal Nature Change.",
      pairs: [
        ["New paved highway cut across grass", "Human land change"],
        ["Row of townhouses built beside the park", "Human land change"],
        ["Green maple leaves turning red in October", "Seasonal nature change"],
        ["Winter snow blanket melting in April", "Seasonal nature change"],
      ],
    },
    check: {
      prompt: "Amara puts a human-change chip on a frozen pond in the winter photo because the pond looked blue and liquid in the summer photo. Which clue explains why freezing is NOT a human land change?",
      choices: [
        "People painted the pond white every December",
        "Ice forms and melts naturally with winter and summer temperatures each year",
        "Ponds can never appear in before-and-after photographs",
      ],
      correct: 1,
    },
    reteach:
      "Let's use a simple builder test whenever we spot a difference between Before and After photos! Place your transparent marker on one difference you notice, then ask: Did people bring tools, machines, or building materials to make this, OR does weather and the calendar do this every year? Paved roads, wooden bridges, plowed crop rows, and brick shops all need human work—they stay put across all four seasons, so they are human land changes. Melting snow, spring blossoms, and falling autumn leaves come and go with the seasons—those are seasonal changes!",
    transfer: {
      setting: "looking at a park expansion map",
      prompt: "Two maps of Oakwood Park show the south meadow in 2018 and in 2026. The 2026 view shows spring tulips blooming, a brand-new paved bike trail, and a wooden footbridge over the brook. Which two markers highlight how people modified the land?",
      choices: [
        "The blooming spring tulips and the sunshine on the grass",
        "Only the brook water flowing south",
        "The paved bike trail and the wooden footbridge",
      ],
      correct: 2,
    },
    show: {
      prompt: "Looking at a matched photo pair of Riverbend—Before (summer meadow) and After (winter snow covering a newly built road and barn)—how do you mark two human land changes and rule out the seasonal clue?",
      choices: [
        "Mark the new road and barn as human changes, and explain that snow comes and goes with winter weather",
        "Mark the winter snow as a human change and leave the road unmarked",
        "Say nothing changed because the same river bend still curves across both photos",
      ],
      correct: 0,
      rubric: {
        what: "identifying human-made land changes in matched before-and-after scenes and distinguishing them from seasonal changes",
        notYet: "Marks seasonal weather shifts as human construction or points to features unchanged between the two photos.",
        partly: "Marks two human-made additions such as a road or building accurately and distinguishes one from a seasonal change after a cue.",
        yes: "Independently marks two human-made land changes in a matched photo pair and identifies a clear clue separating a human change from a seasonal change.",
      },
    },
  },

  "aivo.geography.2.compare-culture-traditions": {
    materials: "documented community tradition story cards, shared-feature link strips, and celebration photo sets",
    teach:
      "A tradition is a special custom, meal, song, or celebration that families and communities pass down and enjoy together. Around our neighborhood and around the world, different cultures celebrate in their own wonderful ways—and when we look closely, we often find warm links connecting them! For example, many families light clay lamps called diyas during Diwali to welcome brightness and joy, while other families light candles on a menorah during Hanukkah or carry glowing paper lanterns during the Lunar New Year Lantern Festival. Even though the names, foods, and dates differ, sharing warm light with loved ones is a meaningful feature these traditions share.",
    guided: {
      prompt: "In our story cards, one family celebrates Thanksgiving in November by gathering relatives to share a big harvest meal and give thanks, while another family celebrates Chuseok in Korea by gathering relatives to share rice cakes made from newly harvested grain. What feature do these two traditions share?",
      choices: [
        "Both traditions celebrate gathering with family to give thanks for the harvest",
        "Both traditions require traveling to the exact same mountain in winter",
        "Both traditions happen only inside school gymnasiums",
      ],
      correct: 0,
      hint: "Look at WHY both families gather and what special food they share on the table.",
    },
    practice: {
      prompt: "Card A describes lighting clay diyas at Diwali to celebrate light and hope. Which tradition from another culture matches it with a similar shared feature?",
      choices: [
        "Cleaning out a dusty school locker at the end of June",
        "Lighting candles on a menorah during Hanukkah to honor bright light and hope",
        "Buying plain pencils before a spelling quiz",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each pair of traditions from different cultures to the meaningful feature they share.",
      pairs: [
        ["Diwali clay diyas & Hanukkah menorah candles", "Celebrating with warm light"],
        ["Thanksgiving feast & Pongal sweet rice meal", "Giving thanks for the harvest"],
        ["Piñata birthday game & birthday cake candles", "Marking a child's new year of age"],
        ["Spring Nowruz flower table & Easter egg hunt", "Welcoming spring renewal"],
      ],
    },
    check: {
      prompt: "Liam says his family's Sunday pancake breakfast has nothing at all in common with his neighbor's Friday evening challah dinner because the foods taste different. What thoughtful link could we show Liam?",
      choices: [
        "Pancakes and challah are made in the exact same waffle iron",
        "Families can only share a tradition if they live in the same house",
        "Both are weekly family meal traditions that bring loved ones together to rest and talk",
      ],
      correct: 2,
    },
    reteach:
      "Let's find links between traditions with a bridge strip! Place one tradition card on the left end of the paper bridge—maybe a family custom you know or a story card like singing welcome-spring songs. Place a second culture's tradition card on the right end—like decorating homes with spring blossoms for Nowruz. Now look at the bridge in the middle and ask: Do both use light? Do both share harvest food? Do both gather family to celebrate a season or milestone? Write or place that one shared-purpose icon right on the middle of the bridge to link both communities with respect.",
    transfer: {
      setting: "at the school heritage fair",
      prompt: "At the school heritage fair, one table shows sweet rice cooked for Pongal in southern India to celebrate the new crop, and another table shows braided harvest bread baked for Dożynki in Poland. Which link card connects both displays?",
      choices: [
        "Shared feature: preparing special grain food to celebrate the harvest",
        "Shared feature: building snow sculptures during winter storms",
        "Shared feature: racing sailboats across an icy bay",
      ],
      correct: 0,
    },
    show: {
      prompt: "After sharing a documented family or community tradition of lighting lanterns for a festival, you match it with a second culture's candle-lighting celebration. Which summary completes the comparison accurately?",
      choices: [
        "Name only one tradition and say the other culture does not have celebrations",
        "Present the first tradition, pair it with the similar candle tradition, and mark 'sharing light with community' as their common link",
        "Claim both traditions must follow identical rules and use the exact same date",
      ],
      correct: 1,
      rubric: {
        what: "matching a family or community tradition with a similar tradition from another culture and identifying a shared feature",
        notYet: "Names an event without connecting it to a comparable cultural practice or overlooks what the two practices have in common.",
        partly: "Matches two similar cultural traditions and identifies one shared feature after an educator prompts to think about purpose, food, light, or gathering.",
        yes: "Selects or presents a family-approved or supplied tradition, accurately matches a similar documented tradition from another culture, and marks one clear shared feature.",
      },
    },
  },

  "aivo.geography.2.explain-town-location": {
    materials: "regional route maps showing rivers, roads, and rail lines, town markers, and settlement reason cards",
    teach:
      "Have you ever wondered why big towns grow in some spots while other wide fields stay mostly empty? Look at a regional map and trace the blue rivers, gray roads, and black railway lines with your finger. Where two or more travel routes cross or meet—called a junction or crossroads—many travelers pass by every single day! People unload grain from riverboats onto trains, stop to rest horses or fuel trucks, trade supplies at markets, and open shops and homes nearby. Over time, that busy meeting spot where routes connect grows into a thriving town.",
    guided: {
      prompt: "Look at our valley map: Site A sits far up a steep rocky ridge with no roads, Site B sits where a wide river meets a train line and a wagon road, and Site C sits inside a deep muddy swamp. Where is a busy market town most likely to grow?",
      choices: [
        "Site A on the roadless rocky ridge",
        "Site C in the middle of the deep swamp",
        "Site B where the river, railway, and road all meet",
      ],
      correct: 2,
      hint: "Think about where travelers and supply wagons can switch routes easily and trade goods.",
    },
    practice: {
      prompt: "Long ago, Riverford started with just one ferry dock where an east-west highway crossed a north-south river. Why did shopkeepers and builders choose to put stores and homes right at that crossing?",
      choices: [
        "Travelers from both the road and the river passed through, making it easy to stop and trade goods",
        "No other land in the entire state had flat grass for building",
        "Shops can only receive mail if they sit under a steel train bridge",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each map crossroads feature to the reason it helped a town grow there.",
      pairs: [
        ["Riverboat dock meeting a rail station", "Easy place to transfer cargo from boats to trains"],
        ["Two main highways crossing", "Travelers stop for food, fuel, and rest"],
        ["Safe shallow bridge crossing", "People from both riverbanks meet to shop"],
        ["Nearby rail siding and depot", "Farmers ship crops out to distant cities"],
      ],
    },
    check: {
      prompt: "Devon points to an empty corner of the map miles away from every road, river, and railway and says a large trading town will pop up there first. What map clue explains why another spot is much more likely?",
      choices: [
        "Empty corners of a paper map are always reserved for compass roses",
        "Towns grow faster where connected routes let people travel, deliver supplies, and meet easily",
        "Railways are built only after ten skyscrapers already exist",
      ],
      correct: 1,
    },
    reteach:
      "Let's trace routes with two yarn pieces on our valley map! Lay a blue yarn strip along the winding river and a black yarn strip along the railway line. Run one finger along the river and another finger along the railway until your two fingers bump right into each other! Put a red town star right on that bump. Now picture why people stay there: boats drop off crates, trains pick them up, travelers get hungry and buy lunch, and workers build houses nearby so they can walk to their jobs. Where routes cross, people meet—and towns grow!",
    transfer: {
      setting: "designing a model valley map",
      prompt: "Our class is placing a new town marker called Junction Creek on a model map. One spot has a dead-end hiking path, one sits on a steep cliff, and one sits where the valley road meets a ferry landing and a rail spur. Which spot and reason fit best?",
      choices: [
        "The steep cliff, because hikers like looking down at passing trains",
        "The dead-end hiking path, because delivery trucks never need to visit",
        "Where the road, ferry landing, and rail spur meet, because travelers can switch routes and exchange goods",
      ],
      correct: 2,
    },
    show: {
      prompt: "On the picture map, you mark where a highway and river intersect and attach a settlement reason card. Which explanation accurately tells why a town grew at that spot?",
      choices: [
        "People settled at the route meeting point so they could switch travel paths, trade goods, and serve passing travelers",
        "People settled there because rivers stop flowing wherever a highway passes nearby",
        "People settled randomly without using the river or highway for travel",
      ],
      correct: 0,
      rubric: {
        what: "marking where routes meet on a map and explaining why a town grew at that crossroads",
        notYet: "Marks an isolated map area away from routes or selects a reason unrelated to travel, stopping, or exchanging goods.",
        partly: "Marks a valid route intersection on the map and selects a matching settlement reason card after one prompt.",
        yes: "Accurately marks where roads, rivers, or railways meet on a picture map and independently pairs a valid reason why people stop, trade, or build there.",
      },
    },
  },

  "aivo.geography.2.trace-product-journey": {
    materials: "four-stage product journey cards, directional sequence arrows, and form-change star tokens",
    teach:
      "Before a warm loaf of bread ever lands on your kitchen table, it travels through four big stops—and along the way, it actually changes form! Stop 1 is the source: farmers grow and harvest golden wheat stalks in sunny fields. Stop 2 is processing: a mill grinds the wheat grains into soft white flour and a bakery mixes and bakes it into loaves—that is where the raw crop changes form! Stop 3 is sale: delivery trucks bring wrapped loaves to the neighborhood grocery store. Stop 4 is home: a family buys the loaf and carries it home to slice for lunch. Putting those four stops in order shows how farms, workers, and shops connect to us.",
    guided: {
      prompt: "Look at these four scrambled cards for a loaf of bread: Bakery, Grocery Store, Wheat Farm, and Kitchen Table. Which stop belongs FIRST in the product's journey?",
      choices: [
        "Grocery Store where families shop",
        "Wheat Farm where the grain is grown and harvested",
        "Kitchen Table where sandwiches are made",
      ],
      correct: 1,
      hint: "Think about where the natural ingredient starts growing before anyone can grind or bake it.",
    },
    practice: {
      prompt: "Put the stops of an apple cider bottle in travel order: Orchard Trees -> Cider Press Mill -> Farmers' Market -> Home Fridge. At which exact stop do whole apples change form into liquid cider?",
      choices: [
        "At the Farmers' Market checkout stand",
        "Inside the Home Fridge after dinner",
        "At the Cider Press Mill during processing",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each stop in the journey of wool yarn to its stage number in order.",
      pairs: [
        ["Sheep farm shearing fleece", "Stop 1: Source"],
        ["Spinning mill washing and twisting wool", "Stop 2: Processing (form changes)"],
        ["Craft shop selling yarn balls", "Stop 3: Sale"],
        ["Home knitting a warm hat", "Stop 4: Home"],
      ],
    },
    check: {
      prompt: "Tessa arranged her bread journey cards in this order: Wheat Farm -> Grocery Store -> Flour Mill & Bakery -> Kitchen Table. Which two cards need to trade places so the journey works in real life?",
      choices: [
        "Grocery Store and Flour Mill & Bakery must swap so wheat becomes bread before reaching the store",
        "Wheat Farm and Kitchen Table must swap so bread starts on the kitchen plate",
        "No cards need to swap because stores bake raw stalks right on the checkout belt",
      ],
      correct: 0,
    },
    reteach:
      "Let's walk our fingers across four colored stepping stones to remember every product's travel order: Grow -> Change -> Buy -> Use! Stone 1 (Grow/Source): start at the farm, orchard, or forest where nature makes the raw ingredient. Stone 2 (Change/Processing): drop the gold star here! At the mill, bakery, or factory, workers wash, grind, press, or bake the raw material into a new form. Stone 3 (Buy/Sale): trucks haul the finished product to a store or market shelf. Stone 4 (Use/Home): families bring it home to enjoy. Grow, Change, Buy, Use—always in that order!",
    transfer: {
      setting: "tracing breakfast orange juice",
      prompt: "Follow a carton of orange juice from start to finish: orange grove, juice-squeezing plant, corner grocery, and breakfast table. Which sequence puts all four stops in travel order?",
      choices: [
        "Corner grocery -> orange grove -> breakfast table -> juice-squeezing plant",
        "Orange grove -> juice-squeezing plant -> corner grocery -> breakfast table",
        "Juice-squeezing plant -> orange grove -> corner grocery -> breakfast table",
      ],
      correct: 1,
    },
    show: {
      prompt: "You arrange four cards showing how wooden pencils travel from pine forest to pencil factory to supply shop to your desk, and place the form-change star. Which setup is completely accurate?",
      choices: [
        "Supply shop -> forest -> factory -> desk, with the star on the desk",
        "Forest -> supply shop -> factory -> desk, with the star on the supply shop",
        "Forest -> pencil factory -> supply shop -> desk, with the form-change star at the pencil factory",
      ],
      correct: 2,
      rubric: {
        what: "sequencing a product's four-stage journey from source to processing to sale to home and identifying where its form changes",
        notYet: "Places stops out of logical order (such as store before processing) or points to home or sale as where raw materials change form.",
        partly: "Sequences all four journey cards accurately and identifies the processing form-change stop after one guiding question.",
        yes: "Independently arranges source, processing, sale, and home cards in accurate order for a familiar product and marks the processing stage where its form changes.",
      },
    },
  },

  "aivo.geography.2.demo-erosion-model": {
    materials: "stream tables with damp sand, pouring cups, before-and-after tray photos, and movement arrow cards",
    teach:
      "Flowing water does not just travel downhill—it actually reshapes the land as it moves! Watch our stream tray filled with smooth damp sand before we pour: the slope is flat and even. Now we pour a steady trickle from the top end. Look closely at what changed! Up on the slope where the water rushes fast, it picks up sand grains and carves a narrow groove or gully—that moving away of soil and sand is called erosion. Down near the flat bottom where the water slows and spreads out, it drops the sand into a wide, fan-shaped mound called a deposit. Arrows pointing downhill connect the carved groove to the new sand pile.",
    guided: {
      prompt: "After pouring water down our damp sand stream table, we see a deep narrow groove carved near the top slope and a fresh fan of sand piled at the flat bottom. Where did the sand in the bottom fan come from?",
      choices: [
        "Flowing water eroded sand from the upper groove and carried it downhill to the bottom",
        "New sand magically dropped down from the ceiling lights",
        "The flat bottom pushed sand uphill to carve the groove",
      ],
      correct: 0,
      hint: "Compare the empty space carved into the top slope with the extra pile sitting at the bottom.",
    },
    practice: {
      prompt: "Look at our before-and-after stream tray photos. On the After photo, where should you place the arrow cards to show the direction the sand moved?",
      choices: [
        "Pointing uphill from the bottom fan back toward the pouring cup",
        "Pointing downhill from the carved groove toward the sand deposit at the bottom",
        "Pointing sideways off the dry edge where no water ever flowed",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each feature in our stream-table model to what flowing water did there.",
      pairs: [
        ["Smooth damp sand slope", "Tray before water flowed"],
        ["Carved winding groove on slope", "Where water picked up sand (erosion)"],
        ["Fan-shaped sand mound at bottom", "Where slowed water dropped sand (deposit)"],
        ["Downhill movement arrows", "Direction water carried the sand grains"],
      ],
    },
    check: {
      prompt: "Eli looks at the stream table after pouring and says the water destroyed the sand so it vanished forever. What visible evidence in the tray shows the sand moved instead of disappearing?",
      choices: [
        "The tray weighs zero ounces once it gets wet",
        "Water turned all the sand grains into floating leaves",
        "A fresh pile of deposited sand built up at the lower end of the tray",
      ],
      correct: 2,
    },
    reteach:
      "Let's trace the sand's trip with two distinct markers: a Pick-Up flag and a Drop-Off flag! Compare the Before photo right beside the real tray. First, feel the carved groove on the upper slope—sand is missing here because fast water picked it up. Stick the Pick-Up flag right by the groove. Second, feel the bumpy new sand fan at the bottom where the water slowed down—sand landed here! Stick the Drop-Off flag on the deposit. Third, lay arrows pointing from Pick-Up downhill to Drop-Off. Water carves high, carries down, and drops low.",
    transfer: {
      setting: "after a heavy rain on a dirt trail",
      prompt: "After a big summer rainstorm, students inspect a sloped dirt park trail. They notice a deep rut washed into the hillside and a wide fan of gritty sand spread across the flat sidewalk below. What process shaped both spots?",
      choices: [
        "Runoff rainwater eroded soil from the sloped trail and deposited it where the water slowed on the flat sidewalk",
        "Park workers secretly shoveled the flat sidewalk up onto the hill",
        "Sunshine baked grooves into the hillside without any moving water",
      ],
      correct: 0,
    },
    show: {
      prompt: "On the before-and-after pictures of a tilted sand stream table, you mark the carved groove, the sand deposit, and the direction arrows. Which diagram accurately records the erosion model?",
      choices: [
        "Deposit marked at the top rim, groove marked at the flat bottom, and arrows pointing uphill",
        "Groove marked along the eroded slope, deposit marked at the bottom fan, and arrows pointing downhill from groove to deposit",
        "Only the pouring cup marked, with no groove, deposit, or direction arrows shown",
      ],
      correct: 1,
      rubric: {
        what: "identifying erosion grooves, sand deposits, and downhill movement direction on a before-and-after stream model",
        notYet: "Marks unchanged dry sand or reverses the direction of water and sand movement on the model.",
        partly: "Identifies the carved groove or bottom sand pile accurately and completes both marks plus downhill arrows after one cue.",
        yes: "Independently marks a carved groove and a sand deposit on the model or before-and-after pictures and places arrows showing the downhill direction of movement.",
      },
    },
  },

  "aivo.geography.2.match-habitat-needs": {
    materials: "habitat scene boards for pond, forest, and desert, species cards, and water, food, and shelter icons",
    teach:
      "A habitat is the natural neighborhood where a plant or animal lives, and a healthy habitat meets three basic survival needs: water, food, and shelter. Different living things thrive in different habitats! A green pond frog belongs in a freshwater pond habitat where lily pads give shelter from birds, buzzing insects provide food, and wet water keeps its skin moist. A tall saguaro cactus fits a sunny desert habitat because its thick ribs store scarce rainwater and sharp spines shelter it from hungry grazers. A barred owl lives in a leafy woodland forest where hollow tree trunks offer safe daytime shelter and meadow mice provide food.",
    guided: {
      prompt: "Look at the pond frog card next to our three habitat boards: a dry sandy desert, a grassy wetland pond, and a snowy icy peak. Which habitat meets the frog's needs, and which feature helps it?",
      choices: [
        "The dry desert because hot rocks keep frog skin dry",
        "The icy peak because frozen snow offers swarms of summer flies",
        "The wetland pond because fresh water, lily-pad cover, and insects meet its needs",
      ],
      correct: 2,
      hint: "Think about what a frog needs for wet skin, insect food, and hiding spots.",
    },
    practice: {
      prompt: "A great horned owl hunts small woodland creatures at night and rests hidden inside tall tree hollows during the day. Which habitat board and need icon match the owl best?",
      choices: [
        "Woodland forest board paired with a hollow-tree shelter icon",
        "Open salty ocean board paired with a coral-wave icon",
        "Hot flat desert board paired with a sand-dune icon",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Connect each living thing to the habitat feature that supplies one of its survival needs.",
      pairs: [
        ["Pond bullfrog", "Freshwater pond and buzzing insects"],
        ["Saguaro cactus", "Sunny desert soil with roots that soak rare rain"],
        ["Forest red squirrel", "Oak trees for acorns and leafy nest shelter"],
        ["Tide-pool sea star", "Cool rocky saltwater pool with mussels to eat"],
      ],
    },
    check: {
      prompt: "Noah places a water lily plant onto the dry desert sand dune board because it likes bright sunshine. What essential need is missing for a water lily in the desert?",
      choices: [
        "Desert habitats never get any daytime sunlight",
        "A water lily needs standing freshwater to float its leaves and feed its roots",
        "Water lilies only grow inside dark rocky caves",
      ],
      correct: 1,
    },
    reteach:
      "Let's match every plant and animal using our Three-Need Checklist: Water, Food, Shelter! Hold up one species card—say, the forest squirrel. Ask three quick questions while scanning the habitat boards: Where can it drink water? Where can it find acorn food? Where can it build a safe shelter? The woodland forest board answers all three with a stream, oak trees, and high branches! Now test the desert tortoise or pond frog the exact same way, placing a water, food, or shelter icon right on the habitat feature that helps it live.",
    transfer: {
      setting: "at the nature center exhibit",
      prompt: "At the nature center, three glass signs describe a river otter (eats fish, swims in clear streams), a prairie dog (digs grassy tunnels for safety), and a desert lizard (basks on warm rocks, eats desert beetles). Which match links a living thing to its correct habitat and shelter or food feature?",
      choices: [
        "River otter in the dry desert eating sand pebbles",
        "Desert lizard swimming under deep river ice",
        "Prairie dog in the open grassland using underground burrows for shelter",
      ],
      correct: 2,
    },
    show: {
      prompt: "Match three species—a pond frog, a woodland owl, and a desert cactus—to their habitat scenes and link each to a matching survival need. Which grouping is accurate?",
      choices: [
        "Frog to pond for water and insects; owl to forest for tree shelter and food; cactus to desert for sunlight and rain-storing soil",
        "Frog to desert for hot shade; owl to ocean for kelp; cactus to pond for floating roots",
        "All three species placed together in the pond because every plant and animal swims",
      ],
      correct: 0,
      rubric: {
        what: "matching plants and animals to suitable habitats and connecting each to a specific water, food, or shelter feature",
        notYet: "Places species onto mismatched habitats or selects need icons unrelated to the habitat's features.",
        partly: "Matches all three species to suitable habitats and connects specific water, food, or shelter features after one cue.",
        yes: "Accurately matches three species cards to supplied habitat scenes and independently connects each to a correct water, food, or shelter habitat feature.",
      },
    },
  },

  "aivo.geography.2.sequence-water-cycle": {
    materials: "circular water-cycle loop mats, stage picture cards, curved return arrows, and a sun warming token",
    teach:
      "Earth recycles the very same water over and over in a giant circle called the water cycle! It has four main stages linked like a loop with no dead end. First, the warm sun heats water in lakes, rivers, and oceans so it turns into invisible vapor rising into the air—that stage is evaporation. Second, high in the cool sky, the vapor turns back into tiny drops that cluster together to form clouds. Third, when cloud drops grow heavy, they fall back to Earth as rain or snow. Fourth, the fallen water runs into streams, lakes, and oceans—that is collection—where the warm sun can heat it and start the loop all over again!",
    guided: {
      prompt: "Look at our four water-cycle cards arranged around a circle: Evaporation, Clouds, Rain, and Collection. Which stage gets our bright yellow sun warming token because heat makes water rise into the air?",
      choices: [
        "Collection deep underground in dark soil",
        "Evaporation when warm sunshine turns liquid water into rising vapor",
        "Rain falling out of gray storm clouds",
      ],
      correct: 1,
      hint: "Think about what happens to a wet puddle when the hot sun shines down on it and it seems to dry up into the air.",
    },
    practice: {
      prompt: "Trace clockwise around the water-cycle circle: water evaporates into the air, then cools to form clouds, and then falls as rain. What happens right after rain hits the hills and streams?",
      choices: [
        "The water cycle stops forever with no arrow back",
        "Clouds sink under the soil to freeze into rocks",
        "Water collects in rivers, lakes, and oceans so the loop can begin again",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each water-cycle stage card to what water is doing at that spot in the loop.",
      pairs: [
        ["Evaporation (with sun warming icon)", "Liquid water warms and rises as vapor"],
        ["Cloud formation", "Cooling vapor gathers into tiny sky droplets"],
        ["Rain or snow falling", "Heavy droplets drop back toward Earth"],
        ["Collection in lakes and oceans", "Water pools together before warming again"],
      ],
    },
    check: {
      prompt: "Maya lined up her four water-cycle cards in a straight row—Evaporation -> Clouds -> Rain -> Collection—with a stop sign at the end. Why does a circular loop with a return arrow show the water cycle more accurately?",
      choices: [
        "Collected water warms up and evaporates again, so the cycle repeats continuously",
        "Rain only falls in straight vertical lines on school days",
        "Water disappears completely once it reaches an ocean",
      ],
      correct: 0,
    },
    reteach:
      "Let's trace the water loop right on a round dinner plate or hoop so we feel why it never ends! Set the Collection blue-lake card at the bottom of the circle. Put the yellow sun beside it and move up the left side to Evaporation—water rises! Slide across the top of the circle to Clouds—vapor cools and puffs up! Slide down the right side to Rain—heavy drops fall! Now trace the curved arrow right back into Collection at the bottom. Up with the sun, across in the clouds, down in the rain, gather and repeat!",
    transfer: {
      setting: "watching a classroom puddle disappear",
      prompt: "After a morning shower leaves a wide puddle on the blacktop, bright afternoon sunshine warms the pavement and by dismissal time the puddle is gone. Which water-cycle stage explains where the puddle water went?",
      choices: [
        "Collection pulled the puddle upward into a rock",
        "Evaporation warmed the water into invisible vapor rising into the air",
        "Clouds slid down to soak up the blacktop",
      ],
      correct: 1,
    },
    show: {
      prompt: "Arrange Evaporation, Clouds, Rain, and Collection around the circular loop mat and place the sun warming token. Which layout builds the water cycle accurately?",
      choices: [
        "Rain -> Evaporation -> Collection -> Clouds with no return arrow and the sun on Clouds",
        "Collection -> Rain -> Clouds -> Evaporation in a straight line stopping at Evaporation",
        "Evaporation (sun token) -> Clouds -> Rain -> Collection -> arrow returning to Evaporation",
      ],
      correct: 2,
      rubric: {
        what: "sequencing evaporation, clouds, rain, and collection into a returning water-cycle loop and matching warming to evaporation",
        notYet: "Places water-cycle stages out of sequence, omits the return link, or pairs the warming sun with a stage other than evaporation.",
        partly: "Arranges the four stages in loop order accurately and matches the sun warming icon to evaporation after one prompt.",
        yes: "Independently sequences evaporation, clouds, rain, and collection with arrows returning to the start and matches the warming symbol to evaporation.",
      },
    },
  },

  "aivo.geography.2.compare-two-communities": {
    materials: "matched urban and rural community profile cards, Venn sorting hoops, and clue highlight strips",
    teach:
      "Communities look quite different across our country, yet they also share important things every family needs! Look at two matched community profiles: Metro Harbor (an urban city community) and Clover Ridge (a rural countryside community). How are they ALIKE? Both communities have caring families, a public school, a place to borrow books, and helpers like firefighters. Now look at TWO ways they DIFFER using clues from the cards: first, Metro Harbor has tall apartment towers packed closely along busy sidewalks, while Clover Ridge has single farmhouses spaced far apart beside open fields; second, Metro Harbor residents often ride subways or city buses, while Clover Ridge neighbors mostly drive cars or trucks along country roads.",
    guided: {
      prompt: "Read both profile cards: Urban Oak City has tall apartment buildings, subway trains, a public library, and an elementary school; Rural Meadowbrook has wide hay fields, spaced farmhouses, pickup trucks, a bookmobile library, and an elementary school. Which feature do BOTH communities share?",
      choices: [
        "Both communities have an elementary school and ways to borrow library books",
        "Both communities have underground subway stations on every block",
        "Both communities have fifty-acre cornfields behind every house",
      ],
      correct: 0,
      hint: "Look for a community place that appears on BOTH Oak City's card and Meadowbrook's card.",
    },
    practice: {
      prompt: "Using the same two profiles—Urban Oak City and Rural Meadowbrook—which pair lists TWO clear differences supported by clues on the cards?",
      choices: [
        "Oak City has families while Meadowbrook has no people; Oak City has rain while Meadowbrook never gets weather",
        "Oak City has tall closely spaced apartments and subways, while Meadowbrook has spread-out homes and country roads",
        "Oak City has a school while Meadowbrook has no school; Oak City has libraries while Meadowbrook has no books",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each detail from our two community profiles into Urban Only, Rural Only, or Shared by Both.",
      pairs: [
        ["Elementary school and library access", "Shared by both communities"],
        ["High-rise apartments and subway train", "Urban community clue"],
        ["Wide crop fields and spaced farmhouses", "Rural community clue"],
        ["Community helpers like firefighters", "Shared by both communities"],
      ],
    },
    check: {
      prompt: "Sam says rural communities and urban communities are completely opposite and have zero things alike. Which clue from our community profiles shows Sam one meaningful similarity?",
      choices: [
        "Both communities have skyscrapers higher than fifty floors",
        "Both communities ban grocery stores on weekdays",
        "Both communities have families, schools, and neighbors helping one another",
      ],
      correct: 2,
    },
    reteach:
      "Let's place two overlapping sorting hoops on the desk to make a Venn comparison! The left hoop is Urban, the right hoop is Rural, and the middle overlap is Both Alike. Read one clue card at a time and check BOTH profile sheets before dropping it. Does 'school' show up on both profiles? Drop it in the middle! Does 'subway train' show up only in the city profile? Drop it in the Urban hoop! Does 'wide farm pasture' show up only in the countryside profile? Drop it in the Rural hoop! When you finish, point to one middle card (alike) and two outer pairs (differences) backed by real clues.",
    transfer: {
      setting: "comparing pen-pal neighborhood postcards",
      prompt: "Two second-grade pen pals swap postcards. Aria's downtown postcard shows her brick apartment, a corner grocery, a city bus, and her neighborhood park. Ben's countryside postcard shows his farmhouse, wide pastures, his family truck, and his town park. Which comparison matches both postcards?",
      choices: [
        "Alike: both have a park; Differences: apartment and city bus in Aria's town versus farmhouse, pastures, and truck travel in Ben's area",
        "Alike: both live in tall apartment towers; Differences: only Aria has a park and only Ben has trees",
        "Alike: both ride subways to pastures; Differences: neither postcard shows any homes",
      ],
      correct: 0,
    },
    show: {
      prompt: "Using matched urban and rural community profiles, you fill a chart with one shared feature and two evidence-backed differences. Which chart is accurate?",
      choices: [
        "Shared: subways; Differences: only cities have schools and only farms have sunshine",
        "Shared: schools and community helpers; Differences: housing spacing (tall dense apartments vs spaced homes) and travel options (buses/subways vs longer car drives)",
        "Shared: red barns; Differences: cities have zero parks and rural areas have zero roads",
      ],
      correct: 1,
      rubric: {
        what: "comparing an urban and rural community with one shared feature and two clue-supported differences",
        notYet: "Lists general guesses without linking shared or different features to clues shown in the two community profiles.",
        partly: "Identifies one shared feature and one difference accurately, adding a second clue-supported difference after one prompt.",
        yes: "Uses matched urban and rural profiles to place or indicate one valid shared feature and two distinct clue-backed differences independently.",
      },
    },
  },

  "aivo.geography.2.name-continents-oceans": {
    materials: "classroom globes, tactile world maps, seven continent label tiles, and five ocean label tiles",
    teach:
      "Earth's surface is covered by seven huge landmasses called continents and five connected bodies of salty water called oceans! Let's tour all seven continents on our globe and tactile map: North America and South America sit on the western side; Europe sits east across the Atlantic with Africa directly south of it; huge Asia stretches eastward from Europe; island-like Australia sits southeast of Asia; and icy Antarctica caps the very bottom around the South Pole. Now let's trace the five oceans: the vast Pacific Ocean borders western America and eastern Asia; the Atlantic Ocean lies between the Americas and Europe and Africa; the Indian Ocean sits south of Asia between Africa and Australia; the chilly Arctic Ocean crowns the top around the North Pole; and the Southern Ocean rings Antarctica.",
    guided: {
      prompt: "Put your finger on our tactile world map between North America on the left and Europe and Africa on the right. Which of Earth's five oceans fills that wide space?",
      choices: [
        "The Indian Ocean",
        "The Arctic Ocean",
        "The Atlantic Ocean",
      ],
      correct: 2,
      hint: "Find North America on the west and Europe and Africa on the east. Which ocean separates them?",
    },
    practice: {
      prompt: "Trace all the way to the very bottom edge of the globe surrounding the South Pole, where thick ice covers an entire continent ringed by cold water. Which continent and ocean meet at the bottom of the world?",
      choices: [
        "Antarctica and the Southern Ocean",
        "Europe and the Arctic Ocean",
        "Australia and the Atlantic Ocean",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each world-map location clue to the continent or ocean it describes.",
      pairs: [
        ["Largest continent stretching east of Europe", "Asia"],
        ["Continent directly south of Europe", "Africa"],
        ["Ocean crowning the top around the North Pole", "Arctic Ocean"],
        ["Ocean south of Asia between Africa and Australia", "Indian Ocean"],
      ],
    },
    check: {
      prompt: "Lucas places the Pacific Ocean tile in the middle of the land inside South America and the Australia tile on top of the North Pole. How should he fix both tiles on the world map?",
      choices: [
        "Move Pacific Ocean onto Africa and keep Australia at the North Pole",
        "Place Pacific Ocean on the wide water west of the Americas and east of Asia, and place Australia southeast of Asia",
        "Swap the North Pole and South Pole so every continent turns into an ocean",
      ],
      correct: 1,
    },
    reteach:
      "Let's learn the seven continents and five oceans in small neighborhood clusters on the globe! Cluster 1 (West side): North America on top, South America below—two Americas! Cluster 2 (Middle column): Europe on top, big Africa below. Cluster 3 (East side): giant Asia stretching wide, with smaller Australia tucked southeast below it. Cluster 4 (Bottom cap): icy Antarctica! Now wrap the five oceans around our clusters: Arctic on top, Southern on bottom, Atlantic between the Americas and Europe-Africa, Indian tucked under Asia, and giant Pacific wrapping the outer edges from western America to eastern Asia.",
    transfer: {
      setting: "tracing a wildlife migration map",
      prompt: "On a world migration map, gray whales swim south along the western coast of North America through Earth's largest ocean, while emperor penguins live on the icy southern continent. Which ocean and continent does the map highlight?",
      choices: [
        "The Indian Ocean and Europe",
        "The Atlantic Ocean and Asia",
        "The Pacific Ocean and Antarctica",
      ],
      correct: 2,
    },
    show: {
      prompt: "You are labeling all seven continents and five oceans on the classroom globe or tactile world map. Which set lists all seven continents and all five oceans accurately?",
      choices: [
        "Continents: North America, South America, Europe, Africa, Asia, Australia, Antarctica; Oceans: Pacific, Atlantic, Indian, Arctic, Southern",
        "Continents: Pacific, Atlantic, Africa, Asia, Europe; Oceans: North America, South America, Australia, Antarctica, Indian",
        "Continents: North America, South America, Africa, Asia, Europe; Oceans: Arctic, Southern, Great Lakes, Mississippi, Atlantic",
      ],
      correct: 0,
      rubric: {
        what: "identifying all seven continents and five oceans on a print or tactile world map or globe",
        notYet: "Confuses continents with oceans or locates fewer than half of the world's major landmasses and oceans.",
        partly: "Identifies most continents and oceans accurately and completes remaining placements with one geographic neighbor cue.",
        yes: "Accurately places or selects all seven continent labels and all five ocean labels on a globe or accessible world map via pointing, touch, or AAC.",
      },
    },
  },

  "aivo.geography.2.sort-community-types": {
    materials: "urban, suburban, and rural sorting boards, community scene cards, and evidence clue frames",
    teach:
      "Geographers often group communities into three main types—urban, suburban, and rural—and visual clues help us sort them with confidence! An urban community is a busy city area with tall buildings packed tightly together, lots of shops and apartments, and public buses or subways. A suburban community sits just outside a big city, with neat rows of houses that have yards and driveways, neighborhood schools, and shopping plazas where many people commute into the nearby city. A rural community lies out in the countryside with wide open fields, forests, or ranches, far-apart homes, and lots of natural land between neighbors.",
    guided: {
      prompt: "Look at Scene Card 1: rows of two-story homes with front lawns and driveways line a quiet curving street, and a highway sign says 'Downtown City: 8 Miles.' Which community group does this scene belong to?",
      choices: [
        "Suburban community",
        "Rural community",
        "Urban community",
      ],
      correct: 0,
      hint: "Notice the rows of houses with yards and the sign showing a big city just eight miles away.",
    },
    practice: {
      prompt: "Scene Card 2 shows wide rolling pastures, a red grain silo, a narrow two-lane gravel road, and the next house sits half a mile away over the hill. Which community type and supporting clue match this card?",
      choices: [
        "Urban, because there is a road visible",
        "Rural, because of the wide open land and far-apart homes",
        "Suburban, because red buildings only exist in suburbs",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each community scene description into Urban, Suburban, or Rural.",
      pairs: [
        ["Tall apartments, crosswalks, and subway stairs", "Urban"],
        ["Houses with yards and driveways just outside a city", "Suburban"],
        ["Wide crop fields, barns, and far-apart homes", "Rural"],
        ["Cul-de-sac neighborhood ten miles from downtown", "Suburban"],
      ],
    },
    check: {
      prompt: "Mateo sorts a photo of closely packed houses with small grassy yards next to a strip mall just outside downtown into the Rural pile just because he spotted green grass. Which clue proves it is Suburban instead of Rural?",
      choices: [
        "Rural communities never have green grass or trees",
        "Suburban neighborhoods never allow families with pets",
        "Homes are lined up close together in a neighborhood right near a city, not spread across wide open countryside",
      ],
      correct: 2,
    },
    reteach:
      "Let's use a Space-Between-Homes ruler to sort all three community types! Hold your hands pressed tightly together: packed tall buildings, busy sidewalks, and city transit = URBAN. Slide your hands a small step apart: houses sitting in neat rows with yards and driveways right outside a city = SUBURBAN. Stretch your arms all the way wide open: wide fields, woods, farms, and long stretches of open land between houses = RURAL. Whenever you pick a sorting mat, place your evidence frame right over the spacing or location clue that proved your choice!",
    transfer: {
      setting: "looking out a train window",
      prompt: "On a passenger train leaving a major city, Cora first sees crowded skyscrapers, twenty minutes later sees tidy neighborhoods of houses with yards and strip shops, and an hour later sees miles of open wheat fields and scattered barns. In what order did the train pass the three community types?",
      choices: [
        "Urban first, then suburban, then rural",
        "Rural first, then urban, then suburban",
        "Suburban first, then rural, then urban",
      ],
      correct: 0,
    },
    show: {
      prompt: "You sort three photos—a skyscraper avenue, a cul-de-sac neighborhood outside a city, and a distant farm valley—into urban, suburban, and rural groups and explain one clue. Which sorting and clue are accurate?",
      choices: [
        "Skyscrapers = rural, cul-de-sac = urban, farm valley = suburban",
        "Skyscrapers = urban (dense tall buildings), cul-de-sac = suburban (yard homes near a city), farm valley = rural (wide open land)",
        "All three belong in urban because every scene shows buildings made by people",
      ],
      correct: 1,
      rubric: {
        what: "sorting community examples into urban, suburban, and rural categories and citing a supporting visual or location clue",
        notYet: "Sorts community scenes inconsistently or picks details unrelated to building spacing, land openness, or city proximity.",
        partly: "Sorts urban, suburban, and rural examples accurately and identifies a clear supporting clue for one case after a cue.",
        yes: "Accurately sorts supplied community photos or descriptions into urban, suburban, and rural groups and independently selects a valid supporting evidence clue.",
      },
    },
  },

  "aivo.geography.2.ask-place-history": {
    materials: "place-history question cards, recorded staff interview transcripts, and past-and-present answer strips",
    teach:
      "People who have lived or worked in a neighborhood for many years carry rich living memories of how the place used to look! Geographers learn about a place's past by interviewing consenting family members or school staff with thoughtful, focused questions. Good place-history questions ask about landmarks, buildings, travel, or changes over time—like 'What used to stand where our playground sits today?' or 'How did students travel to this school twenty years ago?' After listening carefully to the adult's answers, we share one accurate fact we learned using a quote card, a picture match, or our communication board.",
    guided: {
      prompt: "We are preparing two interview questions for our school librarian, Mr. Chen, who has worked in our neighborhood for thirty years. Which pair of questions will best help us learn about how the neighborhood used to be?",
      choices: [
        "What is your favorite color of socks? Do you like broccoli on pizza?",
        "How many clouds are in the sky right now? What time is lunch today?",
        "What stood on Oak Street before the library was built? How has the park changed since you moved here?",
      ],
      correct: 2,
      hint: "Choose questions that ask about places, buildings, and changes from years ago rather than today's snacks or preferences.",
    },
    practice: {
      prompt: "During an interview, Ms. Ortiz says: 'Thirty years ago, there was no paved bike trail behind the school—just a muddy creek path where kids caught tadpoles.' Which answer strip accurately shares what Ms. Ortiz taught us?",
      choices: [
        "Thirty years ago, a muddy creek path sat where the paved bike trail is today",
        "Thirty years ago, a giant roller coaster stood behind the school",
        "Ms. Ortiz said the paved bike trail has looked identical for a hundred years",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each interview card into Strong Place-History Question or Off-Topic Question.",
      pairs: [
        ["What buildings used to stand on Main Street?", "Strong place-history question"],
        ["How did kids travel to school years ago?", "Strong place-history question"],
        ["What flavor of birthday cake do you like?", "Off-topic question"],
        ["Which video game is the loudest?", "Off-topic question"],
      ],
    },
    check: {
      prompt: "Grandpa told Ella, 'Our corner grocery store used to be a brick bicycle repair shop when I was in second grade.' Ella tells the class, 'Grandpa said the store used to be an airport.' What does Ella need to check before sharing?",
      choices: [
        "Nothing—any made-up detail makes a history report more exciting",
        "Check her interview notes or quote card so her shared answer matches what Grandpa actually said",
        "Ask a totally unrelated question about airplanes instead",
      ],
      correct: 1,
    },
    reteach:
      "Let's practice our two-step Place-History Interview routine! Step one: pick two green Question Cards that contain time-and-place words like 'used to be,' 'years ago,' 'changed,' or 'before.' Those words keep our interview focused on neighborhood history! Step two: listen closely—or read the interview transcript—and grab ONE Answer Strip that matches a real fact the speaker shared about the past. Remember: only interview consenting family or staff helpers, listen politely, and share their exact memory honestly without inventing extra details.",
    transfer: {
      setting: "interviewing the school custodian",
      prompt: "Our class interviews Mr. Brooks, the school custodian, using two history questions. He answers: 'When I started here in 1998, the art room was the old gym and there were only two small pine trees by the front gate.' Which summary faithfully shares one fact from Mr. Brooks?",
      choices: [
        "In 1998, the school had zero trees and an indoor swimming pool",
        "In 1998, the school building had not been invented yet",
        "In 1998, today's art room used to be the school gym",
      ],
      correct: 2,
    },
    show: {
      prompt: "You select two place-history questions for a consenting staff member's interview and share one learned fact with the class. Which example completes both parts accurately?",
      choices: [
        "Ask how the schoolyard looked years ago and what nearby shop changed, then share the staff member's real quote about the old orchard",
        "Ask what pet the staff member owns and what movie they watched, then share a guess about dinosaurs",
        "Skip asking questions and read only the school lunch menu aloud",
      ],
      correct: 0,
      rubric: {
        what: "selecting or asking two place-history questions and accurately sharing one learned answer about the neighborhood's past",
        notYet: "Chooses off-topic questions unrelated to place history or shares details not supported by the interview response.",
        partly: "Selects two strong place-history questions and shares an accurate detail from the reply after an adult replays or points to the quote.",
        yes: "Asks or selects two focused place-history questions for a consenting adult or provided interview and accurately shares one learned answer via quote match, picture, or AAC.",
      },
    },
  },

  "aivo.geography.2.sequence-place-changes": {
    materials: "three-card dated town timeline sets, earliest-to-latest trays, and clue pointer arrows",
    teach:
      "Places do not change all in one afternoon—they grow step by step over many years! When we look at three scenes of the exact same place, we can arrange them in time order from EARLIEST (oldest) to LATEST (newest) by hunting for date labels and visible growth clues. Look at our three cards of Pine Crossing: Card 1 (1910) shows an open grassy field beside a dirt wagon track; Card 2 (1955) shows a handful of wooden cottages and a gravel road; Card 3 (2025) shows paved streets, brick shops, streetlights, and tall apartments. Finding what came first—open land before houses, houses before a bustling town—and spotting dates or road clues lets us build an accurate timeline.",
    guided: {
      prompt: "Three undated cards show the exact same hillside over time: Card A shows a busy paved avenue with brick stores and apartments; Card B shows a quiet wildflower meadow with one dirt footpath; Card C shows four small cottages along a gravel lane. Which card shows what came FIRST (earliest)?",
      choices: [
        "Card A with brick stores and paved avenues",
        "Card B with the open meadow and single dirt footpath",
        "Card C with four cottages along a gravel lane",
      ],
      correct: 1,
      hint: "Think about how a settlement grows step by step: open natural land comes before small houses, and small houses come before a busy town.",
    },
    practice: {
      prompt: "Put these three dated scenes of Cedar Cove in order from earliest to latest: 1980 (wooden bridge and twenty houses), 1925 (one wooden dock and dense forest), and 2022 (wide steel bridge, park, and busy town square). Which order goes from earliest to latest?",
      choices: [
        "2022 -> 1980 -> 1925",
        "1980 -> 1925 -> 2022",
        "1925 -> 1980 -> 2022",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each scene of Maple Hollow to its place on an earliest-to-latest timeline.",
      pairs: [
        ["1905: Open prairie and dirt wagon trail", "First (earliest)"],
        ["1950: Small row of cottages and schoolhouse", "Second (middle)"],
        ["2024: Paved streets, traffic lights, and shops", "Third (latest)"],
      ],
    },
    check: {
      prompt: "Owen placed the 1960 scene (small houses and gravel road) BEFORE the 1915 scene (empty forest with no roads) because the 1960 card had a brighter border. Which two clues show why 1915 came earlier?",
      choices: [
        "The year 1915 is earlier than 1960, and untouched forest appears before cleared roads and houses",
        "Brighter paper borders always belong at the very end of every timeline",
        "Forests only start growing after gravel roads are paved over them",
      ],
      correct: 0,
    },
    reteach:
      "Let's order any three place-change cards using a two-clue check: Year First, Growth Second! First, scan each card's corner for a year number: smaller year numbers like 1910 happened long ago, while larger year numbers like 2025 are recent. Second, look at the land itself! Ask: which card has the fewest human-made buildings and simplest paths? Drop that card into Tray Slot 1 (Earliest). Which card shows some buildings beginning to appear? Drop it in Slot 2 (Middle). Which card shows the fullest town with paved roads and modern signs? Drop it in Slot 3 (Latest). Then point to your date or growth clue!",
    transfer: {
      setting: "at the town library photo wall",
      prompt: "At the library history display, three photos show our town riverfront: Photo X (1972) has a two-lane wooden bridge and five storefronts; Photo Y (2024) has a four-lane steel bridge, riverside park, and museum; Photo Z (1912) has a grassy bank with a rowboat ferry. Which photo came first and what clue proves it?",
      choices: [
        "Photo Y came first because steel bridges are built before rowboats",
        "Photo Z came first because 1912 is the earliest date and only a simple rowboat ferry crossed the grassy bank",
        "Photo X came first because wooden bridges never appear after 1950",
      ],
      correct: 1,
    },
    show: {
      prompt: "You arrange three dated scenes of Sunnyside—open pasture (1920), small neighborhood houses (1968), and busy town center (2025)—into your timeline tray. Which response correctly orders the scenes and marks the earliest clue?",
      choices: [
        "Order: 2025 -> 1968 -> 1920; earliest clue: modern paved crosswalks",
        "Order: 1968 -> 1920 -> 2025; earliest clue: middle houses",
        "Order: 1920 -> 1968 -> 2025; earliest image marked as 1920 open pasture with no paved streets yet",
      ],
      correct: 2,
      rubric: {
        what: "ordering three scenes of one place from earliest to latest and identifying the earliest image with a visible or dated clue",
        notYet: "Arranges place scenes out of chronological order or leaves the earliest clue unstated.",
        partly: "Orders all three scenes accurately from earliest to latest and identifies a dated or visible clue after one prompt.",
        yes: "Independently sequences three dated or clue-rich scenes of one site from earliest to latest and marks the earliest image plus one clear visible or dated clue.",
      },
    },
  },

  "aivo.geography.2.test-shorter-route": {
    materials: "gridded school hallway maps, string measuring strips, equal-unit counters, and two colored route pencils",
    teach:
      "When there are two different hallways leading from our classroom to the school library, a school map helps us figure out which route is shorter BEFORE we even walk or roll there! How do we compare two routes fairly? We use equal units! On a gridded school map, we trace Route A (red) and count how many equal hallway squares it crosses, then trace Route B (blue) and count its squares—or lay a piece of string along each drawn path and hold the two strings side by side. The path with fewer equal squares—or the shorter string—is our prediction. Then we test it in real life (or on a scaled floor model) by counting equal steps or wheel turns to confirm!",
    guided: {
      prompt: "On our gridded school map from Room 201 to the library, the red hallway route crosses 9 equal squares, while the blue hallway route loops past the gym and crosses 14 equal squares. Which route does the map predict is shorter?",
      choices: [
        "The red route crossing 9 equal squares",
        "The blue route crossing 14 equal squares",
        "Both routes are the exact same length because they end at the library",
      ],
      correct: 0,
      hint: "Compare 9 equal squares with 14 equal squares. Fewer equal units means a shorter distance.",
    },
    practice: {
      prompt: "Sora lays a green yarn strip along Route 1 on a tactile school map and cuts it at the library door, then lays a yellow yarn strip along Route 2 and cuts it at the library door. When she stretches both straight strings side by side, the yellow string is shorter than the green string. What should Sora test next to confirm?",
      choices: [
        "Guess that the green route is shorter because green is brighter",
        "Test Route 2 in a supervised walk, roll, or scaled step count against Route 1 to verify it takes fewer equal units",
        "Fold the green yarn in half so it looks shorter than yellow",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each step of finding a shorter school route to the tool that helps do it fairly.",
      pairs: [
        ["Trace both hallways on the school map", "Two colored route pencils"],
        ["Compare map path lengths fairly", "Equal grid squares or cut yarn strips"],
        ["Confirm the prediction in the hallway", "Counting equal steps or wheel turns"],
      ],
    },
    check: {
      prompt: "To test which hallway to the library is shorter, Diego takes giant leaping jumps down Route A and tiny tiptoe steps down Route B, then announces Route A had fewer steps. Why wasn't Diego's test fair?",
      choices: [
        "Hallway routes can only be tested on rainy afternoons",
        "Route B always wins whenever a school has a library",
        "Comparing distances fairly requires equal-sized steps, wheel turns, or matching measuring units on both routes",
      ],
      correct: 2,
    },
    reteach:
      "Let's make comparing two map paths super visual with matching paper-clip chains! Trace Route A from our classroom to the library and lay linked paper clips end-to-end along every turn of Route A. Count the clips—say, 7 clips. Now lay linked paper clips along Route B to the library and count—say, 11 clips. Line the two chains up side by side right on the desk: 7 is shorter than 11! Because every paper clip is the exact same size, we know our map prediction is fair before we test the trip in the hallway or on our scaled model.",
    transfer: {
      setting: "heading from the cafeteria to the music room",
      prompt: "From the cafeteria to the music room, the indoor hall path measures 8 equal map grid units, while walking outside around the courtyard fence measures 13 equal map grid units. Which route is shorter and why?",
      choices: [
        "The indoor hall path is shorter because 8 equal map units is less than 13 equal units",
        "The courtyard fence path is shorter because 13 is a larger number than 8",
        "Neither path can be compared unless both are straight lines with zero corners",
      ],
      correct: 0,
    },
    show: {
      prompt: "Using a print or tactile school map, you compare Route A (10 equal grid blocks) and Route B (6 equal grid blocks) to the library and confirm on a supervised trip or scaled model. Which result shows accurate route testing?",
      choices: [
        "Pick Route A because 10 sounds longer, and skip testing altogether",
        "Measure both with equal units, predict Route B (6 units) is shorter, and confirm it takes fewer equal steps or model units",
        "Measure Route A with paper clips and Route B with big wooden blocks so the units do not match",
      ],
      correct: 1,
      rubric: {
        what: "comparing two school map routes with equal units to pick the shorter route and confirming it in a supervised walk or scaled simulation",
        notYet: "Guesses a route without comparing map lengths or uses unequal measuring units.",
        partly: "Compares two map routes using equal grid squares or strips and confirms the shorter choice with one educator cue.",
        yes: "Traces both map routes, compares lengths fairly with equal units or strips, predicts the shorter path, and confirms it via supervised trip or scaled simulation.",
      },
    },
  },

  "aivo.geography.2.locate-grid-square": {
    materials: "tactile letter-number grid maps, sliding ruler strips, coordinate cards, and place markers",
    teach:
      "Big maps often have a crisscross pattern of lines called a grid that divides the map into neat squares, each with its own special address made of one letter and one number! Look at our town park grid map: letters A, B, C, and D label the columns running up and down, and numbers 1, 2, 3, and 4 label the rows running side to side. To find grid address B3, put one finger on letter B across the top and slide straight down column B until your other finger—starting on number 3 at the side—slides across row 3 and meets it! Right inside square B3 sits the duck pond. One column letter plus one row number points straight to one exact square.",
    guided: {
      prompt: "On our park grid map, columns A–D go across the top and rows 1–4 go down the side. The petting barn sits in column C, row 2. What is the grid address of the petting barn?",
      choices: [
        "Square A4",
        "Square B1",
        "Square C2",
      ],
      correct: 2,
      hint: "Name the column letter first (C), then the row number second (2).",
    },
    practice: {
      prompt: "Slide your finger down column A until it meets row 4 on our town grid map. Inside square A4 is a red fire truck icon; inside square D1 is a picnic table; inside square A2 is a sailboat. What feature is located at grid address A4?",
      choices: [
        "The fire station marked by the red fire truck",
        "The picnic area marked by the picnic table",
        "The boat dock marked by the sailboat",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each feature on our neighborhood grid map to its letter-number grid address.",
      pairs: [
        ["Column A, Row 1: Bakery", "A1"],
        ["Column B, Row 3: Duck pond", "B3"],
        ["Column C, Row 2: Fire station", "C2"],
        ["Column D, Row 4: Public library", "D4"],
      ],
    },
    check: {
      prompt: "To find grid square B4, Maya puts her finger on column B and stops at the very first square (B1) instead of sliding down to row 4. How should she move her finger to reach B4?",
      choices: [
        "Slide sideways to column D along row 1",
        "Keep her finger in column B and slide straight down until it lines up with row 4",
        "Lift her finger off the map and point to the map title",
      ],
      correct: 1,
    },
    reteach:
      "Let's use our Two-Finger Meet-Up trick with two sliding ruler strips! Step one: place your left pointer finger on the Letter along the top edge (say, C). Step two: place your right pointer finger on the Number along the left edge (say, 3). Step three: slide your left finger straight DOWN column C while sliding your right finger straight ACROSS row 3 until your two fingertips tap together in the middle! Lift one finger and look inside that single square—you landed squarely on C3 every single time!",
    transfer: {
      setting: "at the county fair map board",
      prompt: "At the county fair map board, the map directory lists: Lemonade Stand — B2, Goat Barn — D3, Music Stage — A3. Your family wants to hear the band play. Which grid column and row should you slide your fingers to?",
      choices: [
        "Column B and Row 2",
        "Column D and Row 3",
        "Column A and Row 3",
      ],
      correct: 2,
    },
    show: {
      prompt: "You are given three grid addresses—A2 (school), C1 (park), and D3 (bakery)—on a tactile letter-number grid map. Which set correctly matches every address to its column, row, and feature?",
      choices: [
        "A2: column A, row 2 (school); C1: column C, row 1 (park); D3: column D, row 3 (bakery)",
        "A2: column 2, row A (bakery); C1: column A, row 3 (park); D3: column C, row 1 (school)",
        "All three features sit inside column A because A comes first in the alphabet",
      ],
      correct: 0,
      rubric: {
        what: "locating map features using letter-number grid references",
        notYet: "Matches only the letter or only the number without finding the single square where column and row intersect.",
        partly: "Locates one or two grid squares accurately and finds the third after a reminder to slide both fingers until they meet.",
        yes: "Independently locates three given letter-number grid addresses and identifies the feature inside each square by pointing, touch, or device selection.",
      },
    },
  },

  "aivo.geography.2.trace-neighborhood-route": {
    materials: "neighborhood street maps, toy walker tokens, sequential arrow strips, and start-to-finish pins",
    teach:
      "When you guide someone across a neighborhood map from one building to another, every turn must stay in exact travel order! Place our little walker token at the school entrance facing forward down Maple Street toward the park. Watch how we trace a route to the bakery: first, move straight down Maple Street to the corner library and turn RIGHT onto Oak Avenue; second, continue along Oak Avenue to the crosswalk by the flower shop and turn LEFT onto Pine Lane right to the bakery door! As we trace each turn from the walker's facing view, we snap arrow cards onto our strip in order—Right, then Left—and test the strip from start to finish to prove it lands right at the bakery.",
    guided: {
      prompt: "Put the walker token at the library facing down Elm Street. To reach the ice cream shop, the token moves straight to the stop sign, turns LEFT onto River Road, walks one block to the bridge, and turns RIGHT onto Market Street. Which turn list puts the route in travel order?",
      choices: [
        "Turn left at the stop sign, then turn right at the bridge",
        "Turn right at the bridge first, then turn left at the stop sign",
        "Go straight past both corners without turning at all",
      ],
      correct: 0,
      hint: "Follow the walker token from the library step by step and record the FIRST corner turn before the SECOND corner turn.",
    },
    practice: {
      prompt: "On our neighborhood street map, a route from the firehouse to the park bends RIGHT at the corner bank, then bends RIGHT again at the post office to reach the park gate. Which arrow strip guides a friend from the firehouse to the park?",
      choices: [
        "Left arrow first, then Right arrow second",
        "Right arrow first, then Right arrow second",
        "Left arrow first, then Left arrow second",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each neighborhood map direction step to its proper spot in a two-turn route sequence.",
      pairs: [
        ["Place walker token at the school facing Oak Street", "Step 1: Starting position and facing direction"],
        ["Turn left at the corner pharmacy", "Step 2: First turn in order"],
        ["Turn right at the pedestrian crosswalk", "Step 3: Second turn in order"],
        ["Re-walk the arrow strip to check it hits the park", "Step 4: Confirm the route works"],
      ],
    },
    check: {
      prompt: "Liam wrote down the right turns for getting from home to the dentist—Left at Elm Street, then Right at Cedar Lane—but accidentally placed the Right card before the Left card on his strip. What happens when his partner follows the mixed-up strip?",
      choices: [
        "His partner arrives at the dentist anyway because order never changes a map route",
        "The neighborhood streets automatically rearrange to match the cards",
        "His partner turns the wrong way at Elm Street and ends up in a different part of town",
      ],
      correct: 2,
    },
    reteach:
      "Let's trace the street map with a tiny car or walker token that actually ROTATES at every corner! Point the token's nose straight down the starting street. Push it to Corner 1 and stop: which side of the token's nose does the highlighted route bend toward—its Left side or its Right side? Snap that arrow into Slot 1, AND spin the token's nose to face down the new street! Push it to Corner 2 and check its nose again—Left or Right? Snap that arrow into Slot 2! Finally, put the token back on Start and follow ONLY your arrow cards to prove they carry you smoothly to Finish.",
    transfer: {
      setting: "guiding a visiting aunt to the post office",
      prompt: "Aunt Bea starts at your front porch facing down Birch Lane. To reach the post office, she walks straight to the corner mailbox, turns RIGHT onto Center Street, passes the grocery store, and turns LEFT onto Depot Road. Which direction list guides Aunt Bea accurately?",
      choices: [
        "Head down Birch Lane, turn right onto Center Street, then turn left onto Depot Road",
        "Head down Depot Road first, then turn right back toward the porch",
        "Turn left onto Center Street and turn left again onto Birch Lane",
      ],
      correct: 0,
    },
    show: {
      prompt: "You trace a route from the train station to the community center on a neighborhood map, making a left turn at First Avenue and a right turn at Park Street, then test your arrow strip. Which record completes the task accurately?",
      choices: [
        "Write only the final destination name without recording either corner turn",
        "Record Left arrow first and Right arrow second in travel order, and confirm the token reaches the community center from the train station",
        "Record Right arrow first and Left arrow second without checking the route from Start",
      ],
      correct: 1,
      rubric: {
        what: "tracing a neighborhood map route, listing at least two turns in travel order, and confirming the sequence reaches the destination",
        notYet: "Lists turns out of order, omits turns needed at corners, or does not match the traced path between start and destination.",
        partly: "Traces a valid route and sequences two turns accurately after a reminder to rotate the token or check from the start.",
        yes: "Connects two marked neighborhood destinations on a map, sequences at least two turns in accurate travel order, and confirms the arrow sequence reaches the finish from Start.",
      },
    },
  },

  "aivo.geography.2.use-cardinal-directions": {
    materials: "tactile compass roses, neighborhood and island maps with N-S-E-W labels, and cardinal direction arrow cards",
    teach:
      "Left and right change whenever you turn your body around—but maps also give us four steady compass directions that NEVER change with how you stand! They are called the cardinal directions: North, South, East, and West, shown on a star-like symbol called a compass rose. On most maps, N (North) points straight toward the top edge, S (South) points straight toward the bottom edge, E (East) points straight to the right, and W (West) points straight to the left. To find which cardinal direction to travel from Start to Destination, put your finger on Start, slide straight to Destination, and match that exact arrow on the compass rose!",
    guided: {
      prompt: "Look at our island map with a standard compass rose (N at top, S at bottom, E at right, W at left). The campsite sits near the bottom center, and the waterfall sits straight above it near the top center. Which cardinal direction do you travel from the campsite to the waterfall?",
      choices: [
        "Travel south toward the bottom beach",
        "Travel west toward the cliff cove",
        "Travel north toward the waterfall",
      ],
      correct: 2,
      hint: "Put your finger on the campsite and slide straight up toward the waterfall. Which letter points up on the compass rose?",
    },
    practice: {
      prompt: "On a town map with N at the top, Maple School sits on the left side of Oak Avenue and the Public Library sits straight across to the right on Oak Avenue. Which cardinal direction takes you from Maple School to the Public Library?",
      choices: [
        "Head east along Oak Avenue to the library",
        "Head west away from the library",
        "Head north above Maple School",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each travel movement on a standard compass-rose map (N at top) to its cardinal direction.",
      pairs: [
        ["Move straight up toward the top of the map", "North"],
        ["Move straight down toward the bottom of the map", "South"],
        ["Move straight right across the map", "East"],
        ["Move straight left across the map", "West"],
      ],
    },
    check: {
      prompt: "On our park map, the Ranger Cabin sits straight above the Lake Dock (N is at the top). Sofia wants to walk FROM the Ranger Cabin TO the Lake Dock and picks North. Why did she reverse the direction?",
      choices: [
        "Lakes are always located north of cabins on every map",
        "Going from the upper cabin down to the lower dock moves toward the bottom of the map, which is South",
        "Compass roses only show East and West inside parks",
      ],
      correct: 1,
    },
    reteach:
      "Let's use our Compass-Slide trick so you never reverse Start and Finish! Step one: look at the compass rose first and trace its four arrows aloud—North up, South down, East right, West left. Step two: park a green Start chip on the place you are leaving, and park a red Finish star on the place you want to reach. Step three: draw an arrow from the green Start chip to the red Finish star, then pick up that arrow mentally and hold it right beside the compass rose. Whichever compass arm points the exact same way—N, S, E, or W—is your travel direction!",
    transfer: {
      setting: "on a state park trail map",
      prompt: "On a state park trail map with N pointing straight to the top, the Visitor Center sits in the middle, the Boat Ramp lies straight to its right, and the Lookout Tower lies straight to its left. Which cardinal direction leads from the Visitor Center to the Lookout Tower?",
      choices: [
        "Go east toward the Boat Ramp",
        "Go south toward the park exit",
        "Go west toward the Lookout Tower",
      ],
      correct: 2,
    },
    show: {
      prompt: "On a tactile map with a labeled compass rose (N at top), three aligned trips are shown: School straight right to Library, Library straight down to Pond, and Pond straight left to Park. Which set names all three cardinal directions accurately?",
      choices: [
        "East from School to Library, South from Library to Pond, and West from Pond to Park",
        "West from School to Library, North from Library to Pond, and East from Pond to Park",
        "North for all three trips because North is the first letter on the compass rose",
      ],
      correct: 0,
      rubric: {
        what: "using a labeled compass rose to select the cardinal direction between aligned points on a map",
        notYet: "Picks cardinal directions at random or reverses start and destination across all aligned pairs.",
        partly: "Selects accurate cardinal directions for one or two point pairs and corrects a reversed pair after checking Start-to-Finish on the compass rose.",
        yes: "Uses a labeled compass rose independently to select the accurate cardinal direction (North, South, East, or West) for three aligned point pairs on a print or tactile map.",
      },
    },
  },
};

