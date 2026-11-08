/**
 * K lesson sources — executive function (k12w2-executive-function-k-8, Compass).
 * Authored per skill against the catalogue evidence statements; see README.md.
 * Every task is read aloud; the child answers by tapping, pointing, matching, placing or AAC.
 * Nothing is timed, and a timer only ever means "stop and check in", never "go quicker".
 */
export const lessons = {
  "aivo.executive-function.k.check-off-each-step": {
    materials: "the three-picture snack routine strip and three bear tokens",
    teach:
      "A routine strip shows every part of a job, and a token tells us which parts are already done. Look at our snack strip: first picture, wash hands. Second picture, eat snack. Third picture, napkin in the bin. Watch me. I wash my hands, then I come back and slide a bear token onto the wash-hands picture. Now that part is done. I look along the strip for the first picture with no bear on it. That is eat snack, so I point to it. That is the next thing to do.",
    guided: {
      prompt: "Here is the snack strip. A bear token sits on wash hands and another sits on eat snack. The napkin picture is empty. Tap the picture that still needs to be done.",
      choices: ["Wash hands", "Napkin in the bin", "Eat snack"],
      correct: 1,
      hint: "Which picture has no bear token on it yet?",
    },
    practice: {
      prompt: "This strip shows our coat routine: coat on the hook, boots in the box, hat in the basket. You have just hung your coat on the hook. Where does the token go now?",
      choices: ["On the boots picture", "On the hat picture", "On the coat picture"],
      correct: 2,
    },
    sort: {
      prompt: "Match each part of the toothbrushing strip to what it tells you.",
      pairs: [
        ["Wet-the-brush picture with a token on it", "That part is finished"],
        ["Brush-teeth picture with no token", "Do this one next"],
        ["Rinse-cup picture with no token", "Waits until brushing is done"],
        ["A token still in your hand", "Goes on the picture you just did"],
      ],
    },
    check: {
      prompt: "On the painting strip, every picture has a token except the middle one, wash the brush. A friend asks what to do now. Which picture do you point to?",
      choices: ["Put on the smock, the first picture", "Wash the brush, the middle picture", "Hang the painting, the last picture"],
      correct: 1,
    },
    reteach:
      "Let's use the real bears and move slowly. Hold one bear in your hand while you wash your hands. All dry? Now the bear is tired and wants to sit down. Set it right on the wash-hands picture. One part done. Hold a new bear while you eat your snack. Done eating? Bear sits on the eat picture. Now slide your finger along the strip and stop at the first picture with no bear. Say next and point to it. Now you move the bear for the napkin part.",
    transfer: {
      setting: "in the garden bed",
      prompt: "In the garden bed there is a new strip with three pictures: dig a hole, drop in the seed, pour water. You have dug the hole and dropped in the seed, and two stones sit on those pictures. What is the next unfinished part?",
      choices: ["Dig a hole", "Pour water", "Drop in the seed"],
      correct: 1,
    },
    show: {
      prompt: "Do the snack routine with the strip and the bears. After each part, move a bear, then point to what comes next. When two bears are on the strip, which picture do you point to?",
      choices: ["The empty picture at the end", "The first picture with a bear", "Any picture you like"],
      correct: 0,
      rubric: {
        what: "moved a token onto each finished picture of a three-part routine and pointed to the next unfinished picture",
        notYet: "Does the routine but leaves the tokens in the pile, or points to a picture that already has a token.",
        partly: "Moves tokens after each part and points to the next picture once the adult asks what is left.",
        yes: "Moves a token after each part on their own and points to or names the next unfinished picture without a prompt.",
      },
    },
  },
  "aivo.executive-function.k.check-whats-next": {
    materials: "the three-picture day schedule and a clothespin marker",
    teach:
      "Our picture schedule tells us what the day holds, and the clothespin marks where we are right now. Here are three pictures in a row: circle time, outside play, story rug. The clothespin is clipped on circle time because that is what we are doing now. To find what comes after, I slide my finger from the clothespin to the very next picture. Outside play. When the circle song ends and we line up, I unclip the pin and move it one picture over to outside play, because that is where we are now.",
    guided: {
      prompt: "The clothespin is on the outside play picture. Slide your finger to the next picture. Tap what we will do after outside play.",
      choices: ["Story rug", "Circle time", "Outside play"],
      correct: 0,
      hint: "Start at the clothespin and move one picture to the right.",
    },
    practice: {
      prompt: "This schedule shows snack, art table, then music. The clip is on art table and the clean-up song is playing. Where does the clothespin go now?",
      choices: ["Back to the snack picture", "It stays on art table", "Onto the music picture"],
      correct: 2,
    },
    sort: {
      prompt: "Match each schedule picture to its place in the day when the clip is on snack.",
      pairs: [
        ["Snack, with the clothespin on it", "Happening now"],
        ["Art table, the picture after the clip", "Comes next"],
        ["Music, the last picture", "Comes after art"],
        ["Circle time, the picture before the clip", "Already finished"],
      ],
    },
    check: {
      prompt: "On the afternoon schedule the clip is on rest time, then comes puzzles, then home time. A friend asks what we do after rest. Which picture do you point to?",
      choices: ["Puzzles", "Home time", "Rest time"],
      correct: 0,
    },
    reteach:
      "Let's walk the schedule with our hands. Put your hand flat on the clothespin picture. That is now. Say now. Hop your hand one picture over, like a frog taking one jump. That is next. Say next. Now listen for the bell that ends this activity. Ring. Pinch the clothespin open, lift it off, and clip it onto the picture your hand hopped to. Your hand and the clip are on the same picture. Now you hop your hand to show me what comes after that.",
    transfer: {
      setting: "in the gym",
      prompt: "In the gym the coach has a picture plan on the wall: stretches, ball toss, parachute. The clip is on ball toss. When the balls are put away, which picture gets the clip?",
      choices: ["Stretches", "Parachute", "Ball toss"],
      correct: 1,
    },
    show: {
      prompt: "Look at today's schedule with the clip on what we are doing now. Show me what comes next, then move the clip when the transition bell rings. Which picture do you tap to show what comes next?",
      choices: ["The picture right after the clip", "The picture the clip is on", "The first picture on the schedule"],
      correct: 0,
      rubric: {
        what: "identified the next activity on a three-activity schedule and moved the marker at the transition",
        notYet: "Points to the picture under the clip or to a picture far from it, and the clip stays where it was after the transition.",
        partly: "Points to the next picture, and moves the clip after the adult reminds them that the activity has changed.",
        yes: "Points to the next picture and moves the clip to it at the transition without a reminder.",
      },
    },
  },
  "aivo.executive-function.k.copy-short-pattern": {
    materials: "six colored cubes, a cloth and the pattern tray",
    teach:
      "Today we look carefully, then build the same thing from memory. I set three cubes in a row on the tray: red, then yellow, then red. Look at it for as long as you need. You can say the colors in a whisper, red, yellow, red, to help them stay in your head. Now I cover the tray with the cloth. The cubes are hiding, but the row is still in my mind. I pick up a red cube and set it first, a yellow cube next, and a red cube last. Then I lift the cloth and check: same colors, same order.",
    guided: {
      prompt: "You saw two cubes on the tray, blue then green, and now the cloth covers them. Tap the row that shows what was under the cloth.",
      choices: ["Green then blue", "Blue then green", "Blue then blue"],
      correct: 1,
      hint: "Whisper the colors you saw before the cloth went on.",
    },
    practice: {
      prompt: "Under the cloth there were three cubes: yellow, blue, yellow. Which row do you build to match the hidden one?",
      choices: ["Yellow, blue, yellow", "Blue, yellow, blue", "Yellow, yellow, blue"],
      correct: 0,
    },
    sort: {
      prompt: "Match each moment of the copy game to what you do then.",
      pairs: [
        ["Cubes shown on the tray", "Look and whisper the colors"],
        ["Cloth over the tray", "Build the row from your head"],
        ["Cloth lifted off", "Check that the rows are the same"],
        ["One cube in the wrong spot", "Move that one cube"],
      ],
    },
    check: {
      prompt: "I clap, then stomp, then clap, and then I turn around so you cannot see me. Which movements do you do to copy my hidden pattern?",
      choices: ["Stomp, clap, stomp", "Clap, stomp, clap", "Clap, clap, stomp"],
      correct: 1,
    },
    reteach:
      "Let's start with just two cubes and touch each one. Touch the first cube and say its color out loud. Touch the second cube and say its color. Say them again together, like a tiny song: green, red, green, red. Now I lower the cloth. Keep singing the song. Pick up the cube for the first word and set it down. Pick up the cube for the second word and set it beside it. Lift the cloth. Point to each pair and check they match. Take all the time you want. Now you try a new two-cube song.",
    transfer: {
      setting: "in the music corner",
      prompt: "In the music corner you watch three instrument taps: drum, bell, drum. Then the instruments go behind a screen. Which order do you tap to copy it?",
      choices: ["Bell, drum, bell", "Drum, drum, bell", "Drum, bell, drum"],
      correct: 2,
    },
    show: {
      prompt: "Look at the three cubes on the tray until you are ready, then I will cover them. Build the same row. Which row matches if you saw red, green, blue?",
      choices: ["Green, red, blue", "Red, green, blue", "Red, blue, green"],
      correct: 1,
      rubric: {
        what: "reproduced a two- or three-cube arrangement in the same order after the model was covered",
        notYet: "Places cubes of different colors, or the same colors in a different order, after the cloth goes on.",
        partly: "Rebuilds the row correctly after one peek under the cloth or after the adult names the first color.",
        yes: "Rebuilds the full row in the right order from memory, using their own rehearsal, and checks it when the cloth lifts.",
      },
    },
  },
  "aivo.executive-function.k.first-next-last-cards": {
    materials: "a work mat, a basket of blocks and three job pictures (mat, build, clear)",
    teach:
      "A small job goes better when we put its pictures in order before we start. Here are three pictures for block time: the mat on the floor, a tower standing on the mat, and blocks back in the basket. Which happens first? We cannot build on a mat that is not down yet, so the mat picture goes first. Next comes building. Last comes clearing up. I lay the cards in a line, first, next, last. While I do the job, I keep my finger on the picture I am doing right now, so I always know where I am.",
    guided: {
      prompt: "The mat picture is already first in the line. Two cards are left: the tower on the mat and the blocks in the basket. Which card goes next?",
      choices: ["Blocks back in the basket", "Tower on the mat", "The mat picture again"],
      correct: 1,
      hint: "Can we put blocks away before we have built anything?",
    },
    practice: {
      prompt: "Here are three cards for planting: pot of soil, seed going in, watering can pouring. Which card goes last in the line?",
      choices: ["Watering can pouring", "Pot of soil", "Seed going in"],
      correct: 0,
    },
    sort: {
      prompt: "Match each block-time picture to its spot in the line.",
      pairs: [
        ["Mat spread on the floor", "First"],
        ["Tower built on the mat", "Next"],
        ["Blocks back in the basket", "Last"],
      ],
    },
    check: {
      prompt: "You are building the tower right now, so your finger sits on the middle card. Someone bumps the cards and they slide apart. Which card do you put back in the first spot?",
      choices: ["Tower on the mat", "Blocks in the basket", "Mat on the floor"],
      correct: 2,
    },
    reteach:
      "Let's do the real job and lay the cards as we go. Put the mat down on the floor. Done? Find the picture that shows what you just did and set it at the start of the line. Now build a little tower on the mat. Find the picture of that and set it beside the first card. Now put the blocks back in the basket and set the last picture at the end. Look at your line: mat, build, clear. That is the order the job happened in. Now mix the cards up and you put them back in that order.",
    transfer: {
      setting: "at the water table",
      prompt: "At the water table there are three new pictures: put on the apron, pour with the cups, hang the apron to dry. Which card goes first in the line?",
      choices: ["Pour with the cups", "Put on the apron", "Hang the apron to dry"],
      correct: 1,
    },
    show: {
      prompt: "Here are the mat, build and clear cards mixed up. Lay them in order, then do the job while pointing to the card you are on. Which line is in the right order?",
      choices: ["Clear, build, mat", "Mat, build, clear", "Build, mat, clear"],
      correct: 1,
      rubric: {
        what: "arranged three job pictures in a workable order and pointed to the current picture while doing or directing each step",
        notYet: "Lays the cards in an order that cannot be done, such as clearing before building, or does the job without touching the cards.",
        partly: "Orders the cards correctly but points to the current card only when the adult asks which step this is.",
        yes: "Orders the cards first, next, last on their own and moves their finger to each card as that step happens.",
      },
    },
  },
  "aivo.executive-function.k.first-then-nonpreferred": {
    materials: "the first-then board, a tub of spilled crayons and the bubbles picture",
    teach:
      "A first-then board helps us get started on a job we do not love. The board has two spaces. The first space shows the job: crayons back in the tub. The then space shows what we picked together: bubbles. When I look at the board, I do not think about the whole tub. I only look for the very first move: pick up one crayon. I pick it up and drop it in. That is starting. If the job is too hard today, I can tap the help card or the smaller-job card, and we change the plan together. The bubbles stay on the board no matter what, because the board is a plan, not a trade.",
    guided: {
      prompt: "The board shows first crayons in the tub, then bubbles. Crayons are all over the table. Tap the very first move you could make to begin.",
      choices: ["Blow bubbles now", "Pick up one crayon and drop it in the tub", "Push all the crayons onto the floor"],
      correct: 1,
      hint: "Look at the first space. What is one small move that starts that job?",
    },
    practice: {
      prompt: "Your board says first wipe the table, then puzzles. The cloth is on a shelf across the room where you cannot reach it. What do you point to on the board to begin?",
      choices: ["The help card, to ask for the cloth", "The puzzles picture, to skip the job", "Nothing, you wait quietly"],
      correct: 0,
    },
    sort: {
      prompt: "Match each moment at the first-then board to the move that fits it.",
      pairs: [
        ["Job space shows crayons and the table is messy", "Pick up the first crayon"],
        ["The job feels too big for today", "Tap the smaller-job card"],
        ["You cannot reach the supplies", "Tap the help card"],
        ["The first job is finished", "Move to the then picture"],
      ],
    },
    check: {
      prompt: "The board says first put the books on the shelf, then the sand tray. You pick up one book and slide it onto the shelf. What did you just do?",
      choices: ["Finished the whole job", "Took the first step of the job", "Skipped to the then picture"],
      correct: 1,
    },
    reteach:
      "Let's shrink the job until it fits in one hand. Look at the first space on the board: crayons in the tub. We are not doing all of them yet. I slide one crayon over to you. Pick it up. Drop it in the tub. Listen to the little clunk. That was the first move, and you made it. Now choose: one more crayon, or tap the smaller-job card and we finish the rest together. Either way, the bubbles picture stays right there in the then space. Now you pick up the next crayon or tap the card.",
    transfer: {
      setting: "in the coat area",
      prompt: "In the coat area your board says first boots in the cubby, then the reading tent. Your boots are stuck on your feet. Which move fits the first space?",
      choices: ["Run to the reading tent", "Sit down and pull one boot, or tap the help card", "Take the then picture off the board"],
      correct: 1,
    },
    show: {
      prompt: "Here is your first-then board with a job you did not pick and your chosen then picture. Show me how you begin. Which is a good way to start?",
      choices: ["Make one small move on the first job, or ask for a change with a card", "Wait until the then picture is taken away", "Start the then activity before the job"],
      correct: 0,
      rubric: {
        what: "selected the first action of a less preferred task on an agreed first-then board and began it or requested an adjustment",
        notYet: "Looks away from the board or moves toward the then activity without touching the first job or any card.",
        partly: "Begins the first action or taps a card after the adult points to the first space.",
        yes: "Looks at the first space, takes the first action or taps a help or smaller-job card on their own, and the then activity stays in place.",
      },
    },
  },
  "aivo.executive-function.k.gather-pictured-materials": {
    materials: "the bird collage plan card, a ready tray and a mixed supply basket",
    teach:
      "Makers get their supplies ready before they start, so they do not have to stop in the middle. This plan card shows a bird collage. It has three pictures along the bottom: a glue stick, a paper circle, and feathers. Those are the things I need. I look at the first picture, glue stick, then I dig in the mixed basket until I find a glue stick and set it on my tray. Then the paper circle, onto the tray. Then feathers, onto the tray. Scissors and buttons are in the basket too, but they are not on my card, so they stay. If I cannot find a thing on the card, I point to its picture and ask for it.",
    guided: {
      prompt: "The plan card shows glue stick, paper circle and feathers. The glue stick and circle are on your tray. Tap the thing you still need to pull from the basket.",
      choices: ["Feathers", "Buttons", "Scissors"],
      correct: 0,
      hint: "Look at the three pictures on the card. Which one is not on the tray yet?",
    },
    practice: {
      prompt: "This plan card shows a block boat: two long blocks, one square block and a paper sail. Your tray has the two long blocks and the square block. The basket has no paper sail anywhere. What do you do?",
      choices: ["Put a round block on the tray instead", "Point to the sail picture and ask for one", "Start building without it"],
      correct: 1,
    },
    sort: {
      prompt: "Match each thing in the mixed basket to where it goes when the card shows glue, circle and feathers.",
      pairs: [
        ["Glue stick", "On the tray"],
        ["Paper circle", "On the tray"],
        ["Feathers", "On the tray"],
        ["Pipe cleaner", "Stays in the basket"],
      ],
    },
    check: {
      prompt: "The plan card for a paper crown shows a paper strip, star stickers and tape. Which tray is ready to start?",
      choices: ["Paper strip, star stickers, tape", "Paper strip, crayons, glue stick", "Star stickers, tape, scissors"],
      correct: 0,
    },
    reteach:
      "Let's take the card one picture at a time with a finger and a hand. Put your finger on the first picture. Glue stick. Say it. Now your other hand goes into the basket and feels around until it finds a glue stick. Pull it out, set it on the tray, and rest it on that picture for a second so you know it is found. Finger on the second picture. Circle. Find it, tray. Finger on the third picture. Feathers. If your hand comes up empty, point to the feather picture and look at me, and I will bring them. Now you do the circle.",
    transfer: {
      setting: "at the snack-making table",
      prompt: "At the snack-making table the recipe card shows a cracker, a cheese slice and a napkin. The supply basket holds crackers, napkins, spoons and raisins. What goes on your tray, and what do you ask for?",
      choices: ["Cracker and napkin on the tray, then point to the cheese picture to ask", "Cracker, raisins and a spoon on the tray", "Only the napkin on the tray, then ask for crackers"],
      correct: 0,
    },
    show: {
      prompt: "Here is a new plan card and the mixed basket. Get your tray ready to begin. Which tray shows that you are ready?",
      choices: ["Everything from the basket piled on the tray", "Only the things pictured on the card, with a point to any missing one", "The first pictured thing only"],
      correct: 1,
      rubric: {
        what: "selected each material pictured on a plan from a small mixed set onto a tray and requested any missing supply",
        notYet: "Takes items that are not on the card, or begins making before the pictured items are gathered.",
        partly: "Gathers the pictured items once the adult points to each picture in turn, or needs a reminder to ask for the missing one.",
        yes: "Pulls every pictured item from the mixed set onto the tray, leaves the extras, and points to or signs for a missing one without being asked.",
      },
    },
  },
  "aivo.executive-function.k.match-the-photo": {
    materials: "the cubby photo and the real cubby with a hook, a boot box and a top shelf",
    teach:
      "A photo of a tidy space shows us exactly where everything belongs. This is a photo of your cubby when it is ready: the coat hangs on the hook, the boots stand in the box on the floor, and the lunchbox sits on the top shelf. Now look at the real cubby. I hold the photo next to it and look at one spot at a time. Hook: in the photo there is a coat, but in the cubby the coat is on the floor. That does not match. Shelf: lunchbox in the photo, but in the cubby the boots are up there. Two things are out of place. I move the coat to the hook and the boots to the box, and look again. Now the cubby and the photo match.",
    guided: {
      prompt: "Look at the photo and then at the cubby. In the cubby, the lunchbox is in the boot box and the boots are on the top shelf. Tap the two things that are out of place.",
      choices: ["The lunchbox and the boots", "The coat and the hook", "The boots and the coat"],
      correct: 0,
      hint: "Look at the photo shelf, then the real shelf. Is the same thing there?",
    },
    practice: {
      prompt: "This is the photo of the paint spot: brushes in the jar, smock on the hook, paper on the easel. At the real paint spot the smock is lying on the easel and the paper is on the floor. Where does the smock go to match the photo?",
      choices: ["In the brush jar", "On the hook", "On the floor"],
      correct: 1,
    },
    sort: {
      prompt: "Match each thing in the cubby photo to the place it belongs.",
      pairs: [
        ["Coat", "On the hook"],
        ["Boots", "In the box on the floor"],
        ["Lunchbox", "On the top shelf"],
        ["Hat", "On the top shelf"],
      ],
    },
    check: {
      prompt: "At the reading nook, the photo shows pillows on the rug and books in the bin. Right now, two books lie on the pillows and one pillow is in the book bin. Which move makes the nook match the photo?",
      choices: ["Put the books in the bin and the pillow on the rug", "Put all the pillows in the bin", "Leave the books on the pillows"],
      correct: 0,
    },
    reteach:
      "Let's check one spot at a time and use our finger as a pointer. Put your finger on the hook in the photo. What is hanging there? A coat. Now point to the real hook. Is a coat there? No, the coat is on the floor. Pick it up and hang it. Finger on the photo box. Boots. Point to the real box. Boots in there? No, they are on the shelf. Carry them down. Finger on the photo shelf. Lunchbox. Real shelf, lunchbox. Yes. Photo, cubby, photo, cubby, one spot each time. Now you check the shelf with your finger.",
    transfer: {
      setting: "at the science shelf",
      prompt: "At the science shelf the photo shows the magnifying glass in the tall cup, the rocks in the tray, and the shells in the basket. Right now the rocks are in the basket and the shells are in the tray. What do you move?",
      choices: ["Only the magnifying glass", "Swap the rocks and the shells so each is in its own spot", "Put the rocks in the tall cup"],
      correct: 1,
    },
    show: {
      prompt: "Here is your cubby photo and your real cubby with two things out of place. Find them and fix the cubby. What should the cubby look like when you are done?",
      choices: ["Everything in the same spots as the photo", "Everything stacked on the top shelf", "The photo taped inside the cubby"],
      correct: 0,
      rubric: {
        what: "identified two misplaced objects by comparing the space with its photo and moved them so the space matched",
        notYet: "Looks at the cubby without the photo, or moves things that were already in the right place.",
        partly: "Finds one misplaced object alone and the second after the adult points to that spot in the photo.",
        yes: "Finds both misplaced objects by looking from photo to cubby and moves or directs each to its pictured spot without help.",
      },
    },
  },
  "aivo.executive-function.k.pack-by-picture-list": {
    materials: "a backpack, the three-picture packing list and the unpacking mat with three picture spaces",
    teach:
      "A picture list helps us pack a bag so nothing is left behind. Today the list shows three pictures: a water bottle, a sun hat and the library book. I touch the first picture, find the real water bottle, and slide it into the backpack. Touch the hat, hat into the bag. Touch the book, book into the bag. When we get to the rug, I unpack. The unpacking mat has three picture spaces, the same three pictures. Water bottle goes on the water bottle space, hat on the hat space, book on the book space. If one space stays empty, that thing is missing, and I point to the empty space to show it.",
    guided: {
      prompt: "The list shows water bottle, sun hat and library book. The bottle and the hat are already in the backpack. Tap what still goes in.",
      choices: ["The lunchbox", "The library book", "A second hat"],
      correct: 1,
      hint: "Touch each picture on the list and look in the bag for it.",
    },
    practice: {
      prompt: "You unpack onto the mat. The bottle sits on its space and the book sits on its space, but the hat space is empty. What does the empty space tell you?",
      choices: ["The hat was never packed", "The list has an extra picture", "The bag is too small"],
      correct: 0,
    },
    sort: {
      prompt: "Match each thing from the gym bag to where it lands when you unpack onto the mat.",
      pairs: [
        ["Sneakers", "Sneaker space"],
        ["Water bottle", "Bottle space"],
        ["Towel", "Towel space"],
        ["A toy car that was not on the list", "Back in the cubby, not on the mat"],
      ],
    },
    check: {
      prompt: "The rain-day list shows boots, raincoat and umbrella. In the bag you find boots, raincoat and a stuffed bear. Which picture space will stay empty on the mat?",
      choices: ["Boots", "Raincoat", "Umbrella"],
      correct: 2,
    },
    reteach:
      "Let's pack with a touch and a say. Touch the first picture on the list and say bottle. Find the bottle, hold it up next to the picture so they are twins, then put it in the bag. Touch the second picture, say hat, find the hat, twins, into the bag. Touch the third picture, say book, find it, twins, in. Now unpack: take one thing out, find its twin picture on the mat, and set it there. If a picture has no twin, pat the empty space twice so I know. Now you touch the list and pack the next thing.",
    transfer: {
      setting: "for the field trip",
      prompt: "For the field trip the list shows a name tag, a snack box and a water bottle. You pack all three, and at the park you unpack onto the mat. Every space has its thing except the snack box space. What do you do?",
      choices: ["Put the water bottle in the snack space too", "Point to the empty snack space to show it is missing", "Pack the bag again"],
      correct: 1,
    },
    show: {
      prompt: "Pack the backpack from today's list, carry it to the rug, and unpack onto the mat. What shows that you packed everything?",
      choices: ["Every picture space on the mat has its thing", "The bag feels heavy", "One space is empty and nobody noticed"],
      correct: 0,
      rubric: {
        what: "packed each pictured object into a bag, unpacked it into matching picture spaces and indicated an absent object",
        notYet: "Packs things that are not on the list, or sets unpacked things in a pile instead of on their picture spaces.",
        partly: "Packs and unpacks onto the right spaces, but an empty space is noticed only when the adult asks what is missing.",
        yes: "Packs all three pictured things, lands each on its picture space, and points to or signs for the one that is missing without being asked.",
      },
    },
  },
  "aivo.executive-function.k.start-on-signal": {
    materials: "a chime, the green go card, a gentle shoulder tap and a four-piece puzzle",
    teach:
      "A start cue tells us it is time to begin. Our cues are: the chime rings, the green go card turns up, or a gentle tap on your shoulder. When I notice a cue, I think, what is the first step of my job? Today the job is the four-piece puzzle, and its first step is turning the pieces face up. Listen. Ding. That is the chime. I pick up one piece and turn it face up. I have started. If I am not sure what the first step is, I tap the help card instead. Nobody is counting, and I can take a breath first and begin when I am ready.",
    guided: {
      prompt: "The green go card just turned up on the table in front of the puzzle. Tap the first step you take.",
      choices: ["Fit the last piece in", "Turn the puzzle pieces face up", "Put the puzzle in the box"],
      correct: 1,
      hint: "What is the very first thing that happens before pieces can go together?",
    },
    practice: {
      prompt: "At the easel the job is painting a line. You feel a gentle tap on your shoulder, which is your cue. What is the first step?",
      choices: ["Pick up the brush", "Wash the brush", "Hang the painting to dry"],
      correct: 0,
    },
    sort: {
      prompt: "Match each cue, or each stuck moment, to what you do next.",
      pairs: [
        ["The chime rings", "Begin the first step"],
        ["The green card turns up", "Begin the first step"],
        ["A tap on your shoulder", "Begin the first step"],
        ["The cue came but you do not know how to start", "Tap the help card"],
      ],
    },
    check: {
      prompt: "The chime rings for hand washing, but you cannot reach the soap pump. What do you do?",
      choices: ["Wait without doing anything", "Tap the help card or point to the soap", "Walk away from the sink"],
      correct: 1,
    },
    reteach:
      "Let's practice noticing with our ears and eyes before anything else. Close your eyes and listen. Ding. Did you hear it? Open your eyes and put your hand on your heart, that means I heard the cue. Now look at the puzzle. Face-down pieces. The first step is to turn one over. Just one. Do it. You started. We will try again: this time watch for the green card. Card up. Hand on heart. Turn one piece. We will do a shoulder tap next. Now you show me the first step when the chime rings.",
    transfer: {
      setting: "in the lunchroom",
      prompt: "In the lunchroom the light flashes once. That is the cue to begin lunch. The first step is opening your lunchbox. What do you do when you see the flash?",
      choices: ["Start eating from someone else's lunch", "Open your lunchbox, or tap the help card if the latch is stuck", "Put your lunchbox in your backpack"],
      correct: 1,
    },
    show: {
      prompt: "I will give one of our start cues for the puzzle. Show me what you do. What is the right response to the cue?",
      choices: ["Turn one piece face up, or ask for help if you are stuck", "Wait for a second and third cue", "Count the pieces out loud"],
      correct: 0,
      rubric: {
        what: "recognized a visual, audible or tactile start cue and began the first step of a familiar task or requested help",
        notYet: "Does not look up or move toward the task when the cue is given, even after it is repeated.",
        partly: "Begins the first step after the adult names the cue or asks what comes first.",
        yes: "Notices the cue, begins the first step or taps the help card on their own, in their own time, with no deadline.",
      },
    },
  },
  "aivo.executive-function.k.switch-sort-rule": {
    materials: "red and blue circles and squares, two sorting bowls, the color cue card and the shape cue card",
    teach:
      "Sometimes the sorting rule changes, and we have to notice. On the table there is a cue card. When the card shows a paint splash, we sort by color: red shapes in this bowl, blue shapes in that bowl. I pick up a red circle. Red, so it goes in the red bowl. Now watch, I flip the cue card. It shows a circle and a square. That means a new rule: sort by shape. Circles in this bowl, squares in that bowl. I pick up a red square. It used to go in the red bowl, but now I look at its shape. Square, so it goes in the square bowl. The card tells us the rule, not the last thing we did.",
    guided: {
      prompt: "The card shows the paint splash, so we are sorting by color. Now I flip the card to the shape picture. Here is a blue circle. Tap the bowl it goes in.",
      choices: ["The circle bowl", "The blue bowl", "The red bowl"],
      correct: 0,
      hint: "Look at the card first. Is it asking for color or shape now?",
    },
    practice: {
      prompt: "The card has just flipped to the shape rule. You already put two circles in the circle bowl. Next comes a red square. Where does it go?",
      choices: ["The red bowl, because it is red", "The circle bowl, because the last ones went there", "The square bowl, because the card says shape"],
      correct: 2,
    },
    sort: {
      prompt: "Match each shape to its bowl when the cue card shows the shape rule.",
      pairs: [
        ["Red circle", "Circle bowl"],
        ["Blue circle", "Circle bowl"],
        ["Red square", "Square bowl"],
        ["Blue square", "Square bowl"],
      ],
    },
    check: {
      prompt: "The card shows the paint splash again, the color rule. Your friend puts a blue square in the square bowl. Which bowl does the card say it should go in?",
      choices: ["The blue bowl", "The square bowl", "The circle bowl"],
      correct: 0,
    },
    reteach:
      "Let's say the rule out loud every time we pick up a shape. Look at the card. Paint splash. Say color. Pick up a shape and say its color: blue. Blue bowl. Again: card, color, red, red bowl. Now I flip the card. Look at it. Circle and square. Say shape. Pick up a shape and say its shape: square. Square bowl. The word we say first is always the card word, then the piece. Card, then piece. Now you pick up the next one and say the card word first.",
    transfer: {
      setting: "with the toy animals",
      prompt: "With the toy animals the card first shows a size cue, big and small bowls. Then it flips to a legs cue: two legs and four legs. A small cow comes next. Where does it go after the flip?",
      choices: ["The small bowl", "The four-legs bowl", "The two-legs bowl"],
      correct: 1,
    },
    show: {
      prompt: "Sort three shapes by the color card. Then I flip to the shape card and hand you three more. Which placement shows you noticed the new card?",
      choices: ["The next three shapes go in bowls by color", "The next three shapes go in bowls by shape", "The next three shapes go back in the pile"],
      correct: 1,
      rubric: {
        what: "began grouping shapes by one visible cue and placed three objects by a replacement cue after the card changed",
        notYet: "Keeps placing shapes by the first rule after the card changes, or sorts without looking at the card.",
        partly: "Switches to the new rule for the second or third shape, or after the adult taps the new card.",
        yes: "Looks at the new card and places all three shapes by the new rule without a reminder, or directs a partner to do so.",
      },
    },
  },
  "aivo.executive-function.k.take-backup-choice": {
    materials: "the paint station with the brush tray, a sponge and a cotton swab",
    teach:
      "Sometimes the tool we want is being used or is missing, and we can find another one that works. At the paint station I want the fat brush, but a friend has it. Instead of stopping, I look at two other tools on the tray: a sponge and a cotton swab. I pick each one up and look. Can it carry paint? Yes, both can. I pick the sponge, dip it, and press it on my paper. It makes a soft square. It is not the brush, but my painting is still happening. If I need a breath first, I can tap the pause card, and that is okay too.",
    guided: {
      prompt: "You want the fat brush and it is not on the tray. Two tools are there: a sponge and a cotton swab. Tap a tool that can put paint on your paper.",
      choices: ["The sponge", "The empty paint cup", "The paper towel"],
      correct: 0,
      hint: "Which thing can soak up paint and press it onto the paper?",
    },
    practice: {
      prompt: "At the block corner the long blue block you want is at the bottom of someone's tower. Two blocks are free: a long red block and a long yellow block. Which can take the blue block's place as the bridge?",
      choices: ["A tiny cube", "The long red block or the long yellow block", "Nothing, the bridge must wait"],
      correct: 1,
    },
    sort: {
      prompt: "Match each missing tool to a backup from the tray that can do the same job.",
      pairs: [
        ["Fat brush is missing", "Sponge"],
        ["Red crayon is missing", "Red marker"],
        ["Glue stick is missing", "Glue bottle with a spreader"],
        ["Long blue block is missing", "Long red block"],
      ],
    },
    check: {
      prompt: "You want the purple marker and it is dry. On the table are a purple crayon, a purple pencil and a green marker. You want purple. Which two are good backups to look at?",
      choices: ["The green marker and the purple crayon", "The purple crayon and the purple pencil", "The green marker only"],
      correct: 1,
    },
    reteach:
      "Let's hold each backup and try it on scrap paper before we choose. Here is the sponge. Dip the corner. Press. Look at the mark. Here is the cotton swab. Dip. Dab. Look at its mark. Two marks, two tools that both work. Which mark do you like more? Point to it. That is your choice. Pick it up and use it on your real paper. If you feel stuck, tap the pause card and we sit for a moment, then look again. Now you dip the one you pointed to.",
    transfer: {
      setting: "in the dress-up corner",
      prompt: "In the dress-up corner the firefighter hat you want is on another child's head. Two hats are on the hook: a hard hat and a chef hat. What do you do to keep playing?",
      choices: ["Pull the firefighter hat off your friend", "Look at both hats on the hook, pick one, and put it on", "Sit down and stop playing"],
      correct: 1,
    },
    show: {
      prompt: "Your favorite tool for this activity is not available today. Two other tools are on the tray. Show me what you do. Which is the move we practiced?",
      choices: ["Look at both tools, point to one, and try it", "Wait until the favorite tool is free", "Use nothing and watch"],
      correct: 0,
      rubric: {
        what: "inspected two suitable alternatives when a preferred tool was unavailable, selected one and tried it",
        notYet: "Stops the activity or keeps reaching for the unavailable tool without looking at the other tools.",
        partly: "Picks a backup after the adult hands both alternatives over and asks which one.",
        yes: "Looks at both alternatives, points to or signs for one and uses it on their own, or asks for a pause and then chooses.",
      },
    },
  },
  "aivo.executive-function.k.two-item-work-check": {
    materials: "a crayon drawing of a house and the two-picture checklist (door and window)",
    teach:
      "When our work is done, we check it against a short list. This house drawing has a two-picture checklist beside it: one picture of a door, one picture of a window. I look at the first picture, door, then I search my drawing. There it is, a door at the bottom. I touch it and touch the door picture. Check. Now the window picture. I search the house. No window anywhere. That part is missing. I pick up the crayon and draw a square window. Now I touch the window picture and the window in my drawing. Both things on the list are there.",
    guided: {
      prompt: "Here is a drawing of a boat with a checklist of two pictures: a sail and a flag. The drawing has a sail but no flag. Tap the part that is missing.",
      choices: ["The sail", "The flag", "The water"],
      correct: 1,
      hint: "Touch each checklist picture, then look for it in the boat.",
    },
    practice: {
      prompt: "The checklist for your block tower shows two pictures: a door opening at the bottom and a roof block on top. Your tower has a roof but the bottom is solid blocks all the way across. What do you add?",
      choices: ["Take out a bottom block to make a door opening", "Add another roof block", "Knock the tower down and start over"],
      correct: 0,
    },
    sort: {
      prompt: "Match each checklist picture to the part of the house drawing that shows it.",
      pairs: [
        ["Door picture", "The rectangle at the bottom of the house"],
        ["Window picture", "The square on the wall"],
        ["Chimney picture", "The short tube on the roof"],
      ],
    },
    check: {
      prompt: "Your face drawing has a checklist with two pictures: two eyes and a mouth. The drawing shows one eye and a mouth. What does the checklist help you notice?",
      choices: ["The mouth is missing", "One eye is missing", "The drawing needs ears"],
      correct: 1,
    },
    reteach:
      "Let's check with one hand on the list and one hand on the work. Left hand on the door picture. Right hand hunts across the drawing for a door. Found one? Both hands tap twice. Left hand slides down to the window picture. Right hand hunts. Hunting, hunting, no window. That is the missing part. Right hand picks up a crayon and makes a square on the wall. Now right hand finds the window and both hands tap twice. Two pictures, two taps each. Now you check the window picture again.",
    transfer: {
      setting: "in the play kitchen",
      prompt: "In the play kitchen you set a place at the table, and the checklist shows a plate and a cup. The place has a plate and a spoon but no cup. What is the correction?",
      choices: ["Take away the spoon", "Add a cup", "Add a second plate"],
      correct: 1,
    },
    show: {
      prompt: "Here is your finished drawing and its two-picture checklist. Check it. One part was left out on purpose. What do you do when you find it?",
      choices: ["Add the missing part or tell me which part to add", "Erase the part that is there", "Put the checklist away"],
      correct: 0,
      rubric: {
        what: "pointed to evidence for each of two checklist requirements, found a deliberately missing part and added or directed the correction",
        notYet: "Says the work is done without touching the checklist, or does not find the missing part.",
        partly: "Points to the part that is present and finds the missing part after the adult taps its checklist picture.",
        yes: "Touches evidence for both pictures, finds the missing part alone and adds it or directs the adult to add it.",
      },
    },
  },
  "aivo.executive-function.k.two-step-direction": {
    materials: "a red cup, a blue bowl, the low shelf, the sink basket and two backup pictures",
    teach:
      "A two-step direction has a get part and a put part, and we keep both in our head. Listen: get the red cup and put it on the low shelf. I say it back to myself quietly, red cup, low shelf. First the get part: I walk to the table and pick up the red cup, not the blue bowl. Then the put part: I carry it to the low shelf and set it down. Both parts, in order. If the words slip away, I look at the two backup pictures by the door: a cup picture, then a shelf picture. The pictures hold the direction for me.",
    guided: {
      prompt: "The direction is: get the blue bowl and put it in the sink basket. You have picked up the blue bowl. Tap where it goes.",
      choices: ["On the low shelf", "In the sink basket", "Back on the table"],
      correct: 1,
      hint: "Say the direction again quietly. Where did the bowl go?",
    },
    practice: {
      prompt: "The direction is: get the sponge and put it by the sink. Which two backup pictures, in order, would hold this direction for you?",
      choices: ["Sponge, then sink", "Cup, then shelf", "Sink, then sponge"],
      correct: 0,
    },
    sort: {
      prompt: "Match each part of the direction to what it means when I say: get the red cup and put it on the shelf.",
      pairs: [
        ["Get part", "Red cup picture"],
        ["Put part", "Shelf picture"],
        ["First thing you do", "Pick up the cup"],
        ["Second thing you do", "Set it on the shelf"],
      ],
    },
    check: {
      prompt: "I say: get the toy frog and put it in the water tub. A friend picks up the frog and sets it on the chair. Which part did the friend not finish?",
      choices: ["The get part", "The put part", "Both parts"],
      correct: 1,
    },
    reteach:
      "Let's say it, show it, then do it. I say: get the red cup and put it on the shelf. Say it with me, cup, shelf. Point at the cup. Point at the shelf. Your finger just did the whole direction. Now your feet follow your finger. Walk to the cup, pick it up. Say cup. Walk to the shelf, set it down. Say shelf. If you forget halfway, stop and look at the two pictures by the door; the first picture is what you hold, the second is where it goes. Now you point to both places before you move.",
    transfer: {
      setting: "on the playground",
      prompt: "On the playground I say: get the yellow ball and put it in the ball bag by the fence. Which pair of actions is the whole direction, in order?",
      choices: ["Pick up the yellow ball, then drop it in the ball bag", "Drop a ball in the bag, then pick up the yellow ball", "Pick up the yellow ball, then put it on the slide"],
      correct: 0,
    },
    show: {
      prompt: "Listen to one direction with a get part and a put part, then do it. What does finished look like?",
      choices: ["The named object is in the named place", "The object is still in your hand", "A different object is in the named place"],
      correct: 0,
      rubric: {
        what: "completed or directed both actions of a collect-and-place direction in order after a single instruction",
        notYet: "Picks up a different object, or holds the right object without taking it anywhere.",
        partly: "Completes both parts after a second telling or after looking at the two backup pictures with the adult.",
        yes: "Collects the named object and places it in the named location in order, from one telling, using the backup pictures only if they choose to.",
      },
    },
  },
  "aivo.executive-function.k.work-until-timer-ends": {
    materials: "a sand timer, a bead-stringing tray and the three choice cards (more, pause, help)",
    teach:
      "A timer is a helper that tells us when to stop and check in; it is not a contest. Today we agreed to string beads while the sand timer runs. I turn it over. Sand falls while I string. I do not need to go quickly; the sand falls the same no matter what I do. When the last sand drops, that is the signal. I stop and look at my string. I put a sticker on the tray to mark the beads I did. Then I pick a card: more, if I want to keep going; pause, if I want a rest; help, if a bead is stuck. All three cards are good choices, and I can always turn the timer again if I want more time.",
    guided: {
      prompt: "The last bit of sand has dropped. You have four beads on your string. Tap what you do first.",
      choices: ["Keep stringing without looking up", "Stop, mark the beads you did with the sticker, then pick a card", "Tip the beads out"],
      correct: 1,
      hint: "What did we say the empty timer means?",
    },
    practice: {
      prompt: "The timer is empty, you marked your work, and your hands feel tired. Which card do you pick?",
      choices: ["Pause", "More", "Help"],
      correct: 0,
    },
    sort: {
      prompt: "Match what is happening with the timer to what you do.",
      pairs: [
        ["Sand is still falling", "Keep working at your own pace"],
        ["The last sand has dropped", "Stop and mark your work"],
        ["Work is marked and you want to go on", "Pick the more card"],
        ["A bead is stuck on the string", "Pick the help card"],
      ],
    },
    check: {
      prompt: "The sand has run out while you are threading a bead. What is the signal telling you?",
      choices: ["Finish every bead on the tray right now", "Stop, look at what you did, and choose a card", "Throw the timer away"],
      correct: 1,
    },
    reteach:
      "Let's watch the timer together before we work. Turn it over. See the sand pour. Point to where the sand is. Now string one bead and look again. The sand kept falling while your hands were busy, and that is fine. When the top is empty, I will put my hand flat on the table and you can copy me: stop. Then you press a sticker on the tray next to your beads. Then I hold up the three cards, more, pause, help, and you tap one. Any card is a good answer. Now you turn the timer over and we begin.",
    transfer: {
      setting: "at the drawing table",
      prompt: "At the drawing table you agreed to color with a red disk timer instead of sand. The red disk has disappeared, which is its signal. What do you do?",
      choices: ["Mark your drawing, then choose more, pause or help", "Color until the paper is full", "Turn the timer back without looking at your work"],
      correct: 0,
    },
    show: {
      prompt: "Choose a short activity, and we start the timer. Watch for its signal while you work. When the signal comes, what do you do?",
      choices: ["Keep going until someone tells you to stop", "Mark what you finished and tap a choice card", "Put all the materials away"],
      correct: 1,
      rubric: {
        what: "noticed the visual timer's signal during an agreed activity, marked the completed work and chose the next action",
        notYet: "Keeps working past the signal without looking at the timer, or leaves before the signal without marking or choosing.",
        partly: "Stops at the signal after the adult points to the timer, then marks work and picks a card.",
        yes: "Notices the signal alone, marks their work and taps more, pause or help without a prompt; pauses or extra time are used freely.",
      },
    },
  },
};
