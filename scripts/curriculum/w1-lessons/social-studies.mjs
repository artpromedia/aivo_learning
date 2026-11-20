/**
 * K12-9 Wave 1 skill-lesson source: Social Studies (Grades 1–2, 28 skills).
 *
 * Covers Grade 1 (14 skills) and Grade 2 (14 skills) across C3 Civics,
 * Economics, Geography in Social Studies, History, and Personal Finance.
 * Compiled into `social-studies-g1-lessons-fall-2026.ts` and
 * `social-studies-g2-lessons-fall-2026.ts` by
 * `scripts/curriculum/k12-9-wave1-lesson-packs.mjs`.
 */

export const lessons = {
  // ===========================================================================
  // GRADE 1 (14 skills)
  // ===========================================================================

  "aivo.social-studies.1.helpers-solve-problems": {
    materials: "community helper picture cards and neighborhood problem cards",
    teach:
      "Every neighborhood has community helpers who do special jobs to keep people safe, healthy, and learning. Firefighters put out fires and rescue people when there is smoke or danger. Mail carriers sort and bring letters and packages right to homes and schools. Librarians organize shelves and help families find books and true facts. When you see a problem in town, you can look for the helper whose tools and job fix that problem.",
    guided: {
      prompt:
        "Look at a picture card showing thick smoke coming from a backyard grill. Which community helper has the hoses and training to fix this problem?",
      choices: [
        "A firefighter with a water hose",
        "A mail carrier with a letter bag",
        "A librarian with a book cart",
      ],
      correct: 0,
      hint: "Think about who rides a red truck and puts out flames safely.",
    },
    practice: {
      prompt:
        "Grandma mailed a birthday card to your cousin across town, and it needs to travel from the post office to the mailbox. Who does that job?",
      choices: [
        "The town librarian at the desk",
        "The mail carrier on the route",
        "The firefighter at the station",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each neighborhood problem card to the community helper who solves it.",
      pairs: [
        ["Smoke rises from a kitchen stove", "Firefighter"],
        ["A birthday letter needs delivery to a porch", "Mail carrier"],
        ["A child wants a picture book about sea turtles", "Librarian"],
        ["A cat is stuck high in a tall tree", "Firefighter"],
      ],
    },
    check: {
      prompt:
        "A first-grade class wants to learn how honeybees make wax, but they cannot find any bee books on the shelf. Which helper should they ask?",
      choices: [
        "The crossing guard on the corner",
        "The bus driver at the curb",
        "The librarian in the reading room",
      ],
      correct: 2,
    },
    reteach:
      "Let us look closely at each helper's tools so the match is easy to spot. Picture a helmet and heavy hose: those tools belong to a firefighter who handles fires and rescues. Picture a canvas satchel full of stamped envelopes: that belongs to a mail carrier who delivers mail. Picture rows of labeled books and a scanner: those belong to a librarian who helps people find stories and answers. Match the tool to the problem, and the right helper pops out right away.",
    transfer: {
      setting: "Neighborhood walk",
      prompt:
        "While walking past the school entrance, you notice a neighbor holding a heavy box with stamps on it who does not know how it will reach another city. Which helper handles stamped boxes?",
      choices: [
        "A firefighter checking a hydrant",
        "A postal worker sorting packages",
        "A park ranger watering saplings",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A new picture card shows a child holding a torn library card who cannot remember where animal books live. Which helper solves this problem?",
      choices: [
        "The librarian who checks out and locates books",
        "The firefighter who tests smoke alarms",
        "The mail carrier who opens blue mailboxes",
      ],
      correct: 0,
      rubric: {
        what: "matching community helpers to the problems each one solves",
        notYet:
          "Selects a helper whose job does not connect to the pictured problem even with a picture cue.",
        partly:
          "Matches familiar helpers like firefighter correctly, then needs one prompt to match a newer problem card.",
        yes:
          "Independently matches firefighter, mail carrier, and librarian to both practiced and fresh problem scenes.",
      },
    },
  },

  "aivo.social-studies.1.match-rule-reasons": {
    materials: "classroom rule cards and keeps-us-safe or keeps-things-fair sorting mats",
    teach:
      "Rules are not made just to boss people around; every good rule has a helpful reason behind it. Many rules keep our bodies safe from getting hurt, like buckling a seatbelt or walking near a wet floor. Other rules keep things fair so everyone gets a turn and has a chance to join in, like lining up without cutting or sharing blocks. When you hear a rule, ask yourself: does this protect our bodies, or does it make sure everyone is treated evenly?",
    guided: {
      prompt:
        "Listen to this rule: wear a snug helmet every time you ride a bike or scooter. Which reason explains why this rule exists?",
      choices: [
        "It helps everyone share the sidewalk benches",
        "It gives each rider the same snack afterward",
        "It keeps our heads safe if someone takes a tumble",
      ],
      correct: 2,
      hint: "Ask whether a helmet protects your body or divides up turns.",
    },
    practice: {
      prompt:
        "At the art table, the class rule says every student gets one turn with the gold glitter glue before anyone takes a second turn. Why do we have this rule?",
      choices: [
        "To keep turns fair so everyone can use the glue",
        "To keep the classroom floor dry on rainy days",
        "To keep chairs pushed away from the door",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each familiar rule card by whether its main job is keeping people safe or keeping things fair.",
      pairs: [
        ["Walk with scissors pointed down", "Keeps us safe"],
        ["Wait in line without cutting ahead", "Keeps things fair"],
        ["Hold a grown-up's hand in the parking lot", "Keeps us safe"],
        ["Trade jobs so each student gets a turn as line leader", "Keeps things fair"],
      ],
    },
    check: {
      prompt:
        "A swimming pool posts a bright blue sign that reads: Walk slowly on the wet tile deck. What is the main reason for that sign?",
      choices: [
        "So every swimmer borrows the same kickboard",
        "So nobody slips and gets hurt on wet tile",
        "So every swimmer picks a lane by birthday",
      ],
      correct: 1,
    },
    reteach:
      "Let us sort rule reasons using two simple hand clues. Tap your shoulder gently for safe rules: those rules stop bumps, scrapes, falls, or burns. Hold both palms out level like a balance scale for fair rules: those rules make sure everyone gets a turn, a voice, or a share. Try testing any new rule with those two questions: does it stop an injury, or does it balance turns for the group?",
    transfer: {
      setting: "Family board game",
      prompt:
        "Before starting a board game at home, your family agrees that the youngest player rolls first and then turns go around the circle. Which reason fits this house rule?",
      choices: [
        "It prevents people from tripping over the rug",
        "It protects hands from hot soup bowls",
        "It makes turn-taking fair for everyone at the table",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Your teacher shares a new hallway rule: keep both feet on the floor while climbing down the bus steps. Why did the school make this rule?",
      choices: [
        "So everyone can pick a window seat together",
        "So riders stay balanced and avoid falling down the steps",
        "So each bus rider gets equal time singing songs",
      ],
      correct: 1,
      rubric: {
        what: "matching familiar and new rules to safety or fairness reasons",
        notYet:
          "Guesses randomly between safe and fair cards without connecting the rule to preventing harm or sharing turns.",
        partly:
          "Sorts well-known classroom rules accurately, then needs one verbal cue to explain a brand-new rule.",
        yes:
          "Matches familiar rules to safety or fairness reasons and identifies the reason for a new rule independently.",
      },
    },
  },

  "aivo.social-studies.1.sort-setting-rules": {
    materials: "rule picture cards and three place boards labeled home, school, and playground",
    teach:
      "Different places have different rules because people do different activities in each spot. At home, a rule might be to put pajamas in the hamper or brush teeth before bed. Inside school, rules help everyone hear and learn, like raising a quiet hand and using an inside voice. Outside on the playground, you can run and use a louder outdoor voice, while following slide and swing rules. Notice where you are so you know which rules fit that place.",
    guided: {
      prompt:
        "Look at a rule card that says: Use a calm indoor voice so neighbors at the next desk can hear the story. Which place board does this rule fit best?",
      choices: [
        "The playground climbing wall",
        "The school classroom",
        "The backyard sprinkler",
      ],
      correct: 1,
      hint: "Look for the clue words desk and story to spot the right place.",
    },
    practice: {
      prompt:
        "Which rule belongs on the playground board because it helps kids enjoy outdoor equipment safely?",
      choices: [
        "Hang your backpack on your hallway hook",
        "Set napkins beside the dinner plates",
        "Go down the slide feet first one at a time",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each rule card onto the home, school, or playground board where it fits best.",
      pairs: [
        ["Put your toothbrush back in the cup", "Home"],
        ["Raise a hand before sharing at rug time", "School"],
        ["Stay back from moving swings", "Playground"],
        ["Take off muddy boots by the front mat", "Home"],
      ],
    },
    check: {
      prompt:
        "How does the voice rule usually change when your class walks from the school library out to the blacktop playground?",
      choices: [
        "A quiet indoor voice changes to a louder outdoor play voice",
        "A singing voice changes to total silence on the swings",
        "A whispering rule stays the exact same during tag",
      ],
      correct: 0,
    },
    reteach:
      "Think about what your body is doing in each of the three places. Home is where families cook, rest, and put away personal clothes, so home rules talk about beds, kitchens, and family chores. School is where a whole class learns together in one room, so school rules talk about desks, hallways, and raising hands. The playground is an open outdoor space for big movement, so playground rules talk about swings, slides, and running room.",
    transfer: {
      setting: "Weekend park visit",
      prompt:
        "On Saturday morning, you leave your living room and walk to the neighborhood park. Which action is okay at the park even though it is not allowed in the living room?",
      choices: [
        "Running across open grass while playing catch",
        "Climbing onto tall shelves to grab dishes",
        "Throwing muddy shoes onto a sofa cushion",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A new rule card says: Wait at the bottom of the ladder until the climber ahead reaches the platform. Which place board should hold this card, and why?",
      choices: [
        "The home board because beds have tall ladders",
        "The school board because desks stand in rows",
        "The playground board because outdoor play structures have ladders",
      ],
      correct: 2,
      rubric: {
        what: "sorting rules by setting and explaining how a rule changes between places",
        notYet:
          "Places rules onto a board without checking whether the activity happens at home, school, or playground.",
        partly:
          "Sorts most rule cards onto the right place boards, then needs a cue to name a rule that shifts between two settings.",
        yes:
          "Sorts home, school, and playground rules accurately and identifies how a rule changes from one place to another.",
      },
    },
  },

  "aivo.social-studies.1.goods-services-sort": {
    materials: "picture cards of goods and services and a two-column sorting mat",
    teach:
      "In our community, people trade two kinds of things: goods and services. A good is a real object you can touch, hold, carry home, or put in a bag, like an apple, a winter hat, or a storybook. A service is helpful work someone does for you with their hands or mind, like cutting hair, fixing a flat bike tire, or driving a school bus. You cannot put a haircut in your pocket, because it is work done for you rather than an object!",
    guided: {
      prompt:
        "Look at a picture card showing a freshly baked loaf of bread on a counter. Is a loaf of bread a good or a service?",
      choices: [
        "A good, because it is a real item you can hold and carry home",
        "A service, because someone sings a song while waiting",
        "Neither one, because food cannot be bought at a shop",
      ],
      correct: 0,
      hint: "Ask yourself if you can pick up the bread and place it in a grocery bag.",
    },
    practice: {
      prompt:
        "A dentist cleans your teeth and checks them with a tiny mirror. Why does this picture card belong in the services column?",
      choices: [
        "You take the dentist's chair home in a backpack",
        "You can stack clean teeth inside a lunchbox",
        "The dentist is doing helpful care work for you",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each picture card into the Goods column (things you can hold) or the Services column (work someone does for you).",
      pairs: [
        ["A pair of warm mittens", "Goods"],
        ["A barber giving a haircut", "Services"],
        ["A shiny red bicycle", "Goods"],
        ["A mechanic fixing a flat tire", "Services"],
      ],
    },
    check: {
      prompt:
        "Which picture card shows a good that a child could hold in two hands and carry out of a neighborhood store?",
      choices: [
        "A dog walker taking a puppy around the block",
        "A wooden puzzle sealed inside a square box",
        "A piano teacher showing how to press keys",
      ],
      correct: 1,
    },
    reteach:
      "Try the backpack test whenever you sort goods and services. Pretend you have an empty backpack right in front of you. Can you drop a box of crayons, a ripe pear, or a rain jacket inside the backpack? Yes! Those tangible objects are goods. Now try dropping a bus ride, a haircut, or a swimming lesson inside the backpack. You cannot pack work in a bag—those helpful actions people do for you are services.",
    transfer: {
      setting: "Saturday town errands",
      prompt:
        "On Saturday morning, your family visits a shoe shop where a worker stitches a loose strap back onto a sandal. What did the worker provide?",
      choices: [
        "A repair service done with skilled work",
        "A brand-new pair of winter snow boots",
        "A basket of fresh peaches from an orchard",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A brand-new picture card shows a veterinarian listening to a puppy's heartbeat with a stethoscope. Which column does this card belong in, and why?",
      choices: [
        "Goods, because a puppy can sit inside a cardboard box",
        "Goods, because a stethoscope is made of shiny metal",
        "Services, because the vet is doing medical care work for the pet",
      ],
      correct: 2,
      rubric: {
        what: "sorting goods and services and explaining the difference",
        notYet:
          "Places tangible objects and worker actions in the same column without distinguishing holding an item from receiving work.",
        partly:
          "Sorts everyday items like apples and haircuts accurately, then pauses on a fresh service card until prompted with the backpack test.",
        yes:
          "Accurately sorts goods and services and explains why a fresh card is a held object or work performed for someone.",
      },
    },
  },

  "aivo.social-studies.1.producer-consumer-tag": {
    materials: "community scene picture cards and producer and consumer label tags",
    teach:
      "Every time something is made and used in a community, two roles are at work: producers and consumers. A producer is a person who grows, builds, cooks, or creates a good or provides a service—like a farmer growing strawberries or a baker frosting a cake. A consumer is a person who buys, eats, wears, or uses that good or service—like a child eating a strawberry muffin or riding the city bus. The same person can be a producer at work and a consumer at dinner!",
    guided: {
      prompt:
        "Look at a bakery scene where a baker pulls warm bagels out of an oven while a neighbor buys two bagels in a paper bag. Who is the producer in this picture?",
      choices: [
        "The neighbor carrying the paper bag home",
        "The baker mixing and baking the bagels",
        "The customer spreading cream cheese on a plate",
      ],
      correct: 1,
      hint: "Find the person who is making the food rather than eating or buying it.",
    },
    practice: {
      prompt:
        "In a park scene, a child sits on a bench eating a cold mango popsicle purchased from a pushcart. Which label fits the child, and what does the child use?",
      choices: [
        "Consumer, because the child is eating the popsicle",
        "Producer, because the child grew the mango tree",
        "Producer, because the child built the wooden bench",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Tag each person in the picture scenes as a Producer (making or growing) or a Consumer (buying or using).",
      pairs: [
        ["A farmer picking ripe tomatoes", "Producer"],
        ["A girl wearing a new rain jacket", "Consumer"],
        ["A potter shaping a clay mug", "Producer"],
        ["A grandpa reading a borrowed newspaper", "Consumer"],
      ],
    },
    check: {
      prompt:
        "Look at a picture of a carpenter hammering wooden legs onto a small stool for a school classroom. What makes this carpenter a producer?",
      choices: [
        "The carpenter sits quietly to listen to a read-aloud",
        "The carpenter buys apples from a fruit stand",
        "The carpenter builds a wooden stool for others to use",
      ],
      correct: 2,
    },
    reteach:
      "Here is a quick two-word trick to remember producer and consumer: makers and users. A producer is a maker—look for hands mixing dough, planting seeds, painting signs, or sewing coats. A consumer is a user—look for someone eating lunch, putting on shoes, playing with a ball, or riding a train. Point to the person in the picture and ask: are they making it, or are they using it?",
    transfer: {
      setting: "Farmers market stand",
      prompt:
        "At a weekend market, an orchard worker fills jars with sweet cider, and your aunt pays for a jar to share at breakfast. Who is the consumer in this scene?",
      choices: [
        "The orchard worker pressing apples into cider",
        "Your aunt who buys and drinks the cider",
        "The beekeeper labeling jars of clover honey",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at a scene of a tailor sewing a button onto a coat while a shopper tries on a knit scarf. Which statement tags one person and their item accurately?",
      choices: [
        "The tailor is a producer who repairs and makes clothing",
        "The shopper trying on a scarf is a producer making wool",
        "The tailor sewing a button is a consumer eating lunch",
      ],
      correct: 0,
      rubric: {
        what: "labeling producers and consumers in picture scenes and naming what each makes or uses",
        notYet:
          "Mixes up maker and user roles or names an item not connected to the person shown.",
        partly:
          "Tags producers accurately in familiar food scenes, then needs one prompt to identify a consumer using a service or item.",
        yes:
          "Correctly labels both producers and consumers across scenes and states what each person makes or uses.",
      },
    },
  },

  "aivo.social-studies.1.spend-three-tokens": {
    materials: "three play tokens and five priced classroom store cards",
    teach:
      "When you only have a few tokens, you cannot buy everything on the shelf, so you have to make a careful choice. Suppose you hold 3 tokens and five priced items sit on the table. You add the prices as you pick so your total stays at 3 tokens or less. Whatever items you do not buy are the choices you gave up—in economics, giving something up to get something else is part of every budget!",
    guided: {
      prompt:
        "You have 3 tokens. On the table are a Pencil (2 tokens), an Apple (1 token), a Toy Car (2 tokens), a Sticker (1 token), and a Storybook (3 tokens). If you buy the Pencil and the Apple, how many tokens did you spend?",
      choices: [
        "5 tokens, which goes over the budget",
        "1 token, leaving 2 extra tokens",
        "3 tokens, which matches your exact budget",
      ],
      correct: 2,
      hint: "Add 2 tokens for the pencil plus 1 token for the apple.",
    },
    practice: {
      prompt:
        "You hold 3 tokens at a pretend booth with five items: Banana (1), Eraser (1), Jump Rope (2), Crayon Box (2), and Soccer Ball (3). Which pair can you buy without going over 3 tokens?",
      choices: [
        "The jump rope and the crayon box",
        "The banana and the jump rope",
        "The soccer ball and the eraser",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each shopping choice with a 3-token budget to whether it fits the budget or costs too many tokens.",
      pairs: [
        ["One 2-token notebook and one 1-token bookmark", "Fits 3 tokens"],
        ["One 2-token puzzle and one 2-token yo-yo", "Over 3 tokens"],
        ["One 3-token paintbrush set by itself", "Fits 3 tokens"],
        ["One 3-token kite and one 1-token whistle", "Over 3 tokens"],
      ],
    },
    check: {
      prompt:
        "A table holds a Muffin (2 tokens), Milk (1 token), and a Pinwheel (2 tokens). You spend all 3 tokens on the Muffin and the Milk. Which item did you give up?",
      choices: [
        "The pinwheel that stayed on the table",
        "The muffin sitting on your tray",
        "The milk cup beside your napkin",
      ],
      correct: 0,
    },
    reteach:
      "Put 3 real counters in a row on your desk to make spending easy to see. Every time you pick a card, slide that many counters onto the card. If a card costs 2 tokens, slide 2 counters over; now only 1 counter is left for a 1-token card. Once all 3 counters are sitting on cards, stop and point to the cards with zero counters on them—those are the items you gave up.",
    transfer: {
      setting: "Class prize cart",
      prompt:
        "At the Friday prize cart, you have 3 tokens. Choices are a Folder (2), Bookmark (1), Magnet (1), Whistle (2), and Sketchbook (3). You choose the Sketchbook for all 3 tokens. What happened to the other four items?",
      choices: [
        "You can grab the whistle too for free",
        "You get one extra magnet automatically",
        "You gave up the other four items because your tokens were spent",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You have 3 tokens to spend among Juice (1), Sun Hat (2), Clay Tub (1), Yo-yo (2), and Kite (3). Which plan stays within 3 tokens and correctly names one item given up?",
      choices: [
        "Buy the sun hat and yo-yo, and give up the juice",
        "Buy the sun hat and juice, and give up the kite",
        "Buy the kite and clay tub, and give up the sun hat",
      ],
      correct: 1,
      rubric: {
        what: "spending three tokens within budget and naming an item given up",
        notYet:
          "Selects combinations totaling more than three tokens or does not identify an unchosen item as given up.",
        partly:
          "Stays within three tokens using counters, then needs a reminder to point to an item left behind.",
        yes:
          "Spends three tokens accurately without going over and clearly identifies an item that was given up.",
      },
    },
  },

  "aivo.social-studies.1.hot-cold-places-sort": {
    materials: "clothing and house picture cards and hot-place and cold-place boards",
    teach:
      "People around the world dress and build homes to match the weather where they live. In hot, sunny places, people wear light cotton shirts, sun hats, and sandals, and homes often have shady porches, open windows, or thick mud-brick walls that keep heat outside. In cold, snowy places, people layer heavy parkas, wool mittens, and warm boots, and homes have steep roofs for snow and snug walls that hold heat inside. Looking at clothes and houses gives us big clues about a place's climate!",
    guided: {
      prompt:
        "Look at a picture of a thick quilted coat, fleece mittens, and a cozy wool beanie. Which board does this outfit belong on?",
      choices: [
        "The cold-place board for snowy winter weather",
        "The hot-place board for sunny desert weather",
        "The beach-toy board for warm ocean tides",
      ],
      correct: 0,
      hint: "Think about what kind of weather makes your hands and ears feel chilly.",
    },
    practice: {
      prompt:
        "A house in a hot, sunny desert has thick earthen walls and small shaded windows. Why is this house built that way?",
      choices: [
        "To catch deep drifts of winter snow on the roof",
        "To keep the hot sun out and keep rooms cool inside",
        "To store heavy sleds and ice skates indoors",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each clothing or house card onto the Hot Place board or the Cold Place board.",
      pairs: [
        ["Straw sun hat and airy cotton shorts", "Hot place"],
        ["Puffy parka and lined snow boots", "Cold place"],
        ["House with wide shady porch and breezeway", "Hot place"],
        ["Cabin with steep snowy roof and wood stove", "Cold place"],
      ],
    },
    check: {
      prompt:
        "You are packing a small suitcase for a pretend trip to a snowy mountain town where icicles hang from every roof. What should you pack first?",
      choices: [
        "Flip-flops and a sleeveless tank top",
        "A thin sun visor and swim goggles",
        "A warm winter coat and waterproof boots",
      ],
      correct: 2,
    },
    reteach:
      "Imagine stepping outside your front door and feeling the air on your cheeks. If the air feels hot like a bright July afternoon, your body wants shade, breeze, and light clothes—so match airy clothes and shady houses to hot places. If the air feels frosty and you can see your breath, your body wants cozy layers that trap warmth—so match thick coats, mittens, and tightly sealed cabins to cold places.",
    transfer: {
      setting: "Pretend suitcase packing",
      prompt:
        "Your pen pal invites you to visit a warm, sunny island where palms sway and thermometers stay high all week. Which items fit your suitcase best?",
      choices: [
        "Heavy wool earmuffs and thick snow pants",
        "Fur-lined mukluks and two fleece scarves",
        "Light linen shirts, sandals, and a wide sun hat",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look at two house cards: House A has a steep roof built to shed heavy snow and double-pane windows; House B has tall breezy shutters and an open shaded veranda. Which match is accurate?",
      choices: [
        "House A fits a cold place, and House B fits a hot place",
        "House A fits a hot desert, and House B fits an icy tundra",
        "Both House A and House B are made only for freezing blizzards",
      ],
      correct: 0,
      rubric: {
        what: "sorting clothing and houses by hot or cold climate and packing for a named climate",
        notYet:
          "Matches heavy winter items with hot places or light summer gear with snowy places.",
        partly:
          "Sorts everyday clothing cards accurately, then needs one cue to connect house features like steep roofs or shade porches to weather.",
        yes:
          "Sorts both clothing and house pictures into hot and cold places and chooses matching gear for a pretend trip.",
      },
    },
  },

  "aivo.social-studies.1.map-key-symbols": {
    materials: "neighborhood map sheets, a simple map key card, and real-place photo cards",
    stimulus:
      "Neighborhood Map Key: Open Book symbol = School | Green Tree symbol = Park | Red Cross symbol = Hospital | Blue Envelope symbol = Post Office",
    teach:
      "A map is a bird's-eye drawing of a real place, and it uses tiny pictures called symbols instead of giant photos. So everyone knows what each tiny symbol stands for, a map includes a special box called a map key (or legend). On our Neighborhood Map Key, an open book stands for the school, a green tree stands for the park, and a red cross stands for the hospital. Whenever you spot an unfamiliar symbol on a map, point right to the map key to decode it!",
    guided: {
      prompt:
        "Look at the Neighborhood Map Key. You spot a green tree symbol next to Oak Street on the map. Which real place photo matches that symbol?",
      choices: [
        "A busy hospital entrance with an ambulance bay",
        "A grassy neighborhood park with swings and trails",
        "A school hallway lined with student cubbies",
      ],
      correct: 1,
      hint: "Find the green tree icon inside the Neighborhood Map Key box.",
    },
    practice: {
      prompt:
        "Your friend sees a tiny red cross symbol on the corner of Maple Avenue and asks what building is there. Using the map key, what real place does it show?",
      choices: [
        "The town post office",
        "The neighborhood park",
        "The community hospital",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Use the Neighborhood Map Key to match each map symbol to the real place it represents.",
      pairs: [
        ["Open Book symbol", "School"],
        ["Green Tree symbol", "Park"],
        ["Red Cross symbol", "Hospital"],
        ["Blue Envelope symbol", "Post Office"],
      ],
    },
    check: {
      prompt:
        "You open a brand-new zoo map and see a small paw-print symbol you have never seen before. Where on the map should you look to find out what it means?",
      choices: [
        "Look inside the map key box",
        "Guess based on the color of the border",
        "Flip the paper over to the blank back",
      ],
      correct: 0,
    },
    reteach:
      "Think of a map key just like the secret decoder box on a treasure map. First, put your finger on the symbol sitting on the map road. Next, slide your eyes straight into the Map Key box until you spot that exact same tiny picture. Read or listen to the word right next to it—that word unlocks the real place hiding behind the symbol!",
    transfer: {
      setting: "State park trail map",
      prompt:
        "At a nature center, a trail map shows a tiny picnic-table picture beside the lake. How can your family check for sure whether a lunch area is there?",
      choices: [
        "Count how many trees are drawn on the page",
        "Check the picnic-table symbol in the map key",
        "Fold the map in half along the blue river",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Using the Neighborhood Map Key, you find an open book symbol across from a blue envelope symbol. Which two real places sit across the street from each other?",
      choices: [
        "The park and the hospital",
        "The hospital and the school",
        "The school and the post office",
      ],
      correct: 2,
      rubric: {
        what: "using a map key to match symbols to real places",
        notYet:
          "Guesses place names from memory without checking the map key box.",
        partly:
          "Matches one or two map symbols to photos with a reminder to look back at the key.",
        yes:
          "Uses the map key independently to match school, park, hospital, and post office symbols and points to the key to decode new symbols.",
      },
    },
  },

  "aivo.social-studies.1.my-places-map": {
    materials: "blank neighborhood map mats and home, school, and favorite-place sticker markers",
    teach:
      "You can build your own neighborhood map to show the important places in your daily life! First, put a home symbol where you live and a school symbol where you learn. Next, add one more familiar spot you know well, like the corner grocery store, a cousin's apartment, or the neighborhood library. Once all three markers are on the map, you can compare the spaces between them to see which two places sit closest together and which sit farthest apart.",
    guided: {
      prompt:
        "On Maya's neighborhood map, Home is on the top block, the Library is one tiny block next to Home, and School is four blocks away at the bottom. Which two marked places are closest together?",
      choices: [
        "Home and School at opposite ends",
        "The Library and School across town",
        "Home and the Library right next door",
      ],
      correct: 2,
      hint: "Compare one block apart with four blocks apart on the map.",
    },
    practice: {
      prompt:
        "Devon wants to finish marking his three important places on his neighborhood map. He already placed his home and his school. Which marker completes his map?",
      choices: [
        "One familiar local spot he visits, like the corner park",
        "A mountain range on another continent far away",
        "A space station orbiting high above Earth",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each neighborhood marker you place on your personal map to what it shows.",
      pairs: [
        ["House or apartment marker", "Where I live"],
        ["School building marker", "Where I learn with my class"],
        ["Swing set or book marker", "Another familiar spot I visit"],
        ["Short line between two markers", "Two places that sit close together"],
      ],
    },
    check: {
      prompt:
        "Look at Leo's finished neighborhood map: School is right across the street from the Bakery, while Home is three blocks up the hill. Which two places are closest to each other?",
      choices: [
        "Home and the Bakery down the hill",
        "School and the Bakery across the street",
        "Home and School three blocks apart",
      ],
      correct: 1,
    },
    reteach:
      "Let us use your thumb or a yarn piece to measure closeness on your neighborhood map. Place one sticker for Home, one for School, and one for a familiar neighborhood spot like the park or store. Stretch a short string from Home to School, then from School to the park. Whichever string piece is shorter shows the two places that sit closest together in your neighborhood!",
    transfer: {
      setting: "After-school walk",
      prompt:
        "On a neighborhood map taped to the fridge, your Home marker sits right beside the Bus Stop, and the Soccer Field sits five blocks east. Which walk takes fewer steps?",
      choices: [
        "Walking from Home to the nearby Bus Stop",
        "Walking from Home all the way to the Soccer Field",
        "Walking from the Bus Stop past the Soccer Field and back",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student marks Home at the corner of Elm Street, the Grocery Store one block west of Home, and School five blocks east of Home. Which statement matches the student's map?",
      choices: [
        "School and the Grocery Store are right next door to each other",
        "Home and the Grocery Store are the closest pair of marked places",
        "Home is missing from the student's neighborhood map",
      ],
      correct: 1,
      rubric: {
        what: "marking home, school, and a familiar place on a neighborhood map and identifying the closest pair",
        notYet:
          "Places fewer than three markers or picks the farthest markers when asked which two are closest.",
        partly:
          "Marks home, school, and one familiar spot accurately, then needs a visual cue like finger spacing to tell which two are closest.",
        yes:
          "Marks home, school, and one familiar place on a neighborhood map and accurately identifies which two marked places are closest.",
      },
    },
  },

  "aivo.social-studies.1.biography-story-strip": {
    materials: "three-box story strip boards and biography event picture cards",
    stimulus:
      "Story Strip Reference — Dr. Mae Jemison: [First] Mae loved science and worked hard in school to become a doctor. [Next] She joined NASA and trained with astronauts. [Last] In 1992, she flew into space aboard the shuttle Endeavour.",
    teach:
      "A biography is a true story about a real person's life. Because a person's life happens across time, we can place the big moments on a three-picture story strip: First, Next, and Last. Look at Dr. Mae Jemison's story strip: first she studied science and became a doctor, next she trained with NASA astronauts, and last she flew into space aboard Endeavour. Putting true events in order helps us see how someone's early steps led to later achievements.",
    guided: {
      prompt:
        "Read the Story Strip Reference about Dr. Mae Jemison. Which event belongs in the First box on the left side of the strip?",
      choices: [
        "She loved science and studied to become a doctor",
        "She orbited Earth aboard the space shuttle Endeavour",
        "She floated inside a space lab in 1992",
      ],
      correct: 0,
      hint: "Look for what Mae did earliest, before joining NASA or flying into space.",
    },
    practice: {
      prompt:
        "On Dr. Mae Jemison's biography story strip, what happened right after she became a doctor and right before her 1992 spaceflight?",
      choices: [
        "She built a treehouse in kindergarten",
        "She retired from all science work forever",
        "She joined NASA and trained as an astronaut",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Put Dr. Mae Jemison's three true biography cards in order on the story strip from First to Last.",
      pairs: [
        ["Studied science and became a doctor", "First"],
        ["Joined NASA and trained with astronauts", "Next"],
        ["Flew into space aboard Endeavour in 1992", "Last"],
      ],
    },
    check: {
      prompt:
        "Look back at the three-picture story strip for Dr. Mae Jemison. Which moment goes in the Last box?",
      choices: [
        "Reading science books as a young student",
        "Flying into space on the shuttle Endeavour in 1992",
        "Learning to check heartbeats in medical school",
      ],
      correct: 1,
    },
    reteach:
      "Let us trace the story strip from left to right like reading a line of words. Box 1 (First) shows how the person started out or learned a skill. Box 2 (Next) shows the big middle step they practiced or worked on. Box 3 (Last) shows the big moment or accomplishment that came after all that preparation. Always ask: could the spaceflight happen before astronaut training? No—training had to come earlier!",
    transfer: {
      setting: "Library read-aloud",
      prompt:
        "Your teacher reads a short biography of inventor Garrett Morgan: he first repaired sewing machines, next invented a three-signal traffic light, and last saw cities use his signal to keep streets safer. What happened first?",
      choices: [
        "Cities put his traffic lights at busy corners",
        "He designed a three-signal traffic light",
        "He worked repairing sewing machines",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Listen to a three-part biography of mathematician Katherine Johnson: she loved counting everything as a child, later used math at NASA to map flight paths, and finally helped guide astronauts safely to the Moon and back. Which order is right for her story strip?",
      choices: [
        "Loved counting as a child, mapped paths at NASA, guided Moon flights",
        "Guided Moon flights, loved counting as a child, mapped paths at NASA",
        "Mapped paths at NASA, guided Moon flights, loved counting as a child",
      ],
      correct: 0,
      rubric: {
        what: "sequencing main events of a biography on a three-picture story strip",
        notYet:
          "Places biography events out of chronological order or cannot point to the first or last event.",
        partly:
          "Identifies either the first or last event accurately, then needs a cue to sort the middle event.",
        yes:
          "Sequences all three biography events from first to last and tells what happened earliest and latest.",
      },
    },
  },

  "aivo.social-studies.1.personal-timeline-three": {
    materials: "three-slot timeline strips, dated photo or drawing cards, and date labels",
    teach:
      "A timeline is a straight line that shows events in the exact order they happened, from earliest on the left to latest on the right. You can build a personal timeline of your own life using three dated photos or drawings—for example, being born in 2019, learning to ride a tricycle in 2022, and starting first grade in 2025. The smallest year or youngest age always goes first on the left, and the newest date goes last on the right!",
    guided: {
      prompt:
        "Noah has three dated drawing cards for his personal timeline: 2020 (first baby step), 2023 (started preschool), and 2026 (joined first grade). Which card goes in the middle spot?",
      choices: [
        "2020 — first baby step",
        "2023 — started preschool",
        "2026 — joined first grade",
      ],
      correct: 1,
      hint: "Find the year that sits between 2020 and 2026.",
    },
    practice: {
      prompt:
        "Sofia builds a timeline with three dated photos: Age 1 (2021, blew out one candle), Age 4 (2024, lost a first mitten at the zoo), and Age 6 (2026, learned to tie shoes). Which event is the earliest?",
      choices: [
        "Blew out one candle in 2021",
        "Learned to tie shoes in 2026",
        "Visited the zoo in 2024",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Place each dated event from Omar's personal timeline into its matching spot from earliest to latest.",
      pairs: [
        ["2019: Born at River Hospital", "Earliest (1st)"],
        ["2022: Learned to pedal a balance bike", "Middle (2nd)"],
        ["2025: Started first grade in Room 4", "Latest (3rd)"],
      ],
    },
    check: {
      prompt:
        "On a finished personal timeline running left to right, the dates read 2020, 2023, and 2026. Which date shows the latest event?",
      choices: [
        "2020 on the far left",
        "2023 in the middle",
        "2026 on the far right",
      ],
      correct: 2,
    },
    reteach:
      "Think of a personal timeline like growing taller one birthday at a time. When you were a baby, the year number was smaller and you were younger, so that card goes on the left start of the line. As birthdays add up, the year numbers climb higher and move across the line to the right. Check the numbers on the cards: lowest year first, middle year second, highest year last!",
    transfer: {
      setting: "Family photo album",
      prompt:
        "At home, your family pulls out three dated snapshots of your puppy: March 2024 (puppy brought home), September 2024 (puppy learned to sit), and March 2025 (puppy's first birthday cake). Which snapshot goes on the far left?",
      choices: [
        "March 2024, when the puppy came home",
        "March 2025, at the first birthday party",
        "September 2024, when the puppy learned to sit",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Elena draws three cards for her life timeline: 2025 (learned to swim), 2020 (born in spring), and 2023 (got a library card). Which timeline order goes from earliest to latest?",
      choices: [
        "2025 learned to swim, 2023 got a library card, 2020 born in spring",
        "2020 born in spring, 2023 got a library card, 2025 learned to swim",
        "2023 got a library card, 2020 born in spring, 2025 learned to swim",
      ],
      correct: 1,
      rubric: {
        what: "building a three-event dated personal timeline in order and naming earliest and latest events",
        notYet:
          "Arranges dated cards without matching year order or cannot identify which event happened earliest or latest.",
        partly:
          "Places the earliest card on the left, then needs one cue to compare the remaining two years.",
        yes:
          "Orders three dated personal events accurately from earliest to latest and points to both endpoints.",
      },
    },
  },

  "aivo.social-studies.1.school-then-now": {
    materials: "historical and modern school photo cards and long-ago and today sorting boards",
    stimulus:
      "Primary-Source School Photo Notes — 1895 Schoolhouse: chalk slate boards, brass handbell, wooden benches, iron wood stove. Today's Classroom: digital tablets, wall chime speaker, movable desks, electric wall heater.",
    teach:
      "Schools long ago and schools today share the same big goal—helping children learn—yet many classroom tools have changed over time! Over a hundred years ago, students often sat on long wooden benches in one room, wrote with chalk on small stone slates, and heard a teacher ring a brass handbell to start the day. Today, students might write on paper or digital tablets, sit at desks made for their grade, and hear announcements over a classroom speaker. Comparing old and new photos helps us spot how daily school life has changed.",
    guided: {
      prompt:
        "Look at the Primary-Source School Photo Notes. A photo card shows a small stone chalk slate that a student wipes clean with a rag. Which board does this picture belong on?",
      choices: [
        "The Today board for modern gadgets",
        "The Playground board for recess swings",
        "The Long Ago board for schools from the past",
      ],
      correct: 2,
      hint: "Check the 1895 Schoolhouse list in the photo notes to see where slates appear.",
    },
    practice: {
      prompt:
        "Long ago, a teacher stepped onto the porch and shook a heavy brass handbell to call children inside. What tool in many schools today does that same job?",
      choices: [
        "An iron wood stove in the center of the room",
        "An electric wall speaker that plays a chime",
        "A wooden pencil box filled with chalk sticks",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each school picture card into Long Ago or Today.",
      pairs: [
        ["Handheld stone chalk slate", "Long ago"],
        ["Touchscreen classroom tablet", "Today"],
        ["Teacher's brass handbell", "Long ago"],
        ["Hallway intercom speaker", "Today"],
      ],
    },
    check: {
      prompt:
        "Which statement names one real difference between an 1895 school day and a school day today?",
      choices: [
        "Long ago students wrote on chalk slates, while today students can use tablets and notebooks",
        "Long ago every classroom had glowing wall screens, while today classrooms only use chalk",
        "Long ago children never learned to read words, while today reading was just invented",
      ],
      correct: 0,
    },
    reteach:
      "Put one old school photo side by side with one new school photo and play spot-the-swap! Ask: what does this tool do? Both the chalk slate and the tablet are for writing letters and numbers, so they make a then-and-now pair. Both the brass handbell and the wall speaker call students to start class, so they make another pair. One uses muscle and metal from long ago; the other uses electricity today.",
    transfer: {
      setting: "History museum room",
      prompt:
        "At a local history museum, you see a wooden bench bolted to the floor beside an old wood-burning stove in a recreated classroom. What clue tells you this room shows school long ago?",
      choices: [
        "It uses a digital projector and rolling swivel chairs",
        "It uses a wood stove for heat instead of a modern classroom heater",
        "It has headphone bins and charging cables along the wall",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After looking at photos from 1895 and today, a visitor asks how classroom writing tools changed over time. Which answer gives an accurate then-and-now difference?",
      choices: [
        "Students long ago used tablets with chargers, and today students write on stone slates",
        "Students long ago never practiced writing letters at desks or benches",
        "Students long ago wrote with chalk on slates, while today students write with pencils, paper, and tablets",
      ],
      correct: 2,
      rubric: {
        what: "sorting school photos into long ago and today and naming a difference",
        notYet:
          "Places modern electronics on the long-ago board or cannot identify a difference between past and present classrooms.",
        partly:
          "Sorts slate/tablet and bell/speaker accurately, then needs one prompt to state a clear difference in a complete thought.",
        yes:
          "Sorts school life pictures into long-ago and today groups and names a clear difference between schools then and now.",
      },
    },
  },

  "aivo.social-studies.1.needs-first-shopping": {
    materials: "five play tokens, a shopping list board, and priced need and want picture cards",
    teach:
      "When families shop with a budget, smart planners buy needs before wants. A need is something our bodies must have to stay healthy and safe, like nutritious food, clean water, warm clothes, and shelter. A want is something fun or nice to have that we can live without for now, like stickers, toy robots, or candy. With a 5-token budget, put every need into your basket first—if your tokens run out, the want stays on the shelf!",
    guided: {
      prompt:
        "You have 5 tokens. Your picture list shows Warm Socks (need, 2 tokens), Apples (need, 2 tokens), and a Toy Robot (want, 3 tokens). Which items must go into your basket first?",
      choices: [
        "Warm socks and apples, because both are needs",
        "The toy robot first, then maybe apples",
        "Warm socks and the toy robot, skipping apples",
      ],
      correct: 0,
      hint: "Find the two items your body needs to stay warm and fed, and check their total cost: 2 + 2 = 4 tokens.",
    },
    practice: {
      prompt:
        "You hold 5 tokens to shop from this list: Winter Coat (need, 3 tokens), Bread Loaf (need, 2 tokens), and Party Balloon (want, 1 token). After buying every need first, which item is left behind?",
      choices: [
        "The winter coat is left on the rack",
        "The party balloon stays behind because all 5 tokens bought needs",
        "The bread loaf stays behind so you can hold the balloon",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each picture shopping card into Needs (buy first) or Wants (buy only if extra tokens remain).",
      pairs: [
        ["Nutritious oatmeal and fruit", "Need — buy first"],
        ["Sparkly sticker sheet", "Want — wait"],
        ["Warm winter mittens", "Need — buy first"],
        ["Plush dinosaur toy", "Want — wait"],
      ],
    },
    check: {
      prompt:
        "With 5 tokens, Maya sees Water Bottle (need, 2 tokens), Sturdy Shoes (need, 3 tokens), and Glitter Slime (want, 2 tokens). Which shopping plan follows needs-before-wants inside 5 tokens?",
      choices: [
        "Buy glitter slime and water bottle, and skip the shoes",
        "Buy all three items for 7 tokens",
        "Buy the water bottle and sturdy shoes, and leave the glitter slime",
      ],
      correct: 2,
    },
    reteach:
      "Use a simple two-tray trick with your 5 tokens. Put a green heart mat on the left for Needs and a yellow star mat on the right for Wants. Slide all the need cards onto the green mat first and count tokens onto each need until every need is paid for. Only if tokens are still left in your hand can you look at the yellow star mat—if your hand is empty, point to the want waiting on the star mat.",
    transfer: {
      setting: "Neighborhood grocery aisle",
      prompt:
        "At the corner store with 5 tokens, your list has Milk (need, 2), Soup Can (need, 2), Soap Bar (need, 1), and Gummy Bears (want, 1). Which item stays on the shelf when your tokens run out?",
      choices: [
        "The gummy bears, because all 5 tokens covered the three needs",
        "The soap bar, because soap is a toy",
        "The milk carton, because candy always comes first",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You have 5 tokens for these four cards: Rain Boots (need, 2), Rice Bag (need, 2), Bandages (need, 1), and Toy Drum (want, 2). Which basket buys all needs within 5 tokens and points to the want left behind?",
      choices: [
        "Buy rain boots and toy drum, leaving rice and bandages behind",
        "Buy rice bag, bandages, and toy drum, leaving rain boots behind",
        "Buy rain boots, rice bag, and bandages, leaving the toy drum behind",
      ],
      correct: 2,
      rubric: {
        what: "choosing needs before wants within a five-token budget and identifying the want left behind",
        notYet:
          "Buys a want before covering posted needs or exceeds the five-token limit.",
        partly:
          "Selects all needs within five tokens with counting support, then needs a cue to name the want left behind.",
        yes:
          "Buys every need before any want within five tokens and clearly identifies the want left behind when tokens run out.",
      },
    },
  },

  "aivo.social-studies.1.save-toward-goal": {
    materials: "goal item price cards, play tokens, and a ten-box savings chart",
    teach:
      "Sometimes a special item costs more tokens than you have today, and that is when saving helps! First, pick your goal item and read its posted token price—say, 6 tokens for a wooden puzzle. Each time you earn a token, place it in your jar and color one box on your savings chart instead of spending it right away. At any check-in, count the blank boxes left before your goal number to see exactly how many more tokens you still need.",
    guided: {
      prompt:
        "Your goal is a wooden animal puzzle that costs 6 tokens. You have already colored 4 boxes on your savings chart. How many more tokens do you still need to reach your goal?",
      choices: [
        "4 more tokens",
        "2 more tokens",
        "6 more tokens",
      ],
      correct: 1,
      hint: "Count on from 4 up to 6: five, six—that tells how many boxes are still blank.",
    },
    practice: {
      prompt:
        "Kira picks a watercolor paint set posted at 8 tokens. She has saved 5 tokens on her chart so far. How many more tokens must Kira save before she can buy the paint set?",
      choices: [
        "5 more tokens",
        "8 more tokens",
        "3 more tokens",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each savings chart check-in to how many more tokens are still needed to reach the goal.",
      pairs: [
        ["Goal 5 tokens, saved 4 tokens", "1 more token needed"],
        ["Goal 6 tokens, saved 3 tokens", "3 more tokens needed"],
        ["Goal 8 tokens, saved 6 tokens", "2 more tokens needed"],
        ["Goal 7 tokens, saved 7 tokens", "Goal reached — 0 needed"],
      ],
    },
    check: {
      prompt:
        "Ben wants a 5-token magnifying glass. He saved 2 tokens on Monday and 2 more tokens on Tuesday. What does his savings chart show now?",
      choices: [
        "He has 4 saved tokens and needs 1 more token",
        "He has 2 saved tokens and needs 5 more tokens",
        "He has 5 saved tokens and already passed his goal",
      ],
      correct: 0,
    },
    reteach:
      "Draw a bright red finish line right after your goal number on the chart! If your goal costs 7 tokens, put the finish line after box 7. Lay one real token on each box you have saved so far. Now tap every empty box sitting between your last token and the red finish line—counting those empty boxes tells you how many more tokens will carry you to your goal.",
    transfer: {
      setting: "Home savings jar",
      prompt:
        "At home, you are saving for a 10-token soccer ball and your kitchen chart shows 7 stickers filled in. How many more tokens will fill the chart to 10?",
      choices: [
        "7 more tokens",
        "1 more token",
        "3 more tokens",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A storybook on the class shelf has a posted price of 7 tokens. Maya puts 3 saved tokens onto her savings chart today. How many more tokens does she still need to reach her goal?",
      choices: [
        "3 more tokens",
        "4 more tokens",
        "10 more tokens",
      ],
      correct: 1,
      rubric: {
        what: "tracking saved tokens toward a posted goal price and counting tokens still needed",
        notYet:
          "Counts only the total price or saved tokens without finding how many more tokens are needed to reach the goal.",
        partly:
          "Adds saved tokens to the chart accurately, then needs a finger-counting cue to name how many blank boxes remain.",
        yes:
          "Tracks saved tokens on a chart toward a goal item and accurately states how many more tokens are still needed.",
      },
    },
  },

  // ===========================================================================
  // GRADE 2 (14 skills)
  // ===========================================================================

  "aivo.social-studies.2.class-civic-project": {
    materials: "civic project planning cards, poster paper, and before-and-after photo frames",
    teach:
      "Even second graders can strengthen their school community through a small civic project! A civic act is something you do with teammates to care for a shared place or help other people—like making reminder posters to turn off taps, tidying a littered courtyard, or writing welcome cards for new students. Every strong project starts by spotting a real need, taking action together, and checking the before-and-after result so you can see what improved.",
    guided: {
      prompt:
        "Room 12 notices coat hooks overflowing onto the hallway floor where students could trip. Which small team civic project directly helps fix this school problem?",
      choices: [
        "Make clear cubby-label posters and organize a five-minute hallway tidy-up",
        "Hide the extra coats inside the teacher's supply closet without telling anyone",
        "Leave the floor messy until summer vacation arrives",
      ],
      correct: 0,
      hint: "Pick the team action that solves the tripping problem and helps everyone keep the hallway neat.",
    },
    practice: {
      prompt:
        "After a class kindness drive, students want to show the before-and-after result on the hallway bulletin board. Which pair best shows what changed?",
      choices: [
        "Two identical photos of an empty desk from last year",
        "A photo of an empty greeting basket before, and a basket full of cheerful cards for helpers after",
        "A drawing of outer space next to a lunch menu",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each small school civic project to the positive after-result it creates.",
      pairs: [
        ["Garden weed-and-water cleanup crew", "Healthy sprout beds free of trash"],
        ["Library book-care reminder posters", "Fewer bent pages and tidy shelves"],
        ["Thank-you note drive for cafeteria staff", "Smiles and cards displayed in the kitchen"],
        ["Recess ball-bin organizing team", "Play gear easy to find and put away"],
      ],
    },
    check: {
      prompt:
        "A team finishes picking up stray paper scraps around the school picnic tables. What makes this cleanup a civic act?",
      choices: [
        "Only one student gets to sit at the tables afterward",
        "It happens without planning or telling any adult",
        "It improves a shared school space so everyone can enjoy a clean spot",
      ],
      correct: 2,
    },
    reteach:
      "Break any class civic project into three clear pictures: Before, Action, and After. Picture 1 (Before) shows the small problem you noticed, like tangled jump ropes or a bare welcome wall. Picture 2 (Action) shows every teammate contributing in a way that fits them—drawing, handing supplies, sorting, or posting signs. Picture 3 (After) shows the real change your teamwork made for the school.",
    transfer: {
      setting: "Neighborhood park trail",
      prompt:
        "Your scouting or community club spots plastic wrappers blowing near the park benches on Saturday morning. Using the before-and-after project idea, what should the team do with gloves and grown-ups?",
      choices: [
        "Kick the wrappers under the bushes so they are out of sight",
        "Collect the litter into trash bags and take an after-photo of the clean benches",
        "Draw a map of a different park miles away instead",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Second graders place recycled-paper bins beside every classroom printer and label each bin clearly. Which statement accurately describes the before-and-after change?",
      choices: [
        "Before, scrap paper went into regular trash; after, classes collect and recycle scrap paper cleanly",
        "Before, printers used colored ink; after, nobody printed worksheets again",
        "Before, the classroom had no desks; after, new benches appeared overnight",
      ],
      correct: 0,
      rubric: {
        what: "planning a small school civic project and describing its before-and-after change",
        notYet:
          "Names a private activity rather than a community act, or cannot state what changed afterward.",
        partly:
          "Identifies a helpful class project with one cue, then needs a prompt to compare the before and after states.",
        yes:
          "Selects a realistic team civic act and clearly explains the before-and-after improvement for the class or school.",
      },
    },
  },

  "aivo.social-studies.2.fair-solution-script": {
    materials: "two-step problem-and-fix script cards and playground scene cards",
    teach:
      "Disagreements happen on every playground, and good citizens know how to solve them calmly without yelling or grabbing. We use a two-step fair-solution script. Step 1: State the problem plainly in one calm sentence (or with communication symbols), like 'We both want the blue basketball right now.' Step 2: Offer a fair fix—like taking turns, playing together, or flipping a coin—and check if the other person agrees. That way both kids feel heard and respected!",
    guided: {
      prompt:
        "Two friends reach the last open swing at the exact same moment and start tugging the chains. Which sentence models Step 1 (stating the problem calmly)?",
      choices: [
        "You never let anybody have fun at recess!",
        "I am going to take this swing and run away!",
        "We both want to use the last open swing at the same time.",
      ],
      correct: 2,
      hint: "Look for a calm sentence that names the shared problem without blaming or insulting.",
    },
    practice: {
      prompt:
        "After calmly saying, 'We both want the red jump rope,' what is the best Step 2 fair fix to offer your partner?",
      choices: [
        "Let us take turns counting twenty jumps each—does that work for you?",
        "I should keep the jump rope for all of recess because I touched it first.",
        "Let us throw the jump rope over the fence so nobody gets it.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each playground sentence into Step 1 (State the Problem), Step 2 (Offer a Fair Fix), or Not a Calm Fix.",
      pairs: [
        ["We both want to be first in four-square", "Step 1: State the problem"],
        ["Could we play together and pass the ball? Do you agree?", "Step 2: Offer a fair fix"],
        ["Grabbing the ball and shouting go away", "Not a calm fix"],
        ["There is only one chalk bucket and we both need green", "Step 1: State the problem"],
      ],
    },
    check: {
      prompt:
        "Why is checking 'Does that work for you?' an important part of Step 2 in our fair-solution script?",
      choices: [
        "It lets one person decide everything silently",
        "It makes sure both people agree the plan feels fair",
        "It ends recess early for the entire class",
      ],
      correct: 1,
    },
    reteach:
      "Hold up two fingers to walk through the script whenever a disagreement pops up. Finger 1 is the 'We both...' sentence: say what both people want without mean words. Finger 2 is the 'Could we...?' sentence: suggest a turn-taking or sharing idea and ask if your partner agrees. You can say both steps out loud, point to picture cards, or tap an AAC board—every calm voice counts!",
    transfer: {
      setting: "Classroom reading corner",
      prompt:
        "During reading time, two classmates both reach for the single copy of a dinosaur comic book. Which complete response uses both steps of the fair-solution script?",
      choices: [
        "Hide the comic under your sweater until tomorrow",
        "Tell the classmate they are not allowed in the reading corner",
        "Say we both want the dinosaur comic, then ask if we can read it side by side",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "On the blacktop, Mateo and Lin both want to draw hopscotch in the only sunny square. Which choice shows Mateo stating the problem AND offering a fair fix with a check-in?",
      choices: [
        "Give me the chalk right now because I brought the beanbag",
        "We both want this sunny spot; could we draw one big hopscotch together—is that okay with you?",
        "Hopscotch is boring anyway, so I am kicking the chalk away",
      ],
      correct: 1,
      rubric: {
        what: "resolving a playground disagreement by stating the problem and offering a fair fix",
        notYet:
          "Chooses blaming words or walking away without naming the problem or proposing a fair plan.",
        partly:
          "States the problem calmly or suggests sharing, then needs one prompt to include the agreement check.",
        yes:
          "Completes both steps clearly: states the disagreement neutrally, proposes a fair fix, and checks for agreement.",
      },
    },
  },

  "aivo.social-studies.2.match-government-services": {
    materials: "local government service cards and neighborhood need scenario cards",
    teach:
      "Cities and towns run local government services paid for by community taxes so every family can use them. Trash pickup crews collect weekly garbage and recycling to keep streets clean and healthy. Public libraries lend books, computers, and storytimes for free. Public parks keep playgrounds, trails, and green lawns open for everyone. Fire stations keep trained firefighters and engines ready day and night to fight fires and answer medical emergencies.",
    guided: {
      prompt:
        "A neighborhood family has full garbage and recycling bins lined up at the curb every Thursday morning. Which local government service meets this community need?",
      choices: [
        "The public library desk",
        "The city trash and recycling pickup crew",
        "The community park soccer fields",
      ],
      correct: 1,
      hint: "Think about which town trucks drive down streets each week to empty curbside bins.",
    },
    practice: {
      prompt:
        "A new family moves into town and wants a free place where their kids can borrow picture books and listen to Saturday read-alouds. Which local government service should they visit?",
      choices: [
        "The town fire station bay",
        "The city sanitation yard",
        "The neighborhood public library",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each local government service card to the community need it meets.",
      pairs: [
        ["Trash pickup service", "Keeps streets clean of weekly garbage"],
        ["Public library", "Lends free books and learning tools"],
        ["Public park department", "Cares for safe playgrounds and green trails"],
        ["Local fire station", "Responds quickly to fires and emergencies"],
      ],
    },
    check: {
      prompt:
        "Lightning strikes an old oak tree near a garage and starts a small fire. Which local government service should the family call for help?",
      choices: [
        "The local fire department",
        "The public library reference desk",
        "The park picnic shelter office",
      ],
      correct: 0,
    },
    reteach:
      "Connect each local government service to a simple community need word: Clean, Learn, Play, and Rescue! Need clean streets and empty garbage bins? Think trash pickup. Need free books to learn and explore? Think public library. Need green space to play and picnic? Think public parks. Need emergency rescue from fire or smoke? Think fire station.",
    transfer: {
      setting: "Family weekend planning",
      prompt:
        "Your cousins are visiting for the afternoon and want an open grassy space with paved paths, benches, and swings that anyone in town can enjoy for free. Which local service provides that space?",
      choices: [
        "The municipal parks department",
        "The curbside trash collection route",
        "The fire hydrant repair truck",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "After a windy storm, fallen branches and overflowing trash cans clutter a neighborhood block, while a neighbor also notices smoke near a shed. Which two local services meet those needs?",
      choices: [
        "The public library for smoke and the park office for library books",
        "The fire station for the books and the library for the storm trash",
        "The fire station for the smoke and city sanitation/parks crews for the storm cleanup",
      ],
      correct: 2,
      rubric: {
        what: "matching local government services to the community needs each meets",
        notYet:
          "Matches a family need to a service that does not handle that community function.",
        partly:
          "Matches familiar services like fire station and library, then needs one cue for trash pickup or parks.",
        yes:
          "Accurately matches trash pickup, library, park, and fire station to the needs they meet and directs described families to the right service.",
      },
    },
  },

  "aivo.social-studies.2.barter-vs-money": {
    materials: "classroom trade item cards and play coins or dollar tokens",
    teach:
      "Long before coins and paper bills existed, people traded by barter—swapping one item directly for another item without using money, like trading two apples for a pair of pencils. Barter works only when both people happen to want what the other person brought! If you have extra carrots and want a notebook, but the notebook owner hates carrots, the barter trade gets stuck. Money fixes that problem because everyone accepts money and can use it later to buy whatever they truly want.",
    guided: {
      prompt:
        "Maya brings a knitted scarf to swap for Leo's wooden puzzle, and Leo agrees because he wants a warm scarf. What kind of trade did Maya and Leo just act out?",
      choices: [
        "A barter trade, swapping one item directly for another",
        "A money trade, paying with paper bills",
        "A savings chart, waiting ten days without trading",
      ],
      correct: 0,
      hint: "Notice that no coins or bills changed hands—only a scarf and a puzzle.",
    },
    practice: {
      prompt:
        "Devon brings three shiny marbles to trade for Priya's sketchbook, but Priya already has plenty of marbles and does not want more. What barter problem just happened?",
      choices: [
        "Sketchbooks cannot be carried in two hands",
        "Marbles are always worth more than paper",
        "The other trader does not want the item being offered",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each trading scene into Barter Trade or Money Trade.",
      pairs: [
        ["Swapping a granola bar for a friend's orange", "Barter trade"],
        ["Paying four coins at a stand for a notebook", "Money trade"],
        ["Trading two sticker sheets for a wooden top", "Barter trade"],
        ["Handing a five-dollar bill to a baker for bread", "Money trade"],
      ],
    },
    check: {
      prompt:
        "Why does using money make trading easier than bartering at a busy town market?",
      choices: [
        "You have to carry heavy buckets of apples everywhere you go",
        "Everyone accepts money, so you do not need to match exact items",
        "Money means storekeepers never need to set prices",
      ],
      correct: 1,
    },
    reteach:
      "Act out the two trades on your table to feel the difference. First, try barter: offer a crayon box for a friend's toy truck, and imagine your friend saying, 'No thanks, I already have crayons!' You are stuck searching for someone who wants crayons AND owns a truck. Now pull out play coins: hand coins for the truck, and your friend can spend those exact coins at another table for a book. Money unlocks stuck trades!",
    transfer: {
      setting: "Neighborhood yard sale",
      prompt:
        "At a Saturday yard sale, Sam wants a soccer ball priced at 3 dollars. Sam tries offering his old winter gloves, yet the seller lives somewhere warm and does not need gloves. How can money solve this stuck trade?",
      choices: [
        "Sam can pay 3 dollars, and the seller can spend that money on something they want",
        "Sam can trade gloves for snow boots even though nobody wants boots either",
        "The seller must give away the soccer ball for zero dollars",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A class acted out buying an apple first by swapping a pencil and second by paying one coin. Which statement explains a real problem with barter that money fixes?",
      choices: [
        "Barter makes apples taste sour while coins keep them sweet",
        "Money stops people from ever trading food at markets",
        "In barter, a trade gets stuck when the other person does not want your item, while everyone accepts money",
      ],
      correct: 2,
      rubric: {
        what: "distinguishing barter from money trades and stating a barter problem that money solves",
        notYet:
          "Confuses swapping goods with paying money, or cannot name why barter sometimes stalls.",
        partly:
          "Identifies barter and money trades correctly, then needs a cue to explain why money solves the matching problem.",
        yes:
          "Distinguishes barter from money trades and clearly states a problem barter has that money solves.",
      },
    },
  },

  "aivo.social-studies.2.farm-to-table-sequence": {
    materials: "four-step farm-to-table sequence cards and worker label strips",
    teach:
      "Most foods on your kitchen table travel through a chain of places and workers before reaching your plate! First, a farmer plants, waters, and harvests crops like strawberries or apples on a farm. Next, a truck driver loads boxes of fresh food and delivers them down highways. Then, a grocery store clerk stocks the shelves and checks out shoppers. Finally, a family member brings the food home and prepares it at the table. Every worker in that chain connects the producer to the consumer!",
    guided: {
      prompt:
        "Look at four mixed-up cards for fresh milk: Grocery Store, Dairy Farm, Family Kitchen, Delivery Truck. Which step happens right after the Dairy Farm?",
      choices: [
        "Family Kitchen, where cereal is poured",
        "Delivery Truck, which carries cold milk to town",
        "Grocery Store, before any truck leaves the farm",
      ],
      correct: 1,
      hint: "Think about how milk travels across roads from the countryside to the store.",
    },
    practice: {
      prompt:
        "Which sequence traces sweet red apples in the exact order from producer to consumer?",
      choices: [
        "Orchard farm, delivery truck, grocery store, family home",
        "Grocery store, orchard farm, family home, delivery truck",
        "Delivery truck, family home, orchard farm, grocery store",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each step in the farm-to-table chain to the worker who helps at that step.",
      pairs: [
        ["Step 1: Growing and picking corn on the farm", "Farmer"],
        ["Step 2: Hauling crates along the highway", "Truck driver"],
        ["Step 3: Stacking produce and running the register", "Grocery clerk"],
        ["Step 4: Washing and serving dinner at home", "Family cook"],
      ],
    },
    check: {
      prompt:
        "At Step 3 of the farm-to-table path, fresh loaves of bread arrive at the neighborhood market. Which worker puts the loaves onto shelves for shoppers?",
      choices: [
        "The wheat farmer driving a combine in a field",
        "The pilot flying high above the clouds",
        "The grocery store clerk stocking the bakery aisle",
      ],
      correct: 2,
    },
    reteach:
      "Follow a strawberry with your finger across four boxes: Grow, Ride, Sell, Eat! Box 1 is Grow—a farmer picks berries on the farm. Box 2 is Ride—a truck driver hauls chilled crates to town. Box 3 is Sell—a store worker displays berries for shoppers to buy. Box 4 is Eat—your family washes and serves berries at home. Say those four action words aloud whenever you order the cards!",
    transfer: {
      setting: "School cafeteria lunch",
      prompt:
        "Today's lunch tray includes crisp orange carrots. Before the cafeteria cooks washed and sliced them, which two workers helped get those carrots from soil to the school kitchen?",
      choices: [
        "A librarian and a crossing guard",
        "A vegetable farmer and a food delivery driver",
        "A lifeguard and a piano tuner",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A set of four cards traces honey from a beehive to toast at breakfast: Home Kitchen, Beekeeper's Farm, Market Shelf, Delivery Van. Which order AND worker pair is accurate?",
      choices: [
        "Farm -> Van -> Market -> Home; the driver moves jars in Step 2",
        "Market -> Farm -> Home -> Van; the beekeeper drives the van in Step 4",
        "Home -> Market -> Van -> Farm; the grocery clerk keeps the bees in Step 1",
      ],
      correct: 0,
      rubric: {
        what: "sequencing a good from farm to table and naming the worker at each step",
        notYet:
          "Places farm, truck, store, and home out of order or mismatches workers to stages.",
        partly:
          "Sequences the four location cards accurately, then needs one cue to name the worker at the truck or store step.",
        yes:
          "Sequences farm, truck, store, and home accurately and identifies the worker involved at each stage.",
      },
    },
  },

  "aivo.social-studies.2.jobs-earn-income": {
    materials: "job picture cards, good-or-service cards, and earn-and-spend chain mats",
    teach:
      "People work at jobs to provide goods or services that others need—and in return, workers earn income! Income is the money people are paid for doing their job. A baker sells warm loaves of bread and earns income; a bike mechanic sells repair services and earns income; a teacher provides education and earns income. Workers then use their earned income to buy groceries, pay for housing, and save for future goals.",
    guided: {
      prompt:
        "A neighborhood florist arranges bright bouquets and sells them to customers. What does the florist earn in exchange for that work?",
      choices: [
        "A stack of blank homework sheets",
        "Free rainstorms every Tuesday",
        "Income, which is money paid for their work",
      ],
      correct: 2,
      hint: "Remember the economics word for the money a worker receives for doing a job.",
    },
    practice: {
      prompt:
        "Look at an earn-and-spend chain for a house painter: Paint walls for a family -> Earn money -> Buy groceries for dinner. What service did the painter sell to start the chain?",
      choices: [
        "Growing corn on a sunny tractor farm",
        "Painting rooms neatly for a homeowner",
        "Delivering stamped postcards to mailboxes",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each community job to the good or service that worker sells to earn income.",
      pairs: [
        ["Baker", "Fresh bread and muffins (good)"],
        ["Plumber", "Fixing leaky pipes (service)"],
        ["Potter", "Handcrafted bowls and mugs (good)"],
        ["Pet groomer", "Bathing and brushing dogs (service)"],
      ],
    },
    check: {
      prompt:
        "Why does a carpenter who builds wooden bookcases receive payment from buyers?",
      choices: [
        "Working and selling goods is how the carpenter earns income to pay for needs",
        "Buyers always trade pebbles instead of paying workers",
        "Carpenters only earn income when they take a nap",
      ],
      correct: 0,
    },
    reteach:
      "Trace a three-link paper chain to see how jobs and income connect! Link 1 is the Job: name the worker, like a barber or baker. Link 2 is What They Sell: a haircut service or a loaf of bread. Link 3 is Income Earned: customers pay money for that good or service, and the worker uses that earned money to buy food, pay rent, or save. Work brings income into a household!",
    transfer: {
      setting: "Family neighborhood errands",
      prompt:
        "Your uncle works as a bus mechanic fixing engines all week, and on Friday he receives his paycheck and buys shoes for his daughter. What does this story show?",
      choices: [
        "Shoes are handed out without any worker earning money",
        "Mechanics never provide a service to the community",
        "People do jobs to earn income, then spend income on things their family needs",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A picture shows a gardener mowing lawns, receiving payment from neighbors, and then buying fresh fruit at the market. Which statement accurately describes this earn-and-spend chain?",
      choices: [
        "The gardener sells fruit trees and pays neighbors to mow lawns",
        "The gardener sells lawn-care service, earns income, and spends income on groceries",
        "The gardener gets groceries first without doing any work or earning pay",
      ],
      correct: 1,
      rubric: {
        what: "connecting jobs to the goods or services sold and showing how work earns income",
        notYet:
          "Matches jobs to unrelated goods/services or does not connect doing work to earning income.",
        partly:
          "Matches jobs to what they sell accurately, then needs one cue to explain how earned income is paid and spent.",
        yes:
          "Accurately connects jobs to goods or services sold and explains the earn-and-spend income chain.",
      },
    },
  },

  "aivo.social-studies.2.community-types-sort": {
    materials: "urban, suburban, and rural community boards, feature photo cards, and blank draw-your-own cards",
    teach:
      "Communities look different depending on how many people live close together and how land is used. An urban community is a busy city with tall apartment buildings, skyscrapers, subways, and crowded sidewalks. A suburban community sits just outside a city, with neighborhoods of houses, yards, cul-de-sacs, and nearby shopping centers. A rural community is the countryside, with wide open spaces, farms, barns, dirt roads, and houses spaced far apart.",
    guided: {
      prompt:
        "Look at a photo showing glass skyscrapers, bustling crosswalks, and an underground subway entrance. Which community board does this feature fit?",
      choices: [
        "Urban (city)",
        "Rural (countryside)",
        "Suburban (quiet cul-de-sac)",
      ],
      correct: 0,
      hint: "Think about where skyscrapers and subway trains carry thousands of people each day.",
    },
    practice: {
      prompt:
        "A photo card shows rows of houses with front lawns, driveways, and a neighborhood school bus turning down a quiet street near a city. Which board fits best?",
      choices: [
        "Rural countryside",
        "Suburban neighborhood",
        "Downtown urban plaza",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each community feature photo onto the Urban, Suburban, or Rural board.",
      pairs: [
        ["Tall skyscrapers and subway trains", "Urban (city)"],
        ["Houses with backyards and driveways near a city", "Suburban"],
        ["Red barn, cornfields, and wide open pasture", "Rural (countryside)"],
        ["Busy city bus lane and apartment towers", "Urban (city)"],
      ],
    },
    check: {
      prompt:
        "Maya wants to draw one new card of her own to add to the Rural board. Which drawing fits the countryside board best?",
      choices: [
        "A towering forty-story office building",
        "A downtown subway turnstile full of commuters",
        "A tractor plowing a wide hay field beside a wooden fence",
      ],
      correct: 2,
    },
    reteach:
      "Picture how much space sits between neighbors in each type of community! In an urban city, buildings stack UP tall and people live close together with buses and trains everywhere. In a suburb, houses sit side by side with grassy yards, garages, and driveways just a short drive from the city. In a rural countryside, open fields, woods, and farms stretch OUT wide with long stretches between homes.",
    transfer: {
      setting: "Train window view",
      prompt:
        "On a train trip, you look out the window and see silos, grazing dairy cows, and miles of open meadows with only one farmhouse in view. What type of community is the train passing through?",
      choices: [
        "A crowded urban downtown",
        "A suburban strip mall",
        "A rural countryside community",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Owen draws a card showing a neighborhood cul-de-sac with driveways, mailboxes, and a backyard swing set. Which board should he add it to, and why does it fit?",
      choices: [
        "Suburban, because suburbs have neighborhoods of houses with yards and driveways outside a city",
        "Urban, because every city skyscraper has a large grassy backyard and barn",
        "Rural, because cul-de-sacs only appear inside huge wheat fields",
      ],
      correct: 0,
      rubric: {
        what: "sorting features into urban, suburban, and rural boards and adding an original matching card",
        notYet:
          "Mixes up city, suburb, and countryside clues or adds an original drawing that does not match its board.",
        partly:
          "Sorts urban and rural cards accurately, then needs one cue to distinguish suburban features or justify a new card.",
        yes:
          "Accurately sorts urban, suburban, and rural features and adds a new card to the right board with a clear reason.",
      },
    },
  },

  "aivo.social-studies.2.grid-map-directions": {
    materials: "laminated 3x3 town grid map, movable counter token, and compass rose card",
    stimulus:
      "Town Grid Map (Compass: North = up, South = down, East = right, West = left)\nRow 1: [A1: Library] [B1: Park] [C1: Bakery]\nRow 2: [A2: School] [B2: Center] [C2: Market]\nRow 3: [A3: Pond] [B3: Home] [C3: Firehouse]",
    teach:
      "A compass rose on a grid map shows four cardinal directions so anyone can follow a path without getting lost: North points up, South points down, East points right, and West points left. On our Town Grid Map, each move slides your counter one square at a time along the grid lines. To follow two-step directions, move carefully for Step 1, pause to see where you landed, and then make Step 2 from that new square!",
    guided: {
      prompt:
        "Put your finger on Home (B3) on the Town Grid Map. Move 1 square north, then move 1 square east. Which square do you land on?",
      choices: [
        "The Pond at A3",
        "The Market at C2",
        "The Library at A1",
      ],
      correct: 1,
      hint: "North goes up from Home (B3) to Center (B2), and east goes right from Center (B2).",
    },
    practice: {
      prompt:
        "Start at School (A2) on the Town Grid Map. Follow these two steps: go 1 square north, then go 1 square east. Which landmark do you reach?",
      choices: [
        "The Firehouse at C3",
        "The Bakery at C1",
        "The Park at B1",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Starting from Center (B2) on the Town Grid Map, match each one-square trip to its compass direction.",
      pairs: [
        ["Center (B2) up to Park (B1)", "North"],
        ["Center (B2) down to Home (B3)", "South"],
        ["Center (B2) right to Market (C2)", "East"],
        ["Center (B2) left to School (A2)", "West"],
      ],
    },
    check: {
      prompt:
        "Your partner's game piece is sitting on School (A2) and wants to reach the Library (A1) right above it. Which single direction should you tell your partner to move next?",
      choices: [
        "Move 1 square north",
        "Move 1 square south",
        "Move 1 square east",
      ],
      correct: 0,
    },
    reteach:
      "Keep the compass rose right beside the grid map and point as you say the four directions: North goes up to the top row, South goes down to the bottom row, East goes right, and West goes left. Never jump diagonally! Slide your counter cleanly into the first square, tap it once, and then slide from that exact square for the second step.",
    transfer: {
      setting: "Partner map walk",
      prompt:
        "Your friend is walking on the Town Grid Map from Home (B3) to the Market (C2). They already moved 1 square north to Center (B2). Which direction should they move next to finish the trip?",
      choices: [
        "Move 1 square west toward School",
        "Move 1 square east toward the Market",
        "Move 1 square north toward the Park",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Start at the Park (B1) on the Town Grid Map. Follow these two compass steps: move 1 square east, then move 1 square south. Which place do you reach?",
      choices: [
        "The Bakery at C1",
        "The School at A2",
        "The Market at C2",
      ],
      correct: 2,
      rubric: {
        what: "following two-step cardinal directions on a grid map and giving a partner the next direction",
        notYet:
          "Moves diagonally or reverses east/west or north/south without checking the compass rose.",
        partly:
          "Completes the first step accurately, then needs one compass-rose cue for the second step or partner direction.",
        yes:
          "Follows two-step north, south, east, and west routes accurately and selects the correct next direction for a partner.",
      },
    },
  },

  "aivo.social-studies.2.nested-maps-locate": {
    materials: "three zoom-out maps (town, state, country) and nested size-order rings",
    teach:
      "Places fit inside bigger places just like nesting bowls! You live in a town or city—that is the smallest of our three map views, where you can spot local streets and parks. Zoom out one step, and your town sits inside a much larger state, alongside dozens of other towns. Zoom out one more step, and your state sits inside your whole country, made up of many states joined together. From smallest to biggest area, the order is always town, then state, then country!",
    guided: {
      prompt:
        "You are looking at three maps that zoom out step by step: a street map of Maplewood Town, a map of Ohio showing Maplewood as one dot, and a map of the United States showing all 50 states. Which map shows the biggest area?",
      choices: [
        "The street map of Maplewood Town",
        "The state map of Ohio",
        "The country map of the United States",
      ],
      correct: 2,
      hint: "Look for the zoomed-out map that holds every state together.",
    },
    practice: {
      prompt:
        "Which list orders the three map cards from smallest area to biggest area?",
      choices: [
        "Town, then state, then country",
        "Country, then town, then state",
        "State, then country, then town",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each map clue to whether you are looking at a Town map, a State map, or a Country map.",
      pairs: [
        ["Shows local streets, your school, and Main Street", "Town (smallest)"],
        ["Shows your town as one dot inside one state border", "State (middle)"],
        ["Shows all states joined together from coast to coast", "Country (biggest)"],
      ],
    },
    check: {
      prompt:
        "When you zoom out from a map of your town to a map of your state, what happens to how your town looks?",
      choices: [
        "Your town stretches wider than the entire ocean",
        "Your town looks much smaller, like a single dot inside the larger state",
        "Your town disappears from Earth completely",
      ],
      correct: 1,
    },
    reteach:
      "Stack three paper circles of different sizes on the table to feel how maps nest! The tiny top circle is your Town. Place it on top of the medium circle—that is your State, which holds your town and many neighbor towns. Place both onto the biggest bottom circle—that is your Country, which holds your state and many other states. Smallest on top, medium in the middle, biggest underneath!",
    transfer: {
      setting: "Mailing a postcard",
      prompt:
        "On a postcard address, you write your town name, your state name, and your country name. Which part of that address covers the smallest geographic area?",
      choices: [
        "The town name",
        "The country name",
        "The state name",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look at three zoom-out maps on the easel: Map 1 shows the whole United States, Map 2 shows Main Street and Oak Park in your town, and Map 3 shows your state with highways connecting cities. Which order zooms out from smallest to biggest?",
      choices: [
        "Map 1 (country), then Map 3 (state), then Map 2 (town)",
        "Map 2 (town), then Map 3 (state), then Map 1 (country)",
        "Map 3 (state), then Map 2 (town), then Map 1 (country)",
      ],
      correct: 1,
      rubric: {
        what: "locating town, state, and country across zoom-out maps and ordering them by area",
        notYet:
          "Reverses town and country sizes or confuses a street map with a country map.",
        partly:
          "Identifies town as smallest or country as biggest, then needs one visual ring cue to place state in the middle.",
        yes:
          "Locates town, state, and country on zoom-out maps and orders all three from smallest to biggest area.",
      },
    },
  },

  "aivo.social-studies.2.local-landmark-story": {
    materials: "local landmark photo cards and primary-source plaque fact cards",
    stimulus:
      "Landmark Fact Cards:\n• Card A — Cedar Creek Covered Bridge (1884): Honors the town builders who linked farms to the market across the creek; wooden walls kept rain off wagons.\n• Card B — Clara Barton Park Statue: Honors nurse Clara Barton, who founded the American Red Cross in 1881 to bring care after emergencies.\n• Card C — Rosa Parks Library: Honors civil rights leader Rosa Parks, whose courage in 1955 helped end unfair bus rules.",
    teach:
      "Walk through almost any town and you will spot monuments, historic buildings, parks, or schools named after real people and past events. These landmarks act like outdoor history books! Reading a landmark's plaque or fact card tells us two key things: who or what the landmark honors, and true facts about why their story matters to the community. Looking closely at primary-source plaques helps us remember the people who shaped our neighborhoods.",
    guided: {
      prompt:
        "Read Card A in the Landmark Fact Cards. Who does the Cedar Creek Covered Bridge honor?",
      choices: [
        "The town builders who connected farms to the market in 1884",
        "Astronauts who landed rockets on the Moon",
        "Sailors who crossed the Pacific Ocean",
      ],
      correct: 0,
      hint: "Look right after the word Honors on Card A.",
    },
    practice: {
      prompt:
        "Read Card B about the Clara Barton Park Statue. Which true fact comes directly from the fact card?",
      choices: [
        "Clara Barton built a wooden covered bridge in 1884",
        "Clara Barton drove the first city subway train",
        "Clara Barton founded the American Red Cross in 1881 to help after emergencies",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Use the Landmark Fact Cards to match each local landmark to who or what it honors.",
      pairs: [
        ["Cedar Creek Covered Bridge", "Town builders from 1884"],
        ["Clara Barton Park Statue", "Nurse who founded the American Red Cross"],
        ["Rosa Parks Library", "Civil rights leader who stood up to unfair bus rules"],
      ],
    },
    check: {
      prompt:
        "Read Card C for the Rosa Parks Library. Why did the community name this library after Rosa Parks?",
      choices: [
        "Because she designed covered bridges for horse wagons",
        "To honor her 1955 courage that helped end unfair bus rules",
        "Because she invented electric streetlamps for libraries",
      ],
      correct: 1,
    },
    reteach:
      "When you read any landmark plaque, hunt for two treasure clues! Clue 1 is the Name Clue: look for who or what is being honored right in the title or opening line. Clue 2 is the Action Clue: find one true sentence that tells what that person or group built, started, or changed. Put those two clues together, and you can tell the landmark's story like a museum guide!",
    transfer: {
      setting: "Town square field trip",
      prompt:
        "On a class walk, you read a brass plaque on Lincoln Elementary School: 'Named to honor President Abraham Lincoln, who led the nation and worked to end slavery.' What does this school name honor?",
      choices: [
        "A famous local baker who opened a pie shop",
        "A wooden bridge built across a creek",
        "President Abraham Lincoln and his work to end slavery",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A visitor points to the Cedar Creek Covered Bridge (Card A) and asks what it honors and one true fact about it. Which answer is accurate?",
      choices: [
        "It honors 1884 town builders, and its wooden walls kept rain off crossing wagons",
        "It honors nurse Clara Barton, and it holds emergency medical kits inside",
        "It honors Rosa Parks, and it opened as a public library in 1955",
      ],
      correct: 0,
      rubric: {
        what: "identifying what a landmark honors and stating one true fact from a fact card",
        notYet:
          "Mixes facts from different landmark cards or guesses details not supported by the fact card.",
        partly:
          "Names who a landmark honors accurately, then needs one prompt to locate one supporting fact on the card.",
        yes:
          "Identifies what a local landmark or place name honors and accurately states a true fact from the provided card.",
      },
    },
  },

  "aivo.social-studies.2.task-across-time": {
    materials: "then-and-now daily chore photo pairs and invention spotlight cards",
    stimulus:
      "Daily Chores Across Time:\n• Washing Clothes — Long ago: scrubbed by hand on a ridged wooden washboard in a tub, dried on outdoor rope. Today: cleaned in an electric washing machine and tumble dryer.\n• Getting Water — Long ago: pumped by hand at an outdoor well and carried home in heavy buckets. Today: turned on from an indoor faucet connected to water pipes.",
    teach:
      "Families long ago and families today share many of the same daily chores—washing clothes, cooking meals, and getting clean water—yet tools and inventions have transformed how those chores work! Long ago, washing laundry took hours of scrubbing shirts on a washboard and carrying buckets from an outdoor well. Later inventions like indoor water pipes and electric washing machines saved hours of heavy lifting and changed everyday family routines.",
    guided: {
      prompt:
        "Look at the Daily Chores Across Time card for washing clothes. What invention changed laundry from hand-scrubbing on a washboard to pushing a button?",
      choices: [
        "A wooden clothesline peg",
        "An electric washing machine",
        "A tin bucket with a wire handle",
      ],
      correct: 1,
      hint: "Check the Today side of the Washing Clothes section on the reference card.",
    },
    practice: {
      prompt:
        "Compare getting water long ago with getting water today. Which big change did indoor plumbing pipes and faucets make?",
      choices: [
        "Families can turn a faucet inside instead of hauling heavy buckets from a well",
        "Families must walk farther to a river every morning",
        "People stopped needing drinking water for cooking soup",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each chore tool to whether it shows a daily task Long Ago or Today.",
      pairs: [
        ["Ridged wooden washboard in a metal tub", "Washing clothes — long ago"],
        ["Electric washing machine with spin cycle", "Washing clothes — today"],
        ["Hand-pumped outdoor well and bucket", "Getting water — long ago"],
        ["Indoor kitchen sink faucet and pipes", "Getting water — today"],
      ],
    },
    check: {
      prompt:
        "Long ago, families kept milk cold inside a wooden icebox filled with heavy ice blocks delivered by wagon. What modern kitchen invention changed that daily task?",
      choices: [
        "A hand-cranked butter churn",
        "A wooden washboard and soap bar",
        "An electric refrigerator plugged into the wall",
      ],
      correct: 2,
    },
    reteach:
      "Pick ONE chore—like washing clothes—and ask two questions side by side: How did people do it THEN? How do people do it NOW? Notice what stayed the same (clothes still need soap and water!) and spotlight the tool that changed (wooden washboard swapped for an electric washing machine). Naming the invention tells the exact reason the chore became easier and quicker.",
    transfer: {
      setting: "Grandparents' kitchen talk",
      prompt:
        "Your neighbor explains that when her grandmother was a girl, people swept rugs with a broom and beat dust outside with a wire rug beater. Which invention changed floor cleaning in many homes today?",
      choices: [
        "An electric vacuum cleaner",
        "A backyard rope clothesline",
        "An outdoor hand water pump",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Using the Daily Chores Across Time card, compare how getting water changed between long ago and today and name the tool that made the difference.",
      choices: [
        "Long ago people turned indoor faucets, and today families haul buckets from wells",
        "Long ago people carried buckets from an outdoor well, while today piped faucets bring water indoors",
        "Getting water never changed because nobody has invented water pipes yet",
      ],
      correct: 1,
      rubric: {
        what: "comparing one daily task across two time periods and naming the tool or invention that changed it",
        notYet:
          "Describes only one time period or names an unrelated object rather than the invention that changed the chore.",
        partly:
          "Matches then-and-now chore pictures accurately, then needs one cue to name the specific tool or invention.",
        yes:
          "Compares a daily chore accurately across two eras and names the tool or invention that transformed the work.",
      },
    },
  },

  "aivo.social-studies.2.three-generation-timeline": {
    materials: "three-generation timeline boards and family or community artifact cards",
    stimulus:
      "Sample Three-Generation Timeline (Oldest to Youngest):\n• Generation 1 — Elder / Grandparent (1960s): Played vinyl records on a turntable; mailed handwritten letters.\n• Generation 2 — Parent / Grown-up (1990s): Listened to cassette tapes; unfolded paper road maps in the car.\n• Generation 3 — Child Today (2020s): Streams stories on a tablet; taps digital map apps.",
    teach:
      "A generation is a group of people born and growing up around the same time—such as grandparents or community elders, parents or grown-ups, and kids today. Putting three generations on one timeline lets us see how life, stories, and everyday objects change across roughly sixty years! On our sample timeline, Generation 1 sits on the left as the oldest era, Generation 2 sits in the middle, and Generation 3 sits on the right for kids today.",
    guided: {
      prompt:
        "Look at the Sample Three-Generation Timeline. A family artifact card shows a plastic cassette tape played during car rides in the 1990s. Which generation does this artifact belong to?",
      choices: [
        "Generation 3 — Child Today (2020s)",
        "Generation 1 — Elder / Grandparent (1960s)",
        "Generation 2 — Parent / Grown-up (1990s)",
      ],
      correct: 2,
      hint: "Find the 1990s box in the middle of the three-generation timeline.",
    },
    practice: {
      prompt:
        "According to the Sample Three-Generation Timeline, which artifact belongs on the left side with Generation 1 (1960s)?",
      choices: [
        "A touchscreen tablet streaming audio stories",
        "A vinyl record played on a turntable",
        "A plastic cassette tape from 1995",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Place each family or community story card onto the matching generation on the three-generation timeline.",
      pairs: [
        ["1960s: Mailed handwritten letters to cousins", "Generation 1 (Elder / Grandparent)"],
        ["1990s: Unfolded a paper road map on family trips", "Generation 2 (Parent / Grown-up)"],
        ["2020s: Read e-books on a classroom tablet", "Generation 3 (Child Today)"],
        ["1960s: Listened to a vinyl record turntable", "Generation 1 (Elder / Grandparent)"],
      ],
    },
    check: {
      prompt:
        "A community museum builds a three-generation timeline of Oakville School: 1965 opening day, 1995 new science wing, and 2025 solar garden. Which order places the three generations from oldest to newest?",
      choices: [
        "1965 opening day, then 1995 science wing, then 2025 solar garden",
        "2025 solar garden, then 1965 opening day, then 1995 science wing",
        "1995 science wing, then 2025 solar garden, then 1965 opening day",
      ],
      correct: 0,
    },
    reteach:
      "Think of a three-generation timeline as three stepping stones walking forward in time! Stone 1 is the elder or grandparent generation—the oldest years and earliest stories. Stone 2 is the parent or grown-up generation—the middle years in between. Stone 3 is your generation today—the newest years right now. Check the decade or clue on each story card to drop it onto the right stone.",
    transfer: {
      setting: "Community heritage night",
      prompt:
        "At heritage night, a town elder shares a black-and-white 1968 parade photo, a parent brings a 1996 soccer trophy, and a second grader brings a 2026 class banner. Which item belongs in the middle generation slot?",
      choices: [
        "The 1968 black-and-white parade photo",
        "The 1996 soccer trophy",
        "The 2026 class banner",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Your timeline holds three artifacts: a 1960s rotary telephone, a 1990s cordless home phone, and a 2020s smartphone. Which statement matches an artifact to its generation accurately?",
      choices: [
        "The 1960s rotary telephone belongs to Generation 3 (Child Today)",
        "The 2020s smartphone belongs to Generation 1 (Elder / Grandparent)",
        "The 1960s rotary telephone belongs to Generation 1, the 1990s cordless phone to Generation 2, and the 2020s smartphone to Generation 3",
      ],
      correct: 2,
      rubric: {
        what: "building a three-generation timeline and matching artifacts or stories to the right generation",
        notYet:
          "Places generations out of time order or cannot match a named artifact to its generation.",
        partly:
          "Orders the three generation labels accurately, then needs one date cue to place an artifact card.",
        yes:
          "Constructs a three-generation timeline in chronological order and accurately points to each artifact's generation.",
      },
    },
  },

  "aivo.social-studies.2.cheaper-choice": {
    materials: "paired price-tag item cards, play tokens, and comparison mats",
    teach:
      "Smart shoppers compare prices before handing over their tokens! When two items are almost the same—like two sturdy backpacks of the same size or two equal bags of crisp apples—you look closely at both price tags. The smaller number is the cheaper choice. To figure out how many tokens you saved by picking the cheaper one, subtract the smaller price from the higher price!",
    guided: {
      prompt:
        "Two identical-size school backpacks sit side by side: the Red Backpack costs 9 tokens, and the Blue Backpack costs 6 tokens. Which backpack is cheaper, and how many tokens do you save?",
      choices: [
        "The blue backpack is cheaper, saving 3 tokens",
        "The red backpack is cheaper, saving 6 tokens",
        "Both backpacks cost the same, saving 0 tokens",
      ],
      correct: 0,
      hint: "Compare 6 and 9, then find the difference: 9 minus 6.",
    },
    practice: {
      prompt:
        "A pack of 12 washable markers costs 11 tokens at Shop A and 7 tokens at Shop B. If you pick the cheaper shop, how many tokens do you save?",
      choices: [
        "Pick Shop A and save 7 tokens",
        "Pick Shop B and save 4 tokens",
        "Pick Shop B and save 11 tokens",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each pair of similar priced items to how many tokens you save by choosing the cheaper one.",
      pairs: [
        ["Notebook for 8 tokens vs. Notebook for 5 tokens", "Save 3 tokens"],
        ["Water bottle for 10 tokens vs. Water bottle for 6 tokens", "Save 4 tokens"],
        ["Lunchbox for 9 tokens vs. Lunchbox for 7 tokens", "Save 2 tokens"],
        ["Sketchpad for 12 tokens vs. Sketchpad for 7 tokens", "Save 5 tokens"],
      ],
    },
    check: {
      prompt:
        "A plain lined notebook costs 4 tokens, while a glittery notebook with the exact same pages costs 9 tokens. How many tokens does choosing the plain notebook save?",
      choices: [
        "It saves 4 tokens",
        "It saves 13 tokens",
        "It saves 5 tokens",
      ],
      correct: 2,
    },
    reteach:
      "Line up two rows of real tokens right next to each other to see savings clearly! Build a top row for the higher price—say, 9 tokens—and a bottom row right underneath for the cheaper price—say, 6 tokens. Pair them up one by one from left to right. Every extra token sticking out past the shorter row is the exact number of tokens you keep in your pocket!",
    transfer: {
      setting: "Grocery produce aisle",
      prompt:
        "At the market, a store-brand bag of crisp pears costs 6 tokens, and an equal-size fancy-box pack of pears costs 8 tokens. Which choice saves money, and how much is saved?",
      choices: [
        "Buying the store-brand bag saves 2 tokens",
        "Buying the fancy box saves 6 tokens",
        "Buying the store-brand bag saves 8 tokens",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two rain umbrellas of the same size are on sale: a Striped Umbrella is 12 tokens, and a Solid-Color Umbrella is 7 tokens. Which pick is cheaper, and how many tokens stay in your pocket?",
      choices: [
        "The striped umbrella is cheaper, saving 7 tokens",
        "The solid-color umbrella is cheaper, saving 12 tokens",
        "The solid-color umbrella is cheaper, saving 5 tokens",
      ],
      correct: 2,
      rubric: {
        what: "comparing prices of two similar items, choosing the cheaper one, and calculating tokens saved",
        notYet:
          "Chooses the higher-priced item or adds the two prices together instead of finding the difference.",
        partly:
          "Picks the cheaper item accurately, then needs counters to find how many tokens were saved.",
        yes:
          "Independently identifies the cheaper of two similar items and accurately states how many tokens were saved.",
      },
    },
  },

  "aivo.social-studies.2.ten-day-savings-chart": {
    materials: "ten-day savings charts, goal price tags, and daily sticker markers",
    stimulus:
      "Ten-Day Savings Chart Plan: Goal = 10 tokens in 10 days (saving 1 token each day). Boxes 1 to 10 track each day completed and each token saved.",
    teach:
      "Big savings goals feel much easier when you break them into a ten-day savings chart! Suppose your goal is 10 tokens in 10 days, saving 1 token every day. Each day you add a token, you color one box and check how many days remain out of 10. At a mid-point check—like Day 5—you compare your saved tokens with the day number: 5 saved on Day 5 means right on track, more than 5 means ahead, and fewer than 5 means you need a plan to catch up!",
    guided: {
      prompt:
        "Look at the Ten-Day Savings Chart Plan. It is the end of Day 4, and you have colored 4 boxes on your 10-day chart. How many days are left on the chart?",
      choices: [
        "4 days left",
        "6 days left",
        "10 days left",
      ],
      correct: 1,
      hint: "Start with 10 total days and subtract the 4 days already finished.",
    },
    practice: {
      prompt:
        "At a mid-point check on Day 5 of a 10-day chart (goal: 10 tokens, 1 per day), Leo has saved 5 tokens. What does his chart tell him?",
      choices: [
        "There are 7 days left and he already reached 10 tokens",
        "There are 3 days left and he is behind his daily plan",
        "There are 5 days left and he is right on track",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each mid-point check on a 10-day savings chart (goal: 10 tokens, 1 per day) to its progress status.",
      pairs: [
        ["Day 5 check: 5 tokens saved", "Right on track"],
        ["Day 5 check: 7 tokens saved", "Ahead of plan"],
        ["Day 5 check: 3 tokens saved", "Behind plan — needs catch-up"],
        ["Day 10 check: 10 tokens saved", "Goal reached"],
      ],
    },
    check: {
      prompt:
        "On Day 6 of a 10-day savings chart (1 token per day toward 10 tokens), Priya has saved 4 tokens so far. How many days remain, and is she on track?",
      choices: [
        "4 days left, and she is behind her daily pace because she needs 6 more tokens",
        "6 days left, and she is ahead of her daily pace with 0 tokens left",
        "4 days left, and she is right on track with 4 tokens still to save",
      ],
      correct: 0,
    },
    reteach:
      "Use two simple counts at every check-in on your 10-day chart! First, count the unchecked day numbers from today to Day 10—that tells you the days left. Second, compare the colored token boxes with the remaining boxes needed for your goal. If the tokens you still need match the days left (saving 1 each day), give a thumbs-up—you are right on track!",
    transfer: {
      setting: "Class book-fair savings",
      prompt:
        "Room 8 is tracking a 10-day chart to save 10 tokens for a class board game (1 token each day). At the end of Day 7, seven boxes are filled. How many days and tokens are still left?",
      choices: [
        "7 days left and 7 tokens still needed",
        "5 days left and 2 tokens still needed",
        "3 days left and 3 tokens still needed",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "At a Day 5 mid-point check on a 10-day chart (goal: 10 tokens, 1 per day), Sam has colored 6 token boxes. Which summary reads Sam's chart accurately?",
      choices: [
        "4 days are left, and Sam is behind the plan with 6 tokens left to save",
        "5 days are left, and Sam is ahead of the daily pace with 4 tokens left to save",
        "6 days are left, and Sam has already finished all 10 tokens",
      ],
      correct: 1,
      rubric: {
        what: "tracking savings on a ten-day chart and reporting days left and on-track status at a check-in",
        notYet:
          "Confuses days completed with days left or does not compare saved tokens with the daily goal pace.",
        partly:
          "Counts days left accurately on the chart, then needs one cue to judge whether savings are on track, ahead, or behind.",
        yes:
          "Tracks daily progress on a ten-day chart and accurately reports days left, tokens remaining, and on-track status.",
      },
    },
  },
};
