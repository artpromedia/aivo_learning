/**
 * K lesson sources — writing (k12w1-writing-k-8, Sage).
 * Authored per skill against the catalogue evidence statements; see README.md.
 */
export const lessons = {
  "aivo.writing.k.copy-letters-top-down": {
    materials: "a letter model card for T, L and b, a whiteboard marker and a wipe-off board",
    teach:
      "We are making name tags for the coat hooks, so our letters need to look like the letter cards. Look at this card: it shows the letter T. To copy it, I find the top of the letter first. My marker starts at the top and pulls straight down to make the tall line. Then I go back to the top and draw the short line across. Top, then down. When I look at my T next to the card, a grown-up can tell it is a T, and that is how I know my copy is good.",
    guided: {
      prompt: "Here is the card for the letter L. I am about to copy it. Where should my marker start to make the tall line?",
      choices: ["At the bottom, pushing up", "At the top, pulling down", "In the middle of the line"],
      correct: 1,
      hint: "Put your finger on the very top of the L on the card. That is where the marker begins.",
    },
    practice: {
      prompt: "Three friends copied the letter card for lowercase b. Which copy looks most like the card, so a grown-up could name it?",
      choices: ["A tall line with a round belly at the bottom on the right side", "A round circle with no tall line", "A tall line with a belly up at the top"],
      correct: 0,
    },
    sort: {
      prompt: "Match each letter card to the way we start copying its first line.",
      pairs: [
        ["Tall letter T", "Start at the top and pull down"],
        ["Tall letter L", "Start at the top and pull down"],
        ["Round letter c", "Start near the top and curve around"],
      ],
    },
    check: {
      prompt: "A friend copied the letter T but started the tall line at the bottom and pushed up, so it wobbled. What is the fix for the next try?",
      choices: ["Press harder with the marker", "Start the line at the top and pull it down", "Make the line much longer"],
      correct: 1,
    },
    reteach:
      "Let's copy with our finger before we copy with the marker. Put the T card flat on the table. Put your pointer finger on the very top of the tall line and slide it down to the bottom, saying top, down. Do it twice more. Now slide across the top line from left to right, saying across. Pick up the marker and do the same slow moves on the board right under the card: top, down, across. Look at the card, look at your letter. Now you trace that tall L line with your finger, starting at the top.",
    transfer: {
      setting: "on the tablet",
      prompt: "On the tablet, the letter card for E glows and asks you to trace it with the stylus. Which first move follows the stroke path the way we learned?",
      choices: ["Put the stylus at the top of the tall line and pull down", "Draw the three short lines first from the bottom one up", "Scribble over the whole letter at once"],
      correct: 0,
    },
    show: {
      prompt: "Pick one letter card from the name-tag pile and copy it on your board. Which copy would make a grown-up say the letter's name right away?",
      choices: ["A letter started at the top with lines in the same places as the card", "A letter with extra lines the card does not have", "A letter drawn upside down from the card"],
      correct: 0,
      rubric: {
        what: "copied a modelled letter closely enough to be named by an adult, starting strokes at the top (or traced the stroke path of a selected matching letter form)",
        notYet: "Marks are made near the card but the shape cannot be named, and strokes begin wherever the marker lands.",
        partly: "The letter can be named, and the top start happens after the adult touches the top of the card.",
        yes: "The copied letter is named at a glance and most strokes start at the top without any reminder.",
      },
    },
  },
  "aivo.writing.k.print-first-name": {
    materials: "the child's finished painting, a pencil, letter tiles and a name strip kept face down",
    teach:
      "Your painting is going on the art wall, and every painting needs the artist's name on it so everyone knows who made it. A first name starts with one big capital letter, and the rest of the letters are small lowercase letters. Listen: Maya. Big M, then small a, small y, small a. The letters go in order from left to right, with no gaps and no extra letters. When I am done, a grown-up can read it and say Maya. If the pencil is tricky today, I can line up the letter tiles in order first and then trace each tile.",
    guided: {
      prompt: "A friend named Leo is writing his name on his painting. He has written the capital L. Which letter comes next?",
      choices: ["A small e", "A capital O", "A small L again"],
      correct: 0,
      hint: "Say Leo slowly. What sound comes right after the L?",
    },
    practice: {
      prompt: "Here are three ways the name Sam was written on paintings. Which one is written the way a name should be?",
      choices: ["All three letters big: capital S, capital A, capital M", "Capital S, then small a, small m", "Small s, small a, small m, no capital"],
      correct: 1,
    },
    sort: {
      prompt: "Match each part of a written name to what it should look like.",
      pairs: [
        ["The very first letter", "A capital letter"],
        ["The letters after the first", "Small lowercase letters"],
        ["The order of the letters", "Left to right, the way we say the name"],
      ],
    },
    check: {
      prompt: "Your friend Ava wrote her name on her painting, but the letters are mixed up and the grown-up cannot read it. What should Ava do?",
      choices: ["Write the letters in the order she says them, capital A first", "Make every letter a capital", "Add more letters so it looks longer"],
      correct: 0,
    },
    reteach:
      "Let's build your name before we write it. Turn the name strip over and look at it together. Find the first letter: it is the big one. Find that letter tile and put it down on the left. Now the next letter on the strip, small, find the tile and set it right beside the first one. Keep going until the tiles match the strip. Say your name as you touch each tile. Turn the strip back over and trace along your tiles with your finger, left to right. Now you pick the very first tile for your name on your own.",
    transfer: {
      setting: "at the sign-in table",
      prompt: "At the sign-in table there is no name strip to look at, and you write your name on the morning list. Which writing shows your name the right way?",
      choices: ["Your capital first letter, then your small letters in order", "Your name with a capital at the start and at the end", "Only your first letter, very big"],
      correct: 0,
    },
    show: {
      prompt: "Write your first name on the corner of your painting without looking at your strip. Which one shows a name that is ready for the art wall?",
      choices: ["A name with two capitals in the middle", "A name a grown-up can read, with one capital at the start and small letters after", "A row of the same letter over and over"],
      correct: 1,
      rubric: {
        what: "printed their first name readably without a model, capital first letter and lowercase after (or built it in order with tiles and then traced it)",
        notYet: "Writes some of the letters of the name, not in order or not readable, or needs the strip in view for every letter.",
        partly: "Writes the name readably after a peek at the strip, or writes it with lowercase and capital letters mixed.",
        yes: "Writes the whole name readably with no model, one capital at the start and small letters after.",
      },
    },
  },
  "aivo.writing.k.three-finger-grip": {
    materials: "a fat crayon, a sheet of drawing paper and a pencil grip aid",
    teach:
      "We are drawing a rainbow, and a good crayon hold makes the arches smooth. Watch my hand. My thumb and my pointer finger pinch the crayon near the tip, and my middle finger rests underneath like a little shelf. That is three fingers holding, and the other two fingers curl in to rest. My other hand is my helping hand: it lies flat on the paper to hold it still so the paper does not slide while I draw. Pinch with three, helping hand flat, and then I draw a big curved arch.",
    guided: {
      prompt: "Look at these three pictures of a hand holding a crayon. Which hand uses the three-finger pinch we practised?",
      choices: ["The whole fist wrapped tightly around the crayon", "Thumb and pointer pinching with the middle finger underneath", "The crayon held between two fingers like a straw"],
      correct: 1,
      hint: "Count the fingers touching the crayon. We want three.",
    },
    practice: {
      prompt: "A friend is drawing the red arch and the paper keeps sliding around the table. What is the other hand supposed to be doing?",
      choices: ["Holding another crayon", "Resting flat on the paper to keep it still", "Resting in the lap"],
      correct: 1,
    },
    sort: {
      prompt: "Match each part of the hand to its job while we draw the rainbow.",
      pairs: [
        ["Thumb and pointer finger", "Pinch the crayon"],
        ["Middle finger", "Rests under the crayon like a shelf"],
        ["Helping hand", "Holds the paper still"],
        ["Ring finger and little finger", "Curl in and rest"],
      ],
    },
    check: {
      prompt: "You are halfway through the yellow arch and you notice your fingers have slid down into a fist. What do you do?",
      choices: ["Keep drawing with the fist", "Stop, pinch the crayon again with three fingers, then keep drawing", "Switch to drawing with your helping hand"],
      correct: 1,
    },
    reteach:
      "Let's make the grip with our fingers first and the crayon second. Hold your drawing hand up and make a duck beak with your thumb and pointer finger. Open the beak, close the beak. Now slide the crayon into the beak so the tip pokes out near your fingers. Let your middle finger come up underneath to hold the crayon from below. If it keeps slipping, we slide on the grip aid so your fingers have a soft place to sit. Put your other hand flat on the paper like a pancake. Now you make a short line while the pancake hand stays still.",
    transfer: {
      setting: "at the tablet stand",
      prompt: "At the tablet stand you are drawing a rainbow with a stylus instead of a crayon. Which hold keeps your lines steady on the screen?",
      choices: ["Three fingers pinching the stylus with the other hand steadying the tablet", "The stylus gripped in a fist with the tablet wobbling", "The stylus held at the very top end with no helping hand"],
      correct: 0,
    },
    show: {
      prompt: "Draw the whole rainbow with your crayon while I watch your hands. Which picture shows the way your hands should work the whole time?",
      choices: ["Crayon in a fist, paper sliding", "Three-finger pinch on the crayon, helping hand flat on the paper", "Crayon pinched, helping hand waving in the air"],
      correct: 1,
      rubric: {
        what: "held the crayon with a tripod grip (or adapted grip aid) and steadied the paper with the helping hand while making marks",
        notYet: "Holds the crayon in a fist or with a loose grip that changes with every stroke, and the paper moves freely.",
        partly: "Starts with a three-finger pinch and keeps it after a reminder, or forgets the helping hand until the paper slides.",
        yes: "Keeps a three-finger pinch (or grip aid hold) for the whole drawing and keeps the paper still without a reminder.",
      },
    },
  },
  "aivo.writing.k.type-own-name": {
    materials: "a keyboard or letter board, a screen and the child's name card",
    teach:
      "Today we type our names on the class birthday chart. A keyboard has every letter, but they are all mixed up, so I find them one at a time. Here is my name card: Noah. I say the first letter, N, and I look along the keys until I spot the N. I press it once and look up: an N appears on the screen. Then I find the o and press it, then the a, then the h. After each press I check the screen. When I am done, I hold my card next to the screen and look: same letters, same order, so it matches.",
    guided: {
      prompt: "Mia is typing her name for the chart. She has pressed M and i, and the screen shows Mi. Which key should she press next?",
      choices: ["The letter a", "The letter m again", "The space bar"],
      correct: 0,
      hint: "Look at Mia's name card. Which letter comes right after the i?",
    },
    practice: {
      prompt: "Eli typed his name and the screen shows E, l, i. He holds his name card next to the screen. Does it match?",
      choices: ["No, a letter is missing", "No, the letters are in the wrong order", "Yes, same letters in the same order"],
      correct: 2,
    },
    sort: {
      prompt: "Match each step of typing your name to what you do.",
      pairs: [
        ["Find the first letter", "Look along the keys for the letter on the card"],
        ["Press the key", "Press it once, then look at the screen"],
        ["Finish the name", "Hold the card next to the screen and compare"],
      ],
    },
    check: {
      prompt: "Zoe typed her name, but the screen shows Zeo. She looks at her name card. What does she notice?",
      choices: ["The letters are all there but two are in the wrong order", "The name is longer than her card", "It matches her card exactly"],
      correct: 0,
    },
    reteach:
      "Let's type one letter at a time with the card right under the keyboard. Put your finger on the first letter of your name card. Say it. Now we hunt for that letter on the keys together; I will cover the rows you do not need so there is less to look at. Found it? Press it once. Look up at the screen and see it appear. Move your finger to the next letter on the card and we hunt again. When all the letters are pressed, we slide the card up next to the screen and touch each letter in both places. Now you hunt for your second letter.",
    transfer: {
      setting: "on the letter board",
      prompt: "On the big letter board, the letters are in alphabet order instead of keyboard order. You want to pick the letters of your name. How do you start?",
      choices: ["Pick any letter you like first", "Find the first letter of your name card and tap it, then check the screen", "Tap every letter in the row"],
      correct: 1,
    },
    show: {
      prompt: "Type your own name on the birthday chart and then look at the screen with your card. Which picture shows that you finished the job well?",
      choices: ["Your letters on the screen in the same order as your card", "Some of your letters and some extra letters", "Your first letter pressed many times"],
      correct: 0,
      rubric: {
        what: "found and pressed the letters of their first name in order and checked the screen against their name",
        notYet: "Presses keys without looking for the letters on the card, and does not look at the screen afterward.",
        partly: "Finds and presses most letters in order with the adult pointing to the next letter on the card, then checks the screen when asked.",
        yes: "Finds every letter in order on their own, looks at the screen after each press, and says whether it matches the card.",
      },
    },
  },
  "ccss.writing.k.l.1": {
    materials: "a farm picture with cows, a hen, a barn and a tractor, and sentence-choice audio cards",
    teach:
      "When we tell about a picture, our words have to fit together so they sound right. Look at this farm picture. There is one hen, but there are three cows, so I say cows with an s on the end. I can say where things are with little words: the hen is on the fence, the tractor is behind the barn. I can ask with a question word: who is driving the tractor? When I tell a whole sentence, I listen to it: the cows eat grass sounds right. The cows eats grass does not. I pick the one that sounds right.",
    guided: {
      prompt: "Listen to two ways to tell about the farm picture. The cows eat grass. The cows eats grass. Which one sounds right?",
      choices: ["The cows eats grass", "The cows eat grass", "Both sound the same"],
      correct: 1,
      hint: "Say both out loud slowly. Which one sounds like the way we talk about more than one cow?",
    },
    practice: {
      prompt: "In the farm picture the hen is sitting on top of the fence. Listen to three sentences about the hen. Which one tells where she is the right way?",
      choices: ["The hen is on the fence", "The hen is under the fence", "The hen is in the fence"],
      correct: 0,
    },
    sort: {
      prompt: "Match each thing in the farm picture to the sentence that tells about it the right way.",
      pairs: [
        ["Three cows", "The cows are eating"],
        ["One hen", "The hen is sitting"],
        ["Tractor behind the barn", "The tractor is behind the barn"],
      ],
    },
    check: {
      prompt: "You want to ask about the person on the tractor in the picture. Listen to three ways to ask. Which one is a complete question that sounds right?",
      choices: ["Who is driving the tractor?", "Driving tractor who?", "Where is driving the tractor?"],
      correct: 0,
    },
    reteach:
      "Let's say the sentences with the picture right in front of us and our fingers on the animals. Touch the cows. Count them: one, two, three. More than one, so we say cows. Now say with me: the cows eat grass. Touch the hen. Only one, so we say hen. Say with me: the hen sits on the fence. Touch the fence while you say on. Now I will say two sentences, one right and one that sounds funny, and you give me a thumbs up for the one that sounds right. The pigs roll in mud. The pigs rolls in mud. Your turn to show a thumbs up.",
    transfer: {
      setting: "at the playground picture",
      prompt: "Here is a new picture of a playground. Listen to three sentences about the children. Which one puts the words together the right way?",
      choices: ["The kids slides down the slide", "The kids slide down the slide", "Kids down slide the"],
      correct: 1,
    },
    show: {
      prompt: "Tell me about one thing in the farm picture in a whole sentence, then listen to my two versions. Which version uses the words the right way?",
      choices: ["The ducks swims in the pond", "The ducks swim in the pond", "Ducks pond swim"],
      correct: 1,
      rubric: {
        what: "used plurals, question words or position words correctly inside complete spoken or dictated sentences and chose the sentence version that sounds right",
        notYet: "Names single words about the picture, and picks between two sentence versions without listening to how they sound.",
        partly: "Tells a complete sentence with one word form off, or chooses the right version after the adult repeats both slowly.",
        yes: "Tells complete sentences with plurals and position words that fit, and chooses the version that sounds right on the first listen.",
      },
    },
  },
  "ccss.writing.k.l.1a": {
    materials: "a welcome banner strip, an alphabet model card, markers and a tray of magnetic letters",
    teach:
      "Our class is making a welcome banner for the door, and we need lots of letters that people can read. Here is the alphabet card to look at while we print. Each letter has a big form and a small form: big W and small w, big E and small e. To print a letter so someone can read it, I look at the card, start at the top, and make the lines the same size and in the same places as the model. If a marker is tricky, I can find the magnetic letter, set it on the banner, and trace its shape with my finger.",
    guided: {
      prompt: "We need a big letter W for the banner. Look at the three letters a friend printed. Which one would a grown-up read as W?",
      choices: ["Two points down and two points up, like the card", "One round loop", "A single straight line"],
      correct: 0,
      hint: "Count the points on the W on the alphabet card, then count the points on each printed letter.",
    },
    practice: {
      prompt: "The next banner letter is small e. Which printed letter shows a small e that can be read?",
      choices: ["A tall line with a cross like a t", "A small round letter with a little line across the middle", "A big E with three straight lines"],
      correct: 1,
    },
    sort: {
      prompt: "Match each big letter on the alphabet card to its small partner for the banner.",
      pairs: [
        ["Big W", "Small w"],
        ["Big E", "Small e"],
        ["Big L", "Small l"],
        ["Big M", "Small m"],
      ],
    },
    check: {
      prompt: "A friend printed a letter for the banner, but it is so wobbly and squished that nobody can tell what it is. What helps the most on the next try?",
      choices: ["Look at the alphabet card and make the lines in the same places", "Use a different color marker", "Make the letter very tiny"],
      correct: 0,
    },
    reteach:
      "Let's make each banner letter three times, each way a little harder. First way: find the magnetic letter for big L and set it on the table. Trace it with your finger, top to bottom, then across. Second way: put the alphabet card next to your paper and print the L right beside the model, looking back at the card after each line. Third way: cover the card with your hand and print one more L. Peek at the card and compare. Now you choose the magnetic letter for small m and trace it.",
    transfer: {
      setting: "at the writing center",
      prompt: "At the writing center you are making a card for a friend and you want to print the big letter B and the small letter b. Which pair looks like the alphabet card?",
      choices: ["A tall line with two bumps, and a tall line with one bump at the bottom", "Two circles, and three circles", "A tall line alone, and a short line alone"],
      correct: 0,
    },
    show: {
      prompt: "Print four letters for the banner, big and small, with the alphabet card nearby. Which set is ready to go on the door?",
      choices: ["Letters a grown-up can name, each one looking like its model", "Letters that are all the same squiggle", "Letters so faint they cannot be seen"],
      correct: 0,
      rubric: {
        what: "printed many uppercase and lowercase letters legibly with a model nearby (or formed them with magnetic letters and traced each shape)",
        notYet: "Produces marks that cannot be matched to the letter cards, even when the model is right beside the paper.",
        partly: "Prints several letters that can be named, with others needing the adult to point out a missing line.",
        yes: "Prints many big and small letters that a grown-up names at once, glancing at the card as needed.",
      },
    },
  },
  "ccss.writing.k.l.1b": {
    materials: "a large beach picture with a crab, a bucket, a girl digging and a boy swimming, and word picture cards",
    teach:
      "Writers use two kinds of words a lot: naming words and action words. Look at this beach picture. Naming words tell who or what is here: a crab, a bucket, a girl, the sea. Action words tell what someone is doing: the girl is digging, the boy is swimming, the crab is crawling. When I point to a thing and say its name, that is a naming word. When I look at what someone is doing and say the doing word, that is an action word. Naming words and action words together help us tell about the whole picture.",
    guided: {
      prompt: "Point to the red thing with claws in the beach picture. Which naming word tells what it is?",
      choices: ["Bucket", "Crab", "Towel"],
      correct: 1,
      hint: "It has claws and walks sideways on the sand.",
    },
    practice: {
      prompt: "Look at the boy in the water in the beach picture. Which action word tells what he is doing?",
      choices: ["Digging", "Sleeping", "Swimming"],
      correct: 2,
    },
    sort: {
      prompt: "Match each person or thing in the beach picture to the word that tells about it.",
      pairs: [
        ["The girl with the shovel", "Digging"],
        ["The boy in the waves", "Swimming"],
        ["The red animal with claws", "Crab"],
        ["The yellow pail of sand", "Bucket"],
      ],
    },
    check: {
      prompt: "I will say three words from our beach picture: crab, digging, bucket. Which one is an action word, a doing word?",
      choices: ["Crab", "Digging", "Bucket"],
      correct: 1,
    },
    reteach:
      "Let's sort words with our bodies. When I say a naming word, we touch the thing in the picture and stand still, because a name just sits there. Crab: touch it, stand still. Bucket: touch it, stand still. When I say an action word, we act it out, because action words move. Digging: pretend to dig. Swimming: pretend to swim. Now I point to the girl with the shovel. What is she doing? Show me with your arms and tell me the word. Then touch one more thing and tell me its name.",
    transfer: {
      setting: "in the kitchen picture",
      prompt: "Here is a new picture of a kitchen. A dad is stirring a pot and a cat sits by a bowl. Which word tells what the dad is doing?",
      choices: ["Stirring", "Pot", "Cat"],
      correct: 0,
    },
    show: {
      prompt: "Look at the beach picture one more time. Tell me one naming word and one action word, then pick the pair that goes together the right way.",
      choices: ["Girl and digging", "Girl and bucket", "Digging and swimming"],
      correct: 0,
      rubric: {
        what: "named people, places or things in a picture with everyday nouns and said or selected the action word for what someone is doing",
        notYet: "Points at the picture but does not name things, or gives a naming word when asked what someone is doing.",
        partly: "Names things in the picture readily and finds the action word after the adult acts it out or offers two choices.",
        yes: "Names people and things and tells the matching action word for each person without prompting.",
      },
    },
  },
  "ccss.writing.k.l.1c": {
    materials: "a basket of apples, one sock and a pile of socks, two small boxes and picture cards for sorting",
    teach:
      "When there is just one of something, we say its name. When there is more than one, we change the word a little so it tells more than one. Look: here is one apple. Now I add more. Apples. I hear the s on the end. One sock, lots of socks. Some words need a bigger ending: one box, two boxes. I hear the es. So I look first: is it one, or more than one? If it is more than one, I add the s or es sound. One cat, three cats.",
    guided: {
      prompt: "Here is one apple in the basket. Now I pour in four more. What do we call them now?",
      choices: ["Apple", "Apples", "Appling"],
      correct: 1,
      hint: "Is it one, or more than one? When it is more than one, listen for the s at the end.",
    },
    practice: {
      prompt: "Here are two small boxes side by side on the table. Which word tells about both of them?",
      choices: ["Box", "Boxing", "Boxes"],
      correct: 2,
    },
    sort: {
      prompt: "Match each picture card to the word that goes with it.",
      pairs: [
        ["One sock", "Sock"],
        ["A pile of socks", "Socks"],
        ["One apple", "Apple"],
        ["A basket full of apples", "Apples"],
      ],
    },
    check: {
      prompt: "I show a card with one dog and a card with three dogs. I say dogs. Which card goes with the word I said?",
      choices: ["The card with one dog", "The card with three dogs", "Neither card"],
      correct: 1,
    },
    reteach:
      "Let's use our fingers to count before we say the word. Hold up one finger for one sock. Say sock. Now I put down three socks. Hold up three fingers. More than one, so the word grows: socks. Put your hand on the pile and hiss the s like a snake: sockssss. Now one box: one finger, box. Two boxes: two fingers, and this word gets a bigger ending, boxes, like it has a little extra step. One cup, cups. Now you count the apples in the basket with your fingers and tell me the word.",
    transfer: {
      setting: "on the nature walk",
      prompt: "On the nature walk you spot one bird on a branch and then a whole group lands on the grass. Which word tells about the group on the grass?",
      choices: ["Bird", "Birds", "Birdy"],
      correct: 1,
    },
    show: {
      prompt: "Sort these picture cards into the one group and the more-than-one group, then tell me the word for each group. Which sorting is right?",
      choices: ["One cup in the one group and four cups in the more-than-one group, called cups", "Four cups in the one group", "One cup and four cups both in the one group"],
      correct: 0,
      rubric: {
        what: "gave singular and plural forms for one and several objects, adding /s/ or /es/, and sorted cards into one and more-than-one groups with each group's word",
        notYet: "Uses the same word for one object and for several, and sorts cards without noticing how many are shown.",
        partly: "Sorts cards into one and more-than-one groups and adds the s or es ending after the adult counts aloud.",
        yes: "Sorts the cards and says the singular and plural form for each group on their own, including an es word.",
      },
    },
  },
  "ccss.writing.k.l.1d": {
    materials: "the lost mitten story pictures, question-word cards for who, what, where and when, and a basket of answer cards",
    teach:
      "Question words help us find out things we want to know. Listen to this story: Rosa lost her mitten at school. Her teacher found it under the slide at recess. If I want to know a person, I ask who: who lost the mitten? If I want to know a thing, I ask what: what did Rosa lose? If I want to know a place, I ask where: where was the mitten? If I want to know a time, I ask when: when was it found? Each question word asks for its own kind of answer.",
    guided: {
      prompt: "You want to know the place the mitten was found. Which question word do you start with?",
      choices: ["Who", "Where", "When"],
      correct: 1,
      hint: "Where asks about a place, like under the slide or in the cubby.",
    },
    practice: {
      prompt: "I ask you a question about the story: who found the mitten? Which kind of answer fits a who question?",
      choices: ["The teacher", "Under the slide", "At recess"],
      correct: 0,
    },
    sort: {
      prompt: "Match each question word to the kind of answer it asks for.",
      pairs: [
        ["Who", "A person, like Rosa or the teacher"],
        ["Where", "A place, like under the slide"],
        ["When", "A time, like at recess"],
        ["What", "A thing, like a mitten"],
      ],
    },
    check: {
      prompt: "A friend asks about the mitten story: where was the mitten? Which answer fits that question?",
      choices: ["Rosa", "Under the slide", "A red mitten"],
      correct: 1,
    },
    reteach:
      "Let's hold the question-word cards and point to the pictures. I hold up who and we look only for people in the story picture. Point to a person: Rosa, the teacher. Who answers are people. I hold up where and we look only for places: under the slide, by the door. Where answers are places. I hold up what and we look for things: the mitten, the hat. Now I hold up a card and ask the question slowly: who lost the mitten? You point to the person. Then you pick a card and ask me a question with it.",
    transfer: {
      setting: "at the aquarium picture",
      prompt: "Here is a picture of a class visiting an aquarium. You want to know the time they went. Which question would you ask?",
      choices: ["Who went to the aquarium?", "When did they go to the aquarium?", "What did they see at the aquarium?"],
      correct: 1,
    },
    show: {
      prompt: "Ask me one question about the lost mitten story using a question word, then I ask you one. Which question is built the right way?",
      choices: ["Mitten the where?", "Where is the mitten?", "Is where mitten?"],
      correct: 1,
      rubric: {
        what: "asked or assembled a question with a question word about a story or picture and answered another person's question word with the right kind of answer",
        notYet: "Makes a statement about the picture instead of a question, and answers a who question with a place or a thing.",
        partly: "Asks a question when handed the question-word card, or gives the right kind of answer after the adult says what the word asks for.",
        yes: "Asks a complete question with a question word unprompted and answers who, what and where with a person, a thing and a place.",
      },
    },
  },
  "ccss.writing.k.l.1e": {
    materials: "a toy frog, a plastic bucket, a chair and position-word picture cards",
    teach:
      "Little position words tell where something is. Watch the frog. I put the frog in the bucket: in means inside. I take it out and set it on the bucket: on means on top. I put it under the chair: under means below. I move it next to the bucket: beside means right by it. When someone tells me put the frog on the bucket, I listen for the little word and put the frog in that exact spot. When I see where the frog is, I say the little word that matches.",
    guided: {
      prompt: "I put the frog inside the bucket so you can only see his eyes peeking out. Which little word tells where he is?",
      choices: ["On the bucket", "In the bucket", "Under the bucket"],
      correct: 1,
      hint: "Is the frog inside the bucket, or sitting on top of it?",
    },
    practice: {
      prompt: "Listen to the direction: put the frog under the chair. Which picture shows the frog where the direction says?",
      choices: ["The frog sitting on the seat of the chair", "The frog beside the chair leg", "The frog on the floor below the chair seat"],
      correct: 2,
    },
    sort: {
      prompt: "Match where the frog is to the little word that tells it.",
      pairs: [
        ["Frog sitting on top of the bucket", "On top"],
        ["Frog hidden inside the bucket", "Inside"],
        ["Frog on the floor below the chair", "Under"],
        ["Frog right next to the bucket", "Beside"],
      ],
    },
    check: {
      prompt: "Now you give the direction. You want your friend to set the frog on top of the chair seat. Which direction do you say?",
      choices: ["Put the frog under the chair", "Put the frog on the chair", "Put the frog in the chair"],
      correct: 1,
    },
    reteach:
      "Let's be the frog with our own hands. Hold your hand flat on top of the bucket and say on. Drop your hand inside and say in. Put your hand on the floor below the chair and say under. Rest your hand against the side of the bucket and say beside. Now I move the frog and freeze. You put your hand in the same place and say the word. Frog on the chair: hand on, say on. Then I say a word, and you move the frog there. Your turn: put the frog in the bucket.",
    transfer: {
      setting: "at the cubbies",
      prompt: "At the cubbies I say: put your backpack in your cubby and your boots under the bench. Where do the boots go?",
      choices: ["Inside the cubby", "On top of the bench", "On the floor below the bench"],
      correct: 2,
    },
    show: {
      prompt: "I will move the frog to a new spot and then you tell me the little word, and then you follow one of my directions. Which answer shows the frog beside the bucket?",
      choices: ["The frog right next to the bucket on the table", "The frog inside the bucket", "The frog on the lid of the bucket"],
      correct: 0,
      rubric: {
        what: "followed and gave directions with common prepositions and said or selected the preposition matching a shown position",
        notYet: "Moves the frog to any spot when a direction is given, and names positions with pointing only.",
        partly: "Follows in and on directions and names them, with under and beside needing the adult to demonstrate first.",
        yes: "Follows directions with in, on, under and beside, gives a direction of their own, and names the position shown without help.",
      },
    },
  },
  "ccss.writing.k.l.1f": {
    materials: "photos from planting seeds in the garden, word cards for we, planted, seeds, and the question card tell me more",
    teach:
      "A whole sentence tells who did something and what they did. We planted seeds in the garden this morning, so let's talk about it. Listen to a whole sentence: we planted seeds. Who did it? We. What did we do? Planted seeds. That is a whole sentence; it does not leave you waiting. Now I can stretch it to tell more. Where? We planted seeds in the garden. When? We planted seeds in the garden this morning. What kind? We planted tiny bean seeds. Each time I add a little more, my sentence tells more.",
    guided: {
      prompt: "Listen to these three groups of words about our morning. Which one is a whole sentence that tells who and what?",
      choices: ["Seeds garden", "We planted seeds", "Planted in the"],
      correct: 1,
      hint: "A whole sentence tells who did it. Which one starts with the people who did it?",
    },
    practice: {
      prompt: "I say: we watered the seeds. Tell me more: where did we water them? Which stretched sentence adds where?",
      choices: ["We watered the seeds in the garden", "We watered the seeds", "We watered the seeds because they were dry"],
      correct: 0,
    },
    sort: {
      prompt: "Match each extra bit we can add to a sentence to the kind of telling it does.",
      pairs: [
        ["In the garden", "Tells where"],
        ["This morning", "Tells when"],
        ["Tiny bean", "Tells what kind"],
      ],
    },
    check: {
      prompt: "Your friend says: we dug holes. The teacher says tell me more about when. Which sentence tells when?",
      choices: ["We dug holes with little shovels", "We dug deep holes", "We dug holes after snack time"],
      correct: 2,
    },
    reteach:
      "Let's build the sentence with the word cards and our hands. Put down the card that says who: we. Tap it and say we. Put down what we did: planted. Tap, say planted. Put down seeds. Tap, say seeds. Now touch all three cards in a row and say the whole thing: we planted seeds. Give yourself a nod, that is a whole sentence. Now I hold up the tell me more card and ask where. You add the words and we say the longer sentence together with a picture from the garden. Your turn: add where we planted them.",
    transfer: {
      setting: "after the bus ride",
      prompt: "After our bus ride to the library, I say: we rode the bus. Tell me more about where we went. Which sentence stretches it the right way?",
      choices: ["We rode the bus to the library", "Bus library", "We rode the bus"],
      correct: 0,
    },
    show: {
      prompt: "Tell me a whole sentence about planting seeds, then I will ask you to tell me more. Which pair shows a sentence and its stretched version?",
      choices: ["Seeds, then seeds dirt", "We planted seeds, then we planted seeds in the garden this morning", "We planted seeds, then we planted seeds"],
      correct: 1,
      rubric: {
        what: "produced a complete sentence about a shared activity (by speech, sign, AAC or word cards) and expanded it with where, when or what kind when asked to tell more",
        notYet: "Offers single words or a phrase about the activity, and repeats the same words when asked to tell more.",
        partly: "Says a whole sentence and adds a where or when detail after the adult asks a specific question like where did we plant them.",
        yes: "Says a whole sentence and stretches it with a where, when or what kind detail when simply asked to tell more.",
      },
    },
  },
  "ccss.writing.k.l.2": {
    materials: "a photo of Peanut the class hamster, a sentence strip, letter tiles, and end-mark cards",
    teach:
      "When we make our own writing, we use three writing rules. Let's write about Peanut the class hamster. First I say my sentence: Peanut ran in his wheel. Rule one: the first word starts with a capital, a big letter. Rule two: I spell each word by listening to its sounds and picking a letter for each sound, like r, a, n for ran. Rule three: I pick an end mark from the cards. My sentence just tells, so I choose the period, the little dot. Capital at the start, sounds in the middle, end mark at the end.",
    guided: {
      prompt: "We are writing: Peanut ate a seed. Which part of the sentence gets the big capital letter?",
      choices: ["The first letter of the first word", "The last letter of the last word", "Every letter in the middle"],
      correct: 0,
      hint: "Rule one is about where the sentence begins. Point to the first letter.",
    },
    practice: {
      prompt: "Our sentence about Peanut just tells something: Peanut is soft. Which end mark card do we add at the end?",
      choices: ["The question mark with the curly hook", "The period, the little dot", "No mark at all"],
      correct: 1,
    },
    sort: {
      prompt: "Match each part of writing our own sentence to the rule we use there.",
      pairs: [
        ["The first word", "Starts with a capital letter"],
        ["The middle words", "Spelled by listening to the sounds"],
        ["The very end", "Gets an end mark from the cards"],
      ],
    },
    check: {
      prompt: "I read our finished sentence aloud: Peanut hid in the tube. Point to one place where we followed a writing rule. Which pointing shows a rule?",
      choices: ["Pointing to the big capital P at the start", "Pointing to the hamster photo", "Pointing to the empty space below the strip"],
      correct: 0,
    },
    reteach:
      "Let's do the three rules one at a time, with a job for each hand. Say our sentence: Peanut sleeps. Hold up one finger for rule one and find the capital P tile; that goes first on the left. Hold up two fingers for rule two: say sleeps slowly, s, l, ee, p, s, and set a tile for each sound you hear. Hold up three fingers for rule three: does our sentence tell or ask? It tells, so pick the period card and set it at the end. Touch each rule spot: capital, sounds, end mark. Now you choose the end mark for Peanut is cute.",
    transfer: {
      setting: "at the sentence strip",
      prompt: "At the sentence strip you make a new sentence of your own about lunch: I like soup. Which strip follows all three rules?",
      choices: ["A capital I at the start, sound-spelled words, and a period at the end", "Small letters at the start and no end mark", "A period at the start and a capital at the end"],
      correct: 0,
    },
    show: {
      prompt: "Make your own sentence about Peanut with the tiles and the end-mark cards, then I will read it back. Which sentence shows all three writing rules?",
      choices: ["Capital first letter, letters for the sounds, and an end mark card at the end", "Letters for the sounds only, with no capital and no end mark", "An end mark card with no words"],
      correct: 0,
      rubric: {
        what: "started their own dictated, assembled or handwritten sentence with a capital, spelled simple words by sound, added an end mark from a set, and pointed to one place a writing rule was followed",
        notYet: "Builds or dictates words with no capital at the start and no end mark, and points at random when asked where a rule was followed.",
        partly: "Uses two of the three rules on their own and the third after the adult names it, then points to one rule spot when asked.",
        yes: "Starts with a capital, spells words by sound, chooses a fitting end mark, and points to a rule spot without prompting.",
      },
    },
  },
  "ccss.writing.k.l.2a": {
    materials: "sentence cards from our pumpkin patch trip, a set of capital and lowercase letter tiles, and a pointer",
    teach:
      "A sentence begins with a capital letter, a big letter, so everyone can see where it starts. Let's write about our pumpkin patch trip. The pumpkins were huge. The first word is the, so I use a big capital T. The rest of the letters are small. There is one more word that is always a capital: the word I, when I talk about myself. I picked a pumpkin. That I stands tall by itself as a capital every time. First word gets a capital, and I is a capital.",
    guided: {
      prompt: "Here is our sentence about the trip in all small letters: we rode the hay wagon. Which letter should be changed to a capital?",
      choices: ["The w at the start of we", "The h in hay", "The n at the end of wagon"],
      correct: 0,
      hint: "A sentence begins with a capital. Point to the very first letter.",
    },
    practice: {
      prompt: "We are building this sentence with tiles: i found a tiny pumpkin. Which tile needs to be the big capital version?",
      choices: ["The t in tiny", "The letter i at the start, because it starts the sentence and it is the word I", "The p in pumpkin"],
      correct: 1,
    },
    sort: {
      prompt: "Match each word spot in a sentence to the kind of letter it gets.",
      pairs: [
        ["First word of a sentence", "Capital letter"],
        ["The word I by itself", "Capital letter"],
        ["A word in the middle like pumpkin", "Small letters"],
      ],
    },
    check: {
      prompt: "A friend built this sentence with tiles: my dad and i carried the pumpkin. The m is already a capital. Which other letter should be a capital?",
      choices: ["The d in dad", "The i that means me", "The c in carried"],
      correct: 1,
    },
    reteach:
      "Let's find the capital spots with our pointer. Lay the sentence card down: the pumpkins were orange. Slide the pointer to the very first letter and stop. That is the start, so we trade the little t tile for the big T tile. Tap it and say capital. Now slide along and look for a lonely letter i that means me. This sentence has none, so no trade. Next card: i saw a goat. Slide to the start. The first letter is i and it means me, so it gets a capital for two reasons. Now you slide the pointer to the start of the next card and show me the tile to trade.",
    transfer: {
      setting: "on the morning message",
      prompt: "On the morning message board the teacher wrote a sentence and left the capitals out on purpose: today i will share my snack. Which letters should be big?",
      choices: ["The t in today and the i that means me", "Only the s in snack", "Every letter in the sentence"],
      correct: 0,
    },
    show: {
      prompt: "Build a sentence about the pumpkin patch with the tiles, then look at this all-small sentence: i liked the big pumpkin. Point to the letter that should be a capital. Which pointing is right?",
      choices: ["The b in big", "The i at the start that also means me", "The p in pumpkin"],
      correct: 1,
      rubric: {
        what: "used a capital for the first word and for the word I when writing or assembling a sentence, and pointed to the letter that should be a capital in an all-lowercase sentence",
        notYet: "Builds the sentence with all small tiles, and points to a middle letter when asked which should be a capital.",
        partly: "Puts a capital at the start of the sentence on their own and fixes the word I after the adult reads it aloud with emphasis.",
        yes: "Builds the sentence with a capital first letter and a capital I, and points straight to the capital spot in a lowercase sentence.",
      },
    },
  },
  "ccss.writing.k.l.2b": {
    materials: "the bear picture book we know well, three end-mark cards and a magnifying glass",
    teach:
      "At the end of every sentence in a book there is a little mark that tells us how to read it. Here are the three stop marks. The period is a small dot; it means the sentence just tells something, and my voice stops. The question mark has a curly hook on top of a dot; it means someone is asking, and my voice goes up. The exclamation point is a tall line standing on a dot; it means someone is excited or shouting. When I read our bear book, I look at the end of each sentence and find one of these three marks.",
    guided: {
      prompt: "I say the name of a stop mark: question mark. Which card shows it?",
      choices: ["The small dot", "The curly hook over a dot", "The tall line standing on a dot"],
      correct: 1,
      hint: "The question mark has a curl, like a hook, on top.",
    },
    practice: {
      prompt: "Look through the magnifying glass at the end of this sentence in the bear book, where the bear shouts that he found honey. Which mark is at the end?",
      choices: ["A period", "A question mark", "An exclamation point"],
      correct: 2,
    },
    sort: {
      prompt: "Match each stop mark to what it looks like.",
      pairs: [
        ["Period", "A small dot"],
        ["Question mark", "A curly hook on top of a dot"],
        ["Exclamation point", "A tall straight line on top of a dot"],
      ],
    },
    check: {
      prompt: "On this page the bear quietly says the honey is sweet, and the sentence ends with a small dot. What is the name of that mark?",
      choices: ["Period", "Exclamation point", "Question mark"],
      correct: 0,
    },
    reteach:
      "Let's make the stop marks with our bodies so we remember their names. For the period, make a tiny fist and say period, like a little stop. For the question mark, curl your arm over your head like a hook and say question mark, with your voice going up. For the exclamation point, stand tall and straight with your arms up and say exclamation point, like a shout. Now I show one card at a time and you make the shape with your body and say its name. Then we open the bear book, find one sentence, and you point to the mark at the end.",
    transfer: {
      setting: "in the new dinosaur book",
      prompt: "In a brand new dinosaur book we have never read, a sentence ends with a curly hook over a dot. What is that mark called?",
      choices: ["Exclamation point", "Period", "Question mark"],
      correct: 2,
    },
    show: {
      prompt: "I name each stop mark and you point to its card, then you find the mark at the end of a sentence in the bear book and tell me its name. Which answer shows the skill?",
      choices: ["Pointing to the right card for each name and naming the mark found in the book", "Pointing to the bear on the page", "Pointing to the first letter of the sentence"],
      correct: 0,
      rubric: {
        what: "pointed to or selected the period, question mark and exclamation point when named, and named the end mark found at the end of a sentence in a familiar book",
        notYet: "Points to a different card each time a mark is named, and points to a letter when asked for the mark at the end of the sentence.",
        partly: "Finds two of the three marks when named, and names the mark in the book after the adult points to where the sentence ends.",
        yes: "Points to all three marks when named and names the end mark in the book without being shown where it is.",
      },
    },
  },
  "ccss.writing.k.l.2c": {
    materials: "letter cards for m, s, t, d, a, o and i, and picture cards of kitchen things",
    teach:
      "Every sound has a letter that stands for it, and writers pick the letter for the sound they hear. Let's go on a sound hunt in the kitchen picture. Mop. I say the first sound: mmm. The letter for mmm is m, so I pick the m card. Sink: sss, the letter s. Now a sound in the middle of a word. Pot. Listen to the middle: p, o, t. The middle sound is o, so I pick the o card. I say the word slowly, listen for the sound, and pick its letter.",
    guided: {
      prompt: "Listen to the first sound in this kitchen word: tap. Ttt. Tap the letter card for that sound.",
      choices: ["The letter m", "The letter s", "The letter t"],
      correct: 2,
      hint: "Say tap and feel your tongue tap behind your teeth. That sound is t.",
    },
    practice: {
      prompt: "Listen to the word dish. Which letter card shows the first sound, d?",
      choices: ["The letter d", "The letter t", "The letter s"],
      correct: 0,
    },
    sort: {
      prompt: "Match each spoken sound to its letter card.",
      pairs: [
        ["Mmm, like the start of mop", "The letter m"],
        ["Sss, like the start of sink", "The letter s"],
        ["Ttt, like the start of tap", "The letter t"],
        ["Ah, like the middle of pan", "The letter a"],
      ],
    },
    check: {
      prompt: "Listen for the sound in the middle of this word: cat. C, a, t. Which letter card is the middle sound?",
      choices: ["The letter c", "The letter a", "The letter t"],
      correct: 1,
    },
    reteach:
      "Let's feel each sound before we find the letter. Put your hand flat on your lips and hum mmm. Your lips are closed and buzzing; that is the m sound, and here is the m card. Now hiss like a snake, sss, with your teeth together; that is s, here is the s card. Now say pot very slowly, stretching it out: p, o, t. Pat your head on the first sound, your tummy on the middle sound, your knees on the last sound. The tummy sound is o. Find the o card. Now you stretch the word sit and find the tummy sound card.",
    transfer: {
      setting: "at the pet store picture",
      prompt: "In the pet store picture there is a dog with a dish. Listen to the word dog. Which letter card stands for the middle sound you hear?",
      choices: ["The letter d", "The letter o", "The letter g"],
      correct: 1,
    },
    show: {
      prompt: "I will say some sounds and you pick each letter, then I say a word and you pick the middle sound. Which answer shows picking the letter for the sound mmm?",
      choices: ["The letter d", "The letter o", "The letter m"],
      correct: 2,
      rubric: {
        what: "wrote or selected the letter for most consonant sounds said aloud and a letter for the short vowel sound in the middle of a spoken word",
        notYet: "Picks letter cards without connecting them to the sound said, or names the letter by its name instead of matching the sound.",
        partly: "Selects letters for most consonant sounds and finds the middle vowel after the adult stretches the word and taps the middle.",
        yes: "Selects the letter for each consonant sound and the middle vowel letter after hearing the word once.",
      },
    },
  },
  "ccss.writing.k.l.2d": {
    materials: "the child's drawing of a bug, letter tiles, three sound boxes drawn on a card, and a label strip",
    teach:
      "We can write a word by listening to its sounds, one at a time, in order. You drew a bug, so let's label it. I say bug slowly and stretch it: b, u, g. Three sounds. I touch the first sound box and say b, and set the b tile there. Second box, u, the u tile. Third box, g, the g tile. Now I slide my finger under the tiles and read it back: bug. It says bug! When I read it back and a friend can tell what I meant, my sound spelling did its job.",
    guided: {
      prompt: "We are labelling your bug drawing. I say bug slowly: b, u, g. Which tile goes in the first sound box?",
      choices: ["The g tile", "The b tile", "The u tile"],
      correct: 1,
      hint: "Say bug and stop after the very first sound. Which letter makes that sound?",
    },
    practice: {
      prompt: "Now we label a drawing of a pig. Say pig slowly: p, i, g. Which row of tiles shows the sounds in order?",
      choices: ["g, i, p", "p, g, i", "p, i, g"],
      correct: 2,
    },
    sort: {
      prompt: "Match each sound box to the sound you hear in the word sun.",
      pairs: [
        ["First box", "The sound s"],
        ["Middle box", "The sound u"],
        ["Last box", "The sound n"],
      ],
    },
    check: {
      prompt: "A friend built tiles under a drawing of a hat: h, a, t. She slides her finger under them and reads it back. What should she say?",
      choices: ["Hat", "Hot", "Tah"],
      correct: 0,
    },
    reteach:
      "Let's stretch the word like a rubber band and catch each sound in a box. Hold your hands together in front of you. Say bug while slowly pulling your hands apart: buuuug. Now chop it: b, u, g, tapping a box for each sound. First box, b: find the b tile and place it. Middle box, u: place the u tile. Last box, g: place the g tile. Slide your finger under all three and blend them back together: bug. Say it like you mean it. Now you stretch the word cup and tap the boxes for me.",
    transfer: {
      setting: "at the snack table",
      prompt: "At the snack table you want to label a picture of a cup for the sign. Say cup slowly: c, u, p. Which tiles do you set down, in order?",
      choices: ["c, u, p", "p, u, c", "c, p, u"],
      correct: 0,
    },
    show: {
      prompt: "Pick one drawing of a short word, stretch the word, set a tile for each sound, then read it back to me. Which label shows the skill?",
      choices: ["A tile for each sound in order that reads back as the word", "One tile only for the first sound", "Three tiles in a mixed-up order that read back as something else"],
      correct: 0,
      rubric: {
        what: "broke a spoken CVC word into sounds, wrote or assembled a letter for each sound in order, and read back their own sound spelling so a listener could tell the word",
        notYet: "Sets down one letter for the whole word, or several letters unrelated to the sounds, and cannot say what the label says.",
        partly: "Places the first and last sounds in order and finds the middle sound after the adult stretches the word, then reads it back.",
        yes: "Stretches the word, places a letter for each of the three sounds in order, and reads the label back as the word intended.",
      },
    },
  },
  "ccss.writing.k.w.2": {
    materials: "topic picture cards for apples, dogs and rain, drawing paper, crayons and picture-and-word cards",
    teach:
      "Writers can teach other people about something they know a lot about. First I pick a topic I know well. I know about apples, so my topic is apples. Then I draw my topic and tell true facts about it: apples grow on trees, apples can be red or green, apples have seeds inside. A fact is something that is really true, not a made-up story. I say my topic out loud so my reader knows what I am teaching about, and I share my paper with a friend. Pick a topic, show a true fact, share it.",
    guided: {
      prompt: "You are teaching about apples. Which drawing-and-telling shows a true fact about your topic?",
      choices: ["An apple hanging on a tree, because apples grow on trees", "An apple flying in the sky like a bird", "A banana on a plate"],
      correct: 0,
      hint: "A fact is really true. Where do apples really grow?",
    },
    practice: {
      prompt: "A friend picked dogs as a topic and drew a dog. Which telling adds a true piece of information about dogs?",
      choices: ["Dogs can breathe underwater", "Dogs have four legs and a tail", "Dogs live inside eggs"],
      correct: 1,
    },
    sort: {
      prompt: "Match each topic card to a true fact that could go in a teaching piece about it.",
      pairs: [
        ["Apples", "They grow on trees"],
        ["Dogs", "They bark and wag their tails"],
        ["Rain", "It falls from clouds"],
      ],
    },
    check: {
      prompt: "You finished your apple paper. A friend looks at it and asks what it is about. What do you tell them first?",
      choices: ["My favorite color", "My topic: it is about apples", "A song I like"],
      correct: 1,
    },
    reteach:
      "Let's build a teaching piece with cards before we draw. Spread out the topic cards: apples, dogs, rain. Pick the one you know the most about and hold it up; say my topic is, and name it. Now I hand you three picture-and-word cards about that topic, but one of them is silly and not true. Look at each one. Is this really true? Keep the true ones and hand me the silly one. Put your topic card at the top and the true cards under it. Now you tell a friend one of the true things you kept.",
    transfer: {
      setting: "at the science table",
      prompt: "At the science table you pick a new topic you know: the sun. Which picture-and-word card tells a true fact to put in your sun piece?",
      choices: ["The sun is cold like ice", "The sun comes out in the daytime and gives light", "The sun is a kind of fish"],
      correct: 1,
    },
    show: {
      prompt: "Pick your own topic, draw or build a piece about it, name your topic, and share one true fact with me. Which piece is a teaching piece?",
      choices: ["A drawing with a named topic and one true fact told about it", "A drawing of many random things with no topic named", "A made-up story about a dragon"],
      correct: 0,
      rubric: {
        what: "produced a piece about a familiar topic by drawing, dictating, writing or assembling cards, named the topic, included one true fact and shared the piece",
        notYet: "Draws or chooses pictures without naming a topic, and the telling is a made-up story rather than a fact.",
        partly: "Names a topic and draws it, and gives a true fact after the adult asks what is true about it.",
        yes: "Names their topic, includes at least one true fact in the piece without prompting, and shares it with someone.",
      },
    },
  },
  "ccss.writing.k.w.5": {
    materials: "the child's drawing of a birthday party, extra crayons, sticky-note detail cards and a question card",
    teach:
      "When a friend asks a question about our writing, we can add a detail to make it stronger. Here is a drawing of a birthday party with a cake. A friend looks at it and asks: who came to your party? The drawing does not show that yet. So I add a detail: I draw Grandma next to the cake, or I tell the grown-up to write Grandma came. Now I look at my picture again and I can show which part got clearer: the part about who was there. A question, a new detail, and then I show what got clearer.",
    guided: {
      prompt: "Your birthday drawing shows a cake. A friend asks: how many candles were on the cake? Which detail answers that question?",
      choices: ["Drawing five candles on the cake", "Drawing a dog in the corner", "Coloring the table blue"],
      correct: 0,
      hint: "Listen to the question again. It asks about candles.",
    },
    practice: {
      prompt: "A friend asked: where was your party? You added a detail of a slide and swings behind the table. Which part of your piece did that make clearer?",
      choices: ["What kind of cake it was", "Where the party happened", "Who sang the song"],
      correct: 1,
    },
    sort: {
      prompt: "Match each question a friend asked to the detail that would answer it.",
      pairs: [
        ["Who came to the party?", "Draw Grandma by the cake"],
        ["What did you eat?", "Draw a slice of pizza on a plate"],
        ["Where was the party?", "Draw the playground behind the table"],
      ],
    },
    check: {
      prompt: "A friend asks about your party drawing: what present did you open? You add a drawing of a red bike. Then your friend asks which part is clearer now. What do you point to?",
      choices: ["The new red bike, because it shows the present", "The cake you drew earlier", "The edge of the paper"],
      correct: 0,
    },
    reteach:
      "Let's make the question into a job. I hold up the question card and ask one question about your party picture: who came? Say the answer out loud first: Grandma. Now the job is to put Grandma in the picture. Pick a crayon and draw her, or tell me the words and I write them on the sticky note and you press it on. Now point to Grandma and say: this part shows who came. That is the part that got clearer. Let's do one more. I ask what you ate, you say it, and you add it.",
    transfer: {
      setting: "at the author's chair",
      prompt: "At the author's chair you share a drawing of your trip to the beach, and a classmate asks: what did you build in the sand? What do you do?",
      choices: ["Add a sandcastle to the drawing or tell the words to write", "Put the drawing away", "Start a brand new drawing about something else"],
      correct: 0,
    },
    show: {
      prompt: "Share your party drawing with me. I will ask one question, and you add a detail and show me what got clearer. Which answer shows the skill?",
      choices: ["Adding a detail that answers my question and pointing to the part it made clearer", "Adding a detail about something I did not ask about", "Saying the drawing is finished and adding nothing"],
      correct: 0,
      rubric: {
        what: "added a detail by drawing, dictating, writing or selecting after a question about their piece, and showed which part the detail made clearer",
        notYet: "Hears the question and keeps the piece as it is, or adds something unrelated to the question.",
        partly: "Adds a detail that answers the question after the adult repeats it, and points to the clearer part when asked directly.",
        yes: "Adds a detail that answers the question right away and tells or shows which part of the piece is clearer because of it.",
      },
    },
  },
  "ccss.writing.k.w.6": {
    materials: "a tablet with a drawing-and-writing app, a photo of Bubbles the class fish, a printer and the class book binder",
    teach:
      "Tablets and computers have tools that help us make a piece of writing and share it. We are making a page about Bubbles, our class fish. On the tablet I can tap the camera tool to add a photo of Bubbles. I can tap the keyboard tool and press letters for his name. I can tap the microphone tool, say my sentence, and the words appear on the screen. When my page is done, a grown-up helps me tap print, and I slide the page into our class book so everyone can see it.",
    guided: {
      prompt: "You want to put a picture of Bubbles on your tablet page. Which tool do you tap?",
      choices: ["The camera tool", "The eraser tool", "The volume button"],
      correct: 0,
      hint: "Which tool takes a picture of something?",
    },
    practice: {
      prompt: "You want to say your sentence about Bubbles out loud and have the words appear on your page. Which tool helps with that?",
      choices: ["The paint bucket", "The microphone tool", "The camera tool"],
      correct: 1,
    },
    sort: {
      prompt: "Match each tablet tool to what it adds to your page about Bubbles.",
      pairs: [
        ["Camera tool", "A photo of the fish"],
        ["Keyboard tool", "Letters and words you press"],
        ["Microphone tool", "Words you say out loud"],
        ["Print button", "A paper copy for the class book"],
      ],
    },
    check: {
      prompt: "Your page about Bubbles is finished on the screen. What is the next step to publish it so others can see it?",
      choices: ["Turn the tablet off and put it away", "Tap print with a grown-up and put the page in the class book", "Delete the page and start over"],
      correct: 1,
    },
    reteach:
      "Let's try one tool at a time with my hand next to yours. First, the camera tool. I point to it, you tap it, and we hold the tablet toward Bubbles and tap the big circle. Look: the photo is on your page. Next, the keyboard tool. Tap it, and press the first letter of Bubbles. Look at the screen; there it is. Now the microphone tool. Tap it and say one sentence: Bubbles is orange. Watch the words appear. Last, we find the print button together. Now you tap the keyboard tool and press one more letter.",
    transfer: {
      setting: "at the classroom computer",
      prompt: "At the classroom computer there is a mouse instead of a touchscreen. You want to add a photo of the class plant to a new page. What do you do?",
      choices: ["Click the camera or picture tool with the mouse and add the photo", "Draw on the screen with your finger", "Shake the mouse until something happens"],
      correct: 0,
    },
    show: {
      prompt: "Make a page about Bubbles on the tablet with me nearby, then help publish it. Which answer shows the whole job?",
      choices: ["Adding a photo or words with a tool, printing the page, and showing it to someone", "Tapping the screen in lots of places with nothing added", "Taking the photo and then leaving the tablet"],
      correct: 0,
      rubric: {
        what: "with adult support added letters, words or pictures to a piece using a keyboard, touchscreen or speech-to-text, helped publish it and showed it to someone",
        notYet: "Explores the tablet without adding anything to the page, and does not take part in printing or sharing.",
        partly: "Adds a photo or letters when the adult points to each tool, and shows the printed page when reminded.",
        yes: "Chooses a tool and adds a photo, letters or spoken words to the page, helps print it, and shows it to someone on their own.",
      },
    },
  },
  "ccss.writing.k.w.7": {
    materials: "the class butterfly book-in-progress, three library books about butterflies, caption cards and crayons",
    teach:
      "Our whole class is learning about butterflies together and making one big class book. Everyone adds a part. We looked at books about butterflies and we learned that a butterfly starts as a caterpillar. I can add my part: I draw the caterpillar on a leaf and tell a sentence for my page, or I pick a caption card that says what my picture shows. When someone asks what we learned, I can tell one thing from our books: a caterpillar turns into a butterfly. Add a part, and tell one thing we learned.",
    guided: {
      prompt: "The class book is about butterflies. Which drawing would be a good part for you to add to our book?",
      choices: ["A caterpillar munching a leaf", "A fire truck", "A snowman"],
      correct: 0,
      hint: "Our book is about butterflies. Which picture is part of the butterfly's life?",
    },
    practice: {
      prompt: "After reading the butterfly books together, a friend asks what we learned. Which answer is one thing from our books?",
      choices: ["Butterflies drink from flowers", "Butterflies live on the moon", "Butterflies are made of metal"],
      correct: 0,
    },
    sort: {
      prompt: "Match each class member's part to the kind of adding it is for our butterfly book.",
      pairs: [
        ["A crayon picture of a chrysalis", "A drawing"],
        ["Telling the teacher a sentence to write", "A dictated sentence"],
        ["Choosing the card that says wings", "A caption card"],
      ],
    },
    check: {
      prompt: "The class is choosing what goes on the next page about butterfly wings. Which idea belongs in our group's book?",
      choices: ["A drawing of butterfly wings with a caption", "A drawing of a race car", "A page about your birthday"],
      correct: 0,
    },
    reteach:
      "Let's find your part by looking at the books first. Open the butterfly book to the page with the caterpillar. Point to the caterpillar. That is one thing we learned: a butterfly starts as a caterpillar. Say it with me. Now, what will your page show? You can draw that caterpillar, or you can hold up the caption card that matches it, or you can tell me one sentence and I will write it. Pick one way. Now you tell a friend the one thing we found in the book.",
    transfer: {
      setting: "during the pumpkin project",
      prompt: "Now the class starts a new shared project about pumpkins. Everyone adds a part to a big chart. Which part fits our pumpkin project?",
      choices: ["A drawing of pumpkin seeds inside a pumpkin", "A drawing of a butterfly", "A page about your pet"],
      correct: 0,
    },
    show: {
      prompt: "Add your part to the class butterfly book and tell me one thing we learned from our books. Which answer shows both?",
      choices: ["A drawing, sentence or caption about butterflies plus one thing learned from the books", "A drawing about something else with nothing learned told", "A drawing about butterflies with a made-up fact"],
      correct: 0,
      rubric: {
        what: "contributed an idea, drawing, dictated sentence or caption about the group's topic during a shared project and told or showed one thing the group learned from the sources",
        notYet: "Draws or talks about something unrelated to the group topic, and cannot point to anything from the books explored.",
        partly: "Adds a part about the topic when given a choice of cards, and tells one thing learned after the adult opens the book to the page.",
        yes: "Adds a part about the group's topic on their own and tells one thing learned from the shared books without being shown the page.",
      },
    },
  },
  "ccss.writing.k.w.8": {
    materials: "photos from our fire station visit, a picture book about penguins, a class weather chart and drawing paper",
    teach:
      "When someone asks us a question, we can answer from what we remember doing, or we can look in a book or a chart to find the answer. Question: what did we see at the fire station? I think back: I remember the big red truck and the tall ladder. I can draw the truck or tell it. Question: what do penguins eat? I do not remember that, so I look in our penguin book. There is the page with the penguin catching a fish. I point to it: that is where I found it. Remember it, or find it and show where.",
    guided: {
      prompt: "The question is: what did we ride in to get to the fire station? Think back to our trip. Which answer is what we remember doing?",
      choices: ["A boat", "The school bus", "A horse"],
      correct: 1,
      hint: "Close your eyes and remember the morning we left school. What did we climb onto?",
    },
    practice: {
      prompt: "The question is: what do penguins eat? You open the penguin book and see a page with a penguin holding a fish in its beak. What do you do to show where you found the answer?",
      choices: ["Close the book and guess", "Point to the fish page in the book", "Draw a lion"],
      correct: 1,
    },
    sort: {
      prompt: "Match each question to the best place to get its answer.",
      pairs: [
        ["What did we see at the fire station?", "What I remember from our trip"],
        ["What do penguins eat?", "The penguin book"],
        ["How many sunny days did we have this week?", "The weather chart"],
      ],
    },
    check: {
      prompt: "The question is: was yesterday rainy or sunny? You walk to the weather chart and see a sun sticker on yesterday's square. Which answer is right?",
      choices: ["Rainy", "Snowy", "Sunny"],
      correct: 2,
    },
    reteach:
      "Let's answer two questions two different ways. First, a remembering question: what did the firefighter let us hold? Put your hand on your head like a thinking cap and picture the fire station. Tell me or draw what you remember: the helmet. Good, that answer came from your memory. Second, a finding question: where do penguins live? Our heads do not know, so we open the penguin book together and turn pages until we see ice and snow. Put your finger on that page and say: I found it here. Now you find the answer to one more question in the weather chart.",
    transfer: {
      setting: "at the garden chart",
      prompt: "At the garden chart someone asks: which plant grew the tallest this week? You cannot remember. Where do you look, and what do you do?",
      choices: ["Look at the garden chart, find the tallest bar, and point to it", "Guess your favorite plant", "Ask to go outside and play"],
      correct: 0,
    },
    show: {
      prompt: "I will ask you one question about our fire station trip and one question about penguins. Which answer shows both ways of answering?",
      choices: ["Telling or drawing what you remember from the trip and pointing to the page in the book where you found the penguin answer", "Guessing both answers without looking", "Pointing to a random page for both questions"],
      correct: 0,
      rubric: {
        what: "answered a question from what they remembered doing or seeing by drawing, dictating or selecting, and with support found an answer in a provided book, picture or chart and showed where",
        notYet: "Gives an answer unrelated to the trip or the question, and does not open the book or look at the chart when the answer is not remembered.",
        partly: "Answers the remembering question on their own and finds the answer in the book after the adult turns to the right section.",
        yes: "Answers from memory with a drawing or words, then looks in the book or chart to find the other answer and points to where it was found.",
      },
    },
  },
};
