/**
 * K lesson sources — reading, part 1 (k12w1-reading-k-8 / ccss-ela-k, Sage).
 * Vocabulary (L.4–L.6), print concepts (RF.1), phonological awareness (RF.2a–e) and
 * phonics (RF.3, RF.3a–c). Authored per skill against the catalogue evidence statements;
 * see ../README.md. Part 2 (a sibling file) holds the rest of the reading K skills.
 */
export const lessons = {
  "ccss.ela.k.l.4": {
    materials: "the picture book about the hungry puppy and three clue cards (picture clue, word-part clue, how-it-was-used clue)",
    teach:
      "Sometimes a story has a word we have never heard. We do not have to stop; we can be word detectives. Listen: 'The puppy gobbled his dinner, and in one blink his bowl was empty.' Gobbled is new. I look for clues. The picture shows the puppy with his nose deep in the bowl. The words say the bowl was empty in one blink. So gobbled probably means ate very, very fast. Then I hold up the clue card that helped me: the picture clue and the how-it-was-used clue.",
    guided: {
      prompt: "Listen to this part of the story: 'The kitten was drowsy. She yawned, curled up in the sunny spot, and closed her eyes.' What do you think drowsy means?",
      choices: ["Very sleepy", "Very hungry", "Very loud"],
      correct: 0,
      hint: "Listen again to what the kitten does right after: she yawns and closes her eyes.",
    },
    practice: {
      prompt: "Here is a new page: 'The rain made the path soggy, and Dad's boots squished with every step.' Which picture shows what soggy means?",
      choices: ["A dry, dusty road", "A wet, muddy path full of puddles", "A road covered in snow"],
      correct: 1,
    },
    sort: {
      prompt: "Match each new story word to the clue that helps us figure it out.",
      pairs: [
        ["Gobbled, next to a picture of an empty bowl", "The picture clue"],
        ["Drowsy, right before the kitten closes her eyes", "The how-it-was-used clue"],
        ["Soggy, when the boots squish in the rain", "The how-it-was-used clue"],
        ["Enormous, next to a picture of a giant turnip", "The picture clue"],
      ],
    },
    check: {
      prompt: "The story says, 'The turnip grew enormous. It was bigger than the farmer, bigger than his house!' What does enormous mean, and which clue told you?",
      choices: ["Enormous means purple; the clue was the color", "Enormous means very big; the clue was that it was bigger than the house", "Enormous means tasty; the clue was that it is food"],
      correct: 1,
    },
    reteach:
      "Let's be slower word detectives with just one word. I will say the sentence and you stop me when you hear a word you do not know. 'The bear was famished, so he ate three bowls of berries and a whole fish.' Famished. Now we look for clues. Clue one: look at the picture. The bear's tummy is rumbling and he is reaching for food. Clue two: what happened after? He ate three bowls and a whole fish. Hungry animals eat a lot. So famished means very hungry. Now you tell me: which clue card goes with famished?",
    transfer: {
      setting: "at snack time",
      prompt: "At snack time your teacher says, 'These crackers are crunchy, listen,' and bites one with a loud crack. You have never heard crunchy before. What does crunchy probably mean?",
      choices: ["Soft and squishy like a banana", "Makes a cracking sound when you bite it", "Too hot to eat"],
      correct: 1,
    },
    show: {
      prompt: "Listen: 'The baby bird was timid. It hid behind its mother and peeked out with one eye.' What does timid mean, and point to the clue card that helped.",
      choices: ["Timid means shy and a little scared; the clue is that it hid behind its mother", "Timid means strong; the clue is that it is a bird", "Timid means noisy; the clue is the one eye"],
      correct: 0,
      rubric: {
        what: "uses a taught clue strategy to tell a likely meaning for a new story word and shows which clue helped",
        notYet: "Shrugs or repeats the new word without pointing to a picture or to what happened in the sentence.",
        partly: "Gives a likely meaning after the adult rereads the sentence or points at the picture, or gives the meaning but cannot show the clue.",
        yes: "Offers a likely meaning on their own and holds up or names the clue (picture or how the word was used) that helped.",
      },
    },
  },
  "ccss.ela.k.l.4a": {
    materials: "picture pairs for bat, ring, duck and trunk, and a foam bat to swing",
    teach:
      "Some words have two jobs. Bat can be a little animal that flies at night, and bat can be the stick we swing to hit a ball. Watch: when I say 'the bat hangs upside down in the cave,' I pick the picture of the furry animal. When I say 'swing the bat and hit the ball,' I pick the picture of the baseball bat and I swing my arms. The words around it tell me which bat. Listen to the whole sentence, then pick the picture that fits.",
    guided: {
      prompt: "Listen: 'Grandma's phone began to ring, so she ran to answer it.' Which picture shows this kind of ring?",
      choices: ["A sparkly ring on a finger", "A phone making a sound", "A circle drawn on paper"],
      correct: 1,
      hint: "Grandma ran to answer it. Do you answer a finger ring or a phone?",
    },
    practice: {
      prompt: "Listen: 'Duck! The ball is coming toward your head!' Show what duck means here. Which action fits?",
      choices: ["Flap your arms and say quack", "Bend down low so the ball goes over you", "Jump up high"],
      correct: 1,
    },
    sort: {
      prompt: "Match each sentence to the picture that shows what the word means there.",
      pairs: [
        ["The elephant lifted its trunk to spray water", "An elephant's long nose"],
        ["Dad put the suitcase in the trunk of the car", "The back of a car"],
        ["A bat hung upside down in the cave", "A furry flying animal"],
        ["She swung the bat at the ball", "A baseball bat"],
      ],
    },
    check: {
      prompt: "Listen: 'We sat on the bank of the river and dipped our toes in the water.' Which picture shows this kind of bank?",
      choices: ["A building where people keep money", "A piggy bank", "The grassy edge of a river"],
      correct: 2,
    },
    reteach:
      "Let's use our bodies for one word at a time. Say bat. Now be the animal bat: hang your arms down and flutter. Now be the baseball bat: hold the foam bat and swing. Two different bats! I will say a sentence, and you show me which bat with your body. 'The bat flew out at night.' Flutter! 'Hit the ball with the bat.' Swing! Now try duck: first waddle and quack, then bend down low. When I say 'Duck, here comes the ball,' which duck do you do?",
    transfer: {
      setting: "in the garden",
      prompt: "In the garden your teacher says, 'Please water the plants.' You know water is the drink in your cup. What does water mean here?",
      choices: ["Drink from the hose", "Pour water on the plants so they can grow", "Splash in a puddle"],
      correct: 1,
    },
    show: {
      prompt: "Listen to two sentences. 'I wave my hand to say hello.' 'A big wave splashed on the sand.' Tap the picture that matches the second sentence.",
      choices: ["A hand waving goodbye", "A curl of ocean water rolling onto the beach", "A flag waving in the wind"],
      correct: 1,
      rubric: {
        what: "shows the new meaning of a familiar two-meaning word by picking the matching picture or acting it out",
        notYet: "Picks or acts out the same meaning every time no matter what the sentence says.",
        partly: "Picks the right picture after the adult repeats the sentence slowly or points to the clue words.",
        yes: "Listens to the sentence and picks or acts out the fitting meaning for both uses of the word without prompting.",
      },
    },
  },
  "ccss.ela.k.l.4b": {
    materials: "action picture pairs for jump and jumped, one-and-many cards for cat and cats, and un- and -less picture cards",
    teach:
      "Little word pieces can change what a word means. Jump is happening right now; add -ed and jumped means it already happened. One cat; add -s and cats means more than one. Un- on the front means do the opposite: tie your shoe, then untie it and the laces come apart. -Less on the end means without: a tree with no leaves is leafless. When I hear a word piece, I ask: does it mean already happened, more than one, the opposite, or without?",
    guided: {
      prompt: "Listen to these two words: hop, hopped. Which picture goes with hopped?",
      choices: ["A frog in the middle of a hop right now", "A frog that already finished hopping and is sitting down", "Two frogs side by side"],
      correct: 1,
      hint: "The -ed at the end tells us it already happened.",
    },
    practice: {
      prompt: "Listen: Maya had one sock. Then she had socks. What changed when we added the -s sound?",
      choices: ["There is more than one sock now", "The sock became bigger", "The sock is gone"],
      correct: 0,
    },
    sort: {
      prompt: "Match each word to the picture that shows what the piece on the front or end does.",
      pairs: [
        ["Unzip", "Opening the coat zipper"],
        ["Zip", "Closing the coat zipper"],
        ["Sleeveless shirt", "A shirt without sleeves"],
        ["Toothless grin", "A smile without teeth"],
      ],
    },
    check: {
      prompt: "Listen: pack, unpack. Which picture shows unpack?",
      choices: ["Putting toys into the bag", "Taking toys out of the bag", "Carrying the bag"],
      correct: 1,
    },
    reteach:
      "Let's feel the word pieces with our hands. Hold up one finger and say cat. Now add a sound: cats. Hold up more fingers, because -s means more than one. Now jump in place, and say jump. Sit down and say jumped, because -ed means it is finished. Now pretend to tie a shoe: tie. Pull it apart: untie, because un- means the opposite. Last one: pat your head wearing a hat, then take it off and say hatless, because -less means without. Now you show me jumped.",
    transfer: {
      setting: "in the dress-up corner",
      prompt: "In the dress-up corner your friend says, 'Oh no, I am buttonless!' Which costume is your friend wearing?",
      choices: ["A coat with no buttons at all", "A coat with shiny gold buttons", "A coat with a zipper and buttons"],
      correct: 0,
    },
    show: {
      prompt: "Listen to three words and their pictures: lock, unlock, locks. Tap the picture that shows unlock.",
      choices: ["A key turning so the door opens", "Three closed locks on three doors", "One closed lock"],
      correct: 0,
      rubric: {
        what: "tells or selects how a taught ending or beginning (-ed, -s, un-, -less) changes a known word's meaning",
        notYet: "Picks the picture for the base word (jump, cat, zip) each time, without responding to the added piece.",
        partly: "Picks the changed meaning for one piece, such as -s, but needs the adult to say what un- or -ed means for the others.",
        yes: "Picks or tells the changed meaning for -ed, -s, un- and -less words without the adult explaining the piece.",
      },
    },
  },
  "ccss.ela.k.l.5": {
    materials: "the feelings and sizes word cards, a toy mouse, a toy elephant and two mystery bags",
    teach:
      "Words can be friends. Some words are close cousins, like big and huge, or happy and excited. Some words are opposites, like loud and quiet. Today we play a word game together. I hold up the toy mouse and the toy elephant. Both are animals, but one is small and one is huge. I say 'The elephant is huge,' because huge means bigger than big. When two words are close, we think about which one fits better, and we say why. The mouse is small; the elephant is huge.",
    guided: {
      prompt: "Here are two word cards: warm and hot. The soup just came off the stove and it is steaming. Which word fits the soup better?",
      choices: ["Warm, because it is a little bit heated", "Hot, because it is steaming and could burn", "Cold, because soup is always cold"],
      correct: 1,
      hint: "Steam means it could burn your tongue. Is that just warm, or more than warm?",
    },
    practice: {
      prompt: "We are sorting word cards into friends and opposites. I say push and pull. Are push and pull friends with the same meaning, or opposites?",
      choices: ["Opposites, because one moves things away and one brings them closer", "Friends, because both mean the same thing", "Neither, they have nothing to do with each other"],
      correct: 0,
    },
    sort: {
      prompt: "Match each pair of words to how they connect.",
      pairs: [
        ["Big and huge", "Close in meaning"],
        ["Up and down", "Opposites"],
        ["Happy and glad", "Close in meaning"],
        ["Wet and dry", "Opposites"],
      ],
    },
    check: {
      prompt: "Two word cards: glad and thrilled. Ava just got a puppy for her birthday and is jumping and squealing. Which word fits Ava better, and why?",
      choices: ["Glad, because she is a little bit pleased", "Thrilled, because she is so excited she cannot stand still", "Tired, because birthdays are long"],
      correct: 1,
    },
    reteach:
      "Let's act the words so we feel the difference. Stand up and act happy: a smile. Now act thrilled: jump, squeal, wave your arms. Thrilled is bigger than happy. Sit down. Now the sizes. Make your hands show small, like the mouse. Now show huge, stretch your arms as wide as you can, like the elephant. Huge is bigger than big. When we have two cousin words, we ask which one is bigger, and we pick the one that matches the thing. Now you: show me the hands for a huge whale.",
    transfer: {
      setting: "at the library",
      prompt: "At the library a sign shows a finger over lips. Two word cards: talk and whisper. Which word fits what we should do in the library, and why?",
      choices: ["Talk, because we need to be heard", "Whisper, because the library needs to stay quiet", "Shout, because it is a big room"],
      correct: 1,
    },
    show: {
      prompt: "We play the word game one more time. I say two words: tiny and little. Then I say two more: fast and slow. Which pair is opposites, and then which word, tiny or little, fits a ladybug best?",
      choices: ["Fast and slow are opposites; tiny fits the ladybug because it is very, very small", "Tiny and little are opposites; fast fits the ladybug", "Fast and slow are friends; little fits because the ladybug is huge"],
      correct: 0,
      rubric: {
        what: "takes part in a guided word activity, shows a relationship between two words, and picks the better-fitting word with a reason",
        notYet: "Joins the game but names words at random, with no sign of noticing that two words are close or opposite.",
        partly: "Shows the relationship (opposites or close cousins) with adult modeling, or picks the better word but cannot say why.",
        yes: "Shows the relationship and picks the better-fitting word with a short reason on their own.",
      },
    },
  },
  "ccss.ela.k.l.5a": {
    materials: "twelve picture cards (apple, banana, carrot, dog, cow, fish, sock, hat, mitten, circle, triangle, square) and three sorting hoops",
    teach:
      "Things that belong together go in the same group. Look at these picture cards. Here is an apple, a banana and a carrot. We can eat all of them, so they are foods, and I put them in the red hoop. Here is a dog, a cow and a fish. They are all animals, so they go in the blue hoop. A sock, a hat and a mitten are all things we wear: clothes, in the yellow hoop. When a new card comes, I ask, 'Is it a food, an animal, or clothes?' and I set it in that hoop and say the group's name.",
    guided: {
      prompt: "Two hoops are out: foods and animals. Here is a card with a slice of pizza. Which hoop does the pizza card belong in?",
      choices: ["The foods hoop", "The animals hoop", "It does not go in either hoop"],
      correct: 0,
      hint: "Can you eat it? Then it is a food.",
    },
    practice: {
      prompt: "The hoops are animals, clothes and foods. Here is a card with a striped scarf. Where does the scarf go, and what is that group called?",
      choices: ["Animals, because it is soft", "Clothes, because we wear it around our neck", "Foods, because it is striped like a candy"],
      correct: 1,
    },
    sort: {
      prompt: "Match each picture card to the group it belongs with.",
      pairs: [
        ["A red strawberry", "Foods"],
        ["A green frog", "Animals"],
        ["Rain boots", "Clothes"],
        ["A yellow triangle", "Shapes"],
      ],
    },
    check: {
      prompt: "Now the hoops are shapes, animals and foods. A card shows a blue circle. Which hoop is right for the circle?",
      choices: ["Animals", "Foods", "Shapes"],
      correct: 2,
    },
    reteach:
      "Let's sort with just two groups and real things. Here is a basket of toys. I pick up a toy cow. Does it make a sound and move like a living thing? Yes, so it is an animal, and I put it in this hoop. I pick up a toy apple. Can we eat a real one? Yes, so it is a food, and it goes in the other hoop. Now you pick one thing from the basket. Hold it up. Is it an animal or a food? Put it in the hoop and say the group name out loud.",
    transfer: {
      setting: "in the kitchen corner",
      prompt: "In the kitchen corner you are sorting the play dishes and play food into two groups. You pick up a toy spoon. Which group does it belong with?",
      choices: ["Things we eat", "Things we eat with", "Things we wear"],
      correct: 1,
    },
    show: {
      prompt: "Here are three hoops: foods, animals and clothes, with a few cards already in each. I hand you a card with a brown horse. Put it in the right hoop and tell me the group's name.",
      choices: ["Animals", "Foods", "Clothes"],
      correct: 0,
      rubric: {
        what: "sorts picture cards into two or three named categories and places a new item in the right group while naming it",
        notYet: "Places cards in hoops by color or at random, and does not name a group.",
        partly: "Sorts the cards correctly but names the group only after the adult asks 'What are these all?', or sorts after the adult names the group.",
        yes: "Sorts the mixed cards, places the new card in the correct hoop, and names or signs the group without help.",
      },
    },
  },
  "ccss.ela.k.l.5b": {
    materials: "opposite picture pairs: hot and cold, big and little, up and down, open and closed, wet and dry, and a stop-and-go sign",
    teach:
      "An opposite is the word on the other end. Hot and cold are opposites: the steaming soup is hot, the ice pop is cold. Big and little: the elephant is big, the mouse is little. Up and down: the balloon goes up, the ball rolls down. When I hear a word, I ask, 'What is the very other way?' If the door is open, the other way is closed. Then I find the picture card that shows the other way and lay it next to the first one, making a pair.",
    guided: {
      prompt: "Here is a picture of a puppy that just climbed out of the bath, dripping wet. Which card is its opposite?",
      choices: ["A puppy curled up in a fluffy dry towel", "A puppy splashing in a pool", "A puppy drinking water"],
      correct: 0,
      hint: "Wet means dripping. What is the very other way from wet?",
    },
    practice: {
      prompt: "I say the word stop. The crossing guard holds up a hand and the cars wait. What is the opposite of stop?",
      choices: ["Wait", "Go, like a green light", "Slow"],
      correct: 1,
    },
    sort: {
      prompt: "Match each picture card to its opposite.",
      pairs: [
        ["A full cup of milk", "An empty cup"],
        ["A tall giraffe", "A short duck"],
        ["A girl pushing a wagon", "A girl pulling a wagon"],
        ["A happy face", "A sad face"],
      ],
    },
    check: {
      prompt: "Listen: the kite flies high in the sky. What word is the opposite of high?",
      choices: ["Far", "Low", "Fast"],
      correct: 1,
    },
    reteach:
      "Let's find opposites with our bodies first, then with cards. Stand up tall. Now crouch down small. Tall and small! Stretch up high. Now touch the floor, low. High and low! Open your hands wide. Now close them into fists. Open and closed! Now I show you a card: a snowman shivering in the cold. Think with your body: what is the other way from cold? Shiver, then pretend to warm your hands by a fire. Find the hot card and put it next to the snowman.",
    transfer: {
      setting: "on the playground",
      prompt: "On the playground you are at the top of the slide. Your friend asks, 'What is the opposite of going up the ladder?' What do you say?",
      choices: ["Going down the slide", "Running fast", "Sitting still"],
      correct: 0,
    },
    show: {
      prompt: "Here are six picture cards face up: day, night, a fast turtle on a skateboard, a slow snail, a loud drum, a quiet library. Pair each with its opposite. Which card is the partner for the loud drum?",
      choices: ["The day picture", "The quiet library", "The slow snail"],
      correct: 1,
      rubric: {
        what: "says, signs or selects the opposite of a common verb or adjective and pairs opposite picture cards",
        notYet: "Pairs cards that look alike or are the same color rather than cards that show the other way.",
        partly: "Pairs some opposites, such as hot and cold, but needs the adult to act out or say the first word for others.",
        yes: "Pairs all the opposite cards and gives the opposite of a spoken word like stop or big without prompting.",
      },
    },
  },
  "ccss.ela.k.l.5c": {
    materials: "the describing-word cards soft, shiny, round and loud, and a tray for collecting classroom objects",
    teach:
      "Words live all around our room. The card says soft. Soft means gentle to touch, like a kitten's fur. Let's find soft in real life. I walk to the reading corner: the pillow is soft, so it goes on the tray. The teddy bear is soft, too. The wooden block is hard, not soft, so it stays. Then I think about outside: where else is soft? A fluffy cloud, a pile of leaves. Pick a word, then look for the real things that fit it, here and in your day.",
    guided: {
      prompt: "The word card says shiny. Shiny things catch the light and sparkle. Which thing in our classroom is shiny?",
      choices: ["The metal spoon by the sink", "The brown cardboard box", "The cotton ball"],
      correct: 0,
      hint: "Look for something that sparkles when the light hits it.",
    },
    practice: {
      prompt: "The word is round. Round things are shaped like a circle or a ball. Where would you find round things at lunch?",
      choices: ["A square sandwich", "An orange and a round cookie", "A long carrot stick"],
      correct: 1,
    },
    sort: {
      prompt: "Match each describing word to a real thing in our day that fits it.",
      pairs: [
        ["Soft", "The pillow in the reading corner"],
        ["Loud", "The fire drill bell"],
        ["Fast", "The swing flying high on the playground"],
        ["Cold", "The ice cubes in the water jug"],
      ],
    },
    check: {
      prompt: "The word card says loud. Point to the place in our school where you hear loud things most.",
      choices: ["The gym when everyone is bouncing balls", "The library during quiet reading", "The hallway when it is empty"],
      correct: 0,
    },
    reteach:
      "Let's go on a word walk with one word only: soft. First feel it: here is a cotton ball. Squeeze it. That is soft. Now hold the wooden block. That is hard, not soft. Stand up and walk with me. Touch the rug. Soft or hard? Soft, so it goes on our tray. Touch the table. Hard, so it stays. Touch the stuffed bunny. Soft! On the tray. Now you find one more soft thing in the room and bring it to the tray.",
    transfer: {
      setting: "on the way home",
      prompt: "On the way home, your grown-up says the word fast. Which things that you pass on the way home are fast?",
      choices: ["A parked bicycle leaning on a fence", "Cars zooming by on the busy road", "A mailbox by the door"],
      correct: 1,
    },
    show: {
      prompt: "I hold up the word card bumpy. Bumpy means not smooth, with lumps you can feel. Find one bumpy thing in our room and put it on the tray. Which of these would be right?",
      choices: ["The smooth window glass", "The building-brick base plate with all the little bumps", "The flat piece of paper"],
      correct: 1,
      rubric: {
        what: "finds or points to real objects or places that fit a given describing word, in the classroom and in daily life",
        notYet: "Points at any nearby object when the word is said, with no feeling or looking for the feature.",
        partly: "Finds one fitting object after the adult models touching or looking, or names where the word shows up only with a choice offered.",
        yes: "Finds fitting real objects for the word and names a place in daily life where that word shows up, without modeling.",
      },
    },
  },
  "ccss.ela.k.l.5d": {
    materials: "a toy figure and the verb picture cards walk and march, tiptoe and stomp, sip and gulp, toss and throw",
    teach:
      "Some action words are almost the same but not quite. Walk and march are both ways to move your feet. Watch me walk: easy steps, arms loose. Now watch me march: knees up high, arms swinging, like a parade. Both move forward, but march is bigger and stronger. When I hear two close action words, I act them both out so the difference shows, or I make my toy figure do them. Then I find the picture that fits each one.",
    guided: {
      prompt: "Two cards: tiptoe and stomp. Make the toy figure show stomp. Which way should the toy move?",
      choices: ["Quietly on the very tips of its toes", "Feet slamming down hard so the floor shakes", "Spinning in a circle"],
      correct: 1,
      hint: "Stomping is loud and heavy. Which way would wake a sleeping baby?",
    },
    practice: {
      prompt: "Listen to two words: sip and gulp. The runner is so thirsty that she drinks the whole bottle in big swallows. Which word fits her?",
      choices: ["Gulp", "Sip", "Nibble"],
      correct: 0,
    },
    sort: {
      prompt: "Match each action word to the picture that fits it best.",
      pairs: [
        ["Tiptoe", "Sneaking past the sleeping dog on your toes"],
        ["Stomp", "Slamming feet down in a puddle"],
        ["Toss", "Gently flipping a bean bag into a basket"],
        ["Throw", "Hurling a ball far across the field"],
      ],
    },
    check: {
      prompt: "Two close words: toss and throw. Which picture shows throw, not toss?",
      choices: ["A girl flicking a coin a little way into a fountain", "A boy pitching the ball hard to the far end of the yard", "A boy holding a ball still"],
      correct: 1,
    },
    reteach:
      "Let's do just two words with our own feet, slowly. Walk across the rug with me. Easy steps. That is walk. Now stop. Lift your knee way up, swing your arm, step. Lift, swing, step. That is march, like a parade. Feel the difference? March is bigger. Now I say one and you do it: walk. Now march. Now hold the toy figure and make its legs do march. Last, pick the card that shows march: the one with the knees up high.",
    transfer: {
      setting: "in the lunch line",
      prompt: "In the lunch line the teacher says, 'Please do not shove, just nudge your tray forward.' Shove and nudge are close. Which shows nudge?",
      choices: ["Giving the tray a hard push that bumps the next person", "Giving the tray a tiny gentle push", "Lifting the tray over your head"],
      correct: 1,
    },
    show: {
      prompt: "Here are two cards: hop and leap. Act out both so I can see the difference, then tap the picture that shows leap.",
      choices: ["A small bounce on one foot", "A big jump far over the puddle", "Standing still on both feet"],
      correct: 1,
      rubric: {
        what: "acts out, or directs a figure to act out, two similar verbs so the difference shows and matches each to its best picture",
        notYet: "Acts out both words the same way, or picks the same picture for each.",
        partly: "Shows the difference after the adult demonstrates one of the two verbs, or matches one word correctly and guesses the other.",
        yes: "Acts out both verbs with a clear difference and matches each to its picture without a demonstration.",
      },
    },
  },
  "ccss.ela.k.l.6": {
    materials: "the picture book about the bear's winter den, the new-word cards cozy and nibble, and a puppet",
    teach:
      "When we meet a new word in a book, we get to keep it and use it. In our bear story, the bear's den was cozy: warm, snug and comfortable. Now the word is ours. At circle time I can say, 'My blanket is cozy.' When I pretend with the puppet, the puppet can say, 'This little cave is so cozy.' Using a new word in our own sentences helps it stick. Today we practice saying our new word in new sentences about our own lives.",
    guided: {
      prompt: "Our new word is cozy. Which sentence uses cozy the right way?",
      choices: ["I felt cozy wrapped in my blanket by the heater", "The cozy ran across the playground", "I ate a cozy for lunch"],
      correct: 0,
      hint: "Cozy tells how something feels: warm and snug.",
    },
    practice: {
      prompt: "In the story the mouse nibbled the cheese: tiny little bites. Which sentence uses nibble the right way?",
      choices: ["I nibbled to school on the bus", "The nibble was very tall", "I nibbled my carrot stick with tiny bites"],
      correct: 2,
    },
    sort: {
      prompt: "Match each new word from our books to the sentence where it fits.",
      pairs: [
        ["Cozy", "The kitten curled up in the warm, snug basket"],
        ["Nibble", "The rabbit took tiny bites of the lettuce"],
        ["Enormous", "The whale was bigger than the boat"],
        ["Gloomy", "The sky was dark and gray all day"],
      ],
    },
    check: {
      prompt: "After we read the bear story, I ask, 'What was the den like?' Which answer uses a word from the story?",
      choices: ["It was nice", "It was cozy and warm for the bear's long sleep", "It was there"],
      correct: 1,
    },
    reteach:
      "Let's use one word, lots of times, in a game. The word is cozy. I say a sentence first: 'My socks feel cozy.' Now the puppet says one: 'My nest is cozy.' Now your turn: say cozy about something at your house. Your bed? Your pajamas? Say the whole sentence: 'My ... is cozy.' Good. Now say it to the puppet. Now sign it or press it on your device. Every time you say it, the word gets stuck in your head like glue. One more: what is cozy at school?",
    transfer: {
      setting: "at the block center",
      prompt: "At the block center you are building a house for the toy bear. Your friend asks what you are building. Which answer uses our new word from the bear book?",
      choices: ["A big house", "A cozy den where the bear can sleep all winter", "A thing for the bear"],
      correct: 1,
    },
    show: {
      prompt: "We just read about the gloomy, rainy day in the picture book. Tell me about the weather in the story using a word from the book. Which answer does that?",
      choices: ["It was bad", "It was gloomy, with dark clouds all day", "It was outside"],
      correct: 1,
      rubric: {
        what: "uses a recently taught word correctly in a sentence, sign or device message and responds to a text using a word learned from it",
        notYet: "Answers with general words like nice, bad or thing, and does not use the taught word even when the card is shown.",
        partly: "Uses the new word correctly after the adult says the word first or points to the word card.",
        yes: "Uses the new word correctly in their own sentence, sign or device message about play or the story without being reminded.",
      },
    },
  },
  "ccss.ela.k.rf.1": {
    materials: "a familiar picture book with one or two lines of text on each page, and a pointer finger puppet",
    teach:
      "A book works a certain way. First I hold it so the picture is right side up and the title is on the front cover. I open the front cover to the first page, where the story starts. On the page, the words begin in the top left corner. I put my pointer finger under the first word and move it to the right, word by word. At the end of the line, I sweep down to the start of the next line. When the page is done, I turn one page from right to left and keep going until the back cover.",
    guided: {
      prompt: "I hand you the book with the pictures upside down. What do you do before we start reading?",
      choices: ["Open it right away from the middle", "Turn it so the pictures and title are right side up, with the front cover facing you", "Flip to the back cover"],
      correct: 1,
      hint: "Look at the dog on the cover. Should his feet be on the ground or in the sky?",
    },
    practice: {
      prompt: "This page has two lines of words and a big picture of a boat. Where do I put my finger to begin reading this page?",
      choices: ["Under the first word at the top left", "On the boat in the picture", "At the end of the bottom line"],
      correct: 0,
    },
    sort: {
      prompt: "Match what a reader does to where it happens in the book.",
      pairs: [
        ["Find where the story begins", "The first page after the front cover"],
        ["Start reading on a page", "The top left word"],
        ["Finish a line of words", "Sweep down to the next line on the left"],
        ["Finish a page", "Turn one page toward the back"],
      ],
    },
    check: {
      prompt: "My finger is under the last word on the first line. There is one more line of words under it. Where does my finger go next?",
      choices: ["Back to the first word of the same line", "Down and all the way to the left, to the first word of the next line", "To the next page"],
      correct: 1,
    },
    reteach:
      "Let's do it with our hands, one move at a time. Hold the book. Is the dog's head at the top? Good, it is right side up. Put your thumb on the front cover and open it. Here is the first page. Put the finger puppet on the very first word, up here in the corner. Slide it along to the right as I read each word. Stop at the end. Now hop down and go back to the left edge for the next line. All done with the page? Grab the corner on the right and turn one page. You do the next page: show me where the puppet starts.",
    transfer: {
      setting: "at the library table",
      prompt: "At the library table you pick a brand-new book you have never seen. It has a cat on the cover and words on every page. Which shows you starting to read it the right way?",
      choices: ["Cover right side up, open to the first page, finger under the top left word", "Open to the last page and point to the picture", "Hold it sideways and turn pages from the back"],
      correct: 0,
    },
    show: {
      prompt: "Here is our book. Show me how to get ready and read the first two pages with your finger. Which set of moves is right?",
      choices: ["Right side up, open to page one, finger left to right on each line, sweep down, turn the page toward the back", "Upside down, start on the bottom line, turn pages toward the front", "Open anywhere, point to pictures only"],
      correct: 0,
      rubric: {
        what: "holds the book right side up, opens to the beginning, and tracks left to right, top to bottom, page by page",
        notYet: "Holds the book any way up, opens to a random page, and points to pictures rather than words.",
        partly: "Holds the book correctly and finds the first page, but tracks right to left or skips the sweep to the next line until the adult guides their finger.",
        yes: "Orients the book, opens to the start, tracks each word left to right, sweeps to the next line and turns pages front to back with no guiding.",
      },
    },
  },
  "ccss.ela.k.rf.1b": {
    materials: "the big-book page that says 'I see the red bus', a word-framing window card, and letter tiles",
    teach:
      "Every word we say has its own group of letters on the page. Look at this line: 'I see the red bus.' When I say bus, I slide my framing window over the printed word bus: three letters, b, u, s, right at the end of the line. When I say see, I frame the second word, s, e, e. Each spoken word has its own printed word. I can also build a word with tiles: I look at bus on the page and set out b, then u, then s, in the same order. Then I lay the tiles under the page and check that they match, letter by letter.",
    guided: {
      prompt: "I read the line with my finger: I ... see ... the ... red ... bus. Now I say bus again. Which printed word do you frame with the window?",
      choices: ["The first word on the line, I", "The last word on the line, right before the dot", "The middle word, the"],
      correct: 1,
      hint: "Which word did my finger touch when I said bus?",
    },
    practice: {
      prompt: "Here is the word cat on the page: c, a, t. Which tiles, in which order, build the same word?",
      choices: ["t, a, c", "c, a, t", "a, c, t"],
      correct: 1,
    },
    sort: {
      prompt: "Match each spoken word to how its letters look on the page.",
      pairs: [
        ["Bus", "The three letters b, u, s"],
        ["See", "The three letters s, e, e"],
        ["Red", "The three letters r, e, d"],
        ["The word I", "Just one tall letter by itself"],
      ],
    },
    check: {
      prompt: "I point to the line 'I see the red bus' and read it word by word. Then I ask: which printed word says red?",
      choices: ["The one with the letters r, e, d, right before bus", "The one with the letters s, e, e", "The one tall letter at the start"],
      correct: 0,
    },
    reteach:
      "Let's match one word at a time with tiles under the page. Put your finger on the word bus. First letter: b. Find the b tile and put it under the b on the page. Next letter: u. Find the u tile, set it under the u. Last letter: s. Set it under the s. Look: tiles on the bottom, page on top, b, u, s and b, u, s. Same letters, same order, so the tiles say bus too. Now say bus and touch the tiles. You try: build see with the tiles under the page.",
    transfer: {
      setting: "at the cubby labels",
      prompt: "At the cubbies you see your friend Sam's name label. I say Sam. Which set of tiles builds Sam in the same order as the label?",
      choices: ["m, a, S", "S, a, m", "a, S, m"],
      correct: 1,
    },
    show: {
      prompt: "Here is the line 'I see the red bus.' I say one word out loud: see. Frame it with the window, then build it with tiles. Which word do you frame?",
      choices: ["The second word, s, e, e", "The fourth word, r, e, d", "The last word, b, u, s"],
      correct: 0,
      rubric: {
        what: "frames the printed word an adult says and builds a familiar word with letter tiles in the printed order",
        notYet: "Frames a random word or the picture when the word is said, and sets out tiles in any order.",
        partly: "Frames the correct word when the adult rereads with finger pointing, or builds the tiles correctly only with the adult naming each next letter.",
        yes: "Frames the spoken word and builds it with tiles in the same order as the print, checking the match without help.",
      },
    },
  },
  "ccss.ela.k.rf.1c": {
    materials: "a sentence strip that says 'We like red apples', four counters, and a popsicle-stick spacer",
    teach:
      "Words on a page do not touch. There is a space between each word, like a little gap between stepping stones. Look at this strip: 'We like red apples.' I put a counter under the first group of letters, We. Then I see a space, so the next word starts: like, counter. Space, red, counter. Space, apples, counter. Four counters, so four words. The spaces tell me where one word stops and the next begins. If the letters are stuck together with no gap, they are all one word.",
    guided: {
      prompt: "Here is a strip that says 'I can hop.' Put a counter under each word. How many counters did you need?",
      choices: ["Two counters", "Three counters", "Five counters"],
      correct: 1,
      hint: "Count the gaps: each space means a new word starts.",
    },
    practice: {
      prompt: "This strip says 'The dog ran home.' Where does the second word start?",
      choices: ["Right after the first space", "Right at the start of the strip", "After the dot at the very end"],
      correct: 0,
    },
    sort: {
      prompt: "Match each sentence strip to how many words it has.",
      pairs: [
        ["Go!", "One word"],
        ["I run.", "Two words"],
        ["We like apples.", "Three words"],
        ["My cat is soft.", "Four words"],
      ],
    },
    check: {
      prompt: "Here is a strip: 'Birds can fly high.' Put a counter under each word. How many words are on the strip?",
      choices: ["Three words", "Four words", "Six words"],
      correct: 1,
    },
    reteach:
      "Let's use the stick to find the spaces. Here is the strip 'We like red apples.' Lay the popsicle stick down in the first gap you see after the letters W and e. The stick fits! That means We is one word. Slide the stick to the next gap, after like. It fits again, so like is a word. Keep going: red, then apples. Every place the stick fits is a space, and every chunk of letters between the spaces is one word. Now you put a counter under each chunk and count them with me: one, two, three, four.",
    transfer: {
      setting: "on the lunch menu board",
      prompt: "On the lunch menu board it says 'Pizza and milk.' Put your finger on each word, using the spaces as breaks. How many words is that?",
      choices: ["Two words", "Three words", "Four words"],
      correct: 1,
    },
    show: {
      prompt: "Here is a new strip: 'I see a big frog.' Point to each word, using the spaces, and tell me how many words there are.",
      choices: ["Four words", "Five words", "Seven words"],
      correct: 1,
      rubric: {
        what: "points to or marks each separate word in a printed line using the spaces, and tells how many words a short sentence has",
        notYet: "Marks every letter, or marks the whole line as one word, and gives a count that does not match.",
        partly: "Marks words correctly once the adult points to the first space, or marks them but needs help counting the counters.",
        yes: "Marks each word using the spaces and gives the correct count without the adult pointing out a space.",
      },
    },
  },
  "ccss.ela.k.rf.1d": {
    materials: "a full set of uppercase and lowercase letter cards, shuffled, and a matching mat",
    teach:
      "Every letter has a name, and every letter has two looks: a big uppercase and a small lowercase. Here is big M and here is little m. Both are named M. The letters are shuffled up, not in alphabet order, so I cannot sing to find them. I look at the shape. Big B has two bumps; little b has one stick and one round belly. When someone says a letter name, I find its card, big or small. And I can match partners: big G goes with little g, big R with little r.",
    guided: {
      prompt: "Here are three letter cards: capital D, capital P and capital B. I say the name: tap capital B.",
      choices: ["Letter card D, one big bump facing right", "Letter card P, one bump at the top", "Letter card B, two bumps on the right"],
      correct: 2,
      hint: "B has two round bumps, one on top of the other.",
    },
    practice: {
      prompt: "Three lowercase cards: g, q and j. Tap the lowercase g.",
      choices: ["Letter card g, round belly with a tail that curls left", "Letter card q, round belly with a straight tail", "Letter card j, a stick with a dot and a hook"],
      correct: 0,
    },
    sort: {
      prompt: "Match each uppercase letter to its lowercase partner.",
      pairs: [
        ["Uppercase R", "Lowercase r"],
        ["Uppercase E", "Lowercase e"],
        ["Uppercase H", "Lowercase h"],
        ["Uppercase K", "Lowercase k"],
      ],
    },
    check: {
      prompt: "Three cards out of order: capital W, lowercase n and lowercase u. Tap lowercase n.",
      choices: ["Letter card W, with pointy zigzags", "Letter card n, a short stick with one hump", "Letter card u, a cup shape"],
      correct: 1,
    },
    reteach:
      "Let's take just four letters so it is easy to look. Uppercase T, lowercase t, uppercase F, lowercase f. Trace big T with your finger: a line across the top and a line down. Little t: a line down with a short line across, lower. Same name, T. Put them together as partners. Now big F: a line down, two lines sticking out to the right. Little f: a hook at the top and a short line across. Partners! I mix the four cards. I say T. Find big T and little t. Now you try: find both F cards.",
    transfer: {
      setting: "on the alphabet rug",
      prompt: "On the alphabet rug the letters are all jumbled. I call out, 'Jump to lowercase y!' Which square do you jump on?",
      choices: ["The square with a v-shape that has a tail hanging down", "The square with a stick and a dot on top", "The square with a zigzag line"],
      correct: 0,
    },
    show: {
      prompt: "I spread out ten shuffled cards, big and small. I say three names one at a time: capital Q, lowercase a, capital N. Then I ask you to match three big letters to their small partners. Which card is capital Q?",
      choices: ["A circle with a little tail at the bottom", "A circle with no tail", "A circle with a tail that reaches up"],
      correct: 0,
      rubric: {
        what: "names or selects requested uppercase and lowercase letters shown out of order and matches uppercase letters to their lowercase partners",
        notYet: "Picks letter cards at random or only finds letters by singing the alphabet from the start.",
        partly: "Finds most requested letters but mixes up a few look-alikes such as b and d, or matches partners only after the adult says the letter name aloud.",
        yes: "Finds any requested letter, big or small, from a shuffled set and pairs uppercase with lowercase across the alphabet without help.",
      },
    },
  },
  "ccss.ela.k.rf.2a": {
    materials: "rhyming picture cards: cat, hat, dog, log, sun, bun, cake, snake, and a toy frog",
    teach:
      "Words rhyme when their endings sound the same. Listen: cat, hat. Cat, hat. The ending, at, matches. They rhyme! Now listen: cat, dog. The endings do not match, so no rhyme. When I hear three words, I say them slowly and listen to the ends: dog, log, sun. Dog and log both end with og, so those two rhyme. I can make a rhyme too. Someone says cake; I think of a word with the same ending: snake. Cake, snake, rhyme!",
    guided: {
      prompt: "Listen to three words: moon, spoon, car. Tap the pictures of the two that rhyme.",
      choices: ["Moon and spoon", "Moon and car", "Spoon and car"],
      correct: 0,
      hint: "Say each word slowly and listen to the very end. Which two end with oon?",
    },
    practice: {
      prompt: "Listen: bug, pig, rug. Which two words rhyme?",
      choices: ["Bug and pig", "Pig and rug", "Bug and rug"],
      correct: 2,
    },
    sort: {
      prompt: "Match each picture to a picture that rhymes with it.",
      pairs: [
        ["Cat", "Hat"],
        ["Dog", "Log"],
        ["Sun", "Bun"],
        ["Cake", "Snake"],
      ],
    },
    check: {
      prompt: "The toy frog says the word tree. Which word rhymes with tree?",
      choices: ["Bee", "Fish", "Tray"],
      correct: 0,
    },
    reteach:
      "Let's hear the rhyme with our mouths and hands. Say cat and clap once. Say hat and clap once. Now say the endings only: at, at. Same! Rub your hands together to show same. Now say cat, then dog: at, og. Different, so hands apart. Let's try a short list with the frog. I say pig and the frog says wig. Same ending? Yes, hands together. I say pig and the frog says cup. Hands apart. Now you: the frog says fish. Think of the ending, ish. Can you say a word that ends with ish, like dish or wish?",
    transfer: {
      setting: "at circle time",
      prompt: "At circle time we sing about Jack and Jill going up the hill. Which word from the song rhymes with Jill?",
      choices: ["Water", "Hill", "Pail"],
      correct: 1,
    },
    show: {
      prompt: "Listen to three words: bell, shell, boat. Tap the two pictures that rhyme. Then tell me one more word that rhymes with bell.",
      choices: ["Bell and shell, then a rhyme like well or fell", "Bell and boat, then the rhyme goat", "Shell and boat, then the rhyme coat"],
      correct: 0,
      rubric: {
        what: "picks the two rhyming words from a spoken set of three and offers a word that rhymes with a given word",
        notYet: "Picks two pictures that are the same kind of thing or that start with the same sound, and offers no rhyme or an unrelated word.",
        partly: "Picks the rhyming pair when the adult stretches the endings, or offers a rhyme only after the adult gives one example.",
        yes: "Picks the rhyming pair from three spoken words and offers a real or made-up rhyme on their own.",
      },
    },
  },
  "ccss.ela.k.rf.2b": {
    materials: "picture cards for table, banana, dog, butterfly, rabbit and cup, and a tap drum",
    teach:
      "Every word has beats, called syllables. I put my hand under my chin and say the word: ta-ble. My chin drops two times, so table has two beats. Clap it: ta, ble. Ba-na-na: three claps. Dog: just one clap. I can also put beats together. If I say the parts apart, rab ... bit, and then push them together, I hear the whole word: rabbit! I pick the rabbit picture. Beats apart, beats together.",
    guided: {
      prompt: "Listen and clap with me: but-ter-fly. How many claps did we do for butterfly?",
      choices: ["One clap", "Two claps", "Three claps"],
      correct: 2,
      hint: "Put your hand under your chin and say butterfly. Count how many times your chin drops.",
    },
    practice: {
      prompt: "Tap the drum once for each beat in the word pencil. How many taps is pencil?",
      choices: ["Two taps", "One tap", "Four taps"],
      correct: 0,
    },
    sort: {
      prompt: "Match each picture to the number of beats in its name.",
      pairs: [
        ["Cup", "One beat"],
        ["Rabbit", "Two beats"],
        ["Banana", "Three beats"],
        ["Dog", "One beat"],
      ],
    },
    check: {
      prompt: "I say a word in pieces: win ... dow. Push the pieces together. Which picture is the whole word?",
      choices: ["A door", "A window", "A wall"],
      correct: 1,
    },
    reteach:
      "Let's feel the beats before we count them. Put your hand flat under your chin. Say dog. Did your chin bump your hand? Once. Dog has one beat. Now say ta-ble slowly. Bump, bump. Two beats. Now stand up and stomp the beats instead: ba, na, na, three stomps. Now let's put beats together. I will say two pieces with a big gap: pen ... cil. Say them again a little closer: pen, cil. Now squish them: pencil! Your turn: I say ap ... ple. Squish it and point to its picture.",
    transfer: {
      setting: "at the snack table",
      prompt: "At the snack table we clap our friends' names. Clap the name Olivia. How many claps does Olivia get?",
      choices: ["Two claps", "Three claps", "Four claps"],
      correct: 2,
    },
    show: {
      prompt: "Clap or press your switch once for each beat in the word elephant and tell me how many. Then I say two pieces, pump ... kin: push them together and pick the picture.",
      choices: ["Three beats, and the word is pumpkin", "One beat, and the word is pump", "Two beats, and the word is kitten"],
      correct: 0,
      rubric: {
        what: "claps or taps once per syllable in a one-to-three-syllable word, tells how many, and joins separated syllables into the whole word",
        notYet: "Claps a steady rhythm that does not follow the word's beats, and repeats the separated pieces without joining them.",
        partly: "Claps the beats correctly with the adult clapping alongside, or joins the syllables only when the adult says them closer together.",
        yes: "Claps and counts the beats of one-, two- and three-beat words and joins separated syllables into the whole word on their own.",
      },
    },
  },
  "ccss.ela.k.rf.2c": {
    materials: "picture cards for sun, map, fish, bed and cake, and two colored blocks (a red start block and a blue rest block)",
    teach:
      "A short word has a start and a rest. Listen: sun. The start is /s/, and the rest is un. /s/ ... un ... sun. I hold the red block for the first sound and the blue block for the rest. Now I can push them together: when someone says /m/ ... ap, I slide the blocks together and say map. I pick the map picture. I can also take a word apart. Fish: the start is /f/, the rest is ish. /f/ ... ish. Start block, rest block, whole word.",
    guided: {
      prompt: "I say two pieces: /b/ ... ed. Slide the blocks together. Which picture shows the whole word?",
      choices: ["A bed", "A bus", "A bat"],
      correct: 0,
      hint: "Say the first sound and then the rest with no gap in between: /b/ed.",
    },
    practice: {
      prompt: "Listen to the word cake. What is the first sound, and what is the rest?",
      choices: ["/s/ ... ake", "/k/ ... ake", "/k/ ... ate"],
      correct: 1,
    },
    sort: {
      prompt: "Match each start and rest to the picture it makes.",
      pairs: [
        ["/s/ ... un", "Sun"],
        ["/m/ ... ap", "Map"],
        ["/f/ ... ish", "Fish"],
        ["/d/ ... uck", "Duck"],
      ],
    },
    check: {
      prompt: "Here are two pieces: /p/ ... ig. What word do they make when you push them together?",
      choices: ["Pin", "Big", "Pig"],
      correct: 2,
    },
    reteach:
      "Let's use the two blocks and our two hands. Hold the red block in your left hand. That is the start. Hold the blue block in your right hand. That is the rest. I say sun. Tap the red block and say just the first sound: /s/. Tap the blue block and say the rest: un. Now bring the blocks together with a click and say the whole word: sun. Again with map: red /m/, blue ap, click, map. Now you do one: here is the picture of a hat. Tap red for the start, tap blue for the rest.",
    transfer: {
      setting: "in the dinosaur book",
      prompt: "In the dinosaur book I say a name in two pieces: /r/ ... ex. Push them together. Which dinosaur is it?",
      choices: ["Rex", "Max", "Tex"],
      correct: 0,
    },
    show: {
      prompt: "First, push these together: /g/ ... oat, and pick the picture. Then take apart the word net into its first sound and the rest.",
      choices: ["Goat, then /n/ ... et", "Boat, then /n/ ... et", "Goat, then /g/ ... et"],
      correct: 0,
      rubric: {
        what: "joins a spoken onset and rime into the whole word and breaks a one-syllable word into its first sound and the chunk that follows",
        notYet: "Repeats the two pieces separately without joining them, and says the whole word again when asked for the first sound.",
        partly: "Joins the pieces when the adult says them closer together, or gives the first sound but not the rest.",
        yes: "Blends onset and rime into the word and splits a word into first sound and rest, tapping the blocks, without help.",
      },
    },
  },
  "ccss.ela.k.rf.2d": {
    materials: "picture cards for map, sun, dog, pig, net, cup and bat, three counters, and three sound boxes drawn on a mat",
    teach:
      "Short words are made of little sounds, one after another. Listen to map, stretched out: mmm-aaa-p. First sound /m/, I tap the first box. Middle sound /a/, second box. Last sound /p/, third box. Three sounds in map. I can listen for just one spot: the first sound of sun is /s/; the last sound of dog is /g/; the middle sound of pig is /i/. I can sort pictures too: pig and pan both start with /p/, so they go in the /p/ pile.",
    guided: {
      prompt: "Listen: net. Say it slowly with me: nnn-eee-t. What is the first sound in net?",
      choices: ["/t/", "/n/", "/e/"],
      correct: 1,
      hint: "Tap the first box and say just the very first sound you hear.",
    },
    practice: {
      prompt: "Listen to the word cup. What sound do you hear at the very end of cup?",
      choices: ["/k/", "/u/", "/p/"],
      correct: 2,
    },
    sort: {
      prompt: "Match each picture to the sound you hear at the start of its name.",
      pairs: [
        ["Bat", "Starts with /b/"],
        ["Bug", "Starts with /b/"],
        ["Sock", "Starts with /s/"],
        ["Dog", "Starts with /d/"],
      ],
    },
    check: {
      prompt: "Listen: hot. Stretch it: hhh-ooo-t. What is the middle sound in hot?",
      choices: ["/o/", "/h/", "/t/"],
      correct: 0,
    },
    reteach:
      "Let's push a counter into a box for each sound, very slowly. The word is map. Say mmmmm and push the first counter into the first box. Say aaaaa and push the second counter into the middle box. Say p and push the last counter into the last box. Three counters, three sounds. Now touch the first box and say only its sound: /m/. Touch the last box: /p/. Touch the middle: /a/. Let's do sun the same way together: sss, uuu, n. Now you push the counters for the word pig.",
    transfer: {
      setting: "in the music room",
      prompt: "In the music room we sort instrument pictures by their last sound. Drum ends with /m/. Which other picture ends with /m/?",
      choices: ["Harp", "Gum", "Flute"],
      correct: 1,
    },
    show: {
      prompt: "Listen to the word bed. Tap the box for the first sound and tell me the sound, then tell me the last sound. Then put the picture of the dog in the pile for words that end with /g/.",
      choices: ["First /b/, last /d/, and dog goes in the /g/ pile", "First /d/, last /b/, and dog goes in the /d/ pile", "First /e/, last /d/, and dog goes in the /b/ pile"],
      correct: 0,
      rubric: {
        what: "says or selects the first, middle or last sound of a spoken CVC word and sorts pictures by beginning or ending sound",
        notYet: "Says the whole word or the letter name when asked for a sound, and sorts pictures by what they are rather than by sound.",
        partly: "Gives the first sound on their own but needs the adult to stretch the word for the middle or last sound.",
        yes: "Isolates the first, middle and last sounds of CVC words and sorts pictures by beginning or ending sound without the word being stretched for them.",
      },
    },
  },
  "ccss.ela.k.rf.2e": {
    materials: "picture cards for cat, hat, mop, top, stop, pan and rug, and three colored sound chips",
    teach:
      "We can change one sound in a word and get a brand-new word. Listen: cat. Take away the /k/ at the front and put /h/ there instead: hat! Cat became hat. I move the first chip off and slide in a new chip. We can also add a sound to the front. Listen: top. Put /s/ on the front: s-top, stop! Top became stop. Say the word, trade or add the sound, then say the new word slowly to hear it.",
    guided: {
      prompt: "Here is the word mop. Trade the /m/ at the front for /t/. What is the new word?",
      choices: ["Mat", "Top", "Hop"],
      correct: 1,
      hint: "Say the rest, op, and put /t/ in front of it: t-op.",
    },
    practice: {
      prompt: "Say the word an. Now put /p/ on the front. What word do you get?",
      choices: ["Pan", "Nap", "Can"],
      correct: 0,
    },
    sort: {
      prompt: "Match each sound change to the new word it makes.",
      pairs: [
        ["Cat with /k/ traded for /h/", "Hat"],
        ["Top with /s/ added to the front", "Stop"],
        ["Bug with /b/ traded for /r/", "Rug"],
        ["Ice with /m/ added to the front", "Mice"],
      ],
    },
    check: {
      prompt: "Listen: pin. Trade the /p/ for /f/. Which picture shows the new word?",
      choices: ["A pen", "A fin on a fish", "A pig"],
      correct: 1,
    },
    reteach:
      "Let's use the chips so we can see the trade. Three chips in a row for cat: /k/, /a/, /t/. Touch each and say its sound. Now I take the first chip, the /k/, and move it away. Say what is left: at. Now I put a new chip there and give it the sound /h/. Touch them all: /h/, /a/, /t/. Hat! Let's do it one more time with mat: take off /m/, at, put on /s/, sat! Now you try: here is at. Put a /b/ chip on the front and say the word.",
    transfer: {
      setting: "at the name chart",
      prompt: "At the name chart we play with the name Sam. Trade the /s/ for /p/. What silly name do you get?",
      choices: ["Pam", "Tam", "Spam"],
      correct: 0,
    },
    show: {
      prompt: "Here is the word cap. First, trade the /k/ for /m/ and tell me the new word. Then take the word ice and put /r/ on the front. Which pair of words did you make?",
      choices: ["Map and rice", "Cat and mice", "Tap and ice"],
      correct: 0,
      rubric: {
        what: "says or selects the new word made by trading a named sound or adding a sound to the front of a spoken word",
        notYet: "Repeats the original word or names the picture in front of them, without changing a sound.",
        partly: "Makes the new word when the adult says the rest of the word and the new sound separately for them to blend.",
        yes: "Trades the named sound or adds the new front sound and says the new word on their own.",
      },
    },
  },
  "ccss.ela.k.rf.3": {
    materials: "letter tiles s, u, n, a, t, i, d, o, g, m, p and b, and printed word cards sun, sat, sit, dog, dig, dot",
    teach:
      "Letters make sounds, and sounds pushed together make a word we can read. Here are three tiles: s, u, n. I touch each and say its sound: /s/ /u/ /n/. Then I slide my finger under all three and say them faster: sssuuunnn, sun! I read the word sun. I can go the other way too. Someone says dog, and there are three cards: dog, dig, dot. I say the sounds of each card and pick the one that says dog, d-o-g. Touch, say, slide, read.",
    guided: {
      prompt: "Here are three tiles in a row: s, a, t. Touch each one and say its sound, then slide them together. What word do the tiles say?",
      choices: ["Sit", "Sat", "Sad"],
      correct: 1,
      hint: "Say the middle sound: /a/, like in apple. Then put all three together.",
    },
    practice: {
      prompt: "Listen: dig. Here are three word cards: dog, dig, dot. Tap the card that says dig.",
      choices: ["dog", "dig", "dot"],
      correct: 1,
    },
    sort: {
      prompt: "Match each spoken word to the printed card that says it.",
      pairs: [
        ["Sun, with the sounds /s/ /u/ /n/", "sun"],
        ["Dog, with the sounds /d/ /o/ /g/", "dog"],
        ["Sit, with the sounds /s/ /i/ /t/", "sit"],
        ["Dot, with the sounds /d/ /o/ /t/", "dot"],
      ],
    },
    check: {
      prompt: "Listen: pen. Three word cards: pin, pan, pen. Sound out each one if you need to, then tap the card that says pen.",
      choices: ["pin", "pan", "pen"],
      correct: 2,
    },
    reteach:
      "Let's build the word first, then read it, one sound at a time. Put the m tile down and say /m/. Put the a tile next to it and say /a/. Put the p tile and say /p/. Now I will put my finger under the m and we will stretch: mmmaaap. Say it a little faster: map. The tiles say map! Now you swap the first tile: take off the m and put down a t. Touch each tile, say each sound, slide your finger, and read the word.",
    transfer: {
      setting: "at the word wall",
      prompt: "At the word wall I say the word hop. Three cards are there: hat, hop, hip. Tap the card that says hop.",
      choices: ["hat", "hop", "hip"],
      correct: 1,
    },
    show: {
      prompt: "Here are the tiles b, u, g. Touch, say the sounds and read the word. Then I say the word cat and show three cards: cot, cut, cat. Tap the card that says cat.",
      choices: ["The tiles say bug, and the cat card is the third one, cat", "The tiles say bag, and the cat card is cot", "The tiles say big, and the cat card is cut"],
      correct: 0,
      rubric: {
        what: "blends letter sounds to read a short word and matches a spoken CVC word to its printed form from three choices",
        notYet: "Names the letters or guesses a word from the first letter only, and taps any word card when the word is spoken.",
        partly: "Blends the word after the adult says the three sounds, or finds the printed word by matching the first letter alone.",
        yes: "Touches the tiles, blends the sounds into the word, and picks the printed card that matches a spoken CVC word without help.",
      },
    },
  },
  "ccss.ela.k.rf.3a": {
    materials: "consonant letter cards and picture cards: ball, moon, sock, turtle, duck, fish, pig, kite, goat, nest, rabbit, lion, hat, jam, van, web, zipper, yarn",
    teach:
      "Each consonant letter has a main sound. I hold up the letter m. Its sound is /m/, like the start of moon. I hold up s: /s/, like sock. T: /t/, like turtle. When I see a letter, I say its sound, not just its name. Then I find a picture that starts with that sound. For b I say /b/ and I find the ball. The letter card and the picture card go together: letter, sound, picture.",
    guided: {
      prompt: "Here is the letter card f. Say its sound, /f/. Which picture starts with /f/?",
      choices: ["A fish", "A pig", "A van"],
      correct: 0,
      hint: "Say /f/ and then say the name of each picture. Which one starts the same way?",
    },
    practice: {
      prompt: "Here is the letter d. Make its sound. Which picture begins with the sound of d?",
      choices: ["A turtle", "A ball", "A duck"],
      correct: 2,
    },
    sort: {
      prompt: "Match each consonant letter to a picture that begins with its sound.",
      pairs: [
        ["Letter j", "Jam"],
        ["Letter w", "Web"],
        ["Letter z", "Zipper"],
        ["Letter l", "Lion"],
      ],
    },
    check: {
      prompt: "Here is the letter card k. What sound does k make, and which picture starts with it?",
      choices: ["/k/, and the kite starts with it", "/g/, and the goat starts with it", "/n/, and the nest starts with it"],
      correct: 0,
    },
    reteach:
      "Let's do three letters with our mouths and a mirror. Hold up b. Press your lips together and pop them: /b/. Say it three times. Now say ball. Does ball start with the pop? Yes, so the ball picture goes under b. Hold up m. Lips together and hum: /m/. Mmmoon. The moon goes under m. Hold up s. Teeth together, hiss like a snake: /s/. Sssock. The sock goes under s. Now I mix the three pictures. I show you the letter b. Make the pop sound and find its picture.",
    transfer: {
      setting: "at the helper board",
      prompt: "At the helper board you find the name Rosa. The first letter is r. Make the sound r makes. Which picture starts with the same sound as Rosa?",
      choices: ["A hat", "A rabbit", "A nest"],
      correct: 1,
    },
    show: {
      prompt: "I show you five letter cards one at a time: p, g, h, v, n. Say each sound. Then match each letter to a picture. Which picture goes with the letter v?",
      choices: ["The van", "The nest", "The hat"],
      correct: 0,
      rubric: {
        what: "produces the primary sound for a shown consonant letter or picks a picture whose name begins with it, across most consonants",
        notYet: "Says the letter's name instead of its sound and picks pictures that do not begin with that sound.",
        partly: "Gives the sound for familiar letters like m, s and b but needs the adult to model the sound for several others.",
        yes: "Says the sound for nearly every consonant shown and matches each to a picture beginning with that sound without modeling.",
      },
    },
  },
  "ccss.ela.k.rf.3b": {
    materials: "vowel cards a, e, i, o, u and picture pairs: cake and cat, kite and bib, bone and box, cube and cup, feet and bed",
    teach:
      "The five vowels, a, e, i, o, u, each make two sounds. Letter a can say its name, the long sound, like in cake. Letter a can also say a short sound, /a/, like in cat. Listen: cake, cat. Long a, short a. Letter i: long in kite, short in bib. Letter o: long in bone, short in box. When I see a vowel card, I say both sounds. Then I sort the pictures for one vowel at a time: long a pictures on one side, short a pictures on the other.",
    guided: {
      prompt: "Here is the vowel card u. It says its name in cube and a short /u/ in cup. Which picture has the long u sound, where you hear the letter's name?",
      choices: ["A cup", "A cube", "A bug"],
      correct: 1,
      hint: "Say each word slowly. In which one do you hear the letter u saying its own name, 'you'?",
    },
    practice: {
      prompt: "We are sorting letter o pictures. Listen: box. Is the o in box long, saying its name, or short?",
      choices: ["Long o, like in bone", "Short o, like in hot", "There is no o sound in box"],
      correct: 1,
    },
    sort: {
      prompt: "Match each picture to the vowel sound you hear in it.",
      pairs: [
        ["Cake", "Long a"],
        ["Cat", "Short a"],
        ["Feet", "Long e"],
        ["Bed", "Short e"],
      ],
    },
    check: {
      prompt: "Here is the vowel card i. Tell me both sounds, then tap the picture with the short i sound.",
      choices: ["A kite", "A bib", "A bike"],
      correct: 1,
    },
    reteach:
      "Let's do one vowel with two piles, very slowly. The card is a. Say its name: a, like in cake. That is the long sound. Now open your mouth wide and say /a/, like when the doctor looks at your throat, like in cat. That is the short sound. Two sounds, one letter. Here is the cake picture: say cake. Did you hear a say its name? Yes, long pile. Here is the hat picture: say hat. Hear the short /a/? Short pile. Now you: say the word gate, and put it in the right pile.",
    transfer: {
      setting: "at the pond",
      prompt: "At the pond we find things with the letter e. Listen: bee. Then: pen. Which word has the long e, where you hear the letter's name?",
      choices: ["Bee", "Pen", "Both sound the same"],
      correct: 0,
    },
    show: {
      prompt: "Here is the vowel card o. Say both sounds it makes. Then sort these pictures into long o and short o: bone, box, rope, pot. Which pile does rope go in?",
      choices: ["Long o, because you hear o say its name", "Short o, like in box", "The letter a pile"],
      correct: 0,
      rubric: {
        what: "gives both the long and short sound for a shown vowel and sorts pictures into long-vowel and short-vowel groups for one vowel at a time",
        notYet: "Says only the vowel's name, and sorts pictures by what they are or by their first letter.",
        partly: "Gives one of the two sounds on their own and the other after the adult models it, or sorts correctly with the adult saying each word slowly.",
        yes: "Gives both sounds for any of the five vowels and sorts pictures into long and short piles without the words being stretched.",
      },
    },
  },
  "ccss.ela.k.rf.3c": {
    materials: "word cards for the, and, you, see, can, like, look and play, and a pocket chart",
    teach:
      "Some little words show up everywhere, on almost every page: the, and, you, see, can. We call them our everyday words. We do not sound them out; we know them the moment we see them, like we know a friend's face. Here is the card the: t, h, e. I look at its shape and say the right away. Here is and. Here is you. I put them in the pocket chart in a row. When someone says one, I run my eyes along the row and tap the card that says it.",
    guided: {
      prompt: "In the pocket chart are three cards: the, and, you. I say the word: and. Tap the card that says and.",
      choices: ["the", "and", "you"],
      correct: 1,
      hint: "The word and starts with the letter a. Which card starts with a?",
    },
    practice: {
      prompt: "Three cards in a row: see, can, like. I say the word: like. Tap the card that says like.",
      choices: ["see", "can", "like"],
      correct: 2,
    },
    sort: {
      prompt: "Match each everyday word card to the spoken word that says it.",
      pairs: [
        ["The card t-h-e", "the"],
        ["The card y-o-u", "you"],
        ["The card c-a-n", "can"],
        ["The card s-e-e", "see"],
      ],
    },
    check: {
      prompt: "Three cards: look, play, the. Which card says the?",
      choices: ["the", "look", "play"],
      correct: 0,
    },
    reteach:
      "Let's learn one everyday word really well. The word is the. Look at the card: t, h, e. Trace the letters with your finger and say the. Now I hide it with two other cards, and and you. Can you find the? Point to it and say it. Now I shuffle and hide it again. Find the. Every time you find it, you say it right away, no sounding out, like saying hello to a friend. Now let's add a second word, you. Find you. Find the. You know them the minute you see them.",
    transfer: {
      setting: "in the big book",
      prompt: "In the big book, I point to a line of words: 'I can see you.' I say the word can. Which word on the line is can?",
      choices: ["The second word, c-a-n", "The first word, I", "The last word, y-o-u"],
      correct: 0,
    },
    show: {
      prompt: "Here is a row of five cards: you, the, play, and, see. I say three words one at a time: the, see, and. Tap each card right away. Which card is see?",
      choices: ["The card s-e-e", "The card t-h-e", "The card a-n-d"],
      correct: 0,
      rubric: {
        what: "reads or matches to speech a set of taught high-frequency words shown in print and finds a named word in a row",
        notYet: "Taps cards at random or sounds each word out letter by letter without recognizing it.",
        partly: "Finds most words but pauses to sound out or needs the adult to name the first letter for one or two of them.",
        yes: "Finds and says each taught word the moment it is shown or named, from a row of five, without sounding out.",
      },
    },
  },
};
