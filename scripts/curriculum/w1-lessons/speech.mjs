/**
 * Wave 1 lesson sources — Grade 1 & Grade 2 Speech and Communication
 * (k12w2-speech-k-8, Echo).
 *
 * SLP-grounded, neurodiversity-affirming lessons:
 *   - Never grades how a child's speech sounds or requires smooth/fluent speech.
 *   - Honors AAC devices, paper boards, sign, gesture, eye gaze, switch scan,
 *     and passing on every turn.
 *   - Includes `targetPhonemes` on sound-awareness skills and interactive
 *     bin-sorting pairs (`[item, targetBinLabel]`) for every `sort` step.
 */
export const lessons = {
  // ─────────────────────────────── GRADE 1 ───────────────────────────────

  "aivo.speech.1.answer-with-device": {
    materials: "an AAC device or core-plus-topic board with Yes, No, and classroom object buttons, plus a red umbrella and puzzle pieces",
    teach:
      "Your communication device or picture board is your real voice for answering questions about what is happening right around us. Some questions ask for a Yes or No button, like 'Is it raining outside the window?' Other questions begin with 'what' and ask for a naming or action button, like 'What is Echo holding?' Look closely at what is right in front of you first, then find the button that answers that exact question. You can tap, point, use eye gaze, or use your switch at your own unhurried pace.",
    guided: {
      prompt: "Look at the art table where Maya is rolling green clay instead of stacking blocks. Your partner asks, 'Is Maya playing with blocks?' Which button on your device answers that question?",
      choices: [
        "Tap the No button",
        "Tap the red paint button",
        "Tap the snack time button",
      ],
      correct: 0,
      hint: "The question asks whether Maya is using blocks right now, so it needs a Yes or No answer.",
    },
    practice: {
      prompt: "At the snack counter, Mr. Lee sets down a bowl of crisp apple slices right beside you and asks, 'What is inside this bowl?' Which choice on your board answers his question?",
      choices: [
        "Select the Yes button",
        "Select the apple slices button",
        "Select the swing set button",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each classroom question into the bin that shows which kind of button answers it best.",
      pairs: [
        ["Are the classroom lights turned on?", "Yes or No button bin"],
        ["What color coat is hanging on hook four?", "Detail word button bin"],
        ["Is the fish tank bubbling right now?", "Yes or No button bin"],
        ["What toy is sitting under the rug?", "Detail word button bin"],
      ],
    },
    check: {
      prompt: "During puppet time, Bear Puppet starts pretending to munch a plastic carrot right in front of you. Echo asks, 'What is Bear Puppet doing?' Which AAC response matches right now?",
      choices: [
        "Press the No button",
        "Press the sleeping button",
        "Press the eating carrot buttons",
      ],
      correct: 2,
    },
    reteach:
      "Let's slow down and match the question word to the board corner. Put a green star sticker next to Yes and No at the top of the board. When someone asks an 'Is it...' or 'Are you...' question about right here, look up at the green star for Yes or No. When someone asks a 'What...' question, look at the object or action pictures right beside you—like 'shaker' or 'drum' in the music corner. One question, one look around the room, then one calm selection.",
    transfer: {
      setting: "in the school garden",
      prompt: "In the school garden, you hold a blue watering can over tomato plants and a classmate asks, 'What are you using?' Which device choice gives the clearest answer?",
      choices: [
        "Tap the Maybe button",
        "Tap the watering can button",
        "Tap the backpack button",
      ],
      correct: 1,
    },
    show: {
      prompt: "On the reading rug, you finish a dinosaur puzzle and your teacher asks, 'Are you done with the puzzle?' Which board choice answers her question about right now?",
      choices: [
        "Pick the Yes button",
        "Pick the giraffe button",
        "Pick the music room button",
      ],
      correct: 0,
      rubric: {
        what: "used preferred AAC or board to give a yes-or-no answer and select a matching item or action for a nearby what question",
        notYet: "Selects an unrelated picture button or does not indicate a Yes, No, or nearby detail choice after modeling.",
        partly: "Answers either the yes-or-no question or the what question accurately with one pointing cue toward the board section.",
        yes: "Independently selects an accurate Yes or No response and an accurate nearby detail button using preferred AAC access.",
      },
    },
  },

  "aivo.speech.1.comment-not-just-request": {
    materials: "an AAC device or communication board with core words (I, like, it, look, silly, big, cool), a bubble wand, and picture cards",
    teach:
      "Communication boards are not only for asking for snacks or toys—they are also for sharing what you notice and how you feel! When a giant soap bubble floats past the ceiling fan, you can put two or three symbols together to comment, like 'look + big' or 'I + like + it.' Notice the difference: asking says 'want bubble,' while commenting shares an observation or opinion with a friend just for fun. Every way you build that noticing message counts.",
    guided: {
      prompt: "You and Jordan watch sparkly green paint swirl across a big tray in art class. You do not need more paint—you just want to share your opinion with Jordan. Which message shares a noticing?",
      choices: [
        "Give me paint",
        "I like green",
        "Open snack box",
      ],
      correct: 1,
      hint: "Look for a two- or three-symbol message that tells what you think or notice instead of asking to get something.",
    },
    practice: {
      prompt: "The classroom guinea pig wiggles its nose and crunches a tall lettuce leaf while you and Sam watch. Which multi-symbol message lets Sam know what you noticed?",
      choices: [
        "Want more juice",
        "Need my jacket",
        "It looks funny",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each multi-symbol AAC message into either the Noticing or Opinion bin or the Asking for Something bin.",
      pairs: [
        ["That tower tall", "Noticing or Opinion bin"],
        ["Want blue crayon", "Asking for Something bin"],
        ["I love music", "Noticing or Opinion bin"],
        ["More apple please", "Asking for Something bin"],
      ],
    },
    check: {
      prompt: "A long row of wooden dominoes tumbles down with a loud clatter during block play. Which three-symbol AAC message comments on what just happened?",
      choices: [
        "That went fast",
        "Give me blocks",
        "Help open lid",
      ],
      correct: 0,
    },
    reteach:
      "Let's practice with crunchy orange leaves outside the window. Hold up two picture cards: a Request Basket card (for getting things you want) and a Speech-Bubble Sparkle card (for sharing ideas you notice). When you press 'I + want + cracker,' that goes in the Request Basket. When you press 'look + crunchy + leaf' or 'I + like + orange,' that goes on the Sparkle card! You can share noticing messages during books, games, and walks whenever you want to connect.",
    transfer: {
      setting: "by the hallway fish tank",
      prompt: "While waiting by the hallway fish tank, you spot a tiny golden fish hiding inside a castle decoration. Which AAC combination shares that observation with your classmate?",
      choices: [
        "Want lunch now",
        "Turn off light",
        "Look small fish",
      ],
      correct: 2,
    },
    show: {
      prompt: "A toy train zooms under a cardboard bridge and pops out the other side during shared play. Which symbol message shares a noticing or opinion without asking for an object?",
      choices: [
        "Give me train",
        "It goes cool",
        "Need bathroom break",
      ],
      correct: 1,
      rubric: {
        what: "combined two or three AAC symbols during a shared activity to share an observation or opinion without making a request",
        notYet: "Activates only a single symbol or selects a requesting phrase instead of an observation or opinion.",
        partly: "Builds a two-symbol noticing message after a partner models one example on the board.",
        yes: "Independently combines two or three symbols on preferred AAC to comment or share an opinion during a shared moment.",
      },
    },
  },

  "aivo.speech.1.navigate-to-folders": {
    materials: "an AAC tablet or flip-book communication board with a Home button and labeled category folders (Food, Toys, Animals, Clothes)",
    teach:
      "Your communication board organizes extra words into neat category folders, just like drawers in a classroom cabinet! Suppose you are on the Home page and want to say 'pretzel.' First, tap the Food folder to open all the food words. Next, choose 'pretzel.' Finally, tap the Home button so you are right back at your starting page for your next idea. There is never any rush—take all the time you need to open a folder, find your word, and travel back home.",
    guided: {
      prompt: "You are on the Home page of your board and want to find the word 'yo-yo' to talk about a new game. Which path opens the right folder, picks the word, and brings you back?",
      choices: [
        "Open Food folder, tap pretzel, stay there",
        "Tap Home twice without opening any folder",
        "Open Toys folder, tap yo-yo, then tap Home",
      ],
      correct: 2,
      hint: "A yo-yo belongs in the Toys group, and the last step brings you back to your Home page.",
    },
    practice: {
      prompt: "You just opened the Animals folder and tapped 'otter' to talk about a river book. Now you want to return to your main page of everyday words. What should you tap next?",
      choices: [
        "The Home button",
        "The Clothes folder",
        "The snack word cracker",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Drag each word card into the category folder bin where you would open and find it on your AAC board.",
      pairs: [
        ["sandwich", "Food folder bin"],
        ["tricycle", "Toys folder bin"],
        ["penguin", "Animals folder bin"],
        ["muffin", "Food folder bin"],
      ],
    },
    check: {
      prompt: "It starts drizzling before dismissal, and you want to tell your teacher about your yellow raincoat. Starting from the Home page, which category folder should you open first?",
      choices: [
        "The Food folder",
        "The Clothes folder",
        "The Music folder",
      ],
      correct: 1,
    },
    reteach:
      "Think of your AAC board like a school backpack with labeled zipper pockets. The big main pouch is your Home page where your everyday words live. When you need a special word, you unzip one pocket—like Toys or Food—pull out the word you want, and zip back to the main Home pouch so you do not feel stuck inside one pocket. Let's trace three calm steps with our finger or switch: Home, open folder, pick word, back to Home.",
    transfer: {
      setting: "on the playground",
      prompt: "Out on the playground, you want to open the Playground folder to choose 'swing' and then come back to Home so you can add 'with + friend.' Which sequence gets you there smoothly?",
      choices: [
        "Open Playground folder, select swing, then select Home",
        "Open Food folder, select soup, then close the device",
        "Stay on Home and tap swing even though it is inside Playground",
      ],
      correct: 0,
    },
    show: {
      prompt: "At the breakfast table, you start on Home, want the word 'banana' from the Food group, and then need your main page again. Which step-by-step plan shows the full folder trip?",
      choices: [
        "Open Toys folder, pick marble, stay on Toys",
        "Tap banana on the Clothes page, then tap Animals",
        "Open Food folder, pick banana, then tap the Home button",
      ],
      correct: 2,
      rubric: {
        what: "navigated from the home page into a matching category folder, selected one target word, and returned to the home page unhurriedly",
        notYet: "Opens unrelated folders or remains inside a category folder without returning to the home page.",
        partly: "Locates the category folder and target word, then returns to the home page after one visual reminder.",
        yes: "Calmly opens the matching folder, selects the target word, and returns to the home page on preferred AAC without speed pressure.",
      },
    },
  },

  "aivo.speech.1.produce-sh-ch-j": {
    materials: "picture cards for shell, shoe, chair, cheese, jam, and jacket, three sound-cue cards (wave for /ʃ/, train for /tʃ/, spring for /dʒ/), and AAC board",
    targetPhonemes: ["/ʃ/", "/tʃ/", "/dʒ/"],
    teach:
      "Today our ears are exploring three starting sounds: /ʃ/ like 'sh' in 'shell,' /tʃ/ like 'ch' in 'chair,' and /dʒ/ like 'j' in 'jam.' Listen closely to how each one feels different! The /ʃ/ sound flows like a quiet ocean wave: shhh-shell. The /tʃ/ sound pops with a crisp train puff: ch-chair. The /dʒ/ sound bounces with a gentle voice hum: j-jam. You can match pictures by pointing or using AAC, and if speech practice is in your plan, you can choose a word to try with your speech teacher—or pass anytime.",
    guided: {
      prompt: "Listen to Echo model the word 'sheep'—shhh-sheep—with a smooth, quiet stream of air at the start. Which sound-cue card matches the first sound you heard?",
      choices: [
        "The quiet wave card for /ʃ/ (sh)",
        "The train puff card for /tʃ/ (ch)",
        "The bouncy spring card for /dʒ/ (j)",
      ],
      correct: 0,
      hint: "Notice the long, smooth quiet air at the front of 'sheep,' just like telling a noisy puppy 'shhh.'",
    },
    practice: {
      prompt: "Echo holds up a picture of yellow 'cheese' and models the crisp pop at the beginning. Which starting sound bin belongs with this picture?",
      choices: [
        "The /ʃ/ (sh) wave bin",
        "The /tʃ/ (ch) train bin",
        "The /dʒ/ (j) spring bin",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Drag each picture word card into the starting sound bin (/ʃ/, /tʃ/, or /dʒ/) that matches Echo's model.",
      pairs: [
        ["shark", "Starting /ʃ/ (sh) bin"],
        ["cherry", "Starting /tʃ/ (ch) bin"],
        ["jacket", "Starting /dʒ/ (j) bin"],
        ["shoe", "Starting /ʃ/ (sh) bin"],
      ],
    },
    check: {
      prompt: "Echo models three picture names: 'chalk,' 'shirt,' and 'jeep.' Which word begins with the bouncy voiced /dʒ/ (j) sound?",
      choices: [
        "chalk",
        "shirt",
        "jeep",
      ],
      correct: 2,
    },
    reteach:
      "Let's explore those three sounds with hands-on touch cards—no speaking required unless you want to try! Slide your finger slowly along a smooth silk ribbon for /ʃ/ as in 'ship'—the air keeps flowing! Tap a wooden block once for /tʃ/ as in 'chin'—quick crisp air puff! Now bounce a soft foam ball once for /dʒ/ as in 'jelly'—bouncy with your voice humming on! Pointing to the matching card shows your ear detective work, and passing on saying words aloud is always respected.",
    transfer: {
      setting: "in the classroom game corner",
      prompt: "In the game corner, Echo points to a red-and-black 'checkers' board and models the crisp puff at the start of the word. Which starting sound matches that game?",
      choices: [
        "The smooth /ʃ/ (sh) sound",
        "The crisp /tʃ/ (ch) sound",
        "The bouncy /dʒ/ (j) sound",
      ],
      correct: 1,
    },
    show: {
      prompt: "Echo models the word 'jar' beside three sound-cue cards. Select the matching sound card by pointing, tapping, or AAC—and if you wish, you may try one word with your SLP or pass.",
      choices: [
        "The /dʒ/ (j) sound card",
        "The /ʃ/ (sh) sound card",
        "The /tʃ/ (ch) sound card",
      ],
      correct: 0,
      rubric: {
        what: "matched familiar picture words to modeled /ʃ/, /tʃ/, and /dʒ/ starting sounds via pointing or AAC, with optional consented SLP production",
        notYet: "Matches pictures without distinguishing among the /ʃ/, /tʃ/, and /dʒ/ sound-cue models after repeated demonstrations.",
        partly: "Matches two of the three target starting sounds accurately and distinguishes the third after one side-by-side model.",
        yes: "Accurately matches picture names to modeled /ʃ/, /tʃ/, and /dʒ/ via preferred access and chooses comfortably whether to try or pass with an SLP.",
      },
    },
  },

  "aivo.speech.1.say-blends-whole": {
    materials: "two colored foam counters per word, two-box sound mats, picture cards for star, plum, bread, plate, brick, and plane, and AAC board",
    targetPhonemes: ["/st/", "/pl/", "/br/"],
    teach:
      "Some words begin with two consonant sounds standing shoulder to shoulder, called a blend! Listen to 'star': first we hear /s/, then right next to it we hear /t/—two counters on our mat! Listen to 'plum': /p/ plus /l/. Listen to 'bread': /b/ plus /r/. If one sound goes missing, 'star' sounds like 'tar' and 'plum' sounds like 'pum.' Placing one marker down for each front sound helps our ears notice every piece, and any spoken try with your speech teacher stays relaxed and optional.",
    guided: {
      prompt: "Listen to Echo model 'plate' slowly: /p/ - /l/ - ate. How many front consonant markers go on the blend mat before the vowel sound?",
      choices: [
        "One marker, for /p/ only",
        "Two markers, one for /p/ and one for /l/",
        "Four markers, one for every letter in the room",
      ],
      correct: 1,
      hint: "Listen to both buddy sounds standing at the very front of 'plate' before the 'ate' part.",
    },
    practice: {
      prompt: "Echo says 'brick' once with both front sounds (/b/ + /r/) and once leaving out the second sound ('bick'). Which choice shows the whole front blend?",
      choices: [
        "Just /b/ by itself",
        "Just /k/ from the end",
        "Both /b/ and /r/ together",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Place each picture word into the two-sound blend bin (/st/, /pl/, or /br/) that matches both sounds at its start.",
      pairs: [
        ["stop", "Two-sound /st/ blend bin"],
        ["plant", "Two-sound /pl/ blend bin"],
        ["broom", "Two-sound /br/ blend bin"],
        ["stamp", "Two-sound /st/ blend bin"],
      ],
    },
    check: {
      prompt: "Echo models the word 'plug.' If the /l/ sound gets dropped from the front blend, which different word would a listener hear instead?",
      choices: [
        "pug",
        "plum",
        "rug",
      ],
      correct: 0,
    },
    reteach:
      "Let's snap two connecting blocks together for every front blend! Pick a blue block for the first sound and a yellow block for the second sound. For 'stool,' tap blue for /s/ and yellow for /t/, then slide both into 'ool.' For 'bridge,' tap blue for /b/ and yellow for /r/, then slide into 'idge.' Two blocks mean two buddy sounds staying together. Pointing to the blocks or sorting cards shows your awareness, and you decide whether to try saying a chosen word with your SLP.",
    transfer: {
      setting: "in the family kitchen",
      prompt: "While helping set out 'bread' for sandwiches in the kitchen, you check the two sounds at the start of the word. Which pair of sounds starts that word?",
      choices: [
        "/s/ and /t/",
        "/p/ and /l/",
        "/b/ and /r/",
      ],
      correct: 2,
    },
    show: {
      prompt: "Look at the picture of a toy 'plane' beside your two-box mat. Which marker setup shows every consonant sound at the beginning of that word?",
      choices: [
        "One token showing only /p/",
        "Two tokens showing /p/ then /l/",
        "Two tokens showing /b/ then /r/",
      ],
      correct: 1,
      rubric: {
        what: "matched two sounds to two markers for front consonant clusters (/st/, /pl/, /br/) and, if chosen in SLP practice, attempted both unhurriedly",
        notYet: "Places only one marker for two-sound clusters or selects an unrelated blend after modeled taps.",
        partly: "Places two markers for /st/, /pl/, or /br/ words after the adult stretches the two initial sounds once more.",
        yes: "Consistently maps both initial consonant sounds to two markers across blends and chooses comfortably whether to try or pass with an SLP.",
      },
    },
  },

  "aivo.speech.1.easy-onset-sentences": {
    materials: "a floating-feather card (gentle start), a slamming-door card (hard start), sentence strips, and an AAC board",
    teach:
      "When we begin a short sentence—especially one starting with an open vowel sound like 'All,' 'Open,' or 'Apples'—our voice can enter softly like a feather gliding down! Listen to Echo model 'All ducks swim' two ways. First, a hard slammed-door start: 'A-ALL ducks swim.' Now, a gentle easy-onset start: 'Aaaall ducks swim,' letting warm air flow softly before the voice turns on. Notice that gentle starts are an optional comfort tool—never a rule—and you can answer by card or AAC and always choose whether to try.",
    guided: {
      prompt: "Listen to two puppets say 'Open the box.' Turtle Puppet lets a soft, easy breath glide into 'Ooopen the box.' Frog Puppet slams the first sound out hard: 'O-OPEN the box.' Which puppet used the gentle start?",
      choices: [
        "Frog Puppet, with the loud slammed start",
        "Neither puppet, because sentences cannot start gently",
        "Turtle Puppet, letting the first word glide out softly",
      ],
      correct: 2,
      hint: "Listen for the soft, relaxed airflow right at the beginning of the sentence, like the feather card.",
    },
    practice: {
      prompt: "Echo models the sentence 'I see a red kite' starting with soft, smooth air and relaxed shoulders. Which cue card matches how Echo began that sentence?",
      choices: [
        "The floating-feather gentle card",
        "The slamming-door hard card",
        "The loud megaphone card",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each modeled sentence start into either the Gentle easy-onset bin or the Hard pushed-start bin.",
      pairs: [
        ["Soft breath gliding into 'Aaaapples are crisp'", "Gentle easy-onset bin"],
        ["Tight neck slamming 'A-APPLES are crisp'", "Hard pushed-start bin"],
        ["Relaxed voice easing into 'Eeevery seat is ready'", "Gentle easy-onset bin"],
        ["Quick forced pop on 'E-EVERY seat is ready'", "Hard pushed-start bin"],
      ],
    },
    check: {
      prompt: "Duck Puppet wants to try a gentle beginning on the sentence 'Apples taste sweet.' Which approach shows an easy onset?",
      choices: [
        "Squeeze the throat tight and shout the first word",
        "Let soft air ease smoothly into the first sound of 'Apples'",
        "Hold the breath tight until the face turns red",
      ],
      correct: 1,
    },
    reteach:
      "Picture pushing a tiny toy sailboat away from a dock. If you shove it hard, it jerks and splashes—just like a slammed-door start on 'Elephants walk slowly.' If you glide it smoothly forward with one finger, it floats gently off the dock—just like easing into 'Eeelephants walk slowly.' Point to the sailboat glide card whenever you hear a gentle beginning. If you want to pick a short sentence of your own to try with your speech teacher, wonderful—and if you prefer to stick with pointing or AAC, that is great too.",
    transfer: {
      setting: "at morning circle",
      prompt: "During morning circle, a character wants to try an easy onset for the sentence 'Every friend is here.' Which card matches a comfortable way to start?",
      choices: [
        "Easing air softly into the first word at your own pace",
        "Forcing the first word out loudly over everyone",
        "Tightening the jaw before pushing the sentence out",
      ],
      correct: 0,
    },
    show: {
      prompt: "Echo says 'Otis likes blue paint' twice—first with a hard jolt and second with a smooth gentle glide. Which description matches the easy-onset model you heard?",
      choices: [
        "The first version with the sudden jolt",
        "A whispered mumble with no air at all",
        "The second version with soft, gradual voice entry",
      ],
      correct: 2,
      rubric: {
        what: "identified the gentle easy-onset sentence start using cards or AAC, or optionally tried it on a self-chosen short sentence with the SLP",
        notYet: "Selects the hard-start card across repeated modeled sentence pairs without distinguishing the gentle entry.",
        partly: "Identifies the gentle sentence start after Echo repeats the hard and gentle models side by side once more.",
        yes: "Consistently identifies the gentle easy-onset sentence start by card or AAC and freely chooses whether to try or pass on a short sentence.",
      },
    },
  },

  "aivo.speech.1.find-tension-spots": {
    materials: "a friendly body-outline diagram (lips, jaw, tongue, throat, chest), a 'No tightness' card, a 'Not sure' card, and round felt tokens",
    teach:
      "Sometimes when a word feels bumpy or sticky, one part of our body squeezes tight—like lips pressing together, teeth clenching at the jaw, or a tight feeling in the chest. Other times nothing feels tight at all, or it is hard to tell! Only YOU know what your own body feels—no adult ever guesses it for you. Today we use a friendly body map with spots for lips, jaw, and chest, plus 'No tightness' and 'Not sure' cards, to practice spotting where tightness happens in stories or optional turns.",
    guided: {
      prompt: "In our story, Maya tried to say 'guitar' and noticed her back teeth clenching hard together on the sides of her face. Which spot on the body diagram matches what Maya felt?",
      choices: [
        "The jaw spot",
        "The elbow spot",
        "The foot spot",
      ],
      correct: 0,
      hint: "Back teeth press together right along the jaw.",
    },
    practice: {
      prompt: "After a short puppet turn, Sam checks in with his body and feels totally loose and comfy—no squeezing anywhere! Which card on the board shows Sam's honest check-in?",
      choices: [
        "The tight throat spot",
        "The No tightness card",
        "The squeezed lips spot",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each fictional speaker's body clue into the matching spot or check-in card bin.",
      pairs: [
        ["Lips pressed tightly shut on 'ball'", "Lips spot bin"],
        ["Teeth clamped together on 'cake'", "Jaw spot bin"],
        ["Squeezing feeling behind the ribs", "Chest spot bin"],
        ["Muscles felt soft and loose all over", "No tightness card bin"],
      ],
    },
    check: {
      prompt: "Devon had a bumpy word during story talk, and when he checks the body diagram he truly cannot tell where he felt tension. Which card should Devon pick?",
      choices: [
        "Guess lips just to pick a body part",
        "Ask an adult to decide what his body felt",
        "Pick the Not sure card",
      ],
      correct: 2,
    },
    reteach:
      "Hold a soft ball of playdough in your hand. Squeeze it tight—feel that hard pinch? Now open your fingers and let your hand go soft like warm butter. Our speaking helpers—lips, jaw, and chest—can feel tight or soft just like that hand! Look at our body poster: Bear Puppet points to the lips when lips press hard, the jaw when teeth clamp, the chest when breathing feels squeezed, or taps 'No tightness' or 'Not sure' whenever those fit best. Your honest choice is always respected.",
    transfer: {
      setting: "with a reading buddy",
      prompt: "In a story, Lily pauses after a tricky word with her reading buddy and notices her lips had squeezed together like a tight zipper. Where should Lily place her token on the body map?",
      choices: [
        "On the shoulder spot",
        "On the lips spot",
        "On the knee spot",
      ],
      correct: 1,
    },
    show: {
      prompt: "In a model scenario, Omar notices his ribs and chest felt squeezed tight during a hard word. Which body-diagram choice matches Omar's clue?",
      choices: [
        "Point to the chest spot",
        "Point to the ear spot",
        "Let someone else choose for him",
      ],
      correct: 0,
      rubric: {
        what: "indicated a matching tension spot, none, or unsure on a body diagram for a model scenario or optional turn without adult guessing",
        notYet: "Points to unrelated body areas after a clear story clue or waits for an adult to guess the sensation.",
        partly: "Identifies the matching body area or check-in card after one visual cue pointing to the labeled spots.",
        yes: "Accurately indicates the matching tension spot, No tightness, or Not sure on the body diagram via pointing, token, sign, or AAC.",
      },
    },
  },

  "aivo.speech.1.light-contact-sounds": {
    materials: "a butterfly-wing card (light touch), a heavy-brick card (hard press), a cotton ball, a wooden block, and picture cards for paper, boat, duck, and tiger",
    targetPhonemes: ["/p/", "/b/", "/t/", "/d/"],
    teach:
      "Sounds like /p/, /b/, /t/, and /d/ happen when our lips or tongue tip touch for a quick moment. Sometimes they press hard like a heavy brick, and sometimes they touch softly like a butterfly landing on a petal! That soft touch is called light contact. Remember: bumpy talking is completely okay, and smooth speech is never required. Today we compare gentle butterfly models and firm brick models with pictures or AAC—and you always decide whether you want to try a word with your speech teacher.",
    guided: {
      prompt: "Watch two puppets model the word 'boat.' Bunny Puppet lets both lips meet softly like butterfly wings and move right into the word. Robot Puppet smashes both lips together like heavy bricks. Which model shows light contact?",
      choices: [
        "Robot Puppet smashing both lips together",
        "Bunny Puppet using a butterfly-soft lip touch",
        "Holding both lips frozen shut without opening",
      ],
      correct: 1,
      hint: "Light contact feels soft and brief, just like a butterfly landing gently on a flower.",
    },
    practice: {
      prompt: "Echo models the /d/ sound at the start of 'duck' with a light, gentle tongue tap behind the top teeth. Which picture cue matches that model?",
      choices: [
        "The heavy-brick card",
        "The tight-knot card",
        "The butterfly-wing card",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each contact clue into either the Gentle butterfly touch bin or the Firm heavy press bin.",
      pairs: [
        ["Soft lip tap on 'paper'", "Gentle butterfly touch bin"],
        ["Lips jammed hard on 'ball'", "Firm heavy press bin"],
        ["Easy light tongue tap on 'table'", "Gentle butterfly touch bin"],
        ["Tongue shoved tightly on 'door'", "Firm heavy press bin"],
      ],
    },
    check: {
      prompt: "Nadia wants to explore a light contact cue on the /p/ word 'puppy' during her optional speech turn. Which idea matches light contact?",
      choices: [
        "Let the lips touch softly and bounce open easily",
        "Press the lips together with all your strength",
        "Shout the whole word as loudly as possible",
      ],
      correct: 0,
    },
    reteach:
      "Hold out one open palm. First, tap your palm gently with a fluffy cotton ball—barely a whisper of touch! Now press a heavy wooden block hard into your palm—feel that deep push? Our lips on /p/ and /b/, and our tongue tip on /t/ and /d/, can do a cotton-ball tap or a wooden-block press. Look at the butterfly card and the brick card to show which model Echo just demonstrated. Trying a word aloud is always your choice, and passing is always fine.",
    transfer: {
      setting: "at the lunch table",
      prompt: "At the lunch table, a character decides to try a gentle contact cue on the word 'pizza' before asking a friend about toppings. Which cue fits a light touch?",
      choices: [
        "Clamping the lips tight before pushing out the word",
        "Pressing the teeth together hard on the first sound",
        "Touching the lips lightly like a cotton ball on /p/",
      ],
      correct: 2,
    },
    show: {
      prompt: "Echo models 'tiger' twice—once with a heavy tongue press and once with a light, easy tap. Which choice identifies the light-contact model?",
      choices: [
        "The heavy tongue press that pushed hard",
        "The butterfly-light tongue tap that moved easily",
        "Skipping the first sound altogether",
      ],
      correct: 1,
      rubric: {
        what: "distinguished gentle light-contact models from firm-contact models using picture or AAC choices, with optional unpressured SLP practice",
        notYet: "Confuses firm-press and gentle-touch cues across repeated modeled comparisons.",
        partly: "Identifies the gentle butterfly contact cue accurately after one tactile cotton-ball reminder.",
        yes: "Reliably distinguishes gentle and firm contact models via pictures or AAC and freely chooses whether to try a word or pass.",
      },
    },
  },

  "aivo.speech.1.gentle-throat-clear": {
    materials: "picture cards for a water sip (if safe), quiet swallow, voice rest, ask-an-adult card, soft silk scarf, and rough sandpaper square",
    teach:
      "Inside our throat live two tiny, soft vocal folds that work together when we speak. When a throat feels tickly or scratchy, a loud harsh 'AHEM!' scrape rubs those soft vocal folds together like rough sandpaper! Instead, we can pick a gentle, adult-approved option: take a small sip of water if water is safe for you, try a quiet smooth swallow, rest your voice for a moment, or show a picture to ask a trusted adult for help. You can pick your comfortable option by pointing, signing, or tapping your AAC board.",
    guided: {
      prompt: "During story circle, Noor feels a little tickle in her throat and knows water is safe in her plan. Which gentle choice cares for her throat instead of scraping it loudly?",
      choices: [
        "Make a loud, rough cough five times in a row",
        "Shout louder to push past the tickle",
        "Take a small sip of water or ask an adult for a quiet rest",
      ],
      correct: 2,
      hint: "Look for a calm, smooth action that avoids rubbing the vocal folds hard.",
    },
    practice: {
      prompt: "In our story, Marco's throat feels dry during art time, and his water bottle is empty. What is a safe, supported way for Marco to handle the tickle?",
      choices: [
        "Use a picture or AAC card to ask an adult for help or a quiet rest",
        "Scrape his throat as loudly as he can",
        "Keep yelling across the art table",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each fictional throat action into either the Gentle throat care bin or the Rough on the throat bin.",
      pairs: [
        ["Small sip of water if safe", "Gentle throat care bin"],
        ["Loud harsh throat scraping", "Rough on the throat bin"],
        ["Quiet smooth swallow and voice rest", "Gentle throat care bin"],
        ["Forceful barking coughs for a tiny tickle", "Rough on the throat bin"],
      ],
    },
    check: {
      prompt: "Priya's throat feels scratchy while singing a class song, and she is not sure whether she may leave for water. Which response keeps her throat comfortable and safe?",
      choices: [
        "Keep straining her voice louder to finish the song",
        "Rest her voice and show the ask-an-adult picture card",
        "Clear her throat harshly over and over",
      ],
      correct: 1,
    },
    reteach:
      "Touch this soft silk scarf—that is how gentle our vocal folds are inside our throat. Now touch this scratchy sandpaper square—that is what a harsh, loud throat scrape feels like to them! Instead of sandpaper scraping, we keep four cozy comfort cards ready: Ask an Adult, Quiet Swallow, Voice Rest, and Small Water Sip (if safe for you). Showing any of those cards with a point, sign, or AAC button helps a grown-up support your throat right away.",
    transfer: {
      setting: "after gym games",
      prompt: "After running in gym class, a fictional friend's throat feels dry and scratchy. Which approved comfortable option helps his throat settle?",
      choices: [
        "Take a calm sip of water if safe and rest his voice",
        "Yell across the gym to test his throat",
        "Do ten loud throat scrapes in line",
      ],
      correct: 0,
    },
    show: {
      prompt: "In a classroom story, Talia notices a scratchy tickle in her throat during partner reading. Which choice shows a supported, gentle response through point, sign, or AAC?",
      choices: [
        "Scrape her throat hard until the tickle disappears",
        "Ignore the scratchiness and talk extra loudly",
        "Select a gentle swallow, a safe water sip, voice rest, or asking an adult",
      ],
      correct: 2,
      rubric: {
        what: "selected an approved comfortable throat-care option (safe sip, quiet swallow, voice rest, or asking an adult) via point, sign, or AAC",
        notYet: "Chooses harsh throat scraping or louder speaking across fictional throat-discomfort scenarios.",
        partly: "Selects a gentle throat-care card after one reminder comparing the soft scarf and rough sandpaper.",
        yes: "Consistently selects an approved gentle option—such as asking an adult, resting, quiet swallowing, or a safe sip—via preferred access.",
      },
    },
  },

  "aivo.speech.1.hold-inside-voice": {
    materials: "a 3-level classroom voice/device chart (Quiet Blue, Indoor Partner Green, Outdoor Yellow), a pretend volume dial card, and AAC tablet",
    teach:
      "Every room has a sound level that helps everyone feel comfortable and hear each other without straining voices or speakers! Look at our room chart: Quiet Blue is for silent reading, Indoor Partner Green is for talking or playing an AAC device right across a table, and Outdoor Yellow is for the open playground. Matching Indoor Partner Green at the start of an activity—and checking again halfway through—keeps your message easy to hear. Walking closer, pointing, signing, or showing a text card also work indoors anytime!",
    guided: {
      prompt: "Your table group is starting a quiet indoor puzzle project, and the room chart arrow points to Indoor Partner Green. Which communication setting matches the chart?",
      choices: [
        "Use a comfortable table-level voice or medium AAC volume",
        "Use an Outdoor Yellow playground shout across the room",
        "Turn the AAC speaker all the way up to maximum",
      ],
      correct: 0,
      hint: "Indoor Partner Green is just loud enough for friends sitting right at your table to hear comfortably.",
    },
    practice: {
      prompt: "Halfway through math centers, the classroom gets a little buzzy and you want to ask Mia at the next table for a ruler. Which choice keeps an indoor-friendly level?",
      choices: [
        "Yell Mia's name from across the room",
        "Walk closer and use your indoor voice, AAC level, or wave",
        "Bang the ruler bin loudly to get attention",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each communication choice into either the Fits indoor activity bin or the Save for outside bin.",
      pairs: [
        ["Table-level voice during partner reading", "Fits indoor activity bin"],
        ["Calling across the soccer field", "Save for outside bin"],
        ["Medium AAC speaker setting at math group", "Fits indoor activity bin"],
        ["Cheering at top volume on the swings", "Save for outside bin"],
      ],
    },
    check: {
      prompt: "A classmate using an AAC tablet notices their speaker is still set to loud playground volume right before quiet craft time. What matches the room chart?",
      choices: [
        "Leave the tablet on outdoor volume indoors",
        "Put the tablet away and stop communicating",
        "Lower the device to the agreed indoor setting or point to the screen",
      ],
      correct: 2,
    },
    reteach:
      "Let's spin our pretend classroom volume dial together! First check the room chart at the start of an activity—Green means your message only needs to reach across one table. Then do a quick mid-activity check: if someone is far away, remember our secret indoor superpower—move your feet closer, wave gently, or show a picture card instead of raising your voice or cranking a speaker up. Voice, AAC, sign, and gestures all keep our room calm and accessible.",
    transfer: {
      setting: "in the classroom library",
      prompt: "You are sharing a picture book with a friend in the cozy classroom library while others read nearby. Which option fits both the start and middle of library time?",
      choices: [
        "Call out book titles across the whole room",
        "Use a soft indoor voice, low-medium AAC setting, or point together",
        "Switch to Outdoor Yellow whenever you see a funny page",
      ],
      correct: 1,
    },
    show: {
      prompt: "During a two-turn board game at an indoor table, the room chart stays on Indoor Partner Green. Which plan keeps your messages accessible across the whole game?",
      choices: [
        "Pick the agreed indoor voice or device setting at the start and keep it comfortable on your next turn",
        "Start at Indoor Green, then switch to playground shouting on turn two",
        "Stay silent on turn two even though you have a message to share",
      ],
      correct: 0,
      rubric: {
        what: "used the room chart to select and maintain an agreed indoor voice, AAC setting, or gesture across turns",
        notYet: "Selects outdoor volume settings for indoor table tasks or does not check the chart across turns.",
        partly: "Matches the indoor chart setting at the start of the activity and adjusts on a second turn after one chart cue.",
        yes: "Independently uses the room chart to pick and keep a comfortable indoor voice, AAC volume, or gesture across turns.",
      },
    },
  },

  "aivo.speech.1.track-own-shouting": {
    materials: "a fictional student's private desk tally card, small round stickers, two counting cups with pebbles, and helper-cue picture cards",
    teach:
      "Have you ever noticed that sometimes our voice jumps up loud without us even planning it—like calling across a busy table or shouting over loud blocks? Keeping a private sticker card or tally is like checking the weather: it is NEVER for getting in trouble and NEVER posted for the whole class! It simply helps you notice how many loud moments happened and pick one helpful idea—like walking closer or waving—if you ever want to track your own volume. Today we practice on a fictional friend Riley's log.",
    guided: {
      prompt: "Look at Riley's fictional morning log: Riley yelled across the carpet once during cleanup and shouted over the sink once after painting. How many stickers belong on Riley's private tally card?",
      choices: [
        "Zero stickers",
        "Two stickers",
        "Ten stickers",
      ],
      correct: 1,
      hint: "Count one sticker for the carpet moment and one sticker for the sink moment.",
    },
    practice: {
      prompt: "Looking at Riley's fictional log, Riley shouted across the art sink to ask for paper towels. Which helper cue could Riley pick for that setting next time?",
      choices: [
        "Shout even louder so everyone stops talking",
        "Never ask for paper towels again",
        "Walk two steps closer or wave a hand cue",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each moment from a fictional classroom day into either the Mark on loud-moment tally bin or the Comfortable volume bin.",
      pairs: [
        ["Yelling across the gym for a ball", "Mark on loud-moment tally bin"],
        ["Chatting softly beside a lunch friend", "Comfortable volume bin"],
        ["Shouting over noisy block cleanup", "Mark on loud-moment tally bin"],
        ["Tapping an AAC button at indoor volume", "Comfortable volume bin"],
      ],
    },
    check: {
      prompt: "If a student chooses to use a raised-volume sticker card, where does that chart belong?",
      choices: [
        "In a private spot the learner owns, like inside a folder or personal device",
        "Taped loudly onto the front hallway door for visitors to grade",
        "Read out loud to the whole class every afternoon",
      ],
      correct: 0,
    },
    reteach:
      "Let's count with two small cups and smooth pebbles using Omar's pretend school log! Every time Omar's story says he raised his voice loudly—once calling down the hallway, once shouting over the puzzle bin—drop one pebble into the tracking cup. Now count the cup: one, two pebbles! Next, pick one friendly helper picture beside the cup, like 'tap a friend's shoulder' or 'move closer.' Tracking is always optional, private, and all about finding tools that make your day easier.",
    transfer: {
      setting: "at the cafeteria table",
      prompt: "In a fictional cafeteria log, Lena noticed she raised her voice twice trying to talk to a friend at the far end of a long bench. What helpful plan fits her chart?",
      choices: [
        "Cross out the log and feel embarrassed",
        "Ask to keep yelling louder than the whole room",
        "Tally the two moments privately and pick a closer seat or wave cue next time",
      ],
      correct: 2,
    },
    show: {
      prompt: "On Sam's fictional afternoon log, Sam shouted across the rug once and yelled from the cubbies once, while speaking calmly at snack. What shows accurate tracking and a helpful next-step cue?",
      choices: [
        "Mark one sticker and skip choosing a cue",
        "Mark two tallies and pick a cue like walking closer or waving",
        "Mark three tallies and post the card on the chalkboard",
      ],
      correct: 1,
      rubric: {
        what: "marked two raised-volume examples on a fictional or opt-in private record, tallied them accurately, and picked a helpful cue",
        notYet: "Marks comfortable indoor turns as raised volume or leaves out the count and helper cue after modeling.",
        partly: "Tallies the two raised-volume moments accurately and selects a helpful setting cue after one prompt.",
        yes: "Accurately marks and tallies two raised-volume moments on a fictional or private log and selects a fitting helper cue.",
      },
    },
  },

  "ccss.ela.1.sl.1": {
    materials: "story picture cards for class read-alouds, a pair-chat mat, a circle-group mat, and an AAC board",
    teach:
      "Talking about a story is twice as fun because we can share in two different ways! First, in a cozy pair chat with one classmate, you can tell a favorite detail from our book, like 'The little red boat floated under the bridge.' Then, when we gather in a larger group with our teacher and classmates, you can add a connected idea to what the group is discussing. Whether you use speech, sign, picture cards, or an AAC device, your voice belongs in both small and big conversations.",
    guided: {
      prompt: "You and Eli are pair-chatting about our read-aloud 'Max's Snowy Walk,' where Max built a tall snow fox and lost one red mitten. Which message shares a clear story detail with Eli?",
      choices: [
        "I had waffles last Tuesday",
        "Look at the ceiling lights",
        "Max lost his red mitten in the snow",
      ],
      correct: 2,
      hint: "Pick a detail that really happened inside the story 'Max's Snowy Walk.'",
    },
    practice: {
      prompt: "Now the whole circle and Ms. Kim are talking about 'Max's Snowy Walk.' A classmate says, 'Max looked behind the pine tree for his mitten.' Which message adds a relevant idea to the group discussion?",
      choices: [
        "Then the friendly squirrel pointed down at the snowy bush",
        "My shoes have shiny green laces",
        "We should play soccer on Thursday",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each classmate's message during a talk about 'The Busy Beaver Book' into the Fits our story talk bin or the Different topic bin.",
      pairs: [
        ["The beaver chewed flat birch twigs", "Fits our story talk bin"],
        ["My uncle has a purple pickup truck", "Different topic bin"],
        ["The wooden dam made a calm pond", "Fits our story talk bin"],
        ["I want vanilla ice cream tonight", "Different topic bin"],
      ],
    },
    check: {
      prompt: "During a large-group story chat with the teacher, Jonah uses his AAC device and story picture cards instead of speaking aloud. How can Jonah join the discussion?",
      choices: [
        "Wait silently because only spoken words count in circle",
        "Share a story detail or connected idea using his AAC board or pictures",
        "Walk to a different corner until the talk ends",
      ],
      correct: 1,
    },
    reteach:
      "Look at our two mats: the Two-Seat Bench Mat (for talking with one partner) and the Circle Rug Mat (for talking with classmates and an adult). On the Bench Mat, pick one picture detail from our book to share with your buddy. When we move to the Circle Rug Mat, listen to what a friend or teacher shares about that same book, then add one matching idea by voice, sign, pointing, or AAC. Both mats celebrate your story ideas!",
    transfer: {
      setting: "in the school library",
      prompt: "In the school library, you and three friends sit with the librarian to discuss a book about bright monarch butterflies. After a peer mentions the orange wings, which turn adds to the group talk?",
      choices: [
        "The caterpillars munched green milkweed leaves first",
        "My backpack zipper broke yesterday",
        "I am going to ride my scooter at home",
      ],
      correct: 0,
    },
    show: {
      prompt: "Our class just read 'Pip's Rainy Picnic,' where Pip moved the blanket under a big porch roof when raindrops started. Which pair of turns shows joining both a peer chat and the teacher's group talk?",
      choices: [
        "Tell a peer about your bicycle, then stay off-topic in circle",
        "Say 'yes' twice without naming anything from Pip's picnic",
        "Share with a peer that Pip moved under the porch, then add to the group that her friends stayed dry and shared sandwiches",
      ],
      correct: 2,
      rubric: {
        what: "shared a story detail with a peer and contributed a relevant idea in a larger adult-led group using speech, sign, pictures, or AAC",
        notYet: "Shares remarks unrelated to the story or skips participating in either the pair or group turn after support.",
        partly: "Shares a clear story detail in a pair chat and adds a group idea after one prompt connecting back to the text.",
        yes: "Uses preferred communication mode to share an accurate story detail with a peer and add a relevant idea in a larger group with an adult.",
      },
    },
  },

  "ccss.ela.1.sl.1a": {
    materials: "three illustrated group-rule cue cards (Talking Feather, Listen-Your-Way Ear, Topic Star), a turn mat, and an AAC board",
    teach:
      "When a group talks together about a book, agreed rules help everybody get a fair, peaceful turn! Look at our three picture cues on the board: the Talking Feather means one person shares at a time while others wait for a pause; the Listen-Your-Way card means paying attention in your own comfortable way—like turning an ear, watching the picture board, or keeping hands calm—without ever forcing eye contact; and the Topic Star reminds us to stay on our story. Matching each cue helps every classmate be heard!",
    guided: {
      prompt: "During our frog book discussion, Maya is holding the Talking Feather and explaining how tadpoles grow legs. Which action matches the Talking Feather cue?",
      choices: [
        "Listen in your own comfortable way and wait for a pause before your turn",
        "Start talking right over Maya before she finishes",
        "Pull the Talking Feather out of Maya's hand",
      ],
      correct: 0,
      hint: "The Talking Feather cue means one communicator shares at a time while the group listens.",
    },
    practice: {
      prompt: "Maya finishes her thought and passes the Talking Feather to you while the Topic Star card shows our frog book. Which message follows both group cues?",
      choices: [
        "Talk about your favorite birthday cake",
        "Share a frog-book idea now that there is a gap for your turn",
        "Hand the feather back without noticing it is your turn",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each classroom discussion cue into either the Wait and listen cue bin or the Your turn to share cue bin.",
      pairs: [
        ["Classmate holds the Talking Feather", "Wait and listen cue bin"],
        ["Teacher passes the turn card to your desk", "Your turn to share cue bin"],
        ["Peer is halfway through an AAC message", "Wait and listen cue bin"],
        ["Partner pauses and points to the 'Your turn' card", "Your turn to share cue bin"],
      ],
    },
    check: {
      prompt: "Which choice shows caring, attentive listening during a group book talk?",
      choices: [
        "Tapping loudly on the table while a friend shares",
        "Interrupting mid-sentence to change the book",
        "Staying calm, following the speaker's words or board in your own comfortable way, and waiting for a gap",
      ],
      correct: 2,
    },
    reteach:
      "Let's practice with our two-sided Stop-and-Go Turn Mat! While Rabbit Puppet is sharing about our garden story, the mat sits on the blue Pause side—we listen in our own comfortable body way and keep our idea parked safely in our mind. The moment Rabbit Puppet finishes and flips the mat to the green Share side, we tap our AAC board, sign, point, or speak one idea right about the garden story. Wait for the gap, then stay on the star!",
    transfer: {
      setting: "at the science table",
      prompt: "At the science table, four classmates discuss how bean seeds sprouted in damp paper towels. Leo is mid-sentence when you spot a tiny green root. What fits the group's agreed rules?",
      choices: [
        "Talk loudly right over Leo to show the root",
        "Wait for Leo to finish his thought, then share your bean-root noticing on your turn",
        "Start telling a story about a movie instead of the beans",
      ],
      correct: 1,
    },
    show: {
      prompt: "During an illustrated story discussion about 'Bear's Lost Scarf,' a peer finishes speaking and places the turn token beside your board. Which response follows both the turn cue and the Topic Star cue?",
      choices: [
        "Wait until the token arrives, then add a message about Bear's scarf by voice, sign, gesture, or AAC",
        "Speak while the peer is still talking about Bear's scarf",
        "Wait for the token, then talk about a weekend bowling trip",
      ],
      correct: 0,
      rubric: {
        what: "matched two group discussion agreement cues (wait for a gap and stay on topic) and followed them via speech, sign, gesture, or AAC",
        notYet: "Talks over peers repeatedly or selects off-topic messages without matching the group's visual agreement cues.",
        partly: "Matches the wait-for-a-gap cue accurately and stays on the reading topic after one tap on the Topic Star card.",
        yes: "Consistently matches agreement cues to waiting and staying on topic, following both in preferred communication mode.",
      },
    },
  },

  "ccss.ela.1.sl.1b": {
    materials: "colored paper-chain strips, 3-block stacking cubes, conversation picture cards, and an AAC board",
    teach:
      "A great conversation links together like a colorful paper chain! When a partner shares an idea—like 'I liked the blue kite in the story'—we do not just repeat the exact same words or jump to something random. First, point to or name the piece they said ('the blue kite'). Next, add ONE brand-new detail ('It soared above the oak tree!'). Then, listen to their next reply and hook on one more linked detail. Two connected turns keep a conversation growing!",
    guided: {
      prompt: "Your partner says, 'My puppy loves playing fetch with a fuzzy tennis ball.' Which reply hooks onto your partner's idea AND adds a brand-new connected detail?",
      choices: [
        "Tennis ball, tennis ball",
        "My cousin's dog chases that same kind of ball across the whole yard",
        "I am wearing orange socks today",
      ],
      correct: 1,
      hint: "Look for a reply that stays connected to the dog and ball while adding a fresh example.",
    },
    practice: {
      prompt: "Your partner replies back, 'Yes, he even splashes straight through muddy puddles to catch it!' Which second reply builds on what your partner just added?",
      choices: [
        "What is for lunch tomorrow?",
        "Fuzzy tennis ball again",
        "He probably needs a warm towel bath after jumping in those puddles",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Your classmate says, 'We baked blueberry muffins at my house.' Sort each reply into the Links and adds new detail bin or the Repeats or changes subject bin.",
      pairs: [
        ["Blueberry muffins smell amazing right out of the oven", "Links and adds new detail bin"],
        ["Blueberry muffins, blueberry muffins", "Repeats or changes subject bin"],
        ["I like putting melted butter on warm muffins too", "Links and adds new detail bin"],
        ["Look, a fire truck drove past yesterday", "Repeats or changes subject bin"],
      ],
    },
    check: {
      prompt: "A classmate remarks, 'The shiny fire truck had a super long silver ladder.' You reply, 'That ladder can reach all the way to the top window!' Which part of your classmate's remark did you build on?",
      choices: [
        "The super long silver ladder",
        "The color of the classroom door",
        "The siren noise at bedtime",
      ],
      correct: 0,
    },
    reteach:
      "Let's build a three-block conversation tower! Block One (red) is your partner's idea: 'Our garden grew crunchy orange carrots.' Now snap on Block Two (yellow) by touching their idea and adding something new: 'We washed the dirt off carrots before tasting them.' Your partner snaps on Block Three (green): 'Mine snapped really loud!' You top the tower by linking to that snap: 'Crunchy carrots sound like tiny twigs breaking!' Pointing, signing, AAC, or speaking all build strong towers.",
    transfer: {
      setting: "at the snack table",
      prompt: "At the snack table, Tariq says, 'We went down the twisty slide at Pine Park.' You reply, 'The twisty slide feels like a roller coaster,' and Tariq adds, 'At the bottom I landed in soft wood chips!' What builds on Tariq's second turn?",
      choices: [
        "I forgot my mittens on Monday",
        "Twisty slide at Pine Park",
        "Those wood chips cushion your shoes so landing feels bouncy",
      ],
      correct: 2,
    },
    show: {
      prompt: "Across two turns about the class snails, Noor says, 'The snail hid inside its spiral shell,' and after your first linked turn adds, 'Then it peeked two tiny eye stalks back out!' Which pair shows two linked replies adding new details?",
      choices: [
        "Turn 1: 'Snail shell.' Turn 2: 'I have a red scooter.'",
        "Turn 1: 'The spiral shell keeps its soft body safe.' Turn 2: 'Those eye stalks help it look for damp lettuce leaves.'",
        "Turn 1: 'Look at the rain.' Turn 2: 'It peeked eye stalks out.'",
      ],
      correct: 1,
      rubric: {
        what: "across two exchanges, indicated the part of a partner's message being built on and offered a new linked example or detail via preferred access",
        notYet: "Repeats the partner's exact words or switches topics without linking across exchanges.",
        partly: "Adds one linked new detail on the first exchange and connects a second reply after one visual chain reminder.",
        yes: "Across two exchanges, indicates the connected part of the partner's message and adds a fresh linked detail via pictures, sign, speech, or AAC.",
      },
    },
  },

  "ccss.ela.1.sl.1c": {
    materials: "question-starter cards ('Which part...?', 'What does ___ mean?'), a paper magnifying glass, story strips, and an AAC board",
    teach:
      "Even super listeners hear a word or part of a conversation that feels fuzzy! When something does not make sense, strong communicators do not pretend to understand—they point right to the confusing piece and ask a clear question about it. If a friend says, 'Put it over there by the thing,' you can spot the fuzzy word ('the thing') and ask, 'Which shelf do you mean?' Then listen to their answer and check that the picture makes sense now!",
    guided: {
      prompt: "During a read-aloud, your teacher reads, 'The beaver crawled inside its cozy lodge for winter.' The word 'lodge' feels confusing to you. Which question clears up that exact part?",
      choices: [
        "Is recess after math today?",
        "Can we read a dinosaur book instead?",
        "What does the word 'lodge' mean in this story?",
      ],
      correct: 2,
      hint: "Pick the question that names the exact word that felt confusing.",
    },
    practice: {
      prompt: "Your classmate excitedly says, 'I brought the big green one for sharing time!' You cannot picture what 'the big green one' is. Which clarifying question helps right away?",
      choices: [
        "What is the big green thing you brought?",
        "Do you like green grapes?",
        "Where is my coat hook?",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Your partner says, 'She put the tiny sprouts near the grate.' Sort each question into the Clears up a confusing part bin or the Changes topic bin.",
      pairs: [
        ["What does the word 'grate' mean?", "Clears up a confusing part bin"],
        ["Which plant are the tiny sprouts?", "Clears up a confusing part bin"],
        ["What game are we playing at PE?", "Changes topic bin"],
        ["Did you bring pretzels for snack?", "Changes topic bin"],
      ],
    },
    check: {
      prompt: "You asked your friend, 'Which shelf do you mean?' and she answers, 'The low yellow bin beside the puzzles.' What is the helpful last step to check your understanding?",
      choices: [
        "Walk away without checking where the puzzles are",
        "Look at the low yellow bin by the puzzles and signal or say 'Got it!'",
        "Ask an unrelated question about lunch",
      ],
      correct: 1,
    },
    reteach:
      "Put our paper magnifying glass right over the fuzzy word in a sentence! Listen to this strip: 'Grandpa poured the pasta into a colander.' Slide the magnifying glass right onto 'colander.' Now pair that fuzzy word with one of our question-starter cards on your desk or AAC board: 'What does colander mean?' Once Grandpa explains it is a bowl with drain holes, check the picture in your mind—ah, now it is crystal clear!",
    transfer: {
      setting: "at the craft station",
      prompt: "At the craft station, the helper says, 'Fold the flap back and tuck it inside the pocket.' You are unsure which paper flap she meant. Which question clears up the confusion?",
      choices: [
        "Could you point to which flap we fold first?",
        "Can I have blue glitter instead?",
        "Is it almost time for bus dismissal?",
      ],
      correct: 0,
    },
    show: {
      prompt: "During class book talk, a peer says, 'He hid the map under that flat spot in the yard.' Which question targets the confusing part so you can check the clarified detail?",
      choices: [
        "Did you ride the bus this morning?",
        "Why do maps have blue oceans?",
        "Which flat spot in the yard did he hide the map under?",
      ],
      correct: 2,
      rubric: {
        what: "used a question starter with a selected confusing detail via speech, sign, pointing, or AAC and checked the clarified detail",
        notYet: "Asks off-topic questions or stays silent without pointing to the confusing part after modeling.",
        partly: "Identifies the confusing word with a magnifying-glass cue and picks a matching question starter on the second try.",
        yes: "Pinpoints the confusing detail, asks a focused clarifying question via preferred access, and confirms the clarified answer.",
      },
    },
  },

  "ccss.ela.1.sl.2": {
    materials: "two sorting baskets (Fact Basket and Wonder Basket), short read-aloud picture cards, audio clip prompts, and an AAC board",
    teach:
      "When we listen to a story read aloud or watch a short class video clip, two thinking tools work together: finding an important detail the clip told us, AND asking a wonder question about another part! Listen to this short nature clip: 'Sea otters float on their backs and wrap strands of kelp around their paws so they do not drift away while sleeping.' An important detail is that kelp keeps sleeping otters from drifting. A great wonder question is, 'What do sea otters eat when they wake up?'",
    guided: {
      prompt: "Listen to this short clip: 'At dusk, a tiny firefly flashes a glowing yellow-green light on its tail to send signals to other fireflies across the meadow.' Which choice names an important detail from the clip?",
      choices: [
        "Fireflies blink a glowing light on their tail to signal other fireflies",
        "Fireflies build snow caves in tall mountains",
        "Fireflies sleep inside red school buses",
      ],
      correct: 0,
      hint: "Choose the fact that the short firefly clip actually explained.",
    },
    practice: {
      prompt: "Thinking about that same firefly clip—blinking yellow-green lights across the meadow at dusk—which choice asks a helpful question about another part of the topic?",
      choices: [
        "Where did I leave my art smock?",
        "Where do fireflies hide during the sunny daytime?",
        "Is pizza served on Fridays?",
      ],
      correct: 1,
    },
    sort: {
      prompt: "After a short video saying 'Emperor penguins huddle close in icy winds and tuck their eggs warm on top of their feet,' sort each card into the Key detail bin or the Wonder question bin.",
      pairs: [
        ["Penguins warm eggs on top of their feet", "Key detail bin"],
        ["What do baby penguin chicks eat first?", "Wonder question bin"],
        ["Penguins huddle together against icy wind", "Key detail bin"],
        ["How deep can a penguin dive underwater?", "Wonder question bin"],
      ],
    },
    check: {
      prompt: "Listen to this read-aloud piece: 'Ana pressed three marigold seeds into damp soil and set the clay pot on the sunny kitchen sill so the sprouts could soak up warm light.' Why did Ana place the pot on the sunny sill?",
      choices: [
        "To keep the pot in cold shadows",
        "To hide the seeds under a towel",
        "So the sprouts could soak up warm light",
      ],
      correct: 2,
    },
    reteach:
      "Let's use our two baskets while listening to a short bee clip: 'Honeybees wiggle in a figure-eight dance inside the hive to show sister bees which way bright flowers grow.' Drop what the clip TOLD us ('Bees dance to show where flowers grow') into the green Fact Basket. Now drop what you STILL WONDER ('How far away can bees fly for flowers?') into the blue Wonder Basket. Pointing, signing, matching cards, or using AAC works in both baskets!",
    transfer: {
      setting: "watching a museum clip",
      prompt: "At a science museum kiosk, a short clip explains: 'Giant plant-eating dinosaurs left wide round footprints in soft riverbank mud millions of years ago.' Which detail came directly from the clip?",
      choices: [
        "Dinosaurs wore knitted wool scarves",
        "Plant-eating dinosaurs left wide round tracks in riverbank mud",
        "Dinosaurs lived inside modern zoos",
      ],
      correct: 1,
    },
    show: {
      prompt: "Listen to this short read-aloud: 'Sam pulled his creaky red wagon up the grassy hill to carry heavy pumpkins back to the porch.' Which choice answers a key detail AND pairs it with a matching question?",
      choices: [
        "Detail: Sam used a red wagon to haul heavy pumpkins; Question: Who helped Sam unload them on the porch?",
        "Detail: Sam flew a blue kite; Question: What color is my jacket?",
        "Detail: Pumpkins grow on tall oak trees; Question: Is lunch ready?",
      ],
      correct: 0,
      rubric: {
        what: "answered a key-detail question from an accessible read-aloud or clip and formed one related question via pointing, matching, sign, or AAC",
        notYet: "Selects details not present in the presentation or picks unrelated questions after replay.",
        partly: "Identifies the key detail accurately and selects a related wonder question after one basket cue.",
        yes: "Accurately identifies a key detail from the presentation and builds a relevant question about another part via preferred access.",
      },
    },
  },

  "ccss.ela.1.sl.3": {
    materials: "a 3-slot Missing-Fact Strip (Who, What, Where), short speaker message cards, and an AAC board",
    teach:
      "Sometimes a speaker tells us exciting news, yet leaves out ONE important fact we need! Imagine your teacher says, 'A gentle class visitor is coming tomorrow morning!' Wait—what kind of visitor? Asking one focused question—'Who or what is visiting?'—gets the missing fact ('a friendly box turtle!'). Once the speaker answers, you can check and show the brand-new fact you learned. Asking for a missing fact turns a puzzle into a clear plan!",
    guided: {
      prompt: "Coach Rivera announces, 'Remember to bring your special field-day item on Friday morning!' He did not name the item yet. Which question gets the missing fact from Coach Rivera?",
      choices: [
        "Is Friday after Thursday?",
        "What special item should we bring on Friday?",
        "Do you like rainy afternoons?",
      ],
      correct: 1,
      hint: "Notice which piece Coach Rivera left out—we know WHEN (Friday), so ask WHAT to bring.",
    },
    practice: {
      prompt: "Coach Rivera answers your question: 'Please bring a refillable water bottle and comfortable sneakers.' Which choice shows the clarified fact you just learned?",
      choices: [
        "Bring paintbrushes and clay on Friday",
        "Bring a winter sled to the gym",
        "Bring a water bottle and sneakers for field day",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each incomplete speaker announcement to the missing-fact question bin that clears it up.",
      pairs: [
        ["Meet our reading group right after lunch!", "Where should we meet? bin"],
        ["Bring the blue library one to circle.", "Which item do you mean? bin"],
        ["Wait for your partner beside the gate!", "Who is my partner? bin"],
        ["Leave your finished clay piece over there.", "Where should we put it? bin"],
      ],
    },
    check: {
      prompt: "Your classmate says, 'I dropped something near the swings at recess.' Which fact is missing if you want to help look for it?",
      choices: [
        "What object was dropped",
        "Where the swings are located",
        "When recess happened",
      ],
      correct: 0,
    },
    reteach:
      "Let's lay out our three puzzle cards—WHO, WHAT, and WHERE—on the desk. Listen to this short message: 'Feed our class goldfish right before morning music.' Tap WHAT ('feed the goldfish')—we have that! Tap WHO ('us')—we have that! Wait—where is the fish food kept? That slot is blank! Tap the WHERE question card on your board ('Where is the fish food?'). When the speaker says 'On the top blue shelf,' fill the blank and show what you learned!",
    transfer: {
      setting: "in the art room",
      prompt: "In the art room, Ms. Chen explains, 'Wash your brushes carefully and set your wet paper bowls to dry.' You know what to wash, yet one location fact is missing. Which question gets it?",
      choices: [
        "Did we use watercolor paint today?",
        "What color is my apron?",
        "Where should we set our wet paper bowls to dry?",
      ],
      correct: 2,
    },
    show: {
      prompt: "The lunch helper says, 'Our class sits at a new spot today,' and after you ask where, replies, 'At the green round table by the window.' Which choice shows both the right missing-fact question and what you learned?",
      choices: [
        "Ask 'What is for dessert?' and learn to sit on the gym bleachers",
        "Ask 'Where is our new table?' and learn to sit at the green round table by the window",
        "Ask 'Who cooks soup?' and sit at the old square table",
      ],
      correct: 1,
      rubric: {
        what: "requested one missing fact from a speaker via speech, sign, picture cues, or AAC and accurately answered a question about the clarified information",
        notYet: "Asks about details already stated or cannot identify the clarified answer after the speaker responds.",
        partly: "Requests the missing fact with a Who/What/Where visual strip and recalls the clarified fact on a second try.",
        yes: "Independently asks a focused question for the missing fact and accurately demonstrates understanding of the clarified detail.",
      },
    },
  },

  "ccss.ela.1.sl.4": {
    materials: "a 3-pocket Story Apron (Looks Like, What Happened, Idea or Feeling), familiar-topic photo cards, and an AAC board",
    teach:
      "Describing something familiar is like painting a bright picture with words or symbols so your listener can see it too! Our Grade 1 description recipe has two ingredients: share two details that truly fit the topic, plus one connected idea or feeling. For example, about my red scooter: 'It has two shiny wheels and a silver ring-ring bell, and riding it down the sidewalk makes me feel proud!' Whether you share by pictures, sign, AAC, or voice, fitting details bring your idea to life.",
    guided: {
      prompt: "You want to describe a cozy neighborhood bakery to a classmate. Which pair of details truly fits a bakery?",
      choices: [
        "Deep ocean waves and shiny seashells",
        "Tall basketball hoops and squeaky gym floors",
        "Warm cinnamon rolls in the window and shelves of crusty bread",
      ],
      correct: 2,
      hint: "Picture what you really see and smell inside a bakery.",
    },
    practice: {
      prompt: "You already shared two details about your rainy walk: 'I wore yellow boots and splashed in deep sidewalk puddles.' Which addition shares a connected feeling or idea?",
      choices: [
        "Jumping in those puddles made me feel giggly and bright",
        "My pencil sharpener sits on the shelf",
        "Winter snowmen have carrot noses",
      ],
      correct: 0,
    },
    sort: {
      prompt: "You are describing a sunny Trip to the Beach. Sort each detail card into the Fits the beach bin or the Fits a different place bin.",
      pairs: [
        ["Warm crumbly sand between our toes", "Fits the beach bin"],
        ["Quiet bookshelves and library cards", "Fits a different place bin"],
        ["Foamy blue waves rolling up the shore", "Fits the beach bin"],
        ["Chalkboards and rows of wooden desks", "Fits a different place bin"],
      ],
    },
    check: {
      prompt: "Which short description of a pet tabby cat includes BOTH fitting details AND one connected feeling?",
      choices: [
        "Cats are animals that live in houses",
        "My tabby cat has soft striped fur and loud purrs, and petting her makes me feel calm",
        "I saw a yellow school bus and a shiny green frog",
      ],
      correct: 1,
    },
    reteach:
      "Look at our three pockets on the Story Apron: Pocket 1 holds What It Looks Like, Pocket 2 holds What Happened, and Pocket 3 holds How I Felt! Let's fill all three for visiting Grandma's porch swing: Pocket 1—'wooden swing with striped pillows'; Pocket 2—'we rocked back and forth watching fireflies'; Pocket 3—'I felt cozy and happy.' Dropping picture cards, signs, or AAC symbols into those three pockets builds a clear, warm description every time.",
    transfer: {
      setting: "at the dinner table",
      prompt: "At the dinner table, you tell your family about the classroom puppet show. Which description shares two clear details and a connected feeling?",
      choices: [
        "We made fuzzy sock puppets behind a blue curtain, and making everyone laugh felt awesome",
        "It was a thing at school today",
        "I want mashed potatoes and green peas please",
      ],
      correct: 0,
    },
    show: {
      prompt: "You are telling a partner about sliding down the snowy sledding hill. Which description gives two relevant details plus one connected idea or feeling?",
      choices: [
        "Snow is cold and white outside",
        "My red mittens are inside my cubby right now",
        "Our slick blue sled zoomed over the snowy bump, and gliding down made me feel excited",
      ],
      correct: 2,
      rubric: {
        what: "shared two relevant details about a familiar topic and one connected idea or feeling using pictures, sign, speech, or AAC",
        notYet: "Gives only a single vague label or unrelated facts without a connected feeling or idea.",
        partly: "Shares two relevant details about the topic and adds a connected feeling after one apron-pocket cue.",
        yes: "Clearly communicates two fitting topic details plus one connected idea or feeling using preferred communication access.",
      },
    },
  },

  "ccss.ela.1.sl.5": {
    materials: "crayons, blank story-illustration frames, pre-drawn visual symbol cards, and an AAC board",
    teach:
      "Words and symbols are wonderful—and adding a matching drawing or visual makes our ideas and feelings even clearer! Suppose you say, 'My kite has a funny tail and got tangled high up.' When you add a picture showing a kite with five colorful bows caught in a tall oak branch, your partner immediately sees what 'funny tail' and 'high up' mean! Good visuals do not have to be fancy art—they simply show one detail or feeling so your listener understands right away.",
    guided: {
      prompt: "Your short description says, 'I felt nervous before stepping onto the big yellow school bus for the first time.' Which drawing best makes your feeling clearer to a partner?",
      choices: [
        "A sketch of a child clutching a backpack tightly with wide eyes beside huge bus steps",
        "A drawing of a bowl of tomato soup and a spoon",
        "A picture of a sleeping turtle on a sunny log",
      ],
      correct: 0,
      hint: "Look for the picture that clearly shows the nervous feeling right beside the school bus.",
    },
    practice: {
      prompt: "You tell your partner, 'Our class block tower stood taller than the reading table,' and add a drawing of the wooden tower rising above the table's top. Which detail does your drawing make clearest?",
      choices: [
        "What snack the class ate afterward",
        "How tall the block tower grew compared to the table",
        "How loud the playground bell sounded",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each message-and-picture pairing into either the Picture clarifies the message bin or the Picture does not match bin.",
      pairs: [
        ["'My rain boots have frog faces' + drawing of green frog-face boots", "Picture clarifies the message bin"],
        ["'Our puppy chased a red ball' + sketch of an empty desk", "Picture does not match bin"],
        ["'I felt proud finishing my puzzle' + picture of big smile beside complete puzzle", "Picture clarifies the message bin"],
        ["'We saw three bright stars' + drawing of a sandwich", "Picture does not match bin"],
      ],
    },
    check: {
      prompt: "You describe a math station: 'We sorted shiny buttons by shape into three clear jars.' Which visual display helps a classmate picture your work most clearly?",
      choices: [
        "A picture of a bicycle parked outside",
        "A sticker of a yellow sun with clouds",
        "A sketch showing three jars labeled round, square, and star buttons",
      ],
      correct: 2,
    },
    reteach:
      "Play 'Show the Secret Detail' with Echo! Listen to this sentence: 'My snow fort has a curved tunnel door.' Without a picture, your friend might imagine a plain square box. Now draw or pick the picture card showing a snowy round arch tunnel, and tap the words 'curved tunnel door' to link them! That visual answers 'What did it look like?' in one glance—and pointing, matching, signing, or AAC all let you show the connection.",
    transfer: {
      setting: "making a class poster",
      prompt: "You are making a class hallway poster saying, 'Our sunflower sprout grew two fuzzy green leaves.' Which drawing or photo clarifies that exact detail?",
      choices: [
        "A picture of a red fire hydrant on a corner",
        "A close-up drawing of the thin stem with two fuzzy green leaves",
        "A sketch of a winter snowflake falling",
      ],
      correct: 1,
    },
    show: {
      prompt: "Your message says, 'The bumpy wagon ride shook our basket of bright red apples.' Which choice picks a helpful visual AND tells what it clarifies?",
      choices: [
        "Add a drawing of apples bouncing in a wagon on a rocky trail to clarify how bumpy the ride was",
        "Add a picture of an empty swimming pool to clarify the color blue",
        "Add a sketch of a sleeping cat to clarify lunchtime",
      ],
      correct: 0,
      rubric: {
        what: "added a selected or drawn visual to a short description and indicated which detail or feeling the visual makes clearer",
        notYet: "Chooses an unrelated picture or cannot indicate how the picture connects to the description.",
        partly: "Selects a matching clarifying picture and points to the connected detail after one guiding prompt.",
        yes: "Adds a purposeful drawing or visual to a description and clearly indicates which idea, detail, or feeling it clarifies.",
      },
    },
  },

  "ccss.ela.1.sl.6": {
    materials: "two-color Sentence Train cards (Blue Who/What engine + Green What-Happened car), picture-word tiles, and an AAC board",
    teach:
      "Sometimes a single word works fine—like saying 'Juice' when someone holds up two cups. Other times, a partner was not looking, so a tiny word leaves them guessing! If you run up and only say 'Spilled!', your teacher wonders WHO or WHAT spilled! Putting both halves together into a complete simple sentence—'The blue paint cup spilled on the mat'—shares a whole clear thought. You can build complete sentences with picture words, sign, speech, or your AAC board.",
    guided: {
      prompt: "Your classmate walks back from the water fountain and asks what happened on the block rug. Which message shares a complete sentence so your classmate gets the whole idea?",
      choices: [
        "Tall tower",
        "Our tall block tower tumbled onto the rug",
        "Right over there",
      ],
      correct: 1,
      hint: "A complete sentence names both WHO or WHAT and WHAT HAPPENED.",
    },
    practice: {
      prompt: "You visit the school nurse because you scraped your knee near the slide, and she asks what happened. Which choice puts a whole clear thought into a complete sentence?",
      choices: [
        "On the slide",
        "Scraped knee",
        "I bumped my knee beside the metal slide",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each message card into either the Whole thought sentence bin or the Missing part fragment bin.",
      pairs: [
        ["The gray kitten climbed the porch step", "Whole thought sentence bin"],
        ["Under the big oak tree", "Missing part fragment bin"],
        ["Maya painted a bright purple butterfly", "Whole thought sentence bin"],
        ["Three shiny yellow pencils", "Missing part fragment bin"],
      ],
    },
    check: {
      prompt: "The librarian asks which book you enjoyed during quiet reading. Which response uses a complete simple sentence?",
      choices: [
        "I liked the funny book about the dancing bear",
        "The dancing bear",
        "Funny book",
      ],
      correct: 0,
    },
    reteach:
      "Let's snap together our two-color Sentence Train! Every whole-thought train needs a Blue Engine (WHO or WHAT) hooked onto a Green Car (WHAT HAPPENED). Look at 'Red wagon'—that is only a Blue Engine sitting on the track with no action! Now snap on the Green Car: 'The red wagon rolled down the path.' Choo-choo—now the whole idea travels clearly to your listener by picture tiles, sign, AAC, or voice!",
    transfer: {
      setting: "at afternoon pickup",
      prompt: "At afternoon pickup, your parent asks what your class did in music today. Which answer gives a whole clear sentence?",
      choices: [
        "Wooden rhythm sticks",
        "In the music room",
        "Our class tapped steady beats with wooden rhythm sticks",
      ],
      correct: 2,
    },
    show: {
      prompt: "Look at an illustrated scene where a girl pours water onto drooping yellow daisies in a flowerpot. Which choice assembles a complete simple sentence explaining what is happening?",
      choices: [
        "Drooping yellow daisies",
        "The girl waters the drooping yellow daisies",
        "Watering can on table",
      ],
      correct: 1,
      rubric: {
        what: "assembled or delivered a complete simple sentence via picture words, sign, speech, or AAC for a situation needing a full explanation",
        notYet: "Gives only a single word or incomplete fragment that omits either who/what or the action.",
        partly: "Builds a complete simple sentence after snapping together a two-color Engine + Car visual cue.",
        yes: "Independently assembles or delivers a clear complete simple sentence for the situation using preferred communication mode.",
      },
    },
  },
  // ─────────────────────────────── GRADE 2 ───────────────────────────────

  "aivo.speech.2.core-plus-fringe": {
    materials: "an AAC tablet or communication flip-book with core home-page words (I, want, like, open, put, look, more) and activity fringe folders (Art, Music, Science, Recess)",
    teach:
      "Your communication board holds two powerhouse word teams! Core words live on your Home page because you use them all day long—words like 'I,' 'open,' 'put,' 'more,' and 'like.' Fringe words live in topic folders for specific activities—words like 'watercolor,' 'xylophone,' or 'magnifying glass.' When you link core words with a fringe word into a three-symbol message like 'I + open + paintbox' or 'more + shiny + glitter,' your partner knows your exact meaning across every school routine!",
    guided: {
      prompt: "During art class, you want to tell your table partner that you would like to use the watercolor tray. Which three-symbol AAC message mixes reusable core words with an art fringe word?",
      choices: [
        "I + want + watercolors",
        "Want + more + again",
        "Watercolors + paint + easel",
      ],
      correct: 0,
      hint: "Look for a three-part message that combines everyday core words ('I', 'want') with the special art word ('watercolors').",
    },
    practice: {
      prompt: "During music class, your partner taps a sparkling metal xylophone and you want to share how much you enjoy it. Which three-symbol message pairs core words with the topic word?",
      choices: [
        "Look + go + stop",
        "I + like + xylophone",
        "Xylophone + drum + maraca",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each AAC symbol card into either the Everyday core word bin or the Activity fringe word bin.",
      pairs: [
        ["help", "Everyday core word bin"],
        ["microscope", "Activity fringe word bin"],
        ["more", "Everyday core word bin"],
        ["tambourine", "Activity fringe word bin"],
      ],
    },
    check: {
      prompt: "Out at recess, you want to invite a classmate to join you on the climbing wall. Which three-symbol combination uses both core words and a playground fringe word?",
      choices: [
        "Go + up + now",
        "Wall + ladder + rope",
        "Play + on + wall",
      ],
      correct: 2,
    },
    reteach:
      "Think of building a craft with a toolbox! Your everyday core words ('I,' 'put,' 'open,' 'look') are like glue and tape—you use them in almost every project. Your fringe words ('sprout,' 'glitter,' 'spoon') are the special project pieces! Lay down two green core cards ('look' + 'big') beside one orange science fringe card ('caterpillar') to read 'look + big + caterpillar.' Mixing both colors lets you say almost anything across the school day.",
    transfer: {
      setting: "in the school cafeteria",
      prompt: "In the cafeteria line, you want a helping of warm cornbread beside your soup. Which three-symbol AAC sequence joins core words with the cafeteria topic word?",
      choices: [
        "Cornbread + bowl + tray",
        "Want + warm + cornbread",
        "More + please + here",
      ],
      correct: 1,
    },
    show: {
      prompt: "At the classroom planting table, you want to let your science partner know you are placing a soil scoop inside the pot. Which three-part AAC message links core words with a garden fringe word?",
      choices: [
        "Put + in + soil",
        "Soil + seeds + trowel",
        "Put + it + there",
      ],
      correct: 0,
      rubric: {
        what: "combined three symbols or words across school routines, mixing at least one reusable core word with a context-specific fringe word",
        notYet: "Activates only isolated single words or strings three unrelated words without combining core and activity vocabulary.",
        partly: "Builds a three-part core-plus-fringe message after one visual cue pointing to the Home page and the activity folder.",
        yes: "Independently combines reusable core words and context-specific fringe words into clear three-symbol messages across school routines.",
      },
    },
  },

  "aivo.speech.2.repair-misunderstood": {
    materials: "an AAC board with a 'Not that / Try again' button, repair-strategy picture cards (Repeat Clearly, Pick Different Word, Point and Show), and partner role-play props",
    teach:
      "Even when you send a clear message, a communication partner can sometimes mishear, look away, or guess the wrong thing! When a misunderstanding happens, it is NEVER your fault—and you have three calm repair superpowers! First, signal 'Not that' or 'Wait.' Next, either repeat your message clearly, swap in a sharper or different word, or add a point or sign. Finally, check your partner's face or action to make sure your true meaning landed!",
    guided: {
      prompt: "You tap 'cold' on your AAC device because you want cold water from your bottle, yet the helper walks over and closes the classroom window. Which repair message clears up the mix-up?",
      choices: [
        "Give up and stay thirsty all afternoon",
        "Tap 'Not that,' then send 'want + cold + water' and point to your bottle",
        "Tap 'window' three times without changing anything",
      ],
      correct: 1,
      hint: "Signal that the partner guessed the wrong meaning, then add a more specific word or gesture so they know you meant water.",
    },
    practice: {
      prompt: "During an art project, your partner thinks you asked for a 'clean table' when you actually wanted the 'green marker.' Which repair step helps your partner catch your real meaning?",
      choices: [
        "Walk away without letting your partner know",
        "Sit silently and wait for someone else to guess",
        "Send 'green + marker' again clearly and point toward the art bin",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each response to a partner mix-up into either the Helpful message repair bin or the Leaves partner guessing bin.",
      pairs: [
        ["Swap a vague word for a clearer word", "Helpful message repair bin"],
        ["Turn around and stop communicating", "Leaves partner guessing bin"],
        ["Repeat the AAC message and add a point", "Helpful message repair bin"],
        ["Keep nodding even though they brought the wrong item", "Leaves partner guessing bin"],
      ],
    },
    check: {
      prompt: "After a mix-up over art supplies, you repair your message to say 'want + red + clay.' How do you check that your intended meaning actually reached your partner?",
      choices: [
        "Watch to see if your partner reaches for the red clay or confirms 'Oh, red clay!'",
        "Close your AAC board immediately without looking back",
        "Start naming random colors until the bell rings",
      ],
      correct: 0,
    },
    reteach:
      "Imagine walking on a trail and finding a fallen branch blocking one path—you simply step onto a second clear path to reach the same park! Repairing a missed message works the exact same way. Try our three-card Repair Bridge with Echo Puppet: Card 1 says 'No, not that,' Card 2 chooses either Repeat Slowly, Swap to a Clearer Word, or Add a Gesture/Point, and Card 3 checks that Echo Puppet holds up the right object. Your meaning deserves to be understood!",
    transfer: {
      setting: "at the school office",
      prompt: "At the school office desk, you ask for an ice pack after bumping your wrist, yet the office helper thinks you asked for a hall pass. Which repair action gets your message across?",
      choices: [
        "Take the hall pass even though your wrist hurts",
        "Repeat the word 'pass' louder",
        "Signal 'No,' select 'ice + pack' or point to your wrist, and check that she brings ice",
      ],
      correct: 2,
    },
    show: {
      prompt: "During library checkout, your partner hands you a book about trucks when you asked for a book about ducks. Which sequence repairs the misunderstanding and confirms your meaning landed?",
      choices: [
        "Keep the truck book quietly so you do not bother your partner",
        "Signal 'Not that,' send 'duck + bird + book' or show a duck picture, and check that your partner grabs the duck book",
        "Tap 'book' once more without adding any clue about ducks",
      ],
      correct: 1,
      rubric: {
        what: "used AAC, pointing, or sign to repeat or revise a misunderstood message and checked that the intended meaning reached the partner",
        notYet: "Accepts the unintended item or withdraws without attempting to repeat or clarify the message.",
        partly: "Sends a revised message after one repair-card cue, though needs a reminder to check partner understanding.",
        yes: "Calmly repeats or revises a misunderstood message using preferred AAC, sign, or gesture and verifies the partner understood.",
      },
    },
  },

  "aivo.speech.2.share-daily-news": {
    materials: "a Morning News Choice Board (Home News, Classroom News, Pretend Story Card), AAC device or board, and news-detail picture frames",
    teach:
      "Sharing one chosen piece of daily news is a friendly way to connect with classmates each morning! Best of all, YOU stay in charge of what you share—it can be real home news, something cool from school, or a fun pretend news card from our basket if you prefer to keep home private. Pick ONE event and send ONE clear detail on your device or board—like 'Yesterday + puppy + splashed' or 'Pretend + robot + baked muffins'—so your partner can tell right away what happened!",
    guided: {
      prompt: "You want to use your AAC board at morning meeting to share one chosen bit of news so your partner can picture what happened. Which news message gives a clear, meaningful detail?",
      choices: [
        "Yesterday",
        "Thing",
        "Saturday + I + rode + train",
      ],
      correct: 2,
      hint: "Pick the message that tells a partner WHO and WHAT happened instead of leaving them guessing.",
    },
    practice: {
      prompt: "Leo arrives at school feeling quiet and does not want to share anything personal from home today. Which choice on the Morning News Board honors Leo's privacy while still letting him share?",
      choices: [
        "Pick a fun supplied news card like 'The class snail climbed the glass' to share on his device",
        "Force himself to share private family news he wants to keep secret",
        "Refuse all morning greeting choices forever",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each morning AAC message into either the Clear news detail bin or the Too vague to tell bin.",
      pairs: [
        ["Dad + made + berry pancakes", "Clear news detail bin"],
        ["Stuff + happened", "Too vague to tell bin"],
        ["Pretend + dragon + played soccer", "Clear news detail bin"],
        ["That + one", "Too vague to tell bin"],
      ],
    },
    check: {
      prompt: "Maya uses her AAC tablet to share her morning news strip: 'Sunday + grandma + planted + tulips.' What meaningful detail can Maya's partner identify from her message?",
      choices: [
        "Maya lost her winter boots in a snowbank",
        "Maya and her grandma planted tulips on Sunday",
        "Maya wants to play kickball right now",
      ],
      correct: 1,
    },
    reteach:
      "Look at our Morning News Postcard! It has just two picture windows: Window 1 shows WHO the news is about (you, a pet, a classmate, or a silly pretend character), and Window 2 shows ONE THING THAT HAPPENED! Let's try a supplied pretend card together: Window 1 = 'penguin,' Window 2 = 'wore rain boots.' Tap 'penguin + wore + boots' on your board! Your partner smiles and says, 'A penguin wore rain boots!' One chosen item plus one clear detail makes great daily news.",
    transfer: {
      setting: "riding home after school",
      prompt: "On the ride home, a family member asks for one bit of news from your school day. Which AAC or spoken message gives one clear school detail they can picture?",
      choices: [
        "Today + we + painted + clay bowls",
        "School",
        "Maybe tomorrow",
      ],
      correct: 0,
    },
    show: {
      prompt: "You pick a supplied classroom news card showing our librarian unboxing shiny new space books. Which AAC message sends one meaningful detail so your partner knows what happened?",
      choices: [
        "Book + room",
        "New + stuff",
        "Librarian + opened + space books",
      ],
      correct: 2,
      rubric: {
        what: "chose an actual, fictional, or supplied news item and sent one meaningful detail via AAC so a partner could identify what happened",
        notYet: "Activates a single vague symbol that does not tell a partner what happened, even with a supplied news card.",
        partly: "Sends a recognizable news detail after a partner points to the Who and What-Happened postcard windows.",
        yes: "Independently selects a chosen or supplied news item and communicates one clear, meaningful detail via AAC that a partner can identify.",
      },
    },
  },

  "aivo.speech.2.produce-r-words": {
    materials: "two sound-position bins (Front /r/ Rocket Bin and Vowel-Partner r Star-Bird Bin), picture cards for rabbit, rocket, car, barn, bird, and turtle, and an AAC board",
    targetPhonemes: ["/r/", "/ɑr/", "/ɝ/"],
    teach:
      "The r sound loves sitting in two different spots inside words! First, hear Front /r/ leading the start of a word—like 'rabbit,' 'rain,' and 'rocket.' Next, hear Vowel-Partner r hugging right next to a vowel inside or at the end of a word—like /ɑr/ in 'car' and 'barn,' or /ɝ/ in 'bird' and 'fern.' Spotting which position holds the r sound builds strong ear awareness. Saying any word aloud is always optional and unhurried—only if it fits your speech plan with your SLP!",
    guided: {
      prompt: "Listen to Echo model the word 'radish'—rrr-radish—with the /r/ sound leading right at the front. Which position bin matches where /r/ lives in 'radish'?",
      choices: [
        "The Front /r/ Rocket bin",
        "The Vowel-Partner /ɑr/ bin like 'car'",
        "The No-r-sound bin",
      ],
      correct: 0,
      hint: "Listen to the very first sound your ears catch when Echo begins 'radish.'",
    },
    practice: {
      prompt: "Echo models three picture words: 'boat,' 'bird,' and 'bell.' Which picture name contains a vowel-partner r sound (/ɝ/) tucked inside the word?",
      choices: [
        "boat",
        "bird",
        "bell",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Drag each picture word card into either the Front /r/ sound bin or the Vowel-partner r bin.",
      pairs: [
        ["rocket", "Front /r/ sound bin"],
        ["car", "Vowel-partner r bin"],
        ["rainbow", "Front /r/ sound bin"],
        ["turtle", "Vowel-partner r bin"],
      ],
    },
    check: {
      prompt: "Listen to Echo model 'car,' then listen to 'rug,' 'bun,' and 'barn.' Which word shares the same vowel-partner /ɑr/ sound as 'car'?",
      choices: [
        "rug",
        "bun",
        "barn",
      ],
      correct: 2,
    },
    reteach:
      "Let's sort two sound baskets using picture cards—pointing or tapping your AAC board counts fully! Put the Rocket picture on Basket One for words starting with front /r/, like 'rope' and 'ring.' Put the Star-and-Bird picture on Basket Two for words where r hugs a vowel inside or at the end, like 'scarf' (/ɑr/) and 'shirt' (/ɝ/). Listen calmly to Echo's model for each card, drop it in the matching basket, and decide for yourself whether to try one word with your speech teacher or pass.",
    transfer: {
      setting: "in the animal book bin",
      prompt: "While browsing animal cards in the classroom book bin, Echo models 'shark' and asks where the r sound sits in that word. Which choice matches what you hear?",
      choices: [
        "Leading right at the front of the word",
        "Hugging the vowel inside the word like 'car'",
        "There is no r sound anywhere in 'shark'",
      ],
      correct: 1,
    },
    show: {
      prompt: "Echo models the picture word 'farm' beside the two position cards. Select where the r sound belongs—and if speech practice is in your plan, you may choose one word to try with your SLP or pass.",
      choices: [
        "In the vowel-partner r position like 'car'",
        "At the very front before the first vowel like 'rain'",
        "Nowhere in the word",
      ],
      correct: 0,
      rubric: {
        what: "matched modeled initial /r/ and r-colored vowels (/ɑr/, /ɝ/) to their word positions using picture or AAC choices, with optional unhurried SLP practice",
        notYet: "Places initial /r/ and vowel-partner r words into the same bin without distinguishing position after repeated models.",
        partly: "Sorts initial /r/ words accurately and identifies vowel-partner r words after one side-by-side car/rain model.",
        yes: "Consistently matches modeled initial /r/ and r-colored vowels to the correct position via preferred access and freely chooses to try or pass with an SLP.",
      },
    },
  },

  "aivo.speech.2.produce-th-words": {
    materials: "a Wind-Swirl card (quiet air /θ/), a Bumblebee card (buzzy voice /ð/), picture cards for thumb, bath, tooth, this, feather, and mother, and an AAC board",
    targetPhonemes: ["/θ/", "/ð/"],
    teach:
      "Did you know the two letters 't-h' actually make TWO different cousin sounds? Listen closely while Echo models both! Quiet-air /θ/ (like 'thumb' and 'three') uses only a gentle breeze of air—no buzz in the throat at all, like our Wind-Swirl card. Buzzy-voice /ð/ (like 'this' and 'feather') turns on a soft throat hum—like our Bumblebee card! You can rest two fingers lightly on the side of your throat while Echo models or match by ears alone. Saying words aloud is always optional with your SLP!",
    guided: {
      prompt: "Listen to Echo model 'tooth'—feeling or hearing only soft, quiet air at the end with zero buzz. Which cue card matches the th sound in 'tooth'?",
      choices: [
        "The Bumblebee card for buzzy /ð/",
        "The Wind-Swirl card for quiet-air /θ/",
        "The Drum card for a loud pop",
      ],
      correct: 1,
      hint: "Notice whether the th sound at the end of 'tooth' hums like a bee or whispers softly like a breeze.",
    },
    practice: {
      prompt: "Echo models the word 'weather' and highlights the warm humming sound right in the middle. Which th sound group belongs with 'weather'?",
      choices: [
        "No th sound at all",
        "Quiet-air /θ/ like 'thumb'",
        "Buzzy-voice /ð/ like 'this'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each modeled th picture word into either the Quiet air /θ/ bin or the Buzzy voice /ð/ bin.",
      pairs: [
        ["thumb", "Quiet air /θ/ bin"],
        ["this", "Buzzy voice /ð/ bin"],
        ["bath", "Quiet air /θ/ bin"],
        ["mother", "Buzzy voice /ð/ bin"],
      ],
    },
    check: {
      prompt: "Listen to Echo model 'three' (quiet air /θ/), followed by 'thorn,' 'they,' and 'them.' Which word shares the exact same quiet-air /θ/ sound as 'three'?",
      choices: [
        "thorn",
        "they",
        "them",
      ],
      correct: 0,
    },
    reteach:
      "Let's compare our two cousin cards side by side—no talking required unless you choose to try! Put the blue Wind-Swirl card on the left for quiet whisper-breeze /θ/ words like 'moth' and 'path.' Put the yellow Bumblebee card on the right for gentle humming /ð/ words like 'that' and 'brother.' Notice how both look identical in spelling ('th'), yet our ears can spot the quiet breeze versus the soft bee hum! Pointing, marking, or tapping AAC shows full mastery.",
    transfer: {
      setting: "on a nature walk",
      prompt: "On a class nature walk, you find a soft striped 'feather' on the trail, and Echo models its warm humming middle sound. Which sound card matches 'feather'?",
      choices: [
        "The Wind-Swirl quiet-air /θ/ card",
        "The Silent-letter card",
        "The Bumblebee buzzy-voice /ð/ card",
      ],
      correct: 2,
    },
    show: {
      prompt: "Echo models two words side by side: 'think' (quiet breeze) and 'smooth' (gentle buzz). Which choice pairs each word with its matching th sound group?",
      choices: [
        "'think' goes with buzzy /ð/ and 'smooth' goes with quiet /θ/",
        "'think' goes with quiet /θ/ and 'smooth' goes with buzzy /ð/",
        "Both 'think' and 'smooth' have no th sound",
      ],
      correct: 1,
      rubric: {
        what: "sorted familiar models of voiceless /θ/ and voiced /ð/ by pointing, marking, or AAC, with optional unhurried SLP production practice",
        notYet: "Groups voiced and voiceless th models together without differentiating quiet air from buzzy voice after modeling.",
        partly: "Sorts three of four modeled th words accurately and corrects the fourth after one Wind-Swirl vs Bumblebee cue.",
        yes: "Accurately distinguishes modeled quiet /θ/ and voiced /ð/ words via preferred access and comfortably decides whether to try or pass with an SLP.",
      },
    },
  },

  "aivo.speech.2.targets-in-sentences": {
    materials: "sentence word-strip cards, a transparent highlighting counter, target-sound icon cards (/s/, /l/, /r/, /ʃ/), and an AAC board",
    targetPhonemes: ["/s/", "/l/", "/r/", "/ʃ/"],
    teach:
      "Spotting a single target sound inside a whole sentence makes you a true Sentence Sound Detective! Listen to Echo read: 'The puppy hid by the blue tent.' If our chosen sound is /l/, we scan one word at a time until our ears catch 'blue' and slide our clear counter right onto it! Finding your sound inside sentences builds awesome listening awareness. Remember: this screen checks your sound spotting—any spoken practice is strictly optional and recorded separately with your SLP at your own pace.",
    guided: {
      prompt: "Echo reads the sentence: 'My cat sat on a warm mat.' Slide your mental counter to the one word in that sentence that contains the /s/ sound.",
      choices: [
        "cat",
        "warm",
        "sat",
      ],
      correct: 2,
      hint: "Listen word by word for the soft snake-hiss /s/ sound—'My... cat... sat...'",
    },
    practice: {
      prompt: "Listen carefully to Echo read: 'Ben ate a big red fig.' Which word in this short sentence carries the /r/ sound?",
      choices: [
        "red",
        "big",
        "fig",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Listen to each short sentence and sort it into the bin for the target sound hiding inside one of its words.",
      pairs: [
        ["Mom bought a shiny hat.", "Contains /ʃ/ (sh) bin"],
        ["Ben sat on a big mat.", "Contains /s/ bin"],
        ["Tim dug a deep hole.", "Contains /l/ bin"],
        ["Dan fed a red hen.", "Contains /r/ bin"],
      ],
    },
    check: {
      prompt: "Echo models this question slowly: 'Did Ava pack a blue dish?' Which word in the sentence holds the quiet /ʃ/ (sh) sound?",
      choices: [
        "pack",
        "dish",
        "blue",
      ],
      correct: 1,
    },
    reteach:
      "When a whole sentence feels busy, let's place each word on its own stepping-stone card! Lay out 'Tom — gave — me — a — pink — sock' in a neat row. Tell your ears which single sound we are hunting—like /s/! Tap each stone while Echo reads it slowly: 'Tom' (no), 'gave' (no), 'me' (no), 'a' (no), 'pink' (no), 'sock' (yes—/s/!). Pointing to the winning stone or tapping it on your AAC board shows great ear power, and trying the sentence aloud is always your choice with your SLP.",
    transfer: {
      setting: "in the reading corner",
      prompt: "In the reading corner, you scan the sentence 'Dad can bake a plum pie' hunting for the /l/ sound. Which word holds /l/?",
      choices: [
        "plum",
        "bake",
        "pie",
      ],
      correct: 0,
    },
    show: {
      prompt: "Echo reads the short sentence 'Tom gave me a pink sock' while you hunt for the /s/ sound. Which word do you mark by pointing, matching, or AAC?",
      choices: [
        "gave",
        "pink",
        "sock",
      ],
      correct: 2,
      rubric: {
        what: "located the word containing a selected target sound in short sentences by pointing, matching, or AAC (with any optional verbal SLP criterion recorded separately)",
        notYet: "Selects words without the target phoneme across repeated slow sentence reads.",
        partly: "Identifies the target-sound word in a short sentence after breaking the sentence into word-by-word stepping stones.",
        yes: "Accurately locates the word holding the chosen target sound inside short sentences via preferred access without any timed speech pressure.",
      },
    },
  },

  "aivo.speech.2.chart-easy-hard-talks": {
    materials: "a two-column personal Talk Map (Feels Easier / Feels Harder), talking-situation picture cards, feeling/reason symbols (calm, noisy, lots of eyes, fun, tight), and an AAC board",
    teach:
      "Different talking situations can feel totally different from person to person—and even from day to day! Look at fictional student Kai's Talk Map: Kai put 'chatting with my dog on the porch' in his Feels Easier column with a 'calm' feeling card, and put 'calling out an answer in a noisy gym' in his Feels Harder column with a 'loud and crowded' card. No feeling is ever wrong! Organizing talking situations on a chart with a feeling or reason helps you and your speech teacher understand what supports you best.",
    guided: {
      prompt: "On Kai's Talk Map, he placed 'talking with my best friend on a quiet park bench' in his Feels Easier column. Which feeling or reason card fits why Kai placed it there?",
      choices: [
        "Calm and relaxed because only one trusted listener is there",
        "Too loud to hear because thirty people are shouting",
        "Uncomfortable because a giant spotlight is shining",
      ],
      correct: 0,
      hint: "Think about why a quiet bench with one close friend feels easier for Kai.",
    },
    practice: {
      prompt: "Next, Kai placed 'ordering food in a bustling cafeteria line' in his Feels Harder column. Which reason symbol best explains that placement on Kai's chart?",
      choices: [
        "Empty quiet hallway with nobody nearby",
        "Noisy room with lots of people waiting behind me",
        "Cozy reading blanket at bedtime",
      ],
      correct: 1,
    },
    sort: {
      prompt: "To build a Talk Map, we pair each talking situation with a feeling or reason. Sort each card into the Talking situation bin or the Feeling or reason bin.",
      pairs: [
        ["Reading aloud to a plush bear", "Talking situation bin"],
        ["Feels calm and unpressured", "Feeling or reason bin"],
        ["Answering roll call in a crowded gym", "Talking situation bin"],
        ["Feels loud with lots of eyes watching", "Feeling or reason bin"],
      ],
    },
    check: {
      prompt: "If two classmates sort the exact same set of talking-situation cards onto their personal charts, what is true about their two charts?",
      choices: [
        "Both charts must match identically or one child made a mistake",
        "Only adults are allowed to decide which column each card belongs in",
        "Each chart can look completely different because personal feelings belong to each learner",
      ],
      correct: 2,
    },
    reteach:
      "Let's use two colored folders—a Green Cozy Folder and a Blue Tricky Folder—to practice with fictional classmate Zoe's cards! First, pick a talking-situation picture (like 'telling a joke to my sister' or 'asking a new librarian a question') and tuck it into whichever folder feels right to you. Second, clip one feeling or reason card onto the folder—like 'safe,' 'exciting,' 'nervous,' or 'noisy.' And remember: you can move cards anytime your feelings change, or pick 'Not sure'!",
    transfer: {
      setting: "before a family gathering",
      prompt: "Before a big family holiday dinner, fictional friend Maya puts 'greeting ten relatives at the front door' in her Harder column. Which feeling or reason card fits her chart?",
      choices: [
        "Quiet empty room with just one kitten",
        "Feels overwhelming when many people ask questions at once",
        "Because nobody is home at all",
      ],
      correct: 1,
    },
    show: {
      prompt: "Fictional student Devin sorted 'chatting with a buddy at art' into Easier and 'giving a speech to the whole auditorium' into Harder. Which choice pairs one clear feeling or reason with each category?",
      choices: [
        "Easier: relaxed with one friend; Harder: nervous with a big crowd watching",
        "Easier: nobody likes art; Harder: auditoriums have red chairs",
        "Easier: loud sirens; Harder: quiet naps",
      ],
      correct: 0,
      rubric: {
        what: "sorted two or more pictured talking situations into personal categories and matched a feeling or reason symbol to each via sign, AAC, or voice",
        notYet: "Places cards without connecting situations to any feeling or reason card after modeling.",
        partly: "Sorts two talking situations into categories and matches a feeling or reason symbol to one category with a cue.",
        yes: "Sorts talking situations into personal categories and uses feeling or reason symbols, sign, or AAC to explain each category authentically.",
      },
    },
  },

  "aivo.speech.2.ease-out-of-stuck": {
    materials: "a soft kitchen sponge, a loosely tied shoelace, low-pressure support cards (Pause, Loosen Slowly, Breathe, Use AAC or Point), and an AAC board",
    teach:
      "Think about what happens when a shoelace gets tangled in a knot: yanking it hard makes the knot pull even tighter! Instead, pausing for a beat and loosening the strings gently lets the knot open smoothly. Sometimes a spoken word feels stuck or locked in the same way. Low-pressure supports—like pausing briefly, slowly releasing tight lips or jaw, taking an easy breath, letting the bump happen without forcing it, or tapping your AAC board—keep talking comfortable without ever rushing!",
    guided: {
      prompt: "In our story, Mateo starts to say 'bicycle' and feels his lips lock tightly on the first sound. Which choice shows a low-pressure ease-out support instead of pushing harder?",
      choices: [
        "Press his lips even tighter and force the sound out loudly",
        "Pause for a calm moment, loosen his lips slowly, and glide into the word—or point to his board",
        "Hold his breath and rush through the rest of the sentence",
      ],
      correct: 1,
      hint: "Just like untying a shoelace knot, loosening slowly works much better than yanking harder.",
    },
    practice: {
      prompt: "While telling a puppet story, Ava notices her tongue pressing hard on the word 'melon.' Which calm support helps Ava handle that tight moment without feeling rushed?",
      choices: [
        "Slam her fist on the desk to shove the word out",
        "Skip sharing her idea completely",
        "Release the squeeze slowly or take a pause and use AAC if she prefers",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each response to a tight, stuck word into either the Low-pressure support bin or the Adds extra pushing bin.",
      pairs: [
        ["Pause and slowly loosen tight lips", "Low-pressure support bin"],
        ["Shove harder with a tight jaw", "Adds extra pushing bin"],
        ["Take a calm breath or tap an AAC word", "Low-pressure support bin"],
        ["Strain louder to fight through the bump", "Adds extra pushing bin"],
      ],
    },
    check: {
      prompt: "Why does releasing muscle tightness gently help more than pushing harder when a word feels stuck?",
      choices: [
        "Softening tight lips or jaw lets airflow and movement open comfortably at your own pace",
        "Pushing harder makes everyone talk silently",
        "Loosening makes words disappear from sentences",
      ],
      correct: 0,
    },
    reteach:
      "Grab a soft kitchen sponge in your hand! Squeeze that sponge as hard as you can—that is what a tight, stuck word feels like. Now DO NOT squeeze harder—instead, pause one quiet beat and open your fingers slowly so the sponge puffs back up soft and round! That slow release is easing out! You can pick Pause, Ease Out Slowly, or AAC/Point on your support strip anytime—and trying any release aloud stays completely optional.",
    transfer: {
      setting: "at the library desk",
      prompt: "In a fictional scene, Sam walks up to the library desk to ask for shark books and feels the word 'shark' catch tight. Which low-pressure choice supports Sam best?",
      choices: [
        "Force the word out while clenching his shoulders tight",
        "Turn around and leave without his favorite book",
        "Pause calmly, release the tightness gently, or show the shark picture on his card",
      ],
      correct: 2,
    },
    show: {
      prompt: "During an optional science share, fictional classmate Priya feels a word lock tight on 'volcano.' Which choice identifies a low-pressure support via pointing, sign, or AAC?",
      choices: [
        "Push harder and talk louder until the bump breaks",
        "Pause without rushing, gently ease out of the tight spot, or use her visual card",
        "Hold her breath tightly while straining her neck",
      ],
      correct: 1,
      rubric: {
        what: "identified a low-pressure support (pause, slow gentle release, or AAC/pointing) for a stuck-word scenario and optionally tried or passed comfortably",
        notYet: "Chooses forceful pushing strategies across fictional stuck-word examples after modeling.",
        partly: "Identifies a low-pressure release or pause option after one soft-sponge squeeze reminder.",
        yes: "Consistently selects low-pressure supports (pause, gentle ease-out, or AAC) via preferred access and freely chooses whether to try a release or pass.",
      },
    },
  },

  "aivo.speech.2.stretch-in-reading": {
    materials: "short printed reading-line strips, small green dot stickers to mark sentence starts, a floating-glide cue card, and an AAC board",
    teach:
      "Reading a short passage aloud can feel much more predictable when you spot the very first word of every sentence ahead of time! Take a tiny green dot sticker and place it under the opening word of each sentence: '*The* red fox rests by a log. *A* soft breeze blows.' When you reach a green dot, you get a tiny built-in pause—and if you want, you can glide softly into that first word, read at your own calm pace, or use AAC read-aloud. You are always the boss of your reading pace!",
    guided: {
      prompt: "Look at these two short sentences: 'Green frogs jump. Soft rain falls on the pond.' Which word starts the SECOND sentence and gets a green start dot?",
      choices: [
        "jump",
        "pond",
        "Soft",
      ],
      correct: 2,
      hint: "Look right after the period at the end of 'Green frogs jump.' for the capital opening word of the new sentence.",
    },
    practice: {
      prompt: "You marked the opening word of 'Sunny mornings feel warm.' with a green dot. Which reading approach shows an optional gentle stretched start on that line?",
      choices: [
        "Ease smoothly into 'Sssunny' before flowing at your own comfortable pace",
        "Blast the word 'Sunny' out hard and push through without breathing",
        "Skip the opening word and begin in the middle",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Look at the passage 'Big clouds drift. Cool wind sweeps the grass.' Sort each piece into the Sentence start word bin or the Middle or end word bin.",
      pairs: [
        ["Big", "Sentence start word bin"],
        ["drift", "Middle or end word bin"],
        ["Cool", "Sentence start word bin"],
        ["grass", "Middle or end word bin"],
      ],
    },
    check: {
      prompt: "Why does placing a small visual dot under each sentence start help a reader who wants a calm beginning?",
      choices: [
        "It tells the reader to finish the whole page as loudly as possible",
        "It gives a clear visual reminder to pause briefly and begin the new line comfortably",
        "It hides the capital letter so nobody can read it",
      ],
      correct: 1,
    },
    reteach:
      "Let's trace a short two-sentence nature card with our finger: 'Little owls wake. Bright stars shine.' Whenever our finger hits a capital letter right at the start of a line or right after a period, we stick a green dot right underneath: under 'Little' and under 'Bright'! That green dot simply whispers, 'Take a comfy breath—choose your own pace, try a gentle glide if you want, or tap AAC read-aloud.' Optional gentle starts are only ever tools to help you feel comfy.",
    transfer: {
      setting: "at the nature center",
      prompt: "At a nature center display, you and a buddy see a plaque reading: 'Wild otters dive. Silver fish dart past rocks.' Which two words get start markers before reading at your own pace?",
      choices: [
        "'Wild' and 'Silver'",
        "'dive' and 'rocks'",
        "'otters' and 'past'",
      ],
      correct: 0,
    },
    show: {
      prompt: "On the passage card 'Warm bread bakes. Sweet smells fill the room,' which choice marks both sentence starts AND picks a comfortable reading option?",
      choices: [
        "Mark 'bakes' and 'room,' then push loudly through both lines",
        "Skip marking any words and strain through without pausing",
        "Mark 'Warm' and 'Sweet,' then read at your own pace with an optional gentle first-word start or AAC",
      ],
      correct: 2,
      rubric: {
        what: "marked each sentence start on a short passage and chose a preferred own-pace reading, AAC mode, or optional gentle first-word start",
        notYet: "Marks middle or end words instead of sentence openings or picks pressured reading habits after modeling.",
        partly: "Locates the first sentence opening accurately and marks the second sentence start after one period-hunt cue.",
        yes: "Consistently marks sentence-opening words on short passages and selects a comfortable own-pace, AAC, or optional gentle-start mode.",
      },
    },
  },

  "aivo.speech.2.belly-breath-speaking": {
    materials: "a light paper sailboat or small plush toy, a 3-step Breath Sequence Strip (Relax Shoulders, Gentle Belly Rise, Share Message), and an AAC board",
    teach:
      "Our breath is the gentle breeze that powers comfortable speaking! When we take a rushed gasp up high in our chest, our shoulders hike up toward our ears and our neck feels tight. When we take an easy belly breath, our shoulders stay low and soft while our belly rises gently like a tiny paper boat lifting on a calm wave! Rest a hand or soft cue card on your belly to feel that smooth rise before sharing a short message—or place the three picture steps in order via pointing or AAC!",
    guided: {
      prompt: "Watch two puppets take a breath before saying hello. Frog Puppet keeps his shoulders down and lets his round belly rise gently like a wave. Crab Puppet lifts both shoulders high up by his ears with a tight gasp. Which puppet used a comfortable belly breath?",
      choices: [
        "Frog Puppet, with relaxed shoulders and a gentle belly rise",
        "Crab Puppet, with shoulders hiked up tight",
        "Holding the breath stiffly with a frozen chest",
      ],
      correct: 0,
      hint: "An easy belly breath keeps shoulders relaxed and low while the belly moves outward gently.",
    },
    practice: {
      prompt: "Look at the three picture steps on our visual breath strip: Relax Shoulders, Gentle Belly Rise, and Share Your Message. Which order puts those easy-breathing steps from first to last?",
      choices: [
        "Share your message first, then hike shoulders up",
        "Relax shoulders, feel a gentle belly rise, then share your message",
        "Hold breath tightly, shout loudly, then drop shoulders",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each breathing clue into either the Comfortable belly breath bin or the Tight chest gasp bin.",
      pairs: [
        ["Hand on stomach rises gently outward", "Comfortable belly breath bin"],
        ["Shoulders lift stiffly toward ears", "Tight chest gasp bin"],
        ["Neck and jaw stay soft and relaxed", "Comfortable belly breath bin"],
        ["Quick shallow gulp up in the throat", "Tight chest gasp bin"],
      ],
    },
    check: {
      prompt: "If you rest your open hand gently over your stomach during an easy belly breath in, what do you notice your hand doing?",
      choices: [
        "Staying frozen while your shoulders hunch up",
        "Pushing hard into your ribs until it aches",
        "Rising softly outward as calm air fills low",
      ],
      correct: 2,
    },
    reteach:
      "Picture a tiny green plush frog riding right on your belly while you sit or lie back comfortably! Watch the picture cards: Card 1 shows shoulders melting down low; Card 2 shows the plush frog rising gently like a hill as calm air comes in; Card 3 shows the frog gliding back down as an easy short message or AAC button shares your thought! Never squeeze or hold your breath—just notice a soft rise and fall. Arranging the picture cards counts just as much as trying a breath aloud.",
    transfer: {
      setting: "at show-and-share",
      prompt: "Right before introducing your favorite rock collection to a small table group, which visual breath cue helps you begin comfortably?",
      choices: [
        "Take a stiff noisy chest gasp right before talking",
        "Drop shoulders loose, notice a gentle belly rise, then share by voice or AAC",
        "Hold your breath tightly through the whole presentation",
      ],
      correct: 1,
    },
    show: {
      prompt: "Here are two breathing-cue cards before a spoken or AAC turn: Card A shows low shoulders with a gentle hand rise on the belly; Card B shows hunched shoulders and a tight neck. Which choice identifies the comfortable breath option and step order?",
      choices: [
        "Card A: relaxed shoulders, gentle belly rise, then calm message",
        "Card B: tight hunched shoulders, fast gasp, then shout",
        "Card B: message first, then hold breath",
      ],
      correct: 0,
      rubric: {
        what: "selected a comfortable breath cue, placed easy-breathing steps in order, and identified the comfortable option via AAC, sign, or optional spoken turn",
        notYet: "Chooses tight shoulder-lifting gasp pictures or orders the message before the breath cue after modeling.",
        partly: "Identifies the comfortable belly-breath picture accurately and orders the three visual steps after one plush-frog cue.",
        yes: "Consistently identifies the comfortable belly-breath model and orders the visual breath-to-message steps via preferred access.",
      },
    },
  },

  "aivo.speech.2.rate-daily-voice": {
    materials: "four neutral voice-feeling cards (Smooth Silk Ribbon, Scratchy Pinecone, Quiet/Lost Whisper Cloud, Not Sure Question Card) and fictional daily voice logs",
    teach:
      "At the end of a busy school day, checking in on how your voice feels is like checking the evening sky—just neutral noticing, never a grade! Voices can feel smooth and comfortable like a silk ribbon, scratchy like a pinecone, quiet or tired like a whisper cloud, or simply 'Not sure.' Today we match voice-feeling cards to fictional student Eli's daily diary cards. And if you ever want to log your own voice feeling privately, 'Not sure' is always a 100% honest choice!",
    guided: {
      prompt: "On Eli's fictional Tuesday diary card, Eli cheered loudly at recess and wrote, 'My throat feels rough and raspy when I talk.' Which voice-feeling card matches Eli's Tuesday log?",
      choices: [
        "Smooth Silk Ribbon card",
        "Scratchy Pinecone card",
        "Musical Trumpet card",
      ],
      correct: 1,
      hint: "Look for the card whose texture matches a rough, raspy feeling.",
    },
    practice: {
      prompt: "On Eli's fictional Wednesday card, Eli drank plenty of water, used indoor voice, and noted, 'Talking felt easy and clear all afternoon.' Which voice-feeling card fits Wednesday?",
      choices: [
        "Quiet or Lost Whisper Cloud card",
        "Scratchy Pinecone card",
        "Smooth and Comfortable Ribbon card",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each fictional end-of-day voice note into the matching voice-feeling card bin.",
      pairs: [
        ["Voice felt easy and clear all day", "Smooth voice card bin"],
        ["Voice sounded rough and tickly after cheering", "Scratchy voice card bin"],
        ["Only a tiny whisper came out by dismissal", "Lost or quiet voice card bin"],
        ["Throat felt cozy with zero strain", "Smooth voice card bin"],
      ],
    },
    check: {
      prompt: "At dismissal, Eli checks his fictional voice chart after art class and genuinely cannot tell whether his voice feels smooth or a tiny bit scratchy. Which card honors his honest check-in?",
      choices: [
        "The Not Sure card",
        "Leave the chart ripped in half",
        "Ask a classmate to guess how his throat feels",
      ],
      correct: 0,
    },
    reteach:
      "Look at our four friendly picture cards lined up across the mat: Silk Ribbon means smooth and easy; Pinecone means rough or scratchy; Whisper Cloud means super quiet or lost; Question Mark means 'I am not sure.' Let's read two pretend friend notes together—one says 'My voice barely came out above a whisper after a cold' (Whisper Cloud!), and one says 'My voice felt comfy and bright all day' (Silk Ribbon!). Your own personal check-in is always opt-in and private.",
    transfer: {
      setting: "after music club",
      prompt: "In a fictional after-school story, Sofia sang high notes for an hour and noticed her voice felt gravelly and tired afterward. Which card fits Sofia's end-of-day note?",
      choices: [
        "The Smooth Ribbon card",
        "The Loud Megaphone card",
        "The Scratchy Pinecone card",
      ],
      correct: 2,
    },
    show: {
      prompt: "Look at two fictional day notes: Day 1 says 'Voice felt easy and clear through reading'; Day 2 says 'Voice felt rough after yelling outdoors.' Which choice matches both days accurately?",
      choices: [
        "Day 1: Scratchy; Day 2: Smooth",
        "Day 1: Comfortable/Smooth; Day 2: Scratchy (and Not Sure stays valid on my own chart)",
        "Day 1: Lost; Day 2: Smooth",
      ],
      correct: 1,
      rubric: {
        what: "matched neutral voice-feeling choices (comfortable/smooth, scratchy, quiet/lost, or unsure) across two fictional day logs via picture, sign, or AAC",
        notYet: "Matches opposite voice-feeling descriptors to fictional day notes after modeling.",
        partly: "Matches one fictional day log accurately and corrects the second after comparing the ribbon and pinecone icons.",
        yes: "Accurately selects matching voice-feeling cards across fictional logs via preferred access while honoring Not Sure and private opt-in use.",
      },
    },
  },

  "ccss.ela.2.sl.1": {
    materials: "a Pair-Chat card, a Larger-Group Circle card, Bridge-Phrase starter cards ('Like ___ said...', 'That connects to...'), and an AAC board",
    teach:
      "In Grade 2, we grow our ideas by talking about class books and topics in BOTH small pairs and larger groups with classmates and an adult! First, in a pair chat, you share a focused idea about our topic—like weather or rocks. Next, in the larger group with your teacher, you listen to a peer's remark and link your turn right onto theirs—such as 'Like Noor said about sleeping volcanoes, some stay quiet for hundreds of years!' Speech, sign, pictures, and AAC are all full ways to join both groups.",
    guided: {
      prompt: "You and Tessa are in a pair chat about our Grade 2 nonfiction book on volcanoes, which explained how hot melted rock rises through vents. Which remark contributes a relevant idea to your pair chat?",
      choices: [
        "I forgot to bring my umbrella on Monday",
        "Look at those shiny blue lockers in the hall",
        "Melted rock pushes up through cracks and cools into bumpy dark stone",
      ],
      correct: 2,
      hint: "Pick the contribution that directly connects to the volcano book you and Tessa are discussing.",
    },
    practice: {
      prompt: "Now six classmates and Ms. Park gather in a larger group to discuss the same volcano book. Noor says, 'Some volcanoes sleep quietly for years.' Which turn links directly to Noor's idea?",
      choices: [
        "Like Noor shared, trees and green grass can even grow on sleeping volcanoes",
        "My aunt has a spotted golden retriever",
        "Can we play kickball after lunch?",
      ],
      correct: 0,
    },
    sort: {
      prompt: "During a class discussion on desert animals, sort each turn into either the Connects to group topic bin or the Save for another time bin.",
      pairs: [
        ["Jackrabbits use long ears to stay cool", "Connects to group topic bin"],
        ["I lost a front tooth last weekend", "Save for another time bin"],
        ["Like Sam said about cactus water, desert tortoises drink from rain puddles", "Connects to group topic bin"],
        ["My bicycle bell fell off yesterday", "Save for another time bin"],
      ],
    },
    check: {
      prompt: "How can a Grade 2 classmate who uses an AAC device or sign language participate fully in an adult-led group discussion?",
      choices: [
        "Only listen quietly without sharing ideas with the circle",
        "Contribute an on-topic message and link to a peer's remark using AAC, sign, or picture cards",
        "Sit at a separate table during every class book talk",
      ],
      correct: 1,
    },
    reteach:
      "Put two cards side by side: the Two-Seat Pair Card and the Big-Circle Group Card. Practice with our ocean-tides book! On the Pair Card, tap or share one clear topic fact with your buddy ('Low tide leaves crabs inside tide pools'). Move to the Big-Circle Card with the adult: listen for one peer's keyword ('sea stars'), grab a Bridge Phrase ('Like Maya said about sea stars...'), and link your turn ('...they cling tight to wet rocks so waves do not wash them away').",
    transfer: {
      setting: "at a library book talk",
      prompt: "At a library book talk with four peers and the librarian about a chapter book on treehouses, Eli mentions the rope ladder. Which turn connects your idea to Eli's remark?",
      choices: [
        "Connecting to Eli's rope ladder, the kids also rigged a bucket pulley to lift up snacks",
        "I ate oatmeal with cinnamon this morning",
        "My favorite color is bright turquoise",
      ],
      correct: 0,
    },
    show: {
      prompt: "In a unit on ocean tides, you talk with a partner first and then join the adult-led circle after a peer says, 'Waves carry shiny shells onto the wet sand.' Which option shows strong turns in both settings?",
      choices: [
        "Pair: talk about video games; Circle: repeat 'wet sand' only",
        "Pair: sit out completely; Circle: change the subject to lunch",
        "Pair: share that tide pools hold tiny crabs; Circle: link to the peer by adding that shells wash in during high tide",
      ],
      correct: 2,
      rubric: {
        what: "added relevant topic turns in both paired and larger adult-led discussions and linked a contribution to a peer's idea via preferred AAC, sign, pictures, or speech",
        notYet: "Offers unrelated comments or participates without connecting to the class topic or a peer's idea.",
        partly: "Shares an on-topic turn in pairs and links to a peer's remark in the larger group after one Bridge-Phrase cue.",
        yes: "Contributes relevant turns across both pair and larger adult-led discussions and clearly links a turn to a peer's idea in preferred mode.",
      },
    },
  },

  "ccss.ela.2.sl.1a": {
    materials: "a class Turn-Signal Card, a quiet 'My turn next' AAC symbol, a Yellow-Wait / Green-Go Turn Strip, and tabletop discussion puppets",
    teach:
      "When an awesome idea sparks in your head while a classmate is mid-sentence, jumping in right away stops their thought in its tracks! Our Grade 2 group rule gives you a respectful way to get in line without interrupting: show your agreed turn signal—raise a quiet hand, set your turn card upright, or tap your 'My turn next' cue—keep listening in your own comfortable way while they finish, and step in once the group cue signals your turn!",
    guided: {
      prompt: "During STEM circle, Priya is halfway through explaining how her cardboard bridge held ten pennies when a helpful idea pops into your mind. Which action asks for a turn without stopping Priya?",
      choices: [
        "Show the agreed turn signal quietly and let Priya finish her thought",
        "Speak over Priya immediately so you do not forget",
        "Wave both arms in front of Priya's face until she stops talking",
      ],
      correct: 0,
      hint: "Use the quiet turn signal that lets your classmate complete her whole sentence first.",
    },
    practice: {
      prompt: "Priya finishes explaining her bridge, and your teacher nods toward your upright turn card to signal your turn. What is your next step?",
      choices: [
        "Keep holding your card silently forever",
        "Share your connected idea about the bridge now that the cue signaled your turn",
        "Talk about an unrelated movie while someone else starts",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each classroom discussion behavior into either the Lets speaker finish bin or the Cuts off speaker bin.",
      pairs: [
        ["Place a quiet turn token on the mat while a peer speaks", "Lets speaker finish bin"],
        ["Start talking loudly before a peer finishes their sentence", "Cuts off speaker bin"],
        ["Wait for the teacher's nod before tapping your AAC comment", "Lets speaker finish bin"],
        ["Tap your desk hard to make a classmate stop mid-thought", "Cuts off speaker bin"],
      ],
    },
    check: {
      prompt: "Which behavior signals respectful attention to another contributor while waiting for your turn—without forcing uncomfortable eye contact?",
      choices: [
        "Humming loudly over their voice",
        "Opening a noisy toy bin right beside them",
        "Turning an ear, nodding, looking toward the speaker or visual board, and keeping voices or devices quiet until the pause",
      ],
      correct: 2,
    },
    reteach:
      "Practice with our Yellow-and-Green Turn Strip and two talking puppets! While Fox Puppet explains our field-trip map, flip your strip to YELLOW—that means hold your quiet turn signal (hand up, turn card upright, or 'Next turn' icon) and park your idea calmly until Fox finishes! The instant Fox pauses and the group points to you, flip your strip to GREEN and deliver your idea by voice, sign, gesture, or AAC. Everyone finishes their whole thought!",
    transfer: {
      setting: "at Monday morning circle",
      prompt: "At Monday morning circle, Devon is in the middle of describing his weekend museum visit using his AAC device, which takes a few calm moments to build. What follows the group's agreed rules?",
      choices: [
        "Guess the end of Devon's sentence out loud for him",
        "Hold your quiet turn signal and give Devon unhurried space to finish sending his message",
        "Start telling your own weekend story while Devon is still tapping buttons",
      ],
      correct: 1,
    },
    show: {
      prompt: "During a staged group talk about our butterfly habitat, a peer is mid-thought when you want to add an observation. Which sequence matches all three group cues?",
      choices: [
        "Signal with your agreed turn cue, wait attentively while your peer finishes, then share when signaled",
        "Interrupt right away, then apologize afterward",
        "Skip signaling and whisper to your neighbor during your peer's turn",
      ],
      correct: 0,
      rubric: {
        what: "signaled a turn respectfully without interrupting, waited for the agreed group cue, and showed accessible attention to another speaker",
        notYet: "Speaks or activates messages over peers mid-thought without using the agreed turn signal.",
        partly: "Uses the turn signal appropriately and waits for the cue after one tap on the Yellow-Wait strip.",
        yes: "Consistently requests turns via agreed gesture, card, device, or speech without interrupting, waits for the cue, and signals attention.",
      },
    },
  },

  "ccss.ela.2.sl.1b": {
    materials: "a two-slot Comment Builder Strip (Slot A: Peer's Idea I Heard + Slot B: My Fresh Connected Detail), conversation cards, and an AAC board",
    teach:
      "In a rich Grade 2 conversation, we show our partners we truly listened by doing a two-step 'Point + Add' move! First, name or point to the exact idea your classmate just shared—like 'About Sam's idea that owls have soft feathers...' Second, add ONE brand-new connected fact or example instead of just repeating Sam's words—'...those soft feathers let owls glide quietly over tall grass at night!' Pointing to their idea plus adding something fresh builds real teamwork!",
    guided: {
      prompt: "Your classmate says, 'Our school compost bin turns leftover apple cores into rich garden soil.' Which reply clearly shows which idea you heard AND adds a fresh connected detail?",
      choices: [
        "Yes, apple cores turn into garden soil",
        "Building on your compost idea, wiggly earthworms help chew up those scraps even faster",
        "I wore my striped sweater to music class",
      ],
      correct: 1,
      hint: "Look for a reply that points back to the compost idea and adds ONE new fact rather than repeating the exact same words.",
    },
    practice: {
      prompt: "Your classmate says, 'Rainbows show up when bright sunlight passes through floating raindrops.' Why does replying 'Sunlight passes through raindrops' NOT yet build on your classmate's remark?",
      choices: [
        "Because rainbows only appear at midnight",
        "Because you are not allowed to mention rain",
        "Because it only repeats the same words without adding a new connected fact or example",
      ],
      correct: 2,
    },
    sort: {
      prompt: "A peer shares, 'Honeybees carry yellow pollen on fuzzy legs from flower to flower.' Sort each reply into the Points and adds new fact bin or the Repeats or drifts off bin.",
      pairs: [
        ["Adding to your pollen point, that dusty pollen helps apple trees grow crisp fruit", "Points and adds new fact bin"],
        ["Bees carry yellow pollen on their legs", "Repeats or drifts off bin"],
        ["Like your fuzzy-leg fact, bumblebees even vibrate flowers to shake loose extra pollen", "Points and adds new fact bin"],
        ["My new sneakers have blue stripes", "Repeats or drifts off bin"],
      ],
    },
    check: {
      prompt: "Maya says, 'Bicycles need bright reflectors on the pedals so drivers spot riders at dusk.' You reply, 'Just like Maya's pedal reflectors, a glowing white headlamp on the handlebars lights the path ahead!' Which part of Maya's comment did you build on?",
      choices: [
        "Using bright reflectors on bicycles for safety at dusk",
        "Where Maya keeps her bicycle pump in the garage",
        "Which color ribbons decorate Maya's handlebars",
      ],
      correct: 0,
    },
    reteach:
      "Let's snap ideas onto our two-slot Comment Builder Strip! Slot A is blue: write, sign, or tap the peer's keyword you heard ('soft owl feathers'). Slot B is green: add ONE fresh example or fact that was NOT said yet ('so field mice do not hear them swooping'). Check both slots before sharing—if Slot B repeats Slot A, trade Slot B for a brand-new linked detail! Speech, sign, text, picture cards, and AAC all snap right into both slots.",
    transfer: {
      setting: "at the magnet station",
      prompt: "At the science magnet station, Leo observes, 'This bar magnet pulled five steel paper clips right across the desk!' Which reply names Leo's idea and adds one new connected example?",
      choices: [
        "Yes, it pulled five steel paper clips",
        "My pencil box is green plastic",
        "Connecting to your steel paper clips, notice how the magnet leaves wooden toothpicks behind",
      ],
      correct: 2,
    },
    show: {
      prompt: "During a group read-aloud talk, Noor shares, 'Monarch butterflies fly thousands of miles south before winter frost arrives.' Which response indicates Noor's idea and adds one fresh connected detail?",
      choices: [
        "Monarch butterflies fly south before winter",
        "Building on Noor's long flight fact, monarchs stop along the way to sip sweet nectar from goldenrod flowers",
        "Did you see the bluebird outside the gym window?",
      ],
      correct: 1,
      rubric: {
        what: "indicated a peer's prior idea and added one non-repeated connected fact or example using speech, sign, text, pictures, or AAC",
        notYet: "Repeats the peer's exact phrasing verbatim or changes subjects without connecting to the prior remark.",
        partly: "Points to the peer's keyword and adds a fresh connected detail after one two-slot Builder Strip cue.",
        yes: "Clearly indicates the peer's prior idea and contributes one original, linked fact or example via preferred communication access.",
      },
    },
  },

  "ccss.ela.2.sl.1c": {
    materials: "a Foggy-to-Clear Window card, clarification starter cards ('Can you give another example?', 'Could you explain ___ another way?'), and an AAC board",
    teach:
      "Sometimes a speaker explains a brand-new Grade 2 word or rule, and even after listening carefully, the idea still feels foggy! Asking for a clearer example or extra detail—like 'Could you give an example of camouflage?'—is a smart learning habit, never something to hide. After the speaker offers a new example, do a quick check-in: 'Oh, like a green katydid blending onto a leaf—now it makes sense!' And if it is still foggy, asking one more time is totally okay!",
    guided: {
      prompt: "During science circle, your teacher says, 'Some woodland animals hibernate all winter,' and you are still unsure what that looks like. Which prompt asks clearly for an example or more explanation?",
      choices: [
        "Winter has snowy days",
        "I like polar bears",
        "Could you give an example of an animal that hibernates and explain what it does?",
      ],
      correct: 2,
      hint: "Choose the question that asks the speaker to show an example or explain the confusing word more clearly.",
    },
    practice: {
      prompt: "Your teacher answers with a new example: 'A groundhog curls up in an underground burrow and sleeps deeply all winter without eating.' How can you check and show whether that resolved your question?",
      choices: [
        "Say or tap 'Oh, a deep winter sleep underground—now I understand!'",
        "Ignore the new example and stare at your shoes",
        "Change the topic to recess swings",
      ],
      correct: 0,
    },
    sort: {
      prompt: "When a class explanation still does not make sense, sort each learner response into the Asks for clearer example bin or the Does not ask for clarity bin.",
      pairs: [
        ["Could you show me an example with the blocks?", "Asks for clearer example bin"],
        ["Pretend to nod while still feeling confused", "Does not ask for clarity bin"],
        ["Can you explain that second step another way?", "Asks for clearer example bin"],
        ["Stay silent and guess randomly", "Does not ask for clarity bin"],
      ],
    },
    check: {
      prompt: "Your partner explains a new card game rule super briefly, and you are still puzzled about how a round ends. What is the strongest move next?",
      choices: [
        "Put the cards away because the game is ruined",
        "Use a clarification prompt to ask your partner for one clear practice example of how a round ends",
        "Make up your own secret ending rule without checking",
      ],
      correct: 1,
    },
    reteach:
      "Hold up our Foggy-to-Clear Window card! When an explanation leaves your brain feeling misty like a steamy bathroom mirror, point to the Foggy side and tap a clarification starter on your board or card: 'Can you give a clearer example?' or 'What does that look like?' Listen to the speaker's fresh example, then check your card—if the picture became clear, flip to the Clear Window side! If it is still misty, ask once more calmly.",
    transfer: {
      setting: "during partner math games",
      prompt: "During partner math games, your buddy says, 'Match shapes that are symmetrical,' and the word 'symmetrical' still feels hazy. Which prompt asks for a clearer example?",
      choices: [
        "Could you fold one paper shape to show me an example of symmetrical?",
        "Triangles have three pointy corners",
        "Let's stop playing math games today",
      ],
      correct: 0,
    },
    show: {
      prompt: "In a geography talk, a speaker says, 'Rivers cause erosion along rocky banks,' and you want more explanation. Which choice asks for a clearer example AND checks whether the follow-up resolved your confusion?",
      choices: [
        "Ask 'Do rivers have fish?' and stay unsure about erosion",
        "Nod politely without asking anything about erosion",
        "Ask 'Could you give an example of how water causes erosion?' and then confirm 'Oh, washing soil away bit by bit—got it!'",
      ],
      correct: 2,
      rubric: {
        what: "used a clarification prompt via point, sign, speech, or AAC to request a clearer example or explanation and indicated whether it resolved the question",
        notYet: "Remains confused without requesting clarification or asks unrelated questions after modeling.",
        partly: "Selects an appropriate clarification starter after one Foggy-Window cue, then confirms understanding with a reminder.",
        yes: "Independently uses a clarification prompt to ask for a clearer example or explanation and clearly indicates whether the new detail resolved the question.",
      },
    },
  },

  "ccss.ela.2.sl.2": {
    materials: "a 3-box Storyboard Strip (First Idea, Next Idea, How They Connect), sequence picture cards, short audio-clip prompts, and an AAC board",
    teach:
      "After listening to a read-aloud, a short talk, or a class video clip, strong listeners can retell the big important pieces in order AND explain how those pieces connect! Listen to this short talk: 'First, maple farmers tap tree trunks in chilly early spring to gather clear watery sap. Next, they boil the sap in wide steaming pans until it thickens into sweet amber syrup.' Putting gathering sap first and boiling second—and seeing that boiling turns thin sap into thick syrup—shows deep understanding!",
    guided: {
      prompt: "Listen to this short clip: 'First, a plump caterpillar spins a safe green chrysalis on a twig. Weeks later, the shell opens and a painted-lady butterfly stretches its bright wings.' Which choice puts the two key events in the right order?",
      choices: [
        "First the caterpillar forms a chrysalis; later the painted-lady butterfly emerges",
        "First the butterfly stretches its wings; later the egg rolls down a hill",
        "First winter snow falls; later a caterpillar builds a wooden birdhouse",
      ],
      correct: 0,
      hint: "Notice which event the clip described happening FIRST before weeks passed.",
    },
    practice: {
      prompt: "Remember our short maple-syrup talk: farmers gather thin sap from trees, then boil it in wide pans to make thick syrup. How do those two important steps connect?",
      choices: [
        "Boiling the sap happens before tapping any trees",
        "Gathering the watery sap provides the liquid that boiling turns into thick sweet syrup",
        "The two steps happen in different towns with no connection",
      ],
      correct: 1,
    },
    sort: {
      prompt: "After a short presentation on growing pumpkins ('Plant seeds in warm soil, water green sprouts, watch yellow blossoms open, and harvest orange pumpkins'), sort each key step into the Happens earlier bin or the Happens later bin.",
      pairs: [
        ["Plant pumpkin seeds in warm soil", "Happens earlier bin"],
        ["Harvest big orange pumpkins", "Happens later bin"],
        ["Water tender green sprouts", "Happens earlier bin"],
        ["Yellow blossoms turn into pumpkins", "Happens later bin"],
      ],
    },
    check: {
      prompt: "Listen to this brief story: 'A gusty storm snapped a heavy pine branch across the neighborhood bike path. The next morning, neighbors brought hand saws and wheeled the branches aside so kids could ride safely again.' How do the two key events connect?",
      choices: [
        "Neighbors brought saws first, which caused the gusty storm",
        "Kids rode bicycles through the storm to collect pine needles",
        "The fallen branch blocked the path, which led neighbors to clear it together so riding was safe",
      ],
      correct: 2,
    },
    reteach:
      "Lay out our three-box Storyboard Strip while listening to a short beaver clip: 'Beavers stack muddy logs across a stream so the water slows down and forms a deep safe pond for their home.' Put Card 1 in Box One: 'Beavers stack logs across the stream.' Put Card 2 in Box Two: 'Water slows into a deep safe pond.' Now tap Box Three—the Arrow Box—showing WHY they connect: stacking the logs CAUSES the safe pond to form! Pictures, sign, AAC, and speech all tell the order clearly.",
    transfer: {
      setting: "after a school assembly",
      prompt: "At a morning assembly, the principal announced: 'Bring one gently used book on Tuesday to receive a golden swap ticket, then use your ticket on Friday to pick a brand-new-to-you book.' Which retelling shows the right order and link?",
      choices: [
        "Pick a new book on Monday, then forget your ticket on Friday",
        "Bring a book Tuesday to earn a ticket, because you need that ticket Friday to pick another book",
        "Give your ticket to the cafeteria cook on Wednesday",
      ],
      correct: 1,
    },
    show: {
      prompt: "Listen to this short clip: 'First, students sort clean notebook paper into the blue recycling bin. Next, a paper mill mashes those fibers with water and presses them into fresh cardboard boxes.' Which choice orders both key ideas AND explains their connection?",
      choices: [
        "First students recycle clean paper, then the mill turns those collected fibers into fresh cardboard boxes",
        "First cardboard boxes arrive, then students hide paper inside desks",
        "Paper mills make blue plastic bins out of notebook rings",
      ],
      correct: 0,
      rubric: {
        what: "ordered or grouped two key ideas or events from an accessible presentation and showed the relationship between them via pictures, sign, speech, or AAC",
        notYet: "Places key events out of sequence or recalls minor off-topic details without showing how ideas connect.",
        partly: "Orders the two main presentation events accurately and explains their relationship after one Arrow-Box storyboard cue.",
        yes: "Accurately orders or groups key ideas from a read-aloud or clip and clearly explains how they relate using preferred communication mode.",
      },
    },
  },

  "ccss.ela.2.sl.3": {
    materials: "a two-card Listening Kit (Check-It Card + Go-Deeper Question Card), short guest-speaker audio cards, and an AAC board",
    teach:
      "Great listeners do two awesome things when a speaker shares information! First, they check that they understood a key detail accurately—like hearing Baker Ortiz say, 'Sourdough bread rises slowly because wild yeast makes tiny air bubbles inside the dough.' Second, they ask a connected follow-up question to verify a detail or dive deeper—like 'How many hours does that dough need to rise?' Checking first and following up next helps you learn even more from every speaker!",
    guided: {
      prompt: "Listen to Park Ranger Lin explain: 'Raccoons often dip and feel their snacks beside shallow streams because wet front paws help their sensitive skin sense every bump and shell.' Which answer accurately checks what Ranger Lin said?",
      choices: [
        "Raccoons only eat dry crackers inside tree hollows",
        "Wet front paws help raccoons feel textures and shells carefully",
        "Raccoons use their striped tails to catch flying butterflies",
      ],
      correct: 1,
      hint: "Listen back for WHY Ranger Lin said raccoons wet their front paws near streams.",
    },
    practice: {
      prompt: "Now you want to ask Park Ranger Lin one related follow-up question to go deeper into what she just shared about raccoons near streams. Which question fits best?",
      choices: [
        "What color is your favorite winter hat?",
        "Did you drive a red sedan to work?",
        "What kinds of stream foods do raccoons usually feel for with their paws?",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Visiting Firefighter Vega just explained that fire-truck hoses connect to street hydrants so strong water streams reach high rooftops. Sort each question into the Checks or deepens the detail bin or the Unrelated question bin.",
      pairs: [
        ["How long is the longest hose rolled on your truck?", "Checks or deepens the detail bin"],
        ["Do you like blueberry pancakes on Sundays?", "Unrelated question bin"],
        ["Did you say every street hydrant connects to water pipes underground?", "Checks or deepens the detail bin"],
        ["Where did you buy your shoelaces?", "Unrelated question bin"],
      ],
    },
    check: {
      prompt: "During a short talk about bird migration, you thought the speaker said geese fly 'three hundred miles,' yet you want to verify that exact number. Which follow-up checks your understanding cleanly?",
      choices: [
        "Did you say geese can fly three hundred miles in a single day?",
        "Geese have feathers!",
        "What time does the afternoon bus leave?",
      ],
      correct: 0,
    },
    reteach:
      "Hold up both cards in our Listening Kit while Ms. Brooks the librarian explains: 'Picture books are lined up on low shelves by the first three letters of the author's last name.' Tap the green Check-It Card first: 'So books by an author named Chen sit under C-H-E!' Now tap the blue Go-Deeper Card for a related follow-up: 'Where do books go if two authors share the same last name?' Picture choices, sign, AAC, and voice all nail both steps!",
    transfer: {
      setting: "inside a greenhouse",
      prompt: "Inside a neighborhood greenhouse, the gardener explains: 'Clear glass panels trap warm sunlight inside so tropical ferns stay cozy even when snow falls outside.' Which choice shows a sharp follow-up question to deepen your learning?",
      choices: [
        "Do you own a pet hamster at home?",
        "What color is the school flagpole?",
        "How do you keep the glass greenhouse from getting too hot in July?",
      ],
      correct: 2,
    },
    show: {
      prompt: "A marine scientist tells the class: 'Baby sea turtles hatch on sandy beaches at night and crawl toward the bright moonlight reflecting off the ocean waves.' Which option gives BOTH an accurate detail answer AND a connected follow-up question?",
      choices: [
        "Answer: Sea turtles live in snowy forests; Follow-up: What is for lunch?",
        "Answer: Hatchlings follow moonlight shining on the ocean waves; Follow-up: How do bright porch lights on a beach affect where baby turtles crawl?",
        "Answer: Moonlight turns sand blue; Follow-up: Do you like soccer?",
      ],
      correct: 1,
      rubric: {
        what: "gave one accurate answer about a speaker's explanation and posed a related follow-up question to check or extend understanding via preferred access",
        notYet: "Recalls inaccurate details from the talk and chooses unrelated questions after modeling.",
        partly: "Answers the speaker's detail accurately and picks a connected follow-up after one Go-Deeper card cue.",
        yes: "Accurately answers a detail question about a speaker's talk and poses a connected follow-up to check or deepen understanding.",
      },
    },
  },

  "ccss.ela.2.sl.4": {
    materials: "three colored Story-Link Cards (First, Then, Vivid Picture Detail), event sequence strips, and an AAC board",
    teach:
      "Telling a story or real experience so a listener feels like they were right beside you takes two ingredients: put the events in clear connected order AND weave in fitting descriptive details! Compare 'We got wet. I saw a frog' with 'First we hiked down the muddy creek trail in our rain boots. Then a bright green frog leaped off a mossy rock and splashed cold creek drops onto our knees!' Connected sentences plus vivid facts paint a clear movie in your listener's mind!",
    guided: {
      prompt: "You want to tell a partner about flying a kite at the breezy meadow. Which recount puts two events in connected order AND adds a fitting picture detail?",
      choices: [
        "Kite! Sky! Grass!",
        "My lunchbox is green and has two latches",
        "First we unrolled the long white string into the wind, and then our diamond kite dipped and zoomed high above the yellow dandelions",
      ],
      correct: 2,
      hint: "Look for connected sentences in order ('First... and then...') with true descriptive words a listener can picture.",
    },
    practice: {
      prompt: "You already told your classmate, 'First our class stepped inside the science museum lobby, and next we explored the giant planet room.' Which true descriptive detail helps your classmate picture that room clearly?",
      choices: [
        "A glowing model of Saturn hung overhead with wide golden rings spinning slowly",
        "There were things in the room",
        "My aunt grows purple peppers in her yard",
      ],
      correct: 0,
    },
    sort: {
      prompt: "You are telling about baking banana bread at home. Sort each sentence into the Connected detail that helps picture it bin or the Vague or out-of-order bin.",
      pairs: [
        ["First we mashed three speckled ripe bananas with a fork", "Connected detail that helps picture it bin"],
        ["It was baked stuff", "Vague or out-of-order bin"],
        ["Next sweet cinnamon aroma filled the warm kitchen while it rose", "Connected detail that helps picture it bin"],
        ["We ate slices before we even bought bananas", "Vague or out-of-order bin"],
      ],
    },
    check: {
      prompt: "Which short story about losing a red wool mitten flows smoothly in connected order with helpful details?",
      choices: [
        "My mitten was warm. Snow fell yesterday. I have a red coat.",
        "First my red wool mitten slipped off near the sled hill, and after retracing our snowy footprints we spotted it tucked beside a pine stump",
        "Mitten gone! Pine tree! Home now!",
      ],
      correct: 1,
    },
    reteach:
      "Lay our three colored Story-Link Cards in a neat row across the desk! Tap Card 1 (Blue — First): 'First we spread our checkered quilt under the shady maple tree.' Tap Card 2 (Green — Then): 'Then a curious gray chipmunk scampered right up to our picnic basket.' Tap Card 3 (Gold — Vivid Detail): 'Its plump striped cheeks puffed wide as it carried away one stray pretzel!' Whether you tell it with a picture strip, sign, AAC, or voice, linking all three cards makes your story shine.",
    transfer: {
      setting: "on a family video call",
      prompt: "On a video call with your grandparent, you recount your classroom radish experiment. Which connected recount helps your grandparent picture what happened?",
      choices: [
        "First we tucked tiny brown radish seeds into damp soil cups, and five days later crisp green sprouts poked right above the dirt",
        "Dirt and cups at school yesterday",
        "Look at my new striped sleeves on camera",
      ],
      correct: 0,
    },
    show: {
      prompt: "You want to tell a classmate about a rainy bike ride home from the park. Which recount links two events in order and includes a true descriptive detail that helps the listener picture the ride?",
      choices: [
        "Rainy bike. Wet jacket.",
        "We parked inside first, and then before that clouds never came",
        "First fat raindrops tapped our shiny helmets along the park path, and then we pedaled home splashing silvery puddles across the pavement",
      ],
      correct: 2,
      rubric: {
        what: "recounted two connected events in order with a fitting descriptive detail that helped a listener follow and picture the experience via preferred access",
        notYet: "Lists disconnected single words or jumps out of sequence without descriptive details.",
        partly: "Places two events in connected order and adds a descriptive detail after one Gold Vivid-Detail card cue.",
        yes: "Clearly recounts two connected events in sequence with fitting descriptive details using picture sequences, sign, speech, or AAC.",
      },
    },
  },

  "ccss.ela.2.sl.5": {
    materials: "a tablet or voice/AAC audio recorder, two-sided Audio Postcard frames (Drawing Front + Audio Story Back), colored pencils, and an AAC board",
    teach:
      "Recording a short story or poem lets listeners replay your words anytime—and you can record using your own voice, your AAC device speaker, or an accessible audio tool! Pairing your audio recording with a matching drawing or visual makes your story doubly clear! For example, if your recording says, 'The silver train puffed up the snowy hill while Maya cheered,' adding a sketch showing Maya waving her red scarf beside the steep snowy track lets listeners SEE the excitement you recorded!",
    guided: {
      prompt: "You record a two-line autumn poem on your audio tool: 'A prickly little hedgehog curls beneath bright orange maple leaves as chilly breezes whisper.' Which picture paired with your recording clarifies the poem best?",
      choices: [
        "A drawing of a curled hedgehog tucked snugly under colorful orange maple leaves",
        "A sketch of an empty swimming pool in summer",
        "A photo of a school cafeteria tray with milk",
      ],
      correct: 0,
      hint: "Pick the picture that visually shows the exact scene and cozy mood described in your recorded poem.",
    },
    practice: {
      prompt: "Using your AAC speaker, you record a short story: 'My cardboard boat floated across the wading pool without sinking, and I jumped for joy!' You attach a drawing of the smiling boat-builder holding a blue ribbon beside the floating boat. What does your visual clarify most?",
      choices: [
        "How heavy winter snow coats are",
        "The proud, joyful feeling and how the cardboard boat stayed afloat",
        "What snack was served before recess",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each step for building a class Audio-and-Picture Story into the Audio recording step bin or the Clarifying picture step bin.",
      pairs: [
        ["Record the short poem with voice or AAC output", "Audio recording step bin"],
        ["Draw the bright lantern lighting the night trail", "Clarifying picture step bin"],
        ["Play back the clip to make sure words sound clear", "Audio recording step bin"],
        ["Add a feeling face showing how the character felt", "Clarifying picture step bin"],
      ],
    },
    check: {
      prompt: "Sam uses an AAC tablet's audio output to record his four-line space poem and attaches his drawing of a purple comet. Is Sam's recording a valid class audio story?",
      choices: [
        "No, only loud spoken voices can make audio stories",
        "No, poems are not allowed to include drawings",
        "Yes—recording through AAC audio output or any accessible audio tool paired with a clarifying visual fully counts",
      ],
      correct: 2,
    },
    reteach:
      "Let's create a two-sided Audio Postcard! On the Audio Side, plan two calm lines about raindrops ('Silver raindrops drum on the tin roof while two cozy kittens curl on the rug') and capture them at an unhurried pace with voice, AAC audio output, or an audio button. Flip to the Visual Side: sketch or choose a picture showing two curled kittens beneath a rainy window, then point to show how your picture matches the cozy mood in the recording!",
    transfer: {
      setting: "for the class audio album",
      prompt: "For the class audio album, you record a short memory about roasting gooey marshmallows at a backyard campfire. Which added visual best helps classmates picture your recording?",
      choices: [
        "A picture of an empty classroom chalkboard",
        "A drawing of glowing campfire embers with golden toasted marshmallows on sticks",
        "A sticker of a yellow school bus",
      ],
      correct: 1,
    },
    show: {
      prompt: "You record a short story clip via speech or AAC: 'The tiny spotted puppy shivered in the rain until Leo wrapped it in his warm yellow towel.' Which choice adds a helpful visual AND explains its connection to the recording?",
      choices: [
        "Add a drawing of Leo wrapping a wet spotted puppy in a big yellow towel to clarify both the rainy rescue and Leo's gentle care",
        "Add a drawing of three shiny bicycles to show what Leo rode last summer",
        "Skip adding any picture because audio clips never use visuals",
      ],
      correct: 0,
      rubric: {
        what: "created or assembled a short recorded story or poem via speech or accessible audio output, added a clarifying visual, and indicated how it connects",
        notYet: "Creates a recording or picks a picture without connecting the visual to any event or feeling in the story.",
        partly: "Assembles the audio clip and chooses a matching visual, then explains the link after one Audio-Postcard cue.",
        yes: "Produces an accessible audio story or poem paired with a purposeful visual and clearly indicates which story event or feeling the visual clarifies.",
      },
    },
  },

  "ccss.ela.2.sl.6": {
    materials: "a 3-part Sentence Bridge (Who/What + Action + Because/Detail), word-tile strips, question prompt cards, and an AAC board",
    teach:
      "When someone asks you a 'why' or 'which/where' question that calls for an explanation, a tiny one-word answer leaves out half the bridge! Imagine your partner asks, 'Why did you put heavy wooden blocks at the bottom of our tower?' Just saying 'Strong' leaves the sentence unfinished. Putting together a complete sentence with the exact reason—'I placed heavy wooden blocks at the bottom because they keep the tall tower sturdy'—delivers the full explanation cleanly by picture words, sign, speech, or AAC!",
    guided: {
      prompt: "The school librarian asks, 'Why did you choose that big blue book about humpback whales?' Which response uses a complete sentence to give the exact reason she asked for?",
      choices: [
        "Big whales",
        "I chose the whale book because I want to learn how humpback whales sing underwater",
        "Because blue",
      ],
      correct: 1,
      hint: "Look for a full sentence that tells both what you chose AND the 'because' reason.",
    },
    practice: {
      prompt: "Your teacher asks, 'Where did your table group store the extra glue sticks after art?' Which choice gives a complete sentence supplying the exact detail requested?",
      choices: [
        "Red drawer",
        "Extra glue sticks",
        "Our table group stored the extra glue sticks inside the top red drawer",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Someone asks, 'Why do riders wear helmets on scooters?' Sort each response into the Complete sentence with reason bin or the Short fragment bin.",
      pairs: [
        ["Riders wear helmets because hard shells protect their heads if they tumble", "Complete sentence with reason bin"],
        ["Protect heads", "Short fragment bin"],
        ["We buckle scooter helmets so our heads stay safe on bumpy sidewalks", "Complete sentence with reason bin"],
        ["Because safe", "Short fragment bin"],
      ],
    },
    check: {
      prompt: "A classmate asks, 'Why is the shiny metal slide closed after lunch today?' Which complete sentence gives the full requested explanation?",
      choices: [
        "The metal slide is closed today because a rain shower left deep puddles at the bottom",
        "Deep rain puddles",
        "Slide closed",
      ],
      correct: 0,
    },
    reteach:
      "Snap together our three-piece Sentence Bridge! Piece 1 names WHO or WHAT ('We'); Piece 2 names the ACTION ('moved the easel'); Piece 3 hooks on the REASON OR DETAIL asked for ('because bright glare shone onto the paper'). Lay down picture-word tiles, tap your AAC sequence, sign, or speak all three connected pieces so no gap is left in the middle of the bridge!",
    transfer: {
      setting: "at the school garden fence",
      prompt: "Beside the school garden fence, a family member asks, 'Why did your second-grade class plant milkweed seeds along this border?' Which answer supplies a complete sentence with the reason?",
      choices: [
        "Butterfly snacks",
        "Along the fence",
        "Our class planted milkweed seeds because monarch caterpillars need milkweed leaves to grow",
      ],
      correct: 2,
    },
    show: {
      prompt: "Your science partner asks, 'Why did Ms. Patel move our classroom fish tank away from the sunny window?' Which choice assembles a complete sentence that includes the requested explanation?",
      choices: [
        "Too much sun",
        "Ms. Patel moved the fish tank away from the sunny window because bright heat warms the water too much for our goldfish",
        "Away from the window",
      ],
      correct: 1,
      rubric: {
        what: "assembled or sent a complete sentence via picture words, sign, speech, or AAC that included the specific requested reason or detail",
        notYet: "Replies with a single word or incomplete fragment that omits either the full thought or the requested reason/detail.",
        partly: "Produces a complete sentence and adds the requested 'because' detail after snapping onto a three-piece Sentence Bridge cue.",
        yes: "Independently constructs or sends a clear complete sentence including the requested reason or explanation via preferred access.",
      },
    },
  },
};

