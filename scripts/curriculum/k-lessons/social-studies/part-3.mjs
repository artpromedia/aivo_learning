/**
 * K lesson sources — social studies, part 3 (k12w1-social-studies-k-8, Chrono).
 * C3 K-2 geography (Geo.6–9), history (His.3–16), sources (D3), taking action (D4.Act)
 * and communicating conclusions (D4.Com). Authored per skill against the catalogue
 * evidence statements; see ../README.md. Parts 1 and 2 live in sibling files.
 */
export const lessons = {
  "c3.k2.d2.geo.6": {
    materials: "two place photos (a snowy mountain village and a sunny beach town) and the land, weather, activity, food and clothing picture cards",
    teach:
      "Every place has its own land, its own weather, and its own things people do there. Look at this photo of a mountain village. The land is tall and rocky, snow covers the roofs, and the people are wearing thick coats and pulling sleds. So I pick three cards for this place: the mountain card for its land, the snowflake card for its weather, and the sledding card for what people do. The food and clothes fit the weather too: in a snowy place, people wear boots and eat warm soup. When I look at a place, I find its land, its weather, and one thing people do there.",
    guided: {
      prompt: "Here is the photo of the sunny beach town: flat sand, blue sea, bright sun, and people swimming. Which card shows this place's weather?",
      choices: ["The snowflake card", "The bright sun card", "The rain cloud card"],
      correct: 1,
      hint: "Look at the sky in the photo and at what the people are wearing.",
    },
    practice: {
      prompt: "Look again at the beach town photo. Which card shows one thing people do in this place?",
      choices: ["Sledding down a hill", "Swimming in the sea", "Shoveling snow off a roof"],
      correct: 1,
    },
    sort: {
      prompt: "Match each card to the place where it belongs, the snowy village or the sunny beach town.",
      pairs: [
        ["Thick coat and boots", "Snowy mountain village"],
        ["Sun hat and sandals", "Sunny beach town"],
        ["Rocky peaks with snow", "Snowy mountain village"],
        ["Flat sand next to the sea", "Sunny beach town"],
      ],
    },
    check: {
      prompt: "A new photo shows a rainy green valley with a river, and people holding umbrellas and fishing. Which three cards go with this place?",
      choices: ["Sand card, sun card, swimming card", "Mountain card, snowflake card, sledding card", "River card, rain cloud card, fishing card"],
      correct: 2,
    },
    reteach:
      "Let's look at one photo and find three things, one at a time. Put your finger on the ground in the photo. Is it rocky, sandy, or grassy? That is the land, so pick the land card that looks the same. Now put your finger on the sky. Sun, clouds, rain, or snow? That is the weather card. Last, put your finger on a person. What are they doing? That is the activity card. Three fingers, three cards. Now you find the weather card for this photo.",
    transfer: {
      setting: "in our own town",
      prompt: "Think about the place where our school is. Look at the photo of our own street taken this week. Which food or clothing card fits the weather we have right now?",
      choices: ["A swimsuit for a hot summer beach", "A heavy snowsuit even when it is warm", "Whatever people outside our school are wearing today"],
      correct: 2,
    },
    show: {
      prompt: "Here is a photo of a desert town: dry sand, cactus plants, very hot sun, and people riding camels. Pick the land card, the weather card, and the activity card for this place.",
      choices: ["River card, rain card, fishing card", "Dry sand card, hot sun card, camel riding card", "Snow card, cold card, skating card"],
      correct: 1,
      rubric: {
        what: "selected the land, weather and activity cards for a pictured place and showed one way food or clothing fits that place",
        notYet: "Picks cards that do not appear in the photo, or picks only one card and stops.",
        partly: "Finds the land and weather cards alone and finds the activity card after the adult points to a person in the photo.",
        yes: "Picks all three matching cards and tells or shows one way clothing or food fits the weather, with no pointing from the adult.",
      },
    },
  },
  "c3.k2.d2.geo.7": {
    materials: "the milk journey map with four picture stops, a toy truck, a marker, and the why-people-move picture cards",
    teach:
      "The things we use travel a long way before they reach us. Look at this map with four picture stops. First stop: a cow on a farm gives milk. Second stop: a truck carries the milk to a big building where it is put in cartons. Third stop: another truck brings the cartons to the store. Last stop: a grown-up buys the milk and puts it in the fridge at home. I trace the path with my finger, stop to stop, farm to fridge. People travel too. Some people move to a new town for a job, to be near family, or to be safe. Things move, and people move.",
    guided: {
      prompt: "Drive the toy truck along the milk map. It is at the farm with the cow. Which stop does the milk go to next?",
      choices: ["The fridge at home", "The building where milk goes into cartons", "The school playground"],
      correct: 1,
      hint: "Follow the road on the map with your finger from the cow to the very next picture.",
    },
    practice: {
      prompt: "Here is a letter map: a child writes a letter, drops it in a mailbox, a mail truck collects it, and a mail carrier brings it to a friend's house. Trace it with your finger. Where does the letter go right after the mailbox?",
      choices: ["Straight to the friend's house", "Back to the child who wrote it", "Into the mail truck"],
      correct: 2,
    },
    sort: {
      prompt: "Match each family to the reason they moved to a new place.",
      pairs: [
        ["A parent got a new job in another city", "Moved for work"],
        ["Grandma lives far away and needs help", "Moved to be near family"],
        ["A big flood made their old house unsafe", "Moved to be safe"],
      ],
    },
    check: {
      prompt: "A new friend joins our class. Her family came here because her mom found work at the hospital. Which card shows why her family moved?",
      choices: ["The job card with a person at work", "The beach vacation card", "The birthday party card"],
      correct: 0,
    },
    reteach:
      "Let's drive the milk journey with the real truck, one stop at a time. Put the truck on the cow picture. Say farm. Roll it along the road to the next picture, the carton building. Say cartons. Roll it to the store picture. Say store. Roll it to the house picture. Say fridge. Farm, cartons, store, fridge. The milk did not jump to our fridge; it rolled there stop by stop. Now you roll the truck from the store to the fridge.",
    transfer: {
      setting: "in the grocery store",
      prompt: "In the pretend grocery store there is a banana. Bananas grow on trees in a warm country far away. Which path shows how the banana reaches the store?",
      choices: ["Store shelf, then the banana tree", "The banana grows on the store shelf", "Banana tree, big ship, truck, store shelf"],
      correct: 2,
    },
    show: {
      prompt: "Trace with the marker how milk gets from the cow to our fridge on the map, then pick one reason a family might move to our town.",
      choices: ["Fridge to store to farm, and a family moves because it is Tuesday", "Farm to cartons to store to fridge, and a family moves for a new job", "Store to farm to fridge, and a family moves to get a pet"],
      correct: 1,
      rubric: {
        what: "traced how a familiar item travels to reach them and named or selected one reason people move to or visit another place",
        notYet: "Points to stops out of order or only to the last picture, and does not pick a reason for moving.",
        partly: "Traces the whole path in order, and picks a reason for moving only after the adult offers the three reason cards again.",
        yes: "Traces the path stop by stop in order and names or selects a real reason for moving, such as work, family or safety, without prompting.",
      },
    },
  },
  "c3.k2.d2.geo.8": {
    materials: "a city scene mat, a countryside scene mat, and the daily-needs picture cards (water, food, eggs, bananas, firewood, bus)",
    teach:
      "People in the city and people in the country both need food and water, but they get them in different ways. Look at the countryside mat: a farm family gets eggs from the hens right outside their door, and vegetables from their own garden. Look at the city mat: a city family rides the elevator down and buys eggs and bananas at a store, and those bananas came from very far away on a ship. Both families drink water, but the farm family pumps it from a well and the city family turns on a tap connected to big pipes under the street. Same needs, different ways.",
    guided: {
      prompt: "Here is a picture of a child collecting eggs from a hen house. Which mat does this picture belong on?",
      choices: ["The countryside mat with the farm", "The city mat with the tall buildings", "It does not belong on either mat"],
      correct: 0,
      hint: "Where do hens live, next to a farmhouse or up in an apartment building?",
    },
    practice: {
      prompt: "Here is a picture of a family buying vegetables at a busy market with tall buildings all around. Which mat does it go on?",
      choices: ["The countryside mat", "The city mat", "The ocean mat"],
      correct: 1,
    },
    sort: {
      prompt: "Match each way of getting what you need to the place where it usually happens.",
      pairs: [
        ["Pumping water from a well in the yard", "Countryside"],
        ["Filling a cup from the kitchen tap in an apartment", "City"],
        ["Picking carrots from the family garden", "Countryside"],
        ["Buying bananas at a corner store", "City"],
      ],
    },
    check: {
      prompt: "The farm family and the city family both have milk at breakfast. Which picture shows where the farm family's milk comes from?",
      choices: ["A store three streets away", "A ship from across the ocean", "The cow in the field next to their barn"],
      correct: 2,
    },
    reteach:
      "Let's think about one need at a time with the two mats side by side. Hold the egg card. Where are the hens on the farm mat? Right by the house, so put the egg card there and say nearby. Now take the banana card. Are there banana trees on the city mat? No, so the bananas came from far away on a ship and a truck, then to the store. Put the banana card on the store and say far away. Nearby on the farm, far away in the city. Now you place the water card on the farm mat.",
    transfer: {
      setting: "in a small town",
      prompt: "A new mat shows a small town with a few houses, one grocery store, and a garden behind each house. Where might a town family get tomatoes in summer?",
      choices: ["Only from a ship", "From an airplane flying over", "From their own backyard garden or the little store"],
      correct: 2,
    },
    show: {
      prompt: "Place the egg card and the banana card on the mats. Then point to one thing the farm family gets from nearby and one thing the city family gets from far away.",
      choices: ["Bananas from the farm hen house; eggs from a ship for the city family", "Eggs from the farm hen house nearby; bananas from far away for the city family", "Both families get everything from the same hen house"],
      correct: 1,
      rubric: {
        what: "matched pictures of daily needs being met to city and countryside settings and pointed to one nearby item for a farm family and one far-away item for a city family",
        notYet: "Places the need cards on either mat without looking at the scene, or points to the same item for both families.",
        partly: "Sorts the cards onto the right mats on their own, and names nearby and far away after the adult asks where the item came from.",
        yes: "Sorts the cards correctly and, on their own, points to a nearby source for the farm family and a far-away source for the city family.",
      },
    },
  },
  "c3.k2.d2.geo.9": {
    materials: "four scene cards (sea, flat fields, snowy mountain, forest) and the job picture cards (fisher, farmer, ski guide, tree planter)",
    teach:
      "Some jobs can only happen in certain places. Look at this job card: a fisher pulling a net full of fish. Fish live in water, so I put the fisher card on the sea scene. Here is a farmer driving a tractor across rows of corn. Corn needs wide flat land, so the farmer goes on the flat fields scene. A ski guide needs snow and a hill, so she goes on the snowy mountain. If I tried to put the fisher on the flat fields, there would be no water and no fish, so that job could not happen there. I match the job to the land or water it needs.",
    guided: {
      prompt: "Here is the ski guide card: a person on skis showing people the way down a hill. Which scene does this job belong on?",
      choices: ["The sea scene", "The flat fields scene", "The snowy mountain scene"],
      correct: 2,
      hint: "Skis slide on snow. Which scene has snow?",
    },
    practice: {
      prompt: "Here is the tree planter card: a person digging holes and planting tiny trees among big ones. Which scene does this job go on?",
      choices: ["The forest scene", "The sea scene", "The snowy mountain scene"],
      correct: 0,
    },
    sort: {
      prompt: "Match each job to the land or water scene where it happens.",
      pairs: [
        ["Fisher with a boat and net", "Sea"],
        ["Farmer on a tractor", "Flat fields"],
        ["Ski guide on skis", "Snowy mountain"],
        ["Tree planter with a shovel", "Forest"],
      ],
    },
    check: {
      prompt: "A friend puts the fisher card on the flat fields scene. Why could the fisher's job not happen there?",
      choices: ["The fields are too green", "There is no water, so there are no fish to catch", "The fisher does not like corn"],
      correct: 1,
    },
    reteach:
      "Let's ask one question for each job: what does this job need? Hold the fisher card. A fisher needs water with fish. Touch each scene and ask, is there water here? Sea, yes. Fields, no. Mountain, no. Forest, no. So the fisher goes on the sea. Hold the farmer card. A farmer needs flat land to plant rows. Touch each scene: flat land here? Only the fields. Now you hold the ski guide card and ask what it needs.",
    transfer: {
      setting: "in a hot desert",
      prompt: "Here is a new scene: a hot dry desert with sand and a few camels. Which job card could happen here, and which could not?",
      choices: ["A ski guide could work here; a camel guide could not", "A camel guide could work here; a fisher with a net could not", "A fisher with a net could work here; a camel guide could not"],
      correct: 1,
    },
    show: {
      prompt: "Put each job card on the scene where it belongs. Then tell or show why the farmer's job could not happen on the snowy mountain.",
      choices: ["Fisher on fields, farmer on sea; the farmer does not like cold", "All four jobs on the sea scene; everybody likes the beach", "Fisher on sea, farmer on fields, ski guide on mountain, planter in forest; the mountain is too steep and snowy for rows of crops"],
      correct: 2,
      rubric: {
        what: "matched job pictures to the land or water scene where each happens and told why a job could not happen in a different pictured place",
        notYet: "Places job cards on scenes without looking at what the job needs, and gives no reason when asked about a mismatched place.",
        partly: "Matches all jobs to their scenes, and explains the mismatch only after the adult asks what the job needs.",
        yes: "Matches every job to its scene and, unprompted, names what the job needs that the other place does not have.",
      },
    },
  },
  "c3.k2.d2.his.10": {
    materials: "an old black-and-white photo of a one-room schoolhouse class, an old tin lunch pail, an old wooden toy, and the question cards",
    teach:
      "An old clue can tell us one thing about how people lived long ago. Look at this old photo. The children are sitting on long wooden benches, and each one is holding a small black board called a slate with chalk. So the photo tells me: long ago, kids wrote on slates, not on paper or tablets. Now look at this old tin lunch pail. It has a lid and a handle and it is dented from being carried. It helps answer the question what did kids eat, because kids carried their lunch to school in it. One old thing, one thing we learn.",
    guided: {
      prompt: "Look at the old schoolhouse photo. What is one thing the children in the photo were using?",
      choices: ["Laptop computers", "Small black slates with chalk", "Plastic water bottles"],
      correct: 1,
      hint: "Look at what each child is holding in their hands.",
    },
    practice: {
      prompt: "Here is another old photo: children standing in a line holding metal buckets at a water pump. What were the children doing?",
      choices: ["Playing video games", "Riding a school bus", "Getting water from a pump"],
      correct: 2,
    },
    sort: {
      prompt: "Match each old clue to the question it helps answer.",
      pairs: [
        ["Old tin lunch pail", "What did kids eat?"],
        ["Old leather lace-up boots", "What did kids wear?"],
        ["Old wooden spinning top", "What did kids play with?"],
        ["Old slate and chalk", "How did kids do schoolwork?"],
      ],
    },
    check: {
      prompt: "Our class wants to know how kids got to school long ago. Which old clue would help the most?",
      choices: ["An old recipe card for soup", "An old photo of children riding in a horse cart to school", "An old wooden spinning top"],
      correct: 1,
    },
    reteach:
      "Let's look at one old thing with our eyes and our hands. Hold the old lunch pail. Open the lid. What would go inside? Food. So this clue is about eating. Now look at the old photo and put your finger on one child. Look at their hands. What is in them? A slate. So this clue is about schoolwork. Each clue answers one kind of question: a pail is about food, a slate is about schoolwork. Now you pick up the old wooden toy and tell me what question it helps with.",
    transfer: {
      setting: "in grandma's attic",
      prompt: "In a pretend attic you find an old washboard, a bumpy metal board people rubbed wet clothes on. Which question does this old clue help answer?",
      choices: ["How did people wash clothes long ago?", "What songs did people sing?", "How did people travel long ago?"],
      correct: 0,
    },
    show: {
      prompt: "Look at the old photo of a family sitting around a table lit by a candle. Tell or tap one thing the people were using, then match the candle to the question it helps answer.",
      choices: ["They were using a flashlight; it answers what did people eat", "They were using a television; it answers how did people travel", "They were using a candle for light; it answers how did people see at night"],
      correct: 2,
      rubric: {
        what: "told or selected one thing people in an old photograph were doing or using and matched a source to the question it helps answer",
        notYet: "Looks at the photo and names something not in it, or picks a question card at random.",
        partly: "Names one thing from the photo on their own, and matches the object to its question after the adult rereads the question cards.",
        yes: "Names one thing people were doing or using straight from the photo and matches the object to the right question without help.",
      },
    },
  },
  "c3.k2.d2.his.11": {
    materials: "two labeled old photos with the name, date and place written on the back, an old postcard, and the who, when, where pointer cards",
    teach:
      "Old photos and letters often have clues written right on them that tell us who, when, and where. Turn this old photo over. On the back someone wrote three things: a name, Aunt Mei; a date, 1962; and a place, Riverside Farm. The name tells me who. The date tells me when. The place tells me where. If I want to know how old a photo is, I listen to the date read aloud. A smaller number means a longer time ago. This photo says 1962 and this postcard says 1990, so the photo is older because 1962 came first.",
    guided: {
      prompt: "I am reading the back of the photo: Aunt Mei, 1962, Riverside Farm. Point to the clue that tells us WHERE the photo was taken.",
      choices: ["Aunt Mei", "1962", "Riverside Farm"],
      correct: 2,
      hint: "Where is a place. Which of the three is the name of a place?",
    },
    practice: {
      prompt: "Here is an old letter. At the top it says Dear Papa, and at the bottom it says Love, Tomas, 1948, Lake Street. Point to the clue that tells us WHO wrote it.",
      choices: ["1948", "Tomas", "Lake Street"],
      correct: 1,
    },
    sort: {
      prompt: "Match each clue on the back of the photo to the question it answers.",
      pairs: [
        ["Aunt Mei", "Who"],
        ["1962", "When"],
        ["Riverside Farm", "Where"],
      ],
    },
    check: {
      prompt: "Listen to two dates. This postcard says 1990. This photo says 1962. Which one is older, from longer ago?",
      choices: ["The postcard from 1990", "They are the same age", "The photo from 1962"],
      correct: 2,
    },
    reteach:
      "Let's turn one photo over together and put a pointer card on each clue. I read the first clue: Aunt Mei. Is that a person, a time, or a place? A person, so we put the who card on it. I read the next clue: 1962. That is a year, a time, so the when card goes there. I read the last clue: Riverside Farm. That is a place, so the where card goes there. Who, when, where. Now you turn the second photo over and put the who card on the name.",
    transfer: {
      setting: "in the school hallway",
      prompt: "In the hallway there are two framed class photos. One label reads Kindergarten, 1985, Maple School. The other reads Kindergarten, 2010, Maple School. Which class photo is older?",
      choices: ["The 2010 photo", "The 1985 photo", "Neither, they are both at Maple School"],
      correct: 1,
    },
    show: {
      prompt: "I will read the back of this photo: Grandpa Luis, 1975, Ocean Beach. Point to the clue for WHEN, then tell me if it is older or newer than the postcard from 1990.",
      choices: ["Point to 1975; it is older than 1990", "Point to Grandpa Luis; it is newer than 1990", "Point to Ocean Beach; they are the same"],
      correct: 0,
      rubric: {
        what: "pointed to the name, date or place on a labeled old source when asked who, when or where, and selected which of two sources is older using dates read aloud",
        notYet: "Points to any writing on the source without matching it to who, when or where, and picks the older source by guessing.",
        partly: "Points to the right clue for two of the three questions, and chooses the older source after the adult repeats both dates.",
        yes: "Points to the name, date and place when asked who, when and where, and picks the older source from the dates read once.",
      },
    },
  },
  "c3.k2.d2.his.12": {
    materials: "an old photo of our school's opening day with a ribbon being cut, and the question cards (who, what happened next, where, how many)",
    teach:
      "When we see an old clue from an event, we can ask questions about it. Look at this old photo. It shows the day our school first opened. A crowd is standing by the front door, and a person is cutting a big ribbon with giant scissors. Looking at it makes me wonder: who is the person cutting the ribbon? What happened right after the ribbon fell? Those are good questions because this photo could help us answer them. A question like what did they eat for lunch that day is not one this photo can answer, because no food is in the picture. I pick a question that fits the clue.",
    guided: {
      prompt: "Look at the ribbon-cutting photo. Which question card asks about something we can see in this photo?",
      choices: ["What color was the school bus in 1970?", "What did the principal eat for breakfast?", "Who is cutting the ribbon?"],
      correct: 2,
      hint: "Find something you can actually see in the photo, then pick the question about that.",
    },
    practice: {
      prompt: "Here is an old photo of the first school field day: children in a sack race on the grass. Which question could this photo help answer?",
      choices: ["What was the teacher's favorite song?", "What games did children play at the first field day?", "How much did a sandwich cost then?"],
      correct: 1,
    },
    sort: {
      prompt: "Match each old photo to a question it could help answer.",
      pairs: [
        ["Photo of the ribbon cutting at the front door", "Who opened the school?"],
        ["Photo of children in a sack race", "What games did kids play?"],
        ["Photo of the old wooden school building", "What did the school look like?"],
      ],
    },
    check: {
      prompt: "We are looking at an old photo of a parade down Main Street with a marching band. Which question does this clue help us ask and answer?",
      choices: ["What instruments did the band play?", "What was for dinner at the mayor's house?", "What did the library look like inside?"],
      correct: 0,
    },
    reteach:
      "Let's point first and ask second. Put your finger on something in the ribbon photo. The scissors. Now we turn that into a question: who is holding the scissors? Put your finger on something else. The crowd. Question: how many people came to the opening? Everything we can point to can become a question the photo helps answer. If we cannot point to it in the photo, it is a question for a different clue. Now you point to one more thing and I will help you turn it into a question.",
    transfer: {
      setting: "at the town museum",
      prompt: "At the pretend town museum there is an old photo of a flooded street with people in rowboats. Which question card should we pick for this photo?",
      choices: ["What is the museum gift shop selling?", "Who won the spelling bee last year?", "What did people do when the street flooded?"],
      correct: 2,
    },
    show: {
      prompt: "Look at this old photo of the school's first winter concert: children on a stage holding paper snowflakes. Pick the question this photo could help answer.",
      choices: ["What did the concert cost?", "What did the children hold during the first winter concert?", "Who drove the snowplow that night?"],
      correct: 1,
      rubric: {
        what: "asked or selected a question about a source tied to an event and picked the question card that the shown source could help answer",
        notYet: "Picks a question card unrelated to what is in the photo, or names something in the photo without turning it into a question.",
        partly: "Asks a fitting question after the adult points to one detail in the photo.",
        yes: "Asks or selects a question tied to what is visible in the photo, with no detail pointed out by the adult.",
      },
    },
  },
  "c3.k2.d2.his.14": {
    materials: "the class garden story picture book, and the event and reason picture cards (snow, school closed, rain, recess inside, drooping plants, no water)",
    teach:
      "When something happens, there is usually a reason. Listen to this short story: Last spring our class planted beans by the window. One Monday we came back and the plants were drooping and brown. Why did that happen? I think about what plants need: water and sun. The weekend was hot and nobody watered the beans, so the plants got thirsty and drooped. That is a possible reason. Things go in pairs: snow is a reason school closed; rain is a reason recess was inside. When I hear about something that happened, I ask what could have made it happen.",
    guided: {
      prompt: "Listen again: the bean plants were drooping after a hot weekend with nobody to water them. Which card shows a reason the plants drooped?",
      choices: ["The plants heard loud music", "The plants had no water", "A new child joined our class"],
      correct: 1,
      hint: "Think about what plants need to stay strong. What was missing over the weekend?",
    },
    practice: {
      prompt: "Here is a different story: Long ago, one winter morning, the town school was closed and nobody came. Which card shows a reason that might explain it?",
      choices: ["It was somebody's birthday", "Deep snow had covered all the roads", "The children ate pancakes"],
      correct: 1,
    },
    sort: {
      prompt: "Match each thing that happened to the reason that goes with it.",
      pairs: [
        ["School was closed", "Deep snow"],
        ["Recess was inside", "Heavy rain"],
        ["The bean plants drooped", "No water"],
        ["Everyone wore sunglasses", "Bright sun"],
      ],
    },
    check: {
      prompt: "Story: Long ago, in summer, the town river was almost dry and the farmers' corn turned yellow. What is one possible reason the corn turned yellow?",
      choices: ["There had been no rain for many weeks", "The farmers painted it yellow", "The corn was too happy"],
      correct: 0,
    },
    reteach:
      "Let's use the word because to build a bridge. I say what happened, you help me cross the bridge to why. School was closed because of the snow. Recess was inside because of the rain. Now hold the drooping plant card in one hand. Which card can you hold in the other hand to finish the sentence: the plants drooped because? The no-water card. The two cards hold hands across the because bridge. Now you try: the children wore boots because?",
    transfer: {
      setting: "in a story from long ago",
      prompt: "Here is a story from long ago: one autumn, the town's apple shelves at the market were empty. Which card shows one possible reason the shelves were empty?",
      choices: ["The market had a new door", "Everyone wore hats that year", "A big storm knocked the apples off the trees before picking"],
      correct: 2,
    },
    show: {
      prompt: "Listen: Last year the class hamster was hiding in its tunnel all day and would not come out. Tap one card that shows a possible reason this happened.",
      choices: ["The hamster learned to read", "The classroom was very loud that day", "The calendar showed a new month"],
      correct: 1,
      rubric: {
        what: "offered or selected one possible reason a past event happened and matched event cards to reason cards in familiar cause-and-effect pairs",
        notYet: "Retells what happened without offering any reason, or matches event and reason cards without a connection between them.",
        partly: "Matches the familiar pairs alone, and offers a reason for the story event only after the adult asks what the plants or the hamster needed.",
        yes: "Offers or picks a sensible reason for the story event on their own and matches each event card to its reason.",
      },
    },
  },
  "c3.k2.d2.his.16": {
    materials: "the empty playground story card, two reason cards per story, and the makes-sense and does-not-fit sorting boards",
    teach:
      "Sometimes we hear two reasons for something, and we have to pick the one the clues support. Listen to this story: Yesterday after lunch the playground was empty. The sky was grey, there were big puddles by the slide, and the children's coats were wet. Reason one: it rained, so everyone stayed inside. Reason two: everyone went to the beach. Which reason do the clues support? Puddles and wet coats and grey sky all point to rain. Nothing in the story points to a beach. So the best reason is rain, and I can show the clue: the puddles. The clues pick the reason.",
    guided: {
      prompt: "Story: the playground was empty, the sky was grey, and there were puddles by the slide. Reason one is rain. Reason two is a beach trip. Which clue in the story supports the rain reason?",
      choices: ["The puddles by the slide", "The children's lunch boxes", "The color of the slide"],
      correct: 0,
      hint: "What does rain leave on the ground after it stops?",
    },
    practice: {
      prompt: "New story: Long ago, a bakery in town had a line of people out the door every morning, and the smell of fresh bread floated down the street. Reason one: the bread smelled wonderful. Reason two: the shop was giving away bicycles. Which reason do the clues support?",
      choices: ["The shop was giving away bicycles", "Both reasons fit the same", "The bread smelled wonderful"],
      correct: 2,
    },
    sort: {
      prompt: "The story: our class field trip was canceled on a day of thunder and lightning. Sort each reason card onto the makes-sense board or the does-not-fit board.",
      pairs: [
        ["There was a thunderstorm", "Makes sense"],
        ["It was not safe to be outside in lightning", "Makes sense"],
        ["The bus driver wanted ice cream", "Does not fit"],
        ["The zoo animals were on vacation", "Does not fit"],
      ],
    },
    check: {
      prompt: "Story: Long ago, the old wooden bridge over the creek was closed. The story says the boards were cracked and one had fallen into the water. Reason one: the bridge was broken and unsafe. Reason two: the fish wanted privacy. Which reason do the clues support, and what is the clue?",
      choices: ["The fish wanted privacy; the clue is the water", "Neither reason; there are no clues", "The bridge was unsafe; the clue is the cracked boards"],
      correct: 2,
    },
    reteach:
      "Let's hunt for clues like detectives, one at a time. I read the playground story slowly and you raise a hand each time you hear a clue about the weather. Grey sky, hand up. Puddles, hand up. Wet coats, hand up. Three clues about rain. Now listen for beach clues: sand? No. Swimsuits? No. Zero clues. The reason with more clues is the one the story supports. Put the rain card on the makes-sense board and the beach card on the does-not-fit board. Now you place one reason card for the next story.",
    transfer: {
      setting: "at the pretend post office",
      prompt: "A story from the pretend post office: one day the letters came very late, and the story says the mail truck had a flat tire on the hill. Reason one: the truck broke down. Reason two: the mail carrier forgot how to read. Which reason do the clues support?",
      choices: ["The mail carrier forgot how to read", "The truck broke down", "Both reasons are the same"],
      correct: 1,
    },
    show: {
      prompt: "Listen to one more story, then pick the reason the clues support and show the clue: The class pet fish tank was cloudy, and the story says nobody had cleaned it for two weeks. Reason one: the tank needed cleaning. Reason two: the fish painted the water.",
      choices: ["The fish painted the water; the clue is the fish", "The tank needed cleaning; the clue is two weeks with no cleaning", "There is no reason in the story"],
      correct: 1,
      rubric: {
        what: "picked the reason a story's clues support and showed the clue, and sorted reason cards into makes-sense and does-not-fit piles for a familiar past event",
        notYet: "Picks a reason without pointing to any clue, or places reason cards on the boards without reference to the story.",
        partly: "Sorts the reason cards correctly on their own and points to the supporting clue after the adult rereads the story.",
        yes: "Picks the supported reason and points to or names the clue from the story without a reread, and sorts the cards into the two piles.",
      },
    },
  },
  "c3.k2.d2.his.3": {
    materials: "the read-aloud picture book about Ms. Adaora who started the first library in her town, and the who, what and why question starter cards",
    teach:
      "When we hear about a person from long ago who changed things, we can ask questions to learn more. Listen to this story: Long ago, a woman named Ms. Adaora noticed that the children in her town had no books to read. She asked every neighbor for one book, piled them in a wagon, and pulled the wagon from street to street so children could borrow them. That was the town's first library. Now I want to know more, so I use a question starter. Who helped her fill the wagon? What did she do when it rained? Why did she want children to have books? Who, what, and why help me ask about a person who made a change.",
    guided: {
      prompt: "Think about Ms. Adaora and her book wagon. Which question card asks about WHAT she did?",
      choices: ["What is your favorite snack?", "What did she put in the wagon?", "What color is our classroom door?"],
      correct: 1,
      hint: "A good question is about the person in the story. Which one is about her wagon?",
    },
    practice: {
      prompt: "Here is a different story: long ago a man named Mr. Petrov planted the first trees along the hot, bare streets of his town. Which question card asks WHY he made that change?",
      choices: ["Why did he want trees on the streets?", "What is the tallest tree in the world?", "Who is your best friend?"],
      correct: 0,
    },
    sort: {
      prompt: "Match each question starter to a question about Ms. Adaora and her library wagon.",
      pairs: [
        ["Who", "Who gave books for the wagon?"],
        ["What", "What did children do with the books?"],
        ["Why", "Why did she pull the wagon through town?"],
      ],
    },
    check: {
      prompt: "After hearing about a girl long ago who wrote letters until a playground was built in her town, a friend wants to ask about the person. Which question is about what she did?",
      choices: ["How many slides does our playground have?", "Where is the nearest ice cream shop?", "What did the girl write in her letters?"],
      correct: 2,
    },
    reteach:
      "Let's hold one starter card at a time and point at the picture. Hold the who card and point to Ms. Adaora in the picture. Who is she? Who helped her? Those are who questions. Hold the what card and point to the wagon. What is in it? What did she do? Hold the why card and point to the children. Why did she want them to have books? One card, one question. Now you hold the who card and ask one question about the neighbor giving a book.",
    transfer: {
      setting: "on the class timeline",
      prompt: "On our class timeline we put a picture of a person from long ago who taught the first class at our school. Which question could we ask about why that person made a change?",
      choices: ["What day is it today?", "How many crayons are in the box?", "Why did they decide to start a school here?"],
      correct: 2,
    },
    show: {
      prompt: "After the read-aloud about Ms. Adaora, pick one question card you would ask about what she did or why she did it.",
      choices: ["What is for lunch today?", "Why did Ms. Adaora want every child to have a book?", "Who sits next to you at the table?"],
      correct: 1,
      rubric: {
        what: "asked or selected a who, what or why question about what a historical figure did or why, after a read-aloud",
        notYet: "Picks a question about the classroom or themselves rather than the person in the story.",
        partly: "Chooses a fitting question card after the adult rereads the page and names the starter words who, what and why.",
        yes: "Asks or selects a who, what or why question about the person's action or reason, straight after the read-aloud, with no reminder of the starters.",
      },
    },
  },
  "c3.k2.d2.his.4": {
    materials: "the long-ago wagon trip story card, the today car trip card, and the then-and-now reaction cards (letter, video call, washing clothes, dishwasher)",
    teach:
      "Something that feels easy today could feel very different for a child long ago. Listen: long ago, a family rode in a wagon pulled by horses to visit their cousins two towns away. It took all day, the road was bumpy, and the child thought, this is a huge adventure, we will sleep under the stars! Today, a child rides in a car to visit cousins two towns away in one hour and thinks, that was a quick ride. Same trip, different feeling. Long ago a child jumped for joy when a letter arrived after weeks of waiting. Today a child is excited for a video call that starts right away. I match the feeling to the time.",
    guided: {
      prompt: "Think about the wagon trip long ago that took a whole day. What did the child back then think about the trip?",
      choices: ["It was a quick, boring ride", "It was a big, long adventure", "It took no time at all"],
      correct: 1,
      hint: "The wagon went slowly all day long. Does that feel quick or like an adventure?",
    },
    practice: {
      prompt: "Long ago, children carried water from a well in buckets every morning before breakfast, and a child then thought it was a normal daily chore. What does a child today most likely think about turning on the tap for water?",
      choices: ["It is a long, hard chore", "It is quick and easy", "It is a big adventure"],
      correct: 1,
    },
    sort: {
      prompt: "Match each excited reaction to the time it belongs to, long ago or today.",
      pairs: [
        ["Excited when a letter finally comes after weeks", "Long ago"],
        ["Excited for a video call that starts right now", "Today"],
        ["Proud after scrubbing clothes on a washboard all morning", "Long ago"],
        ["Pushing one button and the washing machine does it", "Today"],
      ],
    },
    check: {
      prompt: "Long ago, a child saw a photo of themselves only once a year when a photographer came to town, and it felt very special. A child today takes a photo on a phone any time. Which card shows how the long-ago child felt about a photo?",
      choices: ["It was ordinary and happened all the time", "It was boring and quick", "It was rare and very special"],
      correct: 2,
    },
    reteach:
      "Let's be the long-ago child and the today child with our bodies. Stand up and pretend to bounce in a wagon for a long, long time. Bump, bump, bump, all day. How does your face look? Excited and a little tired. Now sit and pretend to ride in a car for a short trip. Zoom, done. How does your face look? Just normal. Same trip, two faces. Hold the long-ago card next to the excited face and the today card next to the normal face. Now you show me the face for waiting weeks for a letter.",
    transfer: {
      setting: "at the pretend bakery",
      prompt: "Long ago, families baked bread at home all morning, and a child then thought the smell meant a special day. Today bread comes from the store in a bag. Which card shows how a child today likely feels about bread appearing at the table?",
      choices: ["It is a rare, special treat they waited for all day", "It is normal, it is just there", "It took a whole morning of work"],
      correct: 1,
    },
    show: {
      prompt: "Listen: long ago, a child walked three miles to school every morning and thought it was simply how every day began. Today a child rides a bus for ten minutes. Match each thought to its time: the walk felt normal, the bus feels quick.",
      choices: ["Long ago: a normal long walk; today: a quick bus ride", "Long ago: a quick bus ride; today: a normal long walk", "Both children rode the same bus"],
      correct: 0,
      rubric: {
        what: "told or selected what a child long ago thought about a task and what a child today thinks of it, and matched then-and-now reaction cards to the right time",
        notYet: "Gives the same feeling for both times, or places reaction cards without connecting them to long ago or today.",
        partly: "Matches the reaction cards on their own and tells the long-ago child's feeling after the adult replays the story detail.",
        yes: "Tells both the long-ago feeling and today's feeling for the same task and matches every reaction card to its time without prompting.",
      },
    },
  },
  "c3.k2.d2.his.6": {
    materials: "two puppet tellers, the class pumpkin-day photo, and the same and different sorting cards",
    teach:
      "When two people tell about the same event, some parts match and some parts do not. Listen to Puppet Ana tell about our pumpkin day: We carved a big orange pumpkin, and it had a smiling face, and then we ate pumpkin seeds. Now listen to Puppet Ben: We carved a big orange pumpkin, it had a frowning face, and we ate pumpkin seeds. Both tellers said we carved a big orange pumpkin, so that detail matches. Ana said smiling and Ben said frowning, so the face is told differently. I listen for what is the same and what is different.",
    guided: {
      prompt: "Ana and Ben both told about pumpkin day. Which detail did BOTH tellers share?",
      choices: ["The pumpkin had a smiling face", "The pumpkin had a frowning face", "The pumpkin was big and orange"],
      correct: 2,
      hint: "Listen for the words you heard from Ana AND from Ben.",
    },
    practice: {
      prompt: "Listen to two tellings of our walk to the park. Puppet Ana: we saw a brown dog and fed three ducks. Puppet Ben: we saw a brown dog and fed five ducks. Which detail is told differently?",
      choices: ["The color of the dog", "How many ducks were fed", "Whether we went to the park"],
      correct: 1,
    },
    sort: {
      prompt: "Sort each detail from the pumpkin day tellings: did both tellers say it the same, or did they say it differently?",
      pairs: [
        ["We carved a pumpkin", "Both said the same"],
        ["We ate pumpkin seeds", "Both said the same"],
        ["Smiling face or frowning face", "Told differently"],
      ],
    },
    check: {
      prompt: "Two friends tell about the class birthday party. One says the cake was chocolate and we sang one song. The other says the cake was chocolate and we sang two songs. Which part matches in both tellings?",
      choices: ["The number of songs", "The color of the balloons", "The chocolate cake"],
      correct: 2,
    },
    reteach:
      "Let's listen to one detail at a time with two hands. I will say a detail from Ana's story, and you hold up a hand if Ben said it too. Big orange pumpkin: Ben said it, so two hands up, same. Smiling face: Ben said frowning, so one hand up, different. Pumpkin seeds: Ben said it, two hands up, same. Two hands means the same, one hand means different. Now you listen to the next pair of details and show me your hands.",
    transfer: {
      setting: "at the fire station visit",
      prompt: "Two children tell about our fire station visit. One says the truck was red and the firefighter let us hold the hose. The other says the truck was red and the firefighter let us wear the helmet. What is told differently?",
      choices: ["The color of the truck", "What the firefighter let us do", "Whether we visited the fire station"],
      correct: 1,
    },
    show: {
      prompt: "Listen to two tellings about our class planting day. Ana: we planted sunflower seeds in the big pot and it was sunny. Ben: we planted sunflower seeds in the big pot and it was cloudy. Point to one detail both said, then one detail they said differently.",
      choices: ["Same: sunny; different: the seeds", "Same: sunflower seeds in the big pot; different: sunny or cloudy", "Same: the weather; different: the pot"],
      correct: 1,
      rubric: {
        what: "pointed to or named one detail both tellers shared and one detail the two tellings said differently",
        notYet: "Retells one teller's story without comparing, or names a detail that neither teller said.",
        partly: "Finds the shared detail on their own and finds the different detail after the adult replays the two tellings side by side.",
        yes: "Names one shared detail and one different detail after hearing the two tellings once.",
      },
    },
  },
  "c3.k2.d2.his.9": {
    materials: "a basket of source cards (old photos, old objects, old letters and postcards) mixed with brand-new items, and three labeled sorting trays",
    teach:
      "Clues about the past come in three kinds. Look at this basket. Here is an old photo of a street with horses: it is a picture someone took long ago, so it goes in the photos tray. Here is a dented tin cup that a grandpa drank from: it is a real thing you can hold, so it goes in the objects tray. Here is a postcard with handwriting from long ago: someone wrote it, so it goes in the writings tray. Photos, objects, writings. But this shiny new toy from the store today is not a clue about the past; it teaches us about now, so it stays out of the trays.",
    guided: {
      prompt: "Here is a letter written in curly handwriting to Dear Grandmother, dated long ago. Which tray does it go in?",
      choices: ["The photos tray", "The objects tray", "The writings tray"],
      correct: 2,
      hint: "Did someone take this, hold this, or write this?",
    },
    practice: {
      prompt: "Here is a heavy iron key with rust on it that opened a schoolhouse door long ago. Which tray does it belong in?",
      choices: ["The objects tray", "The writings tray", "The photos tray"],
      correct: 0,
    },
    sort: {
      prompt: "Match each clue from the basket to its kind: photo, object, or writing.",
      pairs: [
        ["Black-and-white picture of a horse cart", "Photo"],
        ["Dented tin drinking cup", "Object"],
        ["Postcard with old handwriting", "Writing"],
        ["Wooden butter churn", "Object"],
      ],
    },
    check: {
      prompt: "Here are three items from the basket: an old brown photo of a farm, a brand-new plastic water bottle, and a faded hand-written recipe card. Which one does NOT teach us about the past?",
      choices: ["The old brown photo", "The brand-new plastic water bottle", "The faded recipe card"],
      correct: 1,
    },
    reteach:
      "Let's ask three questions for each clue, slowly. Pick up the tin cup. Can you hold it and turn it around? Yes, it is an object. Pick up the old photo. Is it a picture a camera took? Yes, it is a photo. Pick up the postcard. Is there handwriting on it? Yes, it is a writing. Hold, picture, handwriting: three questions, three trays. If something is shiny and new from the store, it is not an old clue, so put it back in the basket. Now you pick the next item and ask the three questions.",
    transfer: {
      setting: "at the school library",
      prompt: "In the library we find a very old book about our town with a date from long ago inside the cover, and next to it a new comic from this week. Which one is a clue about the past, and what kind is it?",
      choices: ["The new comic; it is a photo", "Both are the same kind of clue about the past", "The old town book; it is a writing"],
      correct: 2,
    },
    show: {
      prompt: "Sort this set of six items into the three trays and set aside anything that is not a clue about the past: an old photo, an old spoon, an old letter, a new toy car, a faded map, a worn leather boot.",
      choices: ["Everything in the objects tray", "New toy car in photos; everything else set aside", "Photo in photos; spoon and boot in objects; letter and map in writings; new toy car set aside"],
      correct: 2,
      rubric: {
        what: "sorted source cards into photos, objects and writings and picked out which items in a mixed set could teach about the past",
        notYet: "Places items in trays without looking at them, or keeps the new item with the old clues.",
        partly: "Sorts photos, objects and writings correctly and sets the new item aside after the adult asks if it is old or new.",
        yes: "Sorts every old clue into the right tray and sets the new item aside on their own.",
      },
    },
  },
  "c3.k2.d3.src.1": {
    materials: "the class question card (How did kids get to school long ago?), one old photo of children walking a dirt road beside a horse, and a short text read aloud",
    teach:
      "A primary source is a real clue from long ago, like a photo or a few words someone wrote back then. Our class question is: how did kids get to school long ago? Look at this old photo. I see children on a dirt road, some walking barefoot, one riding a horse, and no cars anywhere. That photo gives me one piece of information for our question: kids walked or rode horses to school. Now listen to a short text from long ago: My brother and I left before the sun came up and walked two miles to the schoolhouse. That text teaches me that the walk was long. I find the clue that helps answer our question.",
    guided: {
      prompt: "Our question is how kids got to school long ago. Look at the old photo of children on the dirt road. Which part of the photo helps answer our question?",
      choices: ["The color of the sky", "The children walking and one riding a horse", "The tall grass by the fence"],
      correct: 1,
      hint: "Our question is about getting to school. Find the children who are on their way.",
    },
    practice: {
      prompt: "Here is a short text I will read: Mama packed cornbread in a tin, and we ate it under the big oak at noon. Our new question is what did kids eat for lunch long ago. Which clue in the text helps?",
      choices: ["The big oak tree", "The cornbread in a tin", "Noon"],
      correct: 1,
    },
    sort: {
      prompt: "Match each source to the one thing it teaches about life long ago.",
      pairs: [
        ["Photo of children walking a dirt road to school", "Kids walked to school"],
        ["Text: Mama packed cornbread in a tin", "Kids ate cornbread for lunch"],
        ["Old oil lamp from a kitchen", "Homes had no electric lights"],
      ],
    },
    check: {
      prompt: "Our class question is where did kids play long ago. Here is an old photo of children rolling a hoop with a stick in a dusty yard beside a barn. What does the photo teach us?",
      choices: ["Kids played in a yard by the barn with a hoop and stick", "Kids had a trampoline", "Kids played video games in the barn"],
      correct: 0,
    },
    reteach:
      "Let's hold the question card in one hand and the photo in the other. I read the question: how did kids get to school? Now we hunt in the photo for school and for getting there. Put your finger on a child. What is the child doing? Walking. Put your finger on another one. Riding a horse. Those are the answers hiding in the photo. The sky and the grass are in the photo too, but they do not answer our question, so we leave them alone. Now you put your finger on one clue that answers the question.",
    transfer: {
      setting: "with an old object",
      prompt: "Our question is how families kept food cold long ago. Here is an old wooden icebox with a door and a shelf where a big block of ice sat. What does this object teach us?",
      choices: ["Families had an electric freezer", "Families did not eat cold food", "Families kept food cold with a block of ice in a wooden box"],
      correct: 2,
    },
    show: {
      prompt: "Our class question is what did a classroom look like long ago. Look at this old photo: a wood stove in the corner, long benches, and a chalkboard on the wall. Tap one thing the photo teaches about classrooms long ago.",
      choices: ["Classrooms had computers on every desk", "Classrooms had a wood stove and long benches", "Classrooms had a swimming pool"],
      correct: 1,
      rubric: {
        what: "found one piece of information in a photo or short text that helps answer the class question and told one thing the source teaches about life long ago",
        notYet: "Names something in the source that does not relate to the question, or describes the source without saying what it teaches.",
        partly: "Points to the relevant detail after the adult restates the class question and tells what it teaches with a sentence starter.",
        yes: "Finds the detail that answers the class question and states what it teaches about long ago without a restated question.",
      },
    },
  },
  "c3.k2.d3.src.1.pick-the-source": {
    materials: "the class topic card (games kids played long ago), a grandparent's old photo of children playing marbles, a new cereal box, and the what-is-it and who-made-it cards",
    teach:
      "Before we use a source, we find out what it is and where it came from, and then we ask: is it about our topic? Our class topic is games kids played long ago. Here are two sources. This one is an old photo that Jamal's grandpa gave us; it shows children kneeling in the dirt shooting marbles. This one is a cereal box from the store this week with a cartoon on it. The photo is about kids playing a game long ago, so it fits our topic. The cereal box is about breakfast today, so it does not. The photo helps because it is an old photo made by a grandpa who was there.",
    guided: {
      prompt: "Our topic is games kids played long ago. Which source could help us: Grandpa's old photo of children shooting marbles, or this week's cereal box?",
      choices: ["The cereal box from this week", "Grandpa's old photo of children with marbles", "Neither one is about games"],
      correct: 1,
      hint: "Which one shows kids playing a game a long time ago?",
    },
    practice: {
      prompt: "New topic: what did our town's market look like long ago. Source one is a postcard of the old market square that Lena's great-aunt mailed long ago. Source two is a drawing of a spaceship a child made yesterday. Which source fits our topic?",
      choices: ["The spaceship drawing from yesterday", "Both fit the same", "The great-aunt's old postcard of the market square"],
      correct: 2,
    },
    sort: {
      prompt: "Match each source to what kind of source it is and who made it.",
      pairs: [
        ["Old photo of children shooting marbles", "A photo taken by Grandpa long ago"],
        ["Postcard of the market square", "A card written by a great-aunt long ago"],
        ["Worn wooden jump rope handles", "An object a grandma played with"],
      ],
    },
    check: {
      prompt: "Our topic is how kids dressed for school long ago. Here is an old class photo given by a neighbor, and here is a toy catalog from this month. Which one helps, and why?",
      choices: ["The toy catalog, because it has pictures", "Both, because they are both paper", "The old class photo, because it is a photo from long ago showing children in school clothes"],
      correct: 2,
    },
    reteach:
      "Let's learn about each source first, then choose. Hold the photo. What is it? A photo. Who made it? Jamal's grandpa, a long time ago. What is in it? Kids playing marbles. Now hold the cereal box. What is it? A box. Who made it? A company, this week. What is on it? A cartoon about breakfast. Now the topic: games long ago. Which one shows a game from long ago? The photo. Now you hold both and point to the one about our topic.",
    transfer: {
      setting: "with a visitor's bag",
      prompt: "A visitor brings two things: a tin whistle her grandfather played as a boy, and a brand-new phone charger. Our topic is music kids made long ago. Which source should we pick, and what kind is it?",
      choices: ["The phone charger; it is a photo", "The tin whistle; it is an old object a grandfather played", "Neither; music is not a topic"],
      correct: 1,
    },
    show: {
      prompt: "Our topic is pets families had long ago. Here is an old letter from a great-grandmother about her goat named Daisy, and a sticker of a cartoon cat from today's sticker sheet. Tap the source that fits, then tell what kind it is or who made it.",
      choices: ["The cartoon cat sticker; it was made today", "The great-grandmother's letter; it is a writing she made long ago about her goat", "Both fit the same because both have animals"],
      correct: 1,
      rubric: {
        what: "chose between two offered sources the one about the class topic after hearing what each is, and told why it fits by naming its kind or who made it",
        notYet: "Picks the newer or brighter source without reference to the topic, and does not say what kind of source it is.",
        partly: "Picks the fitting source on their own and names its kind or maker after the adult asks what it is or who gave it.",
        yes: "Picks the fitting source and says what kind it is or who made it, with no follow-up question from the adult.",
      },
    },
  },
  "c3.k2.d3.src.2": {
    materials: "the really-happened board, the someone's-feeling board, and the statement cards about dogs, rain, and our class",
    teach:
      "Some sentences tell what really happened or what is really true. Other sentences tell what someone likes or thinks. Listen: dogs bark. That is something that really happens; we can hear it. Listen: dogs are the best pet. That is a feeling; someone else might think cats are the best. The first card goes on the really-happened board, and the second card goes on the someone's-feeling board. Words like best, favorite, boring, and yummy are little flags that a sentence is a feeling. When I hear a sentence, I ask: could everyone check it, or is it just what one person thinks?",
    guided: {
      prompt: "Listen to this sentence: it rained at recess today and the slide was wet. Which board does this card go on?",
      choices: ["The really-happened board", "The someone's-feeling board", "It goes on neither board"],
      correct: 0,
      hint: "Could everyone go outside and check if the slide is wet?",
    },
    practice: {
      prompt: "Listen: rainy days are the most boring days ever. Which board does this card belong on?",
      choices: ["The really-happened board", "Both boards at once", "The someone's-feeling board"],
      correct: 2,
    },
    sort: {
      prompt: "Sort each sentence I read onto the really-happened board or the someone's-feeling board.",
      pairs: [
        ["Our class has twenty children", "Really happened"],
        ["Pizza is the yummiest lunch", "Someone's feeling"],
        ["Dogs have four legs", "Really happened"],
        ["Blue is the prettiest color", "Someone's feeling"],
      ],
    },
    check: {
      prompt: "Listen to two sentences about our class fish: the fish is orange, and the fish is the cutest animal in the whole school. Which sentence is a feeling?",
      choices: ["The fish is orange", "The fish is the cutest animal in the whole school", "Neither one is a feeling"],
      correct: 1,
    },
    reteach:
      "Let's use a checking test with our hands. I say a sentence. If we could all go look and see it, hold up your checking hand and say we can check. Dogs bark. Can we listen and check? Yes. Really happened board. Dogs are the best pet. Can we go check that? No, your friend might pick a cat; it is what one person thinks. Feeling board. Listen for flag words too: best, favorite, boring, yummy. Now you listen to this one and show me your checking hand or not: the sky is blue today.",
    transfer: {
      setting: "at the pretend restaurant",
      prompt: "At the pretend restaurant a customer says two things: the soup is hot, and this is the best soup in the world. Which sentence is a fact that really is true, and which is an opinion?",
      choices: ["Best soup in the world is the fact; hot soup is the opinion", "Both are opinions", "Hot soup is the fact; best soup in the world is the opinion"],
      correct: 2,
    },
    show: {
      prompt: "I will read four sentence cards about our playground. Sort each one: really happened or someone's feeling. The slide is red. The swings are the most fun. There are two swings. Recess is too short.",
      choices: ["All four really happened", "Red slide and two swings really happened; most fun and too short are feelings", "Red slide and two swings are feelings; most fun and too short really happened"],
      correct: 1,
      rubric: {
        what: "sorted statements read aloud into really-happened and someone's-feeling boards and marked fact or opinion for sentences about a familiar topic",
        notYet: "Places sentence cards on the boards without a pattern, or calls every sentence really happened.",
        partly: "Sorts the plain facts correctly and places the feeling sentences after the adult points out the flag word.",
        yes: "Sorts all the sentences onto the right boards and can point out the flag word in a feeling sentence without help.",
      },
    },
  },
  "c3.k2.d4.act.6": {
    materials: "problem picture cards (litter on the playground, trash in the ocean, a bare hill with no trees, a hungry family) and helper picture cards (cleanup crew, cleanup boat, tree planters, food bank volunteers)",
    teach:
      "Some problems are small and close, and some are big and far away, and people are working on all of them. Look at this problem card: candy wrappers and bottles all over the playground. Now look at this helper card: a cleanup crew with gloves and bags picking everything up. The helpers go with the problem. Here is a bigger problem, bigger than our whole school: trash floating in the ocean where fish and turtles swim. And here are helpers for that: people on a special boat scooping trash out of the water. For every problem, I look for the people who are working to fix it.",
    guided: {
      prompt: "Here is the problem card with wrappers and bottles all over the playground. Which helper card goes with it?",
      choices: ["People on a boat scooping trash from the sea", "A cleanup crew with gloves and bags on the playground", "People planting trees on a hill"],
      correct: 1,
      hint: "Where is the trash in the problem card? Find the helpers in that same place.",
    },
    practice: {
      prompt: "Here is a problem card showing a bare brown hill where all the trees were cut down. Which helpers are working on this problem?",
      choices: ["People planting rows of tiny new trees", "People scooping trash from the sea", "People handing out food at a food bank"],
      correct: 0,
    },
    sort: {
      prompt: "Match each problem to the helpers who are working to fix it.",
      pairs: [
        ["Litter all over the playground", "Cleanup crew with bags"],
        ["Trash floating in the ocean", "Cleanup boat crew"],
        ["Bare hill with no trees", "Tree planters"],
        ["Family with no food at home", "Food bank volunteers"],
      ],
    },
    check: {
      prompt: "Which problem card shows something bigger than our school, and who is one kind of helper working on it?",
      choices: ["A broken crayon in our bin; the art teacher", "A spilled cup at snack; a classmate with a towel", "Trash in the ocean; people on a cleanup boat"],
      correct: 2,
    },
    reteach:
      "Let's look at the problem first and the helpers second, one card at a time. Hold the playground litter card. Say the problem out loud: trash on the ground. Now look through the helper cards and find people picking up trash from the ground. There they are, the cleanup crew. Place them side by side. Hold the ocean trash card. Say the problem: trash in the water. Find helpers in the water. The boat crew. Side by side. Now you hold the bare hill card and find its helpers.",
    transfer: {
      setting: "on our neighborhood walk",
      prompt: "On a pretend walk around the neighborhood we see a problem: a crosswalk where cars go too fast. Which helpers might be working on it?",
      choices: ["Lifeguards at a pool", "A crossing guard and town workers putting up a slow sign", "Bakers making bread"],
      correct: 1,
    },
    show: {
      prompt: "Pick one problem card that is bigger than our school and match it to the helpers working on it. Then match the playground litter card to its helpers.",
      choices: ["Ocean trash with the cleanup boat; playground litter with the cleanup crew", "Ocean trash with the tree planters; playground litter with the food bank", "Playground litter with the cleanup boat; ocean trash with the crossing guard"],
      correct: 0,
      rubric: {
        what: "matched problem pictures to pictures of people working on them and named one problem bigger than their school with one kind of helper working on it",
        notYet: "Pairs problem and helper cards without a connection, or names only problems inside the classroom.",
        partly: "Matches the problem and helper pairs on their own and names a bigger problem after the adult shows the ocean and hill cards again.",
        yes: "Matches every problem to its helpers and names a problem bigger than the school with its helpers, unprompted.",
      },
    },
  },
  "c3.k2.d4.act.7": {
    materials: "the class problem card (paper towels on the bathroom floor), kid-sized action cards (poster, letter, cleanup, sharing), and extra problem cards",
    teach:
      "When our class finds a problem, we can pick a way kids can help. Our class found a problem: paper towels keep ending up on the bathroom floor. What could kids do? We could make a poster with a picture of a towel going into the bin and hang it by the sink. We could write a letter to the custodian asking for a bigger bin. We could do a cleanup and pick up the towels together. Those are kid-sized actions: things children can really do. Flying to the moon to fix it is not kid-sized. I match the problem to an action that kids can do and that fits the problem.",
    guided: {
      prompt: "Our problem is paper towels on the bathroom floor. Which action card shows something kids in our class could really do about it?",
      choices: ["Build a brand-new bathroom", "Buy a new school", "Make a poster showing towels going into the bin"],
      correct: 2,
      hint: "Which one could you do with crayons and paper right here in our room?",
    },
    practice: {
      prompt: "The class found another problem: the birds outside our window have nothing to eat in winter. Which kid-sized action fits this problem?",
      choices: ["Write a letter to the mayor about traffic", "Paint the whole school blue", "Make a bird feeder from a pinecone and seeds"],
      correct: 2,
    },
    sort: {
      prompt: "Match each problem our class found to a kid-sized action that fits it.",
      pairs: [
        ["Paper towels on the bathroom floor", "Poster by the sink"],
        ["Litter around the playground bench", "Class cleanup with gloves"],
        ["The library needs more picture books", "Letter asking families to donate books"],
        ["A new child feels lonely at recess", "Invite them to play"],
      ],
    },
    check: {
      prompt: "The class noticed the hallway lights are left on in empty rooms. Which action card fits this problem and is something kids can do?",
      choices: ["Dig a new well for the school", "A poster by the switch that says lights off with a picture", "Drive a bus to the power plant"],
      correct: 1,
    },
    reteach:
      "Let's ask two questions about each action card: does it fit the problem, and can kids do it? Hold the poster card next to the towels problem. Does a poster about the bin fit the towel problem? Yes. Can kids draw a poster? Yes, two yeses, so it stays. Hold the build-a-new-bathroom card. Does it fit? Maybe. Can kids build a bathroom? No, so it goes away. Two yeses means a kid-sized action. Now you hold the cleanup card and ask the two questions.",
    transfer: {
      setting: "at the neighborhood park",
      prompt: "The class found that the little free pantry box at the park is empty. Which action could our class really do to help?",
      choices: ["Each family brings one can of food to fill the box", "Buy a grocery store for the park", "Move the park to a new town"],
      correct: 0,
    },
    show: {
      prompt: "The class found that the recycling bin is always full of lunch wrappers that do not belong. Tap one action kids could take, then match two more problem cards to their actions.",
      choices: ["Build a recycling factory; litter to a letter to the moon; lonely child to a poster about lights", "Nothing fits; kids cannot help", "A sorting poster above the bin; litter to cleanup; lonely child to invite to play"],
      correct: 2,
      rubric: {
        what: "selected or proposed one kid-sized action for a class-identified problem and matched problem cards to action cards that fit them",
        notYet: "Picks actions that do not fit the problem or that children could not carry out, such as building a new room.",
        partly: "Matches the problem and action cards on their own and proposes an action for the new problem after the adult asks what kids could make or do.",
        yes: "Proposes or picks a fitting kid-sized action for the new problem and matches every problem card to its action without help.",
      },
    },
  },
  "c3.k2.d4.act.8": {
    materials: "three action option cards on the easel, thumbs-up and thumbs-down paddles, a voting jar with one sticker per child, and the decision card",
    teach:
      "When a class picks one action together, we do it in steps. First we listen while each option is shown: option one, make a poster; option two, do a cleanup; option three, write a letter. Then everyone shows agree or disagree for each option with a thumbs-up or thumbs-down paddle, and we listen to why. Then everyone casts one vote by putting one sticker under the option they choose. We count the stickers, and the option with the most is what the class decided. Listening, showing agree or disagree, and voting are the steps that help a whole class agree.",
    guided: {
      prompt: "The teacher is showing the three option cards. It is the listening step. What do we do right now?",
      choices: ["Put our sticker on an option right away", "Look at each card or listen to what it is", "Shout our favorite option"],
      correct: 1,
      hint: "Before we choose, we need to know what the choices are. What should we do with our eyes or ears?",
    },
    practice: {
      prompt: "Now we hold up our paddles. The teacher says, show me if you agree with the cleanup option. What do you do?",
      choices: ["Put all the stickers in the jar", "Hold up thumbs-up if you agree or thumbs-down if you do not", "Take the option card off the easel"],
      correct: 1,
    },
    sort: {
      prompt: "Match each step of the class decision to what we do in that step.",
      pairs: [
        ["Listening step", "Look at or hear each option"],
        ["Agree or disagree step", "Hold up thumbs-up or thumbs-down"],
        ["Voting step", "Put one sticker under your choice"],
        ["Deciding step", "Count stickers and name the winner"],
      ],
    },
    check: {
      prompt: "After voting, the poster card has nine stickers, the cleanup has six, and the letter has four. What did the class decide to do?",
      choices: ["Write the letter", "Make the poster", "Do all three at once"],
      correct: 1,
    },
    reteach:
      "Let's walk through the steps with our bodies, one step at a time. Step one, listening: look at the card or listen to my voice while I say what the option is. Step two, agree or disagree: I hold up the paddle and you turn yours thumbs-up or thumbs-down, and I say one reason. Step three, voting: you hold one sticker, walk to the easel, and put it under one card. Step four, deciding: we count together and point to the card with the most. Now you show me the paddle step for the cleanup option.",
    transfer: {
      setting: "choosing the class pet name",
      prompt: "The class is choosing a name for the class fish using the same steps. Everyone listened to three names and voted with stickers. Which step helped the class agree on one name?",
      choices: ["Everyone shouting names at once", "The first child picking for everyone", "Each child putting one sticker under one name and counting them"],
      correct: 2,
    },
    show: {
      prompt: "The class just finished listening, showing thumbs, and voting with stickers. Point to the card the class decided on, and tap one step that helped the class agree.",
      choices: ["The card with the most stickers; counting everyone's one vote helped us agree", "The card with the fewest stickers; shouting helped us agree", "Any card; the steps did not matter"],
      correct: 0,
      rubric: {
        what: "took part in each step of a class decision (listening, showing agree or disagree, casting a vote) and pointed to or stated what the class decided and one step that helped",
        notYet: "Takes part in only one step, or cannot show which option the class chose after the count.",
        partly: "Joins every step with reminders and points to the decided option after the adult recounts the stickers aloud.",
        yes: "Listens, shows agree or disagree, casts one vote, and points to what the class decided and names a step that helped, without reminders.",
      },
    },
  },
  "c3.k2.d4.com.1": {
    materials: "the class question card (How did kids get to school long ago?), claim cards, reason cards, and drawing paper",
    teach:
      "After we look at our clues, we make a claim and give a reason. A claim is our answer to the class question. Our question was: how did kids get to school long ago? Our claim: kids long ago walked to school. Our reason: because in the old photo, the children are on a dirt road on foot and there is no bus. Claim and reason go together, like a sentence with a because in the middle. I can draw my claim, children walking, and next to it draw my reason, the dirt road with no bus. When I share what I learned, I always say or show my claim and one reason with it.",
    guided: {
      prompt: "Our claim is kids long ago walked to school. Which reason card goes with this claim?",
      choices: ["The old photo shows a red barn", "I like walking", "The old photo shows children walking on a dirt road with no bus"],
      correct: 2,
      hint: "A reason is a clue from our source that shows the claim is true. Which card is a clue from the photo?",
    },
    practice: {
      prompt: "New class question: what did kids eat at school long ago? We found a text that said Mama packed cornbread in a tin. Which claim with a reason matches?",
      choices: ["Kids ate pizza, because pizza is tasty", "Kids ate cornbread, because the text says Mama packed cornbread in a tin", "Kids did not eat lunch, because the photo was black and white"],
      correct: 1,
    },
    sort: {
      prompt: "Match each reason card to the claim it supports.",
      pairs: [
        ["The photo shows children walking on a dirt road", "Kids long ago walked to school"],
        ["The text says Mama packed cornbread", "Kids long ago ate cornbread for lunch"],
        ["The old photo shows slates and chalk", "Kids long ago wrote on slates"],
      ],
    },
    check: {
      prompt: "A friend says, my claim is that classrooms long ago had a wood stove. Which reason card supports that claim?",
      choices: ["Because my house has a fireplace", "Because the old classroom photo shows a stove in the corner", "Because stoves are warm"],
      correct: 1,
    },
    reteach:
      "Let's build the claim and reason with two hands. Left hand holds the claim card: kids walked to school. Right hand holds the photo. I say the claim, then I say because, then I point to the clue in the photo: children on the road on foot. Claim, because, clue. Now we draw it: on the left side of the paper, draw children walking. On the right side, draw the dirt road and leave out the bus, because there was no bus. Now you say the claim and point to the clue in the photo.",
    transfer: {
      setting: "at sharing circle",
      prompt: "At sharing circle you show your drawing about the class pet from last year, a rabbit. Your claim is the class had a rabbit. Which reason could you give?",
      choices: ["Because last year's class photo shows a rabbit in a cage by the window", "Because rabbits are soft", "Because I want a rabbit"],
      correct: 0,
    },
    show: {
      prompt: "Our class question was how did families light their homes long ago. We found an old photo of a family around a candle. Tap the claim with a reason that fits.",
      choices: ["Families used lamps with switches, because switches are easy", "Families had no light, because it was long ago", "Families used candles for light, because the old photo shows a candle on the table"],
      correct: 2,
      rubric: {
        what: "stated or selected a claim about the class question and gave one reason with it, and paired reason cards with the claims they support",
        notYet: "States a claim with no reason, or gives a reason that is a personal like rather than a clue from a source.",
        partly: "Pairs reason cards with claims on their own and gives a reason for their own claim after the adult says because and points to the source.",
        yes: "States a claim and a reason drawn from a source, and pairs reason cards with their claims, without the adult supplying because.",
      },
    },
  },
  "c3.k2.d4.com.2": {
    materials: "four picture cards for the class snack survey (asking, tallying, counting, the chart) plus one card that does not belong, and the first-next-last strip",
    teach:
      "When we explain what we found out, we tell the steps in order. Our class wanted to know which snack most children like. Here is how we found out, in order. First, we asked every child to pick apple, crackers, or cheese. Next, we made a tally mark for each answer. Then, we counted the marks. Last, we made a chart and saw that apples had the most. I lay the picture cards on the strip: first, next, then, last. Here is a card with a fire truck. That was not part of finding out about snacks, so I set it aside. Steps in order, and only the steps that belong.",
    guided: {
      prompt: "Here are the snack survey cards. Which card goes in the FIRST spot on the strip?",
      choices: ["Making the chart", "Asking each child to pick a snack", "Counting the tally marks"],
      correct: 1,
      hint: "What did we have to do before we could make any tally marks?",
    },
    practice: {
      prompt: "Here are the cards for how we found out which bird visits our feeder most: we watched the feeder, drew a mark each time a bird came, counted the marks, and put a star on the sparrow. Which card goes LAST?",
      choices: ["Watching the feeder", "Drawing a mark for each bird", "Putting the star on the sparrow"],
      correct: 2,
    },
    sort: {
      prompt: "Match each snack survey step to its place on the strip.",
      pairs: [
        ["Asking every child to pick a snack", "First"],
        ["Making a tally mark for each answer", "Next"],
        ["Counting the marks", "Then"],
        ["Making the chart with apples on top", "Last"],
      ],
    },
    check: {
      prompt: "Here are five cards for explaining how we found the class's favorite snack: asking, tallying, counting, making the chart, and a fire truck. Which card does NOT belong in the explanation?",
      choices: ["The tally marks", "The fire truck", "The chart"],
      correct: 1,
    },
    reteach:
      "Let's act out the steps with our hands before we lay the cards down. Pretend to ask a friend, apple or crackers? That is first, so put the asking card at the start. Pretend to draw a tally mark in the air. That is next, so the tally card goes second. Pretend to count on your fingers. Then, third card. Pretend to hold up a big chart. Last, fourth card. Now pick up the fire truck card. Did we do anything with a fire truck to learn about snacks? No, so it goes off the strip. Now you place the counting card.",
    transfer: {
      setting: "in the garden",
      prompt: "In the garden we found out that bean seeds sprout faster than pea seeds. The cards show planting both seeds, watering, watching each day, and seeing beans sprout first, plus a card of a bicycle. Put them in order and set one aside. Which is right?",
      choices: ["Plant, water, watch, beans sprout first; bicycle set aside", "Beans sprout first, plant, bicycle, water; watch set aside", "Bicycle, plant, water, watch; beans sprout set aside"],
      correct: 0,
    },
    show: {
      prompt: "Use the cards to explain how our class found out which snack is the favorite, from first to last, and set aside the card that does not belong.",
      choices: ["Chart, count, tally, ask; fire truck first", "Fire truck, ask, chart, tally; count set aside", "Ask, tally, count, chart; fire truck set aside"],
      correct: 2,
      rubric: {
        what: "used pictures or words to explain a class finding with the steps in correct first-next-last order and set aside a card that does not belong",
        notYet: "Lays the cards in any order and keeps the card that does not belong on the strip.",
        partly: "Puts first and last in place on their own and orders the middle steps after the adult asks what came next; sets the extra card aside when asked whether it belongs.",
        yes: "Orders all the steps correctly and removes the card that does not belong without being asked.",
      },
    },
  },
  "c3.k2.d4.com.3": {
    materials: "the class claim and reason cards, poster paper and crayons, a one-picture slide on the tablet, and an AAC or picture-talk board",
    teach:
      "When our class has an answer, we share it with others in a way we choose. Our claim is kids long ago walked to school, and our reason is the old photo shows them on a dirt road with no bus. I could draw a poster: children walking on top, and the dirt road with no bus below. I could tell it out loud or press the sentence on my talking board: kids walked to school because there was no bus. I could put one picture on a slide and say it. Whichever way I pick, my answer has two parts, the claim and the reason, and I can point to the part that shows the reason.",
    guided: {
      prompt: "Here is a poster a classmate drew: children walking at the top, and a dirt road with no bus at the bottom. Which part shows the REASON?",
      choices: ["The children walking at the top", "The dirt road with no bus at the bottom", "The name written in the corner"],
      correct: 1,
      hint: "The reason is the clue from the photo. Which part of the poster shows what we saw in the photo?",
    },
    practice: {
      prompt: "You want to share our claim that classrooms long ago had a wood stove. Which choice shows the claim AND the reason?",
      choices: ["A drawing of our playground", "A drawing of a classroom with a stove, and a drawing of the old photo with the stove in the corner", "A drawing of a stove with no claim"],
      correct: 1,
    },
    sort: {
      prompt: "Match each way of sharing to what it looks like when the class answer is shared.",
      pairs: [
        ["Poster", "A drawing of the claim with the reason drawn below it"],
        ["Talking or AAC board", "Saying the claim and because the reason out loud"],
        ["Slide", "One picture on the screen with the claim said aloud"],
      ],
    },
    check: {
      prompt: "A friend shows a slide with one picture of children on a dirt road and says, kids walked to school because there was no bus. Where is the reason in what the friend shared?",
      choices: ["In the words after because and the picture of the road with no bus", "In the color of the slide", "There is no reason"],
      correct: 0,
    },
    reteach:
      "Let's make the poster in two boxes so the two parts are easy to see. Fold the paper in half. On the top box, draw the claim: children walking to school. Tap it and say claim. On the bottom box, draw the reason: the dirt road from the photo, and no bus. Tap it and say reason. Now when someone asks where your reason is, you tap the bottom box. If you want to say it instead, press claim, then because, then reason on the talking board. Now you tap the box that shows the reason.",
    transfer: {
      setting: "at the family visit",
      prompt: "Families are visiting. You show your poster about kids walking to school long ago. A grown-up asks, how do you know? Which part of your poster do you point to?",
      choices: ["Your name at the top", "The empty back of the paper", "The part with the dirt road and no bus from the old photo"],
      correct: 2,
    },
    show: {
      prompt: "Pick your way to share: poster, talking, or slide. Share the class claim and one reason, then point to the part that shows the reason.",
      choices: ["Share only the claim and point to your name", "Share the claim with a because reason and point to the reason part", "Point to the reason but give no claim"],
      correct: 1,
      rubric: {
        what: "presented the class claim and one reason in a chosen format (drawing, spoken or AAC-voiced sentence, or simple slide) and pointed to the part that shows the reason",
        notYet: "Shares a drawing or sentence with no claim or no reason, or cannot show which part is the reason.",
        partly: "Shares the claim on their own and adds the reason or points to it after the adult asks how do you know.",
        yes: "Shares both the claim and a reason in their chosen format and points to the reason part without being asked how they know.",
      },
    },
  },
  "c3.k2.d4.com.4": {
    materials: "two classmate posters with claims about long ago, the question cards (how do you know, what did you see, which clue), and each child's own poster",
    teach:
      "When a classmate shares an idea, we can ask a question about it, and when someone asks about our idea, we answer by showing our clue. Listen: Priya shares her poster and says, kids long ago rode horses to school. A good question to ask her is, how do you know? Priya answers by pointing to the old photo on her poster where a child sits on a horse. Now it is my turn. I share my claim, kids wrote on slates. Priya asks me, how do you know? I point to the slate in my photo and say, because the photo shows a slate. Ask with words, signs, or the talking board; answer by pointing to the evidence.",
    guided: {
      prompt: "Priya just said, kids long ago rode horses to school. Which question card could you ask her about her idea?",
      choices: ["How do you know?", "What is your favorite color?", "Can I go to the water fountain?"],
      correct: 0,
      hint: "A question about her idea asks for her clue. Which card asks for the clue?",
    },
    practice: {
      prompt: "Now Omar shares, families long ago used candles for light. Which question asks about his claim?",
      choices: ["Did you eat breakfast?", "Which clue in your photo shows the candle?", "Is it almost recess?"],
      correct: 1,
    },
    sort: {
      prompt: "Match each question a classmate asks to the way you could answer about your own claim.",
      pairs: [
        ["How do you know?", "Point to the clue in your photo"],
        ["What did you see?", "Say the thing in the photo that shows your claim"],
        ["Which clue is your reason?", "Tap the reason part of your poster"],
      ],
    },
    check: {
      prompt: "Your claim is kids wrote on slates long ago, and a friend asks, how do you know? What do you do?",
      choices: ["Say I do not know and sit down", "Ask the friend what they ate for lunch", "Point to the slate in the old photo on your poster"],
      correct: 2,
    },
    reteach:
      "Let's practice the question and the answer with a puppet first. The puppet shares, kids long ago walked to school. I press the how-do-you-know card on the board. The puppet points to the children on the road in the photo. Question, then point. Now switch: you hold your poster and say or press your claim. I ask, how do you know? You put your finger right on the clue in your picture. That finger on the clue is the whole answer. Now you ask the puppet the question with your card or your words.",
    transfer: {
      setting: "with a visiting class",
      prompt: "A visiting first grader shows a poster claiming that people long ago washed clothes by hand. Which question could you ask, and what should the first grader do to answer?",
      choices: ["Ask what is for lunch; they point to the cafeteria", "Ask how do you know; they point to the washboard in their photo", "Ask nothing; they roll up the poster"],
      correct: 1,
    },
    show: {
      prompt: "A classmate shares a claim about long ago. Ask one question about it with words, a sign, or your board. Then, when the classmate asks about your claim, answer by pointing to your clue or saying your reason.",
      choices: ["Ask how do you know, then point to the clue on your own poster when asked", "Ask about recess, then point to your name", "Say nothing, then hide your poster"],
      correct: 0,
      rubric: {
        what: "asked or selected one question about a peer's claim and answered a question about their own claim by pointing to evidence or restating the reason",
        notYet: "Comments on the peer's poster without a question, or answers a question about their own claim by shrugging or changing the subject.",
        partly: "Asks a fitting question after the adult offers the question cards and points to their own clue when the adult says show us.",
        yes: "Asks a question about the peer's claim and points to their own evidence or restates their reason when asked, without the adult offering cards.",
      },
    },
  },
  "c3.k2.d4.com.5": {
    materials: "a classmate's picture sequence with one step missing, each child's own picture sequence from the snack survey, and the question cards (what happened next, what did you do before, which step is missing)",
    teach:
      "When a friend explains how something happened step by step, we can ask about a step that is missing or confusing, and we can answer questions about our own steps using our pictures. Listen: Dev shows his cards about the bean plant: first he planted the seed, and last the plant was tall. But what happened in the middle? I ask, what did you do after planting? Dev points to his watering picture and says, I watered it every day. When someone asks me, what happened next after you asked everyone about snacks, I slide my finger to my next picture, the tally marks, and say, we made tally marks. Ask about the gap; answer with the picture.",
    guided: {
      prompt: "Dev's bean cards go from planting the seed straight to a tall plant. Which question card asks about the missing step?",
      choices: ["What is your favorite vegetable?", "Where is your lunchbox?", "What happened between planting and the tall plant?"],
      correct: 2,
      hint: "Something is missing in the middle. Which question asks about the middle?",
    },
    practice: {
      prompt: "Maya explains how the class made bread: first we mixed the flour, then we ate the warm bread. She skipped a step. Which question could you ask?",
      choices: ["Do you like butter?", "Is bread a fruit?", "What did you do after mixing and before eating?"],
      correct: 2,
    },
    sort: {
      prompt: "Match each question about an explanation to how you answer it with your own picture cards.",
      pairs: [
        ["What happened next?", "Slide your finger to the next picture"],
        ["What did you do before that?", "Slide your finger back one picture"],
        ["Which step is missing?", "Add the picture that fits the gap"],
      ],
    },
    check: {
      prompt: "Your snack survey pictures are: asking, tally marks, counting, chart. A friend asks, what happened next after you made the tally marks? Which picture do you point to?",
      choices: ["Asking each child", "Counting the marks", "Making the chart"],
      correct: 1,
    },
    reteach:
      "Let's walk our fingers along the picture strip. Put your finger on the first picture of your snack survey: asking. I ask, what happened next? Walk your finger one step to the right: tally marks. Say it. I ask again, what happened next? Walk one more step: counting. Now look at Dev's strip: seed, then a gap, then a tall plant. Put your finger in the gap. That empty spot is where we ask, what happened here? Now you ask Dev about the gap with your card or your words.",
    transfer: {
      setting: "at the block center",
      prompt: "At the block center a friend explains how the tower fell: first we built it tall, last it crashed. Which question asks about the confusing or missing part?",
      choices: ["What happened right before it crashed?", "What color are the blocks?", "Can I have a turn with the trucks?"],
      correct: 0,
    },
    show: {
      prompt: "Listen to a classmate's explanation with a skipped step and ask one question about it. Then, using your own picture sequence, answer when I ask what happened next after your first picture.",
      choices: ["Ask about snack time, then point to your last picture", "Say nothing, then flip your pictures face down", "Ask about the missing step, then point to your second picture and say what it shows"],
      correct: 2,
      rubric: {
        what: "asked or selected a question about a missing or confusing step in a peer's explanation and answered a what-happened-next question using their own picture sequence",
        notYet: "Listens to the peer without asking about the gap and points to a random picture when asked what happened next.",
        partly: "Asks about the missing step after the adult points to the gap and finds the next picture after the adult touches the first one.",
        yes: "Asks about the missing step on their own and moves straight to the correct next picture when asked what happened next.",
      },
    },
  },
};
