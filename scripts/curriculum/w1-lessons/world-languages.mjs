/**
 * Wave 1 lesson sources — World Languages, Grades 1 & 2 (k12w2-world-languages-k-8, Lingua).
 *
 * Covers all 32 Grade 1 and Grade 2 skills in the Wave 1 manifest for shard `world-languages`.
 * Instruction focuses on warm, culturally respectful Spanish and world-language exposure,
 * honoring pointing, tapping, gesturing, signing, word tiles, and AAC responses without
 * forced physical touch, timed scoring, or claims of certified proficiency.
 */
export const lessons = {
  // =========================================================================
  // GRADE 1 (16 skills)
  // =========================================================================

  "aivo.world-languages.1.number-words-math": {
    materials:
      "ten wooden counting bears, two sorting bowls, and Spanish number-word cards from uno to diez",
    teach:
      "In math today, Lingua calls out Spanish number words so we can build a sum with bears. Listen to the two groups: dos means two, and tres means three. First I put two bears in the blue bowl and count uno, dos. Next I put three bears in the yellow bowl and count uno, dos, tres. When I slide both groups together onto the mat, I count all of them in Spanish: uno, dos, tres, cuatro, cinco. Two plus three makes five, so I tap the card that says cinco. You can count aloud, tap your fingers, or press the number card on your board.",
    guided: {
      prompt:
        "Lingua calls dos (two) for the first bowl and tres (three) for the second bowl. After you put both groups of bears together on the mat, which Spanish number card names the total?",
      choices: ["cinco (5)", "cuatro (4)", "seis (6)"],
      correct: 0,
      hint: "Count two bears, then count three more bears: uno, dos, tres, cuatro, cinco.",
    },
    practice: {
      prompt:
        "Your partner puts cuatro (four) bears in one bowl and dos (two) bears in the other bowl. Push both groups together and choose the Spanish word for the total.",
      choices: ["cinco (5)", "seis (6)", "ocho (8)"],
      correct: 1,
    },
    sort: {
      prompt: "Match each pair of Spanish number words to the Spanish word for their sum.",
      pairs: [
        ["uno + dos (1 + 2)", "tres (3)"],
        ["dos + dos (2 + 2)", "cuatro (4)"],
        ["tres + cuatro (3 + 4)", "siete (7)"],
        ["cinco + tres (5 + 3)", "ocho (8)"],
      ],
    },
    check: {
      prompt:
        "You have tres (three) red counters and cuatro (four) yellow counters on your game mat. When you combine them, which Spanish card shows how many counters you have in all?",
      choices: ["nueve (9)", "cinco (5)", "siete (7)"],
      correct: 2,
    },
    reteach:
      "Let's slow down and build one small group at a time using our bowls. Touch the first bowl as I say dos, and drop in two bears: uno, dos. Now touch the second bowl as I say uno, and drop in one bear. Tip both bowls onto the table so all the bears sit in one line. Touch each bear with your finger as we count together: uno, dos, tres. Point to the card with three dots and the word tres. Building each group before combining makes the total easy to see.",
    transfer: {
      setting: "at the beanbag game",
      prompt:
        "At the beanbag toss, you score cinco (five) points on round one and cuatro (four) points on round two. Pick the Spanish word card for your combined score.",
      choices: ["nueve (9)", "siete (7)", "diez (10)"],
      correct: 0,
    },
    show: {
      prompt:
        "In the counter game, Lingua calls seis (six) bears for the first cup and tres (three) bears for the second cup. Combine the two sets and choose the Spanish total.",
      choices: ["ocho (8)", "nueve (9)", "siete (7)"],
      correct: 1,
      rubric: {
        what: "built two counter sets from Spanish number words, combined them, and selected the matching Spanish total card",
        notYet:
          "Places a random number of counters without matching the called Spanish words or guesses a total card before combining the sets.",
        partly:
          "Builds both counter groups accurately with one reminder of a Spanish number word, then identifies the combined total.",
        yes: "Builds both groups from the Spanish number words, combines the counters, and selects the matching Spanish total card by tap, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.1.sort-cognate-pairs": {
    materials:
      "Spanish and English picture-word cards (elefante, tomate, guitarra, familia, sopa, ropa) and two sorting mats",
    teach:
      "Some words in Spanish and English share a helpful clue because they look and sound almost the same and name the very same thing. Look at this picture of a big gray animal: in Spanish it is elefante, and in English it is elephant. Look at this musical instrument: guitarra in Spanish and guitar in English. Still, we always check the picture too! The Spanish word sopa sounds a little like soap, yet its picture is a steaming bowl of soup. Checking both the word and the picture helps us sort true matching pairs from tricky sound-alikes.",
    guided: {
      prompt:
        "Look at the card showing a striped cat with the Spanish label tigre and the English label tiger. Why do these two labels belong together in the matching-pair tray?",
      choices: [
        "They look alike and name different toys",
        "They sound alike and name the same animal",
        "They are both colors on the rainbow chart",
      ],
      correct: 1,
      hint: "Say tigre and tiger aloud while looking at the picture of the striped cat.",
    },
    practice: {
      prompt:
        "Three picture-word pairs are on your table. Which pair shares a sound clue and names the very same real object?",
      choices: [
        "sopa (soup) paired with soap",
        "ropa (clothes) paired with rope",
        "tomate paired with tomato",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each Spanish and English card pair into whether the words name the same picture or different pictures.",
      pairs: [
        ["familia / family", "Same meaning and shared clue"],
        ["guitarra / guitar", "Same meaning and shared clue"],
        ["sopa (soup) / soap", "Sounds alike, different object"],
        ["ropa (clothes) / rope", "Sounds alike, different object"],
      ],
    },
    check: {
      prompt:
        "A partner puts the Spanish card sopa, which shows a bowl of vegetable soup, beside a picture of a bar of soap. What should you do next?",
      choices: [
        "Move sopa out because it names soup, not soap",
        "Keep them together because both start with the letter s",
        "Turn both cards face down and stop sorting",
      ],
      correct: 0,
    },
    reteach:
      "Let's use the picture detective trick with just two pairs. First hold up the banana card: in Spanish we say banana, and in English we say banana. Same word clue, same yellow fruit, so it goes on the green mat. Now hold up the ropa card: the picture shows a shirt and pants, which are clothes, not a jump rope! Even though ropa sounds a bit like rope, the picture does not match, so we place it on the blue mat for different objects. Always let the picture confirm the sound clue.",
    transfer: {
      setting: "in the school library",
      prompt:
        "On a bilingual library shelf, you spot a book titled Mi familia with a drawing of parents, children, and a grandparent. What is this book about?",
      choices: [
        "A trip to a farm with cows",
        "A story about a family",
        "A guide to baking muffins",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You have three pairs on your desk: limón with lemon, música with music, and pie (foot) with apple pie. Which pair belongs in the separate different-object pile?",
      choices: [
        "limón paired with lemon",
        "música paired with music",
        "pie (foot) paired with apple pie",
      ],
      correct: 2,
      rubric: {
        what: "matched Spanish and English cognate picture-word pairs and separated a sound-alike distractor that named a different object",
        notYet:
          "Places every pair that shares a first letter into the same pile without checking whether the two pictures match.",
        partly:
          "Pairs the matching cognates independently and separates the sound-alike distractor after a cue to check the picture.",
        yes: "Matches three picture-supported cognate pairs across languages and moves the sound-alike distractor into the different-object pile.",
      },
    },
  },

  "aivo.world-languages.1.act-greeting-custom": {
    materials:
      "three community greeting source cards, the Lingua puppet, a friend puppet, and an AAC greeting board",
    stimulus:
      "Greeting Source Cards: (1) Mexico City classroom card — students smile, wave from their spot, and say '¡Buenos días!' (Good morning). (2) Tokyo neighborhood card — neighbors give a gentle bow with hands at their sides and say 'Konnichiwa.' (3) Madrid family puppet card — two puppets tap cheeks in play while learners greet by waving, signing, or pressing a talk button with zero required touch.",
    teach:
      "Around the world, people welcome one another in warm, respectful ways that fit their community. Our source cards show three real customs we can explore together. On the Mexico City classroom card, friends smile, wave, and say ¡Buenos días! On the Tokyo neighborhood card, neighbors offer a gentle bow with hands by their sides and say Konnichiwa. On the Madrid family card, our two puppets show an air-greeting while we use a wave, a sign, or an AAC button. In our classroom, nobody ever has to touch anyone else to take a full greeting turn.",
    guided: {
      prompt:
        "You draw the Tokyo neighborhood role card showing neighbors meeting outside a shop. Which greeting matches the source card?",
      choices: [
        "Turn your back and look at the floor",
        "Give a gentle bow or tap the Konnichiwa card",
        "Clap your hands loudly three times",
      ],
      correct: 1,
      hint: "Look at the Tokyo neighborhood source card to see the calm movement and greeting word.",
    },
    practice: {
      prompt:
        "Your partner holds up the Mexico City classroom role card at the start of the morning. Which response fits that card respectfully?",
      choices: [
        "Wave and say or press ¡Adiós!",
        "Put your hands over your ears",
        "Smile, wave, and share ¡Buenos días!",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each greeting source card to the respectful movement or greeting choice shown on it.",
      pairs: [
        ["Mexico City classroom card", "Smile, wave, and share ¡Buenos días!"],
        ["Tokyo neighborhood card", "Give a gentle bow and share Konnichiwa"],
        ["Madrid family puppet card", "Show an air-greeting with puppets or tap a greeting card"],
      ],
    },
    check: {
      prompt:
        "During puppet role-play for the Madrid family card, a classmate prefers not to shake hands or touch. What is a respectful way for them to join the scene?",
      choices: [
        "Wave, sign hello, or use puppets without touching",
        "Sit out of the greeting activity completely",
        "Ask someone to force a handshake anyway",
      ],
      correct: 0,
    },
    reteach:
      "Let's practice with just two source cards and our puppets. First pick up the Mexico City card. Look at the photo: the child is waving with an open hand and smiling. Let's wave our hand or tap the ¡Buenos días! button on the board. Next pick up the Tokyo card. Look at the photo: the neighbor dips their head gently in a small bow. You can dip your head gently, make the puppet bow, or point to the bow picture. Every greeting shows warmth, and you always choose a touch-free way that feels comfortable.",
    transfer: {
      setting: "welcoming a class guest",
      prompt:
        "A guest teacher from Mexico City visits our classroom right after morning bell. Which greeting matches the custom we learned from the Mexico City card?",
      choices: [
        "Whisper goodnight and close the door",
        "Wave warmly and share ¡Buenos días!",
        "Point at the clock without greeting",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Lingua shows the Tokyo neighborhood card first and then switches to the Mexico City classroom card. Which pair of touch-free actions matches those two cards in order?",
      choices: [
        "Wave ¡Adiós! first, then shrug both shoulders",
        "Give a thumbs-down first, then fold your arms",
        "Offer a gentle bow or Konnichiwa card first, then wave with ¡Buenos días!",
      ],
      correct: 2,
      rubric: {
        what: "matched a culturally respectful greeting to a documented role card using a gesture, puppet, sign, or AAC without requiring touch",
        notYet:
          "Repeats one classroom wave for every source card without checking the pictured custom or waiting for the role card.",
        partly:
          "Shows the greeting for one source card on their own and adjusts for a second card after looking closely at the photo clue.",
        yes: "Selects or models the documented greeting for each role card using a gesture, puppet, sign, or AAC while respecting touch-free boundaries.",
      },
    },
  },

  "aivo.world-languages.1.sort-culture-products": {
    materials:
      "photo cards of foods, toys, and coins, two community source cards, and three sorting trays",
    stimulus:
      "Community Source Cards: Our Oaxaca, Mexico photo card shows peso coins, a wooden balero cup-and-ball toy, warm corn tortillas, and red apples at a market stall. Our local town photo card shows quarter coins, a colorful jump rope, sliced sandwich bread, and red apples at a neighborhood store.",
    teach:
      "People in different communities use some special everyday objects and also share many everyday objects in common! Let's look closely at our two source cards before we sort. On the Oaxaca, Mexico photo card, we see peso coins, a painted wooden balero toy, corn tortillas, and shiny red apples. On our local town photo card, we see quarter coins, a jump rope, sliced bread, and shiny red apples too! That is why we have three trays: one for the Oaxaca card, one for our local town card, and a middle tray for items our source cards show in both places.",
    guided: {
      prompt:
        "Look at the photo of shiny red apples. Both the Oaxaca market card and our local town store card show apples. Which tray should hold the apples photo?",
      choices: [
        "The Oaxaca card tray only",
        "The local town tray only",
        "The shared-by-both tray",
      ],
      correct: 2,
      hint: "Check whether red apples appear on one source card or on both source cards.",
    },
    practice: {
      prompt:
        "You pick up a photo of a painted wooden balero cup-and-ball toy. Checking the source cards, where does this photo belong?",
      choices: [
        "The Oaxaca card tray",
        "The local town tray only",
        "The lost-and-found bin",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Use the two community source cards to place each everyday product into the tray that fits.",
      pairs: [
        ["Peso coins", "Oaxaca card tray"],
        ["Quarter coins", "Local town card tray"],
        ["Red apples", "Shared by both tray"],
        ["Corn tortillas", "Oaxaca card tray"],
      ],
    },
    check: {
      prompt:
        "A friend sees a photo of shiny quarter coins and asks where to place it based on our two source cards. Which tray matches the source clue?",
      choices: [
        "The Oaxaca market tray",
        "The local town card tray",
        "The shared-by-both tray",
      ],
      correct: 1,
    },
    reteach:
      "Let's sort slowly using our finger to check both source cards every single time. Pick up the peso coin card. Touch the Oaxaca source card: yes, pesos are right there! Touch our local town card: no pesos on this card, only quarters. So pesos go in the Oaxaca tray. Now pick up the red apples card. Touch the Oaxaca card: apples are there! Touch our local town card: apples are there too! When a product shows up on both cards, it goes right into the middle shared tray.",
    transfer: {
      setting: "at a school culture fair",
      prompt:
        "At a school culture fair, a display from Madrid, Spain and a display from our town both show soccer balls and fresh oranges. Which label fits those two items?",
      choices: [
        "Found only in our local town",
        "Found only in Madrid, Spain",
        "Enjoyed in both communities",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You have three photos left to sort from our source cards: a balero toy, a jump rope, and red apples. Which sorting plan puts every photo in the documented tray?",
      choices: [
        "Balero in Oaxaca, jump rope in local town, apples in shared",
        "Balero in shared, jump rope in Oaxaca, apples in local town",
        "All three photos stacked together in the local town tray",
      ],
      correct: 0,
      rubric: {
        what: "sorted everyday food, toy, and coin photos into documented community trays including a shared pile when both sources showed the item",
        notYet:
          "Places all unfamiliar or familiar photos into a single tray without checking the community source cards.",
        partly:
          "Matches items unique to each source card accurately, and uses the shared tray after a reminder to check both cards.",
        yes: "Checks both community source cards and sorts foods, toys, and coins accurately into each community tray and the shared tray.",
      },
    },
  },

  "aivo.world-languages.1.ask-answer-names": {
    materials:
      "two Spanish name-exchange cards (¿Cómo te llamas? and Me llamo ___), two puppets named Mateo and Sofía, and an AAC strip",
    teach:
      "Trading names in Spanish is a friendly two-part conversation. To ask a partner's name, we say or tap ¿Cómo te llamas? That means What is your name? When someone asks us, we answer with Me llamo and then our name, which means My name is. Listen to our puppets practice: Mateo asks, ¿Cómo te llamas? Sofía answers, Me llamo Sofía. Then they switch turns! Sofía asks, ¿Cómo te llamas? Mateo answers, Me llamo Mateo. You can speak the phrase, sign it, or press the phrase button on your talk board.",
    guided: {
      prompt:
        "Puppet Mateo looks at you and asks: ¿Cómo te llamas? (What is your name?). Which phrase starter helps you tell him your name?",
      choices: [
        "Me llamo ___",
        "¿Cómo te llamas?",
        "Hasta mañana",
      ],
      correct: 0,
      hint: "Mateo asked a question, so you need the Spanish phrase that means My name is.",
    },
    practice: {
      prompt:
        "A new puppet named Luna joins your table and you want to ask her name in Spanish. Which card or talk button should you choose?",
      choices: [
        "Me llamo Luna",
        "¿Cómo te llamas?",
        "Muchas gracias",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Spanish name-exchange card to the job it does in a conversation.",
      pairs: [
        ["¿Cómo te llamas?", "Ask a partner for their name"],
        ["Me llamo Sofía.", "Give your own name"],
        ["¡Hola! ¿Cómo te llamas?", "Greet and ask a new friend's name"],
        ["Me llamo Mateo.", "Answer when a friend asks your name"],
      ],
    },
    check: {
      prompt:
        "You just asked your partner ¿Cómo te llamas?, and they answered Me llamo Elena. Now Elena asks ¿Cómo te llamas? back to you. What is your next turn?",
      choices: [
        "Say ¿Cómo te llamas? a third time",
        "Wave goodbye and close the book",
        "Answer with Me llamo and your name",
      ],
      correct: 2,
    },
    reteach:
      "Let's think of the two cards like a question mark and a name tag. Hold the blue card with the question marks: ¿Cómo te llamas? Use the blue card whenever you want to find out someone else's name. Now hold the green card with the name tag: Me llamo ___. Use the green card whenever it is your turn to share a name. Let's try with Puppet Mateo. I hold the blue card and ask ¿Cómo te llamas? You tap the green card and add your name or your puppet's name. Now we trade cards!",
    transfer: {
      setting: "at the art table",
      prompt:
        "A visiting student sits beside you at the art table. First you want to learn their name in Spanish, and then share yours when they ask. Which two phrases go in that order?",
      choices: [
        "¿Cómo te llamas?, then Me llamo ___",
        "Me llamo ___, then ¡Adiós!",
        "¡Gracias!, then ¿Cómo te llamas?",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a puppet role-play, Sofía asks you ¿Cómo te llamas?, and after you reply, you want to learn her name too. Which two turns complete the whole exchange?",
      choices: [
        "Say ¡Hola! twice without giving a name",
        "Reply with Me llamo ___, then ask ¿Cómo te llamas?",
        "Say Me llamo Sofía, then say ¡Adiós!",
      ],
      correct: 1,
      rubric: {
        what: "took both the asking turn and answering turn in a Spanish name exchange using speech, sign, or AAC",
        notYet:
          "Repeats the partner's exact phrase back or gives a greeting without asking or sharing a name.",
        partly:
          "Completes either the answer turn or the question turn independently and needs a visual card cue for the second turn.",
        yes: "Uses both ¿Cómo te llamas? to ask and Me llamo ___ to answer in the right turns through voice, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.1.respond-yes-no": {
    materials:
      "green Sí and blue No symbol cards, food and activity picture cards (manzana, música, fútbol, helado), and a puppet preference chart",
    teach:
      "In Spanish, two short, mighty words let us share what we like and what we do not like: Sí means yes, and No means no! When Lingua asks ¿Te gusta la manzana? (Do you like apples?), we can show a smile and say, sign, or tap Sí if we like apples, or shake our head and tap No if we do not. Everyone is allowed to have their own likes and dislikes! Today we will also read Lingua's puppet chart, where a green check means Lingua likes an item and a blue X means Lingua does not.",
    guided: {
      prompt:
        "Lingua's chart shows a green check next to la música (music). A friend asks Lingua: ¿Te gusta la música? Which Spanish card answers for Lingua?",
      choices: [
        "No (no)",
        "Sí (yes)",
        "Uno (one)",
      ],
      correct: 1,
      hint: "A green check means Lingua likes music, so pick the Spanish word for yes.",
    },
    practice: {
      prompt:
        "On Mateo's preference chart, there is a blue X beside la sopa (soup). When asked ¿Te gusta la sopa?, which Spanish response matches Mateo's chart?",
      choices: [
        "Sí, me gusta",
        "Hola, sopa",
        "No",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each puppet preference clue to the Spanish yes or no card that answers the partner's question.",
      pairs: [
        ["Smiling face beside el helado (ice cream)", "Sí"],
        ["Head shake beside los guisantes (peas)", "No"],
        ["Thumbs-up beside dibujar (drawing)", "Sí"],
        ["Pass symbol beside el fútbol (soccer)", "No"],
      ],
    },
    check: {
      prompt:
        "Sofía loves painting and does not enjoy running in the rain. If a partner asks ¿Te gusta pintar? (Do you like to paint?), which Spanish card should Sofía hold up?",
      choices: [
        "Sí",
        "No",
        "Azul",
      ],
      correct: 0,
    },
    reteach:
      "Let's practice with just two cards on the table: green Sí on the left and blue No on the right. Nod your head with me as we tap Sí—yes! Now gently shake your head as we tap No—no! Look at the apple card. If a puppet smiles at the apple and hears ¿Te gusta la manzana?, we tap green Sí. If the puppet wrinkles its nose and prefers a banana instead, we tap blue No. Both Sí and No are honest, complete answers whenever a friend asks what you like.",
    transfer: {
      setting: "choosing a center activity",
      prompt:
        "At choice time, your teacher shows a puzzle card and asks a puppet whose chart has a green check for puzzles: ¿Te gusta el rompecabezas? Which Spanish word answers yes?",
      choices: [
        "No",
        "Sí",
        "Tres",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A partner asks about three cards on Luna's chart: apples (check), soup (X), and music (check). Which sequence of Spanish cards matches Luna's answers in order?",
      choices: [
        "No, Sí, No",
        "Sí, Sí, No",
        "Sí, No, Sí",
      ],
      correct: 2,
      rubric: {
        what: "answered partner yes/no questions about likes using Spanish Sí and No words, signs, or AAC symbols",
        notYet:
          "Chooses the same card for every question or names the picture instead of selecting Sí or No.",
        partly:
          "Selects Sí and No accurately for two of three questions and adjusts the third after hearing the question again.",
        yes: "Responds accurately to all three partner yes/no questions using Spanish Sí and No through voice, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.1.act-out-story-words": {
    materials:
      "replayable audio-card story of La ranita and six Spanish action cards (camina, salta, aplaude, duerme, baila, come)",
    stimulus:
      "Story of La ranita (Little Frog): 'La ranita camina por el parque. (Little Frog walks through the park.) Luego la ranita salta sobre una piedra. (Then Little Frog jumps over a stone.) Después la ranita aplaude con sus amigos. (Next Little Frog claps with friends.) Al final, la ranita duerme en una hoja. (At the end, Little Frog sleeps on a leaf.)'",
    teach:
      "In a Spanish story, action words tell us what the character is doing right now. Listen to our story about La ranita, the little frog, and watch how we show each action—either by moving from our seat or by holding up an action card! When we hear camina, we walk two fingers across the table. When we hear salta, we hop our hands up like a frog. When we hear aplaude, we clap twice. And when we hear duerme, we rest our cheek on our folded hands. Listening closely lets us act out each word at the exact moment it happens.",
    guided: {
      prompt:
        "In the story of La ranita, the narrator reads: Luego la ranita salta sobre una piedra. Which action or card matches the word salta?",
      choices: [
        "Rest your cheek on your hands for sleeping",
        "Hop your hands or pick the jump card",
        "Walk two fingers slowly along the desk",
      ],
      correct: 1,
      hint: "Salta is what a frog does to get over a stone.",
    },
    practice: {
      prompt:
        "Near the end of the story, you hear: Al final, la ranita duerme en una hoja. Which action card fits what Little Frog does right then?",
      choices: [
        "The clapping hands card",
        "The dancing frog card",
        "The sleeping frog card",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each Spanish story action word to the movement or action picture it tells you to show.",
      pairs: [
        ["camina", "Walk two fingers across the mat"],
        ["salta", "Hop up like a frog"],
        ["aplaude", "Clap hands together"],
        ["duerme", "Rest head on folded hands"],
      ],
    },
    check: {
      prompt:
        "You hear the line: Después la ranita aplaude con sus amigos. Which movement or card belongs at this moment in the story?",
      choices: [
        "Clap or hold up the clapping card",
        "Pretend to eat a snack",
        "Curl up to take a nap",
      ],
      correct: 0,
    },
    reteach:
      "Let's replay just two lines of La ranita and keep only two action cards in front of us: salta (jump) and duerme (sleep). Listen first without moving: La ranita salta. Did you hear salta? Tap the jumping frog card or make two fingers hop! Now listen to the second line: La ranita duerme. Tap the sleeping frog card or rest your cheek on your hands! You can replay the line as many times as you like until the sound and action click together.",
    transfer: {
      setting: "during a Spanish movement song",
      prompt:
        "In a classroom Spanish song, the singer calls out ¡Baila, baila! (Dance, dance!) and then ¡Camina! (Walk!). Which pair of seated or standing movements matches the song in order?",
      choices: [
        "Sleep first, then clap",
        "Wiggle shoulders to dance first, then march fingers to walk",
        "Jump up first, then pretend to eat",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "As the story plays, you hear camina first and aplaude second. Which pair of action cards shows those two story moments in order?",
      choices: [
        "Jumping card, then sleeping card",
        "Sleeping card, then walking card",
        "Walking card, then clapping card",
      ],
      correct: 2,
      rubric: {
        what: "demonstrated or selected two distinct Spanish story actions at the moments their words were heard",
        notYet:
          "Shows the same action for every line or picks cards before hearing the action word in the story.",
        partly:
          "Matches one story action word accurately and finds the second after replaying the sentence once.",
        yes: "Demonstrates or selects both distinct story actions accurately at the points their Spanish words are heard.",
      },
    },
  },

  "aivo.world-languages.1.match-spoken-words": {
    materials:
      "picture mats with competing colored shape groups, translucent counters, and replayable Spanish color-and-number cue cards",
    teach:
      "Sometimes a picture mat tries to trick us by showing two groups with the same color or two groups with the same number! To place our counter on the exact match, we listen to both Spanish clues: the number word and the color word. Listen to Lingua: tres azules. Tres means three, and azules means blue. Look at the mat: there are two blue circles, three red circles, and three blue circles. I check the count—one, two, three—and I check the color—blue! Only the group of three blue circles matches both spoken clues.",
    guided: {
      prompt:
        "Your picture mat shows two red stars, three red stars, and three green stars. Lingua says: tres rojos (three red ones). Which group gets your counter?",
      choices: [
        "The group of three red stars",
        "The group of two red stars",
        "The group of three green stars",
      ],
      correct: 0,
      hint: "Check both clues: tres means three, and rojos means red.",
    },
    practice: {
      prompt:
        "On the mat are four blue dots, four yellow dots, and two yellow dots. Lingua calls out: cuatro amarillos. Where should you place your counter?",
      choices: [
        "On the four blue dots",
        "On the four yellow dots",
        "On the two yellow dots",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each pair of spoken Spanish clues to the picture group it describes.",
      pairs: [
        ["dos verdes", "2 green triangles"],
        ["cinco azules", "5 blue squares"],
        ["tres amarillos", "3 yellow moons"],
        ["cuatro rojos", "4 red hearts"],
      ],
    },
    check: {
      prompt:
        "The board shows five green leaves, five purple leaves, and three green leaves. Lingua says: cinco verdes. Which picture group matches both clues?",
      choices: [
        "Three green leaves",
        "Five purple leaves",
        "Five green leaves",
      ],
      correct: 2,
    },
    reteach:
      "Let's use a two-step check so we never get tricked by a close match. First listen for the color word: azul means blue. Put your finger only on the blue groups and ignore the other colors. Next listen for the number word: dos means two. Count each blue group: one, two—stop! That group has two AND it is blue, so drop your counter right there. Checking color first and count second keeps both Spanish clues clear.",
    transfer: {
      setting: "setting up art trays",
      prompt:
        "At the art table are bundles of two blue crayons, four blue crayons, and four red crayons. Your teacher asks in Spanish for dos azules. Which bundle do you mark?",
      choices: [
        "The bundle of two blue crayons",
        "The bundle of four blue crayons",
        "The bundle of four red crayons",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Lingua plays two rounds on a mat with competing colors and counts. Round 1 calls cuatro verdes; Round 2 calls dos rojos. Which pair of groups gets your markers?",
      choices: [
        "Four red shapes, then two green shapes",
        "Four green shapes, then two red shapes",
        "Two green shapes, then four red shapes",
      ],
      correct: 1,
      rubric: {
        what: "matched spoken Spanish number and color clues to the exact pictured group among competing colors and counts",
        notYet:
          "Matches only the color or only the count and places counters on competing groups without checking both clues.",
        partly:
          "Marks the matching group when one clue differs and needs a replay when both color and count compete.",
        yes: "Uses both the spoken Spanish number and color clues to place markers on the matching groups across competing choices.",
      },
    },
  },

  "aivo.world-languages.1.match-written-words": {
    materials:
      "printed Spanish word cards (gato, perro, pato, pez, rojo, verde, azul, tres, cinco) and matching picture cards",
    teach:
      "Now let's read familiar Spanish words with our eyes, without hearing them read aloud first! Even short Spanish words give us clear letter clues. Look at the printed word gato: it starts with g and ends with o, and it names a cat. Look at perro: it starts with p and has a double r in the middle, and it names a dog. Look at verde: it starts with v and names the color green. When we match a printed word card to a picture, we check the first letter and the word shape to find its partner.",
    guided: {
      prompt:
        "Look silently at the printed Spanish word card: perro. Which picture card belongs beside this printed word?",
      choices: [
        "A picture of a yellow duck",
        "A picture of a friendly dog",
        "A picture of a small fish",
      ],
      correct: 1,
      hint: "Perro starts with p and has double r in the middle—it is the Spanish word for dog.",
    },
    practice: {
      prompt:
        "You pick up a printed card that reads verde. Without hearing it aloud, choose the picture card that matches the printed word.",
      choices: [
        "A red strawberry",
        "A blue ocean wave",
        "A green frog on a leaf",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Pair each printed Spanish word card with the color, number, or animal picture it names.",
      pairs: [
        ["gato", "Picture of a cat"],
        ["pato", "Picture of a duck"],
        ["azul", "Picture of a blue crayon"],
        ["cinco", "Picture of 5 stars"],
      ],
    },
    check: {
      prompt:
        "Two printed cards sit near a picture of a swimming fish: pez and pato. Both begin with the letter p. Which printed card names the fish?",
      choices: [
        "pez",
        "pato",
        "perro",
      ],
      correct: 0,
    },
    reteach:
      "When two Spanish words start with the same letter—like pato (duck) and pez (fish)—look at the end of the word too! Pato ends with -to and has four letters. Pez is shorter, with three letters ending in z, just like the little zig-zag tail of a fish. Let's look at three printed cards together: gato (cat), rojo (red), and tres (three). Trace the first and last letters with your finger, then slide each printed word right beside its picture.",
    transfer: {
      setting: "at a classroom matching station",
      prompt:
        "A wooden puzzle tray shows a red apple, a blue whale, and three blocks. You hold the printed Spanish tile rojo. Which spot in the tray matches your tile?",
      choices: [
        "The spot with three blocks",
        "The spot with the red apple",
        "The spot with the blue whale",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Three printed cards lie face up on your desk: gato, azul, and tres. Which row of pictures matches those three printed words in order?",
      choices: [
        "A dog, a green leaf, and five dots",
        "A duck, a red ball, and four dots",
        "A cat, a blue paint splash, and three dots",
      ],
      correct: 2,
      rubric: {
        what: "matched familiar printed Spanish color, number, and animal words to their pictures without audio prompts",
        notYet:
          "Matches printed cards randomly or relies on hearing every Spanish word read aloud before choosing a picture.",
        partly:
          "Matches two of three printed Spanish words silently and distinguishes similar-starting words with one visual reminder.",
        yes: "Pairs all three familiar printed Spanish words with their exact matching pictures independently using visual print clues.",
      },
    },
  },

  "aivo.world-languages.1.recognize-name-labels": {
    materials:
      "student cubby name cards and printed Spanish classroom labels (la puerta, la mesa, la silla, el libro, la ventana, el lápiz)",
    teach:
      "Our classroom is full of helpful Spanish labels that tell us where everyday things belong! Look near the door: the printed sign says la puerta. Look on the table: the sign says la mesa. Look on the chair: la silla. And on your cubby sits your own name card! When we look at a mix of printed cards, we can spot our own name by its special capital first letter and letter pattern, and we can spot classroom signs by checking their starting words and matching them to objects around the room.",
    guided: {
      prompt:
        "You have three printed classroom signs: la puerta, la mesa, and el libro. You walk over to the classroom door to hang a sign. Which printed card belongs on the door?",
      choices: [
        "la puerta",
        "el libro",
        "la mesa",
      ],
      correct: 0,
      hint: "La puerta starts with p and names the door you walk through.",
    },
    practice: {
      prompt:
        "Maya is finding her cubby tag in a mixed stack of cards: Mateo, Maya, and la mesa. Which printed card shows Maya's own name?",
      choices: [
        "la mesa",
        "Maya",
        "Mateo",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each printed Spanish classroom label to the real spot or object in the room.",
      pairs: [
        ["la silla", "The chair at your desk"],
        ["el libro", "The storybook on the shelf"],
        ["la ventana", "The glass window looking outside"],
        ["el lápiz", "The yellow writing pencil"],
      ],
    },
    check: {
      prompt:
        "A helper hands you a printed sign that reads la mesa. Where in the classroom should you tape this label?",
      choices: [
        "Beside the coat hooks on the door",
        "On the window glass",
        "On the edge of the classroom table",
      ],
      correct: 2,
    },
    reteach:
      "Let's practice spotting the difference between a person's name card and a Spanish classroom label. Notice how Spanish object labels often start with a tiny helper word: el or la! For example, la silla (the chair) and el libro (the book). Your name card starts right away with a big capital letter and has no el or la in front. Let's put two cards on your desk—your name card and la silla. Tap your name card first, then walk or point to the chair for la silla.",
    transfer: {
      setting: "during morning cleanup",
      prompt:
        "At cleanup time, three supply bins have printed Spanish signs: el libro, el lápiz, and la silla. You are holding a stack of picture books to put away. Which bin sign should you look for?",
      choices: [
        "el libro",
        "el lápiz",
        "la silla",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "From a mixed pile, Mateo needs his own name card plus the printed labels for the chair and the window. Which set of three printed cards should Mateo pick?",
      choices: [
        "la mesa, el libro, and la puerta",
        "Mateo, la silla, and la ventana",
        "Maya, el lápiz, and la puerta",
      ],
      correct: 1,
      rubric: {
        what: "selected their chosen name card and matched two printed Spanish classroom labels to their matching objects or places",
        notYet:
          "Confuses classroom signs with name cards or points to objects without checking the printed letters on the cards.",
        partly:
          "Finds their own name card reliably and matches one of two Spanish classroom labels without a verbal cue.",
        yes: "Selects their chosen name card from a mixed set and matches two printed Spanish classroom labels to the right objects or locations.",
      },
    },
  },

  "aivo.world-languages.1.name-show-tell": {
    materials:
      "a cloth show-and-tell bag with classroom items (ball, book, toy bear, toy car, paper flower, sun hat) and Spanish AAC word cards",
    teach:
      "It is show-and-tell circle in Spanish! When it is your turn, you pull one object from the mystery bag, hold it up so friends can see, and share its single Spanish word—using your voice, a sign, or your AAC talk button. Watch me try two items. First I pull out a bouncy ball and say pelota! Next I pull out a cozy toy bear and tap oso on the talk board! One clear item, one clear Spanish name. You never have to rush, and a tap on the talk button counts just as much as speaking aloud.",
    guided: {
      prompt:
        "You reach into the show-and-tell bag and hold up a picture book for the circle. Which single Spanish word names this item?",
      choices: [
        "flor",
        "libro",
        "sombrero",
      ],
      correct: 1,
      hint: "Libro is the Spanish word for a book you open and read.",
    },
    practice: {
      prompt:
        "Next, you pull a bright yellow paper flower from the cloth bag and show your classmates. Which Spanish label matches what you are holding?",
      choices: [
        "carro",
        "pelota",
        "flor",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each show-and-tell object from the bag to its single Spanish word.",
      pairs: [
        ["Bouncy ball", "pelota"],
        ["Toy bear", "oso"],
        ["Toy car", "carro"],
        ["Sun hat", "sombrero"],
      ],
    },
    check: {
      prompt:
        "Your friend holds up a wide-brimmed sun hat during show-and-tell and looks at the AAC board. Which button gives the Spanish word for hat?",
      choices: [
        "sombrero",
        "libro",
        "oso",
      ],
      correct: 0,
    },
    reteach:
      "Let's rehearse our show-and-tell turn with just two favorite items: the ball and the toy bear. Hold up the ball and look at its picture button: pelota. Say, sign, or tap pelota! Now set the ball down and hold up the bear: oso. Say, sign, or tap oso! Notice how showing one item at a time helps your audience know which Spanish word goes with which treasure.",
    transfer: {
      setting: "sharing a backpack item",
      prompt:
        "After lunch, you want to show a classmate your shiny red apple using one Spanish word on your talk strip. Which word names the apple?",
      choices: [
        "pelota",
        "manzana",
        "sombrero",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "For your show-and-tell turn, you pull out a toy bear first and a bouncy ball second. Which pair of Spanish words names those two objects in order?",
      choices: [
        "carro, then flor",
        "libro, then sombrero",
        "oso, then pelota",
      ],
      correct: 2,
      rubric: {
        what: "displayed two show-and-tell items and provided each item's matching single Spanish label by voice, sign, or AAC",
        notYet:
          "Holds up the objects silently without selecting a label, or uses one Spanish word for both items.",
        partly:
          "Names one show-and-tell item independently and identifies the second after looking at a picture cue.",
        yes: "Displays each item clearly for the group and provides its accurate Spanish label through voice, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.1.recite-memorized-lines": {
    materials:
      "three numbered Spanish morning-rhyme cards, a pocket chart, and an AAC sequence strip",
    stimulus:
      "Class Morning Rhyme (3 lines): Line 1: '¡Buenos días, amigos!' (Good morning, friends!) · Line 2: 'Uno, dos, tres, vamos a aprender.' (One, two, three, let's learn.) · Line 3: '¡Hola, clase!' (Hello, class!)",
    teach:
      "Sharing a short Spanish rhyme with a small audience is like taking turns on a slide—each line goes in order from 1 to 2 to 3! Look at our pocket chart for the morning rhyme. Line 1 starts with a welcome: ¡Buenos días, amigos! Line 2 counts us in: Uno, dos, tres, vamos a aprender. Line 3 finishes with a cheerful wave: ¡Hola, clase! When we recite for our small group, we follow the numbered cards from top to bottom using our voice, our signs, or our AAC playback buttons.",
    guided: {
      prompt:
        "Your small group starts the morning rhyme with Line 1: ¡Buenos días, amigos! Looking at our pocket chart, which line comes next as Line 2?",
      choices: [
        "Uno, dos, tres, vamos a aprender.",
        "¡Adiós, amigos!",
        "Me llamo Mateo.",
      ],
      correct: 0,
      hint: "Line 2 is the counting line that starts with Uno, dos, tres.",
    },
    practice: {
      prompt:
        "Your partner just shared Line 2: Uno, dos, tres, vamos a aprender. Now it is your turn for Line 3 to finish the morning rhyme. Which line completes it?",
      choices: [
        "¡Buenos días, amigos!",
        "¡Hola, clase!",
        "Cinco, seis, siete.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Put our three-line Spanish morning rhyme into its exact order from first to last.",
      pairs: [
        ["Line 1 (Start)", "¡Buenos días, amigos!"],
        ["Line 2 (Middle)", "Uno, dos, tres, vamos a aprender."],
        ["Line 3 (Finish)", "¡Hola, clase!"],
      ],
    },
    check: {
      prompt:
        "You are leading a three-line Spanish goodbye chant for the circle: Line 1 is Gracias, Line 2 is Hasta mañana, and Line 3 is ¡Adiós! After your friend says Gracias, which line do you share?",
      choices: [
        "¡Adiós!",
        "¡Buenos días!",
        "Hasta mañana",
      ],
      correct: 2,
    },
    reteach:
      "Let's tap our numbered pocket chart as we practice each step so the order stays steady. Point to card 1—that is our hello line: ¡Buenos días, amigos! Slide your finger down to card 2—that is our counting line: Uno, dos, tres, vamos a aprender. Slide down to card 3—that is our closing wave: ¡Hola, clase! Whether you speak the words, sign them, or press the three AAC buttons in order, keeping your finger on 1, 2, 3 guides your turn smoothly.",
    transfer: {
      setting: "at a family showcase",
      prompt:
        "At a small family showcase, your team performs our three-line Spanish counting cheer that counts from one to six and ends with ¡Muy bien! Which line opens the cheer?",
      choices: [
        "Uno, dos, tres",
        "¡Muy bien!",
        "Cuatro, cinco, seis",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "It is your turn to share our familiar three-line Spanish goodbye sequence in order for a small audience—starting with thank you, then see you tomorrow, and ending with goodbye. Which button order plays the lines accurately?",
      choices: [
        "¡Adiós!, then Gracias, then Hasta mañana",
        "Gracias, then Hasta mañana, then ¡Adiós!",
        "Hasta mañana, then ¡Adiós!, then Gracias",
      ],
      correct: 1,
      rubric: {
        what: "delivered memorized Spanish greeting or rhyme lines in the correct three-step sequence for a small audience via voice, sign, or AAC",
        notYet:
          "Plays or recites lines out of sequence or stops after the first line without continuing the three-line routine.",
        partly:
          "Delivers two of the three lines in order and needs a finger point on the chart to enter the remaining line.",
        yes: "Delivers the full three-line Spanish greeting or rhyme sequence in order for a small audience by voice, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.1.greeting-card-name": {
    materials:
      "folded cardstock greeting-card frames, Spanish greeting word tiles (¡Hola!, ¡Gracias!, ¡Feliz día!), name tiles, and chunky pencils",
    teach:
      "Making a Spanish greeting card for a friend or family member takes just two clear parts! Look at the inside of our folded card frame. The top line is for our Spanish greeting word, such as ¡Hola! (Hello!), ¡Gracias! (Thank you!), or ¡Feliz día! (Happy day!). The bottom line says De: (From:), and that is where we write, type, or glue our own chosen name! Putting the Spanish greeting on the greeting line and our name on the sender line makes our card warm and easy to read.",
    guided: {
      prompt:
        "You want to make a thank-you card for the school librarian. Which Spanish greeting tile belongs on the top line of your card?",
      choices: [
        "¡Adiós!",
        "¡Gracias!",
        "Perro",
      ],
      correct: 1,
      hint: "Gracias is the Spanish word we share to say thank you.",
    },
    practice: {
      prompt:
        "Sam put ¡Hola! on the top greeting line of a card for his grandmother. What belongs on the bottom line after De: (From:)?",
      choices: [
        "Another ¡Hola! tile",
        "The word amarillo",
        "Sam's name",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each greeting-card purpose to the Spanish card part that fits it best.",
      pairs: [
        ["Thanking a helper", "¡Gracias! on the top line"],
        ["Wishing someone a happy day", "¡Feliz día! on the top line"],
        ["Saying hello to a pen pal", "¡Hola! on the top line"],
        ["Showing who sent the card", "Your name after De:"],
      ],
    },
    check: {
      prompt:
        "Look at this finished card: Top line says 'Mateo' and bottom line says 'De: ¡Feliz día!' What needs to be fixed so the card makes sense?",
      choices: [
        "Swap them so ¡Feliz día! is on top and Mateo is after De:",
        "Erase both lines and leave the card empty",
        "Add a second Mateo on the bottom line",
      ],
      correct: 0,
    },
    reteach:
      "Let's trace the two boxes on our greeting card together so each part lands in the right home. Touch the big sunny box at the top: that is where the Spanish message goes—like ¡Hola! or ¡Gracias! Now touch the smaller box at the bottom next to De: (From:). That is where your name goes! Whether you write with a pencil, type on a keyboard, or set down word tiles, top box = Spanish greeting, bottom box = your name.",
    transfer: {
      setting: "making a birthday note",
      prompt:
        "For a classmate's special day, you want to build a card that wishes them a happy day and shows it is from Noah. Which card layout is ready to give?",
      choices: [
        "Top line: Noah · Bottom line: De: ¡Hola!",
        "Top line: ¡Feliz día! · Bottom line: De: Noah",
        "Top line: ¡Gracias! · Bottom line: De: ¡Gracias!",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You are making a thank-you card from Ava to the bus driver using word tiles. Which pair of tiles completes both lines of the card frame?",
      choices: [
        "Top line: Ava · Bottom line: De: ¡Adiós!",
        "Top line: ¡Hola! · Bottom line: De: Bus",
        "Top line: ¡Gracias! · Bottom line: De: Ava",
      ],
      correct: 2,
      rubric: {
        what: "completed a two-part Spanish greeting card with a fitting greeting word and the learner's chosen name in the right fields",
        notYet:
          "Places a name on the greeting line, omits one of the two lines, or chooses an unrelated word for the card message.",
        partly:
          "Completes both lines with a reminder about which box holds the Spanish greeting and which box holds the sender's name.",
        yes: "Places a fitting Spanish greeting word on the top line and the learner's chosen name on the sender line using writing, typing, or tiles.",
      },
    },
  },

  "aivo.world-languages.1.label-picture-words": {
    materials:
      "a laminated Spanish model word bank (mamá, papá, abuela, gato, perro, rojo, azul), letter tiles, mini whiteboards, and picture cards",
    teach:
      "When we make a picture poster in Spanish, a model word bank helps us spell every label neatly! Look at our picture of a grandmother smiling with a mug of tea. I scan the model bank until I see abuela. Now I copy each letter in order—a, b, u, e, l, a—or build it with letter tiles, and set the label right beside the grandmother's picture. Always check your copied word against the model bank one letter at a time so no letter sneaks away.",
    guided: {
      prompt:
        "You have a drawing of a red heart and look at the model bank: rojo, azul, gato. Which Spanish word should you copy or build for the red heart?",
      choices: [
        "rojo",
        "gato",
        "azul",
      ],
      correct: 0,
      hint: "Rojo names the color red on our Spanish model bank.",
    },
    practice: {
      prompt:
        "Next to a picture of a grandmother, you check the model bank words: papá, abuela, perro. Which word should you copy or assemble with tiles?",
      choices: [
        "papá",
        "abuela",
        "perro",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each picture card to the exact Spanish model-bank word you would copy beside it.",
      pairs: [
        ["Picture of a mom", "mamá"],
        ["Picture of a dad", "papá"],
        ["Picture of a yellow sun", "sol"],
        ["Picture of a blue bird", "azul"],
      ],
    },
    check: {
      prompt:
        "A student is building the word gato from the model bank to label a cat drawing and places the tiles g-a-o. Which letter tile is missing?",
      choices: [
        "The letter p",
        "The letter m",
        "The letter t",
      ],
      correct: 2,
    },
    reteach:
      "Let's copy one short Spanish word with a finger-check trick. Place the model card sol (sun) directly above your whiteboard or tile mat. Point to the first letter s, then write or place s. Point to the middle letter o, then write or place o. Point to the last letter l, then write or place l. Now touch each letter in the model and each letter in your word: s-s, o-o, l-l! Putting the model right above your work makes copying calm and accurate.",
    transfer: {
      setting: "labeling a family drawing",
      prompt:
        "You drew a picture of a mom and a pet dog for a class wall book. Using the model bank (mamá, papá, gato, perro), which two labels should you copy beside your drawing?",
      choices: [
        "mamá and perro",
        "papá and gato",
        "rojo and azul",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Three pictures sit on your mat: a cat, a blue paint drop, and a grandmother. From the model bank, which set of copied labels matches those three pictures in order?",
      choices: [
        "perro, rojo, papá",
        "gato, azul, abuela",
        "sol, verde, mamá",
      ],
      correct: 1,
      rubric: {
        what: "copied, typed, or assembled three Spanish words accurately from a model bank and placed each beside its matching picture",
        notYet:
          "Copies letters out of order or places labels beside pictures that do not match the Spanish word.",
        partly:
          "Copies or builds three words from the model bank with minor missing letters or places two of three beside the right pictures.",
        yes: "Accurately copies, types, or assembles three Spanish words from the model bank and places each next to its matching picture.",
      },
    },
  },

  "aivo.world-languages.1.match-symbols-sounds": {
    materials:
      "large tactile Spanish letter-sound cards (ñ, ll, j, ch) with picture clues (piñata, lluvia, jugo, chocolate) and a sorting tray",
    teach:
      "Every language has written symbols that give special sound clues or meaning clues! Today we explore four special Spanish letter teams and marks. Look at ñ—the n with a wavy hat on top—which makes the /ny/ sound we hear in piñata. Look at double l, ll, which makes a smooth /y/ sound in lluvia (rain). Look at Spanish j, which makes a gentle breathy /h/ sound in jugo (juice). And ch makes the /ch/ sound in chocolate! Sorting each written sign to its sound picture helps our eyes and ears work as a team.",
    guided: {
      prompt:
        "Look at the written Spanish letter ñ (n with a wavy mark on top). Which picture card has that /ny/ sound inside its Spanish name?",
      choices: [
        "A cup of jugo (juice)",
        "A colorful piñata",
        "A falling drop of lluvia (rain)",
      ],
      correct: 1,
      hint: "Listen to the middle of pi-ña-ta—that /ny/ sound matches the letter ñ.",
    },
    practice: {
      prompt:
        "You hear the gentle /h/ sound at the start of the Spanish word jugo (juice). Which Spanish letter card matches that beginning sound?",
      choices: [
        "Letter ñ",
        "Letter team ll",
        "Letter j",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each written Spanish symbol to the sound-clue picture that goes with it.",
      pairs: [
        ["Letter ñ", "piñata (/ny/ sound)"],
        ["Letter team ll", "lluvia — rain (/y/ sound)"],
        ["Letter j", "jugo — juice (/h/ sound)"],
        ["Letter team ch", "chocolate (/ch/ sound)"],
      ],
    },
    check: {
      prompt:
        "On a sorting mat, you see a picture of rain labeled lluvia and hear the /y/ sound at the start. Which written Spanish letter team makes that sound in lluvia?",
      choices: [
        "Letter team ll",
        "Letter team ch",
        "Letter ñ",
      ],
      correct: 0,
    },
    reteach:
      "Let's explore just two symbols on our tactile cards: ñ and ll. Run your finger over the wavy tilde on ñ and listen to piñata—say or tap the /ny/ clue card! Now slide two fingers down the twin lines of ll—they look like two raindrops falling straight down! That helps us remember lluvia (rain) starts with ll and sounds like /y/. Pairing each shape with a memorable picture makes sorting symbols feel like a game.",
    transfer: {
      setting: "exploring a character book",
      prompt:
        "In a world-scripts picture book, you also see the Chinese character 山, whose three peaks look just like a mountain! Which picture card matches the meaning of 山?",
      choices: [
        "A swimming fish",
        "A tall mountain",
        "A round yellow sun",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Three pictures sit on your sorting tray: a piñata, rain (lluvia), and a cup of juice (jugo). Which set of written Spanish symbols matches those three pictures in order?",
      choices: [
        "j, ch, ñ",
        "ch, ñ, ll",
        "ñ, ll, j",
      ],
      correct: 2,
      rubric: {
        what: "matched three taught target-script symbols to their corresponding sound or meaning pictures from sets with related distractors",
        notYet:
          "Matches symbols without connecting them to the taught sound or picture clues, or confuses similar-looking letters like n and ñ.",
        partly:
          "Matches two of three taught symbols independently and corrects the third after hearing or seeing the clue picture.",
        yes: "Matches all three taught script symbols accurately to their corresponding sound or meaning pictures amid related distractors.",
      },
    },
  },

  "aivo.world-languages.1.trace-letters-strokes": {
    materials:
      "numbered step-by-step stroke cards (ñ, á, 一, 十), a shallow sand tray, finger-tracing strips, and magnetic stroke pieces",
    teach:
      "When writers make special letters or script characters, following the modeled stroke order keeps every mark neat and steady! Watch how we trace the Spanish letter ñ in the sand tray: Step 1, make the lowercase n first—straight line down, then hop over in an arch. Step 2, lift your finger and add the wavy tilde hat on top! Look at another world script too: the Chinese and Japanese number character 十 (ten) uses two simple strokes—Step 1 goes straight across left to right, and Step 2 goes straight down top to bottom. Following step 1, then step 2 makes building symbols easy.",
    guided: {
      prompt:
        "Look at the numbered stroke card for Spanish ñ. After you trace the base letter n for Step 1, what do you add in Step 2?",
      choices: [
        "The wavy tilde mark (~) above the n",
        "A dot underneath the n",
        "A second straight line beside the n",
      ],
      correct: 0,
      hint: "Look at the top of ñ—the small wavy hat goes on after the base letter.",
    },
    practice: {
      prompt:
        "On the stroke-order model card for the character 十 (ten), Step 1 is a flat line going left to right. Which stroke completes Step 2?",
      choices: [
        "A circle around the line",
        "A straight line going top to bottom through the middle",
        "A second flat line underneath it",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each script symbol to the modeled stroke order shown on our tracing cards.",
      pairs: [
        ["Spanish ñ", "Base letter n first, wavy tilde (~) second"],
        ["Spanish á", "Base letter a first, slanted accent mark (´) second"],
        ["Character 十 (ten)", "Horizontal line left-to-right first, vertical line top-to-bottom second"],
        ["Character 二 (two)", "Shorter top line left-to-right first, longer bottom line left-to-right second"],
      ],
    },
    check: {
      prompt:
        "You are tracing Spanish á (as in mamá) in the sand tray. Why does the model card tell you to draw the base letter a before adding the slanted accent mark?",
      choices: [
        "Because the accent mark goes on the bottom line",
        "Because you never need to lift your finger",
        "So you know exactly where to center the mark above the a",
      ],
      correct: 2,
    },
    reteach:
      "Let's build each symbol with two magnetic pieces instead of a pencil so you can feel the steps! For Spanish ñ, lay down the black n piece first—say Step 1! Then place the blue wavy tilde above it—say Step 2! Now try character 二 (two): lay down the shorter top bar going left to right—Step 1! Then lay down the longer bottom bar going left to right—Step 2! Using touch pieces, sand, or stroke cards lets every learner show the exact modeled order.",
    transfer: {
      setting: "at a calligraphy art center",
      prompt:
        "At the art center, you use a paintbrush and water on a slate to paint the Spanish letter ó (as in limón). Which stroke order follows our modeled rule?",
      choices: [
        "Paint the round o first, then add the small slanted accent above it",
        "Paint the accent mark first, then guess where the o fits below",
        "Paint two o's side by side with no accent mark",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You have two symbols to build with stroke cards: Spanish ñ and the character 十 (ten). Which plan follows the modeled stroke order for both?",
      choices: [
        "Draw the tilde before n, and draw the vertical line before the horizontal line",
        "Make n then add the wavy tilde above; make the horizontal line then the vertical line",
        "Trace both symbols from bottom to top without lifting the finger",
      ],
      correct: 1,
      rubric: {
        what: "demonstrated the modeled stroke order for two taught script symbols using a tracing tool, touch input, or stroke cards",
        notYet:
          "Traces strokes in a random direction or adds marks before building the base shape even with the numbered model in view.",
        partly:
          "Follows the modeled stroke order for one symbol independently and completes the second after pointing to the numbered arrows.",
        yes: "Demonstrates the complete modeled stroke order for both taught symbols using a hand tool, touch input, or stroke cards.",
      },
    },
  },

  // =========================================================================
  // GRADE 2 (16 skills)
  // =========================================================================

  "aivo.world-languages.2.find-new-sounds": {
    materials:
      "a two-column comparison mat (In both languages vs New in Spanish), audio-replay word cards (piñata, perro, ¿Hola?, mamá, mesa, jugo), and letter tiles",
    teach:
      "When we compare Spanish with English, we notice many familiar letters like m in mamá and s in sol—and we also discover exciting sounds and written marks that English does not have! Listen to the rolled double r in perro (dog): our tongue taps quickly to make a purring trill that English words do not use. Look at the letter ñ in niña (girl) and piñata: it is its very own letter in the Spanish alphabet! And look at the upside-down question mark ¿ at the front of ¿Cómo estás? English puts a question mark only at the end, while Spanish puts ¿ at the very beginning to give readers a helpful heads-up.",
    guided: {
      prompt:
        "Compare the Spanish card piñata with the English word panda. Which letter in piñata is a Spanish letter that does not appear in the English alphabet?",
      choices: [
        "The letter p",
        "The letter ñ",
        "The letter a",
      ],
      correct: 1,
      hint: "Look for the letter wearing a wavy tilde mark on top.",
    },
    practice: {
      prompt:
        "You hear the Spanish word perro (dog) with a rolled rr sound and the English word pet. What makes the Spanish rr sound different from the closest English r sound?",
      choices: [
        "It is completely silent and makes no sound",
        "It sounds exactly like the English letter m",
        "The tongue trills or rolls in a way English words do not use",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each Spanish sound or written feature into whether it is shared with English or new in Spanish.",
      pairs: [
        ["Letter ñ (as in niña)", "New in Spanish"],
        ["Opening mark ¿ (as in ¿Listo?)", "New in Spanish"],
        ["Letter m (as in mamá)", "Shared in both languages"],
        ["Rolled rr (as in perro)", "New in Spanish"],
      ],
    },
    check: {
      prompt:
        "Look at the printed Spanish greeting ¡Buenos días! compared to English Good morning! Which written mark appears in Spanish that English does not place at the beginning?",
      choices: [
        "The upside-down exclamation mark ¡ at the start",
        "The capital letter B at the start",
        "The space between the two words",
      ],
      correct: 0,
    },
    reteach:
      "Let's put an English alphabet strip right above a Spanish alphabet strip and play spot-the-difference! Slide your finger across m, n... pause! Right after n on the Spanish strip sits ñ! English skips straight from n to o. Now compare two questions side by side: English 'Ready?' and Spanish '¿Listo?' Point to the start of each line. Spanish starts with ¿ so you know a question is coming before you even read the first word. Spotting one clear difference at a time makes you a sharp language detective.",
    transfer: {
      setting: "reading a bilingual menu",
      prompt:
        "On a bilingual café menu, you see Jugo de naranja (orange juice) and hear the Spanish j pronounced with a breathy /h/ sound. How does that differ from English j in juice?",
      choices: [
        "Spanish j sounds like English b in banana",
        "Spanish j makes a breathy /h/ sound instead of the /j/ sound in juice",
        "Spanish j sounds identical to English j in jump",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A classmate hands you three cards: mamá, sol, and ¿Niña? Which card shows features that do not exist in English, and why?",
      choices: [
        "mamá, because English never uses the letter m",
        "sol, because English has no s or l sounds",
        "¿Niña?, because it uses both the opening ¿ mark and the Spanish letter ñ",
      ],
      correct: 2,
      rubric: {
        what: "identified a Spanish sound or letter without an English match and explained how it differs from the closest English form",
        notYet:
          "Points to familiar shared letters such as m or s without distinguishing Spanish-only sounds or marks.",
        partly:
          "Points to ñ, rr, or ¿ accurately and explains how it differs from English with one guiding question.",
        yes: "Selects a Spanish-specific sound or symbol and clearly shows how it differs from the closest English form by voice, sign, or selection.",
      },
    },
  },

  "aivo.world-languages.2.teach-culture-game": {
    materials:
      "a numbered floor and tabletop Rayuela mat (uno to diez plus cielo), flat beanbag markers, a visual rule strip, and a Lotería picture board",
    stimulus:
      "Bogotá Playground Source Card — Rayuela (Hopscotch): 1. Toss a flat marker into square uno (1). 2. Skip the square holding your marker and move through the open squares to cielo (sky) at the top. 3. Turn around and pick up your marker on the way back. Adapted tabletop option: slide a token or tap each open square with your finger.",
    teach:
      "Games bring kids together across cultures, and learning a game well means you can teach a move to a classmate! Today we explore Rayuela, a classic hopscotch game played in parks across Colombia, Mexico, Spain, and beyond. Look at our Bogotá source card: first, toss your flat marker into square uno. Next, skip the square where your marker landed and step—or tap with a finger on our tabletop mat—through the open squares up to cielo (sky). On the way back, pause to pick up your marker! Teaching one clear rule card helps a friend take a smooth, fair turn.",
    guided: {
      prompt:
        "Your classmate tossed their beanbag cleanly into square uno on the Rayuela mat and asks what to do next. Looking at the rule card, which move do you show them?",
      choices: [
        "Skip square uno and land on square dos first",
        "Step right on top of the beanbag in square uno",
        "Pick up the beanbag before starting and sit down",
      ],
      correct: 0,
      hint: "Rule 2 says to skip the square that holds your marker.",
    },
    practice: {
      prompt:
        "Your friend made it all the way to cielo (sky) at the top of the Rayuela mat and turned around. What is the legal move they need to make on the way back?",
      choices: [
        "Leave the marker on the mat for the next player",
        "Pause by their marker and pick it up on the return trip",
        "Toss a second marker into cielo",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Rayuela rule-card step to the matching position in a player's turn.",
      pairs: [
        ["Step 1 (Start of turn)", "Toss the flat marker into square uno"],
        ["Step 2 (Going up)", "Skip the marked square and move to cielo"],
        ["Step 3 (Coming back)", "Pick up the marker before finishing"],
        ["Tabletop seated option", "Slide a finger or token across open squares"],
      ],
    },
    check: {
      prompt:
        "A classmate using a wheelchair or seated at a desk wants to join Rayuela with you. Using our source card, how do you show them a legal turn?",
      choices: [
        "Tell them Rayuela can only be played by hopping on one foot",
        "Ask them to watch while others take turns",
        "Set out the tabletop Rayuela board so they place a marker and move a token through open squares",
      ],
      correct: 2,
    },
    reteach:
      "Let's rehearse teaching just one move on the tabletop Rayuela mat before we teach a partner. Put the blue marker on square uno. Now use two fingers to jump right OVER square uno onto square dos! Say or point to Rule 2: 'Skip the marker square!' Now let your partner copy that exact move with their token. Showing one clear move on the rule card makes it simple for a friend to repeat.",
    transfer: {
      setting: "playing Lotería at recess",
      prompt:
        "During indoor recess, you teach a friend one rule of Lotería, a traditional Mexican picture-card game. The caller reads 'La luna!' and your friend spots the moon on their board. What move do you show them?",
      choices: [
        "Place one bean marker on the moon picture",
        "Trade boards with another player right away",
        "Clear all the beans off the board",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A classmate has never played Rayuela and asks how to start and move past square uno. Which rule-card demo teaches a legal turn they can copy?",
      choices: [
        "Toss the marker into cielo, then walk away from the mat",
        "Toss the marker into uno, skip uno as you move to cielo, and pick it up on the return",
        "Step on every square including uno, then toss the marker at the end",
      ],
      correct: 1,
      rubric: {
        what: "demonstrated a legal Rayuela or Lotería game move and matched it to the rule card so a classmate could repeat it",
        notYet:
          "Moves tokens across every square randomly without following or pointing to the documented game rule card.",
        partly:
          "Shows the marker toss accurately and points to the skip-the-marker step after checking the visual rule strip.",
        yes: "Clearly demonstrates a legal move from the cultural game source card (floor or tabletop) so a classmate can repeat the turn.",
      },
    },
  },

  "aivo.world-languages.2.holiday-symbols-identify": {
    materials:
      "three attributed holiday photo cards (Día de los Muertos, Las Posadas, Nochevieja), symbol cards, and activity strips",
    stimulus:
      "Attributed Celebration Source Cards: (1) Oaxaca, Mexico photo card — Día de los Muertos: bright orange cempasúchil (marigold) flowers and family photos arranged on an ofrenda (remembrance table) so some families remember loved ones. (2) Puebla, Mexico photo card — Las Posadas: seven-pointed star piñatas and paper farolitos (lanterns) carried during December evening songs. (3) Madrid, Spain photo card — Nochevieja (New Year's Eve): some families share twelve grapes (doce uvas) at midnight to wish for a joyful year ahead.",
    teach:
      "Communities across the Spanish-speaking world celebrate special holidays in diverse, meaningful ways. Remember, not every family celebrates the same way—so we look closely at our attributed source cards to learn what some people in each place do! On the Oaxaca, Mexico card for Día de los Muertos, bright orange cempasúchil marigolds decorate an ofrenda to honor loved ones who came before. On the Puebla, Mexico card for Las Posadas, neighbors carry glowing paper farolitos and celebrate with a star-shaped piñata. And on the Madrid, Spain card for Nochevieja, families gather with twelve grapes at midnight!",
    guided: {
      prompt:
        "Look at the Oaxaca, Mexico photo card showing bright orange marigold flowers (cempasúchil) beside framed family photos. Which holiday does this source card show?",
      choices: [
        "Nochevieja",
        "Día de los Muertos",
        "Las Posadas",
      ],
      correct: 1,
      hint: "Orange marigolds and a remembrance table appear on the Oaxaca source card.",
    },
    practice: {
      prompt:
        "You pick up the Puebla, Mexico photo card featuring a seven-pointed star piñata and glowing paper lanterns. Based on the card, what is one activity some families do for Las Posadas?",
      choices: [
        "Eat twelve grapes at the stroke of midnight",
        "Plant pumpkin seeds in a spring garden",
        "Carry glowing paper farolitos while singing evening songs",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each attributed holiday symbol from our source cards to the celebration and activity it connects with.",
      pairs: [
        ["Orange marigolds (Oaxaca card)", "Día de los Muertos — decorate an ofrenda"],
        ["Star piñata and farolitos (Puebla card)", "Las Posadas — join evening song processions"],
        ["Twelve grapes (Madrid card)", "Nochevieja — share grapes at midnight"],
      ],
    },
    check: {
      prompt:
        "Your partner shows you the Madrid, Spain source card with a little bowl of twelve grapes (doce uvas). Which holiday and activity match that card?",
      choices: [
        "Nochevieja — wishing for a happy new year at midnight",
        "Día de los Muertos — setting photos on an ofrenda",
        "Las Posadas — hanging a star piñata outdoors",
      ],
      correct: 0,
    },
    reteach:
      "Let's link one clear picture clue to one documented activity on our cards. Touch the bright orange marigold flower: that flower leads straight to Día de los Muertos in Oaxaca, where some families place photos and flowers on an ofrenda to remember loved ones. Touch the glowing paper lantern: that leads to Las Posadas in Puebla, where neighbors walk with lanterns and sing. Touch the twelve green grapes: that leads to Nochevieja in Madrid at midnight! Matching the symbol first makes the activity easy to remember.",
    transfer: {
      setting: "visiting a community museum",
      prompt:
        "At a local museum exhibit from Oaxaca, you spot a display table covered with orange cempasúchil petals, tissue-paper banners, and family portraits. Which holiday is the exhibit honoring?",
      choices: [
        "Nochevieja from Madrid",
        "Día de los Muertos",
        "A summer baseball tournament",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Lingua holds up the Puebla photo card of a seven-pointed star piñata and asks you to name the holiday and one documented activity from the card. Which answer matches?",
      choices: [
        "Nochevieja: some families place marigolds on an ofrenda",
        "Día de los Muertos: some families eat twelve grapes at midnight",
        "Las Posadas: some communities carry paper lanterns and sing evening songs",
      ],
      correct: 2,
      rubric: {
        what: "matched an attributed cultural holiday photo to its holiday name and selected a documented activity from the same source",
        notYet:
          "Mixes symbols across different holidays or selects an activity that does not appear on the attributed source card.",
        partly:
          "Identifies the holiday name from the photo clue and selects the matching activity after rereading the source card.",
        yes: "Matches the attributed photo to the holiday and accurately identifies a documented activity from the same source card.",
      },
    },
  },

  "aivo.world-languages.2.practice-polite-customs": {
    materials:
      "classroom café role-play mats, Spanish polite phrase cards (¡Buen provecho!, Con permiso, Por favor, Muchas gracias, Buenos días), and setting scene cards",
    teach:
      "Polite customs help everyone at a meal or gathering feel welcomed and respected. In many Spanish-speaking homes and cafés, guests use warm, courteous phrases at specific moments! When you join friends who are eating—or pass a table where people are having lunch—it is customary to say ¡Buen provecho! (Enjoy your meal!). When you need to squeeze past someone's chair or step away from the table, you say Con permiso (Excuse me, with permission). And when greeting an adult host in the morning, adding Buenos días, señora or señor shows extra care. You can share any of these customs with your voice, a card, a sign, or AAC.",
    guided: {
      prompt:
        "In our classroom café role-play, your friends sit down with warm plates of lunch and you walk by their table. Which polite Spanish phrase fits this moment?",
      choices: [
        "¡Buen provecho!",
        "¡Hasta luego!",
        "¿Qué tiempo hace?",
      ],
      correct: 0,
      hint: "This warm phrase wishes people an enjoyable meal.",
    },
    practice: {
      prompt:
        "You finished your snack in the role-play café and need to step past a guest's chair to throw away your napkin. Which courteous Spanish phrase should you share?",
      choices: [
        "¡Feliz día!",
        "Con permiso",
        "Hace frío",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each role-play meal or greeting moment to the courteous Spanish phrase that fits.",
      pairs: [
        ["Passing friends who are eating lunch", "¡Buen provecho!"],
        ["Stepping past someone in a tight aisle", "Con permiso"],
        ["Receiving a cup of water from a host", "Muchas gracias"],
        ["Greeting an older neighbor in the morning", "Buenos días, señora / señor"],
      ],
    },
    check: {
      prompt:
        "During the morning greeting scene, your puppet meets Señora Rivera at the classroom door. Which courteous greeting fits the modeled custom?",
      choices: [
        "Say ¡Buen provecho! and sit down",
        "Wave silently and walk behind her chair",
        "Smile, wave, and share Buenos días, señora",
      ],
      correct: 2,
    },
    reteach:
      "Let's anchor two handy table phrases to clear pictures on our café mat. Look at the plate of warm food: whenever people are starting to eat, we share ¡Buen provecho! Think 'good meal!' Now look at the picture of a child stepping carefully past a chair: whenever you pass in front of someone or leave the table, we share Con permiso! Think 'may I pass!' Holding up the card or tapping the button at the right moment shows wonderful manners.",
    transfer: {
      setting: "in the school cafeteria",
      prompt:
        "In the cafeteria, your Spanish-speaking friend opens their lunchbox right across from you. Which friendly custom phrase can you say or show on a card before you both eat?",
      choices: [
        "¡Buen provecho!",
        "Con permiso, adiós",
        "¿Cómo te llamas?",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In our two-step café scene, first the host hands you a napkin, and later you need to walk carefully past the host's chair. Which pair of courteous Spanish phrases fits in order?",
      choices: [
        "¡Buen provecho!, then Buenos días",
        "Muchas gracias, then Con permiso",
        "Con permiso, then ¡Adiós!",
      ],
      correct: 1,
      rubric: {
        what: "chose and demonstrated a fitting polite Spanish table or greeting custom at the right point in a classroom role-play",
        notYet:
          "Uses a goodbye or unrelated phrase during a meal or aisle-passing scene without checking the setting card.",
        partly:
          "Demonstrates one courteous phrase at the right moment and adjusts the second phrase after a prompt to check the scene.",
        yes: "Selects and demonstrates fitting courteous Spanish meal and greeting phrases at the right moments via voice, card, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.2.exchange-age-feelings": {
    materials:
      "fictional character role cards showing age, feeling icon, and weather window, Spanish question-and-answer strips, and an AAC board",
    teach:
      "In Grade 2, we can trade short Spanish questions and answers about age, feelings, and today's weather! To keep everyone's own feelings respected and private, we can also play using fun fictional character cards. Look at Character Leo's card: a number 7 candle, a calm smiling face, and a sunny window. To ask age, we use ¿Cuántos años tienes? and answer Tengo siete años. To ask feelings, we use ¿Cómo estás? and answer Estoy tranquilo (I am calm) or Estoy feliz (I am happy)—every feeling is okay to share! To ask about weather, we use ¿Qué tiempo hace? and answer Hace sol (It is sunny).",
    guided: {
      prompt:
        "You are playing with Character Leo's card, which shows a birthday cake with 7 candles. Your partner asks: ¿Cuántos años tienes? Which Spanish card answers for Leo?",
      choices: [
        "Hace sol.",
        "Tengo siete años.",
        "Estoy cansado.",
      ],
      correct: 1,
      hint: "Look for the answer with Tengo and the Spanish word for seven (siete).",
    },
    practice: {
      prompt:
        "Your partner holds up a weather window showing falling rain and asks: ¿Qué tiempo hace? Which Spanish answer matches the rainy window?",
      choices: [
        "Tengo ocho años.",
        "Estoy contento.",
        "Llueve.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each Spanish question strip to the kind of answer card that replies to it.",
      pairs: [
        ["¿Cuántos años tienes?", "Tengo ocho años."],
        ["¿Cómo estás?", "Estoy tranquilo."],
        ["¿Qué tiempo hace?", "Hace frío."],
      ],
    },
    check: {
      prompt:
        "You want to ask your puppet partner how they are feeling today in Spanish. Which question card starts that turn?",
      choices: [
        "¿Cómo estás?",
        "¿Qué tiempo hace?",
        "¿Cuántos años tienes?",
      ],
      correct: 0,
    },
    reteach:
      "Let's match one clue word inside each Spanish question so the three questions never mix up! Hear años (years) in ¿Cuántos años tienes? That asks for an age, like Tengo siete años. Hear estás (are you) in ¿Cómo estás? That asks about a feeling, like Estoy feliz or Estoy cansado—and remember, any real or fictional feeling is welcome! Hear tiempo (weather) in ¿Qué tiempo hace? That asks about the sky outside, like Hace sol or Llueve.",
    transfer: {
      setting: "at a morning partner check-in",
      prompt:
        "During partner check-in, your friend's fictional bear card shows a sleepy pillow face and a snowy window. You ask ¿Cómo estás? Which answer matches the bear's feeling card?",
      choices: [
        "Hace sol hoy.",
        "Estoy cansado.",
        "Tengo seis años.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a two-part partner exchange, first your partner asks ¿Qué tiempo hace? (your card shows a sunny sky), and then you ask your partner's age. Which two turns complete the exchange?",
      choices: [
        "Answer Tengo ocho años, then ask ¿Cómo estás?",
        "Answer Estoy feliz, then ask ¿Qué tiempo hace?",
        "Answer Hace sol, then ask ¿Cuántos años tienes?",
      ],
      correct: 2,
      rubric: {
        what: "took both a question turn and an answer turn in Spanish exchanges about fictional age, feelings, or weather via voice, sign, or AAC",
        notYet:
          "Replies to a weather or age question with a phrase from a different category or repeats the question instead of answering.",
        partly:
          "Completes the answer turn accurately from the character card and selects the fitting question card with one prompt.",
        yes: "Takes both question and answer turns accurately across age, feeling, and weather exchanges using voice, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.2.request-object-politely": {
    materials:
      "classroom supply basket (el lápiz, las tijeras, el pegamento, el cuaderno, el borrador, la regla) and Spanish polite request/thanks cards",
    teach:
      "Asking a partner for a classroom tool in Spanish has two polite steps: first make a clear request with por favor (please), and second say ¡Gracias! or Muchas gracias (thank you!) once they hand it to you. Listen to how smoothly it works when I need scissors: ¿Me pasas las tijeras, por favor? (Could you pass me the scissors, please?). You can also point to the tool card and tap Las tijeras, por favor on your AAC board. When my partner passes the scissors, I look at them and share ¡Muchas gracias! Naming the tool clearly and remembering thanks makes partner work shine.",
    guided: {
      prompt:
        "Your project card shows a glue stick (el pegamento) across the table near your partner. Which polite Spanish request asks for the glue stick?",
      choices: [
        "¿Me pasas el pegamento, por favor?",
        "¿Me pasas el cuaderno, por favor?",
        "¡Buen provecho, amigo!",
      ],
      correct: 0,
      hint: "Find the polite phrase that names el pegamento (the glue stick) and includes por favor.",
    },
    practice: {
      prompt:
        "Your partner hears your request for el lápiz (the pencil) and hands the pencil over to you. What is your polite second turn in Spanish?",
      choices: [
        "¿Cómo te llamas?",
        "¡Muchas gracias!",
        "Las tijeras, por favor.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each needed classroom tool to the Spanish polite request card that asks for it.",
      pairs: [
        ["Notebook", "El cuaderno, por favor."],
        ["Eraser", "El borrador, por favor."],
        ["Scissors", "Las tijeras, por favor."],
        ["Ruler", "La regla, por favor."],
      ],
    },
    check: {
      prompt:
        "You need a ruler (la regla) to draw a straight line, so you tap 'La regla' without a polite word and walk away without thanking your partner. Which two Spanish words complete the polite exchange?",
      choices: [
        "Hola and adiós",
        "Sí and no",
        "Por favor and gracias",
      ],
      correct: 2,
    },
    reteach:
      "Let's break the polite supply exchange into a simple 1-2 rhythm using two table cards. Card 1 asks: [Tool name] + por favor! Touch the pencil and try it: El lápiz, por favor. Wait while your partner hands you the pencil. Now touch Card 2 to close the loop: ¡Gracias! Asking with por favor and closing with gracias works for every tool in our supply basket, whether you speak, sign, or tap your talk board.",
    transfer: {
      setting: "at the science table",
      prompt:
        "At the science table, you want to borrow your lab partner's notebook (el cuaderno) and thank them when they pass it. Which two Spanish phrases go in order?",
      choices: [
        "El cuaderno, por favor — then ¡Gracias!",
        "¡Gracias! — then El borrador, por favor",
        "El lápiz, por favor — then Con permiso",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Your task card pictures a pink eraser (el borrador) sitting by your partner. Which two-step response asks politely for the right object and finishes courteously?",
      choices: [
        "Ask for las tijeras, por favor, then wave ¡Adiós!",
        "Ask ¿Me pasas el borrador, por favor?, then say or tap ¡Muchas gracias!",
        "Point to el pegamento, then ask ¿Cómo estás?",
      ],
      correct: 1,
      rubric: {
        what: "requested a pictured classroom object with a polite Spanish phrase and thanked the partner upon receiving it",
        notYet:
          "Reaches across for the tool without making a request, or names a different classroom object and omits thanks.",
        partly:
          "Names the pictured classroom object with por favor independently, and gives gracias after a visual reminder.",
        yes: "Uses a polite Spanish request identifying the pictured classroom object and follows with gracias via voice, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.2.choose-matching-picture": {
    materials:
      "replayable Spanish sentence audio cards and sets of three illustrated weather-and-feeling scene cards that share one detail",
    teach:
      "When we listen to a whole Spanish sentence about weather or feelings, every word matters! Sometimes two pictures share one familiar word—like both showing sunshine, or both showing a happy child—so we must listen all the way to the end of the sentence. Try this example with me: Hace viento y el niño está feliz (It is windy and the boy is happy). Picture A shows sun and a happy boy—wait, the weather does not match viento! Picture B shows wind and a tired boy—wait, the feeling does not match feliz! Picture C shows wind AND a happy boy. Listening to the whole sentence reveals the exact scene!",
    guided: {
      prompt:
        "Listen to the whole Spanish sentence: Llueve y la niña está contenta (It is raining and the girl is happy). Which scene matches both parts of the sentence?",
      choices: [
        "A sunny park where a girl looks happy",
        "A rainy sidewalk where a girl smiles under an umbrella",
        "A rainy sidewalk where a girl yawns and looks sleepy",
      ],
      correct: 1,
      hint: "Check both clues: Llueve means raining, and contenta means happy.",
    },
    practice: {
      prompt:
        "You hear the Spanish sentence: Hace frío y el perro está cansado (It is cold and the dog is tired). Choose the scene that fits the whole sentence.",
      choices: [
        "A warm sunny beach with a tired dog",
        "A snowy yard with an excited, jumping dog",
        "A snowy porch with a dog curled up yawning in a sweater",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each short spoken Spanish sentence to the scene card that fits every clue.",
      pairs: [
        ["Hace sol y estoy feliz.", "Bright sunshine and a big smile"],
        ["Está nublado y tengo sueño.", "Gray clouds and a sleepy yawn"],
        ["Hace viento y estoy sorprendido.", "Blowing leaves and wide surprised eyes"],
        ["Llueve y estoy tranquilo.", "Raindrops on a window and a calm face"],
      ],
    },
    check: {
      prompt:
        "You hear: Está nublado y el niño está tranquilo (It is cloudy and the boy is calm). Picture 1 shows clouds and a calm boy reading; Picture 2 shows clouds and a surprised boy; Picture 3 shows bright sun and a calm boy. Which picture matches?",
      choices: [
        "Picture 1 — clouds and a calm boy reading",
        "Picture 2 — clouds and a surprised boy",
        "Picture 3 — bright sun and a calm boy",
      ],
      correct: 0,
    },
    reteach:
      "Let's listen twice and use two fingers as our checklist! Finger 1 checks the sky (the weather word). Finger 2 checks the face (the feeling word). Listen: Hace sol y la niña está cansada. Finger 1: Hace sol—sunny! Cross off any rainy picture. Finger 2: cansada—tired! Look at the remaining sunny pictures and pick the tired face. Checking the sky first and the face second keeps us listening to the whole sentence.",
    transfer: {
      setting: "listening to a class weather story",
      prompt:
        "In a Spanish storybook audio clip, the narrator says: Hace calor y el gato está feliz (It is hot and the cat is happy). Which illustration belongs on this page?",
      choices: [
        "A snowy hill with a smiling cat in boots",
        "A bright hot patio with a happily purring cat in the shade",
        "A bright hot patio with a grumpy, frowning cat",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Replay this sentence: Hace viento y la abuela está contenta (It is windy and Grandma is happy). All three pictures show Grandma, so which scene matches the entire sentence?",
      choices: [
        "Grandma inside on a calm sunny afternoon looking sleepy",
        "Grandma outside in the wind looking worried about her hat",
        "Grandma outside holding her scarf in the breeze with a joyful smile",
      ],
      correct: 2,
      rubric: {
        what: "chose the scene matching a whole spoken Spanish weather-and-feeling sentence from close visual distractors",
        notYet:
          "Selects a picture after hearing only the first familiar word without checking whether the second clue also fits.",
        partly:
          "Matches both clues on simple scenes and corrects a close distractor after replaying the sentence once.",
        yes: "Listens to the full Spanish sentence and accurately selects the scene matching both weather and feeling cues amid close distractors.",
      },
    },
  },

  "aivo.world-languages.2.follow-two-step-directions": {
    materials:
      "a small storage box, a wooden block (el bloque), an index card (la tarjeta), a crayon (el crayón), a pencil (el lápiz), and Spanish position cards (encima, debajo, al lado, dentro)",
    teach:
      "Following two-step directions in Spanish is like being a careful robot who listens for Step 1 and Step 2! Today we use four helpful position words: encima de (on top of), debajo de (under), al lado de (next to), and dentro de (inside). Listen carefully to both steps: Primero pon el bloque al lado de la caja (First put the block next to the box). Después pon la tarjeta debajo de la caja (Then put the card under the box). I wait until I hear the whole direction, move the block beside the box first, and then slide the card underneath second!",
    guided: {
      prompt:
        "Lingua says: Primero pon el bloque encima de la caja (First put the block on top of the box). Después pon el lápiz al lado de la caja (Then put the pencil next to the box). Which placement follows both steps in order?",
      choices: [
        "Put the block on top of the box, then set the pencil beside the box",
        "Put the pencil on top of the box, then hide the block inside the box",
        "Put both the block and the pencil underneath the box",
      ],
      correct: 0,
      hint: "Encima de means on top of, and al lado de means next to.",
    },
    practice: {
      prompt:
        "Listen to the two steps: Primero pon la tarjeta dentro de la caja. Después pon el crayón debajo de la caja. Where do the two items end up?",
      choices: [
        "The card beside the box, and the crayon on top of the box",
        "The card inside the box, and the crayon under the box",
        "The crayon inside the box, and the card on top of the box",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Spanish position phrase to the spot where you place an object.",
      pairs: [
        ["encima de la caja", "Resting on top of the box"],
        ["debajo de la caja", "Tucked under the box"],
        ["al lado de la caja", "Sitting next to the box"],
        ["dentro de la caja", "Placed inside the box"],
      ],
    },
    check: {
      prompt:
        "Your direction says: Primero pon el lápiz al lado del libro. Después pon la tarjeta encima del libro. You put the card on the book first and forgot the pencil. What still needs to happen so the two steps match?",
      choices: [
        "Put the pencil underneath the chair",
        "Put the card inside the box instead",
        "Place the pencil next to the book first, then set the card on top of the book",
      ],
      correct: 2,
    },
    reteach:
      "Let's use our four Spanish position picture cards right beside the box so our eyes help our ears! Point to encima (arrow on top), debajo (arrow underneath), al lado (arrow beside), and dentro (arrow inside). Now listen to just Step 1: Pon el bloque dentro de la caja. Pause and place the block inside! Now listen to Step 2: Pon el crayón encima de la caja. Place the crayon on top! Moving one item at a time in order keeps every direction clear.",
    transfer: {
      setting: "organizing a desk caddy",
      prompt:
        "Your teacher gives a two-step cleanup cue in Spanish: Primero pon el crayón dentro de la caja. Después pon el cuaderno encima de la caja. Which cleanup order follows the cue?",
      choices: [
        "Drop the crayon inside the box, then lay the notebook on top of the box",
        "Lay the notebook under the box, then set the crayon beside the box",
        "Put the notebook inside the box, then hide the crayon under the desk",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Lingua reads a fresh two-step direction: Primero pon el bloque al lado de la caja. Después pon la tarjeta debajo de la caja. Which sequence of moves matches what you heard?",
      choices: [
        "Slide the card inside the box first, then stack the block on top of the box",
        "Set the block beside the box first, then tuck the card underneath the box",
        "Tuck the block underneath the box first, then set the card beside the box",
      ],
      correct: 1,
      rubric: {
        what: "followed two-step spoken Spanish classroom directions using objects and position words in the stated order",
        notYet:
          "Moves only one object or places items in spots that do not match the spoken Spanish position words.",
        partly:
          "Places both objects in the right spots after a replay, or completes one step accurately before checking the second position word.",
        yes: "Places or moves both objects accurately into the named positions in the exact spoken Spanish order.",
      },
    },
  },

  "aivo.world-languages.2.match-sentences-pictures": {
    materials:
      "a four-page Spanish mini-book with sentence strips and picture cards showing animals with competing actions or colors",
    stimulus:
      "Spanish Mini-Book Lines: Page A: 'El gato negro salta.' (The black cat jumps.) · Page B: 'El pájaro azul canta.' (The blue bird sings.) · Page C: 'La tortuga verde camina.' (The green turtle walks.) · Page D: 'El perro grande duerme.' (The big dog sleeps.)",
    teach:
      "Reading short Spanish sentences is extra fun when we look for TWO clues on every line! In our mini-book, several pages might show a dog or a cat, so finding just the animal word is not enough. Look at the printed line: El gato negro salta. Clue 1 tells us the animal and color: gato negro (black cat). Clue 2 tells us the action: salta (jumps). If one picture shows a black cat sleeping and another shows a black cat jumping, checking both written clues guides our finger straight to the right page!",
    guided: {
      prompt:
        "Read this line from our mini-book: El pájaro azul canta. Three pictures all show birds. Which picture matches both written clues?",
      choices: [
        "A red bird sitting quietly on a branch",
        "A blue bird opening its beak to sing",
        "A blue bird tucked into a nest asleep",
      ],
      correct: 1,
      hint: "Look for both azul (blue) and canta (sings) in the picture.",
    },
    practice: {
      prompt:
        "Read the printed Spanish sentence: El perro grande duerme. Which page illustration matches every clue in this sentence?",
      choices: [
        "A tiny puppy running after a ball",
        "A large dog leaping through the grass",
        "A large dog napping peacefully on a rug",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each short written Spanish sentence from our book to the exact picture it describes.",
      pairs: [
        ["El gato negro salta.", "A black cat leaping in the air"],
        ["El pájaro azul canta.", "A blue bird singing on a twig"],
        ["La tortuga verde camina.", "A green turtle stepping along a path"],
        ["El perro grande duerme.", "A big dog sleeping on a mat"],
      ],
    },
    check: {
      prompt:
        "You read the sentence: La tortuga verde camina. Two cards both show a green turtle—Card 1 shows the turtle walking across sand, and Card 2 shows the turtle tucked inside its shell asleep. Which card fits the sentence?",
      choices: [
        "Card 1 — the green turtle walking across sand",
        "Card 2 — the green turtle asleep inside its shell",
        "Neither card matches a turtle",
      ],
      correct: 0,
    },
    reteach:
      "Let's underline the two clue words in each written sentence with colored strips! Put a yellow strip under the describing word and a green strip under the action word. Look at: El gato negro salta. Yellow clue: negro (black). Green clue: salta (jumps). Now check each picture with both strips—is the cat black? Yes! Is it jumping? Yes! Checking two clues turns short Spanish sentences into clear picture stories.",
    transfer: {
      setting: "matching a story puzzle",
      prompt:
        "In a Spanish animal puzzle book, you read the printed caption: El pato amarillo nada (The yellow duck swims). Which puzzle picture goes with that sentence?",
      choices: [
        "A brown duck standing near a barn",
        "A yellow duck paddling across a pond",
        "A yellow duck sleeping in the grass",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You read two printed sentences in a row: El gato negro salta, then El perro grande duerme. Which pair of pages fits both written sentences accurately?",
      choices: [
        "A white cat jumping, then a tiny dog barking",
        "A black cat sleeping, then a big dog running",
        "A black cat leaping, then a big dog napping",
      ],
      correct: 2,
      rubric: {
        what: "matched short written Spanish sentences to the exact pictures using both noun and action or attribute clues",
        notYet:
          "Matches a sentence using only the animal noun and picks pictures with a different color or action.",
        partly:
          "Matches two of three written sentences accurately and adjusts the third when reminded to check the action or color word.",
        yes: "Uses both noun and action or attribute clues in three short written Spanish sentences to select the exact matching pictures.",
      },
    },
  },

  "aivo.world-languages.2.read-labels-captions": {
    materials:
      "illustrated Spanish classroom sign and caption cards (Abre el libro, Guarda los crayones aquí, Riega la planta, Cierra la puerta, Pon el lápiz aquí) and classroom bins",
    teach:
      "Written Spanish labels and one-line captions around a classroom tell us helpful actions to take, and the picture beside the words gives us a friendly boost! Look at the caption taped above our plant shelf with a watering-can icon: Riega la planta (Water the plant). Look at the bin sign showing crayons: Guarda los crayones aquí (Put the crayons away here). Look at the reading-corner caption with an open storybook: Abre el libro (Open the book). Putting the printed words and the picture clue together tells us right away what to pick up or where to put it.",
    guided: {
      prompt:
        "On the art shelf, a bin has a picture of crayons and the Spanish caption: Guarda los crayones aquí. What action does this caption ask you to do?",
      choices: [
        "Put the crayons away inside that bin",
        "Water the classroom plant beside the shelf",
        "Close the classroom door quietly",
      ],
      correct: 0,
      hint: "Look at the word crayones and the bin icon showing where things get stored.",
    },
    practice: {
      prompt:
        "Near the classroom plant sits a laminated card with a watering can and the caption: Riega la planta. Which action matches the caption?",
      choices: [
        "Open a storybook on the rug",
        "Give a small pour of water to the plant",
        "Stack pencils inside the art drawer",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each illustrated Spanish classroom caption to the action it guides you to do.",
      pairs: [
        ["Abre el libro.", "Open the storybook to read"],
        ["Cierra la puerta.", "Gently shut the classroom door"],
        ["Pon el lápiz aquí.", "Place the pencil in the marked cup"],
        ["Riega la planta.", "Water the potted plant"],
      ],
    },
    check: {
      prompt:
        "You see a sign beside the reading carpet showing a book opening and the caption: Abre el libro. Which move carries out that caption?",
      choices: [
        "Close the notebook and put it in your backpack",
        "Hand a crayon to a classmate",
        "Open a book to the first page",
      ],
      correct: 2,
    },
    reteach:
      "Let's read a Spanish caption like a mini map with two clues: the action word at the start and the object word right after it. Look at Cierra la puerta with a door picture. Puerta means door, and the arrow shows closing—so Cierra la puerta means close the door! Look at Pon el lápiz aquí with a pencil cup. Lápiz means pencil, and aquí means here—so set the pencil right in that cup! Pairing the printed words with the pictured setting makes every caption clear.",
    transfer: {
      setting: "helping in the school garden",
      prompt:
        "In the school garden shed, a sign beside the green watering cans reads: Deja la regadera aquí (Leave the watering can here) with an arrow pointing to a wooden hook. What should you do when finished?",
      choices: [
        "Hang or set the watering can right by that wooden hook",
        "Carry the watering can home in your backpack",
        "Pour water onto the wooden sign",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two classroom signs sit on the supply counter: Bin 1 says Pon el lápiz aquí and Bin 2 says Guarda los crayones aquí. You are holding a box of crayons. Which bin do you choose, and why?",
      choices: [
        "Bin 1, because lápiz means crayons",
        "Bin 2, because the caption names crayones and tells you to put them away there",
        "Neither bin, because both signs ask you to open a book",
      ],
      correct: 1,
      rubric: {
        what: "read a picture-supported Spanish label or one-line caption and selected or carried out the matching action",
        notYet:
          "Acts on a guess from memory without checking the printed Spanish caption or its pictured clue.",
        partly:
          "Carries out a familiar bin label independently and follows a full one-line caption with one prompt to check the first word.",
        yes: "Reads the Spanish label or one-line caption with picture support and selects or carries out the exact matching action.",
      },
    },
  },

  "aivo.world-languages.2.calendar-weather-report": {
    materials:
      "Spanish classroom calendar pocket chart (days, months, numbers), weather tiles (Hace sol, Llueve, Está nublado, Hace frío), and feeling cards",
    teach:
      "Being the Spanish morning-update helper is a wonderful classroom job! Our update has three clear pieces, just like three boxes on the board. Box 1 gives the day and date: Hoy es lunes, cuatro de mayo (Today is Monday, May 4). Box 2 tells today's weather: Hace sol (It is sunny) or Está nublado (It is cloudy). Box 3 shares a feeling phrase: Estoy listo (I am ready) or Estoy contento (I am glad)—and remember, any honest feeling you pick is welcome! You can share all three pieces with your voice, signs, phrase cards, or your AAC device.",
    guided: {
      prompt:
        "Look at today's calendar board: Tuesday (martes), May 5 (cinco de mayo), rainy sky, and a calm feeling card. Which Spanish phrase fills Box 1 for the date?",
      choices: [
        "Llueve hoy.",
        "Hoy es martes, cinco de mayo.",
        "Estoy tranquilo.",
      ],
      correct: 1,
      hint: "Box 1 shares the day of the week (martes) and the date (cinco de mayo).",
    },
    practice: {
      prompt:
        "You already shared the date: Hoy es miércoles, seis de mayo. Now you look out the window and see gray clouds covering the sky. Which Spanish phrase fills Box 2 for the weather?",
      choices: [
        "Hoy es lunes.",
        "Estoy contento.",
        "Está nublado.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each Spanish morning-update phrase into the calendar-board box where it belongs.",
      pairs: [
        ["Hoy es jueves, siete de mayo.", "Box 1 — Date"],
        ["Hace sol y calor.", "Box 2 — Weather"],
        ["Estoy listo para aprender.", "Box 3 — Feeling"],
        ["Hoy es viernes, ocho de mayo.", "Box 1 — Date"],
      ],
    },
    check: {
      prompt:
        "Your partner gave the date (Hoy es lunes, cuatro de mayo) and the weather (Hace frío). Which third piece completes the three-part morning update?",
      choices: [
        "A feeling phrase such as Estoy tranquilo or Estoy feliz",
        "Repeating Hoy es lunes a second time",
        "Reading the names of all twelve months",
      ],
      correct: 0,
    },
    reteach:
      "Let's touch our three big pockets on the calendar chart as we build the report step by step. Pocket 1 has a calendar icon: tap Hoy es lunes, cuatro de mayo. Pocket 2 has a window icon: look outside and tap Hace sol or Llueve. Pocket 3 has a heart-and-face icon: tap how you feel today, like Estoy tranquilo or Estoy cansado—every feeling is respected here! Three pockets, three short phrases, and your morning update is complete.",
    transfer: {
      setting: "posting a class hallway board",
      prompt:
        "Your class updates the Spanish welcome sign outside the door on a sunny Friday, May 8, and picks Estoy contento for the class mascot. Which set of three cards belongs on the board?",
      choices: [
        "Hoy es lunes, uno de mayo · Llueve · Con permiso",
        "Hoy es viernes, ocho de mayo · Hace sol · Estoy contento",
        "Hace frío · Hace sol · Está nublado",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "The calendar shows Thursday, May 7 (jueves, siete de mayo), raindrops tap the glass, and your helper card shows calm (tranquilo). Which complete three-part Spanish update matches?",
      choices: [
        "Hoy es lunes, siete de mayo. Hace sol. Me llamo Leo.",
        "Llueve. Estoy cansado. ¡Buenas noches!",
        "Hoy es jueves, siete de mayo. Llueve. Estoy tranquilo.",
      ],
      correct: 2,
      rubric: {
        what: "shared today's Spanish date, current weather, and a matching feeling phrase during calendar time via voice, sign, or AAC",
        notYet:
          "Shares only one part of the update or selects a date or weather phrase that does not match the calendar and window.",
        partly:
          "Gives two of the three morning-update parts accurately and completes the third with a pocket-chart cue.",
        yes: "Accurately shares the date, weather, and a matching feeling phrase in Spanish using voice, cards, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.2.present-family-drawing": {
    materials:
      "drawing paper, crayons, a fictional household poster (Abuela Rosa, Hermano Leo, Perro Coco, Gata Luna), and Spanish family phrase strips",
    teach:
      "Every family and household is unique, and in Spanish we can share a drawing of our real family, people who care for us, pets, or even a fun fictional household! Look at our sample poster of a cozy home. When I point to Grandmother Rosa, I share a memorized phrase: Ella es mi abuela (She is my grandmother). When I point to Brother Leo, I say or tap: Él es mi hermano (He is my brother). When I point to the spotted pup, I share: Este es mi perro Coco (This is my dog Coco). Pointing clearly to each figure as we pair it with its Spanish phrase helps our audience follow along.",
    guided: {
      prompt:
        "You point to the grandmother smiling on the sample household poster. Which Spanish phrase strip introduces her?",
      choices: [
        "Ella es mi abuela.",
        "Este es mi perro.",
        "Él es mi papá.",
      ],
      correct: 0,
      hint: "Abuela is the Spanish word for grandmother, and Ella means she.",
    },
    practice: {
      prompt:
        "Next, you point to the fluffy gray cat named Luna curled on the rug in the drawing. Which Spanish phrase introduces the cat?",
      choices: [
        "Él es mi hermano.",
        "Esta es mi gata Luna.",
        "Ella es mi mamá.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each figure in the fictional household drawing to the Spanish phrase that introduces them.",
      pairs: [
        ["Grandmother Rosa", "Ella es mi abuela Rosa."],
        ["Brother Leo", "Él es mi hermano Leo."],
        ["Dog Coco", "Este es mi perro Coco."],
        ["Mom Elena", "Ella es mi mamá Elena."],
      ],
    },
    check: {
      prompt:
        "A classmate draws a fictional space household with a friendly brother robot named Max and wants to introduce Max in Spanish. Which phrase fits?",
      choices: [
        "Esta es mi abuela Max.",
        "Hace viento hoy.",
        "Él es mi hermano Max.",
      ],
      correct: 2,
    },
    reteach:
      "Let's practice presenting just two figures from the household poster using a steady point-and-share routine. Put your finger on Abuela Rosa first, then say, sign, or tap: Ella es mi abuela. Now slide your finger over to the spotted dog Coco and say, sign, or tap: Este es mi perro Coco. Remember, you can always draw a real household, a favorite pet, or an invented story family—the key is pairing each figure with its matching Spanish phrase!",
    transfer: {
      setting: "sharing a storybook family page",
      prompt:
        "In a Spanish picture book, you point to a dad cooking soup and a small brown puppy sitting near his feet. Which pair of Spanish phrases describes those two figures?",
      choices: [
        "Él es mi papá, and Este es mi perro.",
        "Ella es mi gata, and Ella es mi abuela.",
        "Este es mi cuaderno, and Esta es mi silla.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You hold up your drawing showing Mom Elena on the left and Pet Cat Luna on the right. Which pair of Spanish phrases accurately introduces both figures as you point to each?",
      choices: [
        "Él es mi hermano Elena, then Este es mi perro Luna.",
        "Ella es mi mamá Elena, then Esta es mi gata Luna.",
        "Me llamo Elena, then Tengo siete años.",
      ],
      correct: 1,
      rubric: {
        what: "pointed to at least two figures in a real or fictional household drawing and paired each with a matching Spanish phrase",
        notYet:
          "Points to figures without pairing a Spanish phrase, or uses the same unrelated word for every member of the drawing.",
        partly:
          "Pairs one figure with an accurate Spanish phrase independently and adds the second phrase after checking the phrase strip.",
        yes: "Points clearly to at least two figures in a real or fictional household picture and gives an accurate Spanish phrase for each via voice, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.2.all-about-me-frame": {
    materials:
      "laminated Sobre mí profile mats, word tiles for names, Spanish numbers (siete, ocho, nueve), Spanish colors (verde, morado, amarillo, azul, rojo), and dry-erase markers",
    stimulus:
      "Sobre mí (All About Me) Frame: Line 1: 'Me llamo _______.' (My name is ___.) · Line 2: 'Tengo _______ años.' (I am ___ years old.) · Line 3: 'Mi color favorito es _______.' (My favorite color is ___.)",
    teach:
      "Creating a Sobre mí (All About Me) page in Spanish lets us share three neat details—either our own or a fun fictional character's! Look at the three lines on our laminated frame. Line 1 says Me llamo ___ — that blank is for a name, like Sofía. Line 2 says Tengo ___ años — that blank is for a Spanish number word showing age, like ocho (eight). Line 3 says Mi color favorito es ___ — that blank is for a Spanish color word, like morado (purple). Checking each sentence starter ensures every word tile lands in the right field!",
    guided: {
      prompt:
        "You are filling in Line 2 of a fictional profile for an 8-year-old character: Tengo _______ años. Which Spanish word tile belongs in that blank?",
      choices: [
        "verde",
        "ocho",
        "Sofía",
      ],
      correct: 1,
      hint: "Look for the Spanish number word for eight to go between Tengo and años.",
    },
    practice: {
      prompt:
        "On Line 3, the profile reads: Mi color favorito es _______. Which Spanish word tile fits this field?",
      choices: [
        "siete",
        "Mateo",
        "morado",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each Spanish profile word tile to the Sobre mí line where it belongs.",
      pairs: [
        ["Diego", "Line 1: Me llamo ___."],
        ["siete", "Line 2: Tengo ___ años."],
        ["amarillo", "Line 3: Mi color favorito es ___."],
        ["nueve", "Line 2: Tengo ___ años."],
      ],
    },
    check: {
      prompt:
        "Check this draft profile: 'Me llamo azul. Tengo Mateo años. Mi color favorito es siete.' What happened to the three words?",
      choices: [
        "The name, age, and color were placed into the wrong fields and need to be swapped",
        "All three words are already in their matching blanks",
        "Every blank should be filled with the word siete",
      ],
      correct: 0,
    },
    reteach:
      "Let's color-code the three lines on our Sobre mí frame so each detail has a clear home! Line 1 has a name-tag icon (Me llamo ___): place a name like Elena here. Line 2 has a birthday-candle icon (Tengo ___ años): place a Spanish number like siete or ocho here. Line 3 has a paint-splash icon (Mi color favorito es ___): place a Spanish color like verde or azul here. Whether you write, type, or move tiles, matching the icon to the word type makes all three lines click.",
    transfer: {
      setting: "making a pen-pal card",
      prompt:
        "You build a fictional profile card for a friendly puppet named Paco who is 7 years old and loves green. Which tile belongs on Line 1, Me llamo _______?",
      choices: [
        "verde",
        "Paco",
        "siete",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Complete all three fields for fictional character Maya, age 8, whose favorite color is blue. Which completed Spanish profile places every detail in the right field?",
      choices: [
        "Me llamo ocho. Tengo azul años. Mi color favorito es Maya.",
        "Me llamo azul. Tengo Maya años. Mi color favorito es ocho.",
        "Me llamo Maya. Tengo ocho años. Mi color favorito es azul.",
      ],
      correct: 2,
      rubric: {
        what: "completed a Spanish three-detail profile frame with a real or fictional name, age, and favorite color in the matching fields",
        notYet:
          "Places names, numbers, and colors in mismatched blanks or leaves more than one profile field empty.",
        partly:
          "Fills two of three fields accurately and corrects the remaining field after checking the sentence starter icon.",
        yes: "Writes, types, or assembles a real or fictional name, Spanish age word, and Spanish color word in all three matching fields.",
      },
    },
  },

  "aivo.world-languages.2.caption-own-drawings": {
    materials:
      "blank caption-frame drawing pages, Spanish phrase-builder letter and word tiles, and a desktop personal picture dictionary",
    teach:
      "Adding a Spanish caption turns your own drawing into a real mini-book page! Look at this sketch of a bright yellow sun shining over a park. From the Spanish words I already know, I can write, type, or build with tiles: El sol amarillo (The yellow sun). Look at another drawing of two red flowers: Dos flores rojas! You can work at your own pace, sound out familiar Spanish words you remember, or check your personal picture dictionary if you want a quick hint on spelling. Make sure your Spanish caption truly matches what you drew!",
    guided: {
      prompt:
        "You drew a picture of a blue house with a cozy chimney. Which memorized Spanish caption matches your drawing?",
      choices: [
        "La casa azul",
        "El perro negro",
        "Dos manzanas rojas",
      ],
      correct: 0,
      hint: "Casa means house and azul means blue.",
    },
    practice: {
      prompt:
        "Your classmate drew a cat curled up asleep on a pillow and wants to write a Spanish caption underneath. Which short phrase fits the drawing?",
      choices: [
        "El sol amarillo",
        "Mi gato duerme",
        "Tres lápices verdes",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each student drawing idea to a meaningful Spanish caption built from familiar words.",
      pairs: [
        ["A bright yellow sun", "El sol amarillo"],
        ["Two red flowers in a pot", "Dos flores rojas"],
        ["A child happily painting", "Me gusta pintar"],
        ["A small blue house", "La casa azul"],
      ],
    },
    check: {
      prompt:
        "You drew three green frogs hopping near a pond, and you are choosing tiles for your caption. Why is 'Tres ranas verdes' a stronger caption than 'Mi mamá'?",
      choices: [
        "Because captions can never use family words",
        "Because green is the only color allowed in Spanish",
        "Because Tres ranas verdes accurately describes the frogs in your drawing",
      ],
      correct: 2,
    },
    reteach:
      "Let's build a caption in two tiny steps using word tiles so it feels calm and doable! Step 1: pick the main thing in your drawing—for example, el sol (the sun) or mi gato (my cat). Step 2: add one color or action word you know—like amarillo (yellow) or duerme (sleeps). Read your caption back while looking at your picture: El sol amarillo! You can write it with pencil, type it, or slide tiles together at your own comfortable pace.",
    transfer: {
      setting: "making a hallway art gallery",
      prompt:
        "For the hallway art gallery, you painted yourself listening to music with headphones and want to add a Spanish caption sharing what you like. Which phrase fits your painting?",
      choices: [
        "Me gusta la música",
        "Hace frío afuera",
        "La silla es roja",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You finished two drawings: Drawing 1 shows a yellow sun, and Drawing 2 shows a blue house. Which pair of Spanish captions accurately labels both of your drawings?",
      choices: [
        "Dos flores rojas, then Mi gato duerme",
        "El sol amarillo, then La casa azul",
        "La casa azul, then Tres perros grandes",
      ],
      correct: 1,
      rubric: {
        what: "wrote, typed, or assembled meaningful Spanish captions for two drawings from familiar words at the learner's own pace",
        notYet:
          "Copies unrelated words beneath drawings or leaves captions disconnected from what the pictures show.",
        partly:
          "Creates a fitting Spanish caption for one drawing independently and builds the second with a word-bank cue.",
        yes: "Produces meaningful, readable Spanish captions matching both drawings from memory or a personal strategy via writing, keyboard, or tiles.",
      },
    },
  },

  "aivo.world-languages.2.copy-words-model": {
    materials:
      "wide-ruled copying strips, Spanish model word cards (el sol, la luna, buenos días, mi mamá, niña), spacer sticks, and letter tiles",
    teach:
      "When we copy a Spanish word or two-word phrase from a model, keeping letter shapes clear and leaving a steady finger-space between words helps every reader understand our writing! Look at our model card: el sol (the sun). First I copy el neatly on the baseline. Next I lay down my wooden spacer stick so there is one clear space—not crammed together like elsol! Then I copy sol. And if a model word has a special mark—like the tilde in niña or the accent in mamá—we copy that mark too so every part stays recognizable.",
    guided: {
      prompt:
        "Look closely at the model card: la luna (the moon). Which copied version keeps both letter shapes and word spacing easy to read?",
      choices: [
        "laluna",
        "la luna",
        "la lu na",
      ],
      correct: 1,
      hint: "Keep the letters of each word together, with one clear space between la and luna.",
    },
    practice: {
      prompt:
        "You are copying the Spanish greeting model: buenos días. Which copied version preserves all letters, the accent mark, and the space between words?",
      choices: [
        "buenosdías",
        "buen os dias",
        "buenos días",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each copying sample to whether it matches the Spanish model clearly or needs a spacing or mark fix.",
      pairs: [
        ["el sol (from model: el sol)", "Clear letter shape and word spacing"],
        ["elsol (from model: el sol)", "Needs a space between the two words"],
        ["mi mamá (from model: mi mamá)", "Clear letter shape and word spacing"],
        ["nina (from model: niña)", "Needs the wavy tilde on ñ"],
      ],
    },
    check: {
      prompt:
        "Look at the model card 'mi mamá' and a student's copy 'mimamá'. What simple tool or step fixes this copy?",
      choices: [
        "Add one finger-space between mi and mamá",
        "Remove the accent mark above the final a",
        "Leave out the letter i in mi",
      ],
      correct: 0,
    },
    reteach:
      "Let's use our wooden spacer stick and a check-as-you-go habit! Put the model card 'el sol' right above your strip. Copy or place tiles for e-l. Now lay the spacer stick right after the l—that saves a tidy gap! Next copy or place s-o-l after the stick. Lift the stick away and admire 'el sol'! Whether you use a pencil, a keyboard spacebar, or letter tiles, leaving one space between words and keeping every mark intact makes your Spanish shine.",
    transfer: {
      setting: "typing a class book title",
      prompt:
        "On a classroom tablet, you are typing the Spanish book title from a model card: la niña. Which key helps you keep 'la' and 'niña' cleanly separated like the model?",
      choices: [
        "Press the backspace key between the words",
        "Tap the spacebar once between la and niña",
        "Type all six letters without tapping spacebar",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Your two model cards say 'el sol' and 'mi mamá'. Which pair of copies preserves every letter, accent mark, and word space accurately?",
      choices: [
        "elsol and mimama",
        "e l s o l and mi mama",
        "el sol and mi mamá",
      ],
      correct: 2,
      rubric: {
        what: "copied, typed, or assembled two Spanish words or phrases from a model while preserving letter form, marks, and readable spacing",
        notYet:
          "Runs separate words together, breaks letters inside a single word apart, or omits modeled letters and marks.",
        partly:
          "Copies both models with recognizable letter shapes and fixes one spacing or accent-mark detail after checking the model.",
        yes: "Accurately copies, types, or assembles both modeled Spanish words with clear component shapes, special marks, and readable spacing.",
      },
    },
  },

  "aivo.world-languages.2.identify-special-marks": {
    materials:
      "a magnifying-glass pointer, minimal-pair Spanish mark cards (papa / papá, mono / moño, si / sí, ¿Listo? / ¡Listo!), and highlighter strips",
    teach:
      "In Spanish, tiny marks carry big power—one little accent or wavy tilde can change how a word sounds and even what it means! Use our magnifying glass to look at two twin words: papa (no accent mark) means potato, with the strong beat on the first part (PA-pa). Now add a tiny slanted accent mark to the final a: papá means dad, and the strong beat jumps to the end (pa-PÁ)! Look at another pair: mono (with plain n) means monkey, while moño (with the wavy tilde on ñ) means a ribbon bow! Even tiny marks like ¿ and ¡ tell us whether a line is a question or an exciting cheer.",
    guided: {
      prompt:
        "Compare papa (potato) and papá (dad). What changes when the slanted accent mark (´) is placed over the final a in papá?",
      choices: [
        "Both the stressed syllable and the meaning change from potato to dad",
        "The word stays potato and nothing changes at all",
        "The first letter p becomes silent",
      ],
      correct: 0,
      hint: "Say PA-pa (potato) and pa-PÁ (dad) aloud—listen to where the strong beat lands and think of the two pictures.",
    },
    practice: {
      prompt:
        "Look closely at mono (monkey) and moño (ribbon bow). What changes when the wavy tilde (~) sits on top of the n in moño?",
      choices: [
        "The word becomes a number word",
        "The /n/ sound changes to /ny/ and the meaning changes from monkey to ribbon bow",
        "The letter o at the end disappears",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Spanish special mark to what it changes in our example word pairs.",
      pairs: [
        ["Accent mark in papá (vs papa)", "Moves the strong beat to the end and means dad"],
        ["Wavy tilde in moño (vs mono)", "Changes /n/ to /ny/ and means ribbon bow"],
        ["Accent mark in sí (vs si)", "Changes the meaning from 'if' to 'yes'"],
        ["Opening ¿ in ¿Listo? (vs ¡Listo!)", "Signals right at the start that it is a question"],
      ],
    },
    check: {
      prompt:
        "A partner wants to write the Spanish word for 'yes' on a card, and they compare si (meaning 'if') with sí (meaning 'yes'). Which card should they choose?",
      choices: [
        "si without an accent mark",
        "sol with an l at the end",
        "sí with the slanted accent mark over the i",
      ],
      correct: 2,
    },
    reteach:
      "Let's zoom in with our magnifying glass on just two picture pairs! Pair 1: hold up a potato card labeled papa and a dad card labeled papá. Slide a yellow highlighter strip over the tiny accent mark on papá—that little slanted mark turns potato into dad and lifts our voice at the end: pa-PÁ! Pair 2: hold up a monkey card labeled mono and a bow card labeled moño. Slide the strip over the wavy tilde on ñ—that wave changes /n/ to /ny/ and turns monkey into bow! Small marks make a big difference.",
    transfer: {
      setting: "reading a partner's note",
      prompt:
        "Your friend passes you a short Spanish note that reads: ¿Listo? with an upside-down question mark at the front. What do the question marks tell you about how to read the note?",
      choices: [
        "Your friend is asking a question—'Ready?'—and waiting for your answer",
        "Your friend is telling you the word for potato",
        "Your friend is whispering goodbye",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You see two Spanish cards side by side: el (the) and él (he), plus papa (potato) and papá (dad). Which explanation tells what the accent mark does in these pairs?",
      choices: [
        "The accent mark is only for decoration and keeps the same meaning",
        "The accent mark distinguishes different meanings and shows where the strong beat falls in papá",
        "The accent mark tells readers to skip the accented vowel",
      ],
      correct: 1,
      rubric: {
        what: "pointed to a taught Spanish accent, tilde, or opening mark in minimal pairs and identified what changes when it is present",
        notYet:
          "Treats marked and unmarked Spanish words as identical or cannot point out the special mark on the card.",
        partly:
          "Points to the accent or tilde mark accurately and states what changes in sound or meaning after hearing the pair read aloud.",
        yes: "Points to the taught Spanish mark in minimally differing examples and accurately selects what changes in sound or meaning when it is present.",
      },
    },
  },
};
