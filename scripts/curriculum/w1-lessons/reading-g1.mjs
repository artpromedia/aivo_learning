/**
 * Wave 1 bespoke lesson source for shard `reading-g1` (40 Grade 1 Reading & Language Arts skills).
 * Authored for AIVO Learning (tutor: Sage). Untimed, read-aloud friendly, AAC/multi-modal ready.
 */
export const lessons = {
  // =========================================================================
  // VOCABULARY (10 skills: ccss.ela.1.l.4 – ccss.ela.1.l.6)
  // =========================================================================

  "ccss.ela.1.l.4": {
    materials: "sentence strips, three word-detective tool cards, and sticky notes",
    teach:
      "When you bump into a brand-new word or a word with two meanings, you have a whole toolbox to help you figure it out. First, you can check the other words in the sentence for clues. Second, you can peek at a word part like un- or -ful. Third, you can spot a friendly root word hiding inside it, like jump inside jumped. If your first tool does not clear up the word, you simply reach for another tool in your kit.",
    guided: {
      prompt:
        "Read this sentence together: 'Maya watched the brown bat fly out of the dark cave at dusk.' Which tool helps you know what 'bat' means here?",
      choices: [
        "Using the sentence clues 'fly' and 'dark cave' to see it is a flying animal",
        "Breaking 'bat' into a prefix and a suffix to read its ending",
        "Counting the letters in 'bat' to guess a baseball game",
      ],
      correct: 0,
      hint: "Look at the words around 'bat' to see what it is doing and where it lives.",
    },
    practice: {
      prompt:
        "Read this sentence: 'Noah felt joyful when his puppy wagged its tail and licked his chin.' You want to know what 'joyful' means. Which word-solving move fits best?",
      choices: [
        "Look only at the very first letter 'j' and pick any word that starts with j",
        "Spot the root 'joy' plus the ending '-ful' and check the happy puppy clue",
        "Skip the whole sentence and flip straight to the back cover",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each tricky word situation to the best word-solving tool for figuring it out.",
      pairs: [
        ["The word 'bark' appears next to 'oak tree' and 'rough'", "Sentence clues"],
        ["The word 'retie' has 're-' in front of 'tie'", "Word parts"],
        ["The word 'painted' shares its base with 'paint' and 'painting'", "Root family"],
        ["The word 'spring' sits next to 'flowers bloom after winter'", "Sentence clues"],
      ],
    },
    check: {
      prompt:
        "You try breaking the word 'jam' into prefixes and endings, but it has none. The sentence says: 'Grandpa spread sweet berry jam on my warm toast.' What should you try next?",
      choices: [
        "Keep looking for a hidden prefix inside 'jam'",
        "Close the book because the first tool did not work",
        "Switch to sentence clues like 'spread', 'sweet berry', and 'warm toast'",
      ],
      correct: 2,
    },
    reteach:
      "Think of solving a new word like opening a stuck lunchbox. If pulling one tab does not work, you try the other side instead of giving up. For a word with two meanings, like 'ring' on a finger or 'ring' on a bell, the rest of the sentence tells the story. For a longer word like 'unhappy' or 'helping', covering the beginning or ending shows the smaller word you already know.",
    transfer: {
      setting: "Classroom science table",
      prompt:
        "At the science table, a label says: 'The rough rock will sink to the bottom of the water tub.' You know a kitchen sink, so you pause. What does 'sink' mean on this science label?",
      choices: [
        "A metal basin with a faucet for washing dishes",
        "Drop down under the water to the bottom",
        "Float gently on top like a dry maple leaf",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read the sentence: 'Leo had to repack his damp raincoat after the puddle walk.' What does 'repack' mean, and how can you check?",
      choices: [
        "Pack it again, shown by 're-' plus 'pack' and the puddle walk clue",
        "Throw away the coat, shown by the word 'damp' at the end",
        "Wear two coats at once, shown by counting two syllables",
      ],
      correct: 0,
      rubric: {
        what: "Choose and switch word-solving strategies for unknown and multiple-meaning words",
        notYet:
          "The learner guesses an unrelated meaning or stays stuck on one word-solving tool without checking clues in the sentence or word parts.",
        partly:
          "The learner uses one strategy such as sentence clues or word parts with a reminder from an adult to double-check the meaning.",
        yes:
          "The learner selects a fitting strategy—sentence clues, word parts, or root family—to determine a word's meaning and switches tools when needed, using speech, sign, pointing, or AAC.",
      },
    },
  },

  "ccss.ela.1.l.4a": {
    materials: "magnifying glass cutouts, sentence cards, and green highlighter tape",
    teach:
      "Every sentence is full of helpful neighbor words that whisper what an unfamiliar word means. When you meet a word you do not know yet, keep reading to the end of the sentence. Look for describing words, action words, or examples sitting right beside it. Those neighbor words act like puzzle pieces that show the exact meaning of the mystery word.",
    guided: {
      prompt:
        "Listen to this sentence: 'The timid kitten hid behind the sofa pillows when the loud vacuum turned on.' Which meaning fits 'timid'?",
      choices: [
        "Loud and excited to chase a spinning ball",
        "Shy and easily scared by sudden noise",
        "Hungry for a saucer of warm milk",
      ],
      correct: 1,
      hint: "Notice what the kitten did—hiding behind the sofa pillows when something loud started.",
    },
    practice: {
      prompt:
        "Read this sentence: 'After walking up the steep hill in the bright sun, Jayden felt parched and drank two full cups of cold water.' What does 'parched' mean here?",
      choices: [
        "Ready to curl up for a quiet afternoon nap",
        "Dressed in a heavy winter scarf and mittens",
        "Very thirsty and needing a cool drink",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each mystery word in a sentence to the clue words that explain its meaning.",
      pairs: [
        ["The 'fragile' teacup might crack if it drops", "might crack if it drops"],
        ["The 'enormous' elephant filled the whole shady gate", "filled the whole shady gate"],
        ["The 'drowsy' owl blinked slowly and yawned", "blinked slowly and yawned"],
        ["The 'chilly' breeze made Ana zip up her fleece jacket", "made Ana zip up her fleece jacket"],
      ],
    },
    check: {
      prompt:
        "Read this sentence: 'Rosa used a damp cloth to wipe the sticky jam off the wooden table.' Which words in the sentence give the best clue that 'damp' means a little wet?",
      choices: [
        "cloth to wipe the sticky jam off",
        "Rosa used a wooden table",
        "off the wooden table",
      ],
      correct: 0,
    },
    reteach:
      "Picture yourself playing a guessing game with a friend. If I say, 'Put on your _____ because raindrops are splashing on the porch,' you can guess raincoat or boots without even seeing the word! Reading works the same way. Cover the hard word with your finger, read the rest of the sentence aloud, and ask, 'What word makes total sense right in that blank?'",
    transfer: {
      setting: "Neighborhood park trail",
      prompt:
        "On a park trail sign, you read: 'Please stay on the paved path so you do not trample the tiny wildflower sprouts.' What does 'trample' mean on this sign?",
      choices: [
        "Water the flowers with a green watering can",
        "Step on and crush the little plants",
        "Draw a bright picture of the yellow blooms",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this sentence: 'Devon peered into the murky pond and could not see his toes through the muddy brown water.' What does 'murky' mean?",
      choices: [
        "Sparkling clear like clean window glass",
        "Frozen into thick slippery winter ice",
        "Cloudy and dark so it is hard to see through",
      ],
      correct: 2,
      rubric: {
        what: "Use sentence context clues to determine the meaning of an unfamiliar word",
        notYet:
          "The learner selects a meaning that does not match the surrounding words and needs modeling to reread the full sentence for clues.",
        partly:
          "The learner identifies a reasonable meaning with a prompt to point out the helpful neighbor words in the sentence.",
        yes:
          "The learner uses surrounding words in a sentence to select or explain the meaning of an unfamiliar word and points out the clue words in any mode.",
      },
    },
  },

  "ccss.ela.1.l.4b": {
    materials: "two-color word-part cards for prefixes, base words, and suffixes",
    teach:
      "Some words are built like toy trains with extra pieces snapped onto the front or the back. A piece snapped onto the front is a prefix: 'un-' means not or undo, like 'untie', and 're-' means again, like 'reread'. A piece snapped onto the back is a suffix: '-ful' means full of, like 'helpful', and '-less' means without, like 'shoeless'. Breaking a word into its base and its add-on unlocks the meaning.",
    guided: {
      prompt:
        "Look at the word 'unpack'. The base word is 'pack' and the prefix is 'un-'. What does 'unpack' mean?",
      choices: [
        "Take things back out of a bag or box",
        "Pack the exact same bag two times",
        "Carry a heavy backpack up the stairs",
      ],
      correct: 0,
      hint: "Remember that 'un-' means to undo an action, just like 'unzip' undoes a zipper.",
    },
    practice: {
      prompt:
        "Look at the word 'careful'. The base word is 'care' and the ending is '-ful'. Which meaning matches 'careful'?",
      choices: [
        "Forgetting to look where you are stepping",
        "Doing something with lots of care and attention",
        "Stopping an activity before it is finished",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each word with a prefix or suffix to what the whole word means.",
      pairs: [
        ["rebuild", "build it one more time"],
        ["unbutton", "undo the buttons"],
        ["fearless", "without feeling afraid"],
        ["painter", "a person who paints"],
      ],
    },
    check: {
      prompt:
        "Which word means 'to read a favorite page again'?",
      choices: [
        "unread",
        "reader",
        "reread",
      ],
      correct: 2,
    },
    reteach:
      "Use two colored cards to see how word parts work with your hands. Put the base word 'zip' on a white card. Snap a blue card 'un-' in front to make 'unzip'—now you undo the zipper! Take 'un-' away and snap 're-' in front to make 'rezip'—now you zip it up again. Each small add-on piece carries its own steady meaning every time you spot it.",
    transfer: {
      setting: "Art shelf cleanup",
      prompt:
        "A basket in the art corner has a sign that says 'Refill the glue cups when empty.' What does the sign ask helpers to do?",
      choices: [
        "Fill the glue cups up again",
        "Dump out all the glue on the tray",
        "Put the lids away without any glue",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Break the word 'spotless' into its base word 'spot' and suffix '-less'. If the lunch table is 'spotless', how does it look?",
      choices: [
        "Covered in purple paint dots",
        "Clean with not a single spot left on it",
        "Set with colorful spotted placemats",
      ],
      correct: 1,
      rubric: {
        what: "Use common prefixes and suffixes to determine word meaning",
        notYet:
          "The learner reads the base word or affix alone without combining their meanings to explain the whole word.",
        partly:
          "The learner separates a familiar prefix or suffix from its base word with a cue and states part of the meaning.",
        yes:
          "The learner separates a common prefix or suffix from its base word and selects or states the accurate meaning of the whole word.",
      },
    },
  },

  "ccss.ela.1.l.4c": {
    materials: "word-family tree mats, root word cards, and dry-erase markers",
    teach:
      "A root word is the main word hiding inside a whole family of related words. Think of the root word 'look'. When we add small endings, it grows into 'looks', 'looked', and 'looking'—all part of the same 'look' family! Spotting the root word inside a longer word helps you read it smoothly and know right away what the word is talking about.",
    guided: {
      prompt:
        "Look at these three words together: 'jumps', 'jumped', and 'jumping'. What is the shared root word hiding inside all three?",
      choices: [
        "ing",
        "jump",
        "umped",
      ],
      correct: 1,
      hint: "Cover the '-s', '-ed', and '-ing' endings at the back to see the word that stays the same.",
    },
    practice: {
      prompt:
        "Look at this word family: 'helps', 'helped', 'helping', 'helper'. Which word below also belongs in the exact same root family?",
      choices: [
        "hello",
        "helmet",
        "helpful",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each word card into the root-word family where it belongs.",
      pairs: [
        ["playing", "Root: play"],
        ["walked", "Root: walk"],
        ["played", "Root: play"],
        ["walks", "Root: walk"],
      ],
    },
    check: {
      prompt:
        "Which word has 'paint' as its root word?",
      choices: [
        "painting",
        "pancake",
        "partner",
      ],
      correct: 0,
    },
    reteach:
      "Imagine a root word as the sturdy trunk of a tree, and words like 'kicks', 'kicked', and 'kicking' as branches growing from that trunk. Take a sticky note and cover the ending '-s', '-ed', or '-ing'. Every time you uncover the trunk, you see the same familiar root word, and you know the whole branch shares its meaning too.",
    transfer: {
      setting: "Classroom gardening chart",
      prompt:
        "On the class plant chart, you see the words 'plants', 'planted', and 'planting'. Which single root word connects all three job words on the chart?",
      choices: [
        "plan",
        "plant",
        "ant",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at the group of words: 'calls', 'called', 'calling'. Which word does NOT share the same root word as the others?",
      choices: [
        "caller",
        "recall",
        "camel",
      ],
      correct: 2,
      rubric: {
        what: "Identify common root words and their inflectional forms",
        notYet:
          "The learner matches words only by their starting letters rather than identifying the shared root word and meaning.",
        partly:
          "The learner spots the root word when endings are highlighted or covered by an adult, needing support on new word families.",
        yes:
          "The learner independently names or selects the shared root word across inflected forms and sorts words accurately into root families.",
      },
    },
  },

  "ccss.ela.1.l.5": {
    materials: "word-web mats, picture-word cards, and two-choice sentence strips",
    teach:
      "Words are not islands—they live in friendly neighborhoods! Some words belong to the same group, like 'mitten' and 'coat' in winter clothes. Other words are near-twins that mean almost the same thing, like 'chilly' and 'freezing', or 'trot' and 'sprint'. When you notice how words connect and where near-twins differ, you can choose the word that paints the clearest picture.",
    guided: {
      prompt:
        "You want to tell a friend about holding a tiny baby chick gently in your hands. Which word fits the moment better?",
      choices: [
        "cradle",
        "squeeze",
        "toss",
      ],
      correct: 0,
      hint: "Think about which word shows holding something tiny with soft, gentle care.",
    },
    practice: {
      prompt:
        "How are the words 'apple', 'banana', and 'peach' connected to one another?",
      choices: [
        "They are all vehicles that roll on busy roads",
        "They are all sweet fruits that people can eat",
        "They are all cozy blankets for bedtime",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each pair of words to the kind of connection they share.",
      pairs: [
        ["drum and flute", "Same group: musical instruments"],
        ["chilly and freezing", "Near-twins that differ in strength"],
        ["spoon and bowl", "Same group: kitchen meal items"],
        ["whisper and shout", "Opposite ways to use a voice"],
      ],
    },
    check: {
      prompt:
        "It just started raining a few light drops—not a big thunderstorm. Which sentence picks the best-fitting word?",
      choices: [
        "A roaring flood is pounding on the roof.",
        "A giant blizzard is burying the swings.",
        "A light drizzle is tapping on the window.",
      ],
      correct: 2,
    },
    reteach:
      "Try making a word web with a partner. Put a word like 'dog' in the middle. One spoke connects to its group ('pets'), another spoke connects to a real-life spot ('backyard'), and another spoke connects to near-twin action words ('bark' and 'yap'). Talking about why 'yap' fits a tiny puppy while 'bark' fits a big hound helps your brain store every word connection.",
    transfer: {
      setting: "School hallway walk",
      prompt:
        "Your class is walking quietly past a room where kindergarteners are resting. Which word best describes how your feet should move?",
      choices: [
        "tiptoe",
        "stomp",
        "clatter",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A soup bowl just came off the stove and steam is curling up high. Which word fits the soup better than 'warm', and why?",
      choices: [
        "'Cool', because steam shows the soup has ice cubes inside",
        "'Steaming hot', because curling steam shows much stronger heat than just warm",
        "'Breezy', because soup always blows like autumn wind",
      ],
      correct: 1,
      rubric: {
        what: "Demonstrate word relationships and choose between closely related words",
        notYet:
          "The learner chooses a loosely related word without explaining or showing how the two words connect or differ.",
        partly:
          "The learner selects a fitting related word with adult prompting to compare the two meanings.",
        yes:
          "The learner selects the best-fitting related word for a context and explains or shows the word relationship using speech, sign, pointing, or AAC.",
      },
    },
  },

  "ccss.ela.1.l.5a": {
    materials: "printed word cards, three sorting trays, and category header strips",
    teach:
      "Sorting words into categories helps us understand what a whole group of words means. Instead of sorting only toys or pictures, first graders can sort printed and spoken words! For example, 'scarf', 'boot', and 'jacket' all belong in the clothing category because you wear them on your body. Naming what the group shares is the secret to every category.",
    guided: {
      prompt:
        "Look at these four word cards: 'scarlet', 'yellow', 'purple', 'green'. Which category name fits all four words?",
      choices: [
        "Things that grow underground",
        "Animals that live in ponds",
        "Colors we can see and paint with",
      ],
      correct: 2,
      hint: "Say each word aloud and think about where you see all four in a crayon box.",
    },
    practice: {
      prompt:
        "Which word card belongs in the category 'Classroom tools for making things'?",
      choices: [
        "scissors",
        "pillow",
        "thunder",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each printed word card into the category where it belongs.",
      pairs: [
        ["mittens", "Clothing"],
        ["rainy", "Weather"],
        ["sneakers", "Clothing"],
        ["windy", "Weather"],
      ],
    },
    check: {
      prompt:
        "Look at this group of words: 'hammer', 'wrench', 'screwdriver', 'banana'. Which word does NOT fit the category?",
      choices: [
        "wrench",
        "banana",
        "hammer",
      ],
      correct: 1,
    },
    reteach:
      "Imagine putting away groceries or art supplies at home. Cans go on one shelf, apples go in the fruit bowl, and crayons go in the art bin. Word categories work just like tidy shelves in your mind! When you read a word card, ask yourself, 'What job does this thing do, or what kind of thing is it?' Then place it on the shelf that matches.",
    transfer: {
      setting: "Packing a weekend bag",
      prompt:
        "You are reading a printed packing list: 'socks, sweater, cap, toothbrush'. Which three words belong in the 'Clothing' category?",
      choices: [
        "socks, toothbrush, and cap",
        "sweater, toothbrush, and socks",
        "socks, sweater, and cap",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student sorts the words 'bicycle', 'ferry', 'train', and 'bus' into one tray. What makes all four words part of the same category?",
      choices: [
        "They are all ways people travel from one place to another",
        "They are all small snacks you pack in a lunchbox",
        "They are all wild birds that build nests in trees",
      ],
      correct: 0,
      rubric: {
        what: "Sort printed and spoken words into categories and name the shared idea",
        notYet:
          "The learner groups word cards randomly or by surface spelling features rather than by shared category meaning.",
        partly:
          "The learner sorts most word cards into given categories and identifies the shared idea with one verbal or visual prompt.",
        yes:
          "The learner accurately sorts word cards into meaningful categories and states or selects the big idea that unites each category.",
      },
    },
  },

  "ccss.ela.1.l.5b": {
    materials: "sentence-frame cards ('A ___ is a ___ that ___') and riddle picture cards",
    teach:
      "A great way to explain what a word means is to use two clues: first name its group, and then tell one special trait that sets it apart! For example, 'A duck is a bird that swims with webbed feet.' Naming just 'bird' could mean an eagle or a robin, so adding 'that swims' makes your definition sharp and clear.",
    guided: {
      prompt:
        "Which definition explains the word 'umbrella' using BOTH its group and a key trait?",
      choices: [
        "An umbrella is a shiny plastic thing you carry in a bag.",
        "An umbrella is a rain tool that opens wide to keep you dry.",
        "An umbrella can be bright blue, red, or striped yellow.",
      ],
      correct: 1,
      hint: "Look for the choice that names what kind of item it is AND the special job it does.",
    },
    practice: {
      prompt:
        "Read this group-plus-trait clue: 'This is a furry farm animal that gives us soft wool for sweaters.' Which word fits the definition?",
      choices: [
        "frog",
        "turtle",
        "sheep",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each word to its clear 'group plus key trait' definition.",
      pairs: [
        ["clock", "a tool that shows the time of day"],
        ["shark", "an ocean fish with rows of sharp teeth"],
        ["couch", "a soft piece of furniture for sitting together"],
        ["cactus", "a desert plant covered in sharp spines"],
      ],
    },
    check: {
      prompt:
        "How could you finish this definition frame for a 'firetruck'? 'A firetruck is a _____ that _____.'",
      choices: [
        "vehicle — carries water hoses and ladders to put out fires",
        "snack — tastes crunchy when you pack it for recess",
        "animal — sleeps inside a hollow tree all winter",
      ],
      correct: 0,
    },
    reteach:
      "Play 'Two-Clue Riddle' with a partner! Hold a secret card, like 'banana'. First tell the big team it belongs to: 'It is a fruit.' Then give the special detail that rules out apples and grapes: 'It is yellow and you peel it before eating.' Putting 'group + special trait' together turns you into a dictionary author!",
    transfer: {
      setting: "Describing a lost item",
      prompt:
        "At the school lost-and-found table, you want to explain what a 'thermos' is to a younger buddy. Which group-plus-trait explanation is clearest?",
      choices: [
        "It is something sitting over there on the shelf.",
        "It is a sturdy bottle that keeps soup or cocoa warm until lunch.",
        "It has my sticker on the side of it.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Listen to the clue: 'A penguin is a bird that cannot fly in the air, but uses its wings to swim in icy water.' What two parts make this a strong definition?",
      choices: [
        "It rhymes at the end and has five bouncy words in a row",
        "It tells only the penguin's favorite color and bedtime snack",
        "It names its group (bird) and special traits (swims, cannot fly)",
      ],
      correct: 2,
      rubric: {
        what: "Define words by category and one or more key attributes",
        notYet:
          "The learner gives a single vague detail or points to an object without naming its category and distinguishing trait.",
        partly:
          "The learner names either the category or a key trait and completes the second half using the sentence frame with one cue.",
        yes:
          "The learner defines familiar words using both a category and a key attribute, and identifies words from category-plus-trait clues.",
      },
    },
  },

  "ccss.ela.1.l.5c": {
    materials: "home-and-school photo cards, word badges, and personal connection sticky notes",
    teach:
      "Words really stick in your memory when you connect them to your own life! If our word is 'cozy', think of a real place that feels warm and snug, like curling up under a quilt on a rainy evening. If our word is 'sturdy', think of a solid wooden bench or a strong backpack. Connecting describing words to real places and things makes every word yours.",
    guided: {
      prompt:
        "Which spot at home or school is the best real-life example of the word 'cozy'?",
      choices: [
        "A reading corner with soft floor pillows and a warm lamp",
        "A windy bus stop on a sleeting morning",
        "A noisy gym floor during indoor kickball",
      ],
      correct: 0,
      hint: "Think about where your body feels warm, soft, and tucked-in comfortable.",
    },
    practice: {
      prompt:
        "Think about a freshly swept classroom hallway right before school starts—no footsteps, no voices, just stillness. Which describing word connects best to that real-life moment?",
      choices: [
        "crowded",
        "peaceful",
        "slippery",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each describing word to a real-life object or place that fits it.",
      pairs: [
        ["sturdy", "a thick wooden picnic bench that holds four kids"],
        ["fragile", "a thin glass ornament hanging on a branch"],
        ["gentle", "petting a sleeping bunny with soft fingers"],
        ["bustling", "a busy grocery aisle right before dinner"],
      ],
    },
    check: {
      prompt:
        "Mateo says his thick wool winter mittens are 'scratchy'. Why does 'scratchy' connect to real life for Mateo?",
      choices: [
        "They play upbeat music when he claps",
        "They taste sweet like strawberry yogurt",
        "The rough yarn tickles and pricks his skin when he puts them on",
      ],
      correct: 2,
    },
    reteach:
      "Take a mini 'word walk' right where you are sitting. Look around the room and spot something 'smooth', like a tabletop or a whiteboard. Then spot something 'bumpy', like a carpet rug or a woven basket. Every time you touch or picture a real thing that matches a new word, your brain builds a bridge between the word and your world.",
    transfer: {
      setting: "Family kitchen snack time",
      prompt:
        "You bite into a crisp celery stick and hear a loud snap. Which real-life describing word fits that snack best?",
      choices: [
        "crunchy",
        "soggy",
        "velvety",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Someone asks you for a real-life example of the word 'helpful' at school. Which example fits the word and shows why?",
      choices: [
        "Leaving puzzle pieces scattered under the rug after centers",
        "Holding the heavy door open so a classmate carrying art trays can walk through",
        "Hiding your library book inside your coat pocket",
      ],
      correct: 1,
      rubric: {
        what: "Connect describing words to concrete real-life people, places, and objects",
        notYet:
          "The learner selects an example that does not match the meaning of the describing word and needs concrete modeling.",
        partly:
          "The learner names or picks a fitting real-life example with a prompt to tell why the word applies.",
        yes:
          "The learner connects describing words to authentic home or school examples and explains or shows why the word fits.",
      },
    },
  },

  "ccss.ela.1.l.5d": {
    materials: "shade-of-meaning paint strips, action verb cards, and size-picture cards",
    teach:
      "Some words live in the same family, yet they do NOT mean the exact same thing! Action words can differ in how you do them: 'peek' is a quick little look around a corner, while 'stare' is looking hard without blinking. Describing words can differ in strength: a dog can be 'big', a bear can be 'huge', and a blue whale is 'gigantic'! Choosing the right shade makes your meaning shine.",
    guided: {
      prompt:
        "Compare the action words 'peek', 'glance', and 'stare'. If Ava opens her bedroom door just a crack to see if her birthday cake is ready, which word fits best?",
      choices: [
        "stare",
        "march",
        "peek",
      ],
      correct: 2,
      hint: "Think about a small, careful look through a tiny opening.",
    },
    practice: {
      prompt:
        "Put these three size words in order from smallest to strongest: 'gigantic', 'large', 'huge'. Which word shows the VERY biggest size?",
      choices: [
        "gigantic",
        "large",
        "medium",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each action or describing word to the exact way or strength it shows.",
      pairs: [
        ["stomp", "walk with heavy, noisy steps"],
        ["tiptoe", "walk lightly on the tips of your toes"],
        ["chilly", "a little cold—a light sweater helps"],
        ["freezing", "icy cold—you need coat, hat, and mittens"],
      ],
    },
    check: {
      prompt:
        "Leo does not want to wake his sleeping baby brother, so he tells his mom a secret right by her ear. Which action word matches how Leo talks?",
      choices: [
        "bellows",
        "whispers",
        "cheers",
      ],
      correct: 1,
    },
    reteach:
      "Think of a paint strip from a hardware store that goes from light blue to deep navy blue. Words have light, medium, and strong shades too! Act them out with your face or hands: give a tiny 'smile', then a wide 'grin', then a big 'laugh'. Feel the difference in your body—that physical difference is what separates near-twin words.",
    transfer: {
      setting: "Watching animals at the zoo",
      prompt:
        "At the zoo, a cheetah runs across the grassy field as a blur of spots. Which action word captures that movement better than 'walk'?",
      choices: [
        "stroll",
        "waddle",
        "sprint",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A soup spoon feels slightly warm, while a campfire log glows bright orange and could burn your fingers. Which pair correctly matches the weaker and stronger heat words?",
      choices: [
        "The spoon is 'warm' and the glowing log is 'scorching'",
        "The spoon is 'scorching' and the glowing log is 'chilly'",
        "Both the spoon and the glowing log are 'lukewarm'",
      ],
      correct: 0,
      rubric: {
        what: "Distinguish shades of meaning among closely related verbs and adjectives",
        notYet:
          "The learner treats closely related verbs or adjectives as interchangeable without noticing manner or intensity differences.",
        partly:
          "The learner distinguishes two shades of meaning when modeled or acted out, needing a cue for subtler pairs.",
        yes:
          "The learner accurately chooses between verbs differing in manner and adjectives differing in intensity and shows or explains the difference.",
      },
    },
  },

  "ccss.ela.1.l.6": {
    materials: "new-word jar cards, conjunction bridge strips ('because', 'and', 'but', 'so'), and story picture cards",
    teach:
      "Every story we read aloud and every talk we share adds fresh words to your personal word bank! Just as important are little linker words—like 'because', 'and', 'but', and 'so'—that snap two ideas together like train couplers. For example, instead of two choppy ideas, you can say, 'The turtle hid inside its shell because a hawk flew overhead.' That little word 'because' explains why!",
    guided: {
      prompt:
        "Choose the best linker word to join these two ideas: 'We stayed indoors for recess _____ thick gray clouds dropped heavy rain.'",
      choices: [
        "but",
        "because",
        "or",
      ],
      correct: 1,
      hint: "The second part tells the reason why the class stayed indoors.",
    },
    practice: {
      prompt:
        "During our read-aloud about beavers, we learned the word 'lodge' means a beaver's cozy stick home. Which sentence uses 'lodge' AND a linker word clearly?",
      choices: [
        "The brown beaver lodge beside the calm muddy riverbank.",
        "Beavers swim across the chilly river so blue pencils.",
        "The beaver packed mud onto its lodge because snow was coming.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each little linker word to the job it does between two ideas.",
      pairs: [
        ["because", "tells the reason why something happened"],
        ["and", "adds a second idea that goes along with the first"],
        ["but", "shows a surprise or a different idea"],
        ["so", "tells what happened next as a result"],
      ],
    },
    check: {
      prompt:
        "Finish this sentence using the right linker word: 'Nora wanted to ride her scooter, _____ one wheel was wobbly.'",
      choices: [
        "but",
        "because",
        "so",
      ],
      correct: 0,
    },
    reteach:
      "Hold up two hands like two separate islands: one hand is 'I brought my library card' and the other hand is 'I want to borrow a dinosaur book.' Now lock your fingers together to make a bridge! The word 'because' is the bridge connecting your two islands into one smooth thought. Practicing linker words in everyday talk makes your speaking and writing sound clear and grown-up.",
    transfer: {
      setting: "Show-and-tell circle",
      prompt:
        "During show-and-tell, you explain a pinecone you found on a hike. Which sentence uses a linker word to explain why its scales were shut tight?",
      choices: [
        "The pinecone scales closed tight and yellow boots.",
        "The pinecone scales closed tight because morning rain made the air damp.",
        "The pinecone scales closed tight or a shiny marble.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "We learned the word 'nectar' means sweet flower juice. Which sentence uses 'nectar' and links two ideas sensibly?",
      choices: [
        "Butterflies visit bright flowers or nectar.",
        "Nectar is a tall wooden chair because butterflies.",
        "Butterflies land on bright flowers so they can sip sweet nectar.",
      ],
      correct: 2,
      rubric: {
        what: "Use newly learned vocabulary and common conjunctions to connect ideas",
        notYet:
          "The learner uses single words or pairs ideas with a linker that does not match the relationship between the two thoughts.",
        partly:
          "The learner uses either a new vocabulary word or a fitting conjunction in a sentence, needing a cue to combine both smoothly.",
        yes:
          "The learner incorporates newly learned words and common linkers such as 'because', 'and', 'but', or 'so' to connect ideas clearly via speech, sign, writing, or AAC.",
      },
    },
  },

  // =========================================================================
  // PRINT CONCEPTS (1 skill: ccss.ela.1.rf.1a)
  // =========================================================================

  "ccss.ela.1.rf.1a": {
    materials: "printed mini-paragraph strips, green start-dot stickers, and red stop-dot stickers",
    stimulus:
      "Toby found a smooth blue pebble by the creek. Did he put it in his pocket? Yes, he carried it all the way home!",
    teach:
      "Every written sentence wears two clear signals so your eyes know right where it begins and where it ends. At the beginning, the very first word starts with a tall capital letter. At the end, an ending mark—a period (.), a question mark (?), or an exclamation mark (!)—tells your voice to stop. Counting those start-and-stop pairs shows you exactly how many sentences sit inside a paragraph.",
    guided: {
      prompt:
        "Look at the mini-story about Toby's pebble. Which word is the very first word of the first sentence, wearing a capital letter?",
      choices: [
        "Toby",
        "smooth",
        "creek",
      ],
      correct: 0,
      hint: "Touch the very start of the first line and look for the tall uppercase letter.",
    },
    practice: {
      prompt:
        "Count the capital starts and the ending marks (., ?, !) in the Toby paragraph. How many complete sentences are in that short passage?",
      choices: [
        "Two sentences",
        "Three sentences",
        "Five sentences",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each print clue from a sentence to the job it shows a reader.",
      pairs: [
        ["Capital letter on the first word", "Marks where a new sentence begins"],
        ["Period (.)", "Ends a telling sentence"],
        ["Question mark (?)", "Ends an asking sentence"],
        ["Exclamation mark (!)", "Ends an excited sentence"],
      ],
    },
    check: {
      prompt:
        "In the Toby passage, where does the SECOND sentence begin and end?",
      choices: [
        "Begins with 'Toby' and ends with 'home!'",
        "Begins with 'Yes' and ends with 'home!'",
        "Begins with 'Did' and ends with 'pocket?'",
      ],
      correct: 2,
    },
    reteach:
      "Think of a sentence like a little train car on a track. The engine at the front is always a tall capital letter, and the caboose at the back is always a period, question mark, or exclamation mark. Put a green dot on every starting capital and a red dot on every ending mark. Count the green-to-red pairs, and you can spot every single sentence in any book!",
    transfer: {
      setting: "Classroom morning message",
      prompt:
        "On the morning board, you read: 'Today is art day. Bring your smock! Are you ready to paint?' How many sentences are written on the board?",
      choices: [
        "Three sentences, ending with a period, an exclamation mark, and a question mark",
        "One long sentence because all the words fit on the same board",
        "Four sentences, one for every big word in the note",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this two-line note: 'My cat naps on the warm rug. Where did her yellow yarn go?' Which clue proves there are two sentences here?",
      choices: [
        "There are two furry animal words printed near the top",
        "There are two capital starts ('My', 'Where') with two end marks ('.', '?')",
        "There are two separate lines of print sitting on the card",
      ],
      correct: 1,
      rubric: {
        what: "Identify sentence boundaries using first-word capitalization and ending punctuation",
        notYet:
          "The learner counts lines of text or individual words instead of using capital letters and end marks to find sentence boundaries.",
        partly:
          "The learner points to either the starting capital letter or the ending punctuation and counts sentences with one adult reminder.",
        yes:
          "The learner independently locates each sentence's capital first word and ending punctuation and accurately states the sentence count.",
      },
    },
  },

  // =========================================================================
  // PHONOLOGICAL AWARENESS (3 skills: ccss.ela.1.rf.2d, 2a, 2c)
  // =========================================================================

  "ccss.ela.1.rf.2d": {
    materials: "four-box Elkonin sound mats and colorful plastic bingo chips",
    teach:
      "Every spoken word is made of tiny separate sounds, called phonemes, hooked together in order. You can stretch a word out slowly like a rubber band and push one chip into a box for each sound you hear! Watch how 'frog' stretches into four clear sounds: /f/ — /r/ — /o/ — /g/. Remember to count the SOUNDS your ears hear, not just the letters—'ship' has four letters, but only three sounds: /sh/ — /i/ — /p/.",
    guided: {
      prompt:
        "Say the word 'sun' slowly and tap one finger for each sound in order. Which sound sequence breaks 'sun' into all its sounds?",
      choices: [
        "/s/ — /un/",
        "/s/ — /u/ — /n/",
        "/su/ — /n/",
      ],
      correct: 1,
      hint: "Stretch the middle vowel sound too so every single sound gets its own tap.",
    },
    practice: {
      prompt:
        "Listen carefully to the word 'clap', which starts with a consonant blend. Push one chip for each sound in 'clap'. How many individual sounds are in 'clap'?",
      choices: [
        "Two sounds",
        "Three sounds",
        "Four sounds",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each spoken word to the number of single sounds you hear when you stretch it out.",
      pairs: [
        ["bus (/b/ /u/ /s/)", "3 sounds"],
        ["lamp (/l/ /a/ /m/ /p/)", "4 sounds"],
        ["ship (/sh/ /i/ /p/)", "3 sounds"],
        ["drum (/d/ /r/ /u/ /m/)", "4 sounds"],
      ],
    },
    check: {
      prompt:
        "Stretch the word 'tent' into every single sound from beginning to end. Which row lists all four sounds in order?",
      choices: [
        "/t/ — /e/ — /n/ — /t/",
        "/t/ — /e/ — /t/",
        "/te/ — /nt/",
      ],
      correct: 0,
    },
    reteach:
      "Put your hands together like you are holding a soft piece of clay. Say the word 'swim' and slowly pull your hands apart one tiny tug for each sound: /s/ (tug), /w/ (tug), /i/ (tug), /m/ (tug). Even when two consonants sit close together at the start like /s/ and /w/, both sounds get their own tug and their own chip on the mat!",
    transfer: {
      setting: "Sound-count game at lunch",
      prompt:
        "At the lunch table, you say the word 'plum' and tap the table once for each sound you hear. Which sound list matches 'plum'?",
      choices: [
        "/p/ — /u/ — /m/",
        "/p/ — /l/ — /u/ — /m/",
        "/pl/ — /u/ — /m/",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Stretch the spoken word 'nest' into every single sound in order. How many chips do you push, and what are the sounds?",
      choices: [
        "Three chips: /n/ — /e/ — /st/",
        "Five chips: /n/ — /e/ — /s/ — /t/ — /s/",
        "Four chips: /n/ — /e/ — /s/ — /t/",
      ],
      correct: 2,
      rubric: {
        what: "Segment spoken one-syllable words including consonant blends into all individual phonemes",
        notYet:
          "The learner splits the word only into onset and rime or skips one sound inside a consonant blend without tapping every phoneme.",
        partly:
          "The learner segments three-sound words independently and segments four-sound blend words after slow adult modeling.",
        yes:
          "The learner breaks spoken one-syllable words, including words with consonant blends, into every individual sound in order using counters, taps, speech, sign, or selection.",
      },
    },
  },

  "ccss.ela.1.rf.2a": {
    materials: "long-ribbon and short-ribbon vowel cards and picture-word sorting tokens",
    teach:
      "Every vowel—a, e, i, o, and u—can sing two main sounds! A LONG vowel says its own alphabet name clearly: listen to the long i in 'bite', the long a in 'cake', and the long o in 'hope'. A SHORT vowel makes its quick, tucked-in sound: listen to the short i in 'bit', the short a in 'cat', and the short o in 'hop'. Your ears can listen closely to the middle of any little word to tell whether the vowel is long or short.",
    guided: {
      prompt:
        "Say the word 'bike' aloud and listen to the vowel sound in the middle. Does 'bike' have a long vowel sound or a short vowel sound?",
      choices: [
        "Long i sound—the vowel says its own name 'i'",
        "Short i sound—like the middle of 'pig'",
        "Short a sound—like the middle of 'hat'",
      ],
      correct: 0,
      hint: "Listen to the middle of 'bike': do you hear the letter name 'I'?",
    },
    practice: {
      prompt:
        "Listen to these three spoken words: 'hop', 'cape', 'tub'. Which word has a LONG vowel sound?",
      choices: [
        "hop",
        "cape",
        "tub",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each spoken one-syllable word by whether its vowel sound is long or short.",
      pairs: [
        ["kite", "Long vowel sound"],
        ["bit", "Short vowel sound"],
        ["tube", "Long vowel sound"],
        ["mop", "Short vowel sound"],
      ],
    },
    check: {
      prompt:
        "Listen to the middle vowel sound in the spoken word 'bed'. Which other word has a SHORT vowel sound just like 'bed'?",
      choices: [
        "seed",
        "cone",
        "mug",
      ],
      correct: 2,
    },
    reteach:
      "Use your arms to feel the difference between long and short vowels! When a vowel says its own name—like the 'o' in 'boat' or the 'a' in 'tape'—stretch your arms wide apart for a LONG vowel. When a vowel does NOT say its name—like the /o/ in 'pot' or the /a/ in 'tap'—hold your hands close together for a SHORT vowel. Saying the pair 'tap / tape' side by side helps your ears hear the change right away.",
    transfer: {
      setting: "Grocery store fruit aisle",
      prompt:
        "At the fruit stand, you hear the word 'grape' and the word 'fig'. Which word has a LONG vowel sound?",
      choices: [
        "'grape', because the 'a' says its own letter name",
        "'fig', because the 'i' says its own letter name",
        "Neither word has a vowel sound in the middle",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare the spoken pair 'cub' and 'cube'. Which statement accurately tells the vowel sound in each word?",
      choices: [
        "'cub' has a long u sound, and 'cube' has a short u sound",
        "'cub' has a short u sound, and 'cube' has a long u sound that says its name",
        "Both 'cub' and 'cube' have the exact same short u sound",
      ],
      correct: 1,
      rubric: {
        what: "Distinguish long from short vowel sounds in spoken one-syllable words",
        notYet:
          "The learner confuses long and short vowel sounds in spoken minimal pairs and needs modeling to check whether the vowel says its name.",
        partly:
          "The learner identifies long or short vowels accurately on familiar pairs with a prompt to listen for the vowel's letter name.",
        yes:
          "The learner independently distinguishes long and short vowel sounds across spoken one-syllable words and sorts them accurately.",
      },
    },
  },

  "ccss.ela.1.rf.2c": {
    materials: "three-car sound train mats (engine, middle car, caboose) and picture tokens",
    teach:
      "Imagine every short spoken word riding on a three-part train: the engine carries the FIRST sound, the middle car carries the MIDDLE VOWEL sound, and the caboose carries the LAST sound! Even when a word starts with a blend like 'trap', you can zoom your ears right onto the very first sound /t/, the middle vowel /a/, or the very last sound /p/. Finding any single sound on demand gets your ears ready to read and spell.",
    guided: {
      prompt:
        "Say the word 'trap' aloud and zoom in on the VERY FIRST sound at the front of the word. What is the first sound in 'trap'?",
      choices: [
        "/r/ as in rug",
        "/p/ as in pan",
        "/t/ as in top",
      ],
      correct: 2,
      hint: "Say 't-rap' slowly and notice the very first sound your tongue taps out.",
    },
    practice: {
      prompt:
        "Listen carefully to the spoken word 'sled'. What is the MIDDLE VOWEL sound inside 'sled'?",
      choices: [
        "Short /e/ as in bed",
        "Short /a/ as in cat",
        "Short /i/ as in pig",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each question about a spoken word to the exact sound you hear in that spot.",
      pairs: [
        ["Last sound in 'crab'", "/b/ as in bat"],
        ["First sound in 'frog'", "/f/ as in fan"],
        ["Middle vowel sound in 'plug'", "/u/ as in sun"],
        ["Last sound in 'spin'", "/n/ as in net"],
      ],
    },
    check: {
      prompt:
        "Say these two words aloud: 'drip' and 'milk'. Which sound position do 'drip' and 'milk' share?",
      choices: [
        "They share the same first sound",
        "They share the same middle vowel sound, short /i/",
        "They share the same last sound",
      ],
      correct: 1,
    },
    reteach:
      "Tap your body as you say a word like 'frog'! Touch your head for the first sound /f/, touch your belly for the middle vowel sound /o/, and touch your knees for the last sound /g/. If I ask for the last sound, freeze your hands on your knees and whisper just that ending sound: /g/! Feeling where each sound lands makes isolating it super clear.",
    transfer: {
      setting: "Playing I-Spy on the bus",
      prompt:
        "On a bus ride, your partner says, 'I spy something that ends with the /k/ sound—is it clock, flag, or bench?' Which word ends with /k/?",
      choices: [
        "flag",
        "bench",
        "clock",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Listen to the spoken word 'step'. Which choice correctly names its first sound, its middle vowel sound, and its last sound?",
      choices: [
        "First sound /s/, middle vowel /e/, last sound /p/",
        "First sound /t/, middle vowel /a/, last sound /s/",
        "First sound /p/, middle vowel /e/, last sound /s/",
      ],
      correct: 0,
      rubric: {
        what: "Isolate initial, medial vowel, and final sounds in spoken one-syllable words",
        notYet:
          "The learner names the whole word or confuses the beginning, middle vowel, and ending sound positions.",
        partly:
          "The learner isolates the first and last sounds cleanly and identifies the middle vowel sound with one gesture or stretch cue.",
        yes:
          "The learner accurately isolates the initial, medial vowel, and final phonemes in spoken one-syllable words, including words with blends.",
      },
    },
  },

  // =========================================================================
  // PHONICS & WORD RECOGNITION (5 skills: ccss.ela.1.rf.3a, 3d, 3e, 3f, 3g)
  // =========================================================================

  "ccss.ela.1.rf.3a": {
    materials: "digraph team cards (sh, ch, th, wh, ck) and magnetic letter tiles",
    teach:
      "Sometimes two consonant letters hold hands and team up to make ONE brand-new sound! We call those teams consonant digraphs. Together, 'sh' makes the quiet /sh/ sound in 'ship', 'ch' makes the train sound /ch/ in 'chin', 'th' makes the /th/ sound in 'thumb', and 'wh' makes the /wh/ sound in 'whale'. Because the two letters act like one team, you read them as a single sound instead of sounding them out separately.",
    guided: {
      prompt:
        "Look at the consonant digraph 'sh'. You hear the spoken word 'ship'. Which printed word matches 'ship'?",
      choices: [
        "sip",
        "ship",
        "slip",
      ],
      correct: 1,
      hint: "Look for the two-letter team 'sh' working together at the beginning.",
    },
    practice: {
      prompt:
        "Listen to the beginning sound in 'chick' and 'cheese'. Which consonant digraph spells that /ch/ sound?",
      choices: [
        "'sh' as in shell",
        "'th' as in path",
        "'ch' as in bench",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each printed word to the consonant digraph team working inside it.",
      pairs: [
        ["shell", "sh"],
        ["thumb", "th"],
        ["whale", "wh"],
        ["lunch", "ch"],
      ],
    },
    check: {
      prompt:
        "You hear the spoken word 'moth', which ends with the /th/ sound. Which printed word matches what you heard?",
      choices: [
        "moth",
        "mop",
        "moss",
      ],
      correct: 0,
    },
    reteach:
      "Think of a consonant digraph like mixing blue and yellow paint to make green—two letters blend into ONE fresh sound! Put 's' and 'h' tiles side by side, then slide them close so they touch. When 's' and 'h' touch, they stop saying /s/ and /h/ and whisper /sh/ together, just like putting one finger to your lips for 'shhh'!",
    transfer: {
      setting: "Beach boardwalk signs",
      prompt:
        "On a beach nature board, you want to read the label under a picture of a seashell. Which printed word starts with the right digraph for 'shell'?",
      choices: [
        "sell",
        "shell",
        "smell",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at the word 'chat' and the word 'cat'. How does the digraph 'ch' change the first sound of 'chat'?",
      choices: [
        "It adds a silent letter so 'chat' sounds exactly like 'cat'",
        "It makes two separate sounds: /k/ followed by /h/",
        "'c' and 'h' team up to spell one new beginning sound, /ch/",
      ],
      correct: 2,
      rubric: {
        what: "Decode and match common consonant digraphs (sh, ch, th, wh) to their single sounds",
        notYet:
          "The learner sounds out the two letters of a digraph separately or confuses a digraph word like 'ship' with 'sip'.",
        partly:
          "The learner matches familiar digraphs such as 'sh' and 'ch' to their sounds with a visual team cue, still practicing 'th' and 'wh'.",
        yes:
          "The learner accurately matches sh, ch, th, and wh to their single sounds and selects or builds printed digraph words independently.",
      },
    },
  },

  "ccss.ela.1.rf.3d": {
    materials: "printed word cards, yellow highlighter strips for vowel sounds, and chin-tap mirrors",
    teach:
      "Here is a golden rule of reading: EVERY syllable in a word MUST have one vowel sound! You can check a printed word's syllables by spotting each place where a vowel makes a sound—and resting your hand lightly under your chin as you say the word helps you feel each beat drop. Watch out for silent helpers! The word 'cake' has two vowel letters ('a' and silent 'e'), yet only ONE vowel sound, so 'cake' has just one syllable.",
    guided: {
      prompt:
        "Look closely at the printed word 'cake'. It has two vowel letters ('a' and 'e'), yet only ONE vowel sound because the final 'e' is silent. How many syllables does 'cake' have?",
      choices: [
        "One syllable, because there is only one spoken vowel sound",
        "Two syllables, because there are two vowel letters printed",
        "Four syllables, one for each letter in the word",
      ],
      correct: 0,
      hint: "Remember: count the vowel SOUNDS you hear, not silent letters.",
    },
    practice: {
      prompt:
        "Look at the printed word 'basket' and spot its two vowel sounds (the 'a' in 'bas' and the 'e' in 'ket'). How many syllables are in 'basket'?",
      choices: [
        "One syllable",
        "Two syllables",
        "Three syllables",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each printed word by its number of syllables using its vowel sounds.",
      pairs: [
        ["kite (silent e)", "1 syllable"],
        ["napkin (a, i)", "2 syllables"],
        ["boat (oa team = 1 vowel sound)", "1 syllable"],
        ["umbrella (u, e, a)", "3 syllables"],
      ],
    },
    check: {
      prompt:
        "Look at the printed word 'rain'. Why does 'rain' have only ONE syllable even though 'a' and 'i' are both vowel letters?",
      choices: [
        "Because 'r' and 'n' are short consonants",
        "Because 'rain' is a weather word",
        "Because 'ai' works as one vowel team making a single vowel sound",
      ],
      correct: 2,
    },
    reteach:
      "Place the back of your hand gently beneath your chin and say 'ba-na-na' slowly. Feel your chin drop three times—once for each vowel sound! Now say 'kite' with your hand under your chin. Your chin drops only ONCE! Even though your eyes see an 'e' at the end of 'kite', your ears and chin prove it makes only one vowel sound, so 'kite' has just one syllable.",
    transfer: {
      setting: "Reading a classroom menu",
      prompt:
        "On the lunch board, you spot the printed word 'muffin'. Count the vowel sounds ('u' and 'i'). How many syllables does 'muffin' have?",
      choices: [
        "Two syllables",
        "One syllable",
        "Four syllables",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look at the printed words 'bike', 'picnic', and 'banana'. Which row matches each word to its true syllable count?",
      choices: [
        "bike = 2 syllables, picnic = 1 syllable, banana = 3 syllables",
        "bike = 1 syllable, picnic = 2 syllables, banana = 3 syllables",
        "bike = 2 syllables, picnic = 2 syllables, banana = 2 syllables",
      ],
      correct: 1,
      rubric: {
        what: "Determine syllable counts in printed words using vowel sounds",
        notYet:
          "The learner counts total vowel letters or total letters instead of counting spoken vowel sounds per syllable.",
        partly:
          "The learner counts syllables in basic two-syllable words accurately and needs a cue when a word contains a silent 'e' or vowel team.",
        yes:
          "The learner counts syllables in printed words by identifying vowel sounds and accurately explains why silent-e or vowel-team words like 'cake' have one syllable.",
      },
    },
  },

  "ccss.ela.1.rf.3e": {
    materials: "two-syllable word cards with scissor-snip lines and dry-erase syllable boards",
    teach:
      "Longer words do not have to feel scary when you split them into bite-sized chunks! Many Grade 1 two-syllable words split right between two middle consonants—like 'rab / bit' or 'nap / kin'—or between two smaller words joined together, like 'sun / set'. Once you split the word, read the first chunk, read the second chunk, and then slide them smoothly together to hear the whole word!",
    guided: {
      prompt:
        "Look at the two-syllable word 'rabbit'. Where should you draw a snip line to split it into two easy chunks?",
      choices: [
        "r / abbit",
        "rabb / it",
        "rab / bit",
      ],
      correct: 2,
      hint: "Look for the twin consonants 'bb' sitting in the middle and split right between them.",
    },
    practice: {
      prompt:
        "Split the word 'sunset' into its two syllables: 'sun' and 'set'. Blend both chunks together. What does 'sunset' name?",
      choices: [
        "The evening time when the sun dips low in the sky",
        "A wooden chair sitting on a front porch",
        "A small bug crawling on a maple leaf",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each two-syllable printed word to its correct syllable split.",
      pairs: [
        ["napkin", "nap / kin"],
        ["kitten", "kit / ten"],
        ["cobweb", "cob / web"],
        ["magnet", "mag / net"],
      ],
    },
    check: {
      prompt:
        "Chunk the printed word 'picnic' into two syllables and blend them. Which chunking and meaning match 'picnic'?",
      choices: [
        "pi / cnic — a shiny silver coin",
        "pic / nic — a meal eaten outdoors on a blanket",
        "picn / ic — a warm wool sweater",
      ],
      correct: 1,
    },
    reteach:
      "Use your pointer finger as a reading curtain! Cover the second half of 'basket' so you only see 'bas' and sound it out: /b/ /a/ /s/. Now slide your finger over to cover 'bas' and read just 'ket': /k/ /e/ /t/. Lift your finger and say both chunks together: 'bas-ket'! Breaking one big word into two tiny, friendly chunks makes reading feel light and doable.",
    transfer: {
      setting: "Kitchen snack shelf",
      prompt:
        "On a recipe card at home, you see the word 'cupcake'. How do you split it into two chunks to read it?",
      choices: [
        "cu / pcake",
        "cupc / ake",
        "cup / cake",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look at the printed word 'velvet'. Split it between the two middle consonants and blend both chunks. Which split helps you decode it accurately?",
      choices: [
        "vel / vet",
        "ve / lvet",
        "velv / et",
      ],
      correct: 0,
      rubric: {
        what: "Decode two-syllable words with basic patterns by splitting them into syllables",
        notYet:
          "The learner guesses from the first few letters or loses track in the middle without chunking the word into syllables.",
        partly:
          "The learner reads both syllables accurately once an adult marks the syllable break with a line or finger cover.",
        yes:
          "The learner independently splits basic two-syllable words between syllables, decodes each chunk, and blends them to read the full word.",
      },
    },
  },

  "ccss.ela.1.rf.3f": {
    materials: "base-word strips, blue ending flaps (-s, -ed, -ing), and pocket chart",
    teach:
      "Once you can read a base word like 'camp', you can read a whole team of words that wear endings on the back! Adding '-s' gives 'camps', adding '-ed' tells it already happened in 'camped', and adding '-ing' shows it is happening right now in 'camping'. When you spot an ending like '-s', '-ed', or '-ing', read the friendly base word first, then smoothly add the ending sound.",
    guided: {
      prompt:
        "Look at the printed word 'camping'. Cover the '-ing' ending with your finger. What is the base word hiding inside 'camping'?",
      choices: [
        "ping",
        "camp",
        "cam",
      ],
      correct: 1,
      hint: "Take off '-ing' at the end and read the four-letter base word that remains.",
    },
    practice: {
      prompt:
        "Read this sentence aloud: 'Yesterday, Sam _____ his red backpack for school.' Which word with the '-ed' ending fits the sentence?",
      choices: [
        "packing",
        "packs",
        "packed",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each word with an ending to its base word and ending pieces.",
      pairs: [
        ["kicks", "kick + s"],
        ["filled", "fill + ed"],
        ["lifting", "lift + ing"],
        ["barked", "bark + ed"],
      ],
    },
    check: {
      prompt:
        "Look at the printed word 'hunting'. Which choice correctly names the base word AND its ending?",
      choices: [
        "Base word 'hunt' with ending '-ing'",
        "Base word 'hut' with ending '-ning'",
        "Base word 'hun' with ending '-ting'",
      ],
      correct: 0,
    },
    reteach:
      "Write the base word 'jump' on a white strip and write '-s', '-ed', and '-ing' on blue flaps. Fold the blue flap back so you see just 'jump' and read it clearly. Then flip the blue flap down to read 'jumps', 'jumped', or 'jumping'! Notice that '-ed' can sound like /t/ in 'jumped', /d/ in 'filled', or /ed/ in 'planted', yet it always means the action already happened.",
    transfer: {
      setting: "Reading a pet-care chart",
      prompt:
        "On the class guinea-pig job chart, the note says: 'Mina is brushing Pip's soft fur.' What is the base word inside 'brushing'?",
      choices: [
        "rush",
        "brush",
        "brushing",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at the sentence: 'The squirrel planted three acorns near the oak tree.' Read the word 'planted' by finding its base word and ending. Which pair matches?",
      choices: [
        "Base word 'plan' + ending '-ted'",
        "Base word 'ant' + ending '-ed'",
        "Base word 'plant' + ending '-ed'",
      ],
      correct: 2,
      rubric: {
        what: "Decode words with inflectional endings -s, -ed, and -ing and identify their base words",
        notYet:
          "The learner drops the ending when reading or guesses a different word instead of decoding the base word plus its inflectional ending.",
        partly:
          "The learner reads words with '-s' and '-ing' accurately and reads '-ed' words after a prompt to cover and uncover the ending.",
        yes:
          "The learner accurately reads base words with -s, -ed, and -ing endings and points to or names the base word inside each inflected word.",
      },
    },
  },

  "ccss.ela.1.rf.3g": {
    materials: "heart-word flashcards with small red heart stickers and sentence strips",
    teach:
      "Most words follow regular sound rules, but a few favorite Grade 1 words have one tricky part that breaks the usual sound rules! We call them 'heart words' because we remember the tricky part by heart. Look at 'said': the 's' says /s/ and the 'd' says /d/, but the middle 'ai' surprises us by saying short /e/! Spotting the rule-breaking heart part makes words like 'said', 'were', and 'once' easy to recognize in any book.",
    guided: {
      prompt:
        "Look at the tricky word 'said' in this sentence: 'Dad said we can visit the park.' Which part of 'said' breaks the usual sound rules?",
      choices: [
        "The middle 'ai', because it makes a short /e/ sound instead of long /a/",
        "The first letter 's', because it is completely silent",
        "The last letter 'd', because it sounds like /k/",
      ],
      correct: 0,
      hint: "Say 'said' slowly (/s/ /e/ /d/) and check which letters in the middle surprise your ears.",
    },
    practice: {
      prompt:
        "Listen to this sentence: 'We _____ happy to see the rainbow after the storm.' Which tricky Grade 1 word spells the missing word 'were'?",
      choices: [
        "wear",
        "were",
        "wire",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each tricky Grade 1 word to the surprise heart-part that breaks the usual spelling rules.",
      pairs: [
        ["once", "starts with a hidden /w/ sound even though it begins with 'o'"],
        ["walk", "has a silent 'l' you do not pronounce"],
        ["could", "has a silent 'l' and 'ou' says /oo/ as in book"],
        ["they", "ends with 'ey' making the long /a/ sound"],
      ],
    },
    check: {
      prompt:
        "Read this sentence: '_____ upon a time, a tiny mouse sailed in a walnut shell.' Which tricky word completes the opening?",
      choices: [
        "Wuns",
        "Onse",
        "Once",
      ],
      correct: 2,
    },
    reteach:
      "Put a tiny red heart sticker right above the surprising letter or letters in a tricky word! In 'come', 'c' and 'm' play completely fair—only the 'o' making /u/ and the silent 'e' at the end need a heart sticker. Knowing that MOST of the word plays by the rules takes the mystery out of irregular words so your eyes can snap onto them smoothly.",
    transfer: {
      setting: "Reading a bedtime storybook",
      prompt:
        "In a storybook you read: 'Could you come look at the fireflies with me?' Which two words in that sentence are tricky irregular words with a heart part?",
      choices: [
        "'Could' and 'come'",
        "'look' and 'at'",
        "'me' and 'with'",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Find the irregular word in this sentence and tell what makes it tricky: 'The ducks were splashing in the cool puddle.'",
      choices: [
        "'ducks', because 'd' makes a /t/ sound instead of /d/",
        "'were', because 'ere' says /er/ instead of usual letter sounds",
        "'puddle', because it has no spoken vowel sounds inside",
      ],
      correct: 1,
      rubric: {
        what: "Recognize and read Grade 1 irregularly spelled words and spot the rule-breaking part",
        notYet:
          "The learner sounds out irregular words strictly letter-by-letter without recognizing the irregular word or its tricky spelling part.",
        partly:
          "The learner recognizes taught irregular words in isolation and locates them in sentences with a reminder to look for the heart part.",
        yes:
          "The learner accurately reads taught Grade 1 irregular words in sentences via voice, device, or matching and identifies the rule-breaking part.",
      },
    },
  },

  // =========================================================================
  // FLUENCY (2 skills: ccss.ela.1.rf.4b, 4c) — ZERO speed language!
  // =========================================================================

  "ccss.ela.1.rf.4b": {
    materials: "two-sentence expression cards, punctuation cue wands (., ?, !), and audio playback device",
    stimulus:
      "Pop! One tiny popcorn kernel jumped in the shiny pot. Did another kernel pop right beside it? Soon the whole bowl was overflowing with warm, fluffy popcorn!",
    teach:
      "Reading smoothly is NOT about rushing—it is about reading clearly and naturally at your own comfortable pace, by voice or speech device, so the words sound like real talking! When you practice a short passage a second or third time, the words feel familiar and flow in smooth phrases instead of bumpy single-word stops. Punctuation marks guide your expression: pause gently at a period, lift your voice for a question mark, and add bright energy for an exclamation mark!",
    guided: {
      prompt:
        "Look at the sentence from our popcorn story: 'Did another kernel pop right beside it?' How should your voice or expression match that question mark?",
      choices: [
        "Stop after every single word like a choppy robot",
        "Whisper the whole sentence so quietly no one hears the ending",
        "Read the words smoothly together and lift your voice slightly at the end like asking a real question",
      ],
      correct: 2,
      hint: "Notice the '?' at the end—think of how your voice sounds when you ask a friend a question.",
    },
    practice: {
      prompt:
        "Why does practicing the popcorn passage two or three times help a reader?",
      choices: [
        "Repeated practice makes the words familiar so reading comes out accurate, smooth, and expressive",
        "Repeated practice lets you skip all the punctuation marks on the page",
        "Repeated practice turns a story into a list of random spelling words",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each sentence from a Grade 1 text to the reading expression that fits its meaning and end mark.",
      pairs: [
        ["Pop! Warm popcorn jumped up!", "Bright, excited energy"],
        ["Did the blue kite reach the clouds?", "Curious, asking voice"],
        ["The sleepy cat curled on the mat.", "Calm, steady telling voice"],
        ["Watch out for that big mud puddle!", "Lively warning voice"],
      ],
    },
    check: {
      prompt:
        "Listen to two ways to read: Way A reads 'Soon ... the ... whole ... bowl ... was ... full.' Way B groups words smoothly: 'Soon the whole bowl / was overflowing with warm, fluffy popcorn!' Which way shows smooth phrasing?",
      choices: [
        "Way A, because pausing after every single word hides the story",
        "Way B, because grouping words into natural phrases makes the meaning clear",
        "Neither way, because expressive reading leaves out describing words",
      ],
      correct: 1,
    },
    reteach:
      "Think of learning a favorite playground song! The very first time you hear the lyrics, you go slowly and figure out each word. After practicing it twice, the words glide smoothly and you can add fun expression! Try echoing one sentence after an adult or audio reader, noticing where their voice pauses at commas and periods. You can take all the time you need—smooth and clear always wins.",
    transfer: {
      setting: "Reading aloud to a stuffed bear",
      prompt:
        "You practice a short poem for your stuffed bear: 'Splash! Splash! Look at the little green frog leap!' Which reading plan shows smooth, expressive fluency?",
      choices: [
        "Mumble through the line once without looking at the exclamation marks",
        "Read every word in a flat, sleepy voice with long breaks between each word",
        "Practice the tricky word 'splash' first, then read the whole line smoothly with cheerful energy at the exclamation marks",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A reader finishes practicing the popcorn paragraph twice and now wants to share it smoothly with a partner by voice or speech device. What shows accurate, expressive reading?",
      choices: [
        "Reading each word accurately in natural phrases, pausing at periods, and matching expression to the '?' and '!' marks",
        "Skipping hard words like 'overflowing' so the paragraph finishes sooner",
        "Reading every single sentence in the exact same flat tone with no pauses",
      ],
      correct: 0,
      rubric: {
        what: "Read practiced Grade 1 text accurately, smoothly, and with matching expression at an unhurried pace",
        notYet:
          "The learner reads word-by-word with frequent unfixed errors and flat tone even after guided practice readings.",
        partly:
          "The learner improves accuracy across practice readings and adds matching expression on punctuated sentences with one adult model.",
        yes:
          "After practice readings at their own pace, the learner reads on-level text accurately in smooth phrases with expression matching punctuation and meaning, aloud or with a speech device.",
      },
    },
  },

  "ccss.ela.1.rf.4c": {
    materials: "fix-it sentence cards, flip-cover word flaps, and a green 'Check It' card",
    teach:
      "Even the very best readers sometimes misread a word! The superpower is catching yourself when a sentence stops making sense. If you read 'The green frog hopped onto a wet DOG' and think, 'Wait—a frog sitting on a wet dog in a pond sounds funny!', you pause, go back, check the letters, and fix it to 'LOG'! Always ask your brain two questions: 'Does that word make sense here?' and 'Do the letters match?'",
    guided: {
      prompt:
        "Maya reads aloud: 'The brown horse ate fresh hay in the BAND.' She pauses because 'band' sounds strange for a horse. Which word makes sense AND matches most of the letters?",
      choices: [
        "boat",
        "barn",
        "bell",
      ],
      correct: 1,
      hint: "Think of the building where a horse eats hay, starting with 'b' and ending with 'n'.",
    },
    practice: {
      prompt:
        "Devon reads: 'Put on your warm coat before you go outside in the SLOW.' He stops and notices 'slow' does not fit the sentence. What should Devon do next?",
      choices: [
        "Keep reading the next page and ignore the strange word",
        "Guess any winter word like 'mittens' without looking at the letters",
        "Pause, look closely at the letters again, reread the sentence, and fix 'slow' to 'snow'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each silly-sounding reading slip to the right self-corrected word that fits both the sentence and the letters.",
      pairs: [
        ["The baker pulled a hot pie from the 'over'", "oven"],
        ["A tiny bird built a soft 'next' in the oak tree", "nest"],
        ["We sailed our paper boat across the 'tug' of warm water", "tub"],
        ["Grandpa pulled thick wool 'rocks' onto his cold feet", "socks"],
      ],
    },
    check: {
      prompt:
        "Read this sentence carefully: 'The puppy dug a deep hole in the soft dirt with its _____.' A reader first says 'pans', then stops. Which word fixes the mistake and fits the clues?",
      choices: [
        "paws",
        "pears",
        "pins",
      ],
      correct: 0,
    },
    reteach:
      "Imagine your reading brain has a friendly traffic light! Green means everything makes sense. Yellow means 'Whoa, that sounded bumpy or silly—slow down and check!' When the yellow light blinks, do not rush past it. Put your finger back at the start of the sentence, look closely at the tricky word's letters, and reread until the sentence clicks together like a puzzle.",
    transfer: {
      setting: "Reading a recipe with family",
      prompt:
        "Helping make pancakes, you read a step as 'Crack two fresh legs into the mixing bowl' and giggle! Which self-correction makes sense with the pancake clues?",
      choices: [
        "Change 'legs' to 'logs' because logs are brown",
        "Reread the word carefully and fix it to 'eggs', which fits cracking into a mixing bowl",
        "Leave 'legs' in the sentence and skip the rest of the recipe",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student reads: 'The shiny red bus stopped at the corner to pick up six coats.' They know something does not make sense. Which correction proves they checked BOTH meaning and letters?",
      choices: [
        "Changing 'coats' to 'elephants' because elephants are big",
        "Changing 'bus' to 'chair' because chairs are in classrooms",
        "Rereading and fixing 'coats' to 'kids', because kids wait at a corner to ride a bus",
      ],
      correct: 2,
      rubric: {
        what: "Use sentence context and letter checks to self-correct reading mistakes by rereading",
        notYet:
          "The learner reads past meaning-breaking errors without pausing or replaces the word with a guess that does not fit the sentence.",
        partly:
          "The learner notices that a sentence sounded strange when prompted ('Did that make sense?') and rereads to select the fitting word.",
        yes:
          "The learner independently catches a miscue that breaks sentence meaning, rereads, selects the fitting word, and explains how the rest of the sentence proves it.",
      },
    },
  },

  // =========================================================================
  // INFORMATIONAL TEXT (10 skills: ccss.ela.1.ri.1 – ccss.ela.1.ri.9)
  // =========================================================================

  "ccss.ela.1.ri.1": {
    materials: "question-word fan cards (Who, What, Where, When, Why), fact cards, and highlighter strips",
    stimulus:
      "Honeybees Are Busy Helpers. In warm sunlight, worker honeybees fly from blossom to blossom in the meadow. Fuzzy hairs on their legs collect yellow pollen as they sip sweet nectar. Then the bees carry the nectar back to their wax hive and turn it into golden honey to feed the whole colony.",
    teach:
      "Curious readers do not wait for someone else to quiz them—they ask their OWN questions about a fact book! You can use five handy question starters: Who, What, Where, When, and Why. As you read about honeybees, pause to wonder something real, like 'Where do honeybees carry the sweet nectar?' Then look right back into the words to prove your answer with a key fact from the text.",
    guided: {
      prompt:
        "Use the honeybee passage to answer this 'Where' question: Where do worker honeybees fly to gather pollen and nectar?",
      choices: [
        "From blossom to blossom in the sunny meadow",
        "Deep under cold ocean rocks",
        "Inside a snowy mountain tunnel",
      ],
      correct: 0,
      hint: "Look back at the very first sentence of the honeybee passage for a place word.",
    },
    practice: {
      prompt:
        "Read the honeybee text again. WHY do worker bees turn sweet nectar into golden honey inside the wax hive?",
      choices: [
        "To paint yellow stripes on tree bark",
        "To feed the entire honeybee colony",
        "To build heavy stone walls around the meadow",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each question a reader asks about the honeybee passage to the key detail that answers it.",
      pairs: [
        ["When do worker honeybees fly to flowers?", "In warm sunlight"],
        ["What catches yellow pollen on a bee?", "Fuzzy hairs on their legs"],
        ["Where do bees bring the sweet nectar?", "Back to their wax hive"],
        ["Who collects nectar in the meadow?", "Worker honeybees"],
      ],
    },
    check: {
      prompt:
        "You want to ask your OWN key-detail question about the honeybee passage so a friend can answer it using the text. Which question can be answered directly from the passage?",
      choices: [
        "What is the queen bee's favorite bedtime story?",
        "How many crayons fit inside a beehive?",
        "What part of a worker bee collects yellow pollen from blossoms?",
      ],
      correct: 2,
    },
    reteach:
      "Hold up one hand and name a question starter on each finger: Who (thumb), What (pointer), Where (middle), When (ring), and Why (pinky)! After reading two sentences of any fact book, wiggle one finger to invent a question—like 'What do bees sip?'—and then point right to the words on the page that answer your question.",
    transfer: {
      setting: "Nature center display board",
      prompt:
        "At a nature center, a short sign says: 'Red foxes sleep in cozy underground dens during bright daytime hours and trot out at dusk to hunt.' Which 'When' question is answered by that sign?",
      choices: [
        "When do red foxes leave their dens to hunt?",
        "When will the zoo gift shop sell toy trains?",
        "When do red foxes learn to ride wooden sleds?",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look back at the honeybee passage. Which question-and-answer pair uses a true key detail from the text?",
      choices: [
        "Question: What are hives made of? Answer: Thick river clay.",
        "Question: What two things do worker bees gather at blossoms? Answer: Yellow pollen and sweet nectar.",
        "Question: Where do honeybees swim? Answer: In frozen winter ponds.",
      ],
      correct: 1,
      rubric: {
        what: "Independently ask and answer who, what, where, when, and why questions about key details in an informational text",
        notYet:
          "The learner guesses answers from outside background knowledge or selects off-topic questions without checking the informational text.",
        partly:
          "The learner answers literal key-detail questions accurately and forms an original question about the text with a question-starter card.",
        yes:
          "The learner independently asks and answers who, what, where, when, or why questions grounded directly in key details of the informational text using speech, sign, pointing, or AAC.",
      },
    },
  },

  "ccss.ela.1.ri.10": {
    materials: "grade 1 fact-book strips, reading pointer wand, and picture-check cards",
    stimulus:
      "Hatching on the Beach. On a quiet summer night, a mother sea turtle crawls up a sandy beach. She uses her back flippers to scoop a deep nest and lays dozens of round white eggs. After covering the nest with warm sand, she glides back into the sea. Weeks later, tiny hatchlings wiggle free from the sand and crawl toward the bright moonlight shining over the ocean waves.",
    teach:
      "Grade 1 fact books have exciting new words and longer sentences, and you are growing stronger at sticking with them from start to finish! Whenever a tough word like 'hatchlings' shows up, you do not have to stop or rush. Take a calm breath, tap a helper for a quick cue or read-aloud, use sentence clues, and keep reading to the end so you learn the whole cool topic!",
    guided: {
      prompt:
        "We read the whole Grade 1 fact passage together at a steady pace. What is the main topic of 'Hatching on the Beach'?",
      choices: [
        "How shore crabs build wooden sailboats beside busy docks",
        "How tall gray rain clouds form over dry desert hills",
        "How sea turtles lay beach eggs that hatch into baby turtles",
      ],
      correct: 2,
      hint: "Think about the animal mentioned in both the first sentence and the very last sentence.",
    },
    practice: {
      prompt:
        "You reach a tough word—'hatchlings'—in the last sentence of the sea turtle passage. Which helpful strategy lets you keep growing through the text?",
      choices: [
        "Use clues like 'tiny' and 'wiggle free'—or ask for a cue—to learn it means baby turtles",
        "Close the fact book right away whenever one long unfamiliar word appears on the page",
        "Skip the whole final paragraph and guess that the beach text is about snowy penguins",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each step from the sea turtle fact text to when it happens in the passage.",
      pairs: [
        ["Mother turtle crawls onto the sandy beach at night", "First"],
        ["Mother turtle scoops a nest and lays round white eggs", "Second"],
        ["Mother turtle covers the nest with warm sand and returns to sea", "Third"],
        ["Baby turtles dig out and crawl toward the moonlit waves", "Last"],
      ],
    },
    check: {
      prompt:
        "According to the passage, what guides the tiny baby sea turtles toward the ocean after they wiggle out of the sand?",
      choices: [
        "Loud foghorns blowing from tall lighthouses",
        "Bright moonlight shining over the ocean waves",
        "Colorful seashells lined up in a row",
      ],
      correct: 1,
    },
    reteach:
      "Reading a bigger Grade 1 fact book is just like climbing gentle garden steps—one steady step at a time! Point under each sentence with a reading wand or finger, pause after every two sentences to picture what you just learned, and welcome a friendly cue whenever a big word pops up. Every time you finish a whole fact page, your reading muscles grow!",
    transfer: {
      setting: "School library nonfiction bin",
      prompt:
        "At the library, you open a Grade 1 book about volcanoes and meet the bold word 'lava' on page two. What is the best way to keep reading and understand the page?",
      choices: [
        "Put the volcano book back on the shelf because it has one unfamiliar word",
        "Skip every single sentence on the page that looks longer than four words",
        "Take your time, check picture and sentence clues with support, and finish the page",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which picture would match the ending of 'Hatching on the Beach' and show you understood the whole Grade 1 fact text?",
      choices: [
        "Small baby sea turtles crawling across moonlit sand toward ocean waves",
        "A giant polar bear napping on a snowy iceberg at noon",
        "Two children flying a red kite in a windy meadow",
      ],
      correct: 0,
      rubric: {
        what: "Read or follow a Grade 1 informational text to completion with support and demonstrate understanding",
        notYet:
          "The learner stops early when meeting unfamiliar Grade 1 words and needs full hand-over-hand support to recall the topic.",
        partly:
          "The learner follows a Grade 1 informational text to the end with periodic prompting and answers a concrete question about one detail.",
        yes:
          "With prompting and support as needed at their own pace, the learner follows a Grade 1 informational text to the end and shows understanding by naming the topic, answering a question, or choosing a matching detail.",
      },
    },
  },

  "ccss.ela.1.ri.2": {
    materials: "umbrella main-topic mat, raindrop key-detail cards, and dry-erase board",
    stimulus:
      "Built for Night Hunting. Owls are specially built to hunt after dark. Their huge round eyes gather dim starlight so they can spot tiny movements on the ground. Soft, fringed edges on their wing feathers let owls glide silently through the night air. When an owl swoops down, sharp curved talons grip its dinner cleanly.",
    teach:
      "Think of an informational text like a big bright umbrella! The umbrella top is the MAIN TOPIC—what the whole text is mostly about, told in just a few words. Hanging under the umbrella are the KEY DETAILS—the important facts that teach you about that topic. When you retell a fact book on your own, name the main topic first, then share two or three key details in order.",
    guided: {
      prompt:
        "Look at the whole owl passage together. What is the MAIN TOPIC sitting at the top of our umbrella?",
      choices: [
        "Why baby birds build straw nests in spring",
        "How owls are built to hunt at night",
        "Where snowy mountains touch the clouds",
      ],
      correct: 1,
      hint: "Read the title and the first sentence again—every fact in the paragraph teaches about this one big subject.",
    },
    practice: {
      prompt:
        "Which choice retells TWO true key details from the owl passage in the order the text presents them?",
      choices: [
        "Owls swim under icy lakes, and then they build mud lodges",
        "Owls eat sweet flower nectar, and then they sleep on sandy beaches",
        "Huge eyes help owls see in dim light, and fringed feathers let them fly silently",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each statement from the owl text into whether it is the Main Topic or a Key Detail.",
      pairs: [
        ["How owls are built for nighttime hunting", "Main Topic"],
        ["Huge round eyes gather dim starlight", "Key Detail"],
        ["Soft fringed feathers keep owl flight silent", "Key Detail"],
        ["Sharp curved talons grip prey cleanly", "Key Detail"],
      ],
    },
    check: {
      prompt:
        "Why is 'Soft fringed feathers let owls glide silently' a KEY DETAIL rather than the main topic of the whole passage?",
      choices: [
        "Because it explains just one body part, while the whole passage also covers owl eyes and talons",
        "Because owls do not actually have any feathers on their wings",
        "Because a key detail can never appear in the middle of a paragraph",
      ],
      correct: 0,
    },
    reteach:
      "Use your hand as a 'Topic and Details' checker! Tap your palm for the big MAIN TOPIC: 'Owls hunting at night.' Now pop up one finger for each KEY DETAIL you remember: finger one—big eyes see in dim light; finger two—fringed feathers make wings quiet; finger three—sharp talons grab food. Notice how every finger connects right back to your palm!",
    transfer: {
      setting: "Sharing a fact at dinner",
      prompt:
        "You read a short class card: 'Firefighters wear special gear to stay safe. Heavy coats block high heat. Bright helmets shield their heads, and air masks help them breathe through thick smoke.' What is the MAIN TOPIC?",
      choices: [
        "How fire engines get washed with soapy sponges",
        "Special safety gear that protects firefighters",
        "Why smoke smells like toasted marshmallows",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which brief retell cleanly gives BOTH the main topic and two key details from 'Built for Night Hunting'?",
      choices: [
        "This text is about summer picnics, and owls like crunchy apples and blue blankets.",
        "This text is about sharp talons only, and nothing else about owls.",
        "This text is about how owls hunt at night: big eyes help them spot movement in dim light, and fringed wings let them fly silently.",
      ],
      correct: 2,
      rubric: {
        what: "Independently state the main topic of an informational text and retell at least two key details in order",
        notYet:
          "The learner names one minor fact as the main topic or shares details unrelated to the passage.",
        partly:
          "The learner selects the main topic independently and retells one key detail, needing a visual prompt for a second detail.",
        yes:
          "Without support, the learner identifies the main topic of a Grade 1 informational text and retells at least two key details in order via words, signs, pointing, or cards.",
      },
    },
  },

  "ccss.ela.1.ri.3": {
    materials: "paper-chain link strips, cause-and-effect arrow cards, and garden sequence pictures",
    stimulus:
      "From Raindrop to Sprout. Cool spring rain falls softly and soaks deep into the dark garden soil. Because the earth gets wet, each buried seed drinks water and its hard outer coat softens and splits open. Next, a tiny white root stretches downward to anchor the plant, while a bright green sprout pushes upward to soak in warm sunshine.",
    teach:
      "Facts in a nonfiction book are often hooked together like links in a paper chain! One event can CAUSE another event to happen, or one step can lead right into the next step. In a garden, spring rain does not just sit there—wet soil causes the buried seed coat to soften and split! Spotting how two ideas connect helps you understand WHY things happen in the real world.",
    guided: {
      prompt:
        "Look at the garden passage. How are 'spring rain soaking into soil' and 'a seed's hard coat softening' connected?",
      choices: [
        "The wet soil causes the seed to drink water so its hard coat softens and splits open",
        "The seed's hard coat makes winter snow freeze over the meadow",
        "They happen in different seasons and have no connection at all",
      ],
      correct: 0,
      hint: "Look for the word 'Because' in the second sentence—it points right to the cause-and-effect link!",
    },
    practice: {
      prompt:
        "In the passage, what connects the 'tiny white root' and the 'bright green sprout'?",
      choices: [
        "Both plant parts dry up and fall off the seed before spring begins",
        "They team up from the split seed: the root anchors below while the sprout grows up",
        "The white root chases the green sprout away so no garden flowers bloom",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Connect each first event (the cause) to the event it brings about (the effect).",
      pairs: [
        ["Spring rain soaks deep into the soil", "Buried seeds drink water and soften"],
        ["A seed's hard outer coat splits open", "A tiny white root stretches downward"],
        ["Warm sunshine shines on the garden bed", "Green sprouts reach up toward the light"],
        ["Freezing frost covers a shallow puddle", "Liquid water turns into solid ice"],
      ],
    },
    check: {
      prompt:
        "Which sentence from the passage directly shows the connection between wet soil and the seed opening?",
      choices: [
        "Cool spring rain falls softly onto the wide garden fence and stones.",
        "A bright green sprout pushes upward past the wooden garden border.",
        "Because the earth gets wet, each buried seed drinks water and softens.",
      ],
      correct: 2,
    },
    reteach:
      "Line up two dominoes on the table! Call the first domino 'Rain wets the soil' and the second domino 'The seed drinks and softens.' Tap the first domino so it tips the second one over! That tip-over motion shows a connection: the first thing brings about the second thing. Look for clue words like 'because', 'so', and 'next' to spot domino links in any fact book.",
    transfer: {
      setting: "Classroom handwashing poster",
      prompt:
        "By the classroom sink, a fact poster says: 'Warm water and bubbly soap lift sticky germs off your palms, so rinsing sends the germs straight down the drain.' How are soap and clean hands connected?",
      choices: [
        "Soap lifts germs off the skin so rinsing washes them away and leaves hands clean",
        "Soap makes water turn into dry sand on the floor",
        "Clean hands cause soap bars to grow inside garden soil",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Think about the whole passage 'From Raindrop to Sprout'. Which statement clearly describes a true connection between two facts in the text?",
      choices: [
        "Warm afternoon sunshine turns soft dark garden soil into frozen winter snow",
        "Wet soil helps seeds soften and split, allowing roots and green sprouts to grow",
        "Hard seed coats bounce cool spring raindrops back up into gray storm clouds",
      ],
      correct: 1,
      rubric: {
        what: "Independently describe how two events, ideas, or pieces of information in an informational text connect",
        notYet:
          "The learner names two facts from the text separately without showing how one brings about or links to the other.",
        partly:
          "The learner identifies a cause-and-effect link with a prompt to look for 'because' or 'next' in the passage.",
        yes:
          "The learner independently describes the connection between two events or ideas in an informational text and points out the sentence that proves the link.",
      },
    },
  },

  "ccss.ela.1.ri.4": {
    materials: "question-bubble sticky notes, fact cards, and word-meaning match strips",
    stimulus:
      "Amazing Chameleons. A chameleon is a tree-climbing lizard with clever survival tricks. It uses camouflage—matching its skin color to green leaves or brown bark—so hungry hawks do not notice it. Its round eyes can swivel in two different directions at once, letting it look ahead and behind without moving its head!",
    teach:
      "Informational books love teaching cool science words like 'camouflage' and 'swivel'! When you spot a brand-new word in a fact text, stop and ask a clarifying question aloud, by sign, or on your device: 'Wait, what does swivel mean here?' Then hunt right beside the word for the answer—authors often tuck a clue, a dash explanation, or a helpful action right inside the very same sentence!",
    guided: {
      prompt:
        "You pause at the word 'camouflage' in the chameleon text and ask, 'What does camouflage mean?' Look right after the dash in that sentence to answer your question!",
      choices: [
        "Singing loud nighttime songs from a tall branch",
        "Digging deep underground caves beneath desert rocks",
        "Matching skin color to leaves or bark so predators do not notice it",
      ],
      correct: 2,
      hint: "Read the words tucked between the dashes right after 'camouflage'.",
    },
    practice: {
      prompt:
        "You wonder what the word 'swivel' means in the last sentence: 'Its round eyes can swivel in two different directions at once, letting it look ahead and behind.' Which meaning answers your question?",
      choices: [
        "Turn or rotate smoothly in different directions",
        "Shut tightly for a long winter sleep",
        "Glow bright purple in the dark",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each clarifying question about a science word to the answer found using text clues.",
      pairs: [
        ["What does 'camouflage' mean in the chameleon text?", "Blending in by matching nearby colors"],
        ["What does 'swivel' mean for a chameleon's eyes?", "Turn smoothly in different directions"],
        ["What does 'survival tricks' mean here?", "Smart ways an animal stays safe and alive"],
        ["Who are 'hungry hawks' in this passage?", "Birds looking for a lizard to eat"],
      ],
    },
    check: {
      prompt:
        "You meet a brand-new word, 'habitat', in an animal book. Which clarifying question will best help you figure out what 'habitat' means?",
      choices: [
        "What bright color is printed on the outside cover of this animal book?",
        "What do nearby words and pictures show about where this animal lives?",
        "How many more minutes are left before the bell rings for lunch recess?",
      ],
      correct: 1,
    },
    reteach:
      "Put a paper question-bubble right next to any unfamiliar word in a fact text! Ask yourself two mini-questions: 'What is happening right around this word?' and 'Did the author slip in a tiny hint or example?' When we read 'matching its skin color to green leaves or brown bark', our question bubble pops open with the exact meaning of 'camouflage'!",
    transfer: {
      setting: "Aquarium tank label",
      prompt:
        "At an aquarium, a sign reads: 'Octopuses squirt dark ink to confuse predators, or animals that hunt them.' You ask, 'What does predators mean?' Which answer comes right from the sign?",
      choices: [
        "Bright coral pebbles on the sandy sea floor",
        "Soft kelp leaves swaying in ocean waves",
        "Animals that hunt other animals for food",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this extra fact sentence: 'A chameleon grips slim twigs with its prehensile tail, curling the tail tightly like a fifth hand.' What clarifying question and answer pin down 'prehensile'?",
      choices: [
        "Question: What can a prehensile tail do? Answer: Curl tightly to grip branches like an extra hand.",
        "Question: How heavy is a chameleon? Answer: As heavy as a school bus.",
        "Question: What color are twigs? Answer: Bright silver and pink.",
      ],
      correct: 0,
      rubric: {
        what: "Ask and answer clarifying questions to determine the meaning of words and phrases in an informational text",
        notYet:
          "The learner skips unfamiliar domain words without asking what they mean or picks a meaning not supported by the sentence clues.",
        partly:
          "The learner answers a clarifying question about an unknown word when an adult highlights the nearby clue phrase.",
        yes:
          "The learner asks a clarifying question about an unfamiliar word or phrase in an informational text and uses text or picture clues to tell or select its meaning.",
      },
    },
  },

  "ccss.ela.1.ri.5": {
    materials: "sample nonfiction book pages with sticky tabs (Table of Contents, Headings, Glossary) and tablet icon cards",
    stimulus:
      "Fact Book Guide: All About Frogs. [Table of Contents] Chapter 1: Frog Homes ... page 2 | Chapter 2: What Frogs Eat ... page 6 | Chapter 3: Growing From Tadpoles ... page 10. [Heading on page 6] Sticky Tongues Catch Bugs. [Glossary] tadpole: a young frog that lives in water and breathes with gills. [Tablet Menu Icons] Magnifying Glass = Search | House = Home Page.",
    teach:
      "Fact books and reading tablets come packed with helpful signposts so you can find a key fact right away without flipping every single page! A TABLE OF CONTENTS at the front lists chapters and page numbers. HEADINGS at the top of a section tell what that section is about. A GLOSSARY at the back defines tricky words. On a digital tablet, MENUS and ICONS—like a magnifying glass for Search—guide you straight to the information you need!",
    guided: {
      prompt:
        "Look at the 'All About Frogs' Table of Contents. Which page should you turn to if you want to learn what frogs eat?",
      choices: [
        "Page 2",
        "Page 6",
        "Page 10",
      ],
      correct: 1,
      hint: "Scan the Table of Contents lines until you spot 'What Frogs Eat' and read the page number beside it.",
    },
    practice: {
      prompt:
        "While reading Chapter 3, you see the bold word 'tadpole' and want to check its exact meaning. Which book signpost should you use?",
      choices: [
        "The front cover illustrator's name",
        "The page number at the bottom corner",
        "The Glossary at the back of the book",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each print or digital text feature to the job it helps a reader do.",
      pairs: [
        ["Table of Contents", "Shows chapter titles and starting page numbers at the front"],
        ["Heading", "Names the topic of one section right above its paragraph"],
        ["Glossary", "Gives meanings for important words from the book"],
        ["Magnifying glass icon", "Opens Search on a tablet or e-book menu"],
      ],
    },
    check: {
      prompt:
        "You open page 6 and see the bold heading 'Sticky Tongues Catch Bugs'. What fact will you most likely read right underneath that heading?",
      choices: [
        "How frogs flick out their tongues to catch flies and beetles",
        "How bears nap in rocky dens during snowy winters",
        "How wooden bridges cross wide rivers",
      ],
      correct: 0,
    },
    reteach:
      "Imagine walking through a big grocery store! Overhead aisle signs tell you where cereal, apples, and bread live so you do not have to wander down every single aisle. Headings, tables of contents, glossaries, and tablet icons are the aisle signs of a fact book! Knowing which signpost to pick saves energy and takes you directly to the fact you want.",
    transfer: {
      setting: "Classroom tablet reading app",
      prompt:
        "On a classroom reading tablet, you finish an article about Mars and want to go back to the main screen to pick a new space topic. Which menu icon should you tap?",
      choices: [
        "The speaker volume-down button",
        "The House icon labeled Home Page",
        "The tiny period at the end of the last sentence",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A classmate asks two questions about 'All About Frogs': (1) Where does Chapter 1 about Frog Homes start? (2) What does 'tadpole' mean? Which two text features answer those questions?",
      choices: [
        "Use the back cover price tag for both questions",
        "Use a random picture border for Chapter 1 and the spine sticker for 'tadpole'",
        "Use the Table of Contents for Chapter 1's page number and the Glossary for the meaning of 'tadpole'",
      ],
      correct: 2,
      rubric: {
        what: "Use headings, tables of contents, glossaries, electronic menus, and icons to locate key facts",
        notYet:
          "The learner flips pages randomly without naming or choosing a matching print or digital text feature.",
        partly:
          "The learner uses one or two familiar features such as a heading or table of contents and matches a third feature with a cue.",
        yes:
          "The learner selects and uses headings, tables of contents, glossaries, and digital menus or icons to find specific facts and tells what at least three features are for.",
      },
    },
  },

  "ccss.ela.1.ri.6": {
    materials: "two sorting mats ('From the Words' and 'From the Picture') and beaver fact-and-picture cards",
    stimulus:
      "Busy Beavers. [Words] Beavers chew thick willow branches using their strong orange front teeth. They stack logs and mud across a running stream to build a dam and make a calm pond. [Picture] A dark brown beaver with a wide, flat tail carries a leafy stick across the pond while two tiny baby beaver kits sit together on top of a round stick lodge.",
    teach:
      "In a fact book, the WORDS and the PICTURES are like two different tour guides—each one teaches you special facts! Sometimes a fact is told ONLY by the words (like why a beaver's teeth are strong and orange). Other times, a fact is shown ONLY by the picture (like how wide and flat the beaver's tail looks, or how many baby kits are sitting on the lodge). Smart readers notice which facts come from the words and which come from the picture!",
    guided: {
      prompt:
        "Look closely at the 'Busy Beavers' text and picture description. Which fact do you learn ONLY from the WORDS, not from the picture?",
      choices: [
        "Beavers chew willow branches with their strong orange front teeth",
        "Two tiny baby beaver kits sit on top of the round lodge",
        "The beaver has a wide, flat tail",
      ],
      correct: 0,
      hint: "Re-read the [Words] section and check what detail is NOT shown in the [Picture] description.",
    },
    practice: {
      prompt:
        "Which fact about the beavers comes ONLY from the PICTURE, and is not mentioned in the words?",
      choices: [
        "Beavers pack mud between logs to build a dam",
        "Two baby beaver kits are sitting on top of the round stick lodge",
        "A dam turns a running stream into a calm pond",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each beaver fact into whether it comes from the Words or from the Picture.",
      pairs: [
        ["Beavers have strong orange front teeth", "From the Words"],
        ["The beaver has a wide, flat tail", "From the Picture"],
        ["Beavers stack logs and mud across a stream", "From the Words"],
        ["Two baby kits sit atop the round stick lodge", "From the Picture"],
      ],
    },
    check: {
      prompt:
        "Why is it helpful to look closely at BOTH the picture and the words on an informational page?",
      choices: [
        "Because pictures always repeat the exact same facts with zero extra details",
        "Because the printed words are just decoration added underneath each photo",
        "Because pictures show visual traits like shape and count while words explain why",
      ],
      correct: 2,
    },
    reteach:
      "Try playing 'Cover One!' First cover the picture with a sheet of paper and ask, 'What did the WORDS teach me?' Write those facts on a yellow card. Next cover the words and look ONLY at the picture: 'What did the PICTURE show me?' Write those facts on a blue card. Comparing your yellow and blue cards makes it super easy to tell picture facts from word facts!",
    transfer: {
      setting: "Museum dinosaur plaque",
      prompt:
        "At a museum, a plaque says: 'Triceratops was a plant-eating dinosaur that lived in herds.' The picture beside it shows a brown dinosaur with three sharp horns on its face and a wide frill around its neck. Which fact came from the PICTURE?",
      choices: [
        "Triceratops had three sharp horns on its face and a wide neck frill",
        "Triceratops ate green plants instead of meat",
        "Triceratops traveled together in herds",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Using 'Busy Beavers', pick the pair that correctly names ONE fact taught only by the words and ONE fact shown only by the picture.",
      choices: [
        "Words: wide flat tail | Picture: strong orange front teeth",
        "Words: strong orange front teeth chew willow branches | Picture: dark brown fur and a wide, flat tail",
        "Words: two baby kits on the lodge | Picture: building dams across streams",
      ],
      correct: 1,
      rubric: {
        what: "Distinguish between information provided by pictures and information provided by words in an informational text",
        notYet:
          "The learner mixes up which facts appeared in the words versus the illustration even when looking back at both.",
        partly:
          "The learner sorts most facts into 'words' or 'picture' with one prompt to check the exact text or illustration.",
        yes:
          "The learner accurately distinguishes facts coming from pictures from facts coming from words and names one unique fact taught by each.",
      },
    },
  },

  "ccss.ela.1.ri.7": {
    materials: "life-cycle picture cards, word-detail sentence strips, and team-up bridge mats",
    stimulus:
      "Growing Wings. [Words] A monarch butterfly changes through four amazing stages. First, a butterfly lays tiny eggs on a milkweed leaf. Next, a hungry caterpillar hatches and munches leaves to grow big. Then it rests inside a safe shell called a chrysalis. Finally, an adult butterfly emerges and stretches its wings to fly. [Picture] Four numbered panels show: (1) tiny white dots under a green leaf, (2) a yellow-black-and-white striped caterpillar chewing a leaf edge, (3) a smooth green chrysalis hanging from a twig, and (4) a bright orange-and-black butterfly resting on a purple flower.",
    teach:
      "When you read an informational text, pictures and words are teammates! Putting ONE detail from the illustration together with ONE detail from the words helps you describe the text's big ideas much more clearly. For example, the words tell us a caterpillar hatches and eats leaves to grow, while the picture shows its yellow-black-and-white stripes chewing along the leaf edge. Teaming them up gives the full big idea!",
    guided: {
      prompt:
        "Put the words and Picture Panel 3 together to describe the third stage of a butterfly's life. Which description uses BOTH the words and the picture?",
      choices: [
        "A sleepy brown bear curls up inside a dark, rocky cave for the cold winter",
        "A songbird weaves dry twigs into a round nest high on a wooden porch rail",
        "It rests inside a safe chrysalis, shown smooth and green hanging from a twig",
      ],
      correct: 2,
      hint: "Combine the name and job from the [Words] ('safe shell called a chrysalis') with what Panel 3 shows ('smooth green... hanging from a twig').",
    },
    practice: {
      prompt:
        "How does Picture Panel 4 team up with the final sentence of the words to explain the big idea of stage four?",
      choices: [
        "The words tell that the adult emerges, and Panel 4 shows orange-and-black wings on a flower",
        "Panel 4 shows that grown monarch butterflies live underwater beside tiny silver minnows",
        "The words and Panel 4 disagree about whether butterflies ever grow wings to fly",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each numbered picture panel from 'Growing Wings' to the key idea from the words that it helps explain.",
      pairs: [
        ["Panel 1: tiny white dots under a green leaf", "Stage 1: butterfly lays tiny eggs on milkweed"],
        ["Panel 2: striped caterpillar chewing a leaf edge", "Stage 2: hungry caterpillar eats leaves to grow"],
        ["Panel 3: smooth green chrysalis on a twig", "Stage 3: resting inside a safe changing shell"],
        ["Panel 4: orange-and-black butterfly on a flower", "Stage 4: adult butterfly emerges ready to fly"],
      ],
    },
    check: {
      prompt:
        "A friend asks, 'What is the caterpillar stage like?' Which answer combines one detail from the words and one detail from Panel 2?",
      choices: [
        "It is just a tiny white dot sleeping under a twig",
        "It is a hungry yellow-black-and-white striped caterpillar that munches milkweed leaf edges to grow big",
        "It is a bright orange butterfly sipping nectar from purple flowers",
      ],
      correct: 1,
    },
    reteach:
      "Lace the fingers of your left hand and right hand together! Call your left hand 'What the Words Say' and your right hand 'What the Picture Shows.' When you describe a big idea from a fact book, use BOTH hands together: 'The words say the eggs are laid on milkweed, and the picture shows they look like tiny white dots tucked under the leaf!' Two hands together hold the big idea tight.",
    transfer: {
      setting: "Science poster about weather",
      prompt:
        "A hallway poster says: 'Rainbows appear when sunlight shines through falling rain.' The illustration shows a curved arc of red, orange, yellow, green, blue, and violet bands glowing across a misty sky with the sun behind a cloud. Which description teams up BOTH words and picture?",
      choices: [
        "Rainbows appear only at midnight when heavy snow covers quiet city streets",
        "Rainbows are straight gray ladders leaning between two tall brick buildings",
        "Sunlight shines through rain to form a curved arc of six bright color bands",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which summary best uses BOTH the words and the illustrations of 'Growing Wings' to describe the text's main idea?",
      choices: [
        "Monarchs grow in four stages: white leaf eggs, striped caterpillar, green chrysalis, orange butterfly",
        "Monarch butterflies live only inside glass science jars and never visit outdoor flower gardens",
        "Garden leaves always stay pale yellow while wildflowers turn dark brown in every summer meadow",
      ],
      correct: 0,
      rubric: {
        what: "Use illustrations and text details together to describe key ideas in an informational text",
        notYet:
          "The learner describes only a picture color or one word fragment without linking the illustration to the text's key idea.",
        partly:
          "The learner matches an illustration to its key idea and combines one picture detail with one text detail after an adult cue.",
        yes:
          "The learner independently describes key ideas of an informational text by combining specific details from both illustrations and words.",
      },
    },
  },

  "ccss.ela.1.ri.8": {
    materials: "tabletop 'Point + Reason Legs' mats and earthworm fact strips",
    stimulus:
      "Hooray for Earthworms! Earthworms are super helpers for every vegetable garden. First, as earthworms wiggle underground, they dig tiny tunnels that let fresh air and rainwater reach thirsty plant roots. Second, earthworms leave behind rich soil crumbs that give growing carrots and tomatoes healthy food. Gardens grow stronger when earthworms live in the dirt!",
    teach:
      "When an author makes a big POINT in an informational text—like 'Earthworms are super helpers for every garden'—a good author backs it up with REASONS! Think of the author's point as the flat top of a wooden table, and the author's reasons as the sturdy legs holding that table up. Whenever you spot the author's point, ask 'Because WHY?' and hunt in the text for the exact reasons the author gives.",
    guided: {
      prompt:
        "In 'Hooray for Earthworms!', the author's big point is that earthworms are super helpers for gardens. Which detail from the text is ONE reason the author gives to back up that point?",
      choices: [
        "Earthworms wear tiny boots when it rains",
        "Earthworm tunnels let fresh air and rainwater reach thirsty plant roots",
        "Earthworms climb apple trees to pick sweet fruit",
      ],
      correct: 1,
      hint: "Look at the sentence starting with 'First' to find the first reason holding up the author's point.",
    },
    practice: {
      prompt:
        "Find the SECOND reason the author gives in 'Hooray for Earthworms!' to support the point that earthworms help gardens grow stronger.",
      choices: [
        "Earthworms sing cheerful songs to garden butterflies",
        "Earthworms paint wooden garden fences bright green",
        "Earthworms leave behind rich soil crumbs that give vegetables healthy food",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each author's point to the reason that supports and backs it up.",
      pairs: [
        ["Earthworms help plant roots breathe", "Their underground tunnels let fresh air into the soil"],
        ["Earthworms feed growing vegetables", "They leave behind rich soil crumbs full of nutrients"],
        ["Wearing a bike helmet protects your head", "Hard outer shells cushion a bump if you tumble"],
        ["Brushing teeth twice a day keeps smiles healthy", "Toothpaste sweeps away sticky sugar that causes cavities"],
      ],
    },
    check: {
      prompt:
        "Where in 'Hooray for Earthworms!' does the author prove the point that earthworms help rainwater reach plant roots?",
      choices: [
        "In the sentence showing earthworm tunnels bring air and rain to plant roots",
        "In the short title 'Hooray for Earthworms!' printed at the very top",
        "Nowhere in the passage, because the author forgot to give any reasons",
      ],
      correct: 0,
    },
    reteach:
      "Draw a quick tabletop with two legs under it! On the tabletop write the author's big POINT: 'Earthworms help gardens.' Now ask, 'Why? Because...' and write one reason on each table leg! Leg 1: 'Tunnels bring air and water to roots.' Leg 2: 'Rich soil crumbs feed vegetables.' Without strong reason legs from the text, a tabletop would wobble—good readers always check the legs!",
    transfer: {
      setting: "School library poster",
      prompt:
        "A poster in the hallway says: 'Trees make our playground nicer! Wide leafy branches shade swings on hot sunny afternoons, and sturdy limbs give songbirds safe places to nest.' Which reason backs up the author's point?",
      choices: [
        "Playground slides are usually painted bright yellow and red for sunny days",
        "Leafy branches shade hot swings and sturdy limbs give songbirds nesting spots",
        "Afternoon recess always lasts until the classroom teacher rings the brass bell",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this short fact note: 'Sleep is important for first graders. While you rest at night, your body repairs tired muscles and your brain stores everything you learned at school.' Which choice correctly names the author's POINT and ONE supporting REASON?",
      choices: [
        "Point: Pajamas feel warm and soft | Reason: Bedroom pillows come in striped patterns",
        "Point: Classrooms have wooden desks | Reason: Bedtime chapter books are very short",
        "Point: Sleep matters for first graders | Reason: Rest repairs muscles and stores learning",
      ],
      correct: 2,
      rubric: {
        what: "Independently identify the reasons an author gives to support points in an informational text",
        notYet:
          "The learner offers a personal opinion or an unrelated fact instead of pointing out a reason actually stated by the author.",
        partly:
          "The learner identifies one supporting reason from the text when given the author's main point and a 'because' cue.",
        yes:
          "The learner independently pairs an author's point with the supporting reason(s) from the text and locates the sentence where each reason appears.",
      },
    },
  },

  "ccss.ela.1.ri.9": {
    materials: "two-hoop Venn diagram mat, penguin fact cards from Text A and Text B, and sorting chips",
    stimulus:
      "Text A — Snowy Penguins: Emperor penguins live on icy Antarctica. Thick, waterproof feathers keep their bodies warm in freezing winds. A photo shows a parent penguin carefully balancing a single egg on top of its feet under a warm belly flap. | Text B — Penguin Meals: Penguins are wonderful swimmers that use stiff flipper-wings to glide underwater. They dive deep to catch slippery fish and small squid. A numbered step diagram shows a penguin leaping off ice, diving down, grabbing a fish, and popping back up.",
    teach:
      "Reading TWO different fact texts about the SAME topic is like looking through two windows at the same playground—some things match, and some things are brand-new! You can compare their descriptions, their pictures or diagrams, and the facts they choose to share. Finding one way two texts are ALIKE and one way they are DIFFERENT turns you into a super researcher!",
    guided: {
      prompt:
        "Look at both Text A ('Snowy Penguins') and Text B ('Penguin Meals'). What is ONE basic way both texts are ALIKE?",
      choices: [
        "Both texts give real facts about penguins and how their bodies help them survive",
        "Both texts explain how penguins fly high over warm desert sand",
        "Both texts tell funny make-believe jokes about dancing frogs",
      ],
      correct: 0,
      hint: "Look at the big topic both Text A and Text B teach about.",
    },
    practice: {
      prompt:
        "Compare the visuals (pictures) described in Text A and Text B. How are their pictures DIFFERENT?",
      choices: [
        "Both texts show the exact same color photograph of a sunny palm tree beach",
        "Text A has a photo of warming an egg, while Text B has a diving step diagram",
        "Text A leaves out all facts about eggs, and Text B includes zero visuals",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each detail into whether it appears in Text A only, Text B only, or Both Texts.",
      pairs: [
        ["Gives real informational facts about penguins", "Both Texts"],
        ["Shows a photo of a parent balancing an egg on its feet", "Text A only"],
        ["Explains how penguins dive to catch fish and squid", "Text B only"],
        ["Describes thick waterproof feathers blocking freezing winds", "Text A only"],
      ],
    },
    check: {
      prompt:
        "Which detail backs up a true DIFFERENCE between the descriptions in Text A and Text B?",
      choices: [
        "Text A teaches how bicycles steer, while Text B explains shiny red firetrucks",
        "Neither text mentions icy weather, cold ocean water, or snow anywhere",
        "Text A focuses on warm feathers and eggs, while Text B focuses on diving for food",
      ],
      correct: 2,
    },
    reteach:
      "Lay two overlapping yarn circles on the table like a big pair of glasses! Put cards from Text A in the left circle and cards from Text B in the right circle. Anything that belongs in BOTH texts—like 'teaches real facts about penguins'—goes right in the overlapping middle! Looking at the middle shows how the texts match, and looking at the outer sides shows where they part ways.",
    transfer: {
      setting: "Classroom butterfly book bin",
      prompt:
        "You compare two short cards about apples. Card 1 lists three steps for washing and slicing an apple snack with drawings. Card 2 describes how apple trees blossom in spring and grow fruit in autumn with a photo of an orchard. How are Card 1 and Card 2 DIFFERENT?",
      choices: [
        "Card 1 shows drawn snack-prep steps, while Card 2 shows an orchard photo and growth facts",
        "Card 1 explains crunchy red apples, while Card 2 describes giant ocean whales diving deep",
        "Both cards give the exact same three numbered steps for slicing apples on a kitchen board",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look back at Text A ('Snowy Penguins') and Text B ('Penguin Meals'). Which comparison correctly names BOTH a similarity and a difference backed up by the texts?",
      choices: [
        "Alike: both show parent egg-warming photos | Different: Text B teaches about sea turtles",
        "Alike: both give penguin facts | Different: Text A covers eggs/feathers, Text B covers diving",
        "Alike: both explain how to bake fish treats | Different: Text A draws a diving step chart",
      ],
      correct: 1,
      rubric: {
        what: "Independently identify basic similarities and differences between two informational texts on the same topic",
        notYet:
          "The learner recalls facts from only one text without comparing how the two texts are alike and different.",
        partly:
          "The learner identifies either a similarity or a difference between the two texts and completes the second comparison with a Venn mat cue.",
        yes:
          "The learner independently names both a similarity and a difference between two texts on the same topic—across descriptions, pictures, or steps—and cites a detail from each text.",
      },
    },
  },

  // =========================================================================
  // LITERATURE (8 skills: ccss.ela.1.rl.1 – ccss.ela.1.rl.9)
  // =========================================================================

  "ccss.ela.1.rl.1": {
    materials: "story-question cube (Who, What, Where, When, Why), story strip, and colored pointing chips",
    stimulus:
      "The Missing Blue Mitten. On a snowy Saturday morning, Eli dropped one bright blue mitten near his backyard snowman. His shaggy dog, Biscuit, sniffed a soft trail through the snow. Biscuit spotted the lost mitten tucked under the pine bench and trotted proudly back to the front porch carrying it in his mouth.",
    teach:
      "Great story readers ask and answer their own questions all by themselves! While listening to or reading a story, wonder aloud, sign, or tap a question about the WHO, WHAT, WHERE, WHEN, or WHY of the tale—like 'Where did Biscuit find Eli's missing mitten?' Then look straight back at the story's details to prove your answer instead of guessing.",
    guided: {
      prompt:
        "Use 'The Missing Blue Mitten' to answer this 'Where' question: Where did Biscuit find Eli's lost blue mitten?",
      choices: [
        "Hanging from a high kitchen cupboard hook",
        "Floating on top of a summer swimming pool",
        "Tucked underneath the backyard pine bench",
      ],
      correct: 2,
      hint: "Look at the third sentence of the story to see the exact spot Biscuit checked.",
    },
    practice: {
      prompt:
        "Read the opening sentence of 'The Missing Blue Mitten' again. WHEN did Eli drop his blue mitten?",
      choices: [
        "On a snowy Saturday morning",
        "On a warm Tuesday afternoon in July",
        "Late on a rainy Friday night",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each story question about 'The Missing Blue Mitten' to the key detail that answers it.",
      pairs: [
        ["Who sniffed a trail to rescue the mitten?", "Biscuit the shaggy dog"],
        ["What did Eli lose in the yard?", "One bright blue mitten"],
        ["Where did Eli drop the mitten?", "Near his backyard snowman"],
        ["Where did Biscuit carry the found mitten?", "Back to the front porch"],
      ],
    },
    check: {
      prompt:
        "You want to ask your OWN key-detail question about 'The Missing Blue Mitten' that a partner can prove from the text. Which question works best?",
      choices: [
        "What flavor of ice cream does Eli's aunt prefer?",
        "How did Biscuit figure out where the missing blue mitten had landed?",
        "How many rooms are inside the neighborhood school?",
      ],
      correct: 1,
    },
    reteach:
      "Roll a story-question cube—or point to a question-word card (Who, What, Where, When, Why)! Suppose you land on WHO. Look at 'The Missing Blue Mitten' and ask, 'Who found the blue mitten?' Answer right from the story: 'Biscuit!' Asking your own question first wakes up your brain so every detail in the story pops out clearly.",
    transfer: {
      setting: "Bedtime chapter read-aloud",
      prompt:
        "At bedtime, you hear: 'Mia packed a shiny brass compass inside her yellow tin box before visiting Aunt Claire's cabin.' Which 'What' question can you ask and answer from that sentence?",
      choices: [
        "What color is Aunt Claire's pickup truck?",
        "What song did the birds sing at dawn?",
        "What did Mia pack inside her yellow tin box before the trip?",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look back at 'The Missing Blue Mitten'. Which question-and-answer pair uses key details straight from the story?",
      choices: [
        "Question: Who found the mitten? Answer: Biscuit found it under the pine bench.",
        "Question: Who built a tall treehouse? Answer: Eli built one with red ladders.",
        "Question: Why did Biscuit bark loudly? Answer: Because a mail van rolled past.",
      ],
      correct: 0,
      rubric: {
        what: "Independently ask and answer who, what, where, when, and why questions about key details in a story",
        notYet:
          "The learner invents details not in the story or needs full adult modeling to form or answer literal story questions.",
        partly:
          "The learner answers literal story questions independently and forms an on-text question when given a question-starter cue.",
        yes:
          "Without prompting, the learner asks and answers who, what, where, when, or why questions grounded directly in key details of a Grade 1 story using speech, sign, pointing, or AAC.",
      },
    },
  },

  "ccss.ela.1.rl.10": {
    materials: "illustrated poem strip, reading tracker ruler, and picture-scene match cards",
    stimulus:
      "The Paper Lantern Boat (A Poem): Down the silver garden stream / Floats a little paper boat. / Two bright fireflies hop aboard, / Wearing glowing golden coats. / Past the mossy stepping stones, / Gently swaying left and right, / Sailing to the willow bridge / Underneath the starry night.",
    teach:
      "Grade 1 stories and poems invite your imagination into magical places! Sometimes a poem has longer describing words like 'mossy' or 'underneath', and that is completely fine—you can take your own steady pace and use prompting or support whenever a line feels tricky. Pausing after every two lines to paint a movie picture in your head helps you enjoy the whole poem from first line to last!",
    guided: {
      prompt:
        "We read the entire poem 'The Paper Lantern Boat' together at an easy pace. Who hops aboard the little paper boat on the garden stream?",
      choices: [
        "Three sleepy squirrels in purple scarves",
        "Two bright fireflies wearing glowing golden coats",
        "One giant walrus carrying a silver bucket",
      ],
      correct: 1,
      hint: "Look back at lines three and four of the poem to spot the glowing passengers.",
    },
    practice: {
      prompt:
        "Where is the little paper boat sailing at the end of 'The Paper Lantern Boat'?",
      choices: [
        "Across a dry sandy desert dune",
        "Up into a busy city parking garage",
        "Toward the willow bridge underneath the starry night",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each phrase from the poem to the mental picture it creates for the reader.",
      pairs: [
        ["silver garden stream", "A shimmering ribbon of backyard water"],
        ["mossy stepping stones", "Flat pathway rocks covered with soft green moss"],
        ["gently swaying left and right", "Rocking softly as the water carries the boat"],
        ["underneath the starry night", "Floating beneath a dark sky dotted with stars"],
      ],
    },
    check: {
      prompt:
        "If you reach a tougher phrase like 'mossy stepping stones' while reading a Grade 1 poem, what is a smart way to keep going with support?",
      choices: [
        "Pause calmly, chunk 'step-ping' or ask for a cue, and picture the stones",
        "Shut the poetry book right away and refuse to listen to the ending lines",
        "Invent a brand-new line about red dump trucks instead of reading the poem",
      ],
      correct: 0,
    },
    reteach:
      "Think of a poem like a short movie made of four snapshots! Read lines 1–2 and draw a quick sketch in the air: a little paper boat on a stream. Read lines 3–4: two glowing fireflies hop on! Read lines 5–6: it passes mossy stones, swaying gently. Read lines 7–8: it reaches the willow bridge under the stars. Going two lines at a time with helper cues when needed lets you climb right into Grade 1 literature!",
    transfer: {
      setting: "Cozy rug poetry corner",
      prompt:
        "On the class rug, you follow a new Grade 1 poem: 'A plump gray pigeon strutted down the sunlit bakery lane, peeking for a sesame crumb after the morning rain.' What did the pigeon hope to find?",
      choices: [
        "A shiny new bicycle bell",
        "A tiny sesame crumb on the bakery lane",
        "A fluffy winter snowball",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which illustration card matches the full poem 'The Paper Lantern Boat' and shows you understood its beginning, middle, and end?",
      choices: [
        "A loud tugboat honking through thick harbor fog on a bright noon day",
        "Children tossing white paper airplanes across a wide sunny school gym",
        "A paper boat with two glowing fireflies gliding toward a starlit bridge",
      ],
      correct: 2,
      rubric: {
        what: "Read or follow a Grade 1 story or poem to the end with prompting and support and show understanding",
        notYet:
          "The learner disengages before the end of the Grade 1 text and needs step-by-step adult modeling to recall any image or event.",
        partly:
          "The learner follows the Grade 1 story or poem to the end with occasional support and identifies one accurate detail.",
        yes:
          "With prompting and support as needed at their own pace, the learner follows a Grade 1 story or poem to the end and shows clear understanding by retelling, answering, or selecting a matching scene.",
      },
    },
  },

  "ccss.ela.1.rl.3": {
    materials: "three story-world sorting mats (Character, Setting, Major Event) and Lina story cards",
    stimulus:
      "Lina's Lemonade Surprise. On a warm Saturday afternoon on Oak Street, clever, kind Lina set up a wooden lemonade stand under a shady maple tree. She happened to wear her green striped socks. Suddenly, a gusty breeze tipped over her whole stack of paper cups! Her neighbor Mr. Patel hurried across the lawn with fresh cups and smooth glass pebbles to weigh them down, and together they served cool lemonade to the whole block.",
    teach:
      "Every story builds a whole world made of three big pieces: CHARACTERS (who is in the story and what they are like), SETTING (where and when the story happens), and MAJOR EVENTS (the big turning-point moments that move the story along). Watch closely—stories also sprinkle in fun SMALL DETAILS, like Lina's green striped socks! Telling a major event apart from a small detail helps you describe the story's world clearly.",
    guided: {
      prompt:
        "Look at 'Lina's Lemonade Surprise'. Which choice describes the SETTING—both WHERE and WHEN the story takes place?",
      choices: [
        "On Oak Street under a shady maple tree on a warm Saturday afternoon",
        "Inside a chilly snow cave late at midnight",
        "Aboard a wooden pirate ship in the middle of winter",
      ],
      correct: 0,
      hint: "Re-read the very first sentence to find both the time word and the place words.",
    },
    practice: {
      prompt:
        "Which detail from 'Lina's Lemonade Surprise' is a MAJOR EVENT that changes what happens in the story, rather than a small extra detail?",
      choices: [
        "Lina put on her favorite green striped socks before going outside",
        "Wind tipped the cups, so Mr. Patel brought fresh cups and pebbles",
        "The lemonade stand was hammered together out of smooth pine wood",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each story card from 'Lina's Lemonade Surprise' into Character, Setting, Major Event, or Small Detail.",
      pairs: [
        ["Clever, kind Lina and helpful neighbor Mr. Patel", "Characters"],
        ["Under a shady maple tree on Oak Street on Saturday afternoon", "Setting"],
        ["Wind tips the cups and Mr. Patel brings pebbles to hold fresh cups down", "Major Event"],
        ["Lina wore her green striped socks", "Small Detail"],
      ],
    },
    check: {
      prompt:
        "How do the story's key details show that Mr. Patel is a helpful, thoughtful character?",
      choices: [
        "He hid behind the tall maple tree until the gusty breeze calmed down",
        "He complained that the front sidewalk had too many dry fallen leaves",
        "He hurried over with fresh cups and pebbles to save the lemonade stand",
      ],
      correct: 2,
    },
    reteach:
      "Test whether a moment is a MAJOR EVENT or a SMALL DETAIL with the 'Pop-Out Test'! Imagine popping Lina's green striped socks out of the story: does the lemonade stand story still make complete sense? Yes! So green striped socks are a small detail. Now try popping out the gusty wind tipping the cups: wait—then why did Mr. Patel bring fresh cups and glass pebbles? The plot falls apart! That proves the wind and rescue are MAJOR EVENTS.",
    transfer: {
      setting: "Talking about a favorite cartoon",
      prompt:
        "In a short story, a little fox named Pippin wears a yellow bow tie, loses his flute in a misty pine forest, and climbs a mossy log to rescue it before the forest concert. Which detail is a SMALL DETAIL rather than a major event?",
      choices: [
        "Pippin wears a yellow bow tie",
        "Pippin loses his flute in the misty pine forest",
        "Pippin climbs a mossy log to rescue his flute before the concert",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which brief description accurately uses key details to cover the CHARACTER, SETTING, and MAJOR EVENT of 'Lina's Lemonade Surprise'?",
      choices: [
        "Lina wore green striped socks and sipped hot cocoa in her kitchen during a winter storm.",
        "On Saturday under a maple tree, Lina's cups blew over until Mr. Patel brought pebbles to help.",
        "Mr. Patel collected green striped socks and built a tall maple treehouse on Sunday morning.",
      ],
      correct: 1,
      rubric: {
        what: "Independently describe characters, settings, and major events using key details and distinguish major events from small details",
        notYet:
          "The learner lists minor details without identifying the main characters, setting, or central turning-point event.",
        partly:
          "The learner describes characters and setting with key details and separates a major event from a small detail after one adult cue.",
        yes:
          "Independently, the learner describes a story's characters, setting, and major events with supporting key details and clearly distinguishes major events from small details.",
      },
    },
  },

  "ccss.ela.1.rl.4": {
    materials: "five-senses icon cards (sight, sound, touch, smell, taste), feeling-face cards, and highlighter strips",
    stimulus:
      "Autumn Bakery Morning. A golden bell jingled cheerfully above the bakery door. Warm cinnamon swirls tickled Mateo's nose while crisp amber leaves crunched on the sidewalk outside. Mateo's heart fluttered nervously before tasting the brand-new spice roll. After one bite of the soft, gooey treat, he beamed with a wide smile!",
    teach:
      "Authors choose special magic words that wake up your FIVE SENSES—sight, sound, smell, touch, and taste—and let you feel what the character feels inside! When you read 'golden bell jingled', your ears almost hear the ring! When you read 'heart fluttered nervously', you immediately sense Mateo's butterflies before trying something new. Spotting feeling words and sense words brings every story or poem to life!",
    guided: {
      prompt:
        "Read the sentence: 'Mateo's heart fluttered nervously before tasting the brand-new spice roll.' Which feeling do those words show?",
      choices: [
        "Very sleepy and ready to climb into bed",
        "Very grumpy about a broken wooden toy",
        "A little nervous before trying a new food",
      ],
      correct: 2,
      hint: "Look closely at the clues 'heart fluttered' and 'nervously' right before trying a new food.",
    },
    practice: {
      prompt:
        "Which phrase from 'Autumn Bakery Morning' wakes up your sense of SMELL?",
      choices: [
        "Warm cinnamon swirls tickled Mateo's nose",
        "A golden bell jingled cheerfully above the door",
        "Crisp amber leaves crunched on the sidewalk",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each sensory or feeling phrase from 'Autumn Bakery Morning' to the sense or feeling it wakes up.",
      pairs: [
        ["crisp amber leaves crunched", "Sense of sound (hearing)"],
        ["soft, gooey treat", "Sense of touch (feeling texture)"],
        ["warm cinnamon swirls tickled his nose", "Sense of smell"],
        ["beamed with a wide smile", "Happy, joyful feeling"],
      ],
    },
    check: {
      prompt:
        "At the very end of the story, the author writes that Mateo 'beamed with a wide smile'. Which feeling does that phrase suggest?",
      choices: [
        "Lonely and wishing to go home",
        "Delighted and proud that he loved the new roll",
        "Frightened by the jingling doorway bell",
      ],
      correct: 1,
    },
    reteach:
      "Point to your own senses as we reread 'Autumn Bakery Morning'! Touch your EARS when you hear a sound phrase ('golden bell jingled', 'leaves crunched'). Touch your NOSE for a smell phrase ('warm cinnamon swirls'). Rub your FINGERTIPS for a touch phrase ('soft, gooey'). Touch your HEART for a feeling phrase ('fluttered nervously', 'beamed with a wide smile'). Your body is a built-in detector for rich story words!",
    transfer: {
      setting: "Reading a winter poem",
      prompt:
        "In a winter poem, you read: 'Icy snowflakes stung my rosy cheeks, and I shivered while giggling with delight at the glittering white yard.' Which phrase speaks to your sense of TOUCH?",
      choices: [
        "giggling with delight",
        "the glittering white yard",
        "icy snowflakes stung my rosy cheeks",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look back at 'Autumn Bakery Morning'. Pick the pair that correctly matches ONE feeling phrase and ONE sensory phrase from the passage.",
      choices: [
        "Feeling phrase: 'beamed with a wide smile' (happy) | Sensory phrase: 'golden bell jingled' (sound)",
        "Feeling phrase: 'bakery door' (sad) | Sensory phrase: 'morning' (taste)",
        "Feeling phrase: 'sidewalk outside' (excited) | Sensory phrase: 'Mateo' (smell)",
      ],
      correct: 0,
      rubric: {
        what: "Identify words and phrases in stories or poems that suggest feelings or appeal to the senses",
        notYet:
          "The learner selects plain naming words instead of words or phrases that express emotions or sensory details.",
        partly:
          "The learner matches either a feeling phrase or a sense phrase accurately and identifies the other with a five-senses icon cue.",
        yes:
          "The learner accurately identifies feeling words/phrases and sensory phrases in stories or poems and matches each to its feeling or sense.",
      },
    },
  },

  "ccss.ela.1.rl.5": {
    materials: "two book-bin labels ('Storybooks' and 'Information Books') and sample book-cover cards",
    stimulus:
      "Two Books on Our Class Shelf. Book 1 — 'Barnaby Bear's Moon Picnic': A talking brown bear named Barnaby packs honey sandwiches into a wicker basket and floats up in a magical purple hot-air balloon to eat lunch with the Man in the Moon. | Book 2 — 'All About Black Bears': Real forest photographs, bold section headings, and a word glossary teach readers where real black bears live, what wild berries and roots they eat, and how they rest through cold winters.",
    teach:
      "Our classroom library holds two big kinds of books: STORYBOOKS (fiction) and INFORMATION BOOKS (nonfiction)! A storybook tells an imagined tale with characters, settings, and adventures from beginning to end—sometimes even talking bears floating to the moon! An information book teaches real facts about the real world, often using photos, headings, labels, or a glossary. Knowing which kind of book you picked gets your brain ready to read it!",
    guided: {
      prompt:
        "Compare the two bear books on our shelf. Which book is a STORYBOOK, and how can you tell?",
      choices: [
        "'All About Black Bears', because it includes bold headings and a glossary",
        "'Barnaby Bear's Moon Picnic', because a talking bear floats to the moon",
        "Both books are made-up tales because both covers show brown forest bears",
      ],
      correct: 1,
      hint: "Ask yourself which book tells an imagined adventure versus which book teaches true forest facts.",
    },
    practice: {
      prompt:
        "Which clue shows that 'All About Black Bears' is an INFORMATION BOOK rather than a storybook?",
      choices: [
        "It tells a silly adventure about a bear wearing a striped bow tie",
        "It starts with 'Once upon a time in a candy castle'",
        "It uses real photographs, bold headings, and a glossary to teach true facts about how bears live",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each book feature or example into whether it belongs to Storybooks or Information Books.",
      pairs: [
        ["Talking animals going on a magical picnic adventure", "Storybook"],
        ["Glossary defining real science words like 'hibernation'", "Information Book"],
        ["Characters solving a problem from beginning to end", "Storybook"],
        ["Real photographs with headings teaching true facts", "Information Book"],
      ],
    },
    check: {
      prompt:
        "You want to find out TRUE facts about what real squirrels eat in autumn. Which book title from the library shelf should you pick?",
      choices: [
        "'How Gray Squirrels Gather Acorns' (with real photos and a Table of Contents)",
        "'Sammy Squirrel's Flying Skateboard Mystery' (with cartoon drawings of talking squirrels)",
        "'The Fairy Squirrel's Magic Acorn Castle' (a make-believe bedtime tale)",
      ],
      correct: 0,
    },
    reteach:
      "Think of Storybooks and Information Books like two different backpacks! The Storybook backpack carries characters, a setting, a problem, and an exciting ending—it is made to entertain and take you on an adventure. The Information Book backpack carries real facts, real photos, headings, and a glossary—it is made to teach true things about our world. Checking inside a book's pages tells you right away which backpack you opened!",
    transfer: {
      setting: "Choosing a book at the public library",
      prompt:
        "At the public library, you look at two frog books. One is titled 'Freddie Frog's Tap-Dancing Contest' and shows a frog wearing red tap shoes. The other is titled 'Life in a Frog Pond' and has labeled photos of tadpoles. Which explanation tells their big difference?",
      choices: [
        "'Freddie Frog' teaches true pond science while 'Life in a Frog Pond' is a fairy tale",
        "'Freddie Frog' is an imagined tale, while 'Life in a Frog Pond' gives true facts",
        "There is no real difference because every book with an animal is an information book",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A younger buddy holds up 'Barnaby Bear's Moon Picnic' and 'All About Black Bears' and asks, 'How are storybooks and information books different?' Which explanation answers clearly?",
      choices: [
        "Storybooks are always tall and red, while fact books are always tiny and square.",
        "Storybooks never show illustrations, while fact books never use full sentences.",
        "Storybooks tell imagined tales, while fact books teach true facts with headings.",
      ],
      correct: 2,
      rubric: {
        what: "Explain major differences between books that tell stories and books that give information",
        notYet:
          "The learner sorts books by surface cover color or animal topic without naming differences between storybooks and information books.",
        partly:
          "The learner sorts familiar books into story versus information bins and names one distinguishing feature with an adult cue.",
        yes:
          "The learner accurately sorts books into storybooks and information books and explains key differences such as characters/make-believe adventures versus real facts, photos, headings, or glossaries.",
      },
    },
  },

  "ccss.ela.1.rl.6": {
    materials: "speaker-name popsicle sticks (Narrator, Jada, Omar) and colored quotation-mark strips",
    stimulus:
      "The Lost Kite String. [Part 1] Jada and Omar chased their red diamond kite across the breezy hill. [Part 2] Jada pointed up and said, \"I spotted the ribbon tail caught in that low apple branch!\" [Part 3] Omar called back, \"Wait right there, Jada! I will bring the long reach-stick from Dad's wagon.\" [Part 4] Working side by side, they lifted the string free without tearing a single paper corner.",
    teach:
      "When you read a story, listen closely to WHO IS TALKING right now! Sometimes an OUTSIDE NARRATOR tells what everyone is doing, using names like 'Jada and Omar' or words like 'they'. Then suddenly, quotation marks (\"...\") pop open and a CHARACTER starts speaking directly using 'I'! Noticing speaker tags like 'Jada said' and quotation marks helps you track every time the voice changes.",
    guided: {
      prompt:
        "Look at [Part 1] of 'The Lost Kite String': 'Jada and Omar chased their red diamond kite across the breezy hill.' Who is telling the story in [Part 1]?",
      choices: [
        "An outside narrator telling what both Jada and Omar did",
        "Jada talking directly about herself using the word 'I'",
        "The red diamond kite singing a song",
      ],
      correct: 0,
      hint: "Check whether there are quotation marks or the word 'I'—neither appears in Part 1!",
    },
    practice: {
      prompt:
        "Now look at [Part 3]: Omar called back, \"Wait right there, Jada! I will bring the long reach-stick from Dad's wagon.\" Who is talking inside those quotation marks?",
      choices: [
        "Jada",
        "Omar",
        "Dad",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each line from 'The Lost Kite String' to WHO is telling or speaking that part.",
      pairs: [
        ["Jada and Omar chased their red diamond kite across the hill.", "Outside narrator"],
        ["\"I spotted the ribbon tail caught in that low apple branch!\"", "Jada"],
        ["\"I will bring the long reach-stick from Dad's wagon.\"", "Omar"],
        ["Working side by side, they lifted the string free.", "Outside narrator"],
      ],
    },
    check: {
      prompt:
        "What print clues show the exact spot in [Part 2] where the storyteller switches from the outside narrator to Jada speaking?",
      choices: [
        "A giant picture of an apple tree at the bottom of the page",
        "The period at the end of the title",
        "The speaker tag 'Jada pointed up and said,' followed by quotation marks around her exact words",
      ],
      correct: 2,
    },
    reteach:
      "Play 'Pass the Talking Stick!' Hold three labeled sticks: Narrator, Jada, and Omar. Read [Part 1] while holding the Narrator stick. The moment you hit \"I spotted the ribbon tail...\", hand the turn to the Jada stick! When you hit \"Wait right there...\", switch to the Omar stick! Passing the stick every time quotation marks open or close makes voice changes impossible to miss.",
    transfer: {
      setting: "Partner puppet theater",
      prompt:
        "In a puppet script you read: 'The little duck waddled to the gate. \"May I share your clover patch?\" asked the duck. \"Of course!\" replied the rabbit.' Who is speaking in the VERY LAST sentence?",
      choices: [
        "The rabbit",
        "The little duck",
        "An outside narrator only",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look at how the voice changes from [Part 2] to [Part 3] to [Part 4] in 'The Lost Kite String'. Which order correctly tracks who is talking or telling at each step?",
      choices: [
        "Part 2: Outside narrator -> Part 3: Jada -> Part 4: Omar",
        "Part 2: Jada -> Part 3: Omar -> Part 4: Outside narrator",
        "Part 2: Omar -> Part 3: Outside narrator -> Part 4: Jada",
      ],
      correct: 1,
      rubric: {
        what: "Identify who is telling or speaking at different points in a story and spot speaker changes",
        notYet:
          "The learner names the same character for every line without noticing quotation marks or shifts between narrator and characters.",
        partly:
          "The learner identifies the speaker inside quotation marks with a prompt to check the nearby speaker tag.",
        yes:
          "The learner accurately identifies whether a character or outside narrator is telling the story at each point and locates where the speaker changes.",
      },
    },
  },

  "ccss.ela.1.rl.7": {
    materials: "story-and-picture pairing mat, fort illustration card, and two-color detail chips",
    stimulus:
      "The Rainy-Day Fort. [Words] On a rainy afternoon, Ben and Sofia built a blanket fort in the living room. They crawled inside with a bright flashlight and shared a funny comic book while raindrops tapped the window. [Picture] The illustration shows a colorful patchwork quilt draped over two tall wooden kitchen chairs, a fluffy orange cat peeking happily out from behind a striped pillow, and two pairs of blue rain boots lined up neatly beside the front door.",
    teach:
      "In a storybook, the author's WORDS and the illustrator's PICTURES are a dream team! Sometimes the picture adds adorable secret details that the words never even mention—like a fluffy orange cat peeking out inside Ben and Sofia's fort! Putting ONE detail from the words together with ONE detail from the picture helps you describe the characters, setting, and events like a true story expert.",
    guided: {
      prompt:
        "Look closely at BOTH the words and the picture of 'The Rainy-Day Fort'. Which cozy detail does the PICTURE add that the words never mention?",
      choices: [
        "Ben and Sofia read a comic book with a flashlight",
        "Raindrops tapped against the windowpane",
        "A fluffy orange cat is peeking happily out from behind a striped pillow",
      ],
      correct: 2,
      hint: "Check the [Picture] description for an animal or extra furniture item not named in [Words].",
    },
    practice: {
      prompt:
        "Which description of the SETTING teams up ONE detail from the words AND ONE detail from the picture?",
      choices: [
        "A rainy living room with blue door boots and a quilt draped over kitchen chairs",
        "A sunny outdoor baseball field lined with wooden benches and bright white chalk",
        "A quiet neighborhood library filled with tall glass bookcases and cozy armchairs",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each story detail from 'The Rainy-Day Fort' to whether the Words tell it or the Picture adds it.",
      pairs: [
        ["Ben and Sofia shared a funny comic book with a flashlight", "Told by the Words"],
        ["The fort roof is a patchwork quilt over two kitchen chairs", "Added by the Picture"],
        ["Raindrops tapped gently on the glass", "Told by the Words"],
        ["Two pairs of blue rain boots sit neatly by the front door", "Added by the Picture"],
      ],
    },
    check: {
      prompt:
        "How does the picture detail of the patchwork quilt draped over two tall kitchen chairs help you understand the event of building the blanket fort?",
      choices: [
        "It shows the children built their fort outdoors in a puddle",
        "It shows exactly HOW Ben and Sofia held up the blanket roof inside their living room",
        "It shows they used heavy gray bricks instead of blankets",
      ],
      correct: 1,
    },
    reteach:
      "Use a simple two-part sentence starter whenever you talk about a picture book: 'The words say _____, AND the picture shows _____!' For our fort story: 'The words say Ben and Sofia crawled into a blanket fort with a flashlight, AND the picture shows a fluffy orange cat peeking out behind a striped pillow!' Using both halves together gives you the richest story picture possible.",
    transfer: {
      setting: "Reading a picture book with a buddy",
      prompt:
        "On a new storybook page, the words say: 'Grandma baked a birthday cake for Sam.' The illustration shows a smiling boy wearing a gold paper crown while a chocolate cake with seven glowing candles sits on a polka-dot tablecloth. What extra detail does the picture tell you about Sam's birthday?",
      choices: [
        "Grandma baked a sweet birthday cake inside the warm kitchen",
        "The smiling birthday boy in the story is named Sam",
        "Sam wears a gold paper crown and turns seven, shown by seven candles",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Choose the summary of 'The Rainy-Day Fort' that best teams up details from BOTH the words and the illustration.",
      choices: [
        "In their rainy living room with blue boots by the door, Ben and Sofia read in a quilt fort beside an orange cat.",
        "Ben and Sofia pulled on blue rain boots and splashed through muddy backyard puddles all afternoon long.",
        "A fluffy orange cat read a crumpled newspaper alone inside a chilly kitchen while winter snow fell outside.",
      ],
      correct: 0,
      rubric: {
        what: "Combine details from illustrations and words to describe characters, setting, or events in a story",
        notYet:
          "The learner repeats only text details or only isolated picture traits without connecting both to describe the story.",
        partly:
          "The learner identifies one picture-only detail and pairs it with a text detail after an adult prompt.",
        yes:
          "The learner independently describes characters, setting, or events using details from both illustrations and text and points out details the picture adds.",
      },
    },
  },

  "ccss.ela.1.rl.9": {
    materials: "two-story adventure comparison chart, character cards (Pip and Tilly), and alike/different tokens",
    stimulus:
      "Story 1 — Pip's Big Jump: Pip the young squirrel wanted to reach sweet acorns across a wide mossy gap between branches. He felt scared at first, so he practiced hopping across low forest logs with his older sister until he leaped safely across! | Story 2 — Tilly's Slow Climb: Tilly the little box turtle wanted to watch the sunset from the top of Sunny Hill. She felt nervous about the steep pebble path, so she took steady water breaks with her grandfather and reached the hilltop just as the sky glowed pink!",
    teach:
      "When you read TWO different stories, you can put the characters' adventures side by side and notice how they are ALIKE and how they are DIFFERENT! Both Pip the squirrel and Tilly the turtle felt unsure before a big challenge, got help from family, and reached their goal—that is how their experiences are ALIKE! Yet Pip solved a tree-branch jumping challenge by practicing leaps, while Tilly solved a steep hill climb by taking steady rests—that is how they are DIFFERENT!",
    guided: {
      prompt:
        "Compare the experiences of Pip in Story 1 and Tilly in Story 2. What is ONE clear way their adventures are ALIKE?",
      choices: [
        "Both characters swam under deep ocean waves to find sunken treasure",
        "Both characters felt scared or nervous at first, got support from a family member, and reached their goal",
        "Both characters gave up before trying and went straight back home",
      ],
      correct: 1,
      hint: "Think about how BOTH Pip and Tilly felt at the start and how BOTH succeeded at the end.",
    },
    practice: {
      prompt:
        "Now look closely at HOW Pip and Tilly each reached their goal. How are their two adventures DIFFERENT?",
      choices: [
        "Pip climbed a snowy mountain trail, while Tilly steered a silver airplane",
        "Neither young animal asked anyone in their caring family to come along",
        "Pip practiced log jumps with his sister, while Tilly took hilltop rests with Grandpa",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each adventure detail into Pip only, Tilly only, or Both Pip and Tilly.",
      pairs: [
        ["Felt nervous about a tricky challenge, then succeeded", "Both Pip and Tilly"],
        ["Practiced hopping over low logs with an older sister", "Pip only"],
        ["Climbed a steep pebble path to watch a pink sunset", "Tilly only"],
        ["Got encouraging help from a caring family member", "Both Pip and Tilly"],
      ],
    },
    check: {
      prompt:
        "What is DIFFERENT about what Pip wanted at the end of his adventure compared to what Tilly wanted?",
      choices: [
        "Pip wanted to reach sweet acorns across a branch gap, whereas Tilly wanted to watch the pink sunset from the hilltop",
        "Pip wanted to watch a pink sunset, whereas Tilly wanted to gather sweet acorns",
        "Both Pip and Tilly wanted to buy a new yellow raincoat",
      ],
      correct: 0,
    },
    reteach:
      "Fold a sheet of paper into two tall columns: 'Pip' on the left and 'Tilly' on the right, with a star box across the top labeled 'BOTH!' Put what they SHARE inside the star box ('felt unsure at first, family helped, reached goal'). Put what belongs to ONLY Pip on the left ('leaping branches for acorns with sister') and ONLY Tilly on the right ('climbing Sunny Hill for sunset with grandfather'). Now you can compare any two stories all by yourself!",
    transfer: {
      setting: "Comparing two library tales",
      prompt:
        "You read two short tales: in Tale A, Leo loses his soccer ball in tall grass and finds it by teaming up with his dog; in Tale B, Priya loses her paintbrush in the art room and finds it by checking every bin with her friend Jonah. How are Leo's and Priya's experiences ALIKE?",
      choices: [
        "Both characters lost their paintbrush inside the school art room",
        "Both characters lost something important and worked with a helper to find it",
        "Both characters played soccer in a rainy backyard",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look back at Pip's and Tilly's stories. Which comparison accurately states BOTH one way their adventures are alike AND one way they differ, citing details from both stories?",
      choices: [
        "Alike: both are gray squirrels | Different: Pip never felt nervous about jumping",
        "Alike: both climbed Sunny Hill | Different: Tilly leaped across high oak branches",
        "Alike: both succeeded with family help | Different: Pip jumped logs, Tilly climbed a hill",
      ],
      correct: 2,
      rubric: {
        what: "Independently compare and contrast the adventures and experiences of characters across two stories",
        notYet:
          "The learner retells only one character's adventure without comparing how the two characters' experiences match and differ.",
        partly:
          "The learner identifies either a similarity or a difference between the two stories and adds the second with a two-column chart cue.",
        yes:
          "Independently, the learner explains both how two characters' adventures are alike and how they differ, citing concrete details from each story.",
      },
    },
  },

  // =========================================================================
  // SENTENCE CONSTRUCTION (1 skill: ccss.ela.1.l.1)
  // =========================================================================

  "ccss.ela.1.l.1": {
    materials: "two-color puzzle strips (blue Naming Part + yellow Telling Part) and sentence-check cards",
    teach:
      "When you share an idea by speaking, signing, writing, or using a communication device, a COMPLETE SENTENCE needs two partner parts snapped together! First is the NAMING PART—who or what the sentence is about, like 'The spotted puppy'. Second is the TELLING PART—what that person or thing does or is, like 'chased a bright red ball.' If one partner piece is missing, like 'Under the tall oak tree', it is only a fragment—snap on the missing piece to make a whole thought!",
    guided: {
      prompt:
        "Look at these three groups of words. Which one is a COMPLETE SENTENCE with BOTH a naming part and a telling part?",
      choices: [
        "The spotted puppy splashed in the shallow puddle.",
        "Splashed in the shallow puddle.",
        "The cheerful spotted puppy.",
      ],
      correct: 0,
      hint: "Check both questions: Does it tell WHO the sentence is about AND WHAT they did?",
    },
    practice: {
      prompt:
        "This piece is missing its naming part: '_____ rolled down the grassy hill.' Which naming part snaps on to turn it into a complete sentence?",
      choices: [
        "Across the windy park",
        "A striped beach ball",
        "Quickly and loudly",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each group of words into whether it is a Complete Sentence or a Fragment (missing a part).",
      pairs: [
        ["The yellow bus stopped at the corner.", "Complete Sentence"],
        ["Ran toward the shiny swing set.", "Fragment (missing naming part)"],
        ["Grandpa baked warm apple muffins.", "Complete Sentence"],
        ["Three tiny green frogs on a log.", "Fragment (missing telling part)"],
      ],
    },
    check: {
      prompt:
        "Look at this fragment: 'My tall older sister.' What is missing, and how can you turn it into a complete sentence?",
      choices: [
        "It needs another naming word, so write 'My tall older sister and two dogs.'",
        "Nothing is missing because it already starts with a capital letter and ends with a period.",
        "It is missing a telling part, so add an action: 'My tall older sister plays the shiny trumpet.'",
      ],
      correct: 2,
    },
    reteach:
      "Snap two puzzle pieces together on the table! Color the left piece BLUE for WHO or WHAT (the naming part: 'Our friendly classroom turtle'). Color the right piece YELLOW for WHAT HAPPENS (the telling part: 'munched crisp lettuce leaves.'). If you only hold a blue piece or only hold a yellow piece, your listener is left wondering, 'Wait—what about them?' Put blue + yellow together, and your whole idea clicks cleanly!",
    transfer: {
      setting: "Writing a photo caption",
      prompt:
        "You are adding a complete-sentence caption underneath a drawing of your friend riding a scooter. Which caption is a COMPLETE SENTENCE?",
      choices: [
        "Kenji glides down the sunny sidewalk on his blue scooter.",
        "Down the wide sunny sidewalk on his bright blue scooter.",
        "Gliding smoothly down the wide sidewalk on a blue scooter.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this fragment: 'Built a tall sandcastle near the waves.' What part is missing, and which revised sentence fixes it completely?",
      choices: [
        "Missing an end mark -> 'Built a tall sandcastle near the waves!'",
        "Missing a naming part -> 'Maya and her cousin built a tall sandcastle near the waves.'",
        "Missing a color word -> 'Built a tall yellow sandcastle near the blue waves.'",
      ],
      correct: 1,
      rubric: {
        what: "Produce and recognize complete sentences with a naming part and a telling part and repair sentence fragments",
        notYet:
          "The learner selects or produces sentence fragments missing either a naming part or a telling part without adding the missing piece.",
        partly:
          "The learner identifies complete sentences from choices and fixes a fragment when told which part (naming or telling) is missing.",
        yes:
          "The learner independently distinguishes complete sentences from fragments and turns fragments into complete sentences with both a naming part and a telling part via speech, sign, writing, or AAC.",
      },
    },
  },
};
