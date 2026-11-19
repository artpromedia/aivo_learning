/**
 * Wave 1 Grade 2 Reading & Language Arts skill lessons (`reading-g2`).
 *
 * Covers all 33 Grade 2 reading skills across vocabulary, phonics & word recognition,
 * fluency, informational text, and literature. Every lesson follows the full 7-phase
 * instructional arc with read-aloud-friendly, self-paced Grade 2 instruction,
 * concrete materials, bespoke mini-passages (`stimulus`), and accessible rubrics.
 */

export const lessons = {
  // =========================================================================
  // VOCABULARY (8 skills)
  // =========================================================================

  "ccss.ela.2.l.4b": {
    materials: "prefix cards (un-, re-, pre-, dis-), base-word cards, and two-color linking cubes",
    teach:
      "A prefix is a small word part clipped onto the front of a base word to change its meaning. When we put 'un-' in front of 'happy', it means not happy, and when we put 're-' in front of 'tell', it means to tell again. Watch how I place a blue cube for 're-' and a yellow cube for 'pack' to build 'repack', meaning to pack one more time. Knowing just a few prefixes lets you unlock dozens of brand-new words on your own.",
    guided: {
      prompt: "Look at the word 'repaint'. We know 're-' means again and 'paint' is the base word. What does 'repaint' mean?",
      choices: [
        "To paint something again",
        "To wipe paint off a wall",
        "To buy a new brush for art",
      ],
      correct: 0,
      hint: "Put the meaning of the prefix 're-' together with the base word 'paint'.",
    },
    practice: {
      prompt: "Tessa had to untie her muddy shoelace on the porch steps. Based on its prefix and base word, what does 'untie' mean?",
      choices: [
        "Tie a bow two times tightly",
        "Undo or open a tied knot",
        "Tuck a lace inside a sneaker",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each prefix-plus-base word to the meaning its two parts build.",
      pairs: [
        ["retell", "Tell a story one more time"],
        ["preheat", "Warm up an oven beforehand"],
        ["unfair", "Not treating everyone evenly"],
        ["dislike", "Not enjoy something"],
      ],
    },
    check: {
      prompt: "Before baking banana bread, Grandpa read step one: 'Preheat the oven.' What does the prefix 'pre-' tell you about 'preheat'?",
      choices: [
        "Turn the oven off right away",
        "Cool the pan after baking",
        "Heat the oven before putting food inside",
      ],
      correct: 2,
    },
    reteach:
      "Let's try a hands-on way with our two-color cubes. Put your finger over the prefix first so only the base word shows, and say what that base word means. Next, lift your finger to reveal the prefix: 'un-' and 'dis-' flip the word to mean not or the opposite, 're-' means again, and 'pre-' means before. Saying the base meaning and then snapping on the prefix meaning makes the new word clear every time.",
    transfer: {
      setting: "Classroom movie preview",
      prompt: "On Friday afternoon, Ms. Morales said, 'Let's preview our science video before we take notes.' What does 'preview' mean here?",
      choices: [
        "Look at part of the video ahead of time",
        "Skip the video and close the screen",
        "Record a brand-new video together",
      ],
      correct: 0,
    },
    show: {
      prompt: "Sam and Leo disagree about which board game to play during indoor recess. Using the prefix 'dis-' and the base word 'agree', what does 'disagree' mean?",
      choices: [
        "Agree with each other twice",
        "Do not have the same opinion",
        "Wait until later to decide together",
      ],
      correct: 1,
      rubric: {
        what: "combining a known prefix and base word to determine a new word's meaning",
        notYet: "Guesses a meaning from only the base word or an unrelated clue without using the prefix.",
        partly: "Identifies the prefix or base word separately and needs one reminder to blend both meanings.",
        yes: "Accurately combines the prefix meaning and base-word meaning to explain the new word.",
      },
    },
  },

  "ccss.ela.2.l.4c": {
    materials: "root-word family mats, word-part tiles, and colored dry-erase markers",
    teach:
      "Words often travel in families that share the same root word, and a root you already know is a helpful clue to an unfamiliar cousin. Take the word 'addition': if you know addition means putting more together, then 'additional' means extra or added on. When you meet a longer word like 'comfortable' or 'magician', look inside it for a smaller root word you recognize. That root carries its core idea straight into the new family member.",
    guided: {
      prompt: "You already know the word 'comfort' means feeling cozy and at ease. What does the related word 'comfortable' mean in 'a comfortable armchair'?",
      choices: [
        "Hard and bumpy to sit on",
        "Giving a cozy, relaxed feeling",
        "Too tall for a child to climb",
      ],
      correct: 1,
      hint: "Find the root word 'comfort' inside 'comfortable' and bring its cozy meaning along.",
    },
    practice: {
      prompt: "Our class brought additional chairs from the hallway so every grandparent had a seat. Using the root word 'addition', what does 'additional' mean?",
      choices: [
        "Broken and waiting for repair",
        "Stacked neatly in a dark closet",
        "Extra ones added to the group",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Pair each longer word with the known root word that unlocks its meaning.",
      pairs: [
        ["joyful", "Root: joy (full of gladness)"],
        ["bakery", "Root: bake (place where bread is baked)"],
        ["painter", "Root: paint (person who paints pictures)"],
        ["careless", "Root: care (not using careful attention)"],
      ],
    },
    check: {
      prompt: "The poster advertised a 'magician' coming to the town library. How does the root word 'magic' help you figure out what a magician is?",
      choices: [
        "Someone who performs clever magic tricks",
        "A librarian who shelves mystery books",
        "A wooden stage built for puppets",
      ],
      correct: 0,
    },
    reteach:
      "Think of a root word like the trunk of a tree, with related words branching out from it. Draw a circle around the familiar root inside the bigger word, like circling 'help' inside 'helpful' or 'play' inside 'playful'. Ask yourself, 'What does the root mean?' Then see how that root idea fits the sentence around it. Even when the spelling changes slightly at the end, the root family clue still points you to the meaning.",
    transfer: {
      setting: "Neighborhood garden walk",
      prompt: "A garden sign read: 'Please stay on the wooden walkway so young sprouts stay safe.' How does the root word 'walk' explain what a 'walkway' is?",
      choices: [
        "A fence that blocks every visitor",
        "A path made for people to walk along",
        "A watering can kept beside the gate",
      ],
      correct: 1,
    },
    show: {
      prompt: "In science class, Ava read that rain is 'seasonal' in the desert, arriving mostly in late summer. Using the known root word 'season', what does 'seasonal' mean?",
      choices: [
        "Happening inside a kitchen spice jar",
        "Lasting every single afternoon all year",
        "Happening during a particular time of year",
      ],
      correct: 2,
      rubric: {
        what: "using a familiar root word as a clue to the meaning of a related word",
        notYet: "Relies on guessing from the whole sentence without locating or using the shared root word.",
        partly: "Finds the root word inside the longer word and explains the connection with one verbal cue.",
        yes: "Independently uses the familiar root word to figure out and explain the new family word's meaning.",
      },
    },
  },

  "ccss.ela.2.l.4d": {
    materials: "split-apart compound picture puzzles, word-card halves, and magnetic word strips",
    teach:
      "A compound word is made when two smaller words join together to form one brand-new word. You can predict what a compound word means by splitting it between its two parts and putting their ideas together. For example, 'bird' plus 'house' makes 'birdhouse', a little shelter built for birds, and 'book' plus 'shelf' makes 'bookshelf', a shelf that holds books. Sometimes the two parts tell you what something does, and sometimes they tell you where it belongs.",
    guided: {
      prompt: "Split the compound word 'notebook' into its two smaller words: 'note' and 'book'. What is a notebook?",
      choices: [
        "A library full of thick storybooks",
        "A sticker placed on a classroom door",
        "A book of blank pages for writing notes",
      ],
      correct: 2,
      hint: "Say both smaller words—'note' and 'book'—and think about what kind of book holds notes.",
    },
    practice: {
      prompt: "Before stepping into the drizzle, Omar zipped up his raincoat. What do the two parts of 'raincoat' tell you it is?",
      choices: [
        "A coat worn to keep rain off your clothes",
        "A puddle that forms beside the driveway",
        "A wool sweater worn indoors in winter",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each compound word to the meaning predicted from its two smaller words.",
      pairs: [
        ["birdhouse", "A tiny shelter built for birds"],
        ["toothbrush", "A small brush for cleaning teeth"],
        ["campfire", "A fire built outdoors at a camp"],
        ["sailboat", "A boat pushed across water by a sail"],
      ],
    },
    check: {
      prompt: "Maya packed her lunch inside her backpack before walking to the bus stop. Which explanation uses both word parts of 'backpack'?",
      choices: [
        "A heavy trunk kept under a bed",
        "A bag or pack carried on your back",
        "A wooden bench at the back of the bus",
      ],
      correct: 1,
    },
    reteach:
      "When a long word looks crowded, clap once for each smaller word hiding inside it, like 'sun' + 'flower' or 'tree' + 'house'. Pull the two word-card halves slightly apart on the table and picture each word in your mind. Next, slide the cards back together and ask, 'What thing combines both of those ideas?' That simple split-and-combine move works on scores of everyday compound words.",
    transfer: {
      setting: "Family kitchen breakfast",
      prompt: "On Sunday morning, Dad poured batter onto the griddle to make a warm pancake. Using its two smaller words, what does 'pancake' mean?",
      choices: [
        "A tall frosted birthday cake baked in an oven",
        "A metal pan hung on a kitchen hook",
        "A flat cake cooked right in a pan",
      ],
      correct: 2,
    },
    show: {
      prompt: "At the beach museum, Noah read a sign about a 'starfish' clinging to a tide-pool rock. Using the two smaller words inside it, what does 'starfish' predict?",
      choices: [
        "A sea creature shaped like a star",
        "A bright star shining high in the night sky",
        "A fisherman who works after sunset",
      ],
      correct: 0,
      rubric: {
        what: "splitting a compound word into its two parts to predict its meaning",
        notYet: "Focuses on only one half of the compound word or guesses an unrelated object.",
        partly: "Identifies both smaller words and predicts the combined meaning with a prompt.",
        yes: "Splits the compound word independently and explains how both parts build the word's meaning.",
      },
    },
  },

  "ccss.ela.2.l.4e": {
    materials: "printed picture glossary cards, alphabet guide tabs, and a tablet dictionary screen",
    stimulus:
      "Mini-Glossary — Backyard Birds:\n• burrow: a tunnel or hole dug in the ground by an animal.\n• flock: a group of birds traveling or feeding together.\n• perch: 1. to rest or sit on a branch or ledge. 2. a freshwater fish.\n• plumage: all the feathers covering a bird's body.",
    teach:
      "When we meet an unfamiliar word or want to double-check a guess, we can look it up in a glossary at the back of a book or in a beginning dictionary in print or on a screen. Both tools list words in alphabetical order from A to Z so you can jump straight to the first letter. Some words have more than one numbered meaning, like 'perch' in our Mini-Glossary. Always read the sentence again and pick the meaning that makes sense in that exact spot.",
    guided: {
      prompt: "Read this sentence: 'A blue jay flew down to perch on the wooden railing.' Use the Mini-Glossary to choose the meaning of 'perch' that fits.",
      choices: [
        "To rest or sit on a branch or ledge",
        "A freshwater fish swimming in a pond",
        "A tunnel dug deep underground",
      ],
      correct: 0,
      hint: "Check both numbered meanings under 'perch' and see which one a blue jay does on a railing.",
    },
    practice: {
      prompt: "Elena guessed that 'plumage' meant a bird's nest, then checked the Mini-Glossary. What does the glossary show?",
      choices: [
        "Her guess matched the definition of plumage",
        "Plumage means a group of birds flying south",
        "Plumage actually means all the feathers on a bird's body",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each lookup need to the glossary entry or dictionary tool that answers it.",
      pairs: [
        ["Meaning of 'burrow'", "A tunnel or hole dug in the ground"],
        ["Meaning of 'flock'", "A group of birds traveling together"],
        ["First letter to check for 'plumage'", "Alphabet tab P"],
        ["Check a word on a tablet screen", "Digital beginning dictionary search box"],
      ],
    },
    check: {
      prompt: "You want to add the new word 'beak' to the Mini-Glossary in alphabetical order. Where does 'beak' belong?",
      choices: [
        "After the word 'plumage'",
        "Before the word 'burrow'",
        "Between 'flock' and 'perch'",
      ],
      correct: 1,
    },
    reteach:
      "Let's walk through a three-step lookup routine on paper or on a tablet. Step one: spot the first letter of your mystery word and slide your finger to that letter tab—or type the word into the search bar. Step two: read the full definition aloud, checking if there is a Meaning 1 and a Meaning 2. Step three: plug the meaning back into the sentence to make sure it fits smoothly, and adjust your guess if needed.",
    transfer: {
      setting: "School library tablet",
      prompt: "On a library tablet dictionary, Jordan looks up 'bark' for the sentence 'Moss grew on the rough oak bark.' Which dictionary meaning fits?",
      choices: [
        "The tough outer covering of a tree trunk",
        "The sharp sound a playful puppy makes",
        "A tall sailing ship with three masts",
      ],
      correct: 0,
    },
    show: {
      prompt: "Caleb read, 'A noisy flock settled into the maple tree.' He guessed 'flock' meant one loud owl, then checked the Mini-Glossary. What is the right verdict?",
      choices: [
        "Keep his guess because owls live in maple trees",
        "Skip the word because glossaries never cover bird words",
        "Revise his guess because 'flock' means a group of birds together",
      ],
      correct: 2,
      rubric: {
        what: "using a glossary or beginning dictionary to verify and select the fitting word meaning",
        notYet: "Keeps an initial guess without checking the glossary entry or chooses an unfitting numbered meaning.",
        partly: "Locates the entry in the glossary and picks the fitting meaning with one reminder to check context.",
        yes: "Independently locates the glossary or dictionary entry and confirms or revises the meaning to fit the sentence.",
      },
    },
  },

  "ccss.ela.2.l.5": {
    materials: "word-web sorting mats, shade-of-meaning paint chips, and sentence-revision strips",
    teach:
      "Strong readers notice how words connect to real life and how close-meaning words carry slightly different shades. Two words can live in the same neighborhood—like 'damp' and 'soaked', or 'tiptoe' and 'stomp'—yet paint very different pictures in a reader's mind. Today you are in charge of noticing word relationships on your own and fixing any sentence where a near-synonym gives the wrong feeling or picture.",
    guided: {
      prompt: "Read this draft sentence: 'The sleepy kitten stomped quietly onto the velvet pillow.' Which replacement fixes the mismatched shade of meaning?",
      choices: [
        "Swap 'stomped' for 'marched' so the kitten sounds louder",
        "Swap 'stomped' for 'crept' so it fits a quiet, gentle kitten",
        "Swap 'pillow' for 'boulder' so the bed sounds heavy",
      ],
      correct: 1,
      hint: "Think about which movement word actually goes with 'quietly' and a sleepy kitten.",
    },
    practice: {
      prompt: "Look at the word group: 'whisper, murmur, chat, holler'. Which word stands apart from the others in volume?",
      choices: [
        "Holler, because it names a very loud voice",
        "Whisper, because it is used only outdoors",
        "Chat, because it means staying totally silent",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each sentence fix to the word relationship that makes the meaning clear.",
      pairs: [
        ["Replace 'freezing' with 'chilly' for a crisp fall breeze", "Softer shade of cold"],
        ["Group 'crunchy' with pretzels and celery", "Real-life sensory link"],
        ["Pair 'tiny' with 'enormous' on a scale", "Opposite ends of size"],
        ["Replace 'devoured' with 'nibbled' for a shy mouse", "Gentler shade of eating"],
      ],
    },
    check: {
      prompt: "Hannah wrote: 'Because I only had one sip of water, my raincoat was drenched.' Which word should replace 'drenched' if just two drops landed on her sleeve?",
      choices: [
        "Flooded, to show water covered the floor",
        "Soggy, to show the coat dripped puddles",
        "Damp, to show only a small bit of wetness",
      ],
      correct: 2,
    },
    reteach:
      "When you check how words connect, make a quick movie in your head. If a sentence says a tiny butterfly 'crashed' onto a daisy, your mind-movie looks silly because 'crashed' is loud and heavy, while 'landed' or 'fluttered' fits a light butterfly. Ask two questions on your own: 'What real-life things match this word?' and 'Does this word feel too strong, too weak, or just right for the scene?'",
    transfer: {
      setting: "Classroom story editing",
      prompt: "During buddy editing, Mateo reads his line: 'Grandma glared warmly at my birthday card.' Which word fixes the wrong shade so Grandma looks happy?",
      choices: [
        "Frowned, so she looks puzzled by the drawing",
        "Beamed, so she shows a bright, loving smile",
        "Scowled, so she looks upset about the card",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read this sentence: 'After carrying a heavy box up three flights of stairs, Uncle Ray felt slightly sleepy—he was completely exhausted.' Which pair of words best explains how 'sleepy' and 'exhausted' relate?",
      choices: [
        "Both mean tired, and 'exhausted' names a much deeper level of tiredness",
        "They are total opposites because 'exhausted' means bursting with energy",
        "Neither word connects to how a person's body feels after hard work",
      ],
      correct: 0,
      rubric: {
        what: "independently explaining word relationships and repairing mismatched shades of meaning",
        notYet: "Treats close-meaning words as interchangeable or picks a replacement that keeps the mismatch.",
        partly: "Repairs a mismatched sentence or explains a word link when given a hint about intensity.",
        yes: "Independently explains how related words differ in shade and selects accurate replacements in context.",
      },
    },
  },

  "ccss.ela.2.l.5a": {
    materials: "real-life photo cards of foods and classroom textures, sensory word labels, and sorting trays",
    teach:
      "Describing words come alive when we connect them to real things we can taste, touch, hear, see, or smell every day. When you hear the word 'juicy', you might picture a ripe peach or a cold watermelon slice dripping on a summer napkin—not a dry saltine cracker! When you hear 'spicy', you might think of salsa or ginger soup. Linking a describing word to two real things it fits and one thing it does not fit locks that word into your memory.",
    guided: {
      prompt: "Which two real-life foods best match the describing word 'crunchy'?",
      choices: [
        "Warm mashed potatoes and pudding",
        "Ripe banana slices and applesauce",
        "Fresh carrot sticks and toasted pretzels",
      ],
      correct: 2,
      hint: "Picture biting into each food—which pair makes a crisp snap between your teeth?",
    },
    practice: {
      prompt: "Ms. Lin asked for real-life items that feel 'fuzzy'. Which item does NOT belong in the fuzzy tray?",
      choices: [
        "A ripe fuzzy peach skin",
        "A smooth glass drinking cup",
        "A soft winter fleece mitten",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each real-life item into the sensory describing word that fits it best.",
      pairs: [
        ["Ripe orange wedge", "Juicy"],
        ["Bowl of jalapeno salsa", "Spicy"],
        ["Fresh lemon slice", "Sour"],
        ["Honey dripped on a spoon", "Sticky"],
      ],
    },
    check: {
      prompt: "Which classroom item fits the describing word 'smooth' better than 'rough'?",
      choices: [
        "A polished marble countertop",
        "A sheet of coarse brown sandpaper",
        "The bumpy bark of a pine tree",
      ],
      correct: 0,
    },
    reteach:
      "Let's use our five senses to test a describing word like a real scientist. Pick a card—say 'chilly'—and ask, 'Have I ever felt this on my hands or tongue?' An autumn wind and a scoop of mint ice cream feel chilly, while a sunny radiator does not. Testing two 'yes' examples and one 'no' example from your real world helps you truly own every describing word.",
    transfer: {
      setting: "Grocery produce aisle",
      prompt: "At the farmers market, Aria wants to pick a fruit that is both 'sweet' and 'juicy' for a picnic salad. Which choice fits both describing words?",
      choices: [
        "A raw green broccoli floret",
        "A handful of dry roasted almonds",
        "A ripe red strawberry",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which set gives TWO real-life things that are 'soggy' and ONE real-life thing that is NOT soggy?",
      choices: [
        "Soggy: dry chalk and a cardboard box; Not soggy: rain-soaked sneakers",
        "Soggy: cereal left in milk too long and a wet sponge; Not soggy: a crisp tortilla chip",
        "Soggy: a fresh cracker and a pebble; Not soggy: a muddy doormat",
      ],
      correct: 1,
      rubric: {
        what: "connecting sensory describing words to real-life items that do and do not fit",
        notYet: "Matches sensory words to items with unrelated textures or tastes without checking real-life properties.",
        partly: "Gives one real-life example for a describing word and needs support to rule out a non-example.",
        yes: "Consistently connects describing words to accurate real-life examples and clearly identifies non-examples.",
      },
    },
  },

  "ccss.ela.2.l.5b": {
    materials: "four-step paint-strip intensity ladders, verb and adjective cards, and mini scene illustrations",
    teach:
      "Close-meaning verbs and adjectives can sit on a ladder from gentle to strong, or from polite to sharp. Think about 'toss', 'throw', and 'hurl': you gently toss a beanbag to a partner across a rug, you throw a baseball across the field, and you hurl a heavy snowball with all your might. Adjectives work the same way—'thin', 'slender', 'skinny', and 'scrawny' all mean not wide, yet 'slender' sounds graceful while 'scrawny' sounds bony or weak.",
    guided: {
      prompt: "Put these three action words in order from gentlest to strongest force: 'toss', 'throw', and 'hurl'.",
      choices: [
        "toss, then throw, then hurl",
        "hurl, then toss, then throw",
        "throw, then hurl, then toss",
      ],
      correct: 0,
      hint: "Start with the softest underhand flip and end with the most powerful fling.",
    },
    practice: {
      prompt: "A delicate tall vase sat on the shelf beside the window. Which adjective gives a graceful, positive shade of meaning for the vase?",
      choices: [
        "Scrawny, because it sounds bony",
        "Slender, because it sounds tall and graceful",
        "Chunky, because it sounds thick and blocky",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each close-meaning verb to the exact scene its shade fits best.",
      pairs: [
        ["peek", "Take a tiny secret glance around a doorframe"],
        ["stare", "Keep your eyes locked on one spot without blinking"],
        ["nibble", "Take tiny careful bites of a cracker"],
        ["gobble", "Eat a bowl of noodles in big eager mouthfuls"],
      ],
    },
    check: {
      prompt: "During a quiet library visit, Jayden leaned over to tell his friend a secret. Which verb fits this scene better than 'shout' or 'speak'?",
      choices: [
        "Bellow, to fill the whole room",
        "Chatter, to talk nonstop aloud",
        "Whisper, to use a very soft breathy voice",
      ],
      correct: 2,
    },
    reteach:
      "Picture a paint strip from a hardware store: the top square is pale light blue, the middle square is medium blue, and the bottom square is deep midnight blue. Words like 'cool', 'chilly', and 'freezing' climb that exact same ladder! Act out the word with your hands or face—try a tiny 'toss', a regular 'throw', and a giant 'hurl'—and you can feel which rung of the ladder each word belongs on.",
    transfer: {
      setting: "Summer sidewalk weather",
      prompt: "At noon in July, the black playground slide was so hot nobody could touch it. Which shade-of-meaning adjective best matches that intense heat?",
      choices: [
        "Warm, like freshly toasted bread",
        "Scorching, meaning burning hot",
        "Lukewarm, like room-temperature tea",
      ],
      correct: 1,
    },
    show: {
      prompt: "In a story about a tiny stray alley cat that had missed several meals, which word carries the clearest shade of meaning for how thin and underfed it looked?",
      choices: [
        "Scrawny, because it suggests looking bony and underfed",
        "Slender, because it suggests looking sleek and graceful",
        "Plump, because it suggests looking well-fed and round",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing shades of meaning among closely related verbs and adjectives",
        notYet: "Places closely related words in random order or picks a near-synonym that mismatches the scene's intensity.",
        partly: "Orders two of three related words accurately or selects the right shade with a brief comparison cue.",
        yes: "Accurately orders related verbs or adjectives by nuance and selects the exact shade that fits a scene.",
      },
    },
  },

  "ccss.ela.2.l.6": {
    materials: "story vocabulary word wall cards, adjective and adverb color-coded strips, and sentence-building pockets",
    stimulus:
      "Story Snippet — The Lantern Walk:\nOn an autumn night, our class carried glowing paper lanterns along the narrow gravel path. Naima stepped cautiously over wet leaves while Theo eagerly pointed at an enormous harvest moon rising behind the sturdy oak trees.",
    teach:
      "Every time we read a book, listen to a read-aloud, or talk about a project, we collect shiny new words to keep in our own speaking and writing toolkit. Adjectives tell us what a person, place, or thing is like—such as 'glowing', 'enormous', or 'sturdy'—and adverbs tell us how an action happens—such as 'cautiously' or 'eagerly'. Upgrading a plain sentence like 'The dog walked across the bridge' to 'The cheerful puppy stepped cautiously across the narrow bridge' helps your listener picture every detail.",
    guided: {
      prompt: "In 'The Lantern Walk', which word is an adverb that describes HOW Naima stepped over the wet leaves?",
      choices: [
        "Narrow",
        "Cautiously",
        "Enormous",
      ],
      correct: 1,
      hint: "Look for the describing word right after the action verb 'stepped' that tells how she moved.",
    },
    practice: {
      prompt: "Read this plain sentence: 'Ben built a treehouse.' Which upgrade adds a fitting adjective from 'The Lantern Walk' to show the treehouse is strong and safe?",
      choices: [
        "Ben built a soggy treehouse.",
        "Ben built a tiny paper treehouse.",
        "Ben built a sturdy treehouse.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each newly learned word from 'The Lantern Walk' into whether it describes a thing (adjective) or how an action happens (adverb).",
      pairs: [
        ["enormous (harvest moon)", "Adjective describing a thing"],
        ["cautiously (stepped)", "Adverb describing an action"],
        ["glowing (paper lanterns)", "Adjective describing a thing"],
        ["eagerly (pointed)", "Adverb describing an action"],
      ],
    },
    check: {
      prompt: "Which sentence uses the learned adverb 'eagerly' in a way that matches its meaning?",
      choices: [
        "Maya eagerly opened the birthday box to see what was inside.",
        "The eagerly heavy backpack sat still on the floor.",
        "Sam eagerly dragged his feet because he wanted to stay in bed.",
      ],
      correct: 0,
    },
    reteach:
      "Think of adjectives and adverbs as color brushes for plain sentences. First, spot the naming word (noun), like 'moon' or 'lantern', and ask 'What kind?'—that gives you an adjective like 'enormous' or 'glowing'. Next, spot the action word (verb), like 'stepped' or 'pointed', and ask 'How?'—that gives you an adverb like 'cautiously' or 'eagerly'. Try using one new word from a story each day when you talk, sign, write, or tap on your device.",
    transfer: {
      setting: "Science butterfly release",
      prompt: "You want to upgrade the plain sentence 'The butterfly flew onto the flower.' Which version uses a fitting learned adverb to show a soft, careful landing?",
      choices: [
        "The butterfly loudly crashed onto the flower.",
        "The butterfly clumsily rolled onto the flower.",
        "The butterfly gently fluttered onto the flower.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this plain sentence: 'A pumpkin sat on the porch.' Which upgraded sentence uses BOTH a vivid adjective and a fitting adverb accurately?",
      choices: [
        "A pumpkin sat on the porch near the door.",
        "An enormous pumpkin glowed brightly on the porch.",
        "A cautiously pumpkin sat enormous on the porch.",
      ],
      correct: 1,
      rubric: {
        what: "using newly learned adjectives and adverbs accurately to describe things and actions",
        notYet: "Leaves plain sentences unchanged or places an adjective and adverb in mismatched grammar roles.",
        partly: "Adds either a fitting adjective or adverb to a sentence and needs one cue to use both accurately.",
        yes: "Independently upgrades plain sentences with newly learned adjectives and adverbs that match their meaning.",
      },
    },
  },

  // =========================================================================
  // PHONICS & WORD RECOGNITION (5 skills)
  // =========================================================================

  "ccss.ela.2.rf.3": {
    materials: "word-detective strategy bookmark, syllable-scoop marker strips, and magnetic letter tiles",
    teach:
      "By Grade 2, you have a whole word-detective toolkit, and smart readers choose the move that best fits the word in front of them. When you see a familiar prefix or suffix like 're-' or '-ful', peel off the word parts first to read the base word. When you see two chunks with vowels like 'nap-kin' or 'rain-bow', scoop the syllables one at a time. And when you spot a known vowel team or silent-e pattern like 'oa' in 'toast', let that spelling pattern guide the vowel sound.",
    guided: {
      prompt: "You meet the unfamiliar word 'unhelpful' in a chapter book. Which decoding move fits this word best first?",
      choices: [
        "Skip the whole sentence and keep flipping pages",
        "Guess any word that begins with the letter u",
        "Peel off the prefix 'un-' and suffix '-ful' to read 'help'",
      ],
      correct: 2,
      hint: "Look at the beginning and end of 'unhelpful'—do you spot familiar affixes around a short base word?",
    },
    practice: {
      prompt: "While reading a nature book, you meet the word 'tadpole'. Which toolkit strategy helps you decode it cleanly?",
      choices: [
        "Split into two chunks, 'tad' and 'pole', using silent-e for long o",
        "Drop the final e so the second half rhymes with 'doll'",
        "Read only the first three letters and ignore the rest",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each Grade 2 word to the word-study strategy that unlocks it most directly.",
      pairs: [
        ["fearless", "Peel off the suffix '-less'"],
        ["oatmeal", "Scoop two vowel-team chunks: oat + meal"],
        ["preview", "Peel off the prefix 'pre-'"],
        ["bright", "Use the known '-igh' long-i pattern"],
      ],
    },
    check: {
      prompt: "Look at the word 'sailboat'. Which decoding explanation matches how its parts work?",
      choices: [
        "Sound out every single letter as a separate short vowel",
        "Read the two vowel-team chunks 'sail' (long a) and 'boat' (long o)",
        "Treat 'ai' and 'oa' as silent letters you skip completely",
      ],
      correct: 1,
    },
    reteach:
      "Never stare helplessly at a big Grade 2 word—run through our three-stop toolkit bookmark! Stop 1: Do I see a prefix or suffix I know? Frame it and read the base first. Stop 2: Can I scoop the word into syllable chunks, one vowel sound per chunk? Stop 3: Do I spot a spelling team like 'ai', 'oa', 'igh', or silent 'e'? Choosing the right tool turns a tricky word into simple pieces you already know.",
    transfer: {
      setting: "Science poster caption",
      prompt: "On a hallway science poster, you read: 'A caterpillar becomes a butterfly inside a protective shell.' Which strategy best decodes 'carefully' on the next line?",
      choices: [
        "Peel off the suffixes '-ful' and '-ly' from the silent-e base 'care'",
        "Pronounce 'care' with a short a like 'car' and drop the ending",
        "Replace the word with 'colorful' because both have three syllables",
      ],
      correct: 0,
    },
    show: {
      prompt: "You encounter the new word 'sunbeam' in a poem. Which move shows you picked the right decoding strategy and explains why it fits?",
      choices: [
        "Peel off the prefix 'sun-' because 'sun-' always means 'not'",
        "Read it as a one-syllable word by skipping the letters 'ea'",
        "Split it into 'sun' (short u) and 'beam' (long e from vowel team 'ea')",
      ],
      correct: 2,
      rubric: {
        what: "selecting and explaining a fitting Grade 2 decoding strategy for an unfamiliar word",
        notYet: "Guesses from the first letter or applies one fixed habit without inspecting the word's parts.",
        partly: "Decodes the word with a prompt to look for syllable chunks, affixes, or vowel teams.",
        yes: "Independently selects a fitting decoding strategy and explains why it matches the word's structure.",
      },
    },
  },

  "ccss.ela.2.rf.3c": {
    materials: "two-syllable word-split cards, vowel-team highlight strips, and syllable-clapping wooden blocks",
    teach:
      "Many Grade 2 words have two syllables where one or both chunks hold a long vowel sound. Look at 'cupcake': split it between the two consonants into 'cup' (short u) and 'cake' (long a with silent e). Now look at 'rainbow': split it into 'rain' (long a with vowel team 'ai') and 'bow' (long o with 'ow'). Scooping the two chunks and spotting the long-vowel signal—silent e, a vowel team, or an open syllable—helps you read every long-vowel two-syllable word smoothly.",
    guided: {
      prompt: "Look at the two-syllable word 'reptile'. Where should we split it, and which chunk holds the long vowel sound?",
      choices: [
        "Split 'rep-tile'; the second chunk 'tile' has a long i sound",
        "Split 're-ptile'; the first chunk 're' has a short a sound",
        "Split 'rept-ile'; neither chunk has a long vowel sound",
      ],
      correct: 0,
      hint: "Find the two consonants 'p' and 't' in the middle, then look at the silent e on the end.",
    },
    practice: {
      prompt: "Clap and read the word 'homemade'. Which statement is true about its two syllable chunks?",
      choices: [
        "Both chunks have short vowel sounds like 'hop' and 'mad'",
        "Only the first chunk has a silent e at the end",
        "Both chunks hold long vowel sounds: long o in 'home' and long a in 'made'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each two-syllable word to its syllable split and long-vowel chunk.",
      pairs: [
        ["cupcake", "cup / cake (long a in second chunk)"],
        ["rainbow", "rain / bow (long a and long o)"],
        ["sunshine", "sun / shine (long i in second chunk)"],
        ["oatmeal", "oat / meal (long o and long e)"],
      ],
    },
    check: {
      prompt: "In the word 'trombone', which spelling clue tells you the second syllable has a long o sound?",
      choices: [
        "The consonant blend 'tr' at the very front",
        "The silent e at the end of the chunk 'bone'",
        "The letter 'm' sitting in the middle of the word",
      ],
      correct: 1,
    },
    reteach:
      "Let's slow down and tap two wooden blocks—one block for each chunk. Put your finger over the second chunk of 'bed-time' and read the first chunk: 'bed'. Now cover 'bed' and spot the silent e on 'time', which makes the i say its own name: 'time'. Slide both blocks together and blend: 'bedtime'! Doing one chunk at a time keeps long vowels from hiding in the middle of a longer word.",
    transfer: {
      setting: "Backyard nature journal",
      prompt: "While writing about the pond, Maya reads the word 'pinecone' on a field guide. How do the two chunks sound when blended?",
      choices: [
        "Long i in 'pine' and long o in 'cone'",
        "Short i like 'pin' and short o like 'cot'",
        "Long a in 'pine' and short u in 'cone'",
      ],
      correct: 0,
    },
    show: {
      prompt: "Look at the word 'teacup'. Where do the two syllables split, and which chunk carries the long vowel sound?",
      choices: [
        "Split 'teac-up'; the second chunk has a long u sound",
        "Split 'te-acup'; both chunks carry short a sounds",
        "Split 'tea-cup'; the first chunk 'tea' carries a long e sound",
      ],
      correct: 2,
      rubric: {
        what: "splitting and decoding regularly spelled two-syllable words with long vowels",
        notYet: "Reads both syllables with short vowels or splits chunks mid-vowel-team.",
        partly: "Splits the word into two chunks and decodes the long vowel with one reminder about silent e or vowel teams.",
        yes: "Accurately splits two-syllable words, identifies the long-vowel chunk, and reads the whole word smoothly.",
      },
    },
  },

  "ccss.ela.2.rf.3d": {
    materials: "three-box word-frame mats (prefix, base, suffix), colored plastic chips, and affix word cards",
    teach:
      "Long words with prefixes and suffixes become easy to sound out when you frame each piece in order: prefix first, base word in the middle, and suffix last. Watch with 'unkind': box one holds 'un-', box two holds 'kind', and together they read 'unkind'. With 'hopeful', box two holds 'hope' and box three holds '-ful'. Even a three-part word like 'unhelpful' breaks cleanly into 'un' + 'help' + 'ful' so you never have to guess.",
    guided: {
      prompt: "Frame the word 'hopeful' on our three-box mat. Which pieces fill the base-word box and the suffix box?",
      choices: [
        "Base 'hop' and suffix '-eful'",
        "Base 'hope' and suffix '-ful'",
        "Prefix 'ho-' and base 'peful'",
      ],
      correct: 1,
      hint: "Look for the familiar suffix '-ful' at the end and notice the silent e on the base word before it.",
    },
    practice: {
      prompt: "How do the three word-frame boxes split the word 'unhelpful' so you can read each part in order?",
      choices: [
        "Prefix 'un-' + base 'help' + suffix '-ful'",
        "Prefix 'unh-' + base 'elp' + suffix '-ful'",
        "Prefix 'un-' + base 'helpful' + no suffix",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each printed word to its framed affix and base-word parts.",
      pairs: [
        ["unkind", "prefix un- + base kind"],
        ["cheerful", "base cheer + suffix -ful"],
        ["rewrite", "prefix re- + base write"],
        ["thankless", "base thank + suffix -less"],
      ],
    },
    check: {
      prompt: "You see the word 'playfully' in a story about otters. Which word sits in the middle base-word box after you peel off both suffixes?",
      choices: [
        "The chunk 'ful'",
        "The chunk 'ally'",
        "The base word 'play'",
      ],
      correct: 2,
    },
    reteach:
      "Take three colored chips and slide them under the word as you read from left to right. A green chip goes under a front prefix like 'un-', 're-', or 'pre-'. A yellow chip goes under the base word in the center. A blue chip goes under a tail suffix like '-ful', '-less', '-ly', or '-er'. Tap green, yellow, blue, then sweep your finger across to blend the full word cleanly.",
    transfer: {
      setting: "Classroom helper chart",
      prompt: "On the classroom job chart, one line reads: 'Line leaders walk gently and stay respectful.' Which parts make up 'respectful'?",
      choices: [
        "Base 'respect' + suffix '-ful'",
        "Prefix 'res-' + base 'pectful'",
        "Base 'spec' + suffix '-tful'",
      ],
      correct: 0,
    },
    show: {
      prompt: "Frame the word 'repacking' into prefix, base word, and suffix before reading it aloud. Which breakdown is accurate?",
      choices: [
        "Prefix 'rep-' + base 'ack' + suffix '-ing'",
        "Prefix 're-' + base 'pack' + suffix '-ing'",
        "No prefix + base 'repack' + suffix '-ng'",
      ],
      correct: 1,
      rubric: {
        what: "framing and decoding words built with common prefixes and suffixes",
        notYet: "Attempts to decode letter by letter without separating common prefixes or suffixes.",
        partly: "Frames either the prefix or suffix cleanly and reads the full word with a cue on the second affix.",
        yes: "Accurately frames prefix, base word, and suffix in order and decodes the whole word smoothly.",
      },
    },
  },

  "ccss.ela.2.rf.3e": {
    materials: "sound-sorting pocket chart, dual-sound vowel cards, and picture-word clue tiles",
    teach:
      "In English, some letter teams are flexible—they have a most common sound and a second almost-regular sound that shows up in plenty of Grade 2 words! For instance, 'ea' often says long e like in 'leaf', yet in words like 'bread' and 'head' it says short e. The letters 'oo' say /oo/ as in 'moon' and also /ŏŏ/ as in 'book', while 'ow' can say long o in 'snow' or /ou/ in 'clown'. Even the letter 'y' inside a word like 'gym' says short i! When the first sound you try doesn't make a real word, flex to its partner sound.",
    guided: {
      prompt: "In the sentence 'Put on your warm sweater before going outside,' what vowel sound does 'ea' make in 'sweater'?",
      choices: [
        "Long a like in 'great'",
        "Long e like in 'sweet'",
        "Short e like in 'bread'",
      ],
      correct: 2,
      hint: "Say 'sweeter' and then flex the 'ea' to the short e sound in 'bread'—which one is a cozy shirt?",
    },
    practice: {
      prompt: "Which word has the SAME 'ow' vowel sound as 'snow' rather than 'cow'?",
      choices: [
        "brown",
        "crow",
        "clown",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each word into the sound its shared spelling pattern makes.",
      pairs: [
        ["head", "ea says short e (like bread)"],
        ["bead", "ea says long e (like leaf)"],
        ["book", "oo says short oo (like wood)"],
        ["spoon", "oo says long oo (like moon)"],
      ],
    },
    check: {
      prompt: "Read the sentence: 'Our class played kickball in the gym.' What sound does the letter 'y' make in 'gym'?",
      choices: [
        "Short i, the same vowel sound as 'him'",
        "Long i, the same vowel sound as 'fly'",
        "Long e, the same vowel sound as 'baby'",
      ],
      correct: 0,
    },
    reteach:
      "Think of flexible letter teams as having a Plan A sound and a Plan B sound. Put 'bread' and 'leaf' side by side on the pocket chart: both wear the exact same 'ea' letters, yet your ear hears two different vowel sounds! If Plan A makes a nonsense word when you read—like calling a loaf of 'bread' a 'breed'—smile and flip straight to Plan B. That 'flex the vowel' move works with 'ea', 'oo', 'ow', and 'y'.",
    transfer: {
      setting: "Kitchen recipe card",
      prompt: "On a pancake recipe card, you read: 'Spread soft butter on warm toast.' Which word shares the short-e 'ea' sound found in 'spread'?",
      choices: [
        "cream",
        "feather",
        "peach",
      ],
      correct: 1,
    },
    show: {
      prompt: "Look at these four words: 'hood', 'brook', 'stool', 'stood'. Which word belongs in a DIFFERENT 'oo' sound group from the other three?",
      choices: [
        "hood, because 'oo' matches 'wood'",
        "brook, because 'oo' matches 'book'",
        "stool, because 'oo' says the long sound in 'moon'",
      ],
      correct: 2,
      rubric: {
        what: "decoding and sorting words with common variable spelling-sound patterns",
        notYet: "Applies only one sound to 'ea', 'oo', 'ow', or 'y' and does not flex when a non-word results.",
        partly: "Flexes to the alternate sound when cued and sorts most shared-spelling words accurately.",
        yes: "Independently reads variable-pattern words and sorts shared letter patterns into accurate sound groups.",
      },
    },
  },

  "ccss.ela.2.rf.3f": {
    materials: "heart-word flash cards with marked tricky letters, sand tracing tray, and sentence strip frames",
    teach:
      "Some common Grade 2 words—like 'against', 'enough', 'busy', and 'laugh'—have one tricky part that does not follow our usual phonics rules. We call these heart words because most of the letters play by the rules, and we learn the one sneaky part by heart! Look at 'busy': the 'b', 's', and 'y' make regular sounds, while the 'u' plays a trick by saying short i. In 'enough', the 'gh' at the end makes the /f/ sound. Spotting the exact tricky part makes memorizing the whole word much easier.",
    guided: {
      prompt: "Look closely at the tricky word 'enough'. Which letters at the end surprise us by making the /f/ sound?",
      choices: [
        "The letters 'gh'",
        "The letters 'en'",
        "The letters 'ou'",
      ],
      correct: 0,
      hint: "Say 'enough' slowly and listen for the /f/ sound at the very end—which two letters spell it?",
    },
    practice: {
      prompt: "Read this sentence carefully: 'We leaned our wet umbrellas ____ the hallway wall.' Which tricky Grade 2 word fits and is spelled accurately?",
      choices: [
        "agenst",
        "against",
        "aginst",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Grade 2 tricky word to the sneaky spelling part we remember by heart.",
      pairs: [
        ["busy", "The 'u' says short i (/ĭ/)"],
        ["laugh", "The 'gh' says /f/ at the end"],
        ["island", "The 's' stays completely silent"],
        ["answer", "The 'w' stays completely silent"],
      ],
    },
    check: {
      prompt: "Which sentence uses the irregular Grade 2 word 'enough' accurately?",
      choices: [
        "A small brown enough hopped across the garden path.",
        "Please enough your heavy winter coat on the hook.",
        "There are enough paintbrushes for every student at our table.",
      ],
      correct: 2,
    },
    reteach:
      "Don't try to memorize a tricky word as one blurry picture—map the regular letters first and draw a tiny heart ONLY over the rule-breaking part! For 'friend', 'f-r', 'n-d' all behave normally, so we put one heart over 'ie' saying short e. For 'build', 'b', 'l', 'd' behave normally, so we put one heart over the silent 'u'. Tracing the word in sand while naming the heart part locks it into your reading memory.",
    transfer: {
      setting: "Classroom riddle card",
      prompt: "On the morning message board, Ms. Patel wrote: 'Raise your hand when you are ready to share your ____.' Which tricky word with a silent 'w' completes the sentence?",
      choices: [
        "window",
        "wonder",
        "answer",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this sentence: 'The ____ bee buzzed from clover to clover until it collected ____ nectar.' Which pair of Grade 2 tricky words completes the sentence accurately?",
      choices: [
        "busy and enough",
        "island and laugh",
        "against and answer",
      ],
      correct: 0,
      rubric: {
        what: "recognizing and reading Grade 2 irregularly spelled words in isolation and in sentences",
        notYet: "Attempts to decode irregular words purely phonetically without recalling the memorized tricky part.",
        partly: "Reads several taught Grade 2 tricky words accurately and needs one reminder on the silent or unexpected letters.",
        yes: "Consistently recognizes Grade 2 irregular words and reads them accurately inside connected sentences.",
      },
    },
  },

  // =========================================================================
  // FLUENCY (2 skills)
  // =========================================================================

  "ccss.ela.2.rf.4a": {
    materials: "multi-paragraph reading folder, purpose-check sticky flags, and a read-aloud tracking ruler",
    stimulus:
      "The School Compost Bin\nParagraph 1: Every Tuesday after lunch, Room 204 saves apple cores, banana peels, and torn brown napkins in a green bucket. We leave out cheese, meat, and plastic wrappers so the pile stays healthy.\nParagraph 2: Outside by the fence, Mr. Vega helps us tip the scraps into a wooden compost bin and cover them with dry autumn leaves. Earthworms and tiny helpers slowly break the scraps into dark, crumbly soil.\nParagraph 3: By April, that rich compost gets scooped around our class tomato sprouts. The scraps from last fall help grow the snacks we will pick before summer.",
    teach:
      "When you open a longer Grade 2 text with several paragraphs, set a clear purpose before you begin—such as finding out how a project works or enjoying a story's adventure. Read at your own comfortable pace, aloud, silently, or with a reading device, pausing at the end of each paragraph to picture what just happened. Connecting Paragraph 1, Paragraph 2, and Paragraph 3 together lets you own the meaning of the whole text from start to finish.",
    guided: {
      prompt: "Before reading 'The School Compost Bin', suppose your goal is to learn how lunch scraps turn into garden soil. Which paragraph explains what breaks the scraps down?",
      choices: [
        "Paragraph 1, about sorting trays at lunch",
        "Paragraph 2, about covering scraps with leaves for earthworms",
        "Paragraph 3, about picking ripe tomatoes in summer",
      ],
      correct: 1,
      hint: "Scan the middle paragraph to see what happens outside by the fence.",
    },
    practice: {
      prompt: "Looking across ALL three paragraphs of 'The School Compost Bin', what big cycle does the whole text show?",
      choices: [
        "Classroom lunch scraps are saved, broken into rich soil, and used to grow new tomatoes",
        "Students stop eating apples and bananas so the lunchroom trash stays empty",
        "Mr. Vega builds a brand-new wooden fence around the playground every April",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each paragraph of 'The School Compost Bin' to the main job it does in the text.",
      pairs: [
        ["Paragraph 1", "Tells which lunch scraps go in the green bucket"],
        ["Paragraph 2", "Explains how worms turn scraps and leaves into soil"],
        ["Paragraph 3", "Shows how the finished compost helps tomato sprouts grow"],
        ["Whole text purpose", "Explains a full school recycling cycle from fall to spring"],
      ],
    },
    check: {
      prompt: "Why does Room 204 leave cheese, meat, and plastic wrappers out of the green bucket?",
      choices: [
        "Because cheese and meat belong in the tomato garden right away",
        "Because the green bucket is too small to hold more than three peels",
        "So the compost pile stays healthy while breaking down",
      ],
      correct: 2,
    },
    reteach:
      "Reading a multi-paragraph page feels calmer when you use a tracking ruler and place one sticky flag beside each paragraph. After Paragraph 1, say in five words what happened—'Save healthy lunch scraps.' After Paragraph 2, add the next link—'Worms turn scraps to soil.' After Paragraph 3, close the loop—'Soil feeds spring tomatoes.' Checking your reading goal at the end proves you truly understood the whole piece.",
    transfer: {
      setting: "Classroom pet care sheet",
      prompt: "Before reading a three-paragraph care guide titled 'Caring for Our Class Hermit Crab', which reading purpose fits the text best?",
      choices: [
        "Learning how to set up water, food, and extra shells safely",
        "Memorizing a rhyming poem about ocean waves",
        "Finding the bus schedule for a field trip to the zoo",
      ],
      correct: 0,
    },
    show: {
      prompt: "Suppose your purpose for reading 'The School Compost Bin' was to start a similar bin for your family. Which detail across the whole text would you need to follow?",
      choices: [
        "Scoop fresh apple cores directly onto tomato leaves on Tuesday afternoon",
        "Collect fruit scraps and paper, layer with dry leaves outdoors, and wait for rich soil by spring",
        "Wrap every banana peel tightly in plastic before placing it beside the fence",
      ],
      correct: 1,
      rubric: {
        what: "reading a multi-paragraph Grade 2 text with purpose and demonstrating whole-text comprehension",
        notYet: "Recalls one isolated detail without connecting ideas across paragraphs or matching a reading purpose.",
        partly: "Answers single-paragraph questions accurately and connects the whole text with a guiding prompt.",
        yes: "Reads a multi-paragraph text at their own pace, names a fitting purpose, and synthesizes details across paragraphs.",
      },
    },
  },

  "ccss.ela.2.rf.4c": {
    materials: "bookmark checklist ('Does it look right? Does it sound right? Does it make sense?'), colored reading window, and practice sentence strips",
    stimulus:
      "A Morning at the Creek\nDev pulled on his tall rubber boots and stepped carefully onto the muddy bank. A shiny green frog sat motionless on a flat mossy rock near the reeds. When Dev knelt down to sketch the frog in his pad, it leaped into the cool water with a loud plop.",
    teach:
      "Great readers act like careful pilots who check their instruments while they read. If a word slips out wrong—say you read 'muddy bake' instead of 'muddy bank'—your brain sends up a gentle signal: 'Wait, a muddy bake does not make sense!' Instead of pushing past the bump, pause, look back at the letters, check the rest of the sentence, and reread smoothly from the start of the line. Making self-checking a habit keeps every story and fact text crystal clear.",
    guided: {
      prompt: "Suppose you read aloud: 'Dev pulled on his tall rubber boats and stepped onto the muddy bank.' Which clue tells you to stop and fix 'boats'?",
      choices: [
        "You cannot wear boats on your feet, and 'boots' fits both the letters and meaning",
        "The word 'muddy' never appears in stories about creeks",
        "Dev should not be wearing anything on his feet near water",
      ],
      correct: 0,
      hint: "Ask yourself, 'Does pulling rubber boats onto your feet make sense?' Then recheck the letters b-o-o-t-s.",
    },
    practice: {
      prompt: "In 'A Morning at the Creek', Maya first read 'flat messy rock', then paused and reread the sentence. What is the best self-correction?",
      choices: [
        "Change 'rock' to 'sock' so the line sounds funny",
        "Fix 'messy' to 'mossy', because creek rocks often have soft green moss",
        "Leave 'messy' alone so she does not have to reread",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each reading slip to the repaired word that makes sense in the sentence.",
      pairs: [
        ["'near the reads' -> creek plants", "reeds"],
        ["'sketch the frog in his pan' -> drawing book", "pad"],
        ["'sat motionless on a flat rock' -> still", "Check context: frog didn't move until Dev knelt"],
        ["'loud plop' read as 'loud plod' -> splash sound", "plop"],
      ],
    },
    check: {
      prompt: "What should a reader do right after fixing a misread word in the middle of a sentence?",
      choices: [
        "Close the book immediately and start a different story",
        "Skip the next two sentences to make up for stopping",
        "Reread the whole sentence smoothly so the full meaning clicks back together",
      ],
      correct: 2,
    },
    reteach:
      "Keep our three-question bookmark beside your page whenever you read: (1) Does it look right? Check the letters carefully. (2) Does it sound right? Would we say it that way in English? (3) Does it make sense with the rest of the sentence? Even grown-up readers catch small slips and back up two words to reread—stopping to fix meaning is the mark of a strong reader!",
    transfer: {
      setting: "Library storybook corner",
      prompt: "While reading a library book, Amir reads: 'The hungry squirrel carried a large acorn up the tall oak truck.' Which self-correction repairs the meaning?",
      choices: [
        "Keep 'truck' because squirrels drive trucks in real woods",
        "Reread and fix 'truck' to 'trunk', matching the letters and an oak tree",
        "Change 'oak' to 'boat' so the squirrel climbs a ship",
      ],
      correct: 1,
    },
    show: {
      prompt: "A reader reads the last sentence of 'A Morning at the Creek' as: 'When Dev knelt down to scratch the frog in his pad, it leaped into the cool water.' Which repair shows strong self-monitoring?",
      choices: [
        "Notice 'scratch a frog in a pad' makes no sense, recheck the letters, and reread 'sketch the frog in his pad'",
        "Keep reading 'scratch' because both words start with the letter s",
        "Delete the word 'pad' from the sentence so 'scratch the frog' sounds shorter",
      ],
      correct: 0,
      rubric: {
        what: "using sentence context to catch miscues, self-correct words, and reread for meaning",
        notYet: "Reads past meaning-breaking miscues without pausing or rereading when a sentence stops making sense.",
        partly: "Catches a miscue when prompted to check meaning and rereads the corrected word.",
        yes: "Independently uses context and letter clues to catch miscues, fix words, and reread for repaired meaning.",
      },
    },
  },

  // =========================================================================
  // INFORMATIONAL TEXT (9 skills)
  // =========================================================================

  "ccss.ela.2.ri.1": {
    materials: "six-question cards (Who, What, Where, When, Why, How), highlighter tape, and printed fact-passage sheets",
    stimulus:
      "How Sea Otters Stay Cozy\nSea otters live in cold ocean water along the rocky Pacific coast. Unlike whales, otters do not have a thick layer of blubber to stay warm. Instead, they grow the thickest fur of any animal on Earth, trapping tiny pockets of air close to their skin. Every day, an otter grooms its coat by rubbing and blowing air into its fur so cold water cannot reach its body. When it is time to nap, a sea otter wraps long strands of kelp around itself like a blanket so the waves will not drift it away.",
    teach:
      "Asking and answering 'who', 'what', 'where', and 'when' gets us started with a fact text, and asking 'why' and 'how' takes us deeper into how the world really works! Whenever you answer a question about an informational passage, act like a detective and point straight to the sentence that proves your answer. In 'How Sea Otters Stay Cozy', the text does not just name where otters live—it tells HOW they stay warm and WHY they wrap themselves in kelp.",
    guided: {
      prompt: "Use 'How Sea Otters Stay Cozy' to answer this HOW question: How does a sea otter keep icy ocean water from reaching its skin?",
      choices: [
        "By rubbing and blowing tiny air pockets into its thick fur coat",
        "By growing a thick layer of whale blubber each winter",
        "By sleeping on warm dry sand far inland every night",
      ],
      correct: 0,
      hint: "Look at the third and fourth sentences to see what the otter does with its fur every day.",
    },
    practice: {
      prompt: "Answer this WHY question using a detail from the passage: Why does a sea otter wrap long strands of kelp around itself at naptime?",
      choices: [
        "So hungry whales cannot spot its brown tail",
        "So ocean waves will not drift it away while it sleeps",
        "So it can eat the kelp stems while swimming deep underwater",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each question word to the exact key detail from 'How Sea Otters Stay Cozy' that answers it.",
      pairs: [
        ["Where do sea otters live?", "Cold ocean water along the rocky Pacific coast"],
        ["When does an otter wrap in kelp?", "When it is time to take a nap"],
        ["What traps warmth near the skin?", "The thickest fur of any animal on Earth"],
        ["Why do otters groom daily?", "To trap air pockets so cold water stays out"],
      ],
    },
    check: {
      prompt: "Which question is a strong WHY question that can be answered directly with details from 'How Sea Otters Stay Cozy'?",
      choices: [
        "What color are a sea otter's whiskers?",
        "How many miles wide is the Pacific Ocean?",
        "Why do sea otters rely on thick fur instead of blubber to stay warm?",
      ],
      correct: 2,
    },
    reteach:
      "Put our six question cards in two rows on the table: 'Who, What, Where, When' on top, and 'Why, How' on the bottom. 'Why' always asks for a reason—listen for clue words like 'because' or 'so' in the text. 'How' asks for the way something happens—listen for action words like 'by rubbing and blowing'. Lay a strip of highlighter tape right under the proving sentence so anyone can see your evidence.",
    transfer: {
      setting: "Aquarium exhibit plaque",
      prompt: "An aquarium sign says: 'Penguins huddle tightly together in icy Antarctic storms so body heat stays trapped inside the group.' Which answer correctly explains WHY penguins huddle?",
      choices: [
        "To trap body heat inside the group during icy storms",
        "To search the snow for shiny smooth pebbles",
        "To hide from warm tropical sunshine at noon",
      ],
      correct: 0,
    },
    show: {
      prompt: "A classmate asks: 'How do sea otters stay in one place while napping, and why do they need to?' Which answer backs BOTH parts with details from the text?",
      choices: [
        "They dive to the rocky floor so whales cannot wake them up",
        "They wrap long strands of kelp around themselves so ocean waves will not drift them away",
        "They climb onto flat icebergs so their thick fur stays dry in the wind",
      ],
      correct: 1,
      rubric: {
        what: "asking and answering who, what, where, when, why, and how questions backed by text details",
        notYet: "Answers from background guesses rather than locating proving details in the informational text.",
        partly: "Answers who/what/where questions accurately and answers why/how questions with a cue to reread.",
        yes: "Independently asks and answers why, how, and key-detail questions while citing exact text evidence.",
      },
    },
  },

  "ccss.ela.2.ri.10": {
    materials: "three-genre fact-text folders (history, science, and how-to), sticky notes, and a reading-strategy chart",
    stimulus:
      "Three Fact Snippets:\n• [Science] Honeybees beat their wings about 200 times each second, creating the buzz we hear as they carry golden pollen between blossoms.\n• [History] In 1903, Orville and Wilbur Wright tested their wood-and-cloth flyer on the windy sand dunes of Kitty Hawk, staying aloft for twelve seconds on the first flight.\n• [How-To] To fold a paper seed packet, fold a square sheet in half diagonally, fold each side corner across the center, and tuck the top flap down tightly so no seeds spill out.",
    teach:
      "In Grade 2, you are growing ready to read real informational texts across three exciting worlds: science, history, and technical how-to guides! Each kind of fact text asks your brain to notice slightly different things. In a science text, you track how nature works; in a history text, you track real people, places, and dates from the past; and in a how-to guide, you follow clear steps in order. Take your time, use sticky notes when a stretch gets challenging, and notice how much you can understand on your own!",
    guided: {
      prompt: "Look at the History snippet about the Wright brothers. What detail tells you WHEN and WHERE their first flight happened?",
      choices: [
        "In 200 seconds inside a flower garden",
        "In 1903 on the windy sand dunes of Kitty Hawk",
        "In 1993 on a wooden classroom desk",
      ],
      correct: 1,
      hint: "Find the snippet labeled [History] and spot the year and the place name.",
    },
    practice: {
      prompt: "Read the How-To snippet carefully. Why should you tuck the top flap down tightly at the end?",
      choices: [
        "To make the paper buzz like a honeybee",
        "To help the paper glide across windy dunes",
        "So none of the seeds spill out of the packet",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each Grade 2–3 fact reading task into the kind of informational text it belongs to.",
      pairs: [
        ["Why honeybees make a buzzing sound", "Science text"],
        ["What the Wright brothers tested in 1903", "History text"],
        ["How to fold a paper seed packet step by step", "Technical how-to text"],
        ["How golden pollen travels between blossoms", "Science text"],
      ],
    },
    check: {
      prompt: "According to the Science snippet, what causes the buzzing sound we hear when a honeybee visits flowers?",
      choices: [
        "The honeybee beating its wings about 200 times every second",
        "Golden pollen rattling inside the hollow flower stem",
        "Wind blowing across dry paper seed packets",
      ],
      correct: 0,
    },
    reteach:
      "When you pick up a harder Grade 2–3 fact text, ask yourself first: 'Is this science, history, or how-to?' That one question sets your brain's map! For science, hunt for causes and nature facts; for history, circle dates, names, and big moments; for how-to, number the action verbs in order. Pausing to jot a three-word sticky note after each section lets you handle tougher texts with calm confidence.",
    transfer: {
      setting: "Children's magazine rack",
      prompt: "At the library, Nora picks up an article titled 'How Braille Dots Opened Books for Blind Readers in 1824'. Which kind of fact text is it, and what should she track?",
      choices: [
        "A how-to cooking recipe; track oven temperatures",
        "A history text; track the person, date, and big change it brought",
        "A science weather chart; track daily rainfall inches",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare what a reader learns from ALL three Fact Snippets together. Which statement accurately matches each snippet to its key idea?",
      choices: [
        "Science tells when airplanes flew, History explains seed folding, and How-To counts bee wings",
        "All three snippets give step-by-step folding directions for an art project",
        "Science explains bee wing buzz, History recounts the 1903 Wright flight, and How-To gives seed-packet steps",
      ],
      correct: 2,
      rubric: {
        what: "reading and demonstrating comprehension across Grade 2-3 science, history, and technical texts",
        notYet: "Confuses details across text genres or requires full read-aloud re-explanation to state key facts.",
        partly: "Shows clear comprehension of one or two fact genres and uses brief scaffolding on denser vocabulary.",
        yes: "Independently reads and demonstrates accurate comprehension across history, science, and how-to texts.",
      },
    },
  },

  "ccss.ela.2.ri.3": {
    materials: "numbered chain-link sequence cards, paper clips to link steps, and a cause-and-effect strip chart",
    stimulus:
      "Making Maple Syrup\nFirst, in late winter when daytime air warms above freezing, sugary sap begins flowing upward inside sugar maple trees. Next, farmers drill a small hole in each trunk and tap in a metal spout so clear sap drips into a bucket. After the buckets fill, workers haul the sap to a sugarhouse and boil it in wide flat pans. As steam rises away, the watery sap thickens into sweet amber syrup ready to pour into clean jars.",
    teach:
      "In informational texts, events, science ideas, and how-to steps link together like a metal chain—each link makes the next link possible! In 'Making Maple Syrup', warm late-winter days cause sap to flow; flowing sap lets farmers collect it through spouts; and boiling the collected sap lets steam rise away so thick syrup remains. Asking 'What had to happen right before this?' and 'What would break if a step went missing?' shows you understand the whole chain.",
    guided: {
      prompt: "In 'Making Maple Syrup', what connects warming daytime air in late winter to farmers tapping metal spouts into the trees?",
      choices: [
        "Warm air dries the buckets on the porch",
        "Warm air turns the metal spouts sweet",
        "Warm air starts the sugary sap flowing upward inside the trunks",
      ],
      correct: 2,
      hint: "Read the very first sentence to see what the warm air causes inside the maple trees.",
    },
    practice: {
      prompt: "What would happen to the maple syrup process if workers skipped the boiling step in the sugarhouse?",
      choices: [
        "The sap would stay thin and watery instead of thickening into sweet syrup",
        "The sugar maple trees would stop growing green leaves in spring",
        "The metal spouts would pop out of the tree trunks on their own",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each link in 'Making Maple Syrup' to its place in the chain from first to last.",
      pairs: [
        ["Warm late-winter days start sap flowing", "Link 1: Nature starts the flow"],
        ["Farmers drill holes and tap in metal spouts", "Link 2: Sap drips into buckets"],
        ["Workers boil watery sap in wide flat pans", "Link 3: Steam rises and sap thickens"],
        ["Workers pour sweet amber syrup into clean jars", "Link 4: Finished syrup is stored"],
      ],
    },
    check: {
      prompt: "Which signal phrase in 'Making Maple Syrup' shows that hauling sap to the sugarhouse depends on collecting it first?",
      choices: [
        "Inside sugar maple trees",
        "After the buckets fill",
        "Into clean jars",
      ],
      correct: 1,
    },
    reteach:
      "Clip our sequence cards together with real paper clips so you can feel how one step pulls the next! Hold Link 1 ('Warm days make sap flow') and pull gently—now Link 2 ('Collect sap in buckets') can happen. Take out Link 3 ('Boil the sap') and look at the broken gap: without boiling away steam, pouring into jars gives you watery tree sap instead of syrup. Every solid chain needs its links in the right order.",
    transfer: {
      setting: "Classroom clay pottery",
      prompt: "In a pottery guide, Step 1 is shaping wet clay, Step 2 is letting it dry completely, Step 3 is baking it in a kiln, and Step 4 is painting glaze. What breaks if you bake soaking-wet clay before Step 2?",
      choices: [
        "The clay turns into soft playdough that can be rolled flat again",
        "The paint colors automatically mix into purple stripes",
        "Trapped water turns to steam in the hot kiln and cracks the pot",
      ],
      correct: 2,
    },
    show: {
      prompt: "Explain how the boiling step and the final jarring step in 'Making Maple Syrup' connect.",
      choices: [
        "Boiling drives off steam so watery sap thickens into amber syrup that is ready to jar",
        "Jarring the watery sap first causes steam to boil inside the closed glass lids",
        "Boiling cools the maple trunk down so clean jars can hang from the branches",
      ],
      correct: 0,
      rubric: {
        what: "describing how steps, events, or science ideas connect in a chain and what breaks if reordered",
        notYet: "Lists isolated facts from the text without linking how one step causes or enables the next.",
        partly: "Orders the sequence cards accurately and explains one cause-and-effect link with a prompt.",
        yes: "Clearly explains how each step or idea links to the next and predicts what breaks if a step is removed.",
      },
    },
  },

  "ccss.ela.2.ri.4": {
    materials: "context-clue detective cards (Definition, Example, Opposite, Picture), highlighter strips, and science mini-texts",
    stimulus:
      "Life in a Desert Habitat\nA desert is an arid region, which means it gets very little rain all year long. Because water is scarce, desert plants have smart ways to save every drop. A saguaro cactus stores rainwater inside its thick, pleated stem that swells like an accordion after a storm. Many desert animals are nocturnal—they rest in cool shady burrows during the blazing afternoon and hunt for food after sunset.",
    teach:
      "Science and history authors love teaching you real subject words, and they almost always tuck helpful clues right next door! Sometimes the author hands you a definition right after the word using phrases like 'which means'—just like 'arid region, which means it gets very little rain.' Other times, the author gives an example, a comparison like 'swells like an accordion', or describes what an animal does. Read the whole sentence before and after a subject word to crack its meaning on your own.",
    guided: {
      prompt: "In 'Life in a Desert Habitat', what does the science word 'arid' mean, and what clue tells you?",
      choices: [
        "Very dry with little rain—explained right after by 'which means it gets very little rain'",
        "Covered in deep snow—hinted by the word 'habitat'",
        "Full of shady rivers—hinted by the word 'storm'",
      ],
      correct: 0,
      hint: "Read the words immediately following 'arid region' in the very first sentence.",
    },
    practice: {
      prompt: "Look at the last sentence of 'Life in a Desert Habitat'. What does the science word 'nocturnal' mean?",
      choices: [
        "Growing tall prickly needles along a green stem",
        "Building nests high on windy mountain cliffs",
        "Resting during the day and being active after sunset",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each subject word from 'Life in a Desert Habitat' to the text clue that unlocks its meaning.",
      pairs: [
        ["arid", "Definition clue: 'which means it gets very little rain'"],
        ["scarce", "Cause clue: plants must 'save every drop' of water"],
        ["pleated", "Comparison clue: 'swells like an accordion'"],
        ["nocturnal", "Example clue: rests in daytime and hunts after sunset"],
      ],
    },
    check: {
      prompt: "In the sentence 'Because water is scarce, desert plants have smart ways to save every drop,' what does 'scarce' mean?",
      choices: [
        "Splashing loudly down tall waterfalls",
        "Hard to find and in very small supply",
        "Frozen solid inside thick winter ponds",
      ],
      correct: 1,
    },
    reteach:
      "When a subject word stops you, lay our four detective cards on the desk: Definition, Example, Comparison, and Picture. Put your finger on the tricky word—say 'pleated'—and read the rest of the sentence aloud: 'its thick, pleated stem that swells like an accordion.' Fold a paper fan like an accordion with your hands! Now you can see right away that 'pleated' means folded in neat ridges that can stretch wide.",
    transfer: {
      setting: "History museum brochure",
      prompt: "A museum card reads: 'Early settlers built a gristmill beside the creek—a building where rushing water turned heavy stones to grind grain into flour.' What does 'gristmill' mean?",
      choices: [
        "A water-powered building that grinds grain into flour",
        "A wooden bridge where horses stopped to drink",
        "A woven basket used for carrying garden berries",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this new science sentence: 'During winter, a groundhog enters hibernation, a deep sleep where its heartbeat slows down until spring.' Which answer gives the meaning AND names the exact clue?",
      choices: [
        "Building a snow tunnel; shown by the word 'winter'",
        "Running southward in a herd; shown by the word 'groundhog'",
        "A deep winter sleep with a slow heartbeat; defined right after the comma",
      ],
      correct: 2,
      rubric: {
        what: "determining subject-area word meanings using context clues in an informational text",
        notYet: "Skips unfamiliar subject words or guesses meanings without checking surrounding text clues.",
        partly: "Determines the word's meaning accurately and points to the text clue when asked.",
        yes: "Independently determines subject-area word meanings and identifies the definition, example, or comparison clue.",
      },
    },
  },

  "ccss.ela.2.ri.5": {
    materials: "nonfiction picture books with sticky tabs, printed text-feature reference cards, and a sample tablet menu printout",
    stimulus:
      "Book Page Map — Inside 'All About Volcanoes':\n• Subheading 1: 'Deep Under the Crust' (explains magma, printed in bold print).\n• Photo Caption: 'A shield volcano in Hawaii has gentle sloping sides made of cooled lava.'\n• Back of Book — Glossary: lists magma, lava, and crater with meanings.\n• Back of Book — Index: 'Ash clouds, 14; Dormant volcanoes, 22; Ring of Fire, 18.'\n• Digital Tablet Bar: Search magnifying-glass icon, Table of Contents menu, Audio speaker icon.",
    teach:
      "Nonfiction books and digital articles give you handy signposts called text features so you can locate the exact fact you need in the fewest steps—without flipping through every single page! Subheadings tell you what one section is about, bold print spotlights key words, captions explain what a photo shows, a glossary gives word meanings, and an index gives exact page numbers for specific topics. On a screen, electronic menus and icons like the magnifying glass work the same way to take you straight to your answer.",
    guided: {
      prompt: "Using the Book Page Map for 'All About Volcanoes', which text feature takes you straight to the exact page about the 'Ring of Fire' in one step?",
      choices: [
        "The Photo Caption under the Hawaii picture",
        "The Index at the back of the book (page 18)",
        "The Audio speaker icon on the tablet bar",
      ],
      correct: 1,
      hint: "Look for the feature at the back of the book that pairs specific topics with exact page numbers.",
    },
    practice: {
      prompt: "You spot the bold-print word 'magma' under Subheading 1 and want to check its exact meaning right away. Which text feature gets you there in the fewest steps?",
      choices: [
        "The Glossary at the back of the book",
        "The Photo Caption on the Hawaii page",
        "Reading every chapter from page 1 to the end",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each fact-finding question to the text feature that leads to it in the fewest steps.",
      pairs: [
        ["What page covers dormant volcanoes?", "Index"],
        ["What does the Hawaii volcano photo show?", "Caption"],
        ["What does the bold word 'crater' mean?", "Glossary"],
        ["Hear the digital science page read aloud", "Audio speaker icon"],
      ],
    },
    check: {
      prompt: "Why does the author print the word 'magma' in dark bold print inside the section 'Deep Under the Crust'?",
      choices: [
        "To fill empty white space at the bottom of the page",
        "To tell readers to skip that word until Grade 5",
        "To signal an important topic word you can also check in the glossary",
      ],
      correct: 2,
    },
    reteach:
      "Think of text features like signs inside a big grocery store! Instead of walking down every single aisle to find peanut butter, you look up at the aisle sign—that's a subheading. Need an exact page number? Check the Index. Need a word's meaning? Check the Glossary. Need to understand a photo? Read the Caption right beneath it. On a tablet, tap the Table of Contents menu or magnifying-glass Search icon to jump directly to the fact you want.",
    transfer: {
      setting: "Classroom tablet encyclopedia",
      prompt: "On a school tablet encyclopedia page about space, Leo wants to find facts about Saturn's rings without scrolling through ten planets. Which digital feature takes him there in the fewest steps?",
      choices: [
        "The Settings gear icon that dims the screen",
        "The magnifying-glass Search icon to type 'Saturn rings'",
        "The Back arrow that closes the encyclopedia",
      ],
      correct: 1,
    },
    show: {
      prompt: "A friend wants to know what a Hawaiian shield volcano looks like and which page tells about ash clouds. Which pair of features from 'All About Volcanoes' gives both facts in the fewest steps?",
      choices: [
        "Photo Caption for the shield volcano, and Index for ash clouds (page 14)",
        "Glossary for the shield volcano, and Audio icon for ash clouds",
        "Subheading 1 for the shield volcano, and bold print for ash clouds",
      ],
      correct: 0,
      rubric: {
        what: "choosing text features and digital tools to locate key facts in the fewest steps",
        notYet: "Pages sequentially through an entire text or selects a text feature unrelated to the requested fact.",
        partly: "Uses familiar print features like captions or bold print and needs a cue to choose between index and glossary.",
        yes: "Efficiently selects the exact print or digital text feature needed and explains why it leads directly to the fact.",
      },
    },
  },

  "ccss.ela.2.ri.6": {
    materials: "author's-purpose sorting paddles (Answer, Explain, Describe), nonfiction short-article cards, and evidence highlighting strips",
    stimulus:
      "Why Do Fireflies Glow?\nHave you ever spotted tiny yellow-green flashes floating above a summer lawn? Fireflies make their own cold light inside special lanterns in their tails by mixing oxygen with two natural chemicals. Each firefly species blinks its own flash pattern so male and female fireflies can find one another in the dark. The glow also warns hungry birds and frogs that fireflies taste bitter and should be left alone.",
    teach:
      "Every informational author sits down with a main job—a main purpose—in mind. Sometimes the author wants to ANSWER a big question, sometimes to EXPLAIN how or why something works, and sometimes to DESCRIBE what a place, animal, or object is like. Look at the title and details of 'Why Do Fireflies Glow?': the question in the title plus the facts about tail chemicals, flash signals, and warning predators show us the author's exact purpose.",
    guided: {
      prompt: "What is the author's main purpose in writing 'Why Do Fireflies Glow?'",
      choices: [
        "To tell a funny make-believe story about a firefly birthday party",
        "To persuade families to buy bright porch lamps for summer",
        "To answer a question and explain how and why fireflies make light",
      ],
      correct: 2,
      hint: "Look at the question in the title and notice how every sentence gives a scientific reason for the glow.",
    },
    practice: {
      prompt: "Which detail from 'Why Do Fireflies Glow?' best proves the author wants to explain how firefly light works and helps them?",
      choices: [
        "Asking whether you have ever been on a summer lawn",
        "Explaining how tail chemicals mix with oxygen and warn hungry birds away",
        "Naming the color yellow-green in the opening sentence",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each short nonfiction title to the main purpose its author set out to do.",
      pairs: [
        ["'Why Do Fireflies Glow?'", "Answer a question and explain why"],
        ["'How Rainbows Form After a Storm'", "Explain a step-by-step science process"],
        ["'Inside a Coral Reef: Colors, Shapes, and Creatures'", "Describe a place and what lives there"],
        ["'How Does a Subway Train Run Underground?'", "Answer a question and explain a machine"],
      ],
    },
    check: {
      prompt: "Suppose an author wrote a new page all about a giant red panda's rusty fur, ringed tail, white ear tufts, and padded paws. What would that author's main purpose be?",
      choices: [
        "To describe what a red panda looks like in vivid detail",
        "To answer why snowstorms happen in winter",
        "To give step-by-step directions for knitting a scarf",
      ],
      correct: 0,
    },
    reteach:
      "Hold up our three sorting paddles: Answer, Explain, and Describe. Check two big clues first—the title and the middle sentences. Does the title ask a question with a question mark? The author wants to ANSWER it. Do the sentences use 'by', 'so', or steps showing how something happens? The author wants to EXPLAIN it. Do the sentences paint sensory facts about size, color, parts, or habitat? The author wants to DESCRIBE it. Always name one detail from the text to back up your paddle!",
    transfer: {
      setting: "Park nature kiosk",
      prompt: "A wooden trail sign reads: 'Meet the Eastern Box Turtle: Its domed brown shell wears bright yellow stripes, and a hinged bottom shell lets it pull completely inside like a locked box.' What is the sign author's main purpose?",
      choices: [
        "To explain how to build a wooden trail sign",
        "To answer where dinosaurs lived millions of years ago",
        "To describe the Eastern box turtle's shell and special body features",
      ],
      correct: 2,
    },
    show: {
      prompt: "Why is 'To explain how and why fireflies produce light' a stronger purpose statement for 'Why Do Fireflies Glow?' than 'To tell about summer bugs'?",
      choices: [
        "Because 'summer bugs' is too long to fit on a book cover",
        "Because it names the exact question answered and matches the facts about tail chemicals, flash patterns, and predator warnings",
        "Because fireflies only come out during snowy winter afternoons",
      ],
      correct: 1,
      rubric: {
        what: "identifying an informational text's main purpose and supporting it with text details",
        notYet: "Names a vague topic word or confuses informational purpose with storytelling.",
        partly: "States whether the author answers, explains, or describes and adds supporting text evidence with one cue.",
        yes: "Clearly states what the author wants to answer, explain, or describe and cites matching details from the text.",
      },
    },
  },

  "ccss.ela.2.ri.7": {
    materials: "labeled machine and nature diagrams, magnifying glass, and matching caption-and-text strips",
    stimulus:
      "How a Hand Water Pump Works\nText: Pushing the handle down lifts a rod inside the metal pipe. A small rubber flap opens to pull underground water up, then snaps shut so water cannot fall back down as it pours out the spout.\nLabeled Diagram Description: A cutaway drawing of the pump showing (1) a downward arrow on the outside handle, (2) an upward arrow on the hidden inner rod, (3) a hinged rubber flap valve tilting open inside the pipe, and (4) curved blue arrows showing water rising and pouring out the spout.",
    teach:
      "Sometimes words alone tell you WHAT happens inside a machine or plant, while a picture like a labeled diagram lets you actually SEE where every hidden part sits and which way it moves! In 'How a Hand Water Pump Works', the cutaway diagram lets you look straight through solid metal walls to trace the downward handle arrow, the upward rod arrow, and the tilting rubber flap. Good readers bounce their eyes back and forth between the sentences and the diagram so both teach together.",
    guided: {
      prompt: "What does the cutaway diagram of the hand water pump make clearer than the sentences alone?",
      choices: [
        "Which way the hidden inner rod moves and where the hinged flap sits inside the pipe",
        "Who invented the first metal water bucket long ago",
        "How cold underground well water tastes in July",
      ],
      correct: 0,
      hint: "Look at labels (2) and (3) in the diagram description—what hidden parts can you suddenly see?",
    },
    practice: {
      prompt: "In the diagram, why are there curved blue arrows pointing up the pipe and out the spout?",
      choices: [
        "To decorate the corners of the page with blue paint",
        "To show the exact path the water travels when you pump the handle",
        "To show rainwater falling back down into the metal handle",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each part of the hand water pump diagram to the text idea it clarifies.",
      pairs: [
        ["Downward arrow on handle", "Shows pushing the handle down"],
        ["Upward arrow on inner rod", "Shows the opposite lift inside the pipe"],
        ["Hinged flap tilting open", "Shows how water gets pulled up without falling back"],
        ["Curved blue arrows at spout", "Shows water pouring smoothly out the front"],
      ],
    },
    check: {
      prompt: "Which part of 'How a Hand Water Pump Works' would be hardest to picture if the cutaway diagram were missing?",
      choices: [
        "That water pours out of a spout at the front",
        "That a person uses a hand to push a handle",
        "How pushing the outside handle DOWN makes the hidden inner rod move UP",
      ],
      correct: 2,
    },
    reteach:
      "Try covering up the diagram with a sheet of paper and reading only the words: 'A small rubber flap opens to pull underground water up, then snaps shut.' Without seeing it, you might wonder, 'Where is that flap? Which way does it hinge?' Now lift the paper! The cutaway lines, labels, and directional arrows instantly show the inside view. Whenever you meet a diagram, ask: 'What can my eyes understand here that words alone couldn't show as clearly?'",
    transfer: {
      setting: "Science seed-sprouting chart",
      prompt: "A plant book says, 'Roots grow downward into soil while the green shoot pushes upward toward sunlight.' How does a labeled cross-section diagram of a sprouting bean add to that sentence?",
      choices: [
        "It lists ten recipes for cooking green beans for dinner",
        "It shows the hidden underground root threads branching below the soil line as the stem rises above",
        "It replaces the need to ever read any words in the book",
      ],
      correct: 1,
    },
    show: {
      prompt: "Explain how the words AND the labeled diagram in 'How a Hand Water Pump Works' work together to teach the reader.",
      choices: [
        "The words tell what each part does and why the flap shuts, while the diagram shows the hidden inside layout and exact movement arrows",
        "The words tell a story about a thirsty traveler, while the diagram shows a completely different machine",
        "The diagram repeats only the title, while the words draw pictures of arrows",
      ],
      correct: 0,
      rubric: {
        what: "explaining how a specific diagram or image adds to and clarifies an informational text",
        notYet: "Comments only on whether an image looks nice without connecting it to the text's explanation.",
        partly: "Names one label in the diagram and explains how it helps when prompted to match it to a sentence.",
        yes: "Clearly explains what specific diagrams add beyond words alone and identifies the text part they clarify.",
      },
    },
  },

  "ccss.ela.2.ri.8": {
    materials: "point-and-reason tabletop bridge mats, colored yarn strings to link cards, and nonfiction opinion-article strips",
    stimulus:
      "Plant a Pollinator Garden at School\nPoint 1: Native wildflowers help neighborhood bees and butterflies stay strong. Native blooms open right when local insects wake in spring and offer rich nectar and pollen.\nPoint 2: Native gardens are easy for a school to care for. Because native plants already fit our local rain and soil, they need far less watering than thirsty grass lawns and return on their own each year.",
    teach:
      "When an author makes an important point in a text, a point by itself is just a claim—it needs sturdy reasons underneath it to hold it up, like pillars under a bridge! In 'Plant a Pollinator Garden at School', the author makes TWO separate points: one about helping insects and one about easy school care. Each reason belongs under its own exact point. Tracing a line from a reason straight to the point it backs up shows how an author builds a convincing text.",
    guided: {
      prompt: "Look at the reason: 'They need far less watering than thirsty grass lawns and return on their own each year.' Which point does this reason back up?",
      choices: [
        "Point 1: Native wildflowers help bees and butterflies stay strong",
        "Point 2: Native gardens are easy for a school to care for",
        "Neither point, because grass lawns have bright wildflowers",
      ],
      correct: 1,
      hint: "Ask yourself: does needing less water prove the garden helps bees, or that it is easy to care for?",
    },
    practice: {
      prompt: "How does the detail 'Native blooms open right when local insects wake in spring and offer rich nectar and pollen' strengthen Point 1?",
      choices: [
        "It shows bees can sleep through the entire summer season",
        "It proves wildflowers cost less money than playground swings",
        "It explains the exact food and timing that keep bees and butterflies healthy",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Trace each reason from the article to the exact point it supports.",
      pairs: [
        ["Blooms open right when local insects wake in spring", "Supports Point 1 (helps pollinators)"],
        ["Flowers offer rich nectar and pollen", "Supports Point 1 (helps pollinators)"],
        ["Plants already fit local rain and soil", "Supports Point 2 (easy school care)"],
        ["Plants return on their own every year", "Supports Point 2 (easy school care)"],
      ],
    },
    check: {
      prompt: "Suppose the author adds a new sentence: 'Purple coneflowers stay healthy even during dry July weeks without daily hoses.' Which point would this new reason hold up?",
      choices: [
        "Point 2: Native gardens are easy for a school to care for",
        "Point 1: Native wildflowers help neighborhood bees stay strong",
        "A new point about painting wooden flower boxes blue",
      ],
      correct: 0,
    },
    reteach:
      "Lay Point 1 on the left side of our bridge mat and Point 2 on the right side. Now pick up one reason card and test both sides with a piece of yarn. Ask, 'Does this fact explain WHY insects stay strong, or WHY the garden is easy to care for?' Matching the key idea of the reason to the exact key idea of the point keeps every pillar standing under the right bridge.",
    transfer: {
      setting: "School newsletter note",
      prompt: "A school newsletter states: 'Walking to school on sunny mornings is great for families.' Which reason actually backs up THAT specific point?",
      choices: [
        "Our school library added forty new comic books this month",
        "Fresh morning walks wake up sleepy minds and cut down car traffic at the gate",
        "Raincoats come in yellow, red, and bright green sizes",
      ],
      correct: 1,
    },
    show: {
      prompt: "Why does the reason 'Native plants already fit our local rain and soil' support Point 2 instead of Point 1?",
      choices: [
        "Because fitting local rain and soil explains why bees prefer purple petals",
        "Because it talks about soil color rather than school gardens",
        "Because fitting local rain and soil explains why the garden takes less watering and care from the school",
      ],
      correct: 2,
      rubric: {
        what: "linking an author's reasons to the specific points they support and explaining how they strengthen them",
        notYet: "Matches reasons to an unrelated point or copies a sentence without explaining how it backs the point.",
        partly: "Matches reasons to their exact point and explains the logical link with one guiding question.",
        yes: "Accurately links every reason to its exact point and explains how each reason strengthens the author's claim.",
      },
    },
  },

  "ccss.ela.2.ri.9": {
    materials: "two-column comparison chart, Venn diagram hoops, and paired nonfiction article cards",
    stimulus:
      "Text A — Beavers: Pond Builders:\nBeavers cut tree branches with strong orange front teeth to build sturdy dams across streams. Those dams slow rushing water and create calm ponds where ducks, frogs, and fish find safe homes.\nText B — Living Beside Beavers:\nWhen beavers build dams near roads or farm fields, backed-up water can flood paths and chew down shade trees. Communities now place special flow pipes through beaver dams so water drains safely without harming the beavers.",
    teach:
      "Reading TWO informational texts on the same topic is like looking at a mountain from two different trails—you spot what both authors agree on AND what each author chooses to highlight! Notice we don't just compare tiny details like tooth color; we weigh the MOST IMPORTANT POINTS of both texts. Text A focuses on how beaver dams create safe wetland homes for wildlife, while Text B focuses on flooding problems near human roads and peaceful ways communities solve them.",
    guided: {
      prompt: "What important point do BOTH Text A and Text B agree on about beavers?",
      choices: [
        "Beavers live only inside city zoos far away from streams",
        "Flow pipes should replace every pond in the forest",
        "Beavers cut trees and build dams that hold back stream water",
      ],
      correct: 2,
      hint: "Look at the opening action in both Text A and Text B to see what both texts say beavers do.",
    },
    practice: {
      prompt: "How do the MOST IMPORTANT points of Text A and Text B differ?",
      choices: [
        "Text A highlights how beaver dams help wildlife habitats, while Text B highlights human flooding challenges and flow-pipe solutions",
        "Text A says beavers have orange teeth, while Text B says beavers have no teeth at all",
        "Text A explains how ducks swim, while Text B explains how to pave gravel roads",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each big idea into whether it appears in Text A only, Text B only, or Both texts.",
      pairs: [
        ["Beaver dams create calm pond homes for ducks and frogs", "Text A only"],
        ["Backed-up water can flood nearby roads and farm fields", "Text B only"],
        ["Communities use flow pipes to drain water safely", "Text B only"],
        ["Beavers build dams that hold back stream water", "Both Text A and Text B"],
      ],
    },
    check: {
      prompt: "Which comparison focuses on a BIG POINT of the two texts rather than a tiny detail?",
      choices: [
        "Text A mentions frogs, whereas Text B mentions shade trees",
        "Text A emphasizes benefits of beaver ponds for nature, while Text B emphasizes balancing beaver dams with human safety",
        "Text A uses the word 'sturdy', whereas Text B uses the word 'special'",
      ],
      correct: 1,
    },
    reteach:
      "Set two Venn diagram hoops overlapping on the floor: Hoop A for Text A's big point, Hoop B for Text B's big point, and the middle space for what both texts share. Before placing a card, ask: 'Is this the author's MAIN message, or just one tiny fact?' Put 'beavers build dams across water' in the middle, 'dams build homes for wildlife' in Hoop A, and 'flow pipes stop road flooding peacefully' in Hoop B. Now you can see both authors' big messages at one glance!",
    transfer: {
      setting: "Paired weather articles",
      prompt: "Article 1 explains how winter snow insulates sleeping roots and fills spring rivers with fresh water. Article 2 explains how heavy snowstorms close roads and how plow crews clear safe lanes. How do their big points compare?",
      choices: [
        "Both talk about winter snow, while Article 1 focuses on nature's benefits and Article 2 focuses on travel safety and plows",
        "Both articles argue that snow never melts until the middle of July",
        "Article 1 is about ocean waves, while Article 2 is about sunny desert winds",
      ],
      correct: 0,
    },
    show: {
      prompt: "If you read ONLY Text A about beavers, what major perspective from Text B would you miss?",
      choices: [
        "That beavers use their strong front teeth to cut branches",
        "That calm ponds give ducks, frogs, and fish a safe place to live",
        "That dams near roads can cause flooding and communities use flow pipes to live peacefully beside beavers",
      ],
      correct: 2,
      rubric: {
        what: "comparing and contrasting the most important points in two informational texts on the same topic",
        notYet: "Compares minor surface details or summarizes only one of the two texts.",
        partly: "Identifies one similarity and one difference between the texts and narrows to big points with a cue.",
        yes: "Clearly compares and contrasts the most important points of both texts, distinguishing shared ideas from distinct focuses.",
      },
    },
  },

  // =========================================================================
  // LITERATURE (9 skills)
  // =========================================================================

  "ccss.ela.2.rl.1": {
    materials: "story-question cube (Who, What, Where, When, Why, How), printed story cards, and colored pointer sticks",
    stimulus:
      "The Borrowed Umbrella\nRain hammered the library windows right at pickup time. Priya checked her backpack and groaned because her yellow raincoat was still hanging by her front door at home. Mr. Chen, the librarian, noticed her worried face and handed her a giant striped umbrella from the lost-and-found bin, saying she could return it on Friday. Priya and her little brother walked home dry beneath the wide canopy, listening to raindrops drum above their heads.",
    teach:
      "When we talk about a story, 'who', 'what', 'where', and 'when' tell us the basics—characters, place, and time. Adding 'why' and 'how' unlocks the heart of the story: WHY did a character feel worried, and HOW did the problem get solved? Every time you answer a story question, point back to the exact sentence that proves your idea so your reading partner can see how the story backs you up.",
    guided: {
      prompt: "In 'The Borrowed Umbrella', answer this WHY question: Why did Priya groan after checking her backpack?",
      choices: [
        "Because her yellow raincoat was still hanging at home while rain poured outside",
        "Because she forgot to check out her favorite dinosaur book",
        "Because her little brother dropped the library keys in a puddle",
      ],
      correct: 0,
      hint: "Look closely at the second sentence right after Priya checks her backpack.",
    },
    practice: {
      prompt: "Answer this HOW question using details from the story: How did Mr. Chen help Priya solve her rainy-day problem?",
      choices: [
        "He drove Priya and her brother home in the bookmobile",
        "He sewed a brand-new yellow raincoat before closing time",
        "He lent her a giant striped umbrella from the lost-and-found bin until Friday",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each story question to the exact detail from 'The Borrowed Umbrella' that answers it.",
      pairs: [
        ["Where does the story begin?", "Inside the library at pickup time"],
        ["When should Priya bring the umbrella back?", "On Friday"],
        ["Who noticed Priya's worried face?", "Mr. Chen, the librarian"],
        ["How did Priya and her brother stay dry?", "By walking beneath the wide striped umbrella"],
      ],
    },
    check: {
      prompt: "Which question is a strong WHY or HOW question about 'The Borrowed Umbrella' that takes you deeper than naming a character?",
      choices: [
        "What color was the raincoat hanging at home?",
        "How did Mr. Chen know Priya needed help before she even asked?",
        "Who walked home beside Priya?",
      ],
      correct: 1,
    },
    reteach:
      "Roll our six-sided story-question cube and read the word on top! If it lands on 'Who' or 'Where', hunt for a name or a place. If it lands on 'Why', look for feelings and reasons—like Priya groaning 'because' her raincoat was home. If it lands on 'How', trace the exact steps a character took to solve the trouble. Pointing to the proving sentence with our pointer stick turns every answer into rock-solid story evidence.",
    transfer: {
      setting: "Bedtime storybook reading",
      prompt: "In a bedtime tale, Bear stayed awake shivering because the wind blew his cabin shutter open, so Mouse climbed a stack of books to latch the window tight. Which answer explains HOW Mouse solved the problem?",
      choices: [
        "Mouse climbed a stack of books to latch the cabin shutter tight",
        "Mouse sang three loud marching songs beside Bear's bed",
        "Mouse opened the front door to let the chilly wind blow through",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which answer covers BOTH why Priya was worried AND how the ending of 'The Borrowed Umbrella' turned out?",
      choices: [
        "She worried about losing her library card, so she stayed at the library until Friday",
        "She worried because the umbrella tore in the wind, so she ran home soaked",
        "She worried because she left her raincoat at home, and Mr. Chen's loaned umbrella let her and her brother walk home dry",
      ],
      correct: 2,
      rubric: {
        what: "asking and answering who, what, where, when, why, and how questions about a story using key details",
        notYet: "Answers literal character names only or invents details not present in the story.",
        partly: "Answers who/what/where/when questions accurately and explains why/how with a prompt to cite the story.",
        yes: "Independently asks and answers the full question range—especially why and how—citing exact story details.",
      },
    },
  },

  "ccss.ela.2.rl.10": {
    materials: "two-chapter storybook printout, section summary sticky notes, and a poetry-and-story reading journal",
    stimulus:
      "Chapter 1 — The Brass Key:\nWhile sweeping the attic steps for her grandfather, Lin spotted a tarnished brass key wedged beside a loose floorboard. She tucked it into her pocket, determined to discover which old box it unlocked.\nChapter 2 — The Cedar Trunk:\nAfter lunch, Lin tried the brass key on a dusty toolbox and a tin bank, but neither lock turned. At last, behind a stack of winter quilts, she found a small cedar chest whose keyhole matched the brass teeth, revealing her grandfather's childhood sketchbook of painted birds.",
    teach:
      "By the end of Grade 2, you can dive into longer chapter stories and rich poems at your own steady pace! When a story spans more than one chapter or section, stop briefly between chapters to check in with yourself: 'What happened in Chapter 1, and what question pulls me into Chapter 2?' Tracking each chapter like stepping stones across a stream keeps every twist connected so you can retell the full story with pride.",
    guided: {
      prompt: "How does Chapter 1 ('The Brass Key') set up the search that happens in Chapter 2 ('The Cedar Trunk')?",
      choices: [
        "Lin loses her paintbrush in Chapter 1 and goes to the store in Chapter 2",
        "Lin finds an unknown brass key in Chapter 1, which sends her testing locks until she opens the cedar chest in Chapter 2",
        "Grandfather locks the attic door in Chapter 1 so Lin stays in the kitchen in Chapter 2",
      ],
      correct: 1,
      hint: "Connect the object Lin tucked into her pocket in Chapter 1 with what she tests after lunch in Chapter 2.",
    },
    practice: {
      prompt: "In Chapter 2, which detail shows Lin did not give up right away when searching for the matching lock?",
      choices: [
        "She tried a dusty toolbox and a tin bank first before searching behind the winter quilts",
        "She tossed the tarnished key back under the loose floorboard after lunch",
        "She asked her grandfather to open the attic window immediately",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Map each story event to Chapter 1 or Chapter 2 so you track the whole longer story in order.",
      pairs: [
        ["Lin sweeps the attic steps and spots a tarnished brass key", "Chapter 1: The Brass Key"],
        ["Lin tucks the key in her pocket determined to find its box", "Chapter 1: The Brass Key"],
        ["The key does not turn in a toolbox or a tin bank", "Chapter 2: The Cedar Trunk"],
        ["Lin opens the cedar chest and discovers painted bird sketches", "Chapter 2: The Cedar Trunk"],
      ],
    },
    check: {
      prompt: "What treasure inside the cedar chest connects the ending of Chapter 2 back to Lin's grandfather from Chapter 1?",
      choices: [
        "A brand-new broom for sweeping wooden steps",
        "A stack of warm plaid winter quilts",
        "Her grandfather's childhood sketchbook filled with painted birds",
      ],
      correct: 2,
    },
    reteach:
      "When a story stretches into two or more chapters, stick one small summary note at the bottom of each chapter before turning the page. For Chapter 1, write or tap: 'Lin finds brass key on attic steps.' For Chapter 2, add: 'Tries two locks, opens cedar chest, finds Grandpa's bird sketchbook.' If a word in a tougher chapter puzzles you, pause, reread the sentence around it, and ask a helper only when you truly need a lift.",
    transfer: {
      setting: "Classroom chapter book club",
      prompt: "You are reading a three-chapter book about a lost puppy and just finished Chapter 2, where the kids find muddy paw prints leading to the bakery alley. What is the best way to track your understanding before starting Chapter 3?",
      choices: [
        "Briefly retell Chapters 1 and 2 and hold the paw-print clue in mind as you start Chapter 3",
        "Skip ahead to read the very last sentence of the book without finishing Chapter 3",
        "Forget Chapter 1 completely because each chapter is an unrelated story",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which full retelling accurately tracks BOTH chapters of Lin's story from start to finish?",
      choices: [
        "Lin painted birds in the attic and hid her sketchbook inside a rusty tin bank",
        "After spotting a brass key while sweeping attic steps, Lin tested two wrong locks before unlocking a hidden cedar chest holding her grandfather's childhood bird sketchbook",
        "Grandfather swept the attic quilts and gave Lin a brand-new toolbox after lunch",
      ],
      correct: 1,
      rubric: {
        what: "tracking and demonstrating comprehension across longer Grade 2-3 stories and poems",
        notYet: "Recalls fragments from only one section without connecting events across chapters.",
        partly: "Retells each chapter accurately and links them into one continuous arc with a brief check-in prompt.",
        yes: "Reads Grade 2-3 stories and poems at their own pace, tracking and connecting key events across sections.",
      },
    },
  },

  "ccss.ela.2.rl.2": {
    materials: "folktale sequencing cards, world-stories picture basket, and a story-moral anchor chart",
    stimulus:
      "The Banyan Tree and the Little Reed (Adapted Folktale)\nBeside a wide river stood a towering banyan tree that boasted no storm could ever move its thick trunk. At its feet grew a slender green reed that swayed quietly in every breeze. When a fierce monsoon wind swept across the valley, the proud banyan stood stiff and rigid until a mighty gust snapped its biggest limbs. The humble reed bent all the way to the wet earth as the gale roared past, and when the sun returned, the reed sprang straight back up unharmed.",
    teach:
      "Fables and folktales have traveled across cultures for centuries because they carry a central message, lesson, or moral tucked inside their events. To uncover the moral, first recount the story in order—keeping the choices and consequences that matter most. Look at 'The Banyan Tree and the Little Reed': the proud tree refused to bend and snapped, while the flexible reed bent gently with the storm and survived. From what happened to both characters, we can state the lesson the tale teaches.",
    guided: {
      prompt: "In 'The Banyan Tree and the Little Reed', what happened because the banyan stood stiff while the reed bent with the monsoon wind?",
      choices: [
        "The reed washed down the river and never grew back",
        "Both plants snapped in half before the rain began",
        "The stiff banyan lost its big limbs, while the flexible reed sprang back unharmed",
      ],
      correct: 2,
      hint: "Compare the endings of the two plants after the fierce monsoon wind roared past.",
    },
    practice: {
      prompt: "Based on the recounted events of the folktale, what is its central message or moral?",
      choices: [
        "Being gentle and flexible can be stronger than stubborn pride",
        "Tall trees should never grow anywhere near wide rivers",
        "Always hide indoors whenever a light summer breeze blows",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Place the key events and lesson of 'The Banyan Tree and the Little Reed' into the right recount slot.",
      pairs: [
        ["The proud banyan boasts nothing can move it", "Opening setup"],
        ["A fierce monsoon wind sweeps the river valley", "Big challenge"],
        ["The stiff banyan snaps while the reed bends low", "Turning point"],
        ["Staying flexible beats stubborn bragging", "Central moral"],
      ],
    },
    check: {
      prompt: "Which detail is MOST important to keep when recounting this folktale so a listener understands the moral?",
      choices: [
        "The color of the sky before sunrise",
        "How the boasting tree stayed stiff and broke while the humble reed bent and survived",
        "How many fish swam quietly under the river surface",
      ],
      correct: 1,
    },
    reteach:
      "Finding a moral is like squeezing juice from an orange—the story events are the fruit, and the lesson is the drop of wisdom inside! First, retell the tale in three short beats: Who boasted or made a choice? What trouble hit? What happened at the end? Then ask, 'What advice would this storyteller give to a friend?' Notice that a moral is a big life lesson that fits real people too, not just one tree or one reed.",
    transfer: {
      setting: "World folktales circle",
      prompt: "In an Ashanti Anansi folktale, Anansi tries to hoard all the world's wisdom inside one gourd tied around his belly, cannot climb a tree, and learns from his small son to tie it on his back instead—scattering wisdom for everyone. What moral fits this tale?",
      choices: [
        "Clay gourds should always be painted bright blue",
        "Trees in the forest are much too tall for spiders",
        "No one person owns all wisdom, and we can learn from anyone",
      ],
      correct: 2,
    },
    show: {
      prompt: "Why does the moral 'Flexibility and humility can help you weather tough storms' fit 'The Banyan Tree and the Little Reed' better than 'Banyan trees are bad'?",
      choices: [
        "Because a true moral states a life lesson drawn from both characters' choices and results, not a grudge against one tree",
        "Because banyan trees are actually made out of slender green grass",
        "Because folktales never include trees, rivers, or weather in their plots",
      ],
      correct: 0,
      rubric: {
        what: "recounting a fable or folktale in order and identifying its central message, lesson, or moral",
        notYet: "Retells one surface event without linking characters' choices to a broader lesson.",
        partly: "Recounts the main events in order and states the moral with one guiding question about what changed.",
        yes: "Recounts key events in order and accurately states the central lesson or moral supported by those events.",
      },
    },
  },

  "ccss.ela.2.rl.3": {
    materials: "problem-and-response character cards, emotion face tokens, and a two-character comparison mat",
    stimulus:
      "The Tipped Paint Tray\nFive minutes before the hall art show, Eli tripped over a stool leg and sent a tray of blue tempera paint splashing across the corner of the class mural. Eli froze with hot cheeks and whispered that the whole mural was ruined. Beside him, Sofia gasped, grabbed two damp sponges, and smiled as she swirled the spilled blue paint into shimmering ocean waves beneath their painted sailboats. Seeing her idea, Eli picked up a brush and dotted white foam along the new waves.",
    teach:
      "Characters show us who they really are when a big challenge or surprise hits! Paying attention to what a character DOES, SAYS, and FEELS right after trouble strikes helps us understand the heart of a story. Even better, two characters facing the exact same event often react in different ways—just like Eli freezing in embarrassment while Sofia jumps into creative problem-solving, and then Eli shifts to join her!",
    guided: {
      prompt: "Right after the blue paint splashed across the mural, how did Eli react at first?",
      choices: [
        "He froze with hot cheeks and whispered that the mural was ruined",
        "He laughed loudly and spilled a second tray of yellow paint",
        "He walked out to the playground without looking at the mural",
      ],
      correct: 0,
      hint: "Read the second sentence to see Eli's body, face, and whispered words right after the spill.",
    },
    practice: {
      prompt: "How did Sofia's reaction to the exact same spilled paint differ from Eli's first reaction?",
      choices: [
        "She froze beside the stool and hid her face behind a sketchbook",
        "She stayed creative, grabbed damp sponges, and swirled the spill into ocean waves",
        "She told Eli to fold the mural up and cancel the hallway art show",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each moment from 'The Tipped Paint Tray' to what it shows about a character's response.",
      pairs: [
        ["Eli freezes with hot cheeks", "Feels embarrassed and worried at first"],
        ["Sofia grabs sponges and swirls blue waves", "Turns a mistake into creative art"],
        ["Eli picks up a brush and adds white foam", "Recovers courage and joins the fix"],
        ["Blue paint splashes five minutes before showtime", "The big challenge that triggers both reactions"],
      ],
    },
    check: {
      prompt: "What caused Eli's actions and feelings to change near the end of 'The Tipped Paint Tray'?",
      choices: [
        "The art show was postponed until next Tuesday afternoon",
        "The spilled blue paint magically dried clear and disappeared",
        "Seeing Sofia turn the spill into ocean waves sparked him to help add white foam",
      ],
      correct: 2,
    },
    reteach:
      "Put the big problem card—'Blue paint splashes on mural'—right at the top of our two-character mat. Under Eli's side, place an emotion token ('worried') and his first action ('froze and whispered'). Under Sofia's side, place her action ('grabbed sponges and swirled waves'). Then add a second card under Eli ('picked up a brush to paint foam'). Looking side by side makes it easy to describe how characters handle trouble and even grow during a story!",
    transfer: {
      setting: "Rainy field day race",
      prompt: "When a sudden downpour soaked the outdoor relay field, Carlos slumped and groaned that the day was wasted, while Mei cheered and suggested turning the gym into a paper-airplane runway. How do their responses compare?",
      choices: [
        "Both students asked to sit silently in the hall until the clouds cleared",
        "Both students ran outside onto the muddy grass anyway",
        "Carlos felt defeated by the rain, while Mei adapted cheerfully with a new indoor plan",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which summary best describes how BOTH Eli and Sofia handled the paint-spill challenge in 'The Tipped Paint Tray'?",
      choices: [
        "Eli felt stunned and defeated at first, Sofia responded with creative problem-solving, and her idea encouraged Eli to jump back in and finish the waves",
        "Sofia blamed Eli for tripping over the stool, so Eli painted over the entire mural in white",
        "Neither character cared about the spill because they had already finished a spare mural",
      ],
      correct: 0,
      rubric: {
        what: "describing and contrasting how story characters respond to major events and challenges",
        notYet: "Names the story problem without describing what characters felt, said, or did in response.",
        partly: "Describes one character's reaction clearly and contrasts a second character with a prompt.",
        yes: "Clearly describes characters' feelings and actions during a challenge and contrasts two characters' responses.",
      },
    },
  },

  "ccss.ela.2.rl.4": {
    materials: "printed rhythm poems, rhythm sticks or hand-tapping mats, and four-color highlighters for beat, rhyme, repeated lines, and matching first sounds",
    stimulus:
      "Poem — Morning Bus\nRumble, rattle, roll along,\nSilver wheels sing out a song.\nClick the buckle, tap your shoes,\nWatch the windy morning news.\nRumble, rattle, roll along,\nFriendly bus so bright and strong!",
    teach:
      "Poets and songwriters choose words not only for what they mean, but also for how they SOUND and MOVE! A steady beat lets you tap your hand like a moving bus; rhyming pairs like 'along/song' and 'shoes/news' tie lines together like musical echoes; alliteration repeats matching starting sounds like 'rumble, rattle, roll' or 'silver, sing, song'; and a repeated line brings you right back to the poem's main feeling. Listening for those four tools reveals how sound builds meaning.",
    guided: {
      prompt: "Look at Line 1 of 'Morning Bus': 'Rumble, rattle, roll along'. What sound tool does the poet use with 'rumble, rattle, roll', and what effect does it create?",
      choices: [
        "Rhyme, making the bus sound completely silent",
        "Alliteration (matching /r/ sounds), mimicking the bouncy motion of a rolling bus",
        "A list of road signs showing which street to turn onto",
      ],
      correct: 1,
      hint: "Listen to the starting sound of 'rumble', 'rattle', and 'roll'—what does that repeated sound remind you of?",
    },
    practice: {
      prompt: "Why does the poet repeat the line 'Rumble, rattle, roll along' at both the beginning and near the end of 'Morning Bus'?",
      choices: [
        "Because the poet accidentally copied Line 1 twice",
        "To make the poem sound like a sad goodbye at night",
        "To create a steady chorus that feels like the bus rolling smoothly along its route",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each phrase from 'Morning Bus' to the sound-and-rhythm tool the poet used.",
      pairs: [
        ["along / song / strong", "End rhymes"],
        ["Rumble, rattle, roll", "Alliteration with /r/"],
        ["Silver / sing / song", "Alliteration with /s/"],
        ["'Rumble, rattle, roll along' used twice", "Repeated refrain line"],
      ],
    },
    check: {
      prompt: "Tap a steady beat as you read 'Click the buckle, tap your shoes, / Watch the windy morning news.' How does this steady rhythm shape the poem's mood?",
      choices: [
        "It creates a lively, upbeat travel rhythm like riding cheerfully to school",
        "It creates a slow, sleepy hush like drifting off at midnight",
        "It stops the poem cold with jagged, unpredictable pauses",
      ],
      correct: 0,
    },
    reteach:
      "Grab your tapping mat or tap softly on your knee while I read 'Morning Bus' aloud: RUM-ble, RAT-tle, ROLL a-LONG! Feel that steady bounce? Now underline our four sound tools in four colors: blue for matching start sounds (alliteration), yellow for matching end sounds (rhymes), green for a line that comes back again (repeated line), and dots above the strong beats. Every single sound choice helps your ears hear the bumpy, cheerful bus ride!",
    transfer: {
      setting: "Rainy day jump-rope chant",
      prompt: "Listen to this short verse: 'Splish and splash in puddles deep, / Slip and slide while bullfrogs leap!' What do the matching /sp/ and /sl/ sounds add to the meaning?",
      choices: [
        "They make the verse sound like dry desert sand blowing quietly",
        "They imitate the wet, slippery sound of splashing through rain puddles",
        "They explain how many inches of rain fell on Tuesday",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which statement best describes how ALL the sound tools in 'Morning Bus' work together to shape the poem's meaning?",
      choices: [
        "The steady beat, repeated rolling line, /r/ and /s/ alliteration, and cheerful rhymes work together to imitate a lively, friendly morning bus ride",
        "The rhymes and beats distract from the bus so the poem is really about buying new shoes",
        "Only the very last word 'strong' gives the poem any rhythm or meaning",
      ],
      correct: 0,
      rubric: {
        what: "describing how steady beats, alliteration, rhymes, and repeated lines add rhythm and meaning",
        notYet: "Reads a poem flatly without noticing rhymes, beats, repeated lines, or matching starting sounds.",
        partly: "Spots rhymes or alliteration in a poem and explains how they shape the mood with one prompt.",
        yes: "Identifies beats, rhymes, alliteration, and repeated lines and explains how they create rhythm and meaning.",
      },
    },
  },

  "ccss.ela.2.rl.5": {
    materials: "three-box Beginning-Middle-End story mountain board, event cards, and linking arrows",
    stimulus:
      "The Missing Flute\nBeginning: On Saturday morning at Cedar Park, Mateo opened his music case for band practice and found his silver flute gone.\nMiddle: Mateo retraced his steps past the swings, asked the park ranger, and peered under every wooden picnic bench while his heart thumped.\nEnding: Near the water fountain, his dog Biscuit barked softly beside the forgotten velvet case; Mateo scooped up his flute and arrived at the gazebo just in time to play the opening notes.",
    teach:
      "Every well-built story has a clear shape—like a gentle hill you climb up and come down safely on the other side! The BEGINNING opens the story by introducing the characters, setting, and the spark or problem that starts the action. The MIDDLE stretches out the action as the character tries different steps to face that problem. The ENDING closes the action by resolving the problem and showing how everything wraps up.",
    guided: {
      prompt: "In 'The Missing Flute', what key jobs does the Beginning do to launch the story?",
      choices: [
        "It wraps up the concert and sends Mateo home for dinner",
        "It lists every bench Mateo searched after talking to the ranger",
        "It introduces Mateo, the Saturday Cedar Park setting, and the problem of his missing flute",
      ],
      correct: 2,
      hint: "Check the Beginning paragraph for who is there, where and when they are, and what goes wrong.",
    },
    practice: {
      prompt: "Why does 'Mateo asked the park ranger and peered under every wooden picnic bench' belong in the MIDDLE of the story?",
      choices: [
        "It builds the action as Mateo tries steps to solve the problem before finding the flute",
        "It introduces Mateo's name and the park for the very first time",
        "It closes the story by showing Mateo playing music at the gazebo",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Place each event from 'The Missing Flute' onto the story-structure part where it belongs.",
      pairs: [
        ["Mateo opens his case at Cedar Park and sees the flute gone", "Beginning: introduces character, setting, and problem"],
        ["Mateo retraces his path past the swings", "Middle: rising search action"],
        ["Mateo checks under benches while his heart thumps", "Middle: building tension"],
        ["Biscuit finds the velvet case and Mateo plays the opening notes", "Ending: resolves problem and closes action"],
      ],
    },
    check: {
      prompt: "How does the Ending of 'The Missing Flute' close the action that began in the opening sentence?",
      choices: [
        "It adds a brand-new lost instrument so the problem gets worse",
        "It reunites Mateo with his flute so he reaches the gazebo to play for band practice",
        "It switches to a different story about Biscuit learning to swim",
      ],
      correct: 1,
    },
    reteach:
      "Trace our three-box story mountain with your finger! Left box = Beginning: meet the character, spot the place, find the problem. Peak box = Middle: watch the character try, search, or wrestle with that problem. Right box = Ending: see the problem solved and the action come to a satisfying close. If you accidentally move an ending card into the beginning, the story spoils its own surprise—each section has its own essential job!",
    transfer: {
      setting: "Puppet theater storyboard",
      prompt: "During puppet class, your team has three scene cards: (A) Frog builds a leafy raft and paddles across to share berries with Toad; (B) Heavy rain washes out the log bridge between Frog and Toad's homes; (C) Frog tests stepping stones and a long vine, but both are too slippery. Which card is the Beginning, and which is the Ending?",
      choices: [
        "Beginning is Card A, and Ending is Card B",
        "Beginning is Card C, and Ending is Card B",
        "Beginning is Card B (sets up the washed-out bridge), and Ending is Card A (resolves the visit)",
      ],
      correct: 2,
    },
    show: {
      prompt: "Explain how the Beginning and Ending of 'The Missing Flute' connect like bookends holding the whole story together.",
      choices: [
        "The Beginning opens the problem—Mateo cannot play band practice without his flute—and the Ending resolves that exact problem when Biscuit finds the case and Mateo plays",
        "Both the Beginning and Ending happen inside Mateo's bedroom before he leaves for Cedar Park",
        "The Beginning shows Mateo playing at the gazebo, while the Ending shows him losing his music case",
      ],
      correct: 0,
      rubric: {
        what: "describing overall story structure, including how the beginning opens and the ending resolves the action",
        notYet: "Places story events out of sequence or cannot distinguish opening setup from ending resolution.",
        partly: "Sorts events into beginning, middle, and end and explains one structural role with a cue.",
        yes: "Clearly explains what the beginning introduces, how the middle builds action, and how the ending closes the story.",
      },
    },
  },

  "ccss.ela.2.rl.6": {
    materials: "character dialogue script cards, voice-card icons (cheerful, grumpy, calm), and twin speech-bubble cutouts",
    stimulus:
      "Rainy Recess\n\"Oh no, rain again!\" sighed Jonah, slumping onto the rug with his soccer ball tucked under his arm. \"Now we cannot run on the field at all!\"\nAcross the table, Keiko clapped her hands and beamed. \"Hooray for rain!\" she cheered. \"That means we get to open the giant wooden block bin and build our bridge city!\"\nMs. Patel chuckled warmly, \"Sounds like our room has two very different feelings about today's clouds.\"",
    teach:
      "Just like real classmates, characters in a story do not always feel the same way about the exact same event! In 'Rainy Recess', the exact same rain clouds disappoint Jonah because he planned to play soccer, while they delight Keiko because indoor recess unlocks the wooden blocks. When we read dialogue aloud—or perform it using distinct tone, facial expression, sign, or AAC personas—giving each character their own voice brings their different points of view to life.",
    guided: {
      prompt: "How do Jonah and Keiko view the exact same rainy recess differently?",
      choices: [
        "Jonah feels disappointed about missing soccer, while Keiko feels excited to build with wooden blocks",
        "Jonah wants to build a bridge city, while Keiko wants to kick a soccer ball outside",
        "Both Jonah and Keiko feel angry that Ms. Patel closed the classroom window",
      ],
      correct: 0,
      hint: "Compare what Jonah holds under his arm with what Keiko claps her hands about.",
    },
    practice: {
      prompt: "If you are reading or performing Jonah's dialogue—'Oh no, rain again!'—which voice, tone, or persona best matches his point of view?",
      choices: [
        "A bouncy, thrilled cheer with clapping hands",
        "A low, drooping sigh showing letdown",
        "A whispered secret tone as if hiding behind a curtain",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each character from 'Rainy Recess' to their view of the rain and fitting speaking persona.",
      pairs: [
        ["Jonah", "Disappointed view; heavy sighing voice"],
        ["Keiko", "Thrilled view; bright cheering voice"],
        ["Ms. Patel", "Warm, amused observer; calm chuckling voice"],
        ["Quotation marks around spoken lines", "Signal whose voice is talking right now"],
      ],
    },
    check: {
      prompt: "Which text clue proves Keiko has a cheerful point of view about the rain before you even read her words?",
      choices: [
        "She slumped onto the rug holding a soccer ball",
        "She stared quietly out the window without moving",
        "She clapped her hands and beamed across the table",
      ],
      correct: 2,
    },
    reteach:
      "Hold up two speech-bubble cutouts—a blue raindrop bubble for Jonah and a sunny yellow bubble for Keiko. First, read Jonah's lines with drooping shoulders and a slow sighing tone (or select the 'disappointed' persona card). Next, switch to Keiko's bubble—sit tall, smile wide, and read her lines with bubbly energy! Switching voices or personas when the speaker changes helps your listener hear right away who is talking and how they see the event.",
    transfer: {
      setting: "Reader's theater circle",
      prompt: "In a class play about a surprise snow day, Granddad smiles and says, 'Time for hot cocoa by the stove!' while the mail carrier groans, 'My boots are going to sink knee-deep!' How should two readers voice these lines?",
      choices: [
        "Give Granddad a cozy, glad voice and the mail carrier a tired, grumbling voice",
        "Read both lines in the exact same robotic monotone so nobody can tell them apart",
        "Give Granddad an angry shout and the mail carrier a celebratory party cheer",
      ],
      correct: 0,
    },
    show: {
      prompt: "Why does switching to a warm, calm voice for Ms. Patel after Jonah and Keiko speak help a listener understand 'Rainy Recess'?",
      choices: [
        "Because Ms. Patel is whispering so nobody hears her joke",
        "Because it signals a third speaker who notices both students' different views with friendly humor",
        "Because teachers are never allowed to speak inside quotation marks",
      ],
      correct: 1,
      rubric: {
        what: "identifying different character points of view and matching distinct dialogue voices or personas",
        notYet: "Treats all characters as sharing one feeling or reads every speaker with an unchanged tone.",
        partly: "Identifies two characters' differing views and adjusts voice or persona with one reminder.",
        yes: "Accurately explains differing character viewpoints with text clues and assigns distinct voices, tones, or personas.",
      },
    },
  },

  "ccss.ela.2.rl.7": {
    materials: "illustrated picture-book spreads, a two-column 'Words Tell / Pictures Show' chart, and transparent clue frames",
    stimulus:
      "Page from 'Owl's Lantern'\nWords: \"Wait for me!\" called Pip as he scurried down the winding path toward the barn, clutching a small paper parcel tightly to his chest.\nIllustration Description: A glowing twilight sky turns deep purple over a red wooden barn with an open loft window. Pip, a tiny field mouse wearing a knit scarf and muddy boots, carries a parcel wrapped in twine while a barn owl leans out of the loft holding a warm amber lantern to light the stepping stones.",
    teach:
      "In a picture book or digital story, the words and the illustrations are teammates—each partner tells you part of the secret! Look at 'Owl's Lantern': the words tell us Pip's name, what he shouts, and that he clutches a paper parcel, while the illustration reveals things the words never even mentioned, like Pip being a tiny field mouse in muddy boots, the evening twilight sky, and Owl lighting the stepping stones with a lantern. Combining one clue from the words and one clue from the picture gives you the complete story.",
    guided: {
      prompt: "What important detail about the SETTING (time of day and weather/ground) do you learn from the illustration of 'Owl's Lantern' that the words do not state?",
      choices: [
        "That Pip is carrying a small paper parcel",
        "That it is purple twilight evening and the ground is muddy enough for muddy boots",
        "That Pip called out 'Wait for me!' along the path",
      ],
      correct: 1,
      hint: "Compare the Words line with the Illustration Description to spot what ONLY your eyes see in the picture.",
    },
    practice: {
      prompt: "Which answer uses BOTH a clue from the words AND a clue from the illustration to describe the character Pip?",
      choices: [
        "Pip is a tall farmer driving a red tractor down a sunny paved road",
        "Pip is an owl sitting inside a barn loft with a bright flashlight",
        "Pip is a tiny scarf-wearing field mouse clutching a twine-wrapped paper parcel as he calls out along the winding path",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each story clue from 'Owl's Lantern' into whether you learn it from the Words, the Illustration, or Both.",
      pairs: [
        ["Pip shouts 'Wait for me!'", "Words tell us"],
        ["Pip is a tiny field mouse in a knit scarf", "Illustration shows us"],
        ["Owl leans out holding an amber lantern", "Illustration shows us"],
        ["Pip carries a parcel toward the barn", "Both words and illustration"],
      ],
    },
    check: {
      prompt: "How does the illustration of Owl leaning out with an amber lantern add to the plot of 'Owl's Lantern'?",
      choices: [
        "It shows Owl actually heard Pip and is lighting the dark stepping stones so Pip arrives safely",
        "It shows Owl fell asleep and forgot Pip was coming over",
        "It proves the barn loft window is nailed tightly shut",
      ],
      correct: 0,
    },
    reteach:
      "Put our two-column chart in front of you: 'Words Tell' on the left, 'Pictures Show' on the right. First, cover the picture and read only the text—we don't even know Pip is a mouse! Next, uncover the picture and frame Owl's lantern and Pip's knit scarf with our transparent clue frame. Putting left-side word clues and right-side picture clues together turns you into a super-observant reader of print and digital stories alike.",
    transfer: {
      setting: "Digital storybook tablet",
      prompt: "On a tablet story page, the words read: 'Nora sighed and set down her heavy paintbrush.' The digital artwork shows green paint drips across her sneakers and a half-painted cardboard dragon towering taller than her desk. What does the illustration add to the plot?",
      choices: [
        "It shows Nora is resting because she has not started painting yet",
        "It shows why she feels tired—she has been painting an enormous cardboard dragon all by herself",
        "It shows Nora painted a tiny paper bookmark in two seconds",
      ],
      correct: 1,
    },
    show: {
      prompt: "A friend says, 'You only need the words on the page of Owl's Lantern to understand the scene.' Which evidence proves you need BOTH the words and the illustration?",
      choices: [
        "The words tell you Owl's favorite food, while the illustration shows a map of the whole town",
        "The illustration repeats only the quotation marks around Pip's speech",
        "The words tell Pip's exact speech and urgency, while the illustration reveals he is a mouse, the twilight time, and Owl lighting his way",
      ],
      correct: 2,
      rubric: {
        what: "combining clues from illustrations and text to demonstrate understanding of characters, setting, and plot",
        notYet: "Relies solely on words or solely on surface picture details without integrating both sources.",
        partly: "Uses one clue from text and adds one picture clue when guided to inspect the illustration.",
        yes: "Independently integrates specific details from both words and illustrations to explain character, setting, and plot.",
      },
    },
  },

  "ccss.ela.2.rl.9": {
    materials: "paired folktale story cards from different cultures, double-bubble comparison mat, and color-coded same/different tokens",
    stimulus:
      "Two Versions of the Stone Soup Tale:\n• Version 1 (European Village): A tired traveler sets a big iron pot over a village square fire, drops in one smooth gray stone, and invites curious townsfolk to add carrots, onions, and herbs until everyone shares a steaming feast.\n• Version 2 (Zen Mountain Village): Three traveling monks place three river stones in a kettle in a quiet mountain village, and neighbors bring bamboo shoots, mushrooms, ginger, and noodles, discovering that sharing turns a quiet evening into a joyful lantern celebration.",
    teach:
      "Some beloved stories travel all around the world, and each author or culture dresses the same core tale in its own foods, helpers, settings, and traditions! Look at our two versions of Stone Soup: in both tellings, visitors begin soup with stones and inspire a shy village to share what they have until everyone feasts together. Yet the characters, local ingredients like carrots versus ginger and noodles, and the lantern celebration reflect each version's own culture and setting.",
    guided: {
      prompt: "What core story idea stays the SAME in both Version 1 and Version 2 of Stone Soup?",
      choices: [
        "Three monks always light paper lanterns beside a mountain stream",
        "Carrots and onions are the only ingredients allowed in the iron pot",
        "Travelers start a stone soup that inspires neighbors to pitch in ingredients and share a community feast",
      ],
      correct: 2,
      hint: "Look past the specific foods and settings to see the big heart of BOTH plots.",
    },
    practice: {
      prompt: "How does each version's setting and culture shape the ingredients neighbors bring to the pot?",
      choices: [
        "Version 1 features carrots, onions, and herbs, while Version 2 features bamboo shoots, mushrooms, ginger, and noodles",
        "Version 1 uses snowballs and pinecones, while Version 2 uses apples and peanut butter",
        "Both versions use the exact same recipe with zero regional differences",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each detail from the two Stone Soup tellings into Version 1, Version 2, or Both Versions.",
      pairs: [
        ["One tired traveler starts an iron pot in the village square", "Version 1 (European Village)"],
        ["Three monks cook with ginger, noodles, and a lantern celebration", "Version 2 (Zen Mountain Village)"],
        ["Visitors place stones in water to spark curiosity", "Both Versions"],
        ["Sharing turns small gifts into a joyful community feast", "Both Versions"],
      ],
    },
    check: {
      prompt: "Besides the ingredients, which pair shows another clear difference between Version 1 and Version 2?",
      choices: [
        "Version 1 has no soup at the end, while Version 2 has a giant feast",
        "Version 1 features one tired traveler, while Version 2 features three traveling monks and a lantern celebration",
        "Version 1 takes place on a boat, while Version 2 takes place on a desert island",
      ],
      correct: 1,
    },
    reteach:
      "Lay Version 1's cards on the left side of our double-bubble mat and Version 2's cards on the right. Put green 'Same' tokens down the center spine for the tale's backbone—stones in a pot, curious neighbors adding food, everyone sharing joyfully. Put orange 'Different' tokens on the outer wings for the cultural touches—iron pot versus kettle, one traveler versus three monks, herbs versus bamboo shoots and ginger. That visual map shows how one timeless story blooms in many cultures!",
    transfer: {
      setting: "World Cinderella bookshelf",
      prompt: "In the French Cinderella tale, a fairy godmother crafts glass slippers for a royal ball, while in the Chinese Yeh-Shen tale, a magical golden fish helps Yeh-Shen attend a spring festival in woven golden slippers. What stays the same, and how does culture shape a difference?",
      choices: [
        "Nothing is alike because one story has no slippers and no kindness at all",
        "Both stories take place at the exact same French palace with the exact same fairy godmother",
        "Both feature a kind hero aided by a magical helper and special slippers, while the helper and festival setting reflect each culture",
      ],
      correct: 2,
    },
    show: {
      prompt: "Why is reading TWO versions of Stone Soup from different cultures richer than reading only one?",
      choices: [
        "It lets you see the shared lesson about generosity while appreciating how each culture shapes the characters, foods, and celebration",
        "It proves that one version copied the wrong vegetable list by mistake",
        "It shows that folktales can never change their setting or characters across cultures",
      ],
      correct: 0,
      rubric: {
        what: "comparing and contrasting two versions of the same story from different authors or cultures",
        notYet: "Retells only one version or states that the two versions are completely identical or completely unrelated.",
        partly: "Names one similarity and one difference between two versions and links a difference to culture with a cue.",
        yes: "Accurately compares core similarities and contrasts how different authors or cultures shape characters, settings, or details.",
      },
    },
  },
};
