/**
 * K lesson sources — music (k12w2-music-k-8, Cadence).
 * Authored per skill against the catalogue evidence statements; see README.md.
 * Every task is read aloud; the child answers by pointing, tapping, matching, moving or
 * playing. Singing and playing quality are never scored — participation and matching are.
 */
export const lessons = {
  "aivo.music.k.compare-two-pitches": {
    materials: "a xylophone with a low bar and a high bar, and the up and down arrow cards",
    teach:
      "Some notes sound high like a little bird, and some sound low like a big bear. Listen while I play two notes on the xylophone. First note... second note. Did the second note climb up, higher like the bird, or drop down, lower like the bear? If it went higher, I point to the arrow that points up. If it went lower, I point to the arrow that points down. I can ask to hear the two notes again as many times as I want before I choose.",
    guided: {
      prompt: "Listen. I play the low bar, then the high bar: bong... ting! The second note sounded higher, like the bird. Which arrow card shows that?",
      choices: ["The arrow pointing up", "The arrow pointing down", "The arrow pointing sideways"],
      correct: 0,
      hint: "Think about the bird up in the tree. Did the second note sound like the bird or the bear?",
    },
    practice: {
      prompt: "Here are two more notes. The first one is the high ting, and the second one is the low bong. Which way did the second note move?",
      choices: ["Up, higher", "Down, lower", "It stayed the same"],
      correct: 1,
    },
    sort: {
      prompt: "Match what you hear to the arrow card that shows it.",
      pairs: [
        ["Second note sounds like the little bird", "Up arrow"],
        ["Second note sounds like the big bear", "Down arrow"],
        ["Low bong then high ting", "Up arrow"],
        ["High ting then low bong", "Down arrow"],
      ],
    },
    check: {
      prompt: "I play the two notes with a little bell this time: a low ring, then a higher ring. You can hear it once more. Which card do you point to?",
      choices: ["The down arrow", "The sideways arrow", "The up arrow"],
      correct: 2,
    },
    reteach:
      "Let's use our hands to feel the notes before we choose a card. Put your hand on your knee. I play the low bong, so your hand stays low on your knee, like the bear. Now I play the high ting, and your hand floats up to your shoulder, like the bird flying up. Your hand went up, so the second note went up, and the up arrow is our card. Now I play a high note and then a low note. Show me with your hand first, then point to the arrow.",
    transfer: {
      setting: "with the singing voice",
      prompt: "This time there are no bars. I sing two sounds with my voice: a low 'ooo' like a foghorn, then a high 'ooo' like a mouse. Which arrow shows where the second sound went?",
      choices: ["Down arrow", "Up arrow", "No arrow, the sounds were the same"],
      correct: 1,
    },
    show: {
      prompt: "Listen to the two notes I play on the xylophone, and hear them again if you want. I play the high bar, then the low bar. Point to the arrow that shows where the second note went.",
      choices: ["The up arrow", "The down arrow", "Both arrows"],
      correct: 1,
      rubric: {
        what: "pointed to the up or down arrow that matches where the second of two clearly separated notes moved",
        notYet: "Points to an arrow before the second note plays, or picks the same arrow for every pair.",
        partly: "Chooses the right arrow after the adult replays the notes and hums bird-high or bear-low.",
        yes: "Listens to both notes, asks for a replay if wanted, and points to the matching arrow on their own.",
      },
    },
  },
  "aivo.music.k.create-sound-pattern": {
    materials: "a drum, a shaker, a triangle, a wood block, and four picture cards of them on a strip",
    teach:
      "Today you are the composer, the person who decides what the music will be. Here are four instruments: drum, shaker, triangle, wood block. Each one has its own picture card. I choose four sounds and put the cards on the strip in order: drum, drum, shaker, triangle. Now I play my pattern by touching each card and making that sound: boom, boom, shh-shh, ting. Then I play it again, the very same order, and it sounds the same both times. The cards help me remember my own pattern.",
    guided: {
      prompt: "You put your four cards on the strip: shaker, drum, shaker, triangle. You played it once. Now you play it again. Which sounds do you make?",
      choices: ["Drum, shaker, drum, triangle", "Shaker, drum, shaker, triangle", "Triangle, triangle, drum, shaker"],
      correct: 1,
      hint: "Touch each card on your strip, left to right, and make its sound as you touch it.",
    },
    practice: {
      prompt: "A friend's strip shows wood block, triangle, drum, drum. The first time she played it that way. The second time she played drum, drum, wood block, triangle. Did her pattern come back the same?",
      choices: ["Yes, the drums were in it both times", "No, the sounds came in a different order", "No, she needs more than four sounds"],
      correct: 1,
    },
    sort: {
      prompt: "Match each sound to the picture card that stands for it on the pattern strip.",
      pairs: [
        ["Boom from the drum", "Drum card"],
        ["Shh-shh from the shaker", "Shaker card"],
        ["Ting from the triangle", "Triangle card"],
        ["Tock from the wood block", "Wood block card"],
      ],
    },
    check: {
      prompt: "You want your pattern to start with the quiet shaker and end with the ringing triangle, with two drum booms in the middle. Which strip is yours?",
      choices: ["Triangle, drum, drum, shaker", "Drum, shaker, drum, triangle", "Shaker, drum, drum, triangle"],
      correct: 2,
    },
    reteach:
      "Let's build the pattern one card at a time and play as we go. Pick one instrument you like. Put its card in the first box and play that sound once. Pick the next one, card in the second box, now play box one and box two. Keep going until all four boxes have a card. Now put your finger on box one and play the whole strip slowly: touch, play, touch, play. Rest. Do it one more time with your finger leading. Same cards, same order, same pattern. You put the first card down.",
    transfer: {
      setting: "with body sounds",
      prompt: "No instruments this time. Your four sound cards are a clap, a stomp, a knee pat and a tongue click. You lay them out as stomp, clap, clap, click and perform it. What do you do to bring your pattern back?",
      choices: ["Perform stomp, clap, clap, click again from the cards", "Mix the cards up and perform the new order", "Perform only the two claps"],
      correct: 0,
    },
    show: {
      prompt: "Choose four sounds, lay their cards on the strip, and play your pattern two times. Which is a pattern that came back the same?",
      choices: ["Four cards played in the same order both times", "Four cards played, then the cards swapped and played again", "Three sounds the first time and four the second time"],
      correct: 0,
      rubric: {
        what: "chose four sounds, showed their order with cards, and played that same order twice",
        notYet: "Plays sounds freely without laying cards, or the second playing follows a different order from the strip.",
        partly: "Lays the cards and repeats the order when the adult touches each card to lead the way.",
        yes: "Lays four cards, plays the sequence, and plays it again in the same order using only their own cards.",
      },
    },
  },
  "aivo.music.k.echo-short-patterns": {
    materials: "two pairs of rhythm sticks and a quiet rest card",
    teach:
      "An echo gives back exactly what it heard. I tap a short call on my sticks, and you tap it back the same way after I finish. Listen: tap, tap. Now your turn: tap, tap. Longer call: tap, tap, shh, tap. The shh is a rest, a little silent space where no sound happens, and the echo keeps that quiet space too. I will always play my call twice first so you can hear it well, and you start your echo whenever you are ready.",
    guided: {
      prompt: "I tap tap, tap, tap, then a silent rest. Which echo gives back my call?",
      choices: ["Tap, tap, tap, rest", "Tap, rest, tap, tap", "Tap, tap, tap, tap"],
      correct: 0,
      hint: "Count the taps you heard on your fingers, then count how many you tapped back. Did you save a space for the quiet?",
    },
    practice: {
      prompt: "Listen two times: tap, rest, tap, rest. Now echo it when you are ready. Which echo is right?",
      choices: ["Tap, tap, rest, rest", "Tap, rest, tap, rest", "Tap, tap, tap, tap"],
      correct: 1,
    },
    sort: {
      prompt: "Match each call to the echo that gives it back exactly.",
      pairs: [
        ["Call: tap, tap", "Echo: tap, tap"],
        ["Call: tap, rest, tap, tap", "Echo: tap, rest, tap, tap"],
        ["Call: tap, tap, tap, rest", "Echo: tap, tap, tap, rest"],
      ],
    },
    check: {
      prompt: "I tap a four-beat call on the drum: boom, boom, rest, boom. A friend echoes boom, boom, boom, boom. What did the echo miss?",
      choices: ["The rest, the quiet beat before the last boom", "One extra boom", "It was too soft"],
      correct: 0,
    },
    reteach:
      "Let's make the rest something we can see. Put the sticks on your lap. Four beats means four little pats on the floor with my hand: pat, pat, pat, pat. Now I show the call: tap, tap, hands up open for the rest, tap. See my open hands? That is the quiet beat. Now you copy with your hands only, no sticks: tap, tap, open hands, tap. Good, the quiet was in it. Now pick up your sticks and tap the same call.",
    transfer: {
      setting: "with a sound button",
      prompt: "On the tablet there is a drum button. I play a call: boom, rest, boom, rest. You press the button to echo me. Which pressing gives back the call?",
      choices: ["Press, press, press, press", "Press, wait, press, wait", "Press, press, wait, wait"],
      correct: 1,
    },
    show: {
      prompt: "I tap a two-beat call, and then a four-beat call with one rest, each twice. You echo each call when you are ready. My four-beat call has two taps, then a quiet beat, then one more tap. Which echo gives it back?",
      choices: ["Tap, tap, rest, tap", "Tap, rest, tap, rest", "Tap, tap, tap, rest"],
      correct: 0,
      rubric: {
        what: "recreated two-beat and four-beat calls, including the rest, in order at a comfortable pace",
        notYet: "Taps along while the call is playing, or taps a different number of sounds than the call.",
        partly: "Echoes the two-beat call alone and the four-beat call after the adult shows open hands for the rest.",
        yes: "Waits for the call to finish, then taps each sound and rest in order for both calls without a model.",
      },
    },
  },
  "aivo.music.k.echo-sol-mi": {
    materials: "two xylophone bars, a blue high bar and a green low bar, with matching sticker cards",
    teach:
      "Cuckoo birds sing with only two notes: a higher one and a lower one. On our xylophone the blue bar is the higher note and the green bar is the lower note. Listen to my call: blue, green, cu-ckoo. Now I send it back: blue, green. Sometimes my call turns around: green, blue, blue. The echo has to use the same bars in the same order. You can sing it or play it, and you start whenever you are ready.",
    guided: {
      prompt: "My call is blue, green, cu-ckoo, high then low. You send it back on your bars. Which bars do you tap?",
      choices: ["Green, then blue", "Blue, then green", "Blue, blue, blue"],
      correct: 1,
      hint: "Watch which bar my stick touches first. Yours touches the same color first.",
    },
    practice: {
      prompt: "Now I sing a new call with three sounds: high, high, low, like 'yoo-hoo, you'. Which bar order gives the call back?",
      choices: ["Blue, blue, green", "Green, green, blue", "Blue, green, blue"],
      correct: 0,
    },
    sort: {
      prompt: "Match the call you hear to the bars that give it back.",
      pairs: [
        ["High then low", "Blue then green"],
        ["Low then high", "Green then blue"],
        ["High, high, low", "Blue, blue, green"],
        ["Low, low, high", "Green, green, blue"],
      ],
    },
    check: {
      prompt: "I play green, blue, green: low, high, low. A friend echoes blue, green, blue. Did the echo match my call?",
      choices: ["Yes, the same two bars were used", "No, every note is turned around", "Yes, it had three notes"],
      correct: 1,
    },
    reteach:
      "Let's put the two notes in our bodies first. The high blue note lives up by your head, so tap your head when you hear it. The low green note lives down on your knees, so tap your knees. I sing: high, low. You tap: head, knees. Again: low, low, high. You tap: knees, knees, head. Now move to the bars. The blue bar is head, the green bar is knees. I sing high, low, and you play blue, green. Now you echo one call on the bars.",
    transfer: {
      setting: "on the pitch pads",
      prompt: "On the tablet there are two pads: a tall pad for the high note and a short pad for the low note. I sing a call: low, high, high. Which pads do you press to echo it?",
      choices: ["Tall, tall, short", "Short, tall, tall", "Short, short, tall"],
      correct: 1,
    },
    show: {
      prompt: "Listen to my two-note call on the blue and green bars: blue, green, blue. When you are ready, send it back on your bars or with your voice. Which order is the echo?",
      choices: ["Blue, green, blue", "Green, blue, green", "Blue, blue, green"],
      correct: 0,
      rubric: {
        what: "reproduced the note order of a modeled sol-mi call using bars, pads, voice, or selected playback",
        notYet: "Plays or sings two notes but the high and low come in a different order from the call.",
        partly: "Gives back the right order after the adult points to each bar in turn.",
        yes: "Starts when ready and gives back the same high-low order without pointing or a second model.",
      },
    },
  },
  "aivo.music.k.keep-beat-sticks": {
    materials: "a pair of rhythm sticks and a short recorded song",
    teach:
      "Every song has a heartbeat inside it called the steady beat. It keeps going, even, like walking feet: step, step, step, step. Listen to the song and watch my sticks: tap, tap, tap, tap. My taps do not follow the words, they follow the walking feet, and they do not stop until the song ends. If the song is slow, my taps are slow; the beat stays even. You can tap sticks together, pat your knees, or press a pad, and we can pick a song that is short enough to tap all the way through.",
    guided: {
      prompt: "The song is playing and we are tapping the beat together: tap, tap, tap, tap. The words get bunched up and busy in the middle. What do your sticks do?",
      choices: ["Stop tapping until the words calm down", "Keep the same even tap, tap, tap", "Tap on every word"],
      correct: 1,
      hint: "Feel the walking feet, not the words. Step, step, step, step.",
    },
    practice: {
      prompt: "Three friends tap sticks during the song. One taps even, even, even until the end. One taps a burst of taps and then stops. One taps only at the start. Who kept the steady beat?",
      choices: ["The friend who tapped a burst and stopped", "The friend who tapped only at the start", "The friend who tapped even until the end"],
      correct: 2,
    },
    sort: {
      prompt: "Match what you see to whether it is keeping the steady beat.",
      pairs: [
        ["Even taps from the first word to the last", "Steady beat"],
        ["Taps that stop in the middle of the song", "Not steady yet"],
        ["Knee pats that stay even all through", "Steady beat"],
        ["A jumble of taps with no space between", "Not steady yet"],
      ],
    },
    check: {
      prompt: "We tap the beat on our knees to a slow lullaby. Someone taps lots of taps bunched together. What should the taps be like for this slow song?",
      choices: ["Slow and even, like slow walking feet", "Bunched together with no space", "One tap at the very end"],
      correct: 0,
    },
    reteach:
      "Let's find the beat with our whole bodies first. Stand up or sit tall. The song plays and I say step, step, step, step, and we march our feet in place, even and gentle. Our feet are the beat. Now sit, keep your feet stepping, and let your hands pat your knees at the same time as your feet. Feet and hands together, step-pat, step-pat. Now pick up the sticks and let them tap where your hands were patting. Try the first line of the song with your sticks.",
    transfer: {
      setting: "with the pulse pad",
      prompt: "On the tablet you choose a pulse track that blinks a light on every beat, and a longer song. Your pad taps go with the blinking light. Which tapping shows you kept the pulse through the whole song?",
      choices: ["One press each time the light blinks, until the song ends", "Many presses between the blinks", "Presses only when you like a word in the song"],
      correct: 0,
    },
    show: {
      prompt: "Pick a short song and your sticks, knee pats or pad. Keep the steady beat from the beginning to the end. Which picture shows what the beat should look like?",
      choices: ["Taps that start and then fade out in the middle", "Evenly spaced taps from the first note to the last", "Taps that only follow the words"],
      correct: 1,
      rubric: {
        what: "kept regular beat events going through a complete short song with sticks, body percussion or a pad",
        notYet: "Taps at the start and stops, or taps with no even spacing while the song plays.",
        partly: "Keeps the beat even while the adult taps alongside, drifting when the adult stops.",
        yes: "Keeps even beat taps from the first line to the last on their own, matching the song's pulse.",
      },
    },
  },
  "aivo.music.k.match-dynamic-cards": {
    materials: "a tablet with paired sound clips and four picture cards: big speaker, small speaker, rabbit, turtle",
    teach:
      "Music can change in two different ways, and we have a card for each. Loud and quiet is one way: the big speaker card means louder, the small speaker card means quieter. Fast and slow is the other way: the rabbit card means the beats come closer together, faster; the turtle card means the beats are spread out, slower. Listen to two clips of the same drum. Clip one: boom, boom, boom. Clip two: BOOM, BOOM, BOOM, the same spacing but bigger. Only the loudness changed, so I pick the big speaker card. The volume always stays comfortable for your ears.",
    guided: {
      prompt: "Here are two shaker clips. Both have the same quiet sound, but in the second clip the shakes come much closer together. Which card shows what changed?",
      choices: ["The big speaker card", "The rabbit card", "The turtle card"],
      correct: 1,
      hint: "Did your ears hear a bigger sound, or did the shakes just come closer together?",
    },
    practice: {
      prompt: "Two bell clips. Same spacing between the rings, but the second clip is so soft you lean in to hear it. Which card matches the second clip?",
      choices: ["Small speaker card", "Rabbit card", "Big speaker card"],
      correct: 0,
    },
    sort: {
      prompt: "Match what changed between the two clips to its picture card.",
      pairs: [
        ["Second clip is louder, same spacing", "Big speaker"],
        ["Second clip is softer, same spacing", "Small speaker"],
        ["Second clip's beats come closer together, same loudness", "Rabbit"],
        ["Second clip's beats spread far apart, same loudness", "Turtle"],
      ],
    },
    check: {
      prompt: "Two drum clips. In the second, the booms are spread far apart with long waits between them, but each boom is just as loud as before. Which card?",
      choices: ["Big speaker card", "Small speaker card", "Turtle card"],
      correct: 2,
    },
    reteach:
      "Let's feel the two changes with our bodies so they stay apart. Loud and quiet live in our arms: big wide arms for loud, tiny close arms for quiet. Fast and slow live in our feet: feet stepping close together for fast, feet stepping with long waits for slow. I play the two clips. Ask yourself one question at a time. First, arms: did it get bigger or smaller? Second, feet: did the beats bunch up or spread out? Only one of these changed. Show me with arms or feet, then pick that card.",
    transfer: {
      setting: "with a singing clip",
      prompt: "Now the clips are a person singing la, la, la. In clip two the la's come quicker, close together, but the voice is just as loud as in clip one. Which card do you point to?",
      choices: ["Rabbit card", "Turtle card", "Big speaker card"],
      correct: 0,
    },
    show: {
      prompt: "Listen to the pair of clips. Only one thing changes. Point to the card that shows the change in the second clip. For the pair where the drum gets much bigger with the same spacing, which card?",
      choices: ["Rabbit card", "Big speaker card", "Turtle card"],
      correct: 1,
      rubric: {
        what: "matched paired clips that differ only in loudness or only in tempo to the louder/quieter or faster/slower symbol",
        notYet: "Picks a speed card when the loudness changed, or picks the same card for every pair.",
        partly: "Picks the right card after the adult asks the arms question and the feet question.",
        yes: "Hears the pair and points to the matching card for both loudness pairs and tempo pairs without prompting.",
      },
    },
  },
  "aivo.music.k.move-to-changes": {
    materials: "a recorded pulse track that slows or gets quieter partway, two move cards, and the turtle and small speaker cue cards",
    teach:
      "Dancers listen for changes and move differently when the music changes. First you choose two moves, like marching and swaying. The music starts with a steady pulse and you do move one, marching. Keep listening. When the pulse slows down, or the sound gets quieter, that is your cue: switch to move two, swaying. After the music stops, point to the card that tells what changed: the turtle for slowing down, or the small speaker for getting quieter. If you are seated, your moves can be arm marching and head swaying, or two animations you pick on the tablet.",
    guided: {
      prompt: "You chose marching and swaying. The drum pulse is going along and you march. Then the pulse gets slower and slower. What do you do?",
      choices: ["Keep marching the same way", "Switch to swaying", "Sit down and stop"],
      correct: 1,
      hint: "Listen to the drum. Are the beats still coming the same way as at the start?",
    },
    practice: {
      prompt: "The music began loud with you tapping your knees. Then it got quiet, so you switched to gentle finger wiggles. Which card tells what the music did?",
      choices: ["Turtle card for slower", "Small speaker card for quieter", "Rabbit card for faster"],
      correct: 1,
    },
    sort: {
      prompt: "Match what happened in the music to what you do or the cue card that names it.",
      pairs: [
        ["The beats spread out and came slower", "Turtle card"],
        ["The sound got softer and softer", "Small speaker card"],
        ["Nothing has changed yet", "Keep doing move one"],
      ],
    },
    check: {
      prompt: "A friend picks two animations on the tablet: a jumping frog and a sleeping cat. The frog jumps while the pulse is steady. The pulse slows down, but the frog keeps jumping. What should have happened?",
      choices: ["The frog should jump bigger", "The cat should start when the pulse slowed", "The music should start over"],
      correct: 1,
    },
    reteach:
      "Let's practice the switch with just our hands before adding the music. Hand one is tapping on the table, that is move one. Hand two is a slow wave, that is move two. I say 'steady' and you tap. I say 'change' and you wave. Good. Now the music does the talking instead of me. Tap while the pulse stays steady. The moment you notice it slowing, or getting quieter, wave. When it ends, I hold up the turtle and the small speaker, and you point to the one that happened. Try it with just the drum track.",
    transfer: {
      setting: "at the parachute",
      prompt: "Everyone holds the parachute. While the music is loud, you shake it high. The music gets quieter and quieter. What do you do, and which card do you point to after?",
      choices: ["Keep shaking high and point to the turtle", "Switch to slow low ripples and point to the small speaker", "Let go of the parachute and point to the rabbit"],
      correct: 1,
    },
    show: {
      prompt: "Choose your two moves. Do move one while the pulse is steady, switch to move two when it changes, then point to the card that names the change. In this track the pulse slows down. Which card?",
      choices: ["Small speaker card", "Rabbit card", "Turtle card"],
      correct: 2,
      rubric: {
        what: "switched from the first chosen move to the second when the pulse slowed or the sound fell, and picked the symbol for the change",
        notYet: "Does move one through the whole track, or switches moves at a moment when the music did not change.",
        partly: "Switches moves when the adult says 'now', or switches on their own but needs help picking the cue card.",
        yes: "Switches to move two during the change on their own and points to the matching cue card.",
      },
    },
  },
  "aivo.music.k.play-to-dynamic-cues": {
    materials: "one hand drum and two cue cards: a big circle and a small circle",
    teach:
      "A drum can speak in a big voice and a small voice. This big circle card means play loud, a strong boom that fills the room but does not hurt our ears. This small circle card means play soft, a gentle tap you can barely hear. I keep the same drum the whole time; only my hand changes. I hold up the big card: BOOM, BOOM. I hold up the small card: tip, tip. Watch the card, and let the size of the circle tell your hand what size sound to make.",
    guided: {
      prompt: "I hold up the small circle card. You are holding the drum. What sound do you make?",
      choices: ["A gentle, soft tap", "A big, strong boom", "No sound at all"],
      correct: 0,
      hint: "Small circle, small sound. Make your hand as gentle as the little circle.",
    },
    practice: {
      prompt: "I show the big circle, then the big circle again, then the small circle. Which sounds do you play on your drum?",
      choices: ["Soft, soft, loud", "Loud, loud, soft", "Loud, soft, loud"],
      correct: 1,
    },
    sort: {
      prompt: "Match each card to the sound it asks for on the same shaker.",
      pairs: [
        ["Big circle card", "Strong, loud shake"],
        ["Small circle card", "Gentle, soft shake"],
        ["Card turned face down", "Hands still, no shake"],
      ],
    },
    check: {
      prompt: "A friend sees the big circle and plays a boom you can hear across the room. Then she sees the small circle and plays a boom just as big. What should the second sound have been?",
      choices: ["Even bigger than the first", "A soft tap, clearly smaller than the first", "The same as the first"],
      correct: 1,
    },
    reteach:
      "Let's find the two sounds in our hands before we look at any cards. Put your hand flat on the drum. Push it like you are pushing a heavy door: that is loud. Now touch the drum like you are petting a sleeping kitten: that is soft. Heavy door, kitten. Heavy door, kitten. Now I add the cards. Big circle means heavy door. Small circle means kitten. I hold one up and you make the matching hand. Try two cards with me.",
    transfer: {
      setting: "on the tablet drum",
      prompt: "On the tablet, the drum button plays louder when you press hard and softer when you press lightly. I hold up the small circle, then the big circle. How do you press?",
      choices: ["Light press, then hard press", "Hard press, then light press", "Hard press both times"],
      correct: 0,
    },
    show: {
      prompt: "Keep the drum you have. I hold up cards one at a time: big, small, small, big. Play a sound for each. Which row of sounds matches the cards?",
      choices: ["Soft, loud, loud, soft", "Loud, loud, soft, soft", "Loud, soft, soft, loud"],
      correct: 2,
      rubric: {
        what: "played two clearly different, comfortable sound levels on one instrument in response to big and small cue cards",
        notYet: "Plays the same level for both cards, or changes instruments instead of changing the sound.",
        partly: "Plays loud for big and soft for small after the adult models the hand or names the card aloud.",
        yes: "Looks at each card and plays a clearly loud or clearly soft sound on the same instrument without a model.",
      },
    },
  },
  "aivo.music.k.point-to-instrument": {
    materials: "a hand drum, a shaker and a triangle, a screen to hide them, and their three picture cards",
    teach:
      "Every instrument has its own voice. Let's meet them. The drum says boom, deep and round, when I pat it. The shaker says shh-shh, like rain on a roof, when I shake it. The triangle says ting, bright and ringing, when I tap it with its little stick. Now I hide all three behind the screen and play just one. I listen: shh-shh. That is the rain sound, the shaker, so I point to the shaker picture. Take all the time you need; the sound can come again.",
    guided: {
      prompt: "Behind the screen I play one instrument. You hear a deep, round boom. Which picture do you point to?",
      choices: ["The triangle picture", "The drum picture", "The shaker picture"],
      correct: 1,
      hint: "Which instrument did you pat with your hand to make a boom?",
    },
    practice: {
      prompt: "Now from behind the screen comes a bright ting that rings on and on. Which instrument made it?",
      choices: ["The shaker", "The drum", "The triangle"],
      correct: 2,
    },
    sort: {
      prompt: "Match each hidden sound to the picture of the instrument that made it.",
      pairs: [
        ["Deep round boom", "Drum"],
        ["Shh-shh like rain", "Shaker"],
        ["Bright ring that lasts", "Triangle"],
      ],
    },
    check: {
      prompt: "I play two hidden sounds in a row: first shh-shh, then boom. Which two pictures do you point to, in order?",
      choices: ["Shaker, then drum", "Drum, then shaker", "Triangle, then drum"],
      correct: 0,
    },
    reteach:
      "Let's hold each instrument while we hear it, so our hands remember the sound. Hold the drum. Pat it: boom. Say boom. Now hold the shaker. Shake it: shh-shh. Say shh. Now the triangle. Tap it: ting. Say ting. Now I take them behind the screen, but you keep your three pictures in front of you. I play one. If you hear boom, touch the drum picture. If shh, the shaker. If ting, the triangle. You hear a sound as many times as you like before you touch. Here comes one.",
    transfer: {
      setting: "with the kitchen band",
      prompt: "Now three new things hide behind the screen: a pot lid, a jar of rice, and a metal spoon on a glass. You hear a soft shh-shh, rice sliding around. Which picture is it?",
      choices: ["The pot lid", "The jar of rice", "The spoon on the glass"],
      correct: 1,
    },
    show: {
      prompt: "I play one of the three hidden instruments. Listen as many times as you need, then point to its picture or the real instrument. The sound is a ting that keeps ringing. Which one?",
      choices: ["Triangle", "Drum", "Shaker"],
      correct: 0,
      rubric: {
        what: "matched each hidden drum, shaker or triangle sound to its object or picture",
        notYet: "Points to a picture before the sound plays, or chooses the same picture no matter which sound is heard.",
        partly: "Matches two of the three sounds, or matches all three after the adult plays each one in view first.",
        yes: "Matches all three hidden sounds to the right picture or object, asking for replay as needed, with no reminder.",
      },
    },
  },
  "aivo.music.k.read-icon-rhythms": {
    materials: "a four-box rhythm strip with short line and long line icons, a key card, and rhythm sticks",
    teach:
      "Pictures can tell us how long to make a sound. This key card shows a short line: it means one beat, a tap that is done right away, 'ta'. The long line means two beats, a sound that stretches across two boxes, 'ta-aa'. Here is a strip with four boxes: short, short, long. I keep a soft beat in my foot and tap each picture as I come to it: ta, ta, ta-aa. The long line gets a longer sound, and my stick waits in the air for its second beat. We choose a slow enough beat that the pictures are easy to follow.",
    guided: {
      prompt: "The strip shows a long line and then two short lines. The key says short is one beat, long is two. Which rhythm do you tap?",
      choices: ["Ta, ta, ta-aa", "Ta-aa, ta, ta", "Ta, ta, ta, ta"],
      correct: 1,
      hint: "Look at the first picture. Is it the long line? Then the first sound stretches.",
    },
    practice: {
      prompt: "A new strip: short, long, short. Which sounds does it ask for?",
      choices: ["Ta, ta-aa, ta", "Ta-aa, ta-aa", "Ta, ta, ta-aa"],
      correct: 0,
    },
    sort: {
      prompt: "Match each icon from the key card to the sound it tells you to make.",
      pairs: [
        ["Short line", "One beat, ta"],
        ["Long line", "Two beats, ta-aa"],
        ["Two short lines together", "Ta, ta"],
        ["Two long lines together", "Ta-aa, ta-aa"],
      ],
    },
    check: {
      prompt: "The strip shows four short lines in a row. A friend taps ta, ta-aa, ta. Which part of the strip did he not follow?",
      choices: ["He made the second sound long when the picture was short", "He tapped too quietly", "He should have tapped only once"],
      correct: 0,
    },
    reteach:
      "Let's walk the strip with a finger first. Put your finger on box one and say what you see: short. Say ta and lift your finger. Box two: short, ta. Box three and four share one long line, so your finger slides across both boxes while you say ta-aa, long. Now do it with your sticks and your finger together: tap on the short, tap and hold the stick up for the long while the long line goes by. Short is quick, long stretches. Now you tap the strip once, your own pace.",
    transfer: {
      setting: "on the sequencer app",
      prompt: "On the tablet, a strip shows long, short, short with the same key. You tap the boxes to program the drum, and the app plays it back. Which playback matches the strip?",
      choices: ["Boom, boom, boo-oom", "Boo-oom, boom, boom", "Boom, boom, boom, boom"],
      correct: 1,
    },
    show: {
      prompt: "Here is a four-beat strip: short, short, long, with the key beside it. Keep a gentle beat and tap the strip at your own pace. Which rhythm does the strip ask for?",
      choices: ["Ta-aa, ta, ta", "Ta, ta, ta, ta", "Ta, ta, ta-aa"],
      correct: 2,
      rubric: {
        what: "followed a four-beat icon strip with the stated one-beat and two-beat key to produce the indicated duration pattern",
        notYet: "Taps once for every icon with the same length, or taps without looking at the strip.",
        partly: "Makes the long icon longer after the adult slides a finger across the strip with them.",
        yes: "Reads the strip left to right and taps short icons as one beat and long icons as two at a chosen pace, unaided.",
      },
    },
  },
  "aivo.music.k.same-or-different": {
    materials: "a xylophone, a drum, and two cards: twin stars for same and a star with a moon for different",
    teach:
      "Sometimes a little sound pattern comes back exactly as it was, and sometimes something in it changes. Listen to the drum: boom, boom, ba-boom. Now listen again: boom, boom, ba-boom. It came back the same, so I hold up the twin stars card. Here is another pair on the xylophone: low, high, high. Then: low, high, low. The last note dropped down, so something changed, and I hold up the star and moon card. If you are not sure, we listen to both patterns again.",
    guided: {
      prompt: "Pattern one on the drum: tap, tap, tap. Pattern two: tap, tap, tap. Did it come back the same or different?",
      choices: ["Different, one tap was added", "Same, nothing changed", "Different, it got slower"],
      correct: 1,
      hint: "Count the taps in each pattern on your fingers. Same number, same spaces?",
    },
    practice: {
      prompt: "Pattern one on the xylophone: high, high, low. Pattern two: high, low, low. Which card do you hold up?",
      choices: ["Twin stars, same", "Star and moon, different", "No card, they were not patterns"],
      correct: 1,
    },
    sort: {
      prompt: "Match each pair of patterns to the card that tells about it.",
      pairs: [
        ["Boom, ting, boom and then boom, ting, boom", "Twin stars, same"],
        ["Low, high and then high, low", "Star and moon, different"],
        ["Tap, tap, rest, tap and then tap, tap, rest, tap", "Twin stars, same"],
        ["Tap, tap, tap and then tap, ta-aa", "Star and moon, different"],
      ],
    },
    check: {
      prompt: "Pattern one: ta, ta, ta-aa. Pattern two: ta, ta, ta, ta. You may hear them both again. Which card?",
      choices: ["Star and moon, different, because the long sound became two short ones", "Twin stars, same, because both used the drum", "Twin stars, same, because both had sounds"],
      correct: 0,
    },
    reteach:
      "Let's catch the change with our hands. I play pattern one on the xylophone, and you show each note with your hand: low is knee, high is shoulder. Knee, shoulder, shoulder. Now pattern two, hands again: knee, shoulder, knee. Did your hand go the same places? The last one was different, shoulder then knee. So the star and moon card. If every hand place had been the same, twin stars. Now listen to a drum pair and tap each sound on the table so you can count them. Then choose your card.",
    transfer: {
      setting: "with two sung phrases",
      prompt: "I sing a tiny tune: la, la, lee. Then I sing it again: la, la, lee. Same voice, same notes, same rhythm. Which card do you pick?",
      choices: ["Star and moon, different", "Twin stars, same", "Both cards"],
      correct: 1,
    },
    show: {
      prompt: "Listen to two short patterns, as many times as you want. Hold up twin stars if the second one came back the same, or star and moon if something changed. Pattern one: boom, ting, ting. Pattern two: boom, boom, ting. Which card?",
      choices: ["Twin stars, same", "Both cards at once", "Star and moon, different"],
      correct: 2,
      rubric: {
        what: "indicated same or different for two short patterns where changed examples differ in one clear pitch or rhythm feature",
        notYet: "Holds up a card before the second pattern finishes, or holds up the same card for every pair.",
        partly: "Chooses correctly after the adult replays the pair and shows the notes with hand places.",
        yes: "Listens to both patterns, uses replay if wanted, and chooses the matching card on their own for same and for changed pairs.",
      },
    },
  },
  "aivo.music.k.sequence-sound-cards": {
    materials: "a recording of three or four instrument sounds in a row, picture cards of each instrument, and a path board with numbered footprints",
    teach:
      "A picture path shows what we heard, in order, from the first sound to the last. Our path board has footprints: one, two, three, four. Listen to the recording: boom, ting, shh-shh. Three sounds. The first was the drum, so the drum card goes on footprint one. Then the triangle on footprint two. Then the shaker on footprint three. Now I play the recording again and touch each card as its sound comes: boom, drum card; ting, triangle card; shh, shaker card. If a card does not match its sound when I check, I move it.",
    guided: {
      prompt: "The recording plays: shh-shh, boom, ting. You put the shaker card on footprint one. Which card goes on footprint two?",
      choices: ["The drum card", "The triangle card", "Another shaker card"],
      correct: 0,
      hint: "Listen again. After the shh-shh, what sound came next?",
    },
    practice: {
      prompt: "A friend built this path for the recording boom, boom, ting: drum, triangle, drum. On the replay, the second boom plays while her finger is on the triangle card. What should she do?",
      choices: ["Leave it, two drums is enough", "Swap the triangle and the second drum card so the path matches", "Take all the cards off"],
      correct: 1,
    },
    sort: {
      prompt: "Match each footprint to the card that belongs there for the recording ting, shh-shh, boom, ting.",
      pairs: [
        ["Footprint one", "Triangle card"],
        ["Footprint two", "Shaker card"],
        ["Footprint three", "Drum card"],
        ["Footprint four", "Triangle card"],
      ],
    },
    check: {
      prompt: "The recording has four sounds: boom, shh-shh, shh-shh, ting. Which path is right?",
      choices: ["Drum, shaker, shaker, triangle", "Shaker, shaker, drum, triangle", "Drum, shaker, triangle, triangle"],
      correct: 0,
    },
    reteach:
      "Let's build the path one sound at a time with the pause button. Play the recording and pause after the very first sound. What did you hear? Boom. Find the drum card and put it on footprint one. Play, pause after the second sound. Ting. Triangle card on footprint two. Play, pause after the third. Shh. Shaker on footprint three. Now play the whole thing without pausing and walk your finger along the path, one footprint per sound. Did each footprint get its own sound? You pause and place the next one.",
    transfer: {
      setting: "with animal sounds",
      prompt: "Now the recording has animals instead of instruments: moo, quack, woof. You have a cow, a duck and a dog card and the same footprint path. Which path matches, first to last?",
      choices: ["Duck, cow, dog", "Cow, duck, dog", "Dog, cow, duck"],
      correct: 1,
    },
    show: {
      prompt: "Listen to the recording and build its path with your cards, then check each footprint on the replay. The recording is ting, boom, shh-shh, boom. Which path did you build?",
      choices: ["Triangle, drum, shaker, drum", "Drum, triangle, shaker, drum", "Triangle, shaker, drum, drum"],
      correct: 0,
      rubric: {
        what: "built a picture path matching a card to each sound of a three- or four-event recording and checked each position on replay",
        notYet: "Places cards without listening, or lays the right cards in a different order and does not check.",
        partly: "Places the cards correctly with the adult pausing after each sound, or fixes the order only when the adult points to a footprint.",
        yes: "Builds the full path in order and checks each footprint on the replay, fixing any card on their own.",
      },
    },
  },
  "aivo.music.k.show-dynamic-changes": {
    materials: "a recording of a drum roll that grows and fades, and two balloon cards: filling up and letting air out",
    teach:
      "Music can grow louder a little at a time, like a balloon slowly filling up, or fade softer a little at a time, like a balloon letting its air out. Listen to the drum roll: it starts as a whisper and grows and grows until it is big. As it grows, my hands spread wider and wider apart. When the music fades, my hands come closer and closer together. Here is a tricky part: if a tune climbs up high but stays the same loudness, my hands do not spread, because high is not the same as loud. You can show the change with your hands, a slider on the tablet, or the balloon cards.",
    guided: {
      prompt: "The shaker starts very soft and gets louder and louder over a long slow stretch. What do your hands do while it plays?",
      choices: ["Stay still in your lap", "Spread wider and wider apart", "Come closer and closer together"],
      correct: 1,
      hint: "Is the balloon filling up or letting its air out? Make your hands do what the balloon does.",
    },
    practice: {
      prompt: "The whole class hums one big sound, and the teacher waves them softer and softer until the room is quiet. Which balloon card shows what happened?",
      choices: ["Balloon filling up", "Balloon letting air out", "Balloon staying the same"],
      correct: 1,
    },
    sort: {
      prompt: "Match what the music does to the gesture or card that shows it.",
      pairs: [
        ["Drum roll grows from whisper to big", "Hands spread apart, balloon filling"],
        ["Bell ringing fades until it is gone", "Hands come together, balloon emptying"],
        ["Tune climbs higher but stays the same loudness", "Hands stay the same width"],
      ],
    },
    check: {
      prompt: "A xylophone plays notes going up and up, low to high, but every note is the same loudness. A friend spreads his arms wider and wider. What should his arms have done?",
      choices: ["Spread even wider", "Stayed the same width, because only the pitch changed", "Closed all the way"],
      correct: 1,
    },
    reteach:
      "Let's hold a balloon card and move with just one change at a time. The music grows. I hold the filling-up balloon and we breathe in, chests getting bigger, hands moving apart, slowly, slowly. Freeze. Now the music fades. Flip to the emptying balloon, breathe out, hands drifting closer, slowly. Now I play a tune that climbs high but stays soft. Watch my hands: they do not move, because loud and quiet did not change. Now you try with the drum roll that grows, hands following the sound.",
    transfer: {
      setting: "with the tablet slider",
      prompt: "On the tablet you hold a slider. A trumpet recording starts big and bold and slowly fades to nothing. Which way does your finger move the slider while it plays?",
      choices: ["Up toward loud a little at a time", "It stays in the middle", "Down toward quiet a little at a time"],
      correct: 2,
    },
    show: {
      prompt: "Listen to the recording and follow the change with your hands, the slider or a balloon card. In this recording the cymbal starts soft and grows to a big crash. Which shows the change?",
      choices: ["Hands spreading apart as it grows", "Hands closing together as it grows", "Hands bouncing up and down"],
      correct: 0,
      rubric: {
        what: "followed a gradual loudness change with an expanding or contracting gesture, slider or direction symbol, without treating rising pitch as rising loudness",
        notYet: "Moves hands in a way unrelated to the loudness, or spreads them for every sound including a climbing tune at one loudness.",
        partly: "Follows the change in the right direction once the adult starts the gesture alongside them.",
        yes: "Spreads or closes the gesture or slider in the direction of the loudness change throughout, on their own, and keeps still for pitch-only changes.",
      },
    },
  },
  "aivo.music.k.show-long-short": {
    materials: "a triangle, a wood block, and two line cards: a long line and a short dot",
    teach:
      "Some sounds stretch out for a long time, and some are over in a blink. Tap the triangle: tiiiing, it rings and rings. That is a long sound, and I show it by sliding my arm slowly through the air like a long ribbon, or by picking the long line card. Tap the wood block: tock. It is done right away. That is a short sound, and I show it with a quick little chop of my hand, or the short dot card. If arm movements are hard today, you can drag a finger slowly or briefly across the tablet to draw the sound instead.",
    guided: {
      prompt: "I hum one sound and hold it: mmmmmmm, for a long, long time. Which card shows that sound?",
      choices: ["The short dot card", "The long line card", "A card with three dots"],
      correct: 1,
      hint: "Did the sound stop right away, or did it keep going while you listened?",
    },
    practice: {
      prompt: "I tap the wood block: tock. Then I tap the triangle and let it ring: tiiiing. Which arm movements show the two sounds in order?",
      choices: ["A quick chop, then a long slow ribbon slide", "A long slow slide, then a quick chop", "Two quick chops"],
      correct: 0,
    },
    sort: {
      prompt: "Match each sound to the card that shows how long it lasts.",
      pairs: [
        ["Triangle ringing on and on", "Long line"],
        ["Wood block tock", "Short dot"],
        ["A whistle held for a long breath", "Long line"],
        ["One quick clap", "Short dot"],
      ],
    },
    check: {
      prompt: "A friend hears a long gong sound that fades slowly, and he makes a quick chop with his hand. What does the gong sound really need?",
      choices: ["Two quick chops", "A slow arm slide that lasts as long as the ringing", "A tap on his knee"],
      correct: 1,
    },
    reteach:
      "Let's make the sound and the movement happen at the same time. Hold your arm out. I tap the triangle and your arm slides slowly, slowly, and stops only when the ringing stops. Long sound, long slide. Now I tap the wood block, and your hand does one tiny chop, done. Short sound, short chop. Again, triangle, slide until it is quiet. Wood block, chop. Now I play one and you choose the long line or the short dot card after your arm shows me. Let's do the triangle together.",
    transfer: {
      setting: "on the tablet trace",
      prompt: "On the tablet, you draw a line with your finger while the sound plays. A siren sound goes on for a long slide and then a drum tock pops once. What do your two lines look like?",
      choices: ["Two short dots", "A long line, then a tiny dot", "A tiny dot, then a long line"],
      correct: 1,
    },
    show: {
      prompt: "I play a long sound and a short sound, one after another. Show each one with your arm, a finger trace or a card. For a wood block tock followed by a long triangle ring, which cards do you pick in order?",
      choices: ["Short dot, then long line", "Long line, then short dot", "Long line, then long line"],
      correct: 0,
      rubric: {
        what: "matched sustained and brief sounds to long and short gestures, line cards or symbols while keeping their relative durations",
        notYet: "Uses the same gesture or card for every sound, or moves before the sound plays.",
        partly: "Shows long and short correctly after the adult moves alongside or asks whether the sound kept going.",
        yes: "Shows long sounds with a long gesture or card and short sounds with a short one, in order, without a model.",
      },
    },
  },
  "aivo.music.k.sounds-for-story": {
    materials: "a short picture story about a rainy walk, a drum, a shaker, and two cue cards: a rain cloud and a thunder flash",
    teach:
      "Stories can have their own music. In this story, two things keep happening: rain falls, and thunder rumbles. We pick a sound for each. The shaker goes shh-shh like rain, so the shaker belongs to the rain cloud card. The drum goes boom like thunder, so the drum belongs to the thunder card. I read the story, and when I hold up the rain cloud, you shake the shaker. When I hold up the thunder flash, you play the drum. Your sound makes the story come alive, and you can use a switch or a helper's hand if that is easier.",
    guided: {
      prompt: "We agreed: shaker for the rain cloud, drum for the thunder flash. I read 'and then the rain began to fall' and hold up the rain cloud card. What do you play?",
      choices: ["The drum", "The shaker", "Both at once"],
      correct: 1,
      hint: "Look at the card. Which instrument did we say belongs to the rain cloud?",
    },
    practice: {
      prompt: "The story says 'a big thunder rumbled across the sky' and the thunder flash card goes up. Which sound happens?",
      choices: ["Boom on the drum", "Shh-shh on the shaker", "Ting on the triangle"],
      correct: 0,
    },
    sort: {
      prompt: "Match each story cue to the instrument sound we chose for it.",
      pairs: [
        ["Rain cloud card", "Shaker shh-shh"],
        ["Thunder flash card", "Drum boom"],
        ["A page with no cue card", "No sound, just listen"],
      ],
    },
    check: {
      prompt: "A new story has a cat who purrs and a door that slams. You choose the shaker for the purring cat and the drum for the slamming door. The cat card comes up. Which instrument do you play?",
      choices: ["The drum", "The shaker", "The triangle"],
      correct: 1,
    },
    reteach:
      "Let's practice the two cues before we open the book. Put the shaker by the rain cloud card and the drum by the thunder card, right next to each other on the table. I hold up a card with no story yet: rain cloud. You look at the card, look at what is beside it, and shake. Thunder flash. Look, find the drum beside it, boom. Rain cloud. Thunder. Rain cloud. Now the story starts, slowly, and I hold each card up a little longer. You play on the next card.",
    transfer: {
      setting: "at the puppet show",
      prompt: "At the puppet show, the puppet hops and the puppet sneezes. You choose the wood block for hopping and the triangle for sneezing. The sneeze card goes up. What do you play?",
      choices: ["Wood block tock", "Drum boom", "Triangle ting"],
      correct: 2,
    },
    show: {
      prompt: "Choose two instruments for the two events in our story and show me which goes with which card. Then play each sound when its card comes up during the reading. If you chose the shaker for rain and the drum for thunder, what plays on the thunder card?",
      choices: ["The shaker", "The drum", "Nothing plays"],
      correct: 1,
      rubric: {
        what: "assigned two instrument sounds to two story events and played each on its agreed picture cue",
        notYet: "Plays either instrument whenever a card appears, or plays during the reading without waiting for a cue.",
        partly: "Plays the right instrument when the adult points to it beside the card, or matches one event alone.",
        yes: "Chooses the two sounds, then plays the agreed instrument on each cue card through the story without pointing.",
      },
    },
  },
  "aivo.music.k.trace-melodic-contour": {
    materials: "a xylophone, a stairs picture with climbing, falling and flat arrow cards, and a crayon path sheet",
    teach:
      "A tune takes a path, like walking on stairs. Each new note can step up, step down, or stay on the same step. Listen on the xylophone: low, higher, higher. My hand climbs up, up. Now: high, lower, lower. My hand steps down, down. And: same, same, same. My hand slides flat, level. We have three arrows: climbing, falling, flat. After each note I can hold up the arrow that says where the tune went, or draw the path with a crayon: up, down, or straight across.",
    guided: {
      prompt: "I play three notes: low, then higher, then higher again. Which path shows that tune?",
      choices: ["A line going up like stairs", "A line going down", "A flat, level line"],
      correct: 0,
      hint: "Did your hand want to climb up like going upstairs?",
    },
    practice: {
      prompt: "Here is a tune: high, lower, lower, lower, like coming down the slide. Which arrows go with it, after the first note?",
      choices: ["Climbing, climbing, climbing", "Falling, falling, falling", "Flat, flat, flat"],
      correct: 1,
    },
    sort: {
      prompt: "Match each pair of notes in the tune to the arrow that shows the move.",
      pairs: [
        ["A note then a higher note", "Climbing arrow"],
        ["A note then a lower note", "Falling arrow"],
        ["A note then the very same note again", "Flat arrow"],
      ],
    },
    check: {
      prompt: "Listen: boo, boo, boo, three times the same note, then one note that jumps up high. Which arrows show the tune, in order?",
      choices: ["Flat, flat, climbing", "Climbing, climbing, flat", "Falling, flat, flat"],
      correct: 0,
    },
    reteach:
      "Let's climb pretend stairs with our hands. I play one note, and your hand rests on the table, that is the first step. Next note is higher: your hand lifts to the next step, a little higher in the air. Next note is the same: your hand stays on its step, flat, does not move. Next note lower: your hand steps down. Up means higher, flat means same, down means lower. Now I play four notes, slowly, and your hand makes the stairs. After that, you pick arrows that match the stairs your hand made.",
    transfer: {
      setting: "with a hummed tune",
      prompt: "I hum a tune with no xylophone: a hum, then a higher hum, then that same higher hum again, then a low hum. Which crayon path matches?",
      choices: ["Up, down, up", "Up, flat, down", "Flat, flat, flat"],
      correct: 1,
    },
    show: {
      prompt: "Listen to a short tune and show its path with your hand, arrows or a crayon line. The tune is: a note, a lower note, the same lower note again, then a higher note. Which path?",
      choices: ["Up, flat, down", "Flat, down, up", "Down, flat, up"],
      correct: 2,
      rubric: {
        what: "represented each move in a short melody as up, down or same with hand motion, arrows, a drawn path or selections",
        notYet: "Moves the hand or picks arrows without connection to the notes, or shows every move as up.",
        partly: "Shows up and down correctly and the repeated note after the adult asks whether the note changed.",
        yes: "Shows each upward, downward and repeated move correctly, in order, with hands, arrows or a drawn path, unprompted.",
      },
    },
  },
};
