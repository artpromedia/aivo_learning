/**
 * K lesson sources — geography (k12w2-geography-k-8, Atlas).
 * Authored per skill against the catalogue evidence statements; see README.md.
 */
export const lessons = {
  "aivo.geography.k.build-room-model": {
    materials: "a shoebox model of our room with a door marker and a window marker, plus three small furniture pieces: the rug, the bookshelf and the teacher's table",
    teach:
      "A model is a tiny copy of a real place, seen from above like a bird flying over it. Look at this shoebox. The blue tape is our door, and the yellow square is our window. Now look at our real room: the rug is right in front of the door, the bookshelf is under the window, and the teacher's table is in the corner far from the door. So I pick up the little rug and set it in front of the blue tape door. I pick up the little bookshelf and set it against the yellow window. Each piece goes where the real one is, next to the same door or wall.",
    guided: {
      prompt: "Look at our real room. The bookshelf stands right under the window. Where does the tiny bookshelf go in the shoebox?",
      choices: ["In the middle of the floor, away from every wall", "Against the yellow window square", "On top of the blue tape door"],
      correct: 1,
      hint: "Find the yellow window in the box first. The real shelf touches the real window wall.",
    },
    practice: {
      prompt: "Now look at where our rug lies: right in front of the door, so we step on it when we walk in. Tap the spot in the shoebox where the tiny rug belongs.",
      choices: ["The corner farthest from the blue tape", "Under the yellow window square", "Right in front of the blue tape door"],
      correct: 2,
    },
    sort: {
      prompt: "Match each tiny furniture piece to the marker it sits next to in our room model.",
      pairs: [
        ["Tiny rug", "In front of the door marker"],
        ["Tiny bookshelf", "Under the window marker"],
        ["Tiny teacher's table", "In the corner far from the door"],
      ],
    },
    check: {
      prompt: "A friend put the tiny teacher's table right in front of the blue door and the rug in the far corner. Look at the real room. Which piece is in the wrong spot in the model?",
      choices: ["Only the bookshelf", "The table and the rug have swapped places", "Nothing, the model is finished"],
      correct: 1,
    },
    reteach:
      "Let's do one piece at a time with our eyes and our hands. Stand up and look at the real door. Now touch the blue tape door in the box. Same door, big and tiny. Look at the real rug: it is touching the door. So the tiny rug touches the tiny door. Put it there. Now look at the real window and touch the yellow square. What is under the real window? The bookshelf. So the tiny bookshelf goes under the yellow square. You try the last one: find where the real table is, then set the tiny table in the same corner of the box.",
    transfer: {
      setting: "in the block corner",
      prompt: "Here is a new box that stands for the block corner. The green tape is the block-shelf wall and the red dot is the window. In the real block corner, the big basket sits under the window. Where does the tiny basket go?",
      choices: ["Next to the red dot window", "Against the green tape wall", "Outside the box"],
      correct: 0,
    },
    show: {
      prompt: "Here is our shoebox room with the door and window markers and the three tiny pieces. Place all three where they belong. Which finished model matches our real room?",
      choices: ["Rug in a far corner, table at the door, bookshelf in the middle", "Rug at the door, bookshelf under the window, table in the far corner", "All three pieces stacked by the window"],
      correct: 1,
      rubric: {
        what: "placed three furniture pieces in the room model relative to the fixed door and window markers",
        notYet: "Puts the pieces in the box without looking at the real room or the door and window markers.",
        partly: "Places one or two pieces next to the right marker and places the last one after the adult points to the real furniture.",
        yes: "Looks at the real room and sets all three pieces by the matching door, window or corner marker without prompting.",
      },
    },
  },
  "aivo.geography.k.chart-daily-weather": {
    materials: "the five-day weather chart with a pocket for each day, and the sun, cloud, rain and snow symbol cards",
    teach:
      "Every morning we look out the window and record the weather with a picture. Our chart has five pockets, one for each school day, and today's pocket has the star clip on it. The sun card means bright and sunny, the cloud card means gray and cloudy, the rain card means drops are falling, and the snow card means snowflakes. Look outside: the sky is gray and there are no drops and no sun. So I pick the cloud card and slide it into today's pocket, the one with the star. Tomorrow the star moves to the next pocket and we look again.",
    guided: {
      prompt: "Look out the window with me: the sun is shining and the sky is bright blue. Which symbol card goes into today's pocket with the star clip?",
      choices: ["The rain card with falling drops", "The snow card with snowflakes", "The sun card with the bright yellow sun"],
      correct: 2,
      hint: "Do you see drops, flakes, or a bright shining sun out there?",
    },
    practice: {
      prompt: "It is a new day. Drops are falling on the playground and the puddles are growing. The star clip is on the second pocket. Tap the card and pocket that match.",
      choices: ["The rain card in the second pocket", "The sun card in the second pocket", "The rain card in the fifth pocket"],
      correct: 0,
    },
    sort: {
      prompt: "Match what you see outside to the weather symbol we would slide into the pocket.",
      pairs: [
        ["Bright sun and blue sky", "Sun card"],
        ["Gray sky with no drops", "Cloud card"],
        ["Drops falling on the window", "Rain card"],
        ["White flakes drifting down", "Snow card"],
      ],
    },
    check: {
      prompt: "The star clip is on the fourth pocket today. Outside, snowflakes are landing on the fence. A friend wants to put the snow card in the first pocket. Where does it really go?",
      choices: ["In the first pocket, since it is empty", "In the fourth pocket, the one with the star", "In every pocket on the chart"],
      correct: 1,
    },
    reteach:
      "Let's make it two small steps. Step one: find today. Touch the pocket with the star clip and keep your finger there. Step two: look outside and find one clue. Is there a sun? Are there drops? Are there flakes? Is it just gray? Say the one you see. Now pick up only that card and slide it into the pocket your finger is on. Yesterday's pocket already has its card, so we leave it alone. You try: touch the star pocket, look outside, and tell me the one clue you see.",
    transfer: {
      setting: "on the field trip",
      prompt: "On a field trip we bring a small chart with just three pockets for the morning, lunchtime and afternoon. After lunch the sky turns gray and cloudy. Which pocket gets the cloud card?",
      choices: ["The morning pocket", "The afternoon pocket", "The lunchtime pocket"],
      correct: 1,
    },
    show: {
      prompt: "Here is our chart and the four symbol cards. The star is on today's pocket. Look outside, choose the one card that matches, and put it in. Which shows the job done right?",
      choices: ["The matching card in the star pocket, the other pockets untouched", "Two different cards in the star pocket", "The matching card in an empty pocket at the end of the week"],
      correct: 0,
      rubric: {
        what: "placed one agreed weather symbol in the correct day's space after observing the weather",
        notYet: "Picks a favorite card or puts a card into a pocket that is not today's.",
        partly: "Chooses the right symbol but needs the adult to point to the star pocket, or finds the pocket but the symbol does not match what is outside.",
        yes: "Looks outside, picks the one matching symbol and slides it into today's pocket on their own, across the five days.",
      },
    },
  },
  "aivo.geography.k.find-with-class-map": {
    materials: "the laminated class map with a red star sticker and a matching red star hidden on one object in the room",
    teach:
      "A map is a picture of our room from above, and it can show us where something is hiding. Look at this map: here is the door, here is the rug, here are the two round tables and the sink. Someone put a red star sticker on the map right on top of the sink. That means the real red star is on the real sink. I put my finger on the star, I look at what is around it on the map, the sink and the window, and then I look up and find the real sink by the real window. I walk there, and there is the star taped to the faucet. The map told me where to look.",
    guided: {
      prompt: "On the map, the red star is sitting on the rug, right next to the door. Where in the real room should we walk to find the star?",
      choices: ["To the sink by the window", "To the rug beside the door", "To the round table in the middle"],
      correct: 1,
      hint: "Put your finger on the star. What picture is it touching on the map?",
    },
    practice: {
      prompt: "A new map: the red star is on the small round table that sits beside the bookshelf, not the big table by the sink. Point to the real place where the star is waiting.",
      choices: ["The small round table beside the bookshelf", "The big table by the sink", "The bookshelf itself"],
      correct: 0,
    },
    sort: {
      prompt: "Match each picture on the class map to the real thing in our room.",
      pairs: [
        ["Blue rectangle by the window", "The sink"],
        ["Striped square near the door", "The rug"],
        ["Two circles in the middle", "The round tables"],
        ["Tall thin box on the back wall", "The bookshelf"],
      ],
    },
    check: {
      prompt: "The map shows the red star in the far corner, on the cubby boxes away from the door. A friend runs to the rug by the door and finds nothing. What should we do next?",
      choices: ["Look at the map again and walk to the cubby boxes in the far corner", "Keep looking under the rug", "Search every table in the room"],
      correct: 0,
    },
    reteach:
      "Let's use three touches. Touch one: put your finger on the red star on the map and leave it there. Touch two: with your other hand, touch the picture the star is on. Is it the sink, the rug, a table or the shelf? Say its name. Touch three: look up, find that real thing in the room, and touch it. Now walk to it and look for the real star. If it is not there, come back to the map and check which picture the star is on again. You try touch one and touch two with this new star.",
    transfer: {
      setting: "on the tabletop village",
      prompt: "On the table there is a little toy village: a toy school, a toy shop and a toy park with a tree. Its small paper map has a star on the park. Where on the real tabletop village is the star hiding?",
      choices: ["Under the toy shop", "At the toy park with the tree", "Behind the toy school"],
      correct: 1,
    },
    show: {
      prompt: "Here is the class map with the red star in a new place. Find the matching real spot in our room and point to it. Which picture shows the right way to use the map?",
      choices: ["Looking at the star, naming the picture it sits on, then pointing to that real place", "Pointing to the first thing you see in the room", "Pointing to the star on the map and waiting"],
      correct: 0,
      rubric: {
        what: "found a marked object in the room by matching its location on the class map and indicating the real place",
        notYet: "Looks at the map but points to or walks to a spot unrelated to the star's location.",
        partly: "Names the picture under the star but finds the real spot only after the adult gestures toward that part of the room.",
        yes: "Reads the star's place on the map and points to or walks to the matching real spot without a gesture from the adult.",
      },
    },
  },
  "aivo.geography.k.follow-two-step-route": {
    materials: "a taped path on the floor, a cone with a tree picture, a block bridge with a bridge picture, a toy duck and the two-clue route strip",
    teach:
      "A route is the way you travel from here to there, and picture clues tell you where to stop along the way. Look at this route strip: the first picture is a tree, and the second picture is a bridge. That means our duck goes to the tree first, and then to the bridge. Watch me: I put the duck at the start, I look at the first picture, I find the tree cone on the floor and walk the duck there. Stop one. Now I look at the second picture, I find the block bridge and walk the duck from the tree to the bridge. Stop two. First the tree, then the bridge, never the other way around.",
    guided: {
      prompt: "The duck is standing at the start of the taped path. The route strip shows the tree first and the bridge second. Where should the duck travel first?",
      choices: ["Straight to the bridge", "To the tree cone", "Back to the door"],
      correct: 1,
      hint: "Touch the first picture on the strip. Which floor clue looks the same?",
    },
    practice: {
      prompt: "A new route strip shows the bridge first and the tree second. The duck has just arrived at the bridge. Where does the duck go next?",
      choices: ["It stays at the bridge, the route is done", "Back to the start", "On to the tree cone"],
      correct: 2,
    },
    sort: {
      prompt: "Match each spot on the route strip to what the duck does there.",
      pairs: [
        ["Picture one on the strip", "First stop"],
        ["Picture two on the strip", "Second stop"],
        ["The taped line between pictures", "The way to walk"],
      ],
    },
    check: {
      prompt: "The strip shows a tree, then a bridge. A friend walks the duck to the bridge first and then back to the tree. Did the duck follow the route in order?",
      choices: ["Yes, the duck visited both clues", "No, the tree should come before the bridge", "Yes, because the bridge is bigger"],
      correct: 1,
    },
    reteach:
      "Let's hold the strip while we walk, one picture at a time. Cover the second picture with your hand so only the first one shows. What is it? The tree. Walk the duck along the tape until it reaches the tree cone and tap the cone. Now uncover the second picture. What is it? The bridge. Walk the duck from the tree to the bridge and tap the bridge. Two pictures, two stops, in the same order as the strip. You try covering the strip and walking the duck to the first clue.",
    transfer: {
      setting: "on the playground",
      prompt: "On the playground the clue strip shows the slide first and the bench second, and this time you are the one walking. You are standing at the slide. Where do you walk next?",
      choices: ["To the bench", "To the swings", "Back to the classroom door"],
      correct: 0,
    },
    show: {
      prompt: "Here is a new two-clue strip and the duck at the start. Walk the duck to the first clue and then the second. Which shows the route done right?",
      choices: ["Duck at the second clue after passing the first, pictures matched in order", "Duck at the second clue without ever visiting the first", "Duck stopped at the first clue only"],
      correct: 0,
      rubric: {
        what: "indicated the first and second landmarks in order while moving a token along a two-clue route",
        notYet: "Moves the token to a clue at random or visits the second clue before the first.",
        partly: "Reaches the first clue alone and finds the second after the adult taps the second picture on the strip.",
        yes: "Checks the strip and takes the token to the first then the second landmark with no adult tapping.",
      },
    },
  },
  "aivo.geography.k.match-food-source": {
    materials: "three food cards (milk carton, apple, loaf of bread) and three place cards (dairy farm with cows, orchard with apple trees, bakery with an oven)",
    teach:
      "The food we eat comes from a place where it was grown or made. Look at these three place cards. This one shows a dairy farm with cows in a barn; cows give us milk. This one shows an orchard, rows of trees with apples hanging on the branches; apples grow there. This one shows a bakery with a big oven and a baker; bread is baked there. When I pick up the milk carton card, I think, where does milk come from? From cows. So I place it on the dairy farm. The apple goes on the orchard, and the bread goes on the bakery.",
    guided: {
      prompt: "Here is the apple card. Think about where apples hang before someone picks them. Which place card does the apple go on?",
      choices: ["The orchard with apple trees", "The bakery with the oven", "The dairy farm with cows"],
      correct: 0,
      hint: "Apples grow on trees. Which card has rows of trees?",
    },
    practice: {
      prompt: "Now you hold the loaf of bread card. Bread is mixed, shaped and baked in a hot oven. Tap the place card where bread is made.",
      choices: ["The dairy farm with cows", "The orchard with apple trees", "The bakery with the oven"],
      correct: 2,
    },
    sort: {
      prompt: "Match each food to the place where it is grown or made.",
      pairs: [
        ["Carton of milk", "Dairy farm"],
        ["Red apple", "Orchard"],
        ["Loaf of bread", "Bakery"],
      ],
    },
    check: {
      prompt: "A friend set the milk carton card on the bakery because the baker is wearing a white apron. Which place card should the milk really be on?",
      choices: ["The bakery, the friend is right", "The dairy farm, where cows give milk", "The orchard, where the trees are"],
      correct: 1,
    },
    reteach:
      "Let's look for the helper in each picture. On the dairy farm card, touch the cow. The cow makes milk. On the orchard card, touch an apple on a tree. The tree makes apples. On the bakery card, touch the oven. The oven bakes bread. Now hold the milk card. Which helper makes milk, the cow, the tree or the oven? The cow. Put the milk on the cow's farm. You try: hold the bread card and touch the helper that bakes it, then set the bread down on that place.",
    transfer: {
      setting: "at the pretend grocery store",
      prompt: "At our pretend grocery store you find a small cup of yogurt. Yogurt is made from milk. Which place card does the yogurt belong with?",
      choices: ["The orchard", "The bakery", "The dairy farm"],
      correct: 2,
    },
    show: {
      prompt: "Here are the milk, apple and bread cards and the three place cards. Put each food on the place it comes from. Which finished set is right?",
      choices: ["Milk on the orchard, apple on the bakery, bread on the dairy farm", "All three foods on the bakery", "Milk on the dairy farm, apple on the orchard, bread on the bakery"],
      correct: 2,
      rubric: {
        what: "matched milk to a dairy farm, an apple to an orchard and bread to a bakery using picture cards",
        notYet: "Places the food cards on place cards without a link between the food and the picture.",
        partly: "Matches two foods correctly and finds the third after the adult names the helper in the picture.",
        yes: "Sets all three foods on their source places and can point to the cow, tree or oven that makes each one.",
      },
    },
  },
  "aivo.geography.k.move-story-route": {
    materials: "a picture story map with a pond, a carrot patch and a burrow, a toy rabbit and a washable path marker",
    teach:
      "Stories happen in places, and we can move a figure along the way the story goes. Listen to this short story: Rabbit hops to the pond for a drink, then hops to the carrot patch for a snack. Two stops: pond first, carrot patch second. Look at the story map: here is the burrow where Rabbit starts, here is the pond, and here is the carrot patch. I put the toy rabbit at the burrow. I hear pond, so I slide Rabbit to the pond and draw the path behind it with the marker. I hear carrot patch, so I slide Rabbit from the pond to the carrots and draw that path too. Now the map shows the whole trip.",
    guided: {
      prompt: "Listen again: Rabbit hops to the pond for a drink, then to the carrot patch for a snack. Rabbit is at the burrow. Where does Rabbit go first?",
      choices: ["To the carrot patch", "To the pond", "Rabbit stays home"],
      correct: 1,
      hint: "What did Rabbit want first, a drink or a snack? Where is water on the map?",
    },
    practice: {
      prompt: "A new story: Rabbit hops to the carrot patch to pick a carrot, then hops to the pond to wash it. Tap the path on the map that shows this story.",
      choices: ["Burrow to pond, then pond to carrots", "Burrow to carrots, then carrots to pond", "Burrow to pond and back to burrow"],
      correct: 1,
    },
    sort: {
      prompt: "Match each part of Rabbit's story to the place on the map where it happens.",
      pairs: [
        ["Rabbit wakes up at home", "The burrow"],
        ["Rabbit takes a long drink", "The pond"],
        ["Rabbit nibbles a snack", "The carrot patch"],
      ],
    },
    check: {
      prompt: "In the story, Rabbit visits the pond and then the carrot patch. A friend drew the path from the burrow straight to the carrots and skipped the pond. What is missing from the path?",
      choices: ["The stop at the pond before the carrots", "A second burrow", "Nothing, the path is complete"],
      correct: 0,
    },
    reteach:
      "Let's tell the story in two little pieces and move Rabbit after each piece. Piece one: Rabbit hops to the pond. Stop. Pick up Rabbit, find the blue pond on the map, set Rabbit down there and draw the line behind it. Piece two: then Rabbit hops to the carrot patch. Stop. Pick up Rabbit from the pond, find the orange carrots, set Rabbit there and draw the line. Look at the map: burrow, pond, carrots, one path. You try piece one: listen for the first place and move Rabbit there.",
    transfer: {
      setting: "in the puppet theater",
      prompt: "A new story in the puppet theater: Turtle walks to the big rock to rest, then walks to the garden to meet a friend. Which path shows Turtle's trip on the stage map?",
      choices: ["Garden first, then the rock", "Rock first, then the garden", "Rock and then back to the start"],
      correct: 1,
    },
    show: {
      prompt: "Listen to a new two-stop story about Rabbit and move the toy along the map, drawing the path as you go. Which map shows the story told right?",
      choices: ["A path from the burrow to the first place, then on to the second place", "A path from the burrow to the second place only", "Two separate paths that both start at the burrow"],
      correct: 0,
      rubric: {
        what: "moved a token to the two stops of a short story in the correct order or selected the matching map path",
        notYet: "Moves the figure to a liked picture or draws a path that does not follow the story's places.",
        partly: "Moves to the first stop alone and reaches the second after the adult repeats the last line of the story.",
        yes: "Listens once and moves the figure burrow to first stop to second stop, leaving one connected path, with no repeat needed.",
      },
    },
  },
  "aivo.geography.k.place-beside-between": {
    materials: "a toy frog, a tall red block and a blue cup set a hand apart on the table, and the position picture cards (beside, behind, between)",
    teach:
      "Position words tell us exactly where to put something. Here are two helpers that do not move: a tall red block and a blue cup, sitting a little apart. Beside means right next to, touching or almost touching. Behind means on the far side, so the helper is in front of it. Between means in the gap with one helper on each side. Watch: when I say frog beside the cup, I set the frog right next to the cup. When I say frog behind the block, I set it on the far side of the block, so the block hides it from you. When I say frog between, the frog sits in the space with the block on one side and the cup on the other.",
    guided: {
      prompt: "Pick up the frog. I say: put the frog between the block and the cup. Which spot is between?",
      choices: ["Right next to the cup on the outside", "In the gap with the block on one side and the cup on the other", "On the far side of the block, hidden from you"],
      correct: 1,
      hint: "Between means one helper on each side. Point to the empty gap.",
    },
    practice: {
      prompt: "The block and the cup have not moved. Now I say: put the frog behind the cup. Tap where the frog lands.",
      choices: ["In the gap between the block and the cup", "On the far side of the cup, away from you", "Right beside the block"],
      correct: 1,
    },
    sort: {
      prompt: "Match each position word to where the frog ends up next to our two helpers.",
      pairs: [
        ["Beside the block", "Right next to the block"],
        ["Behind the cup", "On the far side of the cup"],
        ["Between the block and the cup", "In the gap with one on each side"],
      ],
    },
    check: {
      prompt: "I say: frog beside the block. A friend puts the frog in the gap between the block and the cup. Where should the frog really sit?",
      choices: ["In the gap, the friend is right", "Hidden on the far side of the cup", "Touching the block on its open side"],
      correct: 2,
    },
    reteach:
      "Let's use our hands before the frog. Hold your hand flat next to the cup, touching it. That is beside. Say beside. Now move your hand to the far side of the block where I cannot see it. That is behind. Say behind. Now slide your hand into the space with the block on one side and the cup on the other. That is between. Say between. The helpers never move; only the frog moves. Now put the frog where your hand went for beside, and tell me the word.",
    transfer: {
      setting: "on the playground bench",
      prompt: "Outside, the helpers are a big tree and the bench, and the frog is now your ball. I say: put the ball between the tree and the bench. Where does the ball go?",
      choices: ["In the grass with the tree on one side and the bench on the other", "On the seat of the bench", "Behind the tree trunk"],
      correct: 0,
    },
    show: {
      prompt: "The block and cup are ready. Listen to three position words, one at a time, and move the frog each time: beside the cup, behind the block, between them. Which set of moves is right?",
      choices: ["In the gap all three times", "Next to the cup, then far side of the block, then in the gap", "Far side of the cup, then on top of the block, then next to the cup"],
      correct: 1,
      rubric: {
        what: "placed a target in three requested positions (beside, behind, between) using stable reference objects",
        notYet: "Moves the frog to the same spot for each word or sets it far from both helpers.",
        partly: "Places two positions alone and the third after the adult models the gesture with a flat hand.",
        yes: "Sets the frog beside, behind and between on hearing each word, without a modeled gesture.",
      },
    },
  },
  "aivo.geography.k.sequence-daily-places": {
    materials: "three school-place picture cards (our classroom, the playground, the lunchroom) and the first-next-last strip",
    teach:
      "Our class visits places in the same order every day, and picture cards can show that order. Here are three cards: our classroom with the rug, the playground with the slide, and the lunchroom with the long tables. This strip has three boxes: first, next, last. In the morning we start in the classroom, so the classroom card goes in the first box. After circle time we go outside to the playground, so the playground card goes in the next box. Then we eat, so the lunchroom card goes in the last box. When I touch the classroom card and ask where we go next, I slide my finger to the playground.",
    guided: {
      prompt: "Today's routine is classroom, then playground, then lunchroom. The classroom card is already in the first box. Which card goes in the next box?",
      choices: ["The lunchroom card", "The playground card", "The classroom card again"],
      correct: 1,
      hint: "After the rug, where do we go to play on the slide?",
    },
    practice: {
      prompt: "A different day: we go to the library first, then the gym, then back to the classroom. The library card is in the first box and the gym card is in the next box. Tap the card for the last box.",
      choices: ["The gym card", "The library card", "The classroom card"],
      correct: 2,
    },
    sort: {
      prompt: "Match each place in our usual morning to its box on the strip.",
      pairs: [
        ["Classroom with the rug", "First box"],
        ["Playground with the slide", "Next box"],
        ["Lunchroom with the long tables", "Last box"],
      ],
    },
    check: {
      prompt: "The strip shows classroom first, playground next, lunchroom last. I put my finger on the playground card. Where does our class go after the playground?",
      choices: ["Back to the classroom", "To the lunchroom", "To the playground again"],
      correct: 1,
    },
    reteach:
      "Let's walk the day with our fingers. Where are we when we hang up our coats? The classroom. Touch the classroom card and set it in the first box. Where do we run and slide after circle? The playground. Set it in the next box. Where do we sit at long tables and eat? The lunchroom. Set it in the last box. Now hop your finger from box to box and say the places: classroom, playground, lunchroom. You try: touch a card and show me the place that comes right after it.",
    transfer: {
      setting: "on a school trip day",
      prompt: "On trip day the order is different: bus first, then the farm, then the picnic field. You are holding the farm card. Which card comes right after it in the strip?",
      choices: ["The bus card", "The picnic field card", "The farm card again"],
      correct: 1,
    },
    show: {
      prompt: "Here are three place cards from today's routine, mixed up, and the empty first-next-last strip. Put them in order and then point to the place that comes after the first one. Which finished strip is right?",
      choices: ["Cards placed in a random order", "Cards placed in the order we really go, with the child pointing to the next box", "All three cards in the first box"],
      correct: 1,
      rubric: {
        what: "arranged three school-place cards from a supplied routine in time order and pointed to the place that comes next",
        notYet: "Puts the cards in the boxes in any order and cannot show which place comes next.",
        partly: "Orders the first and last places alone and places the middle card after the adult says what happens after the first place.",
        yes: "Orders all three cards to match the routine and points to the next place when asked, without a reminder of the day.",
      },
    },
  },
  "aivo.geography.k.show-water-uses": {
    materials: "three water-action cards (drinking, washing hands, watering) and three spots on the table: an empty cup, a wash basin and a dry potted plant",
    teach:
      "Water has different jobs, and each job has a picture. Look at the three spots on our table: an empty cup, a wash basin with a bar of soap, and a plant whose soil is dry and crumbly. Now look at the action cards. This card shows water pouring into a mouth: that is drinking. This card shows hands under running water with bubbles: that is washing. This card shows a watering can tipping over soil: that is watering. The drinking card goes with the cup, because we drink from a cup. The washing card goes with the basin. The watering card goes with the thirsty plant.",
    guided: {
      prompt: "Here is the card with hands under running water and soap bubbles. Which spot on the table does that water job belong with?",
      choices: ["The empty cup", "The dry plant", "The wash basin with soap"],
      correct: 2,
      hint: "Where do you put your hands to get them clean before snack?",
    },
    practice: {
      prompt: "Now pick up the card with the watering can tipping water onto soil. Touch the dry soil of the plant and then tap the spot that needs this water job.",
      choices: ["The cup, so we can drink", "The dry potted plant", "The wash basin"],
      correct: 1,
    },
    sort: {
      prompt: "Match each water-action card to the thing on the table that needs it.",
      pairs: [
        ["Water pouring into a mouth", "The cup"],
        ["Hands under running water", "The wash basin"],
        ["Watering can over soil", "The dry plant"],
      ],
    },
    check: {
      prompt: "A friend placed the drinking card on the wash basin because both have water in them. Which spot should the drinking card be on?",
      choices: ["The wash basin, the friend is right", "The dry plant", "The empty cup"],
      correct: 2,
    },
    reteach:
      "Let's act out each job before we match. Pretend to drink: lift a cup to your lips. Now touch the real cup. That is where drinking happens. Pretend to wash: rub your hands together under a tap. Now touch the basin. That is where washing happens. Pretend to water: tip a can with both hands. Now touch the plant's dry soil. That is where watering happens. Now hold one card, do its action with your body, and set it on the spot you touched.",
    transfer: {
      setting: "in the school garden",
      prompt: "Out in the school garden you see a muddy dog bowl, a hose, and a row of drooping bean plants. Which water job do the drooping beans need?",
      choices: ["Washing with soap and bubbles", "Watering the soil around them", "Drinking from a cup"],
      correct: 1,
    },
    show: {
      prompt: "Here are the three water-action cards and the cup, basin and dry plant. Put each card with the thing that needs it. Which finished table is right?",
      choices: ["Drinking card on the cup, washing card on the basin, watering card on the plant", "All three cards on the basin because it holds water", "Watering card on the cup and drinking card on the plant"],
      correct: 0,
      rubric: {
        what: "matched three water-action cards to a cup, a wash basin and a dry plant",
        notYet: "Sets the cards down without connecting the pictured action to the object in front of them.",
        partly: "Matches two cards alone and places the third after the adult acts out that water job.",
        yes: "Places all three cards on the right object and can show each action with a gesture, unprompted.",
      },
    },
  },
  "aivo.geography.k.sort-home-types": {
    materials: "six home picture cards (three tall apartment buildings with rows of windows, three houses with their own roof and yard), two sorting mats and the teacher's home card",
    teach:
      "People live in many kinds of homes, and we can group them by what we see. Look at these pictures. Some show tall buildings with many rows of windows stacked up, and lots of families live inside, one above another. Those are apartment buildings. Others show one home with its own roof and its own door to the outside, maybe with a little yard. Those are houses. I look for one clue: are the windows stacked high in rows, or does the home have its own roof close to the ground? Stacked windows go on the tall-building mat; own roof goes on the house mat. We never say where anyone lives, only what kind of home a picture shows.",
    guided: {
      prompt: "Here is a picture of a building with six rows of windows going up and a shared front door at the bottom. Which mat does it go on?",
      choices: ["The tall apartment-building mat", "The house mat", "Neither, it is a school"],
      correct: 0,
      hint: "Count the rows of windows going up. Many rows stacked high means many homes inside.",
    },
    practice: {
      prompt: "This picture shows a home with one pointed roof, a door in front and a small garden with a fence. Tap the mat where it belongs.",
      choices: ["The tall apartment-building mat", "The house mat", "On both mats at once"],
      correct: 1,
    },
    sort: {
      prompt: "Match each home clue to the kind of home it tells you about.",
      pairs: [
        ["Rows of windows stacked up high", "Apartment building"],
        ["Shared front door with a lobby", "Apartment building"],
        ["Own pointed roof near the ground", "House"],
        ["Little yard with a fence", "House"],
      ],
    },
    check: {
      prompt: "The teacher holds up her home card: a wide building with four rows of windows and balconies. Which card from the house mat or the apartment mat looks like the teacher's home?",
      choices: ["A house with a pointed roof and a swing in the yard", "An apartment building with rows of windows and balconies", "A tiny cottage with a round door"],
      correct: 1,
    },
    reteach:
      "Let's use one finger and one question. Take a home card and put your finger at the bottom of the picture. Now slide your finger up to the roof. Did your finger pass many rows of windows stacked up, one row above another? Then many families live there: tall-building mat. Did your finger reach the roof right away, with just one or two rows? Then it is one home with its own roof: house mat. Try it on this card: slide your finger up, count the rows, and choose the mat.",
    transfer: {
      setting: "on the pretend-town rug",
      prompt: "On the pretend-town rug there are toy buildings instead of pictures. One toy is tall with little windows all the way up; one is short with a sloped roof. The toy that is like an apartment building is which one?",
      choices: ["The short toy with the sloped roof", "The tall toy with windows all the way up", "The toy with the big truck door"],
      correct: 1,
    },
    show: {
      prompt: "Here are six home cards and two mats, plus the teacher's home card. Sort the cards by the clue you see, then pick the one most like the teacher's home. Which finished sort is right?",
      choices: ["Stacked-window buildings on one mat, own-roof homes on the other, and a matching card chosen for the teacher's home", "All six cards on one mat", "Cards sorted by their colors"],
      correct: 0,
      rubric: {
        what: "sorted pictured apartments and houses by a visible feature and matched one to a teacher-supplied home without sharing an address",
        notYet: "Places home cards on the mats without a visible clue guiding the choice.",
        partly: "Sorts most cards by the clue and chooses the match for the teacher's home after the adult points to its windows or roof.",
        yes: "Sorts all six cards by stacked windows or own roof and picks the card like the teacher's home on their own.",
      },
    },
  },
  "aivo.geography.k.sort-hot-cold-places": {
    materials: "four place scene cards with temperature clues, a cold mat with a snowflake and a hot mat with a sun, and four clue cards (ice, snow, thermometer, bright sun)",
    teach:
      "Pictures of places hold clues about whether it is hot or cold there. Look at this scene: a lake with ice on top, and a child in a thick coat and mittens. Ice is a cold clue, so this card goes on the snowflake mat. Now this scene: a sandy beach with a bright sun high in the sky and people in sun hats and sandals. Bright sun and sun hats are hot clues, so this card goes on the sun mat. Some cards show a thermometer: the red line way up high means hot, and the red line way down low means cold. I find one clue in each picture, say it out loud, and then choose the mat.",
    guided: {
      prompt: "Look at this card: snow covers the ground, a snowman stands in a yard and the trees have no leaves. Which mat does this scene go on?",
      choices: ["The hot sun mat", "The cold snowflake mat", "In between the two mats"],
      correct: 1,
      hint: "Find the white stuff on the ground. Is snow a hot clue or a cold clue?",
    },
    practice: {
      prompt: "This card shows a thermometer next to a dry, cracked field, and the red line is all the way at the top. Tap the mat this scene belongs on.",
      choices: ["The hot sun mat", "The cold snowflake mat", "Neither mat, it has no clue"],
      correct: 0,
    },
    sort: {
      prompt: "Match each clue you might spot in a place picture to the mat it belongs to.",
      pairs: [
        ["Ice floating on the water", "Cold snowflake mat"],
        ["Snow piled on a roof", "Cold snowflake mat"],
        ["Thermometer with the red line at the top", "Hot sun mat"],
        ["People in sun hats and sandals", "Hot sun mat"],
      ],
    },
    check: {
      prompt: "Here is a card of a mountain with white snow on the peak and a thermometer with the red line near the bottom. A friend puts it on the sun mat because the sky is blue. Which clue card should we pick up to show the real answer?",
      choices: ["The bright sun clue card", "The snow clue card", "No clue card is needed"],
      correct: 1,
    },
    reteach:
      "Let's touch the clue before we move the card. Put your finger on something in the picture that tells you about the weather. Is it ice, snow, a bright sun or a thermometer? Say its name. Now think: would you need mittens there, or a sun hat? Mittens means the snowflake mat. Sun hat means the sun mat. Pick up the clue card that matches what your finger found and set it beside the scene, then slide both onto the mat. You try: touch the clue in this picture and tell me mittens or sun hat.",
    transfer: {
      setting: "at the dress-up corner",
      prompt: "At the dress-up corner you find a scene card of a city street where people wear puffy coats, scarves and boots, and their breath makes little clouds. Which mat and which clothes go together with this scene?",
      choices: ["The sun mat and a swimsuit", "The snowflake mat and a thick coat", "The sun mat and sandals"],
      correct: 1,
    },
    show: {
      prompt: "Here are four new scene cards and the two mats. Sort all four by the clue you see, then hold up one clue card for one of the scenes. Which shows the job done right?",
      choices: ["All four scenes on the sun mat", "Scenes sorted by whether they have people in them", "Each scene on the mat its clue points to, and a clue card that matches one scene"],
      correct: 2,
      rubric: {
        what: "sorted four place scenes by a visible temperature clue and selected one matching clue card",
        notYet: "Sorts the scenes by color or by what is fun in the picture, not by a temperature clue.",
        partly: "Sorts three of four scenes by a clue and picks the clue card after the adult points to the ice, snow, sun or thermometer.",
        yes: "Sorts all four scenes by a named clue and holds up a matching clue card without a pointer from the adult.",
      },
    },
  },
  "aivo.geography.k.sort-land-water": {
    materials: "four scene cards (a grassy meadow, a wide blue lake, a field with a small puddle, a sea with a tiny island), a brown land tray and a blue water tray",
    teach:
      "Every place has a main surface: mostly land you could walk on, or mostly water you could float on. Look at this meadow card: grass and flowers everywhere. Mostly land, so it goes in the brown tray. Look at this lake card: blue water edge to edge. Mostly water, blue tray. Now the tricky ones. This field has a little puddle in one corner, but nearly all of it is grass, so the main surface is land and it goes in the brown tray. This sea card has a tiny island in the middle, but nearly all of it is water, so the main surface is water and it goes in the blue tray. I ask myself, what covers most of the picture?",
    guided: {
      prompt: "Here is a card showing a big rolling hill of green grass with one small pond at the bottom. What covers most of this picture?",
      choices: ["Water, because of the pond", "Land, the grassy hill", "Half and half"],
      correct: 1,
      hint: "Cover the pond with your thumb. What is left in the picture?",
    },
    practice: {
      prompt: "This card shows the wide ocean with a tiny rocky island far away near the edge. Tap the tray where this scene goes.",
      choices: ["The blue water tray", "The brown land tray", "A new gray rock tray"],
      correct: 0,
    },
    sort: {
      prompt: "Match each scene card to the tray for its main surface.",
      pairs: [
        ["Grassy meadow with flowers", "Brown land tray"],
        ["Wide blue lake", "Blue water tray"],
        ["Field with a small puddle", "Brown land tray"],
        ["Sea with a tiny island", "Blue water tray"],
      ],
    },
    check: {
      prompt: "A friend puts the sandy desert card with a little water hole in the blue tray because they spotted the water. Where should it really go?",
      choices: ["The blue water tray, the friend saw water", "The brown land tray, because sand covers most of it", "Both trays at the same time"],
      correct: 1,
    },
    reteach:
      "Let's use our hands to find the big part. Lay the card flat and spread your fingers wide across it. Is most of what your fingers touch green or brown ground, or is it blue water? Say land or water. Now find the small part, the puddle or the little island, and cover it with just one fingertip. See how small it is? The big part wins. Land big means brown tray; water big means blue tray. You try: spread your fingers on this card and tell me the big part.",
    transfer: {
      setting: "with the textured cards",
      prompt: "Now the cards are made of fabric. Feel this one: rough felt all over with one tiny smooth patch in the corner. Rough is land and smooth is water. Which tray does it go in?",
      choices: ["The blue water tray, because of the smooth patch", "The brown land tray, because rough covers most of it", "Neither tray"],
      correct: 1,
    },
    show: {
      prompt: "Here are four new scene cards, two mostly land and two mostly water, and each has a little bit of the other. Put them in the trays. Which finished sort is right?",
      choices: ["Each card in the tray of the surface that covers most of it", "Any card with a drop of blue in the water tray", "All four cards in the land tray"],
      correct: 0,
      rubric: {
        what: "sorted four scene cards by their main surface, including one of each with a small area of the other",
        notYet: "Sorts by any bit of blue or green seen, or places cards without looking at them.",
        partly: "Sorts the plain cards alone and sorts the mixed cards after the adult covers the small area with a thumb.",
        yes: "Places all four cards by the surface that covers most of the picture, including the two tricky ones, without help.",
      },
    },
  },
  "aivo.geography.k.sort-landform-water": {
    materials: "four scene pictures (a hill above a river, a pond beside a flat field, a beach with waves, a mountain with a stream), small feature markers, a ground tray and a water tray",
    teach:
      "One picture can hold both ground and water, so we point to one feature at a time instead of the whole scene. Look at this picture: a hill rises up and a river runs along the bottom. I say hill, and I touch the hill. A hill is solid ground, so I put a marker on the hill and move that marker into the ground tray. Now I say river, and I touch the river. A river is water that flows, so its marker goes to the water tray. One picture, two markers, two trays. Hills, mountains and beaches are ground. Rivers, streams, ponds and the sea are water, whether they are moving or still.",
    guided: {
      prompt: "In this picture a round pond sits beside a flat green field. I say: pond. Touch the pond and put its marker on it. Which tray does the pond marker go to?",
      choices: ["The water tray", "The ground tray", "Leave the marker on the picture"],
      correct: 0,
      hint: "Is a pond something you walk on or something ducks float on?",
    },
    practice: {
      prompt: "Here is a tall mountain with a thin stream running down its side. I say: mountain. Tap the tray where the mountain marker belongs.",
      choices: ["The water tray", "The ground tray", "Both trays"],
      correct: 1,
    },
    sort: {
      prompt: "Match each named feature to the tray its marker goes in.",
      pairs: [
        ["Hill", "Ground tray"],
        ["River", "Water tray"],
        ["Sandy beach", "Ground tray"],
        ["Pond", "Water tray"],
      ],
    },
    check: {
      prompt: "The picture shows a sandy beach with waves rolling in. A friend puts the whole picture in the water tray. I say: beach. What should the friend do instead?",
      choices: ["Leave the whole picture in the water tray", "Put a marker on the sandy beach and move only that marker to the ground tray", "Put a marker on the waves and move it to the ground tray"],
      correct: 1,
    },
    reteach:
      "Let's slow down to one word and one finger. I say the feature, and you only touch that one thing. Hill. Touch just the hill, not the river under it. Is a hill hard ground you could climb? Yes. Marker on the hill, marker to the ground tray. Now: river. Touch just the river. Is a river wet and flowing? Yes. Marker on the river, marker to the water tray. The picture stays on the table; only the markers travel. You try: I will say stream, and you touch it and choose the tray.",
    transfer: {
      setting: "at the sand-and-water table",
      prompt: "At the sand-and-water table we built a real model: a sand hill with a water channel running past it. I say: channel. Where does the channel marker go?",
      choices: ["The ground tray", "The water tray", "On top of the sand hill"],
      correct: 1,
    },
    show: {
      prompt: "Here are four pictures with ground and water in each. I will name one feature per picture; touch it, mark it, and move the marker to a tray. Which shows the job done right?",
      choices: ["Each named feature touched and its marker in the matching tray, pictures left on the table", "Each whole picture dropped into a tray", "All markers piled in the water tray"],
      correct: 0,
      rubric: {
        what: "pointed to the named feature in each of four pictures and placed its marker with ground or water",
        notYet: "Sorts whole pictures or places markers without touching the named feature.",
        partly: "Marks and sorts the named feature in two or three pictures and does the rest after the adult retouches the feature.",
        yes: "For all four pictures, touches the named feature and sends its marker to the right tray without a retouch.",
      },
    },
  },
  "aivo.geography.k.sort-reuse-throw": {
    materials: "a clean empty jar, a scrap of paper with one blank side, a picture of a banana peel, a picture of a torn soggy tissue, a keep tray and a discard tray",
    teach:
      "Some things are finished, and some things can have another turn. Look at this jar: it is clean, empty and not cracked. It could hold crayons or buttons, so it gets another turn and goes in the keep tray. Look at this scrap of paper: one side is blank, so we could still draw on it. Keep tray. Now this picture of a banana peel: it is slimy and nobody can use it again, so it goes in the discard tray. This torn, soggy tissue cannot wipe anything anymore. Discard tray. I ask myself, could someone still use this for something? If yes, keep. If it is used up, discard.",
    guided: {
      prompt: "Here is the clean empty jar with its lid. Could it hold something, like buttons or beads? Which tray does it go in?",
      choices: ["The keep tray", "The discard tray", "Back on the shelf without sorting"],
      correct: 0,
      hint: "Look inside. Is it clean and whole? Could you put crayons in it?",
    },
    practice: {
      prompt: "Now look at this picture of a torn tissue that is wet and falling apart. Tap the tray where it belongs.",
      choices: ["The keep tray", "The discard tray", "The sink"],
      correct: 1,
    },
    sort: {
      prompt: "Match each item to the tray that fits it.",
      pairs: [
        ["Clean empty jar", "Keep tray"],
        ["Paper scrap with a blank side", "Keep tray"],
        ["Slimy banana peel", "Discard tray"],
        ["Torn soggy tissue", "Discard tray"],
      ],
    },
    check: {
      prompt: "A friend put the paper scrap with a blank side in the discard tray because it is small. Could someone still draw on it? Where should it go?",
      choices: ["The discard tray, since it is small", "The keep tray, because the blank side can be drawn on", "Into the jar"],
      correct: 1,
    },
    reteach:
      "Let's hold each thing and ask one question out loud: could someone use this again? Hold the jar. Turn it over. Clean? Not broken? Then yes, someone could fill it. Keep. Hold the paper scrap. Flip it. Is there a blank side? Then yes, someone could draw. Keep. Point to the banana peel picture. Could anyone eat it or use it? No, it is finished. Discard. Point to the soggy tissue. Could it wipe a nose again? No. Discard. You try: pick up the next item, ask the question out loud, and choose the tray.",
    transfer: {
      setting: "after snack time",
      prompt: "After snack there is a clean yogurt cup with no cracks and an apple core on the table. Which one goes in the keep tray for another turn?",
      choices: ["The apple core", "The clean yogurt cup", "Neither, both are finished"],
      correct: 1,
    },
    show: {
      prompt: "Here are the jar, the paper scrap and the two pictures of used-up things, plus the two trays. Sort all four. Which finished sort is right?",
      choices: ["All four items in the discard tray", "Jar in the discard tray and the tissue in the keep tray", "Jar and paper in the keep tray, peel and tissue in the discard tray"],
      correct: 2,
      rubric: {
        what: "sorted a clean jar, a usable paper scrap and two unusable-item pictures into the keep and discard trays",
        notYet: "Puts items in the trays without checking whether they could still be used.",
        partly: "Sorts three of four items alone and decides the last after the adult asks whether someone could use it again.",
        yes: "Sorts all four items into the right trays and can say why the jar and paper get another turn, unprompted.",
      },
    },
  },
  "aivo.geography.k.sort-transport-modes": {
    materials: "a toy bus, a toy ferry boat and a toy airplane, with a three-part scene mat showing a road, a river and the sky",
    teach:
      "Vehicles travel on different paths: the ground, the water or the sky. Look at this mat. The bottom strip is a gray road with lane lines. The middle strip is a blue river. The top strip is the sky with clouds. Here is a bus: it has wheels, and wheels roll on roads, so the bus goes on the road strip. Here is a ferry: it has a flat bottom and no wheels, and it floats, so the ferry goes on the river strip. Here is an airplane: it has wings, and wings lift it up high, so the airplane goes in the sky strip. Wheels, floating bottom, wings: each one tells me the path.",
    guided: {
      prompt: "Pick up the ferry boat. Feel its flat bottom and notice there are no wheels. Which strip of the mat does the ferry go on?",
      choices: ["The gray road at the bottom", "The sky with clouds at the top", "The blue river in the middle"],
      correct: 2,
      hint: "No wheels, no wings. What does a boat do? It floats, so look for the water.",
    },
    practice: {
      prompt: "Now hold the airplane and spread its wings with your fingers. Tap the strip on the mat where the airplane travels.",
      choices: ["The sky with clouds", "The blue river", "The gray road"],
      correct: 0,
    },
    sort: {
      prompt: "Match each vehicle to the path where it usually moves.",
      pairs: [
        ["Bus with big wheels", "Road"],
        ["Ferry boat with a flat bottom", "River"],
        ["Airplane with wide wings", "Sky"],
      ],
    },
    check: {
      prompt: "A friend set the bus on the blue river strip because buses are big like boats. Look at the wheels on the bus. Where does the bus really belong?",
      choices: ["On the river, the friend is right", "On the gray road", "Up in the sky"],
      correct: 1,
    },
    reteach:
      "Let's check each toy with our fingers for one part. Touch the bottom of the bus. Round wheels. Wheels roll on hard ground, so roll the bus onto the road and make a rolling sound. Touch the bottom of the ferry. Flat and smooth, no wheels. Flat bottoms float, so glide the ferry onto the river. Touch the sides of the airplane. Wings stick out. Wings fly, so lift the airplane up into the sky strip. Now you pick one toy, touch its special part and tell me road, river or sky.",
    transfer: {
      setting: "in the vehicle picture book",
      prompt: "In the picture book there is a helicopter with spinning blades on top, a canoe and a bicycle. The helicopter goes on which path?",
      choices: ["The river, because it is light", "The road, because it has a seat", "The sky, because its blades lift it up"],
      correct: 2,
    },
    show: {
      prompt: "Here are the bus, the ferry and the airplane, and the mat with the road, river and sky. Put each one on its path. Which finished mat is right?",
      choices: ["All three vehicles on the road", "Bus on the road, ferry on the river, airplane in the sky", "Bus in the sky, airplane on the river, ferry on the road"],
      correct: 1,
      rubric: {
        what: "placed a bus, ferry and airplane model on the matching road, water and sky scene",
        notYet: "Sets the vehicles on the mat without matching them to a path, or lines them all up on one strip.",
        partly: "Places two vehicles on their paths alone and places the third after the adult points to its wheels, flat bottom or wings.",
        yes: "Places all three vehicles on the right strips and can touch the part that tells the path, without help.",
      },
    },
  },
  "aivo.geography.k.spot-neighborhood-places": {
    materials: "photo cards of public places with clear clues (a grocery store with fruit bins, a park with swings, a library with book shelves, a fire station with a red truck) and three place markers",
    teach:
      "Places near our school each have a clue that tells us what they are. Look at these photos. This one shows bins of oranges and a shopping cart by a wide door: that is a grocery store, where people buy food. This one shows swings, a slide and grass: that is a park, where people play. This one shows shelves full of books and a quiet reading corner: that is a library. This one shows a big red truck in a wide garage: that is a fire station. When I hear the name of a place, I look for its clue in the photo and put my marker on it. We talk about places everyone can visit, never about where anyone lives.",
    guided: {
      prompt: "I say: find the park. Look at the photos for a clue that people play there. Which photo gets your marker?",
      choices: ["The photo with oranges and a shopping cart", "The photo with swings and a slide", "The photo with the red truck"],
      correct: 1,
      hint: "Where would you go to swing and slide? Look for those in a photo.",
    },
    practice: {
      prompt: "Now I say: find the fire station. Tap the photo that shows the clue for that place.",
      choices: ["The shelves full of books", "The bins of fruit", "The big red truck in a wide garage"],
      correct: 2,
    },
    sort: {
      prompt: "Match each clue you can see in a photo to the public place it belongs to.",
      pairs: [
        ["Bins of fruit and a shopping cart", "Grocery store"],
        ["Swings and a slide on the grass", "Park"],
        ["Shelves full of books", "Library"],
        ["Big red truck in a garage", "Fire station"],
      ],
    },
    check: {
      prompt: "I say: find the library. A friend puts the marker on the grocery store because it has shelves too. What clue should the friend look for instead?",
      choices: ["Shelves full of books and a reading corner", "A shopping cart", "A slide and swings"],
      correct: 0,
    },
    reteach:
      "Let's name the clue before the place. Look at one photo and tell me one thing you see. Oranges? Then people buy food there: grocery store. Look at the next photo. Swings? Then people play there: park. Next photo. Books on shelves? People borrow books there: library. Next. A big red truck? Firefighters work there: fire station. Now I will say a place name slowly, and you say its clue first, then put your marker on the photo with that clue. Let's try: library. What clue are you looking for?",
    transfer: {
      setting: "on the walking trip",
      prompt: "On our walking trip we pass a building with a big mailbox out front and people carrying envelopes inside. I say: find the post office. Which photo on your clipboard matches?",
      choices: ["The one with the shopping cart", "The one with the big mailbox and envelopes", "The one with the swings"],
      correct: 1,
    },
    show: {
      prompt: "Here are the photo cards and three markers. I will name three public places, one at a time. Put a marker on each one. Which shows the job done right?",
      choices: ["A marker on each named place, matched by the clue in the photo", "All three markers on the park photo", "Markers placed before the places are named"],
      correct: 0,
      rubric: {
        what: "selected the matching photo for three named public places using visible place clues",
        notYet: "Places markers on photos without connecting the spoken name to a clue in the picture.",
        partly: "Marks two named places alone and finds the third after the adult names the clue to look for.",
        yes: "Marks all three named places by their clues on the first hearing, with no clue named by the adult.",
      },
    },
  },
  "aivo.geography.k.tend-class-garden": {
    materials: "a prepared pot of soil with a finger hole, a bean seed, a small watering cup, the garden step cards (seed, water, done) and the turn card",
    teach:
      "Gardeners follow steps in order so a seed can grow. Look at our step cards. The first card shows a seed going into a hole in the soil. The second card shows a cup tipping water onto the soil. The third card shows hands passing the turn card to the next gardener. Here is our pot, and the soil already has a little hole ready. I take one bean seed, drop it into the hole and gently cover it with soil, like tucking it into bed. Then I find the water card, match it to the pot, and pour a small drink of water on the soil, not a flood. Then I hold up the turn card and hand it to the next friend. Seed, water, pass the turn.",
    guided: {
      prompt: "The pot is ready with its little hole, and you are holding one bean seed. Which step card are we doing right now?",
      choices: ["The water card", "The seed card", "The turn card"],
      correct: 1,
      hint: "What is in your hand? Find the card with that same thing on it.",
    },
    practice: {
      prompt: "The seed is tucked in and covered. Now the pot needs the next step. Tap the card that matches what the pot needs now.",
      choices: ["The seed card again", "The turn card", "The water card"],
      correct: 2,
    },
    sort: {
      prompt: "Match each garden step card to what the gardener does.",
      pairs: [
        ["Seed card", "Drop the seed in the hole and cover it"],
        ["Water card", "Pour a small drink on the soil"],
        ["Turn card", "Hand it to the next gardener"],
      ],
    },
    check: {
      prompt: "A friend watered the pot and then started pouring a second cup and a third cup. The soil is swimming. What does the water card really show?",
      choices: ["Many cups until the pot overflows", "One small drink of water on the soil", "No water at all"],
      correct: 1,
    },
    reteach:
      "Let's do each step with the card in one hand and the real thing in the other. Hold the seed card. Look at the picture: seed into hole. Now do it: seed into the hole, pat the soil over it. Set the seed card face down; that step is finished. Hold the water card. Picture: cup tipping. Do it: tip the small cup once, slowly. Card face down. Hold the turn card. Picture: hands passing. Do it: hand the card to your neighbor and say your turn. You try the water step now, card first, then the cup.",
    transfer: {
      setting: "at the window box",
      prompt: "At the window box the pots are already planted and the step cards are out. The soil feels dry and the next gardener is waiting. Which two steps are left for you?",
      choices: ["Seed and water", "Water and pass the turn card", "Seed and pass the turn card"],
      correct: 1,
    },
    show: {
      prompt: "Here is a prepared pot, one seed, the small cup, the step cards and the turn card. Plant your seed, water it and finish your turn. Which shows the job done right?",
      choices: ["Seed left on top of the soil and three cups poured", "Turn card handed over before the seed is planted", "Seed covered in the soil, one small drink poured, turn card handed to the next gardener"],
      correct: 2,
      rubric: {
        what: "placed a seed in a prepared pot, matched the water step to the pot and passed the turn card when finished",
        notYet: "Handles the seed, water and cards without following the step order or pours until the soil floods.",
        partly: "Plants and waters alone and passes the turn card after the adult holds up the turn card.",
        yes: "Plants the seed, matches the water card and gives one small drink, then hands over the turn card unprompted.",
      },
    },
  },
  "aivo.geography.k.touch-globe-land-water": {
    materials: "a classroom globe with raised land and smooth blue water, two green land stickers and two blue water stickers",
    teach:
      "A globe is a round model of the whole Earth. Look at the colors: the blue parts are water, the big oceans that boats sail across. The green and brown parts are land, where people, trees and animals live. Feel it: on this globe, the land is bumpy and raised, and the water is smooth. I spin the globe slowly and stop it with one finger. My finger is on blue and it feels smooth: water. I put a blue sticker there. I spin again and stop on a bumpy green place: land. I put a green sticker there. Two blue stickers for water, two green stickers for land, and the globe shows us where each one is.",
    guided: {
      prompt: "Stop the globe with your finger. It landed on a big smooth blue area with no bumps anywhere near it. Which sticker goes on that spot?",
      choices: ["A green land sticker", "A blue water sticker", "No sticker, spin again"],
      correct: 1,
      hint: "Smooth and blue. What covers the Earth where boats sail?",
    },
    practice: {
      prompt: "Spin again. This time your finger rests on a bumpy brown and green place with mountains you can feel. Tap the sticker that belongs there.",
      choices: ["A green land sticker", "A blue water sticker", "Both stickers"],
      correct: 0,
    },
    sort: {
      prompt: "Match what your finger finds on the globe to the sticker it gets.",
      pairs: [
        ["Smooth blue area", "Blue water sticker"],
        ["Bumpy green area", "Green land sticker"],
        ["Smooth blue right next to a coast", "Blue water sticker"],
        ["Raised brown mountains", "Green land sticker"],
      ],
    },
    check: {
      prompt: "A friend puts a green land sticker on a smooth blue spot right at the edge of a continent, because land is close by. What is under the friend's finger?",
      choices: ["Land, so the green sticker is right", "Water, so it should be a blue sticker", "Nothing, it is the stand"],
      correct: 1,
    },
    reteach:
      "Let's use feeling first and looking second. Close your eyes and let me guide your finger onto the globe. Smooth or bumpy? Say it. Open your eyes. Blue or green? Say it. Smooth and blue means water, so you get a blue sticker. Bumpy and green or brown means land, so you get a green sticker. We will do this four times: two times you will find water and two times you will find land. You try the first one: eyes closed, finger down, smooth or bumpy?",
    transfer: {
      setting: "on the flat world map",
      prompt: "Now look at the big flat world map on the wall. It is not round and it has no bumps, but it uses the same colors. Where should a blue water sticker go?",
      choices: ["On a wide blue ocean area", "On a green forest area", "On the brown mountain area"],
      correct: 0,
    },
    show: {
      prompt: "Here is the globe and your four stickers. Find two water places and two land places and put the right sticker on each. Which finished globe is right?",
      choices: ["All four stickers on the blue ocean", "Two blue stickers on smooth blue spots and two green stickers on bumpy land spots", "Blue stickers on the land and green stickers on the water"],
      correct: 1,
      rubric: {
        what: "identified two land points and two water points on a colored or textured globe",
        notYet: "Places stickers anywhere on the globe without checking color or texture.",
        partly: "Finds both water points or both land points alone and locates the rest after the adult asks smooth or bumpy.",
        yes: "Puts two blue stickers on water and two green stickers on land, naming each as land or water without a prompt.",
      },
    },
  },
};
