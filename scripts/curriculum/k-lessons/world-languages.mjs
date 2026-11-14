/**
 * K lesson sources — world languages (k12w2-world-languages-k-8, Lingua).
 * Authored per skill against the catalogue evidence statements; see README.md.
 * The K target language is Spanish. Every Spanish word is read aloud with its English meaning
 * beside it; the child answers by pointing, tapping, gesturing, signing or pressing a talk
 * button. Nothing here scores how a child's speech sounds, and a pass is always allowed.
 */
export const lessons = {
  "aivo.world-languages.k.answer-by-showing": {
    materials: "a tray with a red ball, a blue cup and a toy cat, and the Lingua hand puppet",
    teach:
      "When a friend asks for something in Spanish, you can answer by handing them the thing. The Lingua puppet is going to ask for one thing on the tray. Listen for the one word you know. Puppet says: Dame el gato, por favor. Gato means cat. I hear gato, so I pick up the toy cat and hand it to the puppet. Now the puppet changes the clue: Dame el rojo, por favor. Rojo means red. The cat is grey, so I put it down and hand over the red ball instead. One clue word, one thing in my hand.",
    guided: {
      prompt: "The tray has the red ball, the blue cup and the toy cat. The puppet says: Dame el gato, por favor (give me the cat, please). Which thing do you hand to the puppet?",
      choices: ["The toy cat", "The red ball", "The blue cup"],
      correct: 0,
      hint: "Gato means cat. Which thing on the tray is an animal?",
    },
    practice: {
      prompt: "Now the tray has a red ball, a blue cup and a yellow block. The puppet says: Dame el azul (give me the blue one). Which thing goes into the puppet's hands?",
      choices: ["The red ball", "The blue cup", "The yellow block"],
      correct: 1,
    },
    sort: {
      prompt: "Match the Spanish word the puppet says to the thing you would hand over.",
      pairs: [
        ["Gato (cat)", "The toy cat"],
        ["Rojo (red)", "The red ball"],
        ["Azul (blue)", "The blue cup"],
        ["Grande (big)", "The biggest thing on the tray"],
      ],
    },
    check: {
      prompt: "First the puppet said: Dame el grande (give me the big one), and you handed over the big ball. Now the puppet says: Dame el pequeño (give me the small one). What do you do?",
      choices: ["Hand over the same big ball again", "Hand over nothing and wait", "Put the big ball down and hand over the small block"],
      correct: 2,
    },
    reteach:
      "Let's use just two things so it is easy. Here is the toy cat and here is the red ball. Touch the cat. Say or sign cat with me: gato. Touch the ball. Rojo means red, and this ball is red. Now I will be the puppet. Dame el gato. Which one did I say? You can point to it or pick it up; pointing is a whole answer. Good, the cat. Now I change my word: Dame el rojo. Point to or pick up the red one. You try one more: Dame el gato.",
    transfer: {
      setting: "at the snack table",
      prompt: "At snack, a friend plays the asking game with real food: an apple, a cup of water and a cracker. The friend says: Dame el agua, por favor (give me the water, please). Which thing do you pass?",
      choices: ["The cracker", "The cup of water", "The apple"],
      correct: 1,
    },
    show: {
      prompt: "Three toys are on the tray: a big blue truck, a small blue car and a toy dog. The puppet asks for el perro (the dog), then changes to el grande (the big one). Which two things do you hand over, in that order?",
      choices: ["The small car, then the toy dog", "The toy dog, then the big blue truck", "The big blue truck, then the small car"],
      correct: 1,
      rubric: {
        what: "handed over the object that matched the Spanish color, size or object word, then a different object when the clue changed",
        notYet: "Hands over a toy before the puppet speaks, or keeps offering the same toy when the clue changes.",
        partly: "Hands over the first object on their own and the second only after the adult repeats the new word in English.",
        yes: "Passes the matching object for the first clue and switches to a different matching object when the clue changes, by hand or by pointing, without an English repeat.",
      },
    },
  },
  "aivo.world-languages.k.count-colors-crossover": {
    materials: "four paint pots (red, blue, yellow, green) at the easel and three plates of blocks holding one, two and three blocks",
    teach:
      "At the easel we play the paint game in Spanish. There are four paint pots. Rojo is red, azul is blue, amarillo is yellow, verde is green. When I call a color, you point to that pot or dip your brush in it. Listen: amarillo. Yellow! I point to the yellow pot. Then we play the block game. Three plates: one block, two blocks, three blocks. Uno is one, dos is two, tres is three. I call tres, I count the blocks on each plate with my finger, and I pick the plate with three.",
    guided: {
      prompt: "At the easel the four paint pots are red, blue, yellow and green. Lingua calls out: rojo (red). Which pot do you point to or dip your brush in?",
      choices: ["The yellow pot", "The red pot", "The green pot"],
      correct: 1,
      hint: "Rojo is the color of a stop sign and a strawberry.",
    },
    practice: {
      prompt: "Three plates sit on the table: one has one block, one has two blocks, one has three blocks. Lingua calls: tres (three). Which plate do you pick up?",
      choices: ["The plate with one block", "The plate with two blocks", "The plate with three blocks"],
      correct: 2,
    },
    sort: {
      prompt: "Match the Spanish word you hear in the game to the pot or plate it names.",
      pairs: [
        ["Azul (blue)", "The blue paint pot"],
        ["Verde (green)", "The green paint pot"],
        ["Uno (one)", "The plate with one block"],
        ["Dos (two)", "The plate with two blocks"],
      ],
    },
    check: {
      prompt: "The paint pots are out again: red, blue and yellow this time. Lingua says: azul, por favor (blue, please). Which pot gets your brush?",
      choices: ["The blue pot", "The red pot", "The yellow pot"],
      correct: 0,
    },
    reteach:
      "Let's start with two colors only. Here is the red pot and here is the blue pot. Touch red while I say rojo. Touch blue while I say azul. Now close your eyes and listen: rojo. Open your eyes and point. Yes, red. Next the blocks, just two plates: one block and two blocks. Touch each block and count with me: uno. Uno, dos. I say dos. Which plate has two? Point to it. Now you listen to one more color word and point to the pot.",
    transfer: {
      setting: "on the playground",
      prompt: "On the playground there are three hoops: a red hoop with one ball inside, a blue hoop with two balls, and a green hoop with three balls. Your teacher calls: dos (two). Which hoop do you run or roll to?",
      choices: ["The red hoop with one ball", "The green hoop with three balls", "The blue hoop with two balls"],
      correct: 2,
    },
    show: {
      prompt: "Lingua plays both games with you. First call: verde (green), with red, green and blue pots out. Second call: uno (one), with plates of one, two and three blocks. Which pair of answers is right?",
      choices: ["The green pot, then the plate with one block", "The red pot, then the plate with three blocks", "The blue pot, then the plate with two blocks"],
      correct: 0,
      rubric: {
        what: "pointed to the named paint color and chose the plate with the called number of blocks from three choices",
        notYet: "Points to a favorite pot or plate no matter which word is called, or waits for the adult to point first.",
        partly: "Finds the color or the number set on their own and the other one after the adult says the English word.",
        yes: "Points to the named color and picks the plate with the called number for both Spanish words without an English translation.",
      },
    },
  },
  "aivo.world-languages.k.exchange-greetings-goodbyes": {
    materials: "the Lingua greeting puppet, a small puppet bag, and a talk board with hola and adiós buttons",
    teach:
      "A greeting has two turns, like a ball going back and forth. The puppet comes to our door and says: Hola! That means hello. My turn: I wave and say hola back, or I press the hola button, or I sign hello. Any of those is a full greeting turn. Later the puppet picks up its bag and says: Adiós! That means goodbye. Now I give a goodbye turn: a wave, the word adiós, the adiós button, or a goodbye sign. Hello when they come, goodbye when they go.",
    guided: {
      prompt: "The puppet pops up at the classroom door and says: Hola! (Hello!). It is your turn. Which answer gives the puppet a greeting back?",
      choices: ["Wave and say or press hola", "Turn around and walk away", "Wave and say or press adiós"],
      correct: 0,
      hint: "The puppet just arrived. Is this a hello time or a goodbye time?",
    },
    practice: {
      prompt: "After playing, the puppet picks up its little bag, walks toward the door and says: Adiós, amigos! (Goodbye, friends!). What is your turn now?",
      choices: ["Say or press hola and wave it in", "Say or press adiós, or wave goodbye", "Hand the puppet a toy"],
      correct: 1,
    },
    sort: {
      prompt: "Match what the partner says or does to the turn you take.",
      pairs: [
        ["Partner arrives and says hola", "Give a hello turn"],
        ["Partner says buenos días (good morning)", "Give a hello turn"],
        ["Partner picks up a bag and says adiós", "Give a goodbye turn"],
        ["Partner says hasta luego (see you later)", "Give a goodbye turn"],
      ],
    },
    check: {
      prompt: "A new puppet friend comes in the morning and says: Buenos días! (Good morning!). Which turn fits what you heard?",
      choices: ["A goodbye wave", "Say or press adiós", "A hello wave, the hola button or a hello sign"],
      correct: 2,
    },
    reteach:
      "Let's make the two turns with our hands first. Hand near your face, wave in: that is our hello wave for hola. Hand out toward the door, wave away: that is our goodbye wave for adiós. Watch the puppet. It is coming toward us: Hola! Which wave? Hello wave, in. Good. Now the puppet picks up its bag and turns to the door: Adiós! Which wave? Goodbye wave, away. If a wave is hard today, you can nod for hello and blink twice for goodbye, or press the buttons. You try the goodbye turn when the puppet walks off.",
    transfer: {
      setting: "with a classroom visitor",
      prompt: "A real visitor, our music teacher, comes into the room and says: Hola, clase! (Hello, class!). Then after the song she says: Adiós! and leaves. Which pair of turns do you give?",
      choices: ["Hello wave when she comes in, nothing when she leaves", "Hello turn when she comes in, goodbye turn when she leaves", "Goodbye turn when she comes in, hello turn when she leaves"],
      correct: 1,
    },
    show: {
      prompt: "The puppet visits you: it says hola, plays for a bit, then picks up its bag and says adiós. Show both of your turns. Which pair matches the puppet's two parts?",
      choices: ["Hola back, then adiós or a goodbye wave", "Adiós first, then hola", "Hola back, then hola again"],
      correct: 0,
      rubric: {
        what: "returned the partner's Spanish greeting and gave a fitting goodbye when the partner left, by gesture, sign, symbol, word or AAC",
        notYet: "Watches the puppet come and go without a wave, sign, word or button press at either turn.",
        partly: "Gives one of the two turns on their own and the other after the adult models the wave or points to the button.",
        yes: "Gives a hello turn on arrival and a goodbye turn on leaving, each in their own way, with no model from the adult.",
      },
    },
  },
  "aivo.world-languages.k.follow-one-step-commands": {
    materials: "four action cards (sit, stand, clap, listen) and the Lingua picture of each matching hand cue",
    teach:
      "In our classroom some cues are in Spanish, and each one comes with a hand signal so you always have two clues. Siéntate means sit down; my hand pats down toward the floor. Levántate means stand up; my palm lifts up. Aplaude means clap; I tap my hands together once. Escucha means listen; I cup my ear. When you hear the word and see the hand, you can do the move or tap its action card. Watch me: Aplaude, with the clapping hand. I clap, or I tap the clapping card.",
    guided: {
      prompt: "Lingua says: Aplaude! (Clap!) and taps two hands together. Three action cards are out: sit, stand and clap. Which card do you tap, or which move do you make?",
      choices: ["The sit-down card, or sitting down", "The clap card, or clapping your hands", "The stand-up card, or standing up"],
      correct: 1,
      hint: "Look at my hands. What are they doing while I say the word?",
    },
    practice: {
      prompt: "You are standing on the carpet. Lingua says: Siéntate (Sit down) and pats a palm down toward the floor. Which move or card fits the cue?",
      choices: ["Sit down on the carpet, or tap the sit card", "Clap your hands, or tap the clap card", "Cup your ear, or tap the listen card"],
      correct: 0,
    },
    sort: {
      prompt: "Match each Spanish classroom cue and its hand signal to the action card.",
      pairs: [
        ["Siéntate, palm patting down", "Sit-down card"],
        ["Levántate, palm lifting up", "Stand-up card"],
        ["Aplaude, hands tapping together", "Clap card"],
        ["Escucha, hand cupped by the ear", "Listen card"],
      ],
    },
    check: {
      prompt: "Everyone is sitting for story time. Lingua says: Levántate (Stand up) and lifts a palm toward the ceiling. What do you do or which card do you choose?",
      choices: ["Clap, or tap the clap card", "Cup your ear, or tap the listen card", "Stand up or raise your arms, or tap the stand-up card"],
      correct: 2,
    },
    reteach:
      "Let's learn two cues with our bodies before the cards. Palm down, pat, pat: siéntate, and we sit. Palm up, lift: levántate, and we stand, or we stretch our arms up tall if standing is hard. Again, slowly, both together: siéntate, sit. Levántate, up. Now I will do only the hand and the word, and you do the move. Siéntate. Good. Now the cards: here is sitting, here is standing. I say levántate with my palm up; touch the card that shows it. You try the next cue.",
    transfer: {
      setting: "in the line at the door",
      prompt: "Lining up to go outside, the teacher uses a new Spanish cue with its hand signal: Camina (Walk) and two fingers walking forward. Then: Para (Stop) with a flat hand held out. On Para, what do you do?",
      choices: ["Keep walking to the door", "Stop and stand still, or tap the stop card", "Clap your hands"],
      correct: 1,
    },
    show: {
      prompt: "Lingua gives three cues, each with its hand signal: Escucha, Aplaude, Siéntate. For each one, make the move or tap its card. Which order of actions matches the three cues?",
      choices: ["Stand, sit, clap", "Listen, clap, sit", "Clap, listen, stand"],
      correct: 1,
      rubric: {
        what: "carried out or selected the named classroom action for three Spanish cues given with a hand signal",
        notYet: "Copies a neighbour or picks a card at random after the cue, with no link to the word or the hand signal.",
        partly: "Acts on two of the three cues on their own and needs the adult to repeat the hand signal for the third.",
        yes: "Makes the move or taps the matching card for all three cues using only the word and its hand signal.",
      },
    },
  },
  "aivo.world-languages.k.join-song-dance": {
    materials: "a short video of a kindergarten class in Mexico singing Los pollitos dicen, and three move cards (beak, tummy, hug)",
    teach:
      "Children in many Spanish-speaking places sing Los pollitos dicen, the song about little chicks. Let's watch the class in the video. At pío, pío, pío, the chicks peep, so the children open and close their hands like little beaks. At cuando tienen hambre, when they are hungry, the children rub their tummies. At cuando tienen frío, when they are cold, they hug themselves and shiver. When we sing it, you take your turn by making the move, or by tapping the card for the move, or by pressing your switch at the right moment.",
    guided: {
      prompt: "We are singing Los pollitos dicen and we reach pío, pío, pío (peep, peep, peep). Which move or card is your turn right here?",
      choices: ["Hug yourself and shiver", "Rub your tummy", "Open and close your hands like little beaks"],
      correct: 2,
      hint: "Pío is the sound the chicks make with their beaks.",
    },
    practice: {
      prompt: "The song comes to cuando tienen frío (when they are cold). Which move do you make, or which card do you tap?",
      choices: ["Hug yourself and shiver", "Open and close beak hands", "Stomp your feet"],
      correct: 0,
    },
    sort: {
      prompt: "Match each part of the chicks song to the move the children in the video made.",
      pairs: [
        ["Pío, pío, pío (peep, peep)", "Beak hands opening and closing"],
        ["Cuando tienen hambre (when they are hungry)", "Rubbing the tummy"],
        ["Cuando tienen frío (when they are cold)", "Hugging yourself and shivering"],
      ],
    },
    check: {
      prompt: "In the next verse we sing cuando tienen hambre (when they are hungry). Which card shows your part?",
      choices: ["The hug card", "The tummy card", "The beak card"],
      correct: 1,
    },
    reteach:
      "Let's learn one move at a time with the video paused. Pause on the children peeping: see their hands opening and shutting? Make a beak with me, open, shut, open, shut. That is the pío move. Play the video one line, pause again. Now they rub tummies, hungry. Rub with me, round and round. If arms are tired, you can tap the tummy card or press your switch when you see them rub. Play the next line: cold, hug and shiver. Now sing just pío, pío, pío and you do your beak.",
    transfer: {
      setting: "in the gym",
      prompt: "In the gym we try a game from the same video, La víbora de la mar (the sea snake). Two children make a bridge with their arms and the line walks under it. When the song says ¡Que se caigan! (let them fall!), the bridge drops. What is your turn when you hear that line?",
      choices: ["Keep walking in a circle", "Duck down or lower your arms as the bridge falls", "Open and close beak hands"],
      correct: 1,
    },
    show: {
      prompt: "We perform Los pollitos dicen for the class next door. Show your move or tap your card at pío, pío, pío and again at cuando tienen frío. Which pair of moves is right?",
      choices: ["Beak hands, then a shivery hug", "Tummy rub, then beak hands", "Shivery hug, then tummy rub"],
      correct: 0,
      rubric: {
        what: "showed or selected the actions at two points in a class performance of a song from another community after watching the demonstration",
        notYet: "Watches the performance, with no move, card tap or switch press at either song point.",
        partly: "Shows the move at one of the two points on their own and at the other after the adult starts the move.",
        yes: "Shows or selects the matching move at both song points, seated or standing, with no adult start.",
      },
    },
  },
  "aivo.world-languages.k.match-culture-pictures": {
    materials: "six labeled photos: tortilla basket (Oaxaca), bread basket (our town), clay jug (Guadalajara), plastic pitcher (our town), sombrero (Puebla), baseball cap (our town)",
    teach:
      "People everywhere do the same jobs, like serving food or keeping the sun off, but the things they use can look different. Each photo has a small label telling where it was taken. This one says Oaxaca: a round basket with a cloth, holding warm tortillas. This one says our town: a basket with a cloth, holding bread rolls. Both are for carrying food to the table, so they are a pair. The clue that helped me is the cloth over the top. I put the two photos together and point to the cloth.",
    guided: {
      prompt: "Here is the tortilla basket photo labeled Oaxaca. Which photo from our town goes with it because it does the same job, carrying food to the table?",
      choices: ["The bread basket with a cloth", "The baseball cap", "The plastic pitcher"],
      correct: 0,
      hint: "Look for something that also holds food and has a cloth over it.",
    },
    practice: {
      prompt: "This photo labeled Guadalajara shows a clay jug with a handle and a spout for pouring agua (water). Which photo from our town is its pair?",
      choices: ["The sombrero", "The bread basket", "The plastic pitcher with a handle and spout"],
      correct: 2,
    },
    sort: {
      prompt: "Match each labeled photo to the job the thing in it does.",
      pairs: [
        ["Tortilla basket from Oaxaca", "Carrying food to the table"],
        ["Clay jug from Guadalajara", "Pouring drinks"],
        ["Sombrero from Puebla", "Keeping the sun off your head"],
        ["Baseball cap from our town", "Keeping the sun off your head"],
      ],
    },
    check: {
      prompt: "You paired the sombrero from Puebla with the baseball cap from our town. Which detail would you point to as the clue that they do the same job?",
      choices: ["Both are red", "Both have a brim that shades your face", "Both are made of clay"],
      correct: 1,
    },
    reteach:
      "Let's hold the real things instead of photos first. Here is a basket with a cloth, and here is a cup. Which one could carry rolls to the table? The basket, because the rolls fit inside. Now here is a second basket, a tortilla basket, with its own cloth. Put the two baskets side by side. Same job: carrying food. Touch the part that is the same on both: the cloth. Now look at the two photos of these baskets and put them together. You try: find the clue on the two hats.",
    transfer: {
      setting: "in the dress-up corner",
      prompt: "In the dress-up corner are real things, not photos: a rebozo, the long woven shawl from a Mexican market, a winter scarf, and a toy drum. Which two things do the same job, wrapping you warm, and what detail shows it?",
      choices: ["The rebozo and the winter scarf, both long and soft to wrap around you", "The toy drum and the scarf, both round", "The rebozo and the drum, both have patterns"],
      correct: 0,
    },
    show: {
      prompt: "Lay out the six labeled photos. Choose two that are used for the same job and point to the detail that helped you. Which answer is a true pair with a real clue?",
      choices: ["The jug and the pitcher, both with a spout for pouring", "The sombrero and the bread basket, both round", "The cap and the jug, both from our town"],
      correct: 0,
      rubric: {
        what: "paired two source-labeled photos by shared use and pointed to the detail that showed the match",
        notYet: "Puts photos together by color or by place label alone and does not point to a shared detail.",
        partly: "Makes a true pair by use but names the detail only after the adult asks what is the same on both.",
        yes: "Makes a true pair by use and points to the shared detail (spout, brim, cloth) with no adult question.",
      },
    },
  },
  "aivo.world-languages.k.perform-song-gestures": {
    materials: "the class rhyme card for Saco una manita, a talk button that plays the line la hago bailar, and a hiding box",
    teach:
      "Our class rhyme is Saco una manita, I take out a little hand. Everyone has a part at the cue points. Saco una manita: we bring one hand out from behind our back. La hago bailar: I make it dance, so the hand wiggles in the air. La cierro, la abro: I close it, I open it, a fist and then a star. Y la vuelvo a guardar: and I put it away again behind my back. You can take your part with the move, with a sign, by saying the words, or by pressing the button that says the line. All of those count.",
    guided: {
      prompt: "We say the rhyme together and reach la hago bailar (I make it dance). Which part do you give right here?",
      choices: ["Hide your hand behind your back", "Wiggle your hand in the air, or press the dancing-line button", "Make a fist and hold it still"],
      correct: 1,
      hint: "Bailar means dance. What does a dancing hand do?",
    },
    practice: {
      prompt: "The rhyme comes to la cierro, la abro (I close it, I open it). What is your part at this cue?",
      choices: ["Fist, then open fingers wide, or sign close and open", "Wave goodbye", "Clap three times"],
      correct: 0,
    },
    sort: {
      prompt: "Match each line of Saco una manita to the part you give when we reach it.",
      pairs: [
        ["Saco una manita (I take out a little hand)", "Bring one hand out from behind your back"],
        ["La hago bailar (I make it dance)", "Wiggle the hand in the air"],
        ["La cierro, la abro (I close it, I open it)", "Fist, then open fingers"],
        ["Y la vuelvo a guardar (and I put it away)", "Hide the hand behind your back"],
      ],
    },
    check: {
      prompt: "We are at the last line, y la vuelvo a guardar (and I put it away again). Which part shows your turn, with your hand, a sign, a word or your button?",
      choices: ["Wiggle your hand high", "Clap with a friend", "Hide your hand behind your back or in the hiding box"],
      correct: 2,
    },
    reteach:
      "Let's do the rhyme with only one hand and the hiding box. Hand in the box: that is our back. Saco una manita: hand comes out of the box. Make it bailar, dance: wiggle, wiggle. Cierro: squeeze it shut. Abro: fingers open like a star. Guardar: back in the box. Again, and this time I will stop before each cue so you can show me the part. Saco una... Good. If your hand is resting today, press the button or nod at each stop and I will move the hand. Now you lead the dance part.",
    transfer: {
      setting: "at family sharing time",
      prompt: "Families have come to watch. We perform Saco una manita for them, and this time you choose your way: move, sign, voice or button. At la hago bailar, what do you give the audience?",
      choices: ["Your dancing hand, a dance sign, the words, or the button line", "A hidden hand behind your back", "A long rest with no part"],
      correct: 0,
    },
    show: {
      prompt: "We say the whole rhyme and I stop at two cue points: la hago bailar and la cierro, la abro. Give your part at each stop in your own way. Which pair is right?",
      choices: ["Hide the hand, then wiggle it", "Wiggle the hand, then fist and open", "Fist and open, then hide the hand"],
      correct: 1,
      rubric: {
        what: "delivered or selected the matching gesture, sign or line at two modeled cue points of a familiar Spanish rhyme",
        notYet: "Enjoys the rhyme but gives no move, sign, word or button press at either cue point.",
        partly: "Gives the part at one cue point on their own and at the other after the adult starts the move or taps the button.",
        yes: "Gives a matching part at both cue points in their own way, with no adult start.",
      },
    },
  },
  "aivo.world-languages.k.point-named-pictures": {
    materials: "picture cards in three sets: animals (cat, dog, bird), colors (blue, red, green), and face parts (nose, mouth, ear)",
    teach:
      "When you hear a Spanish word you know, you can find its picture, even when the other pictures are almost the same kind of thing. Here are three animal cards: a cat, a dog and a bird. Listen: gato. Gato is cat. The dog and the bird are animals too, but the word I heard was gato, so I point to the cat. Now three face cards: nose, mouth, ear. Listen: la nariz. Nariz is nose. I point to the nose card. The word tells me which one; the picture shows me I was right.",
    guided: {
      prompt: "Three animal cards are out: a cat, a dog and a bird. Lingua says: perro. Perro means dog. Which card do you point to?",
      choices: ["The bird card", "The cat card", "The dog card"],
      correct: 2,
      hint: "Perro is the animal that barks and wags its tail.",
    },
    practice: {
      prompt: "Three crayon cards show blue, red and green. Lingua says: verde (green). Tap the card that matches the word.",
      choices: ["The green crayon card", "The blue crayon card", "The red crayon card"],
      correct: 0,
    },
    sort: {
      prompt: "Match the Spanish word you hear to the picture it names.",
      pairs: [
        ["Gato (cat)", "Picture of a cat"],
        ["Pájaro (bird)", "Picture of a bird"],
        ["Rojo (red)", "The red crayon card"],
        ["La boca (mouth)", "Picture of a mouth"],
      ],
    },
    check: {
      prompt: "Three face cards are out: a nose, a mouth and an ear. Lingua says: la nariz (the nose). Which card is the one you heard?",
      choices: ["The ear card", "The nose card", "The mouth card"],
      correct: 1,
    },
    reteach:
      "Let's start with two cards and our own bodies. Touch your nose. In Spanish, nariz. Touch your mouth: boca. Now the two cards: nose picture, mouth picture. I say boca; you touch your own mouth first, then point to the same part on a card. Good, the mouth card. Now I add the ear card so there are three. I say nariz. Touch your nose, then find it on a card. The word stays the same even when there are more cards. You try the next word.",
    transfer: {
      setting: "with a Spanish picture book",
      prompt: "We open a picture book in Spanish. One page shows a farm with a cow, a dog and a hen. Lingua reads: ¿Dónde está el perro? (Where is the dog?). Which animal on the page do you point to?",
      choices: ["The hen", "The cow", "The dog"],
      correct: 2,
    },
    show: {
      prompt: "Lingua lays out three cards: a cat, a dog and a bird, and says: pájaro (bird). Then three colors: blue, red and green, and says: azul (blue). Which two cards do you point to?",
      choices: ["The bird card, then the blue card", "The cat card, then the red card", "The dog card, then the green card"],
      correct: 0,
      rubric: {
        what: "heard a familiar Spanish word and pointed to its picture from a set that included two related choices",
        notYet: "Points to the first card or a favorite card whatever word is said, or waits for the English word.",
        partly: "Points to the right picture for one set on their own and for the other set after the adult gives the English word.",
        yes: "Points to the named picture in both sets from the Spanish word alone, with related pictures beside it.",
      },
    },
  },
  "aivo.world-languages.k.show-name-favorite": {
    materials: "a basket of favorite cards (cat, dog, bird, red, blue, yellow), the sharing chair, and a talk board with the six Spanish names",
    teach:
      "At sharing time you can show the class something you like and tell its name in Spanish. I look in the basket and pick my favorite. I love this yellow card. I hold it up high so everyone can see the picture, and I give its name: amarillo. Amarillo means yellow. I can say it, I can sign yellow, or I can press the amarillo button while I hold up the card. The picture and the name go together, like a card and its envelope. Then I say gracias, thank you, and pass the basket to the next friend.",
    guided: {
      prompt: "You picked the dog card as your favorite and you are holding it up for the class. Which talk button or name goes with the picture you are showing?",
      choices: ["Gato (cat)", "Perro (dog)", "Azul (blue)"],
      correct: 1,
      hint: "Look at your picture. Is it a cat, a dog or a color?",
    },
    practice: {
      prompt: "A friend in the sharing chair holds up the blue card and says azul. Now it is your turn, and you choose the red card. Which name do you say, sign or press while you hold it up?",
      choices: ["Azul (blue)", "Amarillo (yellow)", "Rojo (red)"],
      correct: 2,
    },
    sort: {
      prompt: "Match each favorite card to the Spanish name you give when you hold it up.",
      pairs: [
        ["Cat picture", "Gato"],
        ["Bird picture", "Pájaro"],
        ["Yellow card", "Amarillo"],
        ["Blue card", "Azul"],
      ],
    },
    check: {
      prompt: "You are in the sharing chair holding the cat card up high. You press a button on the talk board. Which button tells the class the name of your favorite?",
      choices: ["The gato button", "The perro button", "The rojo button"],
      correct: 0,
    },
    reteach:
      "Let's practice with just me before the whole class. Pick any card you like from the basket. You picked the bird. Hold it up so I can see it; a little lift is enough. Now its name. I will say it first: pájaro. You can say it with me, or make a flapping sign, or press the pájaro button while the card is up. Any one of those is your name for it. Card up, name out. Let's do it once more with the same card so it feels easy, then you choose a second favorite.",
    transfer: {
      setting: "at the hallway display",
      prompt: "Our favorites are going on the hallway wall for other classes to see. You tape up your blue card and record its name on the little speaker button next to it. What do you record or choose for the button?",
      choices: ["Rojo (red)", "Azul (blue)", "Gato (cat)"],
      correct: 1,
    },
    show: {
      prompt: "Choose your favorite card from the basket, hold it up for the class, and give its Spanish name by voice, sign or button. If you chose the yellow card, which name goes with it?",
      choices: ["Perro (dog)", "Rojo (red)", "Amarillo (yellow)"],
      correct: 2,
      rubric: {
        what: "chose a favorite animal or color picture and paired it with its Spanish name by voice, sign or AAC while showing the image",
        notYet: "Holds up a card or presses a button, but not both together, or picks a name that does not match the picture.",
        partly: "Holds up the card and gives the matching name after the adult says the first sound or points to the button.",
        yes: "Holds up the chosen card and gives its matching Spanish name in their own way with no adult cue.",
      },
    },
  },
  "aivo.world-languages.k.spot-language-around": {
    materials: "a photo collection from our neighbourhood walk, a short sound recording from the playground, four location cards (grocery store, bus stop, kitchen, playground) and star stickers",
    teach:
      "Spanish is not only in our classroom. It is around our town, if we look and listen. Here is a photo from our walk: the grocery store door with a sign that says Bienvenidos, which means welcome. That is Spanish in a real place. I put a star sticker on the sign and then I find the location card that shows where it was: the grocery store card. Here is another: a cereal box in a kitchen that says Abre aquí, open here. Sticker on the words, match to the kitchen card. Find the Spanish, then find the place.",
    guided: {
      prompt: "This photo shows shelves of fruit under a sign that says Frutas (fruit), with shopping carts nearby. You put your sticker on the sign. Which location card does this photo match?",
      choices: ["The playground card", "The grocery store card", "The bus stop card"],
      correct: 1,
      hint: "Look at the shopping carts. Where do we push carts?",
    },
    practice: {
      prompt: "Listen to this recording from our walk: children laughing and counting uno, dos, tres, with a swing creaking. Where did we hear this Spanish?",
      choices: ["In the kitchen", "At the bus stop", "On the playground"],
      correct: 2,
    },
    sort: {
      prompt: "Match each piece of Spanish we found to the place where we found it.",
      pairs: [
        ["Bienvenidos sign on a shop door", "Grocery store"],
        ["Cereal box that says Abre aquí", "Kitchen"],
        ["A bus sign that says Salida (exit)", "Bus stop"],
        ["Kids counting uno, dos, tres on the swings", "Playground"],
      ],
    },
    check: {
      prompt: "Here is a photo of a table with a juice box that says Jugo de manzana (apple juice) next to a toaster. You tag the words with your sticker. Which location card goes with it?",
      choices: ["The kitchen card", "The grocery store card", "The playground card"],
      correct: 0,
    },
    reteach:
      "Let's use one photo and two cards. Look at this photo of the bus with the word Salida on its door. Salida means exit. First job: find the Spanish word. Put your finger on the letters. Now press your sticker there. Second job: where is this? Here are two cards, a bus stop and a kitchen. Is there a bus in a kitchen? No. Slide the photo over to the bus stop card. Sticker, then place. Now you try with the cereal box photo and these two cards.",
    transfer: {
      setting: "on the class walk",
      prompt: "On today's walk we pass a bakery with Panadería (bakery) painted on the window and a man saying buenos días to customers. Which is the real Spanish you would tag, and which card does it match later?",
      choices: ["The window word Panadería and the shop card", "The sidewalk crack and the playground card", "The parked car and the bus stop card"],
      correct: 0,
    },
    show: {
      prompt: "Spread out the walk photos. Put a star sticker on one real piece of Spanish you can see or hear, then slide it to its location card. Which answer is a real example matched to its place?",
      choices: ["A sticker on a red car, matched to the kitchen card", "A sticker on the Bienvenidos sign, matched to the grocery store card", "A sticker on the sky, matched to the playground card"],
      correct: 1,
      rubric: {
        what: "pointed to or tagged one real example of Spanish from a walk, recording or photo set and matched it to its location card",
        notYet: "Puts a sticker on the photo without landing on any Spanish words or sounds, or sets it on a card at random.",
        partly: "Tags real Spanish on their own and chooses the location card after the adult names what is in the picture.",
        yes: "Tags a real example of Spanish and slides it to the matching location card with no adult description of the scene.",
      },
    },
  },
};
