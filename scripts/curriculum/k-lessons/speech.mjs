/**
 * K lesson sources — speech and communication (k12w2-speech-k-8, Echo).
 * Authored per skill against the catalogue evidence statements; see README.md.
 * Echo convention: never judge how a child's speech sounds, never score pronunciation or time
 * talking; every keyed task targets awareness and choice, every answer can be given by pointing,
 * sign or AAC, and the child may always pass.
 */
export const lessons = {
  "aivo.speech.k.easy-first-sounds": {
    materials: "the feather card (gentle start), the rock card (pushed start), a mirror and a basket of picture words",
    teach:
      "Sometimes a word can start two ways. Listen to me say the word 'moon'. First I start it like a rock, pushed out hard and quick: M-moon. Now I start it like a feather floating down, soft and slow: mmmoon. The feather way is called a gentle start. It stretches the very first sound a tiny bit, and there is no pushing. Here is the feather card for the gentle start and the rock card for the pushed start. You can point to the card you hear, and if you want, you can try the feather way on a word you choose with me. Passing is always okay.",
    guided: {
      prompt: "Listen. I will say the word 'ball' two ways: once pushed out hard, once soft and stretched like a feather. Which card shows the gentle start you heard?",
      choices: ["The feather card, for the soft stretched start", "The rock card, for the pushed start", "The star card, for a loud start"],
      correct: 0,
      hint: "The gentle start sounds slow and soft at the very beginning, like the feather floating down.",
    },
    practice: {
      prompt: "Now I say 'sun' the feather way: sssun, soft and stretched at the start. Point to the card that matches how I started the word.",
      choices: ["The rock card", "The feather card", "The drum card"],
      correct: 1,
    },
    sort: {
      prompt: "Match each start you hear me do to its card.",
      pairs: [
        ["A soft, stretched first sound", "Feather card"],
        ["A first sound pushed out hard and quick", "Rock card"],
        ["A slow breath before the word floats out", "Feather card"],
        ["Lips squeezed tight before the word pops", "Rock card"],
      ],
    },
    check: {
      prompt: "Echo the puppet wants to say 'dog' with a gentle start. Which way should the puppet begin the word?",
      choices: ["Squeeze the lips tight and push the word out", "Say the word very loud", "Let the first sound float out slowly and softly"],
      correct: 2,
    },
    reteach:
      "Let's feel the two starts with our hands. Hold your hand flat in front of your mouth. I say 'pop' the rock way, pushed out, and a quick puff of air hits your hand all at once. Now I say 'pop' the feather way, and the air comes out slow and soft, like a breeze. Watch the mirror while I do it: my lips are loose and easy for the feather way. Here is the feather card and the rock card. Point to the card for the slow, soft air. Then, if you want, choose any picture word and we can float its first sound together, or pass. Both are fine.",
    transfer: {
      setting: "at snack time",
      prompt: "At snack time you want to ask for crackers. Which picture shows a gentle way to begin the word 'crackers' if you choose to say it?",
      choices: ["The feather card, letting the first sound float out softly", "The rock card, pushing the first sound out hard", "The clock card, saying it quickly"],
      correct: 0,
    },
    show: {
      prompt: "I will say two picture words, one the pushed way and one the gentle way. Point to the word I said the gentle way, then put the feather card next to it.",
      choices: ["The word that started soft and stretched", "The word that started pushed and quick", "The word I said the loudest"],
      correct: 0,
      rubric: {
        what: "identified the gentle start by matching after a model and, if chosen, tried it on a word of their own with the SLP, taking the time needed",
        notYet: "Points to a card before hearing the two starts, or picks a card without a pattern after several models.",
        partly: "Matches the feather card to the gentle start after the adult repeats the two starts side by side one more time.",
        yes: "Matches the feather card to the gentle start on the first listen and chooses to try, or to pass, on their own word.",
      },
    },
  },
  "aivo.speech.k.gentle-voice-start": {
    materials: "the balloon breath picture, the relaxed-start card, the tight-start card, a bubble wand and three short message cards",
    teach:
      "Before a message comes out, a breath goes in. Look at this balloon picture: the balloon fills slowly, then the air comes out easy. That is a relaxed start. Watch me: I breathe in slow, my shoulders stay down, and then I say 'Hi, Sam' with an easy voice. Now watch a tight start: I gulp a tiny breath, squeeze my neck, and push the words out. The relaxed-start card shows a smiling face with loose shoulders. The tight-start card shows squeezed shoulders. The steps go: balloon breath, then easy words. You can say a short message after your breath, or point to the steps on the cards or your device.",
    guided: {
      prompt: "Watch two puppets greet you. Pip takes a slow balloon breath, shoulders loose, then says hello. Zip gulps and squeezes his neck before pushing out hello. Which puppet used the relaxed start?",
      choices: ["Zip, who squeezed and pushed", "Pip, who took the slow balloon breath first", "Both puppets, they were the same"],
      correct: 1,
      hint: "Look at the shoulders. Relaxed shoulders go with the balloon breath.",
    },
    practice: {
      prompt: "Here are two pictures of a child about to ask for juice. In one, the child's shoulders are up tight and the mouth is squeezed. In the other, the child's belly is round with air and the face is calm. Point to the relaxed start.",
      choices: ["The child with the round belly of air and the calm face", "The child with tight shoulders and a squeezed mouth", "The child who is holding their breath"],
      correct: 0,
    },
    sort: {
      prompt: "Match each step to its place in a relaxed start.",
      pairs: [
        ["Balloon breath in, slow", "First"],
        ["Shoulders drop down loose", "Second"],
        ["Easy short message comes out", "Last"],
      ],
    },
    check: {
      prompt: "Pick the card that shows what happens first in a relaxed start, before any words.",
      choices: ["The words burst out", "The slow balloon breath in", "The squeezed neck"],
      correct: 1,
    },
    reteach:
      "Let's use the bubble wand to feel the balloon breath. Breathe in slowly while I count the balloon filling: one, two. Now blow out slow and easy at the wand. See the bubble float? That slow, soft air is the same air a relaxed start uses. Put the balloon card first, then the loose-shoulders card, then the message card in a row. Touch each one with me: breath, loose, message. Now you choose: say a short message after the breath, like 'more bubbles', or point to the three cards in order. Either way counts.",
    transfer: {
      setting: "at the classroom door",
      prompt: "At the classroom door it is time to greet the teacher. Which plan shows a relaxed start for the greeting?",
      choices: ["Run in and shout the greeting right away", "Slow balloon breath, loose shoulders, then a short hello by voice or device", "Hold the breath and wait silently until told to speak"],
      correct: 1,
    },
    show: {
      prompt: "Here are two pictures of a child starting to talk, one relaxed and one tight. Point to the relaxed one, then show the start steps in order, by doing them or by pointing to the cards.",
      choices: ["Balloon breath, loose shoulders, short message", "Short message, then a big gulp of air", "Tight shoulders, then a loud message"],
      correct: 0,
      rubric: {
        what: "selected the relaxed start in two examples and showed a comfortable breath followed by a short message, by speech or on cards or AAC",
        notYet: "Points to the tight-start picture in both examples, or shows the message card before any breath card.",
        partly: "Selects the relaxed start in one example and orders the breath and message steps after the adult touches the balloon card.",
        yes: "Selects the relaxed start in both examples and shows breath then message in order, spoken or on cards, with no cue.",
      },
    },
  },
  "aivo.speech.k.keep-both-syllables": {
    materials: "a tray of round counters, a mat with two empty circles and picture cards for cookie, rabbit, apple, bubble and dog",
    teach:
      "Some words have two beats, like a song with two drum taps. Listen: cook-ie. I clap once for cook and once for ie. Two claps, two beats. Here is my mat with two empty circles. When I hear a two-beat word, I put one counter in each circle: cook, ie. Both circles full means both beats are there. Some words have only one beat, like 'dog'. One clap, one counter, and the second circle stays empty. You can tap the counters down while I say the word, and if you want to, you can say both beats with me, or just tap. Tapping counts.",
    guided: {
      prompt: "Listen to this word: rab-bit. I clap it with you: rab, bit. How many counters go on the mat for the word rabbit?",
      choices: ["One counter, in the first circle", "Two counters, one in each circle", "Three counters in a row"],
      correct: 1,
      hint: "Count the claps with me: rab, bit. One clap for each counter.",
    },
    practice: {
      prompt: "Here is the picture of an apple. Listen: ap-ple. Tap along if you like. Which mat shows the beats in the word apple?",
      choices: ["A mat with both circles filled", "A mat with only the first circle filled", "A mat with no counters"],
      correct: 0,
    },
    sort: {
      prompt: "Match each picture word to how many counters it fills on the mat.",
      pairs: [
        ["Bubble", "Two counters"],
        ["Cookie", "Two counters"],
        ["Dog", "One counter"],
        ["Rabbit", "Two counters"],
      ],
    },
    check: {
      prompt: "I say the word 'bubble' but I only put one counter on the mat. Look at the mat. What is missing?",
      choices: ["Nothing, one counter is enough for bubble", "A counter for the second beat, ble", "A third circle on the mat"],
      correct: 1,
    },
    reteach:
      "Let's feel the beats on our bodies first. Put your hand under your chin. Say cookie with me slowly, or just watch my mouth: cook, ie. Did your hand drop twice? Each drop is one beat. Now we walk it: step forward on cook, step again on ie. Two steps. Come back to the mat. Pick up a counter, put it down as I say cook. Pick up another, put it down as I say ie. Look, both circles have a counter. We do the same for rabbit and apple, one beat at a time. Now you put the counters down for bubble while I say the beats.",
    transfer: {
      setting: "in the block corner",
      prompt: "In the block corner we use two blocks instead of counters. I say the name of a friend in our class with two beats, like Ma-ya. Which tower shows both beats?",
      choices: ["One block standing alone", "Two blocks, one for each beat", "A pile of five blocks"],
      correct: 1,
    },
    show: {
      prompt: "Here are three picture words: cookie, rabbit, apple. I say each one slowly. Put counters on the mat for each word. Which mat is right for all three?",
      choices: ["Both circles filled for each word", "One circle filled for each word", "Both circles filled for cookie only"],
      correct: 0,
      rubric: {
        what: "matched two counters to the syllables in three familiar two-syllable words and, if chosen, tapped or said both beats in a practice word",
        notYet: "Places counters without matching them to the beats, or fills one circle for every word regardless of its length.",
        partly: "Fills both circles for two of the three words, and the third after the adult claps the beats again.",
        yes: "Fills both circles for all three words as the beats are said, with no extra clapping from the adult, and may choose to say both beats.",
      },
    },
  },
  "aivo.speech.k.pacing-board-phrases": {
    materials: "a pacing board with four felt dots in a row, a set of picture message strips and a toy train with three cars",
    teach:
      "A pacing board gives every word its own spot, like train cars in a row. Here is my board with four soft dots. My message is 'I want juice', three words. I touch the first dot for I, the second dot for want, the third dot for juice. One dot, one word, and the fourth dot stays empty because my message only has three words. There is no rush at all. I can rest between dots as long as I like. You can say the word as you touch each dot, or just touch the dots while I say the words, or press the words on your device as you touch. Any of those is the whole job.",
    guided: {
      prompt: "Our message is 'more bubbles please'. I say it slowly. Touch a dot for each word with me. How many dots did we touch?",
      choices: ["Two dots", "Three dots, one for each word", "All four dots"],
      correct: 1,
      hint: "Count the words with me on your fingers first: more, bubbles, please.",
    },
    practice: {
      prompt: "Here is the picture strip for 'big red ball'. Point to the dots to show how the words fit on the board.",
      choices: ["One dot for all three words together", "Three dots, one for big, one for red, one for ball", "Two dots, with red and ball sharing one"],
      correct: 1,
    },
    sort: {
      prompt: "Match each message to how many dots it uses on the pacing board.",
      pairs: [
        ["Stop", "One dot"],
        ["My turn", "Two dots"],
        ["I like trains", "Three dots"],
        ["Come play with me", "Four dots"],
      ],
    },
    check: {
      prompt: "A friend says 'I see cat' but touches only the first dot and keeps her finger there for the whole message. What would give each word its own spot?",
      choices: ["Touching a new dot for each word: I, see, cat", "Pressing the first dot harder", "Saying the message again louder"],
      correct: 0,
    },
    reteach:
      "Let's make the words into train cars. Here is the toy train with three cars. Our message is 'I want ball'. I put my finger on the engine and say I. I move to the next car and say want. I move to the last car and say ball. Each word rides in its own car, and the train can go as slowly as we like. Now put the train on top of the pacing board so each car sits on a dot. Lift the train away. The dots are still there, one for each word. Touch the first dot. I say I. Touch the second, I say want. You touch the third one and we finish the message together, or you press it on your device.",
    transfer: {
      setting: "at the lunch table",
      prompt: "At the lunch table there is no pacing board, so we use the four squares on your napkin instead. Your message is 'I want more milk'. How do the words go on the napkin?",
      choices: ["All four words in the first square", "One word on each of the four squares", "The last word on every square"],
      correct: 1,
    },
    show: {
      prompt: "Choose any message strip from the basket. Show each of its words on the pacing board, one dot at a time, at your own pace. Which board shows a finished three-word message?",
      choices: ["Three dots touched in order, one per word", "One dot touched for the whole message", "Two dots touched and one word left over"],
      correct: 0,
      rubric: {
        what: "mapped each word of a short untimed phrase to a separate spot on the board by pointing, speech or AAC at their own pace",
        notYet: "Touches one dot for the whole message, or touches dots without connecting them to the words being said.",
        partly: "Gives each word a dot after the adult says the message one word at a time and points to the next dot.",
        yes: "Touches a new dot for each word of the message in order, pausing as long as they want, with no pointing from the adult.",
      },
    },
  },
  "aivo.speech.k.produce-k-g-f": {
    materials: "four sound cards (cat for /k/, goat for /g/, fish for /f/, turtle for /t/), a mirror and a basket of picture cards",
    teach:
      "Every word has a first sound, the sound that comes out before the rest. Listen to 'cat': k, cat. The first sound is /k/, made at the back of the mouth. Listen to 'goat': g, goat. That is /g/, also at the back but with a hum. Listen to 'fish': fff, fish. That is /f/, teeth resting on the lip with air whooshing out. Listen to 'turtle': t, turtle. That is /t/, the tongue tapping behind the top teeth. Here are our four sound cards. When I show a picture, you point to the sound card that matches how its name begins. If trying a sound is part of your plan with me, you can make it in the mirror. Pointing is enough.",
    guided: {
      prompt: "Here is a picture of a key. Listen: k, key. Point to the sound card that matches the first sound in key.",
      choices: ["The fish card for /f/", "The cat card for /k/", "The turtle card for /t/"],
      correct: 1,
      hint: "Key and cat begin the same way, way back in the mouth.",
    },
    practice: {
      prompt: "Here is a picture of a fork. Listen to its name: fff, fork. Which sound card shows how fork begins?",
      choices: ["The goat card for /g/", "The turtle card for /t/", "The fish card for /f/"],
      correct: 2,
    },
    sort: {
      prompt: "Match each picture to the sound card for its first sound.",
      pairs: [
        ["Gate", "Goat card, /g/"],
        ["Cup", "Cat card, /k/"],
        ["Toe", "Turtle card, /t/"],
        ["Fan", "Fish card, /f/"],
      ],
    },
    check: {
      prompt: "Listen: t, table. Which picture begins with the same sound as table?",
      choices: ["Tiger", "Garden", "Feather"],
      correct: 0,
    },
    reteach:
      "Let's find the sounds with our hands before we look at pictures. Put your hand on your throat. I say /g/ for goat, and there is a little buzz under your hand. I say /k/ for cat, and there is no buzz. Now put your hand in front of your mouth. I say /f/ for fish, and long soft air blows on your hand. I say /t/ for turtle, and one quick tap of air pops out. Each sound feels different. Look in the mirror as I make each one: back of the mouth for /k/ and /g/, teeth on lip for /f/, tongue tap for /t/. Now I show you the picture of a cake. Say it with me or just listen: k, cake. Point to the card that feels like cake.",
    transfer: {
      setting: "on the playground",
      prompt: "On the playground we spot real things instead of cards. I say the name of what I see: g, gate. Which sound card from your pocket matches the start of gate?",
      choices: ["The cat card for /k/", "The goat card for /g/", "The fish card for /f/"],
      correct: 1,
    },
    show: {
      prompt: "I show you four pictures one at a time: cow, girl, foot, tooth, and say each name. Point to a sound card for each. Which set of cards matches all four?",
      choices: ["Cat, goat, fish, turtle", "Fish, cat, turtle, goat", "Turtle, turtle, fish, cat"],
      correct: 0,
      rubric: {
        what: "identified /k/, /g/, /f/ and /t/ at the start of familiar picture words by pointing or selecting, with an accessible model",
        notYet: "Points to the same sound card for every picture, or selects a card before the word is said.",
        partly: "Matches two or three of the four first sounds, with the others matched after the adult says the word slowly beside the card.",
        yes: "Matches all four first sounds to their cards after hearing each word once, and may choose to make a selected sound in the mirror.",
      },
    },
  },
  "aivo.speech.k.refuse-with-words": {
    materials: "the stop, no and all-done symbols on a strip, a tickle puppet, a feather and a bin of play choices",
    teach:
      "You get to say when a game is over. Here are three message symbols: stop, with a red hand; no, with a shaking head; all done, with hands brushing together. Watch. The puppet tickles my arm, tickle, tickle. I do not want more tickles, so I touch the stop symbol. The puppet stops right away, every time. I could also sign stop with my hands, or press stop on my device. Any of those tells the puppet the same thing. When you use stop, no, or all done, the grown-up stops too. Your message always works, and nobody is upset. Let's pick a game you like, and you can end it whenever you want.",
    guided: {
      prompt: "The puppet is bouncing on your knee and you want it to stop. Which symbol on the strip tells the puppet to stop bouncing?",
      choices: ["The more symbol with the plus sign", "The stop symbol with the red hand", "The go symbol with the green arrow"],
      correct: 1,
      hint: "Look for the red hand. That message means stop.",
    },
    practice: {
      prompt: "I hold up a block and ask, 'Want to build another tower?' You do not want to. Point to the message that tells me no.",
      choices: ["The no symbol with the shaking head", "The help symbol with the raised hand", "The more symbol with the plus sign"],
      correct: 0,
    },
    sort: {
      prompt: "Match each symbol to what it tells your play partner.",
      pairs: [
        ["Stop, red hand", "Stop this now"],
        ["No, shaking head", "I do not want that"],
        ["All done, hands brushing", "This game is finished"],
        ["More, plus sign", "Keep going"],
      ],
    },
    check: {
      prompt: "You press all done on your device while we are playing peekaboo. What should your partner do right away?",
      choices: ["Play one more round of peekaboo", "Put the blanket down and stop the game", "Ask you to say it with your voice instead"],
      correct: 1,
    },
    reteach:
      "Let's practice with something easy to stop: a feather tickling your hand. I hold the feather. Before we start, you touch the stop symbol just to show me, and I pull the feather away. See? Stop makes my hand move. Now the feather tickles, tickle, tickle. Whenever you are ready, touch stop, or sign it, or press it on your device. I stop the very second you do. We try it three times so you can feel it working. Then you choose another game from the bin, and you tell me when it is all done.",
    transfer: {
      setting: "at the swing set",
      prompt: "At the swing set a friend is pushing your swing and you want it to end. There is no symbol strip here. Which message tells your friend to stop?",
      choices: ["Smile and keep swinging quietly", "Sign stop with your hand or press stop on your device", "Hold up the more sign"],
      correct: 1,
    },
    show: {
      prompt: "Choose a play routine you like from the bin. During the game, show the message that ends it when you want it to end. Which message finishes the game?",
      choices: ["Stop, no, or all done, by symbol, sign or device", "Pointing at the toy bin", "Asking for more turns"],
      correct: 0,
      rubric: {
        what: "used a stop, no or all-done symbol, sign or device message to refuse or end one offered action in a chosen play routine, and the partner honored it",
        notYet: "Turns away or waits during the offered action without using a stop, no or all-done message.",
        partly: "Uses a stop or all-done message after the adult taps the symbol strip or models the sign.",
        yes: "Uses stop, no or all done on their own during the game and the partner ends the action at once.",
      },
    },
  },
  "aivo.speech.k.sort-beginning-sounds": {
    materials: "two sorting hoops, picture cards for sun, sock, moon, mop, bus, bear, pig and pan, and a sound bell",
    teach:
      "Some words begin the same way. Listen: sun, sock. Both start with sss. Now listen: moon, mop. Both start with mmm. Here are two hoops on the carpet. I put the sun picture in the first hoop and say sss. I put the moon picture in the second hoop and say mmm. Then I pick up the sock. Sss, sock. It begins like sun, so it goes in the sun hoop. I pick up the mop. Mmm, mop. It begins like moon, so it goes in the moon hoop. Four pictures, two hoops, each hoop full of words that start the same way. You can hand me each picture, point to its hoop, or choose the hoop on your device.",
    guided: {
      prompt: "The sun is in the first hoop and the moon is in the second hoop. Here is a picture of a sock. Listen: sss, sock. Which hoop does the sock go in?",
      choices: ["The sun hoop, because sock starts with sss", "The moon hoop, because sock starts with mmm", "Neither hoop, it stays on the carpet"],
      correct: 0,
      hint: "Listen to sun and sock one after the other. Do they start the same way?",
    },
    practice: {
      prompt: "Now the hoops have a bus and a pig. I show you four pictures: bear, pan, ball, pie. Which cards belong together with the bus?",
      choices: ["Pan and pie", "Bear and ball", "Pig and pan"],
      correct: 1,
    },
    sort: {
      prompt: "Match each picture to the hoop whose word begins the same way.",
      pairs: [
        ["Sock", "Sun hoop"],
        ["Mop", "Moon hoop"],
        ["Seal", "Sun hoop"],
        ["Mitten", "Moon hoop"],
      ],
    },
    check: {
      prompt: "A friend put the picture of a pan into the bus hoop. Listen: buh, bus. Puh, pan. What do you notice?",
      choices: ["Pan belongs with bus, they start the same", "Pan starts a different way, it belongs in the pig hoop", "Pan does not start with any sound"],
      correct: 1,
    },
    reteach:
      "Let's use just two pictures and the bell. Here is the sun. I say sss and ring the bell for the sun hoop. Here is the moon. I say mmm and ring the bell for the moon hoop. Now one new picture, a sock. I say sss, sock very slowly and stretch the first sound: sssss. Does sssss match sun or moon? You point. I ring the bell for the hoop you pick and we look at sun and sock side by side. Next the mop: mmmmop. Point again. One picture at a time, one stretched sound at a time, until all four are in a hoop.",
    transfer: {
      setting: "at the toy shelf",
      prompt: "At the toy shelf we sort real toys instead of cards. I hold up a car and a doll for the two hoops. Then I hand you a cup and a duck. Which toy goes with the car?",
      choices: ["The duck, because duck and car sound alike at the start", "The cup, because cup and car both start with k", "Both toys go with the doll"],
      correct: 1,
    },
    show: {
      prompt: "Here are four new pictures: fish, fan, tent, tie. I say each name. Sort them into two hoops so the words in each hoop start the same way. Which sort is right?",
      choices: ["Fish with tent, fan with tie", "Fish with fan, tent with tie", "All four pictures in one hoop"],
      correct: 1,
      rubric: {
        what: "sorted four pictures into two groups by their first sound, using spoken or accessible sound models, by pointing, matching or AAC",
        notYet: "Places pictures in hoops by color or by preference, or puts all four in one hoop.",
        partly: "Sorts two pictures correctly and places the other two after the adult stretches the first sound of each word.",
        yes: "Sorts all four pictures into the two correct hoops after hearing each name once, with no stretched model.",
      },
    },
  },
  "aivo.speech.k.sort-voice-habits": {
    materials: "six situation pictures, a water cup card, a quiet-break card, a wave-and-walk card and a yelling card",
    teach:
      "Our voice is like a muscle, and it can get tired. Look at this picture: a child at a loud birthday party has been shouting over the music for a long time, and now her throat feels scratchy. She has choices. She can take a sip of water. She can take a quiet break in a calmer corner. She can walk over to a friend and wave instead of shouting across the room. Shouting more and more would make her throat even more tired. Here are the choice cards: water, quiet break, wave and walk. When I show a picture, you point to a choice that helps the voice feel better. Sometimes more than one choice is a good one.",
    guided: {
      prompt: "In this picture, a boy has been yelling across the playground for a long time and his throat hurts. His water bottle is right beside him. Which card is a helpful choice for his voice?",
      choices: ["Yell even louder so everyone hears", "Take a sip from the water bottle", "Hold his breath for a long time"],
      correct: 1,
      hint: "Look at what is sitting next to him. Water helps a tired throat.",
    },
    practice: {
      prompt: "In this picture, the classroom is noisy and a girl wants to tell her friend across the room about her drawing. Which choice keeps her voice comfortable?",
      choices: ["Shout the message over and over until the friend hears", "Walk over to the friend and show the drawing up close", "Scream once very loudly"],
      correct: 1,
    },
    sort: {
      prompt: "Match each situation to a choice that is easier on the voice.",
      pairs: [
        ["Throat feels scratchy after cheering", "Sip of water"],
        ["Room is so loud nobody can hear", "Walk closer and talk"],
        ["Voice feels tired after a long game", "Quiet break"],
        ["Friend is far away on the field", "Wave and walk over"],
      ],
    },
    check: {
      prompt: "At the soccer game, Echo the puppet has cheered for every goal and now his voice is getting croaky. He wants to cheer again. What is a comfortable choice?",
      choices: ["Clap and wave his arms for the next goal", "Cheer louder than before", "Cheer in a whisper and then a yell"],
      correct: 0,
    },
    reteach:
      "Let's feel it in our own hands first. Rub your hands together hard, over and over. Do they feel warm and a bit tired? That is what a lot of yelling does to the voice. Now let your hands rest. Ahh, a break. Put your hands around a cool cup of water. That feels good. Voices like the same things: a rest and a drink. Look at just one picture: a girl shouting at a parade. Here are two cards, more yelling and sip of water. Point to the one that helps her voice. Now you pick the card for the next picture.",
    transfer: {
      setting: "in the gym",
      prompt: "In the gym the music is loud and the class is cheering. Your friend across the gym did not hear you. Which choice is kind to your voice?",
      choices: ["Keep yelling until the song ends", "Sign or gesture to your friend, or wait and tell them when the music stops", "Scream the message one big time"],
      correct: 1,
    },
    show: {
      prompt: "Here are two new situation pictures. Point to a voice-friendly choice card for each one. Which pair of choices keeps the voice comfortable?",
      choices: ["A quiet break for the hoarse child and water for the thirsty one", "Louder yelling for both children", "Water for one child and more shouting for the other"],
      correct: 0,
      rubric: {
        what: "chose a voice-friendly option such as a quiet break, water or moving closer instead of sustained yelling in illustrated situations, by pointing, signing or AAC",
        notYet: "Points to the yelling card for each situation, or picks a card before looking at the picture.",
        partly: "Chooses a voice-friendly card for one situation and for the other after the adult names the two choices aloud.",
        yes: "Chooses a voice-friendly option for each situation by pointing, signing or AAC without the choices being named.",
      },
    },
  },
  "aivo.speech.k.spot-own-bumps": {
    materials: "three feeling-cards (smooth road for easy, rocky road for bumpy, cloud for unsure), a toy car and a picture book",
    teach:
      "Talking can feel different ways, and all of them are okay. Here are three cards. The smooth road card means a word felt easy, like a car rolling along. The rocky road card means a word felt bumpy, like the car going over rocks. The cloud card means I am not sure how it felt. Watch me. I say 'My name is Echo.' Hmm, that felt smooth to me, so I touch the smooth road. Now I say a word that bumps a little: 'b-b-ball.' That felt rocky, so I touch the rocky road. Neither card is a good card or a bad card. They are just how it felt. After a turn, if you want one, you point to a card, sign it, or pick it on your device. You can pass too.",
    guided: {
      prompt: "I roll the toy car across the smooth table and say the word 'sun' in one easy roll. Which card shows how that word felt?",
      choices: ["The rocky road card", "The smooth road card", "The stop sign card"],
      correct: 1,
      hint: "The car did not bump at all. Which road has no rocks?",
    },
    practice: {
      prompt: "Now I roll the car over some pebbles and say 'p-p-puppy' with little bumps in it. Point to the card that matches how that word felt.",
      choices: ["The smooth road card", "The cloud card", "The rocky road card"],
      correct: 2,
    },
    sort: {
      prompt: "Match each feeling about a word to its card.",
      pairs: [
        ["The word rolled out easy", "Smooth road"],
        ["The word bumped a little", "Rocky road"],
        ["I did not notice how it felt", "Cloud"],
        ["The word stuck and then came out", "Rocky road"],
      ],
    },
    check: {
      prompt: "A friend takes a turn, picks the rocky road card, and asks if that means she did badly. What is true about the cards?",
      choices: ["The rocky card is the bad one", "The smooth card is the only good one", "No card is good or bad, they just show how a word felt"],
      correct: 2,
    },
    reteach:
      "Let's drive the car first and talk second. Drive the toy car across the smooth table. Smooth. Now drive it over the bumpy book cover. Bumpy. Now put the car under the cloud card where we cannot see the road at all. Unsure. The cards are just roads, not prizes. Now I read one word from the picture book, and you drive the car to the card that matches how my word felt. Then, if you want a turn, you say or point to a word from the book, and you drive the car to a card for your word, or pass. Any road is fine.",
    transfer: {
      setting: "during circle time",
      prompt: "During circle time you share one word about the weather, or hear a friend share. Afterward the teacher holds up the three cards. What do you do with them?",
      choices: ["Point to the card that shows how the word felt, or pass", "Point to the smooth card because it is the best one", "Give the cards back because sharing is over"],
      correct: 0,
    },
    show: {
      prompt: "Take a turn if you like, or listen to my word. Then choose a card for how it felt. Which choices are all allowed?",
      choices: ["Smooth, rocky, cloud, or passing", "Only the smooth road card", "Only the rocky road card"],
      correct: 0,
      rubric: {
        what: "selected an easy, bumpy or unsure card after a voluntary turn or a model, by pointing, signing or AAC, without treating any card as a good or bad score",
        notYet: "Does not choose a card or pass after the turn, or always reaches for the smooth card no matter what was modeled.",
        partly: "Chooses a card after the adult names the three choices and reminds them that no card is a score.",
        yes: "Chooses a card or passes on their own after the turn, and shows by a calm choice that the card is not a grade.",
      },
    },
  },
  "aivo.speech.k.two-symbol-messages": {
    materials: "a two-slot message strip, core symbols for want, more and go, item symbols for bubbles, ball, book and train, and a basket with those toys",
    teach:
      "Two symbols together make a clearer message than one. Here is my message strip with two empty slots. The first slot is for a general word, like want, more or go. The second slot is for an item or action, like bubbles or ball. Watch. I want the bubbles. I put want in the first slot and bubbles in the second slot: want bubbles. I show it to my partner. She reads it and hands me the bubbles. Then I check: did I get what I asked for? Yes, bubbles! If she handed me the ball instead, my message did not land, and I could show the strip again or fix the second symbol. Two symbols, then check what the partner does.",
    guided: {
      prompt: "You want the train from the basket. The first slot already says want. Which symbol goes in the second slot?",
      choices: ["The train symbol", "The bubbles symbol", "The more symbol"],
      correct: 0,
      hint: "Look in the basket for the toy you want and find its matching symbol.",
    },
    practice: {
      prompt: "Here is a two-symbol strip that says more plus ball. Your partner reads it and hands you a book. Did the partner do what the message asked?",
      choices: ["Yes, the book is what more ball means", "No, the message asked for the ball, not the book", "Yes, any toy counts"],
      correct: 1,
    },
    sort: {
      prompt: "Match each two-symbol message to what the partner should do.",
      pairs: [
        ["Want bubbles", "Hand over the bubble wand"],
        ["More ball", "Roll the ball again"],
        ["Go train", "Push the train along the track"],
        ["Want book", "Hand over the book"],
      ],
    },
    check: {
      prompt: "You want your partner to roll the ball again. Which two symbols make that message?",
      choices: ["Want and book", "More and ball", "Go and bubbles"],
      correct: 1,
    },
    reteach:
      "Let's build the message with real objects first. Put the ball itself on the second slot of the strip, right on the paper. Now the first slot needs a general word. I hold up want, more and go. You want the ball to roll again, so more fits: more ball. Show the strip to me. I roll the ball. Did the ball roll? Yes, the message worked. Now swap the real ball for the ball symbol so the strip is all symbols: more ball. Show it again. I roll the ball again. Now you choose a toy from the basket and build your own two-symbol message, and we check what I do.",
    transfer: {
      setting: "at the water table",
      prompt: "At the water table you want your partner to pour more water into your cup. Which two-symbol message says that?",
      choices: ["More and water", "Stop and cup", "Want and bubbles"],
      correct: 0,
    },
    show: {
      prompt: "Choose something from the basket you really want. Build a two-symbol message on the strip, show it to your partner, and watch what happens. Which result means the message landed?",
      choices: ["The partner gives or does exactly what the two symbols said", "The partner picks a different toy", "The partner puts the strip away"],
      correct: 0,
      rubric: {
        what: "built one two-symbol AAC request with a general word plus an item or action and checked whether the partner acted on the intended request",
        notYet: "Selects a single symbol or reaches for the toy directly, without pairing a general word with an item.",
        partly: "Builds the two-symbol message after the adult points to the empty slot, or builds it but does not look to see what the partner does.",
        yes: "Builds the two-symbol message on their own, shows it, and watches or signals whether the partner's action matched the request.",
      },
    },
  },
  "aivo.speech.k.use-core-words": {
    materials: "the AAC home page or core board with go, more and stop, a wind-up frog and a bubble machine",
    teach:
      "Your home page has three powerful words that work in almost any game: go, more and stop. Go has a green arrow and makes something start. More has a plus sign and makes something happen again. Stop has a red hand and makes something end. Watch with the wind-up frog. The frog is sitting still. I press go, and my partner lets the frog hop. The frog finishes and I want it again, so I press more, and it hops again. Now I have had enough, so I press stop, and my partner puts the frog away. Three words, three jobs. When you want something to start, happen again, or end, you find the word on your home page.",
    guided: {
      prompt: "The bubble machine is turned off and you want bubbles to begin. Which word on your home page makes the bubbles start?",
      choices: ["Stop, the red hand", "More, the plus sign", "Go, the green arrow"],
      correct: 2,
      hint: "The bubbles have not started yet. Which word starts things?",
    },
    practice: {
      prompt: "The bubbles came out and floated away, and you want another burst of bubbles. Point to the word that asks for it again.",
      choices: ["More, the plus sign", "Go, the green arrow", "Help, the raised hand"],
      correct: 0,
    },
    sort: {
      prompt: "Match each thing you want in play to the home-page word for it.",
      pairs: [
        ["Make the car start rolling", "Go, green arrow"],
        ["Have the song play again", "More, plus sign"],
        ["End the tickle game", "Stop, red hand"],
        ["Get another push on the swing", "More, plus sign"],
      ],
    },
    check: {
      prompt: "The wind-up frog is hopping and hopping, and you are finished with the frog. Which word do you choose?",
      choices: ["More, the plus sign", "Stop, the red hand", "Go, the green arrow"],
      correct: 1,
    },
    reteach:
      "Let's try one word at a time with the frog. Only the go symbol is uncovered on your board. The frog is still. Press go. I wind it and it hops. Press go again, it hops again. Now I uncover more. The frog stopped, and you want it to hop again. Press more. Hop! Now I uncover stop. The frog is hopping, and you are all finished with frogs. Press stop. I put the frog away. Now all three words are uncovered. The bubble machine is ready and off. You pick the word for what you want to happen first.",
    transfer: {
      setting: "on the playground swing",
      prompt: "On the playground swing, a grown-up is holding your swing still and waiting. You want to start swinging. Which home-page word do you find?",
      choices: ["Help, the raised hand", "Go, the green arrow", "All done, hands brushing"],
      correct: 1,
    },
    show: {
      prompt: "We play with the bubble machine. Use your home page to tell me what you want at three moments: before it starts, after the bubbles end, and when you are finished. Which order of words fits?",
      choices: ["Go, then more, then stop", "Stop, then stop, then go", "More, then go, then more"],
      correct: 0,
      rubric: {
        what: "selected go, more or stop on a familiar AAC home page or board when that action was wanted in play",
        notYet: "Reaches for the toy or waits without touching the board when a start, repeat or end is wanted.",
        partly: "Selects the matching word after the adult taps the board or asks which word fits.",
        yes: "Selects go, more or stop on their own at the moment that action is wanted, and the partner follows the message.",
      },
    },
  },
  "aivo.speech.k.voice-level-chart": {
    materials: "the class voice chart with whisper, inside voice and outside voice levels, a device volume card, and pictures of the library, classroom and playground",
    teach:
      "Different places like different sound levels. Here is our class voice chart. Level one is a whisper, soft like a mouse. Level two is an inside voice, easy to hear across a table. Level three is an outside voice, big enough to reach across the field. Look at the library picture: people are reading quietly, so the whisper fits there. The classroom picture: friends at tables working, so the inside voice fits. The playground picture: wide open and windy, so the outside voice fits. Your device has levels too. The volume card shows low, medium and high, and a quiet place might call for low volume or showing the screen. When I show a place, you point to a level on the chart or on the volume card. Then you can try that level, or just show it.",
    guided: {
      prompt: "Here is the library picture, with people reading at tables. Which chart level fits the library?",
      choices: ["Level three, the outside voice", "Level one, the whisper", "Level two, the inside voice"],
      correct: 1,
      hint: "Everyone in the library is reading. Which level is the softest?",
    },
    practice: {
      prompt: "Here is the playground picture, with children running far apart on the grass. Point to the chart level that fits there.",
      choices: ["Level one, the whisper", "Level two, the inside voice", "Level three, the outside voice"],
      correct: 2,
    },
    sort: {
      prompt: "Match each place to a fitting chart choice.",
      pairs: [
        ["Library", "Whisper or low device volume"],
        ["Classroom tables", "Inside voice or medium volume"],
        ["Playground", "Outside voice or high volume"],
        ["Nap room", "Whisper or low device volume"],
      ],
    },
    check: {
      prompt: "You use a talking device and you are in the library. Which setting on the volume card fits that place?",
      choices: ["High volume", "Low volume, or showing the screen to your partner", "Turning the device off"],
      correct: 1,
    },
    reteach:
      "Let's hear the levels before we match any pictures. I whisper 'hello' like a mouse. That is level one. Point to the mouse on the chart. I say 'hello' in my inside voice, like talking across our table. Level two. Point to it. I say 'hello' in my outside voice, like calling across the field. Level three. Now one picture only: the library. Books, quiet readers. Which level did we just hear that is soft like a mouse? Point to it. Now you can try a whisper hello with me, or set the device volume card to low, or just point. Then we do the playground.",
    transfer: {
      setting: "at the grocery store",
      prompt: "At the grocery store you are standing next to a grown-up in a busy aisle. Which chart choice fits this new place?",
      choices: ["Level three, the outside voice", "Level two, the inside voice, or medium device volume", "No sound at all"],
      correct: 1,
    },
    show: {
      prompt: "Here are the library, classroom and playground pictures. Point to a chart choice for each one, then try or show one of those levels. Which set fits all three?",
      choices: ["Whisper, inside voice, outside voice", "Outside voice for all three", "Whisper, whisper, inside voice"],
      correct: 0,
      rubric: {
        what: "matched library, classroom and playground pictures to suitable chart choices and tried or indicated one fitting voice level, AAC setting or alternative",
        notYet: "Points to the same chart level for every picture, or does not connect the chart to the pictures.",
        partly: "Matches two of the three places and the third after the adult describes what people are doing in the picture.",
        yes: "Matches all three places to fitting chart choices and tries or indicates one level on their own.",
      },
    },
  },
  "ccss.ela.k.sl.1": {
    materials: "a big picture of a farm, partner picture cards, the talking stone and a device or picture board with farm words",
    teach:
      "When we talk about a picture together, everyone gets to add something about it. Look at this farm picture: a cow, a red barn, a tractor and a puddle. My partner says, 'I see the cow.' Now it is my turn. I add something about the farm picture: I point to the tractor. That is a turn about our picture. If I talked about my shoes, that would not be about the farm. Later in the big group, the teacher asks what else we see, and I press 'barn' on my board. That is my group turn. A turn can be pointing, signing, speaking or a device message, as long as it is about our picture or story.",
    guided: {
      prompt: "Your partner looks at the farm picture and says, 'I see the cow.' Now it is your turn. Which of these is a turn about the farm picture?",
      choices: ["Pointing to the red barn", "Talking about your lunch", "Looking away and waiting"],
      correct: 0,
      hint: "Look at the farm picture. Find something in it to show your partner.",
    },
    practice: {
      prompt: "In the big group, the teacher holds up a picture of a snowy day and asks what we see. Which one is a turn about the picture?",
      choices: ["Asking to go outside to play", "Pressing 'snowman' on your board or pointing to the sled", "Telling a friend about a video game"],
      correct: 1,
    },
    sort: {
      prompt: "Match each message to whether it is about our farm picture.",
      pairs: [
        ["Pointing to the tractor", "About the farm picture"],
        ["Signing 'cow'", "About the farm picture"],
        ["Talking about a birthday party", "Not about the picture"],
        ["Pressing 'barn' on the device", "About the farm picture"],
      ],
    },
    check: {
      prompt: "You and a partner have a picture of a kitchen. Your partner points to the stove. What could your turn be?",
      choices: ["Pointing to the refrigerator in the kitchen picture", "Showing your partner a toy from your pocket", "Waiting until your partner finishes all the turns"],
      correct: 0,
    },
    reteach:
      "Let's use the talking stone so it is clear whose turn it is. We both look at just the farm picture. I hold the stone and point to the cow. Now I hand you the stone. Holding the stone means it is your turn. Look at the picture. What do you see? Point to it, sign it, or press it on your board. You pointed to the puddle! That is a farm turn. Stone back to me, I point to the barn. Stone to you. One picture, one stone, one thing you see each time. Then we take the stone to the big group and you take a turn when the teacher hands it to you.",
    transfer: {
      setting: "at the science table",
      prompt: "At the science table, the teacher sets out a real pumpkin and asks the group what we notice. Your partner says it is orange. Which is a turn about the pumpkin?",
      choices: ["Pointing to the stem or pressing 'bumpy' on your device", "Asking what is for snack", "Pointing at the window"],
      correct: 0,
    },
    show: {
      prompt: "First, look at a storybook page with a partner and take one turn about the page. Then, in the group, take one turn when the teacher asks about the story. Which pair of turns is about our story?",
      choices: ["Pointing to a character on the page, then signing 'dog' in the group", "Talking about a cartoon, then asking to go home", "Pointing to the page, then talking about shoes in the group"],
      correct: 0,
      rubric: {
        what: "took one relevant turn with a peer in a pair and one with an adult in a larger group across two topic activities, by pointing, signing, speaking or device",
        notYet: "Does not take a turn in either setting, or offers messages that are about something other than the shared picture or story.",
        partly: "Takes a relevant turn in one setting and in the other after the adult points to the picture and asks what they see.",
        yes: "Takes one relevant turn in the pair and one in the group, each about the shared picture or story, with no prompting beyond the open question.",
      },
    },
  },
  "ccss.ela.k.sl.1a": {
    materials: "the raised-hand turn picture, the listening-ears picture, a storybook about a lost mitten and a ready-to-share card",
    teach:
      "In a group, pictures tell us how to take turns talking. Here is the raised-hand picture. When the teacher holds it up, it means you can show you are ready to share by raising a hand, lifting your ready card or pressing your device button. Here is the listening-ears picture. When the teacher holds it up, it means someone else is sharing, and we leave room for their turn: we let them finish, and our ready cards stay down. Watch. The teacher shows the ears picture while Maya talks about the mitten story. I wait. Then the teacher shows the raised-hand picture. I lift my ready card. The teacher says my name, and I point to the mitten in the book. Two pictures, two jobs: wait and listen, or show I am ready.",
    guided: {
      prompt: "The teacher holds up the listening-ears picture while a friend is talking about the lost mitten. What does that picture tell you to do?",
      choices: ["Start talking about the mitten too", "Leave room and listen until the friend's turn is finished", "Leave the circle"],
      correct: 1,
      hint: "Ears are for listening. Whose turn is it right now?",
    },
    practice: {
      prompt: "Now the teacher holds up the raised-hand picture after reading a page. You want to share. Which is a way to show you are ready?",
      choices: ["Lift your ready card, raise your hand, or press your device button", "Call out the answer right away", "Tap your friend's shoulder"],
      correct: 0,
    },
    sort: {
      prompt: "Match each turn picture or signal to what we do when we see it.",
      pairs: [
        ["Raised-hand picture", "Show I am ready to share"],
        ["Listening-ears picture", "Leave room and listen"],
        ["Teacher says my name", "Take my turn"],
      ],
    },
    check: {
      prompt: "The teacher shows the raised-hand picture. Two friends lift their ready cards, and the teacher calls on Leo first. What do you do while Leo shares?",
      choices: ["Keep your card up and talk at the same time", "Rest your card and listen until Leo's turn is done", "Put the book away"],
      correct: 1,
    },
    reteach:
      "Let's practice with just the two pictures and no book yet. I hold up the ears picture. Show me listening: leave room for my turn and keep your ready card down, in the way that works for your body. Good. I hold up the raised-hand picture. Show me ready: your ready card goes up, or your hand, or your button. Now we switch back and forth a few times, ears, hand, ears, hand, so your body knows each picture. Now I open the mitten book to one page. Ears picture: I say one thing about the page. Hand picture: you show ready, I say your name, and you point to something on the page or press a word. That is your turn.",
    transfer: {
      setting: "at music time",
      prompt: "At music time, the music teacher uses the same two pictures while the group talks about a song. She holds up the raised-hand picture and asks who liked the drum part. What do you do?",
      choices: ["Start drumming on the floor", "Lift your ready card or hand and wait to be named", "Sing the song again"],
      correct: 1,
    },
    show: {
      prompt: "During our group reading, watch for the two turn pictures. Leave room when someone else is sharing, and show you are ready when the raised-hand picture appears. Which plan follows both pictures?",
      choices: ["Listen during the ears picture, signal during the hand picture, share when named", "Share whenever you have an idea", "Signal during the ears picture and talk during the hand picture"],
      correct: 0,
      rubric: {
        what: "recognized two discussion cues in a group reading, left room for another person's turn and used their own turn through an accessible signal",
        notYet: "Shares while another child is talking, or does not respond to either turn picture.",
        partly: "Responds to one of the two cues on their own and to the other after the adult points to the picture.",
        yes: "Waits during the listening cue, signals readiness during the sharing cue and takes a turn when named, with no extra reminder.",
      },
    },
  },
  "ccss.ela.k.sl.1b": {
    materials: "a pet topic card, a partner puppet named Otto, two blocks, and a picture board with pet words and feeling words",
    teach:
      "A conversation is like rolling a ball back and forth about one thing. Our topic card today is pets. Otto the puppet starts: 'I have a cat.' I roll the ball back with something about pets: I press 'dog' on my board. Otto asks, 'Is your dog big?' I roll it back again, still about my dog: I stretch my arms out wide for big. Two turns from me, both about pets. If I had answered 'dog' and then pointed at the window, the ball would have rolled away from our topic. Two messages on the same idea keeps the conversation going. You can use words, signs, pointing or your device for every turn.",
    guided: {
      prompt: "Otto says, 'I have a cat. Do you have a pet?' You press 'dog.' Otto asks, 'What color is your dog?' Which answer keeps talking about your dog?",
      choices: ["Pointing to the brown color card", "Pressing 'juice' on the board", "Pointing to the door"],
      correct: 0,
      hint: "Otto asked about your dog. Find something that tells about your dog.",
    },
    practice: {
      prompt: "The topic card is playground. Otto says he likes the slide. You sign 'swing.' Otto asks, 'Do you go high on the swing?' Which message is your second turn about swings?",
      choices: ["Signing 'cookie'", "Nodding and raising your hand up high", "Pressing 'bathroom'"],
      correct: 1,
    },
    sort: {
      prompt: "Match each second message to whether it stays on the topic of pets.",
      pairs: [
        ["Patting your leg to show the dog is soft", "Stays on pets"],
        ["Pressing 'fish' when asked about other pets", "Stays on pets"],
        ["Pointing to the snack shelf", "Leaves the topic"],
        ["Signing 'big' when asked about the cat", "Stays on pets"],
      ],
    },
    check: {
      prompt: "The topic is birthdays. Otto says he had a cake. You press 'balloons.' Otto asks, 'How many balloons?' Which answer is the second turn about birthdays?",
      choices: ["Holding up three fingers", "Pointing to the window", "Pressing 'go outside'"],
      correct: 0,
    },
    reteach:
      "Let's make the two turns easy to see with two blocks. I put the pet topic card in the middle. Otto says, 'I like my cat.' Your first turn: pick a pet word on your board, any pet. You pressed 'bird.' I put one block by the card. Otto asks something about your bird: 'Does your bird sing?' Your second turn: nod, sign yes, or press 'sing.' Second block by the card. Two blocks, both about pets. If a turn is about something else, the block goes away from the card. Now Otto starts again, and you try for two blocks by the card.",
    transfer: {
      setting: "at the art table",
      prompt: "At the art table, a classmate instead of Otto says, 'I am painting a sun.' You point to your rainbow. The classmate asks which color you like best. What keeps the conversation about painting?",
      choices: ["Pointing to the red stripe on your rainbow", "Asking to wash your hands", "Walking to the block corner"],
      correct: 0,
    },
    show: {
      prompt: "Otto picks a topic card you know well and starts talking. Give two messages that stay on the topic as Otto asks about your first answer. Which pair of turns stays together?",
      choices: ["'Dog,' then stretching arms wide when asked how big", "'Dog,' then pointing to lunch", "Pointing to the ceiling, then 'cookie'"],
      correct: 0,
      rubric: {
        what: "made two related responses in a back-and-forth exchange after a familiar topic prompt, by speech, gesture, sign or AAC",
        notYet: "Gives one message and then turns away, or gives two messages about different topics.",
        partly: "Gives a first on-topic message and a second after the adult repeats the partner's question and points to the topic card.",
        yes: "Gives two messages on the same topic in response to the partner's follow-up, without the question being repeated.",
      },
    },
  },
  "ccss.ela.k.sl.2": {
    materials: "a short picture book about a bear who loses his hat, a set of story detail cards and the question card with a question mark",
    teach:
      "After a story, we can show what happened and ask about parts that puzzled us. I read the bear story: Bear loses his red hat, looks under the bed, asks the rabbit, and finds the hat on the deer's head. Here are detail cards: a red hat, a blue boat, a rabbit, a rocket. Which ones were in our story? The red hat and the rabbit were. The boat and the rocket were not. Now, one part puzzled me: why was the hat on the deer? I hold up my question card and press 'why deer' on my board. That is asking about the unclear part. We pick a detail that happened, then we ask about one part we are not sure of.",
    guided: {
      prompt: "We just read the bear story. Here are three detail cards. Which one shows something that happened in the story?",
      choices: ["A rocket flying to the moon", "Bear looking under the bed for his hat", "A fish swimming in a bowl"],
      correct: 1,
      hint: "Think about where Bear searched for his hat.",
    },
    practice: {
      prompt: "In the story, Bear asked the rabbit about the hat, but we never found out where the rabbit went afterward. Which message asks about that unclear part?",
      choices: ["Pointing to the rabbit card and the question card together", "Pointing to the red hat card", "Closing the book"],
      correct: 0,
    },
    sort: {
      prompt: "Match each card to whether it was in the bear story.",
      pairs: [
        ["Red hat", "Happened in the story"],
        ["Rabbit", "Happened in the story"],
        ["Blue boat", "Not in the story"],
        ["Deer wearing the hat", "Happened in the story"],
      ],
    },
    check: {
      prompt: "We watch a short clip of a girl planting seeds, watering them, and then the clip ends before the plant grows. Which detail card shows something that happened in the clip?",
      choices: ["A girl eating a sandwich", "A girl watering the seeds", "A tall sunflower in bloom"],
      correct: 1,
    },
    reteach:
      "Let's go one page at a time. I open to the first page: Bear and his red hat. I put the red hat card on the page. Next page: Bear looks under the bed. I put the bed card there. Now you try: this page shows Bear and the rabbit. Which card goes here? Now I close the book and spread the cards out. Point to any card that had a page. Good. Last step, the question card. Think of one page that puzzled you. Put the question card on that card, or press a question word like 'why' or 'where' on your device. That is asking about an unclear part.",
    transfer: {
      setting: "during the class video",
      prompt: "During the class video about a fire truck, the truck drives away with its siren on, and we do not see where it goes. Which card shows a detail from the video, and what could you ask?",
      choices: ["The fire truck card, and point to the question card to ask where it went", "The school bus card, and say nothing", "The fire truck card, and ask what is for lunch"],
      correct: 0,
    },
    show: {
      prompt: "Listen to a new short story. Afterward, pick one detail card that happened, and use your voice, sign or device to ask about one part that was not clear. Which pair shows the whole task?",
      choices: ["A detail that happened, then a question about a puzzling part", "Two detail cards and no question", "A card that was not in the story, then a question"],
      correct: 0,
      rubric: {
        what: "selected a pictured detail that occurred in an accessible read-aloud or clip and asked about one unclear part by speech, sign or AAC",
        notYet: "Picks a card that was not in the story, or picks a card but does not show or send any question.",
        partly: "Picks a detail that happened and asks about an unclear part after the adult holds up the question card.",
        yes: "Picks a detail that happened and asks about an unclear part on their own, by speech, sign or device.",
      },
    },
  },
  "ccss.ela.k.sl.3": {
    materials: "a help question card, a where question card, a what question card, a puzzle with one missing piece, a jar with a tight lid and a snack basket",
    teach:
      "When something is stuck or missing, a question gets you help. Here is my puzzle, and one piece is missing. I hold up the help card and press 'help' on my board. The grown-up comes over and asks a follow-up question: 'Which piece are you missing?' I point to the empty spot in the puzzle. That is my answer. Now the grown-up knows exactly what to look for. Asking is step one; answering the follow-up is step two. You can ask with the help card, the where card, a sign or your device, and you can answer by pointing, signing, speaking or sending a message.",
    guided: {
      prompt: "Your juice box is closed and you cannot open it. Which card or message asks for the help you need?",
      choices: ["The help card or pressing 'help' on your device", "The all-done symbol", "Pointing to the window"],
      correct: 0,
      hint: "Look for the card with the raised hand. That asks for help.",
    },
    practice: {
      prompt: "You asked for help with your coat zipper. The grown-up asks, 'Is it stuck at the bottom or the top?' Which answer tells the grown-up what they need to know?",
      choices: ["Pointing to the bottom of the zipper where it is stuck", "Pointing to your shoes", "Holding up the help card again"],
      correct: 0,
    },
    sort: {
      prompt: "Match each problem to a question that gets help or information.",
      pairs: [
        ["Cannot find your backpack", "Where card or 'where' on the device"],
        ["Lid will not come off", "Help card or 'help' sign"],
        ["Do not know what is for snack", "What card or 'what' on the device"],
      ],
    },
    check: {
      prompt: "You pressed 'where' and pointed to your empty shoe cubby. The grown-up asks, 'Are you looking for your boots or your sneakers?' What do you do?",
      choices: ["Press 'where' again without choosing", "Point to the picture of the boots, or sign boots", "Walk to the snack table"],
      correct: 1,
    },
    reteach:
      "Let's practice with a problem we can see. Here is a jar with a tight lid and a cracker inside. You want the cracker. Step one: ask. Touch the help card, sign help, or press help. I come over. Step two: I ask a follow-up, 'Do you want it opened, or do you want a different snack?' You point to the jar. Now I know, and I open it. Let's do it again with the puzzle piece. Step one, ask. Step two, when I ask which piece, point to the empty space. Ask, then answer. Now you try with the snack basket.",
    transfer: {
      setting: "in the school library",
      prompt: "In the school library you want the dinosaur book but cannot see it on the shelf. You hold up the where card. The librarian asks, 'A big dinosaur book or a small one?' What is your answer?",
      choices: ["Holding your hands far apart for big, or pointing to the big-book picture", "Holding up the where card again", "Sitting down on the carpet"],
      correct: 0,
    },
    show: {
      prompt: "Here is a familiar problem: your crayon box is empty and you want to color. Ask for help your way. When I ask a follow-up question, show me your answer. Which pair completes the task?",
      choices: ["Help card, then pointing to the color you want", "Help card, then no answer", "Pointing to the window, then the help card"],
      correct: 0,
      rubric: {
        what: "used a question card, sign or AAC to request help or information in a familiar situation and pointed to or sent an answer to a follow-up question",
        notYet: "Waits or shows frustration without using a question card, sign or device message to ask.",
        partly: "Asks with a card, sign or device and answers the follow-up after the adult offers two choices to point to.",
        yes: "Asks on their own and answers the adult's follow-up question by pointing, signing, speaking or device without extra choices being offered.",
      },
    },
  },
  "ccss.ela.k.sl.4": {
    materials: "a family and school photo set, a bag of familiar objects (a cup, a ball, a shoe), and a feature board with color, size and sound words",
    teach:
      "First we show what something is, then we tell one more thing about it. Here is a photo of our classroom fish tank. I point to the fish. That is the thing I am sharing. Now the teacher asks, 'Tell me one thing about the fish.' I press 'orange' on my feature board, because our fish really is orange. One true thing about it. If I had pressed 'furry,' that would not match our fish. So it goes: show the person, place, thing or event, then add one true detail when someone asks. You can use a photo, a real object, a sign, a word or your device for both parts.",
    guided: {
      prompt: "Here is a photo of the school bus. You point to it. Now I ask, 'Tell me one thing about the bus.' Which detail is true about the school bus?",
      choices: ["It is yellow", "It is tiny like a mouse", "It flies in the sky"],
      correct: 0,
      hint: "Look closely at the bus in the photo. What color is it?",
    },
    practice: {
      prompt: "You pull the ball out of the bag and hold it up. I ask, 'What is one thing about the ball?' Which feature fits the ball?",
      choices: ["It is square", "It is round and it bounces", "It is for drinking"],
      correct: 1,
    },
    sort: {
      prompt: "Match each familiar thing to one true detail about it.",
      pairs: [
        ["Our class fish", "Orange"],
        ["The school bus", "Yellow"],
        ["The fire drill bell", "Loud"],
        ["The nap mat", "Soft"],
      ],
    },
    check: {
      prompt: "Here is a photo of the playground slide. You point to it. I ask, 'Tell me about the slide.' Which detail is accurate?",
      choices: ["It is tall and smooth", "It is wet like the ocean", "It is a place to eat lunch"],
      correct: 0,
    },
    reteach:
      "Let's hold the real thing while we talk about it. Take the cup out of the bag. Put it in your hands. That is the thing. Now feel it: is it hard or soft? Hard. Look at it: what color? Blue. Here are two feature cards, hard and soft. Point to the one that matches the cup in your hand. Now the shoe. Hold it. Is it big or small next to your foot? Point to the size card that fits. When the real thing is in your hands, the true detail is easy to find. Now pick the last object from the bag and show me one true thing about it.",
    transfer: {
      setting: "on the field trip bus",
      prompt: "On the field trip bus, you look out the window and point to a cow in a field. Your partner asks, 'What is one thing about that cow?' Which detail could be true?",
      choices: ["It is black and white with spots", "It has wings like a bird", "It is as small as a bug"],
      correct: 0,
    },
    show: {
      prompt: "Pick one photo or object you know well and show me what it is. Then I ask you to tell one thing about it. Which answer finishes the task?",
      choices: ["A true feature of the thing you showed, like its color, size or sound", "The name of a different object", "A feature that does not match the thing"],
      correct: 0,
      rubric: {
        what: "identified a familiar person, place, thing or event and supplied an accurate feature after a prompt, using pictures, objects, signs, speech or AAC",
        notYet: "Shows the item but does not add any feature when asked, or adds a feature that does not match the item.",
        partly: "Adds an accurate feature after the adult offers two feature cards to choose from.",
        yes: "Identifies the item and adds one accurate feature on their own when asked, in any mode.",
      },
    },
  },
  "ccss.ela.k.sl.5": {
    materials: "a drawing of a house, crayons, sticker details (a door, a sun, a dog, a tree), small blocks and a message strip that says 'my house'",
    teach:
      "A picture can show a detail that words alone leave out. Here is my message: 'my house.' Here is my drawing of my house: just a square with a roof. The grown-up asks, 'What else is at your house?' I choose the dog sticker and put it beside the door, because a dog lives at my house. Then I point to the dog sticker and show which part of my message it is: this dog is the new part of 'my house.' I added a detail you could not know from just the words. You can choose a sticker, draw with a crayon, or build the detail with blocks, and then point to show what your new piece tells about.",
    guided: {
      prompt: "Your drawing shows a house with no door. The grown-up asks, 'How do you get inside your house?' Which sticker adds that detail?",
      choices: ["The sun sticker", "The door sticker", "The dog sticker"],
      correct: 1,
      hint: "Think about what you walk through to go inside.",
    },
    practice: {
      prompt: "You added a tree sticker next to your house. The grown-up asks what the new part shows. Which answer tells them what the tree is about?",
      choices: ["Pointing to the tree and signing or pressing 'tree in my yard'", "Pointing to the roof", "Covering the tree sticker with your hand"],
      correct: 0,
    },
    sort: {
      prompt: "Match each added picture detail to the part of the message it shows.",
      pairs: [
        ["Dog sticker by the door", "A pet at my house"],
        ["Yellow sun crayon above the roof", "A sunny day at my house"],
        ["Three block people in front", "People in my family"],
        ["Blue wavy lines beside the house", "A pool at my house"],
      ],
    },
    check: {
      prompt: "Your message is 'my birthday.' Your drawing shows a cake. The grown-up asks how old you turned. Which drawing adds that detail?",
      choices: ["Drawing five candles on the cake", "Coloring the cake a different color", "Drawing a car next to the cake"],
      correct: 0,
    },
    reteach:
      "Let's build the detail with blocks before drawing it. Your message is 'my house.' Here is the house drawing. I ask, 'Who lives there with you?' Pick up one block for each person. Three blocks? Put them in front of the house. Now point to the blocks and tell me with words, sign or device what they show: 'my family.' That is the new part. Now let's turn the blocks into a drawing: draw one line for each person right where the blocks were. Point to your drawing and show me what it tells. You added something I could not know from 'my house' alone.",
    transfer: {
      setting: "at the zoo mural",
      prompt: "At the zoo mural, your message is 'the elephant.' The teacher asks what the elephant was doing when you saw it. Which drawing adds that detail?",
      choices: ["Drawing water spraying from the trunk", "Drawing a second elephant exactly the same", "Drawing a bigger frame around the mural"],
      correct: 0,
    },
    show: {
      prompt: "Share a familiar message about something you know, like your room or your pet. When I ask for one more thing, add a sticker, drawing or block detail, and show me what part of your message it tells about. Which completes the task?",
      choices: ["A new visual detail, plus pointing to show what it tells", "A copy of the picture you already had", "A detail with no sign of what it shows"],
      correct: 0,
      rubric: {
        what: "chose, drew or built a visual feature that added a new detail to a familiar description and indicated which part of the message it shows",
        notYet: "Adds a sticker or mark without connecting it to the question, or does not show what it stands for.",
        partly: "Adds a fitting visual detail and names what it shows after the adult points to it and asks.",
        yes: "Adds a fitting visual detail and points to or names what part of the message it shows without being asked twice.",
      },
    },
  },
  "ccss.ela.k.sl.6": {
    materials: "feeling-cards (happy, tired, excited, sad), a partner puppet named Bea, and a thought bubble card with a check mark",
    teach:
      "When we share a feeling, we want our partner to really get it. Here are feeling-cards: happy, tired, excited, sad. I feel excited about the field trip, so I hold up the excited card and bounce a little. Then I check: did Bea get my message? Bea says, 'You feel tired?' That is not what I meant. So I show the excited card again and point to it slowly. Bea says, 'Oh, excited!' Now she got it. Sharing is step one. Checking that your partner got the right message is step two, and if they did not, you can show it another way: a card, a sign, your device, or comfortable words. Every way is a good way.",
    guided: {
      prompt: "You feel tired and you hold up the tired card to Bea. Bea says, 'You feel happy?' Did Bea get your message?",
      choices: ["Yes, happy and tired are the same", "No, so show the tired card again or sign tired", "Yes, so put the card away"],
      correct: 1,
      hint: "Think about which card you held up. Is that what Bea said?",
    },
    practice: {
      prompt: "You press 'I like the slide' on your device and Bea says, 'You like the slide!' What does that tell you about your message?",
      choices: ["Bea got the message, the check is done", "Bea did not get it, so press it again", "Bea wants a different message"],
      correct: 0,
    },
    sort: {
      prompt: "Match what Bea says back to whether your message landed.",
      pairs: [
        ["Bea names the feeling you showed", "Message landed"],
        ["Bea names a different feeling", "Show it again another way"],
        ["Bea shrugs and looks puzzled", "Show it again another way"],
        ["Bea repeats your device message", "Message landed"],
      ],
    },
    check: {
      prompt: "You sign 'sad' and Bea just shrugs and looks puzzled. Which is a good next step?",
      choices: ["Hold up the sad card so Bea can see it", "Give up on sharing the feeling", "Sign something different instead"],
      correct: 0,
    },
    reteach:
      "Let's make the check into a little game with the thought bubble card. You pick a feeling-card for how you feel right now and show it to Bea. Bea has to guess by pointing to a card. If Bea points to the same card, we put the check mark in the thought bubble: message landed! If Bea points to a different card, no check mark yet, so you show your feeling a second way, maybe a sign or a face. We keep going until the check mark goes up. The goal is Bea pointing to the same card you meant. Now you choose a card and we start.",
    transfer: {
      setting: "with a classmate at recess",
      prompt: "At recess, a classmate instead of Bea is your partner. You show the happy card and the classmate says, 'You are sad?' What do you do?",
      choices: ["Show the happy card again and smile, or press 'happy' on your device", "Walk away without a message", "Agree even though you feel happy"],
      correct: 0,
    },
    show: {
      prompt: "Share one thought or feeling with Bea in the way that is most comfortable for you. Then find out if Bea got it. Which shows both steps?",
      choices: ["Sharing a feeling, then checking what Bea thinks you said", "Sharing a feeling and then turning away", "Waiting for Bea to guess without sharing"],
      correct: 0,
      rubric: {
        what: "shared one thought or feeling by comfortable speech, sign, picture or AAC and checked whether the partner identified the message",
        notYet: "Shares a message and looks away, or does not share a thought or feeling in any mode.",
        partly: "Shares a feeling and checks the partner's response after the adult asks if the partner understood.",
        yes: "Shares a feeling, watches or asks for the partner's response, and reshares another way if the partner named something different, all without a reminder.",
      },
    },
  },
};
